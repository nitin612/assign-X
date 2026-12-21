import type { ClientSegment } from '../config/prdCategories';

/**
 * National number length (digits after the country code, no leading 0) for each country we offer.
 * `start` checks the first digit where every valid number shares it (Indian numbers start with 6 to 9).
 */
export const COUNTRY_DIAL_CODES = [
  { code: '+91', label: 'India (+91)', min: 10, max: 10, example: '9876543210', start: /^[6-9]/ },
  { code: '+1', label: 'US / Canada (+1)', min: 10, max: 10, example: '2015550123' },
  { code: '+44', label: 'United Kingdom (+44)', min: 9, max: 10, example: '7400123456' },
  { code: '+971', label: 'UAE (+971)', min: 8, max: 9, example: '501234567' },
  { code: '+61', label: 'Australia (+61)', min: 9, max: 9, example: '412345678' },
  { code: '+65', label: 'Singapore (+65)', min: 8, max: 8, example: '81234567' },
  { code: '+49', label: 'Germany (+49)', min: 7, max: 11, example: '15123456789' },
  { code: '+33', label: 'France (+33)', min: 9, max: 9, example: '612345678' },
  { code: '+81', label: 'Japan (+81)', min: 9, max: 10, example: '9012345678' },
] as const;

export type DialCodeRule = { code: string; label: string; min: number; max: number; example: string; start?: RegExp };

export function dialCodeRule(dialCode: string): DialCodeRule | undefined {
  return (COUNTRY_DIAL_CODES as readonly DialCodeRule[]).find((c) => c.code === dialCode);
}

/** Digits only, no leading 0 (the trunk prefix is not part of an international number), capped at the country's length. */
export function sanitizePhoneInput(dialCode: string, raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
  const rule = dialCodeRule(dialCode);
  return rule ? digits.slice(0, rule.max) : digits.slice(0, 14);
}

/** Error text for a national number, or null when it is valid for the chosen country. */
export function phoneNumberError(dialCode: string, rawNumber: string): string | null {
  const digits = rawNumber.replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return 'Enter your phone number.';
  const rule = dialCodeRule(dialCode);
  if (rule) {
    const country = rule.label.replace(/\s*\(.*\)$/, '');
    const count = rule.min === rule.max ? `${rule.min}` : `${rule.min} to ${rule.max}`;
    if (digits.length < rule.min || digits.length > rule.max) {
      return `${country} numbers have ${count} digits. You entered ${digits.length}.`;
    }
    if (rule.start && !rule.start.test(digits)) {
      return `Enter a valid ${country} number.`;
    }
  }
  if (!E164_REGEX.test(`${dialCode}${digits}`)) return 'Enter a valid phone number with country code.';
  return null;
}

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const E164_REGEX = /^\+[1-9]\d{6,14}$/;

export interface AccountFormValues {
  fullName: string;
  email: string;
  dialCode: string;
  phoneNumber: string;
  notOnWhatsApp: boolean;
  dateOfBirth: string;
  segment: '' | ClientSegment;
  businessName: string;
  acquisitionSource: string;
  acquisitionOther: string;
}

export const INITIAL_ACCOUNT_VALUES: AccountFormValues = {
  fullName: '',
  email: '',
  dialCode: '+91',
  phoneNumber: '',
  notOnWhatsApp: false,
  dateOfBirth: '',
  segment: '',
  businessName: '',
  acquisitionSource: '',
  acquisitionOther: '',
};

export function toE164(dialCode: string, rawNumber: string): string {
  const digits = rawNumber.replace(/\D/g, '').replace(/^0+/, '');
  return `${dialCode}${digits}`;
}

export function isAdult18(dobIso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobIso)) return false;
  const [y, m, d] = dobIso.split('-').map(Number);
  const dob = new Date(y, m - 1, d);
  if (Number.isNaN(dob.getTime())) return false;
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  return age >= 18;
}

export function validateAccountFields(
  v: AccountFormValues,
  options?: { skipEmail?: boolean },
): Partial<Record<keyof AccountFormValues, string>> {
  const errs: Partial<Record<keyof AccountFormValues, string>> = {};
  const name = v.fullName.trim();
  if (name.length < 2 || name.length > 80) {
    errs.fullName = 'Enter your full name (2 to 80 characters).';
  }
  if (!options?.skipEmail && !EMAIL_REGEX.test(v.email.trim().toLowerCase())) {
    errs.email = 'Enter a valid email address.';
  }
  const phoneError = phoneNumberError(v.dialCode, v.phoneNumber);
  if (phoneError) {
    errs.phoneNumber = phoneError;
  }
  if (!v.dateOfBirth) {
    errs.dateOfBirth = 'Enter your date of birth.';
  } else if (!isAdult18(v.dateOfBirth)) {
    errs.dateOfBirth = 'You must be 18 or over to use AssignX.';
  }
  return errs;
}
