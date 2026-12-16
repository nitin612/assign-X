/*
 * PRD 21 analytics wrapper.
 * - No-op by default until an analytics provider is configured.
 * - Never captures PII (no titles, descriptions, file names, emails, or message bodies).
 * - Session recording only runs on public marketing routes when the user explicitly opts in.
 */

export type PrdAnalyticsEvent =
  | { name: 'page_viewed'; props: { path: string; referrer: string; device: 'mobile' | 'tablet' | 'desktop' } }
  | { name: 'hero_input_started'; props: { character_count_at_first_pause: number } }
  | { name: 'submission_step_completed'; props: { step: number; category?: string } }
  | { name: 'submission_abandoned'; props: { last_step: number; seconds_spent: number; category?: string } }
  | { name: 'category_selected'; props: { category: string; was_preselected: boolean } }
  | { name: 'urgency_selected'; props: { tier: string } }
  | { name: 'account_created'; props: { segment?: string; acquisition_source?: string; has_whatsapp: boolean } }
  | { name: 'signup_blocked'; props: { reason: 'age' | 'cross_surface' } }
  | {
      name: 'task_submitted';
      props: {
        category: string;
        urgency: string;
        attachment_count: number;
        has_deadline: boolean;
        description_length_band: 'short' | 'medium' | 'long';
      };
    }
  | { name: 'quote_received'; props: { hours_since_submission: number; currency: string; amount_band: string } }
  | { name: 'quote_viewed'; props: { hours_since_quote: number } }
  | { name: 'payment_started'; props: { amount_band: string; currency: string; credits_applied: boolean } }
  | { name: 'payment_completed'; props: { amount_band: string; currency: string; method: string } }
  | { name: 'payment_failed'; props: { reason: string } }
  | { name: 'quote_expired'; props: { hours_since_quote: number } }
  | { name: 'message_sent'; props: { sender_role: string; has_attachment: boolean } }
  | { name: 'message_held'; props: { sender_role: string; reason: string } }
  | { name: 'progress_viewed'; props: { category: string; percent: number } }
  | { name: 'flag_raised'; props: { reason: string; flag_number: number } }
  | { name: 'delivery_viewed'; props: { hours_since_delivery: number } }
  | { name: 'delivery_approved'; props: { hours_since_delivery: number; revision_count: number } }
  | { name: 'revision_requested'; props: { revision_number: number } }
  | { name: 'rating_submitted'; props: { subject_type: 'coordinator' | 'expert'; stars: number } }
  | { name: 'referral_shared'; props: { channel: string } }
  | { name: 'credits_applied'; props: { amount_band: string; percent_of_quote: number } }
  | { name: 'ticket_created'; props: { category: string; priority: string } };

const CONSENT_KEY = 'assignx.cookie_consent';

export type CookieConsentState = 'unset' | 'essential_only' | 'all';

export function getCookieConsent(): CookieConsentState {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    if (v === 'essential_only' || v === 'all') return v;
    return 'unset';
  } catch {
    return 'unset';
  }
}

export function setCookieConsent(state: Exclude<CookieConsentState, 'unset'>): void {
  try {
    localStorage.setItem(CONSENT_KEY, state);
  } catch {
    /* ignore */
  }
}

export function getDeviceKind(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  if (window.innerWidth < 768) return 'mobile';
  if (window.innerWidth < 1024) return 'tablet';
  return 'desktop';
}

export function descriptionLengthBand(len: number): 'short' | 'medium' | 'long' {
  if (len < 120) return 'short';
  if (len < 600) return 'medium';
  return 'long';
}

export function amountBand(amountMinor: number): string {
  const major = amountMinor / 100;
  if (major < 2000) return 'under_2k';
  if (major < 5000) return '2k_5k';
  if (major < 15000) return '5k_15k';
  if (major < 50000) return '15k_50k';
  return '50k_plus';
}

type AnalyticsHandler = (event: PrdAnalyticsEvent) => void;
let registeredHandler: AnalyticsHandler | null = null;

export function registerAnalyticsHandler(handler: AnalyticsHandler | null): void {
  registeredHandler = handler;
}

/** Emits a PRD 21.3 event when non-essential analytics consent has been granted. Default is a safe no-op. */
export function track<E extends PrdAnalyticsEvent>(name: E['name'], props: E['props']): void {
  if (getCookieConsent() !== 'all') return;
  if (!registeredHandler) return;
  try {
    registeredHandler({ name, props } as PrdAnalyticsEvent);
  } catch {
    /* never break user flow */
  }
}

export const PUBLIC_MARKETING_ROUTES = new Set([
  '/',
  '/landing',
  '/how-it-works',
  '/services',
  '/contact',
  '/privacy-policy',
  '/terms-of-service',
  '/refund-policy',
]);

export function isSessionRecordingAllowed(path: string, isSignedIn: boolean): boolean {
  if (isSignedIn) return false;
  if (getCookieConsent() !== 'all') return false;
  return PUBLIC_MARKETING_ROUTES.has(path);
}
