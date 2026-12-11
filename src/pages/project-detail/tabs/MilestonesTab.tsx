/* Milestones: paying in stages. The backend has no milestone API for clients yet (BACKEND-GAPS 3.15),
   so this shows the real quote as one stage and explains what comes next. No made-up stages or amounts. */
import React from 'react';
import type { Project } from '../../../types';
import { formatMoney } from '../../../services';
import { CheckCircle2, CreditCard, FileCheck, Layers, MessageSquare } from 'lucide-react';

interface MilestonesTabProps {
  project: Project;
  onSelectTab: (tab: string) => void;
}

const HOW_IT_WILL_WORK = [
  { icon: Layers, title: 'Your quote split into stages', desc: 'Your Coordinator breaks the work into clear stages, each with its own price and date.' },
  { icon: FileCheck, title: 'Review each stage', desc: 'You check the work for a stage and approve it, or ask for changes.' },
  { icon: CreditCard, title: 'Pay stage by stage', desc: 'You pay for each stage once you are happy with it.' },
];

const PAID_STATUSES: Project['status'][] = ['IN_PROGRESS', 'IN_REVIEW', 'DELIVERED', 'REVISION_REQUESTED', 'COMPLETED'];

export const MilestonesTab: React.FC<MilestonesTabProps> = ({ project, onSelectTab }) => {
  const q = project.quote;
  const delivered = project.status === 'DELIVERED' || project.status === 'COMPLETED';

  return (
    <div style={{ maxWidth: '840px', margin: '0 auto' }}>
      <div style={{ marginBottom: 'var(--space-6)' }}>
        <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
          Project Milestones & Payment Stages
        </h3>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          Today every request has one fixed quote. Paying in stages is coming soon.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {/* The one real stage: the whole quote */}
        <div className="card" style={{ padding: 'var(--space-5)', border: '1px solid var(--border-default)', boxShadow: 'var(--shadow-subtle)' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              marginBottom: 'var(--space-3)',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '3px' }}>
                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Milestone 1</span>
                <span style={{ color: 'var(--border-strong)' }}>•</span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Full scope</span>
              </div>
              <h4 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>{project.title}</h4>
            </div>

            <span style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-primary)' }}>
              {q ? formatMoney(q.price.amountMinor) : 'Waiting for quote'}
            </span>
          </div>

          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 'var(--space-4)' }}>
            {q
              ? 'The whole request is one stage at one fixed price.'
              : 'Your Coordinator is preparing one fixed quote for the whole request.'}
          </p>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--space-3)',
              paddingTop: 'var(--space-3)',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-muted)' }}>
              <FileCheck size={14} color="var(--brand-primary)" />
              <span>{delivered ? 'Work delivered' : 'No delivery yet'}</span>
              <button
                className="btn btn-ghost btn-sm"
                style={{ fontSize: '11px', padding: '2px 6px', color: 'var(--brand-primary)' }}
                onClick={() => onSelectTab('deliverables')}
              >
                View in Deliverables Tab
              </button>
            </div>

            {PAID_STATUSES.includes(project.status) ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#059669', fontWeight: 500 }}>
                <CheckCircle2 size={14} /> {project.status === 'COMPLETED' ? 'Completed' : 'Work under way'}
              </span>
            ) : (
              <button className="btn btn-secondary btn-sm" onClick={() => onSelectTab(q ? 'payments' : 'messages')}>
                {q ? <CreditCard size={13} /> : <MessageSquare size={13} />}
                <span>{q ? 'View Quote' : 'Message your Coordinator'}</span>
              </button>
            )}
          </div>
        </div>

        {/* What paying in stages will look like */}
        <div className="card" style={{ padding: 'var(--space-5)', backgroundColor: 'var(--bg-surface-2)', border: '1px dashed var(--border-strong)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: 'var(--space-4)' }}>
            <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>Paying in stages</h4>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 600,
                color: '#B45309',
                backgroundColor: '#FFFBEB',
                border: '1px solid #FDE68A',
                padding: '1px 8px',
                borderRadius: '9999px',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Coming soon
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-4)' }}>
            {HOW_IT_WILL_WORK.map((s, i) => (
              <div key={s.title} style={{ display: 'flex', gap: '10px' }}>
                <span
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--brand-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <s.icon size={14} />
                </span>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {i + 1}. {s.title}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{s.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
