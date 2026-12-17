/* Modern Project Card Component, Jira/Linear-inspired SaaS Card.
   Real fields only: no budget, progress percentage or named people. The stage track is
   derived from the request status. */
import React from 'react';
import type { Project, ProjectStatus, WorkCategory } from '../../types';
import { useNavigation } from '../../context/NavigationContext';
import { projectPath } from '../../lib/openProject';
import { categoryLabel, describeTimeline, formatDate, formatMoney, relativeTime, STATUS_LABEL, STATUS_TONE } from '../../services';
import type { StatusTone } from '../../services/mappers';
import { CategoryIcon } from '../common/CategoryIcon';
import { AlertCircle, ArrowRight, Calendar, CheckCircle2, Paperclip, ReceiptText, ShieldCheck } from 'lucide-react';

interface ProjectCardProps {
  project: Project;
  /** Defaults to opening the request (drafts reopen in the create flow). */
  onOpen?: (project: Project) => void;
}

const CATEGORY_PILL: Partial<Record<WorkCategory, string>> = {
  WEBSITE_DEVELOPMENT: 'bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300',
  MOBILE_APP_DEVELOPMENT: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  UI_UX_DESIGN: 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300',
  GRAPHIC_DESIGN: 'bg-pink-50 text-pink-700 dark:bg-pink-950/50 dark:text-pink-300',
  DIGITAL_MARKETING: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  VIDEO_EDITING: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  AI_AUTOMATION: 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300',
  CONTENT_WRITING: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300',
};
const CATEGORY_PILL_DEFAULT = 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300';

const TONE_STYLE: Record<StatusTone, { pill: string; dot: string }> = {
  info: { pill: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300', dot: 'bg-[#EE6B50]' },
  warning: { pill: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300', dot: 'bg-amber-500' },
  success: { pill: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300', dot: 'bg-emerald-500' },
  danger: { pill: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300', dot: 'bg-rose-500' },
  neutral: { pill: 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300', dot: 'bg-slate-400' },
};

/** Where a request is in its life, from its status only. */
const STAGE: Record<ProjectStatus, number> = {
  DRAFT: 0,
  UNDER_REVIEW: 1,
  AWAITING_QUOTE: 1,
  AWAITING_PAYMENT: 2,
  IN_PROGRESS: 3,
  IN_REVIEW: 3,
  REVISION_REQUESTED: 3,
  DELIVERED: 4,
  COMPLETED: 5,
  CANCELLED: 0,
};
const STAGE_COUNT = 5;

const NEXT_STEP: Record<ProjectStatus, string> = {
  DRAFT: 'Finish and send',
  UNDER_REVIEW: 'Quote from AssignX',
  AWAITING_QUOTE: 'Quote from AssignX',
  AWAITING_PAYMENT: 'Review your quote',
  IN_PROGRESS: 'Delivery',
  IN_REVIEW: 'Delivery',
  REVISION_REQUESTED: 'Revised delivery',
  DELIVERED: 'Your review',
  COMPLETED: 'All done',
  CANCELLED: 'Cancelled',
};

const ACTION: Partial<Record<ProjectStatus, string>> = {
  AWAITING_PAYMENT: 'Pay now',
  DELIVERED: 'Review',
};

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, onOpen }) => {
  const { navigate } = useNavigation();
  const open = () => (onOpen ? onOpen(project) : navigate(projectPath(project)));

  const isDraft = project.status === 'DRAFT';
  const action = project.status === 'AWAITING_PAYMENT' && !project.quote ? undefined : ACTION[project.status];
  const tone = TONE_STYLE[STATUS_TONE[project.status]];
  const stage = STAGE[project.status];
  const stageColor = project.status === 'COMPLETED' ? '#22C55E' : stage > 2 ? '#EE6B50' : '#F59E0B';

  return (
    <div
      role="button"
      tabIndex={0}
      className="bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-white/10 rounded-2xl p-5 shadow-[0_4px_20px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.03)] hover:shadow-[0_14px_36px_-4px_rgba(15,23,42,0.12)] hover:-translate-y-1 transition-all flex flex-col justify-between cursor-pointer group text-left"
      onClick={open}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          open();
        }
      }}
    >
      <div className="flex flex-col gap-3">
        {/* ── Top Header Row: Category Pill + Status ── */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className={`inline-flex items-center text-[11px] font-medium px-2.5 py-0.5 rounded-full ${CATEGORY_PILL[project.category] ?? CATEGORY_PILL_DEFAULT}`}>
              <CategoryIcon category={project.prdCategory} size={11} className="mr-1" />
              {categoryLabel(project.prdCategory)}
            </span>
            <span className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${tone.pill}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} />
              {STATUS_LABEL[project.status]}
            </span>
          </div>
        </div>

        {/* ── Title & Request Code ── */}
        <div className="flex items-start justify-between gap-2 mt-1">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#EE6B50] dark:group-hover:text-orange-400 transition-colors">
            {project.title}
          </h3>
          {project.projectCode && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 shrink-0">
              {project.unreadCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-[#EE6B50]" aria-label="Unread messages" title="Unread messages" />
              )}
              <span>{project.projectCode}</span>
            </span>
          )}
        </div>

        {/* ── Description ── */}
        {project.outcomeDescription && (
          <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed line-clamp-2 font-normal">
            {project.outcomeDescription}
          </p>
        )}

        {/* ── Metadata Chips Row ── */}
        <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500 dark:text-zinc-400 font-normal pt-0.5">
          <div className="flex items-center gap-1 bg-slate-50 dark:bg-zinc-800/50 px-2 py-1 rounded-md">
            <ReceiptText size={11} />
            <span>{project.quote ? formatMoney(project.quote.price.amountMinor, project.quote.price.currency) : isDraft ? 'Not sent yet' : 'Quote pending'}</span>
          </div>

          <div className="flex items-center gap-1 bg-slate-50 dark:bg-zinc-800/50 px-2 py-1 rounded-md">
            <Calendar size={11} />
            <span>{isDraft ? `Saved ${formatDate(project.updatedAt)}` : `${describeTimeline(project)} · ${relativeTime(project.updatedAt)}`}</span>
          </div>

          {project.attachments.length > 0 && (
            <div className="flex items-center gap-1 bg-slate-50 dark:bg-zinc-800/50 px-2 py-1 rounded-md">
              <Paperclip size={11} />
              <span>
                {project.attachments.length} {project.attachments.length === 1 ? 'File' : 'Files'}
              </span>
            </div>
          )}
        </div>

        {/* ── Action Required Callout Banner (if applicable) ── */}
        {action && (
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/40 text-[11.5px] text-rose-800 dark:text-rose-300 font-medium">
            <AlertCircle size={13} className="text-rose-600 shrink-0" />
            <span className="truncate">Action: {action}</span>
          </div>
        )}

        {/* ── Stage Track (from status) ── */}
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px] font-normal">
            <span className="text-slate-500 dark:text-zinc-400 truncate">
              Next: <strong className="text-slate-800 dark:text-zinc-200 font-medium">{NEXT_STEP[project.status]}</strong>
            </span>
            <span className="font-medium text-slate-800 dark:text-zinc-200 shrink-0">
              {project.status === 'CANCELLED' ? 'Stopped' : `Stage ${stage} of ${STAGE_COUNT}`}
            </span>
          </div>
          <div className="w-full flex gap-1" aria-hidden="true">
            {Array.from({ length: STAGE_COUNT }, (_, i) => (
              <div
                key={i}
                className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-zinc-800 transition-all duration-300"
                style={i < stage ? { backgroundColor: stageColor } : undefined}
              />
            ))}
          </div>
        </div>
      </div>

      {/* ── Card Footer: Coordinator Capsule + Action Button ── */}
      <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100 dark:border-zinc-800/60">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-orange-50 dark:bg-orange-950/50 text-[#EE6B50] border-2 border-white dark:border-zinc-900 flex items-center justify-center shrink-0">
            <ShieldCheck size={14} />
          </div>

          <div className="flex flex-col min-w-0 leading-tight">
            <div className="flex items-center gap-1">
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate">Coordinator</span>
              <CheckCircle2 size={11} className="text-[#EE6B50] shrink-0" />
            </div>
            <span className="text-[10.5px] text-slate-400 dark:text-zinc-400 font-normal">
              {isDraft ? 'Reviews it once sent' : 'Your point of contact'}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:text-[#EE6B50] dark:hover:text-orange-400 flex items-center gap-1 group-hover:translate-x-0.5 transition-all cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            open();
          }}
        >
          <span>{isDraft ? 'Continue draft' : action ?? 'View'}</span>
          <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
};
