/* AX-CH-02: mark-as-read is sent once per new latest message, never for own messages. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatReadMarker, MARK_READ_DELAY_MS, pickReadTarget } from '../lib/chatReadMarker';
import type { ChatMessage } from '../types';

const msg = (id: string, minute: number, over: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  projectId: 'p1',
  kind: 'message',
  senderLabel: 'Coordinator',
  senderRole: 'coordinator',
  isOwn: false,
  body: id,
  status: 'sent',
  attachments: [],
  createdAt: `2026-12-19T10:${String(minute).padStart(2, '0')}:00.000Z`,
  ...over,
});

describe('pickReadTarget', () => {
  it('takes the newest delivered message from someone else', () => {
    const list = [msg('a', 1), msg('b', 2), msg('own', 3, { isOwn: true }), msg('local', 4, { status: 'sending' })];
    expect(pickReadTarget(list)?.id).toBe('b');
  });

  it('returns null when only own messages exist', () => {
    expect(pickReadTarget([msg('own', 1, { isOwn: true })])).toBeNull();
  });
});

describe('ChatReadMarker', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('marks once per new latest message, after the delay', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const marker = new ChatReadMarker(send);
    marker.note(msg('a', 1), true);
    marker.note(msg('a', 1), true);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(MARK_READ_DELAY_MS);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('a');

    marker.note(msg('a', 1), true);
    await vi.advanceTimersByTimeAsync(MARK_READ_DELAY_MS);
    expect(send).toHaveBeenCalledTimes(1);

    marker.note(msg('b', 2), true);
    await vi.advanceTimersByTimeAsync(MARK_READ_DELAY_MS);
    expect(send).toHaveBeenLastCalledWith('b');
    // Older than what was marked: never moves back.
    marker.note(msg('a', 1), true);
    await vi.advanceTimersByTimeAsync(MARK_READ_DELAY_MS);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('waits while the tab is hidden, and debounces bursts', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const marker = new ChatReadMarker(send);
    marker.note(msg('a', 1), false);
    await vi.advanceTimersByTimeAsync(MARK_READ_DELAY_MS * 3);
    expect(send).not.toHaveBeenCalled();

    marker.note(msg('a', 1), true);
    await vi.advanceTimersByTimeAsync(MARK_READ_DELAY_MS / 2);
    marker.note(msg('b', 2), true);
    await vi.advanceTimersByTimeAsync(MARK_READ_DELAY_MS);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('b');
  });

  it('retries the same message after a failed request', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const marker = new ChatReadMarker(send);
    marker.note(msg('a', 1), true);
    await vi.advanceTimersByTimeAsync(MARK_READ_DELAY_MS);
    marker.note(msg('a', 1), true);
    await vi.advanceTimersByTimeAsync(MARK_READ_DELAY_MS);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('sends nothing after dispose', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const marker = new ChatReadMarker(send);
    marker.note(msg('a', 1), true);
    marker.dispose();
    await vi.advanceTimersByTimeAsync(MARK_READ_DELAY_MS * 2);
    expect(send).not.toHaveBeenCalled();
  });
});
