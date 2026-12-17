/* Approve delivery confirmation sheet (PRD 9.4, PRJ-005: irreversible, completes the project). */
import React, { useRef, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import type { Project } from '../../types';
import { ApiError, errorMessage, workService, type ApiApproveResponse } from '../../services';
import { Dialog } from '../common/Dialog';
import { track } from '../../lib/analytics';

interface ApproveDeliveryModalProps {
  project: Project;
  isOpen: boolean;
  onClose: () => void;
  /** PRJ-005 returns a partial project plus the rating prompt; the page merges it and refetches. */
  onApproved?: (result: ApiApproveResponse) => void;
}

export const ApproveDeliveryModal: React.FC<ApproveDeliveryModalProps> = ({
  project,
  isOpen,
  onClose,
  onApproved,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConnected, setNotConnected] = useState(false);
  const keyRef = useRef<string | null>(null);

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotConnected(false);

    try {
      if (!keyRef.current) {
        keyRef.current = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `approve-${Date.now()}`;
      }
      const result = await workService.approveDelivery(project.id, keyRef.current);
      const hoursSinceDelivery = project.deliveredAt
        ? Math.max(0, Math.round((Date.now() - new Date(project.deliveredAt).getTime()) / 3600_000))
        : 0;
      track('delivery_approved', {
        hours_since_delivery: hoursSinceDelivery,
        revision_count: project.revisionCount,
      });
      onApproved?.(result);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setNotConnected(true);
      } else {
        setError(errorMessage(err, 'Could not approve delivery right now. Please try again.'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={isOpen} onClose={() => !busy && onClose()} labelledBy="ad-title" variant="sheet" maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
          <CheckCircle2 className="w-6 h-6" />
        </div>

        <div>
          <h2 id="ad-title" className="text-lg font-bold text-slate-950 dark:text-white pr-8">
            Approve delivery
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
            Approving completes the project and unlocks your final files straight away. This cannot be undone.
          </p>
        </div>

        {notConnected && (
          <div role="status" className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
            Delivery approval is not available yet.
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            Go back
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Approve and complete</span>}
          </button>
        </div>
      </div>
    </Dialog>
  );
};
