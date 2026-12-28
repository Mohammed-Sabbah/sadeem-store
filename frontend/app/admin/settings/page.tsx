'use client';

import React, { useState, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { adminService } from '@/features/admin/services/admin.service';
import { returnRequestService } from '@/features/returns/services/returnRequest.service';
import {
  ADMIN_QUERY_KEYS,
  useAdminDeliveryEarningsConfigQuery,
} from '@/features/admin/queries/useAdminQueries';

const DELIVERY_MODE_META: Record<
  string,
  { title: string; description: string; stages: Array<{ key: string; label: string }> }
> = {
  LOCAL_ONLY: {
    title: 'توصيل محلي مباشر (LOCAL_ONLY)',
    description: 'الطلبات التي تكون المتاجر والزبون فيها ضمن نفس المنطقة.',
    stages: [{ key: 'localDelivery', label: 'التوصيل المحلي' }],
  },
  MIXED_EXTERNAL: {
    title: 'توصيل خارجي متعدد المراحل (MIXED_EXTERNAL)',
    description: 'طلبات خارجية تمر بمرحلة التجميع ثم النقل بين المراكز ثم التسليم النهائي.',
    stages: [
      { key: 'collecting', label: 'التجميع من المتجر' },
      { key: 'transfer', label: 'النقل بين المراكز' },
      { key: 'finalDelivery', label: 'التسليم النهائي' },
    ],
  },
  COLLECTING_FINAL: {
    title: 'توصيل خارجي بمرحلتين (COLLECTING_FINAL)',
    description: 'طلبات خارجية تُجمع إلى المركز ثم تُسلم مباشرة للزبون دون نقل إضافي.',
    stages: [
      { key: 'collecting', label: 'التجميع من المتجر' },
      { key: 'finalDelivery', label: 'التسليم النهائي' },
    ],
  },
};

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: earningsData, isLoading: isLoadingEarnings } = useAdminDeliveryEarningsConfigQuery();
  const { data: returnSettings } = useQuery({
    queryKey: ['returns', 'settings'],
    queryFn: () => returnRequestService.getSettings(),
  });
  const [returnsEnabledDraft, setReturnsEnabledDraft] = useState<boolean | null>(null);
  const [returnWindowDraft, setReturnWindowDraft] = useState<string | null>(null);
  const [earningHoldDraft, setEarningHoldDraft] = useState<string | null>(null);

  const effectiveReturnsEnabled = returnsEnabledDraft ?? returnSettings?.returnsEnabled ?? true;
  const effectiveReturnWindow = returnWindowDraft ?? String(returnSettings?.returnWindowHours ?? 24);
  const effectiveEarningHold = earningHoldDraft ?? String(returnSettings?.earningHoldHours ?? 36);

  const returnSettingsMutation = useMutation({
    mutationFn: (payload: { returnsEnabled?: boolean; returnWindowHours?: number; earningHoldHours?: number }) =>
      returnRequestService.updateSettings(payload),
    onSuccess: () => {
      toast.success('تم حفظ إعدادات الاستبدال والترجيع بنجاح');
      void queryClient.invalidateQueries({ queryKey: ['returns', 'settings'] });
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر حفظ إعدادات الترجيع'),
  });

  const [stageOverrides, setStageOverrides] = useState<Record<string, Record<string, string>>>({});

  const stageDrafts = useMemo(() => {
    const next: Record<string, Record<string, string>> = {};
    for (const [mode, stages] of Object.entries(earningsData || {})) {
      next[mode] = {};
      for (const [k, v] of Object.entries(stages || {})) {
        next[mode][k] = String(v);
      }
    }
    for (const [mode, stages] of Object.entries(stageOverrides)) {
      next[mode] = { ...(next[mode] || {}), ...stages };
    }
    return next;
  }, [earningsData, stageOverrides]);

  const earningsMutation = useMutation({
    mutationFn: ({ deliveryType, stagePercentages }: { deliveryType: string; stagePercentages: Record<string, number> }) =>
      adminService.updateDeliveryEarningsConfig(deliveryType, stagePercentages),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث نسب أرباح التوصيل بنجاح');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.deliveryEarnings });
      } else {
        toast.error(res.message || 'تعذر تحديث نسب التوصيل');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء حفظ نسب التوصيل'),
  });

  const handleSaveDeliveryMode = (mode: string) => {
    const meta = DELIVERY_MODE_META[mode];
    const draft = stageDrafts[mode] || {};
    const parsed: Record<string, number> = {};
    let total = 0;

    for (const stage of meta.stages) {
      const val = Number(draft[stage.key]);
      if (!Number.isFinite(val) || val <= 0 || val > 100) {
        toast.error(`قيمة "${stage.label}" يجب أن تكون أكبر من 0 وحتى 100`);
        return;
      }
      const rounded = Number(val.toFixed(2));
      parsed[stage.key] = rounded;
      total += rounded;
    }

    if (Math.abs(total - 100) > 1e-9) {
      toast.error(`مجموع النسب يجب أن يساوي 100% (الحالي: ${total.toFixed(2)}%)`);
      return;
    }

    earningsMutation.mutate({ deliveryType: mode, stagePercentages: parsed });
  };

  if (isLoadingEarnings) {
    return <BrandLoader label="جارٍ تحميل إعدادات التوصيل..." />;
  }

  return (
    <div className="space-y-6 font-almarai text-right">
      <div>
        <h1 className="text-xl font-black text-brand-dark">إعدادات التوصيل</h1>
        <p className="text-xs text-brand-muted mt-1">
          ضبط توزيع نسب أرباح مناديب التوصيل لكل مسار.
        </p>
      </div>

      {/* Fixed platform rules overview */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">حصة المنصة من التوصيل</span>
          <strong className="text-xl font-black text-brand-primary tabular-nums block">30% دائمة</strong>
          <p className="text-[11px] text-brand-muted m-0">
            تُسجّل تلقائياً في سجل الحركات عند اكتمال تسليم مجموعة الطلب.
          </p>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">حصة السائقين من التوصيل</span>
          <strong className="text-xl font-black text-brand-trust tabular-nums block">70%</strong>
          <p className="text-[11px] text-brand-muted m-0">
            تُوزّع على مراحل التوصيل حسب النسب المضبوطة أدناه.
          </p>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">عمولة جوال باي</span>
          <strong className="text-xl font-black text-rose-700 tabular-nums block">1 ₪ / 100 ₪</strong>
          <p className="text-[11px] text-brand-muted m-0">
            تُخصم من صافي أرباح المنصة للطلبات المدفوعة عبر جوال باي.
          </p>
        </div>
      </section>

      {/* Delivery earnings configuration */}
      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-black text-brand-dark">توزيع نسب أرباح السائقين (من حصة التوصيل 70%)</h2>
          <p className="text-xs text-brand-muted mt-0.5">
            يجب أن يساوي مجموع نسب المراحل 100% لكل نوع توصيل.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {Object.entries(DELIVERY_MODE_META).map(([mode, meta]) => {
            const draft = stageDrafts[mode] || {};
            const sum = meta.stages.reduce((acc, s) => acc + (Number(draft[s.key]) || 0), 0);
            const isValidSum = Math.abs(sum - 100) <= 1e-9;

            return (
              <div key={mode} className="bg-brand-card rounded-2xl border border-brand-border p-5 shadow-2xs flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div>
                    <h3 className="text-xs font-black text-brand-dark">{meta.title}</h3>
                    <p className="text-[11px] text-brand-muted mt-1 leading-relaxed">{meta.description}</p>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-brand-border/60">
                    {meta.stages.map((stage) => (
                      <div key={stage.key} className="flex items-center justify-between gap-3">
                        <label className="text-xs font-bold text-brand-dark">{stage.label}</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0.01"
                            max="100"
                            step="0.01"
                            value={draft[stage.key] ?? ''}
                            onChange={(e) =>
                              setStageOverrides((prev) => ({
                                ...prev,
                                [mode]: {
                                  ...(prev[mode] || {}),
                                  [stage.key]: e.target.value,
                                },
                              }))
                            }
                            className="w-24 h-9 px-2.5 rounded-lg border border-brand-border bg-brand-surface text-xs font-bold text-left tabular-nums"
                          />
                          <span className="text-xs font-bold text-brand-muted">%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-brand-border/60 flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-black tabular-nums ${isValidSum ? 'text-emerald-700' : 'text-red-600'}`}>
                    المجموع: {sum.toFixed(2)}%
                  </span>
                  <button
                    type="button"
                    disabled={earningsMutation.isPending || !isValidSum}
                    onClick={() => handleSaveDeliveryMode(mode)}
                    className="h-9 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    حفظ المسار
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="bg-brand-card rounded-2xl border border-brand-border p-5 space-y-4">
        <div className="border-b border-brand-border/60 pb-3">
          <h2 className="text-sm font-black text-brand-dark m-0">إعدادات الاستبدال والترجيع وحماية الأرباح</h2>
          <p className="text-xs text-brand-muted mt-1 m-0">
            تحديد مهلة تواصل الزبون مع الإدارة (الافتراضي 24 ساعة) وفترة حجز أرباح المتاجر العامة قبل التحرير (الافتراضي 36 ساعة من التسليم؛ المطاعم غير مشمولة).
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 items-end">
          <label className="flex items-center gap-2.5 text-xs font-bold text-brand-dark cursor-pointer">
            <input
              type="checkbox"
              checked={effectiveReturnsEnabled}
              onChange={(e) => setReturnsEnabledDraft(e.target.checked)}
              className="w-4 h-4 accent-brand-primary"
            />
            تفعيل استقبال طلبات الاستبدال والترجيع
          </label>

          <div>
            <label className="block text-xs font-bold text-brand-dark mb-1">مهلة تواصل الزبون (بالساعات)</label>
            <input
              type="number"
              min={1}
              max={720}
              value={effectiveReturnWindow}
              onChange={(e) => setReturnWindowDraft(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-brand-border bg-brand-surface text-xs font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-brand-dark mb-1">مدة حجز أرباح المتجر (بالساعات)</label>
            <input
              type="number"
              min={0}
              max={720}
              value={effectiveEarningHold}
              onChange={(e) => setEarningHoldDraft(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-brand-border bg-brand-surface text-xs font-bold"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={returnSettingsMutation.isPending}
            onClick={() => {
              const parsedHold = Number(effectiveEarningHold);
              returnSettingsMutation.mutate({
                returnsEnabled: effectiveReturnsEnabled,
                returnWindowHours: Number(effectiveReturnWindow) || 24,
                earningHoldHours: Number.isFinite(parsedHold) && parsedHold >= 0 ? Math.round(parsedHold) : 36,
              });
            }}
            className="h-9 px-5 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black cursor-pointer"
          >
            حفظ إعدادات الترجيع
          </button>
        </div>
      </section>
    </div>
  );
}
