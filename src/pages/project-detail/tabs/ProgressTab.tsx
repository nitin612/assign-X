import React, { useState } from 'react';
import type { Project, ProjectStatus } from '../../../types';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { Check, ChevronDown, ChevronRight, Clock } from 'lucide-react';

interface ProgressTabProps {
  project: Project;
}

/* The stages every request goes through. Which one is active comes from the real status. */
const STAGES = [
  { id: 'review', name: 'Review and quote', desc: 'Your Coordinator reads your brief, may ask questions in the project chat, and sends one fixed price.' },
  { id: 'payment', name: 'Payment', desc: 'You accept the quote and pay. Work starts once the payment is in.' },
  { id: 'work', name: 'Work', desc: 'Experts work on your request. Your Coordinator checks the work before it reaches you.' },
  { id: 'delivery', name: 'Delivery', desc: 'The finished work is delivered to you. You can ask for changes if something is not right.' }
] as const;

const STAGE_INDEX: Record<ProjectStatus, number> = {
  DRAFT: -1,
  UNDER_REVIEW: 0,
  AWAITING_QUOTE: 0,
  AWAITING_PAYMENT: 1,
  IN_PROGRESS: 2,
  IN_REVIEW: 2,
  REVISION_REQUESTED: 2,
  DELIVERED: 3,
  COMPLETED: 4,
  CANCELLED: -1
};

export const ProgressTab: React.FC<ProgressTabProps> = ({ project }) => {
  const stageIndex = STAGE_INDEX[project.status];
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    stageIndex >= 0 && stageIndex < STAGES.length ? { [STAGES[stageIndex].id]: true } : {}
  );

  const toggle = (id: string) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div style={{ maxWidth: '840px', margin: '0 auto' }}>
      <div style={{ marginBottom: 'var(--space-6)' }}>
        <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
          Project Stages
        </h3>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          Where your request is now. Expand a stage to see what happens in it.
        </p>
      </div>

      {project.status === 'CANCELLED' && (
        <div
          className="card"
          style={{ padding: 'var(--space-4) var(--space-5)', marginBottom: 'var(--space-4)', fontSize: '13px', color: 'var(--text-secondary)' }}
        >
          This request was cancelled. Message your Coordinator if you have questions.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {STAGES.map((stage, index) => {
          const isExpanded = !!expanded[stage.id];
          const isCompleted = index < stageIndex;
          const isInProgress = index === stageIndex;
          const label = isCompleted ? 'Completed' : isInProgress ? 'In Progress' : 'Not started';

          return (
            <div
              key={stage.id}
              className="card"
              style={{
                padding: 'var(--space-4) var(--space-5)',
                border: isInProgress ? '1.5px solid var(--brand-primary)' : '1px solid var(--border-default)',
                boxShadow: isInProgress ? '0 0 0 2px var(--brand-glow)' : 'var(--shadow-subtle)'
              }}
            >
              {/* Stage Header */}
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  userSelect: 'none'
                }}
                onClick={() => toggle(stage.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggle(stage.id);
                  }
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '9999px',
                      backgroundColor: isCompleted ? '#ECFDF5' : isInProgress ? 'var(--brand-subtle)' : 'var(--bg-subtle)',
                      color: isCompleted ? '#059669' : isInProgress ? 'var(--brand-primary)' : 'var(--text-tertiary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 600,
                      fontSize: '13px',
                      flexShrink: 0
                    }}
                  >
                    {isCompleted ? <Check size={16} strokeWidth={2.5} /> : index + 1}
                  </div>

                  <div>
                    <h4 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {stage.name}
                    </h4>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      Stage {index + 1} of {STAGES.length}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
                  <StatusBadge status={label} variant={isCompleted ? 'success' : isInProgress ? 'info' : 'neutral'} size="sm" />
                  <span className="btn btn-ghost btn-sm" style={{ padding: '4px' }} aria-hidden="true">
                    {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </span>
                </div>
              </div>

              {/* Stage details */}
              {isExpanded && (
                <div
                  style={{
                    marginTop: 'var(--space-4)',
                    paddingTop: 'var(--space-3)',
                    borderTop: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '8px 12px',
                      backgroundColor: 'var(--bg-canvas)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '13px',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5
                    }}
                  >
                    <div
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '9999px',
                        flexShrink: 0,
                        backgroundColor: isCompleted ? '#10B981' : isInProgress ? '#2563EB' : '#CBD5E1'
                      }}
                    />
                    <span>{stage.desc}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '12px 16px',
          marginTop: 'var(--space-5)',
          backgroundColor: 'var(--bg-subtle)',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-default)',
          fontSize: '12px',
          color: 'var(--text-secondary)'
        }}
      >
        <Clock size={18} color="#2563EB" style={{ flexShrink: 0 }} />
        <span>Detailed progress updates are coming soon. For now, your Coordinator shares progress in the project chat.</span>
      </div>
    </div>
  );
};
