import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { authService, errorMessage } from '../services';
import { OtpInput } from '../components/common/OtpInput';
import { ClientAccountFields, CrossSurfaceNotice } from '../components/auth/ClientAccountFields';
import {
  EMAIL_REGEX,
  INITIAL_ACCOUNT_VALUES,
  toE164,
  validateAccountFields,
  type AccountFormValues,
} from '../lib/accountValidation';
import { track } from '../lib/analytics';

type Step = 'email' | 'code' | 'register' | 'password' | 'two_factor' | 'forgot' | 'reset';
type CardStep = Exclude<Step, 'two_factor' | 'forgot'>;

const RESEND_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;
const CROSS_SURFACE_MSG =
  'This email is already registered on our expert platform. Please use a different email, or contact support if you think this is a mistake.';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const inputClass =
  'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50] focus:ring-2 focus:ring-[#EE6B50]/20 transition-all placeholder:text-slate-400';
const labelClass = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';
const primaryBtn =
  'w-full min-h-[44px] mt-1.5 sm:mt-2 bg-gradient-to-r from-[#FA795C] via-[#EE6B50] to-[#D95236] hover:brightness-105 active:scale-98 text-white font-semibold py-2.5 sm:py-3 rounded-xl text-sm shadow-md shadow-orange-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';
const linkBtn =
  'min-h-[44px] inline-flex items-center text-xs font-semibold text-[#D95236] dark:text-[#FA795C] hover:underline cursor-pointer';
const modalInputClass =
  'w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm font-medium text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50]';
const modalBtn =
  'w-full min-h-[44px] py-2.5 bg-gradient-to-r from-[#FA795C] to-[#D95236] text-white rounded-xl text-sm font-semibold cursor-pointer shadow-xs hover:brightness-105 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2';
const modalCloseBtn =
  'w-full min-h-[44px] py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer';

const ErrorBox: React.FC<{ message: string }> = ({ message }) => (
  <div className="p-2.5 sm:p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-center gap-2 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
    <AlertCircle className="w-4 h-4 shrink-0" />
    <span>{message}</span>
  </div>
);

const NoticeBox: React.FC<{ message: string }> = ({ message }) => (
  <div className="p-2.5 sm:p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200">
    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
    <span>{message}</span>
  </div>
);

export const LoginPage: React.FC = () => {
  const { navigate, currentRoute } = useNavigation();
  const { completeSignIn } = useApp();
  const { isDark, toggleTheme } = useTheme();

  const resetToken = currentRoute.query.reset;
  const [step, setStep] = useState<Step>(resetToken ? 'reset' : 'email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [signupToken, setSignupToken] = useState<string | undefined>(undefined);
  const [account, setAccount] = useState<AccountFormValues>(INITIAL_ACCOUNT_VALUES);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof AccountFormValues, string>>>({});
  const [crossSurfaceError, setCrossSurfaceError] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [tempToken, setTempToken] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');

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

  const goTo = (next: Step) => {
    setStep(next);
    setError(null);
    setNotice(null);
    setCrossSurfaceError(null);
    setCode('');
    setTwoFactorCode('');
    setPassword('');
    setShowPassword(false);
  };

  const finish = (user: Parameters<typeof completeSignIn>[0]) => {
    completeSignIn(user);
    if (currentRoute.path === '/login' || currentRoute.path === '/auth') {
      const next = currentRoute.query.next;
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
    }
  };

  const showWrongSurface = () => {
    setNotice(null);
    setCrossSurfaceError(CROSS_SURFACE_MSG);
    track('signup_blocked', { reason: 'cross_surface' });
  };

  /** True when the email or phone belongs to a doer or staff account. Throws if the check fails (fail closed). */
  const checkCrossSurface = async (opts?: { email?: string; phoneE164?: string }): Promise<boolean> => {
    const res = await authService.checkIdentity(opts ?? { email: cleanEmail });
    if (res.conflict) {
      setCrossSurfaceError(CROSS_SURFACE_MSG);
      track('signup_blocked', { reason: 'cross_surface' });
      return true;
    }
    return false;
  };

  /* ---------------- Email code ---------------- */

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
      if (res.kind === 'wrong_surface') {
        setStep('email');
        showWrongSurface();
        return;
      }
      setSignupToken(res.signupToken);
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

      const user = await authService.register(
        {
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
          notOnWhatsapp: account.notOnWhatsApp,
        },
        { signupToken },
      );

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

  /* ---------------- Password ---------------- */

  const signInWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCrossSurfaceError(null);
    if (!emailOk) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setLoading(true);
    try {
      const res = await authService.login({ email: cleanEmail, password, rememberMe });
      if (res.kind === 'signed_in') {
        finish(res.user);
      } else if (res.kind === 'two_factor') {
        setTempToken(res.tempToken);
        setEmail(res.email);
        setTwoFactorCode('');
        setStep('two_factor');
      } else {
        setPassword('');
        showWrongSurface();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const verifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = twoFactorCode.trim();
    if (c.length < 6 || c.length > 8) {
      setError('Enter the 6-digit code or a backup code.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authService.validate2FA({ email: cleanEmail, code: c, tempToken });
      if (res.kind === 'signed_in') {
        finish(res.user);
      } else {
        goTo('password');
        showWrongSurface();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const sendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!emailOk) {
      setError('Enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await authService.forgotPassword(cleanEmail);
      setNotice('If an account uses that email, a reset link is on its way.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.');
      return;
    }
    setLoading(true);
    try {
      await authService.resetPassword(resetToken ?? '', password);
      window.history.replaceState({}, '', '/login');
      goTo('password');
      setNotice('Your password was changed. Sign in with the new one.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  /* ---------------- Layout ---------------- */

  // The 2FA challenge and the forgot password form open as dialogs over the password card.
  const modalStep = step === 'two_factor' || step === 'forgot' ? step : null;
  const cardStep: CardStep = modalStep ? 'password' : (step as CardStep);
  const showMethodTabs = cardStep === 'email' || cardStep === 'code' || cardStep === 'password';
  const activeMethod: 'code' | 'password' = cardStep === 'password' ? 'password' : 'code';

  const headingByStep: Record<CardStep, { title: string; subtitle: string }> = {
    email: {
      title: 'Client Sign In',
      subtitle: "Enter your work email and we'll send you a 6-digit code to sign in or create your account.",
    },
    code: {
      title: 'Check your email',
      subtitle: `Enter the 6-digit code sent to ${cleanEmail}.`,
    },
    register: {
      title: 'Complete your client profile',
      subtitle: 'Your email is verified. Add your contact details to access your dashboard.',
    },
    password: {
      title: 'Client Sign In',
      subtitle: 'Enter your work email and password to access your client dashboard.',
    },
    reset: {
      title: 'Set a new password',
      subtitle: 'Choose a password with at least 8 characters.',
    },
  };
  const { title, subtitle } = headingByStep[cardStep];

  const methodTab = (method: 'code' | 'password', label: string) => (
    <button
      type="button"
      onClick={() => {
        if (activeMethod !== method) goTo(method === 'code' ? 'email' : 'password');
      }}
      className={`flex-1 relative z-10 min-h-[40px] py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer text-center ${
        activeMethod === method
          ? 'text-slate-950 dark:text-white font-bold'
          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
      }`}
      aria-pressed={activeMethod === method}
    >
      {activeMethod === method && (
        <motion.div
          layoutId="activeAuthTab"
          className="absolute inset-0 bg-white dark:bg-[#1E1E26] rounded-lg sm:rounded-xl shadow-xs -z-10"
          transition={{ type: 'spring', stiffness: 500, damping: 35 }}
        />
      )}
      {label}
    </button>
  );

  const emailField = (withIdentityCheck: boolean) => (
    <div>
      <label htmlFor="login-email" className={labelClass}>
        Email Address
      </label>
      <input
        id="login-email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        onBlur={
          withIdentityCheck
            ? () => {
                if (emailOk) void checkCrossSurface({ email: cleanEmail }).catch(() => undefined);
              }
            : undefined
        }
        placeholder="alex@company.com"
        autoComplete="email"
        required
        aria-invalid={error ? 'true' : undefined}
        className={inputClass}
      />
    </div>
  );

  const passwordField = (autoComplete: 'current-password' | 'new-password', label = 'Password') => (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          {label}
        </label>
        {cardStep === 'password' && (
          <button type="button" onClick={() => goTo('forgot')} className={`${linkBtn} min-h-0`}>
            Forgot password?
          </button>
        )}
      </div>
      <div className="relative">
        <input
          id="login-password"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Your password"
          autoComplete={autoComplete}
          minLength={autoComplete === 'new-password' ? 8 : undefined}
          required
          className={`${inputClass} pr-11`}
        />
        <button
          type="button"
          onClick={() => setShowPassword((s) => !s)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
        >
          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
    </div>
  );

  const spinner = <Loader2 className="w-4 h-4 animate-spin" />;

  return (
    <div className="min-h-screen w-full bg-[#FAF8F5] dark:bg-[#070709] text-slate-900 dark:text-white flex flex-col justify-between transition-colors relative overflow-x-hidden font-sans">
      {/* Ambient background lighting */}
      <div className="absolute top-0 left-1/4 w-72 sm:w-96 h-72 sm:h-96 bg-orange-500/10 dark:bg-orange-500/15 rounded-full blur-3xl pointer-events-none -translate-y-1/2" />
      <div className="absolute bottom-0 right-1/4 w-72 sm:w-96 h-72 sm:h-96 bg-slate-400/10 dark:bg-indigo-500/10 rounded-full blur-3xl pointer-events-none translate-y-1/2" />

      <header className="w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 sm:py-5 flex items-center justify-between z-20 relative">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="cursor-pointer group min-h-[44px] flex items-center gap-1.5 select-none"
        >
          <span className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white group-hover:text-[#EE6B50] transition-colors">
            Assign<span className="text-[#EE6B50] dark:text-[#FA795C]">X</span>
          </span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white bg-white/80 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 shadow-2xs backdrop-blur-md transition-all cursor-pointer group"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span className="hidden sm:inline">Back to </span>
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-10 h-10 rounded-full flex items-center justify-center bg-white/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-amber-300 shadow-2xs hover:bg-white dark:hover:bg-white/10 backdrop-blur-md transition-all cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>
        </div>
      </header>

      <main className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-6 flex-1 flex items-center justify-center z-10 relative">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch max-w-5xl">
          {/* Left card (desktop) */}
          <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-gradient-to-b from-slate-950 via-[#0F0F16] to-[#181116] text-white border border-slate-800/90 rounded-3xl p-8 lg:p-10 shadow-2xl relative overflow-hidden group">
            <div className="absolute -top-24 -right-24 w-80 h-80 bg-[#EE6B50]/25 rounded-full blur-3xl pointer-events-none transition-transform duration-700 group-hover:scale-110" />
            <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-orange-600/20 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(238,107,80,0.08),transparent_60%)] pointer-events-none" />

            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 backdrop-blur-md mb-6">
                <span className="text-[11px] font-medium text-slate-300 tracking-wide">AssignX Platform</span>
              </div>
              <h2 className="text-3xl lg:text-[40px] xl:text-[44px] font-extrabold text-white tracking-tight leading-[1.1]">
                Get work <br />
                done.
              </h2>
            </div>

            <div className="relative z-10 my-4 flex items-center" aria-hidden="true">
              <div className="h-px flex-1 bg-gradient-to-r from-white/15 via-white/5 to-transparent" />
              <div className="mx-3 w-1.5 h-1.5 rounded-full bg-[#FA795C]/60" />
              <div className="h-px flex-1 bg-gradient-to-l from-white/15 via-white/5 to-transparent" />
            </div>

            <div className="relative z-10">
              <h2 className="text-3xl lg:text-[36px] xl:text-[40px] font-extrabold tracking-tight leading-[1.12] bg-gradient-to-r from-[#FF758F] via-[#FA795C] to-[#F6CF57] bg-clip-text text-transparent">
                Zero <br />
                management <br />
                headache.
              </h2>
            </div>
          </div>

          {/* Right card: sign-in form */}
          <div className="col-span-1 lg:col-span-7 flex flex-col justify-center">
            <motion.div
              layout
              transition={{ duration: 0.35, ease: EASE }}
              className="bg-white/95 dark:bg-[#111116]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/10 rounded-2xl sm:rounded-3xl p-4.5 sm:p-7 lg:p-9 shadow-xl dark:shadow-2xl text-left relative overflow-hidden"
            >
              {showMethodTabs && (
                <div className="flex p-1 bg-slate-100 dark:bg-white/5 rounded-xl sm:rounded-2xl border border-slate-200/80 dark:border-white/10 mb-4 sm:mb-5 relative">
                  {methodTab('code', 'Email Code')}
                  {methodTab('password', 'Password')}
                </div>
              )}

              <div className="mb-4 sm:mb-5">
                <h1 className="text-lg sm:text-2xl font-bold text-slate-950 dark:text-white tracking-tight">{title}</h1>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-normal leading-relaxed">
                  {subtitle}
                </p>
              </div>

              {!modalStep && (crossSurfaceError || error || notice) && (
                <div className="mb-3 sm:mb-4 space-y-3">
                  {crossSurfaceError && <CrossSurfaceNotice message={crossSurfaceError} />}
                  <AnimatePresence>
                    {error && (
                      <motion.div
                        key="err"
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2 }}
                        role="alert"
                        aria-live="polite"
                      >
                        <ErrorBox message={error} />
                      </motion.div>
                    )}
                    {notice && !error && (
                      <motion.div
                        key="notice"
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2 }}
                        role="status"
                      >
                        <NoticeBox message={notice} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {cardStep === 'email' && (
                <form onSubmit={sendCode} className="space-y-3 sm:space-y-3.5" noValidate>
                  {emailField(true)}
                  <button type="submit" disabled={loading} className={primaryBtn}>
                    {loading ? (
                      spinner
                    ) : (
                      <>
                        <span>Email me a code</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {cardStep === 'code' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void verifyCode(code);
                  }}
                  className="space-y-3 sm:space-y-3.5"
                  noValidate
                >
                  <div>
                    <label className={`${labelClass} mb-2`}>6-digit verification code</label>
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
                      spinner
                    ) : (
                      <>
                        <span>Verify and continue</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-0.5">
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

              {cardStep === 'register' && (
                <form onSubmit={handleRegister} className="space-y-4" noValidate>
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
                        if (e164.length >= 8) void checkCrossSurface({ phoneE164: e164 }).catch(() => undefined);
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
                      spinner
                    ) : (
                      <>
                        <span>Create client account</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {cardStep === 'password' && (
                <form onSubmit={signInWithPassword} className="space-y-3 sm:space-y-3.5" noValidate>
                  {emailField(false)}
                  {passwordField('current-password')}

                  <label className="flex items-center gap-2 min-h-[32px] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded-md accent-[#EE6B50] cursor-pointer"
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                      Keep me signed in on this device
                    </span>
                  </label>

                  <button type="submit" disabled={loading} className={primaryBtn}>
                    {loading && !modalStep ? (
                      spinner
                    ) : (
                      <>
                        <span>Sign In to Dashboard</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {cardStep === 'reset' && (
                <form onSubmit={resetPassword} className="space-y-3 sm:space-y-3.5" noValidate>
                  {passwordField('new-password', 'New Password')}
                  <button type="submit" disabled={loading || !resetToken} className={primaryBtn}>
                    {loading ? (
                      spinner
                    ) : (
                      <>
                        <span>Save New Password</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                  {!resetToken && (
                    <p className="text-xs text-rose-600">This reset link is missing its token. Request a new one.</p>
                  )}
                </form>
              )}

              {cardStep !== 'register' && (
                <p className="mt-3.5 sm:mt-4 text-[11px] text-center text-slate-400 font-normal leading-relaxed">
                  By continuing, you agree to AssignX's{' '}
                  <a
                    href="/terms-of-service"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-slate-600 dark:hover:text-slate-300"
                  >
                    Terms of Service
                  </a>{' '}
                  and{' '}
                  <a
                    href="/privacy-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-slate-600 dark:hover:text-slate-300"
                  >
                    Privacy Policy
                  </a>
                  .
                </p>
              )}
            </motion.div>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 text-center text-[11px] text-slate-400 border-t border-slate-200/60 dark:border-white/5 z-10 relative flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Secure sign-in with optional two-step verification</span>
        </div>
        <div>&copy; {new Date().getFullYear()} AssignX. All rights reserved.</div>
      </footer>

      {/* Forgot password dialog */}
      {step === 'forgot' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-title"
            className="bg-white dark:bg-[#15151A] rounded-2xl border border-slate-200 dark:border-white/10 p-6 max-w-md w-full shadow-2xl text-left"
          >
            <h2 id="forgot-title" className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#EE6B50]" />
              <span>Reset your password</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Enter your work email and we will send you a secure link to reset your password.
            </p>

            {error && (
              <div className="mt-3" role="alert">
                <ErrorBox message={error} />
              </div>
            )}

            {notice ? (
              <div className="mt-4" role="status">
                <NoticeBox message={notice} />
              </div>
            ) : (
              <form onSubmit={sendReset} className="mt-4 space-y-3" noValidate>
                <input
                  type="email"
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="email"
                  aria-label="Email address"
                  className={modalInputClass}
                />
                <button type="submit" disabled={loading} className={modalBtn}>
                  {loading ? spinner : <span>Send Reset Link</span>}
                </button>
              </form>
            )}

            <button type="button" onClick={() => goTo('password')} className={`mt-3 ${modalCloseBtn}`}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* Two-step verification dialog */}
      {step === 'two_factor' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="twofa-title"
            className="bg-white dark:bg-[#15151A] rounded-2xl border border-slate-200 dark:border-white/10 p-6 max-w-md w-full shadow-2xl text-left"
          >
            <h2 id="twofa-title" className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#EE6B50]" />
              <span>Two-step verification</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Enter the 6-digit code from your authenticator app, or a backup code, to sign in to{' '}
              <strong className="text-slate-800 dark:text-slate-200">{cleanEmail}</strong>. This step expires after 5 minutes.
            </p>

            {error && (
              <div className="mt-3" role="alert">
                <ErrorBox message={error} />
              </div>
            )}

            <form onSubmit={verifyTwoFactor} className="mt-4 space-y-3" noValidate>
              <input
                type="text"
                autoFocus
                autoComplete="one-time-code"
                aria-label="Authentication code"
                maxLength={8}
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value.trim())}
                placeholder="123456"
                className="w-full min-h-[44px] text-center tracking-widest text-lg font-mono font-bold px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50]"
              />
              <button type="submit" disabled={loading || twoFactorCode.length < 6} className={modalBtn}>
                {loading ? spinner : <span>Verify and Sign In</span>}
              </button>
            </form>

            <button type="button" onClick={() => goTo('password')} className={`mt-3 ${modalCloseBtn}`}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
