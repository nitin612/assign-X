/* AssignX API client: one typed fetch wrapper for every backend call. */

const DEFAULT_BASE_URL = 'http://localhost:3000/api/v1';

export const API_BASE_URL: string = (import.meta.env.VITE_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');

/** Origin of the API (scheme + host + port), used for Socket.IO. */
export const API_ORIGIN: string = new URL(API_BASE_URL).origin;

const DEFAULT_TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 120_000;

/* ---------------- Errors ---------------- */

export type ApiErrorKind =
  | 'network'
  | 'timeout'
  | 'not_connected'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'validation'
  | 'rate_limited'
  | 'server'
  | 'unavailable'
  | 'http';

export class ApiError extends Error {
  readonly status: number;
  readonly kind: ApiErrorKind;
  /** Every server message, already split, for showing field errors under a form. */
  readonly messages: string[];

  constructor(message: string, status: number, kind: ApiErrorKind, messages: string[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kind;
    this.messages = messages.length ? messages : [message];
  }

  /** The route does not exist on the server yet (a missing feature, not a missing record). */
  get isNotConnected(): boolean {
    return this.kind === 'not_connected';
  }
}

const COPY = {
  network: "We can't reach AssignX right now. Check your connection and try again.",
  timeout: 'This is taking too long. Please try again.',
  notConnected: 'This part of AssignX is not connected yet.',
  unauthorized: 'Your session has ended. Please sign in again.',
  forbidden: "You don't have access to this.",
  notFound: "We couldn't find that.",
  rateLimited: 'Too many attempts. Please wait a minute and try again.',
  server: 'Something went wrong on our side. Please try again.',
  unavailable: 'This is not available yet.',
  generic: 'Something went wrong. Please try again.',
};

/** Turns a NestJS message ("property x should not exist", "email must be an email") into plain copy. */
const tidy = (m: string): string => {
  const s = m.trim().replace(/\s+/g, ' ');
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/[.\s]+$/, '');
};

interface NestErrorBody {
  statusCode?: number;
  message?: string | string[];
  error?: string;
}

const isNestError = (v: unknown): v is NestErrorBody =>
  typeof v === 'object' && v !== null && ('message' in v || 'statusCode' in v);

export function toApiError(status: number, body: unknown): ApiError {
  const raw: string[] = isNestError(body)
    ? Array.isArray(body.message)
      ? body.message
      : typeof body.message === 'string'
        ? [body.message]
        : []
    : [];
  const messages = raw.map(tidy).filter(Boolean);
  const joined = messages.join('. ');

  if (status === 404 && raw.some((m) => /^Cannot (GET|POST|PUT|PATCH|DELETE) /.test(m))) {
    return new ApiError(COPY.notConnected, 404, 'not_connected');
  }
  switch (status) {
    case 400:
    case 422:
      return new ApiError(joined || COPY.generic, status, 'validation', messages);
    case 401:
      return new ApiError(joined || COPY.unauthorized, status, 'unauthorized', messages);
    case 403:
      return new ApiError(joined || COPY.forbidden, status, 'forbidden', messages);
    case 404:
      return new ApiError(joined || COPY.notFound, status, 'not_found', messages);
    case 429:
      return new ApiError(COPY.rateLimited, status, 'rate_limited', messages);
    case 501:
      return new ApiError(joined || COPY.unavailable, status, 'unavailable', messages);
    default:
      if (status >= 500) return new ApiError(COPY.server, status, 'server', messages);
      return new ApiError(joined || COPY.generic, status, 'http', messages);
  }
}

/** Plain copy for any thrown value, for UI error states. */
export function errorMessage(err: unknown, fallback = COPY.generic): string {
  if (err instanceof ApiError) return err.message;
  return fallback;
}

/* ---------------- Token storage ---------------- */

const ACCESS_KEY = 'assignx.access';
const REFRESH_KEY = 'assignx.refresh';
const LEGACY_KEYS = ['assignx_access_token', 'assignx_refresh_token', 'assignx_logged_in', 'assignx_current_user'];

/**
 * Tokens live in sessionStorage so they end with the tab. The backend plans HTTP-only cookies
 * (AUTH-003); when that lands this store goes away.
 */
export const tokenStore = {
  get access(): string | null {
    return safeGet(ACCESS_KEY);
  },
  get refresh(): string | null {
    return safeGet(REFRESH_KEY);
  },
  set(tokens: { accessToken?: string | null; refreshToken?: string | null }): void {
    if (tokens.accessToken) safeSet(ACCESS_KEY, tokens.accessToken);
    if (tokens.refreshToken) safeSet(REFRESH_KEY, tokens.refreshToken);
  },
  clear(): void {
    safeRemove(ACCESS_KEY);
    safeRemove(REFRESH_KEY);
  },
};

function safeGet(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* storage unavailable: the session lasts for this page only */
  }
}
function safeRemove(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

// One-time cleanup: older builds kept tokens and the profile in localStorage.
try {
  LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
} catch {
  /* ignore */
}

/* ---------------- Session events ---------------- */

type SessionListener = () => void;
const sessionExpiredListeners = new Set<SessionListener>();

/** Called when the refresh token is rejected, so the app can return to sign-in. */
export function onSessionExpired(listener: SessionListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

/* ---------------- Client ---------------- */

export interface RequestOptions {
  /** Send the Bearer token. Default true. */
  auth?: boolean;
  /** Abort after this many ms. Default 20 s, uploads 120 s. */
  timeoutMs?: number;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const NO_REFRESH_PATHS = ['/auth/login', '/auth/refresh', '/auth/register', '/auth/verify-code', '/auth/2fa/validate'];

class ApiClient {
  private refreshing: Promise<string | null> | null = null;

  /** Single-flight refresh: every caller that hits a 401 at the same time waits on one request. */
  refreshAccessToken(): Promise<string | null> {
    if (!this.refreshing) {
      this.refreshing = this.doRefresh().finally(() => {
        this.refreshing = null;
      });
    }
    return this.refreshing;
  }

  private async doRefresh(): Promise<string | null> {
    const refreshToken = tokenStore.refresh;
    if (!refreshToken) {
      this.expireSession();
      return null;
    }
    try {
      const res = await this.fetchWithTimeout(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      }, DEFAULT_TIMEOUT_MS);
      if (!res.ok) {
        if (res.status === 401 || res.status === 400) this.expireSession();
        return null;
      }
      const data = (await res.json()) as { accessToken?: string; refreshToken?: string };
      if (!data.accessToken) return null;
      tokenStore.set(data);
      return data.accessToken;
    } catch {
      return null;
    }
  }

  private expireSession(): void {
    tokenStore.clear();
    sessionExpiredListeners.forEach((l) => l());
  }

  private async fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number, outer?: AbortSignal): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException('timeout', 'TimeoutError')), timeoutMs);
    const onOuterAbort = () => controller.abort(outer?.reason);
    outer?.addEventListener('abort', onOuterAbort);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      if (outer?.aborted) throw err;
      if (controller.signal.aborted) throw new ApiError(COPY.timeout, 0, 'timeout');
      throw new ApiError(COPY.network, 0, 'network');
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener('abort', onOuterAbort);
    }
  }

  private url(path: string): string {
    return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  }

  private async send(method: Method, path: string, body: BodyInit | undefined, isJson: boolean, opts: RequestOptions, isRetry = false): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json', ...(opts.headers || {}) };
    if (isJson) headers['Content-Type'] = 'application/json';
    const useAuth = opts.auth !== false;
    const token = useAuth ? tokenStore.access : null;
    if (token) headers.Authorization = `Bearer ${token}`;

    const timeout = opts.timeoutMs ?? (body instanceof FormData ? UPLOAD_TIMEOUT_MS : DEFAULT_TIMEOUT_MS);
    const res = await this.fetchWithTimeout(this.url(path), { method, headers, body }, timeout, opts.signal);

    if (res.status === 401 && useAuth && !isRetry && !NO_REFRESH_PATHS.some((p) => path.startsWith(p))) {
      // A rejected refresh token ends the session inside doRefresh; a network failure does not.
      const fresh = await this.refreshAccessToken();
      if (fresh) return this.send(method, path, body, isJson, opts, true);
    }
    return res;
  }

  private async parse<T>(res: Response): Promise<T> {
    const text = await res.text();
    let data: unknown = undefined;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    if (!res.ok) throw toApiError(res.status, data);
    return data as T;
  }

  async request<T>(method: Method, path: string, body?: unknown, opts: RequestOptions = {}): Promise<T> {
    const isForm = body instanceof FormData;
    const payload: BodyInit | undefined = body === undefined ? undefined : isForm ? body : JSON.stringify(body);
    const res = await this.send(method, path, payload, !isForm && body !== undefined, opts);
    return this.parse<T>(res);
  }

  get<T>(path: string, opts?: RequestOptions): Promise<T> {
    return this.request<T>('GET', path, undefined, opts);
  }
  post<T>(path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
    return this.request<T>('POST', path, body, opts);
  }
  put<T>(path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
    return this.request<T>('PUT', path, body, opts);
  }
  patch<T>(path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
    return this.request<T>('PATCH', path, body, opts);
  }
  delete<T>(path: string, opts?: RequestOptions): Promise<T> {
    return this.request<T>('DELETE', path, undefined, opts);
  }

  /** Multipart upload with a single `file` field. */
  upload<T>(path: string, file: File, opts?: RequestOptions): Promise<T> {
    const form = new FormData();
    form.append('file', file);
    return this.request<T>('POST', path, form, opts);
  }

  /** Authenticated binary download (chat attachments). */
  async download(path: string, opts: RequestOptions = {}): Promise<Blob> {
    const res = await this.send('GET', path, undefined, false, { timeoutMs: UPLOAD_TIMEOUT_MS, ...opts });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let data: unknown = text;
      try {
        data = JSON.parse(text);
      } catch {
        /* not JSON */
      }
      throw toApiError(res.status, data);
    }
    return res.blob();
  }
}

export const apiClient = new ApiClient();
