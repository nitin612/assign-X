import React from 'react';
import { PublicHeader } from '../components/common/PublicHeader';
import { PublicFooter } from '../components/common/PublicFooter';
import { useNavigation } from '../context/NavigationContext';

export type LegalDocKind = 'privacy' | 'terms' | 'refund';

const LegalShell: React.FC<{ title: string; updated: string; children: React.ReactNode }> = ({
  title,
  updated,
  children,
}) => {
  const { navigate } = useNavigation();

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#09090D] text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="mb-8 pb-6 border-b border-slate-200 dark:border-zinc-800">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D95236] dark:text-[#FA795C]">
            Assign Experts Private Limited
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            {title}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
            Last updated: {updated}
          </p>
        </div>

        <article className="space-y-6 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-zinc-300 [&_h2]:text-lg [&_h2]:sm:text-xl [&_h2]:font-bold [&_h2]:text-slate-950 [&_h2]:dark:text-white [&_h2]:pt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5">
          {children}
        </article>

        <div className="mt-10 pt-6 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate('/contact')}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-sm font-semibold text-slate-800 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Contact Support
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
};

export const PrivacyPolicyPage: React.FC = () => (
  <LegalShell title="Privacy Policy" updated="15 December 2026">
    <section className="space-y-2">
      <h2>1. Who operates AssignX</h2>
      <p>
        AssignX (assignx.com) is operated by Assign Experts Private Limited, a company registered in India.
        This policy explains what personal data we collect under the Digital Personal Data Protection Act 2023,
        why we process it based on your consent and contractual necessity, and how you can exercise your rights.
      </p>
    </section>

    <section className="space-y-2">
      <h2>2. Personal data we collect</h2>
      <ul>
        <li>Account details: your full name, email address, WhatsApp or phone number, date of birth (to confirm you are 18 or older), account segment, and optional business name or GSTIN.</li>
        <li>Task details: briefs, category answers, attachments, chat messages, and deliverables.</li>
        <li>Payment records: Razorpay order references, payment confirmation timestamps, currency, amount, and GST or export invoices. Card numbers are never stored on our infrastructure.</li>
        <li>Technical data: IP address, device information, and essential session cookies. Optional analytics and marketing-page session recordings run only if you opt in.</li>
      </ul>
    </section>

    <section className="space-y-2">
      <h2>3. Automated message screening and anonymity</h2>
      <p>
        Chat messages on AssignX are automatically screened by an AI system before delivery to protect client and expert anonymity and keep communication inside the platform. Messages flagged by screening are held and reviewed by a human operator. Clients never receive an expert's name, location, or contact details, and experts never receive a client's name, email, phone number, or company details.
      </p>
    </section>

    <section className="space-y-2">
      <h2>4. Service providers and cross-border processing</h2>
      <p>
        We share necessary data under contract with our payment processor (Razorpay), transactional email and messaging providers (including WhatsApp Business and email delivery), cloud hosting infrastructure, optional analytics providers, and AI message-screening providers. Where processing occurs outside India, we apply contractual safeguards required by law.
      </p>
    </section>

    <section className="space-y-2">
      <h2>5. Data retention</h2>
      <ul>
        <li>Account details: life of the account plus 30 days after deletion request.</li>
        <li>Project briefs, attachments, deliverables, and chat messages: 3 years from project completion.</li>
        <li>Payment records, invoices, and tax records: 8 years as required by law (anonymised after account deletion).</li>
        <li>IP and device security logs: 12 months.</li>
        <li>Pseudonymised analytics events: 24 months; marketing session recordings (if consented): 90 days.</li>
        <li>Audit logs of privileged actions: retained indefinitely for accountability.</li>
      </ul>
    </section>

    <section className="space-y-2">
      <h2>6. Your rights and Grievance Officer</h2>
      <p>
        Under the Digital Personal Data Protection Act 2023, you have the right to access, correct, or erase your personal data, withdraw consent, and seek grievance redressal. Certain statutory payment and invoice records cannot be erased while legal retention applies. Email support@assignx.com for data requests, or contact our Grievance Officer at grievance@assignexperts.in.
      </p>
    </section>
  </LegalShell>
);

export const TermsOfServicePage: React.FC = () => (
  <LegalShell title="Terms of Service" updated="15 December 2026">
    <section className="space-y-2">
      <h2>1. Managed service scope</h2>
      <p>
        AssignX is a managed work delivery service operated by Assign Experts Private Limited. You submit a task brief, a Coordinator sets one fixed upfront quote, and once paid in full, a vetted specialist completes the work under internal supervision and quality checks. AssignX is not a freelance marketplace or bidding site.
      </p>
    </section>

    <section className="space-y-2">
      <h2>2. Eligibility and accounts</h2>
      <p>
        You must be at least 18 years old and legally able to enter a contract under the Indian Contract Act. You may hold only one AssignX client account, and the same email or phone number cannot be registered on our expert platform.
      </p>
    </section>

    <section className="space-y-2">
      <h2>3. Out-of-scope tasks</h2>
      <p>
        Academic coursework, school or university assignments, essays, dissertations, examination work, and cyber security services are strictly out of scope and will be declined.
      </p>
    </section>

    <section className="space-y-2">
      <h2>4. Quotes, payment, and delivery</h2>
      <ul>
        <li>Each quote states a single fixed total and a delivery commitment. Quotes with a deadline expire at the stated time if unpaid.</li>
        <li>Full payment is collected in advance via Razorpay into the company current account before work begins.</li>
        <li>Delivered work includes three free revisions within the original brief. Additional scope or further changes are quoted separately.</li>
        <li>Once you approve a delivery, the project is complete, final files are released, and approval cannot be undone in the interface.</li>
      </ul>
    </section>

    <section className="space-y-2">
      <h2>5. Anonymity and platform conduct</h2>
      <p>
        All project communication and file delivery take place inside AssignX. Attempting to bypass platform communication or share contact details in project chat is subject to message holding and review.
      </p>
    </section>

    <section className="space-y-2">
      <h2>6. Governing law</h2>
      <p>
        These terms are governed by the laws of India, with jurisdiction in Punjab, India. For questions, contact support@assignx.com.
      </p>
    </section>
  </LegalShell>
);

export const RefundPolicyPage: React.FC = () => (
  <LegalShell title="Refund Policy" updated="15 December 2026">
    <section className="space-y-2">
      <h2>1. Before payment</h2>
      <p>
        If your task is awaiting a quote or awaiting payment, you may cancel it directly from the project page at no charge. No payment is involved.
      </p>
    </section>

    <section className="space-y-2">
      <h2>2. After payment, before work starts</h2>
      <p>
        Once payment is confirmed, self-serve cancellation is no longer available. If you ask Support to cancel before an expert has been assigned, we issue a full refund minus the payment gateway processing fee.
      </p>
    </section>

    <section className="space-y-2">
      <h2>3. After work has started</h2>
      <p>
        If an expert has started work and you are dissatisfied, raise a concern through the project page or contact Support. Support investigates the brief, chat history, deliverables, and quality check record, and may offer a free revision, an additional revision at no charge, a partial refund, or a full refund where the work failed to meet the agreed brief.
      </p>
    </section>

    <section className="space-y-2">
      <h2>4. After approval</h2>
      <p>
        When you approve a delivery, the final files are unlocked and the refund window closes. Any post-approval issue must be raised with Support via support@assignx.com.
      </p>
    </section>

    <section className="space-y-2">
      <h2>5. Credits and processing</h2>
      <p>
        Approved refunds are processed back to the original payment method through Razorpay along with a credit note referencing your original invoice. Any referral credits applied to a refunded project are returned to your credit balance.
      </p>
    </section>
  </LegalShell>
);
