import React from 'react';
import { ArrowRight } from 'lucide-react';
import { PublicHeader } from '../components/common/PublicHeader';
import { PublicFooter } from '../components/common/PublicFooter';
import { CategoryIcon } from '../components/common/CategoryIcon';
import { PRD_CATEGORIES } from '../config/prdCategories';
import { useNavigation } from '../context/NavigationContext';

export const ServicesPage: React.FC = () => {
  const { navigate } = useNavigation();

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#09090D] text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-10">
        <div className="max-w-2xl">
          <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-[#D4F870] text-slate-950">
            Service catalogue
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Choose a category to get started
          </h1>
          <p className="mt-3 text-base text-slate-600 dark:text-zinc-300 leading-relaxed">
            Every task is quoted individually based on your brief and urgency tier. No public rate cards, no bidding. Academic coursework and cyber security tasks are out of scope.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {PRD_CATEGORIES.map((cat) => (
            <div
              key={cat.slug}
              className="p-6 rounded-2xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 shadow-2xs flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-center gap-3">
                  <span
                    className="w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0"
                    style={{ backgroundColor: cat.bgColor, color: cat.color }}
                  >
                    <CategoryIcon category={cat.slug} size={20} />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-950 dark:text-white">{cat.label}</h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">Handled by a {cat.expertLabel}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">{cat.descriptor}</p>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/create?category=${encodeURIComponent(cat.slug)}`, { category: cat.slug })}
                className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
              >
                <span>Start {cat.label} task</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
};
