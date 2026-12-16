import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

vi.hoisted(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/api/v1');
});

import { normalizeCategorySlug, normalizeDoerLevel, normalizeProjectStatus } from '../api/adapters';
import { toPrdStatus } from '../services/mappers';
import { ApiError, toApiError, tokenStore } from '../services/apiClient';
import { authService } from '../services/authService';
import { loadRazorpayScript } from '../lib/razorpay';
import { sanitizeViewerHtml } from '../lib/sanitizeHtml';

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
  if (typeof globalThis.localStorage === 'undefined') {
    vi.stubGlobal('localStorage', makeStorage());
  }
  if (typeof globalThis.sessionStorage === 'undefined') {
    vi.stubGlobal('sessionStorage', makeStorage());
  }
}

ensureWebStorage();

describe('AssignX Shared Adapters & PRD 17.4 Statuses', () => {
  it('maps backend uppercase statuses and preserves DRAFT and unknown statuses without guessing', () => {
    expect(normalizeProjectStatus('UNDER_REVIEW')).toBe('awaiting_quote');
    expect(normalizeProjectStatus('REVISION_REQUESTED')).toBe('in_progress');
    expect(normalizeProjectStatus('AWAITING_PAYMENT')).toBe('awaiting_payment');
    expect(normalizeProjectStatus('DELIVERED')).toBe('delivered');
    expect(normalizeProjectStatus('DRAFT')).toBe('DRAFT');
    expect(normalizeProjectStatus('CUSTOM_HOLD')).toBe('CUSTOM_HOLD');

    expect(toPrdStatus('UNDER_REVIEW')).toBe('awaiting_quote');
    expect(toPrdStatus('REVISION_REQUESTED')).toBe('in_progress');
    expect(toPrdStatus('DRAFT')).toBe('DRAFT');
    expect(toPrdStatus('UNKNOWN_STATUS')).toBe('UNKNOWN_STATUS');
  });

  it('normalizes backend WorkCategory enums and PRD slugs', () => {
    expect(normalizeCategorySlug('CONTENT_WRITING')).toBe('writing');
    expect(normalizeCategorySlug('UI_UX_DESIGN')).toBe('design');
    expect(normalizeCategorySlug('VIDEO_EDITING')).toBe('creative');
    expect(normalizeCategorySlug('WEBSITE_DEVELOPMENT')).toBe('it');
    expect(normalizeCategorySlug('AI_AUTOMATION')).toBe('ai');
    expect(normalizeCategorySlug('DIGITAL_MARKETING')).toBe('marketing');
    expect(normalizeCategorySlug('RESEARCH_BUSINESS')).toBe('research');
    expect(normalizeCategorySlug('research')).toBe('research');
    expect(normalizeCategorySlug('UNKNOWN')).toBe('other');
  });

  it('normalizes expert tier levels to 1 | 2 | 3', () => {
    expect(normalizeDoerLevel('L1')).toBe(1);
    expect(normalizeDoerLevel('L2')).toBe(2);
    expect(normalizeDoerLevel('3')).toBe(3);
  });
});

describe('AssignX PRD 18.7 Error Handling & Token Store', () => {
  beforeEach(() => {
    tokenStore.clear();
  });

  it('renders 403 and 404 identically and parses Retry-After on 429', () => {
    const e403 = toApiError(403, { message: 'Forbidden resource /api/v1/projects/123' });
    const e404 = toApiError(404, { message: 'Not found' });
    expect(e403.message).toBe(e404.message);
    expect(e403.message).toBe("We couldn't find that.");

    const e429 = toApiError(429, {}, 45);
    expect(e429.kind).toBe('rate_limited');
    expect(e429.retryAfterSeconds).toBe(45);
    expect(e429.message).toContain('45 seconds');
  });

  it('strips API paths and UUIDs from server validation messages', () => {
    const err = toApiError(400, {
      message: 'Failed on /api/v1/projects/123e4567-e89b-12d3-a456-426614174000 invalid field',
    });
    expect(err.message).not.toContain('/api/v1');
    expect(err.message).not.toContain('123e4567-e89b-12d3-a456-426614174000');
  });

  it('keeps accessToken in memory only and clears refresh token cleanly', () => {
    tokenStore.set({ accessToken: 'acc-123', refreshToken: 'ref-456' });
    expect(tokenStore.access).toBe('acc-123');
    expect(tokenStore.refresh).toBe('ref-456');
    expect(localStorage.length).toBe(0);
    tokenStore.clear();
    expect(tokenStore.access).toBeNull();
    expect(tokenStore.refresh).toBeNull();
  });
});

describe('AssignX Auth Blockers (cross-surface, 2FA verify-code, register DTO)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    tokenStore.clear();
  });

  it('handles verify-code 2FA challenge without crashing on missing user', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ verified: true, userExists: true, requires2FA: true, tempToken: 'tmp-1' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    const res = await authService.verifyCode('client@example.com', '123456', 'LOGIN');
    expect(res).toEqual({ kind: 'requires_2fa', email: 'client@example.com', tempToken: 'tmp-1' });
  });

  it('adapts backend role in checkIdentity and fails closed on 500', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ exists: true, role: 'DOER' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    const conflict = await authService.checkIdentity({ email: 'expert@example.com' });
    expect(conflict.conflict).toBe(true);
    expect(conflict.sameSurface).toBe(false);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Internal error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    await expect(authService.checkIdentity({ email: 'err@example.com' })).rejects.toBeInstanceOf(ApiError);
  });

  it('sends only declared fields on register (no role, segment, businessName, acquisitionSource)', async () => {
    let sentBody: Record<string, unknown> = {};
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        sentBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            accessToken: 'a',
            refreshToken: 'r',
            user: { id: 'u1', email: 'c@example.com', role: 'CLIENT' },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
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

    expect(sentBody).toEqual({
      email: 'c@example.com',
      fullName: 'Test Client',
      phoneE164: '+919876543210',
      dateOfBirth: '1995-01-01',
    });
  });

  it('captures Authorization header before clearing tokens during logout', async () => {
    tokenStore.set({ accessToken: 'acc-live', refreshToken: 'ref-live' });
    let capturedAuth: string | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        const headers = init?.headers as Record<string, string> | undefined;
        capturedAuth = headers?.Authorization;
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    );

    await authService.logout();
    expect(capturedAuth).toBe('Bearer acc-live');
    expect(tokenStore.access).toBeNull();
    expect(tokenStore.refresh).toBeNull();
  });
});

describe('AssignX Razorpay Script Loader & Viewer HTML Sanitizer', () => {
  it('sanitizes viewer HTML safely without stripping benign formatting', () => {
    const safe = sanitizeViewerHtml('<p>Hello <strong>World</strong></p><script>alert(1)</script>');
    expect(safe).toContain('<p>Hello <strong>World</strong></p>');
    expect(safe).not.toContain('script');
    expect(safe).not.toContain('alert');
  });

  it('exports loadRazorpayScript helper', () => {
    expect(typeof loadRazorpayScript).toBe('function');
  });
});
