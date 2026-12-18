/*
 * AssignX Marketing Homepage (PRD Section 7):
 * Navigation, Hero with inline submission, 4-step How it works, Categories,
 * Why not freelancers, Human plus AI, Trust section, Final CTA, and Footer.
 * No fabricated testimonials, ratings, logo clouds, academic work, or prices.
 */
import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Eye, FileCheck2, Lock, Menu, Moon, RefreshCw, ShieldCheck, Sun, X } from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { FiverrHeroSection } from '../components/landing/FiverrHeroSection';
import { WorkCategoriesShowcase } from '../components/landing/WorkCategoriesShowcase';
import { ScrollBlurSection } from '../components/landing/ScrollBlurSection';
import { BackgroundMesh } from '../components/landing/BackgroundMesh';
import { PublicFooter } from '../components/common/PublicFooter';

const FREELANCER_PAIN_POINTS = [
  'Sorting through bids',
  'Vetting strangers',
  'Chasing for updates',
  'Haggling over price',
  'Guessing whether the work is any good',
];

const SIX_BENEFITS = [
  {
    title: 'Speaks your language',
    copy: 'Talk to your coordinator in the language you are comfortable in.',
  },
  {
    title: 'One point of contact',
    copy: 'One person handles everything. No juggling profiles.',
  },
  {
    title: 'Quality is their job',
    copy: 'A supervisor checks the work before you ever see it.',
  },
  {
    title: 'One fixed price',
    copy: 'A single upfront quote. No bidding, no surprises.',
  },
  {
    title: 'Refunds when we fall short',
    copy: 'If the work misses the agreed brief, you can get a partial or full refund under our Refund Policy.',
  },
  {
    title: 'Delivery you can plan around',
    copy: 'Every quote comes with a delivery time we commit to.',
  },
];

const WORKSPACE_PANELS = [
  {
    icon: FileCheck2,
    title: 'Your fixed quote',
    copy: 'See one price and a delivery time, then pay online when you are ready.',
  },
  {
    icon: Eye,
    title: 'Progress and chat',
    copy: 'Follow the work as it moves and talk to your Coordinator in one thread.',
  },
  {
    icon: ShieldCheck,
    title: 'Checked delivery',
    copy: 'Review the delivery, ask for a revision, or approve to unlock your final files.',
  },
];

const HUMAN_PLUS_AI_ROWS = [
  {
    justAi: 'A fast first draft',
    assignx: "A specialist's real skill and experience",
  },
  {
    justAi: 'You fact-check it yourself',
    assignx: 'AI used as a tool, never a shortcut',
  },
  {
    justAi: 'You are on the hook if it is wrong',
    assignx: 'Checked by a supervisor before you see it',
  },
];

const TRUST_CARDS = [
  {
    icon: Eye,
    title: 'Live progress',
    copy: 'Watch your work happen. Track progress in your dashboard and suggest changes while it is being done.',
  },
  {
    icon: ShieldCheck,
    title: 'Coordinator-checked',
    copy: 'Nothing reaches you unreviewed. A Coordinator checks every file.',
  },
  {
    icon: RefreshCw,
    title: 'Three revisions included',
    copy: 'Not what you wanted? Send it back. Three revisions included.',
  },
  {
    icon: CheckCircle2,
    title: 'Refunds when we fall short',
    copy: 'If the work misses the agreed brief, you can get a partial or full refund under our Refund Policy.',
  },
  {
    icon: Lock,
    title: 'Confidential',
    copy: 'Your work and your identity stay private.',
  },
  {
    icon: FileCheck2,
    title: 'Quality report',
    copy: 'Written work is delivered with an originality and AI-detection report.',
  },
];

export const LandingPage: React.FC = () => {
  const { navigate } = useNavigation();
  const { isLoggedIn } = useApp();
  const { isDark, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 15);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="min-h-screen w-full bg-[#FAF8F5] dark:bg-[#07070A] text-slate-900 dark:text-slate-100 font-sans overflow-x-clip relative isolate transition-colors">
      <BackgroundMesh />

      {/* 1. Navigation */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 w-full transition-colors ${
          isScrolled
            ? 'bg-[#FAF8F5]/95 dark:bg-[#07070A]/95 backdrop-blur-md shadow-xs border-b border-stone-200/80 dark:border-zinc-800'
            : 'bg-transparent'
        }`}
      >
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="min-h-[44px] inline-flex items-center text-2xl font-bold tracking-tight text-slate-950 dark:text-white cursor-pointer"
          >
            Assign<span className="text-[#EE6B50]">X</span>
          </button>

          <nav aria-label="Marketing navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
            <a
              href="/how-it-works"
              onClick={(e) => {
                e.preventDefault();
                navigate('/how-it-works');
              }}
              className="min-h-[44px] inline-flex items-center text-slate-700 dark:text-zinc-200 hover:text-[#D95236] dark:hover:text-white transition-colors"
            >
              How it works
            </a>
            <a
              href="/services"
              onClick={(e) => {
                e.preventDefault();
                navigate('/services');
              }}
              className="min-h-[44px] inline-flex items-center text-slate-700 dark:text-zinc-200 hover:text-[#D95236] dark:hover:text-white transition-colors"
            >
              Services
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                navigate('/contact');
              }}
              className="min-h-[44px] inline-flex items-center text-slate-700 dark:text-zinc-200 hover:text-[#D95236] dark:hover:text-white transition-colors"
            >
              Contact
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-amber-300 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isLoggedIn ? (
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="min-h-[44px] px-5 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
              >
                <span>Go to dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-800 dark:text-zinc-200 hover:text-[#D95236] cursor-pointer"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/create')}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold hover:brightness-105 cursor-pointer shadow-xs"
                >
                  Start a task
                </button>
              </>
            )}
          </div>

          <div className="flex md:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(isLoggedIn ? '/dashboard' : '/create')}
              className="min-h-[44px] px-4 py-2 rounded-full bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-xs font-semibold cursor-pointer"
            >
              {isLoggedIn ? 'Dashboard' : 'Start task'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-white cursor-pointer"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-b border-stone-200 dark:border-zinc-800 bg-[#FAF8F5] dark:bg-[#0D0D12] px-4 py-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                navigate('/how-it-works');
              }}
              className="min-h-[44px] text-left px-3 py-2 rounded-xl text-sm font-semibold text-slate-800 dark:text-zinc-200"
            >
              How it works
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                navigate('/services');
              }}
              className="min-h-[44px] text-left px-3 py-2 rounded-xl text-sm font-semibold text-slate-800 dark:text-zinc-200"
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                navigate('/contact');
              }}
              className="min-h-[44px] text-left px-3 py-2 rounded-xl text-sm font-semibold text-slate-800 dark:text-zinc-200"
            >
              Contact
            </button>
            <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={toggleTheme}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-semibold flex items-center gap-2"
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
                <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate(isLoggedIn ? '/dashboard' : '/login');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold"
              >
                {isLoggedIn ? 'Go to dashboard' : 'Sign in'}
              </button>
            </div>
          </div>
        )}
      </header>

      <div className="h-16 w-full shrink-0" aria-hidden="true" />

      {/* 2. Hero with inline submission */}
      <ScrollBlurSection id="overview" maxScale={1.02} maxBlur={4} minOpacity={0.6}>
        <FiverrHeroSection />
      </ScrollBlurSection>

      {/* 3. How it works (4 steps, PRD 7.2) */}
      <section id="how-it-works" className="py-10 sm:py-14 w-full border-t border-slate-200/60 dark:border-zinc-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-[#D4F870] text-slate-950">
              How it works
            </span>
            <h2 className="mt-3 text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white tracking-tight">
              Four steps from task to finished files
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-zinc-300">
              No browsing profiles or comparing proposals. Your Coordinator manages every step.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                step: '01',
                title: 'Describe your task',
                copy: 'Answer a few category questions and attach reference files before creating an account.',
              },
              {
                step: '02',
                title: 'Receive one fixed quote',
                copy: 'A Coordinator reviews your brief and sends one upfront price with a committed delivery time.',
              },
              {
                step: '03',
                title: 'Pay and track progress',
                copy: 'Pay in full before work starts. Watch live updates and message your Coordinator anytime.',
              },
              {
                step: '04',
                title: 'Approve and download',
                copy: 'Review your supervisor-checked deliverable, request up to three free revisions, and approve.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="p-5 rounded-2xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 shadow-2xs"
              >
                <span className="text-xs font-bold font-mono text-[#D95236] dark:text-[#FA795C]">{item.step}</span>
                <h3 className="mt-2 text-base font-bold text-slate-950 dark:text-white">{item.title}</h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                  {item.copy}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Categories */}
      <WorkCategoriesShowcase />

      {/* Interactive Workspace Preview */}
      <section className="py-10 sm:py-14 w-full border-t border-slate-200/60 dark:border-zinc-800/80 text-center">
        <div className="max-w-[1300px] mx-auto px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-[#D4F870] text-slate-950">
            Your client workspace
          </span>
          <h2 className="mt-3 text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white tracking-tight">
            See every update without managing anyone
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-zinc-300 max-w-2xl mx-auto">
            Track live progress, review your fixed quote, and receive quality-checked deliverables in one place.
          </p>
          {/* Plain description of the workspace. No sample numbers, dates or features outside V1 (PRD 7, BR-034). */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-5xl mx-auto text-left">
            {WORKSPACE_PANELS.map((panel) => (
              <div
                key={panel.title}
                className="p-5 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 shadow-xs"
              >
                <panel.icon className="w-5 h-5 text-[#D95236] dark:text-[#FA795C]" aria-hidden="true" />
                <h3 className="mt-3 text-base font-bold text-slate-950 dark:text-white">{panel.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">{panel.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Why not freelancers (PRD 7.4) */}
      <section className="py-12 sm:py-16 w-full border-t border-slate-200/60 dark:border-zinc-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-[#D4F870] text-slate-950">
              Why not freelancers
            </span>
            <h2 className="mt-3 text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white tracking-tight">
              Hiring freelancers is hard. With us you do not have to.
            </h2>

            <ul className="mt-5 flex flex-wrap gap-2.5" aria-label="What you skip">
              {FREELANCER_PAIN_POINTS.map((pain) => (
                <li
                  key={pain}
                  className="px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs sm:text-sm text-slate-500 dark:text-zinc-400 line-through"
                >
                  {pain}
                </li>
              ))}
            </ul>

            <p className="mt-5 text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              With AssignX you skip all of it, because one Coordinator handles everything.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SIX_BENEFITS.map((b) => (
              <div
                key={b.title}
                className="p-5 rounded-2xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 shadow-2xs"
              >
                <h3 className="text-base font-bold text-slate-950 dark:text-white">{b.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{b.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Human plus AI (PRD 7.5) */}
      <section className="py-12 sm:py-16 w-full border-t border-slate-200/60 dark:border-zinc-800/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-[#D4F870] text-slate-950">
              Human plus AI
            </span>
            <h2 className="mt-3 text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white tracking-tight">
              Why not just use AI?
            </h2>
          </div>

          <div className="mt-8 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111116] overflow-hidden shadow-xs">
            <div className="grid grid-cols-2 bg-slate-50 dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800 text-xs sm:text-sm font-bold">
              <div className="p-4 text-slate-600 dark:text-zinc-400">Just AI</div>
              <div className="p-4 text-[#D95236] dark:text-[#FA795C] border-l border-slate-200 dark:border-zinc-800">
                AssignX
              </div>
            </div>
            {HUMAN_PLUS_AI_ROWS.map((row) => (
              <div
                key={row.justAi}
                className="grid grid-cols-2 border-b last:border-b-0 border-slate-200 dark:border-zinc-800 text-xs sm:text-sm"
              >
                <div className="p-4 text-slate-600 dark:text-zinc-400">{row.justAi}</div>
                <div className="p-4 font-semibold text-slate-900 dark:text-white border-l border-slate-200 dark:border-zinc-800 flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{row.assignx}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Trust section (PRD 7.6) */}
      <section className="py-12 sm:py-16 w-full border-t border-slate-200/60 dark:border-zinc-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-[#D4F870] text-slate-950">
              Built for trust
            </span>
            <h2 className="mt-3 text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white tracking-tight">
              Quality checks before you approve
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {TRUST_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="p-5 rounded-2xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 shadow-2xs"
                >
                  <span className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-[#D95236] dark:text-[#FA795C] inline-flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </span>
                  <h3 className="mt-3 text-base font-bold text-slate-950 dark:text-white">{card.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{card.copy}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. Final CTA (PRD 7.2) */}
      <section className="py-12 sm:py-16 w-full border-t border-slate-200/60 dark:border-zinc-800/80">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="rounded-3xl bg-slate-950 text-white p-8 sm:p-12 text-center border border-slate-800 shadow-xl">
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              Ready to assign your next task?
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-300 max-w-xl mx-auto">
              Start describing what you need in plain words. No account needed until you are ready to receive your fixed quote.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/create')}
                className="min-h-[44px] px-6 py-3 rounded-full bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 cursor-pointer"
              >
                <span>Start a task</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/services')}
                className="min-h-[44px] px-6 py-3 rounded-full border border-white/25 text-white text-sm font-semibold hover:bg-white/10 cursor-pointer"
              >
                Browse services
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Footer */}
      <PublicFooter />
    </div>
  );
};
