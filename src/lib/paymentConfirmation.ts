/*
 * Payment confirming state (PRD 14.3, PAY-004).
 * After Razorpay checkout succeeds, the project stays "awaiting payment" until the server confirms the
 * payment. The order id is kept in sessionStorage so a refresh resumes the confirming state (AXN-07).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, workService } from '../services';

const KEY_PREFIX = 'assignx_confirming_payment_';
const POLL_MS = 3_000;
const LIMIT_MS = 120_000;

interface PendingPayment {
  orderId: string;
  startedAt: number;
}

function read(projectId: string): PendingPayment | null {
  try {
    const raw = sessionStorage.getItem(KEY_PREFIX + projectId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingPayment>;
    if (typeof parsed.orderId !== 'string' || typeof parsed.startedAt !== 'number') return null;
    return { orderId: parsed.orderId, startedAt: parsed.startedAt };
  } catch {
    return null;
  }
}

function write(projectId: string, value: PendingPayment | null): void {
  try {
    if (value) sessionStorage.setItem(KEY_PREFIX + projectId, JSON.stringify(value));
    else sessionStorage.removeItem(KEY_PREFIX + projectId);
  } catch {
    /* storage blocked: the state still lives for this page view */
  }
}

export type ConfirmState = 'idle' | 'confirming' | 'slow' | 'failed';

/**
 * Tracks one project's payment confirmation.
 * - `isAwaitingPayment` tells the hook whether the project is still waiting (from a project refetch).
 * - `refresh()` refetches the project without clearing what is on screen.
 */
export function usePaymentConfirmation(
  projectId: string | undefined,
  opts: { isAwaitingPayment: boolean; refresh: () => Promise<void> | void },
) {
  const [stored, setStored] = useState(() => ({ projectId, pending: projectId ? read(projectId) : null }));
  const [rawState, setState] = useState<ConfirmState>(() => (stored.pending ? 'confirming' : 'idle'));
  // Another project opened in the same page: load its saved state (adjusting state during render).
  if (stored.projectId !== projectId) {
    const next = projectId ? read(projectId) : null;
    setStored({ projectId, pending: next });
    setState(next ? 'confirming' : 'idle');
  }
  const setPending = useCallback((value: PendingPayment | null) => setStored({ projectId, pending: value }), [projectId]);

  // Once the project has left "awaiting payment", the payment went through and nothing is pending.
  const pending = opts.isAwaitingPayment ? stored.pending : null;
  const state: ConfirmState = opts.isAwaitingPayment ? rawState : 'idle';

  const refreshRef = useRef(opts.refresh);
  useEffect(() => {
    refreshRef.current = opts.refresh;
  }, [opts.refresh]);

  const clear = useCallback(() => {
    if (projectId) write(projectId, null);
    setPending(null);
  }, [projectId, setPending]);

  useEffect(() => {
    if (projectId && stored.pending && !opts.isAwaitingPayment) write(projectId, null);
  }, [projectId, stored.pending, opts.isAwaitingPayment]);

  useEffect(() => {
    if (!projectId || !pending) return;
    let stopped = false;
    let statusMissing = false;

    const tick = async () => {
      if (stopped) return;
      if (Date.now() - pending.startedAt > LIMIT_MS) {
        // Poll for two minutes, then show "taking longer" with a manual check (PAY-004).
        setState((s) => (s === 'confirming' ? 'slow' : s));
        stopped = true;
        window.clearInterval(id);
        return;
      }
      if (!statusMissing) {
        try {
          const res = await workService.getPaymentStatus(projectId, pending.orderId);
          if (stopped) return;
          if (res.status === 'paid') {
            clear();
            setState('idle');
            await refreshRef.current();
            return;
          }
          if (res.status === 'failed') {
            clear();
            setState('failed');
            await refreshRef.current();
            return;
          }
        } catch (err) {
          // PAY-004 not built yet: watch the project itself instead.
          if (err instanceof ApiError && err.isNotConnected) statusMissing = true;
        }
      }
      if (statusMissing && !stopped) await refreshRef.current();
    };

    const id = window.setInterval(() => void tick(), POLL_MS);
    void tick();
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [projectId, pending, clear]);


  const start = useCallback(
    (orderId: string) => {
      if (!projectId) return;
      const next = { orderId, startedAt: Date.now() };
      write(projectId, next);
      setPending(next);
      setState('confirming');
    },
    [projectId, setPending],
  );

  const dismissFailure = useCallback(() => setState('idle'), []);

  /** Manual check after the two-minute window. Restarts a short poll as well. */
  const checkNow = useCallback(() => {
    void refreshRef.current();
    if (projectId && pending) {
      const next = { orderId: pending.orderId, startedAt: Date.now() - LIMIT_MS + 15_000 };
      write(projectId, next);
      setPending(next);
      setState('confirming');
    }
  }, [projectId, pending, setPending]);

  return { state, start, dismissFailure, checkNow };
}
