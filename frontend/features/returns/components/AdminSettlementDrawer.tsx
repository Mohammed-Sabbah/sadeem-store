'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Coins,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Snowflake,
  Store,
  Unlock,
  User,
} from 'lucide-react';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { adminService } from '@/features/admin/services/admin.service';
import { ADMIN_QUERY_KEYS } from '@/features/admin/queries/useAdminQueries';
import { catalogService, type ApiVariant, type CatalogProduct } from '@/features/catalog/catalog.service';
import { generateIdempotencyKey } from '@/shared/lib/coreApi';
import { productImageUrl } from '@/shared/lib/productImages';
import { RETURN_QUERY_KEYS, returnRequestService } from '../services/returnRequest.service';
import {
  LIABILITY_PARTY_META,
  RETURN_FAULT_META,
  RETURN_REASON_LABELS,
  RETURN_TYPE_META,
  type AdminOrderLookupResult,
  type RefundTarget,
  type ReturnFaultParty,
  type ReturnLiabilityParty,
  type ReturnReason,
  type ReturnRequestType,
  type ReturnSettings,
} from '../types/return.types';
import {
  computeReturnFinancialPreview,
  formatReturnDate,
  formatReturnPrice,
  formatVariantText,
  roundMoney,
} from '../utils/returnCalculations';
import { ReturnFinancialCard } from './ReturnFinancialCard';

interface SelectedExchangeEntry {
  productId: string;
  productTitle: string;
  variantId: string;
  variantDetails: string;
  unitPrice: number;
  stock: number;
  quantity: number;
}

function formatCatalogVariantLabel(variant: ApiVariant): string {
  const attrs = variant.attributes || {};
  return Object.entries(attrs)
    .filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '')
    .map(([k, val]) => `${k}: ${String(val).trim()}`)
    .join(' · ');
}

interface AdminSettlementDrawerProps {
  isOpen: boolean;
  settings?: ReturnSettings | null;
  onClose: () => void;
  onSettled: () => void;
}

export function AdminSettlementDrawer({
  isOpen,
  settings,
  onClose,
  onSettled,
}: AdminSettlementDrawerProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderLookupResult | null>(null);

  const {
    data: orders = [],
    isLoading: isSearching,
    refetch: refetchOrders,
  } = useQuery({
    queryKey: RETURN_QUERY_KEYS.orderLookup(submittedSearch),
    queryFn: () => returnRequestService.lookupOrdersForSettlement(submittedSearch),
    enabled: isOpen,
    staleTime: 10_000,
  });

  if (!isOpen) return null;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      title={
        selectedOrder
          ? `تسوية الطلب #${selectedOrder.orderNumber || selectedOrder._id.slice(-8).toUpperCase()}`
          : 'تنفيذ تسوية جديدة (طلب واتساب)'
      }
      description="ابحث عن الطلب، جمّد ربح المتجر عند الحاجة أثناء المحادثة، ونفّذ الاستبدال أو الترجيع أو التعويض."
      bodyClassName="space-y-5"
      footer={
        <Button variant="secondary" size="md" className="w-full" onClick={onClose}>
          إغلاق
        </Button>
      }
    >
      {!selectedOrder ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmittedSearch(searchTerm.trim());
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[var(--brand-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ابحث برقم الطلب (مثال: ORD-...) أو آخر 6 أحرف من المرجع..."
                className="w-full h-11 pr-9 pl-3 rounded-xl border border-[var(--brand-border)] bg-white text-xs text-[var(--brand-dark)] focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <Button type="submit" variant="primary" size="md">
              بحث
            </Button>
          </form>

          {isSearching ? (
            <div className="p-8 text-center text-xs text-[var(--brand-muted)]">
              جارٍ البحث في الطلبات المسلمة...
            </div>
          ) : orders.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border border-[var(--brand-border)] bg-white text-xs text-[var(--brand-muted)]">
              لا توجد طلبات متاجر عامة مسلّمة مطابقة للبحث.
            </div>
          ) : (
            <div className="space-y-2.5">
              {orders.map((ord) => {
                const storeBal = ord.storeId?.balance;
                const isFrozen = Boolean(ord.financialSnapshot?.earningHoldFrozen);
                const isReleased = Boolean(ord.financialSnapshot?.financiallyProcessedAt);

                return (
                  <div
                    key={ord._id}
                    className="rounded-2xl border border-[var(--brand-border)] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[var(--brand-primary)] transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm font-black text-[var(--brand-dark)] font-mono">
                          #{ord.orderNumber || ord._id.slice(-8).toUpperCase()}
                        </strong>
                        {isReleased ? (
                          <Badge variant="neutral" size="sm">تحرر للمتاح</Badge>
                        ) : isFrozen ? (
                          <Badge variant="warning" size="sm">مجمّد للمراجعة</Badge>
                        ) : (
                          <Badge variant="primary" size="sm">محجوز بالضمان (Pending)</Badge>
                        )}
                        {ord.existingSettlements.length > 0 && (
                          <Badge variant="trust" size="sm">
                            {ord.existingSettlements.length} تسوية سابقة
                          </Badge>
                        )}
                      </div>

                      <div className="text-xs text-[var(--brand-muted)] flex flex-wrap gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3" /> {ord.userId?.name || 'عميل'}{' '}
                          {ord.userId?.phoneNumber ? <bdi dir="ltr">({ord.userId.phoneNumber})</bdi> : ''}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Store className="w-3 h-3" /> {ord.storeId?.name || 'متجر'}
                        </span>
                        <span>سُلّم: {formatReturnDate(ord.deliveredAt)}</span>
                      </div>

                      {storeBal && (
                        <div className="text-[11px] text-[var(--brand-muted)] flex flex-wrap gap-3 tabular-nums">
                          <span>متاح المتجر: <strong className="text-emerald-700">{formatReturnPrice(storeBal.available)}</strong></span>
                          <span>محجوز: <strong>{formatReturnPrice(storeBal.pending)}</strong></span>
                          {storeBal.debt > 0 && (
                            <span className="text-[var(--brand-rose)] font-bold">
                              ذمم سابقة: {formatReturnPrice(storeBal.debt)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      className="shrink-0"
                      onClick={() => setSelectedOrder(ord)}
                    >
                      اختيار للطلب
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <AdminSettlementOrderForm
          key={`${selectedOrder._id}:${selectedOrder.financialSnapshot?.earningHoldFrozen ? 'frozen' : 'free'}:${selectedOrder.existingSettlements.length}`}
          order={selectedOrder}
          settings={settings}
          onBack={() => setSelectedOrder(null)}
          onOrderUpdated={(updated) => {
            setSelectedOrder(updated);
            void refetchOrders();
          }}
          onSettled={() => {
            setSelectedOrder(null);
            onSettled();
          }}
        />
      )}
    </Drawer>
  );
}

interface AdminSettlementOrderFormProps {
  order: AdminOrderLookupResult;
  settings?: ReturnSettings | null;
  onBack: () => void;
  onOrderUpdated: (updated: AdminOrderLookupResult) => void;
  onSettled: () => void;
}

function AdminSettlementOrderForm({
  order,
  settings,
  onBack,
  onOrderUpdated,
  onSettled,
}: AdminSettlementOrderFormProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [type, setType] = useState<ReturnRequestType>('exchange');
  const [reason, setReason] = useState<ReturnReason | ''>('');
  const [faultParty, setFaultParty] = useState<ReturnFaultParty>('merchant');
  const [liabilityParty, setLiabilityParty] = useState<ReturnLiabilityParty>('merchant');
  const [restoreStock, setRestoreStock] = useState<boolean>(true);
  const [deliveryFee, setDeliveryFee] = useState<string>(() =>
    String(order.orderGroup?.deliveryFee ?? 15)
  );
  const [refundTarget, setRefundTarget] = useState<RefundTarget>('storeCredit');
  const [driverId, setDriverId] = useState<string>('');
  const [customRefund, setCustomRefund] = useState<string>('');
  const [compensationAmount, setCompensationAmount] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const q of order.itemQuotas) {
      if (q.remainingEligibleQty > 0) init[q.itemId] = q.remainingEligibleQty;
    }
    return init;
  });
  const [exchangeSearch, setExchangeSearch] = useState('');
  const [exchangeMap, setExchangeMap] = useState<Record<string, SelectedExchangeEntry>>({});
  const [confirmExecute, setConfirmExecute] = useState(false);

  const { data: driversRes } = useQuery({
    queryKey: ADMIN_QUERY_KEYS.activeDrivers,
    queryFn: () => adminService.getUsers({ role: 'driver', status: 'active', limit: 100 }),
    staleTime: 60_000,
  });
  const activeDrivers = useMemo(
    () => (driversRes?.data || []).filter((d) => d.status === 'active'),
    [driversRes]
  );

  const storeId = order.storeId?._id || '';
  const { data: storeProducts = [], isLoading: isLoadingProducts } = useQuery({
    queryKey: ['catalog', 'admin-exchange-store', storeId],
    queryFn: () => catalogService.getProducts({ storeId }),
    enabled: type === 'exchange' && Boolean(storeId),
    staleTime: 60_000,
  });

  const filteredProducts = useMemo(() => {
    const q = exchangeSearch.trim().toLowerCase();
    const inStock = storeProducts.filter((p) =>
      p.variants.some((v) => (Number(v.stock) || 0) > 0)
    );
    if (!q) return inStock;
    return inStock.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.variants.some((v) => formatCatalogVariantLabel(v).toLowerCase().includes(q))
    );
  }, [storeProducts, exchangeSearch]);

  const selectedItems = useMemo(() => {
    return order.itemQuotas
      .filter((q) => (qtyMap[q.itemId] || 0) > 0 && q.remainingEligibleQty > 0)
      .map((q) => ({
        quota: q,
        quantity: Math.min(q.remainingEligibleQty, qtyMap[q.itemId] || 0),
      }));
  }, [order.itemQuotas, qtyMap]);

  const selectedExchangeList = useMemo(() => Object.values(exchangeMap), [exchangeMap]);

  const liveBreakdown = useMemo(() => {
    const groupSubtotal = Number(order.orderGroup?.subtotal || 0);
    const couponDiscount = Number(order.orderGroup?.couponDiscountAmount || 0);
    const discountRatio =
      groupSubtotal > 0 && couponDiscount > 0 ? Math.min(1, couponDiscount / groupSubtotal) : 0;

    let grossItemsAmount = 0;
    let netPaidItemsAmount = 0;
    for (const { quota, quantity } of selectedItems) {
      const gross = roundMoney(quota.unitPrice * quantity);
      const net = roundMoney(gross * (1 - discountRatio));
      grossItemsAmount = roundMoney(grossItemsAmount + gross);
      netPaidItemsAmount = roundMoney(netPaidItemsAmount + net);
    }

    const exchangeNewItemsAmount = roundMoney(
      selectedExchangeList.reduce((sum, ex) => sum + ex.unitPrice * ex.quantity, 0)
    );

    return computeReturnFinancialPreview({
      type,
      faultParty,
      liabilityParty,
      netPaidItemsAmount,
      grossItemsAmount,
      baseDeliveryFee: Math.max(0, Number(deliveryFee) || 0),
      exchangeNewItemsAmount,
      compensationAmount: Math.max(0, Number(compensationAmount) || 0),
      customRefundAmount: customRefund !== '' ? customRefund : undefined,
      driverSharePercentage: settings?.driverDeliverySharePercentage || 70,
      commissionPercentage: order.financialSnapshot?.commissionPercentage ?? 7,
      refundTarget,
    });
  }, [
    order,
    selectedItems,
    selectedExchangeList,
    type,
    faultParty,
    liabilityParty,
    deliveryFee,
    compensationAmount,
    customRefund,
    refundTarget,
    settings,
  ]);

  const holdMutation = useMutation({
    mutationFn: (frozen: boolean) =>
      returnRequestService.toggleOrderEarningHold(order._id, {
        frozen,
        reason: frozen ? 'تجميد مؤقت أثناء التنسيق على الواتساب' : '',
      }),
    onSuccess: (res) => {
      const frozenNow = Boolean(res.order?.financialSnapshot?.earningHoldFrozen);
      toast.success(frozenNow ? 'تم تجميد تحرير أرباح هذا الطلب مؤقتاً' : 'تم فك التجميد بنجاح');
      onOrderUpdated({
        ...order,
        financialSnapshot: res.order?.financialSnapshot || order.financialSnapshot,
      });
    },
    onError: (err: Error) => toast.error(err.message || 'تعذر تغيير حالة الحجز'),
  });

  const settleIdempRef = useRef<{ signature: string; key: string } | null>(null);

  const settleMutation = useMutation({
    mutationFn: () => {
      const payload = {
        type,
        orderId: order._id,
        reason: reason || null,
        items:
          type === 'compensation'
            ? undefined
            : selectedItems.map(({ quota, quantity }) => ({
                orderItemId: quota.itemId,
                quantity,
              })),
        exchangeItems:
          type === 'exchange'
            ? selectedExchangeList.map((ex) => ({
                variantId: ex.variantId,
                quantity: ex.quantity,
                variantDetails: ex.variantDetails,
              }))
            : undefined,
        restoreStock,
        liabilityParty,
        faultParty,
        baseDeliveryFee: type === 'compensation' ? 0 : Math.max(0, Number(deliveryFee) || 0),
        driverId: driverId || null,
        refundTarget,
        customRefundAmount:
          type === 'return' && customRefund !== '' ? Math.max(0, Number(customRefund) || 0) : undefined,
        compensationAmount:
          type === 'compensation' ? Math.max(0, Number(compensationAmount) || 0) : undefined,
        note: note.trim() || undefined,
      };
      const signature = JSON.stringify(payload);
      if (settleIdempRef.current?.signature !== signature) {
        settleIdempRef.current = { signature, key: generateIdempotencyKey() };
      }
      return returnRequestService.executeAdminSettlement(payload, settleIdempRef.current.key);
    },
    onSuccess: (settled) => {
      settleIdempRef.current = null;
      toast.success(`تم تنفيذ التسوية (${settled.returnNumber}) وتحديث الأرصدة والمخزون`);
      void queryClient.invalidateQueries({ queryKey: RETURN_QUERY_KEYS.admin });
      void queryClient.invalidateQueries({ queryKey: RETURN_QUERY_KEYS.merchant });
      void queryClient.invalidateQueries({ queryKey: RETURN_QUERY_KEYS.my });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.stores });
      void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.orders });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'wallet'] });
      onSettled();
    },
    onError: (err: Error) => {
      setConfirmExecute(false);
      toast.error(err.message || 'تعذر تنفيذ التسوية المالية');
    },
  });

  const handleSetExchangeQty = (product: CatalogProduct, variant: ApiVariant, delta: number) => {
    const vId = String(variant._id);
    const maxStock = Math.max(0, Number(variant.stock) || 0);
    if (maxStock <= 0) return;

    setExchangeMap((prev) => {
      const nextQty = (prev[vId]?.quantity || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[vId];
        return copy;
      }
      return {
        ...prev,
        [vId]: {
          productId: product.id,
          productTitle: product.title,
          variantId: vId,
          variantDetails: formatCatalogVariantLabel(variant),
          unitPrice: Number(variant.price || 0),
          stock: maxStock,
          quantity: Math.min(maxStock, nextQty),
        },
      };
    });
  };

  const isHeld = !order.financialSnapshot?.financiallyProcessedAt;
  const isFrozen = Boolean(order.financialSnapshot?.earningHoldFrozen);
  const storeBal = order.storeId?.balance;

  const canExecute =
    !settleMutation.isPending &&
    (type === 'compensation'
      ? Number(compensationAmount) > 0
      : selectedItems.length > 0 && (type !== 'exchange' || selectedExchangeList.length > 0));

  return (
    <div className="space-y-5">
      {/* Order Identity + Freeze Hold Strip */}
      <div className="rounded-2xl border border-[var(--brand-border)] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5 text-xs">
            <div className="font-black text-[var(--brand-dark)]">
              الزبون: {order.userId?.name || '—'} ·{' '}
              <bdi dir="ltr">{order.userId?.phoneNumber || ''}</bdi>
            </div>
            <div className="text-[var(--brand-muted)]">
              المتجر: <strong className="text-[var(--brand-dark)]">{order.storeId?.name}</strong> ·{' '}
              المتاح: <strong>{formatReturnPrice(storeBal?.available)}</strong> · المحجوز:{' '}
              <strong>{formatReturnPrice(storeBal?.pending)}</strong>
              {(storeBal?.debt || 0) > 0 && (
                <>
                  {' '}· ذمم: <strong className="text-[var(--brand-rose)]">{formatReturnPrice(storeBal?.debt)}</strong>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isHeld && (
              <Button
                variant={isFrozen ? 'warning' : 'outline'}
                size="sm"
                isLoading={holdMutation.isPending}
                onClick={() => holdMutation.mutate(!isFrozen)}
              >
                {isFrozen ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 ml-1" />
                    <span>فك التجميد</span>
                  </>
                ) : (
                  <>
                    <Snowflake className="w-3.5 h-3.5 ml-1" />
                    <span>تجميد أرباح الطلب</span>
                  </>
                )}
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={onBack}>
              تغيير الطلب
            </Button>
          </div>
        </div>

        {isHeld && order.financialSnapshot?.earningReleaseAt && (
          <div className="text-[11px] text-[var(--brand-muted)] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
            <span>
              موعد تحرير ربح الطلب التلقائي: <strong>{formatReturnDate(order.financialSnapshot.earningReleaseAt)}</strong>
              {isFrozen ? ' (مُجمّد حالياً بواسطة الإدارة)' : ''}
            </span>
          </div>
        )}
      </div>

      {/* Step 1: Settlement Type */}
      <section className="space-y-2">
        <span className="text-xs font-black text-[var(--brand-dark)] block">1. اختر نوع الإجراء</span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(['exchange', 'return', 'compensation'] as const).map((t) => {
            const active = type === t;
            const meta = RETURN_TYPE_META[t];
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  setConfirmExecute(false);
                }}
                className={`text-right p-3 rounded-2xl border cursor-pointer transition-all space-y-1 ${
                  active
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50 ring-2 ring-[var(--brand-primary)]/15'
                    : 'border-[var(--brand-border)] bg-white hover:border-[var(--brand-primary)]/50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-black text-[var(--brand-dark)]">
                  {t === 'exchange' ? (
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                  ) : t === 'compensation' ? (
                    <Coins className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                  )}
                  <span>{meta.shortLabel}</span>
                </div>
                <p className="text-[11px] text-[var(--brand-muted)] m-0 leading-relaxed">
                  {meta.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2A: Items & Stock Restoration (Exchange / Return) */}
      {type !== 'compensation' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black text-[var(--brand-dark)]">
              2. الأصناف المشمولة والكمية
            </span>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--brand-dark)] cursor-pointer bg-white border border-[var(--brand-border)] rounded-xl px-3 py-1.5">
              <input
                type="checkbox"
                checked={restoreStock}
                onChange={(e) => setRestoreStock(e.target.checked)}
                className="w-4 h-4 accent-[var(--brand-primary)]"
              />
              <span>
                {restoreStock ? 'إعادة القطعة للمخزون (سليمة)' : 'قطعة تالفة (لا تُعاد للمخزون)'}
              </span>
            </label>
          </div>

          <div className="space-y-2">
            {order.itemQuotas.map((q) => {
              const selectedQty = qtyMap[q.itemId] || 0;
              const checked = selectedQty > 0 && q.remainingEligibleQty > 0;
              return (
                <div
                  key={q.itemId}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                    q.remainingEligibleQty <= 0
                      ? 'bg-[var(--brand-bg)] opacity-60 border-[var(--brand-border)]'
                      : checked
                      ? 'bg-white border-[var(--brand-primary)]'
                      : 'bg-white border-[var(--brand-border)]'
                  }`}
                >
                  <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={q.remainingEligibleQty <= 0}
                      checked={checked}
                      onChange={() =>
                        setQtyMap((prev) => ({
                          ...prev,
                          [q.itemId]: checked ? 0 : q.remainingEligibleQty,
                        }))
                      }
                      className="w-4 h-4 accent-[var(--brand-primary)] shrink-0"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={productImageUrl(q.image || '/placeholder_product.svg', 'thumbnail')}
                      alt={q.productTitle}
                      className="w-9 h-9 rounded-lg object-contain border border-[var(--brand-border)] bg-[var(--brand-bg)] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[var(--brand-dark)] truncate">
                        {q.productTitle}
                      </div>
                      {q.variantDetails && (
                        <div className="text-[10px] text-[var(--brand-muted)] truncate">
                          {formatVariantText(q.variantDetails)}
                        </div>
                      )}
                      <div className="text-[11px] text-[var(--brand-muted)] tabular-nums">
                        {formatReturnPrice(q.unitPrice)} · متاح للتسوية: {q.remainingEligibleQty} / {q.purchasedQty}
                      </div>
                    </div>
                  </label>

                  {checked && q.remainingEligibleQty > 1 && (
                    <div className="inline-flex items-center gap-1 bg-[var(--brand-bg)] border border-[var(--brand-border)] rounded-lg p-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setQtyMap((prev) => ({ ...prev, [q.itemId]: Math.max(1, selectedQty - 1) }))
                        }
                        className="w-6 h-6 rounded bg-white border border-[var(--brand-border)] flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center text-xs font-black tabular-nums">{selectedQty}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setQtyMap((prev) => ({
                            ...prev,
                            [q.itemId]: Math.min(q.remainingEligibleQty, selectedQty + 1),
                          }))
                        }
                        className="w-6 h-6 rounded bg-white border border-[var(--brand-border)] flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Step 2B: Exchange Replacement Picker */}
      {type === 'exchange' && (
        <section className="space-y-2.5 rounded-2xl border border-[var(--brand-primary-border)] bg-[var(--brand-primary-soft)]/30 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-[var(--brand-dark)]">
              3. اختر الصنف البديل من نفس المتجر
            </span>
            <Badge variant="primary" size="sm">{selectedExchangeList.length} بديل</Badge>
          </div>

          <input
            type="search"
            value={exchangeSearch}
            onChange={(e) => setExchangeSearch(e.target.value)}
            placeholder="بحث في منتجات المتجر..."
            className="w-full h-9 px-3 rounded-xl border border-[var(--brand-border)] bg-white text-xs"
          />

          {isLoadingProducts ? (
            <div className="text-xs text-center text-[var(--brand-muted)] py-3">جارٍ تحميل منتجات المتجر...</div>
          ) : (
            <div className="max-h-52 overflow-y-auto space-y-2">
              {filteredProducts.map((p) => (
                <div key={p.id} className="rounded-xl border border-[var(--brand-border)] bg-white p-2.5 space-y-1.5">
                  <div className="text-xs font-extrabold text-[var(--brand-dark)]">{p.title}</div>
                  <div className="grid gap-1">
                    {p.variants
                      .filter((v) => (Number(v.stock) || 0) > 0)
                      .map((v) => {
                        const vId = String(v._id);
                        const qty = exchangeMap[vId]?.quantity || 0;
                        return (
                          <div
                            key={vId}
                            className="flex items-center justify-between gap-2 text-[11px] bg-[var(--brand-bg)]/60 rounded-lg px-2.5 py-1.5"
                          >
                            <span className="truncate">
                              {formatCatalogVariantLabel(v) || 'الخيار الافتراضي'} ·{' '}
                              <strong>{formatReturnPrice(v.price)}</strong> (متوفر: {v.stock})
                            </span>
                            {qty === 0 ? (
                              <button
                                type="button"
                                onClick={() => handleSetExchangeQty(p, v, 1)}
                                className="px-2.5 py-1 rounded bg-white border border-[var(--brand-primary)] text-[var(--brand-primary-hover)] font-bold cursor-pointer"
                              >
                                اختيار
                              </button>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleSetExchangeQty(p, v, -1)}
                                  className="w-6 h-6 rounded bg-white border flex items-center justify-center cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-5 text-center font-black tabular-nums">{qty}</span>
                                <button
                                  type="button"
                                  onClick={() => handleSetExchangeQty(p, v, 1)}
                                  className="w-6 h-6 rounded bg-white border flex items-center justify-center cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Step 2C / 3: Financial Liability & Fault Decision */}
      <section className="rounded-2xl border border-[var(--brand-border)] bg-white p-4 space-y-4">
        <span className="text-xs font-black text-[var(--brand-dark)] block">
          تحديد المسؤولية والتكلفة المالية
        </span>

        {type === 'compensation' && (
          <div>
            <label htmlFor="comp-amount" className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
              مبلغ التعويض للزبون (₪)
            </label>
            <input
              id="comp-amount"
              type="number"
              min="1"
              step="0.5"
              value={compensationAmount}
              onChange={(e) => setCompensationAmount(e.target.value)}
              placeholder="مثال: 20"
              className="w-full h-10 px-3 rounded-xl border border-[var(--brand-border)] text-xs font-bold tabular-nums"
            />
          </div>
        )}

        {/* Liability party for Return & Compensation */}
        {type !== 'exchange' && (
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-[var(--brand-dark)] block">
              من يتحمل قيمة الاسترداد / التعويض؟
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(['merchant', 'platform'] as const).map((party) => {
                const active = liabilityParty === party;
                const meta = LIABILITY_PARTY_META[party];
                return (
                  <button
                    key={party}
                    type="button"
                    onClick={() => setLiabilityParty(party)}
                    className={`text-right p-3 rounded-xl border cursor-pointer space-y-0.5 ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50'
                        : 'border-[var(--brand-border)] bg-[var(--brand-bg)]/40'
                    }`}
                  >
                    <strong className="text-xs font-black text-[var(--brand-dark)] block">{meta.label}</strong>
                    <span className="text-[11px] text-[var(--brand-muted)] block">{meta.summary}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Delivery fault party for Return & Exchange */}
        {type !== 'compensation' && (
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-[var(--brand-dark)] block">
              من يتحمل رسوم التوصيل؟
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['merchant', 'customer', 'platform'] as const).map((party) => {
                const active = faultParty === party;
                const meta = RETURN_FAULT_META[party];
                return (
                  <button
                    key={party}
                    type="button"
                    onClick={() => setFaultParty(party)}
                    className={`text-right p-2.5 rounded-xl border cursor-pointer space-y-0.5 ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50'
                        : 'border-[var(--brand-border)] bg-[var(--brand-bg)]/40'
                    }`}
                  >
                    <strong className="text-xs font-black text-[var(--brand-dark)] block">{meta.label}</strong>
                    <span className="text-[10px] text-[var(--brand-muted)] block leading-snug">{meta.summary}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {type !== 'compensation' && (
            <>
              <div>
                <label className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
                  رسوم التوصيل (₪)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[var(--brand-border)] text-xs font-bold tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
                  سائق التوصيل (اختياري)
                </label>
                <select
                  value={driverId}
                  onChange={(e) => setDriverId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[var(--brand-border)] bg-white text-xs font-bold"
                >
                  <option value="">بدون تعيين سائق الآن</option>
                  {activeDrivers.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} ({d.phoneNumber})
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
              جهة الرصيد للزبون
            </label>
            <select
              value={refundTarget}
              onChange={(e) => setRefundTarget(e.target.value as RefundTarget)}
              className="w-full h-10 px-3 rounded-xl border border-[var(--brand-border)] bg-white text-xs font-bold"
            >
              <option value="storeCredit">رصيد شراء بالمحفظة</option>
              <option value="withdrawable">رصيد قابل للسحب</option>
            </select>
          </div>

          {type === 'return' && (
            <div>
              <label className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
                تعديل مبلغ الاسترداد يدوياً (اختياري)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={customRefund}
                onChange={(e) => setCustomRefund(e.target.value)}
                placeholder="اتركه فارغاً للحساب التلقائي"
                className="w-full h-10 px-3 rounded-xl border border-[var(--brand-border)] text-xs font-bold tabular-nums"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
              تصنيف السبب (اختياري)
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as ReturnReason | '')}
              className="w-full h-10 px-3 rounded-xl border border-[var(--brand-border)] bg-white text-xs font-bold"
            >
              <option value="">حسب ملاحظة الإدارة</option>
              {Object.entries(RETURN_REASON_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
            السبب والملاحظة التوثيقية (تظهر للتاجر والزبون في كشف التسوية)
          </label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثال: تم الاتفاق مع الزبون والتاجر عبر الواتساب على استبدال المقاس وتحمل التاجر رسوم السائق..."
            className="w-full p-3 rounded-xl border border-[var(--brand-border)] text-xs"
          />
        </div>

        <ReturnFinancialCard
          role="admin"
          type={type}
          faultParty={type === 'compensation' ? 'platform' : faultParty}
          liabilityParty={liabilityParty}
          breakdown={liveBreakdown}
          isPreview
        />

        {!confirmExecute ? (
          <Button
            variant="trust"
            size="md"
            className="w-full"
            disabled={!canExecute}
            onClick={() => setConfirmExecute(true)}
          >
            <CheckCircle2 className="w-4 h-4 ml-1" />
            <span>مراجعة وتنفيذ التسوية المالية الآن</span>
          </Button>
        ) : (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-[var(--brand-dark)] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                سيتم تنفيذ الأرصدة وتحديث المخزون فوراً (مع تسجيل أي عجز على التاجر في ذمم المتجر تلقائياً). هل تؤكد التنفيذ؟
              </span>
            </div>
            <div className="flex gap-2">
              <Button
                variant="trust"
                size="sm"
                className="flex-1"
                isLoading={settleMutation.isPending}
                onClick={() => settleMutation.mutate()}
              >
                نعم، نفّذ التسوية نهائياً
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={settleMutation.isPending}
                onClick={() => setConfirmExecute(false)}
              >
                تراجع
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
