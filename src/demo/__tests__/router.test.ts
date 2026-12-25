/* Demo mode router: answers in the backend's shapes, so the real mappers read them unchanged. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mapClientProject, mapProjectListItem, mapUser, toApiError } from '../../services';
import type { ApiClientProject, ApiProjectListResponse, ApiUser } from '../../services/types';
import { DEMO_TIMINGS, handleDemoRequest, type DemoRequest } from '../router';
import { DEMO_EMAIL } from '../seed';
import { resetState } from '../store';

function call(method: string, pathAndQuery: string, body?: unknown, token?: string) {
  const url = new URL(pathAndQuery, 'http://demo.local');
  const req: DemoRequest = {
    method,
    path: url.pathname,
    query: url.searchParams,
    body,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  };
  return handleDemoRequest(req);
}

function signIn(): string {
  const res = call('POST', '/auth/verify-code', { email: DEMO_EMAIL, code: '123456', purpose: 'LOGIN' });
  return (res.body as { accessToken: string }).accessToken;
}

beforeEach(() => {
  vi.useFakeTimers();
  resetState();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('demo router: sign-in', () => {
  it('signs in the demo account with any 6-digit code and refuses other codes', () => {
    expect(call('POST', '/auth/verify-code', { email: DEMO_EMAIL, code: '12ab' }).status).toBe(400);
    const res = call('POST', '/auth/verify-code', { email: DEMO_EMAIL, code: '000000' });
    const body = res.body as { userExists: boolean; user: ApiUser; accessToken: string };
    expect(res.status).toBe(200);
    expect(body.userExists).toBe(true);
    expect(mapUser(body.user).role).toBe('CLIENT');
    expect(call('GET', '/auth/me', undefined, body.accessToken).status).toBe(200);
  });

  it('asks a new email to register, then signs it in', () => {
    const verify = call('POST', '/auth/verify-code', { email: 'new.person@example.com', code: '654321' });
    expect((verify.body as { userExists: boolean }).userExists).toBe(false);
    const reg = call('POST', '/auth/register', { email: 'new.person@example.com', fullName: 'New Person', phoneE164: '+919000000001', dateOfBirth: '1999-01-01' });
    expect(reg.status).toBe(201);
    expect((reg.body as { user: ApiUser }).user.role).toBe('CLIENT');
  });

  it('answers 401 without a session and "Cannot GET" for routes it does not know', () => {
    expect(call('GET', '/auth/me').status).toBe(401);
    const missing = call('GET', '/nothing/here');
    expect(toApiError(missing.status, missing.body).kind).toBe('not_connected');
  });
});

describe('demo router: projects', () => {
  it('seeds every PRD status and category', () => {
    const token = signIn();
    const res = call('GET', '/projects?page=1&pageSize=50', undefined, token);
    const items = (res.body as ApiProjectListResponse).items.map(mapProjectListItem);
    expect(new Set(items.map((p) => p.prdStatus))).toEqual(
      new Set(['awaiting_quote', 'awaiting_payment', 'in_progress', 'in_review', 'delivered', 'completed', 'cancelled']),
    );
    expect(new Set(items.map((p) => p.prdCategory)).size).toBe(8);
  });

  it('takes a new task from submission to quote, payment and work started', () => {
    const token = signIn();
    const created = call('POST', '/projects', {
      category: 'design',
      description: 'A two page brochure for a dental clinic with pricing and services.',
      answers: {},
      timing: 'none',
      urgency: 'express',
      timeZone: 'Asia/Kolkata',
      fileIds: [],
      agreement: { accepted: true, termsVersion: 'v1', refundPolicyVersion: 'v1' },
    }, token);
    expect(created.status).toBe(201);
    const id = (created.body as { id: string }).id;

    const list = call('GET', '/projects?filter=in_progress', undefined, token).body as ApiProjectListResponse;
    expect(list.items.some((p) => p.id === id && p.status === 'awaiting_quote')).toBe(true);

    // Editable while awaiting quote; sends changed fields only and locks once quote is ready
    const patched = call('PATCH', `/projects/${id}`, { extraNotes: 'Use teal accents' }, token);
    expect(patched.status).toBe(200);
    expect((patched.body as ApiClientProject).brief?.extraNotes).toBe('Use teal accents');

    vi.advanceTimersByTime(DEMO_TIMINGS.quoteMs + 1000);
    let project = mapClientProject(call('GET', `/projects/${id}`, undefined, token).body as ApiClientProject);
    expect(project.prdStatus).toBe('awaiting_payment');
    expect(project.prdCategory).toBe('design');
    expect(project.quote?.price.currency).toBe('INR');

    expect(call('PATCH', `/projects/${id}`, { extraNotes: 'Too late' }, token).status).toBe(409);

    const intent = call('POST', `/projects/${id}/payment-intent`, { applyCredits: false }, token);
    const orderId = (intent.body as { razorpay: { orderId: string } }).razorpay.orderId;
    call('POST', `/projects/${id}/payment-intent/${orderId}/client-confirmation`, { razorpayPaymentId: 'p', razorpaySignature: 's' }, token);
    expect((call('GET', `/projects/${id}/payment-status?orderId=${orderId}`, undefined, token).body as { status: string }).status).toBe('paid');
    project = mapClientProject(call('GET', `/projects/${id}`, undefined, token).body as ApiClientProject);
    expect(project.prdStatus).toBe('in_progress');
  });

  it('supports guest drafts lifecycle and submit', () => {
    expect((call('GET', '/task-drafts/current').body as { draft: unknown }).draft).toBeNull();
    const started = call('POST', '/task-drafts', { category: 'writing', description: 'Need a detailed blog post on AI workflows for founders.' });
    expect(started.status).toBe(201);
    const patched = call('PATCH', '/task-drafts/current', { urgency: 'urgent', timing: '24h' });
    expect(patched.status).toBe(200);
    const token = signIn();
    const submitted = call('POST', '/task-drafts/current/submit', { timeZone: 'Asia/Kolkata' }, token);
    expect(submitted.status).toBe(201);
    expect((call('GET', '/task-drafts/current').body as { draft: unknown }).draft).toBeNull();
  });

  it('keeps chat sends idempotent and has the Coordinator reply', () => {
    const token = signIn();
    const send = () => call('POST', '/projects/prj_demo_writing/messages', { body: 'Any update?', clientMessageId: 'cm_test1' }, token);
    const first = send();
    const again = send();
    expect((again.body as { id: string }).id).toBe((first.body as { id: string }).id);
    vi.advanceTimersByTime(DEMO_TIMINGS.replyMs + 100);
    const page = call('GET', '/projects/prj_demo_writing/messages?limit=50', undefined, token).body as { messages: { sender: { role: string } }[] };
    expect(page.messages.at(-1)?.sender.role).toBe('coordinator');
  });
});
