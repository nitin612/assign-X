import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useNavigation } from '../../context/NavigationContext';
import { PRD_CATEGORIES } from '../../config/prdCategories';
import { CategoryIcon } from '../common/CategoryIcon';

export const WorkCategoriesShowcase: React.FC = () => {
  const { navigate } = useNavigation();

  return (
    <section id="work-categories" className="py-10 sm:py-14 w-full">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-[#D4F870] text-slate-950">
            Categories
          </span>
          <h2 className="mt-3 text-2xl sm:text-4xl font-extrabold text-slate-950 dark:text-white tracking-tight">
            One service for every business task
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-zinc-300">
            Pick the category that fits your task. Each one has concrete questions so your Coordinator can send an accurate fixed quote quickly.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PRD_CATEGORIES.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => navigate(`/create?category=${encodeURIComponent(cat.slug)}`, { category: cat.slug })}
              className="min-h-[44px] text-left p-5 rounded-2xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 hover:border-[#EE6B50] shadow-2xs hover:shadow-md transition-all flex flex-col justify-between gap-4 cursor-pointer group"
            >
              <div>
                <span
                  className="w-10 h-10 rounded-xl inline-flex items-center justify-center"
                  style={{ backgroundColor: cat.bgColor, color: cat.color }}
                >
                  <CategoryIcon category={cat.slug} size={20} />
                </span>
                <h3 className="mt-3.5 text-base font-bold text-slate-950 dark:text-white group-hover:text-[#D95236] dark:group-hover:text-[#FA795C] transition-colors">
                  {cat.label}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                  {cat.descriptor}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-zinc-200">
                <span>Start a task</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
