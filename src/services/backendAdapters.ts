/*
 * Adapters between the app's ticket types (src/services/types.ts) and the routes the NestJS backend
 * (assignX-backend, /api/v1) serves today. Screens keep reading the ticket types; only these functions
 * know the backend's own field names. Each reader also accepts the older ticket shape (used by demo mode),
 * so either side can move without breaking the other.
 */
import type { Category } from '../types';
import { isPrdCategorySlug } from '../config/prdCategories';
import { FALLBACK_CATEGORIES } from './mappers';
import type { ApiCreditsSummary, ApiPaymentIntentBody, ApiPaymentIntentResponse, PersonalInfoPayload } from './types';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const nonEmpty = (v: unknown): v is string => isStr(v) && v.trim().length > 0;

/* ---------------- PAY-001 / PAY-07 payment intent ---------------- */

/**
 * Body for `POST /projects/:id/payment-intent` (be checkout/dto/create-payment-intent.dto.ts).
 * The backend accepts only `applyCredits` and `businessGstin`; the global ValidationPipe has
 * `forbidNonWhitelisted`, so any other field (creditsInrMinor, billing) would be a 400.
 * The server decides how many credits are used, so the client's estimate is not sent.
 */
export interface BackendPaymentIntentBody {
  applyCredits: boolean;
  businessGstin?: string;
}

export function toPaymentIntentRequest(body: ApiPaymentIntentBody): BackendPaymentIntentBody {
  const gstin = (body.businessGstin ?? body.billing?.gstin ?? '').trim().toUpperCase();
  return {
    applyCredits: body.applyCredits === true,
    ...(gstin ? { businessGstin: gstin } : {}),
  };
}

/**
 * Reads the payment-intent answer into the shape the pay modal uses.
 * Backend (be checkout/dto/payment-intent-response.dto.ts) answers flat:
 * `{ razorpayOrderId, keyId, amountMinor, currency, creditsAppliedMinor, projectCode }`.
 * The ticket shape `{ razorpay: {...}, breakdown?, expiresAt? }` is still read as is.
 * Returns null when the answer cannot start a checkout (the modal then shows its retry message).
 */
export function mapPaymentIntentResponse(raw: unknown): ApiPaymentIntentResponse | null {
  if (!isObj(raw)) return null;

  if (isObj(raw.razorpay)) {
    const r = raw.razorpay;
    if (!nonEmpty(r.orderId) || !nonEmpty(r.keyId) || !isNum(r.amountMinor) || !nonEmpty(r.currency)) return null;
    return raw as unknown as ApiPaymentIntentResponse;
  }

  const { razorpayOrderId, keyId, amountMinor, currency } = raw;
  if (!nonEmpty(razorpayOrderId) || !nonEmpty(keyId) || !isNum(amountMinor) || !nonEmpty(currency)) return null;
  const creditsAppliedMinor = isNum(raw.creditsAppliedMinor) ? Math.max(0, raw.creditsAppliedMinor) : 0;
  const code = currency.toUpperCase();
  return {
    razorpay: {
      keyId,
      orderId: razorpayOrderId,
      amountMinor,
      currency: code,
      // name, description and prefill are not sent by the backend; the modal uses its own defaults.
    },
    breakdown: {
      quoteMinor: amountMinor + creditsAppliedMinor,
      creditsAppliedMinor,
      // Credits are INR paise; the backend only reports them in the quote's unit, which is the same for INR.
      creditsAppliedInrMinor: code === 'INR' ? creditsAppliedMinor : 0,
      payableMinor: amountMinor,
      currency: code,
    },
  };
}

/* ---------------- CR-001 credits ---------------- */

type EarnedRow = ApiCreditsSummary['earned'][number];
type RedeemedRow = ApiCreditsSummary['redeemed'][number];

/** Reason keys the credits screen already turns into words (CreditsPage CREDIT_REASON). */
const REASON_BY_KIND: Record<string, string> = {
  EARNED: 'referral_referrer',
};

/**
 * Reads `GET /credits` into the CR-001 shape the credits screen uses.
 * Backend (be credits/dto/credits-overview.dto.ts):
 * `{ balancePaise, balanceInr, referral: { code, link }, ledger: { items: [{ id, kind, description,
 * amountPaise (signed), balanceAfterPaise, projectId, createdAt }], page, limit, total, totalPages } }`.
 * Rows that add credits (EARNED, RETURNED, positive ADJUSTMENT) go to `earned`; rows that spend them
 * (REDEEMED, negative ADJUSTMENT) go to `redeemed`, both as positive amounts.
 * The ticket shape (`balanceInrMinor`, `earned`, `redeemed`) is still read as is.
 */
export function mapCreditsSummary(raw: unknown): ApiCreditsSummary {
  const res = isObj(raw) ? raw : {};
  const referral = isObj(res.referral) ? res.referral : {};
  const referralOut: ApiCreditsSummary['referral'] = {
    code: isStr(referral.code) ? referral.code : '',
    link: isStr(referral.link) ? referral.link : '',
    ...(isNum(referral.rewardInrMinor) ? { rewardInrMinor: referral.rewardInrMinor } : {}),
  };

  const isBackendShape = isNum(res.balancePaise) || isObj(res.ledger);
  if (isBackendShape) {
    const balance = isNum(res.balancePaise) ? res.balancePaise : 0;
    const earned: EarnedRow[] = [];
    const redeemed: RedeemedRow[] = [];
    const items = isObj(res.ledger) && Array.isArray(res.ledger.items) ? res.ledger.items : [];
    for (const item of items) {
      if (!isObj(item) || !nonEmpty(item.id) || !isNum(item.amountPaise) || item.amountPaise === 0) continue;
      const createdAt = isStr(item.createdAt) ? item.createdAt : '';
      const kind = isStr(item.kind) ? item.kind.toUpperCase() : '';
      const amount = Math.abs(item.amountPaise);
      if (item.amountPaise < 0) {
        redeemed.push({ id: item.id, amountInrMinor: amount, projectCode: null, createdAt });
      } else {
        const reason = REASON_BY_KIND[kind] ?? (isStr(item.description) ? item.description : kind.toLowerCase());
        earned.push({ id: item.id, amountInrMinor: amount, reason, createdAt });
      }
    }
    return {
      balanceInrMinor: balance,
      displayBalance: { amountMinor: balance, currency: 'INR' },
      referral: referralOut,
      earned,
      redeemed,
    };
  }

  const rows = <T>(v: unknown, ok: (r: Record<string, unknown>) => boolean): T[] =>
    Array.isArray(v) ? (v.filter((r) => isObj(r) && ok(r)) as T[]) : [];
  const legacyOk = (r: Record<string, unknown>) => nonEmpty(r.id) && isNum(r.amountInrMinor);
  const display = isObj(res.displayBalance) && isNum(res.displayBalance.amountMinor) && isStr(res.displayBalance.currency)
    ? { amountMinor: res.displayBalance.amountMinor, currency: res.displayBalance.currency }
    : undefined;
  return {
    balanceInrMinor: isNum(res.balanceInrMinor) ? res.balanceInrMinor : 0,
    displayBalance: display,
    referral: referralOut,
    earned: rows<EarnedRow>(res.earned, legacyOk),
    redeemed: rows<RedeemedRow>(res.redeemed, legacyOk),
  };
}

/* ---------------- SUB-001 categories ---------------- */

/**
 * Reads `GET /config/categories` (be task-drafts/task-form-config.controller.ts):
 * `{ version, categories: [{ slug, name, expertLabel, liveProgress, description: { minLength, maxLength },
 * questions: [...] }], extraNotes, timing, urgency, files }`.
 * Server order, name and expert label win. Icon, colours, the one-line descriptor and the legacy work
 * enum come from FALLBACK_CATEGORIES (the PRD config) (the server does not send them). Slugs the app does not know
 * are skipped, because the create-work form only has questions for the PRD slugs.
 * Returns null when nothing usable came back, so the caller can keep the static list.
 */
export function mapCategoryCatalog(raw: unknown): Category[] | null {
  if (!isObj(raw) || !Array.isArray(raw.categories)) return null;
  const out: Category[] = [];
  const seen = new Set<string>();
  for (const item of raw.categories) {
    if (!isObj(item) || !isStr(item.slug) || !isPrdCategorySlug(item.slug) || seen.has(item.slug)) continue;
    const fallback = FALLBACK_CATEGORIES.find((c) => c.slug === item.slug);
    if (!fallback) continue;
    seen.add(item.slug);
    out.push({
      ...fallback,
      label: nonEmpty(item.name) ? item.name.trim() : fallback.label,
      expertLabel: nonEmpty(item.expertLabel) ? item.expertLabel.trim() : fallback.expertLabel,
    });
  }
  return out.length > 0 ? out : null;
}

/* ---------------- Personal info ---------------- */

/**
 * Body for `PUT /users/me/personal-info` (be users/dto/update-personal-info.dto.ts). The DTO has no
 * `segment` or `businessName` (ACC-001), and forbidNonWhitelisted turns any extra field into a 400,
 * so only the DTO fields that are set are sent.
 */
export function toPersonalInfoRequest(p: PersonalInfoPayload): Pick<PersonalInfoPayload, 'firstName' | 'lastName' | 'fullName' | 'phoneE164' | 'timezone'> {
  const out: Pick<PersonalInfoPayload, 'firstName' | 'lastName' | 'fullName' | 'phoneE164' | 'timezone'> = {};
  if (p.firstName !== undefined) out.firstName = p.firstName;
  if (p.lastName !== undefined) out.lastName = p.lastName;
  if (p.fullName !== undefined) out.fullName = p.fullName;
  if (p.phoneE164 !== undefined) out.phoneE164 = p.phoneE164;
  if (p.timezone !== undefined) out.timezone = p.timezone;
  return out;
}
