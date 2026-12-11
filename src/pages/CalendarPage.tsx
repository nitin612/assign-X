/* Dedicated Apple-Style Work Calendar Page.
   Shows the real dates we have for requests opened in this session (sent, target date, quote
   valid until). A full delivery schedule needs project schedule data from the backend (PRJ-010). */
import React from 'react';
import { useApp } from '../context/AppContext';
import { useNavigation } from '../context/NavigationContext';
import { WorkCalendarView } from '../components/project/WorkCalendarView';
import { NotAvailable } from '../components/common/LoadStates';
import { ArrowRight, Briefcase, CalendarDays } from 'lucide-react';

export const CalendarPage: React.FC = () => {
  const { recentProjects } = useApp();
  const { navigate } = useNavigation();

  return (
    <div className="flex flex-col gap-6 w-full max-w-[1550px] mx-auto pb-12 px-2 sm:px-4">
      {/* ── Page Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-3xl lg:text-4xl font-semibold tracking-tight text-slate-950 dark:text-white leading-none">
              Work Calendar
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 font-normal leading-relaxed">
            The dates on your requests: when you sent them, your target dates and how long each quote is valid.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
            onClick={() => navigate('/work')}
          >
            <Briefcase size={14} />
            <span>My Work Cards</span>
          </button>

          <button
            type="button"
            className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-b from-[#FA795C] to-[#D95236] hover:brightness-105 active:scale-98 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer"
            onClick={() => navigate('/create')}
          >
            <span>Create New Work</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* ── Apple-Style Calendar Component ── */}
      <WorkCalendarView projects={recentProjects} />

      <NotAvailable
        compact
        icon={CalendarDays}
        title="A full delivery schedule is coming soon"
        description="Once work starts, planned delivery dates will show here. Your Coordinator confirms dates in the quote and the project chat."
      />
    </div>
  );
};

export default CalendarPage;
