'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService, generateIdempotencyKey } from '@/features/admin/services/admin.service';
import { ADMIN_QUERY_KEYS, useAdminOverviewQuery } from '@/features/admin/queries/useAdminQueries';
import type { AdminUserItem } from '@/features/admin/types/admin.types';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useToast } from '@/components/ui/toast';
import { IconPlus, IconTruck } from '@/components/ui/icons';

export default function AdminCouriersPage() {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');

  const [page, setPage] = useState(1);
  const [payoutDriver, setPayoutDriver] = useState<AdminUserItem | null>(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const payoutIdempRef = useRef<{ signature: string; key: string } | null>(null);

  const { metrics: overviewMetrics } = useAdminOverviewQuery();

  const {
    data: driversRes,
    isLoading,
    isError: isDriversError,
    refetch: refetchDrivers,
  } = useQuery({
    queryKey: [...ADMIN_QUERY_KEYS.drivers, page],
    queryFn: async () => {
      const res = await adminService.getUsers({ role: 'driver', page, limit: 50 });
      if (!res.success) throw new Error('تعذر جلب قائمة المناديب');
      return res;
    },
    staleTime: 20_000,
    placeholderData: (prev) => prev,
  });

  const {
    data: driverBalRes,
    isLoading: isLoadingBal,
    isError: isBalError,
    refetch: refetchBal,
  } = useQuery({
    queryKey: ['admin', 'driver-balance', payoutDriver?._id || ''],
    queryFn: async () => {
      const res = await adminService.getDriverBalance(payoutDriver!._id);
      if (!res.success) throw new Error('تعذر جلب رصيد المندوب');
      return res;
    },
    enabled: Boolean(payoutDriver),
    staleTime: 5_000,
  });

  const drivers = useMemo(() => driversRes?.data || [], [driversRes]);
  const pagination = driversRes?.pagination || {
    page: 1,
    limit: 50,
    total: drivers.length,
    totalPages: 1,
  };
  const driverBalance = driverBalRes?.data || { available: 0, pending: 0 };

  const createMutation = useMutation({
    mutationFn: () => adminService.createDriver({ name, phoneNumber }),
    onSuccess: (res) => {
      if (res.success) {
        const smsNote = res.smsSent
          ? ' وتم إرسال كلمة المرور المؤقتة إلى هاتفه عبر SMS'
          : ' (يمكن للمندوب استخدام استعادة كلمة المرور لتعيين كلمته)';
        toast.success(`تمت إضافة المندوب بنجاح${smsNote}`);
        setIsAddOpen(false);
        setName('');
        setPhoneNumber('');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.drivers });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر إضافة المندوب');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء إضافة المندوب'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'inActive' }) =>
      adminService.changeDriverStatus(id, status),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث حالة المندوب');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.drivers });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر تغيير حالة المندوب');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء تحديث حالة المندوب'),
  });

  const payoutMutation = useMutation({
    mutationFn: ({
      id,
      amount,
      idempotencyKey,
    }: {
      id: string;
      amount: number;
      idempotencyKey: string;
    }) => adminService.createDriverPayout(id, amount, idempotencyKey),
    onSuccess: (res) => {
      if (res.success) {
        payoutIdempRef.current = null;
        toast.success('تم تسليم وصرف مستحقات المندوب بنجاح');
        setPayoutAmount('');
        if (payoutDriver) {
          void queryClient.invalidateQueries({
            queryKey: ['admin', 'driver-balance', payoutDriver._id],
          });
        }
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.drivers });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر صرف المبلغ');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء صرف مستحقات المندوب'),
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || !phoneNumber.trim()) {
      toast.error('\u064a\u0631\u062c\u0649 \u0625\u062f\u062e\u0627\u0644 \u0627\u0644\u0627\u0633\u0645 \u0648\u0631\u0642\u0645 \u0627\u0644\u062c\u0648\u0627\u0644');
      return;
    }
    createMutation.mutate();
  };

  return (
    <div className="space-y-6 font-almarai text-right">
      {/* Header */}
      <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-brand-dark m-0">
            مناديب التوصيل
          </h2>
          <p className="text-xs text-brand-muted mt-1 m-0">
            إضافة مناديب التوصيل، تفعيل أو إيقاف الحسابات، وصرف مستحقات التوصيل.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
        >
          <IconPlus size={15} aria-hidden="true" />
          <span>إضافة مندوب جديد</span>
        </button>
      </div>

      {/* Driver Earnings Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 sm:p-5 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">مجموع أرباح السائقين</span>
          <strong className="text-2xl font-black text-brand-dark tabular-nums block">
            {overviewMetrics.totalDriverEarnings.toLocaleString('en-US', {
              maximumFractionDigits: 2,
            })}{' '}
            ₪
          </strong>
          <span className="text-[11px] text-brand-muted">70% من رسوم التوصيل المكتملة</span>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 sm:p-5 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">المبالغ المصروفة للسائقين</span>
          <strong className="text-2xl font-black text-brand-trust tabular-nums block">
            {overviewMetrics.totalDriverPayouts.toLocaleString('en-US', {
              maximumFractionDigits: 2,
            })}{' '}
            ₪
          </strong>
          <span className="text-[11px] text-brand-muted">إجمالي حوالات الصرف المعتمدة</span>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 sm:p-5 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">المتبقي المستحق للصرف</span>
          <strong className="text-2xl font-black text-brand-primary tabular-nums block">
            {overviewMetrics.totalDriverPayableBalance.toLocaleString('en-US', {
              maximumFractionDigits: 2,
            })}{' '}
            ₪
          </strong>
          <span className="text-[11px] text-brand-muted">
            {overviewMetrics.activeDrivers} مندوب نشط من {overviewMetrics.totalDrivers}
          </span>
        </div>
      </div>

      {/* Couriers List */}
      <div className="bg-brand-card rounded-2xl border border-brand-border shadow-2xs overflow-hidden">
        {isDriversError ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-xs font-bold text-rose-700 m-0">تعذر تحميل قائمة المناديب</p>
            <button
              type="button"
              onClick={() => void refetchDrivers()}
              className="h-9 px-4 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : isLoading ? (
          <BrandLoader label="جارٍ تحميل قائمة المناديب..." />
        ) : drivers.length === 0 ? (
          <div className="py-16 text-center text-xs text-brand-muted space-y-2">
            <IconTruck size={24} className="mx-auto text-brand-muted" aria-hidden="true" />
            <p className="m-0 font-bold">لا يوجد مناديب مسجلون بعد</p>
          </div>
        ) : (
          <div className="divide-y divide-brand-border">
            {drivers.map((driver) => {
              const isActive = driver.status === 'active';
              return (
                <div
                  key={driver._id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <strong className="text-sm font-black text-brand-dark">
                        {driver.name}
                      </strong>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                          isActive
                            ? 'bg-brand-trust-soft text-brand-trust border-brand-trust-border'
                            : 'bg-stone-100 text-stone-600 border-stone-200'
                        }`}
                      >
                        {isActive ? 'نشط' : 'موقوف'}
                      </span>
                    </div>
                    <p className="text-xs text-brand-muted m-0">
                      <bdi dir="ltr" className="font-mono text-brand-dark">
                        {driver.phoneNumber || 'بدون هاتف'}
                      </bdi>
                      {' · '}
                      <span>أُضيف في {new Date(driver.createdAt).toLocaleDateString('ar-EG')}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums pt-0.5">
                      <span className="text-brand-muted">
                        إجمالي الأرباح:{' '}
                        <strong className="text-brand-dark">
                          {(driver.driverEarnings ?? 0).toLocaleString('en-US', {
                            maximumFractionDigits: 2,
                          })}{' '}
                          ₪
                        </strong>
                      </span>
                      <span className="text-brand-muted">
                        المصروف:{' '}
                        <strong className="text-brand-trust">
                          {(driver.driverPayouts ?? 0).toLocaleString('en-US', {
                            maximumFractionDigits: 2,
                          })}{' '}
                          ₪
                        </strong>
                      </span>
                      <span className="text-brand-muted">
                        المتاح للصرف:{' '}
                        <strong className="text-brand-primary">
                          {(driver.driverBalance ?? 0).toLocaleString('en-US', {
                            maximumFractionDigits: 2,
                          })}{' '}
                          ₪
                        </strong>
                      </span>
                      <span className="text-brand-muted">
                        المهام: <strong className="text-brand-dark">{driver.completedTasksCount ?? 0}</strong> مكتملة
                        {(driver.activeTasksCount ?? 0) > 0
                          ? ` · ${driver.activeTasksCount} نشطة`
                          : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setPayoutDriver(driver);
                        setPayoutAmount('');
                      }}
                      className="h-9 px-3.5 rounded-lg bg-brand-primary-soft hover:bg-brand-primary/15 text-brand-primary-hover text-xs font-bold cursor-pointer transition-colors"
                    >
                      المستحقات والصرف
                    </button>

                    <button
                      type="button"
                      disabled={toggleStatusMutation.isPending}
                      onClick={() =>
                        toggleStatusMutation.mutate({
                          id: driver._id,
                          status: isActive ? 'inActive' : 'active',
                        })
                      }
                      className={`h-9 px-3.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                        isActive
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-brand-trust-border bg-brand-trust-soft text-brand-trust hover:bg-emerald-100'
                      }`}
                    >
                      {isActive ? 'إيقاف' : 'تفعيل'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <AdminPaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          onPageChange={setPage}
          isLoading={isLoading}
        />
      </div>

      {/* Add Driver Modal */}
      <BottomSheet
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="إضافة مندوب توصيل جديد"
        size="sm"
        footer={
          <button
            type="submit"
            form="add-driver-form"
            disabled={createMutation.isPending}
            className="w-full h-11 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
          >
            {createMutation.isPending ? 'جارٍ الحفظ...' : 'حفظ وإضافة المندوب'}
          </button>
        }
      >
        <form id="add-driver-form" onSubmit={handleCreateSubmit} className="space-y-3.5 text-xs">
          <div className="space-y-1">
            <label htmlFor="drv-name" className="block font-bold text-brand-dark">
              الاسم الكامل
            </label>
            <input
              id="drv-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: محمد حسن"
              required
              className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-xs text-brand-dark"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="drv-phone" className="block font-bold text-brand-dark">
              رقم الجوال
            </label>
            <input
              id="drv-phone"
              type="tel"
              dir="ltr"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="0599123456"
              required
              className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-xs font-mono text-brand-dark"
            />
          </div>

          <p className="text-[11px] text-brand-muted m-0">
            يُنشئ الخادم كلمة مرور مؤقتة عشوائية ويرسلها برسالة SMS إلى رقم جوال المندوب (عند تفعيل خدمة الرسائل)، كما يمكنه تعيين كلمة جديدة عبر «استعادة كلمة المرور».
          </p>
        </form>
      </BottomSheet>

      {/* Driver Payout Sheet */}
      <BottomSheet
        isOpen={Boolean(payoutDriver)}
        onClose={() => setPayoutDriver(null)}
        title={`مستحقات المندوب: ${payoutDriver?.name || ''}`}
        size="sm"
      >
        <div className="space-y-4 text-xs">
          {isLoadingBal ? (
            <div className="py-6 text-center text-brand-muted">جارٍ تحميل الرصيد...</div>
          ) : isBalError ? (
            <div className="py-4 text-center space-y-2">
              <p className="text-xs font-bold text-rose-700 m-0">تعذر جلب رصيد المندوب الحي</p>
              <button
                type="button"
                onClick={() => void refetchBal()}
                className="h-8 px-3 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-brand-surface border border-brand-border p-3">
                <span className="text-[11px] text-brand-muted block">جاهز للصرف (الأرباح المعتمدة − المصروف)</span>
                <strong className="text-lg font-black text-brand-trust tabular-nums">
                  {driverBalance.available.toFixed(2)} ₪
                </strong>
              </div>

              {driverBalance.available > 0 ? (
                <div className="space-y-2.5 pt-2 border-t border-brand-border">
                  <label htmlFor="drv-payout" className="block font-bold text-brand-dark">
                    المبلغ المراد صرفه للمندوب (₪)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="drv-payout"
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={driverBalance.available}
                      value={payoutAmount}
                      onChange={(e) => setPayoutAmount(e.target.value)}
                      placeholder={`الحد ${driverBalance.available.toFixed(2)} ₪`}
                      className="flex-1 h-10 px-3 rounded-xl border border-brand-border bg-white text-xs font-bold text-brand-dark"
                    />
                    <button
                      type="button"
                      onClick={() => setPayoutAmount(String(driverBalance.available))}
                      className="h-10 px-3 rounded-xl border border-brand-border bg-brand-surface text-xs font-bold text-brand-primary cursor-pointer"
                    >
                      الكل
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={
                      payoutMutation.isPending ||
                      !Number(payoutAmount) ||
                      Number(payoutAmount) <= 0 ||
                      Number(payoutAmount) > driverBalance.available
                    }
                    onClick={() => {
                      if (!payoutDriver) return;
                      const roundedAmount = Number(Number(payoutAmount).toFixed(2));
                      const signature = `${payoutDriver._id}:${roundedAmount}`;
                      if (payoutIdempRef.current?.signature !== signature) {
                        payoutIdempRef.current = { signature, key: generateIdempotencyKey() };
                      }
                      payoutMutation.mutate({
                        id: payoutDriver._id,
                        amount: roundedAmount,
                        idempotencyKey: payoutIdempRef.current.key,
                      });
                    }}
                    className="w-full h-10 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {payoutMutation.isPending ? 'جارٍ تسجيل الصرف...' : 'تأكيد صرف المستحقات'}
                  </button>
                </div>
              ) : (
                <p className="text-brand-muted m-0">لا توجد مستحقات جاهزة للصرف حالياً.</p>
              )}
            </>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
