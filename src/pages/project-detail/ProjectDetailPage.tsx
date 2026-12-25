/*
 * Project Page (PRD 9.3 & 9.4):
 * Two-pane on desktop (~40% left status-driven pane, ~60% right ChatThread).
 * Mobile collapses to a Details/Chat toggle, defaulting to Chat once work is underway.
 * 403 and 404 render the same 404 page (FR-PR-002).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Select } from '../../components/common/Select';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Loader2,
  MessageSquare,
  Paperclip,
  Pencil,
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
  categoryLabel,
  describeTimeline,
  errorMessage,
  formatBytes,
  formatDate,
  formatDateTime,
  formatMoney,
  onProjectUpdated,
  resolveSignedFileUrl,
  userService,
  workService,
  type ApiApproveResponse,
  type ApiFlagReason,
} from '../../services';
import { usePaymentConfirmation } from '../../lib/paymentConfirmation';
import { ProjectFilesPanel } from './ProjectFilesPanel';
import { ProjectProgress } from './ProjectProgress';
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

/** PRJ-007 reason slugs with the labels the client sees. */
const FLAG_REASONS: { slug: ApiFlagReason; label: string }[] = [
  { slug: 'taking_too_long', label: 'Taking too long' },
  { slug: 'quality_concern', label: 'Quality concern' },
  { slug: 'communication', label: 'Communication' },
  { slug: 'not_what_i_asked', label: 'Not what I asked for' },
  { slug: 'other', label: 'Other' },
];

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
  // Overview and chat are separate tabs; a "?tab=chat" link opens the chat directly.
  const [pane, setPane] = useState<'overview' | 'chat'>(currentRoute.query.tab === 'chat' ? 'chat' : 'overview');
  const [chatSeen, setChatSeen] = useState(currentRoute.query.tab === 'chat');

  // Action dialogs
  const [payOpen, setPayOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [flagOpen, setFlagOpen] = useState(false);

  // Action states
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [openingAttachmentId, setOpeningAttachmentId] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const [flagReason, setFlagReason] = useState<ApiFlagReason>(FLAG_REASONS[0].slug);
  const [flagDetail, setFlagDetail] = useState('');
  const [flagBusy, setFlagBusy] = useState(false);
  const [flagError, setFlagError] = useState<string | null>(null);
  const [flagConfirmed, setFlagConfirmed] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [ratingExperts, setRatingExperts] = useState<{ label: string; ref: string }[] | null>(null);

  const [coordStars, setCoordStars] = useState(0);
  const [expertStars, setExpertStars] = useState<Record<string, number>>({});
  const [ratingSaved, setRatingSaved] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);

  const [invoiceMsg, setInvoiceMsg] = useState<string | null>(null);
  const [viewerHtml, setViewerHtml] = useState<string | null>(null);
  const [viewerUnavailable, setViewerUnavailable] = useState(false);
  const [creditBalanceInrMinor, setCreditBalanceInrMinor] = useState(0);
  /** Resolves when the current (re)load finishes, so payment polling can await a refetch. */
  const reloadDoneRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    const finish = () => {
      reloadDoneRef.current?.();
      reloadDoneRef.current = null;
    };
    workService.getProject(projectId).then(
      (p) => {
        if (cancelled) return;
        setResult({ id: projectId, project: p });
        rememberProject(p);
        finish();
        if (p.prdStatus === 'awaiting_payment' && p.quote && !p.quote.credits && p.quote.price.currency === 'INR') {
          // PRJ-003 sends quote.credits; until then read the balance from CR-001 (INR paise).
          userService.getCredits().then((credits) => {
            if (!cancelled) setCreditBalanceInrMinor(credits.balanceInrMinor);
          }).catch(() => {
            /* no credits shown when CR-001 is not available */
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
        finish();
        if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
          // FR-PR-002: 403 and 404 must be indistinguishable
          setResult({ id: projectId, notFound: true });
        } else {
          // A failed background refetch keeps the project on screen.
          setResult((prev) =>
            prev?.id === projectId && prev.project
              ? prev
              : { id: projectId, error: errorMessage(err, 'Could not load this project.') },
          );
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [projectId, reloadKey, rememberProject]);

  const current = result && result.id === projectId ? result : null;
  const project = current?.project ?? null;

  // Live document viewer (PRJ-010) for Writing and Research while work is underway.
  const viewerProjectId = project?.id;
  const viewerWanted =
    !!project &&
    (project.progressMechanism === 'viewer' ||
      (!project.progressMechanism && (project.prdCategory === 'writing' || project.prdCategory === 'research'))) &&
    (project.prdStatus === 'in_progress' || project.prdStatus === 'in_review');
  useEffect(() => {
    if (!viewerProjectId || !viewerWanted) return;
    let cancelled = false;
    workService
      .getViewer(viewerProjectId)
      .then((res) => {
        if (!cancelled && typeof res?.html === 'string' && res.html) setViewerHtml(res.html);
      })
      .catch(() => {
        if (!cancelled) setViewerUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [viewerProjectId, viewerWanted]);

  /** Refetches the project without clearing the page, so open dialogs and the confirming state survive. */
  const refresh = useCallback(
    () =>
      new Promise<void>((resolve) => {
        reloadDoneRef.current?.();
        reloadDoneRef.current = resolve;
        setReloadKey((k) => k + 1);
      }),
    [],
  );

  // Status changed elsewhere (quote sent, delivered, completed): refetch without clearing the page.
  const liveId = project?.id;
  useEffect(() => {
    if (!liveId) return;
    return onProjectUpdated((e) => {
      if (e.projectId === liveId) void refresh();
    });
  }, [liveId, refresh]);

  const payment = usePaymentConfirmation(projectId, {
    isAwaitingPayment: !project || project.prdStatus === 'awaiting_payment',
    refresh,
  });

  if (!projectId || current?.notFound) {
    return <NotFoundPage />;
  }

  if (current?.error) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-4">
        <button
          type="button"
          onClick={() => navigate('/tasks')}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-zinc-300 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>My tasks</span>
        </button>
        <ErrorBlock message={current.error} onRetry={refresh} />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="w-full py-4 sm:py-6">
        <Loading label="Loading task..." variant="detail" />
      </div>
    );
  }

  const st = project.prdStatus;
  const canEdit = Boolean(project.allowedActions?.includes('edit')) && payment.state === 'idle';
  // PRJ-003 `allowedActions` is the source of truth when present; before payment only otherwise (BR-009).
  const canSelfCancel =
    (st === 'awaiting_quote' || st === 'awaiting_payment') &&
    (!project.allowedActions || project.allowedActions.includes('cancel')) &&
    payment.state === 'idle';
  const catConfig = getPrdCategory(project.prdCategory);
  const freeRevisionsLeft = Math.max(0, 3 - project.revisionCount);
  const flagsMax = project.flagsMax || 3;
  // Experts that can be rated need a `ref` (PRJ-005 ratingPrompt, or PRJ-003 experts once it carries one).
  const rateableExperts =
    ratingExperts ?? (project.experts ?? []).filter((e): e is { label: string; ref: string } => typeof e.ref === 'string');
  const anyExpertStars = Object.values(expertStars).some((n) => n > 0);

  const handleCancelProject = async () => {
    setCancelBusy(true);
    setCancelError(null);
    const trimmedReason = cancelReason.trim().slice(0, 500);
    try {
      const res = await workService.cancelProject(project.id, trimmedReason || undefined);
      // PRJ-004 returns a partial project; show it as cancelled now and refetch the rest.
      const updated: Project = {
        ...project,
        status: 'CANCELLED',
        prdStatus: 'cancelled',
        cancelledAt: res.cancelledAt ?? new Date().toISOString(),
        cancellationReason: trimmedReason || project.cancellationReason,
      };
      setResult({ id: project.id, project: updated });
      rememberProject(updated);
      setCancelReason('');
      setCancelOpen(false);
      void refresh();
    } catch (err) {
      if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setCancelError('Cancelling here is not available yet. Please contact Support if you need to cancel.');
      } else if (err instanceof ApiError && (err.status === 409 || err.status === 422)) {
        void refresh();
        setCancelError(
          err.code === 'CANCEL_NOT_ALLOWED'
            ? 'This task can no longer be cancelled here. Please contact Support.'
            : errorMessage(err, 'A payment for this task is in progress. Please wait a moment and try again.'),
        );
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
      const used = typeof res?.flags?.used === 'number' ? res.flags.used : project.flagCount + 1;
      const max = typeof res?.flags?.max === 'number' ? res.flags.max : flagsMax;
      track('flag_raised', { reason: flagReason, flag_number: res?.flagNumber ?? used });
      setResult((prev) =>
        prev?.project ? { ...prev, project: { ...prev.project, flagCount: used, flagsMax: max } } : prev,
      );
      setFlagDetail('');
      setFlagConfirmed(
        res?.ticket?.reference
          ? `${res.message ?? 'Thanks. Someone will respond within 2 hours.'} Support reference: ${res.ticket.reference}.`
          : res?.message ?? 'Thanks. Someone will respond within 2 hours.',
      );
      setFlagOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FLAGS_EXHAUSTED') {
        setResult((prev) => (prev?.project ? { ...prev, project: { ...prev.project, flagCount: flagsMax } } : prev));
        setFlagOpen(false);
      } else if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setFlagError('Flagging is not available yet. You can contact Support directly.');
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
      // PAY-003 returns JSON with a short-lived signed PDF link.
      const invoice = await workService.getInvoice(project.id);
      if (!invoice || typeof invoice.url !== 'string' || !/^https:\/\//.test(invoice.url)) {
        setInvoiceMsg('Your invoice is not ready yet. Please try again in a few minutes.');
        return;
      }
      window.open(invoice.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      if (err instanceof ApiError && (err.isNotConnected || err.status === 501)) {
        setInvoiceMsg('Invoice download is not available yet.');
      } else if (err instanceof ApiError && err.status === 404) {
        setInvoiceMsg('Your invoice is not ready yet. Please try again in a few minutes.');
      } else {
        setInvoiceMsg(errorMessage(err, 'Could not download invoice.'));
      }
    }
  };

  const handleRateSubmit = async () => {
    if (!coordStars && !anyExpertStars) return;
    setRatingBusy(true);
    setRatingError(null);
    const experts = rateableExperts
      .filter((e) => (expertStars[e.ref] ?? 0) > 0)
      .map((e) => ({ ref: e.ref, stars: expertStars[e.ref] }));
    try {
      await workService.rateProject(project.id, {
        ...(coordStars ? { coordinator: { stars: coordStars } } : {}),
        ...(experts.length ? { experts } : {}),
      });
      if (coordStars) track('rating_submitted', { subject_type: 'coordinator', stars: coordStars });
      experts.forEach((e) => track('rating_submitted', { subject_type: 'expert', stars: e.stars }));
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
    <div className="w-full py-4 sm:py-6 space-y-4">
      {/* Page header: back link, task identity, and page-level actions */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => navigate('/tasks')}
          className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>My tasks</span>
        </button>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                {categoryLabel(project.prdCategory)}
              </span>
              <span className="text-xs font-mono font-bold text-slate-600 dark:text-zinc-400">{project.projectCode}</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  TONE_BADGE[STATUS_TONE[project.status]] ?? TONE_BADGE.neutral
                }`}
              >
                {(PRD_STATUS_LABEL as Record<string, string>)[st] ?? (st === 'DRAFT' ? 'Draft' : String(st))}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">{project.title}</h1>
          </div>

          <div className="flex items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => navigate(`/work/${encodeURIComponent(project.id)}/edit`)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-transparent text-xs font-semibold text-slate-800 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit task</span>
              </button>
            )}
            {/* Cancel: ONLY rendered in markup before payment (BR-009, AC-11) */}
            {canSelfCancel && (
              <button
                type="button"
                onClick={() => {
                  setCancelError(null);
                  setCancelReason('');
                  setCancelOpen(true);
                }}
                className="min-h-[40px] px-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-transparent text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                Cancel task
              </button>
            )}
          </div>
        </div>
      </div>

      <ProjectProgress project={project} />

      {/* Tabs: Overview (quote, actions, brief, details) and Chat (PRD 9.3) */}
      <div role="tablist" aria-label="Task sections" className="flex items-center gap-1 border-b border-slate-200 dark:border-zinc-800">
        {([
          { id: 'overview', label: 'Overview', icon: FileText },
          { id: 'chat', label: 'Messages', icon: MessageSquare },
        ] as const).map(({ id, label, icon: Icon }) => {
          const active = pane === id;
          const unread = id === 'chat' && !chatSeen && project.unreadCount > 0;
          return (
            <button
              key={id}
              id={`task-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`task-panel-${id}`}
              onClick={() => {
                setPane(id);
                if (id === 'chat') setChatSeen(true);
              }}
              className={`relative min-h-[44px] px-4 -mb-px inline-flex items-center gap-2 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#EE6B50] text-slate-950 dark:text-white'
                  : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
              {unread && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#EE6B50] text-white text-[11px] font-bold inline-flex items-center justify-center">
                  {project.unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW: actions and brief in the main column, details beside them */}
      <div
        id="task-panel-overview"
        role="tabpanel"
        aria-labelledby="task-tab-overview"
        hidden={pane !== 'overview'}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        <section aria-label="Task actions and brief" className="lg:col-span-8 space-y-4">
          {/* STATUS-SPECIFIC ACTION BLOCKS */}
          {actionNotice && (
            <div role="status" className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
              {actionNotice}
            </div>
          )}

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

          {st === 'awaiting_payment' && payment.state !== 'idle' && payment.state !== 'failed' && (
            <div
              role="status"
              aria-live="polite"
              className="p-5 rounded-2xl bg-white dark:bg-[#121216] border-2 border-emerald-500/60 shadow-xs space-y-3"
            >
              <div className="flex items-center gap-2">
                {payment.state === 'slow' ? (
                  <ShieldCheck className="w-5 h-5 text-amber-500" />
                ) : (
                  <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
                )}
                <p className="font-bold text-slate-950 dark:text-white">
                  {payment.state === 'slow' ? 'Still confirming your payment' : 'Confirming your payment'}
                </p>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
                {payment.state === 'slow'
                  ? 'This is taking longer than usual. Your project moves to In progress as soon as we confirm it. You do not need to pay again.'
                  : 'This usually takes under a minute. Work starts as soon as it is confirmed.'}
              </p>
              {payment.state === 'slow' && (
                <button
                  type="button"
                  onClick={payment.checkNow}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                >
                  Check again
                </button>
              )}
            </div>
          )}

          {st === 'awaiting_payment' && payment.state === 'failed' && (
            <div role="alert" className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs sm:text-sm text-rose-800 dark:text-rose-200 flex items-start justify-between gap-3">
              <span>Your payment did not go through. No money was taken for this attempt. You can try again below.</span>
              <button type="button" onClick={payment.dismissFailure} className="min-h-[44px] px-2 font-semibold underline cursor-pointer shrink-0">
                Dismiss
              </button>
            </div>
          )}

          {st === 'awaiting_payment' && (payment.state === 'idle' || payment.state === 'failed') && (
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
                    {formatMoney(project.quote.price.amountMinor, project.quote.price.currency)}
                  </p>
                  {project.quote.deliveryCommitmentUtc ? (
                    <p className="text-xs text-slate-600 dark:text-zinc-400">
                      Delivery by {formatDateTime(project.quote.deliveryCommitmentUtc)}
                    </p>
                  ) : project.quote.deliveryDurationHours && (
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
                    <span>Pay now ({formatMoney(project.quote.price.amountMinor, project.quote.price.currency)})</span>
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
                    {project.quote ? formatMoney(project.quote.price.amountMinor, project.quote.price.currency) : 'Paid'}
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
                    title="No progress update yet"
                    description={
                      viewerWanted
                        ? 'You will see the work in progress here as it is written. Your Coordinator will also post updates in the chat.'
                        : 'Your Coordinator will post progress updates here and in the chat.'
                    }
                  />
                )}

                {viewerHtml && (
                  <div
                    className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-800 dark:text-zinc-200 max-h-60 overflow-y-auto prose prose-xs dark:prose-invert max-w-none"
                    dangerouslySetInnerHTML={{ __html: sanitizeViewerHtml(viewerHtml) }}
                  />
                )}
                {viewerUnavailable && viewerWanted && !viewerHtml && (
                  <p className="text-xs text-slate-500 dark:text-zinc-400">The live preview is not available yet.</p>
                )}
                {(st === 'in_progress' || st === 'in_review') && !viewerWanted && (
                  <ProjectFilesPanel projectId={project.id} kind="snapshots" />
                )}
              </div>

              {/* Flagging ("Something wrong?", max 3, PRD 9.3 & FR-PR-008) */}
              <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                {flagConfirmed && (
                  <p role="status" className="w-full text-emerald-700 dark:text-emerald-400 font-medium">
                    {flagConfirmed}
                  </p>
                )}
                {project.flagCount >= flagsMax ? (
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

              <ProjectFilesPanel projectId={project.id} kind="delivered" icon={FileText} />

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

              <ProjectFilesPanel projectId={project.id} kind="completed" icon={Download} />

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
                  {rateableExperts.map((expert) => (
                    <div key={expert.ref} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 dark:text-zinc-400">{expert.label || catConfig.expertLabel}</span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            aria-label={`Rate ${expert.label || catConfig.expertLabel} ${n} stars`}
                            onClick={() => setExpertStars((prev) => ({ ...prev, [expert.ref]: n }))}
                            className="p-1 cursor-pointer"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                n <= (expertStars[expert.ref] ?? 0) ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-zinc-600'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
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
                      disabled={ratingBusy || (!coordStars && !anyExpertStars)}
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
                    <li key={att.id} className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-400">
                      <span className="flex items-center gap-2 min-w-0">
                        <Paperclip className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{att.name}</span>
                        {att.sizeBytes > 0 && <span className="shrink-0">({formatBytes(att.sizeBytes)})</span>}
                      </span>
                      <button
                        type="button"
                        disabled={openingAttachmentId === att.id}
                        onClick={async () => {
                          setOpeningAttachmentId(att.id);
                          setAttachmentError(null);
                          try {
                            const res = await workService.getFileUrl(project.id, att.id);
                            const url = resolveSignedFileUrl(res?.url) ?? resolveSignedFileUrl(att.url);
                            if (!url) throw new Error('bad url');
                            window.open(url, '_blank', 'noopener,noreferrer');
                          } catch (err) {
                            setAttachmentError(errorMessage(err, 'Could not open this file right now.'));
                          } finally {
                            setOpeningAttachmentId(null);
                          }
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-zinc-700 font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {openingAttachmentId === att.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ExternalLink className="w-3 h-3" />}
                        <span>Open</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {attachmentError && (
                  <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                    {attachmentError}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        <aside aria-label="Task details" className="lg:col-span-4 space-y-4 lg:sticky lg:top-0">
          {/* Task details */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-950 dark:text-white">Details</h2>
            <dl className="grid grid-cols-2 gap-3 text-xs">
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

          <button
            type="button"
            onClick={() => {
              setPane('chat');
              setChatSeen(true);
            }}
            className="w-full p-4 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs flex items-center gap-3 text-left hover:border-[#EE6B50]/50 transition-colors cursor-pointer"
          >
            <span className="w-10 h-10 shrink-0 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-[#D95236] dark:text-[#FA795C] flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-950 dark:text-white">Questions about this task?</span>
              <span className="block text-xs text-slate-500 dark:text-zinc-400">Chat with your Coordinator</span>
            </span>
            {!chatSeen && project.unreadCount > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#EE6B50] text-white text-[11px] font-bold inline-flex items-center justify-center">
                {project.unreadCount}
              </span>
            )}
          </button>
        </aside>
      </div>

      {/* CHAT: kept mounted while hidden so live messages and queued sends carry on */}
      <section
        id="task-panel-chat"
        role="tabpanel"
        aria-labelledby="task-tab-chat"
        aria-label="Project chat"
        className={`grid-cols-1 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] gap-4 ${pane === 'chat' ? 'grid' : 'hidden'}`}
      >
        {/* The conversation on this task: you and your Coordinator */}
        <aside aria-label="Conversation" className="rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs p-2 self-start">
          <p className="px-3 pt-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">Conversation</p>
          <div
            aria-current="true"
            className="min-h-[56px] px-3 py-2.5 rounded-xl flex items-center gap-3 bg-orange-50/70 dark:bg-orange-950/20 border border-[#EE6B50]/40"
          >
            <span className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center bg-orange-50 dark:bg-orange-950/50 text-[#D95236] dark:text-orange-400">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-950 dark:text-white truncate">Coordinator</span>
              <span className="block text-xs text-slate-500 dark:text-zinc-400 truncate">You and your Coordinator</span>
            </span>
          </div>
        </aside>

        <div className="h-[calc(100vh-15rem)] min-h-[460px] min-w-0 flex flex-col">
          <ChatThread
            projectId={project.id}
            variant="tab"
            title={project.title}
            projectCode={project.projectCode}
            className="flex-1 h-full"
          />
        </div>
      </section>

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
          <div className="mt-4">
            <label htmlFor="cancel-reason" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
              Reason (optional)
            </label>
            <textarea
              id="cancel-reason"
              rows={3}
              maxLength={500}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Tell us why you are cancelling (up to 500 characters)..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-sm text-slate-900 dark:text-white"
            />
            <p className="mt-1 text-right text-[11px] text-slate-500 dark:text-zinc-400">
              {cancelReason.length} / 500
            </p>
          </div>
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
          Raising a flag puts your project in front of a senior team member. Flag {Math.min(flagsMax, project.flagCount + 1)} of {flagsMax}.
        </p>

        <form onSubmit={handleFlagSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="flag-reason" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
              Reason
            </label>
            <Select
              id="flag-reason"
              value={flagReason}
              onChange={(v) => setFlagReason(v as ApiFlagReason)}
              options={FLAG_REASONS.map((r) => ({ value: r.slug, label: r.label }))}
            />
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
        onRefreshProject={() => void refresh()}
        onCheckoutSuccess={(orderId) => {
          setPayOpen(false);
          payment.start(orderId);
        }}
        creditBalanceInrMinor={creditBalanceInrMinor}
        segment={currentUser?.segment}
      />

      <ApproveDeliveryModal
        project={project}
        isOpen={approveOpen}
        onClose={() => setApproveOpen(false)}
        onApproved={(res: ApiApproveResponse) => {
          const updated: Project = {
            ...project,
            status: 'COMPLETED',
            prdStatus: 'completed',
            approvedAt: res.approvedAt ?? new Date().toISOString(),
          };
          setResult({ id: project.id, project: updated });
          rememberProject(updated);
          const experts = res.ratingPrompt?.experts?.filter((e) => typeof e?.ref === 'string');
          if (experts?.length) setRatingExperts(experts);
          void refresh();
        }}
      />

      <RequestChangesModal
        project={project}
        isOpen={revisionOpen}
        onClose={() => setRevisionOpen(false)}
        onSubmitted={(message) => {
          setActionNotice(message ?? 'Your revision request is sent. Your Coordinator will reply in the chat.');
          void refresh();
        }}
      />
    </div>
  );
};
