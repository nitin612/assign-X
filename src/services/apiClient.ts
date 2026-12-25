/* AssignX API client: one typed fetch wrapper for every backend call. */
import { env } from '../lib/env';

export const API_BASE_URL: string = env.apiBaseUrl;

/** Origin of the API (scheme + host + port), used for Socket.IO. */
export const API_ORIGIN: string = env.socketOrigin;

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
  | 'conflict'
  | 'validation'
  | 'rate_limited'
  | 'server'
  | 'unavailable'
  | 'http';

export interface ApiFieldError {
  field: string;
  reason: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly kind: ApiErrorKind;
  /** Every server message, already split, for showing field errors under a form. */
  readonly messages: string[];
  readonly retryAfterSeconds?: number;
  /** Machine code from the error body, e.g. "REVISIONS_EXHAUSTED" (ticket error contract, FND-012). */
  readonly code?: string;
  /** Field-level validation errors (`400: { errors: [{ field, reason }] }`). */
  readonly fieldErrors: ApiFieldError[];
  /** The raw error body, for ticket fields such as `supportUrl`, `projects`, or `errors`. */
  readonly body?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    kind: ApiErrorKind,
    messages: string[] = [],
    retryAfterSeconds?: number,
    body?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.kind = kind;
    this.fieldErrors = parseFieldErrors(body);
    this.messages = messages.length ? messages : [message];
    this.retryAfterSeconds = retryAfterSeconds;
    this.body = body;
    this.code = body && typeof body.code === 'string' ? body.code : undefined;
  }

  /** The route does not exist on the server yet (a missing feature, not a missing record). */
  get isNotConnected(): boolean {
    return this.kind === 'not_connected';
  }
}

function parseFieldErrors(body?: Record<string, unknown>): ApiFieldError[] {
  const raw = body?.errors;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const { field, reason } = entry as Record<string, unknown>;
    if (typeof field !== 'string' || !field.trim() || typeof reason !== 'string' || !reason.trim()) return [];
    return [{ field: field.trim(), reason: reason.trim() }];
  });
}

/**
 * Resolves a backend file path (e.g. `/api/v1/projects/...` or relative path) against `API_ORIGIN`,
 * while allowing full `https://` signed URLs directly. Rejects non-HTTP(S) schemes.
 */
export function resolveSignedFileUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const base = API_ORIGIN || (typeof window !== 'undefined' ? window.location.origin : '');
    if (!base && !/^https:\/\//i.test(trimmed)) return null;
    const resolved = new URL(trimmed, base ? `${base}/` : undefined);
    if (resolved.protocol === 'https:') return resolved.href;
    if (resolved.protocol === 'http:' && API_ORIGIN && resolved.origin === API_ORIGIN) return resolved.href;
    return null;
  } catch {
    return null;
  }
}

const COPY = {
  network: "We can't reach AssignX right now. Check your connection and try again.",
  timeout: 'This is taking too long. Please try again.',
  notConnected: 'This part of AssignX is not connected yet.',
  unauthorized: 'Your session has ended. Please sign in again.',
  forbidden: "We couldn't find that.",
  notFound: "We couldn't find that.",
  rateLimited: 'Too many attempts. Please wait a minute and try again.',
  server: 'Something went wrong on our side. Please try again.',
  unavailable: 'This is not available yet.',
  generic: 'Something went wrong. Please try again.',
};

/** Turns a NestJS message ("property x should not exist", "email must be an email") into plain copy without paths or IDs. */
const tidy = (m: string): string => {
  const s = m
    .replace(/\/api\/v\d+\/\S+/gi, '')
    .replace(/\bat\s+\S+\s+\([^)]+\)/g, '')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '')
    .trim()
    .replace(/\s+/g, ' ');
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

export function toApiError(status: number, body: unknown, retryAfterSeconds?: number): ApiError {
  const raw: string[] = isNestError(body)
    ? Array.isArray(body.message)
      ? body.message
      : typeof body.message === 'string'
        ? [body.message]
        : []
    : [];
  const obj = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : undefined;
  const fieldReasons = parseFieldErrors(obj).map((e) => e.reason);
  const messages = (raw.length ? raw.map(tidy) : fieldReasons.map(tidy)).filter(Boolean);
  const joined = messages.join('. ');

  if (status === 404 && raw.some((m) => /^Cannot (GET|POST|PUT|PATCH|DELETE) /.test(m))) {
    return new ApiError(COPY.notConnected, 404, 'not_connected');
  }
  switch (status) {
    case 400:
    case 422:
      return new ApiError(joined || COPY.generic, status, 'validation', messages, undefined, obj);
    case 401:
      return new ApiError(joined || COPY.unauthorized, status, 'unauthorized', messages, undefined, obj);
    case 403:
      return new ApiError(COPY.forbidden, status, 'forbidden', [], undefined, obj);
    case 404:
      return new ApiError(COPY.notFound, status, 'not_found');
    case 409:
      return new ApiError(joined || COPY.generic, status, 'conflict', messages, undefined, obj);
    case 429: {
      const waitCopy =
        typeof retryAfterSeconds === 'number' && retryAfterSeconds > 0
          ? `Too many attempts. Please wait ${retryAfterSeconds} seconds and try again.`
          : COPY.rateLimited;
      return new ApiError(waitCopy, status, 'rate_limited', messages, retryAfterSeconds, obj);
    }
    case 501:
      return new ApiError(joined || COPY.unavailable, status, 'unavailable', messages, undefined, obj);
    default:
      if (status >= 500) return new ApiError(COPY.server, status, 'server', messages, undefined, obj);
      return new ApiError(joined || COPY.generic, status, 'http', messages, undefined, obj);
  }
}

/** Plain copy for any thrown value, for UI error states. */
export function errorMessage(err: unknown, fallback = COPY.generic): string {
  if (err instanceof ApiError) return err.message;
  return fallback;
}

/* ---------------- Token storage ---------------- */

const REFRESH_KEY = 'assignx.refresh';

const LEGACY_KEYS = [
  'assignx.access',
  'assignx_access_token',
  'assignx_refresh_token',
  'assignx_logged_in',
  'assignx_current_user',
];

let memoryAccessToken: string | null = null;

function readRefreshToken(): string | null {
  try {
    return sessionStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
}

function writeRefreshToken(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(REFRESH_KEY, token);
    else sessionStorage.removeItem(REFRESH_KEY);
  } catch {
    /* ignore */
  }
}

export function readCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Access token stays strictly in memory; refresh token uses sessionStorage at most
 * until HTTP-only cookies are enabled on the backend (NFR-011).
 */
export const tokenStore = {
  get access(): string | null {
    return memoryAccessToken;
  },
  get refresh(): string | null {
    return readRefreshToken();
  },
  set(tokens: { accessToken?: string | null; refreshToken?: string | null }): void {
    if (tokens.accessToken) memoryAccessToken = tokens.accessToken;
    if (tokens.refreshToken) writeRefreshToken(tokens.refreshToken);
  },
  clear(): void {
    memoryAccessToken = null;
    writeRefreshToken(null);
  },
};

// One-time cleanup: older builds kept access tokens in localStorage or sessionStorage.
try {
  LEGACY_KEYS.forEach((k) => {
    localStorage.removeItem(k);
    sessionStorage.removeItem(k);
  });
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
    if (!API_BASE_URL && !__ASSIGNX_DEMO__) {
      this.expireSession();
      return null;
    }
    const refreshToken = tokenStore.refresh;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const csrf = readCsrfToken();
    if (csrf) headers['X-CSRF-Token'] = csrf;
    try {
      const res = await this.fetchWithTimeout(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers,
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      }, DEFAULT_TIMEOUT_MS);
      if (!res.ok) {
        if (res.status === 401 || res.status === 400) this.expireSession();
        return null;
      }
      const text = await res.text().catch(() => '');
      let data: { accessToken?: string; refreshToken?: string } = {};
      if (text) {
        try {
          data = JSON.parse(text) as { accessToken?: string; refreshToken?: string };
        } catch {
          /* cookie-only refresh may return empty body */
        }
      }
      tokenStore.set(data);
      return data.accessToken ?? 'cookie';
    } catch {
      return null;
    }
  }

  private expireSession(): void {
    tokenStore.clear();
    sessionExpiredListeners.forEach((l) => l());
  }

  private async fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number, outer?: AbortSignal): Promise<Response> {
    if (__ASSIGNX_DEMO__) {
      // Demo builds (VITE_BACKEND_MODE=demo) answer from local sample data. Remove with src/demo (docs/DEMO-MODE.md).
      const { demoFetch } = await import('../demo');
      return demoFetch(url, { ...init, signal: outer });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException('timeout', 'TimeoutError')), timeoutMs);
    const onOuterAbort = () => controller.abort(outer?.reason);
    outer?.addEventListener('abort', onOuterAbort);
    try {
      return await fetch(url, { ...init, credentials: 'include', signal: controller.signal });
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
    if (!API_BASE_URL && !__ASSIGNX_DEMO__) {
      throw new ApiError(COPY.unavailable, 0, 'unavailable');
    }
    const headers: Record<string, string> = { Accept: 'application/json', ...(opts.headers || {}) };
    if (isJson) headers['Content-Type'] = 'application/json';
    if (method !== 'GET') {
      const csrf = readCsrfToken();
      if (csrf) headers['X-CSRF-Token'] = csrf;
    }
    const useAuth = opts.auth !== false;
    const token = useAuth ? tokenStore.access : null;
    if (token && token !== 'cookie') headers.Authorization = `Bearer ${token}`;

    const timeout = opts.timeoutMs ?? (body instanceof FormData ? UPLOAD_TIMEOUT_MS : DEFAULT_TIMEOUT_MS);
    const res = await this.fetchWithTimeout(this.url(path), { method, headers, body }, timeout, opts.signal);

    if (res.status === 401 && useAuth && !isRetry && !NO_REFRESH_PATHS.some((p) => path.startsWith(p))) {
      // A rejected refresh ends the session inside doRefresh; a network failure does not.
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
    if (!res.ok) {
      const retryHeader = res.headers.get('Retry-After');
      const parsedRetry = retryHeader ? Number.parseInt(retryHeader, 10) : NaN;
      throw toApiError(res.status, data, Number.isFinite(parsedRetry) ? parsedRetry : undefined);
    }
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
      const retryHeader = res.headers.get('Retry-After');
      const parsedRetry = retryHeader ? Number.parseInt(retryHeader, 10) : NaN;
      throw toApiError(res.status, data, Number.isFinite(parsedRetry) ? parsedRetry : undefined);
    }
    return res.blob();
  }
}

export const apiClient = new ApiClient();
