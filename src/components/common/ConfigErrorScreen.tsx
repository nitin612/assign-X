import React from 'react';
import { AlertTriangle } from 'lucide-react';

export const ConfigErrorScreen: React.FC<{ message: string }> = ({ message }) => (
  <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5] dark:bg-[#09090D] px-6 text-slate-900 dark:text-white">
    <div className="max-w-md w-full rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#121216] p-6 space-y-3 text-center shadow-xs">
      <AlertTriangle className="w-8 h-8 text-rose-600 dark:text-rose-400 mx-auto" />
      <h1 className="text-lg font-bold">Configuration required</h1>
      <p className="text-sm text-slate-600 dark:text-zinc-400">{message}</p>
    </div>
  </div>
);
