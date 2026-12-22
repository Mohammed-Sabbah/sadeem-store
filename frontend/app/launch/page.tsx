'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useAuth } from '@/context/AuthContext';
import { resolvePostAuthDestination } from '@/features/auth/utils/authRedirect';

export default function LaunchPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) router.replace(resolvePostAuthDestination(user?.role));
  }, [isLoading, user?.role, router]);

  return <BrandLoader fullScreen label="جارٍ فتح سَدِيم..." />;
}
