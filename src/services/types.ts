/*
 * Wire types: exactly what the AssignX backend (nitin612/assignX-backend) sends and accepts.
 * Request payload types list only the DTO fields: the backend rejects any extra field with a 400.
 * Response types list only the fields the client reads; mappers in ./mappers.ts turn them into app types.
 */

export type ApiRole = 'CLIENT' | 'DOER' | 'SUPERVISOR' | 'QQD' | 'SUPPORT' | 'ADMIN' | 'FOUNDER';

export type ApiWorkCategory =
  | 'WEBSITE_DEVELOPMENT'
  | 'MOBILE_APP_DEVELOPMENT'
  | 'UI_UX_DESIGN'
  | 'GRAPHIC_DESIGN'
  | 'VIDEO_EDITING'
  | 'AI_AUTOMATION'
  | 'DIGITAL_MARKETING'
  | 'CONTENT_WRITING'
  | 'OTHER';

export type ApiProjectStatus =
  | 'DRAFT'
  | 'UNDER_REVIEW'
  | 'AWAITING_QUOTE'
  | 'AWAITING_PAYMENT'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'DELIVERED'
  | 'REVISION_REQUESTED'
  | 'COMPLETED'
  | 'CANCELLED';

export type ApiOtpPurpose = 'LOGIN' | 'REGISTER' | 'VERIFY_EMAIL';

/* ---------- Auth ---------- */

export type PrdProjectStatus =
  | 'awaiting_quote'
  | 'awaiting_payment'
  | 'in_progress'
  | 'in_review'
  | 'delivered'
  | 'completed'
  | 'cancelled';

export interface ApiUser {
  id: string;
  email: string;
  role: ApiRole;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  phoneE164?: string | null;
  dateOfBirth?: string | null;
  segment?: 'individual' | 'business' | 'agency' | 'other' | string | null;
  businessName?: string | null;
  gstin?: string | null;
  avatarUrl?: string | null;
  timezone?: string | null;
  status?: string;
  createdAt?: string;
}

export interface ApiTokens {
  accessToken: string;
  refreshToken: string;
  tokenType?: string;
  expiresIn?: number;
}

export interface ApiAuthSuccess extends Partial<ApiTokens> {
  message?: string;
  user: ApiUser;
}

export type ApiVerifyCodeResponse =
  | (ApiAuthSuccess & { verified: true; userExists: true; requires2FA?: false })
  | { verified: true; userExists: true; requires2FA: true; tempToken?: string; email?: string; message?: string }
  | { verified: true; userExists: false; email: string; message?: string };

export interface RegisterPayload {
  email: string;
  fullName: string;
  phoneE164: string;
  dateOfBirth: string;
  segment?: 'individual' | 'business' | 'agency' | 'other';
  businessName?: string;
  acquisitionSource?: string;
}

export interface CheckIdentityResponse {
  exists: boolean;
  role?: ApiRole | string;
  conflict?: boolean;
  sameSurface?: boolean;
  message?: string;
}

export interface ApiLoginHistoryItem {
  id: string;
  device?: string | null;
  location?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  success?: boolean;
}

/* ---------- Users ---------- */

export interface PersonalInfoPayload {
  firstName?: string;
  lastName?: string;
  fullName?: string;
  phoneE164?: string;
  segment?: 'individual' | 'business' | 'agency' | 'other';
  businessName?: string;
  timezone?: string;
}

export interface ApiCompany {
  companyName: string;
  gstNumber: string;
  registeredAddress: string;
  city: string;
  country: string;
  website: string;
  currency: string;
}

export type CompanyPayload = Partial<Omit<ApiCompany, 'currency'>>;

export interface ApiNotificationPreferences {
  milestoneNotify: boolean;
  supervisorMessageNotify: boolean;
  paymentInvoiceNotify: boolean;
  weeklyDigestNotify: boolean;
  notifyEmail: boolean;
  notifyPush: boolean;
  whatsappOptIn: boolean;
}

export interface ApiSession {
  id: string;
  device?: string | null;
  location?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  expiresAt?: string;
  isCurrent?: boolean;
}

/* ---------- Notifications ---------- */

export type ApiNotificationCategory = 'approvals' | 'work' | 'messages' | 'payments' | 'system';

export interface ApiNotification {
  id: string;
  category: ApiNotificationCategory | string;
  title: string;
  message: string;
  projectId?: string | null;
  projectTitle?: string | null;
  actionRoute?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ApiNotificationList {
  notifications: ApiNotification[];
  unreadCount: number;
  total: number;
  page: number;
  limit: number;
}

/* ---------- Tickets ---------- */

export interface ApiTicket {
  id: string;
  subject: string;
  issueType: string;
  description: string;
  status: string;
  projectId?: string | null;
  projectTitle?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTicketPayload {
  subject: string;
  issueType: string;
  description: string;
  projectId?: string;
  projectTitle?: string;
}

/* ---------- Work ---------- */

export interface ApiCategoryCard {
  category: string;
  enumValue: ApiWorkCategory;
  icon: string;
  color: string;
  bgColor: string;
  description: string;
}

export interface ApiPromptTemplate {
  icon: string;
  title: string;
  category: string;
  prompt: string;
  details: string;
  budget?: number;
}

export interface ApiUploadedFile {
  id: string;
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
}

export interface ApiProjectAttachment {
  id: string;
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  createdAt?: string;
}

export interface ApiProject {
  id: string;
  projectCode: string;
  title: string;
  category: ApiWorkCategory | string;
  prdCategory?: string | null;
  status: ApiProjectStatus | PrdProjectStatus | string;
  outcomeDescription: string;
  detailedDescription?: string | null;
  categoryAnswers?: Record<string, unknown> | null;
  requiredFeatures?: string[];
  referenceLinks?: string[];
  preferredTech?: string | null;
  additionalNotes?: string | null;
  urgency?: 'standard' | 'express' | 'urgent' | string | null;
  timelineType?: 'ASAP' | 'DEADLINE' | 'FLEXIBLE' | string;
  deadlineDate?: string | null;
  deadlineUtc?: string | null;
  deadlineText?: string | null;
  quoteAmountMinor?: number | null;
  quoteCurrency?: string | null;
  quoteExpiresAt?: string | null;
  quoteNote?: string | null;
  deliveryDurationHours?: number | null;
  creditsAppliedInr?: number | null;
  invoiceNumber?: string | null;
  progressPercent?: number | null;
  progressLabel?: string | null;
  progressUpdatedAt?: string | null;
  flagCount?: number | null;
  revisionCount?: number | null;
  unreadCount?: number | null;
  paidAt?: string | null;
  deliveredAt?: string | null;
  approvedAt?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  refundStatus?: string | null;
  attachments?: ApiProjectAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface AttachmentInput {
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
}

/** Body of POST /work/requests. One fixed quote set by the Coordinator; no client budget fields. */
export interface CreateWorkRequestPayload {
  outcomeDescription: string;
  category: ApiWorkCategory;
  title?: string;
  detailedDescription?: string;
  requiredFeatures?: string[];
  referenceLinks?: string[];
  attachments?: AttachmentInput[];
  preferredTech?: string;
  additionalNotes?: string;
  urgency?: 'standard' | 'express' | 'urgent';
  timelineType?: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
  deadlineText?: string;
  isDraft?: boolean;
}

export type UpdateDraftPayload = Partial<Omit<CreateWorkRequestPayload, 'isDraft'>> & { submit?: boolean };

export interface ApiPublicContactPayload {
  name: string;
  email: string;
  subject: string;
  message: string;
  projectId?: string;
  attachmentIds?: string[];
}

export interface ApiPaymentIntentResponse {
  orderId: string;
  amountMinor: number;
  currency: string;
  keyId: string;
  creditsAppliedInr?: number;
}

export interface ApiCreditsSummary {
  balanceInr: number;
  referralCode: string;
  referralUrl: string;
  history: {
    id: string;
    type: 'earned' | 'redeemed' | 'refunded';
    amountInr: number;
    reason: string;
    projectCode?: string;
    createdAt: string;
  }[];
}

/* ---------- Chat ---------- */

export type ApiMessageStatus = 'sending' | 'sent' | 'in_review' | 'blocked' | 'held' | 'removed';
export type ApiSenderRole = 'client' | 'coordinator' | 'expert' | 'support' | 'system';

export interface ApiChatAttachment {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  downloadPath?: string;
}

export interface ApiChatMessage {
  id: string;
  projectId: string;
  channel: 'client' | 'internal';
  kind: 'message' | 'system';
  sender: { role: ApiSenderRole; label: string | null; isOwn: boolean };
  body: string;
  status: ApiMessageStatus;
  clientMessageId?: string;
  heldReason?: 'contact_details' | 'identity_reveal' | 'screening_unavailable';
  attachments: ApiChatAttachment[];
  createdAt: string;
}

export interface ApiChatMeta {
  projectId: string;
  projectCode: string;
  title: string;
  status: ApiProjectStatus;
  readOnly: boolean;
  participants: { role: ApiSenderRole; label: string | null; isYou: boolean }[];
  channels: { client: { canRead: boolean; canSend: boolean } };
}

export interface ApiMessagePage {
  channel: 'client';
  messages: ApiChatMessage[];
  hasMore: boolean;
  nextCursor: string | null;
  readOnly: boolean;
  canSend: boolean;
}

export interface SendMessagePayload {
  body: string;
  clientMessageId: string;
  attachmentIds?: string[];
}
