import React, { useEffect, useState } from 'react';
import { Copy, Gift, Share2 } from 'lucide-react';
import { ApiError, errorMessage, formatDate, formatMoney, userService, type ApiCreditsSummary } from '../services';
import { ErrorBlock, Loading, NotAvailable } from '../components/common/LoadStates';
import { track } from '../lib/analytics';

/** CR-001 ledger reasons in plain words. */
const CREDIT_REASON: Record<string, string> = {
  referral_referrer: 'Referral reward',
  referral_referee: 'Welcome credit from a referral',
};

export const CreditsPage: React.FC = () => {
  const [data, setData] = useState<ApiCreditsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [notConnected, setNotConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  const load = () => {
    setLoading(true);
    setError(null);
    setNotConnected(false);
    setReloadTick((t) => t + 1);
  };

  useEffect(() => {
    let cancelled = false;
    userService
      .getCredits()
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
          setNotConnected(true);
        } else {
          setError(errorMessage(err, 'Could not load credits.'));
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const copyReferral = async () => {
    if (!data?.referral.link) return;
    try {
      await navigator.clipboard.writeText(data.referral.link);
      setCopied(true);
      track('referral_shared', { channel: 'copy' });
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked */
    }
  };

  // CR-001 returns earned and redeemed rows separately; show them as one list, newest first.
  const history = data
    ? [
        ...data.earned.map((e) => ({ type: 'earned' as const, id: e.id, label: CREDIT_REASON[e.reason] ?? 'Credit added', amountInrMinor: e.amountInrMinor, createdAt: e.createdAt })),
        ...data.redeemed.map((r) => ({ type: 'redeemed' as const, id: r.id, label: r.projectCode ? `Used on ${r.projectCode}` : 'Used on a project', amountInrMinor: r.amountInrMinor, createdAt: r.createdAt })),
      ].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    : [];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">
          Credits and referrals
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Earn credits by referring new clients. Credits are issued after their first project is paid and approved, and can cover up to 30% of any quote.
        </p>
      </div>

      {loading && <Loading label="Loading credits..." />}
      {!loading && error && <ErrorBlock message={error} onRetry={() => void load()} />}
      {!loading && notConnected && (
        <NotAvailable
          icon={Gift}
          title="Credits are not available yet"
          description="Your balance, referral link, and credit history will show here soon."
        />
      )}

      {!loading && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-6 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Available balance
              </p>
              <p className="mt-2 text-3xl font-extrabold text-slate-950 dark:text-white">
                {formatMoney(data.balanceInrMinor, 'INR')}
              </p>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-zinc-400">
                Up to 30% of any quote can be paid with credits. Credits never expire.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Your referral link
              </p>
              <p className="text-sm font-mono font-bold text-slate-900 dark:text-white">
                Code: {data.referral.code}
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={data.referral.link}
                  aria-label="Referral link"
                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs font-mono text-slate-700 dark:text-zinc-300"
                />
                <button
                  type="button"
                  onClick={() => void copyReferral()}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Share2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs">
            <h2 className="text-base font-bold text-slate-950 dark:text-white mb-4">Credit history</h2>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400">No credit activity yet.</p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-zinc-800">
                {history.map((item) => (
                  <li key={`${item.type}-${item.id}`} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{item.label}</p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">{formatDate(item.createdAt)}</p>
                    </div>
                    <span
                      className={`font-semibold font-mono ${
                        item.type === 'redeemed'
                          ? 'text-slate-600 dark:text-zinc-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {item.type === 'redeemed' ? '-' : '+'}
                      {formatMoney(item.amountInrMinor, 'INR')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
