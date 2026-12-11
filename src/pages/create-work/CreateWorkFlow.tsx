/* Create Work Flow: guided job wizard.
   POST /work/requests, drafts on /work/drafts. The budget step records what the client can pay;
   the price itself is the one fixed quote AssignX sends. */
import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useNavigation } from '../../context/NavigationContext';
import type { ProjectAttachment, WorkCategory } from '../../types';
import {
  MAX_ATTACHMENT_BYTES,
  categoryLabel,
  errorMessage,
  formatBytes,
  formatDate,
  toWorkCategory,
  workService,
  type AttachmentInput,
  type CreateWorkRequestPayload,
  type PromptTemplate,
} from '../../services';
import { CategoryIcon } from '../../components/common/CategoryIcon';
import { savePendingRequest, takePendingRequest, type PendingRequest } from '../../lib/pendingRequest';
import { ErrorBlock, Loading } from '../../components/common/LoadStates';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  Paperclip,
  Plus,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { localToday } from '../../lib/dates';
import { budgetError, budgetFields, budgetText, paiseToRupees, rupeesToPaise, type Budget } from '../../lib/budget';

type Timeline = 'asap' | 'deadline' | 'flexible';

interface FormState {
  outcomeDescription: string;
  category: WorkCategory;
  title: string;
  detailedDescription: string;
  requiredFeatures: string[];
  referenceLinks: string[];
  preferredTech: string;
  additionalNotes: string;
  budget: Budget;
  timelineType: Timeline;
  deadlineDate: string;
}

interface UploadedFile {
  attachment: ProjectAttachment;
  /** Present for files uploaded in this session. Saved draft files have no input: they are already attached. */
  input?: AttachmentInput;
}

const STEPS = ['Outcome', 'Category', 'Details', 'Budget', 'Timeline', 'Review'];
const STEP_BADGES = ['Objective Definition', 'Specialization', 'Specifications', 'Financial Allocation', 'Delivery Horizon', 'Summary & Handoff'];
const STEP_BUDGET = 4;
const STEP_TIMELINE = 5;
const STEP_REVIEW = 6;

const DEFAULT_BUDGET: Budget = { type: 'range', minMinor: rupeesToPaise(50_000), maxMinor: rupeesToPaise(90_000) };
const BUDGET_PRESETS = [30_000, 60_000, 100_000, 180_000];

/** "₹65k est." for a template card. */
const shortRupees = (paise: number) => {
  const r = paiseToRupees(paise);
  return r >= 100_000 ? `₹${+(r / 100_000).toFixed(1)}L est.` : `₹${Math.round(r / 1000)}k est.`;
};
const MIN_OUTCOME = 20;
const MAX_FILES = 10;

/** Used by "Use Sample Prompt" only when the backend sends no templates. */
const FALLBACK_SAMPLE =
  'I need a modern, responsive website for my restaurant where customers can view our menu, reserve a table online, and see photos of our private events space.';

const TIMELINE_OPTIONS: { id: Timeline; title: string; desc: string }[] = [
  { id: 'asap', title: 'As soon as possible', desc: 'We plan for the fastest delivery we can manage.' },
  { id: 'deadline', title: 'Specific Target Date', desc: 'Pick the date you need the work delivered by.' },
  { id: 'flexible', title: 'Flexible Timeline', desc: 'No fixed date. Your Coordinator will suggest one in the quote.' },
];

/** Reads the pending brief without consuming it (safe if React calls the state initializer twice). */
const peekPendingRequest = (): PendingRequest | null => {
  const p = takePendingRequest();
  if (p) savePendingRequest(p);
  return p;
};

const today = localToday;

/** Keeps a fixed amount as the top of a new range. */
const pickRange = (b: Budget): Partial<Budget> =>
  b.type === 'fixed' && b.fixedMinor ? { minMinor: Math.round(b.fixedMinor * 0.8), maxMinor: b.fixedMinor } : {};

const clean = (list: string[]) => list.map((s) => s.trim()).filter(Boolean);

const isUrl = (s: string) => /^https?:\/\/[^\s.]+\.\S+$/i.test(s);

/* Shared original class strings */
const badgeCls =
  'text-xs font-semibold text-[#EE6B50] dark:text-orange-400 uppercase tracking-wider bg-orange-50 dark:bg-orange-950/60 px-2.5 py-1 rounded-full border border-orange-100 dark:border-orange-900';
const fieldCls =
  'w-full bg-stone-50 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#EE6B50] focus:ring-2 focus:ring-orange-500/10';
const labelCls = 'block text-xs font-semibold text-slate-900 dark:text-white mb-1.5';
const backBtnCls =
  'px-4 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 font-semibold text-sm hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors cursor-pointer';
const nextBtnCls =
  'flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] hover:brightness-105 active:scale-98 shadow-md text-white font-semibold text-sm shadow-xs transition-all cursor-pointer';
const optionCardCls = (selected: boolean) =>
  `flex items-start gap-4 p-5 bg-white dark:bg-[#121216] border rounded-2xl transition-all ${
    selected ? 'border-[#EE6B50] ring-2 ring-orange-500/20 shadow-md' : 'border-stone-200/80 dark:border-zinc-800/80 hover:border-stone-300'
  }`;
const podCls = 'bg-white dark:bg-[#121216] border border-stone-200/90 dark:border-zinc-800/90 rounded-2xl p-4 shadow-xs';

export const CreateWorkFlow: React.FC = () => {
  const { categories, rememberProject, reloadDrafts } = useApp();
  const { currentRoute, navigate } = useNavigation();

  const draftId = typeof currentRoute.query.draft === 'string' ? currentRoute.query.draft : null;
  const queryCategory = toWorkCategory(typeof currentRoute.query.category === 'string' ? currentRoute.query.category : null);

  // A brief started in the landing page quick form before sign-in: open it on the review step.
  const [pending] = useState(() => (draftId ? null : peekPendingRequest()));

  const [step, setStep] = useState(pending ? STEPS.length : 1);
  const totalSteps = STEPS.length;
  const [form, setForm] = useState<FormState>(() => ({
    outcomeDescription: pending?.outcomeDescription ?? '',
    category: (pending && toWorkCategory(pending.category)) ?? queryCategory ?? 'WEBSITE_DEVELOPMENT',
    title: '',
    detailedDescription: '',
    requiredFeatures: [''],
    referenceLinks: [''],
    preferredTech: '',
    additionalNotes: '',
    budget: pending?.budget ?? DEFAULT_BUDGET,
    timelineType: pending?.timelineType ?? 'flexible',
    deadlineDate: pending?.deadlineDate ?? '',
  }));
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState<null | 'draft' | 'submit'>(null);
  const [error, setError] = useState<string | null>(null);
  /** Outcome of loading the draft named in ?draft=. Loading until it matches the current draft id. */
  const [draftResult, setDraftResult] = useState<{ id: string; ok: boolean } | null>(null);
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const draftState: 'none' | 'loading' | 'ready' | 'error' = !draftId
    ? 'none'
    : draftResult?.id !== draftId
      ? 'loading'
      : draftResult.ok
        ? 'ready'
        : 'error';

  const editingDraft = draftId !== null;

  // The brief was read once above; clear it from storage so it is not picked up again.
  useEffect(() => {
    if (pending) takePendingRequest();
  }, [pending]);

  useEffect(() => {
    workService
      .getTemplates()
      .then(setTemplates)
      .catch(() => setTemplates([]));
  }, []);

  useEffect(() => {
    if (!draftId) return;
    let cancelled = false;
    workService
      .getWorkRequest(draftId)
      .then((p) => {
        if (cancelled) return;
        if (p.status !== 'DRAFT') {
          rememberProject(p);
          navigate(`/work/${encodeURIComponent(p.id)}`);
          return;
        }
        setForm({
          outcomeDescription: p.outcomeDescription,
          category: p.category,
          title: p.title,
          detailedDescription: p.detailedDescription ?? '',
          requiredFeatures: p.requiredFeatures.length ? p.requiredFeatures : [''],
          referenceLinks: p.referenceLinks.length ? p.referenceLinks : [''],
          preferredTech: p.preferredTech ?? '',
          additionalNotes: p.additionalNotes ?? '',
          budget: p.budget ?? DEFAULT_BUDGET,
          timelineType: p.timelineType ?? 'flexible',
          deadlineDate: p.deadlineDate ? p.deadlineDate.slice(0, 10) : '',
        });
        setFiles(p.attachments.map((attachment) => ({ attachment })));
        setShowOptionalFields(
          p.requiredFeatures.length > 0 ||
            p.referenceLinks.length > 0 ||
            !!p.preferredTech ||
            !!p.additionalNotes ||
            p.attachments.length > 0,
        );
        setDraftResult({ id: draftId, ok: true });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(errorMessage(err, 'Could not open this draft.'));
        setDraftResult({ id: draftId, ok: false });
      });
    return () => {
      cancelled = true;
    };
  }, [draftId, navigate, rememberProject]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const go = (n: number) => {
    setError(null);
    setStep(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /** Returns an error for the given step, or null. */
  const validate = (n: number): string | null => {
    if (n === 1 && form.outcomeDescription.trim().length < MIN_OUTCOME)
      return `Describe what you need in a sentence or two (at least ${MIN_OUTCOME} characters).`;
    if (n === 3) {
      const bad = clean(form.referenceLinks).find((l) => !isUrl(l));
      if (bad) return `"${bad}" is not a full link. Start it with https://`;
    }
    if (n === STEP_BUDGET) return budgetError(form.budget);
    if (n === STEP_TIMELINE && form.timelineType === 'deadline') {
      if (!form.deadlineDate) return 'Pick a date.';
      if (form.deadlineDate < today()) return 'Pick a date in the future.';
    }
    return null;
  };

  const next = () => {
    const err = validate(step);
    if (err) {
      if (step === 3) setShowOptionalFields(true);
      return setError(err);
    }
    go(step + 1);
  };

  const applyTemplate = (t: PromptTemplate) => {
    setForm((f) => ({
      ...f,
      outcomeDescription: t.prompt,
      title: t.title,
      detailedDescription: t.details,
      category: toWorkCategory(t.category) ?? f.category,
      // A template's typical budget becomes a starting point the client can change.
      budget: t.budgetMinor
        ? f.budget.type === 'fixed'
          ? { type: 'fixed', fixedMinor: t.budgetMinor }
          : { type: 'range', minMinor: Math.round(t.budgetMinor * 0.8), maxMinor: Math.round(t.budgetMinor * 1.2) }
        : f.budget,
    }));
    setError(null);
  };

  const applySamplePrompt = () => {
    if (templates.length > 0) applyTemplate(templates[0]);
    else {
      set('outcomeDescription', FALLBACK_SAMPLE);
      setError(null);
    }
  };

  const onFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    if (fileRef.current) fileRef.current.value = '';
    if (!picked.length) return;
    if (files.length + picked.length > MAX_FILES) return setError(`You can attach up to ${MAX_FILES} files.`);
    const tooBig = picked.find((f) => f.size > MAX_ATTACHMENT_BYTES);
    if (tooBig) return setError(`${tooBig.name} is larger than ${formatBytes(MAX_ATTACHMENT_BYTES)}.`);

    setUploading(true);
    setError(null);
    for (const file of picked) {
      try {
        const uploaded = await workService.uploadAttachment(file);
        setFiles((prev) => [...prev, uploaded]);
      } catch (err) {
        setError(`${file.name} did not upload. ${errorMessage(err)}`);
        break;
      }
    }
    setUploading(false);
  };

  const payload = (): CreateWorkRequestPayload => {
    const title = form.title.trim();
    return {
      outcomeDescription: form.outcomeDescription.trim(),
      category: form.category,
      ...(title ? { title } : {}),
      detailedDescription: form.detailedDescription.trim() || undefined,
      requiredFeatures: clean(form.requiredFeatures),
      referenceLinks: clean(form.referenceLinks),
      preferredTech: form.preferredTech.trim() || undefined,
      additionalNotes: form.additionalNotes.trim() || undefined,
      ...budgetFields(form.budget),
      timelineType: form.timelineType,
      deadlineDate: form.timelineType === 'deadline' ? form.deadlineDate : undefined,
      attachments: files.flatMap((f) => (f.input ? [f.input] : [])),
    };
  };

  const save = async (mode: 'draft' | 'submit') => {
    for (const n of [1, 3, STEP_BUDGET, STEP_TIMELINE]) {
      const err = validate(n);
      if (err) {
        setError(err);
        if (mode === 'submit') {
          go(n);
          setError(err);
          if (n === 3) setShowOptionalFields(true);
        }
        return;
      }
    }
    setBusy(mode);
    setError(null);
    try {
      const body = payload();
      let project;
      if (draftId) {
        // PUT /work/drafts ignores attachments and timelineType today, so they are not sent.
        // It also ignores budgetType (BACKEND-GAPS 4.18); it is sent so the fix needs no client change.
        const { attachments: _a, timelineType: _t, ...rest } = body;
        void _a;
        void _t;
        project = await workService.updateDraft(draftId, { ...rest, ...(mode === 'submit' ? { submit: true } : {}) });
      } else {
        project = await workService.createWorkRequest({ ...body, isDraft: mode === 'draft' });
      }
      void reloadDrafts();
      if (mode === 'draft') {
        navigate('/work');
      } else {
        rememberProject(project);
        navigate(`/submitted/${encodeURIComponent(project.id)}`);
      }
    } catch (err) {
      setError(errorMessage(err, 'Could not send your request. Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  if (draftState === 'loading') return <Loading label="Opening your draft..." />;
  if (draftState === 'error')
    return (
      <div className="w-full max-w-3xl mx-auto py-10">
        <ErrorBlock message={error ?? 'Could not open this draft.'} />
        <button className={`${backBtnCls} mt-4`} onClick={() => navigate('/work')}>
          Back to My Work
        </button>
      </div>
    );

  const heading = (title: string, desc: string) => (
    <div>
      <div className="h-[46px] flex items-center">
        <span className={badgeCls}>
          Step {step} of {totalSteps} • {STEP_BADGES[step - 1]}
        </span>
      </div>
      <h1 className="text-3xl lg:text-4xl font-semibold tracking-tight text-slate-950 dark:text-white leading-none mt-2">{title}</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400 font-normal leading-relaxed mt-1.5">{desc}</p>
    </div>
  );

  const errorBox = error ? <ErrorBlock message={error} /> : null;

  const nav = (nextLabel: string) => (
    <>
      {errorBox}
      <div className="flex items-center justify-between pt-4 border-t border-stone-200/80 dark:border-zinc-800">
        <button className={backBtnCls} onClick={() => go(step - 1)}>
          Back
        </button>
        <button className={nextBtnCls} onClick={next}>
          <span>{nextLabel}</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </>
  );

  const listEditor = (key: 'requiredFeatures' | 'referenceLinks', placeholder: string, type = 'text') => (
    <div className="flex flex-col gap-2">
      {form[key].map((value, i) => (
        <div key={i} className="flex gap-2">
          <input
            type={type}
            className={`${fieldCls} font-normal`}
            placeholder={placeholder}
            value={value}
            maxLength={500}
            onChange={(e) => set(key, form[key].map((v, j) => (j === i ? e.target.value : v)))}
          />
          {form[key].length > 1 && (
            <button
              type="button"
              aria-label="Remove"
              className="px-2 text-slate-400 hover:text-red-600 cursor-pointer"
              onClick={() => set(key, form[key].filter((_, j) => j !== i))}
            >
              <X size={16} />
            </button>
          )}
        </div>
      ))}
      {form[key].length < 15 && (
        <button
          type="button"
          className="flex items-center gap-1 text-xs font-semibold text-[#EE6B50] dark:text-orange-400 hover:underline self-start cursor-pointer"
          onClick={() => set(key, [...form[key], ''])}
        >
          <Plus size={13} />
          <span>Add another</span>
        </button>
      )}
    </div>
  );

  /** A rupee amount field. The form keeps paise; the field shows whole rupees. */
  const rupeeInput = (label: string, valueMinor: number | undefined, onChange: (minor: number | undefined) => void) => (
    <div className="flex-1">
      <span className="text-[11px] text-slate-400 font-medium block mb-1">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        step={1000}
        aria-label={label}
        className="w-full bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-semibold"
        value={valueMinor ? paiseToRupees(valueMinor) : ''}
        onChange={(e) => {
          const n = Number(e.target.value);
          onChange(e.target.value === '' || !Number.isFinite(n) || n <= 0 ? undefined : rupeesToPaise(Math.floor(n)));
        }}
      />
    </div>
  );

  /** PUT /work/drafts ignores budgetType (BACKEND-GAPS 4.18), so a draft keeps its budget option. */
  const budgetLocked = (type: Budget['type']) => editingDraft && form.budget.type !== type;

  const outcomeLength = form.outcomeDescription.trim().length;
  const timelineText =
    form.timelineType === 'asap'
      ? 'As soon as possible'
      : form.timelineType === 'deadline'
        ? form.deadlineDate
          ? `By ${formatDate(form.deadlineDate)}`
          : 'Target date not set'
        : 'Flexible';

  return (
    <div className="w-full max-w-5xl mx-auto pb-16">
      {/* ── Wide Modern Stepper Bar ── */}
      <div className="bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-white/10 rounded-2xl p-4 sm:p-5 mb-8 shadow-[0_4px_20px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
          <button
            className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white px-3 py-1.5 rounded-xl bg-stone-100/70 hover:bg-stone-200/70 dark:bg-zinc-800/60 dark:hover:bg-zinc-700/60 transition-all cursor-pointer"
            onClick={step === 1 ? () => navigate(editingDraft ? '/work' : '/dashboard') : () => go(step - 1)}
          >
            <ArrowLeft size={14} />
            <span>{step === 1 ? (editingDraft ? 'Exit to My Work' : 'Exit to Dashboard') : 'Previous Step'}</span>
          </button>

          <div className="flex items-center gap-3 flex-wrap">
            {editingDraft && <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Editing a saved draft</span>}
            <span className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
              Step <strong className="text-slate-900 dark:text-white font-semibold">{step}</strong> of {totalSteps}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-[#EE6B50] dark:bg-orange-950/60 dark:text-orange-400 border border-orange-200/60 dark:border-orange-900">
              {Math.round((step / totalSteps) * 100)}% Complete
            </span>
          </div>
        </div>

        {/* Connected step progress grid spanning full width */}
        <ol className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 sm:gap-2.5">
          {STEPS.map((t, idx) => {
            const stepNum = idx + 1;
            const isActive = step === stepNum;
            const isPassed = step > stepNum;

            return (
              <li key={t}>
                <button
                  type="button"
                  disabled={!isPassed}
                  onClick={() => go(stepNum)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`w-full text-left flex items-center gap-2.5 p-2 sm:p-2.5 rounded-xl transition-all ${
                    isPassed ? 'cursor-pointer hover:bg-stone-50 dark:hover:bg-zinc-800/40' : ''
                  } ${
                    isActive
                      ? 'bg-orange-50/80 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-900 shadow-2xs'
                      : isPassed
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40'
                        : 'bg-stone-50/60 dark:bg-zinc-800/30 border border-transparent opacity-60'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold transition-all ${
                      isActive
                        ? 'bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white shadow-2xs'
                        : isPassed
                          ? 'bg-emerald-500 text-white'
                          : 'bg-stone-200 text-slate-500 dark:bg-zinc-700 dark:text-zinc-400'
                    }`}
                  >
                    {isPassed ? <Check size={12} strokeWidth={3} /> : stepNum}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-xs font-semibold truncate ${
                        isActive
                          ? 'text-[#EE6B50] dark:text-orange-400'
                          : isPassed
                            ? 'text-emerald-800 dark:text-emerald-300'
                            : 'text-slate-600 dark:text-zinc-400'
                      }`}
                    >
                      {t}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          STEP 1: OBJECTIVE DEFINITION (Prompt Canvas)
          ───────────────────────────────────────────────────────────── */}
      {step === 1 && (
        <div className="flex flex-col gap-6">
          {heading(
            'What would you like us to get done?',
            'Describe the business outcome you need in plain English. You don’t need to worry about the technical details.',
          )}

          {/* Main Interactive Prompt Box */}
          <div className="bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-[0_4px_20px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.03)] hover:shadow-[0_12px_32px_-4px_rgba(15,23,42,0.10)] transition-all flex flex-col gap-4">
            <div className="relative">
              <label htmlFor="outcome" className="sr-only">
                What you need
              </label>
              <textarea
                id="outcome"
                className="w-full bg-stone-50/50 dark:bg-zinc-900/50 border border-stone-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 text-base sm:text-[17px] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#EE6B50] focus:ring-4 focus:ring-orange-500/10 transition-all resize-y min-h-[160px] leading-relaxed font-normal"
                placeholder="e.g. I need a modern website for my restaurant where customers can see our menu, reserve a table, and view our private events space..."
                value={form.outcomeDescription}
                maxLength={5000}
                onChange={(e) => set('outcomeDescription', e.target.value)}
                autoFocus
              />
            </div>

            {/* Prompt Card Footer Actions */}
            <div className="flex items-center justify-between flex-wrap gap-3 pt-2 border-t border-stone-100 dark:border-zinc-800/80">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-950/60 dark:to-amber-950/60 text-[#EE6B50] dark:text-orange-300 hover:text-[#D95236] dark:hover:text-white border border-orange-200 dark:border-orange-900 text-xs font-semibold shadow-2xs hover:shadow-xs transition-all cursor-pointer"
                  onClick={applySamplePrompt}
                >
                  <Sparkles size={14} className="text-[#EE6B50] dark:text-orange-400" />
                  <span>Use Sample Prompt</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-zinc-500 font-normal">
                <span>{outcomeLength} characters</span>
                {outcomeLength >= MIN_OUTCOME && (
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                    <CheckCircle2 size={13} /> Ready to scope
                  </span>
                )}
              </div>
            </div>
          </div>

          {errorBox}

          {/* Quick Preset Inspiration Cards */}
          <div className="pt-2">
            <div className="flex justify-end">
              <button
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-gradient-to-b from-[#FA795C] to-[#D95236] hover:brightness-105 active:scale-98 text-white font-semibold text-sm shadow-[0_4px_18px_rgba(238,107,80,0.35)] hover:shadow-[0_6px_22px_rgba(238,107,80,0.45)] disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer"
                disabled={!form.outcomeDescription.trim()}
                onClick={next}
              >
                <span>Continue to Category</span>
                <ArrowRight size={16} />
              </button>
            </div>

            {templates.length > 0 && (
              <>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400">Or pick a popular project starting point:</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {templates.map((tmpl) => {
                    const cat = toWorkCategory(tmpl.category) ?? 'OTHER';
                    return (
                      <button
                        key={tmpl.title}
                        type="button"
                        onClick={() => applyTemplate(tmpl)}
                        className="text-left bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-white/10 hover:border-orange-300 dark:hover:border-orange-800/80 rounded-2xl p-4 shadow-[0_4px_20px_-2px_rgba(15,23,42,0.05),0_2px_6px_-1px_rgba(15,23,42,0.02)] hover:shadow-[0_10px_28px_-3px_rgba(15,23,42,0.09)] hover:-translate-y-0.5 transition-all cursor-pointer group flex flex-col justify-between"
                      >
                        <span className="block">
                          <span className="flex items-center justify-between mb-1.5">
                            <span className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white group-hover:text-[#EE6B50] dark:group-hover:text-orange-400 transition-colors">
                              <CategoryIcon category={cat} size={16} className="shrink-0" />
                              <span>{tmpl.title}</span>
                            </span>
                            {tmpl.budgetMinor && (
                              <span className="text-[11px] font-medium text-[#EE6B50] dark:text-orange-400 bg-orange-50 dark:bg-orange-950/60 px-2 py-0.5 rounded-full shrink-0 ml-2">
                                {shortRupees(tmpl.budgetMinor)}
                              </span>
                            )}
                          </span>
                          <span className="block text-xs text-slate-500 dark:text-zinc-400 font-normal leading-relaxed line-clamp-2">{tmpl.prompt}</span>
                        </span>
                        <span className="mt-2.5 pt-2 border-t border-stone-100 dark:border-zinc-800/60 flex items-center justify-between text-[11px] text-slate-400 group-hover:text-[#EE6B50] dark:group-hover:text-orange-400 font-medium">
                          <span>Click to apply template</span>
                          <ArrowRight size={12} className="group-hover:translate-x-0.5 transition-transform" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          STEP 2: CATEGORY SELECTION
          ───────────────────────────────────────────────────────────── */}
      {step === 2 && (
        <div className="flex flex-col gap-6">
          {heading('What type of work is this?', 'AssignX pairs you with a Coordinator and Experts who know this exact discipline.')}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5" role="radiogroup" aria-label="Category">
            {categories.map((cat) => {
              const isSelected = form.category === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => set('category', cat.value)}
                  className={`text-left bg-white dark:bg-[#121216] border rounded-2xl p-4.5 cursor-pointer transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'border-[#EE6B50] ring-2 ring-orange-500/20 shadow-md -translate-y-0.5'
                      : 'border-stone-200/80 dark:border-zinc-800/80 hover:border-stone-300 dark:hover:border-zinc-700 shadow-2xs hover:shadow-xs'
                  }`}
                >
                  <span className="flex items-center justify-between mb-3 w-full">
                    <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: cat.bgColor, color: cat.color }}>
                      <CategoryIcon category={cat.value} size={20} />
                    </span>

                    {isSelected ? (
                      <span className="w-5 h-5 rounded-full bg-[#EE6B50] text-white flex items-center justify-center">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-stone-300 dark:border-zinc-700" />
                    )}
                  </span>

                  <span className="block">
                    <span className="block text-sm font-semibold text-slate-950 dark:text-white mb-1">{cat.label}</span>
                    <span className="block text-xs text-slate-500 dark:text-zinc-400 font-normal leading-relaxed">{cat.description}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {nav('Continue to Details')}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          STEP 3: WORK DETAILS & REQUIREMENTS
          ───────────────────────────────────────────────────────────── */}
      {step === 3 && (
        <div className="flex flex-col gap-6">
          {heading('Work Details & Requirements', 'More detail helps your Coordinator prepare an accurate fixed quote. Everything here is optional.')}

          <div className="bg-white dark:bg-[#121216] border border-stone-200/90 dark:border-zinc-800/90 rounded-3xl p-6 shadow-xs flex flex-col gap-5">
            <div>
              <label className={labelCls} htmlFor="title">
                Project Title
              </label>
              <input
                id="title"
                type="text"
                className={`${fieldCls} font-medium`}
                maxLength={150}
                placeholder="e.g. Restaurant Website & Table Booking. Leave blank and we will write one."
                value={form.title}
                onChange={(e) => set('title', e.target.value)}
              />
            </div>

            <div>
              <label className={labelCls} htmlFor="details">
                Detailed Scope or Requirements
              </label>
              <textarea
                id="details"
                className={`${fieldCls} p-4 font-normal leading-relaxed`}
                rows={4}
                maxLength={10000}
                placeholder="Mention specific features, target audience, integration needs, or success metrics..."
                value={form.detailedDescription}
                onChange={(e) => set('detailedDescription', e.target.value)}
              />
            </div>

            {/* Progressive Disclosure for Links & Attachments */}
            {!showOptionalFields ? (
              <button
                type="button"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#EE6B50] dark:text-orange-400 hover:underline cursor-pointer py-1 self-start"
                onClick={() => setShowOptionalFields(true)}
              >
                <Plus size={14} />
                <span>Add reference links, attachments, features, or tech preferences (Optional)</span>
              </button>
            ) : (
              <div className="flex flex-col gap-4 pt-3 border-t border-stone-100 dark:border-zinc-800">
                <div>
                  <span className={labelCls}>Must-have Features (Optional)</span>
                  {listEditor('requiredFeatures', 'e.g. Online table booking')}
                </div>

                <div>
                  <span className={labelCls}>Reference Links or Inspiration (Optional)</span>
                  {listEditor('referenceLinks', 'https://example.com or Figma prototype link', 'url')}
                </div>

                <div>
                  <label className={labelCls} htmlFor="tech">
                    Preferred Technologies (Optional)
                  </label>
                  <input
                    id="tech"
                    type="text"
                    className={`${fieldCls} font-normal`}
                    maxLength={500}
                    placeholder="e.g. Next.js, React, Node, Shopify, or leave it to your Coordinator"
                    value={form.preferredTech}
                    onChange={(e) => set('preferredTech', e.target.value)}
                  />
                </div>

                <div>
                  <label className={labelCls} htmlFor="notes">
                    Additional Notes (Optional)
                  </label>
                  <textarea
                    id="notes"
                    className={`${fieldCls} font-normal leading-relaxed`}
                    rows={2}
                    maxLength={5000}
                    value={form.additionalNotes}
                    onChange={(e) => set('additionalNotes', e.target.value)}
                  />
                </div>

                <div>
                  <span className={labelCls}>Attachments (Optional)</span>
                  {editingDraft ? (
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Files cannot be added to a saved draft yet. Send the request, then share files with your Coordinator in the project chat.
                    </p>
                  ) : (
                    <>
                      <input ref={fileRef} type="file" className="hidden" multiple onChange={onFiles} />
                      <button
                        type="button"
                        disabled={uploading || files.length >= MAX_FILES}
                        onClick={() => fileRef.current?.click()}
                        className="w-full border-2 border-dashed border-stone-200 dark:border-zinc-800 rounded-2xl p-5 text-center bg-stone-50/50 dark:bg-zinc-900/30 hover:bg-orange-50/30 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {uploading ? (
                          <Loader2 size={24} className="text-[#EE6B50] mx-auto mb-1.5 animate-spin" />
                        ) : (
                          <UploadCloud size={24} className="text-[#EE6B50] mx-auto mb-1.5" />
                        )}
                        <span className="block text-xs font-semibold text-slate-800 dark:text-white">
                          {uploading ? 'Uploading attachments...' : 'Click to attach mockups, briefs, or assets'}
                        </span>
                        <span className="block text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
                          Up to {MAX_FILES} files, {formatBytes(MAX_ATTACHMENT_BYTES)} each
                        </span>
                      </button>
                    </>
                  )}

                  {files.length > 0 && (
                    <ul className="flex flex-wrap gap-2 mt-2.5">
                      {files.map((f, i) => (
                        <li
                          key={f.attachment.id || i}
                          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-orange-50 text-[#D95236] dark:bg-orange-950/60 dark:text-orange-300 border border-orange-100 dark:border-orange-900"
                        >
                          <Paperclip size={12} />
                          <span className="max-w-[220px] truncate">{f.attachment.name}</span>
                          <span className="text-[10px] opacity-70">{formatBytes(f.attachment.sizeBytes)}</span>
                          {f.input && (
                            <button
                              type="button"
                              aria-label={`Remove ${f.attachment.name}`}
                              onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                              className="ml-1 hover:text-red-600 font-bold cursor-pointer"
                            >
                              <X size={12} />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>

          {nav('Continue to Budget')}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          STEP 4: BUDGET ALLOCATION
          ───────────────────────────────────────────────────────────── */}
      {step === STEP_BUDGET && (
        <div className="flex flex-col gap-6">
          {heading(
            'What budget do you have in mind?',
            'Tell us what you can spend. Your Coordinator uses it to shape one fixed quote, and you pay only if you accept it.',
          )}

          {editingDraft && (
            <p className="text-xs text-slate-500 dark:text-zinc-400 -mt-2">
              For a saved draft you can change the amounts, but not switch between these options yet.
            </p>
          )}

          {/* Quick preset chips */}
          <div className="flex gap-2 flex-wrap">
            {(!editingDraft || form.budget.type === 'fixed') && BUDGET_PRESETS.map((amount) => {
              const minor = rupeesToPaise(amount);
              const active = form.budget.type === 'fixed' && form.budget.fixedMinor === minor;
              return (
                <button
                  key={amount}
                  type="button"
                  aria-pressed={active}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white shadow-xs'
                      : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border border-stone-200 dark:border-zinc-800 hover:bg-stone-50'
                  }`}
                  onClick={() => set('budget', { type: 'fixed', fixedMinor: minor })}
                >
                  ₹{amount.toLocaleString('en-IN')}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3" role="radiogroup" aria-label="Budget">
            {/* Range */}
            <label className={`${optionCardCls(form.budget.type === 'range')} ${budgetLocked('range') ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
              <input
                type="radio"
                name="budget_type"
                disabled={budgetLocked('range')}
                checked={form.budget.type === 'range'}
                onChange={() =>
                  set('budget', form.budget.type === 'range' ? form.budget : { ...DEFAULT_BUDGET, ...pickRange(form.budget) })
                }
                className="mt-1 accent-[#EE6B50]"
              />
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white mb-0.5">Budget Range</h3>
                <p className={`text-xs text-slate-500 dark:text-zinc-400 font-normal ${form.budget.type === 'range' ? 'mb-3' : ''}`}>
                  Give a flexible minimum and maximum.
                </p>

                {form.budget.type === 'range' && (
                  <div className="flex gap-3 items-center max-w-md">
                    {rupeeInput('Min (₹)', form.budget.minMinor, (v) => set('budget', { ...form.budget, minMinor: v }))}
                    <span className="text-slate-400 font-semibold text-xs mt-5">to</span>
                    {rupeeInput('Max (₹)', form.budget.maxMinor, (v) => set('budget', { ...form.budget, maxMinor: v }))}
                  </div>
                )}
              </div>
            </label>

            {/* Fixed */}
            <label className={`${optionCardCls(form.budget.type === 'fixed')} ${budgetLocked('fixed') ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
              <input
                type="radio"
                name="budget_type"
                disabled={budgetLocked('fixed')}
                checked={form.budget.type === 'fixed'}
                onChange={() =>
                  set('budget', form.budget.type === 'fixed' ? form.budget : { type: 'fixed', fixedMinor: form.budget.maxMinor ?? rupeesToPaise(75_000) })
                }
                className="mt-1 accent-[#EE6B50]"
              />
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white mb-0.5">Fixed Budget</h3>
                <p className={`text-xs text-slate-500 dark:text-zinc-400 font-normal ${form.budget.type === 'fixed' ? 'mb-3' : ''}`}>
                  A firm ceiling for the entire scope.
                </p>

                {form.budget.type === 'fixed' && (
                  <div className="max-w-[240px] flex">
                    {rupeeInput('Amount (₹)', form.budget.fixedMinor, (v) => set('budget', { type: 'fixed', fixedMinor: v }))}
                  </div>
                )}
              </div>
            </label>

            {/* Estimate by AssignX */}
            <label className={`${optionCardCls(form.budget.type === 'estimate')} ${budgetLocked('estimate') ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
              <input
                type="radio"
                name="budget_type"
                disabled={budgetLocked('estimate')}
                checked={form.budget.type === 'estimate'}
                onChange={() => set('budget', { type: 'estimate' })}
                className="mt-1 accent-[#EE6B50]"
              />
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white mb-0.5">I need AssignX to estimate it</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 font-normal">
                  Your Coordinator will review the brief and send a fixed quote.
                </p>
              </div>
            </label>
          </div>

          {nav('Continue to Timeline')}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          STEP 5: TIMELINE
          ───────────────────────────────────────────────────────────── */}
      {step === STEP_TIMELINE && (
        <div className="flex flex-col gap-6">
          {heading('When do you need this completed?', 'Your fixed quote will include a delivery date based on this.')}

          {editingDraft && (
            <p className="text-xs text-slate-500 dark:text-zinc-400 -mt-2">
              For a saved draft you can change the date, but not switch between these options yet.
            </p>
          )}

          <div className="flex flex-col gap-3" role="radiogroup" aria-label="Timeline">
            {TIMELINE_OPTIONS.map((o) => {
              const selected = form.timelineType === o.id;
              const locked = editingDraft && !selected;
              return (
                <label key={o.id} className={`${optionCardCls(selected)} ${locked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
                  <input
                    type="radio"
                    name="timeline_type"
                    disabled={locked}
                    checked={selected}
                    onChange={() => set('timelineType', o.id)}
                    className="mt-1 accent-[#EE6B50]"
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-white mb-0.5">{o.title}</h3>
                    <p className={`text-xs text-slate-500 dark:text-zinc-400 font-normal ${o.id === 'deadline' && selected ? 'mb-3' : ''}`}>{o.desc}</p>

                    {o.id === 'deadline' && selected && (
                      <div className="max-w-[240px]">
                        <input
                          type="date"
                          min={today()}
                          className="w-full bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-semibold"
                          value={form.deadlineDate}
                          onChange={(e) => set('deadlineDate', e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          {nav('Review Work Request')}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          STEP 6: BRIEF & REVIEW
          ───────────────────────────────────────────────────────────── */}
      {step === STEP_REVIEW && (
        <div className="flex flex-col gap-6">
          {heading(
            'Confirm Your Work Request',
            'A Coordinator will review your request and send you one fixed quote. You pay only if you accept it.',
          )}

          <div className="flex flex-col gap-4">
            {/* Scope Brief Box */}
            <div className="bg-white dark:bg-[#121216] border border-stone-200/90 dark:border-zinc-800/90 rounded-2xl p-5 shadow-xs">
              <div className="flex justify-between items-center mb-2">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Scope Brief</span>
                <button className="text-xs font-semibold text-[#EE6B50] hover:underline cursor-pointer" onClick={() => go(1)}>
                  Edit
                </button>
              </div>
              <h3 className="text-base font-semibold text-slate-950 dark:text-white mb-1.5">
                {form.title.trim() || 'Title will be written from your description'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed font-normal whitespace-pre-line">{form.outcomeDescription.trim()}</p>
              {clean(form.requiredFeatures).length > 0 && (
                <ul className="mt-3 list-disc pl-5 text-xs text-slate-600 dark:text-zinc-400 space-y-0.5">
                  {clean(form.requiredFeatures).map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* Summary Pods */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className={podCls}>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Category</span>
                  <button className="text-xs font-semibold text-[#EE6B50] hover:underline cursor-pointer" onClick={() => go(2)}>
                    Edit
                  </button>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-orange-50 text-[#EE6B50] dark:bg-orange-950/60 dark:text-orange-400 px-2.5 py-0.5 rounded-full">
                  <CategoryIcon category={form.category} size={12} />
                  {categoryLabel(form.category)}
                </span>
              </div>

              <div className={podCls}>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Budget</span>
                  <button className="text-xs font-semibold text-[#EE6B50] hover:underline cursor-pointer" onClick={() => go(STEP_BUDGET)}>
                    Edit
                  </button>
                </div>
                <div className="text-sm font-semibold text-slate-950 dark:text-white">{budgetText(form.budget)}</div>
              </div>

              <div className={podCls}>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Timeline</span>
                  <button className="text-xs font-semibold text-[#EE6B50] hover:underline cursor-pointer" onClick={() => go(STEP_TIMELINE)}>
                    Edit
                  </button>
                </div>
                <div className="text-sm font-semibold text-slate-950 dark:text-white">{timelineText}</div>
              </div>

              <div className={podCls}>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Files</span>
                  <button
                    className="text-xs font-semibold text-[#EE6B50] hover:underline cursor-pointer"
                    onClick={() => {
                      setShowOptionalFields(true);
                      go(3);
                    }}
                  >
                    Edit
                  </button>
                </div>
                <div className="text-sm font-semibold text-slate-950 dark:text-white">
                  {files.length ? `${files.length} attached` : 'No files attached'}
                </div>
              </div>
            </div>
          </div>

          {errorBox}

          <div className="flex items-center justify-between pt-4 border-t border-stone-200/80 dark:border-zinc-800 gap-3 flex-wrap">
            <button type="button" disabled={busy !== null || uploading} className={backBtnCls} onClick={() => void save('draft')}>
              {busy === 'draft' ? 'Saving...' : 'Save as Draft'}
            </button>

            <button
              type="button"
              disabled={busy !== null || uploading}
              className="flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] hover:brightness-105 active:scale-98 text-white font-semibold text-sm shadow-sm hover:shadow-md disabled:opacity-60 transition-all cursor-pointer"
              onClick={() => void save('submit')}
            >
              {busy === 'submit' ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Submitting Work Request...</span>
                </>
              ) : (
                <>
                  <span>Submit Work Request</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
