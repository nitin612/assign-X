/* One project's client chat: history over REST, live updates over Socket.IO, optimistic sends with retry. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../types';
import { CHAT_LIMITS, chatService, errorMessage, newClientMessageId, subscribeToProjectChat, type ChatMeta, type MessagePage } from '../services';
import { validateNewAttachments } from '../lib/attachments';

type LoadState = 'loading' | 'ready' | 'error';

interface Pending {
  body: string;
  files: File[];
  attachmentIds: string[];
}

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
  const pending = useRef(new Map<string, Pending>());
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
    Promise.all([chatService.getMeta(projectId), chatService.listMessages(projectId)]).then(apply, fail);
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
        }
      },
    });
    return () => {
      alive.current = false;
      unsubscribe();
    };
  }, [projectId, apply, fail]);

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

  const deliver = useCallback(
    async (clientMessageId: string) => {
      const job = pending.current.get(clientMessageId);
      if (!projectId || !job) return;
      setMessages((list) => list.map((m) => (m.clientMessageId === clientMessageId ? { ...m, status: 'sending' } : m)));
      try {
        // Upload whatever has not been uploaded yet; a retry reuses ids from the first attempt.
        while (job.attachmentIds.length < job.files.length) {
          const att = await chatService.uploadAttachment(projectId, job.files[job.attachmentIds.length]);
          job.attachmentIds.push(att.id);
        }
        const saved = await chatService.sendMessage(projectId, job.body, clientMessageId, job.attachmentIds);
        pending.current.delete(clientMessageId);
        if (alive.current) {
          setMessages((list) => upsert(list, { ...saved, clientMessageId }));
          setError(null);
        }
      } catch (err) {
        if (!alive.current) return;
        setMessages((list) => list.map((m) => (m.clientMessageId === clientMessageId ? { ...m, status: 'failed' } : m)));
        setError(errorMessage(err, 'Your message was not sent.'));
      }
    },
    [projectId],
  );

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

      const clientMessageId = newClientMessageId();
      pending.current.set(clientMessageId, { body: text, files, attachmentIds: [] });
      setError(null);
      setMessages((list) => [
        ...list,
        {
          id: clientMessageId,
          projectId,
          kind: 'message',
          senderLabel: 'You',
          senderRole: 'client',
          isOwn: true,
          body: text,
          status: 'sending',
          clientMessageId,
          attachments: files.map((f, i) => ({ id: `${clientMessageId}-${i}`, name: f.name, type: f.type, sizeBytes: f.size })),
          createdAt: new Date().toISOString(),
        },
      ]);
      void deliver(clientMessageId);
      return null;
    },
    [projectId, deliver],
  );

  const retry = useCallback((clientMessageId: string) => void deliver(clientMessageId), [deliver]);

  const discard = useCallback((clientMessageId: string) => {
    pending.current.delete(clientMessageId);
    setMessages((list) => list.filter((m) => m.clientMessageId !== clientMessageId || m.status !== 'failed'));
  }, []);

  return { meta, messages, state, error, hasMore, loadingOlder, connected, canSend, reload: load, loadOlder, send, retry, discard };
}
