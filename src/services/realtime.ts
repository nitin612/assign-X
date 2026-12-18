/* Socket.IO connection to the /chat namespace, shared by every open chat view. */
import { io, type Socket } from 'socket.io-client';
import type { ChatMessage } from '../types';
import { API_ORIGIN, apiClient, tokenStore } from './apiClient';
import { mapChatMessage } from './mappers';
import type { ApiChatMessage } from './types';

export interface ChatEvents {
  onNew?: (m: ChatMessage) => void;
  onUpdated?: (m: ChatMessage) => void;
  onRemoved?: (e: { id: string; projectId: string }) => void;
  onConnectionChange?: (connected: boolean) => void;
}

/** `project:updated`: status or read-only changed; refetch the project and the chat meta. */
export interface ProjectUpdatedEvent {
  projectId: string;
  projectCode: string;
  status: string;
  readOnly: boolean;
}

/** `chat:read`: this user read a thread on another device. */
export interface ChatReadEvent {
  projectId: string;
  channel: 'client' | 'internal';
  unreadCount: number;
}

/** `notification:new`: a notification was created or its count changed. */
export interface NotificationEvent {
  id: string;
  category: string;
  projectId?: string;
}

let socket: Socket | null = null;
/** App-wide listeners: these keep the socket open even when no chat is on screen. */
const appListeners = {
  projectUpdated: new Set<(e: ProjectUpdatedEvent) => void>(),
  notification: new Set<(e: NotificationEvent) => void>(),
  chatRead: new Set<(e: ChatReadEvent) => void>(),
};
const hasAppListeners = () =>
  appListeners.projectUpdated.size + appListeners.notification.size + appListeners.chatRead.size > 0;
let refreshingAuth = false;
const joined = new Map<string, number>(); // projectId -> subscriber count
const listeners = new Set<{ projectId: string; events: ChatEvents }>();

interface JoinAck {
  ok: boolean;
  error?: { status?: number };
}

/**
 * Joins a project room and checks the ack. The gateway authenticates in handleConnection after a
 * database read, so a join sent right after "connect" can be answered 401 before the socket is
 * authenticated. Retry a few times with a short backoff while the room is still wanted.
 */
function emitJoin(projectId: string, attempt = 0) {
  const s = socket;
  if (!s?.connected) return;
  s.timeout(5000).emit('chat:join', { projectId }, (err: Error | null, ack?: JoinAck) => {
    if (!joined.has(projectId) || socket !== s || !s.connected) return;
    const status = err ? 0 : ack?.ok ? 200 : ack?.error?.status ?? 0;
    if (status === 200) return;
    // 401 (not authenticated yet), 429 or a timeout: try again. 403/404: the room is not ours.
    if ((status === 401 || status === 429 || status === 0) && attempt < 5) {
      window.setTimeout(() => emitJoin(projectId, attempt + 1), 300 * 2 ** attempt);
    }
  });
}

let demoSocketLoading = false;

function getSocket(): Socket | null {
  if (socket) return socket;

  if (__ASSIGNX_DEMO__) {
    // Demo builds use a local stand-in socket. Remove this block with src/demo (docs/DEMO-MODE.md).
    if (!demoSocketLoading) {
      demoSocketLoading = true;
      void import('../demo/socket').then(({ createDemoSocket }) => {
        demoSocketLoading = false;
        if (!socket && (listeners.size || hasAppListeners())) wireSocket(createDemoSocket() as unknown as Socket);
      });
    }
    return null;
  }

  return wireSocket(
    io(`${API_ORIGIN}/chat`, {
      withCredentials: true,
      // Read the in-memory token on every (re)connect until HTTP-only cookies (AUTH-003) carry it.
      auth: (cb) => cb(tokenStore.access ? { token: tokenStore.access } : {}),
      transports: ['websocket', 'polling'],
      reconnectionDelayMax: 10_000,
    }),
  );
}

function wireSocket(created: Socket): Socket {
  socket = created;
  socket.on('connect', () => {
    joined.forEach((_, projectId) => emitJoin(projectId));
    listeners.forEach((l) => l.events.onConnectionChange?.(true));
  });
  socket.on('disconnect', () => listeners.forEach((l) => l.events.onConnectionChange?.(false)));

  // 401 from the gateway: refresh the access token, then reconnect. The server drops the socket itself.
  socket.on('chat:error', async (err: { status?: number }) => {
    if (err?.status !== 401 || refreshingAuth) return;
    refreshingAuth = true;
    try {
      const fresh = await apiClient.refreshAccessToken();
      if (fresh) socket?.connect();
      // Network failure (the session is still there): try again shortly instead of staying offline.
      else if (tokenStore.refresh) setTimeout(() => socket?.connect(), 5_000);
    } finally {
      refreshingAuth = false;
    }
  });

  const dispatch = (raw: ApiChatMessage, kind: 'onNew' | 'onUpdated') => {
    if (raw?.channel && raw.channel !== 'client') return;
    const msg = mapChatMessage(raw);
    listeners.forEach((l) => {
      if (l.projectId === msg.projectId) l.events[kind]?.(msg);
    });
  };
  socket.on('message:new', (raw: ApiChatMessage) => dispatch(raw, 'onNew'));
  socket.on('message:updated', (raw: ApiChatMessage) => dispatch(raw, 'onUpdated'));
  socket.on('message:removed', (e: { id: string; projectId: string }) => {
    listeners.forEach((l) => {
      if (l.projectId === e.projectId) l.events.onRemoved?.(e);
    });
  });

  socket.on('project:updated', (e: ProjectUpdatedEvent) => appListeners.projectUpdated.forEach((cb) => cb(e)));
  socket.on('notification:new', (e: NotificationEvent) => appListeners.notification.forEach((cb) => cb(e)));
  socket.on('chat:read', (e: ChatReadEvent) => appListeners.chatRead.forEach((cb) => cb(e)));

  return socket;
}

function listen<T>(set: Set<(e: T) => void>, cb: (e: T) => void): () => void {
  set.add(cb);
  getSocket();
  return () => {
    set.delete(cb);
  };
}

/** A project's status or read-only state changed (any project this user takes part in). */
export const onProjectUpdated = (cb: (e: ProjectUpdatedEvent) => void) => listen(appListeners.projectUpdated, cb);
/** A notification arrived for this user. */
export const onNotification = (cb: (e: NotificationEvent) => void) => listen(appListeners.notification, cb);
/** This user read a thread on another device. */
export const onChatRead = (cb: (e: ChatReadEvent) => void) => listen(appListeners.chatRead, cb);

/** Test seam: wire a stand-in socket as if it had just been created. */
export function __attachSocketForTests(fake: Socket): void {
  wireSocket(fake);
}

/**
 * Join a project's chat room and receive its live events. Returns an unsubscribe function.
 * Live updates are a bonus: the REST history is the source of truth if the socket is down.
 */
export function subscribeToProjectChat(projectId: string, events: ChatEvents): () => void {
  const s = getSocket();
  const entry = { projectId, events };
  listeners.add(entry);
  const count = joined.get(projectId) ?? 0;
  joined.set(projectId, count + 1);
  if (s?.connected && count === 0) emitJoin(projectId);
  events.onConnectionChange?.(Boolean(s?.connected));

  return () => {
    listeners.delete(entry);
    const left = (joined.get(projectId) ?? 1) - 1;
    if (left <= 0) {
      joined.delete(projectId);
      socket?.emit('chat:leave', { projectId });
    } else {
      joined.set(projectId, left);
    }
  };
}

/** Close the socket, e.g. on sign-out. */
export function disconnectRealtime(): void {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
  joined.clear();
  listeners.clear();
  // App-wide listeners stay registered: their owners unsubscribe, and the next sign-in reconnects.
}
