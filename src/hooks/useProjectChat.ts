/*
 * One project's client chat: history over REST, live updates over Socket.IO, optimistic sends.
 * Sends go through an ordered outbox (AX-56): while offline they wait as "queued" and are sent in
 * order on reconnect, each keeping its clientMessageId so a resend never duplicates.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../types';
import { CHAT_LIMITS, chatService, errorMessage, newClientMessageId, onProjectUpdated, subscribeToProjectChat, type ChatMeta, type MessagePage } from '../services';
import { validateNewAttachments } from '../lib/attachments';
import { ChatOutbox, flushOnReconnect, type OutboxItem } from '../lib/chatOutbox';
import { ChatReadMarker, pickReadTarget } from '../lib/chatReadMarker';

type LoadState = 'loading' | 'ready' | 'error';

/** Statuses only a message still on this device can have; a server copy is never overwritten. */
const LOCAL_STATUSES = new Set<ChatMessage['status']>(['sending', 'queued', 'failed']);

const byTime = (a: ChatMessage, b: ChatMessage) => a.createdAt.localeCompare(b.createdAt);

/** Inserts or replaces a message, matching on id or on the client's own clientMessageId. Removed messages drop out. */
function upsert(list: ChatMessage[], incoming: ChatMessage): ChatMessage[] {
  const idx = list.findIndex(
    (m) => m.id === incoming.id || (incoming.clientMessageId != null && m.clientMessageId === incoming.clientMessageId),
  );
  if (incoming.status === 'removed') return idx === -1 ? list : list.filter((_, i) => i !== idx);
  if (idx === -1) return [...list, incoming].sort(byTime);
  const next = list.slice();
  next[idx] = incoming;
  return next;
}

function toLocalMessage(projectId: string, item: OutboxItem, status: ChatMessage['status']): ChatMessage {
  return {
    id: item.clientMessageId,
    projectId,
    kind: 'message',
    senderLabel: 'You',
    senderRole: 'client',
    isOwn: true,
    body: item.body,
    status,
    clientMessageId: item.clientMessageId,
    attachments: item.attachments,
    createdAt: item.createdAt,
  };
}

export function useProjectChat(projectId: string | null) {
  const [meta, setMeta] = useState<ChatMeta | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [connected, setConnected] = useState(false);
  const [canSend, setCanSend] = useState(false);

  const cursor = useRef<string | null>(null);
  /** Every message this tab has tried to send, so a rejected one can be retried with the same id. */
  const pending = useRef(new Map<string, OutboxItem>());
  const outbox = useRef<ChatOutbox | null>(null);
  // Callers mount one instance per project (ChatThread is keyed by projectId), so projectId is
  // fixed for the life of the hook. `alive` stops late responses landing after unmount.
  const alive = useRef(true);

  /** Applies a freshly fetched meta and newest page. */
  const apply = useCallback(([m, page]: [ChatMeta, MessagePage]) => {
    if (!alive.current) return;
    setMeta(m);
    // Merge, not replace: socket events that arrived while the page loaded must not be lost.
    setMessages((list) => page.messages.reduce(upsert, list));
    setHasMore(page.hasMore);
    setCanSend(m.canSend && page.canSend);
    cursor.current = page.nextCursor;
    setState('ready');
  }, []);

  const fail = useCallback((err: unknown) => {
    if (!alive.current) return;
    setError(errorMessage(err, 'Could not load messages.'));
    setState('error');
  }, []);

  /** "Try again": show the loading state, then refetch. */
  const load = useCallback(async () => {
    if (!projectId) return;
    setState('loading');
    setError(null);
    await Promise.all([chatService.getMeta(projectId), chatService.listMessages(projectId)]).then(apply, fail);
  }, [projectId, apply, fail]);

  useEffect(() => {
    alive.current = true;
    if (!projectId) return;

    const setStatus = (clientMessageId: string, status: ChatMessage['status']) =>
      setMessages((list) =>
        list.map((m) => (m.clientMessageId === clientMessageId && m.isOwn && LOCAL_STATUSES.has(m.status) ? { ...m, status } : m)),
      );

    const box = new ChatOutbox(
      projectId,
      async (job) => {
        // Upload whatever has not been uploaded yet; a retry reuses ids from the first attempt.
        while (job.attachmentIds.length < job.files.length) {
          const att = await chatService.uploadAttachment(projectId, job.files[job.attachmentIds.length]);
          job.attachmentIds.push(att.id);
        }
        return chatService.sendMessage(projectId, job.body, job.clientMessageId, job.attachmentIds);
      },
      (e) => {
        if (!alive.current) return;
        if (e.type === 'sending') setStatus(e.clientMessageId, 'sending');
        else if (e.type === 'queued') setStatus(e.clientMessageId, 'queued');
        else if (e.type === 'sent') {
          pending.current.delete(e.clientMessageId);
          setMessages((list) => upsert(list, { ...e.message, clientMessageId: e.clientMessageId }));
          setError(null);
        } else {
          // The server answered and refused it (e.g. 4xx): not retried automatically.
          setStatus(e.clientMessageId, 'failed');
          setError(errorMessage(e.error, 'Your message was not sent.'));
        }
      },
    );
    outbox.current = box;

    // Messages left waiting by an earlier page load in this tab.
    const restored = box.restore();
    restored.forEach((item) => pending.current.set(item.clientMessageId, item));
    if (restored.length) {
      setMessages((list) => restored.map((item) => toLocalMessage(projectId, item, 'queued')).reduce(upsert, list));
    }

    const flush = () => {
      if (box.items().length) void box.flush();
    };

    Promise.all([chatService.getMeta(projectId), chatService.listMessages(projectId)]).then((res) => {
      apply(res);
      flush();
    }, fail);
    // After a dropped connection, fetch the newest page so messages sent meanwhile appear.
    let wasOffline = false;
    const catchUp = () =>
      chatService.listMessages(projectId).then(
        (page) => {
          if (alive.current) setMessages((list) => page.messages.reduce(upsert, list));
        },
        () => undefined,
      );
    const unsubscribe = subscribeToProjectChat(projectId, {
      onNew: (m) => setMessages((list) => upsert(list, m)),
      onUpdated: (m) => setMessages((list) => upsert(list, m)),
      onRemoved: (e) => setMessages((list) => list.filter((m) => m.id !== e.id)),
      onConnectionChange: (up) => {
        setConnected(up);
        if (!up) wasOffline = true;
        else if (wasOffline) {
          wasOffline = false;
          void catchUp();
          flush();
        }
      },
    });
    // Completed or cancelled elsewhere: refetch the meta so the composer closes (or reopens) live.
    const stopProjectUpdates = onProjectUpdated((e) => {
      if (e.projectId !== projectId) return;
      chatService.getMeta(projectId).then(
        (m) => {
          if (!alive.current) return;
          setMeta(m);
          setCanSend(m.canSend);
        },
        () => undefined,
      );
    });
    const stopOnline = flushOnReconnect(box);
    return () => {
      alive.current = false;
      stopOnline();
      stopProjectUpdates();
      unsubscribe();
      if (outbox.current === box) outbox.current = null;
    };
  }, [projectId, apply, fail]);

  // Mark as read: the newest message from someone else, once the thread has been visible for a second.
  const readMarker = useRef<ChatReadMarker | null>(null);
  useEffect(() => {
    if (!projectId) return;
    const marker = new ChatReadMarker((id) => chatService.markRead(projectId, id));
    readMarker.current = marker;
    return () => {
      marker.dispose();
      if (readMarker.current === marker) readMarker.current = null;
    };
  }, [projectId]);

  const readTarget = pickReadTarget(messages);
  useEffect(() => {
    const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
    readMarker.current?.note(readTarget, visible());
    const onVisibility = () => readMarker.current?.note(readTarget, visible());
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [readTarget]);

  const loadOlder = useCallback(async () => {
    if (!projectId || !cursor.current || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await chatService.listMessages(projectId, cursor.current);
      if (!alive.current) return;
      setMessages((list) => page.messages.reduce(upsert, list));
      setHasMore(page.hasMore);
      cursor.current = page.nextCursor;
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not load older messages.'));
    } finally {
      setLoadingOlder(false);
    }
  }, [projectId, loadingOlder]);

  /** Returns an error message to show, or null once the message is queued. */
  const send = useCallback(
    (body: string, files: File[] = []): string | null => {
      const text = body.trim();
      if (!projectId) return 'Pick a conversation first.';
      if (!text) return 'Write a message.';
      if (text.length > CHAT_LIMITS.maxBodyLength) return `Messages can be up to ${CHAT_LIMITS.maxBodyLength} characters.`;
      if (files.length > CHAT_LIMITS.maxAttachments) return `You can attach up to ${CHAT_LIMITS.maxAttachments} files.`;
      const { accepted, error: fileErr } = validateNewAttachments(files, 0, 0);
      if (fileErr || accepted.length !== files.length) return fileErr ?? 'One or more attached files are not allowed.';
      const box = outbox.current;
      if (!box) return 'Chat is not ready yet. Try again in a moment.';

      const clientMessageId = newClientMessageId();
      const item: OutboxItem = {
        clientMessageId,
        body: text,
        createdAt: new Date().toISOString(),
        files,
        attachmentIds: [],
        attachments: files.map((f, i) => ({ id: `${clientMessageId}-${i}`, name: f.name, type: f.type, sizeBytes: f.size })),
      };
      pending.current.set(clientMessageId, item);
      setError(null);
      setMessages((list) => [...list, toLocalMessage(projectId, item, 'sending')]);
      void box.submit(item);
      return null;
    },
    [projectId],
  );

  /** Waiting messages: send the queue now. Rejected ones: send again with the same clientMessageId. */
  const retry = useCallback((clientMessageId: string) => {
    const box = outbox.current;
    const item = pending.current.get(clientMessageId);
    if (!box || !item) return;
    if (box.has(clientMessageId)) void box.flush();
    else void box.submit(item);
  }, []);

  /** Cancels a waiting or rejected message. */
  const discard = useCallback((clientMessageId: string) => {
    outbox.current?.cancel(clientMessageId);
    pending.current.delete(clientMessageId);
    setMessages((list) =>
      list.filter((m) => m.clientMessageId !== clientMessageId || (m.status !== 'failed' && m.status !== 'queued')),
    );
  }, []);

  return { meta, messages, state, error, hasMore, loadingOlder, connected, canSend, reload: load, loadOlder, send, retry, discard };
}
