import React from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { PublicHeader } from '../components/common/PublicHeader';
import { PublicFooter } from '../components/common/PublicFooter';
import { useNavigation } from '../context/NavigationContext';

const STEPS = [
  {
    number: '01',
    title: 'Describe what you need in plain words',
    body: 'Start from the homepage or pick a category. Answer concrete category questions and attach reference files without creating an account first.',
  },
  {
    number: '02',
    title: 'Receive one fixed upfront quote',
    body: 'A Coordinator reviews your brief and sends a single fixed price with a committed delivery duration. No bidding, no hourly billing surprises.',
  },
  {
    number: '03',
    title: 'Pay in full and track progress',
    body: 'Once paid through Razorpay, a vetted specialist is assigned internally. Watch live progress updates and message your Coordinator in one thread.',
  },
  {
    number: '04',
    title: 'Quality-checked delivery and approval',
    body: 'Every deliverable is checked by a supervisor before it reaches you. Request up to three free revisions within the brief, then approve to download final files and your invoice.',
  },
];

export const HowItWorksPage: React.FC = () => {
  const { navigate } = useNavigation();

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#09090D] text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-12">
        <div className="max-w-2xl">
          <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-[#D4F870] text-slate-950">
            How AssignX works
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Managed delivery from brief to approval
          </h1>
          <p className="mt-3 text-base text-slate-600 dark:text-zinc-300 leading-relaxed">
            AssignX is not a freelance marketplace. You do not search directories, compare bids, or manage contractors. One Coordinator handles your task end to end.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {STEPS.map((s) => (
            <div
              key={s.number}
              className="p-6 rounded-2xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 shadow-2xs"
            >
              <span className="text-xs font-bold font-mono text-[#D95236] dark:text-[#FA795C]">{s.number}</span>
              <h2 className="mt-2 text-lg font-bold text-slate-950 dark:text-white">{s.title}</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#111116] border border-slate-200 dark:border-zinc-800 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Included on every task</span>
            </div>
            <h2 className="text-xl font-bold text-slate-950 dark:text-white">
              Supervisor review, confidentiality, and three free revisions
            </h2>
            <ul className="space-y-1.5 text-sm text-slate-600 dark:text-zinc-400">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Originality and AI-detection report included with written deliverables</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Cancel free of charge before payment is made</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => navigate('/create')}
            className="min-h-[44px] px-6 py-3 rounded-full bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 cursor-pointer shrink-0"
          >
            <span>Start a task</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
};
