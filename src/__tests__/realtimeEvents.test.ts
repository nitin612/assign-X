/* AX-CH-01: app-wide socket events (project:updated, notification:new, chat:read). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Socket } from 'socket.io-client';
import {
  __attachSocketForTests,
  disconnectRealtime,
  onChatRead,
  onNotification,
  onProjectUpdated,
  subscribeToProjectChat,
} from '../services/realtime';

/** Just enough of a Socket.IO client: handlers by event, and a way to fire them. */
function fakeSocket() {
  const handlers = new Map<string, ((payload: unknown) => void)[]>();
  const sock = {
    connected: true,
    on(event: string, fn: (payload: unknown) => void) {
      handlers.set(event, [...(handlers.get(event) ?? []), fn]);
      return sock;
    },
    emit: vi.fn(),
    timeout: () => ({ emit: vi.fn() }),
    removeAllListeners: vi.fn(),
    disconnect: vi.fn(),
    connect: vi.fn(),
    fire(event: string, payload: unknown) {
      (handlers.get(event) ?? []).forEach((fn) => fn(payload));
    },
  };
  return sock;
}

describe('realtime app-wide events', () => {
  afterEach(() => disconnectRealtime());

  it('delivers project:updated to every listener until it unsubscribes', () => {
    const sock = fakeSocket();
    __attachSocketForTests(sock as unknown as Socket);
    const a = vi.fn();
    const b = vi.fn();
    const stopA = onProjectUpdated(a);
    const stopB = onProjectUpdated(b);

    const event = { projectId: 'p1', projectCode: 'AX-1', status: 'completed', readOnly: true };
    sock.fire('project:updated', event);
    expect(a).toHaveBeenCalledWith(event);
    expect(b).toHaveBeenCalledWith(event);

    stopA();
    sock.fire('project:updated', event);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(2);
    stopB();
  });

  it('delivers notification:new and chat:read', () => {
    const sock = fakeSocket();
    __attachSocketForTests(sock as unknown as Socket);
    const notified = vi.fn();
    const read = vi.fn();
    const stops = [onNotification(notified), onChatRead(read)];

    sock.fire('notification:new', { id: 'n1', category: 'messages', projectId: 'p1' });
    sock.fire('chat:read', { projectId: 'p1', channel: 'client', unreadCount: 0 });
    expect(notified).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith({ projectId: 'p1', channel: 'client', unreadCount: 0 });
    stops.forEach((stop) => stop());
  });

  it('ignores internal-channel messages (the client never shows them)', () => {
    const sock = fakeSocket();
    __attachSocketForTests(sock as unknown as Socket);
    const onNew = vi.fn();
    const stop = subscribeToProjectChat('p1', { onNew });
    const base = {
      id: 'm1',
      projectId: 'p1',
      kind: 'message',
      sender: { role: 'coordinator', label: 'Coordinator', isOwn: false },
      body: 'hi',
      status: 'sent',
      attachments: [],
      createdAt: '2026-12-19T10:00:00.000Z',
    };
    sock.fire('message:new', { ...base, channel: 'internal' });
    sock.fire('message:new', { ...base, id: 'm2', channel: 'client' });
    expect(onNew).toHaveBeenCalledTimes(1);
    expect(onNew.mock.calls[0][0]).toMatchObject({ id: 'm2' });
    stop();
  });
});
