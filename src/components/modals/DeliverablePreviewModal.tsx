/* Preview one request file. Only images are shown inline: the backend does not check file types yet
   (BACKEND-GAPS 1.6), so other files are offered as a download instead of being rendered. */
import React, { useEffect, useState } from 'react';
import { Download, FileText, X } from 'lucide-react';
import type { ProjectAttachment } from '../../types';
import { formatBytes, formatDate } from '../../services';
import { isPreviewable } from '../../lib/filePreview';

interface DeliverablePreviewModalProps {
  file: ProjectAttachment | null;
  /** "You" for the client's own uploads, "Coordinator" for delivered files. */
  uploadedBy: string;
  fallbackDate?: string;
  onClose: () => void;
}

export const DeliverablePreviewModal: React.FC<DeliverablePreviewModalProps> = ({ file, uploadedBy, fallbackDate, onClose }) => {
  const [broken, setBroken] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [file, onClose]);

  if (!file) return null;
  const showImage = isPreviewable(file) && broken !== file.id;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dp-title"
        style={{ maxWidth: '680px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3 className="modal-title" id="dp-title" style={{ fontSize: '16px', wordBreak: 'break-all' }}>
            {file.name}
          </h3>
          <button className="modal-close-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ padding: 'var(--space-4) var(--space-6)' }}>
          {/* Preview canvas */}
          <div
            style={{
              width: '100%',
              height: '320px',
              backgroundColor: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-lg)',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 'var(--space-4)',
              border: '1px solid var(--border-default)',
            }}
          >
            {showImage ? (
              <img
                src={file.url as string}
                alt={file.name}
                referrerPolicy="no-referrer"
                onError={() => setBroken(file.id)}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            ) : (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                <FileText size={48} style={{ margin: '0 auto 8px', color: 'var(--text-tertiary)' }} />
                <div style={{ fontSize: '14px', fontWeight: 500 }}>No preview for this file</div>
                <div style={{ fontSize: '12px' }}>Download it to open it on your device.</div>
              </div>
            )}
          </div>

          {/* File details */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: '12px',
              padding: '12px 16px',
              backgroundColor: 'var(--bg-canvas)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-default)',
              fontSize: '12px',
            }}
          >
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Uploaded By:</span>
              <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{uploadedBy}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Date:</span>
              <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{formatDate(file.uploadedAt ?? fallbackDate)}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Size:</span>
              <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{formatBytes(file.sizeBytes)}</div>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          {file.url && (
            <a href={file.url} download={file.name} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
              <Download size={14} />
              <span>Download</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
