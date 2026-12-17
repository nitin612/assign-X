#!/usr/bin/env node
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL: ${name}\n   `, err instanceof Error ? err.message : err);
  }
}

console.log('=== AssignX Client Compliance Tests ===');

const read = (rel) => readFileSync(join(process.cwd(), rel), 'utf8');

test('PayQuoteModal dynamically loads https://checkout.razorpay.com/v1/checkout.js and supports retry', () => {
  const s = read('src/components/modals/PayQuoteModal.tsx');
  assert(s.includes('https://checkout.razorpay.com/v1/checkout.js'));
  assert(s.includes('loadRazorpayScript'));
  assert(s.includes('Retry'));
});

test('index.html CSP allows Razorpay checkout script, frames and connect', () => {
  const html = read('index.html');
  assert(html.includes('Content-Security-Policy'));
  assert(html.includes('https://checkout.razorpay.com'));
});

test('AppContext starts in checking state so page reload restores session via /auth/me & /auth/refresh', () => {
  const s = read('src/context/AppContext.tsx');
  assert(s.includes("useState<AuthStatus>('checking')"));
  assert(!s.includes("useState<AuthStatus>(() => (authService.hasSession() ? 'checking' : 'signed_out'))"));
});

test('apiClient keeps access token in memory only, refresh token in sessionStorage, sends X-CSRF-Token & empty-body refresh', () => {
  const s = read('src/services/apiClient.ts');
  assert(!s.includes("localStorage.setItem"));
  assert(s.includes("sessionStorage.getItem(REFRESH_KEY)"));
  assert(s.includes("X-CSRF-Token"));
  assert(s.includes("refreshToken ? { refreshToken } : {}"));
  assert(s.includes("COPY.forbidden") && s.includes("COPY.notFound"));
  // 403 and 404 share identical copy
  const forb = s.match(/forbidden:\s*([^,\n]+)/)?.[1]?.trim();
  const notf = s.match(/notFound:\s*([^,\n]+)/)?.[1]?.trim();
  assert.equal(forb, notf);
});

test('authService sends RegisterDto fields, has no 2FA branch, and fails closed on identity checks', () => {
  const s = read('src/services/authService.ts');
  const regFn = s.slice(s.indexOf('async register('), s.indexOf('async me('));
  assert(regFn.includes('toApiSegment'));
  assert(regFn.includes('acquisitionSource'));
  assert(!regFn.includes('role'));
  assert(!s.includes('requires_2fa'));
  const chkFn = s.slice(s.indexOf('async checkIdentity('), s.indexOf('async register('));
  assert(!chkFn.includes('catch'));
  assert(s.includes("res.reason === 'cross_surface'"));
  // logout reads tokens before clearing; logout-all clears only after success
  const outFn = s.slice(s.indexOf('async logout('), s.indexOf('async logoutAll('));
  assert(outFn.indexOf('tokenStore.refresh') < outFn.indexOf('tokenStore.clear()'));
  const allFn = s.slice(s.indexOf('async logoutAll('), s.indexOf('hasSession('));
  assert(!allFn.includes('finally'));
});

test('CreateWorkFlow separates OTP verifyCode errors from registration and task submission errors', () => {
  const s = read('src/pages/create-work/CreateWorkFlow.tsx');
  assert(s.includes('let needsRegistration = false'));
  assert(s.includes('toLocalDateInput'));
  assert(!s.includes('toISOString().slice(0, 10)'));
});

test('ProjectDetailPage passes credits in paise to PayQuoteModal and sanitizes viewerHtml', () => {
  const s = read('src/pages/project-detail/ProjectDetailPage.tsx');
  assert(s.includes('creditBalanceInrMinor={creditBalanceInrMinor}'));
  assert(s.includes('sanitizeViewerHtml(viewerHtml)'));
});

test('Hero video includes poster and preload=metadata, and dead files are removed', () => {
  const hero = read('src/components/landing/FiverrHeroSection.tsx');
  assert(hero.includes('poster='));
  assert(hero.includes('preload="metadata"'));
  assert(!existsSync(join(process.cwd(), 'src/components/ui/cards.tsx')));
  assert(!existsSync(join(process.cwd(), 'src/api/adapters.ts')));
  assert(!existsSync(join(process.cwd(), 'src/lib/razorpay.ts')));
});

test('PRD categories and statuses cover all 8 categories and 7+DRAFT status mappings', () => {
  const cats = read('src/config/prdCategories.ts');
  for (const slug of ['writing', 'design', 'creative', 'it', 'ai', 'marketing', 'research', 'other']) {
    assert(cats.includes(`slug: '${slug}'`), `Missing category ${slug}`);
  }
  const map = read('src/services/mappers.ts');
  assert(map.includes("case 'UNDER_REVIEW':"));
  assert(map.includes("case 'REVISION_REQUESTED':"));
  assert(map.includes("case 'DRAFT':"));
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
