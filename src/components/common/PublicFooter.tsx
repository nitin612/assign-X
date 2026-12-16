import React from 'react';
import { useNavigation } from '../../context/NavigationContext';

export interface PublicFooterProps {
  compact?: boolean;
}

export const PublicFooter: React.FC<PublicFooterProps> = ({ compact = false }) => {
  const { navigate } = useNavigation();

  const linkClass =
    'text-xs sm:text-sm text-slate-600 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer py-2 inline-flex items-center min-h-[44px]';

  if (compact) {
    return (
      <footer className="w-full border-t border-slate-200/80 dark:border-zinc-800/80 px-4 sm:px-6 py-3 mt-auto bg-transparent">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-400">
          <span>&copy; {new Date().getFullYear()} Assign Experts Private Limited</span>
          <nav aria-label="Legal and support links" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                navigate('/contact');
              }}
              className="hover:text-slate-900 dark:hover:text-white underline-offset-2 hover:underline py-1"
            >
              Contact
            </a>
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                navigate('/privacy-policy');
              }}
              className="hover:text-slate-900 dark:hover:text-white underline-offset-2 hover:underline py-1"
            >
              Privacy Policy
            </a>
            <a
              href="/terms-of-service"
              onClick={(e) => {
                e.preventDefault();
                navigate('/terms-of-service');
              }}
              className="hover:text-slate-900 dark:hover:text-white underline-offset-2 hover:underline py-1"
            >
              Terms of Service
            </a>
            <a
              href="/refund-policy"
              onClick={(e) => {
                e.preventDefault();
                navigate('/refund-policy');
              }}
              className="hover:text-slate-900 dark:hover:text-white underline-offset-2 hover:underline py-1"
            >
              Refund Policy
            </a>
          </nav>
        </div>
      </footer>
    );
  }

  return (
    <footer className="w-full bg-[#FAF8F5] dark:bg-[#0B0B0F] border-t border-slate-200 dark:border-zinc-800 py-10 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-8 border-b border-slate-200 dark:border-zinc-800">
          <div>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xl font-bold tracking-tight text-slate-950 dark:text-white cursor-pointer"
            >
              Assign<span className="text-[#EE6B50]">X</span>
            </button>
            <p className="mt-2.5 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
              Managed work delivery across writing, design, media, software, AI automations, marketing, and business research.
            </p>
            <p className="mt-3 text-xs text-slate-500 dark:text-zinc-500">
              Operated by Assign Experts Private Limited, India.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white mb-2">Platform</h3>
            <ul className="space-y-0.5">
              <li>
                <a
                  href="/how-it-works"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/how-it-works');
                  }}
                  className={linkClass}
                >
                  How It Works
                </a>
              </li>
              <li>
                <a
                  href="/services"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/services');
                  }}
                  className={linkClass}
                >
                  Services
                </a>
              </li>
              <li>
                <a
                  href="/create"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/create');
                  }}
                  className={linkClass}
                >
                  Start a Task
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white mb-2">Support</h3>
            <ul className="space-y-0.5">
              <li>
                <a
                  href="/contact"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/contact');
                  }}
                  className={linkClass}
                >
                  Contact Us
                </a>
              </li>
              <li>
                <a
                  href="/login"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/login');
                  }}
                  className={linkClass}
                >
                  Client Sign In
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white mb-2">Legal</h3>
            <ul className="space-y-0.5">
              <li>
                <a
                  href="/privacy-policy"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/privacy-policy');
                  }}
                  className={linkClass}
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href="/terms-of-service"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/terms-of-service');
                  }}
                  className={linkClass}
                >
                  Terms of Service
                </a>
              </li>
              <li>
                <a
                  href="/refund-policy"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/refund-policy');
                  }}
                  className={linkClass}
                >
                  Refund Policy
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:text-zinc-400">
          <p>&copy; {new Date().getFullYear()} Assign Experts Private Limited. All rights reserved.</p>
          <p>Academic coursework, assignments, and cyber security tasks are not supported.</p>
        </div>
      </div>
    </footer>
  );
};
