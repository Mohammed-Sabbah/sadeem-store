'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { InfluencerDashboard } from '@/features/influencer/InfluencerDashboard';

export default function InfluencerPage() {
  const { user, isLoading } = useAuth();
  return <main dir="rtl" className="mx-auto max-w-4xl space-y-5 px-4 py-8 pb-28 font-almarai text-brand-dark">
    <Link href="/account" className="text-sm font-bold text-brand-trust">العودة إلى حسابي</Link>
    <h1 className="text-2xl font-black">مكافآت صانع المحتوى</h1>
    {isLoading ? <p>جارٍ التحميل…</p> : user?.isInfluencer
      ? <InfluencerDashboard key={user.id} userId={user.id} />
      : <p role="alert">هذه الصفحة متاحة لصنّاع المحتوى فقط.</p>}
  </main>;
}
