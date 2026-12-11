/* Modern My Work Page, Clean SaaS Project Management & Filters.
   Lists drafts (GET /work/drafts) and requests opened or sent in this tab.
   A full list needs GET /projects (PRJ-002). */
import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useNavigation } from '../context/NavigationContext';
import { ProjectRow } from '../components/project/ProjectRow';
import { ProjectCard } from '../components/project/ProjectCard';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorBlock, Loading } from '../components/common/LoadStates';
import { projectPath } from '../lib/openProject';
import { categoryLabel, errorMessage, workService } from '../services';
import type { Project, ProjectStatus, WorkCategory } from '../types';
import {
  Search,
  Briefcase,
  LayoutGrid,
  List,
  ArrowRight,
  Info,
  Trash2
} from 'lucide-react';

type TabId = 'all' | 'active' | 'awaiting' | 'drafts' | 'completed' | 'cancelled';

const CLOSED: ProjectStatus[] = ['COMPLETED', 'CANCELLED'];
const needsAction = (p: Project) => (p.status === 'AWAITING_PAYMENT' && Boolean(p.quote)) || p.status === 'DELIVERED';

const inTab = (p: Project, tab: TabId): boolean => {
  switch (tab) {
    case 'active':
      return p.status !== 'DRAFT' && !CLOSED.includes(p.status) && !needsAction(p);
    case 'awaiting':
      return needsAction(p);
    case 'drafts':
      return p.status === 'DRAFT';
    case 'completed':
      return p.status === 'COMPLETED';
    case 'cancelled':
      return p.status === 'CANCELLED';
    default:
      return true;
  }
};

export const MyWorkPage: React.FC = () => {
  const { recentProjects, drafts, reloadDrafts } = useApp();
  const { navigate } = useNavigation();

  const [activeTab, setActiveTab] = useState<TabId>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<WorkCategory | 'all'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('grid');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Requests from this tab plus saved drafts. A request that was sent keeps its live copy.
  const items = useMemo(() => {
    const seen = new Set(recentProjects.map(p => p.id));
    return [...recentProjects, ...drafts.data.filter(d => !seen.has(d.id))];
  }, [recentProjects, drafts.data]);

  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: items.length },
    { id: 'active', label: 'Active', count: items.filter(p => inTab(p, 'active')).length },
    { id: 'awaiting', label: 'Awaiting Action', count: items.filter(p => inTab(p, 'awaiting')).length },
    { id: 'drafts', label: 'Drafts', count: items.filter(p => inTab(p, 'drafts')).length },
    { id: 'completed', label: 'Completed', count: items.filter(p => inTab(p, 'completed')).length },
    { id: 'cancelled', label: 'Cancelled', count: items.filter(p => inTab(p, 'cancelled')).length }
  ];

  // Distinct categories
  const categories = Array.from(new Set(items.map(p => p.category)));

  // Filter requests
  const filteredProjects = items.filter(p => {
    if (!inTab(p, activeTab)) return false;
    if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;

    const q = searchQuery.trim().toLowerCase();
    if (
      q &&
      !p.title.toLowerCase().includes(q) &&
      !p.projectCode.toLowerCase().includes(q) &&
      !categoryLabel(p.category).toLowerCase().includes(q)
    ) {
      return false;
    }

    return true;
  });

  const openCount = items.filter(p => p.status !== 'DRAFT' && !CLOSED.includes(p.status)).length;
  const draftsLoading = drafts.state === 'loading' && drafts.data.length === 0;

  const open = (p: Project) => navigate(projectPath(p));

  const removeDraft = async (p: Project) => {
    if (!window.confirm(`Delete the draft "${p.title}"? This cannot be undone.`)) return;
    setDeleting(p.id);
    setError(null);
    try {
      await workService.deleteDraft(p.id);
      await reloadDrafts();
    } catch (err) {
      setError(errorMessage(err, 'Could not delete the draft.'));
    } finally {
      setDeleting(null);
    }
  };

  const clearFilters = () => {
    setActiveTab('all');
    setSelectedCategory('all');
    setSearchQuery('');
  };

  return (
    <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto pb-12">
      {/* ── Page Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-3xl lg:text-4xl font-semibold tracking-tight text-slate-950 dark:text-white leading-none">
              My Work
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {openCount} Open
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 font-normal leading-relaxed">
            Everything you’ve asked AssignX to get done.
          </p>
        </div>

        <button
          className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-b from-[#FA795C] to-[#D95236] hover:brightness-105 active:scale-98 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer"
          onClick={() => navigate('/create')}
        >
          <span>Create New Work</span>
          <ArrowRight size={16} />
        </button>
      </div>

      {/* ── Tabs Navigation (Modern Sleek Pills) ── */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist">
        {tabs.map(tab => {
          const isActive = activeTab === tab.id;
          const showCount = !(tab.id === 'drafts' && draftsLoading);

          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all shrink-0 ${
                isActive
                  ? 'bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white shadow-[0_3px_12px_-1px_rgba(238,107,80,0.35)]'
                  : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 border border-stone-200/80 dark:border-zinc-800'
              }`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{tab.label}</span>
              {showCount && (
                <span
                  className={`px-1.5 py-0.2 text-[10px] rounded-full font-bold ${
                    isActive
                      ? 'bg-white/30 text-white border border-white/30'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Search & Filters Bar ── */}
      <div className="flex items-center justify-between flex-wrap gap-3 bg-white dark:bg-[#121216] p-3.5 rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-[0_4px_20px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.03)]">
        <div className="flex items-center gap-3 flex-wrap flex-1 min-w-[280px]">
          {/* Search Box */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/60 flex-1 max-w-md">
            <Search size={14} className="text-slate-400" />
            <input
              type="text"
              aria-label="Search requests"
              placeholder="Search by title, code or category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent text-xs text-slate-800 dark:text-zinc-200 outline-none w-full placeholder:text-slate-400"
            />
          </div>

          {/* Category Dropdown */}
          <select
            aria-label="Filter by category"
            className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/60 text-xs font-semibold text-slate-700 dark:text-zinc-300 outline-none cursor-pointer"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as WorkCategory | 'all')}
          >
            <option value="all">All Categories</option>
            {categories.map(cat => (
              <option key={cat} value={cat}>{categoryLabel(cat)}</option>
            ))}
          </select>
        </div>

        {/* View Switcher: Grid and List */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800">
          <button
            className={`p-1.5 rounded-lg transition-all cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300'
            }`}
            onClick={() => setViewMode('grid')}
            title="Grid View"
            aria-label="Grid view"
            aria-pressed={viewMode === 'grid'}
          >
            <LayoutGrid size={15} />
          </button>
          <button
            className={`p-1.5 rounded-lg transition-all cursor-pointer ${
              viewMode === 'table'
                ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300'
            }`}
            onClick={() => setViewMode('table')}
            title="List View"
            aria-label="List view"
            aria-pressed={viewMode === 'table'}
          >
            <List size={15} />
          </button>
        </div>
      </div>

      <p className="flex items-start gap-2 text-xs text-slate-500 dark:text-zinc-400 -mt-2">
        <Info size={14} className="shrink-0 mt-px" />
        <span>
          This shows your drafts and the requests you sent or opened in this session. A full list of all your requests is coming soon. Links in your notifications and emails open any request.
        </span>
      </p>

      {error && <ErrorBlock message={error} />}
      {drafts.state === 'error' && (
        <ErrorBlock message={drafts.error ?? 'Could not load drafts.'} onRetry={() => void reloadDrafts()} />
      )}

      {/* ── Request Cards / Rows ── */}
      {draftsLoading && (activeTab === 'drafts' || items.length === 0) ? (
        <Loading label="Loading drafts..." />
      ) : filteredProjects.length === 0 ? (
        items.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No requests here yet"
            description="Send a request, or open one from a notification."
            actionText="Create New Work"
            onAction={() => navigate('/create')}
          />
        ) : (
          <EmptyState
            icon={Briefcase}
            title="No requests found"
            description="Try changing your search terms or filter criteria to see your requests."
            actionText="Clear Filters"
            onAction={clearFilters}
          />
        )
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map(project =>
            project.status === 'DRAFT' ? (
              <div key={project.id} className="flex flex-col gap-1.5">
                <ProjectCard project={project} onOpen={open} />
                <button
                  type="button"
                  disabled={deleting === project.id}
                  onClick={() => void removeDraft(project)}
                  className="self-end flex items-center gap-1 text-[11.5px] text-slate-500 hover:text-rose-600 cursor-pointer disabled:opacity-50 px-1"
                >
                  <Trash2 size={12} />
                  <span>{deleting === project.id ? 'Deleting...' : 'Delete draft'}</span>
                </button>
              </div>
            ) : (
              <ProjectCard key={project.id} project={project} onOpen={open} />
            )
          )}
        </div>
      ) : (
        <div className="table-container overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Work</th>
                <th>Coordinator</th>
                <th>Stage</th>
                <th>Timeline</th>
                <th>Quote</th>
                <th>Status</th>
                <th>Updated</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {filteredProjects.map(project => (
                <ProjectRow
                  key={project.id}
                  project={project}
                  onOpen={open}
                  onDelete={p => void removeDraft(p)}
                  deleting={deleting === project.id}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
