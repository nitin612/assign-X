/*
 * Backend (camelCase wire shapes) to app types, in one place.
 * Mappers copy only the fields the client is allowed to show. Staff names and contact details,
 * internal money fields and anything else the backend over-sends are dropped here.
 */
import type {
  Category,
  ChatMessage,
  NotificationCategory,
  NotificationItem,
  Project,
  ProjectAttachment,
  ProjectStatus,
  SessionItem,
  LoginEvent,
  SupportTicket,
  TicketStatus,
  UserProfile,
  WorkCategory,
} from '../types';
import { API_ORIGIN } from './apiClient';
import { toLocalDate } from '../lib/dates';
import {
  PRD_CATEGORIES,
  fromApiCategory,
  getPrdCategory,
  isPrdCategorySlug,
  resolvePrdCategorySlug,
  toApiCategory,
  type PrdCategorySlug,
  type UrgencyTier,
} from '../config/prdCategories';
import type {
  ApiCategoryCard,
  ApiChatMessage,
  ApiClientProject,
  ApiClientSegment,
  ApiLoginHistoryItem,
  ApiNotification,
  ApiProject,
  ApiProjectAttachment,
  ApiProjectFile,
  ApiProjectListItem,
  ApiSession,
  ApiTaskDraftFile,
  ApiTicket,
  ApiUploadedFile,
  ApiUploadedProjectFile,
  ApiUser,
  PrdProjectStatus,
  PrdTimingOption,
} from './types';

/* ---------------- Categories ---------------- */

export const CATEGORY_VALUES: WorkCategory[] = [
  'WEBSITE_DEVELOPMENT',
  'MOBILE_APP_DEVELOPMENT',
  'UI_UX_DESIGN',
  'GRAPHIC_DESIGN',
  'VIDEO_EDITING',
  'AI_AUTOMATION',
  'DIGITAL_MARKETING',
  'CONTENT_WRITING',
  'OTHER',
];

/** PRD 8+1 categories used across the UI. */
export const FALLBACK_CATEGORIES: Category[] = PRD_CATEGORIES.map((c) => ({
  value: c.apiCategory,
  slug: c.slug,
  label: c.label,
  expertLabel: c.expertLabel,
  description: c.descriptor,
  icon: c.icon,
  color: c.color,
  bgColor: c.bgColor,
}));

const isCategory = (v: unknown): v is WorkCategory => typeof v === 'string' && (CATEGORY_VALUES as string[]).includes(v);

export function categoryLabel(value: WorkCategory | PrdCategorySlug | string | undefined): string {
  if (!value) return 'Something Else';
  if (isPrdCategorySlug(value)) return getPrdCategory(value).label;
  if (isCategory(value)) return getPrdCategory(fromApiCategory(value)).label;
  const resolved = resolvePrdCategorySlug(value);
  return resolved ? getPrdCategory(resolved).label : 'Something Else';
}

/** Turns a slug, enum value, or display label into the closest backend enum. */
export function toWorkCategory(input: string | undefined | null): WorkCategory | null {
  if (!input) return null;
  const raw = input.trim();
  if (isCategory(raw)) return raw;
  const slug = resolvePrdCategorySlug(raw);
  if (slug) return toApiCategory(slug);
  return null;
}

/** Maps a /work/categories card. The named supervisor the backend attaches is ignored on purpose. */
export function mapCategory(raw: ApiCategoryCard): Category | null {
  if (!isCategory(raw.enumValue)) return null;
  const prd = getPrdCategory(fromApiCategory(raw.enumValue));
  return {
    value: raw.enumValue,
    slug: prd.slug,
    label: prd.label,
    expertLabel: prd.expertLabel,
    description: raw.description || prd.descriptor,
    icon: raw.icon || prd.icon,
    color: raw.color || prd.color,
    bgColor: raw.bgColor || prd.bgColor,
  };
}

/* ---------------- Status (PRD 9.2 & 17.4) ---------------- */

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  DRAFT: 'Draft',
  UNDER_REVIEW: 'Preparing your quote',
  AWAITING_QUOTE: 'Preparing your quote',
  AWAITING_PAYMENT: 'Quote ready',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'Final checks',
  DELIVERED: 'Ready for your approval',
  REVISION_REQUESTED: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

export const PRD_STATUS_LABEL: Record<PrdProjectStatus, string> = {
  awaiting_quote: 'Preparing your quote',
  awaiting_payment: 'Quote ready',
  in_progress: 'In progress',
  in_review: 'Final checks',
  delivered: 'Ready for your approval',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export type StatusTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger';

export const STATUS_TONE: Record<ProjectStatus, StatusTone> = {
  DRAFT: 'neutral',
  UNDER_REVIEW: 'info',
  AWAITING_QUOTE: 'info',
  AWAITING_PAYMENT: 'warning',
  IN_PROGRESS: 'info',
  IN_REVIEW: 'info',
  DELIVERED: 'warning',
  REVISION_REQUESTED: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

const STATUSES = Object.keys(STATUS_LABEL) as ProjectStatus[];

const PRD_TO_API_STATUS: Record<PrdProjectStatus, ProjectStatus> = {
  awaiting_quote: 'AWAITING_QUOTE',
  awaiting_payment: 'AWAITING_PAYMENT',
  in_progress: 'IN_PROGRESS',
  in_review: 'IN_REVIEW',
  delivered: 'DELIVERED',
  completed: 'COMPLETED',
  cancelled: 'CANCELLED',
};

export function toPrdStatus(status: ProjectStatus | PrdProjectStatus | string | undefined): PrdProjectStatus | 'DRAFT' | string {
  switch (status) {
    case 'awaiting_quote':
    case 'UNDER_REVIEW':
    case 'AWAITING_QUOTE':
      return 'awaiting_quote';
    case 'DRAFT':
    case 'draft':
      return 'DRAFT';
    case 'awaiting_payment':
    case 'AWAITING_PAYMENT':
      return 'awaiting_payment';
    case 'in_progress':
    case 'IN_PROGRESS':
    case 'REVISION_REQUESTED':
      return 'in_progress';
    case 'in_review':
    case 'IN_REVIEW':
      return 'in_review';
    case 'delivered':
    case 'DELIVERED':
      return 'delivered';
    case 'completed':
    case 'COMPLETED':
      return 'completed';
    case 'cancelled':
    case 'CANCELLED':
      return 'cancelled';
    default:
      return typeof status === 'string' && status.trim() ? status.trim() : 'DRAFT';
  }
}

const toStatus = (s: unknown): ProjectStatus => {
  if (typeof s === 'string') {
    const trimmed = s.trim();
    if ((STATUSES as string[]).includes(trimmed)) return trimmed as ProjectStatus;
    if (trimmed in PRD_TO_API_STATUS) return PRD_TO_API_STATUS[trimmed as PrdProjectStatus];
    if (trimmed) return trimmed as ProjectStatus;
  }
  return 'DRAFT';
};

/* ---------------- Money and dates ---------------- */

const moneyFormatters = new Map<string, Intl.NumberFormat>();

/**
 * Formats integer minor units in their own currency, e.g. (4500000, 'INR') -> "₹45,000".
 * Every currency AssignX lists (PRD 14.2) has two decimal places.
 */
export function formatMoney(amountMinor: number, currency = 'INR'): string {
  const code = (currency || 'INR').toUpperCase();
  let fmt = moneyFormatters.get(code);
  if (!fmt) {
    try {
      fmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: code, maximumFractionDigits: 2, minimumFractionDigits: 0 });
    } catch {
      fmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });
    }
    moneyFormatters.set(code, fmt);
  }
  return fmt.format(amountMinor / 100);
}

export function formatDate(iso?: string): string {
  const d = toLocalDate(iso);
  if (!d) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function formatTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

/** "Today", "Yesterday" or a date, for grouping messages. */
export function dayGroup(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(today) - start(d)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return formatDate(iso);
}

export function relativeTime(iso?: string): string {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'Just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days} d ago`;
  return formatDate(iso);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ---------------- User ---------------- */

const opt = (v: string | null | undefined): string | undefined => (v == null || v === '' ? undefined : v);

const SEGMENTS = new Set(['individual', 'business', 'agency', 'other']);

/** Backend segments are uppercase enums (`ClientSegment`); the app uses lowercase. */
function toAppSegment(raw: unknown): UserProfile['segment'] {
  if (typeof raw !== 'string') return undefined;
  const lower = raw.toLowerCase();
  return SEGMENTS.has(lower) ? (lower as UserProfile['segment']) : undefined;
}

export function toApiSegment(segment: UserProfile['segment'] | '' | undefined): ApiClientSegment | undefined {
  return segment ? (segment.toUpperCase() as ApiClientSegment) : undefined;
}

export function mapUser(raw: ApiUser): UserProfile {
  const fullName =
    opt(raw.fullName) || [raw.firstName, raw.lastName].filter(Boolean).join(' ').trim() || raw.email.split('@')[0];
  // Today segment and business name sit on `clientProfile`; ACC-001 moves them to the top level.
  const profile = raw.clientProfile ?? null;
  return {
    id: raw.id,
    email: raw.email,
    role: typeof raw.role === 'string' ? raw.role : undefined,
    fullName,
    firstName: opt(raw.firstName),
    lastName: opt(raw.lastName),
    phoneE164: opt(raw.whatsappE164) ?? opt(raw.phoneE164),
    dateOfBirth: opt(raw.dateOfBirth),
    segment: toAppSegment(raw.segment ?? profile?.segment),
    businessName: opt(raw.businessName) ?? opt(profile?.businessName),
    gstin: opt(raw.gstin) ?? opt(profile?.gstin),
    avatarUrl: opt(raw.avatarUrl),
    timezone: opt(raw.timezone),
    createdAt: raw.createdAt,
  };
}

/**
 * Today `device` and `location` are made-up text when the user agent or IP is missing (FND-008),
 * so only the raw user agent is trusted. The AUTH-004 shape (`ip`, `lastUsedAt`) sends a real `device`.
 */
export function mapSession(raw: ApiSession): SessionItem {
  const ticketShape = 'lastUsedAt' in raw || 'ip' in raw;
  return {
    id: raw.id,
    device: opt(raw.userAgent) ?? (ticketShape ? opt(raw.device) : undefined) ?? null,
    ip: opt(raw.ip) ?? opt(raw.ipAddress) ?? null,
    createdAt: raw.createdAt,
    lastUsedAt: opt(raw.lastUsedAt),
    isCurrent: Boolean(raw.isCurrent),
  };
}

export function mapLoginEvent(raw: ApiLoginHistoryItem): LoginEvent {
  return {
    id: raw.id,
    at: raw.at,
    device: opt(raw.userAgent) ?? null,
    ip: opt(raw.ip) ?? null,
    success: typeof raw.success === 'boolean' ? raw.success : undefined,
  };
}

/* ---------------- Projects ---------------- */

/** Links only to files the API itself stores. Any other address (BACKEND-GAPS 1.5) gets no link. */
const fileUrl = (url: string | null | undefined): string | null => {
  if (!url) return null;
  try {
    const u = new URL(url, `${API_ORIGIN}/`);
    return u.origin === API_ORIGIN && (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : null;
  } catch {
    return null;
  }
};

export function mapProjectAttachment(raw: ApiProjectAttachment | ApiUploadedFile): ProjectAttachment {
  return {
    id: raw.id,
    name: raw.fileName,
    type: raw.fileType,
    sizeBytes: raw.fileSize,
    url: fileUrl(raw.fileUrl),
    uploadedAt: 'createdAt' in raw ? raw.createdAt : undefined,
  };
}

export function mapUploadedProjectFile(raw: ApiUploadedProjectFile | ApiProjectFile, fallbackFile?: File): ProjectAttachment {
  return {
    id: raw.id,
    name: ('fileName' in raw && raw.fileName) || fallbackFile?.name || 'file',
    type: ('mimeType' in raw && raw.mimeType) || ('fileType' in raw && raw.fileType) || fallbackFile?.type || '',
    sizeBytes: ('sizeBytes' in raw ? num(raw.sizeBytes) : undefined) ?? ('fileSize' in raw ? num(raw.fileSize) : undefined) ?? fallbackFile?.size ?? 0,
    url: null,
    uploadedAt: 'createdAt' in raw ? opt(raw.createdAt) : undefined,
  };
}

export function mapDraftFile(raw: ApiTaskDraftFile, fallbackFile?: File): ProjectAttachment {
  return {
    id: raw.id,
    name: raw.fileName || fallbackFile?.name || 'file',
    type: raw.mimeType || raw.fileType || fallbackFile?.type || '',
    sizeBytes: num(raw.sizeBytes) ?? num(raw.fileSize) ?? fallbackFile?.size ?? 0,
    url: null,
    uploadedAt: opt(raw.createdAt),
  };
}

const TIMING_VALUES = new Set<PrdTimingOption>(['none', '24h', '2_3_days', '1_week', 'custom']);
const toTiming = (raw: unknown): PrdTimingOption | undefined => {
  if (typeof raw !== 'string') return undefined;
  const v = raw.trim().toLowerCase() as PrdTimingOption;
  return TIMING_VALUES.has(v) ? v : undefined;
};

function toUrgency(raw: unknown): UrgencyTier | undefined {
  const v = typeof raw === 'string' ? raw.toLowerCase() : '';
  return v === 'standard' || v === 'express' || v === 'urgent' ? v : undefined;
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

const FREE_FLAGS = 3;

/** First line of the brief that names the PRD category (written by the create flow; DM-001 replaces it). */
export const BRIEF_CATEGORY_PREFIX = 'Category: ';

/** Reads the PRD category the client picked from the brief, for categories the backend enum folds into OTHER. */
function categoryFromBrief(brief: string | null | undefined): PrdCategorySlug | null {
  if (!brief) return null;
  const line = brief.split('\n').find((l) => l.startsWith(BRIEF_CATEGORY_PREFIX));
  return line ? resolvePrdCategorySlug(line.slice(BRIEF_CATEGORY_PREFIX.length).trim()) : null;
}

/** Today's `/work/requests/:id` row (be prisma Project). Staff, budget and margin fields are not copied. */
export function mapProject(raw: ApiProject): Project {
  const quoteMinor = num(raw.quoteAmountMinor);
  const apiCat: WorkCategory = isCategory(raw.category) ? raw.category : 'OTHER';
  const prdCategory = isPrdCategorySlug(raw.prdCategory)
    ? raw.prdCategory
    : (apiCat === 'OTHER' ? categoryFromBrief(raw.detailedDescription) : null) ?? fromApiCategory(apiCat);
  const status = toStatus(raw.status);
  const prdStatus = toPrdStatus(status);

  return {
    id: raw.id,
    projectCode: raw.projectCode,
    title: raw.title || 'Untitled task',
    category: apiCat,
    prdCategory,
    status,
    prdStatus,
    outcomeDescription: raw.outcomeDescription ?? '',
    detailedDescription: opt(raw.detailedDescription),
    categoryAnswers: raw.categoryAnswers && typeof raw.categoryAnswers === 'object' ? raw.categoryAnswers : undefined,
    requiredFeatures: Array.isArray(raw.requiredFeatures) ? raw.requiredFeatures : [],
    referenceLinks: Array.isArray(raw.referenceLinks) ? raw.referenceLinks : [],
    preferredTech: opt(raw.preferredTech),
    additionalNotes: opt(raw.additionalNotes),
    urgency: toUrgency(raw.urgency),
    timelineType: raw.timelineType ? ({ ASAP: 'asap', DEADLINE: 'deadline', FLEXIBLE: 'flexible' } as Record<string, Project['timelineType']>)[String(raw.timelineType).toUpperCase()] : undefined,
    deadlineDate: raw.deadlineDate ? raw.deadlineDate.slice(0, 10) : raw.deadlineUtc ? raw.deadlineUtc.slice(0, 10) : undefined,
    deadlineUtc: opt(raw.deadlineUtc),
    deadlineText: opt(raw.deadlineText),
    attachments: Array.isArray(raw.attachments) ? raw.attachments.map(mapProjectAttachment) : [],
    quote:
      quoteMinor && quoteMinor > 0
        ? {
            price: { amountMinor: quoteMinor, currency: opt(raw.quoteCurrency) ?? 'INR' },
            expiresAt: opt(raw.quoteExpiresAt),
            note: opt(raw.quoteNote),
            deliveryDurationHours: num(raw.deliveryDurationHours),
          }
        : undefined,
    invoiceNumber: opt(raw.invoiceNumber),
    progressPercent: num(raw.progressPercent),
    progressLabel: opt(raw.progressLabel),
    progressUpdatedAt: opt(raw.progressUpdatedAt),
    flagCount: num(raw.flagCount) ?? 0,
    flagsMax: FREE_FLAGS,
    revisionCount: num(raw.revisionCount) ?? 0,
    unreadCount: num(raw.unreadCount) ?? 0,
    paidAt: opt(raw.paidAt),
    deliveredAt: opt(raw.deliveredAt),
    approvedAt: opt(raw.approvedAt),
    cancelledAt: opt(raw.cancelledAt),
    cancellationReason: opt(raw.cancellationReason),
    refundStatus: opt(raw.refundStatus),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function mapProjectFile(raw: ApiProjectFile): ProjectAttachment {
  return {
    id: raw.id,
    name: raw.fileName,
    type: raw.mimeType ?? '',
    sizeBytes: num(raw.sizeBytes) ?? 0,
    // Files are fetched through signed URLs (PRJ-009), never linked directly.
    url: null,
    uploadedAt: opt(raw.createdAt),
  };
}

function slugToCategory(slug: string | undefined | null): { prdCategory: PrdCategorySlug; category: WorkCategory } {
  const prdCategory = resolvePrdCategorySlug(slug ?? '') ?? 'other';
  return { prdCategory, category: toApiCategory(prdCategory) };
}

function answerText(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(', ');
  if (value === null || value === undefined) return '';
  return String(value);
}

/** PRJ-003 client project (nested blocks) to the app shape. */
export function mapClientProject(raw: ApiClientProject): Project {
  const { prdCategory, category } = slugToCategory(raw.category?.slug);
  const status = toStatus(raw.status);
  const brief = raw.brief ?? null;
  const answers = Array.isArray(brief?.answers) ? brief.answers : [];
  const answerLines = answers
    .map((a) => (a && typeof a.label === 'string' ? `${a.label}: ${answerText(a.value)}` : ''))
    .filter((line) => line && !line.endsWith(': '));
  const quote = raw.quote;
  const quoteMinor = num(quote?.amountMinor);
  const credits = quote?.credits;
  const mechanism = raw.progress?.mechanism ?? raw.category?.liveProgress;

  return {
    id: raw.id,
    projectCode: raw.code,
    title: raw.title || 'Untitled task',
    category,
    prdCategory,
    status,
    prdStatus: toPrdStatus(status),
    outcomeDescription: brief?.description ?? '',
    detailedDescription: answerLines.length ? answerLines.join('\n') : undefined,
    categoryAnswers: answers.length ? Object.fromEntries(answers.map((a) => [a.key, a.value])) : undefined,
    requiredFeatures: [],
    referenceLinks: [],
    additionalNotes: opt(brief?.extraNotes),
    urgency: toUrgency(brief?.urgency),
    timing: toTiming(brief?.timing),
    customDate: opt(brief?.customDate),
    deadlineDate: opt(brief?.customDate)?.slice(0, 10) ?? (brief?.deadlineUtc ? brief.deadlineUtc.slice(0, 10) : undefined),
    deadlineUtc: opt(brief?.deadlineUtc),
    attachments: Array.isArray(brief?.attachments) ? brief.attachments.map(mapProjectFile) : [],
    quote:
      quote && quoteMinor && quoteMinor > 0
        ? {
            price: { amountMinor: quoteMinor, currency: quote.currency || 'INR' },
            expiresAt: opt(quote.expiresAt),
            note: opt(quote.note),
            deliveryDurationHours: num(quote.deliveryDurationHours),
            deliveryCommitmentUtc: opt(quote.deliveryCommitmentUtc),
            credits:
              credits && num(credits.availableInrMinor) !== undefined && num(credits.maxApplicableMinor) !== undefined
                ? { availableInrMinor: credits.availableInrMinor, maxApplicableMinor: credits.maxApplicableMinor }
                : undefined,
          }
        : undefined,
    creditsAppliedInrMinor: num(raw.payment?.creditsAppliedInrMinor),
    invoiceNumber: opt(raw.payment?.invoice?.number),
    allowedActions: Array.isArray(raw.allowedActions) ? raw.allowedActions.filter((a) => typeof a === 'string') : undefined,
    experts: Array.isArray(raw.experts)
      ? raw.experts.filter((e) => e && typeof e.label === 'string').map((e) => ({ label: e.label, ref: opt(e.ref) }))
      : undefined,
    progressPercent: num(raw.progress?.percent),
    progressLabel: opt(raw.progress?.label),
    progressUpdatedAt: opt(raw.progress?.updatedAt),
    progressMechanism: mechanism === 'viewer' || mechanism === 'snapshots' ? mechanism : undefined,
    flagCount: num(raw.flags?.used) ?? 0,
    flagsMax: num(raw.flags?.max) ?? FREE_FLAGS,
    revisionCount: num(raw.revisions?.used) ?? 0,
    unreadCount: raw.hasUnread ? 1 : 0,
    paidAt: opt(raw.payment?.paidAt),
    deliveredAt: opt(raw.delivery?.deliveredAt),
    approvedAt: opt(raw.completion?.approvedAt),
    cancelledAt: opt(raw.cancellation?.cancelledAt),
    cancellationReason: opt(raw.cancellation?.reason),
    refundStatus: opt(raw.cancellation?.refund?.status),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

/** PRJ-002 list item to the app shape. Fields the list does not carry stay empty. */
export function mapProjectListItem(raw: ApiProjectListItem): Project {
  const { prdCategory, category } = slugToCategory(raw.category?.slug);
  const status = toStatus(raw.status);
  const quoteMinor = num(raw.quote?.amountMinor);
  return {
    id: raw.id,
    projectCode: raw.code,
    title: raw.title || 'Untitled task',
    category,
    prdCategory,
    status,
    prdStatus: toPrdStatus(status),
    outcomeDescription: '',
    requiredFeatures: [],
    referenceLinks: [],
    deadlineDate: raw.deadlineUtc ? raw.deadlineUtc.slice(0, 10) : undefined,
    deadlineUtc: opt(raw.deadlineUtc),
    attachments: [],
    quote:
      raw.quote && quoteMinor && quoteMinor > 0
        ? { price: { amountMinor: quoteMinor, currency: raw.quote.currency || 'INR' } }
        : undefined,
    flagCount: 0,
    flagsMax: FREE_FLAGS,
    revisionCount: 0,
    unreadCount: raw.hasUnread ? 1 : 0,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

/* ---------------- Notifications and tickets ---------------- */

const NOTIFICATION_CATEGORIES: NotificationCategory[] = ['work', 'messages', 'payments', 'approvals', 'system'];

export function mapNotification(raw: ApiNotification): NotificationItem {
  const category = (NOTIFICATION_CATEGORIES as string[]).includes(raw.category) ? (raw.category as NotificationCategory) : 'system';
  return {
    id: raw.id,
    category,
    title: raw.title,
    message: raw.message,
    projectId: opt(raw.projectId),
    projectTitle: opt(raw.projectTitle),
    createdAt: raw.createdAt,
    isRead: Boolean(raw.isRead),
    actionRoute: opt(raw.actionRoute) ?? opt(raw.deepLink),
  };
}

const TICKET_STATUSES: TicketStatus[] = ['Open', 'Under Investigation', 'Resolved'];

export function mapTicket(raw: ApiTicket): SupportTicket {
  return {
    id: raw.id,
    subject: raw.subject,
    issueType: raw.issueType,
    description: raw.description,
    status: (TICKET_STATUSES as string[]).includes(raw.status) ? (raw.status as TicketStatus) : 'Open',
    projectId: opt(raw.projectId),
    projectTitle: opt(raw.projectTitle),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

/* ---------------- Chat ---------------- */

/**
 * The serializer already hides names: staff are "Coordinator", doers "[Discipline] Expert".
 * The client keeps those labels and never adds names.
 */
export function mapChatMessage(raw: ApiChatMessage): ChatMessage {
  const role = raw.sender?.role ?? 'system';
  const isOwn = Boolean(raw.sender?.isOwn);
  const label = isOwn
    ? 'You'
    : raw.sender?.label || (role === 'coordinator' ? 'Coordinator' : role === 'expert' ? 'Expert' : role === 'support' ? 'Support' : 'AssignX');
  return {
    id: raw.id,
    projectId: raw.projectId,
    kind: raw.kind === 'system' ? 'system' : 'message',
    senderLabel: label,
    senderRole: role,
    isOwn,
    body: raw.body ?? '',
    status: raw.status,
    heldReason: raw.heldReason,
    clientMessageId: raw.clientMessageId ?? undefined,
    attachments: (raw.attachments ?? []).map((a) => ({ id: a.id, name: a.fileName, type: a.fileType, sizeBytes: a.fileSize })),
    createdAt: raw.createdAt,
  };
}

/** "No fixed deadline", "By 30 Oct 2026" or "As soon as possible". */
export function describeTimeline(p: { timelineType?: 'asap' | 'deadline' | 'flexible'; deadlineDate?: string; deadlineUtc?: string; deadlineText?: string }): string {
  if (p.deadlineUtc) return `By ${formatDateTime(p.deadlineUtc)}`;
  if (p.deadlineDate) return `By ${formatDate(p.deadlineDate)}`;
  if (p.timelineType === 'asap') return 'Within 24 hours';
  if (p.deadlineText) return p.deadlineText;
  return 'No fixed deadline';
}
