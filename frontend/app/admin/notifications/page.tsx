'use client';

import React, { useEffect, useState } from 'react';
import { BellRing, Send, Users, UserPlus, Sparkles } from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { adminService } from '@/features/admin/services/admin.service';

type PromoAudience = 'all_subscribed' | 'no_orders';

interface PromoStats {
  pushEnabled: boolean;
  totalSubscribedCustomers: number;
  noOrdersSubscribedCustomers: number;
}

const TARGET_PRESETS = [
  { label: 'الصفحة الرئيسية', value: '/' },
  { label: 'استكشف المتاجر', value: '/explore' },
  { label: 'سلة التسوق', value: '/cart' },
];

export default function AdminPromoNotificationsPage() {
  const toast = useToast();
  const [stats, setStats] = useState<PromoStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);

  const [title, setTitle] = useState('إلك معزّة خاصة من سديم 💛');
  const [message, setMessage] = useState('عروض جديدة بانتظارك اليوم، تصفح المتاجر واطلب الآن!');
  const [audience, setAudience] = useState<PromoAudience>('all_subscribed');
  const [targetUrl, setTargetUrl] = useState('/');
  const [isSending, setIsSending] = useState(false);

  const loadStats = async () => {
    setIsLoadingStats(true);
    const res = await adminService.getPromoNotificationStats();
    if (res.success && res.data) {
      setStats(res.data);
    } else {
      toast.error(res.message || 'تعذر تحميل إحصائيات المشتركين');
    }
    setIsLoadingStats(false);
  };

  useEffect(() => {
    void loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const targetCount =
    audience === 'no_orders'
      ? (stats?.noOrdersSubscribedCustomers ?? 0)
      : (stats?.totalSubscribedCustomers ?? 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    const cleanUrl = targetUrl.trim() || '/';

    if (cleanTitle.length < 2 || cleanTitle.length > 80) {
      toast.error('عنوان الإشعار يجب أن يكون بين 2 و 80 حرفاً');
      return;
    }
    if (cleanMessage.length < 2 || cleanMessage.length > 240) {
      toast.error('نص الإشعار يجب أن يكون بين 2 و 240 حرفاً');
      return;
    }
    if (!cleanUrl.startsWith('/') || cleanUrl.startsWith('//')) {
      toast.error('رابط الوجهة يجب أن يكون مساراً داخلياً يبدأ بـ /');
      return;
    }

    setIsSending(true);
    const res = await adminService.sendPromoNotification({
      title: cleanTitle,
      message: cleanMessage,
      audience,
      targetUrl: cleanUrl,
    });
    setIsSending(false);

    if (res.success && res.data) {
      toast.success(`تمت جدولة الإشعار التسويقي لـ ${res.data.targetedCount} مشترك`);
      void loadStats();
    } else {
      toast.error(res.message || 'تعذر إرسال الإشعار التسويقي');
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-brand-primary flex items-center gap-2">
            <BellRing className="w-6 h-6 text-brand-accent" />
            <span>الإشعارات التسويقية</span>
          </h1>
          <p className="text-sm text-brand-muted mt-1">
            أرسل إشعارات ترويجية فورية إلى أجهزة الزبائن المشتركين في إشعارات المتصفح والتطبيق.
          </p>
        </div>
      </div>

      {isLoadingStats ? (
        <div className="flex justify-center py-10">
          <BrandLoader />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-brand-border bg-brand-surface p-4">
            <div className="flex items-center justify-between text-brand-muted text-sm">
              <span>كل المشتركين بالإشعارات</span>
              <Users className="w-4 h-4" />
            </div>
            <p className="text-2xl font-bold text-brand-primary mt-2">
              {stats?.totalSubscribedCustomers ?? 0}
            </p>
          </div>

          <div className="rounded-xl border border-brand-border bg-brand-surface p-4">
            <div className="flex items-center justify-between text-brand-muted text-sm">
              <span>مشتركين بدون طلبات سابقة</span>
              <UserPlus className="w-4 h-4" />
            </div>
            <p className="text-2xl font-bold text-brand-primary mt-2">
              {stats?.noOrdersSubscribedCustomers ?? 0}
            </p>
          </div>

          <div className="rounded-xl border border-brand-border bg-brand-surface p-4">
            <div className="flex items-center justify-between text-brand-muted text-sm">
              <span>حالة Web Push</span>
              <Sparkles className="w-4 h-4" />
            </div>
            <p className={`text-sm font-semibold mt-3 ${stats?.pushEnabled ? 'text-emerald-600' : 'text-amber-600'}`}>
              {stats?.pushEnabled
                ? 'مفعّل وجاهز للإرسال'
                : 'غير مفعّل (مفاتيح VAPID غير مضبوطة في الخادم)'}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-3 rounded-xl border border-brand-border bg-brand-surface p-6 space-y-5"
        >
          <div>
            <label className="block text-sm font-medium text-brand-primary mb-1.5">
              الفئة المستهدفة
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAudience('all_subscribed')}
                className={`text-right rounded-lg border p-3 transition ${
                  audience === 'all_subscribed'
                    ? 'border-brand-primary bg-brand-primary/5'
                    : 'border-brand-border hover:border-brand-muted'
                }`}
              >
                <div className="font-medium text-sm text-brand-primary">كل الزبائن المشتركين</div>
                <div className="text-xs text-brand-muted mt-0.5">
                  {stats?.totalSubscribedCustomers ?? 0} زبون مفعّل للإشعارات
                </div>
              </button>
              <button
                type="button"
                onClick={() => setAudience('no_orders')}
                className={`text-right rounded-lg border p-3 transition ${
                  audience === 'no_orders'
                    ? 'border-brand-primary bg-brand-primary/5'
                    : 'border-brand-border hover:border-brand-muted'
                }`}
              >
                <div className="font-medium text-sm text-brand-primary">زبائن بدون طلبات سابقة</div>
                <div className="text-xs text-brand-muted mt-0.5">
                  {stats?.noOrdersSubscribedCustomers ?? 0} زبون لم يطلب بعد
                </div>
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="promo-title" className="block text-sm font-medium text-brand-primary">
                عنوان الإشعار
              </label>
              <span className="text-xs text-brand-muted">{title.trim().length}/80</span>
            </div>
            <input
              id="promo-title"
              type="text"
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: إلك معزّة خاصة من سديم 💛"
              className="w-full rounded-lg border border-brand-border bg-brand-bg px-3.5 py-2.5 text-sm text-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="promo-message" className="block text-sm font-medium text-brand-primary">
                نص الإشعار
              </label>
              <span className="text-xs text-brand-muted">{message.trim().length}/240</span>
            </div>
            <textarea
              id="promo-message"
              rows={3}
              maxLength={240}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="مثال: عروض جديدة بانتظارك اليوم، تصفح المتاجر واطلب الآن!"
              className="w-full rounded-lg border border-brand-border bg-brand-bg px-3.5 py-2.5 text-sm text-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              required
            />
          </div>

          <div>
            <label htmlFor="promo-target-url" className="block text-sm font-medium text-brand-primary mb-1.5">
              الوجهة عند الضغط على الإشعار
            </label>
            <div className="flex flex-wrap gap-2 mb-2">
              {TARGET_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setTargetUrl(preset.value)}
                  className={`text-xs px-2.5 py-1 rounded-md border transition ${
                    targetUrl === preset.value
                      ? 'border-brand-primary bg-brand-primary text-white'
                      : 'border-brand-border text-brand-muted hover:text-brand-primary'
                  }`}
                >
                  {preset.label} ({preset.value})
                </button>
              ))}
            </div>
            <input
              id="promo-target-url"
              type="text"
              dir="ltr"
              maxLength={200}
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="/"
              className="w-full rounded-lg border border-brand-border bg-brand-bg px-3.5 py-2 text-sm text-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
            />
          </div>

          <div className="pt-2 flex items-center justify-between gap-4">
            <span className="text-xs text-brand-muted">
              سيصل الإشعار إلى <strong>{targetCount}</strong> مشترك تقريباً.
            </span>
            <button
              type="submit"
              disabled={isSending}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 transition"
            >
              <Send className="w-4 h-4" />
              <span>{isSending ? 'جاري الإرسال...' : 'إرسال الإشعار'}</span>
            </button>
          </div>
        </form>

        <div className="lg:col-span-2 rounded-xl border border-brand-border bg-brand-surface p-6 space-y-4">
          <h2 className="text-sm font-semibold text-brand-primary">معاينة شكل الإشعار على الجوال</h2>
          <div className="rounded-2xl bg-zinc-900 text-white p-4 shadow-lg border border-zinc-800">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 overflow-hidden">
                <img src="/icons/sadeem-192.png" alt="سديم" className="w-7 h-7 object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <span className="truncate">{title.trim() || 'عنوان الإشعار'}</span>
                  <span className="text-xs font-normal text-zinc-400 shrink-0">• الآن</span>
                </div>
                <p className="text-xs text-zinc-200 mt-1 leading-relaxed break-words">
                  {message.trim() || 'نص الإشعار التسويقي يظهر هنا...'}
                </p>
              </div>
            </div>
          </div>
          <p className="text-xs text-brand-muted leading-relaxed">
            ملاحظة: يتم إرسال الإشعارات عبر Web Push إلى الأجهزة التي فعّلت التنبيهات. تتم معالجة الإرسال في الخلفية على دفعات لضمان استقرار الخادم.
          </p>
        </div>
      </div>
    </div>
  );
}
