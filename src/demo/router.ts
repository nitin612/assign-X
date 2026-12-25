/*
 * Demo mode backend: answers the same routes, with the same JSON shapes, as the AssignX API
 * (src/services/types.ts), from the local demo state. Services and mappers run unchanged on top of it.
 */
import { getPrdCategory, resolvePrdCategorySlug, URGENCY_TIERS, type PrdCategorySlug } from '../config/prdCategories';
import { PRD_STATUS_LABEL } from '../services/mappers';
import type {
  ApiChatMessage,
  ApiClientProject,
  ApiCreateProjectBody,
  ApiNotification,
  ApiProjectFile,
  ApiProjectListItem,
  ApiTaskDraft,
  ApiTaskDraftFile,
  ApiTicket,
  ApiUpdateProjectBody,
  ApiUser,
  PrdProjectStatus,
  PrdTimingOption,
} from '../services/types';
import { demoBus } from './bus';
import { chatMessage, DEMO_EMAIL } from './seed';
import { loadState, nextId, saveState, type DemoFile, type DemoProject, type DemoState } from './store';

export interface DemoRequest {
  method: string;
  /** Path without the API prefix, e.g. `/projects/abc`. */
  path: string;
  query: URLSearchParams;
  body: unknown;
  headers: Record<string, string>;
}

export interface DemoResponse {
  status: number;
  body?: unknown;
  blob?: Blob;
}

/* ---------------- Helpers ---------------- */

const HOUR = 3_600_000;
const FREE_REVISIONS = 3;
const MAX_FLAGS = 3;
const CREDIT_CAP = 0.3;
/** How long the demo takes to move a new task on by itself. */
export const DEMO_TIMINGS = { quoteMs: 20_000, reviewMs: 60_000, deliverMs: 120_000, replyMs: 2_500 };

const iso = (ms = Date.now()) => new Date(ms).toISOString();

function ok(body: unknown, status = 200): DemoResponse {
  return { status, body };
}

function fail(status: number, message: string, extra: Record<string, unknown> = {}): DemoResponse {
  const error = { 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 409: 'Conflict', 422: 'Unprocessable Entity' }[status] ?? 'Error';
  return { status, body: { statusCode: status, message, error, ...extra } };
}

const notFound = () => fail(404, 'Project not found');

function obj(body: unknown): Record<string, unknown> {
  return typeof body === 'object' && body !== null && !(body instanceof FormData) ? (body as Record<string, unknown>) : {};
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/* ---------------- Auth ---------------- */

function tokensFor(user: ApiUser) {
  return {
    accessToken: `demo-access.${user.id}`,
    refreshToken: `demo-refresh.${user.id}`,
    tokenType: 'Bearer',
    expiresIn: 900,
  };
}

function currentUser(state: DemoState, headers: Record<string, string>): ApiUser | null {
  const auth = headers.authorization ?? headers.Authorization ?? '';
  const match = /^Bearer demo-access\.(.+)$/.exec(auth);
  if (!match) return null;
  return state.users.find((u) => u.id === match[1]) ?? null;
}

const findUserByEmail = (state: DemoState, email: string) =>
  state.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;

/* ---------------- Projects ---------------- */

const findProject = (state: DemoState, idOrCode: string) =>
  state.projects.find((p) => p.id === idOrCode || p.code.toLowerCase() === idOrCode.toLowerCase()) ?? null;

const liveProgress = (slug: PrdCategorySlug) => (slug === 'writing' || slug === 'research' ? 'viewer' : 'snapshots');

function statusLabel(status: DemoProject['status']): string {
  return status === 'draft' ? 'Draft' : PRD_STATUS_LABEL[status];
}

function toFile(f: DemoFile, locked = false): ApiProjectFile {
  return {
    id: f.id,
    fileName: f.fileName,
    sizeBytes: f.sizeBytes,
    mimeType: f.mimeType,
    scanStatus: 'clean',
    downloadable: !locked,
    previewable: !locked,
    uploadedBy: f.uploadedBy,
    createdAt: f.createdAt,
    postedAt: f.createdAt,
  };
}

function allowedActions(p: DemoProject): string[] {
  switch (p.status) {
    case 'awaiting_quote':
      return ['edit', 'cancel', 'chat'];
    case 'awaiting_payment':
      return ['pay', 'cancel', 'chat'];
    case 'in_progress':
    case 'in_review':
      return ['flag', 'chat'];
    case 'delivered':
      return ['approve', 'request_changes', 'flag', 'chat'];
    case 'completed':
      return p.rated ? ['invoice'] : ['rate', 'invoice'];
    default:
      return [];
  }
}

function creditsFor(state: DemoState, p: DemoProject) {
  if (!p.quote) return null;
  const available = state.credits.balanceInrMinor;
  return { availableInrMinor: available, maxApplicableMinor: Math.min(available, Math.floor(p.quote.amountMinor * CREDIT_CAP)), maxApplicableCurrency: 'INR' };
}

export function toClientProject(state: DemoState, p: DemoProject): ApiClientProject {
  const cat = getPrdCategory(p.slug);
  const approved = Boolean(p.approvedAt);
  return {
    id: p.id,
    code: p.code,
    title: p.title,
    status: p.status === 'draft' ? 'DRAFT' : p.status,
    statusLabel: statusLabel(p.status),
    category: { slug: p.slug, name: cat.label, liveProgress: liveProgress(p.slug) },
    brief: {
      description: p.description,
      extraNotes: p.extraNotes,
      answers: p.answers,
      timing: p.deadlineUtc ? 'custom' : 'none',
      customDate: p.deadlineUtc ? p.deadlineUtc.slice(0, 10) : null,
      urgency: p.urgency,
      urgencyLabel: URGENCY_TIERS.find((u) => u.value === p.urgency.toLowerCase())?.label ?? null,
      deadlineUtc: p.deadlineUtc,
      attachments: p.briefFiles.map((f) => toFile(f)),
    },
    quote: p.quote
      ? {
          amountMinor: p.quote.amountMinor,
          currency: 'INR',
          deliveryDurationHours: p.quote.hours,
          deliveryCommitmentUtc: p.paidAt ? iso(new Date(p.paidAt).getTime() + p.quote.hours * HOUR) : null,
          note: p.quote.note,
          expiresAt: p.quote.expiresAt,
          expired: p.status === 'awaiting_payment' && new Date(p.quote.expiresAt).getTime() < Date.now(),
          version: 1,
          credits: p.status === 'awaiting_payment' ? creditsFor(state, p) : null,
        }
      : null,
    payment: p.paidAt
      ? {
          amountPaidMinor: p.amountPaidMinor ?? 0,
          currency: 'INR',
          creditsAppliedInrMinor: p.creditsAppliedInrMinor,
          paidAt: p.paidAt,
          invoice: p.invoiceNumber ? { id: `inv_${p.id}`, number: p.invoiceNumber, downloadable: true } : null,
        }
      : null,
    progress: p.progress ? { ...p.progress, mechanism: liveProgress(p.slug) } : null,
    delivery: p.deliveredAt
      ? {
          deliveredAt: p.deliveredAt,
          note: p.deliveryNote,
          deliverables: p.deliverables.map((f) => toFile(f, !approved)),
          qualityReport: null,
        }
      : null,
    completion: p.approvedAt ? { approvedAt: p.approvedAt, ratingGiven: p.rated } : null,
    cancellation: p.cancelledAt
      ? {
          cancelledAt: p.cancelledAt,
          reason: p.cancelReason ?? undefined,
          refund: p.refund ? { ...p.refund, currency: 'INR' } : null,
        }
      : null,
    experts: p.paidAt ? [{ label: p.expertLabel, ref: `exp_${p.id}` }] : [],
    allowedActions: allowedActions(p),
    revisions: { used: p.revisionsUsed, free: FREE_REVISIONS, remainingFree: Math.max(0, FREE_REVISIONS - p.revisionsUsed) },
    flags: { used: p.flagsUsed, max: MAX_FLAGS },
    hasUnread: p.hasUnread,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function toListItem(p: DemoProject): ApiProjectListItem {
  const cat = getPrdCategory(p.slug);
  return {
    id: p.id,
    code: p.code,
    title: p.title,
    category: { slug: p.slug, name: cat.label },
    status: p.status,
    statusLabel: statusLabel(p.status),
    quote: p.quote ? { amountMinor: p.quote.amountMinor, currency: 'INR' } : null,
    deadlineUtc: p.deadlineUtc,
    updatedAt: p.updatedAt,
    createdAt: p.createdAt,
    hasUnread: p.hasUnread,
    quickAction: p.status === 'awaiting_payment' ? 'pay_now' : p.status === 'delivered' ? 'review' : 'view',
    actionRequired: p.status === 'awaiting_payment' || p.status === 'delivered',
  };
}

const LIST_FILTERS: Record<string, PrdProjectStatus[]> = {
  awaiting_payment: ['awaiting_payment'],
  in_progress: ['awaiting_quote', 'in_progress', 'in_review'],
  ready_for_approval: ['delivered'],
  completed: ['completed'],
  cancelled: ['cancelled'],
};

/* ---------------- Events the demo adds on its own ---------------- */

function notify(state: DemoState, category: ApiNotification['category'], title: string, message: string, p: DemoProject | null) {
  state.notifications.unshift({
    id: nextId(state, 'ntf'),
    category,
    title,
    message,
    projectId: p?.id ?? null,
    projectTitle: p?.title ?? null,
    actionRoute: p ? `/work/${p.id}` : null,
    isRead: false,
    createdAt: iso(),
  });
}

function postMessage(state: DemoState, p: DemoProject, role: 'client' | 'coordinator' | 'system', body: string, live = true): ApiChatMessage {
  const msg = chatMessage(nextId(state, 'msg'), p.id, role, body, iso());
  (state.messages[p.id] ??= []).push(msg);
  if (live) demoBus.emit('message:new', msg);
  return msg;
}

const formatInr = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const QUOTE_BY_CATEGORY: Record<PrdCategorySlug, number> = {
  writing: 450000,
  design: 900000,
  creative: 1200000,
  it: 2500000,
  ai: 3500000,
  marketing: 600000,
  research: 1500000,
  other: 400000,
};

/** Moves demo projects on by time, so a new task gets a quote, then a delivery, without a backend. */
export function advance(state: DemoState, now = Date.now()): boolean {
  let changed = false;
  for (const p of state.projects) {
    const due = (at?: string) => Boolean(at) && new Date(at as string).getTime() <= now;
    if (p.status === 'awaiting_quote' && due(p.auto.quoteAt)) {
      const amountMinor = QUOTE_BY_CATEGORY[p.slug];
      const hours = p.urgency === 'URGENT' ? 24 : p.urgency === 'EXPRESS' ? 48 : 96;
      p.quote = { amountMinor, hours, note: 'Fixed price. Includes up to three free revisions.', expiresAt: iso(now + 7 * 24 * HOUR) };
      p.status = 'awaiting_payment';
      p.updatedAt = iso(now);
      p.hasUnread = true;
      delete p.auto.quoteAt;
      postMessage(state, p, 'coordinator', `Your quote is ready: ${formatInr(amountMinor)}, delivered within ${hours} hours of payment. Pay from the quote card to start.`);
      notify(state, 'payments', 'Your quote is ready', `Pay ${formatInr(amountMinor)} to start "${p.title}".`, p);
      changed = true;
    }
    if (p.status === 'in_progress' && due(p.auto.reviewAt)) {
      p.status = 'in_review';
      p.progress = { percent: 90, label: 'Final checks before delivery', updatedAt: iso(now) };
      p.updatedAt = iso(now);
      delete p.auto.reviewAt;
      postMessage(state, p, 'system', 'Work is done and in final checks.');
      notify(state, 'work', 'Final checks started', `"${p.title}" is in final checks.`, p);
      changed = true;
    }
    if (p.status === 'in_review' && due(p.auto.deliverAt)) {
      p.status = 'delivered';
      p.deliveredAt = iso(now);
      p.progress = { percent: 100, label: 'Delivered', updatedAt: iso(now) };
      p.deliveryNote = 'Your files are ready. Approve the delivery to unlock them, or ask for changes.';
      if (!p.deliverables.length || p.revisionsUsed > 0) {
        p.deliverables.push({
          id: nextId(state, 'fil'),
          fileName: `${p.title.slice(0, 40)}${p.revisionsUsed ? ` (revision ${p.revisionsUsed})` : ''}.pdf`,
          sizeBytes: 1_250_000,
          mimeType: 'application/pdf',
          uploadedBy: 'coordinator',
          createdAt: iso(now),
        });
      }
      p.updatedAt = iso(now);
      p.hasUnread = true;
      delete p.auto.deliverAt;
      postMessage(state, p, 'coordinator', 'Your delivery is ready. Please review it and approve, or ask for changes.');
      notify(state, 'approvals', 'Delivery ready for your approval', `"${p.title}" is ready. Review and approve to unlock the files.`, p);
      changed = true;
    }
  }
  return changed;
}

function startWork(p: DemoProject, now = Date.now()) {
  p.status = 'in_progress';
  p.progress = { percent: 10, label: 'Expert assigned and started', updatedAt: iso(now) };
  p.auto.reviewAt = iso(now + DEMO_TIMINGS.reviewMs);
  p.auto.deliverAt = iso(now + DEMO_TIMINGS.deliverMs);
  p.updatedAt = iso(now);
}

const CANNED_REPLIES = [
  'Thanks, noted. I will pass this on and update you here.',
  'Got it. I will check and get back to you shortly.',
  'Thanks for the details. That works, I have updated the brief.',
];

function scheduleReply(projectId: string) {
  if (typeof setTimeout === 'undefined') return;
  setTimeout(() => {
    const state = loadState();
    const p = findProject(state, projectId);
    if (!p || p.status === 'cancelled') return;
    const count = state.messages[p.id]?.filter((m) => m.sender.role === 'coordinator').length ?? 0;
    postMessage(state, p, 'coordinator', CANNED_REPLIES[count % CANNED_REPLIES.length]);
    saveState(state);
  }, DEMO_TIMINGS.replyMs);
}

/* ---------------- Create flow helpers ---------------- */

function nextCode(state: DemoState): string {
  const max = state.projects.reduce((m, p) => Math.max(m, Number(p.code.replace(/\D/g, '')) || 0), 1000);
  return `AXP-${max + 1}`;
}

function timingDeadlineUtc(timing?: PrdTimingOption | null, customDate?: string | null): string | null {
  const now = Date.now();
  if (timing === '24h') return iso(now + 24 * HOUR);
  if (timing === '2_3_days') return iso(now + 3 * 24 * HOUR);
  if (timing === '1_week') return iso(now + 7 * 24 * HOUR);
  if (timing === 'custom' && str(customDate)) {
    const d = str(customDate);
    return iso(new Date(d.length === 10 ? `${d}T18:00:00` : d).getTime());
  }
  return null;
}

function toDemoAnswers(slug: PrdCategorySlug, raw: Record<string, unknown> | undefined | null): DemoProject['answers'] {
  if (!raw || typeof raw !== 'object') return [];
  const cat = getPrdCategory(slug);
  return Object.entries(raw).map(([key, value]) => ({
    key,
    label: cat.questions.find((q) => q.key === key)?.label ?? key,
    value,
  }));
}

function createProject(state: DemoState, payload: Partial<ApiCreateProjectBody>, filesOverride?: DemoFile[]): DemoProject {
  const now = Date.now();
  const slug = resolvePrdCategorySlug(str(payload.category)) ?? 'other';
  const cat = getPrdCategory(slug);
  const description = str(payload.description);
  const firstSentence = description.split(/[\n.!?]/)[0]?.trim() ?? '';
  const title = firstSentence.length >= 4 ? firstSentence.slice(0, 80) : `${cat.label} task`;
  const urgencyRaw = str(payload.urgency).toUpperCase();
  const urgency: DemoProject['urgency'] =
    urgencyRaw === 'URGENT' || urgencyRaw === 'EXPRESS' ? urgencyRaw : 'STANDARD';
  const fileIds = Array.isArray(payload.fileIds) ? payload.fileIds : [];
  const briefFiles: DemoFile[] =
    filesOverride ??
    fileIds.map((id) => {
      const meta = state.uploads?.[id] ?? { fileName: 'attachment', fileType: 'application/octet-stream', fileSize: 0 };
      return {
        id,
        fileName: meta.fileName,
        sizeBytes: meta.fileSize,
        mimeType: meta.fileType,
        uploadedBy: 'you' as const,
        createdAt: iso(now),
      };
    });
  const id = nextId(state, 'prj');
  const project: DemoProject = {
    id,
    code: nextCode(state),
    title,
    slug,
    status: 'awaiting_quote',
    description,
    answers: toDemoAnswers(slug, payload.answers),
    extraNotes: str(payload.extraNotes) || null,
    urgency,
    deadlineUtc: timingDeadlineUtc(payload.timing, payload.customDate),
    deadlineText: payload.timing && payload.timing !== 'none' ? payload.timing : null,
    briefFiles,
    quote: null,
    paidAt: null,
    amountPaidMinor: null,
    creditsAppliedInrMinor: 0,
    invoiceNumber: null,
    progress: null,
    snapshots: [],
    deliveredAt: null,
    deliveryNote: null,
    deliverables: [],
    approvedAt: null,
    rated: false,
    cancelledAt: null,
    cancelReason: null,
    refund: null,
    revisionsUsed: 0,
    flagsUsed: 0,
    hasUnread: false,
    expertLabel: cat.expertLabel,
    pendingOrder: null,
    auto: { quoteAt: iso(now + DEMO_TIMINGS.quoteMs) },
    createdAt: iso(now),
    updatedAt: iso(now),
  };
  state.projects.unshift(project);
  submitted(state, project, false);
  return project;
}

function submitted(state: DemoState, p: DemoProject, quick: boolean) {
  p.auto.quoteAt = iso(Date.now() + DEMO_TIMINGS.quoteMs);
  postMessage(state, p, 'system', 'Task submitted. Your Coordinator is preparing a quote.', false);
  postMessage(
    state,
    p,
    'coordinator',
    quick
      ? 'Thanks! I am reading your request now and will send a fixed quote shortly.'
      : 'Thanks for the brief. I am reviewing it now and will send a fixed quote in a few moments.',
    false,
  );
  notify(state, 'work', 'Task received', `We received "${p.title}". Your quote is on its way.`, p);
}

function uploadFromForm(state: DemoState, body: unknown, field = 'file') {
  const entry = body instanceof FormData ? body.get(field) : null;
  const f = entry && typeof entry === 'object' ? (entry as File) : null;
  const id = nextId(state, 'upl');
  const meta = { fileName: f?.name || 'file', fileType: f?.type || 'application/octet-stream', fileSize: f?.size ?? 0 };
  (state.uploads ??= {})[id] = meta;
  return { id, ...meta };
}

/* ---------------- Router ---------------- */

type Ctx = { req: DemoRequest; state: DemoState; params: string[]; user: ApiUser | null };
type Handler = (ctx: Ctx) => DemoResponse;

interface Route {
  method: string;
  pattern: RegExp;
  auth: boolean;
  handler: Handler;
}

const routes: Route[] = [];
const route = (method: string, path: string, handler: Handler, auth = true) => {
  const pattern = new RegExp(`^${path.replace(/:[a-zA-Z]+/g, '([^/]+)')}$`);
  routes.push({ method, pattern, auth, handler });
};

const withProject = (fn: (ctx: Ctx, p: DemoProject) => DemoResponse): Handler => (ctx) => {
  const p = findProject(ctx.state, ctx.params[0]);
  return p ? fn(ctx, p) : notFound();
};

/* ----- Auth ----- */

route('POST', '/auth/request-code', ({ req }) => {
  const email = str(obj(req.body).email);
  if (!isEmail(email)) return fail(400, 'email must be an email');
  return ok({ message: 'Verification code sent', expiresIn: 600 });
}, false);

route('POST', '/auth/verify-code', ({ req, state }) => {
  const b = obj(req.body);
  const email = str(b.email).toLowerCase();
  if (!/^\d{6}$/.test(str(b.code))) return fail(400, 'Invalid or expired code');
  const user = findUserByEmail(state, email);
  if (!user) return ok({ verified: true, userExists: false, email, message: 'Email verified. Please complete your profile.' });
  return ok({ verified: true, userExists: true, user, ...tokensFor(user) });
}, false);

route('POST', '/auth/login', ({ req, state }) => {
  const b = obj(req.body);
  // Demo: any email and any password sign in. Unknown emails use the sample client account.
  if (!str(b.email) || !str(b.password)) return fail(401, 'Invalid email or password');
  const user = findUserByEmail(state, str(b.email)) ?? findUserByEmail(state, DEMO_EMAIL);
  if (!user) return fail(401, 'Invalid email or password');
  return ok({ message: 'Signed in', user, ...tokensFor(user) });
}, false);

route('POST', '/auth/2fa/validate', ({ req, state }) => {
  const user = findUserByEmail(state, str(obj(req.body).email));
  if (!user) return fail(401, 'Invalid code');
  return ok({ user, ...tokensFor(user) });
}, false);

route('POST', '/auth/refresh', ({ req, state }) => {
  const token = str(obj(req.body).refreshToken);
  const match = /^demo-refresh\.(.+)$/.exec(token);
  const user = match ? state.users.find((u) => u.id === match[1]) : null;
  if (!user) return fail(401, 'Invalid refresh token');
  return ok(tokensFor(user));
}, false);

route('POST', '/auth/forgot-password', () => ok({ message: 'If an account exists, a reset link has been sent.' }), false);
route('POST', '/auth/reset-password', () => ok({ message: 'Password updated. You can sign in now.' }), false);
route('POST', '/auth/logout', () => ok({ message: 'Signed out' }), false);
route('POST', '/auth/logout-all', () => ok({ message: 'Signed out everywhere' }));

route('POST', '/auth/check-identity', ({ req, state }) => {
  const b = obj(req.body);
  const email = str(b.email).toLowerCase();
  const phone = str(b.phoneE164);
  const user = state.users.find((u) => (email && u.email.toLowerCase() === email) || (phone && u.phoneE164 === phone));
  if (!user) return ok({ available: true, message: 'Available' });
  return ok({ available: false, registeredRole: user.role, reason: 'same_surface', message: 'Already registered' });
}, false);

route('POST', '/auth/register', ({ req, state }) => {
  const b = obj(req.body);
  const email = str(b.email).toLowerCase();
  if (!isEmail(email)) return fail(400, 'email must be an email');
  if (findUserByEmail(state, email)) return fail(409, 'An account with this email already exists');
  const fullName = str(b.fullName) || email.split('@')[0];
  const [firstName, ...rest] = fullName.split(' ');
  const segment = str(b.segment);
  const user: ApiUser = {
    id: nextId(state, 'usr'),
    email,
    role: 'CLIENT',
    fullName,
    firstName,
    lastName: rest.join(' ') || null,
    phoneE164: str(b.phoneE164) || null,
    whatsappE164: b.notOnWhatsapp ? null : str(b.phoneE164) || null,
    dateOfBirth: str(b.dateOfBirth) || null,
    segment: segment || 'INDIVIDUAL',
    businessName: str(b.businessName) || null,
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    status: 'ACTIVE',
    createdAt: iso(),
  };
  state.users.push(user);
  return ok({ message: 'Account created', user, ...tokensFor(user) }, 201);
}, false);

route('GET', '/auth/me', ({ user }) => ok(user));

/* ----- Account ----- */

route('GET', '/users/me', ({ user }) => ok(user));

route('PUT', '/users/me/personal-info', ({ req, user }) => {
  const b = obj(req.body);
  const u = user as ApiUser;
  if (str(b.firstName) || str(b.lastName)) {
    u.firstName = str(b.firstName) || u.firstName;
    u.lastName = str(b.lastName) || u.lastName;
    u.fullName = [u.firstName, u.lastName].filter(Boolean).join(' ');
  }
  if (str(b.fullName)) u.fullName = str(b.fullName);
  if (str(b.phoneE164)) u.phoneE164 = u.whatsappE164 = str(b.phoneE164);
  if (str(b.segment)) u.segment = str(b.segment).toUpperCase();
  if ('businessName' in b) u.businessName = str(b.businessName) || null;
  if (str(b.timezone)) u.timezone = str(b.timezone);
  return ok({ message: 'Profile updated', user: u });
});

route('GET', '/users/me/company', ({ state }) => ok(state.company));
route('PUT', '/users/me/company', ({ req, state }) => {
  const b = obj(req.body);
  for (const k of ['companyName', 'gstNumber', 'registeredAddress', 'city', 'country', 'website'] as const) {
    if (typeof b[k] === 'string') state.company[k] = b[k] as string;
  }
  return ok({ message: 'Company details saved' });
});

route('GET', '/users/me/sessions', ({ state }) =>
  ok(state.sessions.map((s, i) => ({ ...s, isCurrent: i === 0, expiresAt: iso(Date.now() + 7 * 24 * HOUR) }))),
);
route('DELETE', '/users/me/sessions/:id', ({ state, params }) => {
  state.sessions = state.sessions.filter((s) => s.id !== params[0]);
  return ok({ message: 'Session signed out' });
});

route('GET', '/users/me/notification-preferences', ({ state }) => ok(state.preferences));
route('PUT', '/users/me/notification-preferences', ({ req, state }) => {
  const b = obj(req.body);
  for (const [k, v] of Object.entries(b)) {
    if (k in state.preferences && typeof v === 'boolean') (state.preferences as unknown as Record<string, boolean>)[k] = v;
  }
  return ok({ message: 'Preferences saved', preferences: state.preferences });
});

route('GET', '/users/me/login-history', () => {
  const now = Date.now();
  return ok([
    { id: 'lh_1', at: iso(now - 60_000), ip: '127.0.0.1', userAgent: 'This browser', method: 'otp', success: true },
    { id: 'lh_2', at: iso(now - 20 * HOUR), ip: '49.36.12.8', userAgent: 'Chrome on Android', method: 'otp', success: true },
    { id: 'lh_3', at: iso(now - 70 * HOUR), ip: '49.36.12.8', userAgent: 'Chrome on Android', method: 'password', success: false },
  ]);
});

route('POST', '/users/me/delete', ({ state }) => {
  const active = state.projects.some((p) => ['awaiting_payment', 'in_progress', 'in_review', 'delivered'].includes(p.status));
  if (active) {
    return fail(422, 'Finish or cancel your active projects before deleting your account.', { code: 'ACTIVE_PROJECTS' });
  }
  return ok({ scheduledHardDeleteAt: iso(Date.now() + 30 * 24 * HOUR) }, 202);
});

route('GET', '/credits', ({ state }) =>
  ok({ ...state.credits, displayBalance: { amountMinor: state.credits.balanceInrMinor, currency: 'INR' } }),
);

/* ----- Notifications ----- */

route('GET', '/notifications', ({ req, state }) => {
  const category = req.query.get('category');
  const page = Math.max(1, Number(req.query.get('page')) || 1);
  const limit = Math.max(1, Number(req.query.get('limit')) || 50);
  const list = category ? state.notifications.filter((n) => n.category === category) : state.notifications;
  return ok({
    notifications: list.slice((page - 1) * limit, page * limit),
    unreadCount: state.notifications.filter((n) => !n.isRead).length,
    total: list.length,
    page,
    limit,
  });
});
route('PATCH', '/notifications/read-all', ({ state }) => {
  state.notifications.forEach((n) => (n.isRead = true));
  return ok({ message: 'All read' });
});
route('PATCH', '/notifications/:id/read', ({ state, params }) => {
  const n = state.notifications.find((x) => x.id === params[0]);
  if (!n) return fail(404, 'Notification not found');
  n.isRead = true;
  return ok({ message: 'Read' });
});

/* ----- Support ----- */

route('GET', '/tickets', ({ state }) => ok([...state.tickets].sort((a, b) => b.createdAt.localeCompare(a.createdAt))));
route('POST', '/tickets', ({ req, state }) => {
  const b = obj(req.body);
  if (str(b.subject).length < 5) return fail(400, 'subject must be longer than or equal to 5 characters');
  if (str(b.description).length < 10) return fail(400, 'description must be longer than or equal to 10 characters');
  const ticket: ApiTicket = {
    id: nextId(state, 'tkt'),
    subject: str(b.subject),
    issueType: str(b.issueType) || 'Other',
    description: str(b.description),
    status: 'Open',
    projectId: str(b.projectId) || null,
    projectTitle: str(b.projectTitle) || null,
    createdAt: iso(),
    updatedAt: iso(),
  };
  state.tickets.unshift(ticket);
  return ok({ message: 'Ticket created', ticket }, 201);
});
route('GET', '/tickets/:id', ({ state, params }) => {
  const t = state.tickets.find((x) => x.id === params[0]);
  return t ? ok(t) : fail(404, 'Ticket not found');
});
route('POST', '/public/contact', ({ state }) => {
  state.seq += 1;
  return ok({ reference: `SUP-${String(100000 + state.seq).padStart(6, '0')}`, message: 'Thanks, we will reply by email.' }, 201);
}, false);

/* ----- Guest drafts (/task-drafts) ----- */

route('GET', '/task-drafts/current', ({ state }) => ok({ draft: state.taskDraft ?? null }), false);

route('POST', '/task-drafts', ({ req, state }) => {
  const b = obj(req.body);
  const now = iso();
  state.taskDraft = {
    id: nextId(state, 'drf'),
    category: str(b.category) || null,
    description: str(b.description) || null,
    answers: {},
    extraNotes: null,
    timing: 'none',
    customDate: null,
    urgency: 'standard',
    files: [],
    agreement: null,
    updatedAt: now,
  };
  return ok({ draft: state.taskDraft }, 201);
}, false);

route('PATCH', '/task-drafts/current', ({ req, state }) => {
  if (!state.taskDraft) return fail(404, 'Draft not found');
  const b = obj(req.body);
  const d = state.taskDraft;
  if ('category' in b) d.category = str(b.category) || null;
  if ('description' in b) d.description = typeof b.description === 'string' ? b.description : null;
  if ('answers' in b && b.answers && typeof b.answers === 'object') d.answers = b.answers as Record<string, unknown>;
  if ('extraNotes' in b) d.extraNotes = typeof b.extraNotes === 'string' ? b.extraNotes : null;
  if ('timing' in b && typeof b.timing === 'string') d.timing = b.timing as PrdTimingOption;
  if ('customDate' in b) d.customDate = typeof b.customDate === 'string' ? b.customDate : null;
  if ('urgency' in b && typeof b.urgency === 'string') d.urgency = b.urgency as ApiTaskDraft['urgency'];
  if ('timeZone' in b) d.timeZone = str(b.timeZone) || null;
  if ('agreement' in b && b.agreement && typeof b.agreement === 'object') d.agreement = b.agreement as ApiTaskDraft['agreement'];
  d.updatedAt = iso();
  return ok({ draft: d });
}, false);

route('POST', '/task-drafts/current/files', ({ req, state }) => {
  if (!state.taskDraft) return fail(404, 'Draft not found');
  const up = uploadFromForm(state, req.body);
  const file: ApiTaskDraftFile = { id: up.id, fileName: up.fileName, mimeType: up.fileType, sizeBytes: up.fileSize, createdAt: iso() };
  (state.taskDraft.files ??= []).push(file);
  return ok(file, 201);
}, false);

route('POST', '/task-drafts/current/files/:fileId/link', ({ state, params }) => {
  const exists = state.taskDraft?.files?.some((f) => f.id === params[0]);
  if (!exists) return fail(404, 'Draft file not found');
  return fail(422, 'Draft files are samples in demo mode and cannot be opened.');
}, false);

route('DELETE', '/task-drafts/current/files/:fileId', ({ state, params }) => {
  if (!state.taskDraft) return fail(404, 'Draft not found');
  state.taskDraft.files = (state.taskDraft.files ?? []).filter((f) => f.id !== params[0]);
  return ok({ deleted: true });
}, false);

route('DELETE', '/task-drafts/current', ({ state }) => {
  state.taskDraft = null;
  return ok({ deleted: true });
}, false);

route('POST', '/task-drafts/current/submit', ({ req, state }) => {
  if (!state.taskDraft) return fail(404, 'Draft not found');
  const idem = req.headers['idempotency-key'];
  if (idem && state.idempotency?.[idem]) {
    const existing = findProject(state, state.idempotency[idem]);
    if (existing) return ok(toClientProject(state, existing), 201);
  }
  const d = state.taskDraft;
  const now = Date.now();
  const files: DemoFile[] = (d.files ?? []).map((f) => ({
    id: nextId(state, 'fil'),
    fileName: f.fileName,
    sizeBytes: f.sizeBytes ?? 0,
    mimeType: f.mimeType ?? 'application/octet-stream',
    uploadedBy: 'you',
    createdAt: f.createdAt ?? iso(now),
  }));
  const project = createProject(state, {
    category: d.category ?? 'other',
    description: d.description ?? '',
    answers: (d.answers ?? {}) as Record<string, unknown>,
    extraNotes: d.extraNotes ?? undefined,
    timing: (d.timing ?? 'none') as PrdTimingOption,
    customDate: d.customDate ?? undefined,
    urgency: (d.urgency ?? 'standard') as ApiCreateProjectBody['urgency'],
  }, files);
  if (idem) (state.idempotency ??= {})[idem] = project.id;
  state.taskDraft = null;
  return ok(toClientProject(state, project), 201);
});

/* ----- Projects ----- */

route('POST', '/projects/files', ({ req, state }) => {
  const up = uploadFromForm(state, req.body);
  return ok({ id: up.id, fileName: up.fileName, mimeType: up.fileType, sizeBytes: up.fileSize, createdAt: iso() }, 201);
});

route('POST', '/projects', ({ req, state }) => {
  const b = obj(req.body) as Partial<ApiCreateProjectBody>;
  const slug = resolvePrdCategorySlug(str(b.category)) ?? 'other';
  const minLen = slug === 'other' ? 50 : 30;
  if (str(b.description).length < minLen) {
    return fail(400, 'Please fix the highlighted fields.', {
      errors: [{ field: 'description', reason: `Please write at least ${minLen} characters.` }],
    });
  }
  const idem = req.headers['idempotency-key'];
  if (idem && state.idempotency?.[idem]) {
    const existing = findProject(state, state.idempotency[idem]);
    if (existing) return ok(toClientProject(state, existing), 201);
  }
  const project = createProject(state, b);
  if (idem) (state.idempotency ??= {})[idem] = project.id;
  return ok(toClientProject(state, project), 201);
});

route('GET', '/projects', ({ req, state }) => {
  const filter = req.query.get('filter') ?? 'all';
  const q = (req.query.get('q') ?? '').toLowerCase();
  const page = Math.max(1, Number(req.query.get('page')) || 1);
  const pageSize = Math.max(1, Math.min(50, Number(req.query.get('pageSize')) || 10));
  const visible = state.projects.filter((p) => p.status !== 'draft') as (DemoProject & { status: PrdProjectStatus })[];
  const matches = visible
    .filter((p) => !LIST_FILTERS[filter] || LIST_FILTERS[filter].includes(p.status))
    .filter((p) => !q || p.title.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return ok({
    attention: {
      quotesAwaitingPayment: visible.filter((p) => p.status === 'awaiting_payment').length,
      deliveriesAwaitingApproval: visible.filter((p) => p.status === 'delivered').length,
    },
    items: matches.slice((page - 1) * pageSize, page * pageSize).map(toListItem),
    page,
    pageSize,
    total: matches.length,
  });
});

route('GET', '/projects/:id', withProject(({ state }, p) => ok(toClientProject(state, p))));

route('PATCH', '/projects/:id', withProject(({ req, state }, p) => {
  if (p.status !== 'awaiting_quote') {
    return fail(409, 'This task can no longer be edited.', { code: 'PROJECT_LOCKED' });
  }
  const b = obj(req.body) as ApiUpdateProjectBody;
  if ('category' in b && b.category) {
    const nextSlug = resolvePrdCategorySlug(str(b.category));
    if (nextSlug) {
      p.slug = nextSlug;
      p.expertLabel = getPrdCategory(nextSlug).expertLabel;
    }
  }
  if ('description' in b && typeof b.description === 'string') {
    p.description = b.description.trim();
  }
  if ('answers' in b && b.answers && typeof b.answers === 'object') {
    p.answers = toDemoAnswers(p.slug, b.answers);
  }
  if ('extraNotes' in b) {
    p.extraNotes = str(b.extraNotes) || null;
  }
  if ('timing' in b && b.timing) {
    p.deadlineUtc = timingDeadlineUtc(b.timing, b.customDate);
    p.deadlineText = b.timing !== 'none' ? b.timing : null;
  } else if ('customDate' in b) {
    p.deadlineUtc = timingDeadlineUtc('custom', b.customDate);
  }
  if ('urgency' in b && b.urgency) {
    const u = str(b.urgency).toUpperCase();
    if (u === 'STANDARD' || u === 'EXPRESS' || u === 'URGENT') p.urgency = u;
  }
  if ('fileIds' in b && Array.isArray(b.fileIds)) {
    const byId = new Map(p.briefFiles.map((f) => [f.id, f]));
    p.briefFiles = b.fileIds.map((id) => {
      const prev = byId.get(id);
      if (prev) return prev;
      const meta = state.uploads?.[id] ?? { fileName: 'attachment', fileType: 'application/octet-stream', fileSize: 0 };
      return { id, fileName: meta.fileName, sizeBytes: meta.fileSize, mimeType: meta.fileType, uploadedBy: 'you' as const, createdAt: iso() };
    });
  }
  p.updatedAt = iso();
  return ok(toClientProject(state, p));
}));

route('POST', '/projects/:id/cancel', withProject(({ req, state }, p) => {
  if (p.status !== 'awaiting_quote' && p.status !== 'awaiting_payment') {
    return fail(409, 'This project can no longer be cancelled here. Please contact support.', { code: 'NOT_CANCELLABLE' });
  }
  const reason = str(obj(req.body).reason).slice(0, 500);
  p.status = 'cancelled';
  p.cancelledAt = iso();
  p.cancelReason = reason || 'Cancelled by you before payment';
  p.updatedAt = iso();
  p.auto = {};
  postMessage(state, p, 'system', 'This project was cancelled before payment. Nothing was charged.');
  return ok({ id: p.id, status: 'cancelled', statusLabel: PRD_STATUS_LABEL.cancelled, cancelledAt: p.cancelledAt });
}));

route('POST', '/projects/:id/payment-intent', withProject(({ req, state, user }, p) => {
  if (p.paidAt) return fail(409, 'This quote is already paid', { code: 'ALREADY_PAID' });
  if (p.status !== 'awaiting_payment' || !p.quote) return fail(409, 'This project is not waiting for payment');
  if (new Date(p.quote.expiresAt).getTime() < Date.now()) return fail(422, 'This quote has expired. Ask your Coordinator for a new one.', { code: 'QUOTE_EXPIRED' });
  const b = obj(req.body);
  const max = creditsFor(state, p)?.maxApplicableMinor ?? 0;
  const creditsMinor = b.applyCredits ? Math.min(max, typeof b.creditsInrMinor === 'number' ? b.creditsInrMinor : max) : 0;
  const payable = p.quote.amountMinor - creditsMinor;
  const orderId = nextId(state, 'order_demo');
  p.pendingOrder = { orderId, creditsMinor };
  return ok({
    razorpay: {
      keyId: 'rzp_test_demo',
      orderId,
      amountMinor: payable,
      currency: 'INR',
      name: 'AssignX',
      description: `${p.code} - ${p.title}`,
      prefill: { email: user?.email, contact: user?.phoneE164 ?? undefined },
    },
    breakdown: { quoteMinor: p.quote.amountMinor, creditsAppliedMinor: creditsMinor, creditsAppliedInrMinor: creditsMinor, payableMinor: payable, currency: 'INR' },
    expiresAt: iso(Date.now() + HOUR),
  }, 201);
}));

route('POST', '/projects/:id/payment-intent/:orderId/client-confirmation', withProject(({ state, params }, p) => {
  if (!p.pendingOrder || p.pendingOrder.orderId !== params[1] || !p.quote) {
    return p.paidAt ? ok({ message: 'Already confirmed' }) : fail(404, 'Order not found');
  }
  const credits = p.pendingOrder.creditsMinor;
  const now = Date.now();
  p.paidAt = iso(now);
  p.amountPaidMinor = p.quote.amountMinor - credits;
  p.creditsAppliedInrMinor = credits;
  p.pendingOrder = null;
  state.seq += 1;
  p.invoiceNumber = `INV-2026-${String(200 + state.seq).padStart(5, '0')}`;
  if (credits > 0) {
    state.credits.balanceInrMinor -= credits;
    state.credits.redeemed.unshift({ id: nextId(state, 'crd'), amountInrMinor: credits, projectCode: p.code, createdAt: iso(now) });
  }
  startWork(p, now);
  postMessage(state, p, 'system', 'Payment received. Work has started.');
  postMessage(state, p, 'coordinator', 'Thanks for the payment! Your expert has started. I will post progress updates here.');
  notify(state, 'payments', 'Payment received', `${formatInr(p.amountPaidMinor)} received for "${p.title}". Work has started.`, p);
  return ok({ message: 'Payment reported' });
}));

route('GET', '/projects/:id/payment-status', withProject(({ req }, p) => {
  if (p.paidAt) return ok({ status: 'paid', projectStatus: p.status });
  if (p.pendingOrder && p.pendingOrder.orderId === req.query.get('orderId')) return ok({ status: 'confirming', projectStatus: p.status });
  return ok({ status: 'failed', projectStatus: p.status });
}));

route('GET', '/projects/:id/invoice', withProject((_ctx, p) => {
  if (!p.invoiceNumber) return fail(404, 'Invoice not ready');
  return fail(422, `Invoice ${p.invoiceNumber} is a sample in demo mode and cannot be downloaded.`);
}));

route('POST', '/projects/:id/approve', withProject(({ state }, p) => {
  if (p.status !== 'delivered') return fail(409, 'There is no delivery waiting for approval');
  p.status = 'completed';
  p.approvedAt = iso();
  p.progress = { percent: 100, label: 'Completed', updatedAt: iso() };
  p.updatedAt = iso();
  postMessage(state, p, 'system', 'You approved the delivery. This project is complete.');
  return ok({
    id: p.id,
    status: 'completed',
    statusLabel: PRD_STATUS_LABEL.completed,
    approvedAt: p.approvedAt,
    redirect: `/work/${p.id}`,
    ratingPrompt: { coordinator: true, experts: [{ label: p.expertLabel, ref: `exp_${p.id}` }] },
  });
}));

route('POST', '/projects/:id/revision-attachments', ({ req, state }) => ok({ id: uploadFromForm(state, req.body).id }, 201));

route('POST', '/projects/:id/revision', withProject(({ req, state }, p) => {
  if (p.status !== 'delivered') return fail(409, 'Changes can be asked for once the work is delivered');
  if (p.revisionsUsed >= FREE_REVISIONS) {
    return fail(422, 'You have used your three free revisions. Further changes are quoted separately.', { code: 'REVISIONS_EXHAUSTED' });
  }
  if (str(obj(req.body).details).length < 10) return fail(400, 'details must be longer than or equal to 10 characters');
  p.revisionsUsed += 1;
  p.status = 'in_progress';
  p.deliveredAt = null;
  const now = Date.now();
  p.progress = { percent: 60, label: `Working on revision ${p.revisionsUsed}`, updatedAt: iso(now) };
  p.auto.reviewAt = iso(now + DEMO_TIMINGS.reviewMs / 2);
  p.auto.deliverAt = iso(now + DEMO_TIMINGS.deliverMs / 2);
  p.updatedAt = iso(now);
  postMessage(state, p, 'system', `Revision ${p.revisionsUsed} of ${FREE_REVISIONS} requested.`);
  postMessage(state, p, 'coordinator', 'Thanks for the feedback. I have shared it with your expert and will update you here.');
  return ok({ status: 'in_progress', revisions: { used: p.revisionsUsed, free: FREE_REVISIONS, remainingFree: FREE_REVISIONS - p.revisionsUsed } });
}));

route('POST', '/projects/:id/change-requests', withProject(({ state }, p) => {
  postMessage(state, p, 'system', 'Change request sent. Your Coordinator will send a quote for it.');
  return ok({ changeRequestId: nextId(state, 'chg'), status: 'awaiting_quote', message: 'Your Coordinator will send a separate quote for this change.' }, 201);
}));

route('POST', '/projects/:id/flag', withProject(({ req, state }, p) => {
  if (p.flagsUsed >= MAX_FLAGS) {
    return fail(422, 'You have raised the most flags allowed. Please contact support.', { code: 'FLAGS_EXHAUSTED', supportRoute: '/support' });
  }
  p.flagsUsed += 1;
  const detail = str(obj(req.body).detail);
  postMessage(state, p, 'system', `You raised a concern (${p.flagsUsed} of ${MAX_FLAGS}). Your Coordinator will reply soon.`);
  scheduleReply(p.id);
  return ok({
    flagNumber: p.flagsUsed,
    flags: { used: p.flagsUsed, max: MAX_FLAGS },
    message: detail ? 'Thanks for telling us. Your Coordinator will look into it.' : 'Thanks for telling us.',
    supportRoute: null,
  }, 201);
}));

route('POST', '/projects/:id/rate', withProject((_ctx, p) => {
  if (p.status !== 'completed') return fail(409, 'You can rate a project once it is complete');
  p.rated = true;
  return ok({ message: 'Thanks for rating' }, 201);
}));

route('GET', '/projects/:id/files', withProject((_ctx, p) => {
  const approved = Boolean(p.approvedAt);
  return ok({
    brief: p.briefFiles.map((f) => toFile(f)),
    snapshots: p.snapshots.map((f) => toFile(f)),
    deliverables: p.deliveredAt || approved ? p.deliverables.map((f) => toFile(f, !approved)) : [],
    qualityReports: [],
  });
}));

route('GET', '/projects/:id/files/:fileId', withProject(({ params }, p) => {
  const locked = p.deliverables.some((f) => f.id === params[1]) && !p.approvedAt;
  if (locked) return fail(403, 'Approve the delivery to unlock this file', { code: 'AWAITING_APPROVAL' });
  return fail(422, 'Files are samples in demo mode and cannot be opened.');
}));

route('GET', '/projects/:id/viewer', withProject((_ctx, p) => {
  if (p.slug !== 'writing' && p.slug !== 'research') return fail(404, 'No live document for this project');
  return ok({
    html: `<h2>${p.title}</h2><p><strong>Draft in progress.</strong> This is sample text shown in demo mode.</p><h3>1. Introduction</h3><p>India added record rooftop solar capacity in recent years, helped by state and central subsidy schemes.</p><h3>2. State schemes compared</h3><p>Writing in progress...</p>`,
    fetchedAt: iso(),
    stale: false,
  });
}));

/* ----- Chat ----- */

route('GET', '/projects/:id/chat', withProject((_ctx, p) => {
  const readOnly = p.status === 'cancelled' || p.status === 'completed';
  return ok({
    projectId: p.id,
    projectCode: p.code,
    title: p.title,
    status: p.status === 'draft' ? 'DRAFT' : p.status.toUpperCase(),
    readOnly,
    participants: [
      { role: 'client', label: null, isYou: true },
      { role: 'coordinator', label: 'Coordinator', isYou: false },
    ],
    channels: { client: { canRead: true, canSend: !readOnly } },
  });
}));

route('GET', '/projects/:id/messages', withProject(({ req, state }, p) => {
  const all = state.messages[p.id] ?? [];
  const limit = Math.max(1, Number(req.query.get('limit')) || 50);
  const before = req.query.get('before');
  const end = before ? Math.max(0, all.findIndex((m) => m.id === before)) : all.length;
  const start = Math.max(0, end - limit);
  p.hasUnread = false;
  const readOnly = p.status === 'cancelled' || p.status === 'completed';
  return ok({
    channel: 'client',
    messages: all.slice(start, end),
    hasMore: start > 0,
    nextCursor: start > 0 ? all[start].id : null,
    readOnly,
    canSend: !readOnly,
  });
}));

route('POST', '/projects/:id/messages', withProject(({ req, state }, p) => {
  if (p.status === 'cancelled' || p.status === 'completed') return fail(403, 'This chat is closed');
  const b = obj(req.body);
  const body = str(b.body);
  const clientMessageId = str(b.clientMessageId);
  if (!body) return fail(400, 'body should not be empty');
  const list = (state.messages[p.id] ??= []);
  const existing = clientMessageId ? list.find((m) => m.clientMessageId === clientMessageId) : undefined;
  if (existing) return ok(existing);
  const ids = Array.isArray(b.attachmentIds) ? b.attachmentIds.filter((x): x is string => typeof x === 'string') : [];
  // Like the real screening, phone numbers and email addresses are held back.
  const hasContact = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(body) || /(?:\+?\d[\s-]?){10,}/.test(body);
  const msg: ApiChatMessage = {
    ...chatMessage(nextId(state, 'msg'), p.id, 'client', body, iso()),
    clientMessageId: clientMessageId || undefined,
    status: hasContact ? 'held' : 'sent',
    ...(hasContact ? { heldReason: 'contact_details' as const } : {}),
    attachments: ids.map((id) => {
      const meta = state.uploads?.[id] ?? { fileName: 'file', fileType: 'application/octet-stream', fileSize: 0 };
      return { id, ...meta, downloadPath: `/projects/${p.id}/chat/attachments/${id}` };
    }),
  };
  list.push(msg);
  p.updatedAt = iso();
  if (!hasContact) scheduleReply(p.id);
  return ok(msg, 201);
}));

route('POST', '/projects/:id/chat/attachments', ({ req, state }) => {
  const up = uploadFromForm(state, req.body);
  return ok({ id: up.id, fileName: up.fileName, fileType: up.fileType, fileSize: up.fileSize }, 201);
});

route('GET', '/projects/:id/chat/attachments/:attId', ({ state, params }) => {
  const meta = state.uploads?.[params[1]];
  if (!meta) return fail(404, 'Attachment not found');
  return { status: 200, blob: new Blob([`Sample file "${meta.fileName}" from AssignX demo mode.\n`], { type: 'text/plain' }) };
});

/* ---------------- Entry point ---------------- */

/** Answers one API call from the demo state. Never throws. */
export function handleDemoRequest(req: DemoRequest): DemoResponse {
  const state = loadState();
  advance(state);
  const method = req.method.toUpperCase();
  const lowerHeaders: Record<string, string> = {};
  Object.entries(req.headers).forEach(([k, v]) => (lowerHeaders[k.toLowerCase()] = v));
  let res: DemoResponse | null = null;
  for (const r of routes) {
    if (r.method !== method) continue;
    const match = r.pattern.exec(req.path);
    if (!match) continue;
    const user = currentUser(state, lowerHeaders);
    if (r.auth && !user) {
      res = fail(401, 'Unauthorized');
      break;
    }
    try {
      res = r.handler({ req: { ...req, headers: lowerHeaders }, state, params: match.slice(1).map(decodeURIComponent), user });
    } catch {
      res = fail(500, 'Internal server error');
    }
    break;
  }
  saveState(state);
  // Same answer NestJS gives for a route that does not exist.
  return res ?? fail(404, `Cannot ${method} ${req.path}`);
}
