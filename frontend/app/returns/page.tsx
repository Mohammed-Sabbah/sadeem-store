'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, MessageCircle, ShieldCheck, Truck, Wallet } from 'lucide-react';
import { SITE_BRAND } from '@/config/siteConfig';
import { getAdminPhoneHref, getAdminWhatsAppHref } from '@/shared/config/contact';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { Badge } from '@/components/ui/badge';
import { RETURN_QUERY_KEYS, returnRequestService } from '@/features/returns/services/returnRequest.service';

export default function ReturnsPage() {
  const adminPhoneHref = getAdminPhoneHref() || SITE_BRAND.adminPhoneHref;
  const adminWaHref = getAdminWhatsAppHref('مرحباً إدارة سديم، لدي طلب استبدال أو ترجيع.');
  const { data: settings } = useQuery({
    queryKey: RETURN_QUERY_KEYS.settings,
    queryFn: () => returnRequestService.getSettings(),
    staleTime: 60_000,
  });

  const windowHours = settings?.returnWindowHours || 24;
  const returnsEnabled = settings?.returnsEnabled ?? true;

  return (
    <div className="min-h-[80vh] bg-[var(--brand-bg)] text-[var(--brand-dark)]">
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-6 sm:py-10 pb-24 text-right">
        <Breadcrumbs
          items={[{ label: 'الرئيسية', href: '/' }, { label: 'الاستبدال والاسترجاع' }]}
          className="mb-5"
        />

        <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-8 items-start">
          {/* Sidebar */}
          <aside className="lg:sticky lg:top-24 space-y-6">
            <div>
              <h2 className="text-xs font-bold text-[var(--brand-muted)] mb-3 px-2 m-0">
                مركز المساعدة
              </h2>
              <nav
                aria-label="صفحات السياسات"
                className="flex flex-row lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0"
              >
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
                    تقديم طلب من طلباتي
                  </Link>
                </li>
                <li>
                  <Link href="/account/returns" className="hover:text-[var(--brand-dark)] no-underline text-inherit">
                    متابعة طلبات الترجيع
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

          {/* Main Policy Surface */}
          <article className="bg-white border border-[#EEEEF4] rounded-[20px] shadow-[0_3px_12px_rgba(33,28,75,0.04)] overflow-hidden">
            <div className="p-6 sm:p-10 space-y-8">
              <header className="border-b border-[var(--brand-border)] pb-6 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={returnsEnabled ? 'trust' : 'warning'} size="sm">
                    {returnsEnabled ? 'الخدمة متاحة ومفعّلة' : 'الخدمة متوقفة مؤقتاً'}
                  </Badge>
                  <Badge variant="primary" size="sm">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    <span>المهلة الحالية: {windowHours} ساعة من التسليم</span>
                  </Badge>
                </div>

                <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] m-0">
                  سياسة الاستبدال والاسترجاع والضمان
                </h1>
                <p className="text-xs sm:text-sm text-[var(--brand-muted)] m-0 leading-relaxed">
                  آلية واضحة وعادلة للتواصل مع الإدارة خلال {windowHours} ساعة من الاستلام، ومراجعة حالة الطلب والصور لضمان حق الزبون والمتجر معاً.
                </p>
              </header>

              {/* Visual 4-Step Workflow */}
              <section className="space-y-3">
                <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                  كيف تتم عملية الاستبدال أو الترجيع خطوة بخطوة؟
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      icon: MessageCircle,
                      title: '1. تواصل مباشر بالواتساب',
                      text: `من صفحة طلباتي خلال ${windowHours} ساعة من الاستلام، اضغط زر واتساب الإدارة وأرفق صوراً واضحة توضّح حالة المنتج.`,
                    },
                    {
                      icon: ShieldCheck,
                      title: '2. الفحص والتحقق',
                      text: 'تراجع الإدارة الطلب والصور وتنسّق مع المتجر والمندوب للتحقق من الحالة الفعلية عند التسليم قبل اعتماد القرار.',
                    },
                    {
                      icon: Truck,
                      title: '3. تنفيذ الحل المعتمد',
                      text: 'تحدد الإدارة الإجراء الأنسب: استبدال بصنف بديل، إرجاع واسترداد للمحفظة، أو تسوية مالية عادلة.',
                    },
                    {
                      icon: Wallet,
                      title: '4. التوثيق وتحديث المحفظة',
                      text: 'بعد اعتماد التسوية، يُحدّث رصيد محفظتك وتظهر كافة تفاصيل القرار بوضوح في سجل طلباتك.',
                    },
                  ].map((step) => (
                    <div
                      key={step.title}
                      className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-bg)]/70 p-4 space-y-2"
                    >
                      <span className="w-8 h-8 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary-hover)] flex items-center justify-center">
                        <step.icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <strong className="text-xs font-extrabold text-[var(--brand-dark)] block">
                        {step.title}
                      </strong>
                      <p className="text-[11px] text-[var(--brand-muted)] m-0 leading-relaxed">
                        {step.text}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Fair Verification & Delivery Fee Rules */}
              <section className="space-y-3 border-t border-[var(--brand-border)] pt-7">
                <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                  آلية التحقق واحتساب رسوم التوصيل
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-[var(--brand-trust-border)] bg-[var(--brand-trust-soft)]/50 p-4 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-black text-[var(--brand-trust-deep)]">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>اختلاف الطلب أو وجود خلل مثبت</span>
                    </div>
                    <p className="text-xs text-[var(--brand-dark)]/85 m-0 leading-relaxed">
                      في حال استلام صنف مختلف عن الطلب أو وجود عيب مصنعي واضح وموثّق بالصور فور الاستلام وقبل الاستخدام:
                    </p>
                    <ul className="m-0 pr-4 space-y-1 text-xs text-[var(--brand-dark)]/85 leading-relaxed">
                      <li>تتولى الإدارة مراجعة الحالة والتحقق منها مع المتجر ووسيلة التوصيل.</li>
                      <li>عند ثبوت عدم مطابقة الطلب أو وجود الخلل مسبقاً، لا تُحتسب رسوم توصيل إضافية على الزبون.</li>
                      <li>تُحدد الإدارة الحل المناسب (استبدال، إرجاع، أو تسوية) بما يضمن حق الطرفين.</li>
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-bg)]/60 p-4 space-y-2">
                    <strong className="text-xs font-black text-[var(--brand-dark)] block">
                      التعديل برغبة الزبون بعد الاستلام السليم
                    </strong>
                    <p className="text-xs text-[var(--brand-dark)]/85 m-0 leading-relaxed">
                      مثل الرغبة في تغيير المقاس أو اللون أو العدول عن الشراء رغم مطابقة المنتج للمواصفات المعلنة:
                    </p>
                    <ul className="m-0 pr-4 space-y-1 text-xs text-[var(--brand-dark)]/85 leading-relaxed">
                      <li>يُشترط بقاء المنتج بحالته وتغليفه الأصلي غير مستخدم وخالياً من أي تلف.</li>
                      <li>يتحمل الزبون رسوم التوصيل المعتمدة لعملية الإرجاع أو الاستبدال.</li>
                      <li>تُسوّى رسوم التوصيل مع المبلغ المسترد للمحفظة أو مع فرق سعر الصنف البديل عند الاستبدال.</li>
                    </ul>
                  </div>
                </div>
              </section>

              <section className="space-y-2.5 border-t border-[var(--brand-border)] pt-7">
                <h2 className="font-alexandria text-base sm:text-lg font-bold text-[var(--brand-dark)] m-0">
                  شروط القبول والحالات المستثناة
                </h2>
                <ul className="m-0 pr-5 space-y-1.5 text-sm text-[var(--brand-dark)]/85 leading-[1.8]">
                  <li>أن يكون الطلب من <strong>المتاجر العامة</strong> وتم تسليمه قبل أقل من {windowHours} ساعة.</li>
                  <li><strong>طلبات المطاعم والأطعمة:</strong> لا تخضع للترجيع أو الاستبدال أو التعويض المالي بعد التسليم نهائياً.</li>
                  <li><strong>سلامة المنتج وسوء الاستخدام:</strong> لا يُقبل إرجاع أو استبدال أي منتج يظهر عليه أثر استخدام، أو تلف أو كسر ناتج عن سوء الاستخدام أو التخزين بعد الاستلام، وتعتمد الإدارة المعاينة والصور المرسلة للتحقق قبل أي إجراء.</li>
                  <li>في طلبات الاستبدال، يُختار الصنف البديل المتوفر بالمخزون من <strong>نفس المتجر</strong>.</li>
                  <li>إذا استُخدم كوبون خصم عند الشراء، يُحتسب صافي المبلغ المدفوع فعلياً للقطعة بعد نسبة الخصم كأساس للتسوية.</li>
                </ul>
              </section>

              <footer className="border-t border-[var(--brand-border)] pt-6 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/orders"
                    className="inline-flex items-center justify-center min-h-[42px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs sm:text-[13px] font-bold transition-colors no-underline"
                  >
                    الانتقال إلى طلباتي
                  </Link>
                  <Link
                    href="/account/returns"
                    className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-[var(--brand-dark)] hover:border-[var(--brand-primary)] text-xs sm:text-[13px] font-bold transition-colors no-underline"
                  >
                    متابعة التسويات المسجلة
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {adminWaHref && (
                    <a
                      href={adminWaHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:underline no-underline"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span>واتساب الإدارة</span>
                    </a>
                  )}
                  {adminPhoneHref && (
                    <a
                      href={adminPhoneHref}
                      className="font-bold text-[var(--brand-primary-hover)] hover:underline no-underline"
                    >
                      اتصال بالإدارة ({SITE_BRAND.adminPhone})
                    </a>
                  )}
                </div>
              </footer>
            </div>
          </article>
        </div>
      </main>
    </div>
  );
}
