'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { DriverShell } from './DriverShell';
import { DriverPwaRegister } from './DriverPwaRegister';

export function DriverGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      router.replace(`/auth/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }

    if (user?.role !== 'courier') {
      router.replace('/');
    }
  }, [isLoading, isAuthenticated, user, pathname, router]);

  if (isLoading) {
    return <BrandLoader fullScreen label="جارٍ التحقق من حساب المندوب..." />;
  }

  if (!isAuthenticated || user?.role !== 'courier') {
    return null;
  }

  return (
    <DriverShell topNotice={<DriverPwaRegister />}>
      {children}
    </DriverShell>
  );
}
