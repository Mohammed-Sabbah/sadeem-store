import React from 'react';
import type { Metadata } from 'next';
import { AdminShell } from '@/features/admin/components/AdminShell';

export const metadata: Metadata = {
  title: 'لوحة الإدارة | سَدِيم',
  description: 'لوحة إدارة المتاجر والطلبيات والحسابات في منصة سَدِيم',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminShell>{children}</AdminShell>;
}
