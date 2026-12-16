/* Profile, notification preferences, sessions, and account deletion. Saved payment methods are not used (Razorpay handles card data). */
import type { UserProfile } from '../types';
import { apiClient } from './apiClient';
import { mapUser } from './mappers';
import type {
  ApiCompany,
  ApiCreditsSummary,
  ApiLoginHistoryItem,
  ApiNotificationPreferences,
  ApiSession,
  ApiUser,
  CompanyPayload,
  PersonalInfoPayload,
} from './types';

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

  async getSessions(): Promise<ApiSession[]> {
    const res = await apiClient.get<ApiSession[]>('/users/me/sessions');
    return Array.isArray(res) ? res : [];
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

  async getLoginHistory(): Promise<ApiLoginHistoryItem[]> {
    const res = await apiClient.get<ApiLoginHistoryItem[]>('/users/me/login-history');
    return Array.isArray(res) ? res : [];
  },

  async deleteAccount(): Promise<void> {
    await apiClient.delete('/users/me');
  },

  async getCredits(): Promise<ApiCreditsSummary> {
    return apiClient.get<ApiCreditsSummary>('/credits');
  },
};
