'use client';

import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import React, { useState, Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { adminService } from '@/features/admin/services/admin.service';
import { ADMIN_QUERY_KEYS } from '@/features/admin/queries/useAdminQueries';
import {
  useDeliveryTasksListQuery,
  useDeliveryBoardMutations,
} from '@/features/admin/queries/useDeliveryBoard';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';
import {
  DispatchDetailsDrawer,
  type DispatchDrawerMode,
} from '@/features/admin/components/dispatch/DispatchDetailsDrawer';
import { formatRelativeMinutes, getTaskTypeBadge } from '@/features/admin/utils/deliveryErrors';
import type { AdminDeliveryTask, BoardDriver } from '@/features/admin/types/admin.types';

type TaskStatusTab =
  | 'all'
  | 'pending'
  | 'assigned'
  | 'inprogress'
  | 'completed'
  | 'failed'
  | 'cancelled';

const STATUS_TABS: Array<{
  id: TaskStatusTab;
  label: string;
  activeCls: string;
}> = [
  { id: 'all', label: 'الكل', activeCls: 'bg-brand-dark text-white' },
  { id: 'pending', label: 'بانتظار سائق', activeCls: 'bg-amber-600 text-white' },
  { id: 'assigned', label: 'مُسندة', activeCls: 'bg-sky-600 text-white' },
  { id: 'inprogress', label: 'جارية', activeCls: 'bg-brand-primary text-white' },
  { id: 'completed', label: 'مكتملة', activeCls: 'bg-brand-trust text-white' },
  { id: 'failed', label: 'فاشلة', activeCls: 'bg-rose-600 text-white' },
  { id: 'cancelled', label: 'ملغاة', activeCls: 'bg-stone-600 text-white' },
];

const TYPE_FILTERS = [
  { id: '', label: 'كل المسارات' },
  { id: 'LOCAL_DELIVERY', label: 'محلي' },
  { id: 'COLLECTING', label: 'تجميع' },
  { id: 'HUB_TRANSFER', label: 'تحويل هب' },
  { id: 'FINAL_DELIVERY', label: 'نهائي' },
  { id: 'RESTAURANT_DIRECT', label: 'مطعم' },
];

const STATUS_BADGE: Record<
  AdminDeliveryTask['status'],
  { label: string; cls: string; icon: React.ReactNode }
> = {
  pending: {
    label: 'بانتظار سائق',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: <Clock className="w-3 h-3" />,
  },
  assigned: {
    label: 'مُسندة',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: <Truck className="w-3 h-3" />,
  },
  inprogress: {
    label: 'جارية',
    cls: 'bg-brand-primary-soft text-brand-primary border-brand-primary-border',
    icon: <Truck className="w-3 h-3" />,
  },
  completed: {
    label: 'مكتملة',
    cls: 'bg-brand-trust-soft text-brand-trust border-brand-trust-border',
    icon: <CheckCircle2 className="w-3 h-3" />,
  },
  failed: {
    label: 'فاشلة',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: <AlertTriangle className="w-3 h-3" />,
  },
  cancelled: {
    label: 'ملغاة',
    cls: 'bg-stone-100 text-stone-600 border-stone-200',
    icon: <XCircle className="w-3 h-3" />,
  },
};

function resolveInitialTab(param: string | null): TaskStatusTab {
  if (
    param === 'pending' ||
    param === 'assigned' ||
    param === 'inprogress' ||
    param === 'completed' ||
    param === 'failed' ||
    param === 'cancelled'
  ) {
    return param;
  }
  return 'all';
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('ar-EG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function DeliveryArchiveContent() {
  const searchParams = useSearchParams();
  const initialTab = resolveInitialTab(searchParams.get('tab'));

  const [statusTab, setStatusTab] = useState<TaskStatusTab>(initialTab);
  const [typeFilter, setTypeFilter] = useState('');
  const [driverFilter, setDriverFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [drawerMode, setDrawerMode] = useState<DispatchDrawerMode>(null);

  const {
    data,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useDeliveryTasksListQuery({
    status: statusTab,
    type: typeFilter,
    driverId: driverFilter,
    search,
    page,
    limit: 20,
  });

  const { data: driversRaw = [] } = useQuery({
    queryKey: [...ADMIN_QUERY_KEYS.drivers, 'archive-filter'],
    queryFn: async () => {
      const res = await adminService.getUsers({ role: 'driver', status: 'active', limit: 100 });
      return res.data;
    },
    staleTime: 60_000,
  });

  const driversList: BoardDriver[] = useMemo(
    () =>
      driversRaw.map((d) => ({
        _id: d._id,
        name: d.name,
        phoneNumber: d.phoneNumber,
        activeTasksCount: 0,
        isAvailable: true,
      })),
    [driversRaw]
  );

  const {
    assignDriverMutation,
    cancelTaskMutation,
    retryTaskMutation,
  } = useDeliveryBoardMutations();

  const tasks = useMemo(() => data?.deliveryTasks || [], [data?.deliveryTasks]);
  const pagination = data?.pagination || {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  };
  const statusCounts = data?.statusCounts || {
    all: 0,
    pending: 0,
    assigned: 0,
    inprogress: 0,
    completed: 0,
    failed: 0,
    cancelled: 0,
  };

  // Keep open task drawer synced with latest fetched list
  const activeDrawerMode = useMemo<DispatchDrawerMode>(() => {
    if (!drawerMode || drawerMode.kind !== 'task') return drawerMode;
    const updated = tasks.find((t) => t._id === drawerMode.task._id);
    return updated ? { kind: 'task', task: updated } : drawerMode;
  }, [drawerMode, tasks]);

  const hasActiveFilters = Boolean(typeFilter || driverFilter || search.trim() || statusTab !== 'all');

  const clearFilters = () => {
    setStatusTab('all');
    setTypeFilter('');
    setDriverFilter('');
    setSearch('');
    setPage(1);
  };

  const isMutating =
    assignDriverMutation.isPending ||
    cancelTaskMutation.isPending ||
    retryTaskMutation.isPending;

  if (isLoading && !data) {
    return <BrandLoader label="جارٍ تحميل سجل مهام التوصيل..." />;
  }

  return (
    <div className="space-y-5 font-almarai text-right pb-8">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-brand-dark m-0">
                سجل ومهام التوصيل
              </h1>
              <p className="text-xs text-brand-muted m-0 mt-0.5">
                عرض كافة مهام التوصيل في المنصة مصنفة حسب الحالة والمسار والمندوب.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="h-9 px-3.5 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-xs font-bold text-brand-dark cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-brand-muted ${isFetching ? 'animate-spin' : ''}`} />
            <span>{isFetching ? 'تحديث...' : 'تحديث'}</span>
          </button>
          <Link
            href="/admin/delivery"
            className="h-9 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-extrabold inline-flex items-center no-underline transition-colors shadow-2xs"
          >
            لوحة الإسناد &larr;
          </Link>
        </div>
      </div>

      {/* 2. Status Category Tabs + Type & Driver Filters */}
      <div className="bg-brand-card rounded-2xl border border-brand-border/80 p-3.5 sm:p-4 space-y-3 shadow-[0_1px_3px_rgba(23,23,42,0.03)]">
        {/* Status Category Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((t) => {
            const count = statusCounts[t.id] ?? 0;
            const active = statusTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setStatusTab(t.id);
                  setPage(1);
                }}
                className={`h-9 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? t.activeCls
                    : 'bg-brand-bg text-brand-dark hover:bg-brand-border/40'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-brand-muted border border-brand-border/60'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Type Chips + Driver Select + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-brand-border/50">
          <div className="flex flex-wrap items-center gap-1 bg-brand-bg p-1 rounded-xl border border-brand-border/70">
            {TYPE_FILTERS.map((tf) => {
              const active = typeFilter === tf.id;
              return (
                <button
                  key={tf.id || 'all-types'}
                  type="button"
                  onClick={() => {
                    setTypeFilter(tf.id);
                    setPage(1);
                  }}
                  className={`h-7 px-2.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    active
                      ? 'bg-brand-primary text-white shadow-2xs'
                      : 'text-brand-dark hover:bg-white'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
            <select
              aria-label="تصفية حسب المندوب"
              value={driverFilter}
              onChange={(e) => {
                setDriverFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-2.5 rounded-xl border border-brand-border bg-brand-bg text-xs font-bold text-brand-dark cursor-pointer min-w-[150px]"
            >
              <option value="">كل المناديب</option>
              {driversList.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-64 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-brand-muted absolute right-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="بحث برقم المهمة، الطلب، المتجر، المندوب..."
                className="w-full h-9 pr-8 pl-3 rounded-xl border border-brand-border bg-brand-bg text-xs text-brand-dark focus:outline-none focus:border-brand-primary"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-9 px-3 rounded-xl border border-brand-border text-xs font-bold text-brand-muted hover:text-brand-dark hover:bg-brand-bg cursor-pointer"
              >
                مسح الفلاتر
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between gap-3 text-xs">
          <span className="font-bold text-rose-700">
            {(error as Error).message || 'تعذر جلب سجل المهام'}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="h-8 px-3 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* 3. Tasks List */}
      <div className="bg-brand-card rounded-2xl border border-brand-border/80 shadow-[0_1px_3px_rgba(23,23,42,0.03)] overflow-hidden">
        {tasks.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-2">
            <p className="text-sm font-bold text-brand-dark m-0">
              لا توجد مهام توصيل مطابقة للتصنيف الحالي
            </p>
            <p className="text-xs text-brand-muted m-0">
              جرّب تغيير الحالة أو مسح الفلاتر لعرض جميع المهام.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead className="bg-brand-bg/80 border-b border-brand-border text-brand-muted">
                  <tr>
                    <th className="py-3.5 px-4 font-extrabold">المهمة</th>
                    <th className="py-3.5 px-4 font-extrabold">المسار والتصنيف</th>
                    <th className="py-3.5 px-4 font-extrabold">الحالة</th>
                    <th className="py-3.5 px-4 font-extrabold">المندوب</th>
                    <th className="py-3.5 px-4 font-extrabold">الطلبات</th>
                    <th className="py-3.5 px-4 font-extrabold">الأجر</th>
                    <th className="py-3.5 px-4 font-extrabold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border/50">
                  {tasks.map((t) => {
                    const typeBadge = getTaskTypeBadge(t.type);
                    const statusMeta = STATUS_BADGE[t.status] || STATUS_BADGE.pending;
                    const items = t.items || [];
                    const completedCount =
                      t.completedItemsCount ?? items.filter((i) => i.outcome === 'succeeded').length;
                    const totalCount = t.totalItemsCount ?? items.length;
                    const routeText =
                      t.originRegionName || t.destinationRegionName
                        ? t.originRegionName === t.destinationRegionName
                          ? t.originRegionName
                          : `${t.originRegionName || '—'} ← ${t.destinationRegionName || '—'}`
                        : '—';

                    return (
                      <tr key={t._id} className="hover:bg-brand-bg/40 transition-colors">
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-mono font-extrabold text-brand-dark">
                            T-{t._id.slice(-4)}
                          </div>
                          <div className="text-[11px] text-brand-muted mt-0.5">
                            {formatDateTime(t.createdAt)}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${typeBadge.cls}`}
                          >
                            {typeBadge.label}
                          </span>
                          <div className="text-[11px] font-medium text-brand-dark">
                            {routeText}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${statusMeta.cls}`}
                          >
                            {statusMeta.icon}
                            {statusMeta.label}
                          </span>
                          <div className="text-[10px] text-brand-muted mt-1">
                            {t.completedAt
                              ? `أُكملت: ${formatDateTime(t.completedAt)}`
                              : t.failedAt
                              ? `تعذّرت: ${formatRelativeMinutes(t.failedAt).text}`
                              : t.startedAt
                              ? `بدأت: ${formatRelativeMinutes(t.startedAt).text}`
                              : t.assignedAt
                              ? `أُسندت: ${formatRelativeMinutes(t.assignedAt).text}`
                              : ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          {t.driver ? (
                            <div className="space-y-0.5">
                              <div className="font-bold text-brand-dark">{t.driver.name}</div>
                              {t.driver.phoneNumber && (
                                <a
                                  href={`tel:${t.driver.phoneNumber}`}
                                  className="text-[11px] font-mono text-brand-primary hover:underline inline-flex items-center gap-1"
                                  dir="ltr"
                                >
                                  <Phone className="w-3 h-3" />
                                  {t.driver.phoneNumber}
                                </a>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                              بدون سائق
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-top max-w-[240px]">
                          <div className="font-bold text-brand-dark tabular-nums">
                            {completedCount}/{totalCount} طلب
                          </div>
                          <div className="space-y-0.5 mt-1 text-[11px] text-brand-muted">
                            {items.slice(0, 2).map((it, idx) => (
                              <div key={idx} className="truncate">
                                {it.orderNumber} · {it.storeName}
                                <OrderTimingBadge timing={it} />
                              </div>
                            ))}
                            {items.length > 2 && (
                              <div className="text-brand-primary font-bold">
                                +{items.length - 2} أخرى
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top font-extrabold text-brand-trust tabular-nums">
                          {(t.driverEarning || 0).toFixed(2)} ₪
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDrawerMode({ kind: 'task', task: t })}
                              className="h-8 px-3 rounded-lg border border-brand-border bg-white hover:bg-brand-bg text-brand-dark font-bold cursor-pointer transition-colors"
                            >
                              التفاصيل
                            </button>
                            {t.status === 'failed' && (
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => retryTaskMutation.mutate(t._id)}
                                title="إعادة محاولة"
                                className="h-8 px-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                إعادة
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-brand-border/60">
              {tasks.map((t) => {
                const typeBadge = getTaskTypeBadge(t.type);
                const statusMeta = STATUS_BADGE[t.status] || STATUS_BADGE.pending;
                const items = t.items || [];
                const completedCount =
                  t.completedItemsCount ?? items.filter((i) => i.outcome === 'succeeded').length;
                const totalCount = t.totalItemsCount ?? items.length;

                return (
                  <div key={t._id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-brand-dark">
                          T-{t._id.slice(-4)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold ${typeBadge.cls}`}
                        >
                          {typeBadge.label}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold ${statusMeta.cls}`}
                      >
                        {statusMeta.icon}
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-brand-muted">
                      <span>المندوب: {t.driver?.name || 'بدون سائق'}</span>
                      <span className="font-bold text-brand-trust tabular-nums">
                        {(t.driverEarning || 0).toFixed(2)} ₪
                      </span>
                    </div>

                    <div className="text-[11px] text-brand-muted">
                      {completedCount}/{totalCount} طلب · {formatDateTime(t.createdAt)}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setDrawerMode({ kind: 'task', task: t })}
                        className="flex-1 h-9 rounded-xl border border-brand-border bg-brand-bg font-bold text-brand-dark cursor-pointer"
                      >
                        عرض التفاصيل
                      </button>
                      {t.status === 'failed' && (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => retryTaskMutation.mutate(t._id)}
                          className="h-9 px-3.5 rounded-xl bg-brand-primary text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          إعادة محاولة
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <AdminPaginationBar
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              onPageChange={(nextPage) => setPage(nextPage)}
              isLoading={isFetching}
            />
          </>
        )}
      </div>

      {/* Task Details Drawer */}
      <DispatchDetailsDrawer
        mode={activeDrawerMode}
        drivers={driversList}
        isSubmitting={isMutating}
        onClose={() => setDrawerMode(null)}
        onAssignDriver={(taskId, driverId) => assignDriverMutation.mutate({ taskId, driverId })}
        onCancelTask={(taskId) => {
          cancelTaskMutation.mutate(taskId);
          setDrawerMode(null);
        }}
        onRetryTask={(taskId) => {
          retryTaskMutation.mutate(taskId);
          setDrawerMode(null);
        }}
        onQuickAssignOrder={() => {}}
      />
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
