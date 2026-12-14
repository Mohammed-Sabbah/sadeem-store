'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useDeliveryBoardQuery, useDeliveryBoardMutations } from '@/features/admin/queries/useDeliveryBoard';
import { formatRelativeMinutes, getTaskTypeBadge } from '@/features/admin/utils/deliveryErrors';

const FAILURE_REASON_LABELS: Record<string, string> = {
  customer_no_answer: 'الزبون لم يرد',
  wrong_address: 'عنوان خاطئ',
  customer_refused: 'رفض الاستلام',
  other: 'سبب آخر',
};

function DeliveryArchiveContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<'failed' | 'completed' | 'transfers'>(
    initialTab === 'completed' || initialTab === 'transfers' ? initialTab : 'failed'
  );
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (initialTab === 'failed' || initialTab === 'completed' || initialTab === 'transfers') {
      setTab(initialTab);
    }
  }, [initialTab]);

  const { data: board, isLoading, refetch, isFetching } = useDeliveryBoardQuery({ search });
  const { retryTaskMutation } = useDeliveryBoardMutations();

  if (isLoading) {
    return <BrandLoader label="جارٍ تحميل سجل التوصيل..." />;
  }

  const failedTasks = board?.failedTasks || [];
  const completedTasks = board?.completedTodayTasks || [];
  const inTransit = board?.wayToHub.inTransit || [];

  return (
    <div className="space-y-5 font-almarai text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-brand-dark m-0">سجل التوصيل والمشاكل</h1>
          <p className="text-xs text-brand-muted mt-1 m-0">
            متابعة المهام الفاشلة، المهام المكتملة اليوم، وحركة التحويل بين المراكز.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="h-10 px-3.5 rounded-xl border border-brand-border bg-brand-card text-xs font-bold text-brand-dark cursor-pointer"
          >
            {isFetching ? 'جارٍ التحديث...' : 'تحديث'}
          </button>
          <Link
            href="/admin/delivery"
            className="h-10 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black inline-flex items-center no-underline"
          >
            العودة للوحة الإسناد ←
          </Link>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="bg-brand-card rounded-xl border border-brand-border p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTab('failed')}
            className={`h-9 px-3.5 rounded-lg text-xs font-black cursor-pointer ${
              tab === 'failed'
                ? 'bg-red-600 text-white'
                : 'bg-brand-surface text-brand-dark hover:bg-brand-border/40'
            }`}
          >
            مهام فاشلة ({failedTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('completed')}
            className={`h-9 px-3.5 rounded-lg text-xs font-black cursor-pointer ${
              tab === 'completed'
                ? 'bg-emerald-600 text-white'
                : 'bg-brand-surface text-brand-dark hover:bg-brand-border/40'
            }`}
          >
            مكتملة اليوم ({completedTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('transfers')}
            className={`h-9 px-3.5 rounded-lg text-xs font-black cursor-pointer ${
              tab === 'transfers'
                ? 'bg-brand-primary text-white'
                : 'bg-brand-surface text-brand-dark hover:bg-brand-border/40'
            }`}
          >
            التحويلات بين الهبات ({inTransit.length})
          </button>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث برقم المهمة، الطلب، أو المندوب..."
          className="h-9 px-3 rounded-lg border border-brand-border bg-brand-surface text-xs w-full sm:w-64"
        />
      </div>

      {/* Tab 1: Failed */}
      {tab === 'failed' && (
        <div className="bg-brand-card rounded-2xl border border-brand-border overflow-hidden">
          {failedTasks.length === 0 ? (
            <div className="p-12 text-center text-xs text-brand-muted">لا توجد مهام فاشلة حالياً.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead className="bg-brand-surface border-b border-brand-border text-brand-muted">
                  <tr>
                    <th className="p-3.5 font-black">المهمة</th>
                    <th className="p-3.5 font-black">المندوب</th>
                    <th className="p-3.5 font-black">الطلبات الفاشلة والسبب</th>
                    <th className="p-3.5 font-black">الوقت</th>
                    <th className="p-3.5 font-black">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border/60">
                  {failedTasks.map((t) => {
                    const failedItems = (t.items || []).filter((i) => i.outcome === 'failed');
                    return (
                      <tr key={t._id} className="hover:bg-brand-surface/40">
                        <td className="p-3.5 font-mono font-bold">T-{t._id.slice(-4)}</td>
                        <td className="p-3.5 font-bold text-brand-dark">{t.driver?.name || '—'}</td>
                        <td className="p-3.5 space-y-1">
                          {failedItems.map((i, idx) => (
                            <div key={idx} className="text-red-700 font-bold">
                              {i.orderNumber} — {FAILURE_REASON_LABELS[i.failureReason || ''] || t.failureReason || 'فشل التسليم'}
                              {i.failureNote ? ` (${i.failureNote})` : ''}
                            </div>
                          ))}
                        </td>
                        <td className="p-3.5 text-brand-muted">{formatRelativeMinutes(t.failedAt || t.createdAt).text}</td>
                        <td className="p-3.5">
                          <button
                            type="button"
                            disabled={retryTaskMutation.isPending}
                            onClick={() => retryTaskMutation.mutate(t._id)}
                            className="h-8 px-3.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white font-black cursor-pointer disabled:opacity-50"
                          >
                            إعادة محاولة
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Completed Today */}
      {tab === 'completed' && (
        <div className="bg-brand-card rounded-2xl border border-brand-border overflow-hidden">
          {completedTasks.length === 0 ? (
            <div className="p-12 text-center text-xs text-brand-muted">لا توجد مهام مكتملة اليوم.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead className="bg-brand-surface border-b border-brand-border text-brand-muted">
                  <tr>
                    <th className="p-3.5 font-black">المهمة</th>
                    <th className="p-3.5 font-black">النوع</th>
                    <th className="p-3.5 font-black">المندوب</th>
                    <th className="p-3.5 font-black">عدد الطلبات</th>
                    <th className="p-3.5 font-black">وقت الإكمال</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border/60">
                  {completedTasks.map((t) => {
                    const badge = getTaskTypeBadge(t.type);
                    return (
                      <tr key={t._id} className="hover:bg-brand-surface/40">
                        <td className="p-3.5 font-mono font-bold">T-{t._id.slice(-4)}</td>
                        <td className="p-3.5">
                          <span className={`px-2 py-0.5 rounded border font-bold ${badge.cls}`}>{badge.label}</span>
                        </td>
                        <td className="p-3.5 font-bold text-brand-dark">{t.driver?.name || '—'}</td>
                        <td className="p-3.5 font-bold">{t.totalItemsCount || t.items?.length || 0}</td>
                        <td className="p-3.5 text-emerald-700 font-bold tabular-nums">
                          {t.completedAt
                            ? new Date(t.completedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Hub Transfers */}
      {tab === 'transfers' && (
        <div className="bg-brand-card rounded-2xl border border-brand-border overflow-hidden">
          {inTransit.length === 0 ? (
            <div className="p-12 text-center text-xs text-brand-muted">
              لا توجد شحنات تحويل جارية بين المراكز حالياً (وصل للهب: {board?.wayToHub.arrivedCount || 0}).
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead className="bg-brand-surface border-b border-brand-border text-brand-muted">
                  <tr>
                    <th className="p-3.5 font-black">المهمة</th>
                    <th className="p-3.5 font-black">المسار</th>
                    <th className="p-3.5 font-black">المندوب</th>
                    <th className="p-3.5 font-black">عدد الطلبات</th>
                    <th className="p-3.5 font-black">منذ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border/60">
                  {inTransit.map((tr) => (
                    <tr key={tr.taskId} className="hover:bg-brand-surface/40">
                      <td className="p-3.5 font-mono font-bold">T-{tr.taskId.slice(-4)}</td>
                      <td className="p-3.5 font-bold text-brand-dark">
                        من هب {tr.fromRegionId} ← {tr.toRegionId || 'الهب'}
                      </td>
                      <td className="p-3.5 font-bold">{tr.driverName}</td>
                      <td className="p-3.5 font-bold">{tr.ordersCount}</td>
                      <td className="p-3.5 text-brand-muted">{formatRelativeMinutes(tr.startedAt).text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminDeliveryArchivePage() {
  return (
    <Suspense fallback={<BrandLoader label="جارٍ تحميل سجل التوصيل..." />}>
      <DeliveryArchiveContent />
    </Suspense>
  );
}
