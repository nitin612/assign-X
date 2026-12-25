/*
 * Demo mode state (see docs/DEMO-MODE.md). Everything lives in one localStorage key so a reload keeps
 * the demo going. Delete the whole src/demo folder to remove demo mode.
 */
import type { PrdCategorySlug } from '../config/prdCategories';
import type {
  ApiChatMessage,
  ApiCompany,
  ApiCreditsSummary,
  ApiNotification,
  ApiNotificationPreferences,
  ApiTaskDraft,
  ApiTicket,
  ApiUser,
  PrdProjectStatus,
} from '../services/types';
import { buildSeed } from './seed';

export const DEMO_STORAGE_KEY = 'assignx.demo.v1';

export interface DemoFile {
  id: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  uploadedBy: 'you' | 'coordinator';
  createdAt: string;
}

export interface DemoAnswer {
  key: string;
  label: string;
  value: unknown;
}

export interface DemoProject {
  id: string;
  code: string;
  title: string;
  slug: PrdCategorySlug;
  status: PrdProjectStatus | 'draft';
  description: string;
  answers: DemoAnswer[];
  extraNotes: string | null;
  urgency: 'STANDARD' | 'EXPRESS' | 'URGENT';
  deadlineUtc: string | null;
  deadlineText: string | null;
  briefFiles: DemoFile[];
  quote: { amountMinor: number; hours: number; note: string; expiresAt: string } | null;
  paidAt: string | null;
  amountPaidMinor: number | null;
  creditsAppliedInrMinor: number;
  invoiceNumber: string | null;
  progress: { percent: number; label: string; updatedAt: string } | null;
  snapshots: DemoFile[];
  deliveredAt: string | null;
  deliveryNote: string | null;
  deliverables: DemoFile[];
  approvedAt: string | null;
  rated: boolean;
  cancelledAt: string | null;
  cancelReason: string | null;
  refund: { status: string; amountMinor: number } | null;
  revisionsUsed: number;
  flagsUsed: number;
  hasUnread: boolean;
  expertLabel: string;
  /** Checkout started for this project, if any, with the credits the client chose to apply. */
  pendingOrder: { orderId: string; creditsMinor: number } | null;
  /** Times at which the demo moves the project on by itself, so a new task reaches every stage. */
  auto: { quoteAt?: string; reviewAt?: string; deliverAt?: string };
  createdAt: string;
  updatedAt: string;
}

export interface DemoState {
  version: 1;
  seq: number;
  users: ApiUser[];
  projects: DemoProject[];
  messages: Record<string, ApiChatMessage[]>;
  notifications: ApiNotification[];
  tickets: ApiTicket[];
  preferences: ApiNotificationPreferences;
  company: ApiCompany;
  credits: Omit<ApiCreditsSummary, 'displayBalance'>;
  sessions: { id: string; userAgent: string; ip: string; createdAt: string; lastUsedAt: string }[];
  /** Files uploaded in this demo (names and sizes only; contents are never kept). */
  uploads: Record<string, { fileName: string; fileType: string; fileSize: number }>;
  /** Current guest task draft (`ax_draft` cookie equivalent in demo mode). */
  taskDraft?: ApiTaskDraft | null;
  /** Seen idempotency keys mapped to project IDs so double-clicks create one task. */
  idempotency?: Record<string, string>;
}

let memory: DemoState | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function isState(v: unknown): v is DemoState {
  return typeof v === 'object' && v !== null && (v as DemoState).version === 1 && Array.isArray((v as DemoState).projects);
}

/** The demo state, seeded on first use. */
export function loadState(): DemoState {
  if (memory) return memory;
  const ls = storage();
  try {
    const raw = ls?.getItem(DEMO_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (isState(parsed)) {
      memory = parsed;
      return memory;
    }
  } catch {
    /* unreadable: start again from the seed */
  }
  memory = buildSeed(Date.now());
  saveState(memory);
  return memory;
}

export function saveState(state: DemoState): void {
  memory = state;
  try {
    storage()?.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: the demo still works for this page view */
  }
}

/** Starts the demo again from fresh sample data. */
export function resetState(): DemoState {
  memory = null;
  try {
    storage()?.removeItem(DEMO_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  return loadState();
}

/** Short unique id with a readable prefix. */
export function nextId(state: DemoState, prefix: string): string {
  state.seq += 1;
  return `${prefix}_${Date.now().toString(36)}${state.seq.toString(36)}`;
}
