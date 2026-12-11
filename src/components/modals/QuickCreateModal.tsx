/* ═══════════════════════════════════════════════════════════
   QuickCreateModal: landing page "Create Work" instant flow
   3-step modal: Describe + category, then timeline, then account.
   Signed in: steps 1-2, then POST /work/requests/quick.
   Signed out: step 3 takes name, email and password, confirms the
   email with a 6-digit code, creates the account and sends the request.
   ═══════════════════════════════════════════════════════════ */
import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useNavigation } from '../../context/NavigationContext';
import type { WorkCategory } from '../../types';
import { authService, errorMessage, userService, workService } from '../../services';
import { savePendingRequest } from '../../lib/pendingRequest';
import { CategoryIcon } from '../common/CategoryIcon';
import {
  X,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Bot,
  Briefcase,
  Calculator,
  Coins,
  Crown,
  TrendingUp,
  Building2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  User,
  CalendarDays,
  CheckCircle2,
  Clock,
  Mail,
  Palette,
  ShieldCheck,
  Smartphone,
  UtensilsCrossed,
  UserRound,
  Zap,
} from 'lucide-react';
import { localToday } from '../../lib/dates';
import { QUICK_BUDGETS, budgetFields } from '../../lib/budget';

interface QuickCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type Timeline = 'asap' | 'deadline' | 'flexible';
type IconType = React.ComponentType<{ size?: number; className?: string; color?: string }>;

const MIN_OUTCOME = 20;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const today = localToday;

const BUDGET_ICONS: Record<string, IconType> = { under_50k: Coins, '50k_1L': Briefcase, '1L_3L': TrendingUp, '3L_plus': Crown, estimate: Calculator };

const TIMELINE_OPTIONS: { id: Timeline; label: string; sub: string; icon: IconType }[] = [
  { id: 'asap', label: 'As soon as possible', sub: 'Fastest delivery we can plan', icon: Zap },
  { id: 'deadline', label: 'By a specific date', sub: 'Pick the date you need it by', icon: CalendarDays },
  { id: 'flexible', label: 'Flexible', sub: 'We suggest a date in the quote', icon: Clock },
];

const INSPIRATION_PILLS: { label: string; icon: IconType; prompt: string }[] = [
  {
    label: 'Restaurant Website',
    icon: UtensilsCrossed,
    prompt: 'I need a modern website for my restaurant with online table reservations, a menu showcase, and a photo gallery.',
  },
  {
    label: 'Mobile App MVP',
    icon: Smartphone,
    prompt: 'I need an iOS and Android mobile app MVP with user sign-in, a home feed, and push notifications.',
  },
  {
    label: 'AI Chatbot',
    icon: Bot,
    prompt: 'I need a customer support chatbot for our website that answers questions from our help articles.',
  },
  {
    label: 'Brand Identity',
    icon: Palette,
    prompt: 'I need a complete brand identity including logo, color palette, typography, and a brand guidelines document.',
  },
];

const STEP_TITLES = ['What do you need built?', 'Budget & timeline', 'Your details'];
const STEP_SUBS = ['Plain English is fine. No specs needed.', 'Rough numbers are okay. We quote before any payment.', 'Takes 30 seconds. No card needed.'];

const SuccessConfetti: React.FC = () => {
  const colors = ['#FA795C', '#6366F1', '#10B981', '#F59E0B', '#EC4899', '#3B82F6', '#D4F870'];
  const particles = Array.from({ length: 32 }, (_, i) => ({
    id: i,
    color: colors[i % colors.length],
    left: `${(i * 3.2) % 100}%`,
    animDelay: `${(i * 0.05) % 0.8}s`,
    size: 6 + (i % 5),
    isCircle: i % 3 === 0,
  }));

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
      {particles.map((p) => (
        <div
          key={p.id}
          style={{
            position: 'absolute',
            top: '-10px',
            left: p.left,
            width: `${p.size}px`,
            height: p.isCircle ? `${p.size}px` : `${p.size * 0.4}px`,
            background: p.color,
            borderRadius: p.isCircle ? '50%' : '2px',
            animation: `qcmConfettiFall 2.2s ${p.animDelay} ease-in both`,
            opacity: 0.85,
          }}
        />
      ))}
    </div>
  );
};

const StepDots: React.FC<{ step: number; total: number }> = ({ step, total }) => (
  <div style={{ display: 'flex', gap: '5px' }}>
    {Array.from({ length: total }, (_, i) => (
      <div
        key={i}
        className={i + 1 > step ? 'qcm-dot-idle' : undefined}
        style={{
          height: '8px',
          borderRadius: '99px',
          transition: 'all 0.3s',
          width: i + 1 < step ? '16px' : i + 1 === step ? '20px' : '8px',
          background: i + 1 < step ? '#10b981' : i + 1 === step ? '#FA795C' : '#e2e8f0',
        }}
      />
    ))}
  </div>
);

const sectionLabel: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.07em',
  color: '#94a3b8',
};

const primaryBtn = (disabled: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  padding: '11px 22px',
  borderRadius: 10,
  border: 'none',
  background: 'linear-gradient(135deg,#FA795C,#D95236)',
  color: '#fff',
  fontSize: 14,
  fontWeight: 700,
  cursor: disabled ? 'not-allowed' : 'pointer',
  transition: 'all 0.15s',
  boxShadow: '0 2px 8px rgba(250,121,92,0.35)',
  opacity: disabled ? 0.5 : 1,
});

export const QuickCreateModal: React.FC<QuickCreateModalProps> = ({ isOpen, onClose }) => {
  const { isLoggedIn, categories, rememberProject, completeSignIn } = useApp();
  const { navigate } = useNavigation();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  // Fixed when the modal opens, so the step count does not jump once the account is created.
  const [guest, setGuest] = useState(!isLoggedIn);
  const [account, setAccount] = useState({ fullName: '', email: '', password: '', companyName: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [outcome, setOutcome] = useState('');
  const [category, setCategory] = useState<WorkCategory>('WEBSITE_DEVELOPMENT');
  const [budgetId, setBudgetId] = useState('50k_1L');
  const [timeline, setTimeline] = useState<Timeline>('flexible');
  const [deadline, setDeadline] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);

  const overlayRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // The parent passes a new onClose on every render: keep the latest one in a ref so effects do not re-run.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Each time the modal opens, start again from step 1 (the typed brief is kept).
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setStep(1);
      setGuest(!isLoggedIn);
      setCodeSentTo(null);
      setCode('');
      setError(null);
      setSuccessId(null);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => (textareaRef.current ?? panelRef.current)?.focus(), 350);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  // After a signed-in submit, show the success state briefly, then open the request.
  useEffect(() => {
    if (!successId || !isOpen) return;
    const t = setTimeout(() => {
      onCloseRef.current();
      navigate(`/submitted/${encodeURIComponent(successId)}`);
    }, 1800);
    return () => clearTimeout(t);
  }, [successId, isOpen, navigate]);

  if (!isOpen) return null;

  const outcomeLen = outcome.trim().length;
  const canProceedStep1 = outcomeLen >= MIN_OUTCOME;
  const deadlineMissing = timeline === 'deadline' && (!deadline || deadline < today());

  const toStep2 = () => {
    if (!canProceedStep1) return setError(`Describe what you need in a sentence or two (at least ${MIN_OUTCOME} characters).`);
    setError(null);
    setStep(2);
  };

  const TOTAL = guest ? 3 : 2;
  const chosenBudget = (QUICK_BUDGETS.find((b) => b.id === budgetId) ?? QUICK_BUDGETS[1]).budget;
  const brief = () => ({
    outcomeDescription: outcome.trim(),
    category,
    timelineType: timeline,
    ...(timeline === 'deadline' ? { deadlineDate: deadline } : {}),
    budget: chosenBudget,
  });

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err, 'Could not send your request. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const createRequest = async () => {
    const { budget, ...rest } = brief();
    const project = await workService.quickCreate({ ...rest, ...budgetFields(budget) });
    rememberProject(project);
    setSuccessId(project.id);
  };

  // Step 2: signed-in visitors send now; visitors without an account go on to step 3.
  const fromStep2 = () => {
    if (deadlineMissing) return setError('Pick a date in the future.');
    setError(null);
    if (isLoggedIn) return void run(createRequest);
    setStep(3);
  };

  // Step 3.
  const cleanEmail = account.email.trim().toLowerCase();
  const canProceedStep3 = isLoggedIn
    ? true
    : codeSentTo
      ? /^\d{6}$/.test(code)
      : account.fullName.trim().length >= 2 && EMAIL_RE.test(cleanEmail) && account.password.length >= 8;

  const sendCode = () =>
    run(async () => {
      await authService.requestCode(cleanEmail, 'LOGIN');
      setCodeSentTo(cleanEmail);
      setCode('');
    });

  const fromStep3 = () => {
    // Signed in already (a retry after the request itself failed): just send it.
    if (isLoggedIn) return void run(createRequest);
    if (!codeSentTo) {
      if (account.fullName.trim().length < 2) return setError('Add your full name.');
      if (!EMAIL_RE.test(cleanEmail)) return setError('Enter a valid email address.');
      if (account.password.length < 8) return setError('Use at least 8 characters for your password.');
      return void sendCode();
    }
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code.');
    return void run(async () => {
      const res = await authService.verifyCode(codeSentTo, code, 'LOGIN');
      if (res.kind === 'two_factor') {
        // 2FA accounts finish signing in on the login page; the brief is kept for the create flow.
        goToLogin();
        return;
      }
      // An existing account is signed in by the code; a new email gets an account now.
      const user =
        res.kind === 'signed_in'
          ? res.user
          : await authService.register({ email: codeSentTo, fullName: account.fullName.trim(), password: account.password });
      completeSignIn(user);
      const company = account.companyName.trim();
      if (res.kind === 'needs_registration' && company) {
        await userService.updateCompany({ companyName: company }).catch(() => undefined);
      }
      await createRequest();
    });
  };

  const goToLogin = () => {
    if (outcomeLen >= MIN_OUTCOME) savePendingRequest(brief());
    onClose();
    navigate('/login?next=/create');
  };

  const optionButton = (opt: { id: string; label: string; sub: string; icon: IconType }, sel: boolean, pick: () => void) => {
    const OptIcon = opt.icon;
    return (
      <button
        key={opt.id}
        type="button"
        role="radio"
        aria-checked={sel}
        className={sel ? undefined : 'qcm-opt'}
        onClick={() => {
          pick();
          setError(null);
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '10px 12px',
          borderRadius: 10,
          border: `1.5px solid ${sel ? '#FA795C' : '#e2e8f0'}`,
          background: sel ? 'rgba(250,121,92,0.06)' : '#fafafa',
          cursor: 'pointer',
          transition: 'all 0.15s',
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div
            className={sel ? undefined : 'qcm-opt-icon'}
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: sel ? 'rgba(250,121,92,0.12)' : '#f1f5f9',
              color: sel ? '#FA795C' : '#64748b',
              flexShrink: 0,
              transition: 'all 0.15s',
            }}
          >
            <OptIcon size={14} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="qcm-strong" style={{ fontSize: 13, fontWeight: 700, color: sel ? '#0f172a' : '#1e293b', lineHeight: 1.25 }}>
              {opt.label}
            </div>
            <div style={{ fontSize: 11, color: sel ? '#64748b' : '#94a3b8', lineHeight: 1.25 }}>{opt.sub}</div>
          </div>
        </div>
        <div
          style={{
            width: 16,
            height: 16,
            borderRadius: '50%',
            border: `2px solid ${sel ? '#FA795C' : '#cbd5e1'}`,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.15s',
          }}
        >
          {sel && <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#FA795C' }} />}
        </div>
      </button>
    );
  };


  return (
    <>
      <style>{`
        @keyframes qcmOverlayIn { from { opacity:0; } to { opacity:1; } }
        @keyframes qcmPanelIn { from { opacity:0; transform:scale(0.93) translateY(18px); } to { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes qcmConfettiFall { 0%{transform:translateY(-10px) rotate(0deg);opacity:1} 100%{transform:translateY(420px) rotate(540deg);opacity:0} }
        @keyframes qcmSuccessRing { from{transform:scale(0);opacity:0} to{transform:scale(1);opacity:1} }
        @keyframes qcmSuccessIcon { from{transform:scale(0) rotate(-90deg);opacity:0} to{transform:scale(1) rotate(0);opacity:1} }
        @keyframes qcmSpin { to { transform:rotate(360deg); } }
        @keyframes qcmPulse { 0%,100%{opacity:0.6} 50%{opacity:1} }
        @keyframes qcmSlideIn { from{opacity:0;transform:translateX(22px)} to{opacity:1;transform:translateX(0)} }
        .qcm-slide-in { animation: qcmSlideIn 0.25s ease both; }
        .qcm-panel::-webkit-scrollbar { width:5px; }
        .qcm-panel::-webkit-scrollbar-thumb { background:#e2e8f0; border-radius:99px; }
        .qcm-grid2 { display:grid; grid-template-columns: 1fr 1fr; gap: 20px; }
        @media (max-width: 640px) { .qcm-grid2 { grid-template-columns: 1fr; } }

        /* Dark mode: the panel uses inline light colours, the .dark class on the root adjusts them */
        .dark .qcm-panel { background: #0F1117 !important; box-shadow: 0 32px 80px -12px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.07) !important; }
        .dark .qcm-panel::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); }
        .dark .qcm-h2, .dark .qcm-strong { color: #f1f5f9 !important; }
        .dark .qcm-p { color: #94a3b8 !important; }
        .dark .qcm-close { background: rgba(255,255,255,0.05) !important; border-color: rgba(255,255,255,0.1) !important; color: #94a3b8 !important; }
        .dark .qcm-close:hover { color: #fff !important; }
        .dark .qcm-field { background: #161922 !important; color: #f1f5f9 !important; }
        .dark .qcm-field.qcm-idle { border-color: rgba(255,255,255,0.1) !important; }
        .dark .qcm-field::placeholder { color: #64748b; }
        .dark .qcm-opt { background: rgba(255,255,255,0.03) !important; border-color: rgba(255,255,255,0.1) !important; color: #cbd5e1 !important; }
        .dark .qcm-opt:hover { border-color: rgba(250,121,92,0.5) !important; color: #FA795C !important; }
        .dark .qcm-opt-icon { background: rgba(255,255,255,0.06) !important; color: #94a3b8 !important; }
        .dark .qcm-cat-sel { background: rgba(255,255,255,0.06) !important; }
        .dark .qcm-soft { background: rgba(255,255,255,0.03) !important; border-color: rgba(255,255,255,0.08) !important; color: #94a3b8 !important; }
        .dark .qcm-green { background: rgba(16,185,129,0.1) !important; border-color: rgba(16,185,129,0.3) !important; color: #6ee7b7 !important; }
        .dark .qcm-error { background: rgba(239,68,68,0.1) !important; border-color: rgba(239,68,68,0.3) !important; color: #fca5a5 !important; }
        .dark .qcm-divider { border-color: rgba(255,255,255,0.07) !important; }
        .dark .qcm-track, .dark .qcm-dot-idle { background: rgba(255,255,255,0.1) !important; }
        .dark .qcm-back { background: rgba(255,255,255,0.04) !important; border-color: rgba(255,255,255,0.1) !important; color: #cbd5e1 !important; }
        .dark .qcm-ring { background: rgba(16,185,129,0.12) !important; border-color: rgba(16,185,129,0.35) !important; }
      `}</style>

      {/* Overlay */}
      <div
        ref={overlayRef}
        onMouseDown={(e) => {
          if (e.target === overlayRef.current) onClose();
        }}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1000,
          background: 'rgba(0,0,0,0.58)',
          backdropFilter: 'blur(9px)',
          WebkitBackdropFilter: 'blur(9px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
          animation: 'qcmOverlayIn 0.25s ease',
        }}
      >
        {/* Panel */}
        <div
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="qcm-title"
          className="qcm-panel"
          style={{
            position: 'relative',
            background: '#fff',
            borderRadius: '24px',
            width: '100%',
            maxWidth: '860px',
            minHeight: '480px',
            maxHeight: '92vh',
            overflowX: 'hidden',
            overflowY: 'auto',
            outline: 'none',
            boxShadow: '0 32px 80px -12px rgba(0,0,0,0.28), 0 0 0 1px rgba(0,0,0,0.06)',
            animation: 'qcmPanelIn 0.3s cubic-bezier(0.34,1.56,0.64,1)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* Close */}
          <button
            onClick={onClose}
            aria-label="Close"
            className="qcm-close"
            style={{
              position: 'absolute',
              top: 16,
              right: 16,
              zIndex: 10,
              width: 32,
              height: 32,
              borderRadius: '50%',
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
              color: '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#f1f5f9';
              e.currentTarget.style.color = '#0f172a';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = '#f8fafc';
              e.currentTarget.style.color = '#64748b';
            }}
          >
            <X size={17} />
          </button>

          {/* ── SUCCESS STATE ── */}
          {successId && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: '52px 32px',
                gap: 16,
                position: 'relative',
                overflow: 'hidden',
                minHeight: '380px',
                flex: 1,
              }}
            >
              <SuccessConfetti />
              <div
                className="qcm-ring"
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg,#DCFCE7,#f0fdf4)',
                  border: '2px solid #bbf7d0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  animation: 'qcmSuccessRing 0.5s cubic-bezier(0.34,1.56,0.64,1) both',
                  zIndex: 1,
                }}
              >
                <CheckCircle2 size={40} style={{ color: '#10b981', animation: 'qcmSuccessIcon 0.4s 0.2s ease both' }} />
              </div>
              <h2 id="qcm-title" className="qcm-h2" style={{ fontSize: 26, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', margin: 0, zIndex: 1 }}>
                Request submitted
              </h2>
              <p className="qcm-p" style={{ fontSize: 14.5, color: '#64748b', maxWidth: 360, lineHeight: 1.6, margin: 0, zIndex: 1 }}>
                Your Coordinator will review your brief and send you one fixed quote.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', zIndex: 1 }}>
                {[
                  <>
                    <UserRound size={13} /> Coordinator reviews your brief
                  </>,
                  <>
                    <ShieldCheck size={13} /> You pay only if you accept the quote
                  </>,
                ].map((tag, i) => (
                  <span
                    key={i}
                    className="qcm-green"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: 12,
                      fontWeight: 600,
                      color: '#10b981',
                      padding: '5px 12px',
                      borderRadius: 99,
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <p style={{ fontSize: 12.5, color: '#94a3b8', margin: 0, zIndex: 1, animation: 'qcmPulse 1.5s ease-in-out infinite' }}>Opening your request...</p>
            </div>
          )}

          {/* ── NORMAL FLOW ── */}
          {!successId && (
            <>
              {/* Header */}
              <div style={{ padding: '28px 28px 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '3px 10px',
                      borderRadius: 99,
                      background: 'rgba(250,121,92,0.08)',
                      border: '1px solid rgba(250,121,92,0.25)',
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#FA795C',
                      marginBottom: 8,
                      letterSpacing: '0.03em',
                    }}
                  >
                    AssignX
                  </div>
                  <h2
                    id="qcm-title"
                    className="qcm-h2"
                    style={{ fontSize: 21, fontWeight: 700, color: '#0f172a', letterSpacing: '-0.02em', lineHeight: 1.2, margin: '0 0 4px' }}
                  >
                    {STEP_TITLES[step - 1]}
                  </h2>
                  <p className="qcm-p" style={{ fontSize: 13, color: '#64748b', margin: 0, lineHeight: 1.5 }}>
                    {STEP_SUBS[step - 1]}
                  </p>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, paddingTop: 4, flexShrink: 0, paddingRight: 36 }}>
                  <StepDots step={step} total={TOTAL} />
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', whiteSpace: 'nowrap' }}>
                    Step {step} of {TOTAL}
                  </span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="qcm-track" style={{ height: 3, background: '#f1f5f9', margin: '18px 28px 0', borderRadius: 99, overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    background: 'linear-gradient(90deg,#FA795C,#6366F1)',
                    borderRadius: 99,
                    transition: 'width 0.4s cubic-bezier(0.4,0,0.2,1)',
                    width: `${(step / TOTAL) * 100}%`,
                  }}
                />
              </div>

              {/* Body */}
              <div className="qcm-slide-in" key={step} style={{ padding: '20px 28px 4px', flex: 1 }}>
                {error && (
                  <div
                    role="alert"
                    className="qcm-error"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 12.5,
                      color: '#b91c1c',
                      padding: '9px 12px',
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      borderRadius: 10,
                      lineHeight: 1.4,
                      marginBottom: 13,
                    }}
                  >
                    <AlertCircle size={15} style={{ flexShrink: 0 }} />
                    <span>{error}</span>
                  </div>
                )}

                {/* ── STEP 1 ── */}
                {step === 1 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                    {/* Inspiration pills */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8' }}>Try:</span>
                      {INSPIRATION_PILLS.map(({ label, icon: PillIcon, prompt }) => (
                        <button
                          key={label}
                          type="button"
                          className="qcm-opt"
                          onClick={() => {
                            setOutcome(prompt);
                            setError(null);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: 12,
                            fontWeight: 600,
                            color: '#475569',
                            background: '#f1f5f9',
                            border: '1px solid #e2e8f0',
                            borderRadius: 99,
                            padding: '4px 11px',
                            cursor: 'pointer',
                            transition: 'all 0.15s',
                            whiteSpace: 'nowrap',
                          }}
                          onMouseEnter={(e) => {
                            const b = e.currentTarget;
                            b.style.background = 'rgba(250,121,92,0.08)';
                            b.style.borderColor = 'rgba(250,121,92,0.5)';
                            b.style.color = '#FA795C';
                          }}
                          onMouseLeave={(e) => {
                            const b = e.currentTarget;
                            b.style.background = '#f1f5f9';
                            b.style.borderColor = '#e2e8f0';
                            b.style.color = '#475569';
                          }}
                        >
                          <PillIcon size={12} />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>

                    {/* Textarea */}
                    <div style={{ position: 'relative' }}>
                      <label htmlFor="qcm-outcome" className="sr-only">
                        What you need
                      </label>
                      <textarea
                        id="qcm-outcome"
                        ref={textareaRef}
                        className={`qcm-field${canProceedStep1 ? '' : ' qcm-idle'}`}
                        value={outcome}
                        maxLength={5000}
                        onChange={(e) => setOutcome(e.target.value)}
                        placeholder="e.g. A website for my restaurant where customers can see the menu and book a table..."
                        rows={4}
                        style={{
                          width: '100%',
                          minHeight: 110,
                          resize: 'vertical',
                          border: `1.5px solid ${canProceedStep1 ? '#10b981' : '#e2e8f0'}`,
                          borderRadius: 14,
                          padding: '13px 16px 28px',
                          fontSize: 14,
                          lineHeight: 1.6,
                          color: '#0f172a',
                          background: '#fafafa',
                          fontFamily: 'inherit',
                          outline: 'none',
                          transition: 'border-color 0.2s, box-shadow 0.2s',
                          boxSizing: 'border-box',
                        }}
                        onFocus={(e) => {
                          if (!canProceedStep1) {
                            e.target.style.borderColor = '#FA795C';
                            e.target.style.boxShadow = '0 0 0 3px rgba(250,121,92,0.12)';
                          }
                        }}
                        onBlur={(e) => {
                          e.target.style.boxShadow = 'none';
                          if (!canProceedStep1) e.target.style.borderColor = '#e2e8f0';
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          bottom: 10,
                          right: 12,
                          fontSize: 11,
                          color: canProceedStep1 ? '#10b981' : '#94a3b8',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 3,
                          transition: 'color 0.2s',
                        }}
                      >
                        {canProceedStep1 ? (
                          <>
                            <CheckCircle2 size={11} /> Looks good!
                          </>
                        ) : (
                          `${Math.max(0, MIN_OUTCOME - outcomeLen)} more chars to continue`
                        )}
                      </div>
                    </div>

                    {/* Category */}
                    <span style={{ ...sectionLabel, fontSize: 12 }}>Category</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: -6 }} role="radiogroup" aria-label="Category">
                      {categories.map((c) => {
                        const sel = category === c.value;
                        return (
                          <button
                            key={c.value}
                            type="button"
                            role="radio"
                            aria-checked={sel}
                            className={sel ? 'qcm-cat-sel' : 'qcm-opt'}
                            onClick={() => setCategory(c.value)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '6px 12px',
                              borderRadius: 99,
                              border: `1.5px solid ${sel ? c.color : '#e2e8f0'}`,
                              background: sel ? c.bgColor : '#f8fafc',
                              color: sel ? c.color : '#475569',
                              fontSize: 12.5,
                              fontWeight: 600,
                              cursor: 'pointer',
                              transition: 'all 0.15s',
                            }}
                          >
                            <CategoryIcon category={c.value} size={14} />
                            <span>{c.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* How it works note (replaces the old social proof strip) */}
                    <div
                      className="qcm-soft"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 14px',
                        background: '#f8fafc',
                        border: '1px solid #f1f5f9',
                        borderRadius: 12,
                        marginTop: 2,
                        fontSize: 12.5,
                        color: '#64748b',
                      }}
                    >
                      <span
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: 'rgba(250,121,92,0.1)',
                          color: '#FA795C',
                          flexShrink: 0,
                        }}
                      >
                        <ShieldCheck size={14} />
                      </span>
                      <span>
                        <strong className="qcm-strong" style={{ color: '#0f172a' }}>
                          One fixed quote.
                        </strong>{' '}
                        A Coordinator reviews your brief and you pay only if you accept.
                      </span>
                    </div>
                  </div>
                )}

                {/* ── STEP 2: side-by-side 2-col layout ── */}
                {step === 2 && (
                  <div className="qcm-grid2">
                    {/* LEFT: Budget */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }} role="radiogroup" aria-label="Budget">
                      <span style={sectionLabel}>Budget</span>
                      {QUICK_BUDGETS.map((b) =>
                        optionButton({ id: b.id, label: b.label, sub: b.sub, icon: BUDGET_ICONS[b.id] ?? Coins }, budgetId === b.id, () => setBudgetId(b.id)),
                      )}
                    </div>

                    {/* RIGHT: Timeline + fixed quote note */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }} role="radiogroup" aria-label="Timeline">
                      <span style={sectionLabel}>Timeline</span>
                      {TIMELINE_OPTIONS.map((o) => optionButton(o, timeline === o.id, () => setTimeline(o.id)))}
                      {timeline === 'deadline' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 4 }}>
                          <label htmlFor="qcm-deadline" style={{ fontSize: 12, fontWeight: 700, color: '#475569' }} className="qcm-strong">
                            Needed by
                          </label>
                          <input
                            id="qcm-deadline"
                            type="date"
                            min={today()}
                            value={deadline}
                            onChange={(e) => {
                              setDeadline(e.target.value);
                              setError(null);
                            }}
                            className="qcm-field qcm-idle"
                            style={{
                              width: '100%',
                              height: 42,
                              padding: '0 12px',
                              border: '1.5px solid #e2e8f0',
                              borderRadius: 10,
                              background: '#fafafa',
                              fontSize: 14,
                              color: '#0f172a',
                              fontFamily: 'inherit',
                              outline: 'none',
                              boxSizing: 'border-box',
                            }}
                          />
                        </div>
                      )}

                      <div
                        className="qcm-green"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          fontSize: 12,
                          color: '#047857',
                          padding: '9px 12px',
                          background: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          borderRadius: 10,
                          lineHeight: 1.4,
                          marginTop: 3,
                        }}
                      >
                        <ShieldCheck size={16} style={{ color: '#10b981', flexShrink: 0 }} />
                        <span>You get one fixed quote from AssignX. You pay only if you accept it.</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── STEP 3 ── */}
                {step === 3 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                    {isLoggedIn && !codeSentTo ? (
                      <div className="qcm-soft" style={softBox}>
                        <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0 }} />
                        <span>You are signed in. Send your request to finish.</span>
                      </div>
                    ) : codeSentTo ? (
                      <>
                        <div className="qcm-soft" style={softBox}>
                          <Mail size={16} style={{ color: '#FA795C', flexShrink: 0 }} />
                          <span>
                            We sent a 6-digit code to <strong className="qcm-strong" style={{ color: '#0f172a' }}>{codeSentTo}</strong>. It confirms your email before we create the account.
                          </span>
                        </div>
                        <FieldInput
                          label="Verification code"
                          icon={<KeyRound size={15} style={{ color: '#94a3b8' }} />}
                          type="text"
                          placeholder="123456"
                          value={code}
                          onChange={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                          autoComplete="one-time-code"
                          inputMode="numeric"
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                          <button type="button" onClick={() => { setCodeSentTo(null); setCode(''); setError(null); }} style={linkBtn}>
                            Change details
                          </button>
                          <button type="button" disabled={busy} onClick={() => void sendCode()} style={linkBtn}>
                            Send a new code
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Login nudge */}
                        <div className="qcm-soft" style={{ fontSize: 13, color: '#64748b', padding: '9px 14px', background: '#f8fafc', border: '1px solid #f1f5f9', borderRadius: 10, textAlign: 'center' }}>
                          Have an account?{' '}
                          <button type="button" onClick={goToLogin} style={{ ...linkBtn, fontSize: 'inherit' }}>
                            Log in <ArrowRight size={12} style={{ display: 'inline', verticalAlign: '-1px' }} />
                          </button>
                        </div>

                        <FieldInput label="Your full name" icon={<User size={15} style={{ color: '#94a3b8' }} />} type="text" placeholder="Alex Johnson" value={account.fullName} onChange={(v) => setAccount((p) => ({ ...p, fullName: v }))} autoComplete="name" />
                        <FieldInput label="Work email" icon={<Mail size={15} style={{ color: '#94a3b8' }} />} type="email" placeholder="alex@company.com" value={account.email} onChange={(v) => setAccount((p) => ({ ...p, email: v }))} autoComplete="email" />

                        {/* Password */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <label htmlFor="qcm-password" className="qcm-p" style={{ fontSize: 12.5, fontWeight: 700, color: '#475569', letterSpacing: '0.01em' }}>Password</label>
                          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <span style={{ position: 'absolute', left: 13, pointerEvents: 'none' }}><Lock size={15} style={{ color: '#94a3b8' }} /></span>
                            <input
                              id="qcm-password"
                              type={showPassword ? 'text' : 'password'}
                              placeholder="At least 8 characters"
                              value={account.password}
                              onChange={(e) => setAccount((p) => ({ ...p, password: e.target.value }))}
                              autoComplete="new-password"
                              className="qcm-field qcm-idle"
                              style={{ ...fieldStyle, padding: '0 42px 0 38px' }}
                            />
                            <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)} tabIndex={-1} style={{ position: 'absolute', right: 12, background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: 4 }}>
                              {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                            </button>
                          </div>
                          {account.password.length > 0 && account.password.length < 8 && (
                            <p style={{ fontSize: 11.5, color: '#ef4444', margin: 0 }}>Password must be at least 8 characters</p>
                          )}
                        </div>

                        {/* Optional company */}
                        <button type="button" onClick={() => setShowOptional((v) => !v)} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 600, color: '#94a3b8', background: 'none', border: 'none', cursor: 'pointer', padding: 0, transition: 'color 0.15s' }}>
                          {showOptional ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          Company name (optional)
                        </button>
                        {showOptional && (
                          <FieldInput label="" icon={<Building2 size={15} style={{ color: '#94a3b8' }} />} type="text" placeholder="Acme Corp" value={account.companyName} onChange={(v) => setAccount((p) => ({ ...p, companyName: v }))} autoComplete="organization" />
                        )}

                        {/* Trust badges */}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {[<><ShieldCheck size={12} /> One fixed quote</>, <><Lock size={12} /> No spam</>, <><Zap size={12} /> Free to ask</>].map((content, i) => (
                            <span key={i} className="qcm-soft" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, fontWeight: 600, color: '#64748b', padding: '4px 10px', borderRadius: 99, background: '#f1f5f9', border: '1px solid #e2e8f0' }}>{content}</span>
                          ))}
                        </div>

                        <p style={{ fontSize: 11.5, color: '#94a3b8', textAlign: 'center', margin: 0, lineHeight: 1.6 }}>
                          By continuing you agree to AssignX&apos;s{' '}
                          <a href="#terms" style={{ color: '#FA795C', textDecoration: 'none', fontWeight: 600 }}>Terms</a> and{' '}
                          <a href="#privacy" style={{ color: '#FA795C', textDecoration: 'none', fontWeight: 600 }}>Privacy Policy</a>.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div
                className="qcm-divider"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px 28px 20px',
                  borderTop: '1px solid #f1f5f9',
                  marginTop: 8,
                  gap: 12,
                }}
              >
                {step > 1 ? (
                  <button
                    type="button"
                    className="qcm-back"
                    onClick={() => {
                      setError(null);
                      setStep((n) => (n === 3 ? 2 : 1));
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '10px 18px',
                      borderRadius: 10,
                      border: '1.5px solid #e2e8f0',
                      background: '#f8fafc',
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: '#475569',
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                  >
                    <ArrowLeft size={15} /> Back
                  </button>
                ) : (
                  <div />
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {step === 1 && (
                    <button type="button" disabled={!canProceedStep1} onClick={toStep2} style={primaryBtn(!canProceedStep1)}>
                      Continue <ArrowRight size={15} />
                    </button>
                  )}
                  {step === 2 && (
                    <button type="button" disabled={busy} onClick={fromStep2} style={{ ...primaryBtn(busy), ...(guest ? {} : { minWidth: 200 }) }}>
                      {busy ? (
                        <>
                          <span
                            style={{
                              width: 15,
                              height: 15,
                              borderRadius: '50%',
                              border: '2px solid rgba(255,255,255,0.35)',
                              borderTopColor: '#fff',
                              animation: 'qcmSpin 0.7s linear infinite',
                              flexShrink: 0,
                            }}
                          />
                          Submitting...
                        </>
                      ) : guest ? (
                        <>
                          Continue <ArrowRight size={15} />
                        </>
                      ) : (
                        <>
                          Submit Request <ArrowRight size={15} />
                        </>
                      )}
                    </button>
                  )}
                  {step === 3 && (
                    <button type="button" disabled={busy || !canProceedStep3} onClick={fromStep3} style={{ ...primaryBtn(busy || !canProceedStep3), minWidth: 200 }}>
                      {busy ? (
                        <>
                          <span
                            style={{
                              width: 15,
                              height: 15,
                              borderRadius: '50%',
                              border: '2px solid rgba(255,255,255,0.35)',
                              borderTopColor: '#fff',
                              animation: 'qcmSpin 0.7s linear infinite',
                              flexShrink: 0,
                            }}
                          />
                          Submitting...
                        </>
                      ) : isLoggedIn ? (
                        <>Submit Request</>
                      ) : codeSentTo ? (
                        <>Verify &amp; Submit</>
                      ) : (
                        <>Submit &amp; Create Account</>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

const softBox: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 12.5,
  color: '#64748b',
  padding: '9px 12px',
  background: '#f8fafc',
  border: '1px solid #f1f5f9',
  borderRadius: 10,
  lineHeight: 1.45,
};

const linkBtn: React.CSSProperties = {
  fontWeight: 700,
  fontSize: 12.5,
  color: '#FA795C',
  cursor: 'pointer',
  background: 'none',
  border: 'none',
  padding: 0,
  transition: 'opacity 0.15s',
};

const fieldStyle: React.CSSProperties = {
  width: '100%',
  height: 44,
  padding: '0 14px 0 38px',
  border: '1.5px solid #e2e8f0',
  borderRadius: 12,
  background: '#fafafa',
  fontSize: 14,
  color: '#0f172a',
  fontFamily: 'inherit',
  outline: 'none',
  transition: 'all 0.2s',
  boxSizing: 'border-box',
};

// ── Reusable inline field ──────────────────────────────────
const FieldInput: React.FC<{
  label: string;
  icon: React.ReactNode;
  type: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
}> = ({ label, icon, type, placeholder, value, onChange, autoComplete, inputMode }) => {
  const id = React.useId();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      {label && (
        <label htmlFor={id} className="qcm-p" style={{ fontSize: 12.5, fontWeight: 700, color: '#475569', letterSpacing: '0.01em' }}>
          {label}
        </label>
      )}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <span style={{ position: 'absolute', left: 13, pointerEvents: 'none' }}>{icon}</span>
        <input
          id={id}
          type={type}
          placeholder={placeholder}
          aria-label={label || placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          inputMode={inputMode}
          className="qcm-field qcm-idle"
          style={fieldStyle}
        />
      </div>
    </div>
  );
};
