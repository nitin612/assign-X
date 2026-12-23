/*
 * Contract tests. Every mocked response is copied from the backend (assignX-backend 546768d) or from
 * documentation/backend-audit/backend-tickets.md, with the source named next to it. No invented shapes.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

vi.hoisted(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/api/v1');
});

import { formatMoney, mapLoginEvent, mapProjectListItem, mapSession, toPrdStatus } from '../services/mappers';
import { ApiError, toApiError, tokenStore } from '../services/apiClient';
import { SIGNUP_UNAVAILABLE_COPY, authService, readIdentityCheck } from '../services/authService';
import { workService } from '../services/workService';
import { sanitizeViewerHtml } from '../lib/sanitizeHtml';
import { validateAttachmentFiles, validateNewAttachments } from '../lib/attachments';
import { notificationTarget } from '../lib/notificationTarget';
import type { NotificationItem } from '../types';

function ensureWebStorage() {
  const makeStorage = () => {
    const store = new Map<string, string>();
    return {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (k: string) => store.get(k) ?? null,
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      removeItem: (k: string) => {
        store.delete(k);
      },
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
  };
  if (typeof globalThis.localStorage === 'undefined') vi.stubGlobal('localStorage', makeStorage());
  if (typeof globalThis.sessionStorage === 'undefined') vi.stubGlobal('sessionStorage', makeStorage());
}

ensureWebStorage();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Body shape of be/src/common/filters/global-exception.filter.ts. */
const errorBody = (statusCode: number, message: string, extra: Record<string, unknown> = {}) => ({
  success: false,
  statusCode,
  message,
  error: 'Bad Request',
  path: '/api/v1/x',
  timestamp: '2026-12-17T10:00:00.000Z',
  requestId: 'req-1',
  ...extra,
});

describe('Status mapping (PRD 17.4)', () => {
  it('maps backend statuses and keeps unknown ones as they are', () => {
    expect(toPrdStatus('UNDER_REVIEW')).toBe('awaiting_quote');
    expect(toPrdStatus('REVISION_REQUESTED')).toBe('in_progress');
    expect(toPrdStatus('DELIVERED')).toBe('delivered');
    expect(toPrdStatus('DRAFT')).toBe('DRAFT');
    expect(toPrdStatus('UNKNOWN_STATUS')).toBe('UNKNOWN_STATUS');
  });

  it('formats money in the currency it comes in', () => {
    expect(formatMoney(4500000, 'INR')).toContain('45,000');
    expect(formatMoney(4500000, 'INR')).toContain('₹');
    expect(formatMoney(1999, 'USD')).toContain('$');
  });
});

describe('Error handling (PRD 18.7) and token store', () => {
  beforeEach(() => tokenStore.clear());

  it('renders 403 and 404 the same and reads Retry-After on 429', () => {
    const e403 = toApiError(403, errorBody(403, 'Forbidden resource'));
    const e404 = toApiError(404, errorBody(404, 'Not found'));
    expect(e403.message).toBe(e404.message);

    const e429 = toApiError(429, {}, 45);
    expect(e429.kind).toBe('rate_limited');
    expect(e429.retryAfterSeconds).toBe(45);
  });

  it('treats a missing route as "not available yet"', () => {
    // Nest's default 404 for an unknown route, wrapped by global-exception.filter.ts.
    const err = toApiError(404, errorBody(404, 'Cannot GET /api/v1/projects'));
    expect(err.isNotConnected).toBe(true);
  });

  it('keeps the ticket error code (FND-012)', () => {
    const err = toApiError(422, errorBody(422, 'All free revisions used.', { code: 'REVISIONS_EXHAUSTED' }));
    expect(err.code).toBe('REVISIONS_EXHAUSTED');
  });

  it('strips API paths and UUIDs from server messages', () => {
    const err = toApiError(400, errorBody(400, 'Failed on /api/v1/projects/123e4567-e89b-12d3-a456-426614174000 invalid field'));
    expect(err.message).not.toContain('/api/v1');
    expect(err.message).not.toContain('123e4567-e89b-12d3-a456-426614174000');
  });

  it('keeps the access token in memory only', () => {
    tokenStore.set({ accessToken: 'acc-123', refreshToken: 'ref-456' });
    expect(tokenStore.access).toBe('acc-123');
    expect(localStorage.length).toBe(0);
    tokenStore.clear();
    expect(tokenStore.access).toBeNull();
    expect(tokenStore.refresh).toBeNull();
  });
});

describe('Identity check (AXN-03)', () => {
  it('reads be auth.service.ts:542-553 shapes', () => {
    // be auth.service.ts:543-547: `{ available: false, registeredRole: existing.role, message }`
    expect(readIdentityCheck({ available: false, registeredRole: 'DOER', message: 'x' })).toEqual({ conflict: true, existingClient: false });
    expect(readIdentityCheck({ available: false, registeredRole: 'SUPERVISOR', message: 'x' }).conflict).toBe(true);
    expect(readIdentityCheck({ available: false, registeredRole: 'CLIENT', message: 'x' })).toEqual({ conflict: false, existingClient: true });
    // be auth.service.ts:550-553: `{ available: true, message: 'Identifier is available.' }`
    expect(readIdentityCheck({ available: true, message: 'Identifier is available.' }).conflict).toBe(false);
  });

  it('reads the passwordless sign-up ticket shape', () => {
    // backend-tickets.md AUTH-002: `{ "available": false, "reason": "cross_surface" }`
    expect(readIdentityCheck({ available: false, reason: 'cross_surface' }).conflict).toBe(true);
  });

  it('fails closed on an unreadable answer or a server error', async () => {
    expect(() => readIdentityCheck({ exists: true, role: 'DOER' } as never)).toThrow(ApiError);
    expect(() => readIdentityCheck({ available: false } as never)).toThrow(ApiError);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(errorBody(500, 'Internal error'), 500)));
    await expect(authService.checkIdentity({ email: 'err@example.com' })).rejects.toBeInstanceOf(ApiError);
    vi.restoreAllMocks();
  });
});

describe('Sign-in and sign-up (AXN-02, AXN-03, AXN-05)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    tokenStore.clear();
  });

  it('refuses a non-client account after verify-code and revokes its session', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        calls.push(String(url));
        if (String(url).endsWith('/auth/verify-code')) {
          // be auth.service.ts:308-314: `{ verified, userExists: true, user: sanitizeUser(user), ...tokens }`
          return json({
            verified: true,
            userExists: true,
            user: { id: 'u1', email: 'expert-acct@example.com', role: 'DOER', fullName: 'Sam' },
            accessToken: 'acc-x',
            refreshToken: 'ref-x',
          });
        }
        // be auth.service.ts:599
        return json({ success: true, message: 'Logged out successfully' });
      }),
    );
    const res = await authService.verifyCode('expert-acct@example.com', '123456');
    expect(res).toEqual({ kind: 'wrong_surface' });
    expect(tokenStore.access).toBeNull();
    expect(calls.some((u) => u.endsWith('/auth/logout'))).toBe(true);
  });

  it('asks a new email to register (be auth.service.ts:318-323)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        json({ verified: true, userExists: false, email: 'new@example.com', message: 'Email verified. Please complete your registration.' }),
      ),
    );
    const res = await authService.verifyCode('new@example.com', '123456');
    expect(res).toEqual({ kind: 'needs_registration', email: 'new@example.com', signupToken: undefined });
  });

  it('sends the RegisterDto fields the app collects, segment in uppercase', async () => {
    let sentBody: Record<string, unknown> = {};
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        sentBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        // be auth.service.ts:149-154: `{ message: 'Registration successful', user, ...tokens }`
        return json(
          { message: 'Registration successful', user: { id: 'u1', email: 'c@example.com', role: 'CLIENT' }, accessToken: 'a', refreshToken: 'r' },
          201,
        );
      }),
    );
    await authService.register({
      email: 'c@example.com',
      fullName: 'Test Client',
      phoneE164: '+919876543210',
      dateOfBirth: '1995-01-01',
      segment: 'business',
      businessName: 'Acme',
      acquisitionSource: 'Google',
    });
    // be register.dto.ts: segment is the ClientSegment enum (INDIVIDUAL | BUSINESS | AGENCY | OTHER).
    expect(sentBody).toEqual({
      email: 'c@example.com',
      fullName: 'Test Client',
      phoneE164: '+919876543210',
      dateOfBirth: '1995-01-01',
      segment: 'BUSINESS',
      businessName: 'Acme',
      acquisitionSource: 'Google',
    });
  });

  it('shows plain copy while RegisterDto still requires a password (AXN-02)', async () => {
    // be register.dto.ts:29 `password: string` with @MinLength(8); validation messages are joined by the filter.
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json(errorBody(400, 'password must be longer than or equal to 8 characters; password must be a string'), 400)),
    );
    await expect(
      authService.register({ email: 'c@example.com', fullName: 'T C', phoneE164: '+919876543210', dateOfBirth: '1995-01-01' }),
    ).rejects.toMatchObject({ message: SIGNUP_UNAVAILABLE_COPY });
  });

  it('sends the Authorization header on logout before clearing tokens', async () => {
    tokenStore.set({ accessToken: 'acc-live', refreshToken: 'ref-live' });
    let capturedAuth: string | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        capturedAuth = (init?.headers as Record<string, string> | undefined)?.Authorization;
        return json({ success: true, message: 'Logged out successfully' });
      }),
    );
    await authService.logout();
    expect(capturedAuth).toBe('Bearer acc-live');
    expect(tokenStore.access).toBeNull();
  });

  it('keeps tokens when log out everywhere fails (AXN-11)', async () => {
    tokenStore.set({ accessToken: 'acc-live', refreshToken: 'ref-live' });
    // AUTH-004 is not built: Nest answers an unknown route with 404 "Cannot POST ...".
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(errorBody(404, 'Cannot POST /api/v1/auth/logout-all'), 404)));
    await expect(authService.logoutAll()).rejects.toBeInstanceOf(ApiError);
    expect(tokenStore.access).toBe('acc-live');
    tokenStore.clear();
  });
});

describe('Work request contract (AXN-01)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('never sends urgency (CreateWorkRequestDto has no such field)', async () => {
    let sentBody: Record<string, unknown> = {};
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        sentBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return json({ id: 'p1', projectCode: 'AX-000001', title: 'T', category: 'OTHER', status: 'UNDER_REVIEW', createdAt: '2026-12-17T10:00:00Z', updatedAt: '2026-12-17T10:00:00Z' }, 201);
      }),
    );
    tokenStore.set({ accessToken: 'a', refreshToken: 'r' });
    await workService.createWorkRequest({ outcomeDescription: 'I need a landing page for my bakery', category: 'OTHER' });
    expect(sentBody).not.toHaveProperty('urgency');
    tokenStore.clear();
  });
});

describe('Ticket shapes', () => {
  it('maps a project list item (ticket example)', () => {
    const p = mapProjectListItem({
      id: 'p_9a',
      code: 'AX-000123',
      title: 'Landing page for my bakery with online ordering',
      category: { slug: 'it-software', name: 'IT & Software' },
      status: 'awaiting_payment',
      statusLabel: 'Quote ready',
      quote: { amountMinor: 4500000, currency: 'INR' },
      deadlineUtc: '2026-12-20T18:30:00Z',
      updatedAt: '2026-12-01T11:00:00Z',
      createdAt: '2026-12-01T10:05:00Z',
      hasUnread: true,
      quickAction: 'pay_now',
      actionRequired: true,
    });
    expect(p.prdStatus).toBe('awaiting_payment');
    expect(p.prdCategory).toBe('it');
    expect(p.quote?.price).toEqual({ amountMinor: 4500000, currency: 'INR' });
  });

  it('does not show made-up session device or location (FND-008)', () => {
    // be users.service.ts sessions today: device and location fall back to fixed text when empty.
    const s = mapSession({
      id: 's1',
      userAgent: null,
      ipAddress: null,
      createdAt: '2026-12-17T10:00:00Z',
      expiresAt: '2026-12-24T10:00:00Z',
      isCurrent: true,
      device: 'Chrome on Windows 11',
      location: 'Mumbai, India',
    });
    expect(s.device).toBeNull();
    expect(s.ip).toBeNull();
  });

  it('reads login events (at, ip, user agent, success)', () => {
    const e = mapLoginEvent({ id: 'l1', at: '2026-12-17T10:00:00Z', ip: '203.0.113.5', userAgent: 'Firefox', method: 'otp', success: true });
    expect(e).toEqual({ id: 'l1', at: '2026-12-17T10:00:00Z', device: 'Firefox', ip: '203.0.113.5', success: true });
  });
});

describe('Notification links (AXN-10)', () => {
  const base: NotificationItem = {
    id: 'n1',
    category: 'work',
    title: 't',
    message: 'm',
    isRead: false,
    createdAt: '2026-12-17T10:00:00Z',
  };

  it('maps retired pages and NT-001 deep links to real pages', () => {
    // be notifications.service.ts:103-129 use /work, /messages, /payments.
    expect(notificationTarget({ ...base, actionRoute: '/messages', projectId: 'p1' })).toBe('/work/p1');
    expect(notificationTarget({ ...base, actionRoute: '/payments' })).toBe('/dashboard');
    expect(notificationTarget({ ...base, actionRoute: '/projects/AX-000123' })).toBe('/work/AX-000123');
    expect(notificationTarget({ ...base, actionRoute: '//evil.example' })).toBeNull();
  });
});

describe('Viewer HTML sanitizer', () => {
  it('removes scripts and keeps basic formatting', () => {
    const safe = sanitizeViewerHtml('<p>Hello <strong>World</strong></p><script>alert(1)</script>');
    expect(safe).toContain('<p>Hello <strong>World</strong></p>');
    expect(safe).not.toContain('script');
  });
});

describe('Attachment upload security', () => {
  it('rejects svg, extensionless files, empty files, and BiDi disguised filenames', () => {
    const svg = new File(['<svg onload="alert(1)"/>'], 'icon.svg', { type: 'image/svg+xml' });
    const noExt = new File(['hello'], 'payload', { type: 'application/octet-stream' });
    const bidi = new File(['hello'], 'report\u202Efdp.exe', { type: 'application/pdf' });
    const empty = new File([], 'empty.pdf', { type: 'application/pdf' });

    expect(validateNewAttachments([svg], 0, 0).accepted).toHaveLength(0);
    expect(validateNewAttachments([noExt], 0, 0).accepted).toHaveLength(0);
    expect(validateNewAttachments([bidi], 0, 0).accepted).toHaveLength(0);
    expect(validateNewAttachments([empty], 0, 0).accepted).toHaveLength(0);
  });

  it('rejects executable bytes renamed to .png and active-script PDFs, while accepting real PNG and PDF', async () => {
    const fakePng = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00])], 'photo.png', { type: 'image/png' });
    const scriptPdf = new File(['%PDF-1.7\n1 0 obj << /JS (app.alert(1)) >> endobj\n%%EOF'], 'doc.pdf', {
      type: 'application/pdf',
    });
    const realPng = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])], 'ok.png', {
      type: 'image/png',
    });
    const realPdf = new File(['%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF'], 'ok.pdf', {
      type: 'application/pdf',
    });

    const r1 = await validateAttachmentFiles([fakePng], 0, 0);
    expect(r1.accepted).toHaveLength(0);
    expect(r1.error).toMatch(/extension/i);

    const r2 = await validateAttachmentFiles([scriptPdf], 0, 0);
    expect(r2.accepted).toHaveLength(0);
    expect(r2.error).toMatch(/active scripts/i);

    const r3 = await validateAttachmentFiles([realPng, realPdf], 0, 0);
    expect(r3.accepted).toHaveLength(2);
    expect(r3.error).toBeNull();
  });
});
