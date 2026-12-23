/* Request a revision (PRD 9.4, PRJ-006: min 20 chars, optional files, 3 free, then a change request quoted separately). */
import React, { useRef, useState } from 'react';
import { Loader2, Paperclip, UploadCloud, X } from 'lucide-react';
import type { Project } from '../../types';
import { ApiError, errorMessage, formatBytes, workService } from '../../services';
import { ATTACHMENT_ACCEPT, ATTACHMENT_LIMITS, validateAttachmentFiles } from '../../lib/attachments';
import { Dialog } from '../common/Dialog';
import { track } from '../../lib/analytics';

interface RequestChangesModalProps {
  project: Project;
  isOpen: boolean;
  onClose: () => void;
  /** Called after the request is accepted. `message` is the server's confirmation for change requests. */
  onSubmitted?: (message?: string) => void;
}

const MIN_FEEDBACK_CHARS = 20;

export const RequestChangesModal: React.FC<RequestChangesModalProps> = ({
  project,
  isOpen,
  onClose,
  onSubmitted,
}) => {
  const [feedback, setFeedback] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConnected, setNotConnected] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [exhausted, setExhausted] = useState(false);
  const freeRemaining = Math.max(0, 3 - project.revisionCount);
  const beyondFree = exhausted || project.revisionCount >= 3;
  const trimmedLen = feedback.trim().length;

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    if (fileRef.current) fileRef.current.value = '';
    const existingBytes = files.reduce((s, f) => s + f.size, 0);
    const { accepted, error: fileErr } = await validateAttachmentFiles(picked, files.length, existingBytes);
    setError(fileErr);
    if (accepted.length) setFiles((prev) => [...prev, ...accepted]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setNotConnected(false);

    if (trimmedLen < MIN_FEEDBACK_CHARS) {
      setError(`Please describe what needs to change in at least ${MIN_FEEDBACK_CHARS} characters.`);
      return;
    }

    setBusy(true);
    try {
      const attachmentIds: string[] = [];
      for (const f of files) {
        attachmentIds.push((await workService.uploadRevisionAttachment(project.id, f)).id);
      }
      let message: string | undefined;
      if (beyondFree) {
        message = (await workService.requestChange(project.id, feedback.trim(), attachmentIds)).message;
      } else {
        await workService.requestRevision(project.id, feedback.trim(), attachmentIds);
        track('revision_requested', { revision_number: project.revisionCount + 1 });
      }
      setFeedback('');
      setFiles([]);
      onSubmitted?.(message);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'REVISIONS_EXHAUSTED') {
        setExhausted(true);
        setError('Your three free revisions are used. You can send this as a change request, quoted separately.');
      } else if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setNotConnected(true);
      } else {
        setError(errorMessage(err, 'Could not send your revision request. Please try again.'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={isOpen} onClose={() => !busy && onClose()} labelledBy="rc-title" variant="sheet" maxWidthClass="max-w-lg">
      <h2 id="rc-title" className="text-lg font-bold text-slate-950 dark:text-white pr-8">
        {beyondFree ? 'Request a change (quoted separately)' : 'Request revision'}
      </h2>
      <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
        {beyondFree
          ? 'Your three included revisions have been used. Your Coordinator will send a separate quote for this change before work resumes.'
          : `${freeRemaining} of 3 free revisions remaining on this project.`}
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
        <div>
          <label htmlFor="rc-feedback" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
            What needs to change <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="rc-feedback"
            rows={4}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Describe the exact changes needed (minimum 20 characters)..."
            aria-invalid={error ? 'true' : undefined}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50]"
          />
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            {trimmedLen} / {MIN_FEEDBACK_CHARS} minimum characters
          </p>
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
            Optional file attachment (up to {ATTACHMENT_LIMITS.maxFiles} files, 25 MB each)
          </span>
          <input ref={fileRef} type="file" multiple accept={ATTACHMENT_ACCEPT} className="hidden" onChange={onPick} />
          <button
            type="button"
            disabled={busy || files.length >= ATTACHMENT_LIMITS.maxFiles}
            onClick={() => fileRef.current?.click()}
            className="w-full min-h-[44px] p-4 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50/70 dark:bg-zinc-900/40 text-xs font-medium text-slate-700 dark:text-zinc-300 flex items-center justify-center gap-2 cursor-pointer"
          >
            <UploadCloud className="w-4 h-4 text-slate-400" />
            <span>Attach reference files</span>
          </button>

          {files.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {files.map((f, idx) => (
                <li
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{f.name}</span>
                    <span className="text-slate-500">({formatBytes(f.size)})</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => setFiles(files.filter((_, i) => i !== idx))}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {notConnected && (
          <div role="status" className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
            {beyondFree ? 'Change requests are not available yet.' : 'Revision requests are not available yet.'}
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        <div className="pt-2 flex justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || trimmedLen < MIN_FEEDBACK_CHARS}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <span>{beyondFree ? 'Request change' : 'Send revision request'}</span>
            )}
          </button>
        </div>
      </form>
    </Dialog>
  );
};
