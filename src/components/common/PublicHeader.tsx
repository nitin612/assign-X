import React from 'react';
import { ArrowRight, Moon, Sun } from 'lucide-react';
import { useNavigation } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';

export const PublicHeader: React.FC = () => {
  const { navigate, currentRoute } = useNavigation();
  const { isLoggedIn } = useApp();
  const { isDark, toggleTheme } = useTheme();

  const navLinkClass = (path: string) =>
    `min-h-[44px] px-3 inline-flex items-center text-sm font-medium rounded-xl transition-colors cursor-pointer ${
      currentRoute.path === path
        ? 'text-slate-950 dark:text-white font-semibold bg-slate-100 dark:bg-zinc-800'
        : 'text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-30 w-full bg-[#FAF8F5]/90 dark:bg-[#09090D]/90 backdrop-blur-xl border-b border-slate-200/80 dark:border-zinc-800/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="min-h-[44px] inline-flex items-center text-xl font-bold tracking-tight text-slate-950 dark:text-white cursor-pointer"
          >
            Assign<span className="text-[#EE6B50]">X</span>
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
            <button type="button" onClick={() => navigate('/how-it-works')} className={navLinkClass('/how-it-works')}>
              How it works
            </button>
            <button type="button" onClick={() => navigate('/services')} className={navLinkClass('/services')}>
              Services
            </button>
            <button type="button" onClick={() => navigate('/contact')} className={navLinkClass('/contact')}>
              Contact
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-700 dark:text-amber-300 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {isLoggedIn ? (
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <span>Go to dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => navigate('/create')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:brightness-105 transition-all cursor-pointer shadow-xs"
              >
                <span>Start a task</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
