/* AX-56: ordered offline send queue for chat. */
import { describe, expect, it } from 'vitest';
import { ChatOutbox, OUTBOX_KEY_PREFIX, flushOnReconnect, type OutboxEvent, type OutboxItem } from '../lib/chatOutbox';
import { ApiError, toApiError } from '../services/apiClient';
import type { ChatMessage } from '../types';

function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k) => store.get(k) ?? null,
    key: (i) => Array.from(store.keys())[i] ?? null,
    removeItem: (k) => void store.delete(k),
    setItem: (k, v) => void store.set(k, v),
  };
}

const item = (n: number): OutboxItem => ({
  clientMessageId: `cm_${n}`,
  body: `message ${n}`,
  createdAt: `2026-12-17T10:00:0${n}.000Z`,
  files: [],
  attachmentIds: [],
  attachments: [],
});

const saved = (it: OutboxItem): ChatMessage => ({
  id: `srv_${it.clientMessageId}`,
  projectId: 'p1',
  kind: 'message',
  senderLabel: 'You',
  senderRole: 'client',
  isOwn: true,
  body: it.body,
  status: 'sent',
  clientMessageId: it.clientMessageId,
  attachments: [],
  createdAt: it.createdAt,
});

const networkError = () => new ApiError("We can't reach AssignX right now.", 0, 'network');

function setup(opts: { online?: boolean; storage?: Storage } = {}) {
  let online = opts.online ?? true;
  const calls: { clientMessageId: string; body: string }[] = [];
  const events: OutboxEvent[] = [];
  const failures: (unknown | null)[] = [];
  const storage = opts.storage ?? memoryStorage();
  const box = new ChatOutbox(
    'p1',
    async (it) => {
      calls.push({ clientMessageId: it.clientMessageId, body: it.body });
      const f = failures.shift();
      if (f) throw f;
      return saved(it);
    },
    (e) => events.push(e),
    { storage, isOnline: () => online },
  );
  return {
    box,
    calls,
    events,
    storage,
    failNext: (...errs: unknown[]) => failures.push(...errs),
    setOnline: (v: boolean) => {
      online = v;
    },
  };
}

describe('ChatOutbox offline send queue', () => {
  it('holds messages written while offline and sends them in order on reconnect', async () => {
    const t = setup({ online: false });
    await t.box.submit(item(1));
    await t.box.submit(item(2));
    await t.box.submit(item(3));
    expect(t.calls).toEqual([]);
    expect(t.events.filter((e) => e.type === 'queued').map((e) => e.clientMessageId)).toEqual(['cm_1', 'cm_2', 'cm_3']);

    t.setOnline(true);
    await t.box.flush();
    expect(t.calls.map((c) => c.clientMessageId)).toEqual(['cm_1', 'cm_2', 'cm_3']);
    expect(t.events.filter((e) => e.type === 'sent').map((e) => e.clientMessageId)).toEqual(['cm_1', 'cm_2', 'cm_3']);
    expect(t.box.items()).toHaveLength(0);
  });

  it('stops at the first network failure and retries with the same clientMessageId', async () => {
    const t = setup();
    t.failNext(networkError(), networkError());
    await t.box.submit(item(1));
    await t.box.submit(item(2)); // queue is blocked by cm_1, so cm_1 is tried again first
    expect(t.calls.map((c) => c.clientMessageId)).toEqual(['cm_1', 'cm_1']);
    expect(t.box.items().map((i) => i.clientMessageId)).toEqual(['cm_1', 'cm_2']);

    await t.box.flush(); // reconnect
    expect(t.calls.map((c) => c.clientMessageId)).toEqual(['cm_1', 'cm_1', 'cm_1', 'cm_2']);
    expect(new Set(t.calls.filter((c) => c.body === 'message 1').map((c) => c.clientMessageId))).toEqual(new Set(['cm_1']));
    expect(t.box.items()).toHaveLength(0);
  });

  it('does not retry a message the server refused (4xx) and moves on to the next one', async () => {
    const t = setup();
    t.failNext(toApiError(400, { statusCode: 400, message: 'Message held for review' }));
    const a = t.box.submit(item(1));
    const b = t.box.submit(item(2));
    await Promise.all([a, b]);
    expect(t.events.find((e) => e.type === 'rejected')?.clientMessageId).toBe('cm_1');
    expect(t.events.some((e) => e.type === 'queued')).toBe(false);
    expect(t.box.items()).toHaveLength(0);

    await t.box.flush();
    expect(t.calls.map((c) => c.clientMessageId)).toEqual(['cm_1', 'cm_2']);
  });

  it('keeps the queue in sessionStorage across a reload, without tokens, and cancel removes it', async () => {
    const storage = memoryStorage();
    const first = setup({ online: false, storage });
    await first.box.submit(item(1));
    await first.box.submit(item(2));
    const stored = storage.getItem(`${OUTBOX_KEY_PREFIX}p1`) ?? '';
    expect(JSON.parse(stored).map((s: { clientMessageId: string }) => s.clientMessageId)).toEqual(['cm_1', 'cm_2']);
    expect(stored).not.toMatch(/token|authorization|bearer/i);

    const second = setup({ storage });
    expect(second.box.restore().map((i) => i.clientMessageId)).toEqual(['cm_1', 'cm_2']);
    second.box.cancel('cm_1');
    await second.box.flush();
    expect(second.calls.map((c) => c.clientMessageId)).toEqual(['cm_2']);
    expect(storage.getItem(`${OUTBOX_KEY_PREFIX}p1`)).toBeNull();
  });

  it('flushes the queue when the browser comes back online', async () => {
    const t = setup({ online: false });
    const win = new EventTarget();
    const stop = flushOnReconnect(t.box, win);
    await t.box.submit(item(1));
    await t.box.submit(item(2));
    expect(t.calls).toHaveLength(0);

    t.setOnline(true);
    win.dispatchEvent(new Event('online'));
    await t.box.flush(); // joins the flush the event started
    expect(t.calls.map((c) => c.clientMessageId)).toEqual(['cm_1', 'cm_2']);
    stop();
  });
});
