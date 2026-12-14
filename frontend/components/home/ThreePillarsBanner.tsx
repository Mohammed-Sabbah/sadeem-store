import React from 'react';
import { IconClock, IconPackage, IconShieldCheck } from '@/components/ui/icons';
import { SectionHeader } from '@/components/home/SectionHeader';
import { SITE_BRAND } from '@/config/siteConfig';

export function ThreePillarsBanner() {
  const pillars = [
    {
      title: 'طلب واحد من عدة متاجر',
      description: 'اطلب من عدة تجار ومطاعم في المحافظة الوسطى معاً وتصلك في شحنة واحدة.',
      icon: IconPackage,
      badgeBg: 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] border-[var(--brand-primary-border)]',
    },
    {
      title: 'توصيل مرن ورسوم واضحة',
      description: `أجرة توصيل واضحة (${SITE_BRAND.unifiedDeliveryFeeIls} ₪) تُعرض بشفافية قبل تأكيد الطلب بدون رسوم مخفية.`,
      icon: IconClock,
      badgeBg: 'bg-[var(--brand-secondary-soft)] text-[var(--brand-secondary)] border-[var(--brand-secondary-border)]',
    },
    {
      title: 'تسليم موثوق ومتابعة مباشرة',
      description: 'متابعة مباشرة لحالة طلبك خطوة بخطوة حتى وصوله إلى عنوانك بأمان.',
      icon: IconShieldCheck,
      badgeBg: 'bg-[var(--brand-trust-soft)] text-[var(--brand-trust)] border-[var(--brand-trust-border)]',
    },
  ] as const;

  return (
    <section
      className="max-w-[var(--container-max)] mx-auto px-3.5 sm:px-5 min-[801px]:px-8 w-full font-almarai"
      aria-labelledby="pillars-head"
    >
      <SectionHeader
        id="pillars-head"
        title={`ليش تتسوّق عبر ${SITE_BRAND.name}؟`}
        subtitle="مزايا وضمانات تحصل عليها مع كل طلب"
        href="/policy"
        linkLabel="اعرف أكثر"
        accentClass="bg-white text-[var(--brand-trust)] border-[var(--brand-trust-border)]"
        icon={<IconShieldCheck size={18} />}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {pillars.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <div
              key={pillar.title}
              className="rounded-[20px] bg-white border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] p-4 sm:p-5 flex sm:flex-col items-start sm:items-center sm:text-center gap-3.5 sm:gap-3"
            >
              <div
                className={`w-11 h-11 rounded-[14px] border flex items-center justify-center shrink-0 ${pillar.badgeBg}`}
              >
                <Icon size={21} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="font-alexandria text-[13.5px] sm:text-sm font-bold text-[var(--brand-dark)] mb-1 m-0">
                  {pillar.title}
                </h3>
                <p className="text-xs text-[var(--brand-muted)] leading-relaxed m-0">
                  {pillar.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
