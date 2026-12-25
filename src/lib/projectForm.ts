import { ApiError } from '../services/apiClient';
import { getPrdCategory, type PrdCategorySlug } from '../config/prdCategories';

const URL_RE = /^https?:\/\/[^\s.]+\.\S+$/i;

export const BRIEF_FIELD_CLS = (hasError?: boolean) =>
  `w-full min-h-[44px] bg-stone-50 dark:bg-zinc-900/60 border rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 transition-colors ${
    hasError
      ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
      : 'border-stone-300 dark:border-zinc-700 focus:border-[#EE6B50] focus:ring-[#EE6B50]/20'
  }`;

export function validateBriefFields(
  slug: PrdCategorySlug,
  description: string,
  categoryAnswers: Record<string, string | string[]>,
  additionalNotes: string,
): Record<string, string> {
  const errs: Record<string, string> = {};
  const descLen = description.trim().length;
  const minLen = slug === 'other' ? 50 : 30;

  if (descLen < minLen) {
    errs.description =
      slug === 'other'
        ? `Please share at least 50 characters so your Coordinator can quote accurately (${descLen}/50).`
        : `Please write at least 30 characters describing what you need (${descLen}/30).`;
  } else if (descLen > 3000) {
    errs.description = 'Description cannot exceed 3000 characters.';
  }

  if (additionalNotes.length > 1000) {
    errs.additionalNotes = 'Additional notes cannot exceed 1000 characters.';
  }

  const activeCategory = getPrdCategory(slug);
  for (const q of activeCategory.questions) {
    const val = categoryAnswers[q.key];
    const str = typeof val === 'string' ? val.trim() : '';
    const arr = Array.isArray(val) ? val : [];

    if (q.required) {
      if (q.type === 'multi_select') {
        if (arr.length === 0) errs[q.key] = `Select at least one option for "${q.label}".`;
      } else if (!str) {
        errs[q.key] = `Please answer "${q.label}".`;
      }
    }
    if (q.type === 'url' && str && !URL_RE.test(str)) {
      errs[q.key] = 'Enter a valid link starting with http:// or https://.';
    }
    if (q.type === 'number' && str && (!Number.isFinite(Number(str)) || Number(str) < (q.min ?? 1))) {
      errs[q.key] = `Enter a number of at least ${q.min ?? 1}.`;
    }
  }

  return errs;
}

export interface ParsedSubmissionErrors {
  questionErrors: Record<string, string>;
  timingErrors: { timing?: string; customDate?: string; urgency?: string };
  agreementError: string | null;
  categoryError: string | null;
  targetStep: 1 | 2 | 3 | 4 | null;
}

/**
 * Extracts `400: errors: [{ field, reason }]` from `ApiError.body.errors` into inline field slots.
 */
export function parseApiValidationErrors(err: unknown): ParsedSubmissionErrors {
  const questionErrors: Record<string, string> = {};
  const timingErrors: { timing?: string; customDate?: string; urgency?: string } = {};
  let agreementError: string | null = null;
  let categoryError: string | null = null;

  if (!(err instanceof ApiError)) {
    return { questionErrors, timingErrors, agreementError, categoryError, targetStep: null };
  }

  const rawList = Array.isArray(err.body?.errors) ? err.body.errors : err.fieldErrors;
  const entries = rawList.filter(
    (e): e is { field: string; reason: string } =>
      Boolean(e && typeof e === 'object' && typeof (e as { field?: unknown }).field === 'string' && typeof (e as { reason?: unknown }).reason === 'string'),
  );

  for (const { field, reason } of entries) {
    const cleanField = field.trim();
    const cleanReason = reason.trim();
    if (!cleanField || !cleanReason) continue;

    if (cleanField === 'category') {
      categoryError = cleanReason;
    } else if (cleanField === 'description') {
      questionErrors.description = cleanReason;
    } else if (cleanField === 'extraNotes' || cleanField === 'additionalNotes') {
      questionErrors.additionalNotes = cleanReason;
    } else if (cleanField === 'fileIds') {
      questionErrors.files = cleanReason;
    } else if (cleanField.startsWith('answers.')) {
      questionErrors[cleanField.slice('answers.'.length)] = cleanReason;
    } else if (cleanField === 'answers') {
      questionErrors.answers = cleanReason;
    } else if (cleanField === 'timing') {
      timingErrors.timing = cleanReason;
    } else if (cleanField === 'customDate') {
      timingErrors.customDate = cleanReason;
    } else if (cleanField === 'urgency') {
      timingErrors.urgency = cleanReason;
    } else if (cleanField === 'agreement' || cleanField.startsWith('agreement.')) {
      agreementError = cleanReason;
    } else {
      questionErrors[cleanField] = cleanReason;
    }
  }

  let targetStep: 1 | 2 | 3 | 4 | null = null;
  if (categoryError) targetStep = 1;
  else if (Object.keys(questionErrors).length > 0) targetStep = 2;
  else if (timingErrors.timing || timingErrors.customDate || timingErrors.urgency) targetStep = 3;
  else if (agreementError) targetStep = 4;

  return { questionErrors, timingErrors, agreementError, categoryError, targetStep };
}

/** Normalizes mixed backend answer values into form state (`string | string[]`). */
export function normalizeAnswersRecord(raw: Record<string, unknown> | undefined | null): Record<string, string | string[]> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (Array.isArray(v)) out[k] = v.map(String);
    else if (typeof v === 'string') out[k] = v;
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = String(v);
  }
  return out;
}
