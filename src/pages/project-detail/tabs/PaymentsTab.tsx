import React, { useState } from 'react';
import type { Project } from '../../../types';
import { formatDate, formatMoney } from '../../../services';
import { MetricCard } from '../../../components/common/MetricCard';
import { CalendarClock, CreditCard, ReceiptText, ShieldCheck } from 'lucide-react';
import { EmptyState } from '../../../components/common/EmptyState';
import { PayQuoteModal } from '../../../components/modals/PayQuoteModal';

interface PaymentsTabProps {
  project: Project;
  onSelectTab: (tab: string) => void;
}

/* There is no payments API yet. Only the quote is real; payment history stays empty. */
export const PaymentsTab: React.FC<PaymentsTabProps> = ({ project, onSelectTab }) => {
  const q = project.quote;
  const [payOpen, setPayOpen] = useState(false);
  const canPay = project.status === 'AWAITING_PAYMENT' && !!q;

  return (
    <div>
      <div style={{ marginBottom: 'var(--space-6)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
            Quote & Payments
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            One fixed price for this request, set by AssignX.
          </p>
        </div>
        {canPay && q && (
          <button className="btn btn-primary btn-sm" onClick={() => setPayOpen(true)}>
            <CreditCard size={14} />
            <span>Pay {formatMoney(q.price.amountMinor)}</span>
          </button>
        )}
      </div>

      {/* Top Metrics */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-6)'
        }}
      >
        <MetricCard
          label="Quoted Price"
          value={q ? formatMoney(q.price.amountMinor) : 'Waiting for quote'}
          subtext={q ? 'Fixed price in rupees' : 'Your Coordinator will send it'}
          icon={<ReceiptText size={16} />}
        />
        {q?.expiresAt && (
          <MetricCard
            label="Quote Valid Until"
            value={formatDate(q.expiresAt)}
            subtext="Accept before this date"
            icon={<CalendarClock size={16} color="#B45309" />}
          />
        )}
      </div>

      {q?.note && (
        <div className="card" style={{ padding: 'var(--space-5)', marginBottom: 'var(--space-6)' }}>
          <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
            Note from your Coordinator
          </h4>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5, whiteSpace: 'pre-line' }}>{q.note}</p>
        </div>
      )}

      {/* Payment History */}
      <div className="table-container" style={{ marginBottom: 'var(--space-6)' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-default)', backgroundColor: 'var(--bg-canvas)' }}>
          <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Payment History
          </h4>
        </div>
        <EmptyState
          icon={CreditCard}
          title="No payments yet"
          description="Paying online is coming soon. Receipts and invoices for this request will appear here."
        />
      </div>

      {/* Notice */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '12px 16px',
          backgroundColor: 'var(--bg-subtle)',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-default)',
          fontSize: '12px',
          color: 'var(--text-secondary)'
        }}
      >
        <ShieldCheck size={18} color="#2563EB" style={{ flexShrink: 0 }} />
        <span style={{ flex: 1 }}>
          {project.status === 'AWAITING_PAYMENT'
            ? 'Your quote is ready. Your Coordinator will tell you how to pay. Work starts once it is paid.'
            : 'Your quote does not change unless you ask for more work.'}
        </span>
      </div>

      <PayQuoteModal project={project} isOpen={payOpen} onClose={() => setPayOpen(false)} onOpenChat={() => onSelectTab('messages')} />
    </div>
  );
};
