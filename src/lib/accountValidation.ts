import type { ClientSegment } from '../config/prdCategories';

export const COUNTRY_DIAL_CODES = [
  { code: '+91', label: 'India (+91)' },
  { code: '+1', label: 'US / Canada (+1)' },
  { code: '+44', label: 'United Kingdom (+44)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+61', label: 'Australia (+61)' },
  { code: '+65', label: 'Singapore (+65)' },
  { code: '+49', label: 'Germany (+49)' },
  { code: '+33', label: 'France (+33)' },
  { code: '+81', label: 'Japan (+81)' },
] as const;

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
  const e164 = toE164(v.dialCode, v.phoneNumber);
  if (!E164_REGEX.test(e164)) {
    errs.phoneNumber = 'Enter a valid phone number with country code.';
  }
  if (!v.dateOfBirth) {
    errs.dateOfBirth = 'Enter your date of birth.';
  } else if (!isAdult18(v.dateOfBirth)) {
    errs.dateOfBirth = 'You must be 18 or over to use AssignX.';
  }
  return errs;
}
