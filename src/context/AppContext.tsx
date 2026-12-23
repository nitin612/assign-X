/* App-wide state. Holds only what the backend returned; there is no mock data. */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Category, NotificationItem, Project, SupportTicket, UserProfile } from '../types';
import {
  FALLBACK_CATEGORIES,
  authService,
  disconnectRealtime,
  errorMessage,
  notificationService,
  onNotification,
  onSessionExpired,
  ticketService,
  workService,
  type CreateTicketPayload,
} from '../services';

export type LoadState = 'idle' | 'loading' | 'ready' | 'error';
export type AuthStatus = 'checking' | 'signed_in' | 'signed_out';

/** A verified email with no account yet. The dashboard opens with only the profile form usable. */
export interface PendingSignup {
  email: string;
  signupToken?: string;
}

interface Loadable<T> {
  data: T;
  state: LoadState;
  error?: string;
}

interface AppContextType {
  // Auth
  authStatus: AuthStatus;
  isLoggedIn: boolean;
  currentUser: UserProfile | null;
  /** Set when the email is verified but the client profile is not complete yet. */
  pendingSignup: PendingSignup | null;
  /** Opens the dashboard in profile-completion mode after a verified email with no account. */
  beginPendingSignup: (pending: PendingSignup) => void;
  /** Drops the pending profile (used by "Log out" before the profile is complete). */
  cancelPendingSignup: () => void;
  /** Call after any successful sign-in flow (password, 2FA, email code, register). */
  completeSignIn: (user: UserProfile) => void;
  setCurrentUser: (user: UserProfile) => void;
  logoutUser: () => Promise<void>;
  refreshUserProfile: () => Promise<void>;

  // Work
  categories: Category[];
  /** Requests created or opened in this tab. There is no list endpoint yet. */
  recentProjects: Project[];
  rememberProject: (project: Project) => void;
  drafts: Loadable<Project[]>;
  reloadDrafts: () => Promise<void>;

  // Notifications
  notifications: Loadable<NotificationItem[]>;
  unreadCount: number;
  reloadNotifications: () => Promise<void>;
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;

  // Support
  tickets: Loadable<SupportTicket[]>;
  reloadTickets: () => Promise<void>;
  createTicket: (payload: CreateTicketPayload) => Promise<SupportTicket>;

  // UI
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  toggleSidebar: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const RECENT_KEY = 'assignx.recentProjectIds';
const PENDING_SIGNUP_KEY = 'assignx.pendingSignup';

function readPendingSignup(): PendingSignup | null {
  try {
    const raw = sessionStorage.getItem(PENDING_SIGNUP_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object' && typeof (parsed as PendingSignup).email === 'string') {
      const { email, signupToken } = parsed as PendingSignup;
      return { email, signupToken: typeof signupToken === 'string' ? signupToken : undefined };
    }
  } catch {
    /* ignore */
  }
  return null;
}

function writePendingSignup(pending: PendingSignup | null) {
  try {
    if (pending) sessionStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify(pending));
    else sessionStorage.removeItem(PENDING_SIGNUP_KEY);
  } catch {
    /* ignore */
  }
}
const MAX_RECENT = 20;

function readRecentIds(): string[] {
  try {
    const raw = sessionStorage.getItem(RECENT_KEY);
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function writeRecentIds(ids: string[]) {
  try {
    sessionStorage.setItem(RECENT_KEY, JSON.stringify(ids.slice(0, MAX_RECENT)));
  } catch {
    /* ignore */
  }
}

function readSidebarPref(): boolean {
  try {
    return localStorage.getItem('assignx_sidebar_collapsed') === 'true';
  } catch {
    return false;
  }
}

const empty = <T,>(data: T): Loadable<T> => ({ data, state: 'idle' });

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Always try /auth/me (and cookie/session refresh on 401) on boot so reloads preserve sessions.
  const [authStatus, setAuthStatus] = useState<AuthStatus>('checking');
  const [currentUser, setCurrentUserState] = useState<UserProfile | null>(null);
  const [pendingSignup, setPendingSignup] = useState<PendingSignup | null>(readPendingSignup);

  const [categories, setCategories] = useState<Category[]>(FALLBACK_CATEGORIES);
  const [recentProjects, setRecentProjects] = useState<Project[]>([]);
  const [drafts, setDrafts] = useState<Loadable<Project[]>>(empty([]));
  const [notifications, setNotifications] = useState<Loadable<NotificationItem[]>>(empty([]));
  const [unreadCount, setUnreadCount] = useState(0);
  const [tickets, setTickets] = useState<Loadable<SupportTicket[]>>(empty([]));

  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsedState] = useState<boolean>(readSidebarPref);

  const isLoggedIn = authStatus === 'signed_in';

  const resetSessionData = useCallback(() => {
    setCurrentUserState(null);
    setRecentProjects([]);
    setDrafts(empty([]));
    setNotifications(empty([]));
    setUnreadCount(0);
    setTickets(empty([]));
    try {
      sessionStorage.removeItem(RECENT_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  /* ---------- Auth ---------- */

  const beginPendingSignup = useCallback((pending: PendingSignup) => {
    writePendingSignup(pending);
    setPendingSignup(pending);
  }, []);

  const cancelPendingSignup = useCallback(() => {
    writePendingSignup(null);
    setPendingSignup(null);
  }, []);

  const completeSignIn = useCallback((user: UserProfile) => {
    writePendingSignup(null);
    setPendingSignup(null);
    setCurrentUserState(user);
    setAuthStatus('signed_in');
  }, []);

  const logoutUser = useCallback(async () => {
    writePendingSignup(null);
    setPendingSignup(null);
    disconnectRealtime();
    await authService.logout();
    resetSessionData();
    setAuthStatus('signed_out');
  }, [resetSessionData]);

  const refreshUserProfile = useCallback(async () => {
    const user = await authService.me();
    if (user) setCurrentUserState(user);
  }, []);

  // Restore the session on load with GET /auth/me (the refresh runs automatically on a 401).
  useEffect(() => {
    if (authStatus !== 'checking') return;
    let cancelled = false;
    authService
      .me()
      .then((user) => {
        if (cancelled) return;
        if (user) completeSignIn(user);
        else setAuthStatus('signed_out');
      })
      .catch(() => {
        if (!cancelled) setAuthStatus('signed_out');
      });
    return () => {
      cancelled = true;
    };
  }, [authStatus, completeSignIn]);

  // A rejected refresh token ends the session everywhere, keeping the current path for sign-in redirect.
  useEffect(
    () =>
      onSessionExpired(() => {
        disconnectRealtime();
        resetSessionData();
        setAuthStatus('signed_out');
      }),
    [resetSessionData],
  );

  /* ---------- Categories (public) ---------- */

  useEffect(() => {
    let cancelled = false;
    workService.getCategories().then((c) => {
      if (!cancelled) setCategories(c);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /* ---------- Loaders ---------- */

  const reloadDrafts = useCallback(async () => {
    setDrafts((d) => ({ ...d, state: 'loading', error: undefined }));
    try {
      setDrafts({ data: await workService.getDrafts(), state: 'ready' });
    } catch (err) {
      setDrafts((d) => ({ ...d, state: 'error', error: errorMessage(err) }));
    }
  }, []);

  const reloadNotifications = useCallback(async () => {
    setNotifications((n) => ({ ...n, state: 'loading', error: undefined }));
    try {
      const page = await notificationService.list({ limit: 50 });
      setNotifications({ data: page.notifications, state: 'ready' });
      setUnreadCount(page.unreadCount);
    } catch (err) {
      setNotifications((n) => ({ ...n, state: 'error', error: errorMessage(err) }));
    }
  }, []);

  const reloadTickets = useCallback(async () => {
    setTickets((t) => ({ ...t, state: 'loading', error: undefined }));
    try {
      setTickets({ data: await ticketService.list(), state: 'ready' });
    } catch (err) {
      setTickets((t) => ({ ...t, state: 'error', error: errorMessage(err) }));
    }
  }, []);

  const recentIdsLoaded = useRef(false);

  // Load account data once signed in.
  useEffect(() => {
    if (!isLoggedIn) {
      recentIdsLoaded.current = false;
      return;
    }
    void reloadDrafts();
    void reloadNotifications();
    void reloadTickets();

    if (!recentIdsLoaded.current) {
      recentIdsLoaded.current = true;
      const ids = readRecentIds();
      if (ids.length) {
        Promise.allSettled(ids.map((id) => workService.getProject(id))).then((results) => {
          const found = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
          setRecentProjects((prev) => {
            const map = new Map<string, Project>();
            [...found, ...prev].forEach((p) => map.set(p.id, p));
            const openedMeanwhile = prev.filter((p) => !ids.includes(p.id));
            return [...openedMeanwhile, ...ids.map((id) => map.get(id)).filter((p): p is Project => Boolean(p))];
          });
        });
      }
    }
  }, [isLoggedIn, reloadDrafts, reloadNotifications, reloadTickets]);

  // A notification created or batched on the server: reload the list and the unread badge.
  useEffect(() => {
    if (!isLoggedIn) return;
    return onNotification(() => void reloadNotifications());
  }, [isLoggedIn, reloadNotifications]);

  /* ---------- Projects seen in this tab ---------- */

  const rememberProject = useCallback((project: Project) => {
    if (project.status === 'DRAFT') return;
    setRecentProjects((prev) => {
      const next = [project, ...prev.filter((p) => p.id !== project.id)].slice(0, MAX_RECENT);
      writeRecentIds(next.map((p) => p.id));
      return next;
    });
  }, []);

  /* ---------- Notifications ---------- */

  const markNotificationAsRead = useCallback((id: string) => {
    const target = notifications.data.find((x) => x.id === id);
    if (!target || target.isRead) return;
    setNotifications((n) => ({ ...n, data: n.data.map((x) => (x.id === id ? { ...x, isRead: true } : x)) }));
    setUnreadCount((c) => Math.max(0, c - 1));
    notificationService.markAsRead(id).catch(() => void reloadNotifications());
  }, [notifications.data, reloadNotifications]);

  const markAllNotificationsAsRead = useCallback(() => {
    setNotifications((n) => ({ ...n, data: n.data.map((x) => ({ ...x, isRead: true })) }));
    setUnreadCount(0);
    notificationService.markAllAsRead().catch(() => void reloadNotifications());
  }, [reloadNotifications]);

  /* ---------- Tickets ---------- */

  const createTicket = useCallback(async (payload: CreateTicketPayload) => {
    const ticket = await ticketService.create(payload);
    setTickets((t) => ({ ...t, data: [ticket, ...t.data.filter((x) => x.id !== ticket.id)] }));
    return ticket;
  }, []);

  /* ---------- UI ---------- */

  const setSidebarCollapsed = useCallback((val: boolean | ((prev: boolean) => boolean)) => {
    setSidebarCollapsedState((prev) => {
      const next = typeof val === 'function' ? val(prev) : val;
      try {
        localStorage.setItem('assignx_sidebar_collapsed', String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const toggleSidebar = useCallback(() => setSidebarCollapsed((p) => !p), [setSidebarCollapsed]);

  const value = useMemo<AppContextType>(
    () => ({
      authStatus,
      isLoggedIn,
      currentUser,
      pendingSignup,
      beginPendingSignup,
      cancelPendingSignup,
      completeSignIn,
      setCurrentUser: setCurrentUserState,
      logoutUser,
      refreshUserProfile,
      categories,
      recentProjects,
      rememberProject,
      drafts,
      reloadDrafts,
      notifications,
      unreadCount,
      reloadNotifications,
      markNotificationAsRead,
      markAllNotificationsAsRead,
      tickets,
      reloadTickets,
      createTicket,
      searchQuery,
      setSearchQuery,
      mobileMenuOpen,
      setMobileMenuOpen,
      sidebarCollapsed,
      setSidebarCollapsed,
      toggleSidebar,
    }),
    [
      authStatus, isLoggedIn, currentUser, pendingSignup, beginPendingSignup, cancelPendingSignup, completeSignIn, logoutUser, refreshUserProfile, categories,
      recentProjects, rememberProject, drafts, reloadDrafts, notifications, unreadCount, reloadNotifications,
      markNotificationAsRead, markAllNotificationsAsRead, tickets, reloadTickets, createTicket, searchQuery,
      mobileMenuOpen, sidebarCollapsed, setSidebarCollapsed, toggleSidebar,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};
