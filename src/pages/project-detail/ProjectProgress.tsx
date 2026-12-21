/* Stage timeline for one task: what is done (with the date we know), what is happening now, what is next. */
import React from 'react';
import { Check, XCircle } from 'lucide-react';
import type { Project } from '../../types';
import { formatDate } from '../../services';
import { NEXT_STEP, STAGE, STAGE_LABELS } from '../../lib/projectStage';

/** The date each stage was reached, when the backend sends it. Quote time is not sent, so it has none. */
function stageDate(project: Project, n: number): string | undefined {
  switch (n) {
    case 1:
      return project.createdAt;
    case 3:
      return project.paidAt;
    case 4:
      return project.deliveredAt;
    case 5:
      return project.approvedAt;
    default:
      return undefined;
  }
}

export const ProjectProgress: React.FC<{ project: Project }> = ({ project }) => {
  if (project.status === 'DRAFT') return null;

  if (project.status === 'CANCELLED') {
    return (
      <div className="px-5 py-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 flex items-start gap-3">
        <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="font-semibold text-rose-900 dark:text-rose-100">
            Cancelled{project.cancelledAt ? ` on ${formatDate(project.cancelledAt)}` : ''}
          </p>
          {project.cancellationReason && <p className="mt-0.5 text-rose-800/80 dark:text-rose-200/80">{project.cancellationReason}</p>}
        </div>
      </div>
    );
  }

  const stage = STAGE[project.status];
  const completed = project.status === 'COMPLETED';

  return (
    <section
      aria-label="Task progress"
      className="px-5 sm:px-6 py-4 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-sm font-bold text-slate-950 dark:text-white">Progress</h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          {completed ? 'All done' : (
            <>
              Next: <span className="font-semibold text-slate-800 dark:text-zinc-200">{NEXT_STEP[project.status]}</span>
            </>
          )}
        </p>
      </div>

      <ol className="grid grid-cols-5">
        {STAGE_LABELS.map((label, i) => {
          const n = i + 1;
          const done = n < stage || completed;
          const current = n === stage && !completed;
          const date = done || current ? stageDate(project, n) : undefined;
          return (
            <li key={label} className="relative flex flex-col items-center text-center min-w-0" aria-current={current ? 'step' : undefined}>
              {/* Connector to the next step */}
              {n < STAGE_LABELS.length && (
                <span
                  aria-hidden="true"
                  className={`absolute top-4 left-1/2 w-full h-0.5 ${n < stage || completed ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-zinc-800'}`}
                />
              )}
              <span
                className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 ${
                  done
                    ? 'bg-emerald-500 border-emerald-500 text-white'
                    : current
                      ? 'bg-white dark:bg-[#121216] border-[#EE6B50] text-[#D95236] ring-4 ring-[#EE6B50]/15'
                      : 'bg-white dark:bg-[#121216] border-slate-200 dark:border-zinc-700 text-slate-400'
                }`}
              >
                {done ? <Check className="w-4 h-4" strokeWidth={3} /> : n}
              </span>
              <p
                className={`mt-2 text-[11px] sm:text-xs px-1 leading-tight ${
                  done
                    ? 'text-slate-800 dark:text-zinc-200 font-semibold'
                    : current
                      ? 'text-[#D95236] dark:text-[#FA795C] font-bold'
                      : 'text-slate-400 dark:text-zinc-500 font-medium'
                }`}
              >
                {label}
              </p>
              <p className="mt-0.5 text-[10.5px] text-slate-500 dark:text-zinc-400 h-4">
                {date ? formatDate(date) : current ? 'Now' : ''}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
};
