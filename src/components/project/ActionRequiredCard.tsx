/* Modern Action Required Alert Card Component.
   Used only for real attention items: a quote is ready, work was delivered, or a draft was never sent. */
import React from 'react';
import { AlertCircle, ArrowRight, Clock, FileText, PackageCheck, ReceiptText } from 'lucide-react';
import { useNavigation } from '../../context/NavigationContext';
import type { Project } from '../../types';
import { formatDate, formatMoney } from '../../services';

export type AttentionKind = 'quote' | 'delivered' | 'draft';

interface ActionRequiredCardProps {
  project: Project;
  kind: AttentionKind;
  onActionClick?: () => void;
}

const COPY: Record<AttentionKind, { title: string; label: string }> = {
  quote: { title: 'Your quote is ready', label: 'Review Quote' },
  delivered: { title: 'Your work was delivered', label: 'Check Delivery' },
  draft: { title: 'Draft not sent yet', label: 'Finish Draft' },
};

const ICON: Record<AttentionKind, React.ReactNode> = {
  quote: <ReceiptText size={18} strokeWidth={2} />,
  delivered: <PackageCheck size={18} strokeWidth={2} />,
  draft: <FileText size={18} strokeWidth={2} />,
};

export const ActionRequiredCard: React.FC<ActionRequiredCardProps> = ({ project, kind, onActionClick }) => {
  const { navigate } = useNavigation();

  const description =
    kind === 'quote'
      ? `AssignX quoted ${project.quote ? formatMoney(project.quote.price.amountMinor) : 'a fixed price'} for this request.`
      : kind === 'delivered'
        ? 'Check the work and tell your Coordinator what you think.'
        : 'Finish the details and send it to get a fixed quote.';

  const meta =
    kind === 'quote'
      ? project.quote?.expiresAt
        ? `Valid until ${formatDate(project.quote.expiresAt)}`
        : undefined
      : kind === 'draft'
        ? `Saved ${formatDate(project.updatedAt)}`
        : undefined;

  const handleClick = () => {
    if (onActionClick) {
      onActionClick();
    } else {
      navigate(kind === 'draft' ? `/create?draft=${encodeURIComponent(project.id)}` : `/work/${encodeURIComponent(project.id)}`);
    }
  };

  return (
    <div className="bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-white/10 rounded-2xl p-4 lg:p-5 flex items-center justify-between gap-4 transition-all hover:border-[#EE6B50]/40 shadow-[0_4px_20px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.03)] hover:shadow-[0_10px_28px_-3px_rgba(15,23,42,0.09)]">
      <div className="flex items-start gap-3.5 min-w-0 flex-1">
        <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5 border border-amber-200/60 dark:border-amber-900/40">
          {ICON[kind] ?? <AlertCircle size={18} strokeWidth={2} />}
        </div>

        <div className="flex flex-col gap-1 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 max-w-full truncate">
              {project.title}
            </span>
            {meta && (
              <span className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1 font-normal">
                <Clock size={12} /> {meta}
              </span>
            )}
          </div>

          <h4 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug">{COPY[kind].title}</h4>
          <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed line-clamp-1 font-normal">{description}</p>
        </div>
      </div>

      <button
        type="button"
        className="px-4 py-2 rounded-full bg-gradient-to-b from-[#FA795C] to-[#D95236] hover:brightness-105 active:scale-98 text-white font-semibold text-xs flex items-center gap-1.5 shrink-0 shadow-md transition-all cursor-pointer"
        onClick={handleClick}
      >
        <span>{COPY[kind].label}</span>
        <ArrowRight size={13} />
      </button>
    </div>
  );
};
