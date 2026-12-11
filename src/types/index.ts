/* AssignX client app types. These follow the backend contract; see services/types.ts for the wire shapes. */

import type { ApiProjectStatus, ApiWorkCategory } from '../services/types';
import type { Budget } from '../lib/budget';

/** Backend enum values. Labels come from GET /work/categories, with a local fallback. */
export type WorkCategory = ApiWorkCategory;

/** Backend enum values. UNDER_REVIEW means the request is waiting for a quote. */
export type ProjectStatus = ApiProjectStatus;

export interface Category {
  value: WorkCategory;
  label: string;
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
}

export interface Project {
  id: string;
  projectCode: string;
  title: string;
  category: WorkCategory;
  status: ProjectStatus;
  outcomeDescription: string;
  detailedDescription?: string;
  requiredFeatures: string[];
  referenceLinks: string[];
  preferredTech?: string;
  additionalNotes?: string;
  timelineType?: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
  deadlineText?: string;
  attachments: ProjectAttachment[];
  /** What the client said they can pay. Amounts in paise. Undefined if none was given. */
  budget?: Budget;
  /** Present only once AssignX has quoted. Clients only ever see the total. */
  quote?: Quote;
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
  /** "You", "Coordinator", "Design Expert", "AssignX". Never a person's name. */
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
  avatarUrl?: string;
  designation?: string;
  department?: string;
  timezone?: string;
  twoFactorEnabled: boolean;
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
  title: string;
  detailedDescription: string;
  requiredFeatures: string[];
  referenceLinks: string[];
  attachments: ProjectAttachment[];
  preferredTech?: string;
  additionalNotes?: string;
  timelineType: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
}
