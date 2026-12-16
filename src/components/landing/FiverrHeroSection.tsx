import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw } from 'lucide-react';
import { useNavigation } from '../../context/NavigationContext';
import { PRD_CATEGORIES, type PrdCategorySlug } from '../../config/prdCategories';
import { hasResumableDraft, loadAnonDraft } from '../../lib/draftFlow';
import { usePrefersReducedMotion } from '../../lib/motion';
import { track } from '../../lib/analytics';
import heroBackgroundVideo from '../../assets/backvideo.mp4';

export const FiverrHeroSection: React.FC = () => {
  const { navigate } = useNavigation();
  const reducedMotion = usePrefersReducedMotion();
  const [taskText, setTaskText] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [resumable] = useState(() => hasResumableDraft(loadAnonDraft()));
  const videoRef = useRef<HTMLVideoElement>(null);
  const startedTrackingRef = useRef(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (reducedMotion) {
      v.pause();
    } else {
      v.play().catch(() => undefined);
    }
  }, [reducedMotion]);

  useEffect(() => {
    const trimmed = taskText.trim();
    if (!trimmed || startedTrackingRef.current) return;
    const timer = window.setTimeout(() => {
      if (!startedTrackingRef.current && taskText.trim().length > 0) {
        startedTrackingRef.current = true;
        track('hero_input_started', { character_count_at_first_pause: taskText.trim().length });
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [taskText]);

  const canSubmit = taskText.trim().length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    navigate('/create', { initialPrompt: taskText.trim() });
  };

  const handleCategoryClick = (slug: PrdCategorySlug) => {
    navigate(`/create?category=${encodeURIComponent(slug)}`, { category: slug });
  };

  return (
    <section className="relative w-full pt-2 sm:pt-4 pb-6 sm:pb-8 overflow-visible">
      <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8">
        {resumable && (
          <div className="mb-3 rounded-2xl bg-white dark:bg-[#14141A] border border-orange-200 dark:border-orange-900/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-zinc-200">
              <RotateCcw className="w-4 h-4 text-[#D95236] dark:text-[#FA795C] shrink-0" />
              <span>You have an unfinished task. Continue where you left off?</span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/create?resume=1')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
            >
              <span>Continue task</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="relative rounded-2xl sm:rounded-[32px] overflow-hidden bg-slate-950 border border-slate-800/80 shadow-2xl shadow-slate-950/35 min-h-[440px] sm:min-h-[520px] flex flex-col justify-center py-8 sm:py-14 px-4 sm:px-8 lg:px-12 text-white">
          <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none z-0">
            <video
              ref={videoRef}
              src={heroBackgroundVideo}
              poster="/hero-dashboard-card.png"
              preload="metadata"
              autoPlay={!reducedMotion}
              loop={!reducedMotion}
              muted
              playsInline
              aria-hidden="true"
              className="w-full h-full object-cover scale-105 filter brightness-105 contrast-105"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#07070A]/90 via-[#0A0A0F]/75 to-[#07070A]/45" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#07070A]/75 via-transparent to-[#07070A]/25" />
          </div>

          <div className="relative z-10 max-w-3xl text-left my-auto">
            <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold text-white tracking-tight leading-[1.12]">
              Assign any task.{' '}
              <span className="bg-gradient-to-r from-[#FF758F] via-[#FA795C] to-[#F6CF57] bg-clip-text text-transparent">
                We get it done.
              </span>
            </h1>

            <p className="mt-3 text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
              Describe what you need in plain words. A Coordinator sets one fixed quote and manages vetted experts from start to finish. No account needed to start.
            </p>

            <div className="mt-5 sm:mt-7 w-full max-w-2xl">
              <form
                onSubmit={handleSubmit}
                className={`flex flex-col sm:flex-row sm:items-center gap-2 bg-white dark:bg-[#121216] rounded-2xl sm:rounded-full p-2 border transition-all shadow-xl ${
                  isFocused ? 'border-[#EE6B50] ring-4 ring-[#EE6B50]/25' : 'border-white/30'
                }`}
              >
                <label htmlFor="hero-task-input" className="sr-only">
                  What do you need done?
                </label>
                <input
                  id="hero-task-input"
                  type="text"
                  value={taskText}
                  onChange={(e) => setTaskText(e.target.value)}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  maxLength={3000}
                  placeholder="What do you need done?"
                  className="flex-1 min-h-[44px] bg-transparent px-3.5 sm:px-4 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-zinc-400 focus:outline-hidden"
                />

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl sm:rounded-full bg-gradient-to-r from-[#FA795C] via-[#EE6B50] to-[#D95236] text-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed transition-all"
                >
                  <span>Start task</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <p className="mt-2.5 text-xs text-slate-300">
                No account needed to start. Answer a few questions and attach files before creating an account.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-300 mr-1">Categories:</span>
                {PRD_CATEGORIES.map((cat) => (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => handleCategoryClick(cat.slug)}
                    className="min-h-[36px] px-3 py-1 rounded-full text-xs font-medium bg-white/15 hover:bg-white/25 border border-white/20 text-white transition-colors cursor-pointer"
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-200">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>One fixed price before work starts</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Supervised and quality-checked</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Three revisions included</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
