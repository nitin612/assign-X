/*
 * Project files from PRJ-009 (`GET /projects/:id/files`, signed links from `GET /projects/:id/files/:fileId`).
 * - snapshots: progress snapshots while work is underway (non-document categories)
 * - delivered: previews and quality reports while the delivery waits for approval (final files stay locked)
 * - completed: final deliverables and quality reports after approval
 * When the endpoint is missing the panel says so plainly. Nothing is invented.
 */
import React, { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Download, FileText, Loader2 } from 'lucide-react';
import { ApiError, errorMessage, formatBytes, resolveSignedFileUrl, workService, type ApiProjectFile } from '../../services';
import { NotAvailable, Skeleton } from '../../components/common/LoadStates';

type Kind = 'snapshots' | 'delivered' | 'completed';

const COPY: Record<Kind, { title: string; empty: string; missing: string }> = {
  snapshots: {
    title: 'Progress snapshots',
    empty: 'No snapshots yet. Your Coordinator will share them as the work moves along.',
    missing: 'Progress snapshots are not available here yet. Your Coordinator will share updates in the chat.',
  },
  delivered: {
    title: 'Your delivery',
    empty: 'Previews will show here. Final files unlock when you approve.',
    missing: 'Delivery previews are not available here yet. Your Coordinator will share them in the chat. Final files unlock when you approve.',
  },
  completed: {
    title: 'Final files',
    empty: 'Your final files will show here shortly.',
    missing: 'Downloads are not available here yet. Please ask your Coordinator in the chat for your final files.',
  },
};

export const ProjectFilesPanel: React.FC<{ projectId: string; kind: Kind; icon?: LucideIcon }> = ({
  projectId,
  kind,
  icon = FileText,
}) => {
  const [files, setFiles] = useState<ApiProjectFile[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    workService
      .getProjectFiles(projectId)
      .then((res) => {
        if (cancelled) return;
        const pick = (list: unknown): ApiProjectFile[] =>
          Array.isArray(list) ? list.filter((f): f is ApiProjectFile => !!f && typeof f.id === 'string' && typeof f.fileName === 'string') : [];
        const chosen =
          kind === 'snapshots'
            ? pick(res?.snapshots)
            : kind === 'delivered'
              ? [...pick(res?.snapshots), ...pick(res?.qualityReports)]
              : [...pick(res?.deliverables), ...pick(res?.qualityReports)];
        setFiles(chosen);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && (err.isNotConnected || err.status === 501)) setMissing(true);
        else setError(errorMessage(err, 'Could not load files.'));
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, kind]);

  const open = async (file: ApiProjectFile) => {
    setOpening(file.id);
    setError(null);
    try {
      const res = await workService.getFileUrl(projectId, file.id);
      const url = resolveSignedFileUrl(res?.url);
      if (!url) throw new Error('bad url');
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AWAITING_APPROVAL') {
        setError('Final files unlock when you approve the delivery.');
      } else {
        setError(errorMessage(err, 'Could not open this file. Please try again.'));
      }
    } finally {
      setOpening(null);
    }
  };

  const copy = COPY[kind];
  if (missing) return <NotAvailable compact icon={icon} title={copy.title} description={copy.missing} />;

  return (
    <div className="space-y-2">
      <p className="text-xs font-bold text-slate-900 dark:text-white">{copy.title}</p>
      {files === null && !error && (
        <div role="status" className="space-y-2">
          <span className="sr-only">Loading files...</span>
          {[0, 1].map((i) => (
            <div key={i} className="flex items-center justify-between gap-3">
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-3 w-12" />
            </div>
          ))}
        </div>
      )}
      {files && files.length === 0 && <p className="text-xs text-slate-500 dark:text-zinc-400">{copy.empty}</p>}
      {files && files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((f) => {
            const canOpen = f.downloadable !== false || f.previewable === true;
            return (
              <li key={f.id} className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-zinc-300">
                <span className="truncate">
                  {f.fileName}
                  {typeof f.sizeBytes === 'number' ? ` (${formatBytes(f.sizeBytes)})` : ''}
                </span>
                {canOpen && (
                  <button
                    type="button"
                    disabled={opening === f.id}
                    onClick={() => void open(f)}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-zinc-700 font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {opening === f.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>{f.downloadable === false ? 'Preview' : 'Open'}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
};
