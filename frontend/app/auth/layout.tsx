'use client';

import React, { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { resolvePostAuthDestination } from '@/features/auth/utils/authRedirect';

function AuthPagesGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isAuthenticated, isLoading } = useAuth();
  const redirectParam = searchParams.get('redirect');

  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    router.replace(resolvePostAuthDestination(user?.role, redirectParam));
  }, [isLoading, isAuthenticated, user?.role, redirectParam, router]);

  if (isLoading || isAuthenticated) {
    return <BrandLoader fullScreen label="جارٍ التحقق من الجلسة..." />;
  }

  return <>{children}</>;
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<BrandLoader fullScreen label="جارٍ التحقق من الجلسة..." />}>
      <AuthPagesGuard>{children}</AuthPagesGuard>
    </Suspense>
  );
}
