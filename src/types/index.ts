/* AssignX client app types. Mapped from backend wire shapes in services/mappers.ts. */

import type { ApiProjectStatus, ApiWorkCategory, PrdProjectStatus } from '../services/types';
import type { PrdCategorySlug, UrgencyTier } from '../config/prdCategories';

/** Backend enum values. Translated from/to PRD slugs at the API layer. */
export type WorkCategory = ApiWorkCategory;

/** Backend enum values. Mapped to PRD statuses in mappers.ts. */
export type ProjectStatus = ApiProjectStatus;

export interface Category {
  value: WorkCategory;
  slug: PrdCategorySlug;
  label: string;
  expertLabel: string;
  description: string;
  icon: string;
  color: string;
  bgColor: string;
}

/** Money is always integer minor units plus an ISO 4217 code. Quotes are INR only for now, but the code is kept. */
export interface Money {
  amountMinor: number;
  currency: string;
}

export interface ProjectAttachment {
  id: string;
  name: string;
  type: string;
  sizeBytes: number;
  url: string | null;
  uploadedAt?: string;
}

export interface Quote {
  price: Money;
  expiresAt?: string;
  note?: string;
  deliveryDurationHours?: number;
  /** Set only after payment (PRJ-003 `quote.deliveryCommitmentUtc`). */
  deliveryCommitmentUtc?: string;
  /** Credits that can go towards this quote (PRJ-003 `quote.credits`). INR paise. */
  credits?: { availableInrMinor: number; maxApplicableMinor: number };
}

/** An expert slot the client can rate. `ref` is opaque (PRJ-005 / PRJ-008), never a doer id. */
export interface ExpertRef {
  label: string;
  ref?: string;
}

export interface Project {
  id: string;
  projectCode: string;
  title: string;
  category: WorkCategory;
  prdCategory: PrdCategorySlug;
  status: ProjectStatus;
  prdStatus: PrdProjectStatus | 'DRAFT' | (string & {});
  outcomeDescription: string;
  detailedDescription?: string;
  categoryAnswers?: Record<string, unknown>;
  requiredFeatures: string[];
  referenceLinks: string[];
  preferredTech?: string;
  additionalNotes?: string;
  urgency?: UrgencyTier;
  timing?: 'none' | '24h' | '2_3_days' | '1_week' | 'custom';
  customDate?: string;
  timelineType?: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
  deadlineUtc?: string;
  deadlineText?: string;
  attachments: ProjectAttachment[];
  /** Present only once AssignX has quoted. Clients only ever see the total. */
  quote?: Quote;
  /** Credits used on the payment, in INR paise (PRJ-003 `payment.creditsAppliedInrMinor`). */
  creditsAppliedInrMinor?: number;
  invoiceNumber?: string;
  /** Server-computed actions (PRJ-003). Undefined when the backend does not send them yet. */
  allowedActions?: string[];
  experts?: ExpertRef[];
  progressPercent?: number;
  progressLabel?: string;
  progressUpdatedAt?: string;
  flagCount: number;
  flagsMax: number;
  revisionCount: number;
  unreadCount: number;
  progressMechanism?: 'viewer' | 'snapshots';
  paidAt?: string;
  deliveredAt?: string;
  approvedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  refundStatus?: string;
  createdAt: string;
  updatedAt: string;
}

/* ---------- Chat ---------- */

export type MessageStatus = 'sending' | 'queued' | 'sent' | 'in_review' | 'blocked' | 'held' | 'removed' | 'failed';

export interface ChatAttachment {
  id: string;
  name: string;
  type: string;
  sizeBytes: number;
}

export interface ChatMessage {
  id: string;
  projectId: string;
  kind: 'message' | 'system';
  /** "You", "Coordinator", "Design Expert", "Support", "AssignX". Never a person's name. */
  senderLabel: string;
  senderRole: 'client' | 'coordinator' | 'expert' | 'support' | 'system';
  isOwn: boolean;
  body: string;
  status: MessageStatus;
  heldReason?: 'contact_details' | 'identity_reveal' | 'screening_unavailable';
  clientMessageId?: string;
  attachments: ChatAttachment[];
  createdAt: string;
}

/* ---------- Account ---------- */

export interface UserProfile {
  id: string;
  email: string;
  role?: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  phoneE164?: string;
  dateOfBirth?: string;
  segment?: 'individual' | 'business' | 'agency' | 'other';
  businessName?: string;
  gstin?: string;
  avatarUrl?: string;
  timezone?: string;
  createdAt?: string;
}

export interface SessionItem {
  id: string;
  /** Null when the backend does not know it. Never a made-up value. */
  device: string | null;
  ip: string | null;
  createdAt: string;
  lastUsedAt?: string;
  isCurrent: boolean;
}

export interface LoginEvent {
  id: string;
  at: string;
  device: string | null;
  ip: string | null;
  success?: boolean;
}

export type NotificationCategory = 'work' | 'messages' | 'payments' | 'approvals' | 'system';

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  projectId?: string;
  projectTitle?: string;
  createdAt: string;
  isRead: boolean;
  actionRoute?: string;
}

export type TicketStatus = 'Open' | 'Under Investigation' | 'Resolved';

export interface SupportTicket {
  id: string;
  reference?: string;
  subject: string;
  projectId?: string;
  projectTitle?: string;
  issueType: string;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  description: string;
}

/* ---------- Create work ---------- */

export interface NewWorkRequest {
  outcomeDescription: string;
  category: WorkCategory;
  prdCategory?: PrdCategorySlug;
  title: string;
  detailedDescription: string;
  categoryAnswers?: Record<string, unknown>;
  requiredFeatures: string[];
  referenceLinks: string[];
  attachments: ProjectAttachment[];
  preferredTech?: string;
  additionalNotes?: string;
  urgency?: UrgencyTier;
  timelineType: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
}
