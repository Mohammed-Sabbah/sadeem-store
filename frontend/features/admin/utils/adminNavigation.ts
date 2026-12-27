import type { AdminNavItem } from '../types/admin.types';

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    id: 'overview',
    label: 'الرئيسية',
    href: '/admin',
    status: 'active',
  },
  {
    id: 'delivery',
    label: 'لوحة التوصيل',
    href: '/admin/delivery',
    status: 'active',
  },
  {
    id: 'deliveryArchive',
    label: 'سجل التوصيل',
    href: '/admin/delivery/archive',
    status: 'active',
  },
  {
    id: 'orders',
    label: 'الطلبات',
    href: '/admin/orders',
    status: 'active',
  },
  {
    id: 'returns',
    label: 'الاستبدال والترجيع',
    href: '/admin/returns',
    status: 'active',
  },
  {
    id: 'stores',
    label: 'المتاجر',
    href: '/admin/stores',
    status: 'active',
  },
  {
    id: 'products',
    label: 'المنتجات',
    href: '/admin/products',
    status: 'active',
  },
  {
    id: 'categories',
    label: 'الأقسام والفئات',
    href: '/admin/categories',
    status: 'active',
  },
  {
    id: 'wallet',
    label: 'المحفظة والمالية',
    href: '/admin/wallet',
    status: 'active',
  },
  {
    id: 'paymentAccounts',
    label: 'حسابات الدفع',
    href: '/admin/payment-accounts',
    status: 'active',
  },
  { id: 'coupons', label: 'أكواد الخصم', href: '/admin/coupons', status: 'active' },
  { id: 'influencers', label: 'صنّاع المحتوى', href: '/admin/influencers', status: 'active' },
  {
    id: 'couriers',
    label: 'مناديب التوصيل',
    href: '/admin/couriers',
    status: 'active',
  },
  {
    id: 'customers',
    label: 'الزبائن',
    href: '/admin/customers',
    status: 'active',
  },
  {
    id: 'logistics',
    label: 'المناطق والمراكز',
    href: '/admin/logistics',
    status: 'active',
  },
  {
    id: 'notifications',
    label: 'الإشعارات التسويقية',
    href: '/admin/notifications',
    status: 'active',
  },
  {
    id: 'settings',
    label: 'إعدادات المنصة',
    href: '/admin/settings',
    status: 'active',
  },
  {
    id: 'auditLogs',
    label: 'سجل الرقابة',
    href: '/admin/audit-logs',
    status: 'active',
  },
];
