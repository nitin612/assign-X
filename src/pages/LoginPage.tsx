import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigation } from '../context/NavigationContext';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { authService, errorMessage } from '../services';
import {
  ArrowLeft,
  ArrowRight,
  Sun,
  Moon,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  Lock,
  AlertCircle,
  KeyRound
} from 'lucide-react';

type Step = 'email' | 'code' | 'register' | 'password' | 'two_factor' | 'forgot' | 'reset';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_SECONDS = 30;
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const layoutTransition = { duration: 0.3, ease: EASE };

const inputClass =
  'w-full px-3.5 py-2 sm:py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm font-medium text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50] focus:ring-2 focus:ring-[#EE6B50]/20 transition-all placeholder:text-slate-400';
const labelClass = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';
const primaryBtn =
  'w-full mt-1.5 sm:mt-2 bg-gradient-to-r from-[#FA795C] via-[#EE6B50] to-[#D95236] hover:brightness-105 active:scale-98 text-white font-semibold py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm shadow-md shadow-orange-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60';
const linkBtn = 'text-[11px] font-medium text-[#EE6B50] dark:text-[#FA795C] hover:underline cursor-pointer';
const modalInputClass =
  'w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50]';
const modalBtnBase =
  'w-full bg-gradient-to-r from-[#FA795C] to-[#D95236] text-white rounded-xl text-xs font-semibold cursor-pointer shadow-xs hover:brightness-105 disabled:opacity-60 flex items-center justify-center gap-2';
const modalBtn = `${modalBtnBase} py-2`;
const modalCloseBtn =
  'w-full py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer';

const Spinner: React.FC<{ small?: boolean }> = ({ small }) => (
  <div className={`${small ? 'w-4 h-4' : 'w-5 h-5'} border-2 border-white border-t-transparent rounded-full animate-spin`} />
);

const TITLES: Record<'email' | 'code' | 'register' | 'password' | 'reset', { title: string; subtitle: string }> = {
  email: { title: 'Client Sign In', subtitle: "Enter your work email and we'll send you a 6-digit code to sign in or create your account." },
  code: { title: 'Check your email', subtitle: 'Enter the 6-digit code we sent you.' },
  register: { title: 'Create Client Account', subtitle: 'Your email is verified. Add your name and a password to post tasks and follow your requests.' },
  password: { title: 'Client Sign In', subtitle: 'Enter your work email and password to access your client dashboard.' },
  reset: { title: 'Set a new password', subtitle: 'Choose a password with at least 8 characters.' },
};

const ErrorBox: React.FC<{ message: string }> = ({ message }) => (
  <div className="p-2.5 sm:p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
    <AlertCircle className="w-4 h-4 shrink-0" />
    <span>{message}</span>
  </div>
);

const NoticeBox: React.FC<{ message: string }> = ({ message }) => (
  <div className="p-2.5 sm:p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200">
    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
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
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [tempToken, setTempToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const goTo = (next: Step) => {
    setStep(next);
    setError(null);
    setNotice(null);
    setCode('');
    setPassword('');
    setShowPassword(false);
  };

  /** After sign-in: stay on the protected page that sent us here, or go to `next`, else the dashboard. */
  const finish = (user: Parameters<typeof completeSignIn>[0]) => {
    completeSignIn(user);
    if (currentRoute.path === '/login' || currentRoute.path === '/auth') {
      const next = currentRoute.query.next;
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
    }
  };

  const run = async (fn: () => Promise<void>) => {
    setLoading(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const cleanEmail = email.trim().toLowerCase();
  const emailOk = EMAIL_RE.test(cleanEmail);

  const sendCode = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!emailOk) return setError('Enter a valid email address.');
    return run(async () => {
      await authService.requestCode(cleanEmail, 'LOGIN');
      setStep('code');
      setCode('');
      setResendIn(RESEND_SECONDS);
      setNotice(`We sent a code to ${cleanEmail}.`);
    });
  };

  const verifyCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code.');
    return run(async () => {
      const res = await authService.verifyCode(cleanEmail, code, 'LOGIN');
      if (res.kind === 'signed_in') finish(res.user);
      else if (res.kind === 'two_factor') {
        setTempToken(res.tempToken);
        goTo('two_factor');
      } else goTo('register');
    });
  };

  const register = (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) return setError('Enter your full name.');
    if (password.length < 8) return setError('Use at least 8 characters for your password.');
    return run(async () => {
      const user = await authService.register({ email: cleanEmail, fullName: fullName.trim(), password });
      finish(user);
    });
  };

  const signInWithPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOk) return setError('Enter a valid email address.');
    if (!password) return setError('Enter your password.');
    return run(async () => {
      const res = await authService.login({ email: cleanEmail, password, rememberMe });
      if (res.kind === 'two_factor') {
        setTempToken(res.tempToken);
        setEmail(res.email);
        goTo('two_factor');
      } else {
        finish(res.user);
      }
    });
  };

  const verifyTwoFactor = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim();
    if (c.length < 6 || c.length > 8) return setError('Enter the 6-digit code or a backup code.');
    return run(async () => {
      const user = await authService.validate2FA({ email: cleanEmail, code: c, tempToken });
      finish(user);
    });
  };

  const sendReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOk) return setError('Enter a valid email address.');
    return run(async () => {
      await authService.forgotPassword(cleanEmail);
      setNotice('If an account uses that email, a reset link is on its way.');
    });
  };

  const resetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError('Use at least 8 characters for your password.');
    return run(async () => {
      await authService.resetPassword(resetToken ?? '', password);
      window.history.replaceState({}, '', '/login');
      goTo('password');
      setNotice('Your password was changed. Sign in with the new one.');
    });
  };

  // The 2FA challenge and the forgot password form open as dialogs over the password sign-in card.
  const modalStep = step === 'two_factor' || step === 'forgot' ? step : null;
  const cardStep = modalStep ? 'password' : step;
  const { title, subtitle } = TITLES[cardStep as keyof typeof TITLES];
  const showMethodTabs = cardStep === 'email' || cardStep === 'code' || cardStep === 'password';
  const activeMethod: 'code' | 'password' = cardStep === 'password' ? 'password' : 'code';

  const passwordField = (autoComplete: 'current-password' | 'new-password', label = 'Password') => (
    <motion.div layout transition={layoutTransition}>
      <div className="flex items-center justify-between mb-1">
        <label htmlFor="password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          {label}
        </label>
        <AnimatePresence>
          {cardStep === 'password' && (
            <motion.button
              initial={{ opacity: 0, x: 6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 6 }}
              transition={{ duration: 0.18 }}
              type="button"
              onClick={() => goTo('forgot')}
              className={linkBtn}
            >
              Forgot password?
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      <div className="relative">
        <input
          id="password"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••••••"
          autoComplete={autoComplete}
          minLength={autoComplete === 'new-password' ? 8 : undefined}
          required
          className={`${inputClass} pr-10`}
        />
        <button
          type="button"
          onClick={() => setShowPassword((s) => !s)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
        >
          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
    </motion.div>
  );

  const emailField = (
    <motion.div layout transition={layoutTransition}>
      <label htmlFor="email" className={labelClass}>
        Email Address
      </label>
      <input
        id="email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="alex@company.com"
        autoComplete="email"
        required
        className={inputClass}
      />
    </motion.div>
  );

  const methodTab = (method: 'code' | 'password', label: string) => (
    <button
      type="button"
      onClick={() => {
        if (activeMethod !== method) goTo(method === 'code' ? 'email' : 'password');
      }}
      className={`flex-1 relative z-10 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer text-center ${activeMethod === method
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

  return (
    <div className="min-h-screen w-full bg-[#FAF8F5] dark:bg-[#070709] text-slate-900 dark:text-white flex flex-col justify-between transition-colors relative overflow-x-hidden font-sans">
      {/* Subtle Ambient Background Lighting */}
      <div className="absolute top-0 left-1/4 w-72 sm:w-96 h-72 sm:h-96 bg-orange-500/10 dark:bg-orange-500/15 rounded-full blur-3xl pointer-events-none -translate-y-1/2" />
      <div className="absolute bottom-0 right-1/4 w-72 sm:w-96 h-72 sm:h-96 bg-slate-400/10 dark:bg-indigo-500/10 rounded-full blur-3xl pointer-events-none translate-y-1/2" />

      {/* Top Navigation Header */}
      <header className="w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 sm:py-5 flex items-center justify-between z-20 relative">
        {/* Brand Left */}
        <button onClick={() => navigate('/')} className="cursor-pointer group flex items-center gap-1.5 select-none">
          <span className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white group-hover:text-[#EE6B50] transition-colors">
            Assign<span className="text-[#EE6B50] dark:text-[#FA795C]">X</span>
          </span>
        </button>

        {/* Right Actions: Back to Home + Theme Switcher */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white bg-white/80 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 shadow-2xs backdrop-blur-md transition-all cursor-pointer group"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span className="hidden sm:inline">Back to </span>
            <span>Home</span>
          </button>

          <button
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-white/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-amber-300 shadow-2xs hover:bg-white dark:hover:bg-white/10 backdrop-blur-md transition-all cursor-pointer"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-amber-300" /> : <Moon className="w-3.5 h-3.5 text-slate-700" />}
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-6 flex-1 flex items-center justify-center z-10 relative">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch max-w-5xl">

          {/* Left Column (Desktop): Creative Full-Card Typographic Statement */}
          <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-gradient-to-b from-slate-950 via-[#0F0F16] to-[#181116] text-white border border-slate-800/90 rounded-3xl p-8 lg:p-10 shadow-2xl relative overflow-hidden group">
            {/* Ambient Corner Lighting & Glow Accents */}
            <div className="absolute -top-24 -right-24 w-80 h-80 bg-[#EE6B50]/25 rounded-full blur-3xl pointer-events-none transition-transform duration-700 group-hover:scale-110" />
            <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-orange-600/20 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(238,107,80,0.08),transparent_60%)] pointer-events-none" />

            {/* Top Section: First Statement */}
            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 backdrop-blur-md mb-6">
                <span className="text-[11px] font-medium text-slate-300 tracking-wide">AssignX Platform</span>
              </div>

              <h2 className="text-3xl lg:text-[40px] xl:text-[44px] font-extrabold text-white tracking-tight leading-[1.1]">
                Get work <br />
                done.
              </h2>
            </div>

            {/* Center Decorative Divider */}
            <div className="relative z-10 my-4 flex items-center">
              <div className="h-px flex-1 bg-gradient-to-r from-white/15 via-white/5 to-transparent" />
              <div className="mx-3 w-1.5 h-1.5 rounded-full bg-[#FA795C]/60" />
              <div className="h-px flex-1 bg-gradient-to-l from-white/15 via-white/5 to-transparent" />
            </div>

            {/* Bottom Section: Second Statement with Signature Gradient */}
            <div className="relative z-10">
              <h2 className="text-3xl lg:text-[36px] xl:text-[40px] font-extrabold tracking-tight leading-[1.12] bg-gradient-to-r from-[#FF758F] via-[#FA795C] to-[#F6CF57] bg-clip-text text-transparent">
                Zero <br />
                management <br />
                headache.
              </h2>
            </div>
          </div>

          {/* Right Column: Client Auth Form Card */}
          <div className="col-span-1 lg:col-span-7 flex flex-col justify-center">
            <motion.div
              layout
              transition={{ duration: 0.35, ease: EASE }}
              className="bg-white/95 dark:bg-[#111116]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/10 rounded-2xl sm:rounded-3xl p-4.5 sm:p-7 lg:p-9 shadow-xl dark:shadow-2xl text-left relative overflow-hidden"
            >
              {/* Header Tab Switcher (Full Width Segmented Control) */}
              {showMethodTabs && (
                <div className="flex p-1 bg-slate-100 dark:bg-white/5 rounded-xl sm:rounded-2xl border border-slate-200/80 dark:border-white/10 mb-4 sm:mb-5 relative">
                  {methodTab('code', 'Email Code')}
                  {methodTab('password', 'Password')}
                </div>
              )}

              {/* Title and Subtitle */}
              <div className="mb-4 sm:mb-5">
                <h1 className="text-lg sm:text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
                  {title}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-normal leading-relaxed">
                  {subtitle}
                </p>
              </div>

              {/* Error / Notice Display */}
              <AnimatePresence>
                {!modalStep && error && (
                  <motion.div
                    key="err"
                    initial={{ opacity: 0, height: 0, y: -6 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="mb-3 sm:mb-4 overflow-hidden"
                    role="alert"
                  >
                    <ErrorBox message={error} />
                  </motion.div>
                )}
                {!modalStep && notice && !error && (
                  <motion.div
                    key="notice"
                    initial={{ opacity: 0, height: 0, y: -6 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="mb-3 sm:mb-4 overflow-hidden"
                    role="status"
                  >
                    <NoticeBox message={notice} />
                  </motion.div>
                )}
              </AnimatePresence>

              {cardStep === 'email' && (
                <motion.form layout transition={{ duration: 0.35, ease: EASE }} onSubmit={sendCode} className="space-y-3 sm:space-y-3.5" noValidate>
                  {emailField}
                  <motion.button layout transition={layoutTransition} type="submit" disabled={loading} className={primaryBtn}>
                    {loading ? <Spinner /> : (<><span>Email me a code</span><ArrowRight className="w-4 h-4" /></>)}
                  </motion.button>
                </motion.form>
              )}

              {cardStep === 'code' && (
                <motion.form layout transition={{ duration: 0.35, ease: EASE }} onSubmit={verifyCode} className="space-y-3 sm:space-y-3.5" noValidate>
                  <motion.div layout transition={layoutTransition}>
                    <label htmlFor="code" className={labelClass}>
                      Verification Code
                    </label>
                    <input
                      id="code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className={`${inputClass} text-center tracking-[0.4em] text-lg font-mono font-bold`}
                    />
                  </motion.div>
                  <motion.button layout transition={layoutTransition} type="submit" disabled={loading || code.length !== 6} className={primaryBtn}>
                    {loading ? <Spinner /> : (<><span>Continue</span><ArrowRight className="w-4 h-4" /></>)}
                  </motion.button>
                  <motion.div layout transition={layoutTransition} className="flex items-center justify-between pt-0.5">
                    <button type="button" onClick={() => goTo('email')} className={linkBtn}>
                      Change email
                    </button>
                    <button
                      type="button"
                      disabled={resendIn > 0 || loading}
                      onClick={() => sendCode()}
                      className={`${linkBtn} disabled:opacity-50 disabled:no-underline disabled:cursor-default`}
                    >
                      {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
                    </button>
                  </motion.div>
                </motion.form>
              )}

              {cardStep === 'register' && (
                <motion.form layout transition={{ duration: 0.35, ease: EASE }} onSubmit={register} className="space-y-3 sm:space-y-3.5" noValidate>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Signing up as <strong className="text-slate-800 dark:text-slate-200">{cleanEmail}</strong>
                  </p>
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    transition={{ duration: 0.3, ease: EASE }}
                    className="overflow-hidden"
                  >
                    <label htmlFor="fullName" className={labelClass}>
                      Full Name
                    </label>
                    <input
                      id="fullName"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Chen"
                      autoComplete="name"
                      maxLength={80}
                      required
                      className={inputClass}
                    />
                  </motion.div>
                  {passwordField('new-password')}
                  <motion.button layout transition={layoutTransition} type="submit" disabled={loading} className={primaryBtn}>
                    {loading ? <Spinner /> : (<><span>Create Client Account</span><ArrowRight className="w-4 h-4" /></>)}
                  </motion.button>
                  <p className="text-center">
                    <button type="button" onClick={() => goTo('email')} className={linkBtn}>
                      Use a different email
                    </button>
                  </p>
                </motion.form>
              )}

              {cardStep === 'password' && (
                <motion.form layout transition={{ duration: 0.35, ease: EASE }} onSubmit={signInWithPassword} className="space-y-3 sm:space-y-3.5" noValidate>
                  {emailField}
                  {passwordField('current-password')}

                  {/* Remember Me Checkbox */}
                  <motion.div layout transition={layoutTransition} className="flex items-center justify-between pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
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
                  </motion.div>

                  {/* Submit Button */}
                  <motion.button layout transition={layoutTransition} type="submit" disabled={loading} className={primaryBtn}>
                    {loading && !modalStep ? <Spinner /> : (<><span>Sign In to Dashboard</span><ArrowRight className="w-4 h-4" /></>)}
                  </motion.button>
                </motion.form>
              )}

              {cardStep === 'reset' && (
                <motion.form layout transition={{ duration: 0.35, ease: EASE }} onSubmit={resetPassword} className="space-y-3 sm:space-y-3.5" noValidate>
                  {passwordField('new-password', 'New Password')}
                  <motion.button layout transition={layoutTransition} type="submit" disabled={loading || !resetToken} className={primaryBtn}>
                    {loading ? <Spinner /> : (<><span>Save New Password</span><ArrowRight className="w-4 h-4" /></>)}
                  </motion.button>
                  {!resetToken && <p className="text-xs text-rose-600">This reset link is missing its token. Request a new one.</p>}
                </motion.form>
              )}

              {/* Terms Note */}
              <motion.p layout transition={layoutTransition} className="mt-3.5 sm:mt-4 text-[11px] text-center text-slate-400 font-normal leading-relaxed">
                By continuing, you agree to AssignX's{' '}
                <a href="#terms" className="underline hover:text-slate-600 dark:hover:text-slate-300">
                  Terms of Service
                </a>{' '}
                and{' '}
                <a href="#privacy" className="underline hover:text-slate-600 dark:hover:text-slate-300">
                  Privacy Policy
                </a>.
              </motion.p>
            </motion.div>
          </div>

        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 text-center text-[11px] text-slate-400 border-t border-slate-200/60 dark:border-white/5 z-10 relative flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Secure sign-in with optional two-step verification</span>
        </div>
        <div>
          &copy; {new Date().getFullYear()} AssignX. All rights reserved.
        </div>
      </footer>

      {/* Forgot Password Modal */}
      {step === 'forgot' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div role="dialog" aria-modal="true" aria-labelledby="forgot-title" className="bg-white dark:bg-[#15151A] rounded-2xl border border-slate-200 dark:border-white/10 p-6 max-w-md w-full shadow-2xl text-left">
            <h4 id="forgot-title" className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#EE6B50]" />
              <span>Reset your password</span>
            </h4>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Enter your work email address and we will send you a secure link to reset your account password.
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
                  {loading ? <Spinner small /> : <span>Send Reset Link</span>}
                </button>
              </form>
            )}

            <button type="button" onClick={() => goTo('password')} className={`mt-4 ${modalCloseBtn}`}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* Two-Factor Authentication Login Challenge Modal */}
      {step === 'two_factor' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div role="dialog" aria-modal="true" aria-labelledby="twofa-title" className="bg-white dark:bg-[#15151A] rounded-2xl border border-slate-200 dark:border-white/10 p-6 max-w-md w-full shadow-2xl text-left">
            <h4 id="twofa-title" className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#EE6B50]" />
              <span>Two-Factor Authentication</span>
            </h4>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Enter the 6-digit code from your authenticator app (or a backup code) to sign in to <strong className="text-slate-800 dark:text-slate-200">{cleanEmail}</strong>. The challenge expires after 5 minutes.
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
                value={code}
                onChange={(e) => setCode(e.target.value.trim())}
                placeholder="123456"
                className="w-full text-center tracking-widest text-lg font-mono font-bold px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50]"
              />
              <button type="submit" disabled={loading || code.length < 6} className={`${modalBtnBase} py-2.5`}>
                {loading ? <Spinner small /> : <span>Verify and Sign In</span>}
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
