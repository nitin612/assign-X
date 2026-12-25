/*
 * AssignX Client Dashboard: an overview. The full list with filters lives on /tasks.
 * - Attention band (quotes waiting first, deliveries ready second, hidden when none)
 * - Stats from PRJ-002 totals per filter (or the tasks seen on this device when PRJ-002 is not live)
 * - Running tasks with their stage track, recent tasks, and an activity timeline from notifications
 * Real data only: nothing here is estimated or made up.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  FolderKanban,
  Hourglass,
  MessageSquare,
  PackageCheck,
  Plus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useNavigation } from '../context/NavigationContext';
import { useChatInbox } from '../hooks/useChatInbox';
import { ErrorBlock, Loading } from '../components/common/LoadStates';
import { CategoryIcon } from '../components/common/CategoryIcon';
import { ApiError, errorMessage, formatMoney, relativeTime, STATUS_LABEL, workService } from '../services';
import { projectPath } from '../lib/openProject';
import { notificationTarget } from '../lib/notificationTarget';
import { STAGE, STAGE_COUNT, STAGE_LABELS, NEXT_STEP } from '../lib/projectStage';
import type { NotificationCategory, NotificationItem, Project, ProjectStatus } from '../types';
import type { ApiProjectListFilter } from '../services/types';

const OVERVIEW_PAGE_SIZE = 50;
const RECENT_COUNT = 5;
const RUNNING_COUNT = 4;
const TIMELINE_COUNT = 8;

type StatKey = 'all' | 'in_progress' | 'awaiting_payment' | 'ready_for_approval' | 'completed';

const STATS: { key: StatKey; label: string; icon: React.ElementType; tone: string; matches: (s: ProjectStatus) => boolean }[] = [
  { key: 'all', label: 'Total tasks', icon: ClipboardList, tone: 'text-slate-700 bg-slate-100 dark:text-zinc-200 dark:bg-zinc-800', matches: (s) => s !== 'DRAFT' },
  { key: 'in_progress', label: 'In progress', icon: Hourglass, tone: 'text-orange-700 bg-orange-50 dark:text-orange-300 dark:bg-orange-950/50', matches: (s) => ['UNDER_REVIEW', 'AWAITING_QUOTE', 'IN_PROGRESS', 'IN_REVIEW', 'REVISION_REQUESTED'].includes(s) },
  { key: 'awaiting_payment', label: 'Awaiting payment', icon: CircleDollarSign, tone: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/50', matches: (s) => s === 'AWAITING_PAYMENT' },
  { key: 'ready_for_approval', label: 'Ready for approval', icon: PackageCheck, tone: 'text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-950/50', matches: (s) => s === 'DELIVERED' },
  { key: 'completed', label: 'Completed', icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/50', matches: (s) => s === 'COMPLETED' },
];

/** /tasks filter chip for each stat. */
const TASKS_FILTER: Record<StatKey, string> = {
  all: 'all',
  in_progress: 'in_progress',
  awaiting_payment: 'awaiting_payment',
  ready_for_approval: 'delivered',
  completed: 'completed',
};

const RUNNING: ProjectStatus[] = ['UNDER_REVIEW', 'AWAITING_QUOTE', 'AWAITING_PAYMENT', 'IN_PROGRESS', 'IN_REVIEW', 'REVISION_REQUESTED', 'DELIVERED'];

const TIMELINE_ICON: Record<NotificationCategory, { icon: React.ElementType; tone: string }> = {
  work: { icon: FolderKanban, tone: 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300' },
  messages: { icon: MessageSquare, tone: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' },
  payments: { icon: CreditCard, tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
  approvals: { icon: CheckCircle2, tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  system: { icon: Bell, tone: 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300' },
};

const cardCls = 'rounded-2xl bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-white/10 shadow-xs';

const SectionHeader: React.FC<{ title: string; icon: React.ElementType; action?: { label: string; onClick: () => void } }> = ({
  title,
  icon: Icon,
  action,
}) => (
  <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100 dark:border-white/5">
    <h2 className="text-sm font-bold text-slate-950 dark:text-white inline-flex items-center gap-2">
      <Icon className="w-4 h-4 text-[#D95236] dark:text-[#FA795C]" />
      {title}
    </h2>
    {action && (
      <button
        type="button"
        onClick={action.onClick}
        className="min-h-[36px] text-xs font-semibold text-[#D95236] dark:text-[#FA795C] hover:underline inline-flex items-center gap-1 cursor-pointer"
      >
        {action.label}
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

/** Five-step track: done steps filled, the current one ringed, later ones empty. */
const StageTrack: React.FC<{ status: ProjectStatus }> = ({ status }) => {
  const stage = STAGE[status];
  return (
    <ol className="grid gap-1" style={{ gridTemplateColumns: `repeat(${STAGE_COUNT}, minmax(0, 1fr))` }} aria-label="Task stages">
      {STAGE_LABELS.map((label, i) => {
        const n = i + 1;
        const done = n < stage || status === 'COMPLETED';
        const current = n === stage && status !== 'COMPLETED';
        return (
          <li key={label} className="min-w-0" aria-current={current ? 'step' : undefined}>
            <div
              className={`h-1.5 rounded-full ${
                done ? 'bg-emerald-500' : current ? 'bg-[#EE6B50]' : 'bg-slate-200 dark:bg-zinc-800'
              }`}
            />
            <p
              className={`mt-1.5 text-[10.5px] truncate ${
                done
                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                  : current
                    ? 'text-slate-900 dark:text-white font-semibold'
                    : 'text-slate-400 dark:text-zinc-500'
              }`}
            >
              {label}
            </p>
          </li>
        );
      })}
    </ol>
  );
};

export const DashboardPage: React.FC = () => {
  const { currentUser, recentProjects, notifications } = useApp();
  const { navigate } = useNavigation();

  const inbox = useChatInbox();
  const [projects, setProjects] = useState<Project[]>([]);
  const [counts, setCounts] = useState<Partial<Record<StatKey, number>>>({});
  const [attention, setAttention] = useState<{ quotesAwaitingPayment: number; deliveriesAwaitingApproval: number } | null>(null);
  const [listApiMissing, setListApiMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const retryLoad = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const countFilters: Exclude<StatKey, 'all'>[] = ['in_progress', 'awaiting_payment', 'ready_for_approval', 'completed'];

    // Newest tasks (for running, recent and the "all" total), plus one total per status.
    Promise.all([
      workService.listProjects({ filter: 'all', page: 1, pageSize: OVERVIEW_PAGE_SIZE }),
      Promise.allSettled(
        countFilters.map((f) => workService.listProjects({ filter: f as ApiProjectListFilter, page: 1, pageSize: 1 })),
      ),
    ]).then(
      ([all, perStatus]) => {
        if (cancelled) return;
        const next: Partial<Record<StatKey, number>> = { all: all.total };
        perStatus.forEach((r, i) => {
          if (r.status === 'fulfilled') next[countFilters[i]] = r.value.total;
        });
        setProjects(all.items);
        setCounts(next);
        setAttention(all.attention);
        setListApiMissing(false);
        setError(null);
        setLoading(false);
      },
      (err) => {
        if (cancelled) return;
        if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
          setListApiMissing(true);
          setAttention(null);
          setError(null);
        } else {
          setError(errorMessage(err, 'Could not load your tasks.'));
        }
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  // Without PRJ-002, fall back to the tasks created or opened on this device.
  const source = listApiMissing ? recentProjects : projects;
  const sorted = useMemo(() => [...source].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [source]);

  const statValue = (key: StatKey): number => {
    if (!listApiMissing && counts[key] !== undefined) return counts[key] as number;
    const stat = STATS.find((s) => s.key === key);
    return stat ? source.filter((p) => stat.matches(p.status)).length : 0;
  };

  const quoteCount = attention?.quotesAwaitingPayment ?? source.filter((p) => p.status === 'AWAITING_PAYMENT').length;
  const deliveryCount = attention?.deliveriesAwaitingApproval ?? source.filter((p) => p.status === 'DELIVERED').length;
  const openFirstOr = (status: ProjectStatus, filter: string) => {
    const matches = sorted.filter((p) => p.status === status);
    navigate(matches.length === 1 ? projectPath(matches[0]) : `/tasks?filter=${filter}`);
  };

  const running = sorted.filter((p) => RUNNING.includes(p.status)).slice(0, RUNNING_COUNT);
  const recent = sorted.slice(0, RECENT_COUNT);

  const timeline: NotificationItem[] = useMemo(
    () =>
      [...notifications.data]
        .filter((n) => n.projectId || n.category !== 'system')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, TIMELINE_COUNT),
    [notifications.data],
  );

  const firstName = currentUser?.firstName || currentUser?.fullName?.split(/\s+/)[0];

  return (
    <div className="w-full py-4 sm:py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">
            {firstName ? `Welcome, ${firstName}` : 'Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Your tasks at a glance: what needs you, what is running, and what just happened.
          </p>
          {inbox.totalUnread > 0 && (
            <p className="mt-2 inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300" role="status">
              <span className="w-2 h-2 rounded-full bg-[#EE6B50]" aria-hidden="true" />
              {inbox.totalUnread === 1 ? '1 unread message' : `${inbox.totalUnread} unread messages`}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => navigate('/create')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>New task</span>
        </button>
      </div>

      {/* Attention band (PRD 9.2): quotes first, deliveries second, hidden when neither */}
      {(quoteCount > 0 || deliveryCount > 0) && (
        <section aria-label="Needs your attention" className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {quoteCount > 0 && (
            <div className={`${deliveryCount > 0 ? '' : 'lg:col-span-2 '}px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex flex-wrap items-center justify-between gap-3`}>
              <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                You have {quoteCount} {quoteCount === 1 ? 'quote' : 'quotes'} waiting.
              </p>
              <button
                type="button"
                onClick={() => openFirstOr('AWAITING_PAYMENT', 'awaiting_payment')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>View and pay</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {deliveryCount > 0 && (
            <div className={`${quoteCount > 0 ? '' : 'lg:col-span-2 '}px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-3`}>
              <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                {deliveryCount} {deliveryCount === 1 ? 'delivery' : 'deliveries'} ready for your approval.
              </p>
              <button
                type="button"
                onClick={() => openFirstOr('DELIVERED', 'delivered')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Review</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>
      )}

      {listApiMissing && (
        <div role="status" className="p-3.5 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-600 dark:text-zinc-400">
          Your full task list is not available yet. These numbers cover tasks you created or opened on this device.
        </div>
      )}

      {loading ? (
        <Loading label="Loading your dashboard..." variant="dashboard" />
      ) : error ? (
        <ErrorBlock message={error} onRetry={retryLoad} />
      ) : (
        <>
          {/* Stats */}
          <section aria-label="Task stats" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
            {STATS.map(({ key, label, icon: Icon, tone }) => (
              <button
                key={key}
                type="button"
                onClick={() => navigate(`/tasks?filter=${TASKS_FILTER[key]}`)}
                className={`${cardCls} p-4 text-left hover:border-slate-300 dark:hover:border-white/20 hover:-translate-y-0.5 transition-all cursor-pointer`}
              >
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${tone}`}>
                  <Icon className="w-4.5 h-4.5" />
                </span>
                <p className="mt-3 text-2xl font-extrabold text-slate-950 dark:text-white tabular-nums">{statValue(key)}</p>
                <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">{label}</p>
              </button>
            ))}
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
            <div className="xl:col-span-2 space-y-5">
              {/* Running tasks with their stage track */}
              <section className={cardCls}>
                <SectionHeader title="Running tasks" icon={Activity} action={{ label: 'All tasks', onClick: () => navigate('/tasks') }} />
                {running.length === 0 ? (
                  <p className="px-5 py-8 text-sm text-center text-slate-500 dark:text-zinc-400">
                    Nothing running right now. Post a task to get a fixed quote.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-white/5">
                    {running.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => navigate(projectPath(p))}
                          className="w-full text-left px-5 py-4 hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-950 dark:text-white truncate">{p.title}</p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                                {p.projectCode} · Next: <span className="text-slate-700 dark:text-zinc-300">{NEXT_STEP[p.status]}</span>
                              </p>
                            </div>
                            <span className="shrink-0 text-[11px] text-slate-500 dark:text-zinc-400">{relativeTime(p.updatedAt)}</span>
                          </div>
                          <div className="mt-3">
                            <StageTrack status={p.status} />
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Recent tasks */}
              <section className={cardCls}>
                <SectionHeader title="Recent tasks" icon={ClipboardList} action={{ label: 'View all', onClick: () => navigate('/tasks') }} />
                {recent.length === 0 ? (
                  <div className="px-5 py-10 text-center space-y-3">
                    <p className="text-sm text-slate-600 dark:text-zinc-400">You have not submitted a task yet.</p>
                    <button
                      type="button"
                      onClick={() => navigate('/create')}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Submit a task
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-white/5">
                    {recent.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => navigate(projectPath(p))}
                          className="w-full text-left px-5 py-3 flex items-center gap-3 hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                        >
                          <span className="w-9 h-9 shrink-0 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 flex items-center justify-center">
                            <CategoryIcon category={p.prdCategory} size={16} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-950 dark:text-white truncate">{p.title}</span>
                            <span className="block text-xs text-slate-500 dark:text-zinc-400">
                              {p.projectCode} · {relativeTime(p.updatedAt)}
                            </span>
                          </span>
                          <span className="hidden sm:block shrink-0 text-xs font-semibold text-slate-700 dark:text-zinc-300 tabular-nums">
                            {p.quote ? formatMoney(p.quote.price.amountMinor, p.quote.price.currency) : 'Quote pending'}
                          </span>
                          <span className="shrink-0 text-[11px] font-semibold px-2 py-1 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                            {STATUS_LABEL[p.status]}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Activity timeline from notifications */}
            <section className={cardCls}>
              <SectionHeader title="Activity" icon={Bell} action={{ label: 'All updates', onClick: () => navigate('/notifications') }} />
              {notifications.state === 'loading' && timeline.length === 0 ? (
                <Loading label="Loading activity..." variant="timeline" />
              ) : timeline.length === 0 ? (
                <p className="px-5 py-8 text-sm text-center text-slate-500 dark:text-zinc-400">
                  Updates on your tasks, like quotes, payments and deliveries, will show here.
                </p>
              ) : (
                <ol className="px-5 py-4">
                  {timeline.map((n, i) => {
                    const { icon: Icon, tone } = TIMELINE_ICON[n.category];
                    const target = notificationTarget(n);
                    const last = i === timeline.length - 1;
                    return (
                      <li key={n.id} className="relative flex gap-3 pb-4 last:pb-0">
                        {!last && <span aria-hidden="true" className="absolute left-[15px] top-8 bottom-0 w-px bg-slate-200 dark:bg-white/10" />}
                        <span className={`relative z-10 w-8 h-8 shrink-0 rounded-full flex items-center justify-center ${tone}`}>
                          <Icon className="w-4 h-4" />
                        </span>
                        <button
                          type="button"
                          disabled={!target}
                          onClick={() => target && navigate(target)}
                          className="min-w-0 flex-1 text-left enabled:cursor-pointer group"
                        >
                          <p className="text-[13px] font-semibold text-slate-900 dark:text-white group-enabled:group-hover:text-[#D95236] leading-snug">
                            {n.title}
                          </p>
                          {n.projectTitle && <p className="text-xs text-slate-600 dark:text-zinc-400 truncate">{n.projectTitle}</p>}
                          <p className="mt-0.5 text-[11px] text-slate-400 dark:text-zinc-500">{relativeTime(n.createdAt)}</p>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
};
