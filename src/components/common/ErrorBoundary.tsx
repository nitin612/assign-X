/* Catches a render crash in one screen so the rest of the app keeps working. */
import React from 'react';
import { AlertCircle } from 'lucide-react';

interface Props {
  children: React.ReactNode;
  /** Changing this (for example the route) clears the error. */
  resetKey?: string;
}

interface State {
  failed: boolean;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  componentDidCatch(error: unknown) {
    // Kept out of production logs on purpose: messages can hold user data.
    if (import.meta.env.DEV) console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex flex-col items-center text-center py-16 px-6">
        <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 flex items-center justify-center mb-3">
          <AlertCircle size={20} className="text-rose-600 dark:text-rose-300" />
        </div>
        <div className="text-sm font-semibold text-slate-900 dark:text-white">Something went wrong on this page.</div>
        <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400 max-w-sm leading-relaxed">
          Your requests and messages are safe. Reload the page, or go back to your dashboard.
        </p>
        <div className="mt-4 flex gap-2">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.location.assign('/dashboard')}>
            Dashboard
          </button>
        </div>
      </div>
    );
  }
}
