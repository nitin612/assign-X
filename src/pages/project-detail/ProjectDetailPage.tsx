/* One request. Read from GET /work/requests/:id until the projects API (PRJ-003) exists. */
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigation } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import {
  STATUS_LABEL,
  STATUS_TONE,
  categoryLabel,
  describeTimeline,
  errorMessage,
  formatDate,
  formatMoney,
  workService,
} from '../../services';
import type { StatusTone } from '../../services';
import type { Project } from '../../types';
import { ErrorBlock, Loading } from '../../components/common/LoadStates';
import { ActivityTab, DeliverablesTab, FilesTab, MessagesTab, MilestonesTab, OverviewTab, PaymentsTab, ProgressTab } from './tabs';
import { PayQuoteModal } from '../../components/modals/PayQuoteModal';
import { ArrowLeft, Calendar, CheckCircle2, CreditCard, MessageSquare, PencilLine, ReceiptText, Send, ShieldCheck, UserRound } from 'lucide-react';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'progress', label: 'Progress' },
  { id: 'milestones', label: 'Milestones' },
  { id: 'deliverables', label: 'Deliverables' },
  { id: 'messages', label: 'Messages' },
  { id: 'files', label: 'Files' },
  { id: 'payments', label: 'Payments' },
  { id: 'activity', label: 'Activity' },
] as const;

type TabId = (typeof TABS)[number]['id'];

/* Same pill shape as the original header, coloured by the status tone. */
const TONE_PILL: Record<StatusTone, { bg: string; text: string; border: string; dot: string }> = {
  success: { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0', dot: '#10B981' },
  info: { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE', dot: '#3B82F6' },
  warning: { bg: '#FFFBEB', text: '#B45309', border: '#FDE68A', dot: '#F59E0B' },
  danger: { bg: '#FEF2F2', text: '#B91C1C', border: '#FECACA', dot: '#EF4444' },
  neutral: { bg: '#F8FAFC', text: '#475569', border: '#E2E8F0', dot: '#94A3B8' },
};

export const ProjectDetailPage: React.FC = () => {
  const { currentRoute, navigate } = useNavigation();
  const { rememberProject } = useApp();
  const projectId = currentRoute.params.projectId;
  const requested = currentRoute.params.tab as TabId | undefined;
  const activeTab: TabId = TABS.some((t) => t.id === requested) ? (requested as TabId) : 'overview';

  // The last load result, keyed by id so a stale result never shows for another request.
  const [result, setResult] = useState<{ id: string; project?: Project; error?: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [payOpen, setPayOpen] = useState(false);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    workService.getWorkRequest(projectId).then(
      (p) => {
        if (cancelled) return;
        setResult({ id: projectId, project: p });
        rememberProject(p);
      },
      (err: unknown) => {
        if (!cancelled) setResult({ id: projectId, error: errorMessage(err, 'Could not load this request.') });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [projectId, rememberProject, reloadKey]);

  const current = result && result.id === projectId ? result : null;
  const project = current?.project ?? null;
  const error = !projectId ? 'This link is missing the request id.' : current?.error ?? null;

  const retry = useCallback(() => {
    setResult(null);
    setReloadKey((k) => k + 1);
  }, []);

  const goTab = (id: string) => project && navigate(`/work/${encodeURIComponent(project.id)}${id === 'overview' ? '' : `/${id}`}`);

  const back = (
    <div style={{ marginBottom: 'var(--space-3)' }}>
      <button
        className="btn btn-ghost btn-sm"
        onClick={() => navigate('/work')}
        style={{ color: 'var(--text-secondary)', paddingLeft: 0, gap: '6px' }}
      >
        <ArrowLeft size={14} />
        <span>My Work</span>
      </button>
    </div>
  );

  if (error)
    return (
      <div>
        {back}
        <ErrorBlock message={error} onRetry={projectId ? retry : undefined} />
      </div>
    );
  if (!project) return <Loading label="Loading request..." />;

  const isDraft = project.status === 'DRAFT';
  const tone = TONE_PILL[STATUS_TONE[project.status]];

  // Concise header buttons for the current state of the request.
  const getContextualAction = () => {
    if (isDraft) {
      return (
        <button className="btn btn-primary btn-sm" onClick={() => navigate(`/create?draft=${encodeURIComponent(project.id)}`)}>
          <PencilLine size={14} />
          <span>Continue editing</span>
        </button>
      );
    }

    if (project.status === 'AWAITING_PAYMENT' && project.quote) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button className="btn btn-primary btn-sm" onClick={() => setPayOpen(true)}>
            <CreditCard size={15} />
            <span>Pay Quote</span>
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => goTab('payments')}>
            <ReceiptText size={14} />
            <span>View Quote</span>
          </button>
        </div>
      );
    }

    if (project.status === 'DELIVERED' || project.status === 'IN_REVIEW') {
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button className="btn btn-primary btn-sm" onClick={() => goTab('deliverables')}>
            <CheckCircle2 size={15} />
            <span>Review Delivery</span>
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => goTab('messages')}>
            <MessageSquare size={14} />
            <span>Message</span>
          </button>
        </div>
      );
    }

    return (
      <button className="btn btn-secondary btn-sm" onClick={() => goTab('messages')}>
        <MessageSquare size={14} />
        <span>Message your Coordinator</span>
      </button>
    );
  };

  return (
    <div>
      {back}

      {/* Project Master Header */}
      <div className="workspace-header-card">
        <div className="workspace-header-top">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  backgroundColor: 'var(--bg-subtle)',
                  padding: '3px 10px',
                  borderRadius: '9999px',
                  border: '1px solid var(--border-default)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em'
                }}
              >
                {categoryLabel(project.category)}
              </span>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                #{project.projectCode}
              </span>
              <span
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  padding: '2px 10px',
                  borderRadius: '9999px',
                  backgroundColor: tone.bg,
                  color: tone.text,
                  border: `1px solid ${tone.border}`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: tone.dot }} />
                {STATUS_LABEL[project.status]}
              </span>
            </div>

            <h1 className="workspace-header-title">
              {project.title}
            </h1>
          </div>

          <div>
            {getContextualAction()}
          </div>
        </div>

        {/* Quick Stats Bar */}
        <div className="workspace-stats-grid">
          {/* Pod 1: Sent or saved date */}
          <div className="workspace-stat-pod">
            <span className="workspace-stat-label">
              <Send size={12} color="var(--brand-primary)" /> {isDraft ? 'Last Saved' : 'Sent On'}
            </span>
            <div className="workspace-stat-value">
              {formatDate(isDraft ? project.updatedAt : project.createdAt)}
            </div>
          </div>

          {/* Pod 2: Target Deadline */}
          <div className="workspace-stat-pod">
            <span className="workspace-stat-label">
              <Calendar size={12} /> Target Deadline
            </span>
            <div className="workspace-stat-value">
              {describeTimeline(project)}
            </div>
          </div>

          {/* Pod 3: Quote */}
          <div className="workspace-stat-pod">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="workspace-stat-label">
                <ReceiptText size={12} /> Quote
              </span>
              {project.quote && (
                <span style={{ fontSize: '10px', fontWeight: 600, color: '#047857', backgroundColor: '#ECFDF5', padding: '1px 6px', borderRadius: '4px', border: '1px solid #A7F3D0' }}>
                  Fixed price
                </span>
              )}
            </div>
            <div className="workspace-stat-value" style={project.quote ? { fontFamily: 'var(--font-heading)' } : undefined}>
              {project.quote ? formatMoney(project.quote.price.amountMinor) : isDraft ? 'Not sent yet' : 'Waiting for quote'}
            </div>
          </div>

          {/* Pod 4: Coordinator */}
          <div className="workspace-stat-pod">
            <span className="workspace-stat-label">
              <ShieldCheck size={12} color="var(--brand-primary)" /> Coordinator
            </span>
            <div className="workspace-stat-value" style={{ gap: '8px' }}>
              <span
                aria-hidden="true"
                style={{
                  width: '22px',
                  height: '22px',
                  borderRadius: '9999px',
                  border: '1px solid var(--border-default)',
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                <UserRound size={12} />
              </span>
              <span style={{ fontSize: '13px', fontWeight: 600 }}>
                Your Coordinator
              </span>
            </div>
          </div>
        </div>
      </div>

      {isDraft ? (
        <div className="card" style={{ padding: 'var(--space-5)', marginTop: 'var(--space-6)' }}>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            This request is a draft. Nobody at AssignX can see it until you send it.
          </p>
        </div>
      ) : (
        <>
          {/* Horizontal Tabs Bar */}
          <div className="tabs-nav" style={{ marginBottom: 'var(--space-6)' }} role="tablist">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => goTab(tab.id)}
              >
                <span>{tab.label}</span>
                {tab.id === 'files' && <span className="tab-pill">{project.attachments.length}</span>}
              </button>
            ))}
          </div>

          {/* Tab Panels */}
          <div>
            {activeTab === 'overview' && <OverviewTab project={project} onSelectTab={goTab} />}
            {activeTab === 'progress' && <ProgressTab project={project} />}
            {activeTab === 'milestones' && <MilestonesTab project={project} onSelectTab={goTab} />}
            {activeTab === 'deliverables' && <DeliverablesTab project={project} onSelectTab={goTab} />}
            {activeTab === 'messages' && <MessagesTab project={project} />}
            {activeTab === 'files' && <FilesTab project={project} />}
            {activeTab === 'payments' && <PaymentsTab project={project} onSelectTab={goTab} />}
            {activeTab === 'activity' && <ActivityTab project={project} />}
          </div>
        </>
      )}

      <PayQuoteModal project={project} isOpen={payOpen} onClose={() => setPayOpen(false)} onOpenChat={() => goTab('messages')} />
    </div>
  );
};
