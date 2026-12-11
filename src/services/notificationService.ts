/* In-app notifications. */
import type { NotificationCategory, NotificationItem } from '../types';
import { apiClient } from './apiClient';
import { mapNotification } from './mappers';
import type { ApiNotificationList } from './types';

export interface NotificationPage {
  notifications: NotificationItem[];
  unreadCount: number;
  total: number;
}

export const notificationService = {
  async list(params: { category?: NotificationCategory; page?: number; limit?: number } = {}): Promise<NotificationPage> {
    const q = new URLSearchParams();
    if (params.category) q.set('category', params.category);
    q.set('page', String(params.page ?? 1));
    q.set('limit', String(params.limit ?? 50));
    const res = await apiClient.get<ApiNotificationList>(`/notifications?${q.toString()}`);
    return {
      notifications: (res.notifications ?? []).map(mapNotification),
      unreadCount: res.unreadCount ?? 0,
      total: res.total ?? 0,
    };
  },

  async markAsRead(id: string): Promise<void> {
    await apiClient.patch(`/notifications/${encodeURIComponent(id)}/read`);
  },

  async markAllAsRead(): Promise<void> {
    await apiClient.patch('/notifications/read-all');
  },
};
