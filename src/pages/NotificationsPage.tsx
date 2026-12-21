/* Notifications Center, from GET /notifications. */
import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useNavigation } from '../context/NavigationContext';
import {
  Bell,
  Briefcase,
  MessageSquare,
  CreditCard,
  CheckCircle2,
  CheckCheck
} from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorBlock, Loading } from '../components/common/LoadStates';
import { relativeTime } from '../services';
import type { NotificationCategory } from '../types';
import { notificationTarget } from '../lib/notificationTarget';

const categories: { id: 'all' | NotificationCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'work', label: 'Work Updates' },
  { id: 'messages', label: 'Messages' },
  { id: 'payments', label: 'Payments' },
  { id: 'system', label: 'System' }
];

const getNotificationIcon = (category: NotificationCategory) => {
  switch (category) {
    case 'approvals': return <CheckCircle2 size={16} color="#B45309" />;
    case 'work': return <Briefcase size={16} color="#EE6B50" />;
    case 'messages': return <MessageSquare size={16} color="#475569" />;
    case 'payments': return <CreditCard size={16} color="#059669" />;
    default: return <Bell size={16} color="#64748B" />;
  }
};

export const NotificationsPage: React.FC = () => {
  const { notifications, unreadCount, reloadNotifications, markNotificationAsRead, markAllNotificationsAsRead } = useApp();
  const { navigate } = useNavigation();

  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationCategory>('all');

  const filteredNotifications = notifications.data.filter(n => {
    if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
    return true;
  });

  const isLoading = (notifications.state === 'loading' || notifications.state === 'idle') && notifications.data.length === 0;

  return (
    <div className="w-full pt-4 sm:pt-6 pb-12">
      <div className="flex items-center justify-between gap-4 mb-5 flex-wrap">
        <div>
          <div className="h-[46px] flex items-center">
            <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-none">
              Notifications
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 font-normal leading-relaxed mt-1">
            {unreadCount > 0
              ? `Live alerts about your requests, approvals and messages. ${unreadCount} unread.`
              : 'Live alerts about your requests, approvals and messages.'}
          </p>
        </div>

        <button
          className="btn btn-secondary btn-sm"
          onClick={markAllNotificationsAsRead}
          disabled={unreadCount === 0}
        >
          <CheckCheck size={14} />
          <span>Mark all as read</span>
        </button>
      </div>

      {/* Categories Filter Tabs */}
      <div className="tabs-nav" style={{ marginBottom: 'var(--space-5)' }} role="tablist">
        {categories.map(cat => (
          <button
            key={cat.id}
            role="tab"
            aria-selected={categoryFilter === cat.id}
            className={`tab-btn ${categoryFilter === cat.id ? 'active' : ''}`}
            onClick={() => setCategoryFilter(cat.id)}
          >
            <span>{cat.label}</span>
          </button>
        ))}
      </div>

      {notifications.state === 'error' && (
        <div style={{ marginBottom: 'var(--space-5)' }}>
          <ErrorBlock
            message={notifications.error ?? 'Could not load notifications.'}
            onRetry={() => void reloadNotifications()}
          />
        </div>
      )}

      {/* Notifications List */}
      {isLoading ? (
        <Loading label="Loading notifications..." variant="list" count={6} />
      ) : filteredNotifications.length === 0 ? (
        notifications.state === 'error' ? null : (
          <EmptyState
            icon={Bell}
            title="No notifications in this category"
            description="You're all caught up. New updates about your requests will show up here."
          />
        )
      ) : (
        <ul className="card shadow-[0_4px_20px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.03)] border border-slate-200/90 dark:border-white/10" style={{ padding: 0, overflow: 'hidden' }}>
          {filteredNotifications.map((notif, index) => {
            const target = notificationTarget(notif);
            return (
              <li key={notif.id}>
                <button
                  type="button"
                  onClick={() => {
                    markNotificationAsRead(notif.id);
                    if (target) {
                      navigate(target);
                    }
                  }}
                  className="w-full text-left"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '14px',
                    padding: '14px var(--space-5)',
                    borderBottom: index !== filteredNotifications.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                    backgroundColor: notif.isRead ? 'var(--bg-surface)' : 'var(--brand-subtle)',
                    cursor: 'pointer',
                    transition: 'background-color var(--transition-fast)'
                  }}
                >
                  <span
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '9999px',
                      backgroundColor: notif.isRead ? 'var(--bg-subtle)' : '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: '2px',
                      border: '1px solid var(--border-default)'
                    }}
                  >
                    {getNotificationIcon(notif.category)}
                  </span>

                  <span style={{ flex: 1, minWidth: 0, display: 'block' }}>
                    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '2px' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <span style={{ fontSize: '14px', fontWeight: notif.isRead ? 500 : 600, color: 'var(--text-primary)' }}>
                          {notif.title}
                        </span>
                        {!notif.isRead && (
                          <span
                            aria-label="Unread"
                            style={{ width: '6px', height: '6px', borderRadius: '9999px', backgroundColor: 'var(--brand-primary)', flexShrink: 0 }}
                          />
                        )}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', flexShrink: 0 }}>
                        {relativeTime(notif.createdAt)}
                      </span>
                    </span>

                    <span style={{ display: 'block', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                      {notif.message}
                    </span>

                    {notif.projectTitle && (
                      <span style={{ display: 'block', fontSize: '11px', color: 'var(--brand-primary)', marginTop: '4px', fontWeight: 500 }}>
                        {notif.projectTitle}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
