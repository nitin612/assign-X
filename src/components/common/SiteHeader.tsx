import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, Moon, Sun, X } from 'lucide-react';
import { useNavigation } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';

/** Homepage sections the top links jump to. */
const SECTIONS = [
  { id: 'overview', label: 'Home', mobileLabel: 'Home' },
  { id: 'work-categories', label: 'Categories', mobileLabel: 'Work categories' },
  { id: 'integrations', label: 'Workflow', mobileLabel: 'How delivery works' },
  { id: 'insights', label: 'Blog', mobileLabel: 'Blog and insights' },
  { id: 'testimonials', label: 'Testimonials', mobileLabel: 'Client reviews' },
] as const;

/** Pages reachable from the Features menu. */
const FEATURE_LINKS = [
  { label: 'Features overview', section: 'capabilities' },
  { label: 'How it works', path: '/how-it-works' },
  { label: 'Services', path: '/services' },
  { label: 'Contact', path: '/contact' },
] as const;

const HOME_PATHS = new Set(['/', '/landing']);

/**
 * The public site header, in the original homepage design. Buttons follow the current app:
 * signed-in visitors get Dashboard, and Create Work opens the real task flow.
 */
export const SiteHeader: React.FC = () => {
  const { navigate, currentRoute } = useNavigation();
  const { isLoggedIn } = useApp();
  const { isDark, toggleTheme } = useTheme();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const featuresRef = useRef<HTMLDivElement>(null);
  const onHome = HOME_PATHS.has(currentRoute.path);
  const onCreatePage = currentRoute.path === '/create' || currentRoute.path === '/work/new';

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!featuresOpen) return;
    const close = (e: MouseEvent) => {
      if (featuresRef.current && !featuresRef.current.contains(e.target as Node)) setFeaturesOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFeaturesOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [featuresOpen]);

  const goToSection = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    setFeaturesOpen(false);
    // Leave room for the fixed 64px header.
    const scroll = () => {
      const el = document.getElementById(id);
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: 'smooth' });
    };
    if (onHome) {
      scroll();
      window.history.replaceState(window.history.state, '', `#${id}`);
      return;
    }
    navigate('/');
    // Wait for the homepage to render, then jump to the section.
    let tries = 0;
    const wait = () => {
      if (document.getElementById(id) || tries > 40) return scroll();
      tries += 1;
      window.setTimeout(wait, 50);
    };
    window.setTimeout(wait, 50);
  };

  const goToPage = (path: string) => {
    setMobileMenuOpen(false);
    setFeaturesOpen(false);
    navigate(path);
  };

  const linkClass =
    'text-slate-800 dark:text-slate-200 hover:text-[#EE6B50] dark:hover:text-white transition-colors cursor-pointer';

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 w-full transition-all duration-200 ${
          isScrolled || !onHome
            ? 'bg-[#FAF8F5]/90 dark:bg-[#000000]/90 backdrop-blur-md shadow-xs border-b border-stone-200/60 dark:border-white/10'
            : 'bg-transparent'
        }`}
      >
        <div className="w-full max-w-[1640px] mx-auto px-4 sm:px-8 lg:px-12 h-16 flex items-center justify-between">
          <button type="button" onClick={() => goToPage('/')} className="cursor-pointer group" aria-label="AssignX home">
            <span className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white group-hover:text-[#EE6B50] transition-colors">
              AssignX
            </span>
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-8 text-[15px] font-medium">
            <a href="/#overview" onClick={goToSection('overview')} className={onHome ? 'text-slate-950 dark:text-white font-semibold hover:text-[#EE6B50] transition-colors' : linkClass}>
              Home
            </a>
            <div className="relative" ref={featuresRef}>
              <button
                type="button"
                onClick={() => setFeaturesOpen((o) => !o)}
                aria-expanded={featuresOpen}
                aria-haspopup="menu"
                className={`${linkClass} flex items-center gap-1`}
              >
                <span>Features</span>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${featuresOpen ? 'rotate-180' : ''}`} />
              </button>
              {featuresOpen && (
                <div role="menu" className="absolute left-1/2 -translate-x-1/2 top-full mt-3 w-56 rounded-2xl border border-stone-200/80 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-xl p-1.5">
                  {FEATURE_LINKS.map((item) =>
                    'section' in item ? (
                      <a
                        key={item.label}
                        role="menuitem"
                        href={`/#${item.section}`}
                        onClick={goToSection(item.section)}
                        className="block px-3 py-2.5 rounded-xl text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-[#EE6B50]"
                      >
                        {item.label}
                      </a>
                    ) : (
                      <button
                        key={item.label}
                        type="button"
                        role="menuitem"
                        onClick={() => goToPage(item.path)}
                        className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-[#EE6B50] cursor-pointer"
                      >
                        {item.label}
                      </button>
                    ),
                  )}
                </div>
              )}
            </div>
            {SECTIONS.slice(1).map((s) => (
              <a key={s.id} href={`/#${s.id}`} onClick={goToSection(s.id)} className={linkClass}>
                {s.label}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-4 sm:gap-5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="w-9 h-9 rounded-full flex items-center justify-center bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/90 dark:hover:bg-slate-700 text-slate-700 dark:text-amber-300 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs transition-all cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>
            <button
              type="button"
              onClick={() => goToPage(isLoggedIn ? '/dashboard' : '/login')}
              className="text-[15px] font-semibold text-slate-900 dark:text-white hover:text-[#EE6B50] transition-colors cursor-pointer"
            >
              {isLoggedIn ? 'Go to dashboard' : 'Login'}
            </button>
            {!onCreatePage && (
            <button
              type="button"
              onClick={() => goToPage('/create')}
              className="bg-gradient-to-b from-[#FA795C] to-[#D95236] hover:brightness-105 active:scale-98 text-white text-sm font-semibold px-6 py-2.5 rounded-full shadow-xs hover:shadow transition-all cursor-pointer"
            >
              + Create Work
            </button>
            )}
          </div>

          <div className="flex md:hidden items-center gap-2">
            {!onCreatePage && (
            <button
              type="button"
              onClick={() => goToPage('/create')}
              className="min-h-[40px] bg-gradient-to-b from-[#FA795C] to-[#D95236] hover:brightness-105 active:scale-95 text-white text-xs font-semibold px-3.5 rounded-full shadow-2xs transition-all cursor-pointer"
            >
              + Create
            </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/90 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-200/80 dark:border-white/10 shadow-2xs transition-all cursor-pointer"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-b border-stone-200/80 dark:border-white/10 bg-[#FAF8F5]/98 dark:bg-[#0D0D0E]/98 backdrop-blur-2xl px-5 py-5 shadow-2xl animate-fade-in flex flex-col gap-4">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1 text-[15px] font-semibold text-slate-800 dark:text-slate-200">
              {SECTIONS.map((s) => (
                <a key={s.id} href={`/#${s.id}`} onClick={goToSection(s.id)} className="py-2 px-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#EE6B50] transition-colors">
                  {s.mobileLabel}
                </a>
              ))}
              <div className="my-1 border-t border-slate-200/70 dark:border-white/10" />
              {FEATURE_LINKS.filter((f) => 'path' in f).map((f) => (
                <button key={f.label} type="button" onClick={() => goToPage((f as { path: string }).path)} className="text-left py-2 px-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#EE6B50] transition-colors cursor-pointer">
                  {f.label}
                </button>
              ))}
            </nav>

            <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={toggleTheme}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-slate-700" />}
                <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
              </button>
              <button
                type="button"
                onClick={() => goToPage(isLoggedIn ? '/dashboard' : '/login')}
                className="text-xs font-semibold text-slate-900 dark:text-white hover:text-[#EE6B50] px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 cursor-pointer shadow-2xs"
              >
                {isLoggedIn ? 'Go to dashboard' : 'Login'}
              </button>
            </div>
          </div>
        )}
      </header>
      <div className="h-16 w-full shrink-0" aria-hidden="true" />
    </>
  );
};
