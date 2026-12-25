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

/** Prisma `ClientSegment` (be/prisma/schema.prisma:26-31). */
export type ApiClientSegment = 'INDIVIDUAL' | 'BUSINESS' | 'AGENCY' | 'OTHER';

/**
 * The user as `sanitizeUser` / `toSafeUser` send it (be auth.service.ts:723, users.service.ts:22).
 * Segment and business name live on the nested `clientProfile` today. ACC-001 flattens them.
 */
export interface ApiUser {
  id: string;
  email: string;
  role: ApiRole;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  phoneE164?: string | null;
  whatsappE164?: string | null;
  dateOfBirth?: string | null;
  /** ACC-001 flat field (uppercase enum). */
  segment?: ApiClientSegment | string | null;
  businessName?: string | null;
  gstin?: string | null;
  currency?: string | null;
  avatarUrl?: string | null;
  timezone?: string | null;
  status?: string;
  createdAt?: string;
  clientProfile?: {
    segment?: ApiClientSegment | string | null;
    businessName?: string | null;
    gstin?: string | null;
    currency?: string | null;
  } | null;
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

/**
 * POST /auth/verify-code. Today (be auth.service.ts:299-323): an existing account gets tokens plus `user`;
 * a new email gets `{ verified, userExists: false, email, message }`. It never sends a 2FA challenge.
 * AUTH-002 adds `signupToken` and `expiresInSeconds` for a new email.
 */
export type ApiVerifyCodeResponse =
  | (Partial<ApiTokens> & { verified: true; userExists: true; user: ApiUser; message?: string })
  | {
      verified: true;
      userExists: false;
      email?: string;
      signupToken?: string;
      expiresInSeconds?: number;
      message?: string;
    };

/** Body of POST /auth/login: only fields `LoginDto` declares (be login.dto.ts). */
export interface ApiLoginBody {
  email: string;
  password: string;
  rememberMe?: boolean;
  expectedRole?: 'CLIENT';
}

/** POST /auth/login answers with tokens, or with a 2FA challenge when the account has 2FA on. */
export type ApiLoginResponse =
  | ApiAuthSuccess
  | { requires2FA: true; tempToken: string; email: string; message?: string };

/** Body of POST /auth/2fa/validate (be two-factor.dto.ts `TwoFactorValidateDto`). */
export interface ApiTwoFactorValidateBody {
  email: string;
  code: string;
  tempToken: string;
}

/** What the sign-up forms collect. The service turns it into the backend shape. */
export interface RegisterPayload {
  email: string;
  fullName: string;
  phoneE164: string;
  dateOfBirth: string;
  segment?: 'individual' | 'business' | 'agency' | 'other';
  businessName?: string;
  acquisitionSource?: string;
  notOnWhatsapp?: boolean;
  timezone?: string;
}

/**
 * Body of POST /auth/register today: only fields `RegisterDto` declares (be register.dto.ts).
 * On main `password` is optional: email-code signup within 30 minutes of verify-code.
 */
export interface ApiRegisterBody {
  email: string;
  fullName: string;
  phoneE164: string;
  dateOfBirth: string;
  segment?: ApiClientSegment;
  businessName?: string;
  acquisitionSource?: string;
  notOnWhatsapp?: boolean;
  timezone?: string;
}

/** Body of POST /auth/signup (AUTH-002, not built yet). The email comes from the signup token. */
export interface ApiSignupBody {
  fullName: string;
  phoneE164: string;
  whatsappE164?: string;
  dateOfBirth: string;
  timezone?: string;
  termsVersion: string;
  privacyVersion: string;
}

/**
 * POST /auth/check-identity. Today (be auth.service.ts:541-553): `{ available, registeredRole?, message }`.
 * AUTH-002 item 6 replaces `registeredRole` with `reason`.
 */
export interface ApiCheckIdentityResponse {
  available: boolean;
  registeredRole?: ApiRole | string;
  reason?: 'cross_surface' | 'same_surface' | string;
  message?: string;
}

/** The app's reading of a check-identity answer. */
export interface IdentityCheck {
  /** Registered on another surface (doer or staff): AssignX sign-up and sign-in must stop. */
  conflict: boolean;
  /** Already an AssignX client account. */
  existingClient: boolean;
}

/**
 * GET /users/me/login-history (AUTH-004, not built yet). The ticket lists the columns
 * `at, ip, user_agent, method, success`; the app reads them in camelCase.
 */
export interface ApiLoginHistoryItem {
  id: string;
  at: string;
  ip?: string | null;
  userAgent?: string | null;
  method?: 'otp' | 'password' | 'google' | string | null;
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

/**
 * GET /users/me/sessions. Today (be users.service.ts:231-250): `{ id, userAgent, ipAddress, createdAt,
 * expiresAt, isCurrent, device, location }`, where `device` and `location` are made-up text when the
 * user agent or IP is missing (FND-008). AUTH-004 sends a real `device`, `ip` and `lastUsedAt`.
 */
export interface ApiSession {
  id: string;
  device?: string | null;
  location?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
  ip?: string | null;
  lastUsedAt?: string | null;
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
  /** NT-001 adds `deepLink` (`/projects/:id`) next to `actionRoute`. */
  deepLink?: string | null;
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

export type PrdTimingOption = 'none' | '24h' | '2_3_days' | '1_week' | 'custom';
export type PrdUrgencyTier = 'standard' | 'express' | 'urgent';

/** Returned by `POST /projects/files`. No `fileUrl` is returned; files open via `GET /projects/:id/files/:fileId`. */
export interface ApiUploadedProjectFile {
  id: string;
  fileName?: string;
  fileType?: string;
  mimeType?: string;
  fileSize?: number;
  sizeBytes?: number;
  createdAt?: string;
}

/** Body of `POST /projects` (PDF Section 1). Unknown fields such as `outcomeDescription` or `timelineType` are refused. */
export interface ApiCreateProjectBody {
  category: string;
  description: string;
  answers: Record<string, unknown>;
  extraNotes?: string;
  timing: PrdTimingOption;
  customDate?: string;
  urgency: PrdUrgencyTier;
  timeZone: string;
  fileIds: string[];
  agreement: {
    accepted: boolean;
    termsVersion: string;
    refundPolicyVersion: string;
  };
}

/** Body of `PATCH /projects/:id`. Send only changed fields; `fileIds` is the full final list. */
export type ApiUpdateProjectBody = Partial<Omit<ApiCreateProjectBody, 'agreement' | 'customDate'>> & {
  customDate?: string | null;
};

/** Guest draft file (`POST /task-drafts/current/files`). Never pass these IDs to `POST /projects`. */
export interface ApiTaskDraftFile {
  id: string;
  fileName: string;
  mimeType?: string;
  fileType?: string;
  sizeBytes?: number;
  fileSize?: number;
  createdAt?: string;
}

/** Server draft returned by `/task-drafts/current` and `POST`/`PATCH` draft endpoints. */
export interface ApiTaskDraft {
  id?: string;
  category?: string | null;
  description?: string | null;
  answers?: Record<string, unknown> | null;
  extraNotes?: string | null;
  timing?: PrdTimingOption | null;
  customDate?: string | null;
  urgency?: PrdUrgencyTier | null;
  timeZone?: string | null;
  files?: ApiTaskDraftFile[];
  attachments?: ApiTaskDraftFile[];
  agreement?: {
    accepted?: boolean;
    termsVersion?: string;
    refundPolicyVersion?: string;
  } | null;
  updatedAt?: string;
  expiresAt?: string;
}

export interface ApiTaskDraftStartBody {
  category?: string;
  description?: string;
}

export interface ApiTaskDraftPatchBody {
  category?: string;
  description?: string;
  answers?: Record<string, unknown>;
  extraNotes?: string;
  timing?: PrdTimingOption;
  customDate?: string | null;
  urgency?: PrdUrgencyTier;
  timeZone?: string;
  agreement?: {
    accepted: boolean;
    termsVersion: string;
    refundPolicyVersion: string;
  };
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
  timelineType?: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
  deadlineText?: string;
  isDraft?: boolean;
}

export type UpdateDraftPayload = Partial<Omit<CreateWorkRequestPayload, 'isDraft'>> & { submit?: boolean };

/* ---------- Ticket contracts (be documentation/backend-audit/backend-tickets.md) ---------- */
/* None of these endpoints exist at backend 546768d. Shapes are copied from the tickets. */

export interface ApiMoney {
  amountMinor: number;
  currency: string;
}

/** SUP-002 subject slugs for brand `assignx`. */
export type ApiContactSubject =
  | 'general'
  | 'existing_project'
  | 'billing'
  | 'refund_request'
  | 'report_problem'
  | 'partnership'
  | 'press'
  | 'other';

/** SUP-002 `POST /public/contact` body. `website` is the honeypot and is always empty. */
export interface ApiPublicContactPayload {
  brand: 'assignx';
  name: string;
  email: string;
  subject: ApiContactSubject;
  message: string;
  projectId: string | null;
  website: '';
}

/** SUP-002 success. */
export interface ApiPublicContactResponse {
  reference: string;
  message?: string;
}

/**
 * PAY-001 `POST /projects/:id/payment-intent` body as the pay modal builds it. The amount is never sent.
 * workService turns it into what the backend accepts (`{ applyCredits, businessGstin? }`, see
 * services/backendAdapters.ts): `creditsInrMinor` is only the screen's estimate and is not sent,
 * `billing.gstin` is sent as `businessGstin`.
 */
export interface ApiPaymentIntentBody {
  applyCredits: boolean;
  creditsInrMinor?: number;
  billing?: { gstin?: string; businessName?: string; address?: string; state?: string };
  businessGstin?: string;
}

/** PAY-001 success, as the pay modal reads it. The backend's flat answer is mapped onto it in services/backendAdapters.ts. */
export interface ApiPaymentIntentResponse {
  razorpay: {
    keyId: string;
    orderId: string;
    amountMinor: number;
    currency: string;
    name?: string;
    description?: string;
    prefill?: { email?: string; contact?: string };
  };
  breakdown?: {
    quoteMinor: number;
    creditsAppliedMinor: number;
    creditsAppliedInrMinor: number;
    payableMinor: number;
    currency: string;
  };
  expiresAt?: string;
}

/** PAY-004 `GET /projects/:id/payment-status?orderId=`. */
export interface ApiPaymentStatusResponse {
  status: 'confirming' | 'paid' | 'failed';
  projectStatus?: PrdProjectStatus | string;
}

/** PAY-003 `GET /projects/:id/invoice`. */
export interface ApiInvoiceResponse {
  id: string;
  number: string;
  issuedAt?: string;
  url: string;
  expiresAt?: string;
  creditNotes?: { number: string; url: string }[];
}

/** CR-001 `GET /credits` as the credits screen reads it. Every amount is INR paise. The backend's `{ balancePaise, ledger }` answer is mapped onto it in services/backendAdapters.ts. */
export interface ApiCreditsSummary {
  balanceInrMinor: number;
  displayBalance?: ApiMoney;
  referral: { code: string; link: string; rewardInrMinor?: number };
  earned: { id: string; amountInrMinor: number; reason: string; createdAt: string }[];
  redeemed: { id: string; amountInrMinor: number; projectCode?: string | null; createdAt: string }[];
}

/** ACC-002 `POST /users/me/delete` success (202). */
export interface ApiAccountDeleteResponse {
  scheduledHardDeleteAt: string;
}

/** PRJ-002 filter values. `in_progress` also covers awaiting_quote and in_review. */
export type ApiProjectListFilter =
  | 'all'
  | 'awaiting_payment'
  | 'in_progress'
  | 'ready_for_approval'
  | 'completed'
  | 'cancelled';

/** PRJ-002 list item. */
export interface ApiProjectListItem {
  id: string;
  code: string;
  title: string;
  category: { slug: string; name?: string } | null;
  status: PrdProjectStatus | string;
  statusLabel?: string;
  quote: ApiMoney | null;
  deadlineUtc?: string | null;
  updatedAt: string;
  createdAt: string;
  hasUnread?: boolean;
  quickAction?: 'view' | 'pay_now' | 'review' | string;
  actionRequired?: boolean;
}

/** PRJ-002 `GET /projects?filter=&q=&page=&pageSize=`. */
export interface ApiProjectListResponse {
  attention: { quotesAwaitingPayment: number; deliveriesAwaitingApproval: number };
  items: ApiProjectListItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface ApiProjectFile {
  id: string;
  fileName: string;
  sizeBytes?: number;
  mimeType?: string;
  scanStatus?: string;
  downloadable?: boolean;
  previewable?: boolean;
  uploadedBy?: 'you' | 'coordinator' | string;
  createdAt?: string;
  postedAt?: string;
}

/** PRJ-003 `GET /projects/:idOrCode` (client view). Blocks that do not apply are null. */
export interface ApiClientProject {
  id: string;
  code: string;
  title: string;
  status: PrdProjectStatus | string;
  statusLabel?: string;
  category: { slug: string; name?: string; liveProgress?: 'viewer' | 'snapshots' | string } | null;
  brief: {
    description: string;
    extraNotes?: string | null;
    answers?: { key: string; label: string; value: unknown }[];
    timing?: PrdTimingOption | string | null;
    customDate?: string | null;
    urgency?: 'STANDARD' | 'EXPRESS' | 'URGENT' | string | null;
    urgencyLabel?: string | null;
    deadlineUtc?: string | null;
    attachments?: ApiProjectFile[];
  } | null;
  quote: {
    amountMinor: number;
    currency: string;
    deliveryDurationHours?: number | null;
    deliveryCommitmentUtc?: string | null;
    note?: string | null;
    expiresAt?: string | null;
    expired?: boolean;
    version?: number;
    credits?: { availableInrMinor: number; maxApplicableMinor: number; maxApplicableCurrency?: string } | null;
  } | null;
  payment: {
    amountPaidMinor: number;
    currency: string;
    creditsAppliedInrMinor?: number;
    paidAt?: string;
    invoice?: { id: string; number: string; downloadable?: boolean } | null;
  } | null;
  progress: {
    percent?: number | null;
    label?: string | null;
    updatedAt?: string | null;
    mechanism?: 'viewer' | 'snapshots' | string;
  } | null;
  delivery: {
    deliveredAt?: string;
    note?: string | null;
    deliverables?: ApiProjectFile[];
    qualityReport?: { id: string; fileName: string } | null;
  } | null;
  completion: { approvedAt?: string; ratingGiven?: boolean } | null;
  cancellation: {
    cancelledAt?: string;
    reason?: string;
    refund?: { status: string; amountMinor: number; currency: string } | null;
  } | null;
  experts?: { label: string; ref?: string }[];
  allowedActions?: string[];
  revisions?: { used: number; free: number; remainingFree: number };
  flags?: { used: number; max: number };
  hasUnread?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** PRJ-004 success: a partial project, never the full detail. */
export interface ApiCancelResponse {
  id: string;
  status: PrdProjectStatus | string;
  statusLabel?: string;
  cancelledAt?: string;
}

/** PRJ-005 success. */
export interface ApiApproveResponse {
  id: string;
  status: PrdProjectStatus | string;
  statusLabel?: string;
  approvedAt?: string;
  redirect?: string;
  ratingPrompt?: { coordinator?: boolean; experts?: { label: string; ref: string }[] };
}

/** PRJ-006 revision success. */
export interface ApiRevisionResponse {
  status: PrdProjectStatus | string;
  revisions: { used: number; free: number; remainingFree: number };
}

/** PRJ-006 paid change request success (201). */
export interface ApiChangeRequestResponse {
  changeRequestId: string;
  status: string;
  message?: string;
}

/** PRJ-007 reason slugs. */
export type ApiFlagReason = 'taking_too_long' | 'quality_concern' | 'communication' | 'not_what_i_asked' | 'other';

/** PRJ-007 success (201). */
export interface ApiFlagResponse {
  flagNumber: number;
  flags: { used: number; max: number };
  message?: string;
  supportRoute?: string | null;
  ticket?: { reference: string };
}

/** PRJ-008 body. Either part may be left out. */
export interface ApiRatingBody {
  coordinator?: { stars: number; comment?: string | null };
  experts?: { ref: string; stars: number; comment?: string | null }[];
}

/** PRJ-009 `GET /projects/:id/files`. */
export interface ApiProjectFiles {
  brief: ApiProjectFile[];
  snapshots: ApiProjectFile[];
  deliverables: ApiProjectFile[];
  qualityReports: ApiProjectFile[];
}

/** PRJ-009 signed URL. */
export interface ApiSignedUrl {
  url: string;
  expiresAt?: string;
}

/** PRJ-010 viewer. */
export interface ApiViewerResponse {
  html: string;
  fetchedAt?: string;
  stale?: boolean;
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
  channels: { client: { canRead: boolean; canSend: boolean; blockedReason?: ApiChatBlockedReason | null } };
}

/** Why the composer is off (backend CH-007). A client only ever gets `read_only`. */
export type ApiChatBlockedReason =
  | 'read_only'
  | 'read_only_role'
  | 'not_coordinator_yet'
  | 'coordinator_handed_over'
  | 'not_started'
  | 'no_open_ticket';

/** GET /chat/inbox (backend CH-004) */
export interface ApiChatInbox {
  items: {
    projectId: string;
    projectCode: string;
    channel: 'client' | 'internal';
    unreadCount: number;
    updatedAt: string;
  }[];
  totalUnread: number;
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
