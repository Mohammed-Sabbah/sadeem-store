'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, RefreshCw, Search, ShoppingBag, Users, Wallet } from 'lucide-react';
import { adminService } from '@/features/admin/services/admin.service';
import { ADMIN_QUERY_KEYS, useAdminOverviewQuery } from '@/features/admin/queries/useAdminQueries';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useToast } from '@/components/ui/toast';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';
import { getRegionName, getRegionCityName } from '@/features/regions/utils/regionUtils';
import { formatDeliveryAddress } from '@/features/orders/services/order.service';

function formatMoney(val: number): string {
  return `${Number(val || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ₪`;
}

export default function AdminCustomersPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { regions } = useRegionCatalog();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inActive'>('all');
  const [page, setPage] = useState(1);

  const { metrics: overviewMetrics } = useAdminOverviewQuery();

  const { data: usersRes, isLoading, isFetching, isError: isUsersError, refetch } = useQuery({
    queryKey: [...ADMIN_QUERY_KEYS.customers, page, statusFilter, search],
    queryFn: async () => {
      const res = await adminService.getUsers({
        role: 'user',
        status: statusFilter,
        search,
        page,
        limit: 25,
      });
      if (!res.success) {
        throw new Error('تعذر تحميل حسابات الزبائن');
      }
      return res;
    },
    staleTime: 20_000,
    placeholderData: (prev) => prev,
  });

  const customers = useMemo(() => usersRes?.data || [], [usersRes]);
  const statusCounts = usersRes?.statusCounts || {
    all: overviewMetrics.totalCustomers,
    active: overviewMetrics.activeCustomers,
    inActive: Math.max(0, overviewMetrics.totalCustomers - overviewMetrics.activeCustomers),
  };
  const pagination = usersRes?.pagination || {
    page: 1,
    limit: 25,
    total: customers.length,
    totalPages: 1,
  };

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'inActive' }) =>
      adminService.changeUserStatus(id, status),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث حالة حساب الزبون');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.customers });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      } else {
        toast.error(res.message || 'تعذر تغيير حالة الحساب');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء تحديث حالة حساب الزبون');
    },
  });

  return (
    <div className="space-y-5 font-almarai text-right pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold text-brand-dark tracking-tight m-0">
            حسابات الزبائن
          </h1>
          <p className="text-xs sm:text-sm text-brand-muted m-0">
            استعراض الزبائن المسجلين وأرصدة محافظهم ومشترياتهم وإدارة حالة الحسابات.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="h-9 px-3.5 rounded-xl border border-brand-border/80 bg-white hover:bg-brand-bg text-xs font-bold text-brand-dark cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-brand-muted ${isFetching ? 'animate-spin' : ''}`} />
          <span>{isFetching ? 'تحديث...' : 'تحديث'}</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-brand-card rounded-2xl border border-brand-border/75 p-4 sm:p-5 space-y-1.5 shadow-[0_1px_3px_rgba(23,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brand-muted">إجمالي الزبائن</span>
            <Users className="w-4 h-4 text-brand-primary" />
          </div>
          <strong className="text-2xl font-extrabold text-brand-dark tabular-nums block">
            {overviewMetrics.totalCustomers}
          </strong>
          <span className="text-[11px] text-brand-trust font-bold">
            {overviewMetrics.activeCustomers} حساب نشط
          </span>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border/75 p-4 sm:p-5 space-y-1.5 shadow-[0_1px_3px_rgba(23,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brand-muted">أرصدة محافظ الزبائن</span>
            <Wallet className="w-4 h-4 text-brand-trust" />
          </div>
          <strong className="text-2xl font-extrabold text-brand-dark tabular-nums block">
            {formatMoney(overviewMetrics.totalUserWalletBalance)}
          </strong>
          <span className="text-[11px] text-brand-muted tabular-nums">
            سحب: {formatMoney(overviewMetrics.totalWithdrawableBalance)} · متجر:{' '}
            {formatMoney(overviewMetrics.totalStoreCreditBalance)}
          </span>
        </div>

        <div className="bg-brand-card rounded-2xl border border-brand-border/75 p-4 sm:p-5 space-y-1.5 shadow-[0_1px_3px_rgba(23,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brand-muted">الطلبات الكلية</span>
            <ShoppingBag className="w-4 h-4 text-amber-600" />
          </div>
          <strong className="text-2xl font-extrabold text-brand-dark tabular-nums block">
            {overviewMetrics.totalOrders}
          </strong>
          <span className="text-[11px] text-brand-muted tabular-nums">
            {overviewMetrics.deliveredOrders} مكتمل · {formatMoney(overviewMetrics.totalSalesRevenue)}
          </span>
        </div>
      </div>

      {/* Filters & List */}
      <div className="bg-brand-card rounded-2xl border border-brand-border/80 shadow-[0_1px_3px_rgba(23,23,42,0.03)] overflow-hidden">
        <div className="p-4 border-b border-brand-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'الكل', count: statusCounts.all },
                { id: 'active', label: 'نشط', count: statusCounts.active },
                { id: 'inActive', label: 'موقوف', count: statusCounts.inActive },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border transition-colors inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-brand-primary text-white border-brand-primary'
                      : 'bg-brand-bg text-brand-muted border-brand-border/70 hover:text-brand-dark'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-brand-muted border border-brand-border/60'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-brand-muted absolute right-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="بحث بالاسم أو الهاتف..."
              className="w-full h-9 pr-8 pl-3 rounded-xl border border-brand-border bg-brand-bg text-xs text-brand-dark focus:bg-white focus:border-brand-primary focus:outline-none"
            />
          </div>
        </div>

        {isUsersError ? (
          <div className="py-12 px-4 text-center space-y-3">
            <p className="m-0 text-xs font-bold text-rose-700">
              تعذر تحميل حسابات الزبائن من الخادم.
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="h-9 px-4 rounded-xl bg-brand-primary text-white text-xs font-bold hover:bg-brand-primary-hover cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : isLoading && !usersRes ? (
          <BrandLoader label="جارٍ تحميل حسابات الزبائن..." />
        ) : customers.length === 0 ? (
          <div className="py-16 text-center text-xs text-brand-muted space-y-2">
            <Users className="w-6 h-6 mx-auto text-brand-muted" aria-hidden="true" />
            <p className="m-0 font-bold">لا توجد حسابات مطابقة</p>
          </div>
        ) : (
          <div className="divide-y divide-brand-border/60">
            {customers.map((customer) => {
              const isActive = customer.status === 'active';
              const addresses = (customer.addresses ?? []).map((address) => {
                const region = address.region || address.governorate;
                return {
                  isDefault: address.isDefault,
                  text: formatDeliveryAddress({
                    region: getRegionName(regions, region),
                    city: getRegionCityName(regions, region, address.city),
                    detailedAddress: address.detailedAddress,
                  }),
                };
              }).filter((address) => address.text.trim());
              return (
                <div
                  key={customer._id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-brand-bg/40 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-sm font-extrabold text-brand-dark">
                        {customer.name}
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

                    <div className="text-xs text-brand-muted flex items-center flex-wrap gap-2">
                      <bdi dir="ltr" className="font-mono text-brand-dark">
                        {customer.phoneNumber || 'بدون هاتف'}
                      </bdi>
                      <span>·</span>
                      <span>انضم في {new Date(customer.createdAt).toLocaleDateString('ar-EG')}</span>
                    </div>

                    <div className="flex items-start gap-2 pt-1 text-xs leading-6 text-brand-muted">
                      <MapPin className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {addresses.length > 0 ? (
                        <ul className="m-0 min-w-0 list-none space-y-1 p-0" aria-label="عناوين الزبون المحفوظة">
                          {addresses.map((address, index) => (
                            <li key={index} className="break-words [overflow-wrap:anywhere]">
                              <span className="text-brand-dark">{address.text}</span>
                              {address.isDefault && (
                                <span className="ms-2 inline-block rounded-md bg-brand-primary-soft px-1.5 text-[10px] font-bold text-brand-primary">افتراضي</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span>لا يوجد عنوان محفوظ</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums pt-0.5">
                      <span className="text-brand-muted">
                        المحفظة:{' '}
                        <strong className="text-brand-trust">
                          {formatMoney(customer.walletBalance ?? 0)}
                        </strong>
                      </span>
                      <span className="text-brand-muted">
                        الطلبات: <strong className="text-brand-dark">{customer.ordersCount ?? 0}</strong>
                      </span>
                      <span className="text-brand-muted">
                        إجمالي الإنفاق:{' '}
                        <strong className="text-brand-primary">
                          {formatMoney(customer.totalSpent ?? 0)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={toggleStatusMutation.isPending}
                    onClick={() =>
                      toggleStatusMutation.mutate({
                        id: customer._id,
                        status: isActive ? 'inActive' : 'active',
                      })
                    }
                    className={`h-9 px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors shrink-0 ${
                      isActive
                        ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                        : 'border-brand-trust-border bg-brand-trust-soft text-brand-trust hover:bg-brand-trust/10'
                    }`}
                  >
                    {isActive ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                  </button>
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
          isLoading={isFetching}
        />
      </div>
    </div>
  );
}
