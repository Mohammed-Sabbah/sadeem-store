'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Clock, MessageCircle, RefreshCw, Store, XCircle, ArrowRight } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { merchantService } from '@/features/merchant/services/merchant.service';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';
import { resolveRegionAndCity } from '@/shared/lib/geolocation';
import { SITE_BRAND } from '@/config/siteConfig';
import type { StoreProfile } from '@/features/merchant/types/merchant.types';

function MerchantPendingApprovalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get('status');
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { regions } = useRegionCatalog();
  const [store, setStore] = useState<StoreProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchStatus = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      const res = await merchantService.getStoreProfile();
      if (res.success && res.data) {
        setStore(res.data);
        if (res.data.approveStatus === 'approved') {
          router.replace('/merchant/dashboard');
          return;
        }
      } else {
        setStore(null);
      }
    } catch {
      setStore(null);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setStore(null);
      setIsLoading(false);
      return;
    }
    void fetchStatus();
  }, [authLoading, isAuthenticated, fetchStatus]);

  if (authLoading || isLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center py-20 text-center font-almarai">
        <div className="w-8 h-8 border-2 border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-bold text-[var(--brand-muted)] m-0">
          جارٍ التحقق من حالة الطلب...
        </p>
      </div>
    );
  }

  const isRejected = store?.approveStatus === 'rejected' || (!store && statusParam === 'rejected');
  const resolvedLocation = store?.address
    ? resolveRegionAndCity(store.address.governorate, store.address.city, regions)
    : null;

  const whatsappText = store?.name
    ? `مرحباً فريق ${SITE_BRAND.name}، أود الاستفسار عن حالة طلب تفعيل المتجر: ${store.name}`
    : `مرحباً فريق ${SITE_BRAND.name}، أود الاستفسار عن حالة طلب تسجيل المتجر.`;

  return (
    <div className="max-w-xl mx-auto py-8 sm:py-14 px-4 text-right font-almarai">
      <div className="mb-5 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand-muted)] hover:text-[var(--brand-dark)] no-underline transition-colors"
        >
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          <span>العودة إلى {SITE_BRAND.name}</span>
        </Link>

        {isAuthenticated && (
          <button
            type="button"
            onClick={() => void fetchStatus(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand-primary-hover)] hover:underline bg-transparent border-0 p-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isRefreshing ? 'جارٍ التحديث...' : 'تحديث الحالة'}</span>
          </button>
        )}
      </div>

      <section className="bg-[var(--brand-surface)] rounded-2xl border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] overflow-hidden">
        <div className="p-6 sm:p-8 space-y-5">
          {/* Status Header */}
          <div className="flex items-start gap-4">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                isRejected
                  ? 'bg-[var(--brand-rose-soft)] text-[var(--brand-rose)] border-[var(--brand-rose-border)]'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {isRejected ? (
                <XCircle className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Clock className="w-5 h-5" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <span
                className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                  isRejected
                    ? 'bg-[var(--brand-rose-soft)] text-[var(--brand-rose)] border-[var(--brand-rose-border)]'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {isRejected ? 'تم رفض الطلب' : 'بانتظار مراجعة الإدارة'}
              </span>

              <h1 className="font-alexandria text-lg sm:text-xl font-bold text-[var(--brand-dark)] m-0 pt-0.5">
                {isRejected
                  ? 'تعذر اعتماد المتجر بالبيانات الحالية'
                  : 'طلب تسجيل المتجر قيد المراجعة'}
              </h1>
            </div>
          </div>

          <p className="text-[13px] text-[var(--brand-muted)] m-0 leading-relaxed">
            {isRejected
              ? 'يرجى التواصل مع فريق العمليات لمراجعة سبب الرفض وتحديث البيانات المطلوبة.'
              : 'تم استلام طلبك بنجاح وتأكيد رقم الجوال. يراجع فريق الإدارة بيانات المتجر والموقع حالياً، وسيتم تفعيل لوحة التحكم فور الموافقة.'}
          </p>

          {/* Real Store Details (only when fetched from backend) */}
          {store && (
            <div className="rounded-xl bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] p-4">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--brand-dark)] mb-3">
                <Store className="w-4 h-4 text-[var(--brand-primary)]" aria-hidden="true" />
                <span>بيانات المتجر المسجل</span>
              </div>

              <dl className="m-0 divide-y divide-[var(--brand-border)] text-xs">
                <div className="flex items-center justify-between gap-3 py-2 first:pt-0">
                  <dt className="text-[var(--brand-muted)]">الاسم التجاري</dt>
                  <dd className="m-0 font-bold text-[var(--brand-dark)]">{store.name}</dd>
                </div>

                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-[var(--brand-muted)]">نوع النشاط</dt>
                  <dd className="m-0 font-bold text-[var(--brand-dark)]">
                    {store.storeType === 'restaurant' ? 'مطعم / وجبات سريعة' : 'متجر عام'}
                  </dd>
                </div>

                {resolvedLocation && (
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[var(--brand-muted)]">الموقع</dt>
                    <dd className="m-0 font-bold text-[var(--brand-dark)]">
                      {resolvedLocation.regionName} · {resolvedLocation.cityName}
                    </dd>
                  </div>
                )}

                {store.address?.detailedAddress && (
                  <div className="flex items-start justify-between gap-3 py-2 last:pb-0">
                    <dt className="text-[var(--brand-muted)] shrink-0">العنوان</dt>
                    <dd className="m-0 font-medium text-[var(--brand-dark)] text-left">
                      {store.address.detailedAddress}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {/* Actions */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {SITE_BRAND.supportWhatsappNumber && (
              <a
                href={`https://wa.me/${SITE_BRAND.supportWhatsappNumber}?text=${encodeURIComponent(whatsappText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold no-underline transition-colors flex-1"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>التواصل مع الإدارة عبر واتساب</span>
              </a>
            )}

            {!isAuthenticated && (
              <Link
                href="/auth/login?redirect=/merchant/dashboard"
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[var(--radius-btn)] bg-[var(--brand-surface-alt)] hover:bg-[var(--brand-border)]/40 border border-[var(--brand-border)] text-[var(--brand-dark)] text-xs font-bold no-underline transition-colors"
              >
                تسجيل الدخول مجدداً
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function MerchantPendingApprovalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex flex-col items-center justify-center py-20 text-center font-almarai">
          <div className="w-8 h-8 border-2 border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-xs font-bold text-[var(--brand-muted)] m-0">
            جارٍ التحقق من حالة الطلب...
          </p>
        </div>
      }
    >
      <MerchantPendingApprovalContent />
    </Suspense>
  );
}
