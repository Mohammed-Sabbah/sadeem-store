'use client';

import React from 'react';
import Link from 'next/link';
import { SITE_BRAND } from '@/config/siteConfig';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';

export default function PolicyPage() {
  const adminPhoneHref = SITE_BRAND.adminPhoneHref;

  return (
    <div className="min-h-[80vh] bg-[var(--brand-bg)] text-[var(--brand-dark)]">
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-6 sm:py-10 pb-24 text-right">
        <Breadcrumbs items={[{ label: 'الرئيسية', href: '/' }, { label: 'السياسات' }]} className="mb-5" />
        <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-8 items-start">
          {/* Quiet Help Navigation Sidebar */}
          <aside className="lg:sticky lg:top-24 space-y-6">
            <div>
              <h2 className="text-xs font-bold text-[var(--brand-muted)] mb-3 px-2 m-0">
                مركز المساعدة
              </h2>
              <nav aria-label="صفحات السياسات" className="flex flex-row lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                <Link
                  href="/policy"
                  className="px-3.5 py-2.5 rounded-[14px] text-[13px] font-bold bg-[var(--brand-primary)] text-white no-underline whitespace-nowrap"
                >
                  سياسات الاستخدام والشحن
                </Link>
                <Link
                  href="/returns"
                  className="px-3.5 py-2.5 rounded-xl text-[13px] font-bold text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-white no-underline whitespace-nowrap transition-colors"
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
                  <a href="#returns" className="hover:text-[var(--brand-dark)] no-underline text-inherit">
                    الاستبدال والاسترجاع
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

            {adminPhoneHref && (
              <div className="hidden lg:block border-t border-[var(--brand-border)] pt-5 px-2 space-y-1.5 text-xs">
                <span className="text-[var(--brand-muted)] block">تحتاج مساعدة؟</span>
                <a
                  href={adminPhoneHref}
                  className="font-bold text-[var(--brand-primary-hover)] hover:underline no-underline inline-block"
                >
                  التواصل مع الإدارة ({SITE_BRAND.adminPhone})
                </a>
              </div>
            )}
          </aside>

          {/* Single Clean Document Surface */}
          <article className="bg-white border border-[#EEEEF4] rounded-[20px] shadow-[0_3px_12px_rgba(33,28,75,0.04)] overflow-hidden">
            <div className="p-6 sm:p-10 space-y-8">
            <header className="border-b border-[var(--brand-border)] pb-6 space-y-1.5">
              <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] m-0">
                سياسات الاستخدام والشحن
              </h1>
              <p className="text-xs sm:text-sm text-[var(--brand-muted)] m-0">
                توضح هذه الصفحة آلية التوصيل، الاستبدال والاسترجاع، والدفع عبر محفظة {SITE_BRAND.name}.
              </p>
            </header>

            <section id="shipping" className="scroll-mt-24 space-y-2.5">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                1. التوصيل والرسوم
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                تُحتسب أجرة التوصيل ديناميكياً حسب المسافة وعنوان التوصيل المختار، وتُعرض بشفافية قبل تأكيد الطلب.
              </p>
            </section>

            <section id="returns" className="scroll-mt-24 space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                2. الاستبدال والاسترجاع والضمان
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                تتوفر مهلة استرجاع واستبدال لمدة <strong>24 ساعة فقط</strong> من وقت التسليم لطلبات المتاجر العامة (لا تشمل طلبات المطاعم والأطعمة)، وتُعتمد من الإدارة مع تحمّل رسوم التوصيل حسب الطرف المسؤول وفق{' '}
                <Link href="/returns" className="text-[var(--brand-primary-hover)] font-bold hover:underline">
                  سياسة الاستبدال والاسترجاع والضمان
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
                . وفي حال إلغاء طلب قيد التجهيز أو اعتماد إرجاع منتج، يُعاد صافي المبلغ المستحق إلى رصيد المحفظة (دون خصم أي رسوم توصيل على الزبون إذا كان الخطأ من المتجر، حيث يتحمل المتجر أجر السائق فقط بنسبة 70%).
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

            {adminPhoneHref && (
              <footer className="border-t border-[var(--brand-border)] pt-6 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                <span className="text-[var(--brand-muted)]">
                  لديك استفسار لم تجده هنا؟
                </span>
                <a
                  href={adminPhoneHref}
                  className="font-bold text-[var(--brand-primary-hover)] hover:underline no-underline"
                >
                  الاتصال بإدارة المنصة ({SITE_BRAND.adminPhone}) ←
                </a>
              </footer>
            )}
            </div>
          </article>
        </div>
      </main>
    </div>
  );
}
