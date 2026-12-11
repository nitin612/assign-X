/* Shared loading, error and "not available yet" states. */
import React from 'react';
import { AlertCircle, Clock, Loader2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ProjectStatus } from '../../types';
import { STATUS_LABEL, STATUS_TONE } from '../../services/mappers';
import { StatusBadge } from './StatusBadge';

export const Loading: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => (
  <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500 dark:text-zinc-400">
    <Loader2 size={16} className="animate-spin" />
    <span>{label}</span>
  </div>
);

export const ErrorBlock: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div role="alert" className="flex items-center gap-2.5 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-2xl text-rose-800 dark:text-rose-300 text-xs font-medium">
    <AlertCircle size={16} className="shrink-0" />
    <span>{message}</span>
    {onRetry && (
      <button onClick={onRetry} className="ml-auto underline cursor-pointer shrink-0">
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
  <div className={`flex flex-col items-center text-center ${compact ? 'py-6 px-4' : 'py-12 px-6'} rounded-2xl border border-dashed border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-900/30`}>
    <div className="w-10 h-10 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 flex items-center justify-center mb-3">
      <Icon size={18} className="text-slate-500 dark:text-zinc-400" />
    </div>
    <div className="text-sm font-semibold text-slate-900 dark:text-white">{title}</div>
    <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400 max-w-sm leading-relaxed">{description}</p>
  </div>
);

export const ProjectStatusBadge: React.FC<{ status: ProjectStatus; size?: 'sm' | 'md' }> = ({ status, size }) => (
  <StatusBadge status={STATUS_LABEL[status]} variant={STATUS_TONE[status]} size={size} />
);
