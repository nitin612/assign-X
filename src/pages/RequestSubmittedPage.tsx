/* Confirmation after sending a request. Loads the request by id from GET /work/requests/:id. */
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigation } from '../context/NavigationContext';
import { useApp } from '../context/AppContext';
import { categoryLabel, errorMessage, formatDate, workService } from '../services';
import type { Project, ProjectStatus } from '../types';
import { ArrowRight, CheckCircle2, FileSearch, MessageSquare, PlayCircle, ReceiptText, ShieldCheck } from 'lucide-react';
import { ErrorBlock, Loading, ProjectStatusBadge } from '../components/common/LoadStates';

const NEXT_STEPS = [
  { num: 1, title: 'We review your request', desc: 'A Coordinator reads your brief and may ask questions in the project chat.', icon: FileSearch },
  { num: 2, title: 'You get a fixed quote', desc: 'One price in rupees, with a delivery date. It does not change unless you ask for more.', icon: ReceiptText },
  { num: 3, title: 'You accept and pay', desc: 'Work starts once the quote is paid.', icon: PlayCircle },
];

/* Index of the step happening now. Steps before it are done. */
const currentStep = (status: ProjectStatus): number => {
  if (status === 'DRAFT' || status === 'UNDER_REVIEW' || status === 'AWAITING_QUOTE') return 0;
  if (status === 'AWAITING_PAYMENT') return 2;
  return NEXT_STEPS.length;
};

const labelStyle: React.CSSProperties = { color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' };

export const RequestSubmittedPage: React.FC = () => {
  const { currentRoute, navigate } = useNavigation();
  const { rememberProject } = useApp();
  const requestId = currentRoute.params.requestId;

  // The last load result, keyed by id so a stale result never shows for another request.
  const [result, setResult] = useState<{ id: string; project?: Project; error?: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!requestId) return;
    let cancelled = false;
    workService.getWorkRequest(requestId).then(
      (p) => {
        if (cancelled) return;
        setResult({ id: requestId, project: p });
        rememberProject(p);
      },
      (err: unknown) => {
        if (!cancelled) setResult({ id: requestId, error: errorMessage(err, 'Could not load your request.') });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [requestId, rememberProject, reloadKey]);

  const current = result && result.id === requestId ? result : null;
  const project = current?.project ?? null;
  const error = !requestId ? 'This link is missing the request id.' : current?.error ?? null;

  const retry = useCallback(() => {
    setResult(null);
    setReloadKey((k) => k + 1);
  }, []);

  if (error) {
    return (
      <div style={{ maxWidth: '680px', margin: '0 auto', padding: 'var(--space-10) 0' }}>
        <ErrorBlock message={error} onRetry={requestId ? retry : undefined} />
      </div>
    );
  }
  if (!project) return <Loading label="Loading your request..." variant="page" />;

  const active = currentStep(project.status);

  return (
    <div style={{ maxWidth: '680px', margin: '0 auto', padding: 'var(--space-6) 0 var(--space-12)' }}>
      {/* Subtle reassurance icon */}
      <div
        style={{
          width: '56px',
          height: '56px',
          borderRadius: '9999px',
          backgroundColor: 'var(--status-success-bg)',
          color: 'var(--status-success-text)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 'var(--space-4)',
          border: '1px solid var(--status-success-border)'
        }}
      >
        <CheckCircle2 size={28} />
      </div>

      <h1 style={{ fontSize: '28px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
        Your request is with us.
      </h1>

      <p style={{ fontSize: '15px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 'var(--space-6)' }}>
        A Coordinator will review it and send you a quote. We will let you know as soon as it is ready.
      </p>

      {/* Summary Card */}
      <div
        className="card"
        style={{
          padding: 'var(--space-5)',
          marginBottom: 'var(--space-8)',
          backgroundColor: 'var(--bg-surface)'
        }}
      >
        <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '14px' }}>
          {project.title}
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: '14px',
            fontSize: '13px'
          }}
        >
          <div>
            <span style={labelStyle}>Request ID</span>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
              {project.projectCode}
            </div>
          </div>

          <div>
            <span style={labelStyle}>Submitted Date</span>
            <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
              {formatDate(project.createdAt)}
            </div>
          </div>

          <div>
            <span style={labelStyle}>Current Status</span>
            <div style={{ marginTop: '2px' }}>
              <ProjectStatusBadge status={project.status} size="sm" />
            </div>
          </div>

          <div>
            <span style={labelStyle}>Category</span>
            <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
              {categoryLabel(project.category)}
            </div>
          </div>
        </div>
      </div>

      {/* What Happens Next Section */}
      <div style={{ marginBottom: 'var(--space-8)' }}>
        <h2 style={{ fontSize: '17px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-4)' }}>
          What happens next
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {NEXT_STEPS.map((s, i) => {
            const Icon = s.icon;
            const isReached = i <= active;
            const isCurrent = i === active;

            return (
              <div
                key={s.num}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 'var(--space-4)',
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-lg)',
                  backgroundColor: isReached ? 'var(--bg-surface)' : 'var(--bg-canvas)',
                  border: `1px solid ${isReached ? 'var(--border-default)' : 'var(--border-subtle)'}`
                }}
              >
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '9999px',
                    backgroundColor: isReached ? 'var(--brand-subtle)' : 'var(--bg-subtle)',
                    color: isReached ? 'var(--brand-primary)' : 'var(--text-tertiary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 600,
                    fontSize: '13px',
                    flexShrink: 0
                  }}
                >
                  {i < active ? <CheckCircle2 size={16} /> : <Icon size={16} />}
                </div>

                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {s.num}. {s.title}
                    </span>
                    {isCurrent && (
                      <span style={{ fontSize: '11px', color: '#059669', backgroundColor: '#ECFDF5', padding: '1px 6px', borderRadius: '4px' }}>
                        In Progress
                      </span>
                    )}
                  </div>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    {s.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Fixed price reassurance */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '12px 16px',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: 'var(--bg-subtle)',
          border: '1px solid var(--border-default)',
          marginBottom: 'var(--space-8)',
          fontSize: '13px',
          color: 'var(--text-secondary)'
        }}
      >
        <ShieldCheck size={18} color="#2563EB" style={{ flexShrink: 0 }} />
        <div>
          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Managed by AssignX: </span>
          Your Coordinator handles the experts, checks the work and keeps you updated in one place.
        </div>
      </div>

      {/* Bottom Navigation Buttons */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
        <button
          className="btn btn-primary btn-lg"
          onClick={() => navigate(`/work/${encodeURIComponent(project.id)}`)}
        >
          <span>Open Request</span>
          <ArrowRight size={16} />
        </button>

        <button
          className="btn btn-secondary btn-lg"
          onClick={() => navigate(`/work/${encodeURIComponent(project.id)}/messages`)}
        >
          <MessageSquare size={16} />
          <span>Message your Coordinator</span>
        </button>
      </div>
    </div>
  );
};
