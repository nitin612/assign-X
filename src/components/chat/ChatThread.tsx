/* Project chat thread. Other people show only as "Coordinator", "[Discipline] Expert" or "AssignX". */
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Download,
  Loader2,
  Paperclip,
  RotateCw,
  Send,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ChatAttachment, ChatMessage } from '../../types';
import { useProjectChat } from '../../hooks/useProjectChat';
import { CHAT_LIMITS, chatService, dayGroup, errorMessage, formatBytes, formatTime } from '../../services';
import { ATTACHMENT_ACCEPT, validateAttachmentFiles } from '../../lib/attachments';
import { ErrorBlock, Loading } from '../common/LoadStates';
import { VIRTUALIZE_ABOVE, VirtualMessageList } from './VirtualMessageList';

/** "tab" matches the project workspace Messages tab; "page" matches the central Messages page. */
export type ChatThreadVariant = 'tab' | 'page';

const STYLES: Record<
  ChatThreadVariant,
  { header: string; feed: string; bubble: string; other: string; composer: string; avatar: string; attachHover: string }
> = {
  tab: {
    header:
      'bg-white/85 dark:bg-[#121216]/85 backdrop-blur-md border border-stone-200/80 dark:border-zinc-800/80 rounded-2xl px-5 py-3.5 shadow-xs mb-3',
    feed: 'px-2 py-3 gap-4',
    bubble: 'p-4 text-sm shadow-xs',
    other: 'bg-white dark:bg-[#121216] text-slate-800 dark:text-slate-100 border border-stone-200/80 dark:border-zinc-800/80 rounded-tl-xs',
    composer:
      'mt-3 bg-white dark:bg-[#121216] border border-stone-200/90 dark:border-zinc-800/90 rounded-2xl p-2 shadow-xs',
    avatar: 'w-10 h-10',
    attachHover: 'hover:bg-slate-100',
  },
  page: {
    header:
      'bg-white dark:bg-zinc-900/90 border border-slate-200/90 dark:border-zinc-800 rounded-2xl px-5 py-3 shadow-[0_4px_16px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.04)] mb-3',
    feed: 'px-2 py-2 gap-3.5',
    bubble: 'p-3.5 text-[13.5px]',
    other:
      'bg-white dark:bg-zinc-900 text-slate-800 dark:text-slate-100 border border-slate-200/90 dark:border-zinc-800 rounded-tl-xs shadow-[0_3px_12px_-2px_rgba(15,23,42,0.06)]',
    composer:
      'mt-2 bg-white dark:bg-zinc-900/95 border border-slate-200/90 dark:border-zinc-800 rounded-2xl p-2 shadow-[0_6px_20px_-3px_rgba(15,23,42,0.08),0_2px_6px_-1px_rgba(15,23,42,0.04)]',
    avatar: 'w-9 h-9',
    attachHover: 'hover:bg-stone-100',
  },
};

async function saveAttachment(projectId: string, att: ChatAttachment) {
  const blob = await chatService.downloadAttachment(projectId, att.id);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = att.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Neutral badge in place of a photo: a shield for the Coordinator, otherwise the label's first letter. */
const RoleAvatar: React.FC<{ role: ChatMessage['senderRole']; label: string; className?: string; iconSize?: number }> = ({
  role,
  label,
  className = 'w-8 h-8',
  iconSize = 15,
}) => (
  <div
    aria-hidden="true"
    className={`${className} rounded-full shrink-0 flex items-center justify-center border border-stone-200 dark:border-zinc-700 shadow-xs ${
      role === 'coordinator'
        ? 'bg-orange-50 dark:bg-orange-950/50 text-[#EE6B50] dark:text-orange-400'
        : 'bg-stone-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300'
    }`}
  >
    {role === 'coordinator' ? (
      <ShieldCheck size={iconSize} />
    ) : (
      <span className="text-xs font-bold">{(label.trim()[0] ?? 'A').toUpperCase()}</span>
    )}
  </div>
);

const Bubble: React.FC<{
  m: ChatMessage;
  projectId: string;
  variant: ChatThreadVariant;
  onRetry: (id: string) => void;
  onDiscard: (id: string) => void;
  onError: (msg: string) => void;
}> = ({ m, projectId, variant, onRetry, onDiscard, onError }) => {
  if (m.kind === 'system') {
    return (
      <div className="text-center my-1">
        <span className="inline-block text-[11px] font-medium text-slate-500 dark:text-zinc-400 bg-stone-100/80 dark:bg-zinc-800/60 px-3 py-1 rounded-full max-w-[80%]">
          {m.body}
        </span>
      </div>
    );
  }
  const s = STYLES[variant];
  const own = m.isOwn;
  const isHeld = own && (m.status === 'held' || m.status === 'in_review' || m.status === 'blocked');
  const pendingUpload = m.status === 'sending' || m.status === 'failed' || m.status === 'queued';

  const bubbleTone = own
    ? 'bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white rounded-tr-xs shadow-[0_3px_12px_-2px_rgba(238,107,80,0.35)]'
    : s.other;

  const attachTone = own
    ? 'border-white/20 text-orange-100'
    : 'border-stone-100 dark:border-zinc-800 text-[#EE6B50] dark:text-orange-400';

  return (
    <div className={`flex gap-3 ${own ? 'justify-end' : 'justify-start'}`}>
      {!own && <RoleAvatar role={m.senderRole} label={m.senderLabel} className="w-8 h-8 mt-1" iconSize={14} />}

      <div className={`flex flex-col ${own ? 'items-end' : 'items-start'} max-w-[78%] min-w-0`}>
        {!own && <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 px-1 mb-1">{m.senderLabel}</span>}
        <div
          className={`${s.bubble} rounded-2xl leading-relaxed whitespace-pre-wrap break-words ${bubbleTone} ${
            m.status === 'sending' || m.status === 'queued' ? 'opacity-70' : isHeld ? 'opacity-60' : ''
          }`}
        >
          {m.body}

          {m.attachments.length > 0 && (
            <div className={`mt-2.5 pt-2 border-t text-xs font-medium flex flex-col gap-1 ${attachTone}`}>
              {m.attachments.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={pendingUpload}
                  title={pendingUpload ? undefined : `Download ${a.name}`}
                  onClick={() => saveAttachment(projectId, a).catch((err) => onError(errorMessage(err, 'Could not download the file.')))}
                  className={`flex items-center gap-1.5 text-left min-w-0 ${pendingUpload ? 'cursor-default' : 'cursor-pointer hover:opacity-80'}`}
                >
                  <Paperclip size={12} className="shrink-0" />
                  <span className="underline truncate">{a.name}</span>
                  <span className="opacity-75 text-[11px] shrink-0">({formatBytes(a.sizeBytes)})</span>
                  {!pendingUpload && <Download size={11} className="shrink-0 opacity-75" />}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-zinc-500 mt-1 px-1">
          {m.status === 'sending' && (
            <span className="flex items-center gap-1">
              <Loader2 size={11} className="animate-spin" /> Sending
            </span>
          )}
          {m.status === 'failed' && m.clientMessageId && (
            <span className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <AlertCircle size={12} /> Not sent
              <button type="button" className="underline cursor-pointer flex items-center gap-0.5" onClick={() => onRetry(m.clientMessageId!)}>
                <RotateCw size={10} /> Retry
              </button>
              <button type="button" className="underline cursor-pointer" onClick={() => onDiscard(m.clientMessageId!)}>
                Delete
              </button>
            </span>
          )}
          {m.status === 'queued' && m.clientMessageId && (
            <span className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <Clock size={12} aria-hidden="true" /> Waiting to send
              <button type="button" className="underline cursor-pointer flex items-center gap-0.5" onClick={() => onRetry(m.clientMessageId!)}>
                <RotateCw size={10} aria-hidden="true" /> Try now
              </button>
              <button type="button" className="underline cursor-pointer" onClick={() => onDiscard(m.clientMessageId!)}>
                Cancel
              </button>
            </span>
          )}
          {m.status !== 'sending' && m.status !== 'failed' && m.status !== 'queued' && <span>{formatTime(m.createdAt)}</span>}
          {own && m.status === 'sent' && <Check size={13} className="text-[#EE6B50]" aria-label="Sent" />}
        </div>

        {isHeld && (
          <p className="text-xs italic text-slate-500 dark:text-zinc-400 px-1 mt-0.5">
            This message is being reviewed.
          </p>
        )}
      </div>
    </div>
  );
};

export interface ChatThreadProps {
  projectId: string;
  className?: string;
  variant?: ChatThreadVariant;
  /** Project title to show before the chat meta loads. */
  title?: string;
  projectCode?: string;
  /** When given, the project title in the header opens the request. */
  onOpenProject?: () => void;
}

/** Remounts per project so the draft, picked files and scroll position never carry over to another conversation. */
export const ChatThread: React.FC<ChatThreadProps> = (props) => <ChatThreadInner key={props.projectId} {...props} />;

const ChatThreadInner: React.FC<ChatThreadProps> = ({ projectId, className = '', variant = 'tab', title, projectCode, onOpenProject }) => {
  const chat = useProjectChat(projectId);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stick = useRef(true);
  const lastId = chat.messages[chat.messages.length - 1]?.id;
  const lastMessage = chat.messages[chat.messages.length - 1];
  const latestAnnouncement = lastMessage && !lastMessage.isOwn ? `New message from ${lastMessage.senderLabel}` : '';
  const s = STYLES[variant];

  // Keep the view pinned to the newest message unless the reader scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lastId, chat.state]);

  const getScrollElement = useCallback(() => scroller.current, []);
  const stickToBottom = useCallback(() => stick.current, []);
  const virtual = chat.messages.length > VIRTUALIZE_ABOVE;
  const queuedCount = chat.messages.filter((m) => m.status === 'queued').length;

  const renderRow = (i: number) => {
    const m = chat.messages[i];
    const day = dayGroup(m.createdAt);
    const divider = i === 0 || dayGroup(chat.messages[i - 1].createdAt) !== day;
    return (
      <>
        {divider && (
          <div className={`text-center my-1 ${virtual ? 'mb-3' : ''}`}>
            <span className="text-[11px] font-medium text-slate-400 dark:text-zinc-500 bg-stone-100/80 dark:bg-zinc-800/60 px-3 py-1 rounded-full">
              {day}
            </span>
          </div>
        )}
        <Bubble m={m} projectId={projectId} variant={variant} onRetry={chat.retry} onDiscard={chat.discard} onError={setLocalError} />
      </>
    );
  };

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 40 && chat.hasMore && !chat.loadingOlder) {
      const before = el.scrollHeight;
      void chat.loadOlder().then(() => {
        requestAnimationFrame(() => {
          if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight - before;
        });
      });
    }
  };

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const err = chat.send(text, files);
    if (err) return setLocalError(err);
    setLocalError(null);
    setText('');
    setFiles([]);
    stick.current = true;
  };

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    if (fileRef.current) fileRef.current.value = '';
    const existingBytes = files.reduce((sum, f) => sum + f.size, 0);
    const { accepted, error } = await validateAttachmentFiles(picked, files.length, existingBytes);
    setLocalError(error);
    if (accepted.length) setFiles((prev) => [...prev, ...accepted]);
  };

  const shownError = localError ?? (chat.state === 'ready' ? chat.error : null);
  const headerTitle = chat.meta?.title ?? title;
  const headerCode = chat.meta?.projectCode ?? projectCode;
  const liveTitle = chat.connected ? 'New messages appear as they arrive' : 'Reconnecting. Messages still send.';
  const queuedNote =
    queuedCount > 0 ? `${queuedCount === 1 ? '1 message is' : `${queuedCount} messages are`} waiting to send. They will go in order when you are back online.` : null;

  return (
    <div className={`flex flex-col min-h-0 min-w-0 overflow-hidden ${className}`}>
      {/* Header bar: Coordinator badge with live dot */}
      <div className={`${s.header} flex items-center justify-between gap-3 shrink-0`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <RoleAvatar role="coordinator" label="Coordinator" className={s.avatar} iconSize={variant === 'tab' ? 18 : 16} />
            <span
              title={liveTitle}
              className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-zinc-900 ${chat.connected ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-zinc-600'}`}
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white">Your Coordinator</span>
              {headerCode && (
                <span className="text-[10.5px] font-bold font-mono text-[#EE6B50] dark:text-orange-400 bg-orange-50 dark:bg-orange-950/60 border border-orange-200/70 dark:border-orange-900 px-2 py-0.5 rounded-full">
                  {headerCode}
                </span>
              )}
            </div>
            {variant === 'page' && headerTitle ? (
              <div className="text-xs text-slate-500 dark:text-zinc-400 truncate max-w-md">
                Project:{' '}
                {onOpenProject ? (
                  <button type="button" onClick={onOpenProject} className="font-semibold text-slate-700 dark:text-zinc-300 hover:underline cursor-pointer">
                    {headerTitle}
                  </button>
                ) : (
                  <strong className="text-slate-700 dark:text-zinc-300 font-semibold">{headerTitle}</strong>
                )}
              </div>
            ) : (
              <span className="text-xs text-slate-500 dark:text-zinc-400">{chat.connected ? 'Replies appear here as they arrive' : 'Reconnecting. Messages still send.'}</span>
            )}
          </div>
        </div>

        <div
          title={liveTitle}
          className={`hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400 ${
            variant === 'tab' ? 'bg-slate-50 dark:bg-zinc-800/60 border-slate-200/70' : 'bg-stone-100/70 dark:bg-zinc-800/60 border-stone-200/60'
          } border dark:border-zinc-700/60 px-3 py-1.5 rounded-full shrink-0`}
        >
          <Shield size={13} className="text-[#EE6B50] dark:text-orange-400" />
          <span>{chat.connected ? 'Live' : 'Offline'}</span>
        </div>
      </div>

      {/* Messages feed, blended with the canvas */}
      {/* aria-live="off": rows mount and unmount as the long list scrolls; only the span below announces. */}
      <div
        ref={scroller}
        onScroll={onScroll}
        tabIndex={0}
        className={`flex-1 min-h-0 overflow-y-auto flex flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EE6B50]/40 rounded-xl ${s.feed}`}
        role="log"
        aria-label="Messages"
        aria-live="off"
      >
        {/* Only the newest message is announced, not the whole feed (AX-56). */}
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {latestAnnouncement}
        </span>
        {variant === 'tab' && (
          <div className="text-center my-1">
            <span className="text-[11px] font-medium text-slate-400 dark:text-zinc-500 bg-stone-100/80 dark:bg-zinc-800/60 px-3 py-1 rounded-full">
              Direct communication with your Coordinator
            </span>
          </div>
        )}
        {chat.state === 'loading' && <Loading label="Loading messages..." variant="chat" />}
        {chat.state === 'error' && <ErrorBlock message={chat.error ?? 'Could not load messages.'} onRetry={() => void chat.reload()} />}
        {chat.state === 'ready' && (
          <>
            {chat.loadingOlder && <Loading label="Loading older messages..." variant="chat" />}
            {chat.messages.length === 0 && (
              <p className="m-auto text-center text-sm text-slate-500 dark:text-zinc-400 max-w-xs">
                No messages yet. Ask your Coordinator anything about this request.
              </p>
            )}
            {virtual ? (
              // Long threads: only the rows near the visible area are rendered (AX-56).
              <VirtualMessageList
                count={chat.messages.length}
                getKey={(i) => chat.messages[i].clientMessageId ?? chat.messages[i].id}
                renderRow={renderRow}
                getScrollElement={getScrollElement}
                lastKey={lastId}
                stickToBottom={stickToBottom}
                gap={variant === 'tab' ? 16 : 14}
              />
            ) : (
              chat.messages.map((m, i) => <React.Fragment key={m.clientMessageId ?? m.id}>{renderRow(i)}</React.Fragment>)
            )}
          </>
        )}
      </div>

      {/* Composer */}
      {chat.state === 'ready' && !chat.canSend ? (
        <div className={`${s.composer} px-4 py-3 text-xs text-slate-500 dark:text-zinc-400 shrink-0`}>
          {chat.meta?.readOnly || chat.meta?.blockedReason === 'read_only'
            ? 'This conversation is closed. You can still read it.'
            : 'You cannot send messages here.'}
        </div>
      ) : (
        <div className="shrink-0">
          <form
            onSubmit={submit}
            className={`${s.composer} focus-within:border-[#EE6B50] focus-within:shadow-[0_8px_24px_-4px_rgba(238,107,80,0.18)] transition-all`}
          >
            {queuedNote && (
              <p className="text-xs text-amber-700 dark:text-amber-400 mb-2 px-2">{queuedNote}</p>
            )}
            {shownError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 mb-2 px-2">
                {shownError}
              </p>
            )}
            {files.length > 0 && (
              <ul className="flex flex-col gap-1.5 mb-2">
                {files.map((f, i) => (
                  <li
                    key={`${f.name}-${i}`}
                    className="flex items-center justify-between px-3 py-1.5 bg-orange-50 dark:bg-orange-950/40 border border-orange-100 dark:border-orange-900 rounded-xl text-xs text-orange-700 dark:text-orange-300"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Paperclip size={12} className="shrink-0" />
                      <span className="truncate">{f.name}</span>
                      <span className="opacity-75 shrink-0">({formatBytes(f.size)})</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${f.name}`}
                      onClick={() => setFiles(files.filter((_, j) => j !== i))}
                      className="text-orange-500 hover:text-orange-700 ml-2 cursor-pointer shrink-0"
                    >
                      <X size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-2 px-1">
              <input ref={fileRef} type="file" multiple accept={ATTACHMENT_ACCEPT} className="hidden" onChange={pick} />
              <button
                type="button"
                aria-label="Attach files"
                title="Attach file"
                disabled={chat.state !== 'ready'}
                onClick={() => fileRef.current?.click()}
                className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-700 dark:hover:text-zinc-300 ${s.attachHover} dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none`}
              >
                <Paperclip size={18} />
              </button>

              <label htmlFor={`chat-input-${projectId}`} className="sr-only">
                Message
              </label>
              <textarea
                id={`chat-input-${projectId}`}
                rows={1}
                value={text}
                maxLength={CHAT_LIMITS.maxBodyLength}
                disabled={chat.state !== 'ready'}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  const isCoarsePointer =
                    typeof window !== 'undefined' &&
                    typeof window.matchMedia === 'function' &&
                    window.matchMedia('(pointer: coarse)').matches;
                  if (!isCoarsePointer && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                  }
                }}
                placeholder={variant === 'tab' ? 'Reply to your Coordinator...' : 'Message your Coordinator...'}
                className="flex-1 resize-none max-h-32 bg-transparent border-none outline-none text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 px-2 py-1.5"
              />

              <button
                type="submit"
                aria-label="Send"
                disabled={chat.state !== 'ready' || !text.trim()}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] hover:brightness-105 active:scale-98 text-white disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer shadow-xs"
              >
                <Send size={15} />
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
