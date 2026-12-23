/*
 * AssignX PRD Section 8 Submission Flow:
 * Public from Step 1 through Step 4 (Review). Account creation and OTP happen at Steps 5-6 (skipped if signed in).
 * No client budget fields, no login wall upfront, dynamic per-category question sets from src/config/prdCategories.ts.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Select } from '../../components/common/Select';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  Paperclip,
  UploadCloud,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNavigation } from '../../context/NavigationContext';
import { PublicHeader } from '../../components/common/PublicHeader';
import { PublicFooter } from '../../components/common/PublicFooter';
import { CategoryIcon } from '../../components/common/CategoryIcon';
import { OtpInput } from '../../components/common/OtpInput';
import { ClientAccountFields, CrossSurfaceNotice } from '../../components/auth/ClientAccountFields';
import {
  INITIAL_ACCOUNT_VALUES,
  toE164,
  validateAccountFields,
  type AccountFormValues,
} from '../../lib/accountValidation';
import {
  DEADLINE_QUICK_OPTIONS,
  PRD_CATEGORIES,
  URGENCY_TIERS,
  getPrdCategory,
  resolvePrdCategorySlug,
  toApiCategory,
  type CategoryQuestionField,
  type DeadlineQuickOption,
  type PrdCategorySlug,
  type UrgencyTier,
} from '../../config/prdCategories';
import { ATTACHMENT_ACCEPT, ATTACHMENT_LIMITS, validateAttachmentFiles } from '../../lib/attachments';
import {
  clearAnonDraft,
  createEmptyDraft,
  loadAnonDraft,
  saveAnonDraft,
  type AnonymousDraftState,
} from '../../lib/draftFlow';
import { localToday } from '../../lib/dates';
import { usePrefersReducedMotion } from '../../lib/motion';
import { descriptionLengthBand, track } from '../../lib/analytics';
import { authService, errorMessage, formatBytes, formatDate, workService, type AttachmentInput } from '../../services';
import { BRIEF_CATEGORY_PREFIX } from '../../services/mappers';
import type { ProjectAttachment } from '../../types';

const RESEND_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;
const CROSS_SURFACE_MSG =
  'This email is already registered on our expert platform. Please use a different email, or contact support if you think this is a mistake.';

const URL_RE = /^https?:\/\/[^\s.]+\.\S+$/i;

function toLocalDateInput(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function computeDeadlineIso(option: DeadlineQuickOption, customDate?: string): string | undefined {
  const now = new Date();
  if (option === 'none') return undefined;
  if (option === '24h') {
    return toLocalDateInput(new Date(now.getTime() + 24 * 3600 * 1000));
  }
  if (option === '2_3_days') {
    return toLocalDateInput(new Date(now.getTime() + 3 * 24 * 3600 * 1000));
  }
  if (option === '1_week') {
    return toLocalDateInput(new Date(now.getTime() + 7 * 24 * 3600 * 1000));
  }
  return customDate || undefined;
}

function timelineLabel(option: DeadlineQuickOption, customDate?: string): string {
  if (option === 'custom' && customDate) return `By ${formatDate(customDate)}`;
  return DEADLINE_QUICK_OPTIONS.find((o) => o.value === option)?.label ?? 'No fixed deadline';
}

function buildDetailedBrief(
  categorySlug: PrdCategorySlug,
  description: string,
  answers: Record<string, string | string[]>,
  additionalNotes: string,
  urgency: UrgencyTier,
  deadlineOption: DeadlineQuickOption,
  customDate?: string,
): string {
  const cat = getPrdCategory(categorySlug);
  const lines: string[] = [description.trim()];
  // The backend enum has no Research category yet (DM-001), so the PRD category is written into the brief
  // and read back by mapProject. It also tells the Coordinator which category the client picked.
  lines.push('', `${BRIEF_CATEGORY_PREFIX}${cat.label}`);
  if (cat.questions.length > 0) {
    const qaLines: string[] = [];
    for (const q of cat.questions) {
      const val = answers[q.key];
      const text = Array.isArray(val) ? val.join(', ') : (val ?? '').trim();
      if (text) qaLines.push(`${q.label}: ${text}`);
      const linkKey = `${q.key}__link`;
      const linkVal = typeof answers[linkKey] === 'string' ? (answers[linkKey] as string).trim() : '';
      if (linkVal) qaLines.push(`${q.label} (link): ${linkVal}`);
    }
    if (qaLines.length) {
      lines.push('', 'Category details:', ...qaLines);
    }
  }
  lines.push('', `Urgency: ${URGENCY_TIERS.find((u) => u.value === urgency)?.label ?? urgency}`);
  lines.push(`Target timing: ${timelineLabel(deadlineOption, customDate)}`);
  if (additionalNotes.trim()) {
    lines.push('', `Additional notes: ${additionalNotes.trim()}`);
  }
  return lines.join('\n');
}

function deriveTitle(description: string, categorySlug: PrdCategorySlug): string {
  const firstSentence = description.trim().split(/[\n.!?]/)[0]?.trim() ?? '';
  if (firstSentence.length >= 4 && firstSentence.length <= 80) return firstSentence;
  if (firstSentence.length > 80) return `${firstSentence.slice(0, 77).trim()}...`;
  return `${getPrdCategory(categorySlug).label} task`;
}

interface LocalQueuedFile {
  id: string;
  file: File;
  attachment: ProjectAttachment;
  uploadedInput?: AttachmentInput;
}

const fieldCls = (hasError?: boolean) =>
  `w-full min-h-[44px] bg-stone-50 dark:bg-zinc-900/60 border rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 transition-colors ${
    hasError
      ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
      : 'border-stone-300 dark:border-zinc-700 focus:border-[#EE6B50] focus:ring-[#EE6B50]/20'
  }`;

/** Question types that need a full row; the rest sit two to a row on wider screens. */
const WIDE_QUESTION_TYPES = new Set<string>(['textarea', 'multi_select', 'text_with_upload', 'yes_upload', 'yes_upload_or_link']);

export const CreateWorkFlow: React.FC<{ inApp?: boolean }> = ({ inApp = false }) => {
  const { isLoggedIn, completeSignIn, rememberProject } = useApp();
  const { currentRoute, routeState, navigate, clearRouteState } = useNavigation();
  const reducedMotion = usePrefersReducedMotion();

  const preselectedSlug = resolvePrdCategorySlug(
    (routeState?.category as string | undefined) ?? currentRoute.query.category,
  );
  const heroInitialPrompt = typeof routeState?.initialPrompt === 'string' ? routeState.initialPrompt : '';
  const shouldResume = currentRoute.query.resume === '1';

  const [draft, setDraft] = useState<AnonymousDraftState>(() => {
    const existing = loadAnonDraft();
    if (heroInitialPrompt.trim()) {
      return createEmptyDraft({
        description: heroInitialPrompt.trim(),
        category: preselectedSlug ?? undefined,
        wasPreselected: Boolean(preselectedSlug),
        currentStep: 1,
      });
    }
    if (shouldResume && existing) {
      // A signed-in client never sees the account steps, so a saved step 5 or 6 resumes at Review.
      return isLoggedIn && existing.currentStep > 4 ? { ...existing, currentStep: 4 } : existing;
    }
    if (preselectedSlug) {
      return createEmptyDraft({
        category: preselectedSlug,
        wasPreselected: true,
        currentStep: 1,
      });
    }
    return existing ?? createEmptyDraft();
  });

  const [queuedFiles, setQueuedFiles] = useState<LocalQueuedFile[]>([]);
  const [questionErrors, setQuestionErrors] = useState<Record<string, string>>({});
  const [stepError, setStepError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Step 5 & 6 (Account creation & OTP)
  const [account, setAccount] = useState<AccountFormValues>(INITIAL_ACCOUNT_VALUES);
  const [accountErrors, setAccountErrors] = useState<Partial<Record<keyof AccountFormValues, string>>>({});
  const [crossSurfaceError, setCrossSurfaceError] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [failedOtpAttempts, setFailedOtpAttempts] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [signupToken, setSignupToken] = useState<string | undefined>(undefined);
  /**
   * True once the guest has verified their email in this flow. The account steps stay on screen after
   * sign-in so a failed submit keeps its error and can be retried (AXN-04).
   */
  const [verifiedInFlow, setVerifiedInFlow] = useState(false);
  const showAccountSteps = !isLoggedIn || verifiedInFlow;

  // The hero prompt is read once at mount; drop it so a later render can never reset the draft (AXN-04).
  useEffect(() => {
    if (heroInitialPrompt) clearRouteState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const submitKeyRef = useRef<string | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const latestDraftRef = useRef(draft);
  const uploadedMapRef = useRef<Map<string, AttachmentInput>>(new Map());

  useEffect(() => {
    latestDraftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    const start = Date.now();
    startedAtRef.current = start;
    return () => {
      if (!submittedRef.current) {
        const seconds = Math.max(1, Math.round((Date.now() - start) / 1000));
        track('submission_abandoned', {
          last_step: latestDraftRef.current.currentStep,
          seconds_spent: seconds,
          category: latestDraftRef.current.category,
        });
      }
    };
  }, []);

  // Persist local anonymous draft from step 1 onward
  useEffect(() => {
    saveAnonDraft(draft);
  }, [draft]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendIn]);

  const activeCategory = getPrdCategory(draft.category ?? 'other');
  const visibleStepLabels = useMemo(
    () =>
      showAccountSteps
        ? ['Category', 'Questions', 'Timing', 'Review', 'Your details', 'Verify email']
        : ['Category', 'Questions', 'Timing', 'Review'],
    [showAccountSteps],
  );

  const updateDraft = (patch: Partial<AnonymousDraftState>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleCategorySelect = (slug: PrdCategorySlug) => {
    setStepError(null);
    setQuestionErrors({});
    const changed = draft.category && draft.category !== slug;
    track('category_selected', {
      category: slug,
      was_preselected: Boolean(draft.wasPreselected && draft.category === slug),
    });
    track('submission_step_completed', { step: 1, category: slug });

    setDraft((prev) => ({
      ...prev,
      category: slug,
      // FR-SU-011: changing category clears category-specific answers while preserving description, files, and timeline
      categoryAnswers: changed ? {} : prev.categoryAnswers,
      currentStep: 2,
    }));
  };

  const setAnswer = (key: string, value: string | string[]) => {
    setQuestionErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setDraft((prev) => ({
      ...prev,
      categoryAnswers: { ...prev.categoryAnswers, [key]: value },
    }));
  };

  const toggleMultiOption = (key: string, option: string) => {
    const current = Array.isArray(draft.categoryAnswers[key]) ? (draft.categoryAnswers[key] as string[]) : [];
    const next = current.includes(option) ? current.filter((o) => o !== option) : [...current, option];
    setAnswer(key, next);
  };

  const addFiles = async (incoming: File[]) => {
    if (!incoming.length) return;
    const existingCount = queuedFiles.length + draft.attachments.length;
    const existingBytes =
      queuedFiles.reduce((s, f) => s + f.file.size, 0) +
      draft.attachments.reduce((s, a) => s + a.sizeBytes, 0);

    const { accepted, error } = await validateAttachmentFiles(incoming, existingCount, existingBytes);
    setStepError(error);
    if (!accepted.length) return;

    const added: LocalQueuedFile[] = accepted.map((file, idx) => ({
      id: `local-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      attachment: {
        id: `local-${Date.now()}-${idx}`,
        name: file.name,
        type: file.type,
        sizeBytes: file.size,
        url: null,
      },
    }));
    setQueuedFiles((prev) => [...prev, ...added]);
  };

  const removeQueuedFile = (id: string) => {
    setQueuedFiles((prev) => prev.filter((f) => f.id !== id));
    setStepError(null);
  };

  const validateStep2 = (): boolean => {
    const errs: Record<string, string> = {};
    const slug = draft.category ?? 'other';
    const descLen = draft.description.trim().length;

    if (slug === 'other') {
      if (descLen < 50) {
        errs.description = `Please share at least 50 characters so your Coordinator can quote accurately (${descLen}/50).`;
      } else if (descLen > 3000) {
        errs.description = 'Description cannot exceed 3000 characters.';
      }
    } else {
      if (descLen < 30) {
        errs.description = `Please write at least 30 characters describing what you need (${descLen}/30).`;
      } else if (descLen > 3000) {
        errs.description = 'Description cannot exceed 3000 characters.';
      }
    }

    if (draft.additionalNotes.length > 1000) {
      errs.additionalNotes = 'Additional notes cannot exceed 1000 characters.';
    }

    for (const q of activeCategory.questions) {
      const val = draft.categoryAnswers[q.key];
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

    setQuestionErrors(errs);
    if (Object.keys(errs).length > 0) {
      setStepError('Please fix the highlighted fields before continuing.');
      return false;
    }
    setStepError(null);
    return true;
  };

  const goStep2Next = () => {
    if (!validateStep2()) return;
    track('submission_step_completed', { step: 2, category: draft.category });
    updateDraft({ currentStep: 3 });
  };

  const goStep3Next = () => {
    if (draft.deadlineOption === 'custom' && !draft.deadlineDate) {
      setStepError('Pick a target date or choose another timing option.');
      return;
    }
    setStepError(null);
    track('urgency_selected', { tier: draft.urgency });
    track('submission_step_completed', { step: 3, category: draft.category });
    updateDraft({ currentStep: 4 });
  };

  const submitProjectToBackend = async (): Promise<void> => {
    const slug = draft.category ?? 'other';
    const uploadedInputs: AttachmentInput[] = [];

    for (const item of queuedFiles) {
      const existing = uploadedMapRef.current.get(item.id);
      if (existing) {
        uploadedInputs.push(existing);
      } else {
        const res = await workService.uploadAttachment(item.file);
        uploadedMapRef.current.set(item.id, res.input);
        uploadedInputs.push(res.input);
      }
    }

    if (!submitKeyRef.current) {
      submitKeyRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sub-${Date.now()}`;
    }

    const timelineType: 'asap' | 'deadline' | 'flexible' =
      draft.deadlineOption === 'none'
        ? 'flexible'
        : draft.deadlineOption === '24h'
          ? 'asap'
          : 'deadline';

    const deadlineDate = computeDeadlineIso(draft.deadlineOption, draft.deadlineDate);
    const detailedDescription = buildDetailedBrief(
      slug,
      draft.description,
      draft.categoryAnswers,
      draft.additionalNotes,
      draft.urgency,
      draft.deadlineOption,
      draft.deadlineDate,
    );

    const project = await workService.createWorkRequest(
      {
        outcomeDescription: draft.description.trim(),
        category: toApiCategory(slug, draft.categoryAnswers),
        title: deriveTitle(draft.description, slug),
        detailedDescription,
        additionalNotes: draft.additionalNotes.trim() || undefined,
        attachments: uploadedInputs.length ? uploadedInputs : undefined,
        timelineType,
        deadlineDate,
        // Urgency is written into detailedDescription above. CreateWorkRequestDto has no `urgency`
        // field, and the backend rejects unknown fields (AXN-01). DM-001 / SUB-004 add it.
        deadlineText: timelineLabel(draft.deadlineOption, draft.deadlineDate),
      },
      submitKeyRef.current,
    );

    track('task_submitted', {
      category: slug,
      urgency: draft.urgency,
      attachment_count: uploadedInputs.length,
      has_deadline: draft.deadlineOption !== 'none',
      description_length_band: descriptionLengthBand(draft.description.trim().length),
    });

    submittedRef.current = true;
    clearAnonDraft();
    rememberProject(project);
    navigate(`/work/${encodeURIComponent(project.id)}`);
  };

  const handleReviewContinue = async () => {
    if (!draft.termsAccepted) {
      setStepError('Please agree to the Terms of Service and Refund Policy before continuing.');
      return;
    }
    setStepError(null);
    track('submission_step_completed', { step: 4, category: draft.category });

    if (isLoggedIn) {
      setBusy(true);
      try {
        await submitProjectToBackend();
      } catch (err) {
        setStepError(errorMessage(err, 'Could not submit your task right now. Please try again.'));
      } finally {
        setBusy(false);
      }
      return;
    }

    updateDraft({ currentStep: 5 });
  };

  /** True when the email or phone belongs to a doer or staff account. Throws if the check fails (fail closed). */
  const checkCrossSurface = async (opts: { email?: string; phoneE164?: string }): Promise<boolean> => {
    const res = await authService.checkIdentity(opts);
    if (res.conflict) {
      setCrossSurfaceError(CROSS_SURFACE_MSG);
      track('signup_blocked', { reason: 'cross_surface' });
      return true;
    }
    return false;
  };

  /** Early check on blur. Errors are ignored here; the submit runs the check again and fails closed. */
  const checkCrossSurfaceQuietly = (opts: { email?: string; phoneE164?: string }) => {
    checkCrossSurface(opts).catch(() => undefined);
  };

  const handleStep5Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);
    setCrossSurfaceError(null);

    const errs = validateAccountFields(account);
    if (Object.keys(errs).length > 0) {
      setAccountErrors(errs);
      if (errs.dateOfBirth === 'You must be 18 or over to use AssignX.') {
        track('signup_blocked', { reason: 'age' });
      }
      return;
    }
    setAccountErrors({});

    const cleanEmail = account.email.trim().toLowerCase();
    const e164 = toE164(account.dialCode, account.phoneNumber);

    setBusy(true);
    try {
      const blocked = await checkCrossSurface({ email: cleanEmail, phoneE164: e164 });
      if (blocked) return;

      await authService.requestCode(cleanEmail, 'LOGIN');
      track('submission_step_completed', { step: 5, category: draft.category });
      setOtpCode('');
      setFailedOtpAttempts(0);
      setResendIn(RESEND_SECONDS);
      updateDraft({ currentStep: 6 });
    } catch (err) {
      setStepError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleOtpComplete = async (submittedCode: string) => {
    if (busy || failedOtpAttempts >= MAX_OTP_ATTEMPTS) return;
    if (!/^\d{6}$/.test(submittedCode)) {
      setStepError('Enter the 6-digit code.');
      return;
    }

    const cleanEmail = account.email.trim().toLowerCase();
    const e164 = toE164(account.dialCode, account.phoneNumber);
    setBusy(true);
    setStepError(null);

    let needsRegistration = false;
    try {
      const codeResult = await authService.verifyCode(cleanEmail, submittedCode, 'LOGIN');
      if (codeResult.kind === 'wrong_surface') {
        setCrossSurfaceError(CROSS_SURFACE_MSG);
        track('signup_blocked', { reason: 'cross_surface' });
        setBusy(false);
        return;
      }
      if (codeResult.kind === 'signed_in') {
        setVerifiedInFlow(true);
        completeSignIn(codeResult.user);
      } else {
        needsRegistration = true;
        setSignupToken(codeResult.signupToken);
      }
    } catch (err) {
      const msg = errorMessage(err, 'That code did not match. Please try again.');
      if (/expert platform|doer|another surface/i.test(msg)) {
        setCrossSurfaceError(CROSS_SURFACE_MSG);
        track('signup_blocked', { reason: 'cross_surface' });
      } else {
        const nextAttempts = failedOtpAttempts + 1;
        setFailedOtpAttempts(nextAttempts);
        setOtpCode('');
        setShakeKey((k) => k + 1);
        setStepError(
          nextAttempts >= MAX_OTP_ATTEMPTS
            ? 'Too many failed attempts. Request a new code to try again.'
            : msg,
        );
      }
      setBusy(false);
      return;
    }

    try {
      if (needsRegistration) {
        const acquisitionSource =
          account.acquisitionSource === 'Other'
            ? account.acquisitionOther.trim() || 'Other'
            : account.acquisitionSource || undefined;

        const user = await authService.register(
          {
            email: cleanEmail,
            fullName: account.fullName.trim(),
            phoneE164: e164,
            dateOfBirth: account.dateOfBirth,
            segment: account.segment || undefined,
            businessName:
              account.segment === 'business' || account.segment === 'agency'
                ? account.businessName.trim() || undefined
                : undefined,
            acquisitionSource,
            notOnWhatsapp: account.notOnWhatsApp,
          },
          { signupToken },
        );
        track('account_created', {
          segment: account.segment || undefined,
          acquisition_source: acquisitionSource,
          has_whatsapp: !account.notOnWhatsApp,
        });
        setVerifiedInFlow(true);
        completeSignIn(user);
      }

      track('submission_step_completed', { step: 6, category: draft.category });
      await submitProjectToBackend();
    } catch (err) {
      const msg = errorMessage(err, 'Could not complete your request. Please try again.');
      if (/expert platform|doer|another surface/i.test(msg)) {
        setCrossSurfaceError(CROSS_SURFACE_MSG);
        track('signup_blocked', { reason: 'cross_surface' });
      } else {
        setStepError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  /** Retry after the guest is already signed in: the code is used up, so only the submit runs again. */
  const retrySubmitAfterSignIn = async () => {
    if (busy) return;
    setBusy(true);
    setStepError(null);
    try {
      await submitProjectToBackend();
    } catch (err) {
      setStepError(errorMessage(err, 'Could not submit your task right now. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const resendOtp = async () => {
    if (resendIn > 0 || busy) return;
    setBusy(true);
    setStepError(null);
    try {
      await authService.requestCode(account.email.trim().toLowerCase(), 'LOGIN');
      setFailedOtpAttempts(0);
      setOtpCode('');
      setResendIn(RESEND_SECONDS);
    } catch (err) {
      setStepError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const renderQuestionField = (q: CategoryQuestionField) => {
    const val = draft.categoryAnswers[q.key];
    const strVal = typeof val === 'string' ? val : '';
    const arrVal = Array.isArray(val) ? val : [];
    const err = questionErrors[q.key];
    const errId = `q-${q.key}-err`;

    return (
      <div key={q.key} className={`space-y-1.5 ${WIDE_QUESTION_TYPES.has(q.type) ? 'md:col-span-2' : ''}`}>
        <label htmlFor={`q-${q.key}`} className="block text-sm font-semibold text-slate-900 dark:text-white">
          {q.label} {q.required && <span className="text-rose-600">*</span>}
        </label>
        {q.helpText && <p className="text-xs text-slate-500 dark:text-zinc-400">{q.helpText}</p>}

        {q.type === 'select' && (
          <Select
            id={`q-${q.key}`}
            value={strVal}
            onChange={(v) => setAnswer(q.key, v)}
            invalid={Boolean(err)}
            aria-describedby={err ? errId : undefined}
            placeholder="Select an option"
            options={[{ value: '', label: 'Select an option' }, ...(q.options ?? []).map((opt) => ({ value: opt, label: opt }))]}
          />
        )}

        {q.type === 'multi_select' && (
          <div id={`q-${q.key}`} className="flex flex-wrap gap-2" role="group" aria-label={q.label}>
            {(q.options ?? []).map((opt) => {
              const selected = arrVal.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleMultiOption(q.key, opt)}
                  aria-pressed={selected}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#EE6B50] border-[#EE6B50] text-white'
                      : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 hover:border-slate-400'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {(q.type === 'yes_no' || q.type === 'yes_no_unsure') && (
          <div id={`q-${q.key}`} className="flex flex-wrap gap-2" role="group" aria-label={q.label}>
            {(q.type === 'yes_no' ? ['Yes', 'No'] : ['Yes', 'No', 'Not sure']).map((opt) => {
              const selected = strVal === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setAnswer(q.key, opt)}
                  aria-pressed={selected}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                      : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {q.type === 'yes_upload' && (
          <div className="space-y-2">
            <div id={`q-${q.key}`} className="flex flex-wrap gap-2">
              {['Yes', 'No'].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setAnswer(q.key, opt)}
                  aria-pressed={strVal === opt}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                    strVal === opt
                      ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                      : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            {strVal === 'Yes' && (
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Attach your file in the reference files box below.
              </p>
            )}
          </div>
        )}

        {q.type === 'yes_upload_or_link' && (
          <div className="space-y-2.5">
            <div id={`q-${q.key}`} className="flex flex-wrap gap-2">
              {(q.options ?? ['Yes', 'No, we need to source it']).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setAnswer(q.key, opt)}
                  aria-pressed={strVal === opt}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                    strVal === opt
                      ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                      : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            {strVal === 'Yes' && (
              <input
                type="url"
                value={typeof draft.categoryAnswers[`${q.key}__link`] === 'string' ? (draft.categoryAnswers[`${q.key}__link`] as string) : ''}
                onChange={(e) => setAnswer(`${q.key}__link`, e.target.value)}
                placeholder="Paste a Drive/Dropbox link or attach files below"
                className={fieldCls(false)}
              />
            )}
          </div>
        )}

        {(q.type === 'text' || q.type === 'url' || q.type === 'number' || q.type === 'text_with_upload') && (
          <>
            <input
              id={`q-${q.key}`}
              type={q.type === 'number' ? 'number' : q.type === 'url' ? 'url' : 'text'}
              min={q.min}
              maxLength={q.maxLength}
              value={strVal}
              onChange={(e) => setAnswer(q.key, e.target.value)}
              placeholder={q.placeholder}
              aria-invalid={err ? 'true' : undefined}
              aria-describedby={err ? errId : undefined}
              className={fieldCls(Boolean(err))}
            />
            {q.type === 'text_with_upload' && (
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                You can also attach reference files in the upload section below.
              </p>
            )}
          </>
        )}

        {q.type === 'textarea' && (
          <textarea
            id={`q-${q.key}`}
            rows={4}
            maxLength={q.maxLength}
            value={strVal}
            onChange={(e) => setAnswer(q.key, e.target.value)}
            placeholder={q.placeholder}
            aria-invalid={err ? 'true' : undefined}
            aria-describedby={err ? errId : undefined}
            className={fieldCls(Boolean(err))}
          />
        )}

        {err && (
          <p id={errId} role="alert" aria-live="polite" className="text-xs text-rose-600 dark:text-rose-400">
            {err}
          </p>
        )}
      </div>
    );
  };

  const totalFiles = queuedFiles.length + draft.attachments.length;

  const content = (
    <div
      className={`mx-auto w-full ${
        // In the dashboard shell the layout already pads the page; use the room it gives.
        inApp ? 'max-w-6xl py-4 sm:py-6' : 'max-w-5xl px-4 sm:px-6 py-6 sm:py-10'
      }`}
    >
      {/* Progress step indicator */}
      <nav aria-label="Submission progress" className="mb-6">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-400 mb-2">
          <span className="font-semibold text-slate-900 dark:text-white">
            Step {Math.min(draft.currentStep, visibleStepLabels.length)} of {visibleStepLabels.length}:{' '}
            {visibleStepLabels[Math.min(draft.currentStep, visibleStepLabels.length) - 1]}
          </span>
          {showAccountSteps && !isLoggedIn && (
            <span>No account needed until the final step</span>
          )}
        </div>
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${visibleStepLabels.length}, minmax(0, 1fr))` }}>
          {visibleStepLabels.map((label, idx) => {
            const stepNum = (idx + 1) as AnonymousDraftState['currentStep'];
            const done = draft.currentStep > stepNum;
            const active = draft.currentStep === stepNum;
            return (
              <button
                key={label}
                type="button"
                disabled={!done}
                onClick={() => {
                  if (done) {
                    setStepError(null);
                    updateDraft({ currentStep: stepNum });
                  }
                }}
                aria-label={label}
                className={`h-2 rounded-full transition-colors ${
                  done
                    ? 'bg-emerald-500 cursor-pointer'
                    : active
                      ? 'bg-[#EE6B50]'
                      : 'bg-slate-200 dark:bg-zinc-800 cursor-default'
                }`}
              />
            );
          })}
        </div>
      </nav>

      {stepError && (
        <div role="alert" aria-live="polite" className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-sm text-rose-700 dark:text-rose-300">
          {stepError}
        </div>
      )}

      {/* STEP 1: Category Selection (PRD 8.2) */}
      {draft.currentStep === 1 && (
        <section className="space-y-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
              Which of these fits best?
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-400">
              Review or refine your request below, then pick a category to continue.
            </p>
          </div>

          <div>
            <label htmlFor="step1-hero-desc" className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              What do you need done
            </label>
            <textarea
              id="step1-hero-desc"
              rows={3}
              maxLength={3000}
              value={draft.description}
              onChange={(e) => updateDraft({ description: e.target.value })}
              placeholder="Describe what you need done in plain words..."
              className={fieldCls(false)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {PRD_CATEGORIES.map((cat) => {
              const selected = draft.category === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => handleCategorySelect(cat.slug)}
                  aria-pressed={selected}
                  className={`min-h-[44px] text-left p-4 rounded-2xl border bg-white dark:bg-[#121216] transition-all cursor-pointer flex items-start gap-3.5 ${
                    reducedMotion ? '' : 'hover:-translate-y-0.5'
                  } ${
                    selected
                      ? 'border-[#EE6B50] ring-2 ring-[#EE6B50]/25 shadow-md'
                      : 'border-stone-200 dark:border-zinc-800 hover:border-stone-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: cat.bgColor, color: cat.color }}
                  >
                    <CategoryIcon category={cat.slug} size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-slate-950 dark:text-white">{cat.label}</span>
                    <span className="mt-1 block text-xs text-slate-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                      {cat.descriptor}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* STEP 2: Category Question Set (PRD 8.3) */}
      {draft.currentStep === 2 && (
        <section className="space-y-6 bg-white dark:bg-[#121216] border border-stone-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-200 dark:border-zinc-800">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#D95236] dark:text-[#FA795C]">
                {activeCategory.label}
              </span>
              <h1 className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
                Tell us about your task
              </h1>
            </div>
            <button
              type="button"
              onClick={() => {
                setStepError(null);
                updateDraft({ currentStep: 1 });
              }}
              className="min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white underline cursor-pointer"
            >
              Change category
            </button>
          </div>

          <div className="space-y-5">
            {/* Common / Something Else primary description */}
            <div>
              <label htmlFor="step2-desc" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1">
                {activeCategory.slug === 'other' ? 'Tell us everything' : 'What do you need done'}{' '}
                <span className="text-rose-600">*</span>
              </label>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mb-2">
                {activeCategory.slug === 'other'
                  ? 'The more detail you give, the more accurate your quote will be (at least 50 characters).'
                  : 'Include goals, context, and what a good finished result looks like (30 to 3000 characters).'}
              </p>
              <textarea
                id="step2-desc"
                rows={4}
                maxLength={3000}
                value={draft.description}
                onChange={(e) => {
                  setQuestionErrors((prev) => {
                    if (!prev.description) return prev;
                    const next = { ...prev };
                    delete next.description;
                    return next;
                  });
                  updateDraft({ description: e.target.value });
                }}
                aria-invalid={questionErrors.description ? 'true' : undefined}
                aria-describedby={questionErrors.description ? 'step2-desc-err' : undefined}
                className={fieldCls(Boolean(questionErrors.description))}
              />
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                <span>{draft.description.trim().length} / 3000 characters</span>
                {questionErrors.description && (
                  <span id="step2-desc-err" role="alert" className="text-rose-600 dark:text-rose-400 font-medium">
                    {questionErrors.description}
                  </span>
                )}
              </div>
            </div>

            {/* Category-specific questions rendered from config */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-5">
              {activeCategory.questions.map(renderQuestionField)}
            </div>

            {/* Reference files (Max 8 files, 25 MB each, 100 MB total) */}
            <div>
              <label className="block text-sm font-semibold text-slate-900 dark:text-white mb-1">
                {activeCategory.slug === 'other' ? 'Files that help explain it' : 'Reference files'}
              </label>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mb-2">
                Optional. Up to {ATTACHMENT_LIMITS.maxFiles} files, 25 MB each, 100 MB total.
              </p>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  addFiles(Array.from(e.dataTransfer.files));
                }}
                className={`border-2 border-dashed rounded-2xl p-5 text-center transition-colors ${
                  isDragging
                    ? 'border-[#EE6B50] bg-orange-50/50 dark:bg-orange-950/20'
                    : 'border-stone-300 dark:border-zinc-700 bg-stone-50/60 dark:bg-zinc-900/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={ATTACHMENT_ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    addFiles(Array.from(e.target.files ?? []));
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                />
                <UploadCloud className="w-6 h-6 mx-auto text-slate-400" />
                <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-zinc-300">
                  Drag and drop files here, or{' '}
                  <button
                    type="button"
                    disabled={totalFiles >= ATTACHMENT_LIMITS.maxFiles}
                    onClick={() => fileInputRef.current?.click()}
                    className="font-semibold text-[#D95236] dark:text-[#FA795C] underline cursor-pointer disabled:opacity-50"
                  >
                    browse files
                  </button>
                </p>
              </div>

              {queuedFiles.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {queuedFiles.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs sm:text-sm"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate font-medium text-slate-800 dark:text-zinc-200">{item.file.name}</span>
                        <span className="text-slate-500 shrink-0">({formatBytes(item.file.size)})</span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.file.name}`}
                        onClick={() => removeQueuedFile(item.id)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {activeCategory.slug !== 'other' && (
              <div>
                <label htmlFor="step2-notes" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  Anything else we should know
                </label>
                <textarea
                  id="step2-notes"
                  rows={2}
                  maxLength={1000}
                  value={draft.additionalNotes}
                  onChange={(e) => updateDraft({ additionalNotes: e.target.value })}
                  placeholder="Optional constraints, preferences, or context (up to 1000 characters)"
                  className={fieldCls(Boolean(questionErrors.additionalNotes))}
                />
                {questionErrors.additionalNotes && (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {questionErrors.additionalNotes}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setStepError(null);
                updateDraft({ currentStep: 1 });
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-stone-300 dark:border-zinc-700 text-sm font-semibold text-slate-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={goStep2Next}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 cursor-pointer shadow-xs"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: Timeline & Urgency (PRD 8.4) */}
      {draft.currentStep === 3 && (
        <section className="space-y-6 bg-white dark:bg-[#121216] border border-stone-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
              Timeline and urgency
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Let your Coordinator know when you need this and how fast to prioritise it. You will receive one fixed quote before paying.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-semibold text-slate-900 dark:text-white">When do you need it</label>
            <div className="flex flex-wrap gap-2">
              {DEADLINE_QUICK_OPTIONS.map((opt) => {
                const selected = draft.deadlineOption === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateDraft({ deadlineOption: opt.value })}
                    aria-pressed={selected}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                        : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {draft.deadlineOption === 'custom' && (
              <div className="pt-2 max-w-xs">
                <label htmlFor="step3-custom-date" className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Target date
                </label>
                <input
                  id="step3-custom-date"
                  type="date"
                  min={localToday()}
                  value={draft.deadlineDate ?? ''}
                  onChange={(e) => updateDraft({ deadlineDate: e.target.value })}
                  className={fieldCls(false)}
                />
              </div>
            )}
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-semibold text-slate-900 dark:text-white">Urgency tier</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {URGENCY_TIERS.map((tier) => {
                const selected = draft.urgency === tier.value;
                return (
                  <button
                    key={tier.value}
                    type="button"
                    onClick={() => updateDraft({ urgency: tier.value })}
                    aria-pressed={selected}
                    className={`min-h-[44px] text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-[#EE6B50] ring-2 ring-[#EE6B50]/25 bg-orange-50/40 dark:bg-orange-950/20'
                        : 'border-stone-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-900/40 hover:border-stone-300'
                    }`}
                  >
                    <span className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-950 dark:text-white">{tier.label}</span>
                      {selected && <Check className="w-4 h-4 text-[#EE6B50]" />}
                    </span>
                    <span className="mt-1 block text-xs text-slate-600 dark:text-zinc-400">{tier.description}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setStepError(null);
                updateDraft({ currentStep: 2 });
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-stone-300 dark:border-zinc-700 text-sm font-semibold text-slate-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={goStep3Next}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 cursor-pointer shadow-xs"
            >
              <span>Review task</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 4: Review (PRD 8.5) */}
      {draft.currentStep === 4 && (
        <section className="space-y-6 bg-white dark:bg-[#121216] border border-stone-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">Review your request</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Check everything below before we prepare your fixed quote.
            </p>
          </div>

          <div className="space-y-4">
            <div className="p-4 rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50/60 dark:bg-zinc-900/40">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Category and brief
                </h2>
                <button
                  type="button"
                  onClick={() => updateDraft({ currentStep: 1 })}
                  className="text-xs font-semibold text-[#D95236] dark:text-[#FA795C] underline cursor-pointer"
                >
                  Edit
                </button>
              </div>
              <p className="text-sm font-bold text-slate-950 dark:text-white">{activeCategory.label}</p>
              <p className="mt-1.5 text-sm text-slate-700 dark:text-zinc-300 whitespace-pre-wrap">{draft.description}</p>
            </div>

            <div className="p-4 rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50/60 dark:bg-zinc-900/40">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Category answers and files
                </h2>
                <button
                  type="button"
                  onClick={() => updateDraft({ currentStep: 2 })}
                  className="text-xs font-semibold text-[#D95236] dark:text-[#FA795C] underline cursor-pointer"
                >
                  Edit
                </button>
              </div>
              {activeCategory.questions.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-zinc-400">Free-form brief provided.</p>
              ) : (
                <dl className="space-y-2 text-sm">
                  {activeCategory.questions.map((q) => {
                    const val = draft.categoryAnswers[q.key];
                    const formatted = Array.isArray(val) ? val.join(', ') : (val ?? '').trim();
                    if (!formatted) return null;
                    return (
                      <div key={q.key} className="flex flex-col sm:flex-row sm:justify-between gap-1">
                        <dt className="text-slate-500 dark:text-zinc-400">{q.label}</dt>
                        <dd className="font-medium text-slate-900 dark:text-white sm:text-right">{formatted}</dd>
                      </div>
                    );
                  })}
                </dl>
              )}
              {queuedFiles.length > 0 && (
                <p className="mt-3 text-xs text-slate-600 dark:text-zinc-400">
                  Attached files: {queuedFiles.map((f) => f.file.name).join(', ')}
                </p>
              )}
              {draft.additionalNotes.trim() && (
                <p className="mt-2 text-xs text-slate-600 dark:text-zinc-400">Notes: {draft.additionalNotes.trim()}</p>
              )}
            </div>

            <div className="p-4 rounded-2xl border border-stone-200 dark:border-zinc-800 bg-stone-50/60 dark:bg-zinc-900/40">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Timeline and urgency
                </h2>
                <button
                  type="button"
                  onClick={() => updateDraft({ currentStep: 3 })}
                  className="text-xs font-semibold text-[#D95236] dark:text-[#FA795C] underline cursor-pointer"
                >
                  Edit
                </button>
              </div>
              <p className="text-sm text-slate-800 dark:text-zinc-200">
                Timing: <strong>{timelineLabel(draft.deadlineOption, draft.deadlineDate)}</strong>
              </p>
              <p className="mt-1 text-sm text-slate-800 dark:text-zinc-200">
                Urgency: <strong>{URGENCY_TIERS.find((u) => u.value === draft.urgency)?.label}</strong>
              </p>
            </div>
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50/40 dark:bg-zinc-900/30 text-xs sm:text-sm text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.termsAccepted}
              onChange={(e) => updateDraft({ termsAccepted: e.target.checked })}
              className="mt-0.5 w-4 h-4 rounded accent-[#EE6B50]"
            />
            <span>
              I agree to the{' '}
              <a
                href="/terms-of-service"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-slate-950 dark:text-white"
              >
                Terms of Service
              </a>{' '}
              and{' '}
              <a
                href="/refund-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-slate-950 dark:text-white"
              >
                Refund Policy
              </a>
              .
            </span>
          </label>

          <div className="pt-4 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => updateDraft({ currentStep: 3 })}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-stone-300 dark:border-zinc-700 text-sm font-semibold text-slate-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <button
              type="button"
              disabled={!draft.termsAccepted || busy}
              onClick={() => void handleReviewContinue()}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>{isLoggedIn ? 'Submit task' : 'Continue'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* STEP 5: Account Creation (PRD 8.6) */}
      {draft.currentStep === 5 && !verifiedInFlow && !isLoggedIn && (
        <section className="space-y-6 bg-white dark:bg-[#121216] border border-stone-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
              Where should we send your quote?
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              We will send a 6-digit code to verify your email and link your task to your account.
            </p>
          </div>

          {crossSurfaceError && <CrossSurfaceNotice message={crossSurfaceError} />}

          <form onSubmit={handleStep5Submit} className="space-y-5" noValidate>
            <ClientAccountFields
              values={account}
              onChange={(next) => {
                setAccount(next);
                setAccountErrors({});
              }}
              errors={accountErrors}
              onBlurIdentity={(field) => {
                if (field === 'email' && account.email.includes('@')) {
                  checkCrossSurfaceQuietly({ email: account.email.trim().toLowerCase() });
                } else if (field === 'phone') {
                  const e164 = toE164(account.dialCode, account.phoneNumber);
                  if (e164.length >= 8) checkCrossSurfaceQuietly({ phoneE164: e164 });
                }
              }}
              idPrefix="sub-acc"
            />

            <div className="pt-4 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => updateDraft({ currentStep: 4 })}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-stone-300 dark:border-zinc-700 text-sm font-semibold text-slate-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Send verification code</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* STEP 6, after sign-in: the email is verified; only the submit is left (AXN-04) */}
      {draft.currentStep === 6 && verifiedInFlow && (
        <section className="space-y-5 bg-white dark:bg-[#121216] border border-stone-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">Your email is verified</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              {busy ? 'Sending your task now.' : 'Your answers are kept. Send your task when you are ready.'}
            </p>
          </div>
          <div className="pt-4 border-t border-stone-200 dark:border-zinc-800 flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => void retrySubmitAfterSignIn()}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Submit task</span>}
            </button>
          </div>
        </section>
      )}

      {/* STEP 6: Email Verification (PRD 8.7) */}
      {draft.currentStep === 6 && !verifiedInFlow && !isLoggedIn && (
        <section className="space-y-6 bg-white dark:bg-[#121216] border border-stone-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">Verify your email</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Enter the 6-digit code sent to <strong className="text-slate-900 dark:text-white">{account.email.trim().toLowerCase()}</strong>.
            </p>
          </div>

          {crossSurfaceError && <CrossSurfaceNotice message={crossSurfaceError} />}

          <div className="space-y-4">
            <OtpInput
              value={otpCode}
              onChange={setOtpCode}
              onComplete={(c) => void handleOtpComplete(c)}
              disabled={busy}
              locked={failedOtpAttempts >= MAX_OTP_ATTEMPTS}
              hasError={Boolean(stepError)}
              errorShakeKey={shakeKey}
            />

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setStepError(null);
                  setOtpCode('');
                  updateDraft({ currentStep: 5 });
                }}
                className="min-h-[44px] inline-flex items-center font-semibold text-slate-600 dark:text-zinc-300 underline cursor-pointer"
              >
                Change email
              </button>
              <button
                type="button"
                disabled={resendIn > 0 || busy}
                onClick={() => void resendOtp()}
                className="min-h-[44px] inline-flex items-center font-semibold text-[#D95236] dark:text-[#FA795C] underline cursor-pointer disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed"
              >
                {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => updateDraft({ currentStep: 5 })}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-stone-300 dark:border-zinc-700 text-sm font-semibold text-slate-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <button
              type="button"
              disabled={busy || failedOtpAttempts >= MAX_OTP_ATTEMPTS || otpCode.length !== 6}
              onClick={() => void handleOtpComplete(otpCode)}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Verify and submit</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}
    </div>
  );

  // Opened from the dashboard: render inside the app shell, no public header or footer.
  if (inApp) {
    return <div className="flex flex-col text-slate-900 dark:text-slate-100">{content}</div>;
  }

  // One stable tree whether or not the client signs in mid-flow, so signing in never remounts it (AXN-04).
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#09090D] text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main className="flex-1 flex flex-col">{content}</main>
      <PublicFooter compact />
    </div>
  );
};
