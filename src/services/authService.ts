/* Authentication: passwordless email OTP sign-in, cross-surface identity check, registration, and sign-out. */
import type { UserProfile } from '../types';
import { apiClient, tokenStore } from './apiClient';
import { mapUser } from './mappers';
import type {
  ApiAuthSuccess,
  ApiOtpPurpose,
  ApiUser,
  ApiVerifyCodeResponse,
  CheckIdentityResponse,
  RegisterPayload,
} from './types';

export type CodeResult =
  | { kind: 'signed_in'; user: UserProfile }
  | { kind: 'requires_2fa'; tempToken: string; email: string }
  | { kind: 'needs_registration'; email: string };

function storeSession(res: ApiAuthSuccess): UserProfile {
  tokenStore.set(res);
  return mapUser(res.user);
}

export const authService = {
  /** Sends a 6-digit code to the email address. */
  async requestCode(email: string, purpose: ApiOtpPurpose = 'LOGIN'): Promise<void> {
    await apiClient.post('/auth/request-code', { email, purpose }, { auth: false });
  },

  /** Checks the emailed code. Signs in if the account exists, handles 2FA challenge, or proceeds to registration. */
  async verifyCode(email: string, code: string, purpose: ApiOtpPurpose = 'LOGIN'): Promise<CodeResult> {
    const res = await apiClient.post<ApiVerifyCodeResponse>('/auth/verify-code', { email, code, purpose }, { auth: false });
    if (!res.userExists) return { kind: 'needs_registration', email: res.email ?? email };
    if ('requires2FA' in res && res.requires2FA) {
      return { kind: 'requires_2fa', tempToken: res.tempToken ?? '', email: res.email ?? email };
    }
    if (!('user' in res) || !res.user) {
      return { kind: 'requires_2fa', tempToken: '', email };
    }
    return { kind: 'signed_in', user: storeSession(res as ApiAuthSuccess) };
  },

  /** Validates a 2FA challenge returned from verifyCode. */
  async validate2fa(tempToken: string, code: string): Promise<UserProfile> {
    const res = await apiClient.post<ApiAuthSuccess>('/auth/2fa/validate', { tempToken, code }, { auth: false });
    return storeSession(res);
  },

  /**
   * Checks whether an email or E.164 phone number is registered on another surface (doer or staff).
   * Adapts backend `{ exists, role }` as well as `{ conflict, sameSurface }` and fails closed on error.
   */
  async checkIdentity(input: { email?: string; phoneE164?: string }): Promise<CheckIdentityResponse> {
    const res = await apiClient.post<CheckIdentityResponse>('/auth/check-identity', input, { auth: false });
    const roleUpper = typeof res.role === 'string' ? res.role.toUpperCase() : null;
    const isOtherRole = Boolean(res.exists && roleUpper && roleUpper !== 'CLIENT');
    const conflict = Boolean(res.conflict || res.sameSurface === false || isOtherRole);
    return {
      ...res,
      conflict,
      sameSurface: res.sameSurface ?? (res.exists ? !isOtherRole : true),
    };
  },

  /**
   * Creates a client account. Sends only fields declared by the backend DTO
   * (ValidationPipe forbidNonWhitelisted rejects segment/businessName/acquisitionSource).
   */
  async register(payload: RegisterPayload): Promise<UserProfile> {
    const body = {
      email: payload.email,
      fullName: payload.fullName,
      phoneE164: payload.phoneE164,
      dateOfBirth: payload.dateOfBirth,
    };
    const res = await apiClient.post<ApiAuthSuccess>('/auth/register', body, { auth: false });
    return storeSession(res);
  },

  /** The signed-in user, or null when there is no valid session. */
  async me(): Promise<UserProfile | null> {
    try {
      const user = await apiClient.get<ApiUser>('/auth/me');
      return mapUser(user);
    } catch {
      return null;
    }
  },

  async logout(): Promise<void> {
    const refreshToken = tokenStore.refresh;
    const accessToken = tokenStore.access;
    const headers: Record<string, string> = {};
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    try {
      await apiClient.post('/auth/logout', refreshToken ? { refreshToken } : {}, { auth: false, headers });
    } catch {
      /* the token is cleared locally either way */
    } finally {
      tokenStore.clear();
    }
  },

  async logoutAll(): Promise<void> {
    try {
      await apiClient.post('/auth/logout-all');
    } finally {
      tokenStore.clear();
    }
  },

  hasSession(): boolean {
    return Boolean(tokenStore.access || tokenStore.refresh);
  },
};
