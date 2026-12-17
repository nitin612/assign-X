import React, { useState } from 'react';
import { CheckCircle2, Clock, Loader2, Mail, MessageCircle, Paperclip, X } from 'lucide-react';
import { PublicHeader } from '../components/common/PublicHeader';
import { PublicFooter } from '../components/common/PublicFooter';
import { useApp } from '../context/AppContext';
import { ApiError, errorMessage, formatBytes, ticketService, type ApiContactSubject } from '../services';
import { ATTACHMENT_ACCEPT, validateNewAttachments } from '../lib/attachments';
import { track } from '../lib/analytics';

/** Labels shown to the client, with the SUP-002 subject slugs sent to the backend. */
const SUBJECT_OPTIONS: { label: string; slug: ApiContactSubject }[] = [
  { label: 'General enquiry', slug: 'general' },
  { label: 'Existing project', slug: 'existing_project' },
  { label: 'Billing', slug: 'billing' },
  { label: 'Refund request', slug: 'refund_request' },
  { label: 'Report a problem', slug: 'report_problem' },
  { label: 'Partnership', slug: 'partnership' },
  { label: 'Press', slug: 'press' },
  { label: 'Other', slug: 'other' },
];

/** Today's tickets have no reference number (SUP-001), so the first 8 characters of the id are shown. */
function readableTicketRef(ticket: { id: string; reference?: string }): string {
  return ticket.reference ?? `#${ticket.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ContactPage: React.FC = () => {
  const { isLoggedIn, currentUser, recentProjects } = useApp();

  const [nameInput, setNameInput] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState<string | null>(null);
  const name = nameInput ?? currentUser?.fullName ?? '';
  const email = emailInput ?? currentUser?.email ?? '';
  const [subject, setSubject] = useState<ApiContactSubject>(SUBJECT_OPTIONS[0].slug);
  const [projectId, setProjectId] = useState('');
  const [message, setMessage] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticketRef, setTicketRef] = useState<string | null>(null);
  const [duplicateGuardActive, setDuplicateGuardActive] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const { accepted, error: fileErr } = validateNewAttachments([file], 0, 0);
    if (fileErr || !accepted.length) {
      setError(fileErr ?? 'File is not supported.');
      return;
    }
    setError(null);
    setAttachment(accepted[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || duplicateGuardActive) return;
    setError(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMsg = message.trim();

    if (cleanName.length < 2) {
      setError('Enter your name.');
      return;
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (cleanMsg.length < 10) {
      setError('Please describe how we can help (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    const subjectLabel = SUBJECT_OPTIONS.find((o) => o.slug === subject)?.label ?? 'Other';
    try {
      if (isLoggedIn) {
        // Signed in: today's POST /tickets works. It has no attachment field, so none is sent.
        const ticket = await ticketService.create({
          subject: `${subjectLabel}: ${cleanName}`.slice(0, 120),
          issueType: subject,
          description: cleanMsg,
          projectId: projectId || undefined,
        });
        setTicketRef(readableTicketRef(ticket));
      } else {
        const res = await ticketService.submitPublicContact(
          {
            brand: 'assignx',
            name: cleanName,
            email: cleanEmail,
            subject,
            message: cleanMsg,
            projectId: null,
            website: '',
          },
          attachment,
        );
        setTicketRef(res.reference);
      }

      track('ticket_created', {
        category: subject,
        priority: subject === 'refund_request' ? 'high' : 'normal',
      });

      setDuplicateGuardActive(true);
      window.setTimeout(() => setDuplicateGuardActive(false), 5000);
    } catch (err) {
      if (err instanceof ApiError && err.isNotConnected) {
        setError('Online contact form submission is not available yet. Please email support@assignx.com.');
      } else {
        setError(`${errorMessage(err, 'Could not send your message right now.')} You can also email support@assignx.com.`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50] focus:ring-2 focus:ring-[#EE6B50]/20';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#09090D] text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
        <div className="max-w-2xl mb-10">
          <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-[#D4F870] text-slate-950">
            Contact and support
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Talk to AssignX Support
          </h1>
          <p className="mt-2.5 text-base text-slate-600 dark:text-zinc-300">
            Send an email or log a support ticket below and our team will reply promptly.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <aside className="lg:col-span-5 space-y-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 space-y-4">
              {import.meta.env.VITE_WHATSAPP_URL ? (
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <MessageCircle className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Primary contact route
                    </p>
                    <a
                      href={import.meta.env.VITE_WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-base font-bold text-slate-950 dark:text-white hover:underline"
                    >
                      WhatsApp Support
                    </a>
                    <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
                      Fastest route for active projects, payment help, and urgent escalations.
                    </p>
                  </div>
                </div>
              ) : null}

              <div className={import.meta.env.VITE_WHATSAPP_URL ? 'pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-start gap-3' : 'flex items-start gap-3'}>
                <span className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-[#D95236] dark:text-[#FA795C] flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-950 dark:text-white">Email</h2>
                  <a href="mailto:support@assignx.com" className="text-sm font-medium text-[#D95236] dark:text-[#FA795C] underline">
                    support@assignx.com
                  </a>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-950 dark:text-white">Support hours</h2>
                  <p className="text-sm text-slate-600 dark:text-zinc-400">24 hours, 7 days</p>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 space-y-1">
              <p className="font-bold text-slate-950 dark:text-white">Company details</p>
              <p>Assign Experts Private Limited</p>
              {import.meta.env.VITE_COMPANY_ADDRESS ? <p>Registered office: {import.meta.env.VITE_COMPANY_ADDRESS}</p> : null}
              {import.meta.env.VITE_COMPANY_CIN ? <p>CIN: {import.meta.env.VITE_COMPANY_CIN}</p> : null}
            </div>
          </aside>

          {/* Contact Form */}
          <div className="lg:col-span-7">
            <div className="p-6 sm:p-8 rounded-2xl sm:rounded-3xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 shadow-xs">
              {ticketRef ? (
                <div className="py-6 text-center space-y-3" role="status">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <h2 className="text-xl font-bold text-slate-950 dark:text-white">Message received</h2>
                  <p className="text-sm text-slate-600 dark:text-zinc-300">
                    Your ticket reference is <strong className="font-mono text-slate-950 dark:text-white">{ticketRef}</strong>. Our Support team will follow up by email.
                  </p>
                  <button
                    type="button"
                    disabled={duplicateGuardActive}
                    onClick={() => {
                      setTicketRef(null);
                      setMessage('');
                      setAttachment(null);
                    }}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {duplicateGuardActive ? 'Please wait 5 seconds...' : 'Send another enquiry'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  {error && (
                    <div role="alert" aria-live="polite" className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
                      {error}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                        Name <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        value={name}
                        disabled={submitting}
                        onChange={(e) => setNameInput(e.target.value)}
                        required
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                        Email <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        value={email}
                        disabled={submitting}
                        onChange={(e) => setEmailInput(e.target.value)}
                        required
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-subject" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                      Subject <span className="text-rose-600">*</span>
                    </label>
                    <select
                      id="contact-subject"
                      value={subject}
                      disabled={submitting}
                      onChange={(e) => setSubject(e.target.value as ApiContactSubject)}
                      className={inputCls}
                    >
                      {SUBJECT_OPTIONS.map((opt) => (
                        <option key={opt.slug} value={opt.slug}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {isLoggedIn && recentProjects.length > 0 && (
                    <div>
                      <label htmlFor="contact-project" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                        Related project (optional)
                      </label>
                      <select
                        id="contact-project"
                        value={projectId}
                        disabled={submitting}
                        onChange={(e) => setProjectId(e.target.value)}
                        className={inputCls}
                      >
                        <option value="">No specific project</option>
                        {recentProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.projectCode} - {p.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label htmlFor="contact-msg" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                      Message <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      id="contact-msg"
                      rows={5}
                      value={message}
                      disabled={submitting}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us how we can help..."
                      required
                      className={inputCls}
                    />
                  </div>

                  {!isLoggedIn && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                      Optional attachment
                    </label>
                    {attachment ? (
                      <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs">
                        <span className="flex items-center gap-2 truncate">
                          <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                          <span className="truncate">{attachment.name}</span>
                          <span className="text-slate-500">({formatBytes(attachment.size)})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setAttachment(null)}
                          aria-label="Remove attachment"
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <label className="min-h-[44px] px-4 py-2 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-zinc-900 cursor-pointer">
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>Attach file (up to 25 MB)</span>
                        <input type="file" accept={ATTACHMENT_ACCEPT} onChange={handleFileChange} className="hidden" />
                      </label>
                    )}
                  </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || duplicateGuardActive}
                    className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Send message</span>}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
};
