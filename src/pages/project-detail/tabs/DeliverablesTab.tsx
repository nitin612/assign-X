import React, { useState } from 'react';
import type { Project } from '../../../types';
import { AlertCircle, CheckCircle2, Layers, MessageSquare } from 'lucide-react';
import { EmptyState } from '../../../components/common/EmptyState';
import { ApproveDeliveryModal } from '../../../components/modals/ApproveDeliveryModal';
import { RequestChangesModal } from '../../../components/modals/RequestChangesModal';

interface DeliverablesTabProps {
  project: Project;
  onSelectTab: (tab: string) => void;
}

/* There is no deliveries API yet (BACKEND-GAPS 3.6). Delivered work is shared in the project chat,
   and approving or asking for changes posts to that chat so the Coordinator can act on it. */
export const DeliverablesTab: React.FC<DeliverablesTabProps> = ({ project, onSelectTab }) => {
  const [open, setOpen] = useState<null | 'approve' | 'changes'>(null);
  const [sent, setSent] = useState<null | 'approve' | 'changes'>(null);
  const isDone = project.status === 'DELIVERED' || project.status === 'COMPLETED';
  const canReview = project.status === 'DELIVERED' || project.status === 'IN_REVIEW';

  return (
    <div>
      <div style={{ marginBottom: 'var(--space-6)' }}>
        <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
          Project Deliverables
        </h3>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          Work your Coordinator delivers for this request.
        </p>
      </div>

      {canReview && (
        <div
          className="card"
          style={{
            padding: 'var(--space-5)',
            marginBottom: 'var(--space-6)',
            border: '1.5px solid #FCD34D',
            backgroundColor: 'var(--bg-surface-2)',
            boxShadow: '0 2px 8px rgba(245, 158, 11, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h4 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '2px' }}>
              {sent === 'approve' ? 'Approval sent' : sent === 'changes' ? 'Change request sent' : 'Review the delivered work'}
            </h4>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
              {sent
                ? 'Your Coordinator has it in the project chat and will reply there.'
                : 'Check the work shared in the project chat, then approve it or ask for changes.'}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {sent ? (
              <button className="btn btn-secondary btn-sm" onClick={() => onSelectTab('messages')}>
                <MessageSquare size={13} />
                <span>Open chat</span>
              </button>
            ) : (
              <>
                <button className="btn btn-secondary btn-sm" onClick={() => setOpen('changes')}>
                  <AlertCircle size={13} />
                  <span>Request Changes</span>
                </button>
                <button className="btn btn-primary btn-sm" onClick={() => setOpen('approve')}>
                  <CheckCircle2 size={13} />
                  <span>Approve Delivery</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <EmptyState
        icon={Layers}
        title="No deliverables here yet"
        description={
          isDone
            ? 'Listing deliveries here is coming soon. Your Coordinator has shared the work in the project chat.'
            : 'Listing deliveries here is coming soon. Your Coordinator will share the work in the project chat.'
        }
      />

      <ApproveDeliveryModal project={project} isOpen={open === 'approve'} onClose={() => setOpen(null)} onSent={() => setSent('approve')} />
      <RequestChangesModal project={project} isOpen={open === 'changes'} onClose={() => setOpen(null)} onSent={() => setSent('changes')} />
    </div>
  );
};
