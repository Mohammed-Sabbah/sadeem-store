'use client';

import { CustomerOrderNote } from '@/features/orders/components/CustomerOrderNote';
import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import React, { useEffect, useState } from 'react';
import { formatOrderVariant } from '@/shared/lib/variantDisplay';
import Image from 'next/image';
import Link from 'next/link';
import { Banknote, MapPin, Package, Phone, Route, Store } from 'lucide-react';
import type { BackendOrder } from '@/features/orders/types/order.types';

export interface AdminOrderGroupView {
  groupId: string;
  orders: BackendOrder[];
  isRestaurant: boolean;
  pendingOrderIds: string[];
  collectedOrderIds: string[];
  customerName: string;
  phone: string;
  address: string;
  regionLabel: string;
  stores: string[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  commissionAmount: number;
  storeNetEarnings: number;
  refundedAmount: number;
  paymentMethod?: string;
  paymentStatus?: string;
  itemsCount: number;
  status: BackendOrder['status'];
  canCancel: boolean;
  canAssignFinal: boolean;
  createdAt: string;
}

export function DispatchLink({ group, className, children }: {
  group: AdminOrderGroupView;
  className: string;
  children: React.ReactNode;
}) {
  const timing = group.orders[0]?.orderGroup;
  const scheduled = timing?.orderTiming === 'scheduled';
  const at = Date.parse(timing?.scheduledAt || '');
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!scheduled || !Number.isFinite(at) || now >= at) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, at - Date.now()));
    return () => clearTimeout(timer);
  }, [at, scheduled, now]);

  if (!group.pendingOrderIds.length && !group.canAssignFinal) return null;
  if (scheduled && (!(now >= at) || group.paymentStatus !== 'paid')) {
    return <button type="button" className={className + ' opacity-50 cursor-not-allowed'} disabled>{children}</button>;
  }
  return <Link href="/admin/delivery" className={className}>{children}</Link>;
}

interface AdminOrderDetailsDrawerProps {
  group: AdminOrderGroupView | null;
  isCancelling: boolean;
  isUpdatingRestaurantOrder: boolean;
  updatingRestaurantOrderAction?: 'accept' | 'ready';
  updatingRestaurantOrderId?: string;
  onClose: () => void;
  onCancelGroup: (orderGroupId: string) => void;
  onAcceptRestaurantOrder: (orderId: string) => void;
  onMarkRestaurantOrderReady: (orderId: string) => void;
}

const ORDER_STATUS_META: Record<BackendOrder['status'], { label: string; cls: string }> = {
  pending: { label: 'قيد الانتظار', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  preparing: { label: 'قيد التحضير', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  ready: { label: 'جاهز بالمطعم', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  collecting: {
    label: 'قيد التجميع',
    cls: 'bg-brand-primary-soft text-brand-primary border-brand-primary-border',
  },
  collected: { label: 'تم التجميع', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  in_delivery: {
    label: 'مع المندوب',
    cls: 'bg-brand-primary-soft text-brand-primary-hover border-brand-primary-border',
  },
  delivered: { label: 'تم التسليم', cls: 'bg-brand-trust-soft text-brand-trust border-brand-trust-border' },
  cancelled: { label: 'ملغى', cls: 'bg-stone-100 text-stone-600 border-stone-200' },
};

const LEG_TYPE_LABELS: Record<string, string> = {
  LOCAL_DELIVERY: 'توصيل محلي',
  COLLECTING: 'تجميع للمركز',
  HUB_TRANSFER: 'نقل بين المراكز',
  FINAL_DELIVERY: 'توصيل نهائي',
  RESTAURANT_DIRECT: 'توصيل مطعم',
};

const LEG_STATUS_LABELS: Record<string, string> = {
  PENDING: 'معلق',
  READY: 'جاهز',
  IN_PROGRESS: 'جاري',
  COMPLETED: 'مكتمل',
  CANCELLED: 'ملغى',
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  wallet: 'محفظة سَدِيم',
  jawwalpay: 'جوال باي',
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: 'مدفوع',
  pending: 'بانتظار الدفع',
  failed: 'فشل الدفع',
  cancelled: 'ملغى',
  refunded: 'مسترد',
  unknown: 'غير محدد',
};

function formatMoney(n: number): string {
  return `${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ₪`;
}

export const AdminOrderDetailsDrawer: React.FC<AdminOrderDetailsDrawerProps> = ({
  group,
  isCancelling,
  isUpdatingRestaurantOrder,
  updatingRestaurantOrderAction,
  updatingRestaurantOrderId,
  onClose,
  onCancelGroup,
  onAcceptRestaurantOrder,
  onMarkRestaurantOrderReady,
}) => {
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    if (!group) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [group, onClose]);

  if (!group) return null;

  const statusMeta = ORDER_STATUS_META[group.status] || ORDER_STATUS_META.pending;
  const restaurantOrders = group.orders.filter(
    (order) =>
      order.storeType === 'restaurant' ||
      order.storeId?.storeType === 'restaurant'
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-2xs font-almarai text-right"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-[520px] bg-brand-card h-full shadow-2xl border-l border-brand-border flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-brand-dark m-0 font-mono" dir="ltr">
                #{group.groupId.slice(-8).toUpperCase()}
              </h2>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusMeta.cls}`}>
                {statusMeta.label}
              </span>
            </div>
            <p className="text-[11px] text-brand-muted m-0">
              تاريخ الطلب: {new Date(group.createdAt).toLocaleString('ar-EG')}
            </p>
            <OrderTimingBadge timing={group.orders[0]?.orderGroup} dispatch={group.orders[0]?.status === 'ready'} />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق التفاصيل"
            className="w-9 h-9 rounded-xl border border-brand-border hover:bg-brand-bg flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* 1. Customer & Delivery Address */}
          <div className="rounded-xl border border-brand-border/80 bg-brand-bg/60 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-brand-dark">{group.customerName}</span>
              {group.phone && (
                <a
                  href={`tel:${group.phone}`}
                  className="font-mono font-bold text-brand-primary hover:underline inline-flex items-center gap-1"
                  dir="ltr"
                >
                  <Phone className="w-3 h-3" />
                  {group.phone}
                </a>
              )}
            </div>
            {(group.regionLabel || group.address) && (
              <div className="text-brand-muted flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-brand-primary" />
                <span>
                  {[group.regionLabel, group.address].filter(Boolean).join(' — ')}
                </span>
              </div>
            )}
          </div>

          {/* 2. Financial Summary Card */}
          <div className="rounded-xl border border-brand-border/80 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-brand-dark inline-flex items-center gap-1.5">
                <Banknote className="w-4 h-4 text-brand-trust" />
                الملخص المالي للمجموعة
              </span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-brand-bg border border-brand-border/70 text-brand-dark">
                {PAYMENT_METHOD_LABELS[group.paymentMethod || ''] || group.paymentMethod || 'محفظة'} ·{' '}
                {PAYMENT_STATUS_LABELS[group.paymentStatus || ''] || group.paymentStatus || 'مدفوع'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              <div className="rounded-lg bg-brand-bg/70 p-2.5 border border-brand-border/60">
                <span className="text-[10px] text-brand-muted block">مجموع المنتجات</span>
                <strong className="text-xs font-extrabold text-brand-dark tabular-nums">
                  {formatMoney(group.subtotal)}
                </strong>
              </div>
              <div className="rounded-lg bg-brand-bg/70 p-2.5 border border-brand-border/60">
                <span className="text-[10px] text-brand-muted block">رسوم التوصيل</span>
                <strong className="text-xs font-extrabold text-brand-dark tabular-nums">
                  {formatMoney(group.deliveryFee)}
                </strong>
              </div>
              <div className="rounded-lg bg-brand-primary-soft/60 p-2.5 border border-brand-primary-border/60">
                <span className="text-[10px] text-brand-primary block font-bold">الإجمالي المدفوع</span>
                <strong className="text-xs font-extrabold text-brand-primary tabular-nums">
                  {formatMoney(group.totalAmount)}
                </strong>
              </div>
              <div className="rounded-lg bg-brand-bg/70 p-2.5 border border-brand-border/60">
                <span className="text-[10px] text-brand-muted block">عمولة المنصة</span>
                <strong className="text-xs font-extrabold text-brand-dark tabular-nums">
                  {formatMoney(group.commissionAmount)}
                </strong>
              </div>
              <div className="rounded-lg bg-brand-trust-soft/60 p-2.5 border border-brand-trust-border/60">
                <span className="text-[10px] text-brand-trust block font-bold">صافي مستحقات المتاجر</span>
                <strong className="text-xs font-extrabold text-brand-trust tabular-nums">
                  {formatMoney(group.storeNetEarnings)}
                </strong>
              </div>
              {group.orders[0]?.orderGroup?.couponCode && (
                <div className="rounded-lg bg-brand-bg/70 p-2.5 border border-brand-border/60">
                  <span className="text-[10px] text-brand-muted block break-all">خصم {group.orders[0].orderGroup.couponCode}</span>
                  <strong className="text-xs">{formatMoney(group.orders[0].orderGroup.couponDiscountAmount || 0)}</strong>
                </div>
              )}
              {group.refundedAmount > 0 && (
                <div className="rounded-lg bg-rose-50 p-2.5 border border-rose-200">
                  <span className="text-[10px] text-rose-700 block font-bold">مبلغ مسترد</span>
                  <strong className="text-xs font-extrabold text-rose-700 tabular-nums">
                    {formatMoney(group.refundedAmount)}
                  </strong>
                </div>
              )}
            </div>
          </div>

          {/* 3. Sub-Orders by Store */}
          <div className="space-y-3">
            <div className="font-extrabold text-brand-dark">
              تفصيل طلبات المتاجر ({group.orders.length})
            </div>

            {group.orders.map((ord) => {
              const ordMeta = ORDER_STATUS_META[ord.status] || ORDER_STATUS_META.pending;
              const snap = ord.financialSnapshot;

              return (
                <div
                  key={ord._id}
                  className="rounded-xl border border-brand-border/80 bg-brand-bg/40 p-3.5 space-y-3"
                >
                  {/* Sub-order header */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <Store className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                      <span className="font-extrabold text-brand-dark truncate">
                        {ord.storeId?.name || 'متجر'}
                      </span>
                      {(ord.storeType === 'restaurant' || ord.storeId?.storeType === 'restaurant') && (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          مطعم
                        </span>
                      )}
                      <span className="font-mono text-[11px] font-bold text-brand-muted" dir="ltr">
                        {ord.orderNumber || `#${ord._id.slice(-5).toUpperCase()}`}
                      </span>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${ordMeta.cls}`}>
                      {ordMeta.label}
                    </span>
                  </div>

                  {/* Financial snapshot for this sub-order */}
                  {snap && (
                    <div className="rounded-lg bg-white border border-brand-border/70 p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div>
                        <span className="text-brand-muted block">القيمة المؤهلة</span>
                        <strong className="text-brand-dark tabular-nums">
                          {formatMoney(Number(snap.grossEligibleAmount ?? ord.subtotal))}
                        </strong>
                      </div>
                      <div>
                        <span className="text-brand-muted block">
                          العمولة ({snap.commissionPercentage ?? 0}%)
                        </span>
                        <strong className="text-brand-dark tabular-nums">
                          {formatMoney(Number(snap.commissionAmount || 0))}
                        </strong>
                      </div>
                      <div>
                        <span className="text-brand-muted block">صافي المتجر</span>
                        <strong className="text-brand-trust tabular-nums">
                          {formatMoney(Number(snap.storeNetEarnings || 0))}
                        </strong>
                      </div>
                      <div>
                        <span className="text-brand-muted block">الحالة المالية</span>
                        <strong className="text-brand-dark">
                          {snap.financiallyProcessedAt ? 'مسوّاة' : 'معلقة'}
                        </strong>
                      </div>
                    </div>
                  )}

                  {/* Delivery Plan Legs */}
                  {ord.deliveryPlan?.legs && ord.deliveryPlan.legs.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold text-brand-muted inline-flex items-center gap-1">
                        <Route className="w-3 h-3" />
                        مراحل التوصيل:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {ord.deliveryPlan.legs.map((leg) => (
                          <span
                            key={`${ord._id}-leg-${leg.sequence}`}
                            className="text-[10px] px-2 py-0.5 rounded bg-white border border-brand-border/70 text-brand-dark font-medium"
                          >
                            {leg.sequence}. {LEG_TYPE_LABELS[leg.type] || leg.type} (
                            {LEG_STATUS_LABELS[leg.status] || leg.status})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <CustomerOrderNote note={ord.customerNote} />
                  {/* Items */}
                  <div className="space-y-1.5 pt-1 border-t border-brand-border/50">
                    {(ord.items || []).map((item, idx) => (
                      <div
                        key={`${item.variantId}-${idx}`}
                        className="flex items-center justify-between gap-2.5 bg-white rounded-lg p-2 border border-brand-border/60"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-brand-bg border border-brand-border/60 overflow-hidden shrink-0 flex items-center justify-center">
                            {item.image ? (
                              <Image
                                src={item.image}
                                alt={item.productTitle}
                                width={36}
                                height={36}
                                unoptimized
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-4 h-4 text-brand-muted" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-brand-dark truncate">
                              {item.productTitle}
                              {item.status === 'inActive' && (
                                <span className="mr-1.5 text-[10px] text-rose-700 font-bold">
                                  (ملغى)
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-brand-muted truncate">
                              <span className="empty:hidden after:content-['·'] after:mx-1">{formatOrderVariant(item.variantDetails, ord.storeType ?? ord.storeId?.storeType)}</span>
                              {item.quantity} × {formatMoney(item.unitPrice)}
                            </div>
                            {item.cancellationReason && (
                              <div className="text-[10px] text-rose-700">
                                سبب الإلغاء: {item.cancellationReason}
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="font-extrabold text-brand-dark tabular-nums shrink-0">
                          {formatMoney(item.subtotal)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {ord.cancellationReason && (
                    <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 font-bold">
                      سبب الإلغاء: {ord.cancellationReason}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="p-4 border-t border-brand-border bg-brand-bg/60 flex flex-wrap items-center gap-2">
          {restaurantOrders
            .filter((order) => order.status === 'pending' && order.paymentStatus === 'paid')
            .map((order) => {
              const isUpdating = updatingRestaurantOrderId === order._id;
              return (
                <button
                  key={`${order._id}-accept`}
                  type="button"
                  disabled={isUpdatingRestaurantOrder}
                  onClick={() => onAcceptRestaurantOrder(order._id)}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isUpdating && updatingRestaurantOrderAction === 'accept' ? 'جارٍ قبول الطلب...' : `قبول الطلب ${order.orderNumber || ''}`}
                </button>
              );
            })}

          {restaurantOrders
            .filter((order) => order.status === 'preparing' && order.paymentStatus === 'paid')
            .map((order) => {
              const isUpdating = updatingRestaurantOrderId === order._id;
              return (
                <button
                  key={`${order._id}-ready`}
                  type="button"
                  disabled={isUpdatingRestaurantOrder}
                  onClick={() => onMarkRestaurantOrderReady(order._id)}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-brand-trust hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isUpdating && updatingRestaurantOrderAction === 'ready' ? 'جارٍ تحديث الجاهزية...' : `تحديد كجاهز ${order.orderNumber || ''}`}
                </button>
              );
            })}

          <DispatchLink group={group} className="flex-1 min-h-[42px] px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-extrabold inline-flex items-center justify-center no-underline">
            إسناد في لوحة التوصيل
          </DispatchLink>

          {group.canCancel &&
            (confirmCancel ? (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => {
                    onCancelGroup(group.groupId);
                    setConfirmCancel(false);
                  }}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isCancelling ? 'جارٍ الإلغاء...' : 'تأكيد إلغاء المجموعة'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="min-h-[42px] px-3 rounded-xl border border-brand-border bg-white text-xs font-bold cursor-pointer"
                >
                  تراجع
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="min-h-[42px] px-4 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold cursor-pointer"
              >
                إلغاء الطلب
              </button>
            ))}
        </div>
      </aside>
    </div>
  );
};
