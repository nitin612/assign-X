/*
 * Mark-as-read for one chat thread (backend CH-004).
 *
 * The newest message from someone else that the server has delivered is the read target. It is
 * sent once, after the thread has stayed visible for a second, and only ever moves forward. Own
 * messages and messages still on this device never count. Reading is private: nobody else learns
 * that the client read anything.
 */
import type { ChatMessage } from '../types';

export const MARK_READ_DELAY_MS = 1000;

/** The newest delivered message from someone else, or null. */
export function pickReadTarget(messages: ChatMessage[]): ChatMessage | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m.isOwn && m.status === 'sent') return m;
  }
  return null;
}

export class ChatReadMarker {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private marked: { id: string; createdAt: string } | null = null;

  private readonly send: (lastReadMessageId: string) => Promise<unknown>;

  constructor(send: (lastReadMessageId: string) => Promise<unknown>) {
    this.send = send;
  }

  /** Schedules a mark for `target`, replacing any pending one. Nothing happens for an older target. */
  note(target: ChatMessage | null, visible: boolean): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!target || !visible) return;
    if (this.marked && (this.marked.id === target.id || this.marked.createdAt >= target.createdAt)) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const previous = this.marked;
      this.marked = { id: target.id, createdAt: target.createdAt };
      // On failure allow a later retry for the same message.
      this.send(target.id).catch(() => {
        if (this.marked?.id === target.id) this.marked = previous;
      });
    }, MARK_READ_DELAY_MS);
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
