import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { authService, errorMessage } from '../services';
import { OtpInput } from '../components/common/OtpInput';
import { PublicFooter } from '../components/common/PublicFooter';
import { ClientAccountFields, CrossSurfaceNotice } from '../components/auth/ClientAccountFields';
import {
  EMAIL_REGEX,
  INITIAL_ACCOUNT_VALUES,
  toE164,
  validateAccountFields,
  type AccountFormValues,
} from '../lib/accountValidation';
import { track } from '../lib/analytics';

type Step = 'email' | 'code' | 'two_fa' | 'register';

const RESEND_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;
const CROSS_SURFACE_MSG =
  'This email is already registered on our expert platform. Please use a different email, or contact support if you think this is a mistake.';

const inputClass =
  'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-300 dark:border-white/15 text-sm font-medium text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50] focus:ring-2 focus:ring-[#EE6B50]/20 transition-all placeholder:text-slate-400';
const primaryBtn =
  'w-full min-h-[44px] mt-2 bg-gradient-to-r from-[#FA795C] via-[#EE6B50] to-[#D95236] hover:brightness-105 text-white font-semibold py-2.5 rounded-xl text-sm shadow-md shadow-orange-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const linkBtn = 'min-h-[44px] inline-flex items-center text-xs font-semibold text-[#D95236] dark:text-[#FA795C] hover:underline cursor-pointer';

export const LoginPage: React.FC = () => {
  const { navigate, currentRoute } = useNavigation();
  const { completeSignIn } = useApp();
  const { isDark, toggleTheme } = useTheme();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [tempToken, setTempToken] = useState('');
  const [twoFaCode, setTwoFaCode] = useState('');
  const [account, setAccount] = useState<AccountFormValues>(INITIAL_ACCOUNT_VALUES);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof AccountFormValues, string>>>({});
  const [crossSurfaceError, setCrossSurfaceError] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendIn]);

  const cleanEmail = email.trim().toLowerCase();
  const emailOk = EMAIL_REGEX.test(cleanEmail);
  const otpLocked = failedAttempts >= MAX_OTP_ATTEMPTS;

  const finish = (user: Parameters<typeof completeSignIn>[0]) => {
    completeSignIn(user);
    if (currentRoute.path === '/login' || currentRoute.path === '/auth') {
      const next = currentRoute.query.next;
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
    }
  };

  const checkCrossSurface = async (opts?: { email?: string; phoneE164?: string }): Promise<boolean> => {
    const res = await authService.checkIdentity(opts ?? { email: cleanEmail });
    if (res.conflict || (res.exists && res.sameSurface === false)) {
      setCrossSurfaceError(CROSS_SURFACE_MSG);
      track('signup_blocked', { reason: 'cross_surface' });
      return true;
    }
    return false;
  };

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setNotice(null);
    setCrossSurfaceError(null);
    if (!emailOk) {
      setError('Enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const blocked = await checkCrossSurface({ email: cleanEmail });
      if (blocked) return;
      await authService.requestCode(cleanEmail, 'LOGIN');
      setStep('code');
      setCode('');
      setFailedAttempts(0);
      setResendIn(RESEND_SECONDS);
      setNotice(`We sent a 6-digit code to ${cleanEmail}.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (submittedCode: string) => {
    if (otpLocked || loading) return;
    if (!/^\d{6}$/.test(submittedCode)) {
      setError('Enter the 6-digit code.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authService.verifyCode(cleanEmail, submittedCode, 'LOGIN');
      if (res.kind === 'signed_in') {
        finish(res.user);
        return;
      }
      if (res.kind === 'requires_2fa') {
        setTempToken(res.tempToken);
        setTwoFaCode('');
        setStep('two_fa');
        setNotice('Enter the 6-digit code from your authenticator app.');
        return;
      }
      setAccount({ ...INITIAL_ACCOUNT_VALUES, email: res.email });
      setFieldErrors({});
      setStep('register');
      setNotice(null);
    } catch (err) {
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      setCode('');
      setShakeKey((k) => k + 1);
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        setError('Too many failed attempts. Request a new code to try again.');
      } else {
        setError(errorMessage(err, 'That code did not match. Please try again.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCrossSurfaceError(null);

    const validation = validateAccountFields({ ...account, email: cleanEmail });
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
      const blocked = await checkCrossSurface({ email: cleanEmail, phoneE164: e164 });
      if (blocked) return;

      const acquisitionSource =
        account.acquisitionSource === 'Other'
          ? account.acquisitionOther.trim() || 'Other'
          : account.acquisitionSource || undefined;

      const user = await authService.register({
        email: cleanEmail,
        fullName: account.fullName.trim(),
        phoneE164: e164,
        dateOfBirth: account.dateOfBirth,
        segment: account.segment || undefined,
        businessName:
          account.segment === 'business' || account.segment === 'agency'
            ? account.businessName.trim() || undefined
            : undefined,
        acquisitionSource,
      });

      track('account_created', {
        segment: account.segment || undefined,
        acquisition_source: acquisitionSource,
        has_whatsapp: !account.notOnWhatsApp,
      });
      finish(user);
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

  const headingByStep: Record<Step, { title: string; subtitle: string }> = {
    email: {
      title: 'Sign in with email code',
      subtitle: 'Enter your email and we will send a 6-digit code. No password needed.',
    },
    code: {
      title: 'Check your email',
      subtitle: `Enter the 6-digit code sent to ${cleanEmail}.`,
    },
    two_fa: {
      title: 'Two-factor verification',
      subtitle: 'Enter the 6-digit code from your authenticator app.',
    },
    register: {
      title: 'Complete your client profile',
      subtitle: 'Your email is verified. Add your contact details to access your dashboard.',
    },
  };

  const { title, subtitle } = headingByStep[step];

  return (
    <div className="min-h-screen w-full bg-[#FAF8F5] dark:bg-[#070709] text-slate-900 dark:text-white flex flex-col justify-between overflow-x-hidden">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="min-h-[44px] inline-flex items-center text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white cursor-pointer"
        >
          Assign<span className="text-[#EE6B50]">X</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to home</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-amber-300 cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 flex-1 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-slate-950 text-white border border-slate-800 rounded-3xl p-8 shadow-2xl">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-xs font-medium text-slate-200">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Passwordless client access
              </span>
              <h2 className="mt-6 text-3xl font-extrabold text-white tracking-tight leading-tight">
                One Coordinator. One fixed quote. Zero chasing.
              </h2>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Sign in with your email code to check project quotes, live progress, messages, and deliverables.
            </p>
          </div>

          <div className="col-span-1 lg:col-span-7 flex flex-col justify-center">
            <div className="bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xl text-left">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white tracking-tight">{title}</h1>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-400">{subtitle}</p>

              <div className="mt-4 space-y-3">
                {crossSurfaceError && <CrossSurfaceNotice message={crossSurfaceError} />}
                {error && (
                  <div role="alert" aria-live="polite" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
                    {error}
                  </div>
                )}
                {notice && !error && (
                  <div role="status" className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>{notice}</span>
                  </div>
                )}
              </div>

              {step === 'email' && (
                <form onSubmit={sendCode} className="mt-5 space-y-4" noValidate>
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      Email address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onBlur={() => {
                        if (emailOk) void checkCrossSurface({ email: cleanEmail });
                      }}
                      placeholder="you@company.com"
                      autoComplete="email"
                      required
                      aria-invalid={error ? 'true' : undefined}
                      className={inputClass}
                    />
                  </div>
                  <button type="submit" disabled={loading} className={primaryBtn}>
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Email me a code</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {step === 'code' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void verifyCode(code);
                  }}
                  className="mt-5 space-y-4"
                  noValidate
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                      6-digit verification code
                    </label>
                    <OtpInput
                      value={code}
                      onChange={setCode}
                      onComplete={(c) => void verifyCode(c)}
                      disabled={loading}
                      locked={otpLocked}
                      hasError={Boolean(error)}
                      errorShakeKey={shakeKey}
                    />
                  </div>

                  <button type="submit" disabled={loading || otpLocked || code.length !== 6} className={primaryBtn}>
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Verify and continue</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setStep('email');
                        setError(null);
                        setNotice(null);
                        setCode('');
                      }}
                      className={linkBtn}
                    >
                      Change email
                    </button>
                    <button
                      type="button"
                      disabled={resendIn > 0 || loading}
                      onClick={() => void sendCode()}
                      className={`${linkBtn} disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed`}
                    >
                      {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
                    </button>
                  </div>
                </form>
              )}

              {step === 'two_fa' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (loading || twoFaCode.length !== 6) return;
                    setLoading(true);
                    setError(null);
                    try {
                      const user = await authService.validate2fa(tempToken, twoFaCode);
                      finish(user);
                    } catch (err) {
                      setTwoFaCode('');
                      setError(errorMessage(err, 'Invalid authenticator code. Please try again.'));
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="mt-5 space-y-4"
                >
                  <div>
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                      Authenticator 6-digit code
                    </span>
                    <OtpInput
                      value={twoFaCode}
                      onChange={setTwoFaCode}
                      onComplete={(submitted) => {
                        if (loading || submitted.length !== 6) return;
                        setLoading(true);
                        setError(null);
                        void authService
                          .validate2fa(tempToken, submitted)
                          .then(finish)
                          .catch((err) => {
                            setTwoFaCode('');
                            setError(errorMessage(err, 'Invalid authenticator code. Please try again.'));
                          })
                          .finally(() => setLoading(false));
                      }}
                      disabled={loading}
                      hasError={Boolean(error)}
                    />
                  </div>
                  <button type="submit" disabled={loading || twoFaCode.length !== 6} className={primaryBtn}>
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Verify and sign in</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('email');
                      setError(null);
                      setNotice(null);
                      setTwoFaCode('');
                    }}
                    className={linkBtn}
                  >
                    Back to email
                  </button>
                </form>
              )}

              {step === 'register' && (
                <form onSubmit={handleRegister} className="mt-5 space-y-4" noValidate>
                  <ClientAccountFields
                    values={{ ...account, email: cleanEmail }}
                    onChange={(next) => {
                      setAccount(next);
                      setFieldErrors({});
                    }}
                    errors={fieldErrors}
                    onBlurIdentity={(field) => {
                      if (field === 'phone') {
                        const e164 = toE164(account.dialCode, account.phoneNumber);
                        if (e164.length >= 8) void checkCrossSurface({ phoneE164: e164 });
                      }
                    }}
                    emailReadOnly
                    idPrefix="login-reg"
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
                      <a
                        href="/terms-of-service"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-semibold text-slate-900 dark:text-white"
                      >
                        Terms of Service
                      </a>{' '}
                      and{' '}
                      <a
                        href="/refund-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-semibold text-slate-900 dark:text-white"
                      >
                        Refund Policy
                      </a>
                      .
                    </span>
                  </label>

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
              )}
            </div>
          </div>
        </div>
      </main>

      <PublicFooter compact />
    </div>
  );
};
