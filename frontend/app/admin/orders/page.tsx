'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '@/features/admin/services/admin.service';
import { ADMIN_QUERY_KEYS } from '@/features/admin/queries/useAdminQueries';
import type { BackendOrder } from '@/features/orders/types/order.types';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useToast } from '@/components/ui/toast';
import { IconCheck, IconMapPin, IconPackage, IconX } from '@/components/ui/icons';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';

function formatMoney(n: number) {
  return Number.isInteger(n) ? `${n} ₪` : `${n.toFixed(2)} ₪`;
}

function statusBadge(status: BackendOrder['status']) {
  switch (status) {
    case 'pending':
      return { text: 'قيد الانتظار', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'preparing':
      return { text: 'قيد التحضير بالمطعم', cls: 'bg-orange-50 text-orange-800 border-orange-200' };
    case 'ready':
      return { text: 'جاهز بالمطعم', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'collecting':
      return { text: 'قيد التجميع', cls: 'bg-brand-primary-soft text-brand-primary border-brand-primary-border' };
    case 'collected':
      return { text: 'تم التجميع', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
    case 'in_delivery':
      return { text: 'مع المندوب', cls: 'bg-brand-primary-soft text-brand-primary-hover border-brand-primary-border' };
    case 'delivered':
      return { text: 'تم التسليم', cls: 'bg-brand-trust-soft text-brand-trust border-brand-trust-border' };
    case 'cancelled':
    default:
      return { text: 'ملغى', cls: 'bg-stone-100 text-stone-600 border-stone-200' };
  }
}

export default function AdminOrdersPage() {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'preparing' | 'ready' | 'collected' | 'in_delivery' | 'delivered' | 'cancelled'
  >('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [confirmCancelGroupId, setConfirmCancelGroupId] = useState<string | null>(null);

  const { data: ordersData, isLoading: isLoadingOrders } = useQuery({
    queryKey: [...ADMIN_QUERY_KEYS.orders, page],
    queryFn: () => adminService.getAdminOrders({ page, limit: 50 }),
    staleTime: 15_000,
  });

  const orders = useMemo(() => ordersData?.orders || [], [ordersData]);

  // Group sub-orders by orderGroupId cleanly so admin dispatches per group
  const orderGroups = useMemo(() => {
    const map = new Map<string, BackendOrder[]>();
    for (const o of orders) {
      const gid = o.orderGroupId || o._id;
      const list = map.get(gid) || [];
      list.push(o);
      map.set(gid, list);
    }

    return Array.from(map.entries())
      .map(([groupId, groupOrders]) => {
        const first = groupOrders[0];
        const allDelivered = groupOrders.every((o) => o.status === 'delivered');
        const allCancelled = groupOrders.every((o) => o.status === 'cancelled');
        const allCollected =
          groupOrders.some((o) => o.status === 'collected') &&
          groupOrders.every((o) => o.status === 'collected' || o.status === 'cancelled');
        const hasPending = groupOrders.some((o) => o.status === 'pending');
        const hasPreparing = groupOrders.some((o) => o.status === 'preparing');
        const hasReady = groupOrders.some((o) => o.status === 'ready');
        const isRestaurant = groupOrders.some(
          (o) =>
            o.storeType === 'restaurant' ||
            (typeof o.storeId === 'object' && o.storeId?.storeType === 'restaurant')
        );

        let displayStatus: BackendOrder['status'] = first.status;
        if (allCancelled) displayStatus = 'cancelled';
        else if (allDelivered) displayStatus = 'delivered';
        else if (groupOrders.some((o) => o.status === 'in_delivery')) displayStatus = 'in_delivery';
        else if (hasReady) displayStatus = 'ready';
        else if (hasPreparing) displayStatus = 'preparing';
        else if (allCollected) displayStatus = 'collected';
        else if (groupOrders.some((o) => o.status === 'collecting')) displayStatus = 'collecting';
        else if (hasPending) displayStatus = 'pending';

        const subtotal = groupOrders.reduce((s, o) => s + Number(o.subtotal || 0), 0);

        return {
          groupId,
          orders: groupOrders,
          isRestaurant,
          pendingOrderIds: isRestaurant
            ? groupOrders.filter((o) => o.status === 'ready').map((o) => o._id)
            : groupOrders.filter((o) => o.status === 'pending').map((o) => o._id),
          collectedOrderIds: groupOrders.filter((o) => o.status === 'collected').map((o) => o._id),
          customerName: first.userId?.name || 'عميل',
          phone: first.deliveryPhone || first.userId?.phoneNumber || '',
          address: first.deliveryAddress || '',
          stores: groupOrders.map((o) => o.storeId?.name).filter(Boolean),
          subtotal,
          status: displayStatus,
          canCancel: groupOrders.some((o) => o.status === 'pending'),
          canAssignFinal: allCollected,
          createdAt: first.createdAt,
        };
      })
      .filter((g) => {
        if (statusFilter !== 'all' && g.status !== statusFilter) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            g.groupId.toLowerCase().includes(q) ||
            g.customerName.toLowerCase().includes(q) ||
            g.phone.includes(q) ||
            g.stores.some((s) => s.toLowerCase().includes(q))
          );
        }
        return true;
      });
  }, [orders, statusFilter, search]);

  const invalidateOrderData = () => {
    void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.orders });
  };

  const cancelOrderMutation = useMutation({
    mutationFn: (orderGroupId: string) => adminService.cancelOrderGroup(orderGroupId),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم إلغاء الطلب وإرجاع المبلغ لمحفظة الزبون');
        setConfirmCancelGroupId(null);
        invalidateOrderData();
      } else {
        toast.error(res.message || 'تعذر إلغاء الطلب');
      }
    },
  });

  return (
    <div className="space-y-6 font-almarai text-right">
      {/* Header */}
      <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-brand-dark m-0">
            سجل الطلبات
          </h2>
          <p className="text-xs text-brand-muted mt-1 m-0">
            متابعة طلبات الزبائن، البحث، عرض التفاصيل، وإلغاء الطلبات.
          </p>
        </div>

        <Link
          href="/admin/delivery"
          className="h-10 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black inline-flex items-center no-underline self-start sm:self-auto"
        >
          فتح لوحة تشغيل التوصيل ←
        </Link>
      </div>

      <div className="bg-brand-card rounded-2xl border border-brand-border shadow-2xs overflow-hidden">
          {/* Filters */}
          <div className="p-4 border-b border-brand-border flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'pending', label: 'قيد الانتظار' },
                  { id: 'preparing', label: 'قيد التحضير' },
                  { id: 'ready', label: 'جاهز بالمطعم' },
                  { id: 'collected', label: 'تم التجميع' },
                  { id: 'in_delivery', label: 'مع المندوب' },
                  { id: 'delivered', label: 'مكتمل' },
                  { id: 'cancelled', label: 'ملغى' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${statusFilter === tab.id
                    ? 'bg-brand-primary text-white border-brand-primary'
                    : 'bg-brand-surface text-brand-muted border-brand-border hover:text-brand-dark'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم الطلب أو اسم الزبون أو المتجر..."
              className="w-full lg:w-72 h-9 px-3 rounded-lg border border-brand-border bg-brand-surface text-xs text-brand-dark focus:bg-white focus:border-brand-primary focus:outline-none"
            />
          </div>

          {isLoadingOrders ? (
            <BrandLoader label="جارٍ تحميل الطلبات..." />
          ) : orderGroups.length === 0 ? (
            <div className="py-16 text-center text-xs text-brand-muted space-y-2">
              <IconPackage size={24} className="mx-auto text-brand-muted" aria-hidden="true" />
              <p className="m-0 font-bold">لا توجد طلبات مطابقة حالياً</p>
            </div>
          ) : (
            <div className="divide-y divide-brand-border">
              {orderGroups.map((group) => {
                const badge = statusBadge(group.status);
                const isConfirmCancel = confirmCancelGroupId === group.groupId;

                return (
                  <div
                    key={group.groupId}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-brand-surface/40 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="font-mono text-sm font-black text-brand-dark" dir="ltr">
                          #{group.groupId.slice(-8).toUpperCase()}
                        </span>
                        {group.isRestaurant && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                            مطعم مباشر
                          </span>
                        )}
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}
                        >
                          {badge.text}
                        </span>

                        <span className="text-[11px] text-brand-muted">
                          {new Date(group.createdAt).toLocaleDateString('ar-EG')}
                        </span>
                      </div>

                      <div className="text-xs text-brand-dark font-bold">
                        {group.customerName}
                        {group.phone && (
                          <span className="text-brand-muted font-normal font-mono mr-2" dir="ltr">
                            {group.phone}
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-brand-muted flex items-center flex-wrap gap-2">
                        <span>المتاجر: {group.stores.join('، ')}</span>
                        {group.address && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <IconMapPin size={12} aria-hidden="true" />
                              <span>{group.address}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <strong className="text-sm font-black text-brand-dark tabular-nums ml-2">
                        {formatMoney(group.subtotal)}
                      </strong>

                      {(group.pendingOrderIds.length > 0 || group.canAssignFinal) && (
                        <Link
                          href="/admin/delivery"
                          className="h-9 px-3.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold inline-flex items-center no-underline transition-colors"
                        >
                          إسناد من لوحة التوصيل
                        </Link>
                      )}

                      {group.canCancel &&
                        (isConfirmCancel ? (
                          <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 px-2 py-1 rounded-lg">
                            <button
                              type="button"
                              disabled={cancelOrderMutation.isPending}
                              onClick={() => cancelOrderMutation.mutate(group.groupId)}
                              className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              تأكيد الإلغاء
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelGroupId(null)}
                              className="px-2 py-1 rounded bg-white border border-brand-border text-[11px] font-bold text-brand-dark cursor-pointer"
                            >
                              تراجع
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelGroupId(group.groupId)}
                            className="h-9 px-3 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-bold cursor-pointer transition-colors"
                          >
                            إلغاء الطلب
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <AdminPaginationBar
            page={ordersData?.pagination?.page || page}
            totalPages={ordersData?.pagination?.totalPages || 1}
            total={ordersData?.pagination?.totalOrders ?? orders.length}
            onPageChange={setPage}
            isLoading={isLoadingOrders}
          />
        </div>
    </div>
  );
}
