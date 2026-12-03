import React from 'react';
import { Badge } from '@/components/ui/badge';
import { IconClock, IconPackage, IconShieldCheck } from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';

export function ThreePillarsBanner() {
  return (
    <section
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 py-4 w-full font-almarai"
      aria-label="الشحن الموحد لكافة المحافظة الوسطى"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 md:gap-5 p-4 sm:p-5 rounded-[var(--radius-lg)] bg-[var(--brand-surface)] border border-[var(--brand-border)] shadow-[var(--shadow-subtle)]">
        {/* Pillar 1 */}
        <div className="flex items-start gap-3 p-1 sm:p-2">
          <div className="w-11 h-11 rounded-[var(--radius-md)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)] flex items-center justify-center shrink-0">
            <IconPackage size={21} aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold text-[var(--brand-dark)] mb-1 m-0">
              طرد {SITE_BRAND.name} الموحد
            </h3>
            <p className="text-xs text-[var(--brand-muted)] leading-relaxed m-0">
              اطلب من عدة تجار ومتاجر في الوسطى معاً وتصلك في شحنة واحدة.
            </p>
          </div>
        </div>

        {/* Pillar 2 */}
        <div className="flex items-start gap-3 p-1 sm:p-2 border-t md:border-t-0 md:border-s border-[var(--brand-border-subtle)] pt-3.5 md:pt-2 md:ps-5">
          <div className="w-11 h-11 rounded-[var(--radius-md)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)] flex items-center justify-center shrink-0">
            <IconClock size={21} aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <h3 className="text-xs sm:text-sm font-extrabold text-[var(--brand-dark)] m-0 tabular-nums">
                توصيل {SITE_BRAND.unifiedDeliveryFeeIls} ₪ ثابت
              </h3>
              <Badge variant="primary" size="sm" shape="chip">
                موحد
              </Badge>
            </div>
            <p className="text-xs text-[var(--brand-muted)] leading-relaxed m-0">
              أجر شحن موحد ومندوب واحد لباب بيتك مهما زادت مشترياتك وتعددت المتاجر.
            </p>
          </div>
        </div>

        {/* Pillar 3 */}
        <div className="flex items-start gap-3 p-1 sm:p-2 border-t md:border-t-0 md:border-s border-[var(--brand-border-subtle)] pt-3.5 md:pt-2 md:ps-5">
          <div className="w-11 h-11 rounded-[var(--radius-md)] bg-[var(--brand-trust-soft)] text-[var(--brand-trust)] flex items-center justify-center shrink-0">
            <IconShieldCheck size={21} aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold text-[var(--brand-dark)] mb-1 m-0">
              فحص وتشغيل عند الباب
            </h3>
            <p className="text-xs text-[var(--brand-muted)] leading-relaxed m-0">
              حق أصيل بمعاينة وتجربة طلبك مع المندوب قبل إتمام الاستلام.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
