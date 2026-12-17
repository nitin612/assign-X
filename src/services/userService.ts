/* Profile, notification preferences, sessions, and account deletion. Saved payment methods are not used (Razorpay handles card data). */
import type { LoginEvent, SessionItem, UserProfile } from '../types';
import { apiClient } from './apiClient';
import { mapLoginEvent, mapSession, mapUser } from './mappers';
import type {
  ApiAccountDeleteResponse,
  ApiCompany,
  ApiCreditsSummary,
  ApiLoginHistoryItem,
  ApiNotificationPreferences,
  ApiSession,
  ApiUser,
  CompanyPayload,
  PersonalInfoPayload,
} from './types';

/** Keeps the rows the app can read; one bad row never breaks the list. */
function readRows<T, R>(rows: unknown, map: (row: T) => R, isRow: (row: unknown) => boolean): R[] {
  if (!Array.isArray(rows)) return [];
  const out: R[] = [];
  for (const row of rows) {
    if (!isRow(row)) continue;
    try {
      out.push(map(row as T));
    } catch {
      /* skip the row */
    }
  }
  return out;
}

const hasId = (row: unknown): boolean =>
  typeof row === 'object' && row !== null && typeof (row as { id?: unknown }).id === 'string';

export const userService = {
  /**
   * The signed-in user's profile. The backend also sends a made-up account manager, tier and
   * supervisor count here (FND-008); mapUser drops them.
   */
  async getProfile(): Promise<UserProfile> {
    return mapUser(await apiClient.get<ApiUser>('/users/me'));
  },

  async updatePersonalInfo(payload: PersonalInfoPayload): Promise<UserProfile> {
    const res = await apiClient.put<{ user: ApiUser }>('/users/me/personal-info', payload);
    return mapUser(res.user);
  },

  async getCompany(): Promise<ApiCompany> {
    return apiClient.get<ApiCompany>('/users/me/company');
  },

  async updateCompany(payload: CompanyPayload): Promise<void> {
    await apiClient.put('/users/me/company', payload);
  },

  async getSessions(): Promise<SessionItem[]> {
    const res = await apiClient.get<ApiSession[]>('/users/me/sessions');
    return readRows<ApiSession, SessionItem>(res, mapSession, hasId);
  },

  async revokeSession(sessionId: string): Promise<void> {
    await apiClient.delete(`/users/me/sessions/${encodeURIComponent(sessionId)}`);
  },

  async getNotificationPreferences(): Promise<ApiNotificationPreferences> {
    return apiClient.get<ApiNotificationPreferences>('/users/me/notification-preferences');
  },

  async updateNotificationPreferences(payload: Partial<ApiNotificationPreferences>): Promise<ApiNotificationPreferences> {
    const res = await apiClient.put<{ preferences: ApiNotificationPreferences }>('/users/me/notification-preferences', payload);
    return res.preferences;
  },

  /** AUTH-004 (not built yet). */
  async getLoginHistory(): Promise<LoginEvent[]> {
    const res = await apiClient.get<ApiLoginHistoryItem[]>('/users/me/login-history?limit=20');
    return readRows<ApiLoginHistoryItem, LoginEvent>(res, mapLoginEvent, (row) => hasId(row) && typeof (row as { at?: unknown }).at === 'string');
  },

  /** ACC-002 (not built yet). Soft delete with a 30-day hard delete; 422 ACTIVE_PROJECTS when blocked. */
  async deleteAccount(): Promise<ApiAccountDeleteResponse> {
    return apiClient.post<ApiAccountDeleteResponse>('/users/me/delete', { confirmation: 'DELETE' });
  },

  /** CR-001 (not built yet). Every amount is INR paise. */
  async getCredits(): Promise<ApiCreditsSummary> {
    const res = await apiClient.get<ApiCreditsSummary>('/credits');
    return {
      balanceInrMinor: typeof res?.balanceInrMinor === 'number' ? res.balanceInrMinor : 0,
      displayBalance: res?.displayBalance,
      referral: {
        code: typeof res?.referral?.code === 'string' ? res.referral.code : '',
        link: typeof res?.referral?.link === 'string' ? res.referral.link : '',
        rewardInrMinor: res?.referral?.rewardInrMinor,
      },
      earned: readRows(res?.earned, (r: ApiCreditsSummary['earned'][number]) => r, (r) => hasId(r) && typeof (r as { amountInrMinor?: unknown }).amountInrMinor === 'number'),
      redeemed: readRows(res?.redeemed, (r: ApiCreditsSummary['redeemed'][number]) => r, (r) => hasId(r) && typeof (r as { amountInrMinor?: unknown }).amountInrMinor === 'number'),
    };
  },
};
