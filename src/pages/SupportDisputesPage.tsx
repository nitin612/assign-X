/* Support & Resolution Center: help, report an issue (POST /tickets), and the client's tickets. */
import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useNavigation } from '../context/NavigationContext';
import {
  Search,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  UploadCloud,
  LifeBuoy
} from 'lucide-react';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorBlock, Loading } from '../components/common/LoadStates';
import { TICKET_LIMITS, errorMessage, formatDate } from '../services';

/** Values are the Support team's ticket categories (supervisor portal `TicketCategory`), so tickets land in the right queue. */
const ISSUE_TYPES: { value: string; label: string }[] = [
  { value: 'delay_complaint', label: 'Timeline' },
  { value: 'quality_complaint', label: 'Quality of work' },
  { value: 'conduct', label: 'Communication' },
  { value: 'general', label: 'Scope' },
  { value: 'billing', label: 'Billing or invoice' },
  { value: 'refund_request', label: 'Refund request' },
  { value: 'technical', label: 'Account or sign-in' },
  { value: 'other', label: 'Other' },
];
const issueLabel = (v: string) => ISSUE_TYPES.find((t) => t.value === v)?.label ?? v;

const faqItems = [
  {
    q: 'How does AssignX get my work done?',
    a: 'A Coordinator reviews your request, sends you one fixed quote, and manages the experts doing the work. You talk to your Coordinator in the project chat.'
  },
  {
    q: 'When do I pay?',
    a: 'You pay the quoted price in full before work starts. The price does not change unless you ask for new work.'
  },
  {
    q: 'What if I am not happy with the delivery?',
    a: 'Tell your Coordinator in the project chat what needs to change. If that does not solve it, report an issue here and our support team will step in.'
  },
  {
    q: 'Who will I be talking to?',
    a: 'Your Coordinator. Experts working on your request appear by their skill, for example Design Expert.'
  }
];

const emptyForm = { projectId: '', issueType: ISSUE_TYPES[0].value, subject: '', description: '' };

export const SupportDisputesPage: React.FC = () => {
  const { recentProjects, tickets, reloadTickets, createTicket } = useApp();
  const { navigate } = useNavigation();

  const [activeTab, setActiveTab] = useState<'help' | 'report' | 'tickets'>('help');
  const [faqQuery, setFaqQuery] = useState('');

  // Form State for reporting an issue
  const [issueForm, setIssueForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sentId, setSentId] = useState<string | null>(null);

  const handleSubmitIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const subject = issueForm.subject.trim();
    const description = issueForm.description.trim();
    if (subject.length < TICKET_LIMITS.subjectMin) {
      setFormError(`Use at least ${TICKET_LIMITS.subjectMin} characters for the subject.`);
      return;
    }
    if (description.length < TICKET_LIMITS.descriptionMin) {
      setFormError(`Add a little more detail (at least ${TICKET_LIMITS.descriptionMin} characters).`);
      return;
    }

    const project = recentProjects.find(p => p.id === issueForm.projectId);
    setSubmitting(true);
    setFormError(null);
    try {
      const ticket = await createTicket({
        subject,
        issueType: issueForm.issueType,
        description,
        ...(project ? { projectId: project.id, projectTitle: project.title } : {})
      });
      setSentId(ticket.id);
      setIssueForm(emptyForm);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const query = faqQuery.trim().toLowerCase();
  const visibleFaqs = query
    ? faqItems.filter(item => item.q.toLowerCase().includes(query) || item.a.toLowerCase().includes(query))
    : faqItems;

  return (
    <div className="w-full max-w-6xl mx-auto pb-12">
      <div className="mb-5">
        <div className="h-[46px] flex items-center">
          <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-none">
            Support & Resolution Center
          </h1>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 font-normal leading-relaxed mt-1">
          Answers to common questions, and a direct way to reach our team.
        </p>
      </div>

      {/* Tabs */}
      <div className="tabs-nav" style={{ marginBottom: 'var(--space-6)' }} role="tablist">
        <button
          role="tab"
          aria-selected={activeTab === 'help'}
          className={`tab-btn ${activeTab === 'help' ? 'active' : ''}`}
          onClick={() => setActiveTab('help')}
        >
          <span>Knowledge & Help</span>
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'report'}
          className={`tab-btn ${activeTab === 'report' ? 'active' : ''}`}
          onClick={() => setActiveTab('report')}
        >
          <span>Report an Issue</span>
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'tickets'}
          className={`tab-btn ${activeTab === 'tickets' ? 'active' : ''}`}
          onClick={() => setActiveTab('tickets')}
        >
          <span>My Tickets{tickets.state === 'ready' ? ` (${tickets.data.length})` : ''}</span>
        </button>
      </div>

      {/* Tab 1: Help & FAQs */}
      {activeTab === 'help' && (
        <div>
          {/* Search Help */}
          <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-6)', textAlign: 'center' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '6px' }}>
              How can we help you today?
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
              Search the common questions about quotes, payments and working with your Coordinator.
            </p>

            <div style={{ position: 'relative', maxWidth: '460px', margin: '0 auto' }}>
              <Search size={16} color="var(--text-tertiary)" style={{ position: 'absolute', left: '12px', top: '12px' }} />
              <input
                type="search"
                className="form-input"
                style={{ padding: '10px 14px 10px 38px' }}
                placeholder="Type your question..."
                aria-label="Search common questions"
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
              />
            </div>
          </div>

          {/* Quick Action Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 'var(--space-4)', marginBottom: 'var(--space-8)' }}>
            <button
              type="button"
              className="card card-hoverable text-left"
              onClick={() => setActiveTab('report')}
              style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}
            >
              <AlertTriangle size={20} color="#B45309" style={{ marginTop: '2px', flexShrink: 0 }} />
              <span>
                <span style={{ display: 'block', fontSize: '14px', fontWeight: 600, marginBottom: '2px' }}>Report an Issue</span>
                <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Something wrong with a request, a delivery or your account? Tell us.
                </span>
              </span>
            </button>

            <button
              type="button"
              className="card card-hoverable text-left"
              onClick={() => navigate('/messages')}
              style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}
            >
              <MessageSquare size={20} color="var(--brand-primary)" style={{ marginTop: '2px', flexShrink: 0 }} />
              <span>
                <span style={{ display: 'block', fontSize: '14px', fontWeight: 600, marginBottom: '2px' }}>Message your Coordinator</span>
                <span style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Ask a question about a request in its project chat.
                </span>
              </span>
            </button>
          </div>

          {/* FAQs */}
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: 'var(--space-4)' }}>
              Frequently Asked Questions
            </h3>

            {visibleFaqs.length === 0 ? (
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                No questions match your search. Try other words, or report an issue and we will help.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {visibleFaqs.map((item, idx) => (
                  <div
                    key={item.q}
                    style={{
                      paddingBottom: idx !== visibleFaqs.length - 1 ? 'var(--space-4)' : 0,
                      borderBottom: idx !== visibleFaqs.length - 1 ? '1px solid var(--border-subtle)' : 'none'
                    }}
                  >
                    <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
                      {item.q}
                    </h4>
                    <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {item.a}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Report an Issue */}
      {activeTab === 'report' && (
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          {sentId && (
            <div
              role="status"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '12px 16px',
                backgroundColor: 'var(--status-success-bg)',
                border: '1px solid var(--status-success-border)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--status-success-text)',
                fontSize: '13px',
                marginBottom: 'var(--space-4)'
              }}
            >
              <CheckCircle2 size={18} />
              <span>We got your report. Our support team will reply within 24 hours.</span>
              <button type="button" className="underline cursor-pointer" style={{ marginLeft: 'auto' }} onClick={() => setActiveTab('tickets')}>
                View tickets
              </button>
            </div>
          )}

          <div style={{ marginBottom: 'var(--space-4)' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
              Report an Issue or Escalate
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
              Tell us what happened and what you would like us to do. Our support team reviews every report.
            </p>
          </div>

          {formError && (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <ErrorBlock message={formError} />
            </div>
          )}

          <form onSubmit={handleSubmitIssue} noValidate>
            <div className="form-group">
              <label className="form-label" htmlFor="t-project">Related Request (Optional)</label>
              <select
                id="t-project"
                className="form-select"
                value={issueForm.projectId}
                onChange={(e) => setIssueForm({ ...issueForm, projectId: e.target.value })}
              >
                <option value="">Not about a specific request</option>
                {recentProjects.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.projectCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: 'var(--space-4)' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="t-type">Issue Category</label>
                <select
                  id="t-type"
                  className="form-select"
                  value={issueForm.issueType}
                  onChange={(e) => setIssueForm({ ...issueForm, issueType: e.target.value })}
                >
                  {ISSUE_TYPES.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="t-subject">Subject</label>
                <input
                  id="t-subject"
                  type="text"
                  className="form-input"
                  placeholder="Brief summary of the issue..."
                  maxLength={150}
                  value={issueForm.subject}
                  onChange={(e) => setIssueForm({ ...issueForm, subject: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="t-desc">Detailed Description</label>
              <textarea
                id="t-desc"
                className="form-textarea"
                rows={4}
                placeholder="Give a clear summary of what happened, what you already discussed with your Coordinator, and what resolution you expect..."
                value={issueForm.description}
                onChange={(e) => setIssueForm({ ...issueForm, description: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <span className="form-label">Attachments & Evidence</span>
              <div
                style={{
                  border: '1px dashed var(--border-strong)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px',
                  textAlign: 'center',
                  backgroundColor: 'var(--bg-canvas)'
                }}
              >
                <UploadCloud size={20} color="var(--text-muted)" style={{ margin: '0 auto 4px' }} />
                <div style={{ fontSize: '12px', fontWeight: 500 }}>
                  To share screenshots or files, send them to your Coordinator in the project chat.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-4)' }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Sending...' : 'Submit Issue for Review'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 3: My Tickets */}
      {activeTab === 'tickets' && (
        <>
          {tickets.state === 'error' && (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <ErrorBlock message={tickets.error ?? 'Could not load tickets.'} onRetry={() => void reloadTickets()} />
            </div>
          )}
          {tickets.state !== 'ready' && tickets.data.length === 0 && tickets.state !== 'error' ? (
            <Loading label="Loading tickets..." />
          ) : tickets.data.length === 0 ? (
            tickets.state === 'ready' && (
              <EmptyState
                icon={LifeBuoy}
                title="No tickets yet"
                description="Issues you report will show up here."
                actionText="Report an Issue"
                onAction={() => setActiveTab('report')}
              />
            )
          ) : (
            <div className="card" style={{ padding: 0, overflowX: 'auto', overflowY: 'hidden' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ticket ID</th>
                    <th>Subject</th>
                    <th>Issue Type</th>
                    <th>Created</th>
                    <th>Status</th>
                    <th>Last Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.data.map(t => (
                    <tr key={t.id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }} title={t.id}>
                        {t.id.slice(0, 8).toUpperCase()}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{t.subject}</div>
                        {t.projectTitle && (
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{t.projectTitle}</div>
                        )}
                      </td>
                      <td>
                        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{issueLabel(t.issueType)}</span>
                      </td>
                      <td>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{formatDate(t.createdAt)}</span>
                      </td>
                      <td>
                        <StatusBadge status={t.status} size="sm" />
                      </td>
                      <td>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{formatDate(t.updatedAt)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};
