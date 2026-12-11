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

export interface ApiUser {
  id: string;
  email: string;
  role: ApiRole;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  phoneE164?: string | null;
  avatarUrl?: string | null;
  designation?: string | null;
  department?: string | null;
  timezone?: string | null;
  status?: string;
  twoFactorEnabled?: boolean;
  createdAt?: string;
}

export interface ApiTokens {
  accessToken: string;
  refreshToken: string;
  tokenType?: string;
  expiresIn?: number;
}

export interface ApiAuthSuccess extends ApiTokens {
  message?: string;
  user: ApiUser;
}

export interface ApiTwoFactorChallenge {
  requires2FA: true;
  tempToken: string;
  email: string;
  message?: string;
}

export type ApiLoginResponse = ApiAuthSuccess | ApiTwoFactorChallenge;

export type ApiVerifyCodeResponse =
  | (ApiAuthSuccess & { verified: true; userExists: true })
  /** Not sent yet: the shape we asked for so a code sign-in still needs the 2FA code (BACKEND-GAPS 1.8). */
  | { verified: true; userExists: true; requires2FA: true; email: string; tempToken: string }
  | { verified: true; userExists: false; email: string; message?: string };

export interface LoginPayload {
  email: string;
  password: string;
  rememberMe?: boolean;
  expectedRole?: ApiRole;
}

export interface RegisterPayload {
  email: string;
  password: string;
  fullName?: string;
  phoneE164?: string;
  role?: 'CLIENT';
}

export interface TwoFactorValidatePayload {
  email: string;
  code: string;
  tempToken: string;
}

export interface ApiTwoFactorSetup {
  secret: string;
  otpAuthUrl: string;
}

/* ---------- Users ---------- */

export interface PersonalInfoPayload {
  firstName?: string;
  lastName?: string;
  fullName?: string;
  phoneE164?: string;
  designation?: string;
  department?: string;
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
  // The backend also sends a named `supervisor` here. The client never reads it.
}

export interface ApiPromptTemplate {
  icon: string;
  title: string;
  category: string;
  prompt: string;
  details: string;
  /** Typical budget in whole rupees. */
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

/**
 * The work endpoints currently return the whole project row, including staff contact details and
 * internal money fields (reported as a backend gap). Only the fields below are read; everything
 * else is dropped by the mapper and never stored.
 */
export interface ApiProject {
  id: string;
  projectCode: string;
  title: string;
  category: ApiWorkCategory;
  status: ApiProjectStatus;
  outcomeDescription: string;
  detailedDescription?: string | null;
  requiredFeatures?: string[];
  referenceLinks?: string[];
  preferredTech?: string | null;
  additionalNotes?: string | null;
  timelineType?: 'ASAP' | 'DEADLINE' | 'FLEXIBLE' | string;
  deadlineDate?: string | null;
  deadlineText?: string | null;
  /** Client budget. budgetMin, budgetMax and budgetFixed are whole rupees today. */
  budgetType?: 'FIXED' | 'RANGE' | 'ESTIMATE' | string | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  budgetFixed?: number | null;
  quoteAmountMinor?: number | null;
  quoteCurrency?: string | null;
  quoteExpiresAt?: string | null;
  quoteNote?: string | null;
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

/** Body of POST /work/requests. Budget amounts are whole rupees (see lib/budget.ts); the final price is AssignX's quote. */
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
  timelineType?: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
  deadlineText?: string;
  budgetType?: 'fixed' | 'range' | 'estimate';
  budgetMin?: number;
  budgetMax?: number;
  budgetFixed?: number;
  isDraft?: boolean;
}

export type UpdateDraftPayload = Partial<Omit<CreateWorkRequestPayload, 'isDraft'>> & { submit?: boolean };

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
  clientMessageId?: string;
  attachmentIds?: string[];
}
