'use client';

import React from 'react';
import Link from 'next/link';
import { SITE_BRAND } from '@/config/siteConfig';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';

export default function PolicyPage() {
  const whatsappUrl = `https://wa.me/${SITE_BRAND.supportWhatsappNumber}?text=${encodeURIComponent(
    `مرحباً ${SITE_BRAND.name}، لدي استفسار حول سياسات المنصة`
  )}`;

  return (
    <div className="min-h-[80vh] bg-[var(--brand-surface-alt)] text-[var(--brand-dark)]">
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-6 sm:py-10 pb-24 text-right">
        <Breadcrumbs items={[{ label: 'الرئيسية', href: '/' }, { label: 'السياسات' }]} className="mb-5" />
        <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-8 items-start">
          {/* Quiet Help Navigation Sidebar */}
          <aside className="lg:sticky lg:top-24 space-y-6">
            <div>
              <h2 className="text-xs font-bold text-[var(--brand-muted)] mb-3 px-2 m-0">
                مركز المساعدة
              </h2>
              <nav aria-label="صفحات السياسات" className="flex flex-row lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
                <Link
                  href="/policy"
                  className="px-3 py-2 rounded-lg text-[13px] font-bold bg-white border border-[var(--brand-border)] text-[var(--brand-dark)] no-underline whitespace-nowrap"
                >
                  سياسات الاستخدام والشحن
                </Link>
                <Link
                  href="/returns"
                  className="px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-white/60 no-underline whitespace-nowrap transition-colors"
                >
                  الاستبدال والاسترجاع
                </Link>
              </nav>
            </div>

            <div className="hidden lg:block border-t border-[var(--brand-border)] pt-5 px-2 space-y-2.5 text-xs">
              <span className="font-bold text-[var(--brand-muted)] block">أقسام الصفحة</span>
              <ul className="m-0 p-0 list-none space-y-2 text-[var(--brand-muted)]">
                <li>
                  <a href="#shipping" className="hover:text-[var(--brand-dark)] no-underline text-inherit">
                    التوصيل والرسوم
                  </a>
                </li>
                <li>
                  <a href="#inspection" className="hover:text-[var(--brand-dark)] no-underline text-inherit">
                    المعاينة عند الاستلام
                  </a>
                </li>
                <li>
                  <a href="#wallet" className="hover:text-[var(--brand-dark)] no-underline text-inherit">
                    الدفع والمحفظة
                  </a>
                </li>
                <li>
                  <a href="#privacy" className="hover:text-[var(--brand-dark)] no-underline text-inherit">
                    البيانات والخصوصية
                  </a>
                </li>
              </ul>
            </div>

            <div className="hidden lg:block border-t border-[var(--brand-border)] pt-5 px-2 space-y-1.5 text-xs">
              <span className="text-[var(--brand-muted)] block">تحتاج مساعدة؟</span>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[var(--brand-primary-hover)] hover:underline no-underline inline-block"
              >
                تواصل عبر واتساب
              </a>
            </div>
          </aside>

          {/* Single Clean Document Surface */}
          <article className="bg-white border border-[var(--brand-border)] rounded-xl p-6 sm:p-10 space-y-8">
            <header className="border-b border-[var(--brand-border)] pb-6 space-y-1.5">
              <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] m-0">
                سياسات الاستخدام والشحن
              </h1>
              <p className="text-xs sm:text-sm text-[var(--brand-muted)] m-0">
                توضح هذه الصفحة آلية التوصيل، حقوق المعاينة، والدفع عبر محفظة {SITE_BRAND.name}.
              </p>
            </header>

            <section id="shipping" className="scroll-mt-24 space-y-2.5">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                1. التوصيل والرسوم
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                عند الشراء من عدة متاجر داخل {SITE_BRAND.defaultRegionLabel} في سلة واحدة، تُجمع الطلبات في شحنة واحدة وتُحسب أجرة التوصيل مرة واحدة بقيمة {SITE_BRAND.unifiedDeliveryFeeIls} ₪ فقط، مهما كان عدد المتاجر المشاركة.
              </p>
            </section>

            <section id="inspection" className="scroll-mt-24 space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                2. المعاينة عند الاستلام
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                يحق لك فحص الطلب ومطابقة المواصفات والمقاس أمام المندوب قبل إتمام الاستلام. في حال عدم مطابقة المنتج، يمكنك إعادته مباشرة مع المندوب. كما تتوفر مهلة استبدال لمدة 3 أيام وفق{' '}
                <Link href="/returns" className="text-[var(--brand-primary-hover)] font-bold hover:underline">
                  سياسة الاستبدال والاسترجاع
                </Link>
                .
              </p>
            </section>

            <section id="wallet" className="scroll-mt-24 space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                3. الدفع والمحفظة الإلكترونية
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                تُخصم قيمة الطلبات من رصيدك في{' '}
                <Link href="/account/wallet" className="text-[var(--brand-primary-hover)] font-bold hover:underline">
                  محفظة {SITE_BRAND.name}
                </Link>
                . وفي حال إلغاء طلب قيد التجهيز أو اعتماد إرجاع منتج، يُعاد المبلغ بالكامل تلقائياً إلى رصيد المحفظة دون خصم أي رسوم إضافية.
              </p>
            </section>

            <section id="privacy" className="scroll-mt-24 space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                4. جودة المتاجر وخصوصية البيانات
              </h2>
              <ul className="m-0 pr-5 space-y-2 text-sm text-[var(--brand-dark)]/85 leading-[1.8]">
                <li>تخضع جميع المتاجر المسجلة للمراجعة والتحقق قبل تفعيلها على المنصة.</li>
                <li>تُستخدم بيانات التواصل وعناوين التوصيل حصراً لتنفيذ طلباتك والتنسيق مع المندوب.</li>
                <li>يمكنك تعديل بياناتك أو حذف عناوينك المحفوظة في أي وقت من صفحة الحساب.</li>
              </ul>
            </section>

            <footer className="border-t border-[var(--brand-border)] pt-6 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
              <span className="text-[var(--brand-muted)]">
                لديك استفسار لم تجده هنا؟
              </span>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[var(--brand-primary-hover)] hover:underline no-underline"
              >
                مراسلة خدمة العملاء عبر واتساب ←
              </a>
            </footer>
          </article>
        </div>
      </main>
    </div>
  );
}
