/**
 * Versions of the legal pages the client accepts at sign-up and submission
 * (AUTH-002 `termsVersion` / `privacyVersion`, SUB-004 terms acceptance).
 * Change these whenever the text in pages/LegalPages.tsx changes.
 */
export const LEGAL_VERSIONS = {
  terms: 'assignx-tos-2026-12-15',
  refund: 'assignx-refund-2026-12-15',
  privacy: 'assignx-privacy-2026-12-15',
} as const;
