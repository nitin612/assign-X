/* Pay the quote. Online payment is not built on the backend yet (BACKEND-GAPS 3.3), so the amount
   is real but the Pay button stays off and the client is pointed to the project chat. */
import React, { useEffect } from 'react';
import { CreditCard, Landmark, MessageSquare, ShieldCheck, Smartphone, X } from 'lucide-react';
import type { Project } from '../../types';
import { formatMoney } from '../../services';

interface PayQuoteModalProps {
  project: Project;
  isOpen: boolean;
  onClose: () => void;
  onOpenChat: () => void;
}

const METHODS = [
  { id: 'card', label: 'Credit or debit card', sub: 'Visa, Mastercard, RuPay', icon: CreditCard },
  { id: 'upi', label: 'UPI', sub: 'Any UPI app', icon: Smartphone },
  { id: 'netbanking', label: 'Net banking', sub: 'All major Indian banks', icon: Landmark },
];

export const PayQuoteModal: React.FC<PayQuoteModalProps> = ({ project, isOpen, onClose, onOpenChat }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !project.quote) return null;
  const amount = formatMoney(project.quote.price.amountMinor);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="pq-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title" id="pq-title">
            Pay Your Quote
          </h3>
          <button className="modal-close-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: '12px',
              padding: '16px',
              backgroundColor: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-lg)',
              marginBottom: 'var(--space-4)',
              border: '1px solid var(--border-default)',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Payment For</div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>{project.title}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Total Amount</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--brand-primary)' }}>{amount}</div>
            </div>
          </div>

          <div className="form-group">
            <span className="form-label">Payment Methods</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {METHODS.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-default)',
                    backgroundColor: 'var(--bg-surface)',
                    opacity: 0.7,
                  }}
                >
                  <m.icon size={18} color="var(--text-secondary)" />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>{m.label}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{m.sub}</div>
                  </div>
                  <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Coming soon
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-muted)', marginTop: '12px' }}>
            <ShieldCheck size={16} color="#10B981" style={{ flexShrink: 0 }} />
            <span>Paying online here is coming soon. Until then, your Coordinator shares how to pay in the project chat. Work starts once it is paid.</span>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onClose();
              onOpenChat();
            }}
          >
            <MessageSquare size={14} />
            <span>Ask your Coordinator</span>
          </button>
        </div>
      </div>
    </div>
  );
};
