/*
 * Profile completion inside the dashboard. A verified email with no account lands here;
 * every other section stays locked until the account is created.
 */
import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Bell, CreditCard, FolderKanban, Loader2, Lock, UserRound } from 'lucide-react';
import { useApp, type PendingSignup } from '../../context/AppContext';
import { authService, errorMessage } from '../../services';
import { ClientAccountFields, CrossSurfaceNotice } from './ClientAccountFields';
import { INITIAL_ACCOUNT_VALUES, toE164, validateAccountFields, type AccountFormValues } from '../../lib/accountValidation';
import { track } from '../../lib/analytics';

const CROSS_SURFACE_MSG =
  'This email is already registered on our expert platform. Please use a different email, or contact support if you think this is a mistake.';

const primaryBtn =
  'w-full min-h-[44px] mt-1.5 bg-gradient-to-r from-[#FA795C] via-[#EE6B50] to-[#D95236] hover:brightness-105 active:scale-98 text-white font-semibold py-3 rounded-xl text-sm shadow-md shadow-orange-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';

const LOCKED_SECTIONS = [
  { label: 'Your tasks', hint: 'Post work and track quotes and deliveries.', icon: FolderKanban },
  { label: 'Credits', hint: 'Balance, payments and invoices.', icon: CreditCard },
  { label: 'Notifications', hint: 'Updates on every task you post.', icon: Bell },
];

export const CompleteProfileSection: React.FC<{ pending: PendingSignup }> = ({ pending }) => {
  const { completeSignIn } = useApp();
  const email = pending.email.trim().toLowerCase();

  const [account, setAccount] = useState<AccountFormValues>({ ...INITIAL_ACCOUNT_VALUES, email });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof AccountFormValues, string>>>({});
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [crossSurfaceError, setCrossSurfaceError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  /** True when the email or phone belongs to a doer or staff account. Throws if the check fails (fail closed). */
  const checkCrossSurface = async (opts: { email?: string; phoneE164?: string }): Promise<boolean> => {
    const res = await authService.checkIdentity(opts);
    if (res.conflict) {
      setCrossSurfaceError(CROSS_SURFACE_MSG);
      track('signup_blocked', { reason: 'cross_surface' });
      return true;
    }
    return false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCrossSurfaceError(null);

    const validation = validateAccountFields({ ...account, email });
    if (Object.keys(validation).length > 0) {
      setFieldErrors(validation);
      if (validation.dateOfBirth === 'You must be 18 or over to use AssignX.') {
        track('signup_blocked', { reason: 'age' });
      }
      return;
    }
    if (!termsAccepted) {
      setError('Please accept the Terms of Service and Refund Policy to continue.');
      return;
    }

    const e164 = toE164(account.dialCode, account.phoneNumber);
    setLoading(true);
    try {
      const blocked = await checkCrossSurface({ email, phoneE164: e164 });
      if (blocked) return;

      const acquisitionSource =
        account.acquisitionSource === 'Other'
          ? account.acquisitionOther.trim() || 'Other'
          : account.acquisitionSource || undefined;

      const user = await authService.register(
        {
          email,
          fullName: account.fullName.trim(),
          phoneE164: e164,
          dateOfBirth: account.dateOfBirth,
          segment: account.segment || undefined,
          businessName:
            account.segment === 'business' || account.segment === 'agency'
              ? account.businessName.trim() || undefined
              : undefined,
          acquisitionSource,
          notOnWhatsapp: account.notOnWhatsApp,
        },
        { signupToken: pending.signupToken },
      );

      track('account_created', {
        segment: account.segment || undefined,
        acquisition_source: acquisitionSource,
        has_whatsapp: !account.notOnWhatsApp,
      });
      // Unlocks the rest of the dashboard.
      completeSignIn(user);
    } catch (err) {
      const msg = errorMessage(err);
      if (/expert platform|doer|another surface/i.test(msg)) {
        setCrossSurfaceError(CROSS_SURFACE_MSG);
        track('signup_blocked', { reason: 'cross_surface' });
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full py-4 sm:py-6 space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">Welcome to AssignX</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Your email is verified. Complete your profile to unlock the rest of your dashboard.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-labelledby="complete-profile-title"
          className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#111114] border border-slate-200 dark:border-white/10 shadow-xs p-5 sm:p-7"
        >
          <div className="flex items-start gap-3 mb-5">
            <span className="w-10 h-10 shrink-0 rounded-xl bg-orange-50 dark:bg-orange-500/10 text-[#D95236] dark:text-[#FA795C] flex items-center justify-center">
              <UserRound className="w-5 h-5" />
            </span>
            <div>
              <h2 id="complete-profile-title" className="text-lg font-bold text-slate-950 dark:text-white">
                Complete your client profile
              </h2>
              <p className="text-sm text-slate-600 dark:text-zinc-400">Add your contact details to start posting work.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {crossSurfaceError && <CrossSurfaceNotice message={crossSurfaceError} />}

            <ClientAccountFields
              values={{ ...account, email }}
              onChange={(next) => {
                setAccount(next);
                setFieldErrors({});
              }}
              errors={fieldErrors}
              onBlurIdentity={(field) => {
                if (field === 'phone') {
                  const e164 = toE164(account.dialCode, account.phoneNumber);
                  if (e164.length >= 8) void checkCrossSurface({ phoneE164: e164 }).catch(() => undefined);
                }
              }}
              emailReadOnly
              idPrefix="dash-reg"
            />

            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-[#EE6B50]"
              />
              <span>
                I agree to the{' '}
                <a href="/terms-of-service" target="_blank" rel="noopener noreferrer" className="underline font-semibold text-slate-900 dark:text-white">
                  Terms of Service
                </a>{' '}
                and{' '}
                <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="underline font-semibold text-slate-900 dark:text-white">
                  Refund Policy
                </a>
                .
              </span>
            </label>

            {error && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={loading || !termsAccepted} className={primaryBtn}>
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>Create client account</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </section>

        <aside aria-label="Locked until your profile is complete" className="lg:col-span-4 space-y-3">
          {LOCKED_SECTIONS.map(({ label, hint, icon: Icon }) => (
            <div
              key={label}
              aria-disabled="true"
              className="relative rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.03] p-4 flex items-start gap-3 select-none"
            >
              <span className="w-9 h-9 shrink-0 rounded-xl bg-slate-200/70 dark:bg-white/10 text-slate-400 dark:text-zinc-500 flex items-center justify-center">
                <Icon className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-500 dark:text-zinc-400">{label}</p>
                <p className="text-xs text-slate-400 dark:text-zinc-500">{hint}</p>
              </div>
              <Lock className="w-4 h-4 shrink-0 text-slate-400 dark:text-zinc-500" aria-label="Locked" />
            </div>
          ))}
          <p className="text-xs text-slate-500 dark:text-zinc-400 px-1">These open as soon as your profile is complete.</p>
        </aside>
      </div>
    </div>
  );
};
