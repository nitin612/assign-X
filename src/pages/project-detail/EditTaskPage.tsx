/*
 * Edit Task screen (`PATCH /projects/:id`). Shown only when `allowedActions` includes `edit`.
 * Sends only changed fields; `fileIds` is always the full final list. A 409 means the task is locked.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Loader2,
  Lock,
  Paperclip,
  Save,
  UploadCloud,
  X,
} from 'lucide-react';
import { useNavigation } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import {
  ApiError,
  errorMessage,
  formatBytes,
  resolveSignedFileUrl,
  workService,
  type ApiUpdateProjectBody,
  type PrdTimingOption,
  type PrdUrgencyTier,
} from '../../services';
import {
  DEADLINE_QUICK_OPTIONS,
  PRD_CATEGORIES,
  URGENCY_TIERS,
  getPrdCategory,
  type PrdCategorySlug,
} from '../../config/prdCategories';
import { ATTACHMENT_ACCEPT, ATTACHMENT_LIMITS, validateAttachmentFiles } from '../../lib/attachments';
import { localToday } from '../../lib/dates';
import {
  BRIEF_FIELD_CLS,
  normalizeAnswersRecord,
  parseApiValidationErrors,
  validateBriefFields,
} from '../../lib/projectForm';
import { BriefQuestionFields } from '../../components/work/BriefQuestionFields';
import { CategoryIcon } from '../../components/common/CategoryIcon';
import { ErrorBlock, Loading } from '../../components/common/LoadStates';
import { NotFoundPage } from '../NotFoundPage';
import type { Project, ProjectAttachment } from '../../types';

interface EditableSnapshot {
  category: PrdCategorySlug;
  description: string;
  answers: Record<string, string | string[]>;
  extraNotes: string;
  timing: PrdTimingOption;
  customDate: string;
  urgency: PrdUrgencyTier;
  fileIds: string[];
}

function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as Record<string, unknown>).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

function initialFromProject(p: Project): EditableSnapshot {
  const timing: PrdTimingOption =
    p.timing ?? (p.deadlineDate ? 'custom' : 'none');
  return {
    category: p.prdCategory,
    description: p.outcomeDescription ?? '',
    answers: normalizeAnswersRecord(p.categoryAnswers),
    extraNotes: p.additionalNotes ?? '',
    timing,
    customDate: p.customDate ?? p.deadlineDate ?? '',
    urgency: p.urgency ?? 'standard',
    fileIds: p.attachments.map((a) => a.id),
  };
}

export const EditTaskPage: React.FC = () => {
  const { currentRoute, navigate } = useNavigation();
  const { rememberProject } = useApp();
  const projectId = currentRoute.params.projectId;

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [category, setCategory] = useState<PrdCategorySlug>('other');
  const [description, setDescription] = useState('');
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [extraNotes, setExtraNotes] = useState('');
  const [timing, setTiming] = useState<PrdTimingOption>('none');
  const [customDate, setCustomDate] = useState('');
  const [urgency, setUrgency] = useState<PrdUrgencyTier>('standard');
  const [files, setFiles] = useState<ProjectAttachment[]>([]);

  const initialRef = useRef<EditableSnapshot | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [questionErrors, setQuestionErrors] = useState<Record<string, string>>({});
  const [timingErrors, setTimingErrors] = useState<{ timing?: string; customDate?: string; urgency?: string }>({});
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [lockedMessage, setLockedMessage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setLoadError(null);
    workService
      .getProject(projectId)
      .then((p) => {
        if (cancelled) return;
        setProject(p);
        const snap = initialFromProject(p);
        initialRef.current = snap;
        setCategory(snap.category);
        setDescription(snap.description);
        setAnswers(snap.answers);
        setExtraNotes(snap.extraNotes);
        setTiming(snap.timing);
        setCustomDate(snap.customDate);
        setUrgency(snap.urgency);
        setFiles(p.attachments);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 403)) setNotFound(true);
        else setLoadError(errorMessage(err, 'Could not load this task.'));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  if (!projectId || notFound) return <NotFoundPage />;
  if (loading) {
    return (
      <div className="w-full py-4 sm:py-6">
        <Loading label="Loading task..." variant="detail" />
      </div>
    );
  }
  if (loadError || !project) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-4">
        <ErrorBlock message={loadError ?? 'Could not load this task.'} onRetry={() => navigate(`/work/${encodeURIComponent(projectId)}`)} />
      </div>
    );
  }

  const canEdit = Boolean(project.allowedActions?.includes('edit')) && !lockedMessage;
  if (!canEdit) {
    return (
      <div className="max-w-2xl mx-auto py-8 space-y-5">
        <button
          type="button"
          onClick={() => navigate(`/work/${encodeURIComponent(project.id)}`)}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-zinc-300 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to task</span>
        </button>
        <div className="p-6 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 space-y-3">
          <div className="flex items-center gap-2.5 text-slate-950 dark:text-white">
            <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h1 className="text-lg font-bold">This task is locked for editing</h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-zinc-400">
            {lockedMessage ?? 'You can edit a task only before your quote is ready or payment starts. Use the task chat if you need to add details.'}
          </p>
          <button
            type="button"
            onClick={() => navigate(`/work/${encodeURIComponent(project.id)}`)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            Return to task
          </button>
        </div>
      </div>
    );
  }

  const activeCategory = getPrdCategory(category);
  const clearFieldError = (key: string) => {
    setQuestionErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleCategoryChange = (nextSlug: PrdCategorySlug) => {
    if (nextSlug === category) return;
    setCategory(nextSlug);
    setAnswers({});
    setCategoryError(null);
    setQuestionErrors({});
  };

  const handleAddFiles = async (incoming: File[]) => {
    if (!incoming.length || uploading || saving) return;
    const existingBytes = files.reduce((s, f) => s + f.sizeBytes, 0);
    const { accepted, error } = await validateAttachmentFiles(incoming, files.length, existingBytes);
    setQuestionErrors((prev) => {
      const next = { ...prev };
      if (error) next.files = error;
      else delete next.files;
      return next;
    });
    if (!accepted.length) return;

    setUploading(true);
    try {
      const uploaded: ProjectAttachment[] = [];
      for (const f of accepted) {
        const res = await workService.uploadAttachment(f);
        uploaded.push({ ...res.attachment, id: res.id });
      }
      setFiles((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setQuestionErrors((prev) => ({
        ...prev,
        files: errorMessage(err, 'Could not upload one or more files. Please try again.'),
      }));
    } finally {
      setUploading(false);
    }
  };

  const handleOpenFile = async (fileId: string) => {
    setOpeningFileId(fileId);
    setFormError(null);
    try {
      const res = await workService.getFileUrl(project.id, fileId);
      const url = resolveSignedFileUrl(res?.url);
      if (!url) throw new Error('bad url');
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setQuestionErrors((prev) => ({
        ...prev,
        files: errorMessage(err, 'Could not open this file right now.'),
      }));
    } finally {
      setOpeningFileId(null);
    }
  };

  const buildPatch = (): ApiUpdateProjectBody => {
    const initial = initialRef.current;
    if (!initial) return {};
    const patch: ApiUpdateProjectBody = {};
    const trimmedDesc = description.trim();
    const trimmedNotes = extraNotes.trim();
    const currentFileIds = files.map((f) => f.id);

    if (category !== initial.category) patch.category = category;
    if (trimmedDesc !== initial.description.trim()) patch.description = trimmedDesc;
    if (stableJson(answers) !== stableJson(initial.answers) || category !== initial.category) {
      patch.answers = answers;
    }
    if (trimmedNotes !== initial.extraNotes.trim()) patch.extraNotes = trimmedNotes;
    if (timing !== initial.timing) {
      patch.timing = timing;
      patch.customDate = timing === 'custom' ? customDate : null;
      patch.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } else if (timing === 'custom' && customDate !== initial.customDate) {
      patch.customDate = customDate;
      patch.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    }
    if (urgency !== initial.urgency) patch.urgency = urgency;
    if (stableJson(currentFileIds) !== stableJson(initial.fileIds)) {
      patch.fileIds = currentFileIds;
    }
    return patch;
  };

  const pendingPatch = buildPatch();
  const hasChanges = Object.keys(pendingPatch).length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploading) return;
    setFormError(null);
    setCategoryError(null);

    const errs = validateBriefFields(category, description, answers, extraNotes);
    const nextTimingErrors: { timing?: string; customDate?: string; urgency?: string } = {};
    if (timing === 'custom' && !customDate) {
      nextTimingErrors.customDate = 'Pick a target date or choose another timing option.';
    }
    setQuestionErrors(errs);
    setTimingErrors(nextTimingErrors);
    if (Object.keys(errs).length > 0 || Object.keys(nextTimingErrors).length > 0) {
      setFormError('Please fix the highlighted fields before saving.');
      return;
    }

    if (!hasChanges) {
      navigate(`/work/${encodeURIComponent(project.id)}`);
      return;
    }

    setSaving(true);
    try {
      const updated = await workService.updateProject(project.id, pendingPatch);
      rememberProject(updated);
      navigate(`/work/${encodeURIComponent(updated.id)}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setLockedMessage('This task is now locked because your quote or cancellation is already being processed.');
      } else {
        const parsed = parseApiValidationErrors(err);
        if (parsed.categoryError) setCategoryError(parsed.categoryError);
        if (Object.keys(parsed.questionErrors).length > 0) setQuestionErrors(parsed.questionErrors);
        if (Object.keys(parsed.timingErrors).length > 0) setTimingErrors(parsed.timingErrors);
        setFormError(errorMessage(err, 'Could not save your changes right now. Please try again.'));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(`/work/${encodeURIComponent(project.id)}`)}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to {project.projectCode}</span>
        </button>
      </div>

      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">
          Edit task
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Update your brief or attachments before your quote is finalised.
        </p>
      </div>

      {formError && (
        <div role="alert" aria-live="polite" className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-sm text-rose-700 dark:text-rose-300">
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 bg-white dark:bg-[#121216] border border-stone-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xs">
        <div className="space-y-2.5">
          <label className="block text-sm font-semibold text-slate-900 dark:text-white">Category</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {PRD_CATEGORIES.map((cat) => {
              const selected = category === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => handleCategoryChange(cat.slug)}
                  aria-pressed={selected}
                  className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#EE6B50] ring-2 ring-[#EE6B50]/20 bg-orange-50/40 dark:bg-orange-950/20'
                      : 'border-stone-200 dark:border-zinc-800 hover:border-stone-300'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: cat.bgColor, color: cat.color }}
                  >
                    <CategoryIcon category={cat.slug} size={15} />
                  </span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">{cat.label}</span>
                </button>
              );
            })}
          </div>
          {categoryError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {categoryError}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="edit-desc" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1">
            {activeCategory.slug === 'other' ? 'Tell us everything' : 'What do you need done'}{' '}
            <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="edit-desc"
            rows={4}
            maxLength={3000}
            value={description}
            onChange={(e) => {
              clearFieldError('description');
              setDescription(e.target.value);
            }}
            aria-invalid={questionErrors.description ? 'true' : undefined}
            className={BRIEF_FIELD_CLS(Boolean(questionErrors.description))}
          />
          <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>{description.trim().length} / 3000 characters</span>
            {questionErrors.description && (
              <span role="alert" className="text-rose-600 dark:text-rose-400 font-medium">
                {questionErrors.description}
              </span>
            )}
          </div>
        </div>

        {activeCategory.questions.length > 0 && (
          <BriefQuestionFields
            questions={activeCategory.questions}
            answers={answers}
            errors={questionErrors}
            onSetAnswer={(key, value) => {
              clearFieldError(key);
              setAnswers((prev) => ({ ...prev, [key]: value }));
            }}
            onToggleMulti={(key, option) => {
              clearFieldError(key);
              setAnswers((prev) => {
                const cur = Array.isArray(prev[key]) ? (prev[key] as string[]) : [];
                const next = cur.includes(option) ? cur.filter((x) => x !== option) : [...cur, option];
                return { ...prev, [key]: next };
              });
            }}
          />
        )}

        <div>
          <label className="block text-sm font-semibold text-slate-900 dark:text-white mb-1">
            Reference files
          </label>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mb-2">
            Up to {ATTACHMENT_LIMITS.maxFiles} files, 25 MB each, 100 MB total.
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
              void handleAddFiles(Array.from(e.dataTransfer.files));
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
                void handleAddFiles(Array.from(e.target.files ?? []));
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            />
            {uploading ? (
              <Loader2 className="w-6 h-6 mx-auto text-[#EE6B50] animate-spin" />
            ) : (
              <UploadCloud className="w-6 h-6 mx-auto text-slate-400" />
            )}
            <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-zinc-300">
              {uploading ? 'Uploading files...' : 'Drag and drop files here, or '}
              {!uploading && (
                <button
                  type="button"
                  disabled={files.length >= ATTACHMENT_LIMITS.maxFiles}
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
          {files.length > 0 && (
            <ul className="mt-3 space-y-2">
              {files.map((item) => (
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
                      onClick={() => void handleOpenFile(item.id)}
                      className="min-h-[36px] px-2.5 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {openingFileId === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ExternalLink className="w-3.5 h-3.5" />}
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => {
                        clearFieldError('files');
                        setFiles((prev) => prev.filter((f) => f.id !== item.id));
                      }}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {activeCategory.slug !== 'other' && (
          <div>
            <label htmlFor="edit-notes" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Anything else we should know
            </label>
            <textarea
              id="edit-notes"
              rows={2}
              maxLength={1000}
              value={extraNotes}
              onChange={(e) => {
                clearFieldError('additionalNotes');
                setExtraNotes(e.target.value);
              }}
              className={BRIEF_FIELD_CLS(Boolean(questionErrors.additionalNotes))}
            />
            {questionErrors.additionalNotes && (
              <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                {questionErrors.additionalNotes}
              </p>
            )}
          </div>
        )}

        <div className="space-y-3">
          <label className="block text-sm font-semibold text-slate-900 dark:text-white">When do you need it</label>
          <div className="flex flex-wrap gap-2">
            {DEADLINE_QUICK_OPTIONS.map((opt) => {
              const selected = timing === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setTiming(opt.value);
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
          {timing === 'custom' && (
            <div className="pt-2 max-w-xs">
              <label htmlFor="edit-custom-date" className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Target date
              </label>
              <input
                id="edit-custom-date"
                type="date"
                min={localToday()}
                value={customDate}
                onChange={(e) => {
                  setCustomDate(e.target.value);
                  setTimingErrors((prev) => ({ ...prev, customDate: undefined }));
                }}
                className={BRIEF_FIELD_CLS(Boolean(timingErrors.customDate))}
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
              const selected = urgency === tier.value;
              return (
                <button
                  key={tier.value}
                  type="button"
                  onClick={() => {
                    setUrgency(tier.value);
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

        <div className="pt-4 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => navigate(`/work/${encodeURIComponent(project.id)}`)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-stone-300 dark:border-zinc-700 text-sm font-semibold text-slate-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploading || !hasChanges}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
