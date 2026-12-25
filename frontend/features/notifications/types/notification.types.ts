export type NotificationType =
  | 'DELIVERY_TASK_ASSIGNED'
  | 'DELIVERY_TASK_CANCELLED'
  | 'STORE_NEW_ORDER'
  | 'ADMIN_NEW_DEPOSIT'
  | 'ADMIN_NEW_WITHDRAWAL'
  | 'ADMIN_TASK_FAILED'
  | 'PROMO_CAMPAIGN';

export type NotificationReferenceModel = 'DeliveryTask' | 'Order' | 'Transaction' | 'Promo';

export interface NotificationReference {
  model: NotificationReferenceModel;
  id: string;
}

export interface AppNotification {
  _id: string;
  type: NotificationType;
  title: string;
  message: string;
  targetUrl?: string;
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
