#!/usr/bin/env node
/**
 * Live API smoke test for the AssignX client web app.
 *
 * Signs in as a CLIENT against a running AssignX NestJS backend and calls every
 * route the client app uses, in the order a real user would hit them, then prints
 * a pass/fail table. It creates real rows (a fresh client, projects, a ticket and a
 * chat message), so point it at a local or test backend only.
 *
 * Usage (Node 20+, no extra packages):
 *   API_URL=http://localhost:3000/api/v1 DEV_OTP=123456 npm run test:live
 *   API_URL=... DEV_OTP=123456 CLIENT_EMAIL=me@example.com npm run test:live
 *   node scripts/live-api-smoke.mjs --help
 *
 * The backend must run outside production with AUTH_DEV_STATIC_OTP=123456 (any 6
 * digits), so every emailed sign-in code equals that value. DEV_OTP defaults to
 * the AUTH_DEV_STATIC_OTP env var when it is set in this shell too.
 *
 * Result kinds:
 *   PASS / FAIL          the route answered as the client app expects, or not
 *   EXPECTED-BLOCKED     the backend refuses by design (role or project state)
 *   MISSING              the app calls it but main has no such route yet (404)
 *   NOW-AVAILABLE        a route listed as missing answered something other than 404
 *   SKIP / INFO          not run (a prerequisite failed) / informational only
 * Exit code 1 when any row is FAIL, else 0. Tokens and the code are never printed.
 */

const HELP = `AssignX client live API smoke test

  API_URL       required, e.g. http://localhost:3000/api/v1
  DEV_OTP       the backend's AUTH_DEV_STATIC_OTP (6 digits); defaults to AUTH_DEV_STATIC_OTP
  CLIENT_EMAIL  optional; defaults to a fresh smoke+<timestamp>@example.com (a new client)

  API_URL=http://localhost:3000/api/v1 DEV_OTP=123456 npm run test:live
`;

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  process.stdout.write(HELP);
  process.exit(0);
}

const API_URL = (process.env.API_URL || '').replace(/\/+$/, '');
const DEV_OTP = process.env.DEV_OTP || process.env.AUTH_DEV_STATIC_OTP || '';
const FRESH = !process.env.CLIENT_EMAIL;
const EMAIL = (process.env.CLIENT_EMAIL || `smoke+${Date.now()}@example.com`).trim().toLowerCase();
const TIMEOUT_MS = 15_000;

if (!API_URL) {
  console.error('API_URL is required, e.g. API_URL=http://localhost:3000/api/v1 (see --help)');
  process.exit(1);
}
if (!/^\d{6}$/.test(DEV_OTP)) {
  console.error(
    'No sign-in code. Start the backend with AUTH_DEV_STATIC_OTP=123456 (not in production)\n' +
      'and pass the same value here: DEV_OTP=123456 (see --help).',
  );
  process.exit(1);
}

// A tiny valid 1x1 PNG. The work upload accepts any type; chat checks the MIME allowlist.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const secrets = new Set([DEV_OTP]);
const rows = [];
class Unreachable extends Error {}

function scrub(text) {
  let out = String(text ?? '');
  for (const s of secrets) if (s) out = out.split(s).join('***');
  return out.replace(/\s+/g, ' ');
}
const redact = (text) => scrub(text).slice(0, 90);

function record(step, method, path, expected, got, result, note = '') {
  rows.push({ step, mp: `${method} ${path}`, expected: String(expected), got: String(got ?? '-'), result, note: redact(note) });
}
const skip = (step, method, path, why) => record(step, method, path, '-', '-', 'SKIP', why);
const info = (step, method, path, note) => record(step, method, path, '-', '-', 'INFO', note);

async function call(method, path, { token, json, form, headers = {}, raw = false } = {}) {
  const h = { Accept: 'application/json', ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) {
    h['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) {
    body = form;
  }
  let res;
  try {
    res = await fetch(API_URL + path, { method, headers: h, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    const why = e?.name === 'TimeoutError' ? `timed out after ${TIMEOUT_MS / 1000}s` : e?.cause?.code || e?.cause?.errors?.[0]?.code || e?.message;
    throw new Unreachable(`${method} ${path}: ${why}. Is the backend running at API_URL=${API_URL}?`);
  }
  if (raw) {
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, body: buf, type: res.headers.get('content-type') || '' };
  }
  const text = await res.text();
  let data = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* keep text */
  }
  return { status: res.status, body: data };
}

const errMsg = (body) => (body && typeof body === 'object' ? body.message || body.error || '' : body || '');

/**
 * Calls a route and records one row. `check(body)` returns an error string or null.
 * `blocked` lists statuses that mean "the backend says no by design".
 * Returns the body on PASS, otherwise undefined.
 */
async function step(name, method, path, opts, expect, check = () => null, blocked = []) {
  const res = await call(method, path, opts);
  if (res.status === expect) {
    const problem = check(res.body);
    record(name, method, path, expect, res.status, problem ? 'FAIL' : 'PASS', problem || '');
    return problem ? undefined : res.body ?? {};
  }
  if (blocked.includes(res.status)) {
    record(name, method, path, expect, res.status, 'EXPECTED-BLOCKED', `backend refused: ${errMsg(res.body)}`);
    return undefined;
  }
  record(name, method, path, expect, res.status, 'FAIL', errMsg(res.body));
  return undefined;
}

function imageForm(name) {
  const form = new FormData();
  form.append('file', new Blob([PNG], { type: 'image/png' }), name);
  return form;
}

async function run() {
  const tag = Date.now().toString(36);

  // 1. Health
  const health = await call('GET', '/health');
  record('health', 'GET', '/health', 200, health.status, health.status === 200 ? 'PASS' : 'FAIL', errMsg(health.body));
  const ready = await call('GET', '/health/ready');
  record('readiness', 'GET', '/health/ready', 200, ready.status, ready.status === 200 ? 'PASS' : 'INFO',
    ready.status === 200 ? '' : `non-fatal: ${errMsg(ready.body)}`);

  // 2. Public routes
  await step('work templates', 'GET', '/work/templates', {}, 200, (b) => (Array.isArray(b) ? null : 'not an array'));
  const cats = await call('GET', '/work/categories');
  record('work categories', 'GET', '/work/categories', 200, cats.status, 'INFO', 'app does not call this');
  const ident = await step('check identity', 'POST', '/auth/check-identity', { json: { email: EMAIL } }, 200,
    (b) => (typeof b.available === 'boolean' ? null : 'no .available'));
  if (ident && ident.available === false && ident.registeredRole && ident.registeredRole !== 'CLIENT') {
    record('account role', '-', '-', 'CLIENT', ident.registeredRole, 'FAIL',
      `${EMAIL} is a ${ident.registeredRole} account; use a client email or leave CLIENT_EMAIL unset`);
    return;
  }

  // 3. Sign in with the email code, or sign up when the account is new
  const sent = await step('request code', 'POST', '/auth/request-code', { json: { email: EMAIL, purpose: 'LOGIN' } }, 200,
    (b) => (b.success ? null : 'no success flag'));
  let auth;
  if (sent) {
    auth = await step('verify code', 'POST', '/auth/verify-code',
      { json: { email: EMAIL, code: DEV_OTP, purpose: 'LOGIN' } }, 200,
      (b) => (b.verified ? null : 'not verified'));
  } else skip('verify code', 'POST', '/auth/verify-code', 'request-code failed');

  const phone = `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
  const fullName = 'Smoke Test Client';
  if (auth && auth.userExists === false) {
    auth = await step('register (code)', 'POST', '/auth/register', {
      json: {
        email: EMAIL, fullName, phoneE164: phone, dateOfBirth: '1995-06-15',
        segment: 'INDIVIDUAL', notOnWhatsapp: false, timezone: 'Asia/Kolkata',
      },
    }, 201, (b) => (b.accessToken && b.refreshToken ? null : 'no tokens'));
  } else if (auth) {
    info('register (code)', 'POST', '/auth/register', 'account exists, signed in by code');
  } else skip('register (code)', 'POST', '/auth/register', 'verify-code failed');

  if (!auth?.accessToken) {
    record('signed in', '-', '-', 'tokens', 'none', 'FAIL', 'cannot continue without a session');
    return;
  }
  let token = auth.accessToken;
  const refreshToken = auth.refreshToken;
  secrets.add(token).add(refreshToken);
  const role = auth.user?.role;
  record('client role', '-', 'user.role', 'CLIENT', role, role === 'CLIENT' ? 'PASS' : 'FAIL',
    role === 'CLIENT' ? '' : 'not a client account; stopping');
  if (role !== 'CLIENT') return;

  // 4. Profile and settings
  await step('auth me', 'GET', '/auth/me', { token }, 200,
    (b) => (b.role === 'CLIENT' && b.email === EMAIL ? null : 'wrong user or role'));
  const me = await step('users me', 'GET', '/users/me', { token }, 200, (b) => (b.id ? null : 'no id'));
  const personal = FRESH ? { fullName, phoneE164: phone } : { fullName: me?.fullName || fullName };
  if (!FRESH && me?.phoneE164) personal.phoneE164 = me.phoneE164;
  await step('personal info', 'PUT', '/users/me/personal-info', { token, json: personal }, 200,
    (b) => (b.user?.id ? null : 'no .user'));
  const company = await step('company', 'GET', '/users/me/company', { token }, 200,
    (b) => ('companyName' in b ? null : 'no companyName'));
  if (company) {
    const body = company.companyName ? { companyName: company.companyName }
      : FRESH ? { companyName: 'Smoke Test Pvt Ltd', city: 'Mumbai' } : { country: company.country || 'India' };
    await step('company save', 'PUT', '/users/me/company', { token, json: body }, 200,
      (b) => (b.company ? null : 'no .company'));
  } else skip('company save', 'PUT', '/users/me/company', 'company read failed');
  await step('sessions', 'GET', '/users/me/sessions', { token }, 200, (b) => {
    if (!Array.isArray(b)) return 'not an array';
    return b.filter((s) => s.isCurrent).length === 1 ? null : 'expected exactly one isCurrent';
  });
  const prefs = await step('notif prefs', 'GET', '/users/me/notification-preferences', { token }, 200,
    (b) => (typeof b.weeklyDigestNotify === 'boolean' ? null : 'no weeklyDigestNotify'));
  if (prefs) {
    const orig = prefs.weeklyDigestNotify;
    await step('notif prefs toggle', 'PUT', '/users/me/notification-preferences',
      { token, json: { weeklyDigestNotify: !orig } }, 200,
      (b) => (b.preferences?.weeklyDigestNotify === !orig ? null : 'value did not change'));
    await step('notif prefs restore', 'PUT', '/users/me/notification-preferences',
      { token, json: { weeklyDigestNotify: orig } }, 200,
      (b) => (b.preferences?.weeklyDigestNotify === orig ? null : 'value not restored'));
  } else skip('notif prefs toggle', 'PUT', '/users/me/notification-preferences', 'read failed');

  // 5. Work requests
  const upload = await step('upload attachment', 'POST', '/work/attachments/upload',
    { token, form: imageForm('smoke-brief.png') }, 201, (b) => (b.fileUrl ? null : 'no fileUrl'));
  const attachments = upload
    ? [{ fileName: upload.fileName, fileUrl: upload.fileUrl, fileType: upload.fileType, fileSize: upload.fileSize }]
    : undefined;
  const brief = {
    outcomeDescription: `Smoke test: a landing page that collects sign-ups (${tag})`,
    category: 'Website Development',
    title: `Smoke test ${tag}`,
    detailedDescription: 'Created by scripts/live-api-smoke.mjs. Safe to ignore.',
    budgetType: 'range', budgetMin: 40000, budgetMax: 80000, currency: 'INR',
    timelineType: 'flexible', timeZone: 'Asia/Kolkata',
  };
  const idem = () => ({ 'Idempotency-Key': `smoke-${tag}-${Math.random().toString(36).slice(2, 10)}` });
  const draft = await step('save draft', 'POST', '/work/requests',
    { token, headers: idem(), json: { ...brief, ...(attachments ? { attachments } : {}), isDraft: true } }, 201,
    (b) => (b.id && b.status === 'DRAFT' ? null : `status ${b.status}`));
  if (draft) {
    const d = `/work/drafts/${draft.id}`;
    await step('list drafts', 'GET', '/work/drafts', { token }, 200,
      (b) => (Array.isArray(b) && b.some((p) => p.id === draft.id) ? null : 'draft not listed'));
    await step('draft detail', 'GET', `/work/requests/${draft.id}`, { token }, 200,
      (b) => (b.id !== draft.id ? 'wrong project' : attachments && !b.attachments?.length ? 'attachment missing' : null));
    await step('edit draft', 'PUT', d, { token, json: { title: `Smoke test ${tag} (edited)` } }, 200,
      (b) => (b.title?.endsWith('(edited)') && b.status === 'DRAFT' ? null : 'title not saved'));
    await step('delete draft', 'DELETE', d, { token }, 200, (b) => (b.success ? null : 'no success flag'));
  } else {
    for (const [m, p] of [['GET', '/work/drafts'], ['GET', '/work/requests/:id'], ['PUT', '/work/drafts/:id'], ['DELETE', '/work/drafts/:id']])
      skip('draft flow', m, p, 'draft not created');
  }

  const project = await step('submit request', 'POST', '/work/requests',
    { token, headers: idem(), json: { ...brief, title: `Smoke submit ${tag}` } }, 201,
    (b) => (b.id && b.projectCode && b.status === 'UNDER_REVIEW' ? null : `status ${b.status}`));
  if (project) {
    await step('request by code', 'GET', `/work/requests/${project.projectCode}`, { token }, 200,
      (b) => (b.id === project.id ? null : 'wrong project'));
  } else skip('request by code', 'GET', '/work/requests/:code', 'submit failed');
  await step('quick create', 'POST', '/work/requests/quick', {
    token,
    json: { outcomeDescription: `Smoke quick request (${tag})`, category: 'UI/UX Design', budgetType: 'estimate', timelineType: 'asap', timeZone: 'Asia/Kolkata' },
  }, 201, (b) => (b.project?.id && !b.auth ? null : b.auth ? 'treated as guest (new account made)' : 'no project'));

  // 6. Notifications
  const notes = await step('notifications', 'GET', '/notifications?page=1&limit=50', { token }, 200,
    (b) => (Array.isArray(b.notifications) && typeof b.unreadCount === 'number' && typeof b.total === 'number' ? null : 'bad shape'));
  await step('read all', 'PATCH', '/notifications/read-all', { token }, 200, (b) => (b.success ? null : 'no success flag'));
  const first = notes?.notifications?.[0];
  if (first) {
    await step('read one', 'PATCH', `/notifications/${first.id}/read`, { token }, 200,
      (b) => (b.notification?.isRead === true ? null : 'not marked read'));
  } else skip('read one', 'PATCH', '/notifications/:id/read', 'no notifications');

  // 7. Support tickets
  const ticket = await step('create ticket', 'POST', '/tickets', {
    token,
    json: {
      subject: `Smoke test ticket ${tag}`, issueType: 'Technical Issue',
      description: 'Created by the live API smoke test. Please ignore.',
      ...(project ? { projectId: project.id, projectTitle: project.title } : {}),
    },
  }, 201, (b) => (b.ticket?.id ? null : 'no .ticket'));
  await step('list tickets', 'GET', '/tickets', { token }, 200,
    (b) => (!Array.isArray(b) ? 'not an array' : ticket && !b.some((t) => t.id === ticket.ticket.id) ? 'new ticket not listed' : null));
  if (ticket) {
    await step('ticket detail', 'GET', `/tickets/${ticket.ticket.id}`, { token }, 200,
      (b) => (b.id === ticket.ticket.id ? null : 'wrong ticket'));
  } else skip('ticket detail', 'GET', '/tickets/:id', 'ticket not created');

  // 8. Project chat (client channel). 403/422 = the backend says no by design.
  const BLOCKED = [403, 422];
  if (project) {
    const p = `/projects/${project.id}`;
    await step('chat meta', 'GET', `${p}/chat`, { token }, 200,
      (b) => (b.you?.role === 'client' ? null : `you.role=${b.you?.role}`), BLOCKED);
    await step('chat history', 'GET', `${p}/messages?limit=50`, { token }, 200,
      (b) => (Array.isArray(b.messages) ? null : 'no messages array'), BLOCKED);
    const att = await step('chat upload', 'POST', `${p}/chat/attachments`,
      { token, form: imageForm('smoke-chat.png') }, 201, (b) => (b.id ? null : 'no id'), BLOCKED);
    if (att) {
      const dl = await call('GET', `${p}/chat/attachments/${att.id}`, { token, raw: true });
      const okFile = dl.status === 200 && dl.body.equals(PNG);
      record('chat download', 'GET', `${p}/chat/attachments/:attId`, 200, dl.status,
        okFile ? 'PASS' : BLOCKED.includes(dl.status) ? 'EXPECTED-BLOCKED' : 'FAIL',
        dl.status === 200 && !okFile ? 'bytes differ from upload' : dl.status !== 200 ? errMsg(dl.body.toString()) : dl.type);
    } else skip('chat download', 'GET', `${p}/chat/attachments/:attId`, 'upload failed');
    const msg = { body: `Smoke test message ${tag}`, clientMessageId: `smoke-${tag}`, ...(att ? { attachmentIds: [att.id] } : {}) };
    const sentMsg = await step('chat send', 'POST', `${p}/messages`, { token, json: msg }, 201,
      (b) => (b.id ? null : 'no id'), BLOCKED);
    if (sentMsg) {
      await step('chat resend (same id)', 'POST', `${p}/messages`, { token, json: msg }, 201,
        (b) => (b.id === sentMsg.id ? null : 'retry created a second message'));
    } else skip('chat resend (same id)', 'POST', `${p}/messages`, 'send failed or blocked');
  } else {
    for (const [m, s] of [['GET', '/chat'], ['GET', '/messages'], ['POST', '/chat/attachments'], ['POST', '/messages']])
      skip('chat', m, `/projects/:id${s}`, 'no submitted project');
  }
  info('chat realtime', 'WS', '/chat (Socket.IO)', 'not checked: needs a socket.io client');

  // 9. Routes the app calls that main does not have yet (BACKEND-ASKS)
  const missing = [
    ['GET', '/projects?page=1&pageSize=10'],
    ['GET', `/projects/${project?.id ?? '00000000-0000-0000-0000-000000000000'}`],
    ['GET', '/config/categories'],
    ['GET', '/credits?page=1&limit=100'],
    ['GET', '/users/me/login-history?limit=20'],
  ];
  for (const [m, path] of missing) {
    const res = await call(m, path, { token });
    record('app-only route', m, path, 404, res.status, res.status === 404 ? 'MISSING' : 'NOW-AVAILABLE',
      res.status === 404 ? 'waiting on backend' : 'answered; wire it up and update this script');
  }
  info('app-only route', 'POST', '/auth/logout-all', 'not probed: if it existed it would sign out every session');

  // 10. Refresh, then sign out
  const fresh = await step('refresh', 'POST', '/auth/refresh', { json: { refreshToken } }, 200,
    (b) => (b.accessToken ? null : 'no accessToken'));
  if (fresh) {
    secrets.add(fresh.accessToken);
    token = fresh.accessToken;
    await step('me (new token)', 'GET', '/auth/me', { token }, 200, (b) => (b.email === EMAIL ? null : 'wrong user'));
  } else skip('me (new token)', 'GET', '/auth/me', 'refresh failed');
  const out = await step('logout', 'POST', '/auth/logout', { json: { refreshToken } }, 200,
    (b) => (b.success ? null : 'no success flag'));
  if (out) {
    await step('refresh after logout', 'POST', '/auth/refresh', { json: { refreshToken } }, 401);
    await step('me after logout', 'GET', '/auth/me', { token }, 401);
  } else skip('refresh after logout', 'POST', '/auth/refresh', 'logout failed');
}

function printTable() {
  const head = { n: '#', step: 'step', mp: 'method path', expected: 'expected', got: 'got', result: 'result', note: 'note' };
  const lines = rows.map((r, i) => ({ n: String(i + 1), ...r }));
  const cols = ['n', 'step', 'mp', 'expected', 'got', 'result', 'note'];
  const width = Object.fromEntries(cols.map((c) => [c, Math.min(c === 'mp' ? 60 : 90, Math.max(head[c].length, ...lines.map((l) => l[c].length)))]));
  const fmt = (r) => cols.map((c) => (r[c].length > width[c] ? `${r[c].slice(0, width[c] - 1)}…` : r[c].padEnd(width[c]))).join(' | ').trimEnd();
  console.log(fmt(head));
  console.log(cols.map((c) => '-'.repeat(width[c])).join('-+-'));
  for (const l of lines) console.log(fmt(l));
  const totals = {};
  for (const r of rows) totals[r.result] = (totals[r.result] || 0) + 1;
  console.log(`\nTotals: ${Object.entries(totals).map(([k, v]) => `${k} ${v}`).join(', ')}`);
}

console.log(`AssignX client live smoke: ${API_URL} as ${FRESH ? 'a new client' : EMAIL}\n`);
let code = 0;
try {
  await run();
} catch (e) {
  if (e instanceof Unreachable) {
    record('network', '-', '-', 'reply', 'none', 'FAIL', 'backend not reachable');
    printTable();
    console.error(`\nBackend not reachable. ${scrub(e.message)}`);
    console.error('Start it (npm run start:dev in assignX-backend) and check API_URL includes the /api/v1 prefix.');
    process.exit(1);
  }
  record('script', '-', '-', '-', '-', 'FAIL', `script error: ${e?.message || e}`);
}
printTable();
if (rows.some((r) => r.result === 'FAIL')) code = 1;
process.exit(code);
