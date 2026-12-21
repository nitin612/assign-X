/* App shell: sidebar + main content. The compact legal footer (FR-MK-009) shows on Settings and Help only. */
import React from 'react';
import { AppSidebar } from './AppSidebar';
import { Menu } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNavigation } from '../../context/NavigationContext';
import { PublicFooter } from '../common/PublicFooter';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { setMobileMenuOpen } = useApp();
  const { currentRoute } = useNavigation();
  const showLegalFooter = currentRoute.path === '/settings' || currentRoute.path === '/support';

  return (
    <div className="app-layout-root">
      <AppSidebar />

      <div className="app-main-wrapper flex flex-col min-h-screen">
        <button
          type="button"
          className="lg:hidden fixed top-4 right-4 z-30 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-zinc-800 shadow-md border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-white"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>

        <main className="app-main-content flex-1">
          <div className="app-content-container">{children}</div>
        </main>

        {showLegalFooter && <PublicFooter compact />}
      </div>
    </div>
  );
};
