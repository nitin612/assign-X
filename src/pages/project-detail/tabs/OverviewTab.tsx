import React from 'react';
import type { Project, ProjectStatus } from '../../../types';
import { STATUS_LABEL, categoryLabel, describeTimeline, formatDate, formatMoney } from '../../../services';
import { budgetText } from '../../../lib/budget';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileCheck,
  Layers,
  Link2,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  UserRound
} from 'lucide-react';

interface OverviewTabProps {
  project: Project;
  onSelectTab: (tab: string) => void;
}

/* The four stages every request goes through. Which one is active comes from the real status. */
const STAGES = ['Review and quote', 'Payment', 'Work', 'Delivery'] as const;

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
  CANCELLED: -1,
};

const STAGE_COPY: Record<ProjectStatus, string> = {
  DRAFT: 'This request has not been sent yet.',
  UNDER_REVIEW: 'Your Coordinator is reading your brief. You will get one fixed price here and by email.',
  AWAITING_QUOTE: 'Your Coordinator is reading your brief. You will get one fixed price here and by email.',
  AWAITING_PAYMENT: 'Your quote is ready. Work starts once it is paid. Your Coordinator will tell you how to pay.',
  IN_PROGRESS: 'Work has started. Your Coordinator shares updates in the project chat.',
  IN_REVIEW: 'Your Coordinator is checking the work before it is delivered to you.',
  REVISION_REQUESTED: 'Your changes have been passed on. Your Coordinator will share the updated work.',
  DELIVERED: 'The work has been delivered. Let your Coordinator know if anything needs changing.',
  COMPLETED: 'This request is complete.',
  CANCELLED: 'This request was cancelled. Message your Coordinator if you have questions.',
};

const rowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: '12px',
  paddingBottom: '8px',
  borderBottom: '1px solid var(--border-subtle)'
};

export const OverviewTab: React.FC<OverviewTabProps> = ({ project, onSelectTab }) => {
  const q = project.quote;
  const stageIndex = STAGE_INDEX[project.status];
  const hasExtras = project.referenceLinks.length > 0 || !!project.preferredTech || !!project.additionalNotes;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)] gap-6 items-start">
      {/* Left Column: Current stage, brief, activity */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)', minWidth: 0 }}>
        {/* Current Stage Card */}
        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-4)', gap: '12px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Current Stage
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/80">
                  ● {STATUS_LABEL[project.status]}
                </span>
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
                {stageIndex >= 0 && stageIndex < STAGES.length ? STAGES[stageIndex] : STATUS_LABEL[project.status]}
              </h3>
            </div>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => onSelectTab('progress')}
              style={{ color: 'var(--text-secondary)', gap: '4px', paddingRight: 0 }}
            >
              <span>Progress</span>
              <ArrowRight size={13} />
            </button>
          </div>

          {/* What happens now */}
          <div className="bg-slate-50 dark:bg-zinc-900/90 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 mb-3.5 shadow-2xs">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Sparkles size={14} color="var(--brand-primary)" />
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  What happens now
                </span>
              </div>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Calendar size={12} /> Target: {describeTimeline(project)}
              </span>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '0 0 12px 0', lineHeight: 1.45 }}>
              {STAGE_COPY[project.status]}
            </p>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '12px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
              <span style={{ color: 'var(--text-muted)' }}>
                Quoted price:{' '}
                <strong style={{ color: 'var(--text-primary)' }}>{q ? formatMoney(q.price.amountMinor) : 'Waiting for quote'}</strong>
              </span>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                Sent {formatDate(project.createdAt)}
              </span>
            </div>
          </div>

          {/* Stage tracker */}
          {stageIndex >= 0 && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px', marginTop: '12px' }}>
                <span style={{ color: 'var(--text-secondary)' }}>
                  Stages: <strong>{Math.min(stageIndex, STAGES.length)} of {STAGES.length} done</strong>
                </span>
              </div>

              <div style={{ display: 'flex', gap: '5px', height: '5px', borderRadius: '4px', overflow: 'hidden', margin: '8px 0 12px' }}>
                {STAGES.map((name, idx) => (
                  <div
                    key={name}
                    style={{
                      flex: 1,
                      backgroundColor: idx < stageIndex ? '#10B981' : idx === stageIndex ? 'var(--brand-primary)' : 'var(--border-default)',
                      borderRadius: '2px'
                    }}
                    title={name}
                  />
                ))}
              </div>

              <div className="milestone-stepper">
                {STAGES.map((name, idx) => {
                  const isDone = idx < stageIndex;
                  const isActive = idx === stageIndex;
                  return (
                    <div
                      key={name}
                      className={`milestone-step-item ${isDone ? 'completed' : isActive ? 'active' : 'upcoming'}`}
                      title={name}
                      style={{ minWidth: 0 }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                        <span style={{ fontWeight: 800, fontSize: '10.5px' }}>Step {idx + 1}</span>
                        <span
                          className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded ${
                            isDone
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                              : isActive
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60'
                              : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700'
                          }`}
                        >
                          {isDone ? 'Done' : isActive ? '● Now' : 'Next'}
                        </span>
                      </div>
                      <div
                        style={{
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          width: '100%',
                          fontSize: '12px'
                        }}
                      >
                        {name}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Work Scope & Objectives Card */}
        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: 'var(--space-2)' }}>
            <Layers size={16} color="var(--color-blue)" />
            <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Work Scope & Objectives
            </h3>
          </div>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 'var(--space-4)', whiteSpace: 'pre-line' }}>
            {project.outcomeDescription || 'No outcome was written for this request.'}
          </p>

          {project.detailedDescription && (
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 'var(--space-4)', whiteSpace: 'pre-line' }}>
              {project.detailedDescription}
            </p>
          )}

          {project.requiredFeatures.length > 0 && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {project.requiredFeatures.map((f) => (
                <span key={f} className="scope-tag-pill">✦ {f}</span>
              ))}
            </div>
          )}
        </div>

        {/* References, tools and notes */}
        {hasExtras && (
          <div className="card" style={{ padding: 'var(--space-5)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: 'var(--space-4)' }}>
              <Link2 size={16} color="var(--color-blue)" />
              <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                References & Notes
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' }}>
              {project.referenceLinks.length > 0 && (
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>Examples</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {project.referenceLinks.map((l) =>
                      /^https?:\/\//i.test(l) ? (
                        <a
                          key={l}
                          href={l}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="inline-flex items-center gap-1 break-all hover:underline"
                          style={{ color: 'var(--brand-primary)' }}
                        >
                          {l} <ExternalLink size={11} className="shrink-0" />
                        </a>
                      ) : (
                        <span key={l} style={{ color: 'var(--text-secondary)' }}>{l}</span>
                      )
                    )}
                  </div>
                </div>
              )}
              {project.preferredTech && (
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '2px' }}>Preferred tools</div>
                  <div style={{ color: 'var(--text-secondary)' }}>{project.preferredTech}</div>
                </div>
              )}
              {project.additionalNotes && (
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '2px' }}>Notes</div>
                  <div style={{ color: 'var(--text-secondary)', whiteSpace: 'pre-line', lineHeight: 1.5 }}>{project.additionalNotes}</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Latest Activity */}
        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Latest Activity
            </h3>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => onSelectTab('activity')}
              style={{ color: 'var(--text-secondary)', paddingRight: 0 }}
            >
              Full Log
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', fontSize: '13px' }}>
            <div className="w-7 h-7 rounded-full bg-orange-50 dark:bg-orange-950/60 border border-orange-200 dark:border-orange-900/60 flex items-center justify-center shrink-0 mt-0.5">
              <FileCheck size={14} className="text-[#EE6B50] dark:text-orange-400" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>Request sent</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '12.5px', marginTop: '1px', lineHeight: 1.4 }}>
                You sent this request to AssignX. Further updates are shared in the project chat.
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: '11px', marginTop: '3px' }}>
                You • {formatDate(project.createdAt)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Coordinator, Quote and specifications */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        {/* Coordinator Card */}
        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
            <div
              aria-hidden="true"
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '9999px',
                border: '2px solid var(--bg-surface)',
                boxShadow: 'var(--shadow-subtle)',
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <UserRound size={24} />
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Your Coordinator
                </h3>
                <span className="text-[11px] text-[#EE6B50] dark:text-orange-300 bg-orange-50 dark:bg-orange-950/60 border border-orange-200/80 dark:border-orange-900/60 px-1.5 py-0.5 rounded font-medium inline-flex items-center gap-1">
                  <CheckCircle2 size={11} /> AssignX
                </span>
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                {categoryLabel(project.category)}
              </p>
            </div>
          </div>

          <div
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '10px 12px',
              marginBottom: 'var(--space-4)',
              fontSize: '12px',
              color: 'var(--text-secondary)',
              lineHeight: 1.4
            }}
          >
            <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>Point of contact: </span>
            Reviews your brief, sends your quote and checks the work before it reaches you.
          </div>

          <button
            className="btn btn-secondary"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={() => onSelectTab('messages')}
          >
            <MessageSquare size={15} /> Message your Coordinator
          </button>

          <div
            style={{
              marginTop: '10px',
              fontSize: '11px',
              textAlign: 'center',
              color: 'var(--text-tertiary)'
            }}
          >
            Your main point of contact for this request.
          </div>
        </div>

        {/* Quote & Specifications Card */}
        <div className="card" style={{ padding: 'var(--space-5)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-4)', gap: '8px' }}>
            <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Quote & Details
            </h4>
            {q ? (
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 px-2 py-0.5 rounded-full">
                Fixed Quote
              </span>
            ) : (
              <span className="text-[11px] font-bold text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 px-2 py-0.5 rounded-full">
                Waiting for quote
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '11px', fontSize: '13px' }}>
            <div style={rowStyle}>
              <span style={{ color: 'var(--text-muted)' }}>Category</span>
              <span style={{ fontWeight: 600, color: 'var(--text-primary)', textAlign: 'right' }}>{categoryLabel(project.category)}</span>
            </div>

            <div style={rowStyle}>
              <span style={{ color: 'var(--text-muted)' }}>Request</span>
              <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{project.projectCode}</span>
            </div>

            <div style={rowStyle}>
              <span style={{ color: 'var(--text-muted)' }}>Sent On</span>
              <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formatDate(project.createdAt)}</span>
            </div>

            <div style={rowStyle}>
              <span style={{ color: 'var(--text-muted)' }}>Target Delivery</span>
              <span style={{ fontWeight: 600, color: 'var(--text-primary)', textAlign: 'right' }}>{describeTimeline(project)}</span>
            </div>

            <div style={rowStyle}>
              <span style={{ color: 'var(--text-muted)' }}>Your Budget</span>
              <span style={{ fontWeight: 600, color: 'var(--text-primary)', textAlign: 'right' }}>{budgetText(project.budget)}</span>
            </div>

            {q?.expiresAt && (
              <div style={rowStyle}>
                <span style={{ color: 'var(--text-muted)' }}>Quote Valid Until</span>
                <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formatDate(q.expiresAt)}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
              <span style={{ color: 'var(--text-muted)' }}>Quoted Price</span>
              {q ? (
                <span style={{ fontWeight: 700, color: '#EE6B50', fontFamily: 'var(--font-heading)' }}>
                  {formatMoney(q.price.amountMinor)}
                </span>
              ) : (
                <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Waiting for quote</span>
              )}
            </div>
          </div>

          {q?.note && (
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 'var(--space-4)', whiteSpace: 'pre-line' }}>
              {q.note}
            </p>
          )}

          <div className="mt-4 p-3 rounded-xl bg-orange-50/80 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-900/60 text-[11.5px] text-orange-900 dark:text-orange-200 flex items-start gap-2 leading-snug">
            <ShieldCheck size={16} className="text-[#EE6B50] dark:text-orange-400 shrink-0 mt-0.5" />
            {project.status === 'AWAITING_PAYMENT' ? (
              <span>
                <strong>Paying:</strong> Online payment is not available yet. Your Coordinator will tell you how to pay.
              </span>
            ) : q ? (
              <span>
                <strong>One fixed price:</strong> Your quote does not change unless you ask for more work.
              </span>
            ) : (
              <span>
                <strong>One fixed price:</strong> Your Coordinator will send a single quote in rupees, here and by email.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
