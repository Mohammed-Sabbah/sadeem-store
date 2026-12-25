'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Store,
  Truck,
  Users,
} from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { adminService } from '@/features/admin/services/admin.service';
import type { AdminStoreItem, AdminUserItem } from '@/features/admin/types/admin.types';

type PromoAudience =
  | 'all_subscribed'
  | 'no_orders'
  | 'sellers_all'
  | 'sellers_general'
  | 'sellers_restaurant'
  | 'drivers'
  | 'specific_store'
  | 'specific_driver';

type AudienceGroup = 'customers' | 'sellers' | 'drivers' | 'specific';

interface PromoStats {
  pushEnabled: boolean;
  totalSubscribedCustomers: number;
  noOrdersSubscribedCustomers: number;
  audiences?: Record<string, number>;
}

const GROUP_TABS: Array<{
  id: AudienceGroup;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultAudience: PromoAudience;
}> = [
  { id: 'customers', label: 'الزبائن', icon: Users, defaultAudience: 'all_subscribed' },
  { id: 'sellers', label: 'التجار والمطاعم', icon: Store, defaultAudience: 'sellers_all' },
  { id: 'drivers', label: 'الديليفري', icon: Truck, defaultAudience: 'drivers' },
  { id: 'specific', label: 'جهة محددة', icon: Search, defaultAudience: 'specific_store' },
];

const AUDIENCE_BY_GROUP: Record<
  AudienceGroup,
  Array<{ id: PromoAudience; label: string; description: string; defaultUrl: string }>
> = {
  customers: [
    {
      id: 'all_subscribed',
      label: 'كل الزبائن المشتركين',
      description: 'جميع الزبائن المفعّلين لإشعارات المتصفح والتطبيق',
      defaultUrl: '/',
    },
    {
      id: 'no_orders',
      label: 'زبائن بدون طلبات سابقة',
      description: 'زبائن مشتركين بالإشعارات ولم ينفذوا أي طلب بعد',
      defaultUrl: '/explore',
    },
  ],
  sellers: [
    {
      id: 'sellers_all',
      label: 'كل التجار والمطاعم',
      description: 'جميع المتاجر العامة والمطاعم المعتمدة والنشطة',
      defaultUrl: '/merchant',
    },
    {
      id: 'sellers_general',
      label: 'المتاجر العامة فقط',
      description: 'أصحاب المتاجر غير المصنفة كمطاعم',
      defaultUrl: '/merchant/orders',
    },
    {
      id: 'sellers_restaurant',
      label: 'المطاعم فقط',
      description: 'أصحاب المطاعم النشطة والمعتمدة',
      defaultUrl: '/merchant/orders',
    },
  ],
  drivers: [
    {
      id: 'drivers',
      label: 'كل مناديب التوصيل',
      description: 'جميع السائقين النشطين المشتركين بإشعارات الجهاز',
      defaultUrl: '/driver',
    },
  ],
  specific: [
    {
      id: 'specific_store',
      label: 'متجر أو مطعم محدد',
      description: 'إرسال تنبيه مباشر لصاحب متجر أو مطعم بعينه',
      defaultUrl: '/merchant/orders',
    },
    {
      id: 'specific_driver',
      label: 'مندوب توصيل محدد',
      description: 'إرسال تنبيه مباشر لمندوب توصيل بعينه',
      defaultUrl: '/driver',
    },
  ],
};

const QUICK_TEMPLATES = [
  {
    label: 'عرض للزبائن',
    title: 'إلك معزّة خاصة من سديم 💛',
    message: 'عروض جديدة بانتظارك اليوم، تصفح المتاجر واطلب الآن!',
    url: '/explore',
  },
  {
    label: 'تذكير أول طلب',
    title: 'جاهز لأول طلب من سديم؟ 🛍️',
    message: 'اكتشف أقرب المتاجر والمطاعم واطلب بضغطة زر.',
    url: '/explore',
  },
  {
    label: 'تنبيه للتجار',
    title: 'تحديث مهم لشركاء سديم',
    message: 'يرجى مراجعة الطلبات الواردة وتحديث حالة التوفر في لوحة التاجر.',
    url: '/merchant/orders',
  },
  {
    label: 'تنبيه للمناديب',
    title: 'تنبيه من إدارة التوصيل 🚚',
    message: 'يرجى مراجعة بوابة المهام المتاحة والاستعداد لاستلام الطلبات.',
    url: '/driver',
  },
];

const TARGET_PRESETS = [
  { label: 'الرئيسية', value: '/' },
  { label: 'استكشف المتاجر', value: '/explore' },
  { label: 'لوحة التاجر', value: '/merchant' },
  { label: 'طلبات التاجر', value: '/merchant/orders' },
  { label: 'بوابة الديليفري', value: '/driver' },
];

export default function AdminPromoNotificationsPage() {
  const toast = useToast();
  const [stats, setStats] = useState<PromoStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);

  const [activeGroup, setActiveGroup] = useState<AudienceGroup>('customers');
  const [audience, setAudience] = useState<PromoAudience>('all_subscribed');
  const [title, setTitle] = useState('إلك معزّة خاصة من سديم 💛');
  const [message, setMessage] = useState('عروض جديدة بانتظارك اليوم، تصفح المتاجر واطلب الآن!');
  const [targetUrl, setTargetUrl] = useState('/');
  const [isSending, setIsSending] = useState(false);

  const [stores, setStores] = useState<AdminStoreItem[]>([]);
  const [drivers, setDrivers] = useState<AdminUserItem[]>([]);
  const [isLoadingTargets, setIsLoadingTargets] = useState(false);
  const [targetId, setTargetId] = useState('');
  const [targetSearch, setTargetSearch] = useState('');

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

  useEffect(() => {
    if (audience === 'specific_store' && stores.length === 0) {
      setIsLoadingTargets(true);
      void adminService
        .getStores({ approveStatus: 'approved', status: 'active', limit: 100 })
        .then((res) => {
          if (res.success) setStores(res.data || []);
        })
        .finally(() => setIsLoadingTargets(false));
    } else if (audience === 'specific_driver' && drivers.length === 0) {
      setIsLoadingTargets(true);
      void adminService
        .getUsers({ role: 'driver', status: 'active', limit: 100 })
        .then((res) => {
          if (res.success) setDrivers(res.data || []);
        })
        .finally(() => setIsLoadingTargets(false));
    }
  }, [audience, stores.length, drivers.length]);

  const isSpecificTarget = audience === 'specific_store' || audience === 'specific_driver';

  const targetItems = useMemo(() => {
    if (audience === 'specific_store') {
      return stores.map((s) => ({
        id: s._id,
        label: s.name,
        badge: s.storeType === 'restaurant' ? 'مطعم' : 'متجر عام',
        sublabel: s.ownerId?.phoneNumber || s.ownerId?.name || '',
      }));
    }
    if (audience === 'specific_driver') {
      return drivers.map((d) => ({
        id: d._id,
        label: d.name,
        badge: 'مندوب',
        sublabel: d.phoneNumber || '',
      }));
    }
    return [];
  }, [audience, stores, drivers]);

  const filteredTargets = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    if (!q) return targetItems;
    return targetItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.sublabel.toLowerCase().includes(q)
    );
  }, [targetItems, targetSearch]);

  const selectedTarget = useMemo(
    () => targetItems.find((item) => item.id === targetId) || null,
    [targetItems, targetId]
  );

  const getAudienceCount = (id: PromoAudience): number => {
    if (id === 'specific_store' || id === 'specific_driver') {
      return targetId ? 1 : 0;
    }
    if (stats?.audiences && typeof stats.audiences[id] === 'number') {
      return stats.audiences[id];
    }
    if (id === 'all_subscribed') return stats?.totalSubscribedCustomers ?? 0;
    if (id === 'no_orders') return stats?.noOrdersSubscribedCustomers ?? 0;
    return 0;
  };

  const targetCount = getAudienceCount(audience);

  const handleSelectAudience = (next: PromoAudience) => {
    setAudience(next);
    setTargetId('');
    setTargetSearch('');
    const allOptions = Object.values(AUDIENCE_BY_GROUP).flat();
    const option = allOptions.find((item) => item.id === next);
    if (option) {
      setTargetUrl(option.defaultUrl);
    }
  };

  const handleSelectGroup = (group: AudienceGroup) => {
    setActiveGroup(group);
    const tab = GROUP_TABS.find((t) => t.id === group);
    if (tab) {
      handleSelectAudience(tab.defaultAudience);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    const cleanUrl = targetUrl.trim() || '/';

    if (isSpecificTarget && !targetId) {
      toast.error(
        audience === 'specific_store'
          ? 'يرجى اختيار المتجر أو المطعم المستهدف'
          : 'يرجى اختيار مندوب التوصيل المستهدف'
      );
      return;
    }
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
      ...(isSpecificTarget ? { targetId } : {}),
      targetUrl: cleanUrl,
    });
    setIsSending(false);

    if (res.success && res.data) {
      toast.success(`تم إرسال الإشعار بنجاح (${res.data.targetedCount} مستلم)`);
      void loadStats();
    } else {
      toast.error(res.message || 'تعذر إرسال الإشعار');
    }
  };

  return (
    <div className="space-y-6 font-almarai" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-brand-dark flex items-center gap-2.5 m-0">
            <span className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </span>
            <span>الإشعارات والتنبيهات العامة</span>
          </h1>
          <p className="text-xs text-brand-muted mt-1.5 mb-0">
            أرسل إشعارات فورية إلى شاشة القفل وجرس الإشعارات للزبائن أو التجار أو المطاعم أو الديليفري.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={isLoadingStats}
          className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl border border-brand-border bg-brand-card text-xs font-bold text-brand-dark hover:bg-brand-surface transition-colors disabled:opacity-50 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStats ? 'animate-spin' : ''}`} />
          <span>تحديث الإحصائيات</span>
        </button>
      </div>

      {/* KPI Metrics */}
      {isLoadingStats ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 rounded-2xl bg-brand-card border border-brand-border/75 p-5 flex flex-col justify-between animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="w-24 h-3.5 rounded bg-brand-bg" />
                <div className="w-9 h-9 rounded-xl bg-brand-bg" />
              </div>
              <div className="w-16 h-7 rounded bg-brand-bg" />
              <div className="w-32 h-3 rounded bg-brand-bg" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 flex flex-col justify-between gap-3 shadow-[0_1px_3px_rgba(23,23,42,0.03)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-brand-muted">الزبائن المشتركون</span>
              <div className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="text-[26px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
              {getAudienceCount('all_subscribed')}
            </div>
            <div className="text-[11px] text-brand-muted tabular-nums">
              بدون طلبات سابقة: <strong className="text-brand-dark">{getAudienceCount('no_orders')}</strong>
            </div>
          </div>

          <div className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 flex flex-col justify-between gap-3 shadow-[0_1px_3px_rgba(23,23,42,0.03)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-brand-muted">التجار والمطاعم</span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <Store className="w-4 h-4" />
              </div>
            </div>
            <div className="text-[26px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
              {getAudienceCount('sellers_all')}
            </div>
            <div className="text-[11px] text-brand-muted tabular-nums">
              متاجر: <strong className="text-brand-dark">{getAudienceCount('sellers_general')}</strong> • مطاعم:{' '}
              <strong className="text-brand-dark">{getAudienceCount('sellers_restaurant')}</strong>
            </div>
          </div>

          <div className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 flex flex-col justify-between gap-3 shadow-[0_1px_3px_rgba(23,23,42,0.03)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-brand-muted">مناديب التوصيل</span>
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4" />
              </div>
            </div>
            <div className="text-[26px] font-extrabold text-brand-dark tabular-nums tracking-tight leading-none">
              {getAudienceCount('drivers')}
            </div>
            <div className="text-[11px] text-brand-muted">مفعّلون لإشعارات الجهاز</div>
          </div>

          <div className="bg-brand-card rounded-2xl border border-brand-border/75 p-5 flex flex-col justify-between gap-3 shadow-[0_1px_3px_rgba(23,23,42,0.03)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-brand-muted">حالة Web Push</span>
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  stats?.pushEnabled
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black ${
                  stats?.pushEnabled
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    stats?.pushEnabled ? 'bg-emerald-600' : 'bg-amber-600'
                  }`}
                />
                {stats?.pushEnabled ? 'مفعّل وجاهز' : 'غير مفعّل'}
              </span>
            </div>
            <div className="text-[11px] text-brand-muted">
              {stats?.pushEnabled ? 'مفاتيح VAPID مضبوطة في الخادم' : 'تحقق من مفاتيح VAPID في الخادم'}
            </div>
          </div>
        </div>
      )}

      {/* Composer + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-brand-card rounded-2xl border border-brand-border/75 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] space-y-6"
        >
          {/* Step 1: Audience Group Tabs */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-brand-dark">1. الفئة المستهدفة</label>
              <span className="text-[11px] text-brand-muted">اختر الشريحة أو الجهة</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 rounded-xl bg-brand-surface border border-brand-border/70">
              {GROUP_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeGroup === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectGroup(tab.id)}
                    className={`flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-brand-card text-brand-primary shadow-2xs border border-brand-border/60'
                        : 'text-brand-muted hover:text-brand-dark'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Sub-options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {AUDIENCE_BY_GROUP[activeGroup].map((option) => {
                const selected = audience === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleSelectAudience(option.id)}
                    className={`text-right rounded-xl border p-3.5 transition-all cursor-pointer ${
                      selected
                        ? 'border-brand-primary bg-brand-primary-soft/50 ring-1 ring-brand-primary/20'
                        : 'border-brand-border bg-brand-surface/50 hover:border-brand-muted/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-brand-dark">{option.label}</span>
                      {option.id !== 'specific_store' && option.id !== 'specific_driver' && (
                        <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-brand-card border border-brand-border/70 text-brand-primary tabular-nums">
                          {getAudienceCount(option.id)}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-brand-muted mt-1 mb-0 leading-relaxed">
                      {option.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Specific Store / Driver Picker */}
          {isSpecificTarget && (
            <div className="rounded-xl border border-brand-border bg-brand-surface p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-black text-brand-dark">
                  {audience === 'specific_store' ? 'تحديد المتجر أو المطعم' : 'تحديد مندوب التوصيل'}
                </label>
                {selectedTarget && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{selectedTarget.label}</span>
                  </span>
                )}
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-brand-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={targetSearch}
                  onChange={(e) => setTargetSearch(e.target.value)}
                  placeholder={
                    audience === 'specific_store'
                      ? 'ابحث باسم المتجر أو المطعم أو المالك...'
                      : 'ابحث باسم المندوب أو رقم الجوال...'
                  }
                  className="w-full h-9 rounded-lg border border-brand-border bg-brand-card pr-9 pl-3 text-xs text-brand-dark focus:outline-none focus:ring-2 focus:ring-brand-primary/25"
                />
              </div>

              {isLoadingTargets ? (
                <div className="text-xs text-brand-muted py-3 text-center">جاري تحميل القائمة...</div>
              ) : filteredTargets.length === 0 ? (
                <div className="text-xs text-brand-muted py-3 text-center">لا توجد نتائج مطابقة.</div>
              ) : (
                <div className="max-h-44 overflow-y-auto divide-y divide-brand-border/60 rounded-xl border border-brand-border bg-brand-card">
                  {filteredTargets.map((item) => {
                    const active = targetId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTargetId(item.id)}
                        className={`w-full text-right px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-brand-primary-soft text-brand-primary font-bold'
                            : 'hover:bg-brand-surface text-brand-dark'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="truncate">{item.label}</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-surface text-brand-muted shrink-0">
                            {item.badge}
                          </span>
                        </div>
                        {item.sublabel && (
                          <span className="text-[11px] text-brand-muted shrink-0 tabular-nums" dir="ltr">
                            {item.sublabel}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Step 2: Message Content + Quick Templates */}
          <div className="space-y-4 pt-4 border-t border-brand-border/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-black text-brand-dark">2. محتوى الإشعار</label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => {
                      setTitle(tpl.title);
                      setMessage(tpl.message);
                      setTargetUrl(tpl.url);
                    }}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-brand-border bg-brand-surface text-brand-muted hover:text-brand-primary hover:border-brand-primary/40 transition-colors cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="promo-title" className="text-xs font-bold text-brand-dark">
                  العنوان
                </label>
                <span className="text-[11px] text-brand-muted tabular-nums">{title.trim().length}/80</span>
              </div>
              <input
                id="promo-title"
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: إلك معزّة خاصة من سديم 💛"
                className="w-full h-10 rounded-xl border border-brand-border bg-brand-surface px-3.5 text-sm text-brand-dark focus:outline-none focus:ring-2 focus:ring-brand-primary/25"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="promo-message" className="text-xs font-bold text-brand-dark">
                  نص الرسالة
                </label>
                <span className="text-[11px] text-brand-muted tabular-nums">{message.trim().length}/240</span>
              </div>
              <textarea
                id="promo-message"
                rows={3}
                maxLength={240}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="اكتب نص الإشعار الذي سيظهر على شاشة الهاتف..."
                className="w-full rounded-xl border border-brand-border bg-brand-surface px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:ring-2 focus:ring-brand-primary/25 resize-none"
                required
              />
            </div>

            <div>
              <label htmlFor="promo-target-url" className="block text-xs font-bold text-brand-dark mb-1.5">
                الوجهة عند الضغط على الإشعار
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {TARGET_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setTargetUrl(preset.value)}
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                      targetUrl === preset.value
                        ? 'border-brand-primary bg-brand-primary text-white'
                        : 'border-brand-border bg-brand-surface text-brand-muted hover:text-brand-dark'
                    }`}
                  >
                    {preset.label}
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
                className="w-full h-9 rounded-xl border border-brand-border bg-brand-surface px-3.5 text-xs text-brand-dark focus:outline-none focus:ring-2 focus:ring-brand-primary/25"
              />
            </div>
          </div>

          {/* Submit Footer */}
          <div className="pt-4 border-t border-brand-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-brand-muted">
              عدد المستلمين المتوقع:{' '}
              <strong className="text-brand-dark tabular-nums">{targetCount}</strong>
            </div>
            <button
              type="submit"
              disabled={isSending || (isSpecificTarget && !targetId)}
              className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'جاري الإرسال...' : 'إرسال الإشعار الآن'}</span>
            </button>
          </div>
        </form>

        {/* Live Mobile Notification Preview */}
        <div className="lg:col-span-5 lg:sticky lg:top-6 bg-brand-card rounded-2xl border border-brand-border/75 p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,23,42,0.03)] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black text-brand-dark m-0">معاينة الإشعار على شاشة الهاتف</h2>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-brand-surface text-brand-muted">
              Web Push
            </span>
          </div>

          {/* Phone Lock-Screen Mockup */}
          <div className="rounded-3xl bg-gradient-to-b from-slate-800 via-slate-900 to-zinc-950 p-4 sm:p-5 text-white shadow-inner border border-slate-800">
            <div className="text-center mb-5 pt-1">
              <div className="text-[11px] text-slate-300 font-medium">الجمعة، 25 ديسمبر</div>
              <div className="text-3xl font-extrabold tracking-tight tabular-nums mt-0.5">18:50</div>
            </div>

            <div className="rounded-2xl bg-zinc-900/95 backdrop-blur p-3.5 shadow-lg border border-white/10">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                  <img src="/icons/sadeem-192.png" alt="سديم" className="w-7 h-7 object-contain" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">
                      {title.trim() || 'عنوان الإشعار'}
                    </span>
                    <span className="text-[10px] text-zinc-400 shrink-0">الآن</span>
                  </div>
                  <p className="text-[11px] text-zinc-200 mt-1 mb-0 leading-relaxed break-words">
                    {message.trim() || 'نص الإشعار يظهر هنا...'}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between text-[10px] text-slate-400 px-1">
              <span className="inline-flex items-center gap-1" dir="ltr">
                <ExternalLink className="w-3 h-3" />
                {targetUrl.trim() || '/'}
              </span>
              <span>سديم • PWA</span>
            </div>
          </div>

          <div className="rounded-xl bg-brand-surface border border-brand-border/70 p-3.5 text-[11px] text-brand-muted leading-relaxed space-y-1">
            <div>
              • يظهر الإشعار خارج التطبيق على شاشة القفل للأجهزة المفعّلة للـ Web Push.
            </div>
            <div>
              • للتجار والمطاعم والسائقين، يُحفظ الإشعار أيضاً داخل <strong>جرس الإشعارات</strong> في لوحاتهم.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
