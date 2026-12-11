/* Apple-style work calendar. Plots the only real dates the backend gives us for a request:
   when it was sent, its target date and how long its quote is valid. Project schedules
   (tasks, delivery dates) are not in the API yet. */
import React, { useMemo, useState } from 'react';
import type { Project } from '../../types';
import { useNavigation } from '../../context/NavigationContext';
import { CategoryIcon } from '../common/CategoryIcon';
import { STATUS_LABEL } from '../../services';
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Send,
  Flag,
  Receipt,
  Calendar as CalendarIcon
} from 'lucide-react';

type EventKind = 'sent' | 'target' | 'quote';

interface CalendarEvent {
  id: string;
  kind: EventKind;
  dateKey: string; // YYYY-MM-DD (local)
  project: Project;
}

interface WorkCalendarViewProps {
  projects: Project[];
}

const KIND_META: Record<EventKind, { label: string; short: string; chip: string; pill: string; dot: string; card: string; circle: string; Icon: typeof Send }> = {
  sent: {
    label: 'Request sent',
    short: 'Sent',
    chip: 'bg-emerald-100/70 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
    pill: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    card: 'bg-slate-50/70 dark:bg-zinc-900/40 border-slate-200/60 dark:border-zinc-800/60 hover:border-slate-300 dark:hover:border-zinc-700',
    circle: 'bg-emerald-500 text-white',
    Icon: Send
  },
  target: {
    label: 'Target date',
    short: 'Target',
    chip: 'bg-amber-100/70 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200',
    pill: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    dot: 'bg-amber-500',
    card: 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 shadow-2xs',
    circle: 'bg-amber-500 text-white',
    Icon: Flag
  },
  quote: {
    label: 'Quote valid until',
    short: 'Quote',
    chip: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-semibold',
    pill: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
    dot: 'bg-rose-500',
    card: 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60 hover:border-rose-300 shadow-2xs',
    circle: 'bg-rose-500 text-white',
    Icon: Receipt
  }
};

const KIND_ORDER: EventKind[] = ['quote', 'target', 'sent'];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** Local YYYY-MM-DD for an ISO date or timestamp. Date-only strings are kept as-is (no timezone shift). */
function toDateKey(value?: string): string | null {
  if (!value) return null;
  const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return keyOf(d.getFullYear(), d.getMonth(), d.getDate());
}

function describeKey(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    weekday: date.toLocaleDateString('en-US', { weekday: 'long' }),
    short: `${d} ${MONTH_NAMES[m - 1].slice(0, 3)}`,
    dayMonthYear: `${d} ${MONTH_NAMES[m - 1]} ${y}`
  };
}

const panelClass =
  'bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-[0_4px_20px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.03)]';

export const WorkCalendarView: React.FC<WorkCalendarViewProps> = ({ projects }) => {
  const { navigate } = useNavigation();
  const now = new Date();
  const todayKey = keyOf(now.getFullYear(), now.getMonth(), now.getDate());

  const [currentYear, setCurrentYear] = useState<number>(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [kindFilter, setKindFilter] = useState<'all' | EventKind>('all');

  const openProject = (id: string) => navigate(`/work/${encodeURIComponent(id)}`);

  const events = useMemo<CalendarEvent[]>(() => {
    const items: CalendarEvent[] = [];
    projects.forEach(project => {
      if (project.status === 'DRAFT') return;
      const sent = toDateKey(project.createdAt);
      if (sent) items.push({ id: `sent-${project.id}`, kind: 'sent', dateKey: sent, project });
      const target = toDateKey(project.deadlineDate);
      if (target) items.push({ id: `target-${project.id}`, kind: 'target', dateKey: target, project });
      const quote = toDateKey(project.quote?.expiresAt);
      if (quote) items.push({ id: `quote-${project.id}`, kind: 'quote', dateKey: quote, project });
    });
    return items.sort(
      (a, b) => a.dateKey.localeCompare(b.dateKey) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)
    );
  }, [projects]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    events.forEach(ev => {
      const list = map.get(ev.dateKey) || [];
      list.push(ev);
      map.set(ev.dateKey, list);
    });
    return map;
  }, [events]);

  const monthStats = useMemo(() => {
    const prefix = `${currentYear}-${pad(currentMonth + 1)}`;
    const inMonth = events.filter(e => e.dateKey.startsWith(prefix));
    return {
      total: inMonth.length,
      sent: inMonth.filter(e => e.kind === 'sent').length,
      target: inMonth.filter(e => e.kind === 'target').length,
      quote: inMonth.filter(e => e.kind === 'quote').length
    };
  }, [events, currentYear, currentMonth]);

  const selectedDayAll = eventsByDate.get(selectedDateKey) || [];
  const selectedDayEvents = kindFilter === 'all' ? selectedDayAll : selectedDayAll.filter(e => e.kind === kindFilter);
  const countKind = (k: EventKind) => selectedDayAll.filter(e => e.kind === k).length;
  const selected = describeKey(selectedDateKey);

  const upcoming = events.filter(e => e.dateKey >= todayKey && e.kind !== 'sent').slice(0, 6);

  const goToKey = (key: string) => {
    const [y, m] = key.split('-').map(Number);
    setCurrentYear(y);
    setCurrentMonth(m - 1);
    setSelectedDateKey(key);
  };

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(prev => prev - 1);
    } else {
      setCurrentMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonth(prev => prev + 1);
    }
  };

  const handleJumpToNextActiveDay = () => {
    const keys = Array.from(eventsByDate.keys()).sort();
    const next = keys.find(k => k > selectedDateKey) || keys[0];
    if (next) goToKey(next);
  };

  const calendarDays = useMemo(() => {
    const firstDay = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysInPrev = new Date(currentYear, currentMonth, 0).getDate();
    const prevMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const prevYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    const nextMonth = currentMonth === 11 ? 0 : currentMonth + 1;
    const nextYear = currentMonth === 11 ? currentYear + 1 : currentYear;

    const days: { dayNum: number; dateKey: string; isCurrentMonth: boolean }[] = [];
    for (let i = firstDay - 1; i >= 0; i--) {
      const d = daysInPrev - i;
      days.push({ dayNum: d, dateKey: keyOf(prevYear, prevMonth, d), isCurrentMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      days.push({ dayNum: d, dateKey: keyOf(currentYear, currentMonth, d), isCurrentMonth: true });
    }
    const remaining = (7 - (days.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      days.push({ dayNum: d, dateKey: keyOf(nextYear, nextMonth, d), isCurrentMonth: false });
    }
    return days;
  }, [currentYear, currentMonth]);

  const filterPills: { key: 'all' | EventKind; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: selectedDayAll.length },
    { key: 'target', label: 'Target', count: countKind('target') },
    { key: 'quote', label: 'Quote', count: countKind('quote') },
    { key: 'sent', label: 'Sent', count: countKind('sent') }
  ];

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* ── Apple-Style Top Navigation & Summary Header ── */}
      <div className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 sm:p-5 ${panelClass}`}>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 transition-all cursor-pointer active:scale-95"
              title="Previous month"
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 transition-all cursor-pointer active:scale-95"
              title="Next month"
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white flex items-center gap-2">
            <span>{MONTH_NAMES[currentMonth]}</span>
            <span className="font-medium text-slate-400 dark:text-zinc-500">{currentYear}</span>
          </h2>

          <button
            type="button"
            onClick={() => goToKey(todayKey)}
            className="ml-2 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 transition-all cursor-pointer"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/40 text-orange-800 dark:text-orange-300 text-xs font-semibold">
            <Clock size={13} className="text-[#EE6B50]" />
            <span>{monthStats.target} Target</span>
          </div>

          {monthStats.quote > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/40 text-rose-800 dark:text-rose-300 text-xs font-semibold">
              <AlertCircle size={13} className="text-rose-600" />
              <span>{monthStats.quote} Quote</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
            <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
            <span>{monthStats.sent} Sent</span>
          </div>

          <div className="text-xs text-slate-500 dark:text-zinc-400 font-medium pl-1">
            {monthStats.total} {monthStats.total === 1 ? 'date' : 'dates'} in {MONTH_NAMES[currentMonth].slice(0, 3)}
          </div>
        </div>
      </div>

      {/* ── 2-Column Split: Calendar Grid + Day Inspector ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Month grid */}
        <div className={`lg:col-span-7 p-3 sm:p-5 flex flex-col ${panelClass}`}>
          <div className="grid grid-cols-7 mb-2 border-b border-slate-100 dark:border-zinc-800/80 pb-2">
            {WEEKDAY_NAMES.map(weekday => (
              <div key={weekday} className="text-center text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                {weekday}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarDays.map(day => {
              const dayEvents = eventsByDate.get(day.dateKey) || [];
              const isSelected = day.dateKey === selectedDateKey;
              const isToday = day.dateKey === todayKey;
              const hasQuote = dayEvents.some(e => e.kind === 'quote');
              const kindsPresent = KIND_ORDER.filter(k => dayEvents.some(e => e.kind === k));

              return (
                <div
                  key={day.dateKey}
                  role="button"
                  tabIndex={0}
                  onClick={() => (day.isCurrentMonth ? setSelectedDateKey(day.dateKey) : goToKey(day.dateKey))}
                  onKeyDown={e => {
                    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      goToKey(day.dateKey);
                    }
                  }}
                  className={`min-h-[72px] sm:min-h-[92px] p-1 sm:p-1.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between text-left select-none relative group ${isSelected
                      ? 'bg-orange-50/70 dark:bg-orange-950/20 border-[#FA795C] dark:border-[#EE6B50] ring-2 ring-[#FA795C]/20 shadow-sm'
                      : day.isCurrentMonth
                        ? 'bg-slate-50/50 hover:bg-slate-100/70 dark:bg-zinc-900/40 dark:hover:bg-zinc-800/60 border-slate-200/60 dark:border-zinc-800/60'
                        : 'bg-transparent text-slate-300 dark:text-zinc-600 border-transparent hover:bg-slate-50 dark:hover:bg-zinc-900/20'
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-semibold rounded-full w-6 h-6 flex items-center justify-center transition-all ${isSelected
                          ? 'bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white shadow-xs font-bold'
                          : isToday
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold'
                            : day.isCurrentMonth
                              ? 'text-slate-800 dark:text-zinc-200'
                              : 'text-slate-400 dark:text-zinc-600'
                        }`}
                    >
                      {day.dayNum}
                    </span>
                    {hasQuote && <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" title="Quote valid until" />}
                  </div>

                  <div className="flex flex-col gap-1 mt-1">
                    <div className="hidden sm:flex flex-col gap-0.5 overflow-hidden">
                      {dayEvents.slice(0, 2).map(ev => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            openProject(ev.project.id);
                          }}
                          className={`text-[9.5px] px-1.5 py-0.5 rounded-md truncate font-medium flex items-center gap-1 text-left cursor-pointer hover:brightness-95 ${KIND_META[ev.kind].chip}`}
                          title={`${KIND_META[ev.kind].label}: ${ev.project.title}`}
                        >
                          <span className="shrink-0 font-bold">{KIND_META[ev.kind].short}</span>
                          <span className="truncate">{ev.project.title}</span>
                        </button>
                      ))}
                      {dayEvents.length > 2 && (
                        <span className="text-[8.5px] text-slate-500 dark:text-zinc-400 font-bold pl-0.5">+{dayEvents.length - 2} more</span>
                      )}
                    </div>

                    <div className="flex sm:hidden items-center gap-1 mt-auto">
                      {kindsPresent.map(k => (
                        <span key={k} className={`w-1.5 h-1.5 rounded-full ${KIND_META[k].dot}`} title={KIND_META[k].label} />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 pt-3 mt-3 border-t border-slate-100 dark:border-zinc-800/80 flex-wrap gap-2">
            <div className="flex items-center gap-4 flex-wrap">
              {(['target', 'quote', 'sent'] as EventKind[]).map(k => (
                <span key={k} className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${KIND_META[k].dot}`} />
                  {KIND_META[k].label}
                </span>
              ))}
            </div>
            <span className="text-slate-400 text-[10.5px]">Click any date to see what is on it</span>
          </div>
        </div>

        {/* RIGHT: Day inspector + agenda */}
        <div className={`lg:col-span-5 p-4 sm:p-5 flex flex-col gap-4 ${panelClass}`}>
          <div className="flex items-start justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#EE6B50]">{selected.weekday}</div>
              <h3 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white mt-0.5">{selected.dayMonthYear}</h3>
              <div className="flex items-center gap-2 mt-1.5">
                <span className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
                  {selectedDayAll.length} {selectedDayAll.length === 1 ? 'date' : 'dates'}
                </span>
                <span className="text-slate-300 dark:text-zinc-700">•</span>
                <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold">{countKind('target')} Target</span>
                <span className="text-slate-300 dark:text-zinc-700">•</span>
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">{countKind('sent')} Sent</span>
              </div>
            </div>
          </div>

          {/* Filter pills */}
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800/80 text-xs font-medium">
            {filterPills.map(pill => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setKindFilter(pill.key)}
                className={`flex-1 py-1 px-2.5 rounded-lg text-center transition-all cursor-pointer font-semibold ${kindFilter === pill.key
                    ? 'bg-white dark:bg-zinc-700 text-slate-950 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900'
                  }`}
              >
                {pill.label} ({pill.count})
              </button>
            ))}
          </div>

          {/* Day list */}
          <div className="flex flex-col gap-2.5 overflow-y-auto max-h-[460px] pr-1">
            {selectedDayEvents.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-zinc-900/50 border border-dashed border-slate-200 dark:border-zinc-800 flex flex-col items-center justify-center my-4">
                <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-zinc-800 flex items-center justify-center text-slate-400 mb-2.5">
                  <CalendarIcon size={18} />
                </div>
                <h4 className="text-sm font-semibold text-slate-800 dark:text-zinc-200">Nothing on this date</h4>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-xs leading-relaxed">
                  {events.length > 0
                    ? 'None of your requests has a date here.'
                    : 'No dates yet. Target dates from your requests show here.'}
                </p>
                {events.length > 0 && (
                  <button
                    type="button"
                    onClick={handleJumpToNextActiveDay}
                    className="mt-3.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-semibold transition-all cursor-pointer"
                  >
                    <span>Jump to next date</span>
                    <ArrowRight size={13} />
                  </button>
                )}
              </div>
            ) : (
              selectedDayEvents.map(ev => {
                const meta = KIND_META[ev.kind];
                const KindIcon = meta.Icon;
                const quoteOpen = ev.kind === 'quote' && ev.project.status === 'AWAITING_PAYMENT' && ev.dateKey >= todayKey;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => openProject(ev.project.id)}
                    className={`p-3 rounded-xl border transition-all text-left flex flex-col gap-2 cursor-pointer ${meta.card}`}
                  >
                    <div className="flex items-start gap-2.5 w-full">
                      <span className={`w-5 h-5 rounded-full shrink-0 mt-0.5 flex items-center justify-center shadow-2xs ${meta.circle}`}>
                        <KindIcon size={11} strokeWidth={2.5} />
                      </span>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-xs font-semibold leading-snug text-slate-900 dark:text-white">{ev.project.title}</h4>
                          <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${meta.pill}`}>{meta.label}</span>
                        </div>

                        {quoteOpen && (
                          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-rose-700 dark:text-rose-300 font-semibold bg-rose-100/60 dark:bg-rose-950/40 px-2 py-1 rounded-lg">
                            <AlertCircle size={12} className="shrink-0 text-rose-600" />
                            <span>Quote ready. It is valid until this date.</span>
                          </div>
                        )}

                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 dark:border-zinc-800/80 text-[10.5px] text-slate-500 dark:text-zinc-400 flex-wrap gap-2">
                          <span className="flex items-center gap-1 font-medium truncate max-w-[190px]" title={ev.project.title}>
                            <CategoryIcon category={ev.project.category} size={11} className="text-[#EE6B50] shrink-0" />
                            <span className="truncate">
                              {ev.project.projectCode} · {STATUS_LABEL[ev.project.status]}
                            </span>
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            <span className="w-4 h-4 rounded-full bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 flex items-center justify-center">
                              <ShieldCheck size={9} className="text-slate-500 dark:text-zinc-400" />
                            </span>
                            <span className="text-[10px] text-slate-600 dark:text-zinc-300 font-medium">Coordinator</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Agenda */}
          <div className="pt-3 border-t border-slate-100 dark:border-zinc-800">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 mb-2">Coming up</div>
            {upcoming.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                {events.length === 0 ? 'No dates yet. Target dates from your requests show here.' : 'No upcoming dates.'}
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {upcoming.map(ev => (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => goToKey(ev.dateKey)}
                      className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-zinc-800/50 text-left cursor-pointer transition-colors"
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${KIND_META[ev.kind].dot}`} />
                      <span className="w-14 shrink-0 text-[11px] font-semibold text-slate-700 dark:text-zinc-300">{describeKey(ev.dateKey).short}</span>
                      <span className="flex-1 min-w-0 truncate text-xs text-slate-600 dark:text-zinc-400">{ev.project.title}</span>
                      <span className="shrink-0 text-[10px] text-slate-400 dark:text-zinc-500">{KIND_META[ev.kind].short}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
