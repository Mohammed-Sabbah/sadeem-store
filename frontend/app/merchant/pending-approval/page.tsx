'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { merchantService } from '@/features/merchant/services/merchant.service';
import { SITE_BRAND } from '@/config/siteConfig';
import type { StoreProfile } from '@/features/merchant/types/merchant.types';

export default function MerchantPendingApprovalPage() {
  const router = useRouter();
  const [store, setStore] = useState<StoreProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchStatus = async () => {
    setIsLoading(true);
    try {
      const res = await merchantService.getStoreProfile();
      if (res.data) {
        setStore(res.data);
        if (res.data.approveStatus === 'approved') {
          router.replace('/merchant/dashboard');
          return;
        }
      }
    } catch (err) {
      console.error('Failed fetching store status:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchStatus();
  }, []);

  const handleSimulateApproval = () => {
    const updated = merchantService.updateLocalStoreApproval('approved');
    setStore(updated);
    router.replace('/merchant/dashboard');
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center font-almarai">
        <div className="w-10 h-10 border-2 border-brand-primary border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-xs font-bold text-brand-muted">جارٍ التحقق من حالة اعتماد متجرك...</p>
      </div>
    );
  }

  const isRejected = store?.approveStatus === 'rejected';

  return (
    <div className="max-w-4xl mx-auto py-6 sm:py-12 px-4 text-right font-almarai">
      {/* Dev Mode Helper Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-brand-primary-soft border border-brand-primary-border rounded-[12px] px-4 py-2.5 mb-6 text-xs text-brand-primary-hover">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-brand-primary" />
          <span className="font-bold">
            هذه الشاشة مخصصة للمتاجر التي لم يتم اعتمادها بعد (Pending Approval).
          </span>
        </div>
        <button
          type="button"
          onClick={handleSimulateApproval}
          className="font-black px-3 py-1.5 rounded-[8px] bg-brand-primary text-white hover:bg-brand-primary-hover transition-colors cursor-pointer text-[11px] border-0"
          title="خاص بالمطورين والمدققين لاعتماد المتجر والدخول الفوري للداشبورد"
        >
          ⚡ تفعيل واعتماد المتجر فوراً (Dev Mode)
        </button>
      </div>

      {/* Main Status Container */}
      <div className="bg-brand-surface rounded-[16px] border border-brand-border shadow-card overflow-hidden">
        {/* Top Status Banner */}
        <div className="p-6 sm:p-10 border-b border-brand-border bg-gradient-to-b from-brand-bg/70 to-brand-surface">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-start gap-4 sm:gap-5">
              <div
                className={`w-14 h-14 rounded-[14px] flex items-center justify-center shrink-0 text-xl font-black border ${
                  isRejected
                    ? 'bg-brand-rose-soft text-brand-rose border-brand-rose-border'
                    : 'bg-brand-primary-soft text-brand-primary border-brand-primary-border'
                }`}
              >
                {isRejected ? '✕' : '⏳'}
              </div>

              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span
                    className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border ${
                      isRejected
                        ? 'bg-brand-rose-soft text-brand-rose border-brand-rose-border'
                        : 'bg-brand-primary-soft text-brand-primary-hover border-brand-primary-border'
                    }`}
                  >
                    {isRejected ? 'طلب غير مكتمل' : 'قيد المراجعة والمطابقة الميدانية'}
                  </span>
                  <span className="text-[11px] text-brand-muted">•</span>
                  <span className="text-[11px] font-bold text-brand-muted">المحافظة الوسطى</span>
                </div>

                <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-brand-dark m-0 tracking-tight">
                  {isRejected
                    ? 'اعتذار عن قبول المتجر حالياً'
                    : 'طلب انضمام متجرك قيد التدقيق التشغيلي'}
                </h1>
                <p className="text-xs sm:text-sm text-brand-muted mt-1.5 m-0 leading-relaxed max-w-xl">
                  {isRejected
                    ? 'يرجى مراجعة فريق العمليات لتعديل بيانات المتجر أو التأكد من النطاق الجغرافي داخل المحافظة الوسطى.'
                    : 'يقوم فريق عمليات سَدِيم بمراجعة تفاصيل المحل وجدولة نقطة الاستلام ضمن مسارات المندوبين.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={fetchStatus}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 text-xs font-bold rounded-[8px] border border-brand-border bg-brand-surface hover:bg-brand-bg text-brand-dark transition-colors cursor-pointer shrink-0"
            >
              <span>تحديث الحالة</span>
              <span>↻</span>
            </button>
          </div>
        </div>

        {/* Store Summary Strip */}
        <div className="px-6 sm:px-10 py-5 bg-brand-bg/60 border-b border-brand-border">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-brand-muted block mb-0.5 font-bold">اسم المتجر المسجل:</span>
              <strong className="text-brand-dark font-black text-sm">{store?.name || 'متجر مسجل'}</strong>
            </div>

            <div>
              <span className="text-brand-muted block mb-0.5 font-bold">النطاق والمدينة:</span>
              <strong className="text-brand-dark font-bold">
                {store?.address?.city || 'غير محدد'}
              </strong>
            </div>

            <div>
              <span className="text-brand-muted block mb-0.5 font-bold">نقطة الاستلام والـ GPS:</span>
              <span className="font-mono text-[11px] text-brand-dark bg-brand-surface px-2 py-0.5 rounded-[6px] border border-brand-border inline-block">
                {typeof store?.address?.coordinates?.lat === 'number' && typeof store?.address?.coordinates?.lng === 'number'
                  ? `${store.address.coordinates.lat.toFixed(4)}, ${store.address.coordinates.lng.toFixed(4)}`
                  : 'معتمدة على الخريطة'}
              </span>
            </div>
          </div>
        </div>

        {/* 3-Step Operations Progress */}
        <div className="p-6 sm:p-10 space-y-6">
          <h2 className="font-alexandria text-sm font-bold text-brand-dark m-0">
            مراحل تدقيق وتفعيل متجرك على منصة سَدِيم:
          </h2>

          <div className="space-y-4">
            <div className="flex items-start gap-4 p-4 rounded-[12px] bg-brand-trust-soft border border-brand-trust-border">
              <div className="w-7 h-7 rounded-full bg-brand-trust text-white flex items-center justify-center text-xs font-black shrink-0 mt-0.5">
                ✓
              </div>
              <div>
                <h3 className="text-xs font-black text-brand-dark m-0 mb-0.5">
                  1. استلام الطلب وتأكيد الحدود الجغرافية
                </h3>
                <p className="text-[11px] text-brand-muted m-0 leading-relaxed">
                  تم التحقق آلياً من تواجد المتجر داخل المحافظة الوسطى (مركز التوزيع والربط الميداني لشبكة سَدِيم).
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-[12px] bg-brand-primary-soft border border-brand-primary-border">
              <div className="w-7 h-7 rounded-full bg-brand-primary text-white flex items-center justify-center text-xs font-black shrink-0 mt-0.5 animate-pulse">
                2
              </div>
              <div>
                <h3 className="text-xs font-black text-brand-dark m-0 mb-0.5">
                  2. مطابقة نقطة الاستلام مع مسارات المندوبين
                </h3>
                <p className="text-[11px] text-brand-muted m-0 leading-relaxed">
                  يراجع فريق الإدارة بيانات المتجر لتجهيز مسارات استلام الطلبيات من المتجر.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-[12px] bg-brand-bg border border-brand-border opacity-75">
              <div className="w-7 h-7 rounded-full bg-brand-border text-brand-muted flex items-center justify-center text-xs font-black shrink-0 mt-0.5">
                3
              </div>
              <div>
                <h3 className="text-xs font-black text-brand-dark m-0 mb-0.5">
                  3. فتح لوحة التاجر وبدء البيع فورياً
                </h3>
                <p className="text-[11px] text-brand-muted m-0 leading-relaxed">
                  بمجرد اعتماد المتجر، ستتمكن تلقائياً من الوصول إلى لوحة الكتالوج وإدارة المنتجات والمخزون.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Support Strip */}
        <div className="px-6 sm:px-10 py-5 bg-brand-bg/60 border-t border-brand-border flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-brand-muted">
            تحتاج مساعدة أو متابعة الطلب؟{' '}
          <a
            href={`https://wa.me/${SITE_BRAND.supportWhatsappNumber}?text=${encodeURIComponent(`مرحباً فريق سَدِيم، أرجو متابعة تفعيل متجري: ${store?.name || ''}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-brand-primary hover:underline"
          >
            تواصل مع الإدارة عبر واتساب
          </a>
          </div>

          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[44px] text-xs font-bold text-brand-dark hover:text-brand-primary bg-brand-surface border border-brand-border px-4 rounded-[8px] no-underline transition-colors"
          >
            تصفح المتجر كمتسوق ↗
          </Link>
        </div>
      </div>
    </div>
  );
}
