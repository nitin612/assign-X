import React from 'react';
import { ArrowLeft, SearchX } from 'lucide-react';
import { PublicHeader } from '../components/common/PublicHeader';
import { PublicFooter } from '../components/common/PublicFooter';
import { useNavigation } from '../context/NavigationContext';
import { useApp } from '../context/AppContext';

export const NotFoundPage: React.FC = () => {
  const { navigate } = useNavigation();
  const { isLoggedIn } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#09090D] text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/80 dark:border-orange-900/60 flex items-center justify-center text-[#D95236] dark:text-[#FA795C]">
            <SearchX className="w-7 h-7" />
          </div>
          <p className="mt-4 text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-zinc-400">404</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Page not found
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
            The page or project you asked for does not exist or is not available on this account.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate(isLoggedIn ? '/dashboard' : '/')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center gap-2 hover:brightness-105 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isLoggedIn ? 'Go to dashboard' : 'Back to home'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 text-sm font-semibold text-slate-800 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Contact support
            </button>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
};
