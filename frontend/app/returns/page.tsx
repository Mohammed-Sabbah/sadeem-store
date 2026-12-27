'use client';

import React from 'react';
import Link from 'next/link';
import { SITE_BRAND } from '@/config/siteConfig';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';

export default function ReturnsPage() {
  const adminPhoneHref = SITE_BRAND.adminPhoneHref;

  return (
    <div className="min-h-[80vh] bg-[var(--brand-bg)] text-[var(--brand-dark)]">
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-6 sm:py-10 pb-24 text-right">
        <Breadcrumbs items={[{ label: 'الرئيسية', href: '/' }, { label: 'الاستبدال والاسترجاع' }]} className="mb-5" />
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
                  className="px-3.5 py-2.5 rounded-xl text-[13px] font-bold text-[var(--brand-muted)] hover:text-[var(--brand-dark)] hover:bg-white no-underline whitespace-nowrap transition-colors"
                >
                  سياسات الاستخدام والشحن
                </Link>
                <Link
                  href="/returns"
                  className="px-3.5 py-2.5 rounded-[14px] text-[13px] font-bold bg-[var(--brand-primary)] text-white no-underline whitespace-nowrap"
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

            {adminPhoneHref && (
              <div className="hidden lg:block border-t border-[var(--brand-border)] pt-5 px-2 space-y-1.5 text-xs">
                <span className="text-[var(--brand-muted)] block">هل تريد مساعدة بخصوص الطلب؟</span>
                <a
                  href={adminPhoneHref}
                  className="font-bold text-[var(--brand-primary-hover)] hover:underline no-underline inline-block"
                >
                  الاتصال بالإدارة ({SITE_BRAND.adminPhone})
                </a>
              </div>
            )}
          </aside>

          {/* Single Clean Document Surface */}
          <article className="bg-white border border-[#EEEEF4] rounded-[20px] shadow-[0_3px_12px_rgba(33,28,75,0.04)] overflow-hidden">
            <div className="p-6 sm:p-10 space-y-8">
            <header className="border-b border-[var(--brand-border)] pb-6 space-y-1.5">
              <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] m-0">
                سياسة الاستبدال والاسترجاع والضمان
              </h1>
              <p className="text-xs sm:text-sm text-[var(--brand-muted)] m-0">
                شروط الإرجاع والاستبدال خلال 24 ساعة، تحمّل رسوم التوصيل، وآلية استرداد المبالغ إلى محفظتك.
              </p>
            </header>

            <section className="space-y-2.5">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                1. الاستبدال والاسترجاع خلال 24 ساعة (المتاجر العامة)
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                بعد استلام الطلب من المتاجر العامة، يمكنك تقديم طلب ترجيع أو استبدال خلال <strong>24 ساعة فقط</strong> من وقت التسليم عبر صفحة{' '}
                <Link href="/orders" className="text-[var(--brand-primary-hover)] font-bold hover:underline">
                  طلباتي
                </Link>
                ، بشرط توفر الشروط التالية:
              </p>
              <ul className="m-0 pr-5 pt-1 space-y-1.5 text-sm text-[var(--brand-dark)]/85 leading-[1.8]">
                <li>أن يكون المنتج غير مستخدم وبحالته وتغليفه الأصلي الكامل.</li>
                <li>إرفاق صور واضحة توضح حالة المنتج وسبب الطلب (إلزامي في حالات التلف أو الخطأ).</li>
                <li>تُراجَع جميع الطلبات وتُعتمد من إدارة المنصة بعد الاطلاع على الأدلة ورأي التاجر لضمان حق الطرفين.</li>
              </ul>
            </section>

            <section className="space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                2. من يتحمل رسوم التوصيل عند الترجيع أو الاستبدال؟
              </h2>
              <ul className="m-0 pr-5 space-y-2 text-sm text-[var(--brand-dark)]/85 leading-[1.8]">
                <li>
                  <strong>إذا كان الخطأ من المتجر</strong> (منتج تالف، مختلف عن الوصف، أو مقاس/نوع خاطئ):
                  لا يتحمل الزبون أي رسوم توصيل للاسترجاع أو الاستبدال ويسترد حقه كاملاً. في هذه الحالة يُخصم من التاجر أجر مشوار السائق فقط (70% من رسوم التوصيل وتذهب مباشرة للسائق)، وتتنازل {SITE_BRAND.name} عن حصتها (30%) دعماً للتسوية العادلة.
                </li>
                <li>
                  <strong>إذا كان الطلب برغبة الزبون</strong> (تغيير الرأي أو اختيار مقاس آخر رغم مطابقة المنتج للمواصفات):
                  يتحمل الزبون رسوم توصيل الإرجاع أو الاستبدال كاملة (تُخصم من المبلغ المسترد عند الترجيع، أو تُدفع مع فرق السعر عند الاستبدال).
                </li>
              </ul>
            </section>

            <section className="space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                3. آلية الاستبدال
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                يُعالج الاستبدال كإرجاع للقطعة السابقة وإصدار طلب بالقطعة البديلة من نفس المتجر. إذا كان البديل أعلى سعراً يدفع الزبون فرق السعر من المحفظة، وإذا كان أقل سعراً يُعاد الفرق إلى المحفظة. وفي حال كان الاستبدال بسبب خطأ التاجر، لا يدفع الزبون رسوم التوصيل ويُخصم أجر السائق (70%) من المتجر.
              </p>
            </section>

            <section className="space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                4. الحالات التي لا يشملها الإرجاع أو التعويض
              </h2>
              <ul className="m-0 pr-5 space-y-1.5 text-sm text-[var(--brand-dark)]/85 leading-[1.8]">
                <li><strong>طلبات المطاعم والأطعمة:</strong> لا تخضع للترجيع أو الاستبدال أو التعويض المالي بعد التسليم نهائياً.</li>
                <li>المنتجات الاستهلاكية أو المفتوحة أو التي تم استخدامها بعد الاستلام.</li>
                <li>الأضرار الناتجة عن سوء الاستخدام أو التلف بعد التسليم.</li>
                <li>الطلبات التي مرّ على تسليمها أكثر من 24 ساعة.</li>
              </ul>
            </section>

            <section className="space-y-2.5 border-t border-[var(--brand-border)] pt-7">
              <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                5. استرداد المبلغ للمحفظة والكوبونات
              </h2>
              <p className="text-sm text-[var(--brand-dark)]/85 leading-[1.8] m-0">
                عند إلغاء طلب قيد التجهيز أو اعتماد إرجاع منتج بعد فحصه، يُعاد صافي المبلغ المدفوع فعلياً (بعد خصم أي كوبون مستخدم ورسوم التوصيل إن كانت على الزبون) تلقائياً إلى رصيدك في{' '}
                <Link href="/account/wallet" className="text-[var(--brand-primary-hover)] font-bold hover:underline">
                  المحفظة
                </Link>
                . كما يُحتجز صافي ربح المتجر في الرصيد المعلّق لمدة 24 ساعة بعد التسليم لحماية حق الزبون في الترجيع.
              </p>
            </section>

            <footer className="border-t border-[var(--brand-border)] pt-6 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
              <Link
                href="/orders"
                className="font-bold text-[var(--brand-dark)] hover:text-[var(--brand-primary-hover)] no-underline"
              >
                الانتقال إلى طلباتي ←
              </Link>

              {adminPhoneHref && (
                <a
                  href={adminPhoneHref}
                  className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs sm:text-[13px] font-bold transition-colors no-underline"
                >
                  التواصل مع الإدارة ({SITE_BRAND.adminPhone})
                </a>
              )}
            </footer>
            </div>
          </article>
        </div>
      </main>
    </div>
  );
}
