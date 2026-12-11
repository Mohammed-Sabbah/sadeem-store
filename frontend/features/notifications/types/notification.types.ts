export type NotificationType =
  | 'DELIVERY_TASK_ASSIGNED'
  | 'STORE_NEW_ORDER';

export type NotificationReferenceModel = 'DeliveryTask' | 'Order';

export interface NotificationReference {
  model: NotificationReferenceModel;
  id: string;
}

export interface AppNotification {
  _id: string;
  type: NotificationType;
  title: string;
  message: string;
  reference: NotificationReference;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPagination {
  nextCursor: string | null;
  hasMore: boolean;
}

export interface NotificationListData {
  notifications: AppNotification[];
  pagination: NotificationPagination;
}

export interface UnreadCountData {
  unreadCount: number;
}

export interface MarkNotificationReadData {
  notification: AppNotification;
}
