/* Modern Client Marketplace Dashboard, AssignX with Framer Motion.
   There is no "list my requests" endpoint yet (PRJ-002), so it shows drafts from GET /work/drafts
   and the requests opened or sent in this tab, read live by id. */
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { useNavigation } from '../context/NavigationContext';
import { MetricCard } from '../components/common/MetricCard';
import { ActionRequiredCard } from '../components/project/ActionRequiredCard';
import type { AttentionKind } from '../components/project/ActionRequiredCard';
import { ProjectCard } from '../components/project/ProjectCard';
import { ErrorBlock, NotAvailable } from '../components/common/LoadStates';
import { projectPath } from '../lib/openProject';
import { categoryLabel, describeTimeline, formatDate, formatMoney, STATUS_LABEL } from '../services';
import type { Project, ProjectStatus } from '../types';
import {
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  FileText,
  ReceiptText,
  Search,
  ShieldCheck
} from 'lucide-react';
import { toLocalDate } from '../lib/dates';

type Filter = 'all' | 'action' | 'active';

const ACTIVE: ProjectStatus[] = ['IN_PROGRESS', 'IN_REVIEW', 'DELIVERED', 'REVISION_REQUESTED'];
const WAITING: ProjectStatus[] = ['UNDER_REVIEW', 'AWAITING_QUOTE'];
const CLOSED: ProjectStatus[] = ['COMPLETED', 'CANCELLED'];

const isQuoteReady = (p: Project) => p.status === 'AWAITING_PAYMENT' && Boolean(p.quote);
const needsAction = (p: Project) => isQuoteReady(p) || p.status === 'DELIVERED';

/** A real date on the selected request's timeline. Nothing here is estimated. */
interface TimelinePoint {
  id: string;
  name: string;
  /** ISO date, when there is one. */
  date?: string;
  dateLabel: string;
  detail: string;
  footer: string;
  color: string;
}

const pointsFor = (p: Project): TimelinePoint[] => {
  const points: TimelinePoint[] = [
    {
      id: 'sent',
      name: 'Request sent',
      date: p.createdAt,
      dateLabel: formatDate(p.createdAt) || 'Sent',
      detail: `Sent ${formatDate(p.createdAt)}`,
      footer: p.projectCode || 'Sent',
      color: '#22C55E',
    },
  ];
  if (p.quote) {
    points.push({
      id: 'quote',
      name: 'Fixed quote',
      date: p.quote.expiresAt,
      dateLabel: p.quote.expiresAt ? formatDate(p.quote.expiresAt) : 'Quote',
      detail: p.quote.expiresAt ? `Valid until ${formatDate(p.quote.expiresAt)}` : 'Fixed price from AssignX',
      footer: formatMoney(p.quote.price.amountMinor),
      color: '#F59E0B',
    });
  }
  points.push({
    id: 'target',
    name: 'Target date',
    date: p.deadlineDate,
    dateLabel: p.deadlineDate ? formatDate(p.deadlineDate) : describeTimeline(p),
    detail: describeTimeline(p),
    footer: STATUS_LABEL[p.status],
    color: p.status === 'COMPLETED' ? '#22C55E' : '#EE6B50',
  });
  return points;
};

/** Monday-first weekday index (0..6) of an ISO date, or -1. */
const weekdayIndex = (iso?: string): number => {
  const d = toLocalDate(iso);
  return d ? (d.getDay() + 6) % 7 : -1;
};

const greeting = (): string => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export const DashboardPage: React.FC = () => {
  const { currentUser, recentProjects, drafts, reloadDrafts, unreadCount } = useApp();
  const { navigate } = useNavigation();

  // Metrics (real counts from this tab's requests and the drafts list)
  const openRequests = recentProjects.filter(p => !CLOSED.includes(p.status));
  const waitingForQuote = recentProjects.filter(p => WAITING.includes(p.status));
  const quotesReady = recentProjects.filter(isQuoteReady);
  const delivered = recentProjects.filter(p => p.status === 'DELIVERED');
  const activeProjects = recentProjects.filter(p => ACTIVE.includes(p.status));
  const actionRequiredProjects = recentProjects.filter(needsAction);

  const attentionItems: { project: Project; kind: AttentionKind }[] = [
    ...quotesReady.map(project => ({ project, kind: 'quote' as const })),
    ...delivered.map(project => ({ project, kind: 'delivered' as const })),
    ...drafts.data.map(project => ({ project, kind: 'draft' as const })),
  ];

  const [showAllActions, setShowAllActions] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProjectIndex, setSelectedProjectIndex] = useState(0);
  const [selectedPointIndex, setSelectedPointIndex] = useState(0);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [activeFilter, setActiveFilter] = useState<Filter>('all');

  // Currently selected request for the timeline card
  const projectIndex = Math.min(selectedProjectIndex, Math.max(recentProjects.length - 1, 0));
  const currentProject: Project | undefined = recentProjects[projectIndex];
  const points = currentProject ? pointsFor(currentProject) : [];
  const pointIndex = Math.min(selectedPointIndex, Math.max(points.length - 1, 0));
  const activePoint = points[pointIndex];

  const handlePrevProject = () => {
    if (recentProjects.length < 2) return;
    setSelectedProjectIndex(projectIndex === 0 ? recentProjects.length - 1 : projectIndex - 1);
    setSelectedPointIndex(0);
  };

  const handleNextProject = () => {
    if (recentProjects.length < 2) return;
    setSelectedProjectIndex(projectIndex === recentProjects.length - 1 ? 0 : projectIndex + 1);
    setSelectedPointIndex(0);
  };

  // Filter requests for the Active Work list
  const filteredProjects = recentProjects.filter(p => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.projectCode.toLowerCase().includes(q) ||
      categoryLabel(p.category).toLowerCase().includes(q);
    if (!matchesSearch) return false;

    if (activeFilter === 'action') return needsAction(p);
    if (activeFilter === 'active') return ACTIVE.includes(p.status);
    return true;
  });

  const displayedActions = showAllActions ? attentionItems : attentionItems.slice(0, 2);

  // Position calculation for timeline points
  const total = points.length || 1;
  const posFor = (idx: number) => (total === 1 ? 50 : Math.round(14 + (idx * 72) / (total - 1)));
  const currentPosPercent = posFor(pointIndex);

  const name = currentUser?.firstName || currentUser?.fullName?.split(' ')[0];
  const draftsLoading = drafts.state === 'loading' && drafts.data.length === 0;

  return (
    <div className="flex flex-col gap-8 w-full max-w-7xl mx-auto pb-12">
      {/* ── 1. Top Header & Greeting ──────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex items-center justify-between flex-wrap gap-4"
      >
        <div>
          <div className="text-sm font-normal text-slate-500 dark:text-zinc-400 mb-1">
            {name ? `${greeting()}, ${name}.` : `${greeting()}.`}
          </div>
          <div className="flex items-center gap-3.5 flex-wrap">
            <h1 className="text-3xl lg:text-4xl font-semibold tracking-tight text-slate-950 dark:text-white leading-none">
              Here’s your work at a glance.
            </h1>
            <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#E0E7FF] text-[#4338CA] dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              Let’s Build
            </span>
          </div>
        </div>

        <button
          className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-b from-[#FA795C] to-[#D95236] hover:brightness-105 active:scale-98 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer"
          onClick={() => navigate('/create')}
        >
          <span>Create New Work</span>
          <ArrowRight size={16} />
        </button>
      </motion.div>

      {/* ── 2. Request Timeline Scrubber with Framer Motion ── */}
      <div className="milestone-scrubber-card overflow-hidden">
        {/* Scrubber Header */}
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentProject?.id ?? 'none'}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-2.5 min-w-0"
            >
              <span className="text-[15px] font-semibold text-slate-950 dark:text-white truncate">
                {currentProject ? currentProject.title : 'Request timeline'}
              </span>
              {currentProject && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 font-medium border border-orange-100 dark:border-orange-900/40 shrink-0">
                  {STATUS_LABEL[currentProject.status]}
                  {currentProject.projectCode ? ` · ${currentProject.projectCode}` : ''}
                </span>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="text-xs text-slate-500 dark:text-zinc-400 font-normal flex items-center gap-1.5">
            <ShieldCheck size={13} className="text-[#EE6B50]" />
            <span>Handled by</span>
            <strong className="text-slate-800 dark:text-zinc-200 font-medium">your Coordinator</strong>
          </div>
        </div>

        {/* Timeline Axis Track */}
        <div className="scrubber-track-container relative py-2">
          <button
            className="scrubber-arrow-btn cursor-pointer hover:scale-110 active:scale-95 transition-transform disabled:opacity-40 disabled:cursor-default"
            onClick={handlePrevProject}
            disabled={recentProjects.length < 2}
            title="Previous request"
            aria-label="Previous request"
          >
            <ChevronLeft size={16} />
          </button>

          <div className="scrubber-axis-wrapper relative min-h-[145px] flex flex-col justify-end pt-12 pb-2">
            {/* Horizontal Timeline Track */}
            <div className="scrubber-line" />

            {!currentProject && (
              <div className="absolute inset-x-0 top-6 flex justify-center px-4">
                <p className="text-xs text-slate-500 dark:text-zinc-400 text-center max-w-sm leading-relaxed">
                  Send or open a request to see its dates here: when you sent it, when the quote is valid until, and your target date.
                </p>
              </div>
            )}

            {/* Framer Motion Gliding Floating Tooltip Card */}
            {currentProject && activePoint && (
              <motion.div
                layout
                animate={{
                  left: `${currentPosPercent}%`,
                  x: '-50%'
                }}
                transition={{
                  type: 'spring',
                  stiffness: 350,
                  damping: 28
                }}
                className="absolute top-1 z-20"
                style={{ pointerEvents: 'auto' }}
              >
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  whileHover={{ scale: 1.03 }}
                  className="w-[185px] bg-[#FEF3C7] dark:bg-[#2D2312] border border-[#FDE68A] dark:border-[#78350F] rounded-xl p-2.5 shadow-md cursor-pointer"
                  onClick={() => navigate(projectPath(currentProject))}
                >
                  <div className="text-xs font-semibold text-[#92400E] dark:text-[#FDE68A] truncate mb-0.5">
                    {activePoint.name}
                  </div>
                  <div className="text-[11px] text-[#B45309] dark:text-[#FCD34D] mb-1.5 leading-tight font-normal truncate">
                    {activePoint.detail}
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <CheckCircle2 size={12} className="shrink-0" style={{ color: activePoint.color }} />
                      <span className="text-[11px] font-semibold text-[#92400E] dark:text-[#FDE68A] truncate">
                        {activePoint.footer}
                      </span>
                    </div>
                    <ChevronRight size={13} className="text-amber-600 shrink-0" />
                  </div>
                </motion.div>
              </motion.div>
            )}

            {/* Pinned timeline points for the selected request */}
            <AnimatePresence mode="wait">
              <motion.div
                key={currentProject?.id ?? 'none'}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="w-full h-full"
              >
                {points.map((pt, idx) => {
                  const isSelected = pointIndex === idx;

                  return (
                    <div
                      key={pt.id}
                      className="scrubber-pin-anchor"
                      style={{ left: `${posFor(idx)}%` }}
                      onClick={() => setSelectedPointIndex(idx)}
                    >
                      <motion.div
                        whileHover={{ scale: 1.25 }}
                        whileTap={{ scale: 0.9 }}
                        animate={{
                          scale: isSelected ? 1.15 : 1,
                          boxShadow: isSelected ? '0 0 0 4px rgba(238, 107, 80, 0.35)' : '0 2px 4px rgba(0,0,0,0.15)'
                        }}
                        className="scrubber-pin-circle"
                        style={{ backgroundColor: pt.color }}
                        title={`${pt.name}: ${pt.detail}`}
                      >
                        {idx + 1}
                      </motion.div>
                    </div>
                  );
                })}
              </motion.div>
            </AnimatePresence>

            {/* Date Labels along the axis */}
            {points.length > 0 && (
              <div
                className="scrubber-dates-grid"
                style={{ gridTemplateColumns: `repeat(${points.length}, 1fr)` }}
              >
                {points.map((pt, idx) => {
                  const day = weekdayIndex(pt.date);
                  return (
                    <div
                      key={pt.id}
                      className="scrubber-date-col cursor-pointer hover:opacity-80 transition-opacity"
                      onClick={() => setSelectedPointIndex(idx)}
                    >
                      <div className={`scrubber-date-label ${pointIndex === idx ? 'text-[#EE6B50] dark:text-orange-400 font-bold' : ''}`}>
                        {pt.dateLabel}
                      </div>
                      <div className="scrubber-days-row">
                        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, dIdx) => (
                          <span
                            key={dIdx}
                            className={`scrubber-day-letter ${dIdx === day ? 'active-day' : ''}`}
                          >
                            {letter}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            className="scrubber-arrow-btn cursor-pointer hover:scale-110 active:scale-95 transition-transform disabled:opacity-40 disabled:cursor-default"
            onClick={handleNextProject}
            disabled={recentProjects.length < 2}
            title="Next request"
            aria-label="Next request"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Scrubber Search & Quick Filter Controls */}
        <div className="scrubber-controls-row pt-2">
          <div className="scrubber-search-box">
            <Search size={14} className="text-slate-400" />
            <input
              type="text"
              aria-label="Search requests"
              placeholder="Search requests..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="scrubber-search-input"
            />
          </div>

          <div className="relative">
            <button
              className="scrubber-quick-filters-btn cursor-pointer"
              onClick={() => setShowFilterMenu(!showFilterMenu)}
            >
              <span>
                {activeFilter === 'all' ? 'All Requests' : activeFilter === 'action' ? 'Action Required' : 'In Progress'}
              </span>
              <ChevronDown size={14} />
            </button>
            {showFilterMenu && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="scrubber-filter-dropdown"
              >
                <button
                  className={`filter-dropdown-item ${activeFilter === 'all' ? 'active' : ''}`}
                  onClick={() => { setActiveFilter('all'); setShowFilterMenu(false); }}
                >
                  All Requests ({recentProjects.length})
                </button>
                <button
                  className={`filter-dropdown-item ${activeFilter === 'action' ? 'active' : ''}`}
                  onClick={() => { setActiveFilter('action'); setShowFilterMenu(false); }}
                >
                  Action Required ({actionRequiredProjects.length})
                </button>
                <button
                  className={`filter-dropdown-item ${activeFilter === 'active' ? 'active' : ''}`}
                  onClick={() => { setActiveFilter('active'); setShowFilterMenu(false); }}
                >
                  In Progress ({activeProjects.length})
                </button>
              </motion.div>
            )}
          </div>

          {/* Request Switcher Quick Pills */}
          <div className="hidden md:flex items-center gap-1.5 ml-auto">
            {recentProjects.slice(0, 3).map((p, pIdx) => (
              <button
                key={p.id}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full transition-all cursor-pointer ${projectIndex === pIdx
                    ? 'bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:bg-slate-200 dark:hover:bg-zinc-700'
                  }`}
                onClick={() => {
                  setSelectedProjectIndex(pIdx);
                  setSelectedPointIndex(0);
                }}
              >
                {p.title.split(' ')[0]} {p.title.split(' ')[1] || ''}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── 3. Summary Metric Cards ───────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Open Requests"
          value={openRequests.length}
          subtext={`${waitingForQuote.length} waiting for a quote`}
          icon={<Briefcase size={17} color="#EE6B50" />}
          iconBg="rgba(238, 107, 80, 0.08)"
        />
        <MetricCard
          label="Quotes Ready"
          value={quotesReady.length}
          subtext={quotesReady.length > 0 ? 'Ready for your review' : 'Nothing to review'}
          icon={<ReceiptText size={17} color="#EA580C" />}
          iconBg="rgba(234, 88, 12, 0.08)"
        />
        <MetricCard
          label="Drafts"
          value={draftsLoading ? '...' : drafts.data.length}
          subtext={draftsLoading ? 'Loading drafts' : 'Saved but not sent'}
          icon={<FileText size={17} color="#16A34A" />}
          iconBg="rgba(22, 163, 74, 0.08)"
        />
        <MetricCard
          label="Unread Updates"
          value={unreadCount}
          subtext={unreadCount > 0 ? 'In your notifications' : 'You are all caught up'}
          icon={<Bell size={17} color="#64748B" />}
          iconBg="rgba(100, 116, 139, 0.08)"
        />
      </div>

      {drafts.state === 'error' && (
        <ErrorBlock message={drafts.error ?? 'Could not load drafts.'} onRetry={() => void reloadDrafts()} />
      )}

      {/* ── 4. Action Required Section ────────────────────────── */}
      {attentionItems.length > 0 && (
        <section className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-semibold text-slate-950 dark:text-white tracking-tight">
                Action Required
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
                {attentionItems.length} Pending
              </span>
            </div>

            {attentionItems.length > 2 && (
              <button
                className="text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:text-[#EE6B50] dark:hover:text-orange-400 flex items-center gap-1 cursor-pointer transition-colors"
                onClick={() => setShowAllActions(!showAllActions)}
              >
                <span>{showAllActions ? 'Show Less' : `View All (${attentionItems.length})`}</span>
                <span>{showAllActions ? '↑' : '→'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-3">
            {displayedActions.map(({ project, kind }) => (
              <ActionRequiredCard
                key={`${kind}-${project.id}`}
                project={project}
                kind={kind}
                onActionClick={() => {
                  if (kind === 'delivered') {
                    navigate(`/work/${encodeURIComponent(project.id)}/messages`);
                  } else {
                    navigate(projectPath(project));
                  }
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* ── 5. Active Work Requests ───────────────────────────── */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-950 dark:text-white tracking-tight">
              Active Work
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 font-normal mt-0.5">
              Requests you sent or opened in this tab. A full list of your requests is coming soon.
            </p>
          </div>

          <button
            className="text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:text-[#EE6B50] dark:hover:text-orange-400 flex items-center gap-1 cursor-pointer transition-colors"
            onClick={() => navigate('/work')}
          >
            <span>View All ({filteredProjects.length})</span>
            <span>→</span>
          </button>
        </div>

        {recentProjects.length === 0 ? (
          <NotAvailable
            compact
            icon={Briefcase}
            title="Nothing opened yet"
            description="Requests you send or open will show here. Links in your notifications and emails open any request."
          />
        ) : filteredProjects.length === 0 ? (
          <NotAvailable compact icon={Search} title="No requests match" description="Try a different search or filter." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProjects.map(project => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
