import React, { useState } from 'react';
import { getCookieConsent, setCookieConsent } from '../../lib/analytics';
import { useNavigation } from '../../context/NavigationContext';

export const CookieNotice: React.FC = () => {
  const { navigate } = useNavigation();
  const [visible, setVisible] = useState(() => getCookieConsent() === 'unset');

  if (!visible) return null;

  const choose = (choice: 'essential_only' | 'all') => {
    setCookieConsent(choice);
    setVisible(false);
  };

  return (
    <aside
      aria-label="Cookie notice"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-40 rounded-2xl bg-white dark:bg-[#15151B] border border-slate-200 dark:border-zinc-800 shadow-2xl p-4 sm:p-5 text-left"
    >
      <p className="text-sm font-semibold text-slate-900 dark:text-white">Cookies and privacy</p>
      <p className="mt-1.5 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
        AssignX uses essential cookies to keep your session and unfinished draft working. Non-essential analytics cookies stay off unless you allow them.{' '}
        <a
          href="/privacy-policy"
          onClick={(e) => {
            e.preventDefault();
            navigate('/privacy-policy');
          }}
          className="underline text-slate-900 dark:text-white font-medium"
        >
          Privacy Policy
        </a>
        .
      </p>
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => choose('essential_only')}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 text-xs font-semibold text-slate-800 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          Decline non-essential
        </button>
        <button
          type="button"
          onClick={() => choose('all')}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
        >
          Allow analytics
        </button>
      </div>
    </aside>
  );
};
