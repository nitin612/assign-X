/* Central Payments & Invoices Page.
   The payments API is not built yet (PAY-05 onward), so this lists the quotes the client has
   seen in this session and says plainly what is missing. No sample rows. */
import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useNavigation } from '../context/NavigationContext';
import { MetricCard } from '../components/common/MetricCard';
import { NotAvailable, ProjectStatusBadge } from '../components/common/LoadStates';
import { formatDate, formatMoney, STATUS_LABEL } from '../services';
import type { ProjectStatus } from '../types';
import { CreditCard, Download, CheckCircle2, Clock, FileText } from 'lucide-react';

export const CentralPaymentsPage: React.FC = () => {
  const { recentProjects } = useApp();
  const { navigate } = useNavigation();
  const [selectedStatus, setSelectedStatus] = useState<'all' | ProjectStatus>('all');
  const [selectedProject, setSelectedProject] = useState<string>('all');

  const quoted = useMemo(() => recentProjects.filter(p => p.quote), [recentProjects]);
  const awaitingAmount = quoted
    .filter(p => p.status === 'AWAITING_PAYMENT')
    .reduce((sum, p) => sum + (p.quote?.price.amountMinor ?? 0), 0);
  const awaitingCount = quoted.filter(p => p.status === 'AWAITING_PAYMENT').length;
  const statuses = Array.from(new Set(quoted.map(p => p.status)));

  const filteredQuotes = quoted.filter(p => {
    if (selectedStatus !== 'all' && p.status !== selectedStatus) return false;
    if (selectedProject !== 'all' && p.id !== selectedProject) return false;
    return true;
  });

  return (
    <div>
      <div className="mb-5">
        <div className="h-[46px] flex items-center">
          <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-none">
            Payments
          </h1>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 font-normal leading-relaxed mt-1">
          Quotes, receipts and invoices. All amounts are in Indian rupees.
        </p>
      </div>

      {/* Top Financial Summary Metrics */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-8)'
        }}
      >
        <MetricCard
          label="Quotes Received"
          value={quoted.length}
          subtext={quoted.length === 1 ? '1 request quoted' : `${quoted.length} requests quoted`}
          icon={<FileText size={16} />}
        />
        <MetricCard
          label="Awaiting Payment"
          value={formatMoney(awaitingAmount)}
          subtext={awaitingCount === 1 ? '1 quote ready to pay' : `${awaitingCount} quotes ready to pay`}
          icon={<Clock size={16} color="#B45309" />}
        />
        <MetricCard
          label="Paid"
          value="-"
          subtext="Online payments are coming soon"
          icon={<CheckCircle2 size={16} color="#059669" />}
        />
      </div>

      {/* Filters Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: 'var(--space-4)'
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <select
            className="form-select"
            style={{ width: 'auto', padding: '7px 12px', fontSize: '13px' }}
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value as 'all' | ProjectStatus)}
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            {statuses.map(s => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </select>

          <select
            className="form-select"
            style={{ width: 'auto', padding: '7px 12px', fontSize: '13px' }}
            value={selectedProject}
            onChange={e => setSelectedProject(e.target.value)}
            aria-label="Filter by request"
          >
            <option value="all">All Requests</option>
            {quoted.map(p => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled
          title="Statements are coming soon"
          style={{ opacity: 0.6, cursor: 'not-allowed' }}
        >
          <Download size={14} />
          <span>Export Statement</span>
        </button>
      </div>

      {/* Quotes Table */}
      <div className="table-container shadow-[0_4px_20px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.03)] border border-slate-200/90 dark:border-white/10 mb-6">
        <table className="data-table">
          <thead>
            <tr>
              <th>Request</th>
              <th>Quote</th>
              <th>Valid Until</th>
              <th>Status</th>
              <th>Invoice</th>
              <th style={{ textAlign: 'right' }}>Receipt</th>
            </tr>
          </thead>
          <tbody>
            {filteredQuotes.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--text-muted)', fontSize: '13px' }}>
                  {quoted.length === 0
                    ? 'No quotes yet. Quotes for your requests show here.'
                    : 'No quotes match these filters.'}
                </td>
              </tr>
            ) : (
              filteredQuotes.map(p => (
                <tr
                  key={p.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/work/${encodeURIComponent(p.id)}/payments`)}
                >
                  <td>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.title}</span>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)' }}>
                      {p.projectCode}
                    </div>
                  </td>
                  <td>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {formatMoney(p.quote?.price.amountMinor ?? 0)}
                    </span>
                  </td>
                  <td>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {p.quote?.expiresAt ? formatDate(p.quote.expiresAt) : '-'}
                    </span>
                  </td>
                  <td>
                    <ProjectStatusBadge status={p.status} size="sm" />
                  </td>
                  <td>
                    <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>Not issued yet</span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>Awaiting</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <NotAvailable
        icon={CreditCard}
        title="Online payments are coming soon"
        description="Paying a quote, receipts and GST invoices will appear here. Until then, your Coordinator will tell you how to pay."
      />
    </div>
  );
};
