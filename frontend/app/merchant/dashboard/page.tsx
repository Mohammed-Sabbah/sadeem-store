'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { ApiError } from '@/shared/lib/coreApi';
import {
  useMerchantProfileQuery,
  useMerchantDashboardQuery,
  useMerchantCollectingQueueQuery,
} from '@/features/merchant/queries/useMerchantQueries';
import type { MerchantDashboardPeriod } from '@/features/merchant/schemas/merchant.schemas';
import MerchantHomeView, { MerchantHomePeriodHeader } from '@/features/merchant/components/MerchantHomeView';
import DashboardLoading from './loading';
import { MerchantPushSettings } from '@/features/notifications/components/MerchantPushSettings';

export default function MerchantDashboardPage() {
  const router = useRouter();
  const profileQuery = useMerchantProfileQuery();
  const store = profileQuery.data;
  const isApproved = store?.approveStatus === 'approved';
  const [period, setPeriod] = useState<MerchantDashboardPeriod>('last7Days');

  const dashboardQuery = useMerchantDashboardQuery(period, Boolean(isApproved));
  const queueQuery = useMerchantCollectingQueueQuery(5, Boolean(isApproved));

  useEffect(() => {
    if (profileQuery.isError && profileQuery.error instanceof ApiError && profileQuery.error.status === 404) {
      router.replace('/merchant/join');
      return;
    }
    if (!profileQuery.isLoading && store && store.approveStatus !== 'approved') {
      router.replace('/merchant/pending-approval');
    }
  }, [profileQuery.isError, profileQuery.error, profileQuery.isLoading, store, router]);

  if (profileQuery.isLoading) {
    return <DashboardLoading />;
  }

  if (profileQuery.isError) {
    if (profileQuery.error instanceof ApiError && profileQuery.error.status === 404) {
      return <DashboardLoading />;
    }
    return (
      <div className="max-w-md mx-auto py-16 text-center font-almarai space-y-4">
        <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--rose)]">
          <AlertCircle className="w-5 h-5" aria-hidden="true" />
          <span>تعذر تحميل بيانات المتجر</span>
        </div>
        <p className="text-xs text-[var(--muted)] m-0">
          {profileQuery.error instanceof Error ? profileQuery.error.message : 'تحقق من الاتصال بالخادم وحاول مجدداً.'}
        </p>
        <button
          type="button"
          onClick={() => void profileQuery.refetch()}
          className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-[8px] bg-[var(--primary)] hover:bg-[var(--hover)] text-[var(--palette-on-primary)] text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>إعادة المحاولة</span>
        </button>
      </div>
    );
  }

  if (!store || store.approveStatus !== 'approved') {
    return <DashboardLoading />;
  }

  return (
    <div className="space-y-5 font-almarai text-right">
      <MerchantHomePeriodHeader period={period} onPeriodChange={setPeriod} />
      <MerchantPushSettings />
      {dashboardQuery.data ? (
        <MerchantHomeView
          overview={dashboardQuery.data}
          isRestaurantStore={store.storeType === 'restaurant'}
          queue={queueQuery.data ?? []}
          isQueueLoading={queueQuery.isLoading}
          isQueueError={queueQuery.isError}
          onRetryQueue={() => void queueQuery.refetch()}
          period={period}
        />
      ) : dashboardQuery.isError ? (
        <div className="max-w-md mx-auto py-16 text-center space-y-4">
          <div role="alert" className="inline-flex items-center gap-2 text-sm font-bold text-[var(--rose)]">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
            <span>تعذر تحميل ملخص الرئيسية</span>
          </div>
          <p className="text-xs text-[var(--muted)] m-0">
            {dashboardQuery.error instanceof Error
              ? dashboardQuery.error.message
              : 'حدث خطأ أثناء جلب مؤشرات المتجر.'}
          </p>
          <button
            type="button"
            onClick={() => void dashboardQuery.refetch()}
            className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-[8px] bg-[var(--primary)] hover:bg-[var(--hover)] text-[var(--palette-on-primary)] text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      ) : (
        <div role="status" className="grid min-h-56 place-items-center rounded-[16px] border border-[var(--border)] bg-[var(--surface)] px-4 text-center text-[13px] text-[var(--muted)]">
          {dashboardQuery.isPaused ? 'بانتظار الاتصال لتحميل ملخص الفترة المختارة' : 'جارٍ تحميل ملخص الفترة المختارة'}
        </div>
      )}
    </div>
  );
}
