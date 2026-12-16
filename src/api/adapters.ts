import type { PrdCategorySlug } from '../config/prdCategories';
import { fromApiCategory, resolvePrdCategorySlug } from '../config/prdCategories';
import type { PrdProjectStatus } from '../services/types';

export type NormalizedProjectStatus = PrdProjectStatus | 'DRAFT' | (string & {});

const KNOWN_STATUSES: Record<string, PrdProjectStatus> = {
  awaiting_quote: 'awaiting_quote',
  AWAITING_QUOTE: 'awaiting_quote',
  UNDER_REVIEW: 'awaiting_quote',
  awaiting_payment: 'awaiting_payment',
  AWAITING_PAYMENT: 'awaiting_payment',
  in_progress: 'in_progress',
  IN_PROGRESS: 'in_progress',
  REVISION_REQUESTED: 'in_progress',
  in_review: 'in_review',
  IN_REVIEW: 'in_review',
  delivered: 'delivered',
  DELIVERED: 'delivered',
  completed: 'completed',
  COMPLETED: 'completed',
  cancelled: 'cancelled',
  CANCELLED: 'cancelled',
};

/**
 * Normalizes backend/legacy statuses to the canonical PRD vocabulary.
 * Preserves `DRAFT` and any unknown status string as-is without guessing.
 */
export function normalizeProjectStatus(raw: string | undefined | null): NormalizedProjectStatus {
  if (!raw || typeof raw !== 'string') return 'DRAFT';
  const trimmed = raw.trim();
  if (!trimmed) return 'DRAFT';
  if (trimmed.toUpperCase() === 'DRAFT') return 'DRAFT';
  return KNOWN_STATUSES[trimmed] ?? KNOWN_STATUSES[trimmed.toUpperCase()] ?? trimmed;
}

/**
 * Normalizes backend WorkCategory enums or slugs to the 8 PRD category slugs.
 */
export function normalizeCategorySlug(raw: string | undefined | null): PrdCategorySlug {
  if (!raw || typeof raw !== 'string') return 'other';
  const resolved = resolvePrdCategorySlug(raw);
  if (resolved) return resolved;
  const upper = raw.trim().toUpperCase();
  if (upper === 'RESEARCH' || upper === 'RESEARCH_BUSINESS') return 'research';
  return fromApiCategory(upper);
}

/**
 * Normalizes doer tier values (`"L1"` / `"1"` / `1` -> `1 | 2 | 3`).
 */
export function normalizeDoerLevel(raw: unknown): 1 | 2 | 3 {
  if (raw === 2 || raw === '2' || raw === 'L2') return 2;
  if (raw === 3 || raw === '3' || raw === 'L3') return 3;
  return 1;
}
