/* Approve a delivery. There is no approval API yet (BACKEND-GAPS 3.6), so the approval is posted to
   the project chat and the Coordinator marks the request complete. */
import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import type { Project } from '../../types';
import { chatService, errorMessage, formatMoney, newClientMessageId } from '../../services';

interface ApproveDeliveryModalProps {
  project: Project;
  isOpen: boolean;
  onClose: () => void;
  onSent?: () => void;
}

export const ApproveDeliveryModal: React.FC<ApproveDeliveryModalProps> = ({ project, isOpen, onClose, onSent }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attemptId = useRef(newClientMessageId());

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await chatService.sendMessage(
        project.id,
        'I approve the delivery. The work meets my expectations, please mark this request complete.',
        attemptId.current,
      );
      attemptId.current = newClientMessageId();
      onSent?.();
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not send your approval. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="ad-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title" id="ad-title">
            Approve Delivery
          </h3>
          <button className="modal-close-btn" onClick={onClose} disabled={busy} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ textAlign: 'center', margin: 'var(--space-2) 0 var(--space-4)' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '9999px',
                backgroundColor: '#ECFDF5',
                color: '#059669',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '12px',
              }}
            >
              <CheckCircle2 size={26} />
            </div>
            <h4 style={{ fontSize: '17px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>Sign off on {project.title}</h4>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '420px', margin: '0 auto' }}>
              By approving, you confirm the work meets your expectations. Your Coordinator gets your approval in the project chat and closes the
              request.
            </p>
          </div>

          {project.quote && (
            <div
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '14px',
                border: '1px solid var(--border-default)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Quoted Price:</span>
                <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>{formatMoney(project.quote.price.amountMinor)}</div>
              </div>
              <span
                style={{
                  fontSize: '11px',
                  backgroundColor: '#DBEAFE',
                  color: '#1E40AF',
                  padding: '3px 8px',
                  borderRadius: '4px',
                  fontWeight: 500,
                }}
              >
                Fixed price
              </span>
            </div>
          )}

          {error && (
            <p role="alert" style={{ fontSize: '12px', color: '#B91C1C', marginTop: '10px' }}>
              {error}
            </p>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleConfirm()} disabled={busy}>
            {busy ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Sending...</span>
              </>
            ) : (
              'Approve Delivery'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
