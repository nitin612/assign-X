import { describe, expect, it } from 'vitest';
import { phoneNumberError, sanitizePhoneInput } from '../lib/accountValidation';

describe('phone number limits', () => {
  it('caps input at the country length and drops non-digits and a leading 0', () => {
    expect(sanitizePhoneInput('+91', '98765432223332432423423')).toBe('9876543222');
    expect(sanitizePhoneInput('+91', '098765-43210')).toBe('9876543210');
    expect(sanitizePhoneInput('+65', '812345678')).toBe('81234567');
  });

  it('checks the digit count per country', () => {
    expect(phoneNumberError('+91', '9876543210')).toBeNull();
    expect(phoneNumberError('+91', '98765')).toBe('India numbers have 10 digits. You entered 5.');
    expect(phoneNumberError('+91', '1234567890')).toBe('Enter a valid India number.');
    expect(phoneNumberError('+44', '7400123456')).toBeNull();
    expect(phoneNumberError('+44', '74001')).toMatch(/9 to 10 digits/);
    expect(phoneNumberError('+91', '')).toBe('Enter your phone number.');
  });
});
