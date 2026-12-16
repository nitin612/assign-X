import type { DeadlineQuickOption, PrdCategorySlug, UrgencyTier } from '../config/prdCategories';
import type { ProjectAttachment } from '../types';

/**
 * Anonymous submission draft state carried from the homepage hero into the submission flow.
 * Stored in memory + sessionStorage fallback until backend anonymous draft cookies (SUB-002) land.
 * Never passed through URL query strings.
 */
export interface AnonymousDraftState {
  anonDraftId: string;
  serverDraftId?: string;
  currentStep: 1 | 2 | 3 | 4 | 5 | 6;
  category?: PrdCategorySlug;
  wasPreselected?: boolean;
  description: string;
  additionalNotes: string;
  categoryAnswers: Record<string, string | string[]>;
  attachments: ProjectAttachment[];
  deadlineOption: DeadlineQuickOption;
  deadlineDate?: string;
  urgency: UrgencyTier;
  termsAccepted: boolean;
  updatedAt: string;
}

const STORAGE_KEY = 'assignx.anonDraft.v1';

function newDraftId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyDraft(overrides?: Partial<AnonymousDraftState>): AnonymousDraftState {
  return {
    anonDraftId: newDraftId(),
    currentStep: 1,
    description: '',
    additionalNotes: '',
    categoryAnswers: {},
    attachments: [],
    deadlineOption: 'none',
    urgency: 'standard',
    termsAccepted: false,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function loadAnonDraft(): AnonymousDraftState | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AnonymousDraftState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      anonDraftId: typeof parsed.anonDraftId === 'string' ? parsed.anonDraftId : newDraftId(),
      serverDraftId: typeof parsed.serverDraftId === 'string' ? parsed.serverDraftId : undefined,
      currentStep:
        parsed.currentStep && [1, 2, 3, 4, 5, 6].includes(parsed.currentStep) ? parsed.currentStep : 1,
      category: parsed.category,
      wasPreselected: Boolean(parsed.wasPreselected),
      description: typeof parsed.description === 'string' ? parsed.description : '',
      additionalNotes: typeof parsed.additionalNotes === 'string' ? parsed.additionalNotes : '',
      categoryAnswers:
        parsed.categoryAnswers && typeof parsed.categoryAnswers === 'object' ? parsed.categoryAnswers : {},
      attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
      deadlineOption: parsed.deadlineOption ?? 'none',
      deadlineDate: typeof parsed.deadlineDate === 'string' ? parsed.deadlineDate : undefined,
      urgency: parsed.urgency ?? 'standard',
      termsAccepted: Boolean(parsed.termsAccepted),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveAnonDraft(draft: AnonymousDraftState): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...draft, updatedAt: new Date().toISOString() }));
  } catch {
    /* ignore storage errors */
  }
}

export function clearAnonDraft(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function hasResumableDraft(draft: AnonymousDraftState | null): boolean {
  if (!draft) return false;
  return Boolean(draft.description.trim() || draft.category);
}
