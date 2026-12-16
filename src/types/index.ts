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

/** Money is always integer minor units (paise for INR). */
export interface Money {
  amountMinor: number;
  currency: 'INR';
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
  timelineType?: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
  deadlineUtc?: string;
  deadlineText?: string;
  attachments: ProjectAttachment[];
  /** Present only once AssignX has quoted. Clients only ever see the total. */
  quote?: Quote;
  creditsAppliedInr?: number;
  invoiceNumber?: string;
  progressPercent?: number;
  progressLabel?: string;
  progressUpdatedAt?: string;
  flagCount: number;
  revisionCount: number;
  unreadCount: number;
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

export type MessageStatus = 'sending' | 'sent' | 'in_review' | 'blocked' | 'held' | 'removed' | 'failed';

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
