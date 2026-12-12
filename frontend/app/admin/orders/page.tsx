'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '@/features/admin/services/admin.service';
import { ADMIN_QUERY_KEYS } from '@/features/admin/queries/useAdminQueries';
import type { AdminDeliveryTask } from '@/features/admin/types/admin.types';
import { TaskVerificationCode } from '@/features/admin/components/TaskVerificationCode';
import type { BackendOrder } from '@/features/orders/types/order.types';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useToast } from '@/components/ui/toast';
import { IconCheck, IconMapPin, IconPackage, IconTruck, IconX } from '@/components/ui/icons';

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

function getAdminTaskTypeLabel(type: AdminDeliveryTask['type']): string {
  switch (type) {
    case 'RESTAURANT_DIRECT':
      return 'توصيل مطعم مباشر';
    case 'LOCAL_DELIVERY':
      return 'توصيل محلي مباشر';
    case 'COLLECTING':
      return 'مهمة تجميع من المتاجر';
    case 'HUB_TRANSFER':
      return 'نقل بين المراكز';
    case 'FINAL_DELIVERY':
      return 'مهمة توصيل نهائي للزبون';
    default:
      return 'مهمة توصيل';
  }
}

export default function AdminOrdersPage() {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [viewTab, setViewTab] = useState<'orders' | 'tasks'>('orders');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'preparing' | 'ready' | 'collected' | 'in_delivery' | 'delivered' | 'cancelled'
  >('all');
  const [search, setSearch] = useState('');

  // Assign driver modal state
  const [assignModal, setAssignModal] = useState<{
    kind: 'collecting' | 'final' | 'restaurant' | 'task';
    orderGroupId: string;
    orderIds: string[];
    taskId?: string;
    defaultLocation: string;
  } | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [taskLocation, setTaskLocation] = useState('');
  const [confirmCancelGroupId, setConfirmCancelGroupId] = useState<string | null>(null);

  const { data: ordersData, isLoading: isLoadingOrders } = useQuery({
    queryKey: ADMIN_QUERY_KEYS.orders,
    queryFn: () => adminService.getAdminOrders({ limit: 100 }),
    staleTime: 15_000,
  });

  const { data: tasksData, isLoading: isLoadingTasks } = useQuery({
    queryKey: ADMIN_QUERY_KEYS.deliveries,
    queryFn: () => adminService.getDeliveryTasks(),
    staleTime: 15_000,
  });

  const { data: driversData } = useQuery({
    queryKey: ADMIN_QUERY_KEYS.drivers,
    queryFn: () => adminService.getUsers({ role: 'driver', status: 'active' }),
    staleTime: 30_000,
  });

  const orders = useMemo(() => ordersData?.orders || [], [ordersData]);
  const tasks = useMemo(() => tasksData?.data || [], [tasksData]);
  const activeDrivers = useMemo(() => driversData?.data || [], [driversData]);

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
        const groupOrderIdSet = new Set(groupOrders.map((o) => o._id));
        const pendingTaskForGroup = tasks.find(
          (t) =>
            t.status === 'pending' &&
            ((Array.isArray(t.items) &&
              t.items.some((it) => {
                const id = typeof it.orderId === 'object' ? it.orderId?._id : it.orderId;
                return Boolean(id && groupOrderIdSet.has(id));
              })) ||
              (Array.isArray(t.orderIds) &&
                t.orderIds.some((oid) => {
                  const id = typeof oid === 'object' ? oid?._id : oid;
                  return Boolean(id && groupOrderIdSet.has(id));
                })))
        );

        return {
          groupId,
          orders: groupOrders,
          isRestaurant,
          pendingTaskId: pendingTaskForGroup?._id,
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
  }, [orders, tasks, statusFilter, search]);

  const invalidateOrderData = () => {
    void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.orders });
    void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.deliveries });
  };

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!assignModal) throw new Error('لا توجد بيانات مهمة');
      if (!selectedDriverId) throw new Error('اختر مندوب التوصيل أولاً');

      if (assignModal.taskId) {
        return adminService.assignDeliveryTask(assignModal.taskId, selectedDriverId);
      }

      const targetOrderIds = assignModal.orderIds;
      if (!targetOrderIds.length) {
        throw new Error('لا توجد طلبات مؤهلة لإنشاء مهمة توصيل');
      }

      const created = await adminService.createDeliveryTask(targetOrderIds);
      if (!created.success) {
        return { success: false, message: created.message };
      }

      const pendingTask = created.data?.tasks?.find((t) => t.status === 'pending');
      if (pendingTask) {
        return adminService.assignDeliveryTask(pendingTask._id, selectedDriverId);
      }

      return {
        success: false,
        message: 'تم إنشاء المهمة ولكن تعذر إيجاد مهمة معلّقة لإسنادها تلقائياً — راجع تبويب مهام التوصيل',
      };
    },
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تكليف المندوب بالمهمة بنجاح');
        setAssignModal(null);
        invalidateOrderData();
      } else {
        toast.error(res.message || 'تعذر إنشاء مهمة التوصيل');
      }
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'تعذر تكليف المندوب');
    },
  });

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

  const cancelTaskMutation = useMutation({
    mutationFn: (taskId: string) => adminService.cancelDeliveryTask(taskId),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم إلغاء مهمة التوصيل');
        invalidateOrderData();
      } else {
        toast.error(res.message || 'تعذر إلغاء المهمة');
      }
    },
  });

  const openAssignModal = (
    kind: 'collecting' | 'final' | 'restaurant',
    group: (typeof orderGroups)[number]
  ) => {
    setAssignModal({
      kind,
      orderGroupId: group.groupId,
      orderIds:
        kind === 'final' ? group.collectedOrderIds : group.pendingOrderIds,
      taskId: group.pendingTaskId,
      defaultLocation:
        kind === 'collecting'
          ? 'نقطة التجميع الرئيسية — الوسطى'
          : group.stores.join('، ') || 'المتجر',
    });
    setSelectedDriverId(activeDrivers[0]?._id || '');
    setTaskLocation(
      kind === 'collecting'
        ? 'نقطة التجميع الرئيسية — الوسطى'
        : group.stores.join('، ') || 'المتجر'
    );
  };

  const openTaskAssignModal = (task: AdminDeliveryTask) => {
    setAssignModal({
      kind: 'task',
      orderGroupId:
        typeof task.orderGroupId === 'object'
          ? task.orderGroupId?._id || ''
          : task.orderGroupId || task._id,
      orderIds: [],
      taskId: task._id,
      defaultLocation: task.deliveryLocation || task.pickupLocations?.[0] || '',
    });
    setSelectedDriverId(activeDrivers[0]?._id || '');
    setTaskLocation(task.deliveryLocation || task.pickupLocations?.[0] || '');
  };

  return (
    <div className="space-y-6 font-almarai text-right">
      {/* Header */}
      <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-brand-dark m-0">
            الطلبات والتوصيل
          </h2>
          <p className="text-xs text-brand-muted mt-1 m-0">
            متابعة طلبات الزبائن، تكليف المناديب بالتجميع والتوصيل، وإدارة المهام الجارية.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-brand-surface border border-brand-border gap-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewTab('orders')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer border-0 transition-colors ${viewTab === 'orders'
              ? 'bg-brand-dark text-white'
              : 'bg-transparent text-brand-muted hover:text-brand-dark'
              }`}
          >
            الطلبات ({orderGroups.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab('tasks')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer border-0 transition-colors ${viewTab === 'tasks'
              ? 'bg-brand-dark text-white'
              : 'bg-transparent text-brand-muted hover:text-brand-dark'
              }`}
          >
            مهام التوصيل ({tasks.length})
          </button>
        </div>
      </div>

      {viewTab === 'orders' ? (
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

                      {group.isRestaurant
                        ? (group.pendingTaskId || group.status === 'ready') && (
                          <button
                            type="button"
                            onClick={() => openAssignModal('restaurant', group)}
                            className="h-9 px-3.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            إسناد مندوب للتوصيل
                          </button>
                        )
                        : group.pendingOrderIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => openAssignModal('collecting', group)}
                            className="h-9 px-3.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            تكليف مندوب تجميع
                          </button>
                        )}

                      {group.canAssignFinal && (
                        <button
                          type="button"
                          onClick={() => openAssignModal('final', group)}
                          className="h-9 px-3.5 rounded-lg bg-brand-trust hover:bg-brand-trust/90 text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                          تكليف توصيل للزبون
                        </button>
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
        </div>
      ) : (
        <div className="bg-brand-card rounded-2xl border border-brand-border shadow-2xs overflow-hidden">
          {isLoadingTasks ? (
            <BrandLoader label="جارٍ تحميل مهام التوصيل..." />
          ) : tasks.length === 0 ? (
            <div className="py-16 text-center text-xs text-brand-muted space-y-2">
              <IconTruck size={24} className="mx-auto text-brand-muted" aria-hidden="true" />
              <p className="m-0 font-bold">لا توجد مهام توصيل مسجلة حتى الآن</p>
            </div>
          ) : (
            <div className="divide-y divide-brand-border">
              {tasks.map((task: AdminDeliveryTask) => {
                const driverName =
                  task.driverId && typeof task.driverId === 'object'
                    ? task.driverId.name
                    : 'مندوب';
                const driverPhone =
                  task.driverId && typeof task.driverId === 'object'
                    ? task.driverId.phoneNumber
                    : '';

                return (
                  <div
                    key={task._id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black text-brand-dark">
                          {getAdminTaskTypeLabel(task.type)}
                        </span>
                        <TaskVerificationCode task={task} />
                        {task.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-brand-trust-soft text-brand-trust border border-brand-trust-border">
                            <IconCheck size={11} aria-hidden="true" />
                            <span>منجزة</span>
                          </span>
                        ) : task.status === 'cancelled' || task.status === 'failed' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 border border-stone-200">
                            <IconX size={11} aria-hidden="true" />
                            <span>{task.status === 'failed' ? 'فاشلة' : 'ملغاة'}</span>
                          </span>
                        ) : task.status === 'pending' ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-800 border border-orange-200">
                            بانتظار إسناد مندوب
                          </span>
                        ) : task.status === 'assigned' ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                            مسندة للمندوب
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                            جارية
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-brand-muted m-0">
                        المندوب: <strong className="text-brand-dark">{driverName}</strong>
                        {driverPhone ? ` · ${driverPhone}` : ''} · الأجرة:{' '}
                        <strong className="text-brand-dark tabular-nums">
                          {formatMoney(Number(task.driverEarning ?? task.driverPayment ?? 0))}
                        </strong>
                      </p>
                      {(task.deliveryLocation || task.pickupLocations?.[0]) && (
                        <p className="text-[11px] text-brand-muted m-0">
                          {task.type === 'COLLECTING'
                            ? `الوجهة: ${task.deliveryLocation || ''}`
                            : `الاستلام: ${task.pickupLocations?.[0] || ''} → ${task.deliveryLocation || ''}`}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                      {task.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => openTaskAssignModal(task)}
                          className="h-9 px-3.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold cursor-pointer"
                        >
                          إسناد لمندوب
                        </button>
                      )}
                      {['pending', 'assigned', 'inprogress'].includes(task.status) && (
                        <button
                          type="button"
                          disabled={cancelTaskMutation.isPending}
                          onClick={() => cancelTaskMutation.mutate(task._id)}
                          className="h-9 px-3.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-bold cursor-pointer"
                        >
                          إلغاء المهمة
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Assign Driver BottomSheet */}
      <BottomSheet
        isOpen={Boolean(assignModal)}
        onClose={() => setAssignModal(null)}
        title={
          assignModal?.kind === 'collecting'
            ? 'تكليف مندوب لتجميع الطلب'
            : assignModal?.kind === 'restaurant' || assignModal?.kind === 'task'
              ? 'إسناد مهمة التوصيل إلى مندوب'
              : 'تكليف مندوب بالتوصيل النهائي للزبون'
        }
        size="md"
        footer={
          <button
            type="button"
            disabled={assignMutation.isPending || activeDrivers.length === 0}
            onClick={() => assignMutation.mutate()}
            className="w-full h-11 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
          >
            {assignMutation.isPending ? 'جارٍ التأكيد...' : 'تأكيد تكليف المندوب'}
          </button>
        }
      >
        <div className="space-y-4 text-xs">
          {activeDrivers.length === 0 ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-bold">
              لا يوجد مناديب نشطون حالياً. أضف مندوباً من صفحة «مناديب التوصيل» أولاً.
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <label htmlFor="assign-driver" className="block font-bold text-brand-dark">
                  اختر المندوب
                </label>
                <select
                  id="assign-driver"
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-brand-border bg-white text-xs font-bold text-brand-dark"
                >
                  {activeDrivers.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} {d.phoneNumber ? `(${d.phoneNumber})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {taskLocation && (
                <div className="p-3 rounded-xl bg-brand-surface border border-brand-border text-brand-muted">
                  <strong className="text-brand-dark block mb-0.5">نطاق التوصيل:</strong>
                  <span>{taskLocation}</span>
                </div>
              )}
              <p className="text-[11px] text-brand-muted m-0">
                يتم احتساب أجرة المندوب تلقائياً وفق خطة التوصيل وإعدادات العمولات في الخادم.
              </p>
            </>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
