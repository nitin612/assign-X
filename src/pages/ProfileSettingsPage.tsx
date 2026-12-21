/*
 * Profile & Settings (PRD 9.5):
 * - Profile: full name, email (read-only), WhatsApp number, segment, business name, DOB (read-only)
 * - Notifications: Email, WhatsApp, and Push toggles (In-app cannot be disabled)
 * - Security: Active sessions list, Log out everywhere, Login history
 * - Credits: Link to Credits & Referrals
 * - Danger zone: Delete account (requires typing DELETE, blocked while any project is non-terminal)
 * No passwords, no 2FA, no saved payment methods (PRD 3.1 & 14.3).
 */
import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Gift,
  HelpCircle,
  Laptop,
  Lock,
  LogOut,
  Trash2,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useNavigation } from '../context/NavigationContext';
import {
  ApiError,
  authService,
  errorMessage,
  formatDate,
  formatDateTime,
  userService,
  type ApiNotificationPreferences,
} from '../services';
import { CLIENT_SEGMENTS, type ClientSegment } from '../config/prdCategories';
import { NotAvailable, Skeleton } from '../components/common/LoadStates';
import type { LoginEvent, SessionItem } from '../types';

type Section = 'profile' | 'notifications' | 'security' | 'danger';

const E164 = /^\+[1-9]\d{6,14}$/;
const NON_TERMINAL_STATUSES = new Set([
  'awaiting_quote',
  'awaiting_payment',
  'in_progress',
  'in_review',
  'delivered',
]);

const cardClass =
  'bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 shadow-xs';

export const ProfileSettingsPage: React.FC = () => {
  const { currentUser, setCurrentUser, recentProjects, logoutUser } = useApp();
  const { navigate } = useNavigation();

  const [section, setSection] = useState<Section>('profile');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState(currentUser?.fullName ?? '');
  const [phoneE164, setPhoneE164] = useState(currentUser?.phoneE164 ?? '');
  const [segment, setSegment] = useState<'' | ClientSegment>(currentUser?.segment ?? '');
  const [businessName, setBusinessName] = useState(currentUser?.businessName ?? '');

  const [prefs, setPrefs] = useState<ApiNotificationPreferences | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginEvent[] | null>(null);
  const [historyMissing, setHistoryMissing] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      userService.getProfile(),
      userService.getNotificationPreferences(),
      userService.getSessions(),
      userService.getLoginHistory(),
    ]).then(([p, n, s, h]) => {
      if (cancelled) return;
      if (p.status === 'fulfilled') {
        const u = p.value;
        setCurrentUser(u);
        setFullName(u.fullName);
        setPhoneE164(u.phoneE164 ?? '');
        setSegment(u.segment ?? '');
        setBusinessName(u.businessName ?? '');
      }
      if (n.status === 'fulfilled') setPrefs(n.value);
      if (s.status === 'fulfilled') setSessions(s.value);
      if (h.status === 'fulfilled') {
        setLoginHistory(h.value);
        setHistoryMissing(false);
      } else if (
        h.status === 'rejected' &&
        h.reason instanceof ApiError &&
        (h.reason.isNotConnected || h.reason.status === 404 || h.reason.status === 501)
      ) {
        setHistoryMissing(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [setCurrentUser]);

  const hasNonTerminalProject = recentProjects.some((p) => NON_TERMINAL_STATUSES.has(p.prdStatus));

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (fullName.trim().length < 2 || fullName.trim().length > 80) {
      setError('Full name must be 2 to 80 characters.');
      return;
    }
    if (phoneE164.trim() && !E164.test(phoneE164.trim())) {
      setError('Enter your WhatsApp number in E.164 format (for example +919876543210).');
      return;
    }

    setSaving(true);
    try {
      const updated = await userService.updatePersonalInfo({
        fullName: fullName.trim(),
        phoneE164: phoneE164.trim() || undefined,
      });
      // Segment and business name are read-only until PATCH /users/me (ACC-001) exists.
      // The old company endpoint saves `companyName`, not the client's business name (AXN-12).
      setCurrentUser(updated);
      setNotice('Name and phone saved.');
    } catch (err) {
      setError(errorMessage(err, 'Could not save profile.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleChannel = async (key: 'notifyEmail' | 'whatsappOptIn' | 'notifyPush') => {
    if (!prefs) return;
    setError(null);
    setNotice(null);
    const nextVal = !prefs[key];
    setPrefs({ ...prefs, [key]: nextVal });
    try {
      const updated = await userService.updateNotificationPreferences({ [key]: nextVal });
      setPrefs(updated);
      setNotice('Notification preferences updated.');
    } catch (err) {
      setPrefs(prefs);
      setError(errorMessage(err, 'Could not update notification preferences.'));
    }
  };

  const revokeSession = async (id: string) => {
    setError(null);
    try {
      await userService.revokeSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      setNotice('Session signed out.');
    } catch (err) {
      setError(errorMessage(err, 'Could not revoke session.'));
    }
  };

  const handleLogoutAll = async () => {
    setError(null);
    try {
      await authService.logoutAll();
      await logoutUser();
      navigate('/login');
    } catch (err) {
      if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setError('Sign out everywhere is not available yet.');
      } else {
        setError(errorMessage(err, 'Could not log out all sessions.'));
      }
    }
  };

  const handleDeleteAccount = async () => {
    if (hasNonTerminalProject || deleteConfirm !== 'DELETE') return;
    setDeleting(true);
    setError(null);
    try {
      await userService.deleteAccount();
      await logoutUser();
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ACTIVE_PROJECTS') {
        // The server checks every project on the account, not just the ones open on this device (AX-40).
        setError('You have a project that is still open. Finish or cancel it first, then try again.');
      } else if (err instanceof ApiError && (err.isNotConnected || err.status === 404 || err.status === 501)) {
        setError('Deleting your account here is not available yet. Please contact Support to delete it.');
      } else {
        setError(errorMessage(err, 'Could not delete account right now.'));
      }
    } finally {
      setDeleting(false);
    }
  };

  const navItems: { id: Section; label: string; icon: typeof User }[] = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'security', label: 'Security', icon: Lock },
    { id: 'danger', label: 'Danger zone', icon: Trash2 },
  ];

  const inputCls =
    'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50]';

  return (
    <div className="w-full py-4 sm:py-6 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Manage your profile, notification channels, active sessions, and account.
        </p>
      </div>

      {notice && (
        <div role="status" className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Section nav + Credits & Help links (Help lives inside Settings on mobile per PRD 9.1) */}
        <aside className="md:col-span-4 lg:col-span-3 space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setError(null);
                  setNotice(null);
                }}
                className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 space-y-2">
            <button
              type="button"
              onClick={() => navigate('/credits')}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 text-sm font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-zinc-900 cursor-pointer"
            >
              <Gift className="w-4 h-4 shrink-0 text-[#D95236]" />
              <span>Credits & referrals</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/support')}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 text-sm font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-zinc-900 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 shrink-0 text-slate-500" />
              <span>Help & Support</span>
            </button>
          </div>
        </aside>

        {/* Active Section */}
        <div className="md:col-span-8 lg:col-span-9 space-y-6">
          {section === 'profile' && (
            <form onSubmit={saveProfile} className={`${cardClass} space-y-4`} noValidate>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white">Profile</h2>

              <div>
                <label htmlFor="set-name" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                  Full name
                </label>
                <input
                  id="set-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  minLength={2}
                  maxLength={80}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="set-email" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                  Email (read-only)
                </label>
                <input
                  id="set-email"
                  type="email"
                  readOnly
                  value={currentUser?.email ?? ''}
                  className={`${inputCls} opacity-70 cursor-not-allowed`}
                />
              </div>

              <div>
                <label htmlFor="set-whatsapp" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                  WhatsApp number (E.164)
                </label>
                <input
                  id="set-whatsapp"
                  type="tel"
                  value={phoneE164}
                  // "+" then at most 15 digits (the E.164 maximum).
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 15);
                    setPhoneE164(digits ? `+${digits}` : '');
                  }}
                  placeholder="+919876543210"
                  inputMode="tel"
                  maxLength={16}
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="set-segment" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                    You are (read-only)
                  </label>
                  <input
                    id="set-segment"
                    type="text"
                    readOnly
                    value={CLIENT_SEGMENTS.find((x) => x.value === segment)?.label ?? 'Not set'}
                    className={`${inputCls} opacity-70 cursor-not-allowed`}
                  />
                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">To change this, please contact Support.</p>
                </div>

                <div>
                  <label htmlFor="set-dob" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                    Date of birth (read-only)
                  </label>
                  <input
                    id="set-dob"
                    type="text"
                    readOnly
                    value={currentUser?.dateOfBirth ? formatDate(currentUser.dateOfBirth) : 'Not on file'}
                    className={`${inputCls} opacity-70 cursor-not-allowed`}
                  />
                </div>
              </div>

              {(segment === 'business' || segment === 'agency') && (
                <div>
                  <label htmlFor="set-biz" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">
                    Business name (read-only)
                  </label>
                  <input
                    id="set-biz"
                    type="text"
                    value={businessName || 'Not set'}
                    readOnly
                    className={`${inputCls} opacity-70 cursor-not-allowed`}
                  />
                </div>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#FA795C] to-[#D95236] text-white text-sm font-semibold hover:brightness-105 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save profile'}
                </button>
              </div>
            </form>
          )}

          {section === 'notifications' && (
            <div className={`${cardClass} space-y-4`}>
              <div>
                <h2 className="text-lg font-bold text-slate-950 dark:text-white">Notification channels</h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
                  In-app notifications are always active and cannot be disabled.
                </p>
              </div>

              {!prefs ? (
                <div role="status" className="divide-y divide-slate-200 dark:divide-zinc-800">
                  <span className="sr-only">Loading notification preferences...</span>
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex items-center justify-between gap-4 py-3.5">
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-3.5 w-40" />
                        <Skeleton className="h-2.5 w-64 max-w-full" />
                      </div>
                      <Skeleton className="h-6 w-11 rounded-full" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-zinc-800">
                  {(
                    [
                      { key: 'notifyEmail', label: 'Email', desc: 'Quotes, invoices, deliveries, and unread chat alerts.' },
                      { key: 'whatsappOptIn', label: 'WhatsApp', desc: 'Pre-approved status updates on WhatsApp.' },
                      { key: 'notifyPush', label: 'Push notifications', desc: 'Browser alerts for quotes, messages, and deliveries.' },
                    ] as const
                  ).map((ch) => (
                    <label key={ch.key} className="py-3.5 flex items-center justify-between gap-4 cursor-pointer">
                      <div>
                        <span className="block text-sm font-semibold text-slate-900 dark:text-white">{ch.label}</span>
                        <span className="block text-xs text-slate-500 dark:text-zinc-400">{ch.desc}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(prefs[ch.key])}
                        onChange={() => void toggleChannel(ch.key)}
                        className="w-5 h-5 rounded accent-[#EE6B50]"
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === 'security' && (
            <div className="space-y-5">
              <div className={`${cardClass} space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-950 dark:text-white">Active sessions</h2>
                    <p className="text-xs text-slate-600 dark:text-zinc-400">
                      Signed in with passwordless email verification.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleLogoutAll()}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log out everywhere</span>
                  </button>
                </div>

                {sessions.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-zinc-400">No active sessions listed.</p>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-zinc-800">
                    {sessions.map((s) => (
                      <li key={s.id} className="py-3 flex items-center justify-between gap-4 text-xs sm:text-sm">
                        <div className="flex items-start gap-3 min-w-0">
                          <Laptop className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate">
                              {s.device || 'Browser session'} {s.isCurrent ? '(this device)' : ''}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-zinc-400">
                              {s.ip ? `${s.ip} · ` : ''}Signed in {formatDateTime(s.createdAt)}
                              {s.lastUsedAt ? ` · Last used ${formatDateTime(s.lastUsedAt)}` : ''}
                            </p>
                          </div>
                        </div>
                        {!s.isCurrent && (
                          <button
                            type="button"
                            onClick={() => void revokeSession(s.id)}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className={`${cardClass} space-y-3`}>
                <h2 className="text-base font-bold text-slate-950 dark:text-white">Login history</h2>
                {historyMissing ? (
                  <NotAvailable
                    compact
                    title="Sign-in history is not available yet"
                    description="Your recent sign-ins will show here soon."
                  />
                ) : !loginHistory || loginHistory.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-zinc-400">No login history recorded yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-zinc-800 text-xs">
                    {loginHistory.map((item) => (
                      <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                        <span>
                          {item.device || 'Web sign-in'}
                          {item.ip ? ` (${item.ip})` : ''}
                          {item.success === false ? ' · Failed attempt' : ''}
                        </span>
                        <span className="text-slate-500">{formatDateTime(item.at)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {section === 'danger' && (
            <div className={`${cardClass} border-rose-200 dark:border-rose-900/60 space-y-4`}>
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-lg font-bold text-rose-900 dark:text-rose-200">Delete account</h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                    Deleting your account terminates your session immediately and permanently deletes personal data after 30 days. Financial and invoice records are retained anonymously as required by law.
                  </p>
                </div>
              </div>

              {hasNonTerminalProject ? (
                <div role="status" className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                  Account deletion is blocked while you have a project in Preparing your quote, Quote ready, In progress, Final checks, or Ready for your approval.
                </div>
              ) : (
                <div className="space-y-3 max-w-sm">
                  <label htmlFor="delete-confirm" className="block text-xs font-semibold text-slate-800 dark:text-zinc-200">
                    Type <span className="font-mono font-bold">DELETE</span> to confirm
                  </label>
                  <input
                    id="delete-confirm"
                    type="text"
                    value={deleteConfirm}
                    onChange={(e) => setDeleteConfirm(e.target.value)}
                    placeholder="DELETE"
                    className={inputCls}
                  />
                  <button
                    type="button"
                    disabled={deleting || deleteConfirm !== 'DELETE'}
                    onClick={() => void handleDeleteAccount()}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {deleting ? 'Deleting...' : 'Delete my account'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
