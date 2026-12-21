/* Where a task is in its life, derived from its status only (no invented progress). */
import type { ProjectStatus } from '../types';

export const STAGE: Record<ProjectStatus, number> = {
  DRAFT: 0,
  UNDER_REVIEW: 1,
  AWAITING_QUOTE: 1,
  AWAITING_PAYMENT: 2,
  IN_PROGRESS: 3,
  IN_REVIEW: 3,
  REVISION_REQUESTED: 3,
  DELIVERED: 4,
  COMPLETED: 5,
  CANCELLED: 0,
};

export const STAGE_COUNT = 5;

/** One label per stage, in order: stage n is reached when STAGE[status] >= n. */
export const STAGE_LABELS = ['Submitted', 'Quote ready', 'In progress', 'Delivered', 'Completed'] as const;

export const NEXT_STEP: Record<ProjectStatus, string> = {
  DRAFT: 'Finish and send',
  UNDER_REVIEW: 'Quote from AssignX',
  AWAITING_QUOTE: 'Quote from AssignX',
  AWAITING_PAYMENT: 'Review your quote',
  IN_PROGRESS: 'Delivery',
  IN_REVIEW: 'Delivery',
  REVISION_REQUESTED: 'Revised delivery',
  DELIVERED: 'Your review',
  COMPLETED: 'All done',
  CANCELLED: 'Cancelled',
};
