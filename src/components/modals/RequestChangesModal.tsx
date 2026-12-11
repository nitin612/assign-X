/* Request changes on a delivery. There is no revisions API yet (BACKEND-GAPS 3.6), so the request
   goes to the project chat, with any markups attached, where the Coordinator picks it up. */
import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Paperclip, UploadCloud, X } from 'lucide-react';
import type { Project } from '../../types';
import { CHAT_LIMITS, chatService, errorMessage, formatBytes, newClientMessageId } from '../../services';

interface RequestChangesModalProps {
  project: Project;
  isOpen: boolean;
  onClose: () => void;
  /** Called after the request was posted to the chat. */
  onSent?: () => void;
}

const MAX_FILES = 5;

export const RequestChangesModal: React.FC<RequestChangesModalProps> = ({ project, isOpen, onClose, onSent }) => {
  const [feedback, setFeedback] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // One id per attempt, so a retry after a network error does not post the request twice.
  const attemptId = useRef(newClientMessageId());

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const prefix = 'Change request:\n';
  const tooLong = prefix.length + feedback.trim().length > CHAT_LIMITS.maxBodyLength;

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    if (fileRef.current) fileRef.current.value = '';
    if (files.length + picked.length > MAX_FILES) return setError(`You can attach up to ${MAX_FILES} files.`);
    const big = picked.find((f) => f.size > CHAT_LIMITS.maxAttachmentBytes);
    if (big) return setError(`${big.name} is larger than ${formatBytes(CHAT_LIMITS.maxAttachmentBytes)}.`);
    setError(null);
    setFiles((prev) => [...prev, ...picked]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedback.trim() || tooLong || busy) return;
    setBusy(true);
    setError(null);
    try {
      const ids: string[] = [];
      for (const f of files) ids.push((await chatService.uploadAttachment(project.id, f)).id);
      await chatService.sendMessage(project.id, prefix + feedback.trim(), attemptId.current, ids);
      attemptId.current = newClientMessageId();
      setFeedback('');
      setFiles([]);
      onSent?.();
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not send your change request. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="rc-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title" id="rc-title">
              Request changes
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>On: {project.title}</p>
          </div>
          <button className="modal-close-btn" onClick={onClose} disabled={busy} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div
              style={{
                display: 'flex',
                gap: '10px',
                padding: '12px',
                backgroundColor: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-md)',
                marginBottom: 'var(--space-4)',
                fontSize: '13px',
                color: 'var(--text-secondary)',
              }}
            >
              <AlertCircle size={16} color="var(--brand-primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>Describe what needs to change. Your Coordinator gets it in the project chat and plans the update with the team.</div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="rc-feedback">
                Feedback & Required Modifications
              </label>
              <textarea
                id="rc-feedback"
                className="form-textarea"
                rows={4}
                placeholder="Be as specific as you can about design, copy or how something should work..."
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                required
                autoFocus
              />
              {tooLong && (
                <p style={{ fontSize: '11px', color: '#B91C1C', marginTop: '4px' }}>
                  Keep it under {CHAT_LIMITS.maxBodyLength.toLocaleString('en-IN')} characters.
                </p>
              )}
            </div>

            <div className="form-group">
              <span className="form-label">Attachments & Markups (Optional)</span>
              <input ref={fileRef} type="file" multiple hidden onChange={onPick} />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy || files.length >= MAX_FILES}
                style={{
                  width: '100%',
                  border: '1px dashed var(--border-strong)',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-4)',
                  textAlign: 'center',
                  backgroundColor: 'var(--bg-canvas)',
                  cursor: 'pointer',
                }}
              >
                <UploadCloud size={24} color="var(--text-muted)" style={{ margin: '0 auto 6px' }} />
                <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>Click to attach screenshots or annotated PDFs</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Up to {MAX_FILES} files, {formatBytes(CHAT_LIMITS.maxAttachmentBytes)} each
                </div>
              </button>

              {files.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                  {files.map((f, i) => (
                    <span
                      key={`${f.name}-${i}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        backgroundColor: 'var(--bg-subtle)',
                        border: '1px solid var(--border-default)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Paperclip size={11} /> {f.name}
                      {!busy && (
                        <button
                          type="button"
                          aria-label={`Remove ${f.name}`}
                          onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                          style={{ display: 'inline-flex', color: 'var(--text-muted)', cursor: 'pointer' }}
                        >
                          <X size={11} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <p role="alert" style={{ fontSize: '12px', color: '#B91C1C', marginTop: '4px' }}>
                {error}
              </p>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={!feedback.trim() || tooLong || busy}>
              {busy ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                'Send Change Request'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
