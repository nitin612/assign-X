/* Shared loading skeletons, error and "not available yet" states (PRD 20.6: skeletons, never spinners). */
import React from 'react';
import { AlertCircle, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ProjectStatus } from '../../types';
import { STATUS_LABEL, STATUS_TONE } from '../../services/mappers';
import { StatusBadge } from './StatusBadge';

/** One shimmering placeholder block. Size and shape come from `className`. */
export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-3 w-full' }) => (
  <div aria-hidden="true" className={`skeleton rounded-md ${className}`} />
);

const card = 'rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#121216]';

/** A task card: pills, title, meta chips, action strip, stage track, footer. */
const TaskCardSkeleton: React.FC = () => (
  <div className={`${card} p-5 space-y-4`}>
    <div className="flex gap-2">
      <Skeleton className="h-6 w-28 rounded-full" />
      <Skeleton className="h-6 w-24 rounded-full" />
    </div>
    <div className="flex items-center justify-between gap-4">
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="h-6 w-20 rounded-full" />
    </div>
    <div className="flex gap-2">
      <Skeleton className="h-7 w-24 rounded-lg" />
      <Skeleton className="h-7 w-40 rounded-lg" />
    </div>
    <div className="space-y-2">
      <div className="flex justify-between">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-3 w-16" />
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-1.5 rounded-full" />
        ))}
      </div>
    </div>
    <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center gap-3">
      <Skeleton className="h-9 w-9 rounded-full" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-2.5 w-32" />
      </div>
      <Skeleton className="h-4 w-16" />
    </div>
  </div>
);

/** A row with an icon, two lines of text and a trailing pill. */
const RowSkeleton: React.FC = () => (
  <div className="flex items-center gap-3 px-5 py-3.5">
    <Skeleton className="h-9 w-9 rounded-xl shrink-0" />
    <div className="flex-1 min-w-0 space-y-2">
      <Skeleton className="h-3.5 w-2/5" />
      <Skeleton className="h-2.5 w-1/4" />
    </div>
    <Skeleton className="h-6 w-20 rounded-full shrink-0" />
  </div>
);

const RowsSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className={`${card} divide-y divide-slate-100 dark:divide-zinc-800 overflow-hidden`}>
    {Array.from({ length: count }, (_, i) => (
      <RowSkeleton key={i} />
    ))}
  </div>
);

/** Vertical timeline: dot, title, subtitle. */
const TimelineSkeleton: React.FC<{ count?: number }> = ({ count = 5 }) => (
  <div className="px-5 py-4 space-y-4">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="flex gap-3">
        <Skeleton className="h-8 w-8 rounded-full shrink-0" />
        <div className="flex-1 space-y-1.5 pt-0.5">
          <Skeleton className="h-3 w-4/5" />
          <Skeleton className="h-2.5 w-1/2" />
          <Skeleton className="h-2 w-16" />
        </div>
      </div>
    ))}
  </div>
);

const PageHeaderSkeleton: React.FC<{ action?: boolean }> = ({ action = true }) => (
  <div className="flex items-center justify-between gap-4">
    <div className="space-y-2.5">
      <Skeleton className="h-7 w-56 rounded-lg" />
      <Skeleton className="h-3.5 w-80 max-w-[70vw]" />
    </div>
    {action && <Skeleton className="h-11 w-32 rounded-xl" />}
  </div>
);

const DashboardSkeleton: React.FC = () => (
  <div className="space-y-5">
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className={`${card} p-4 space-y-3`}>
          <Skeleton className="h-9 w-9 rounded-xl" />
          <Skeleton className="h-6 w-12 rounded-lg" />
          <Skeleton className="h-3 w-24" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
      <div className="xl:col-span-2 space-y-5">
        <div className={`${card} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-slate-100 dark:border-zinc-800">
            <Skeleton className="h-4 w-32" />
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="px-5 py-4 space-y-3 border-b last:border-b-0 border-slate-100 dark:border-zinc-800">
              <div className="flex justify-between gap-4">
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-1/2" />
                  <Skeleton className="h-2.5 w-1/3" />
                </div>
                <Skeleton className="h-2.5 w-12" />
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[0, 1, 2, 3, 4].map((j) => (
                  <Skeleton key={j} className="h-1.5 rounded-full" />
                ))}
              </div>
            </div>
          ))}
        </div>
        <RowsSkeleton count={4} />
      </div>
      <div className={card}>
        <div className="px-5 py-4 border-b border-slate-100 dark:border-zinc-800">
          <Skeleton className="h-4 w-24" />
        </div>
        <TimelineSkeleton count={6} />
      </div>
    </div>
  </div>
);

/** Task page: back link, identity, progress track, tabs, main column and side column. */
const TaskDetailSkeleton: React.FC = () => (
  <div className="space-y-4">
    <Skeleton className="h-3 w-20" />
    <div className="space-y-3">
      <div className="flex gap-2">
        <Skeleton className="h-6 w-28 rounded-full" />
        <Skeleton className="h-6 w-20 rounded-full" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <Skeleton className="h-8 w-2/3 max-w-xl rounded-lg" />
    </div>
    <div className={`${card} px-6 py-5`}>
      <div className="grid grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex flex-col items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>
    </div>
    <div className="flex gap-4 border-b border-slate-200 dark:border-zinc-800 pb-3">
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-5 w-24" />
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-8 space-y-4">
        <div className={`${card} p-6 space-y-4`}>
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-9 w-40 rounded-lg" />
          <Skeleton className="h-3 w-3/5" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
        <div className={`${card} p-6 space-y-3`}>
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-11/12" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      </div>
      <div className="lg:col-span-4 space-y-4">
        <div className={`${card} p-5 grid grid-cols-2 gap-4`}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>
        <Skeleton className="h-16 w-full rounded-2xl" />
      </div>
    </div>
  </div>
);

/** Chat feed: bubbles from both sides. */
const ChatSkeleton: React.FC = () => (
  <div className="space-y-5 py-4">
    {[
      { own: false, w: 'w-3/5' },
      { own: true, w: 'w-2/5' },
      { own: false, w: 'w-1/2' },
      { own: true, w: 'w-1/3' },
    ].map(({ own, w }, i) => (
      <div key={i} className={`flex items-end gap-2.5 ${own ? 'justify-end' : ''}`}>
        {!own && <Skeleton className="h-8 w-8 rounded-full shrink-0" />}
        <div className={`space-y-1.5 ${w} ${own ? 'flex flex-col items-end' : ''}`}>
          {!own && <Skeleton className="h-2.5 w-20" />}
          <Skeleton className={`h-14 w-full rounded-2xl ${own ? 'rounded-br-md' : 'rounded-bl-md'}`} />
        </div>
      </div>
    ))}
  </div>
);

/** Generic page: header and a few content cards. */
const PageSkeleton: React.FC = () => (
  <div className="space-y-6 py-2">
    <PageHeaderSkeleton action={false} />
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {[0, 1].map((i) => (
        <div key={i} className={`${card} p-6 space-y-3`}>
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-36 rounded-lg" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      ))}
    </div>
    <RowsSkeleton count={3} />
  </div>
);

export type LoadingVariant = 'list' | 'cards' | 'dashboard' | 'detail' | 'chat' | 'timeline' | 'page';

/**
 * Shimmer skeleton shaped like the content that is loading. Screen readers hear `label` once.
 * - list: rows (notifications, tickets, history)   - cards: task cards grid
 * - dashboard / detail / chat / timeline / page: those screens' own layouts
 */
export const Loading: React.FC<{ label?: string; variant?: LoadingVariant; count?: number }> = ({
  label = 'Loading...',
  variant = 'list',
  count,
}) => (
  <div role="status" aria-live="polite" aria-busy="true" className="py-2">
    <span className="sr-only">{label}</span>
    {variant === 'list' && <RowsSkeleton count={count ?? 4} />}
    {variant === 'cards' && (
      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
        {Array.from({ length: count ?? 4 }, (_, i) => (
          <TaskCardSkeleton key={i} />
        ))}
      </div>
    )}
    {variant === 'dashboard' && <DashboardSkeleton />}
    {variant === 'detail' && <TaskDetailSkeleton />}
    {variant === 'chat' && <ChatSkeleton />}
    {variant === 'timeline' && <TimelineSkeleton count={count ?? 5} />}
    {variant === 'page' && <PageSkeleton />}
  </div>
);

export const ErrorBlock: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex items-center gap-2.5 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-2xl text-rose-800 dark:text-rose-300 text-xs font-medium"
  >
    <AlertCircle size={16} className="shrink-0" />
    <span>{message}</span>
    {onRetry && (
      <button type="button" onClick={onRetry} className="ml-auto underline cursor-pointer shrink-0 min-h-[36px] px-2">
        Try again
      </button>
    )}
  </div>
);

/** For screens whose backend endpoint does not exist yet. Never shows sample data. */
export const NotAvailable: React.FC<{ title: string; description: string; icon?: LucideIcon; compact?: boolean }> = ({
  title,
  description,
  icon: Icon = Clock,
  compact = false,
}) => (
  <div
    className={`flex flex-col items-center text-center ${compact ? 'py-6 px-4' : 'py-12 px-6'} rounded-2xl border border-dashed border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-900/30`}
  >
    <div className="w-10 h-10 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 flex items-center justify-center mb-3">
      <Icon size={18} className="text-slate-500 dark:text-zinc-400" />
    </div>
    <div className="text-sm font-semibold text-slate-900 dark:text-white">{title}</div>
    <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400 max-w-sm leading-relaxed">{description}</p>
  </div>
);

export const ProjectStatusBadge: React.FC<{ status: ProjectStatus; size?: 'sm' | 'md' }> = ({ status, size }) => (
  <StatusBadge status={STATUS_LABEL[status]} variant={STATUS_TONE[status]} size={size} />
);
