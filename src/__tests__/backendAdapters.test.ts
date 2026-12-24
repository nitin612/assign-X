/*
 * Backend adapter tests. Mocked answers are copied from assignX-backend (be paths named next to each),
 * so the screens' ticket types keep working against the routes the backend serves today.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/api/v1');
});

import { tokenStore } from '../services/apiClient';
import {
  mapCategoryCatalog,
  mapCreditsSummary,
  mapPaymentIntentResponse,
  toPaymentIntentRequest,
  toPersonalInfoRequest,
} from '../services/backendAdapters';
import { FALLBACK_CATEGORIES } from '../services/mappers';
import { userService } from '../services/userService';
import { workService } from '../services/workService';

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

/** be payments/checkout/dto/payment-intent-response.dto.ts examples. */
const BE_INTENT = {
  razorpayOrderId: 'order_Q1x9ZkTnL2a8Vb',
  keyId: 'rzp_test_AbCdEf123456',
  amountMinor: 1200000,
  currency: 'INR',
  creditsAppliedMinor: 50000,
  projectCode: 'AX-20260042',
};

/** be payments/credits/dto/credits-overview.dto.ts and credits.service.ts (KIND_BY_TYPE, DESCRIPTION_BY_TYPE). */
const BE_CREDITS = {
  balancePaise: 50000,
  balanceInr: '500.00',
  referral: { code: 'AX-3F9A1C', link: 'https://app.assignexperts.com/signup?ref=AX-3F9A1C' },
  ledger: {
    items: [
      { id: 'r5', kind: 'ADJUSTMENT', description: 'Adjustment by AssignExperts', amountPaise: -1000, balanceAfterPaise: 50000, projectId: null, createdAt: '2026-12-12T10:00:00.000Z' },
      { id: 'r4', kind: 'RETURNED', description: 'Returned: payment was not completed', amountPaise: 20000, balanceAfterPaise: 51000, projectId: 'p1', createdAt: '2026-12-11T10:00:00.000Z' },
      { id: 'r3', kind: 'REDEEMED', description: 'Used on a project payment', amountPaise: -20000, balanceAfterPaise: 31000, projectId: 'p1', createdAt: '2026-12-10T10:00:00.000Z' },
      { id: 'r2', kind: 'EARNED', description: 'Referral reward', amountPaise: 51000, balanceAfterPaise: 51000, projectId: null, createdAt: '2026-12-09T10:15:30.000Z' },
      { id: 'bad', kind: 'EARNED', description: 'Referral reward', amountPaise: 'x', balanceAfterPaise: 0, projectId: null, createdAt: '2026-12-01T00:00:00.000Z' },
    ],
    page: 1,
    limit: 100,
    total: 5,
    totalPages: 1,
  },
};

/** be task-drafts/task-form-config.controller.ts buildTaskFormConfig() (shortened). */
const BE_CATALOG = {
  version: 1,
  categories: [
    {
      slug: 'it',
      name: 'IT & Software',
      expertLabel: 'Development Expert',
      liveProgress: 'viewer',
      description: { minLength: 30, maxLength: 3000 },
      questions: [{ key: 'itKind', label: 'What kind of work', kind: 'oneOf', required: true, options: ['Website'] }],
    },
    {
      slug: 'writing',
      name: 'Writing & Content',
      expertLabel: 'Writing Expert',
      liveProgress: 'viewer',
      description: { minLength: 30, maxLength: 3000 },
      questions: [],
    },
    { slug: 'not-a-prd-slug', name: 'Unknown', expertLabel: 'X', liveProgress: 'viewer', description: { minLength: 1, maxLength: 2 }, questions: [] },
  ],
  extraNotes: { maxLength: 1000 },
  timing: [{ value: 'none', label: 'No fixed deadline' }],
  urgency: [{ value: 'standard', label: 'Standard' }],
  files: { maxFiles: 10, maxFileBytes: 26214400, maxTotalBytes: 104857600, extensions: ['pdf'] },
};

describe('Payment intent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStore.clear();
  });

  it('sends only the fields CreatePaymentIntentDto accepts', () => {
    expect(toPaymentIntentRequest({ applyCredits: true, creditsInrMinor: 50000, billing: { gstin: ' 29aagcb7383j1z4 ' } })).toEqual({
      applyCredits: true,
      businessGstin: '29AAGCB7383J1Z4',
    });
    expect(toPaymentIntentRequest({ applyCredits: false })).toEqual({ applyCredits: false });
    expect(toPaymentIntentRequest({ applyCredits: false, billing: { gstin: '   ' } })).toEqual({ applyCredits: false });
  });

  it('maps the flat backend answer to the razorpay block the pay modal reads', () => {
    expect(mapPaymentIntentResponse(BE_INTENT)).toEqual({
      razorpay: { keyId: 'rzp_test_AbCdEf123456', orderId: 'order_Q1x9ZkTnL2a8Vb', amountMinor: 1200000, currency: 'INR' },
      breakdown: { quoteMinor: 1250000, creditsAppliedMinor: 50000, creditsAppliedInrMinor: 50000, payableMinor: 1200000, currency: 'INR' },
    });
  });

  it('still reads the ticket shape and refuses answers that cannot open checkout', () => {
    const ticket = {
      razorpay: { keyId: 'rzp_test_x', orderId: 'order_1', amountMinor: 100, currency: 'INR', name: 'AssignX' },
      expiresAt: '2026-12-20T10:00:00.000Z',
    };
    expect(mapPaymentIntentResponse(ticket)).toEqual(ticket);
    expect(mapPaymentIntentResponse({ ...BE_INTENT, razorpayOrderId: '' })).toBeNull();
    expect(mapPaymentIntentResponse({ ...BE_INTENT, amountMinor: '1200000' })).toBeNull();
    expect(mapPaymentIntentResponse({ razorpay: { orderId: 'o' } })).toBeNull();
    expect(mapPaymentIntentResponse(null)).toBeNull();
  });

  it('posts the backend body with the Idempotency-Key and returns the mapped order', async () => {
    let sentUrl = '';
    let sentInit: RequestInit | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        sentUrl = url;
        sentInit = init;
        return json(BE_INTENT, 200);
      }),
    );
    tokenStore.set({ accessToken: 'a', refreshToken: 'r' });
    const key = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
    const res = await workService.createPaymentIntent(
      '0b0f6a54-7d7c-4c5e-9b57-8f6a0d3c2a11',
      { applyCredits: true, creditsInrMinor: 50000, billing: { gstin: '29AAGCB7383J1Z4' } },
      key,
    );
    expect(sentUrl).toBe('https://api.example.test/api/v1/projects/0b0f6a54-7d7c-4c5e-9b57-8f6a0d3c2a11/payment-intent');
    expect(JSON.parse(String(sentInit?.body))).toEqual({ applyCredits: true, businessGstin: '29AAGCB7383J1Z4' });
    expect(new Headers(sentInit?.headers).get('Idempotency-Key')).toBe(key);
    expect(res?.razorpay.orderId).toBe('order_Q1x9ZkTnL2a8Vb');
    expect(res?.razorpay.amountMinor).toBe(1200000);
  });
});

describe('Credits', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    tokenStore.clear();
  });

  it('maps the backend ledger into earned and redeemed rows in INR paise', () => {
    const res = mapCreditsSummary(BE_CREDITS);
    expect(res.balanceInrMinor).toBe(50000);
    expect(res.displayBalance).toEqual({ amountMinor: 50000, currency: 'INR' });
    expect(res.referral).toEqual({ code: 'AX-3F9A1C', link: 'https://app.assignexperts.com/signup?ref=AX-3F9A1C' });
    expect(res.earned).toEqual([
      { id: 'r4', amountInrMinor: 20000, reason: 'Returned: payment was not completed', createdAt: '2026-12-11T10:00:00.000Z' },
      { id: 'r2', amountInrMinor: 51000, reason: 'referral_referrer', createdAt: '2026-12-09T10:15:30.000Z' },
    ]);
    expect(res.redeemed).toEqual([
      { id: 'r5', amountInrMinor: 1000, projectCode: null, createdAt: '2026-12-12T10:00:00.000Z' },
      { id: 'r3', amountInrMinor: 20000, projectCode: null, createdAt: '2026-12-10T10:00:00.000Z' },
    ]);
  });

  it('shows an empty state for a new client and still reads the ticket shape', () => {
    const empty = mapCreditsSummary({ balancePaise: 0, balanceInr: '0.00', referral: { code: 'AX-1', link: 'l' }, ledger: { items: [], page: 1, limit: 100, total: 0, totalPages: 0 } });
    expect(empty).toMatchObject({ balanceInrMinor: 0, earned: [], redeemed: [] });

    const ticket = mapCreditsSummary({
      balanceInrMinor: 30000,
      referral: { code: 'C', link: 'L', rewardInrMinor: 20000 },
      earned: [{ id: 'e1', amountInrMinor: 20000, reason: 'referral_referrer', createdAt: '2026-12-01T00:00:00Z' }, { id: 'e2' }],
      redeemed: [{ id: 'd1', amountInrMinor: 5000, projectCode: 'AX-1', createdAt: '2026-12-02T00:00:00Z' }],
    });
    expect(ticket.balanceInrMinor).toBe(30000);
    expect(ticket.referral.rewardInrMinor).toBe(20000);
    expect(ticket.earned).toHaveLength(1);
    expect(ticket.redeemed[0].projectCode).toBe('AX-1');

    expect(mapCreditsSummary(null)).toMatchObject({ balanceInrMinor: 0, referral: { code: '', link: '' }, earned: [], redeemed: [] });
  });

  it('asks for the largest ledger page the backend allows', async () => {
    let sentUrl = '';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        sentUrl = url;
        return json(BE_CREDITS);
      }),
    );
    tokenStore.set({ accessToken: 'a', refreshToken: 'r' });
    const res = await userService.getCredits();
    expect(sentUrl).toBe('https://api.example.test/api/v1/credits?page=1&limit=100');
    expect(res.balanceInrMinor).toBe(50000);
  });
});

describe('Categories', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('maps the server catalog onto the PRD categories, in server order', () => {
    const cats = mapCategoryCatalog(BE_CATALOG);
    expect(cats?.map((c) => c.slug)).toEqual(['it', 'writing']);
    const it0 = cats![0];
    const local = FALLBACK_CATEGORIES.find((c) => c.slug === 'it')!;
    expect(it0).toEqual({ ...local, label: 'IT & Software', expertLabel: 'Development Expert' });
  });

  it('uses the server name and expert label when they differ', () => {
    const cats = mapCategoryCatalog({ categories: [{ slug: 'design', name: 'Design work', expertLabel: 'Designer' }] });
    expect(cats?.[0]).toMatchObject({ slug: 'design', label: 'Design work', expertLabel: 'Designer', value: 'UI_UX_DESIGN' });
  });

  it('returns null for an unreadable or empty catalog', () => {
    expect(mapCategoryCatalog(null)).toBeNull();
    expect(mapCategoryCatalog({ categories: [] })).toBeNull();
    expect(mapCategoryCatalog({ categories: [{ slug: 'constructor', name: 'x' }] })).toBeNull();
  });

  it('fetches the public catalog without a token', async () => {
    let sentUrl = '';
    let sentInit: RequestInit | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        sentUrl = url;
        sentInit = init;
        return json(BE_CATALOG);
      }),
    );
    tokenStore.set({ accessToken: 'a', refreshToken: 'r' });
    const cats = await workService.getCategories();
    tokenStore.clear();
    expect(sentUrl).toBe('https://api.example.test/api/v1/config/categories');
    expect(new Headers(sentInit?.headers).get('Authorization')).toBeNull();
    expect(cats.map((c) => c.slug)).toEqual(['it', 'writing']);
  });

  it('falls back to the static PRD list when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ success: false, statusCode: 500, message: 'Internal error' }, 500)));
    expect(await workService.getCategories()).toBe(FALLBACK_CATEGORIES);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    expect(await workService.getCategories()).toBe(FALLBACK_CATEGORIES);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ version: 1, categories: [] })));
    expect(await workService.getCategories()).toBe(FALLBACK_CATEGORIES);
  });
});

describe('toPersonalInfoRequest (be users/dto/update-personal-info.dto.ts)', () => {
  it('sends only UpdatePersonalInfoDto fields, never segment or businessName', () => {
    expect(
      toPersonalInfoRequest({ fullName: 'Asha Rao', phoneE164: '+919876543210', segment: 'business', businessName: 'Acme' }),
    ).toEqual({ fullName: 'Asha Rao', phoneE164: '+919876543210' });
  });
  it('leaves out unset fields', () => {
    expect(toPersonalInfoRequest({ fullName: 'Asha Rao' })).toEqual({ fullName: 'Asha Rao' });
  });
});
