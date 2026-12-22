import type { Metadata, Viewport } from 'next';
import React from 'react';
import { DriverGuard } from '@/features/driver/components/DriverGuard';

export const metadata: Metadata = {
  title: 'سَدِيم — بوابة المندوب',
  description: 'تطبيق مناديب التوصيل لمنصة سَدِيم',
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  themeColor: '#0D1230',
  width: 'device-width',
  initialScale: 1,
};

export default function DriverLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DriverGuard>{children}</DriverGuard>;
}
