/*
 * Pay the quote in full via Razorpay checkout (PRD 14.1, 14.3, PAY-001, PAY-004). Never points clients to chat to pay.
 * After checkout succeeds the modal hands the order id to the project page, which shows the confirming state.
 */
import React, { useRef, useState } from 'react';
import { CreditCard, Landmark, Loader2, ShieldCheck, Smartphone } from 'lucide-react';
import type { Project } from '../../types';
import { ApiError, errorMessage, formatDate, formatMoney, workService } from '../../services';
import { Dialog } from '../common/Dialog';
import { amountBand, track } from '../../lib/analytics';

interface PayQuoteModalProps {
  project: Project;
  isOpen: boolean;
  onClose: () => void;
  onRefreshProject: () => void;
  /** Called after Razorpay reports success. The page keeps the confirming state (it survives a refresh). */
  onCheckoutSuccess: (orderId: string) => void;
  /** Credit balance in INR paise (CR-001 `balanceInrMinor`). Used only when PRJ-003 does not send `quote.credits`. */
  creditBalanceInrMinor?: number;
  segment?: string;
}

/** Credits are INR only and cover at most 30% of a quote (PRD 14.4). */
const CREDIT_CAP = 0.3;

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
let razorpayPromise: Promise<void> | null = null;

function loadRazorpayScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser required'));
  const w = window as unknown as { Razorpay?: unknown };
  if (w.Razorpay) return Promise.resolve();
  if (!razorpayPromise) {
    razorpayPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${RAZORPAY_SCRIPT_URL}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => {
          razorpayPromise = null;
          reject(new Error('Could not load payment gateway. Check your connection and try again.'));
        }, { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = RAZORPAY_SCRIPT_URL;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        razorpayPromise = null;
        reject(new Error('Could not load payment gateway. Check your connection and try again.'));
      };
      document.head.appendChild(script);
    });
  }
  return razorpayPromise;
}

const METHODS = [
  { id: 'card', label: 'Cards', sub: 'Visa, Mastercard, RuPay', icon: CreditCard },
  { id: 'upi', label: 'UPI', sub: 'Any UPI app', icon: Smartphone },
  { id: 'netbanking', label: 'Net banking & wallets', sub: 'Major Indian banks', icon: Landmark },
];

export const PayQuoteModal: React.FC<PayQuoteModalProps> = ({
  project,
  isOpen,
  onClose,
  onRefreshProject,
  onCheckoutSuccess,
  creditBalanceInrMinor = 0,
  segment,
}) => {
  const [applyCredits, setApplyCredits] = useState(false);
  const [gstin, setGstin] = useState('');
  const [busy, setBusy] = useState(false);
  const [notConnected, setNotConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef<string | null>(null);

  if (!project.quote) return null;

  const quoteMinor = project.quote.price.amountMinor;
  const currency = project.quote.price.currency;
  // Credits are INR paise. They only apply to INR quotes; other currencies need a conversion the server owns (PAY-001).
  const creditsUsable = currency === 'INR';
  const availableCreditMinor = project.quote.credits?.availableInrMinor ?? creditBalanceInrMinor;
  const maxCreditMinor = project.quote.credits?.maxApplicableMinor ?? Math.floor(quoteMinor * CREDIT_CAP);
  const creditMinor = creditsUsable && applyCredits ? Math.min(availableCreditMinor, maxCreditMinor) : 0;
  // An estimate for display. The server computes the real amount in `breakdown.payableMinor`.
  const payableMinor = Math.max(0, quoteMinor - creditMinor);
  const showGstin = segment === 'business' || segment === 'agency';

  const handlePayNow = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotConnected(false);

    track('payment_started', {
      amount_band: amountBand(payableMinor),
      currency,
      credits_applied: creditMinor > 0,
    });

    try {
      await loadRazorpayScript();

      if (!keyRef.current) {
        keyRef.current =
          typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pay-${Date.now()}`;
      }
      const cleanGstin = showGstin ? gstin.trim().toUpperCase() : '';
      const intent = await workService.createPaymentIntent(
        project.id,
        {
          applyCredits: creditMinor > 0,
          ...(creditMinor > 0 ? { creditsInrMinor: creditMinor } : {}),
          ...(cleanGstin ? { billing: { gstin: cleanGstin } } : {}),
        },
        keyRef.current,
      );
      const order = intent?.razorpay;
      if (!order || typeof order.orderId !== 'string' || typeof order.keyId !== 'string') {
        setError('We could not start the payment. Please try again.');
        return;
      }

      const RazorpayCtor = (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
      if (!RazorpayCtor) {
        setError('Payment gateway is unavailable right now. Please try again.');
        return;
      }

      const rzp = new RazorpayCtor({
        key: order.keyId,
        amount: order.amountMinor,
        currency: order.currency,
        order_id: order.orderId,
        name: order.name ?? 'AssignX',
        description: order.description ?? `${project.projectCode} - ${project.title}`,
        ...(order.prefill ? { prefill: order.prefill } : {}),
        handler: (response: { razorpay_payment_id?: string; razorpay_signature?: string }) => {
          // Never advance status from checkout success alone (PRD 14.3). The server confirms the payment.
          if (response?.razorpay_payment_id && response.razorpay_signature) {
            workService
              .reportPaymentSuccess(project.id, order.orderId, {
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              })
              .catch(() => undefined); // the server's own confirmation does not depend on this report
          }
          keyRef.current = null;
          onCheckoutSuccess(order.orderId);
        },
      });
      rzp.open();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ALREADY_PAID') {
        onRefreshProject();
        setError('This quote is already paid. Refreshing your project.');
      } else if (err instanceof ApiError && (err.status === 409 || err.status === 422)) {
        onRefreshProject();
        setError(errorMessage(err, 'This project changed. Refreshing details.'));
      } else if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setNotConnected(true);
      } else if (err instanceof Error && !(err instanceof ApiError)) {
        setError(err.message);
      } else {
        track('payment_failed', { reason: err instanceof ApiError ? err.kind : 'unknown' });
        setError(errorMessage(err, 'Could not start payment. Please try again.'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={isOpen} onClose={() => !busy && onClose()} labelledBy="pq-title" maxWidthClass="max-w-lg">
      <h2 id="pq-title" className="text-lg font-bold text-slate-950 dark:text-white pr-8">
        Pay your quote
      </h2>
      <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
        {project.projectCode} · {project.title}
      </p>

        <div className="mt-5 space-y-4">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-xs text-slate-600 dark:text-zinc-400">Fixed quote</span>
              <span className="text-lg font-bold text-slate-950 dark:text-white">{formatMoney(quoteMinor, currency)}</span>
            </div>
            {project.quote.deliveryDurationHours && (
              <div className="flex items-baseline justify-between gap-4 text-xs">
                <span className="text-slate-500 dark:text-zinc-400">Delivery commitment</span>
                <span className="font-semibold text-slate-800 dark:text-zinc-200">
                  {project.quote.deliveryDurationHours} hours from payment
                </span>
              </div>
            )}
            {project.quote.expiresAt && (
              <div className="flex items-baseline justify-between gap-4 text-xs">
                <span className="text-slate-500 dark:text-zinc-400">Quote expires</span>
                <span className="font-semibold text-slate-800 dark:text-zinc-200">
                  {formatDate(project.quote.expiresAt)}
                </span>
              </div>
            )}
            {creditMinor > 0 && (
              <div className="flex items-baseline justify-between gap-4 text-xs text-emerald-700 dark:text-emerald-400">
                <span>Credits applied (up to 30%)</span>
                <span className="font-semibold">-{formatMoney(creditMinor, 'INR')}</span>
              </div>
            )}
            <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 flex items-baseline justify-between gap-4">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">Total due now</span>
              <span className="text-xl font-extrabold text-[#D95236] dark:text-[#FA795C]">
                {formatMoney(payableMinor, currency)}
              </span>
            </div>
          </div>

          {creditsUsable && availableCreditMinor > 0 && (
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 cursor-pointer">
              <div>
                <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                  Apply referral credits
                </span>
                <span className="block text-xs text-slate-500 dark:text-zinc-400">
                  Available: {formatMoney(availableCreditMinor, 'INR')} (up to 30% of the quote)
                </span>
              </div>
              <input
                type="checkbox"
                checked={applyCredits}
                onChange={(e) => setApplyCredits(e.target.checked)}
                className="w-4 h-4 rounded accent-[#EE6B50]"
              />
            </label>
          )}

          {showGstin && (
            <div>
              <label htmlFor="pq-gstin" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1">
                Business GSTIN (optional, for tax invoice input credit)
              </label>
              <input
                id="pq-gstin"
                type="text"
                maxLength={15}
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="22AAAAA0000A1Z5"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-sm uppercase font-mono"
              />
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Razorpay payment methods</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {METHODS.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/50 text-xs"
                >
                  <m.icon className="w-4 h-4 text-slate-600 dark:text-zinc-300 mb-1" />
                  <p className="font-semibold text-slate-900 dark:text-white">{m.label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">{m.sub}</p>
                </div>
              ))}
            </div>
          </div>

          <p className="flex items-start gap-2 text-xs text-slate-600 dark:text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Collected in full via Razorpay into the Assign Experts Private Limited company account. Card details never touch AssignX servers.
            </span>
          </p>

          {notConnected && (
            <div role="status" className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
              Online payment is not available yet. Please try again later.
            </div>
          )}

          {error && (
            <div role="alert" className="flex items-center justify-between gap-2 text-xs text-rose-600 dark:text-rose-400">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void handlePayNow()}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePayNow()}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 disabled:opacity-50 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Pay {formatMoney(payableMinor, currency)}</span>}
            </button>
          </div>
        </div>
    </Dialog>
  );
};
