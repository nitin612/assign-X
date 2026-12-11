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
  SupportTicket,
  TicketStatus,
  UserProfile,
  WorkCategory,
} from '../types';
import { API_ORIGIN } from './apiClient';
import { toLocalDate } from '../lib/dates';
import { budgetFromApi } from '../lib/budget';
import type {
  ApiCategoryCard,
  ApiChatMessage,
  ApiNotification,
  ApiProject,
  ApiProjectAttachment,
  ApiTicket,
  ApiUploadedFile,
  ApiUser,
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

/** Used until GET /work/categories answers, and if it fails. */
export const FALLBACK_CATEGORIES: Category[] = [
  { value: 'WEBSITE_DEVELOPMENT', label: 'Website Development', icon: 'Globe', color: '#6366F1', bgColor: '#EEF2FF', description: 'Websites, web apps and online stores.' },
  { value: 'MOBILE_APP_DEVELOPMENT', label: 'Mobile App Development', icon: 'Smartphone', color: '#3B82F6', bgColor: '#EFF6FF', description: 'iOS and Android apps.' },
  { value: 'UI_UX_DESIGN', label: 'UI/UX Design', icon: 'Layout', color: '#8B7CF8', bgColor: '#F5F3FF', description: 'Prototypes, design systems and wireframes.' },
  { value: 'GRAPHIC_DESIGN', label: 'Graphic Design', icon: 'Palette', color: '#EC4899', bgColor: '#FDF2F8', description: 'Logos, brand identity and marketing assets.' },
  { value: 'VIDEO_EDITING', label: 'Video Editing', icon: 'Video', color: '#F59E0B', bgColor: '#FEF3C7', description: 'Editing, motion graphics and short-form video.' },
  { value: 'AI_AUTOMATION', label: 'AI & Automation', icon: 'Bot', color: '#10B981', bgColor: '#ECFDF5', description: 'AI agents, integrations and workflow automation.' },
  { value: 'DIGITAL_MARKETING', label: 'Digital Marketing', icon: 'Megaphone', color: '#EF4444', bgColor: '#FEF2F2', description: 'SEO, ad creatives and conversion work.' },
  { value: 'CONTENT_WRITING', label: 'Content Writing', icon: 'PenTool', color: '#0891B2', bgColor: '#ECFEFF', description: 'Copy, product docs and brand writing.' },
  { value: 'OTHER', label: 'Other', icon: 'Cpu', color: '#475569', bgColor: '#F1F5F9', description: 'Anything else, or a mix of skills.' },
];

const isCategory = (v: unknown): v is WorkCategory => typeof v === 'string' && (CATEGORY_VALUES as string[]).includes(v);

export function categoryLabel(value: WorkCategory | string | undefined): string {
  return FALLBACK_CATEGORIES.find((c) => c.value === value)?.label ?? 'Other';
}

/** Turns an enum value or a display label ("AI & Automation", "Website Development") into the backend enum. */
export function toWorkCategory(input: string | undefined | null): WorkCategory | null {
  if (!input) return null;
  const raw = input.trim();
  if (isCategory(raw)) return raw;
  const norm = raw.toLowerCase().replace(/&/g, 'and').replace(/[^a-z]+/g, ' ').trim();
  const byLabel = FALLBACK_CATEGORIES.find((c) => c.label.toLowerCase().replace(/&/g, 'and').replace(/[^a-z]+/g, ' ').trim() === norm);
  if (byLabel) return byLabel.value;
  const alias: Record<string, WorkCategory> = {
    'ai and automation': 'AI_AUTOMATION',
    'ui ux design': 'UI_UX_DESIGN',
    'web development': 'WEBSITE_DEVELOPMENT',
    'mobile app': 'MOBILE_APP_DEVELOPMENT',
  };
  return alias[norm] ?? null;
}

/** Maps a /work/categories card. The named supervisor the backend attaches is ignored on purpose. */
export function mapCategory(raw: ApiCategoryCard): Category | null {
  if (!isCategory(raw.enumValue)) return null;
  return {
    value: raw.enumValue,
    label: raw.category,
    description: raw.description,
    icon: raw.icon,
    color: raw.color,
    bgColor: raw.bgColor,
  };
}

/* ---------------- Status ---------------- */

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  DRAFT: 'Draft',
  UNDER_REVIEW: 'Waiting for quote',
  AWAITING_QUOTE: 'Waiting for quote',
  AWAITING_PAYMENT: 'Quote ready',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'Quality check',
  DELIVERED: 'Delivered',
  REVISION_REQUESTED: 'Revision requested',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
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
  REVISION_REQUESTED: 'warning',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

const STATUSES = Object.keys(STATUS_LABEL) as ProjectStatus[];
const toStatus = (s: unknown): ProjectStatus =>
  typeof s === 'string' && (STATUSES as string[]).includes(s) ? (s as ProjectStatus) : 'UNDER_REVIEW';

/* ---------------- Money and dates ---------------- */

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** Formats integer paise as rupees, e.g. 4500000 -> "₹45,000". */
export function formatMoney(amountMinor: number): string {
  return inr.format(amountMinor / 100);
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

export function mapUser(raw: ApiUser): UserProfile {
  const fullName =
    opt(raw.fullName) || [raw.firstName, raw.lastName].filter(Boolean).join(' ').trim() || raw.email.split('@')[0];
  return {
    id: raw.id,
    email: raw.email,
    fullName,
    firstName: opt(raw.firstName),
    lastName: opt(raw.lastName),
    phoneE164: opt(raw.phoneE164),
    avatarUrl: opt(raw.avatarUrl),
    designation: opt(raw.designation),
    department: opt(raw.department),
    timezone: opt(raw.timezone),
    twoFactorEnabled: Boolean(raw.twoFactorEnabled),
    createdAt: raw.createdAt,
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

const TIMELINE: Record<string, Project['timelineType']> = { ASAP: 'asap', DEADLINE: 'deadline', FLEXIBLE: 'flexible' };

export function mapProject(raw: ApiProject): Project {
  const quoteOk =
    typeof raw.quoteAmountMinor === 'number' && raw.quoteAmountMinor > 0 && (raw.quoteCurrency ?? 'INR') === 'INR';
  return {
    id: raw.id,
    projectCode: raw.projectCode,
    title: raw.title || 'Untitled request',
    category: isCategory(raw.category) ? raw.category : 'OTHER',
    status: toStatus(raw.status),
    outcomeDescription: raw.outcomeDescription ?? '',
    detailedDescription: opt(raw.detailedDescription),
    requiredFeatures: Array.isArray(raw.requiredFeatures) ? raw.requiredFeatures : [],
    referenceLinks: Array.isArray(raw.referenceLinks) ? raw.referenceLinks : [],
    preferredTech: opt(raw.preferredTech),
    additionalNotes: opt(raw.additionalNotes),
    timelineType: raw.timelineType ? TIMELINE[String(raw.timelineType).toUpperCase()] : undefined,
    // The backend stores the chosen day at 00:00 UTC; keep it as that day.
    deadlineDate: raw.deadlineDate ? raw.deadlineDate.slice(0, 10) : undefined,
    deadlineText: opt(raw.deadlineText),
    attachments: Array.isArray(raw.attachments) ? raw.attachments.map(mapProjectAttachment) : [],
    budget: budgetFromApi(raw),
    quote: quoteOk
      ? {
          price: { amountMinor: raw.quoteAmountMinor as number, currency: 'INR' },
          expiresAt: opt(raw.quoteExpiresAt),
          note: opt(raw.quoteNote),
        }
      : undefined,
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
    actionRoute: opt(raw.actionRoute),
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

/** "As soon as possible", "By 30 Oct 2026" or "Flexible". */
export function describeTimeline(p: { timelineType?: 'asap' | 'deadline' | 'flexible'; deadlineDate?: string; deadlineText?: string }): string {
  if (p.deadlineDate) return `By ${formatDate(p.deadlineDate)}`;
  if (p.timelineType === 'asap') return 'As soon as possible';
  if (p.deadlineText) return p.deadlineText;
  return 'Flexible';
}
