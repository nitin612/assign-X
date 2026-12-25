/*
 * AssignX PRD Section 8 Submission Flow:
 * Public from Step 1 through Step 4 (Review). Account creation and OTP happen at Steps 5-6 (skipped if signed in).
 * No client budget fields, no login wall upfront, dynamic per-category question sets from src/config/prdCategories.ts.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Paperclip,
  RotateCcw,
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
import { BriefQuestionFields } from '../../components/work/BriefQuestionFields';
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
import { LEGAL_VERSIONS } from '../../lib/legal';
import { usePrefersReducedMotion } from '../../lib/motion';
import {
  BRIEF_FIELD_CLS,
  normalizeAnswersRecord,
  parseApiValidationErrors,
  validateBriefFields,
} from '../../lib/projectForm';
import { descriptionLengthBand, track } from '../../lib/analytics';
import {
  authService,
  errorMessage,
  formatBytes,
  formatDate,
  mapDraftFile,
  resolveSignedFileUrl,
  workService,
  type ApiTaskDraft,
  type ApiTaskDraftPatchBody,
} from '../../services';
import type { ProjectAttachment } from '../../types';

const RESEND_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;
const CROSS_SURFACE_MSG =
  'This email is already registered on our expert platform. Please use a different email, or contact support if you think this is a mistake.';

function timelineLabel(option: DeadlineQuickOption, customDate?: string): string {
  if (option === 'custom' && customDate) return `By ${formatDate(customDate)}`;
  return DEADLINE_QUICK_OPTIONS.find((o) => o.value === option)?.label ?? 'No fixed deadline';
}

function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as Record<string, unknown>).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

interface SyncedDraftSnapshot {
  category?: PrdCategorySlug;
  description: string;
  answers: Record<string, string | string[]>;
  extraNotes: string;
  timing: DeadlineQuickOption;
  customDate?: string;
  urgency: UrgencyTier;
  termsAccepted: boolean;
}

function toSnapshot(d: Pick<AnonymousDraftState, 'category' | 'description' | 'categoryAnswers' | 'additionalNotes' | 'deadlineOption' | 'deadlineDate' | 'urgency' | 'termsAccepted'>): SyncedDraftSnapshot {
  return {
    category: d.category,
    description: d.description.trim(),
    answers: d.categoryAnswers,
    extraNotes: d.additionalNotes.trim(),
    timing: d.deadlineOption,
    customDate: d.deadlineOption === 'custom' ? d.deadlineDate : undefined,
    urgency: d.urgency,
    termsAccepted: d.termsAccepted,
  };
}

function diffDraftPatch(prev: SyncedDraftSnapshot | null, next: SyncedDraftSnapshot): ApiTaskDraftPatchBody {
  const patch: ApiTaskDraftPatchBody = {};
  if (next.category && next.category !== prev?.category) patch.category = next.category;
  if (next.description !== (prev?.description ?? '')) patch.description = next.description;
  if (stableJson(next.answers) !== stableJson(prev?.answers ?? {})) patch.answers = next.answers;
  if (next.extraNotes !== (prev?.extraNotes ?? '')) patch.extraNotes = next.extraNotes;
  if (next.timing !== (prev?.timing ?? 'none')) {
    patch.timing = next.timing;
    patch.customDate = next.timing === 'custom' ? (next.customDate ?? null) : null;
  } else if (next.timing === 'custom' && next.customDate !== prev?.customDate) {
    patch.customDate = next.customDate ?? null;
  }
  if (next.urgency !== (prev?.urgency ?? 'standard')) patch.urgency = next.urgency;
  if (next.termsAccepted !== (prev?.termsAccepted ?? false)) {
    patch.agreement = {
      accepted: next.termsAccepted,
      termsVersion: LEGAL_VERSIONS.terms,
      refundPolicyVersion: LEGAL_VERSIONS.refund,
    };
  }
  return patch;
}

interface LocalQueuedFile {
  id: string;
  file: File;
  attachment: ProjectAttachment;
}

const fieldCls = BRIEF_FIELD_CLS;

export const CreateWorkFlow: React.FC<{ inApp?: boolean }> = ({ inApp = false }) => {
  const { isLoggedIn, completeSignIn, rememberProject } = useApp();
  const { currentRoute, routeState, navigate, clearRouteState } = useNavigation();
  const reducedMotion = usePrefersReducedMotion();

  const preselectedSlug = resolvePrdCategorySlug(
    (routeState?.category as string | undefined) ?? currentRoute.query.category,
  );
  const heroInitialPrompt = typeof routeState?.initialPrompt === 'string' ? routeState.initialPrompt : '';
  const shouldResume = currentRoute.query.resume === '1';

  // Captured once at mount: guests use /task-drafts/*; signed-in clients go straight to /projects*.
  const startedAsGuestRef = useRef(!isLoggedIn);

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

  // Signed-in clients queue local files and upload to POST /projects/files on submit.
  const [queuedFiles, setQueuedFiles] = useState<LocalQueuedFile[]>([]);
  // Guests upload immediately to POST /task-drafts/current/files so files survive across tab closes.
  const [draftFiles, setDraftFiles] = useState<ProjectAttachment[]>([]);
  const [hasServerDraft, setHasServerDraft] = useState(false);
  const [draftLoading, setDraftLoading] = useState(() => startedAsGuestRef.current && !heroInitialPrompt.trim());
  const [fileUploading, setFileUploading] = useState(false);
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);

  const [questionErrors, setQuestionErrors] = useState<Record<string, string>>({});
  const [timingErrors, setTimingErrors] = useState<{ timing?: string; customDate?: string; urgency?: string }>({});
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [agreementError, setAgreementError] = useState<string | null>(null);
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
   * sign-in so a failed submit keeps its error and can be retried.
   */
  const [verifiedInFlow, setVerifiedInFlow] = useState(false);
  const showAccountSteps = !isLoggedIn || verifiedInFlow;

  // The hero prompt is read once at mount; drop it so a later render can never reset the draft.
  useEffect(() => {
    if (heroInitialPrompt) clearRouteState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const submitKeyRef = useRef<string | null>(null);
  const submitInFlightRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const latestDraftRef = useRef(draft);
  /** Maps local queued file id -> fileId returned by POST /projects/files (signed-in flow only). */
  const uploadedProjectIdsRef = useRef<Map<string, string>>(new Map());
  /** Tracks whether a guest draft exists on the server and its last synced field snapshot. */
  const hasServerDraftRef = useRef(false);
  const syncedDraftRef = useRef<SyncedDraftSnapshot | null>(null);
  const draftQueueRef = useRef<Promise<void>>(Promise.resolve());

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

  const enqueueDraftOp = useCallback((op: () => Promise<void>): Promise<void> => {
    const next = draftQueueRef.current.then(op, op);
    draftQueueRef.current = next;
    return next;
  }, []);

  const hydrateFromServerDraft = useCallback((server: ApiTaskDraft, fallbackStep?: AnonymousDraftState['currentStep']) => {
    const resolvedSlug = resolvePrdCategorySlug(server.category ?? undefined) ?? undefined;
    const answers = normalizeAnswersRecord(server.answers);
    const timing: DeadlineQuickOption = server.timing ?? 'none';
    const urgency: UrgencyTier = server.urgency ?? 'standard';
    const files = (server.files ?? server.attachments ?? []).map((f) => mapDraftFile(f));
    const description = server.description ?? '';
    const extraNotes = server.extraNotes ?? '';
    const customDate = server.customDate ?? undefined;
    const accepted = Boolean(server.agreement?.accepted);

    setDraft((prev) => {
      const nextStep = fallbackStep ?? (prev.currentStep > 1 ? prev.currentStep : resolvedSlug ? 2 : 1);
      return {
        ...prev,
        currentStep: nextStep,
        category: resolvedSlug ?? prev.category,
        description,
        categoryAnswers: answers,
        additionalNotes: extraNotes,
        deadlineOption: timing,
        deadlineDate: customDate,
        urgency,
        termsAccepted: accepted,
      };
    });
    setDraftFiles(files);
    hasServerDraftRef.current = true;
    setHasServerDraft(true);
    syncedDraftRef.current = {
      category: resolvedSlug,
      description: description.trim(),
      answers,
      extraNotes: extraNotes.trim(),
      timing,
      customDate: timing === 'custom' ? customDate : undefined,
      urgency,
      termsAccepted: accepted,
    };
  }, []);

  const ensureGuestDraft = useCallback(
    async (seed?: { category?: PrdCategorySlug; description?: string }) => {
      if (!startedAsGuestRef.current || verifiedInFlow || hasServerDraftRef.current) return;
      const cur = latestDraftRef.current;
      const category = seed?.category ?? cur.category;
      const description = (seed?.description ?? cur.description).trim();
      if (!category && !description) return;
      await enqueueDraftOp(async () => {
        if (hasServerDraftRef.current) return;
        const created = await workService.startDraft({
          ...(category ? { category } : {}),
          ...(description ? { description } : {}),
        });
        hasServerDraftRef.current = true;
        setHasServerDraft(true);
        syncedDraftRef.current = {
          category: resolvePrdCategorySlug(created.category ?? category ?? undefined) ?? category,
          description: (created.description ?? description).trim(),
          answers: normalizeAnswersRecord(created.answers),
          extraNotes: (created.extraNotes ?? '').trim(),
          timing: created.timing ?? 'none',
          customDate: created.customDate ?? undefined,
          urgency: created.urgency ?? 'standard',
          termsAccepted: Boolean(created.agreement?.accepted),
        };
      });
    },
    [enqueueDraftOp, verifiedInFlow],
  );

  const syncGuestDraft = useCallback(
    async (override?: Partial<AnonymousDraftState>) => {
      if (!startedAsGuestRef.current) return;
      const target = { ...latestDraftRef.current, ...override };
      const snap = toSnapshot(target);
      if (!hasServerDraftRef.current) {
        if (!snap.category && !snap.description) return;
        await ensureGuestDraft({ category: snap.category, description: snap.description });
      }
      await enqueueDraftOp(async () => {
        const patch = diffDraftPatch(syncedDraftRef.current, snap);
        if (Object.keys(patch).length === 0) return;
        await workService.patchCurrentDraft(patch);
        syncedDraftRef.current = snap;
      }).catch(() => undefined);
    },
    [enqueueDraftOp, ensureGuestDraft],
  );

  // Guest mount: load GET /task-drafts/current (or start fresh from hero prompt).
  useEffect(() => {
    if (!startedAsGuestRef.current) return;
    let cancelled = false;

    if (heroInitialPrompt.trim()) {
      void enqueueDraftOp(async () => {
        await workService.deleteCurrentDraft().catch(() => undefined);
        if (cancelled) return;
        const created = await workService.startDraft({
          description: heroInitialPrompt.trim(),
          ...(preselectedSlug ? { category: preselectedSlug } : {}),
        });
        if (cancelled) return;
        hasServerDraftRef.current = true;
        setHasServerDraft(true);
        syncedDraftRef.current = {
          category: resolvePrdCategorySlug(created.category ?? preselectedSlug ?? undefined) ?? preselectedSlug ?? undefined,
          description: heroInitialPrompt.trim(),
          answers: {},
          extraNotes: '',
          timing: 'none',
          urgency: 'standard',
          termsAccepted: false,
        };
      }).catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }

    workService
      .getCurrentDraft()
      .then((serverDraft) => {
        if (cancelled) return;
        if (serverDraft && (serverDraft.category || serverDraft.description || (serverDraft.files?.length ?? 0) > 0 || (serverDraft.attachments?.length ?? 0) > 0)) {
          hydrateFromServerDraft(serverDraft);
        } else if (preselectedSlug) {
          void ensureGuestDraft({ category: preselectedSlug });
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setDraftLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced auto-save for guests while editing fields so closing the tab keeps progress.
  useEffect(() => {
    if (!startedAsGuestRef.current || verifiedInFlow || draftLoading) return;
    if (!hasServerDraftRef.current && !draft.category && !draft.description.trim()) return;
    const t = window.setTimeout(() => {
      void syncGuestDraft();
    }, 700);
    return () => window.clearTimeout(t);
  }, [
    draft.category,
    draft.description,
    draft.categoryAnswers,
    draft.additionalNotes,
    draft.deadlineOption,
    draft.deadlineDate,
    draft.urgency,
    draft.termsAccepted,
    draftLoading,
    syncGuestDraft,
    verifiedInFlow,
  ]);

  // Persist local anonymous draft snapshot in sessionStorage as a tab backup.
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

  const applyApiErrors = (err: unknown): boolean => {
    const parsed = parseApiValidationErrors(err);
    const hasFieldErrs =
      Boolean(parsed.categoryError) ||
      Object.keys(parsed.questionErrors).length > 0 ||
      Object.keys(parsed.timingErrors).length > 0 ||
      Boolean(parsed.agreementError);
    if (!hasFieldErrs) return false;
    setCategoryError(parsed.categoryError);
    if (Object.keys(parsed.questionErrors).length > 0) setQuestionErrors(parsed.questionErrors);
    if (Object.keys(parsed.timingErrors).length > 0) setTimingErrors(parsed.timingErrors);
    setAgreementError(parsed.agreementError);
    setStepError('Please fix the highlighted fields before continuing.');
    if (parsed.targetStep && parsed.targetStep !== draft.currentStep) {
      updateDraft({ currentStep: parsed.targetStep });
    }
    return true;
  };

  const handleStartOver = async () => {
    if (busy || fileUploading) return;
    setStepError(null);
    setCategoryError(null);
    setQuestionErrors({});
    setTimingErrors({});
    setAgreementError(null);
    if (startedAsGuestRef.current && hasServerDraftRef.current) {
      await enqueueDraftOp(() => workService.deleteCurrentDraft()).catch(() => undefined);
    }
    hasServerDraftRef.current = false;
    setHasServerDraft(false);
    syncedDraftRef.current = null;
    submitKeyRef.current = null;
    uploadedProjectIdsRef.current.clear();
    setQueuedFiles([]);
    setDraftFiles([]);
    clearAnonDraft();
    setDraft(createEmptyDraft());
  };

  const handleCategorySelect = (slug: PrdCategorySlug) => {
    setStepError(null);
    setCategoryError(null);
    setQuestionErrors({});
    const changed = draft.category && draft.category !== slug;
    track('category_selected', {
      category: slug,
      was_preselected: Boolean(draft.wasPreselected && draft.category === slug),
    });
    track('submission_step_completed', { step: 1, category: slug });

    const nextAnswers = changed ? {} : draft.categoryAnswers;
    setDraft((prev) => ({
      ...prev,
      category: slug,
      // FR-SU-011: changing category clears category-specific answers while preserving description, files, and timeline
      categoryAnswers: nextAnswers,
      currentStep: 2,
    }));

    if (startedAsGuestRef.current && !verifiedInFlow) {
      void syncGuestDraft({ category: slug, categoryAnswers: nextAnswers, currentStep: 2 });
    }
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
    if (!incoming.length || fileUploading) return;
    const isGuestUpload = startedAsGuestRef.current && !verifiedInFlow;
    const existingCount = isGuestUpload ? draftFiles.length : queuedFiles.length + draftFiles.length;
    const existingBytes = isGuestUpload
      ? draftFiles.reduce((s, a) => s + a.sizeBytes, 0)
      : queuedFiles.reduce((s, f) => s + f.file.size, 0) + draftFiles.reduce((s, a) => s + a.sizeBytes, 0);

    const { accepted, error } = await validateAttachmentFiles(incoming, existingCount, existingBytes);
    setQuestionErrors((prev) => {
      const next = { ...prev };
      if (error) next.files = error;
      else delete next.files;
      return next;
    });
    setStepError(error);
    if (!accepted.length) return;

    if (isGuestUpload) {
      setFileUploading(true);
      try {
        await ensureGuestDraft({ category: draft.category, description: draft.description });
        for (const file of accepted) {
          const uploaded = await workService.uploadDraftFile(file);
          setDraftFiles((prev) => [...prev, { ...uploaded.attachment, id: uploaded.id }]);
        }
      } catch (err) {
        const msg = errorMessage(err, 'Could not upload one or more files. Please try again.');
        setQuestionErrors((prev) => ({ ...prev, files: msg }));
        setStepError(msg);
      } finally {
        setFileUploading(false);
      }
      return;
    }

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
    uploadedProjectIdsRef.current.delete(id);
    setQueuedFiles((prev) => prev.filter((f) => f.id !== id));
    setQuestionErrors((prev) => {
      if (!prev.files) return prev;
      const next = { ...prev };
      delete next.files;
      return next;
    });
    setStepError(null);
  };

  const handleOpenDraftFile = async (fileId: string) => {
    setOpeningFileId(fileId);
    setStepError(null);
    try {
      const res = await workService.getDraftFileLink(fileId);
      const url = resolveSignedFileUrl(res?.url);
      if (!url) throw new Error('bad url');
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setQuestionErrors((prev) => ({ ...prev, files: errorMessage(err, 'Could not open this file right now.') }));
    } finally {
      setOpeningFileId(null);
    }
  };

  const handleRemoveDraftFile = async (fileId: string) => {
    try {
      await workService.deleteDraftFile(fileId);
      setDraftFiles((prev) => prev.filter((f) => f.id !== fileId));
    } catch (err) {
      setQuestionErrors((prev) => ({ ...prev, files: errorMessage(err, 'Could not remove this file right now.') }));
    }
  };

  const validateStep2 = (): boolean => {
    const errs = validateBriefFields(draft.category ?? 'other', draft.description, draft.categoryAnswers, draft.additionalNotes);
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
    if (startedAsGuestRef.current && !verifiedInFlow) void syncGuestDraft({ currentStep: 3 });
  };

  const goStep3Next = () => {
    if (draft.deadlineOption === 'custom' && !draft.deadlineDate) {
      setTimingErrors({ customDate: 'Pick a target date or choose another timing option.' });
      setStepError('Pick a target date or choose another timing option.');
      return;
    }
    setTimingErrors({});
    setStepError(null);
    track('urgency_selected', { tier: draft.urgency });
    track('submission_step_completed', { step: 3, category: draft.category });
    updateDraft({ currentStep: 4 });
    if (startedAsGuestRef.current && !verifiedInFlow) void syncGuestDraft({ currentStep: 4 });
  };

  const submitProjectToBackend = async (): Promise<void> => {
    if (submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    try {
      const slug = draft.category ?? 'other';
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

      if (!submitKeyRef.current) {
        submitKeyRef.current =
          typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sub-${Date.now()}`;
      }

      let project;
      let totalAttached = 0;

      // Guests with a server draft submit via POST /task-drafts/current/submit (never mixing draft file IDs into POST /projects).
      if (startedAsGuestRef.current && hasServerDraftRef.current) {
        await syncGuestDraft();
        project = await workService.submitCurrentDraft(timeZone, submitKeyRef.current);
        totalAttached = draftFiles.length;
      } else {
        const uploadedIds: string[] = [];
        for (const item of queuedFiles) {
          const existingId = uploadedProjectIdsRef.current.get(item.id);
          if (existingId) {
            uploadedIds.push(existingId);
          } else {
            const res = await workService.uploadAttachment(item.file);
            uploadedProjectIdsRef.current.set(item.id, res.id);
            uploadedIds.push(res.id);
          }
        }
        totalAttached = uploadedIds.length;
        project = await workService.createWorkRequest(
          {
            category: slug,
            description: draft.description.trim(),
            answers: draft.categoryAnswers,
            extraNotes: draft.additionalNotes.trim() || undefined,
            timing: draft.deadlineOption,
            customDate: draft.deadlineOption === 'custom' ? draft.deadlineDate : undefined,
            urgency: draft.urgency,
            timeZone,
            fileIds: uploadedIds,
            agreement: {
              accepted: draft.termsAccepted,
              termsVersion: LEGAL_VERSIONS.terms,
              refundPolicyVersion: LEGAL_VERSIONS.refund,
            },
          },
          submitKeyRef.current,
        );
      }

      track('task_submitted', {
        category: slug,
        urgency: draft.urgency,
        attachment_count: totalAttached,
        has_deadline: draft.deadlineOption !== 'none',
        description_length_band: descriptionLengthBand(draft.description.trim().length),
      });

      submittedRef.current = true;
      clearAnonDraft();
      rememberProject(project);
      navigate(`/work/${encodeURIComponent(project.id)}`);
    } finally {
      submitInFlightRef.current = false;
    }
  };

  const handleReviewContinue = async () => {
    if (!draft.termsAccepted) {
      setAgreementError('Please agree to the Terms of Service and Refund Policy before continuing.');
      setStepError('Please agree to the Terms of Service and Refund Policy before continuing.');
      return;
    }
    setAgreementError(null);
    setStepError(null);
    track('submission_step_completed', { step: 4, category: draft.category });

    if (isLoggedIn) {
      if (busy) return;
      setBusy(true);
      try {
        await submitProjectToBackend();
      } catch (err) {
        if (!applyApiErrors(err)) {
          setStepError(errorMessage(err, 'Could not submit your task right now. Please try again.'));
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    await syncGuestDraft({ currentStep: 5 });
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
      } else if (!applyApiErrors(err)) {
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
      if (!applyApiErrors(err)) {
        setStepError(errorMessage(err, 'Could not submit your task right now. Please try again.'));
      }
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

  const totalFiles = draftFiles.length + queuedFiles.length;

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
          <div className="flex items-center gap-3">
            {!verifiedInFlow && (hasServerDraft || Boolean(draft.category) || Boolean(draft.description.trim()) || totalFiles > 0) && (
              <button
                type="button"
                disabled={busy || fileUploading}
                onClick={() => void handleStartOver()}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-zinc-300 hover:text-rose-600 dark:hover:text-rose-400 underline cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Start over</span>
              </button>
            )}
            {showAccountSteps && !isLoggedIn && (
              <span>No account needed until the final step</span>
            )}
          </div>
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
          {categoryError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 font-medium">
              {categoryError}
            </p>
          )}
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
            <BriefQuestionFields
              questions={activeCategory.questions}
              answers={draft.categoryAnswers}
              errors={questionErrors}
              onSetAnswer={setAnswer}
              onToggleMulti={toggleMultiOption}
            />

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
                  void addFiles(Array.from(e.dataTransfer.files));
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
                    void addFiles(Array.from(e.target.files ?? []));
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                />
                {fileUploading ? (
                  <Loader2 className="w-6 h-6 mx-auto text-[#EE6B50] animate-spin" />
                ) : (
                  <UploadCloud className="w-6 h-6 mx-auto text-slate-400" />
                )}
                <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-zinc-300">
                  {fileUploading ? 'Uploading files...' : 'Drag and drop files here, or '}
                  {!fileUploading && (
                    <button
                      type="button"
                      disabled={totalFiles >= ATTACHMENT_LIMITS.maxFiles}
                      onClick={() => fileInputRef.current?.click()}
                      className="font-semibold text-[#D95236] dark:text-[#FA795C] underline cursor-pointer disabled:opacity-50"
                    >
                      browse files
                    </button>
                  )}
                </p>
              </div>

              {questionErrors.files && (
                <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-400">
                  {questionErrors.files}
                </p>
              )}

              {(draftFiles.length > 0 || queuedFiles.length > 0) && (
                <ul className="mt-3 space-y-2">
                  {draftFiles.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs sm:text-sm"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate font-medium text-slate-800 dark:text-zinc-200">{item.name}</span>
                        {item.sizeBytes > 0 && <span className="text-slate-500 shrink-0">({formatBytes(item.sizeBytes)})</span>}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={openingFileId === item.id}
                          onClick={() => void handleOpenDraftFile(item.id)}
                          className="min-h-[36px] px-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {openingFileId === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ExternalLink className="w-3.5 h-3.5" />}
                          <span>Open</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => void handleRemoveDraftFile(item.id)}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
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
                    onClick={() => {
                      updateDraft({ deadlineOption: opt.value });
                      setTimingErrors((prev) => ({ ...prev, timing: undefined, customDate: undefined }));
                    }}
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
            {timingErrors.timing && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {timingErrors.timing}
              </p>
            )}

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
                  onChange={(e) => {
                    updateDraft({ deadlineDate: e.target.value });
                    setTimingErrors((prev) => ({ ...prev, customDate: undefined }));
                  }}
                  className={fieldCls(Boolean(timingErrors.customDate))}
                />
                {timingErrors.customDate && (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {timingErrors.customDate}
                  </p>
                )}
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
                    onClick={() => {
                      updateDraft({ urgency: tier.value });
                      setTimingErrors((prev) => ({ ...prev, urgency: undefined }));
                    }}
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
            {timingErrors.urgency && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {timingErrors.urgency}
              </p>
            )}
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
              {(draftFiles.length > 0 || queuedFiles.length > 0) && (
                <p className="mt-3 text-xs text-slate-600 dark:text-zinc-400">
                  Attached files: {[...draftFiles.map((f) => f.name), ...queuedFiles.map((f) => f.file.name)].join(', ')}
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

          <div>
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50/40 dark:bg-zinc-900/30 text-xs sm:text-sm text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.termsAccepted}
                onChange={(e) => {
                  updateDraft({ termsAccepted: e.target.checked });
                  setAgreementError(null);
                }}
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
            {agreementError && (
              <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                {agreementError}
              </p>
            )}
          </div>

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
