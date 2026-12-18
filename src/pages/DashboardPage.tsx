/*
 * AssignX Client Dashboard (PRD 9.2):
 * - Attention band (quotes waiting first, deliveries ready second, hidden when none; no drafts)
 * - Project list via GET /projects (PRJ-002), falling back to session projects if PRJ-002 is not live yet
 * - Filters: All, Awaiting payment, In progress, Ready for approval, Completed, Cancelled
 * - 300ms debounced search on title and project code, 10 per page, action-first sort
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, FolderKanban, Plus, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useNavigation } from '../context/NavigationContext';
import { ProjectCard } from '../components/project/ProjectCard';
import { useChatInbox } from '../hooks/useChatInbox';
import { ErrorBlock, Loading } from '../components/common/LoadStates';
import { ApiError, errorMessage, workService } from '../services';
import type { Project } from '../types';
import type { ApiProjectListFilter, PrdProjectStatus } from '../services/types';

type FilterChip =
  | 'all'
  | 'awaiting_payment'
  | 'in_progress'
  | 'delivered'
  | 'completed'
  | 'cancelled';

const FILTERS: { id: FilterChip; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'awaiting_payment', label: 'Awaiting payment' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'delivered', label: 'Ready for approval' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

const PAGE_SIZE = 10;

/** PRJ-002 filter values for each chip. */
const API_FILTER: Record<FilterChip, ApiProjectListFilter> = {
  all: 'all',
  awaiting_payment: 'awaiting_payment',
  in_progress: 'in_progress',
  delivered: 'ready_for_approval',
  completed: 'completed',
  cancelled: 'cancelled',
};

const ACTION_RANK: Record<PrdProjectStatus, number> = {
  awaiting_payment: 0,
  delivered: 1,
  awaiting_quote: 2,
  in_progress: 3,
  in_review: 4,
  completed: 5,
  cancelled: 6,
};

export const DashboardPage: React.FC = () => {
  const { currentUser, recentProjects } = useApp();
  const { navigate } = useNavigation();

  const inbox = useChatInbox();
  const [filter, setFilter] = useState<FilterChip>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [projects, setProjects] = useState<Project[]>([]);
  const [total, setTotal] = useState(0);
  const [attention, setAttention] = useState<{ quotesAwaitingPayment: number; deliveriesAwaitingApproval: number } | null>(null);
  const [skippedRows, setSkippedRows] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listApiMissing, setListApiMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const [reloadTick, setReloadTick] = useState(0);

  const retryLoad = useCallback(() => {
    setLoading(true);
    setError(null);
    setListApiMissing(false);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    workService
      .listProjects({
        filter: API_FILTER[filter],
        q: debouncedSearch || undefined,
        page,
        pageSize: PAGE_SIZE,
      })
      .then(
        (res) => {
          if (cancelled) return;
          setProjects(res.items);
          setTotal(res.total);
          setAttention(res.attention);
          setSkippedRows(res.skipped);
          setListApiMissing(false);
          setError(null);
          setLoading(false);
        },
        (err) => {
          if (cancelled) return;
          if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
            setListApiMissing(true);
            setAttention(null);
            setSkippedRows(0);
            setProjects(recentProjects);
            setTotal(recentProjects.length);
            setError(null);
          } else {
            setError(errorMessage(err, 'Could not load your projects.'));
          }
          setLoading(false);
        },
      );
    return () => {
      cancelled = true;
    };
  }, [filter, debouncedSearch, page, recentProjects, reloadTick]);

  const sourceList = listApiMissing ? recentProjects : projects;

  const quotesWaiting = useMemo(
    () => sourceList.filter((p) => p.prdStatus === 'awaiting_payment'),
    [sourceList],
  );
  const deliveriesReady = useMemo(
    () => sourceList.filter((p) => p.prdStatus === 'delivered'),
    [sourceList],
  );
  // PRJ-002 counts across every page; the session list only knows what it holds.
  const quoteCount = attention?.quotesAwaitingPayment ?? quotesWaiting.length;
  const deliveryCount = attention?.deliveriesAwaitingApproval ?? deliveriesReady.length;
  const openFirst = (list: Project[], chip: FilterChip) => {
    if (list.length === 1 || (list.length > 0 && chip === filter)) navigate(`/work/${encodeURIComponent(list[0].id)}`);
    else {
      setFilter(chip);
      setPage(1);
    }
  };

  const visibleList = useMemo(() => {
    let list = [...sourceList];
    if (listApiMissing) {
      if (filter !== 'all') {
        list = list.filter((p) => p.prdStatus === filter);
      }
      if (debouncedSearch) {
        const q = debouncedSearch.toLowerCase();
        list = list.filter(
          (p) => p.title.toLowerCase().includes(q) || p.projectCode.toLowerCase().includes(q),
        );
      }
    }
    list.sort((a, b) => {
      const rankA = (ACTION_RANK as Record<string, number>)[a.prdStatus] ?? 99;
      const rankB = (ACTION_RANK as Record<string, number>)[b.prdStatus] ?? 99;
      const rankDiff = rankA - rankB;
      if (rankDiff !== 0) return rankDiff;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    if (listApiMissing) {
      const start = (page - 1) * PAGE_SIZE;
      list = list.slice(start, start + PAGE_SIZE);
    }
    // The chat inbox is the live source for unread dots.
    return list.map((p) => {
      const unread = inbox.unreadByProject[p.id];
      return unread === undefined || unread === p.unreadCount ? p : { ...p, unreadCount: unread };
    });
  }, [sourceList, listApiMissing, filter, debouncedSearch, page, inbox.unreadByProject]);

  const effectiveTotal = listApiMissing
    ? sourceList.filter((p) => {
        if (filter !== 'all' && p.prdStatus !== filter) return false;
        if (debouncedSearch) {
          const q = debouncedSearch.toLowerCase();
          return p.title.toLowerCase().includes(q) || p.projectCode.toLowerCase().includes(q);
        }
        return true;
      }).length
    : total;

  const totalPages = Math.max(1, Math.ceil(effectiveTotal / PAGE_SIZE));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">
            {currentUser?.firstName ? `Welcome, ${currentUser.firstName}` : 'Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Track quotes, active tasks, and finished deliverables in one place.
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
        <section aria-label="Needs your attention" className="space-y-2.5">
          {quoteCount > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                You have {quoteCount} {quoteCount === 1 ? 'quote' : 'quotes'} waiting.
              </p>
              <button
                type="button"
                onClick={() => openFirst(quotesWaiting, 'awaiting_payment')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>View and pay</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {deliveryCount > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                {deliveryCount} {deliveryCount === 1 ? 'delivery' : 'deliveries'} ready for your approval.
              </p>
              <button
                type="button"
                onClick={() => openFirst(deliveriesReady, 'delivered')}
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
          Your full project list is not available yet. Showing projects you created or opened on this device.
        </div>
      )}

      {skippedRows > 0 && (
        <div role="status" className="p-3.5 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-600 dark:text-zinc-400">
          {skippedRows === 1 ? 'One project could not be shown.' : `${skippedRows} projects could not be shown.`} Please refresh, or contact support if this keeps happening.
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter projects by status">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setFilter(f.id);
                  setPage(1);
                }}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                    : 'bg-white dark:bg-[#121216] border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-slate-300'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="dash-search" className="sr-only">
            Search by title or project code
          </label>
          <input
            id="dash-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search title or AX code..."
            className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50]"
          />
        </div>
      </div>

      {/* Project List */}
      {loading ? (
        <Loading label="Loading projects..." />
      ) : error ? (
        <ErrorBlock message={error} onRetry={retryLoad} />
      ) : visibleList.length === 0 ? (
        filter !== 'all' || debouncedSearch ? (
          <p className="py-12 text-center text-sm text-slate-600 dark:text-zinc-400">No projects with this status</p>
        ) : (
          <div className="py-14 px-6 text-center rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-orange-50 dark:bg-orange-950/40 text-[#D95236] dark:text-[#FA795C] flex items-center justify-center">
              <FolderKanban className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-950 dark:text-white">You have not submitted a task yet</h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
              Describe what you need done in plain words and receive one fixed quote from your Coordinator.
            </p>
            <button
              type="button"
              onClick={() => navigate('/create')}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Submit a task</span>
            </button>
          </div>
        )
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleList.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-slate-600 dark:text-zinc-400">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-zinc-800 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-zinc-800 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
