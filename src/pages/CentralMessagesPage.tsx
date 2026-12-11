/* Messages: one thread per request. There is no "my requests" endpoint yet (PRJ-002),
   so the list holds requests opened or sent in this tab. */
import React from 'react';
import { MessageSquare, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useNavigation } from '../context/NavigationContext';
import { ChatThread } from '../components/chat/ChatThread';
import { NotAvailable, ProjectStatusBadge } from '../components/common/LoadStates';

const PANEL_SHADOW = 'shadow-[0_4px_16px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.04)]';

export const CentralMessagesPage: React.FC = () => {
  const { recentProjects } = useApp();
  const { currentRoute, navigate } = useNavigation();

  const selectedId = currentRoute.query.project || recentProjects[0]?.id || null;
  const selected = recentProjects.find((p) => p.id === selectedId);

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden">
      {/* Compact Page Header */}
      <div className="mb-2 shrink-0">
        <div className="h-[36px] flex items-center">
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white leading-none">Messages</h1>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-tight mt-0.5">
          Direct communication with your Coordinator for each request.
        </p>
      </div>

      {/* Two-column layout pinned to the screen */}
      <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-4 flex-1 min-h-0 overflow-hidden">
        {/* Left panel: conversation list */}
        <nav
          aria-label="Conversations"
          className={`bg-white dark:bg-zinc-900/90 border border-slate-200/90 dark:border-zinc-800 rounded-2xl p-2.5 flex flex-col h-full min-h-0 ${PANEL_SHADOW}`}
        >
          <div className="px-3 py-2.5 text-[11px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider flex items-center justify-between">
            <span>Your Conversations</span>
            <span className="px-2 py-0.5 rounded-full bg-stone-200/60 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-bold text-[10px]">
              {recentProjects.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 mt-1">
            {recentProjects.map((p) => {
              const isSelected = p.id === selectedId;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => navigate(`/messages?project=${encodeURIComponent(p.id)}`)}
                  className={`w-full text-left p-3 rounded-xl cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-orange-50/70 dark:bg-zinc-800 shadow-[0_2px_8px_-1px_rgba(238,107,80,0.15)] border border-orange-200/90 dark:border-orange-900/60'
                      : 'hover:bg-slate-50 dark:hover:bg-zinc-800/40 border border-transparent'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center border border-stone-200 dark:border-zinc-700 bg-orange-50 dark:bg-orange-950/50 text-[#EE6B50] dark:text-orange-400">
                      <ShieldCheck size={16} aria-hidden="true" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-baseline mb-0.5">
                        <h4
                          className={`text-xs truncate ${
                            isSelected ? 'font-bold text-[#EE6B50] dark:text-orange-400' : 'font-semibold text-slate-900 dark:text-white'
                          }`}
                        >
                          {p.title}
                        </h4>
                        <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500 shrink-0 ml-1 font-medium">{p.projectCode}</span>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mb-1 font-medium">Your Coordinator</div>

                      <ProjectStatusBadge status={p.status} size="sm" />
                    </div>
                  </div>
                </button>
              );
            })}
            {recentProjects.length === 0 && (
              <p className="px-3 py-4 text-xs text-slate-500 dark:text-zinc-400">Requests you open or send will be listed here.</p>
            )}
          </div>

          <p className="px-3 pt-2 text-[10.5px] text-slate-400 dark:text-zinc-500 border-t border-slate-100 dark:border-zinc-800">
            Showing requests from this session. A full list of your conversations is coming soon.
          </p>
        </nav>

        {/* Right panel: chat feed */}
        {selectedId ? (
          <ChatThread
            projectId={selectedId}
            variant="page"
            className="h-full"
            title={selected?.title}
            projectCode={selected?.projectCode}
            onOpenProject={() => navigate(`/work/${encodeURIComponent(selectedId)}`)}
          />
        ) : (
          <NotAvailable
            icon={MessageSquare}
            title="No conversation open"
            description="Open a request from My Work or send a new one, and its conversation with your Coordinator will appear here."
          />
        )}
      </div>
    </div>
  );
};
