import type { WorkCategory } from '../types';
import type { Budget } from './budget';

/** A brief started on the landing page before sign-in. Kept in this tab only, then picked up by the create flow. */
export interface PendingRequest {
  outcomeDescription: string;
  category: WorkCategory;
  timelineType: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
  budget?: Budget;
}

const KEY = 'assignx.pendingRequest';

export function savePendingRequest(req: PendingRequest): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(req));
  } catch {
    /* storage full or blocked: the user will just start again */
  }
}

/** Returns the saved brief once, and clears it. */
export function takePendingRequest(): PendingRequest | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<PendingRequest>;
    if (typeof v.outcomeDescription !== 'string' || typeof v.category !== 'string') return null;
    return {
      outcomeDescription: v.outcomeDescription,
      category: v.category,
      timelineType: v.timelineType === 'asap' || v.timelineType === 'deadline' ? v.timelineType : 'flexible',
      deadlineDate: typeof v.deadlineDate === 'string' ? v.deadlineDate : undefined,
      budget: readBudget(v.budget),
    };
  } catch {
    return null;
  }
}

const amount = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : undefined);

function readBudget(v: unknown): Budget | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const b = v as Record<string, unknown>;
  if (b.type !== 'fixed' && b.type !== 'range' && b.type !== 'estimate') return undefined;
  return { type: b.type, minMinor: amount(b.minMinor), maxMinor: amount(b.maxMinor), fixedMinor: amount(b.fixedMinor) };
}
