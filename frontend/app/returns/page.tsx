'use client';

import React from 'react';
import Link from 'next/link';
import { SITE_BRAND } from '@/config/siteConfig';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';

export default function ReturnsPage() {
  const whatsappUrl = `https://wa.me/${SITE_BRAND.supportWhatsappNumber}?text=${encodeURIComponent(
    `مرحباً ${SITE_BRAND.name}، أود طلب استبدال أو إرجاع للطلب رقم #`
  )}`;

  return (
    <div className="min-h-[80vh] bg-[var(--brand-surface-alt)] text-[var(--brand-dark)]">
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-6 sm:py-10 pb-24 text-right">
        <Breadcrumbs items={[{ label: 'الرئيسية', href: '/' }, { label: 'الاستبدال والاسترجاع' }]} className="mb-5" />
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
                  className="px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-white/60 no-underline whitespace-nowrap transition-colors"
                >
                  سياسات الاستخدام والشحن
                </Link>
                <Link
                  href="/returns"
                  className="px-3 py-2 rounded-lg text-[13px] font-bold bg-white border border-[var(--brand-border)] text-[var(--brand-dark)] no-underline whitespace-nowrap"
                >
                  الاستبدال والاسترجاع
                </Link>
              </nav>
            </div>

            <div className="hidden lg:block border-t border-[var(--brand-border)] pt-5 px-2 space-y-2.5 text-xs">
              <span className="font-bold text-[var(--brand-muted)] block">روابط سريعة</span>
              <ul className="m-0 p-0 list-none space-y-2 text-[var(--brand-muted)]">
                <li>
                  <Link href="/orders" className="hover:text-[var(--brand-dark)] no-underline text-inherit">
                    عرض طلباتي
                  </Link>
                </li>
                <li>
                  <Link href="/account/wallet" className="hover:text-[var(--brand-dark)] no-underline text-inherit">
                    رصيد المحفظة
                  </Link>
                </li>
              </ul>
            </div>

            <div className="hidden lg:block border-t border-[var(--brand-border)] pt-5 px-2 space-y-1.5 text-xs">
              <span className="text-[var(--brand-muted)] block">هل تريد طلب استبدال؟</span>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[var(--brand-primary-hover)] hover:underline no-underline inline-block"
              >
                طلب عبر واتساب
              </a>
            </div>
          </aside>

          {/* Single Clean Document Surface */}
          <article className="bg-white border border-[var(--brand-border)] rounded-xl p-6 sm:p-10 space-y-8">
            <header className="border-b border-[var(--brand-border)] pb-6 space-y-1.5">
              <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] m-0">
                سياسة الاستبدال والاسترجاع
              </h1>
              <p className="text-xs sm:text-sm text-[var(--brand-muted)] m-0">
                شروط الإرجاع والاستبدال وآلية استرداد المبالغ إلى محفظتك.
              </p>
            </header>

            <section className="space-y-2.5">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                المعاينة عند الباب
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                يمكنك فحص المنتج وتجربة المقاس أمام المندوب قبل إتمام الاستلام. إذا لم يطابق المنتج المواصفات أو لم يناسبك المقاس، أعده مع المندوب مباشرة دون أي التزام.
              </p>
            </section>

            <section className="space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                الاستبدال خلال 3 أيام
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                بعد استلام الطلب، يمكنك طلب الاستبدال خلال 3 أيام من تاريخ التسليم عبر إرسال رقم الطلب لخدمة العملاء على واتساب، بشرط توفر الشروط التالية:
              </p>
              <ul className="m-0 pr-5 pt-1 space-y-1.5 text-sm text-[var(--brand-dark)]/85 leading-[1.8]">
                <li>أن يكون المنتج غير مستخدم وبحالته وتغليفه الأصلي.</li>
                <li>إرفاق رقم الطلب كما يظهر في صفحة{' '}
                  <Link href="/orders" className="text-[var(--brand-primary-hover)] font-bold hover:underline">
                    طلباتي
                  </Link>
                  .
                </li>
              </ul>
            </section>

            <section className="space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                الحالات التي لا يشملها الإرجاع
              </h2>
              <ul className="m-0 pr-5 space-y-1.5 text-sm text-[var(--brand-dark)]/85 leading-[1.8]">
                <li>المنتجات الاستهلاكية أو المفتوحة أو التي تم استخدامها بعد الاستلام.</li>
                <li>الأضرار الناتجة عن سوء الاستخدام أو التلف بعد التسليم.</li>
                <li>الطلبات التي مرّ على تسليمها أكثر من 3 أيام.</li>
              </ul>
            </section>

            <section className="space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                استرداد المبلغ للمحفظة
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                عند إلغاء طلب قيد التجهيز من صفحة طلباتي أو اعتماد إرجاع منتج، يُعاد المبلغ المدفوع كاملاً فوراً إلى رصيدك في{' '}
                <Link href="/account/wallet" className="text-[var(--brand-primary-hover)] font-bold hover:underline">
                  المحفظة
                </Link>
                ، ويمكنك استخدامه في طلبات جديدة أو طلب سحبه نقداً.
              </p>
            </section>

            <footer className="border-t border-[var(--brand-border)] pt-6 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
              <Link
                href="/orders"
                className="font-bold text-[var(--brand-dark)] hover:text-[var(--brand-primary-hover)] no-underline"
              >
                الانتقال إلى طلباتي ←
              </Link>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs sm:text-[13px] font-bold transition-colors no-underline"
              >
                طلب استبدال عبر واتساب
              </a>
            </footer>
          </article>
        </div>
      </main>
    </div>
  );
}
