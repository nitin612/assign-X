/* Authentication: email code sign-in, password sign-in with 2FA, refresh and sign-out. */
import type { UserProfile } from '../types';
import { apiClient, tokenStore } from './apiClient';
import { mapUser } from './mappers';
import type {
  ApiAuthSuccess,
  ApiLoginResponse,
  ApiOtpPurpose,
  ApiTwoFactorSetup,
  ApiUser,
  ApiVerifyCodeResponse,
  LoginPayload,
  RegisterPayload,
  TwoFactorValidatePayload,
} from './types';

export type SignInResult =
  | { kind: 'signed_in'; user: UserProfile }
  | { kind: 'two_factor'; email: string; tempToken: string };

export type CodeResult =
  | { kind: 'signed_in'; user: UserProfile }
  | { kind: 'two_factor'; email: string; tempToken: string }
  | { kind: 'needs_registration'; email: string };

function storeSession(res: ApiAuthSuccess): UserProfile {
  tokenStore.set(res);
  return mapUser(res.user);
}

export const authService = {
  /** Email + password. Returns a 2FA challenge when the account has 2FA on. */
  async login(payload: LoginPayload): Promise<SignInResult> {
    const res = await apiClient.post<ApiLoginResponse>('/auth/login', payload, { auth: false });
    if ('requires2FA' in res && res.requires2FA) {
      return { kind: 'two_factor', email: res.email, tempToken: res.tempToken };
    }
    return { kind: 'signed_in', user: storeSession(res as ApiAuthSuccess) };
  },

  /** Second step of a 2FA sign-in. `tempToken` comes from login() and lasts 5 minutes. */
  async validate2FA(payload: TwoFactorValidatePayload): Promise<UserProfile> {
    const res = await apiClient.post<ApiAuthSuccess>('/auth/2fa/validate', payload, { auth: false });
    return storeSession(res);
  },

  /** Sends a 6-digit code to the email address. */
  async requestCode(email: string, purpose: ApiOtpPurpose = 'LOGIN'): Promise<void> {
    await apiClient.post('/auth/request-code', { email, purpose }, { auth: false });
  },

  /** Checks the emailed code. Signs in if the account exists, otherwise asks for registration. */
  async verifyCode(email: string, code: string, purpose: ApiOtpPurpose = 'LOGIN'): Promise<CodeResult> {
    const res = await apiClient.post<ApiVerifyCodeResponse>('/auth/verify-code', { email, code, purpose }, { auth: false });
    if ('requires2FA' in res && res.requires2FA) return { kind: 'two_factor', email: res.email, tempToken: res.tempToken };
    if (res.userExists) return { kind: 'signed_in', user: storeSession(res as ApiAuthSuccess) };
    return { kind: 'needs_registration', email: res.email ?? email };
  },

  /** Creates a client account and signs in. */
  async register(payload: Omit<RegisterPayload, 'role'>): Promise<UserProfile> {
    const res = await apiClient.post<ApiAuthSuccess>('/auth/register', { ...payload, role: 'CLIENT' }, { auth: false });
    return storeSession(res);
  },

  async forgotPassword(email: string): Promise<void> {
    await apiClient.post('/auth/forgot-password', { email }, { auth: false });
  },

  async resetPassword(token: string, newPassword: string): Promise<void> {
    await apiClient.post('/auth/reset-password', { token, newPassword }, { auth: false });
  },

  /** Starts 2FA setup. Draw the QR from `otpAuthUrl` locally; never send it to a third party. */
  async setup2FA(): Promise<ApiTwoFactorSetup> {
    const res = await apiClient.post<ApiTwoFactorSetup>('/auth/2fa/setup');
    return { secret: res.secret, otpAuthUrl: res.otpAuthUrl };
  },

  async enable2FA(code: string): Promise<string[]> {
    const res = await apiClient.post<{ backupCodes?: string[] }>('/auth/2fa/enable', { code });
    return res.backupCodes ?? [];
  },

  /** The signed-in user, or null when there is no valid session. */
  async me(): Promise<UserProfile | null> {
    if (!tokenStore.access && !tokenStore.refresh) return null;
    const user = await apiClient.get<ApiUser>('/auth/me');
    return mapUser(user);
  },

  async logout(): Promise<void> {
    const refreshToken = tokenStore.refresh;
    try {
      if (refreshToken) await apiClient.post('/auth/logout', { refreshToken }, { auth: false });
    } catch {
      /* the token is cleared locally either way */
    } finally {
      tokenStore.clear();
    }
  },

  hasSession(): boolean {
    return Boolean(tokenStore.access || tokenStore.refresh);
  },
};
