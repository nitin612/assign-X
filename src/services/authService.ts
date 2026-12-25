/* Authentication: email OTP sign-in, password sign-in with 2FA, password reset, cross-surface identity check, registration, and sign-out. */
import type { UserProfile } from '../types';
import { ApiError, apiClient, tokenStore } from './apiClient';
import { mapUser, toApiSegment } from './mappers';
import { LEGAL_VERSIONS } from '../lib/legal';
import type {
  ApiAuthSuccess,
  ApiCheckIdentityResponse,
  ApiLoginBody,
  ApiLoginResponse,
  ApiOtpPurpose,
  ApiTwoFactorValidateBody,
  ApiRegisterBody,
  ApiSignupBody,
  ApiUser,
  ApiVerifyCodeResponse,
  IdentityCheck,
  RegisterPayload,
} from './types';

export type CodeResult =
  | { kind: 'signed_in'; user: UserProfile }
  | { kind: 'needs_registration'; email: string; signupToken?: string }
  /** The email belongs to a doer or staff account. Its session is revoked straight away. */
  | { kind: 'wrong_surface' };

/** Plain copy when the backend cannot create an account yet (AXN-02, AUTH-002 / SUB-004). */
export const SIGNUP_UNAVAILABLE_COPY =
  "We can't create new accounts just yet. Your answers are saved on this device. Please try again later, or contact support.";

/** Result of a password sign-in or of its 2FA step. */
export type PasswordSignInResult =
  | { kind: 'signed_in'; user: UserProfile }
  | { kind: 'two_factor'; email: string; tempToken: string }
  /** The account belongs to a doer or staff member. No session is kept. */
  | { kind: 'wrong_surface' };

const IDENTITY_CHECK_FAILED_COPY = "We couldn't check this email right now. Please try again.";

function storeSession(res: ApiAuthSuccess): UserProfile {
  tokenStore.set(res);
  return mapUser(res.user);
}

/** Revokes a session the client app must not keep (a doer or staff account signed in through AssignX). */
async function discardSession(tokens: { accessToken?: string; refreshToken?: string }): Promise<void> {
  const headers: Record<string, string> = {};
  if (tokens.accessToken) headers.Authorization = `Bearer ${tokens.accessToken}`;
  try {
    await apiClient.post('/auth/logout', tokens.refreshToken ? { refreshToken: tokens.refreshToken } : {}, {
      auth: false,
      headers,
    });
  } catch {
    /* nothing was stored, so there is nothing more to clear */
  }
}

/** Reads a check-identity answer. Both today's shape and the AUTH-002 shape are understood. Anything else fails closed. */
export function readIdentityCheck(res: ApiCheckIdentityResponse | null | undefined): IdentityCheck {
  if (!res || typeof res.available !== 'boolean') {
    throw new ApiError(IDENTITY_CHECK_FAILED_COPY, 0, 'server');
  }
  if (res.available) return { conflict: false, existingClient: false };
  if (res.reason === 'cross_surface') return { conflict: true, existingClient: false };
  if (res.reason === 'same_surface') return { conflict: false, existingClient: true };
  if (typeof res.registeredRole === 'string' && res.registeredRole.trim()) {
    const isClient = res.registeredRole.trim().toUpperCase() === 'CLIENT';
    return { conflict: !isClient, existingClient: isClient };
  }
  // `available: false` with no role and no reason: we cannot tell which surface it is on.
  throw new ApiError(IDENTITY_CHECK_FAILED_COPY, 0, 'server');
}

/** Keeps a CLIENT session, or revokes any other role's session and reports the wrong surface. */
async function keepClientSession(res: ApiAuthSuccess): Promise<PasswordSignInResult> {
  if (!res?.user || typeof res.user.role !== 'string') {
    throw new ApiError("We couldn't sign you in. Please try again.", 0, 'server');
  }
  if (res.user.role.toUpperCase() !== 'CLIENT') {
    await discardSession({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    return { kind: 'wrong_surface' };
  }
  return { kind: 'signed_in', user: storeSession(res) };
}

/** LoginDto `expectedRole` makes the backend answer 401 "This portal is restricted to CLIENT accounts..." for other roles. */
function isWrongRoleError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401 && /restricted to/i.test(err.message);
}

function isPasswordRequiredError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 400 && err.messages.some((m) => /password/i.test(m));
}

export const authService = {
  /** Sends a 6-digit code to the email address. */
  async requestCode(email: string, purpose: ApiOtpPurpose = 'LOGIN'): Promise<void> {
    await apiClient.post('/auth/request-code', { email, purpose }, { auth: false });
  },

  /**
   * Checks the emailed code. Signs in a CLIENT account, refuses any other role, or asks for registration.
   * Today verify-code signs in any existing user, whatever the surface (AUTH-002 item 1), so the role is checked here.
   */
  async verifyCode(email: string, code: string, purpose: ApiOtpPurpose = 'LOGIN'): Promise<CodeResult> {
    const res = await apiClient.post<ApiVerifyCodeResponse>('/auth/verify-code', { email, code, purpose }, { auth: false });
    if (!res.userExists) {
      return { kind: 'needs_registration', email: res.email ?? email, signupToken: res.signupToken };
    }
    if (!res.user || typeof res.user.role !== 'string') {
      throw new ApiError("We couldn't sign you in. Please try again.", 0, 'server');
    }
    if (res.user.role.toUpperCase() !== 'CLIENT') {
      await discardSession({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      return { kind: 'wrong_surface' };
    }
    return { kind: 'signed_in', user: storeSession(res as ApiAuthSuccess) };
  },

  /**
   * Email and password (POST /auth/login). Sends only LoginDto fields.
   * `expectedRole: 'CLIENT'` has the backend refuse doer and staff accounts; the role is checked again here.
   */
  async login(input: { email: string; password: string; rememberMe?: boolean }): Promise<PasswordSignInResult> {
    const body: ApiLoginBody = {
      email: input.email,
      password: input.password,
      rememberMe: input.rememberMe !== false,
      expectedRole: 'CLIENT',
    };
    let res: ApiLoginResponse;
    try {
      res = await apiClient.post<ApiLoginResponse>('/auth/login', body, { auth: false });
    } catch (err) {
      if (isWrongRoleError(err)) return { kind: 'wrong_surface' };
      throw err;
    }
    if ('requires2FA' in res && res.requires2FA) {
      return { kind: 'two_factor', email: res.email || input.email, tempToken: res.tempToken };
    }
    return keepClientSession(res as ApiAuthSuccess);
  },

  /** Second step of a 2FA sign-in. `tempToken` comes from login() and lasts 5 minutes. */
  async validate2FA(input: ApiTwoFactorValidateBody): Promise<PasswordSignInResult> {
    const body: ApiTwoFactorValidateBody = { email: input.email, code: input.code, tempToken: input.tempToken };
    const res = await apiClient.post<ApiAuthSuccess>('/auth/2fa/validate', body, { auth: false });
    return keepClientSession(res);
  },

  /** Emails a reset link. The backend answers the same whether or not the account exists. */
  async forgotPassword(email: string): Promise<void> {
    await apiClient.post('/auth/forgot-password', { email }, { auth: false });
  },

  /** Sets a new password with the token from the reset link. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    await apiClient.post('/auth/reset-password', { token, newPassword }, { auth: false });
  },

  /**
   * Is this email or E.164 phone registered on another surface (doer or staff)?
   * Throws when the check fails or the answer is unreadable, so callers fail closed.
   */
  async checkIdentity(input: { email?: string; phoneE164?: string }): Promise<IdentityCheck> {
    const res = await apiClient.post<ApiCheckIdentityResponse>('/auth/check-identity', input, { auth: false });
    return readIdentityCheck(res);
  },

  /**
   * Creates a client account.
   * - With an AUTH-002 signup token: `POST /auth/signup` with the ticket body.
   * - Without one (backend today): `POST /auth/register` with the RegisterDto fields the app has.
   *   RegisterDto still requires `password` (AXN-02), so this returns a 400 until AUTH-002 / SUB-004 land.
   *   That 400 is shown as plain "not available yet" copy, never a fake success.
   */
  async register(payload: RegisterPayload, opts: { signupToken?: string } = {}): Promise<UserProfile> {
    if (opts.signupToken) {
      const body: ApiSignupBody = {
        fullName: payload.fullName,
        phoneE164: payload.phoneE164,
        ...(payload.notOnWhatsapp ? {} : { whatsappE164: payload.phoneE164 }),
        dateOfBirth: payload.dateOfBirth,
        ...(payload.timezone ? { timezone: payload.timezone } : {}),
        termsVersion: LEGAL_VERSIONS.terms,
        privacyVersion: LEGAL_VERSIONS.privacy,
      };
      const res = await apiClient.post<{ user: ApiUser }>('/auth/signup', body, {
        auth: false,
        headers: { Authorization: `Signup ${opts.signupToken}` },
      });
      return mapUser(res.user);
    }

    const body: ApiRegisterBody = {
      email: payload.email,
      fullName: payload.fullName,
      phoneE164: payload.phoneE164,
      dateOfBirth: payload.dateOfBirth,
    };
    const segment = toApiSegment(payload.segment);
    if (segment) body.segment = segment;
    if (payload.businessName) body.businessName = payload.businessName;
    if (payload.acquisitionSource) body.acquisitionSource = payload.acquisitionSource;
    // RegisterDto on main accepts both; send explicit boolean when collected by the form.
    if (typeof payload.notOnWhatsapp === 'boolean') body.notOnWhatsapp = payload.notOnWhatsapp;
    if (payload.timezone) body.timezone = payload.timezone;

    try {
      const res = await apiClient.post<ApiAuthSuccess>('/auth/register', body, { auth: false });
      return storeSession(res);
    } catch (err) {
      if (isPasswordRequiredError(err)) {
        throw new ApiError(SIGNUP_UNAVAILABLE_COPY, 400, 'unavailable', [SIGNUP_UNAVAILABLE_COPY]);
      }
      throw err;
    }
  },

  /** The signed-in user, or null when there is no valid session. */
  async me(): Promise<UserProfile | null> {
    try {
      const user = await apiClient.get<ApiUser>('/auth/me');
      // A doer or staff session must never open the client app (PRD 3.1).
      if (typeof user?.role !== 'string' || user.role.toUpperCase() !== 'CLIENT') {
        tokenStore.clear();
        return null;
      }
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

  /** AUTH-004. Clears local tokens only when the server confirms every session is revoked. */
  async logoutAll(): Promise<void> {
    await apiClient.post('/auth/logout-all');
    tokenStore.clear();
  },

  hasSession(): boolean {
    return Boolean(tokenStore.access || tokenStore.refresh);
  },
};
