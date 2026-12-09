import type { AdminNavItem } from '../types/admin.types';

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    id: 'overview',
    label: 'الرئيسية',
    href: '/admin',
    status: 'active',
  },
  {
    id: 'orders',
    label: 'الطلبات والتوصيل',
    href: '/admin/orders',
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
];
