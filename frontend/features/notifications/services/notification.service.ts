import { getRequest, patchRequest } from '@/shared/lib/coreApi';
import type {
  MarkNotificationReadData,
  NotificationListData,
  UnreadCountData,
} from '../types/notification.types';

export const notificationService = {
  getNotifications(params?: { limit?: number; cursor?: string }) {
    const query = new URLSearchParams();
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.cursor) query.set('cursor', params.cursor);
    const suffix = query.toString();
    return getRequest<NotificationListData>(
      `/api/notifications${suffix ? `?${suffix}` : ''}`
    );
  },

  getUnreadCount() {
    return getRequest<UnreadCountData>('/api/notifications/unread-count');
  },

  markAsRead(notificationId: string) {
    return patchRequest<MarkNotificationReadData>(
      `/api/notifications/${notificationId}/read`
    );
  },
};
