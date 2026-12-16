/*
 * Project Page (PRD 9.3 & 9.4):
 * Two-pane on desktop (~40% left status-driven pane, ~60% right ChatThread).
 * Mobile collapses to a Details/Chat toggle, defaulting to Chat once work is underway.
 * 403 and 404 render the same 404 page (FR-PR-002).
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Flag,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useNavigation } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import {
  ApiError,
  PRD_STATUS_LABEL,
  STATUS_TONE,
  apiClient,
  categoryLabel,
  describeTimeline,
  errorMessage,
  formatBytes,
  formatDate,
  formatDateTime,
  formatMoney,
  userService,
  workService,
} from '../../services';
import { sanitizeViewerHtml } from '../../lib/sanitizeHtml';
import { getPrdCategory } from '../../config/prdCategories';
import type { Project } from '../../types';
import { ErrorBlock, Loading, NotAvailable } from '../../components/common/LoadStates';
import { ChatThread } from '../../components/chat/ChatThread';
import { Dialog } from '../../components/common/Dialog';
import { PayQuoteModal } from '../../components/modals/PayQuoteModal';
import { ApproveDeliveryModal } from '../../components/modals/ApproveDeliveryModal';
import { RequestChangesModal } from '../../components/modals/RequestChangesModal';
import { NotFoundPage } from '../NotFoundPage';
import { track } from '../../lib/analytics';

const FLAG_REASONS = [
  'Taking too long',
  'Quality concern',
  'Communication',
  'Not what I asked for',
  'Other',
] as const;

const TONE_BADGE: Record<string, string> = {
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  info: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900',
  warning: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  danger: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
};

export const ProjectDetailPage: React.FC = () => {
  const { currentRoute, navigate } = useNavigation();
  const { currentUser, rememberProject } = useApp();
  const projectId = currentRoute.params.projectId;

  const [result, setResult] = useState<{
    id: string;
    project?: Project;
    error?: string;
    notFound?: boolean;
  } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [mobilePane, setMobilePane] = useState<'details' | 'chat'>('details');

  // Action dialogs
  const [payOpen, setPayOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [flagOpen, setFlagOpen] = useState(false);

  // Action states
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [flagReason, setFlagReason] = useState<string>(FLAG_REASONS[0]);
  const [flagDetail, setFlagDetail] = useState('');
  const [flagBusy, setFlagBusy] = useState(false);
  const [flagError, setFlagError] = useState<string | null>(null);
  const [flagConfirmed, setFlagConfirmed] = useState(false);

  const [coordStars, setCoordStars] = useState(0);
  const [expertStars, setExpertStars] = useState(0);
  const [ratingSaved, setRatingSaved] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);

  const [invoiceMsg, setInvoiceMsg] = useState<string | null>(null);
  const [viewerHtml, setViewerHtml] = useState<string | null>(null);
  const [viewerUnavailable, setViewerUnavailable] = useState(false);
  const [creditBalanceInr, setCreditBalanceInr] = useState(0);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    workService.getWorkRequest(projectId).then(
      (p) => {
        if (cancelled) return;
        setResult({ id: projectId, project: p });
        rememberProject(p);
        if (
          p.prdStatus === 'in_progress' ||
          p.prdStatus === 'in_review' ||
          p.prdStatus === 'delivered' ||
          p.prdStatus === 'completed'
        ) {
          setMobilePane('chat');
        } else {
          setMobilePane('details');
        }
        if (p.prdStatus === 'awaiting_payment' && p.quote) {
          userService.getCredits().then((credits) => {
            if (!cancelled && typeof credits?.balanceInr === 'number') {
              setCreditBalanceInr(credits.balanceInr);
            }
          }).catch(() => {
            /* credits endpoint optional */
          });
          track('quote_viewed', {
            hours_since_quote: Math.max(0, Math.round((Date.now() - new Date(p.updatedAt).getTime()) / 3600_000)),
          });
        }
        if (p.prdStatus === 'delivered' && p.deliveredAt) {
          track('delivery_viewed', {
            hours_since_delivery: Math.max(0, Math.round((Date.now() - new Date(p.deliveredAt).getTime()) / 3600_000)),
          });
        }
      },
      (err) => {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
          // FR-PR-002: 403 and 404 must be indistinguishable
          setResult({ id: projectId, notFound: true });
        } else {
          setResult({ id: projectId, error: errorMessage(err, 'Could not load this project.') });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [projectId, reloadKey, rememberProject]);

  const current = result && result.id === projectId ? result : null;
  const project = current?.project ?? null;

  // Attempt live viewer load for Writing & Research while in_progress / in_review
  useEffect(() => {
    if (!project) return;
    const isDoc = project.prdCategory === 'writing' || project.prdCategory === 'research';
    if (!isDoc || (project.prdStatus !== 'in_progress' && project.prdStatus !== 'in_review')) return;
    let cancelled = false;
    apiClient
      .get<{ html?: string }>(`/projects/${encodeURIComponent(project.id)}/viewer`)
      .then((res) => {
        if (!cancelled && res?.html) setViewerHtml(res.html);
      })
      .catch(() => {
        if (!cancelled) setViewerUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [project]);

  const refresh = useCallback(() => {
    setResult(null);
    setReloadKey((k) => k + 1);
  }, []);

  if (!projectId || current?.notFound) {
    return <NotFoundPage />;
  }

  if (current?.error) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-4">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-zinc-300 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Dashboard</span>
        </button>
        <ErrorBlock message={current.error} onRetry={refresh} />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <Loading label="Loading project..." />
      </div>
    );
  }

  const st = project.prdStatus;
  const canSelfCancel = st === 'awaiting_quote' || st === 'awaiting_payment';
  const catConfig = getPrdCategory(project.prdCategory);
  const freeRevisionsLeft = Math.max(0, 3 - project.revisionCount);

  const handleCancelProject = async () => {
    setCancelBusy(true);
    setCancelError(null);
    try {
      const updated = await workService.cancelProject(project.id);
      setResult({ id: project.id, project: updated });
      rememberProject(updated);
      setCancelOpen(false);
    } catch (err) {
      if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setCancelError('Self-serve cancellation is not available yet. Please contact Support if you need to cancel.');
      } else if (err instanceof ApiError && (err.status === 409 || err.status === 422)) {
        refresh();
        setCancelError(errorMessage(err));
      } else {
        setCancelError(errorMessage(err, 'Could not cancel this task right now.'));
      }
    } finally {
      setCancelBusy(false);
    }
  };

  const handleFlagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (flagDetail.trim().length < 20) {
      setFlagError('Please provide at least 20 characters describing what is wrong.');
      return;
    }
    setFlagBusy(true);
    setFlagError(null);
    try {
      const res = await workService.raiseFlag(project.id, flagReason, flagDetail.trim());
      track('flag_raised', { reason: flagReason, flag_number: res.flagCount });
      setResult((prev) =>
        prev?.project ? { ...prev, project: { ...prev.project, flagCount: res.flagCount } } : prev,
      );
      setFlagDetail('');
      setFlagConfirmed(true);
      setFlagOpen(false);
    } catch (err) {
      if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setFlagError('Project flagging is not available yet. You can contact Support directly.');
      } else {
        setFlagError(errorMessage(err, 'Could not raise a flag right now.'));
      }
    } finally {
      setFlagBusy(false);
    }
  };

  const handleDownloadInvoice = async () => {
    setInvoiceMsg(null);
    try {
      const blob = await apiClient.download(`/projects/${encodeURIComponent(project.id)}/invoice`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.invoiceNumber ?? project.projectCode}-invoice.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setInvoiceMsg('GST invoice PDF download is not available yet.');
      } else {
        setInvoiceMsg(errorMessage(err, 'Could not download invoice.'));
      }
    }
  };

  const handleRateSubmit = async () => {
    if (!coordStars && !expertStars) return;
    setRatingBusy(true);
    setRatingError(null);
    try {
      await workService.rateProject(project.id, {
        coordinatorStars: coordStars || undefined,
        expertRatings: expertStars ? [{ expertLabel: catConfig.expertLabel, stars: expertStars }] : undefined,
      });
      if (coordStars) track('rating_submitted', { subject_type: 'coordinator', stars: coordStars });
      if (expertStars) track('rating_submitted', { subject_type: 'expert', stars: expertStars });
      setRatingSaved(true);
    } catch (err) {
      if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setRatingError('Ratings are not available yet.');
      } else {
        setRatingError(errorMessage(err, 'Could not submit ratings.'));
      }
    } finally {
      setRatingBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Top breadcrumb & header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to dashboard</span>
        </button>

        {/* Mobile pane switcher (PRD 9.3) */}
        <div className="flex lg:hidden rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1">
          <button
            type="button"
            onClick={() => setMobilePane('details')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
              mobilePane === 'details'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            Details
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('chat')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              mobilePane === 'chat'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Chat</span>
          </button>
        </div>
      </div>

      {/* Two-pane layout: ~40% Left Details & Actions / ~60% Right Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANE (~40% -> 5 cols on 12-col grid) */}
        <section
          aria-label="Project details and actions"
          className={`lg:col-span-5 space-y-4 ${mobilePane === 'details' ? 'block' : 'hidden lg:block'}`}
        >
          {/* Project Header Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                {categoryLabel(project.prdCategory)}
              </span>
              <span className="text-xs font-mono font-bold text-slate-600 dark:text-zinc-400">
                {project.projectCode}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  TONE_BADGE[STATUS_TONE[project.status]] ?? TONE_BADGE.neutral
                }`}
              >
                {(PRD_STATUS_LABEL as Record<string, string>)[st] ?? (st === 'DRAFT' ? 'Draft' : String(st))}
              </span>
            </div>

            <h1 className="text-xl font-extrabold text-slate-950 dark:text-white tracking-tight">
              {project.title}
            </h1>

            <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-zinc-800 text-xs">
              <div>
                <dt className="text-slate-500 dark:text-zinc-400">Submitted</dt>
                <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {formatDate(project.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-zinc-400">Timing</dt>
                <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {describeTimeline(project)}
                </dd>
              </div>
              {project.urgency && (
                <div>
                  <dt className="text-slate-500 dark:text-zinc-400">Urgency</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white capitalize mt-0.5">
                    {project.urgency}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-slate-500 dark:text-zinc-400">Point of contact</dt>
                <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">Coordinator</dd>
              </div>
            </dl>
          </div>

          {/* STATUS-SPECIFIC ACTION BLOCKS */}

          {st === 'awaiting_quote' && (
            <div className="p-5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200 dark:border-blue-900/60 text-sm text-blue-950 dark:text-blue-100 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Preparing your quote</p>
                <p className="mt-1 text-xs sm:text-sm text-blue-900/80 dark:text-blue-200/80 leading-relaxed">
                  Your Coordinator is reviewing your brief and will send one fixed price with a delivery commitment shortly.
                </p>
              </div>
            </div>
          )}

          {st === 'awaiting_payment' && (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#121216] border-2 border-[#EE6B50]/60 shadow-xs space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#D95236] dark:text-[#FA795C]">
                  Quote ready
                </span>
                {project.quote?.expiresAt && (
                  <span className="text-xs text-slate-600 dark:text-zinc-400">
                    Expires {formatDateTime(project.quote.expiresAt)}
                  </span>
                )}
              </div>

              {project.quote ? (
                <>
                  <p className="text-3xl font-extrabold text-slate-950 dark:text-white">
                    {formatMoney(project.quote.price.amountMinor)}
                  </p>
                  {project.quote.deliveryDurationHours && (
                    <p className="text-xs text-slate-600 dark:text-zinc-400">
                      Delivery commitment: {project.quote.deliveryDurationHours} hours from payment
                    </p>
                  )}
                  {project.quote.note && (
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-zinc-900 p-3 rounded-xl border border-slate-200 dark:border-zinc-800 whitespace-pre-wrap">
                      {project.quote.note}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => setPayOpen(true)}
                    className="min-h-[44px] w-full px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Pay now ({formatMoney(project.quote.price.amountMinor)})</span>
                  </button>
                </>
              ) : (
                <p className="text-sm text-slate-600 dark:text-zinc-400">
                  Quote details are being finalised. Refresh in a moment.
                </p>
              )}
            </div>
          )}

          {(st === 'in_progress' || st === 'in_review') && (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs space-y-4">
              {st === 'in_review' && (
                <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 text-xs sm:text-sm text-indigo-950 dark:text-indigo-100">
                  <strong>Final checks:</strong> Your Coordinator is running final quality checks before delivering your files.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="text-xs text-slate-500 dark:text-zinc-400 block">Amount paid</span>
                  <span className="font-bold text-slate-950 dark:text-white">
                    {project.quote ? formatMoney(project.quote.price.amountMinor) : 'Paid'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadInvoice()}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Invoice PDF</span>
                </button>
              </div>
              {invoiceMsg && <p className="text-xs text-amber-700 dark:text-amber-300">{invoiceMsg}</p>}

              {/* Live progress area (PRD 9.3, PRJ-010) */}
              <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 dark:text-white">Live progress</span>
                  {typeof project.progressPercent === 'number' && (
                    <span className="font-mono font-semibold text-[#D95236] dark:text-[#FA795C]">
                      {project.progressPercent}%
                    </span>
                  )}
                </div>

                {typeof project.progressPercent === 'number' && (
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-[#EE6B50] transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, project.progressPercent))}%` }}
                    />
                  </div>
                )}

                {project.progressLabel ? (
                  <p className="text-xs text-slate-600 dark:text-zinc-400">
                    {project.progressLabel}
                    {project.progressUpdatedAt ? ` · Updated ${formatDateTime(project.progressUpdatedAt)}` : ''}
                  </p>
                ) : (
                  <NotAvailable
                    compact
                    title="Live progress updates not available yet"
                    description={
                      project.prdCategory === 'writing' || project.prdCategory === 'research'
                        ? 'Sanitised in-app document preview and progress milestones appear here once live tracking is connected.'
                        : 'Coordinator progress updates and stage percentage appear here once live tracking is connected.'
                    }
                  />
                )}

                {viewerHtml && (
                  <div
                    className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-800 dark:text-zinc-200 max-h-60 overflow-y-auto prose prose-xs dark:prose-invert max-w-none"
                    dangerouslySetInnerHTML={{ __html: sanitizeViewerHtml(viewerHtml) }}
                  />
                )}
                {viewerUnavailable && !project.progressLabel && null}
              </div>

              {/* Flagging ("Something wrong?", max 3, PRD 9.3 & FR-PR-008) */}
              <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                {flagConfirmed && (
                  <p className="w-full text-emerald-700 dark:text-emerald-400 font-medium">
                    Escalated. Someone will respond within 2 hours.
                  </p>
                )}
                {project.flagCount >= 3 ? (
                  <button
                    type="button"
                    onClick={() => navigate('/support')}
                    className="min-h-[44px] inline-flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-400 underline cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Contact Support directly</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setFlagError(null);
                      setFlagOpen(true);
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-zinc-300 hover:text-rose-600 underline cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Something wrong?</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/support')}
                  className="min-h-[44px] inline-flex items-center text-slate-500 dark:text-zinc-400 hover:underline cursor-pointer"
                >
                  Help & Support
                </button>
              </div>
            </div>
          )}

          {st === 'delivered' && (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#121216] border-2 border-emerald-500/70 shadow-xs space-y-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Ready for your approval
                </span>
                <h2 className="mt-1 text-lg font-bold text-slate-950 dark:text-white">
                  Review your delivery
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
                  Final files unlock immediately upon approval. You have {freeRevisionsLeft} of 3 free revisions remaining.
                </p>
              </div>

              <NotAvailable
                compact
                icon={FileText}
                title="Deliverable preview and quality report"
                description="Final deliverable previews and originality reports appear here once delivery tracking is connected."
              />

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => setApproveOpen(true)}
                  className="min-h-[44px] flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRevisionOpen(true)}
                  className="min-h-[44px] flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {project.revisionCount >= 3
                      ? 'Request a change (quoted separately)'
                      : `Request revision (${freeRevisionsLeft} left)`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {st === 'completed' && (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Completed
                  </span>
                  <h2 className="text-lg font-bold text-slate-950 dark:text-white">Deliverables & invoice</h2>
                  {project.approvedAt && (
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Approved on {formatDate(project.approvedAt)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadInvoice()}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Invoice</span>
                </button>
              </div>
              {invoiceMsg && <p className="text-xs text-amber-700 dark:text-amber-300">{invoiceMsg}</p>}

              <NotAvailable
                compact
                icon={Download}
                title="Final deliverables"
                description="Signed download links for your approved files and quality report will appear here."
              />

              {/* Skippable Rating Prompt (PRD 9.4 step 5) */}
              {!ratingSaved && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Rate your experience (optional)
                  </p>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 dark:text-zinc-400">Coordinator</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-label={`Rate Coordinator ${n} stars`}
                          onClick={() => setCoordStars(n)}
                          className="p-1 cursor-pointer"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              n <= coordStars ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-zinc-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 dark:text-zinc-400">{catConfig.expertLabel}</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-label={`Rate ${catConfig.expertLabel} ${n} stars`}
                          onClick={() => setExpertStars(n)}
                          className="p-1 cursor-pointer"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              n <= expertStars ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-zinc-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  {ratingError && <p className="text-xs text-amber-700 dark:text-amber-300">{ratingError}</p>}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRatingSaved(true)}
                      className="text-xs text-slate-500 hover:underline cursor-pointer px-2 py-1"
                    >
                      Skip
                    </button>
                    <button
                      type="button"
                      disabled={ratingBusy || (!coordStars && !expertStars)}
                      onClick={() => void handleRateSubmit()}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      {ratingBusy ? 'Saving...' : 'Submit rating'}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => navigate('/create')}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Submit another task</span>
              </button>
            </div>
          )}

          {st === 'cancelled' && (
            <div className="p-5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-900/60 space-y-2 text-sm">
              <p className="font-bold text-rose-900 dark:text-rose-200">Task cancelled</p>
              {project.cancelledAt && (
                <p className="text-xs text-rose-800 dark:text-rose-300">
                  Cancelled on {formatDate(project.cancelledAt)}
                </p>
              )}
              {project.refundStatus && (
                <p className="text-xs text-rose-800 dark:text-rose-300">Refund status: {project.refundStatus}</p>
              )}
              <button
                type="button"
                onClick={() => navigate('/support')}
                className="min-h-[44px] inline-flex items-center text-xs font-semibold text-rose-900 dark:text-rose-200 underline cursor-pointer"
              >
                Contact Support
              </button>
            </div>
          )}

          {/* Brief & Attachments */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-950 dark:text-white">Submitted brief</h2>
            <p className="text-sm text-slate-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
              {project.outcomeDescription}
            </p>
            {project.detailedDescription && project.detailedDescription !== project.outcomeDescription && (
              <p className="text-xs text-slate-600 dark:text-zinc-400 whitespace-pre-wrap leading-relaxed pt-2 border-t border-slate-100 dark:border-zinc-800">
                {project.detailedDescription}
              </p>
            )}
            {project.attachments.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-1.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Attachments</p>
                <ul className="space-y-1">
                  {project.attachments.map((att) => (
                    <li key={att.id} className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-400">
                      <Paperclip className="w-3.5 h-3.5 shrink-0" />
                      {att.url ? (
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:text-slate-950 dark:hover:text-white truncate"
                        >
                          {att.name}
                        </a>
                      ) : (
                        <span className="truncate">{att.name}</span>
                      )}
                      <span className="shrink-0">({formatBytes(att.sizeBytes)})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Cancel task link: ONLY rendered in markup before payment (BR-009, AC-11) */}
          {canSelfCancel && (
            <div className="pt-1 text-left">
              <button
                type="button"
                onClick={() => {
                  setCancelError(null);
                  setCancelOpen(true);
                }}
                className="min-h-[44px] inline-flex items-center text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Cancel task
              </button>
            </div>
          )}
        </section>

        {/* RIGHT PANE (~60% -> 7 cols on 12-col grid): Continuous Project Chat */}
        <section
          aria-label="Project chat"
          className={`lg:col-span-7 h-[calc(100vh-11rem)] min-h-[460px] flex flex-col ${
            mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <ChatThread
            projectId={project.id}
            variant="tab"
            title={project.title}
            projectCode={project.projectCode}
            className="flex-1 h-full"
          />
        </section>
      </div>

      {/* Cancel confirmation sheet (PRD 9.3, pre-payment only) */}
      {canSelfCancel && (
        <Dialog
          open={cancelOpen}
          onClose={() => !cancelBusy && setCancelOpen(false)}
          labelledBy="cancel-task-title"
          variant="sheet"
          maxWidthClass="max-w-md"
        >
          <h2 id="cancel-task-title" className="text-lg font-bold text-slate-950 dark:text-white pr-8">
            Cancel this task?
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-300">
            No payment has been made. Cancelling closes this task immediately.
          </p>
          {cancelError && (
            <p role="alert" className="mt-3 text-xs text-rose-600 dark:text-rose-400">
              {cancelError}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-3">
            <button
              type="button"
              disabled={cancelBusy}
              onClick={() => setCancelOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Keep task
            </button>
            <button
              type="button"
              disabled={cancelBusy}
              onClick={() => void handleCancelProject()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              {cancelBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Confirm cancellation</span>}
            </button>
          </div>
        </Dialog>
      )}

      {/* "Something wrong?" Flag sheet (PRD 9.3, max 3) */}
      <Dialog
        open={flagOpen}
        onClose={() => !flagBusy && setFlagOpen(false)}
        labelledBy="flag-task-title"
        variant="sheet"
        maxWidthClass="max-w-md"
      >
        <h2 id="flag-task-title" className="text-lg font-bold text-slate-950 dark:text-white pr-8">
          Something wrong?
        </h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
          Raising a flag prioritises your project for review. Flag {Math.min(3, project.flagCount + 1)} of 3.
        </p>

        <form onSubmit={handleFlagSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="flag-reason" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
              Reason
            </label>
            <select
              id="flag-reason"
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-sm"
            >
              {FLAG_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="flag-detail" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
              Details (minimum 20 characters)
            </label>
            <textarea
              id="flag-detail"
              rows={4}
              value={flagDetail}
              onChange={(e) => setFlagDetail(e.target.value)}
              placeholder="Explain what needs attention..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-sm"
            />
          </div>

          {flagError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {flagError}
            </p>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={flagBusy}
              onClick={() => setFlagOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={flagBusy || flagDetail.trim().length < 20}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {flagBusy ? 'Sending...' : 'Escalate issue'}
            </button>
          </div>
        </form>
      </Dialog>

      {/* Modals */}
      <PayQuoteModal
        project={project}
        isOpen={payOpen}
        onClose={() => setPayOpen(false)}
        onRefreshProject={refresh}
        creditBalanceInr={creditBalanceInr}
        segment={currentUser?.segment}
      />

      <ApproveDeliveryModal
        project={project}
        isOpen={approveOpen}
        onClose={() => setApproveOpen(false)}
        onApproved={(updated) => {
          setResult({ id: updated.id, project: updated });
          rememberProject(updated);
        }}
      />

      <RequestChangesModal
        project={project}
        isOpen={revisionOpen}
        onClose={() => setRevisionOpen(false)}
        onSubmitted={(updated) => {
          setResult({ id: updated.id, project: updated });
          rememberProject(updated);
        }}
      />
    </div>
  );
};
