'use client';

import { OrderTimingPicker } from '@/features/checkout/components/OrderTimingPicker';
import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import { checkoutTiming, type ScheduleSelection } from '@/features/orders/orderTiming';
import { productImageUrl } from '@/shared/lib/productImages';
import { useSummaryAction } from '@/features/cart/useSummaryAction';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCart } from '@/context/CartContext';
import { useDeliveryAddress } from '@/context/DeliveryAddressContext';
import { useAuth } from '@/context/AuthContext';
import { cartOptions } from '@/features/cart/cart.types';
import { formatVariantOptions } from '@/shared/lib/variantDisplay';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { orderService } from '@/features/orders/services/order.service';
import type { BackendJawwalPayment } from '@/features/orders/types/order.types';
import { CUSTOMER_ORDERS_KEYS } from '@/features/orders/hooks/useActiveOrdersIndicator';
import { generateIdempotencyKey } from '@/shared/lib/coreApi';
import {
  canCancelJawwalPayment,
  clearJawwalPendingCheckout,
  loadJawwalPendingCheckout,
  saveJawwalPendingCheckout,
  shouldAutoPollJawwalPayment,
} from '@/features/orders/jawwalPayRecovery';
import { walletService } from '@/features/wallet/services/wallet.service';
import {
  getGoogleMapsUrl,
  normalizePhoneDigits,
  resolveRegionAndCity,
} from '@/shared/lib/geolocation';
import {
  IconAlertTriangle,
  IconChevronDown,
  IconChevronLeft,
  IconMapPin,
  IconPlus,
  IconShieldCheck,
  IconShoppingBag,
  IconTruck,
  IconWallet,
  IconX,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';

const DELIVERY_PHONE_REGEX = /^\+?[0-9\s()-]{8,20}$/;

function isValidJawwalMobile(phone: string): boolean {
  let cleaned = phone.trim().replace(/[\s()-]/g, '');
  if (cleaned.startsWith('+970')) cleaned = `0${cleaned.slice(4)}`;
  else if (cleaned.startsWith('00970')) cleaned = `0${cleaned.slice(5)}`;
  else if (cleaned.startsWith('970')) cleaned = `0${cleaned.slice(3)}`;
  else if (/^5[96]\d{7}$/.test(cleaned)) cleaned = `0${cleaned}`;
  return /^(059|056)\d{7}$/.test(cleaned);
}

export default function CheckoutPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const orderIdempRef = useRef<{ signature: string; key: string } | null>(null);
  const submitLockRef = useRef(false);
  const { items, subtotal, revision, canCheckout, status, error: cartError, refreshCart } = useCart();
  const {
    savedAddresses,
    selectedAddress: activeSelectedAddress,
    checkoutQuote,
    isCalculatingFee,
    feeCalcError,
    retryFeeCalculation,
    openAddressModal,
  } = useDeliveryAddress();
  const { user, isAuthenticated, isLoading, updateUser } = useAuth();
  const stores = Array.from(new Map(items.map(({ product }) =>
    [product.vendor.id, product.vendor.name]
  )));
  const [noteDraft, setNoteDraft] = useState<{
    ownerId: string;
    cartRevision: number;
    customerNote?: string;
    customerNotesByStore?: Record<string, string>;
  } | null>(null);
  const draft = noteDraft && noteDraft.ownerId === user?.id && noteDraft.cartRevision === revision
    ? noteDraft : null;
  const noteFor = (id: string) => draft?.customerNotesByStore?.[id] ??
    (stores.length === 1 ? draft?.customerNote : undefined) ?? '';
  const finishCheckout = React.useCallback((id?: string | null) => {
    setNoteDraft(null);
    router.push(`/order-success?orderId=${id}`);
  }, [router]);

  // Route guard: Must be authenticated to checkout
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/auth/login?redirect=/checkout');
    }
  }, [isLoading, isAuthenticated, router]);

  const [customDeliveryPhone, setCustomDeliveryPhone] = useState<string | null>(null);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [draftPhone, setDraftPhone] = useState('');
  const [phoneModalError, setPhoneModalError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'jawwalpay' | 'wallet'>('wallet');
  const [orderError, setOrderError] = useState<string | null>(null);
  const { summaryRef, visible: summaryVisible } = useSummaryAction();
  const [billSheetOpen, setBillSheetOpen] = useState(false);
  const [fetchedWalletBalance, setFetchedWalletBalance] = useState<number | null>(null);
  const [jawwalSession, setJawwalSession] = useState<{
    orderGroupId: string | null;
    payment: BackendJawwalPayment;
    providerError?: string;
  } | null>(null);
  const [jawwalOtp, setJawwalOtp] = useState('');
  const [jawwalMobile, setJawwalMobile] = useState<string | null>(null);
  const [jawwalBusy, setJawwalBusy] = useState(false);
  const [jawwalError, setJawwalError] = useState<string | null>(null);
  const jawwalPollInFlightRef = useRef(false);
  const jawwalRecoveryStartedRef = useRef(false);

  useEffect(() => {
    if (!jawwalSession) return;
    const st = jawwalSession.payment.status;
    if (!shouldAutoPollJawwalPayment(st)) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async () => {
      if (cancelled || jawwalPollInFlightRef.current) {
        timer = setTimeout(tick, 3000);
        return;
      }
      jawwalPollInFlightRef.current = true;
      try {
        const res = await orderService.getJawwalPayment(jawwalSession.payment._id);
        if (cancelled) return;
        if (res.success && res.data?.payment) {
          const updated = res.data.payment;
          if (updated.status === 'paid') {
            clearJawwalPendingCheckout();
            queryClient.invalidateQueries({ queryKey: CUSTOMER_ORDERS_KEYS.activeCount });
            await refreshCart();
            setJawwalSession(null);
            if (updated.orderGroupId) {
              finishCheckout(updated.orderGroupId);
            } else {
              setJawwalError('تم تأكيد الدفع، ويتحقق النظام من نتيجة إنشاء الطلب');
              setJawwalSession({ ...jawwalSession, payment: updated });
            }
            return;
          }
          setJawwalSession((prev) => (prev ? { ...prev, payment: updated, orderGroupId: updated.orderGroupId || prev.orderGroupId } : null));
          if (updated.status === 'failed') {
            setJawwalError(
              updated.failureCode === 'settlement_unfulfillable'
                ? (updated.failureMessage || 'تعذر إتمام الطلب بعد الدفع، وتمت إعادة المبلغ إلى محفظتك في سديم.')
                : (updated.failureMessage || 'تعذر إتمام الدفع عبر جوال باي')
            );
          }
          if (updated.status === 'cancelled') setJawwalError('تم إلغاء عملية الدفع');
          if (updated.status === 'failed' || updated.status === 'cancelled') clearJawwalPendingCheckout();
        } else if (res.statusCode !== 429) {
          setJawwalError(res.message || 'تعذر التحقق من حالة الدفع الآن');
        }
      } finally {
        jawwalPollInFlightRef.current = false;
        if (!cancelled && shouldAutoPollJawwalPayment(jawwalSession.payment.status)) {
          timer = setTimeout(tick, 3000);
        }
      }
    };
    timer = setTimeout(tick, 3000);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [jawwalSession, queryClient, refreshCart, finishCheckout]);

  const isRestaurantOrder = useMemo(
    () => items.some((it) => it.product.vendor?.storeType === 'restaurant'),
    [items]
  );
  const restaurantVendor = isRestaurantOrder ? items[0]?.product.vendor || null : null;
  const restaurantId = restaurantVendor && items.every(({ product }) =>
    product.vendor?.storeType === 'restaurant' && product.vendor.id === restaurantVendor.id)
    ? restaurantVendor.id : null;
  const [selection, setSelection] = useState<ScheduleSelection | null>(null);
  const [now, setNow] = useState(Date.now);
  if (selection && selection.restaurantId !== restaurantId) setSelection(null);
  const timing = checkoutTiming(restaurantVendor, restaurantId ? selection : null, now);
  const scheduledAt = timing.payload.scheduledAt;
  useEffect(() => {
    if (!scheduledAt) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, Date.parse(scheduledAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [scheduledAt]);

  const activeDeliveryPhone =
    customDeliveryPhone !== null
      ? customDeliveryPhone
      : activeSelectedAddress?.phone || user?.phone || '';
  const normalizedDeliveryPhone = normalizePhoneDigits(activeDeliveryPhone);
  const isDeliveryPhoneValid = DELIVERY_PHONE_REGEX.test(normalizedDeliveryPhone);

  const walletBalance = fetchedWalletBalance ?? user?.walletBalance ?? 0;

  // Fetch live wallet balance on mount
  useEffect(() => {
    let active = true;
    walletService
      .getWallet()
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          const spendable =
            (res.data.withdrawableBalance || 0) + (res.data.storeCreditBalance || 0) ||
            res.data.balance ||
            0;
          setFetchedWalletBalance(spendable);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [countdown, setCountdown] = useState<number>(3);
  const [timerId, setTimerId] = useState<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!isAuthenticated || isLoading || jawwalRecoveryStartedRef.current) return;
    jawwalRecoveryStartedRef.current = true;
    const pending = loadJawwalPendingCheckout();
    if (!pending || pending.payload.ownerId !== user?.id) return;

    const recover = async () => {
      const { ownerId, cartRevision, customerNote, customerNotesByStore } = pending.payload;
      setNoteDraft({ ownerId, cartRevision, customerNote, customerNotesByStore });
      if (pending.paymentId) {
        const res = await orderService.getJawwalPayment(pending.paymentId);
        if (res.success && res.data?.payment) {
          const payment = res.data.payment;
          if (payment.status === 'paid') {
            clearJawwalPendingCheckout();
            if (payment.orderGroupId) {
              await refreshCart();
              finishCheckout(payment.orderGroupId);
            } else {
              setJawwalSession({ orderGroupId: null, payment });
            }
          } else if (payment.status === 'failed' || payment.status === 'cancelled') {
            clearJawwalPendingCheckout();
            setJawwalError(
              payment.failureCode === 'settlement_unfulfillable'
                ? (payment.failureMessage || 'تعذر إتمام الطلب بعد الدفع، وتمت إعادة المبلغ إلى محفظتك في سديم.')
                : (payment.failureMessage || (payment.status === 'cancelled' ? 'تم إلغاء عملية الدفع' : 'تعذر إتمام الدفع عبر جوال باي'))
            );
            setJawwalSession({ orderGroupId: payment.orderGroupId, payment });
          } else {
            saveJawwalPendingCheckout({ ...pending, paymentId: payment._id });
            setJawwalSession({ orderGroupId: payment.orderGroupId, payment });
          }
        } else if (res.statusCode && res.statusCode >= 400 && res.statusCode < 500 && res.statusCode !== 408 && res.statusCode !== 429) {
          clearJawwalPendingCheckout();
        }
        return;
      }

      const res = await orderService.placeOrder(pending.payload, pending.idempotencyKey);
      if (!res.success || !res.data) {
        if (res.statusCode && res.statusCode >= 400 && res.statusCode < 500 && res.statusCode !== 408 && res.statusCode !== 429) {
          clearJawwalPendingCheckout();
        }
        return;
      }
      const payment = res.data.order.jawwalPayment;
      if (!payment) return;
      saveJawwalPendingCheckout({ ...pending, paymentId: payment._id });
      if (payment.status === 'paid') {
        clearJawwalPendingCheckout();
        if (payment.orderGroupId) {
          await refreshCart();
          finishCheckout(payment.orderGroupId);
        } else {
          setJawwalSession({ orderGroupId: null, payment });
        }
      } else if (payment.status === 'failed' || payment.status === 'cancelled') {
        clearJawwalPendingCheckout();
        setJawwalSession({ orderGroupId: payment.orderGroupId, payment });
      } else {
        setJawwalSession({ orderGroupId: payment.orderGroupId, payment });
      }
    };
    void recover();
  }, [isAuthenticated, isLoading, refreshCart, finishCheckout, user?.id]);

  const [draftCode, setDraftCode] = useState('');
  const [requestedCode, setRequestedCode] = useState('');
  const needsQuote = Boolean(requestedCode || scheduledAt);
  const confirmationQuote = useQuery({
    queryKey: ['checkout-confirmation', user?.id, revision, checkoutQuote, requestedCode, scheduledAt],
    enabled: !!(needsQuote && checkoutQuote && !jawwalSession && isAuthenticated && !isSubmitting),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const result = await orderService.calculateOrderTotal({
        ...checkoutQuote!.payload,
        ...(scheduledAt ? timing.payload : {}),
        ...(requestedCode ? { couponCode: requestedCode } : {}),
      });
      if (!result.success || !result.data || (requestedCode && result.data.totals.couponCode !== requestedCode)) {
        throw new Error(result.message || 'تعذر تأكيد تفاصيل الطلب.');
      }
      return result.data.totals;
    },
  });
  const totals = needsQuote
    ? (checkoutQuote && !confirmationQuote.isFetching && !confirmationQuote.error ? confirmationQuote.data : null)
    : checkoutQuote?.totals;
  const dynamicDeliveryFee = totals?.deliveryFee ?? null;
  const hasCalculatedFee = Boolean(activeSelectedAddress && totals && !confirmationQuote.isFetching);
  const gatewayFee = 0;
  const grandTotal = totals?.totalAmount;
  const totalLabel = grandTotal == null ? '—' : grandTotal.toLocaleString('en-US') + ' ₪';
  const discount = totals?.couponDiscountAmount ?? 0;
  const isWalletSufficient = grandTotal != null && Math.round(walletBalance * 100) >= Math.round(grandTotal * 100);
  const shortfallAmount = Math.max(0, (grandTotal ?? 0) - walletBalance);
  const canConfirmOrder = Boolean(
    activeSelectedAddress &&
      !timing.error &&
      hasCalculatedFee &&
      !isCalculatingFee &&
      !feeCalcError &&
      canCheckout &&
      !isSubmitting &&
      (paymentMethod !== 'wallet' || isWalletSufficient)
  );

  useEffect(() => {
    return () => {
      if (timerId) clearInterval(timerId);
    };
  }, [timerId]);

  const executeOrderPlacement = async () => {
    setOrderError(null);
    if (timing.error || (scheduledAt && Date.parse(scheduledAt) <= Date.now())) {
      setNow(Date.now());
      setOrderError(timing.error || 'يجب أن يكون موعد الطلب في المستقبل');
      submitLockRef.current = false;
      setIsSubmitting(false);
      return;
    }
    if (!canCheckout || revision === null || !user || !activeSelectedAddress || dynamicDeliveryFee === null || !totals) {
      setOrderError(
        !activeSelectedAddress
          ? 'لازم تحدد عنوان التوصيل أولاً لحساب أجرة التوصيل'
          : dynamicDeliveryFee === null
          ? 'يرجى الانتظار حتى يتم احتساب أجرة التوصيل من الخادم'
          : 'راجع السلة والعنوان قبل تأكيد الطلب'
      );
      submitLockRef.current = false;
      setIsSubmitting(false);
      return;
    }

    const rawDetails = activeSelectedAddress.details.trim();
    const detailedAddress =
      rawDetails.length >= 5
        ? rawDetails
        : [activeSelectedAddress.city, rawDetails].filter(Boolean).join(' - ');

    if (detailedAddress.trim().length < 5) {
      setOrderError('يرجى كتابة العنوان التفصيلي للتوصيل (5 أحرف على الأقل)');
      submitLockRef.current = false;
      setIsSubmitting(false);
      return;
    }

    if (!DELIVERY_PHONE_REGEX.test(normalizedDeliveryPhone)) {
      setOrderError('يرجى التأكد من كتابة رقم هاتف صحيح للتوصيل (8 أرقام على الأقل)');
      submitLockRef.current = false;
      setIsSubmitting(false);
      return;
    }

    if (!items || items.length === 0) {
      setOrderError('سلة الشراء فارغة. يرجى إضافة منتجات للمتابعة.');
      submitLockRef.current = false;
      setIsSubmitting(false);
      return;
    }

    const prices = new Map<string, number>();
    const aggregated = new Map<string, number>();
    for (const it of items) {
      const vId = it.selectedVariantId || it.product.variantId;
      if (!vId) {
        setOrderError(
          `الصنف "${it.product.title}" يفتقر لتحديد المتغير (المقاس/اللون). يرجى حذفه وإعادة اختياره من المتجر.`
        );
        submitLockRef.current = false;
        setIsSubmitting(false);
        return;
      }
      if (!/^[0-9a-fA-F]{24}$/.test(vId)) {
        setOrderError(
          `الصنف "${it.product.title}" يحتوي على معرف غير صالح. يرجى حذفه وإعادة اختياره.`
        );
        submitLockRef.current = false;
        setIsSubmitting(false);
        return;
      }
      prices.set(vId, it.product.price);
      aggregated.set(vId, (aggregated.get(vId) || 0) + it.quantity);
    }

    const payloadItems = Array.from(aggregated.entries()).map(([variantId, quantity]) => ({
      variantId,
      expectedUnitPrice: prices.get(variantId),
      quantity,
    }));

    const resolvedAddress = resolveRegionAndCity(
      activeSelectedAddress.governorateId,
      activeSelectedAddress.cityId || activeSelectedAddress.city
    );
    const coords = activeSelectedAddress.coordinates;
    const hasValidCoords =
      coords &&
      typeof coords.lat === 'number' &&
      Number.isFinite(coords.lat) &&
      typeof coords.lng === 'number' &&
      Number.isFinite(coords.lng);

    if (isRestaurantOrder && !hasValidCoords) {
      setOrderError('توصيل المطاعم يتطلب تحديد إحداثيات موقعك على الخريطة');
      submitLockRef.current = false;
      setIsSubmitting(false);
      return;
    }

    const trimmedRecipientName = activeSelectedAddress.recipientName?.trim();
    const notes = stores.map(([id]) => [id, noteFor(id).trim()] as const).filter(([, note]) => note);
    const orderPayload = {
      ...(stores.length === 1 && notes.length
        ? { customerNote: notes[0][1] }
        : notes.length ? { customerNotesByStore: Object.fromEntries(notes) } : {}),
      ...timing.payload,
      ownerId: user.id,
      cartRevision: revision,
      expectedSubtotal: totals.subtotal,
      ...(totals.couponCode ? { couponCode: totals.couponCode, expectedTotalAmount: totals.totalAmount } : {}),
      items: payloadItems,
      deliveryAddress: {
        region: resolvedAddress.regionId,
        city: resolvedAddress.cityId,
        detailedAddress: detailedAddress.slice(0, 500),
        ...(hasValidCoords ? { coordinates: { lat: coords.lat, lng: coords.lng } } : {}),
        ...(typeof activeSelectedAddress.isDefault === 'boolean'
          ? { isDefault: activeSelectedAddress.isDefault }
          : {}),
      },
      deliveryPhone: normalizedDeliveryPhone,
      ...(trimmedRecipientName && trimmedRecipientName.length >= 2
        ? { deliveryRecipientName: trimmedRecipientName.slice(0, 120) }
        : {}),
      ...(paymentMethod === 'jawwalpay'
        ? { jawwalMobile: normalizePhoneDigits(jawwalMobile ?? normalizedDeliveryPhone) }
        : {}),
      paymentMethod,
    };
    const payloadSignature = JSON.stringify(orderPayload);
    if (orderIdempRef.current?.signature !== payloadSignature) {
      orderIdempRef.current = { signature: payloadSignature, key: generateIdempotencyKey() };
    }
    if (paymentMethod === 'jawwalpay') {
      saveJawwalPendingCheckout({
        payload: orderPayload,
        idempotencyKey: orderIdempRef.current.key,
        paymentId: null,
      });
    }

    const submitStartedAt = Date.now();
    const res = await orderService.placeOrder(orderPayload, orderIdempRef.current.key);
    if (!res.success && res.statusCode === 409 && requestedCode) {
      retryFeeCalculation();
      void confirmationQuote.refetch();
    }

    if (!res.success || !res.data) {
      if (paymentMethod === 'jawwalpay') {
        const isUncertainNetworkOutcome =
          !res.statusCode ||
          res.statusCode === 408 ||
          res.statusCode === 500 ||
          res.statusCode === 504;
        if (res.statusCode === 429) {
          setOrderError('تم تقييد محاولات الدفع مؤقتاً، يرجى الانتظار والمحاولة لاحقاً');
        } else if (isUncertainNetworkOutcome) {
          setOrderError(
            'تعذر التأكد من حالة الدفع بعد انقطاع الاتصال. لن يتم بدء محاولة جديدة؛ يمكنك المحاولة مجدداً باستخدام الطلب نفسه.'
          );
        } else {
          clearJawwalPendingCheckout();
          orderIdempRef.current = null;
          setOrderError(res.message || 'تعذر بدء الدفع عبر جوال باي، يرجى المراجعة والمحاولة مجدداً');
          await refreshCart();
        }
        submitLockRef.current = false;
        setIsSubmitting(false);
        return;
      }
      // On slow internet / abort timeout (408) or transient network failure (500), the backend may have completed the transaction.
      // Check recent customer orders first before showing an error or flipping the UI to an empty cart.
      if (res.statusCode === 408 || res.statusCode === 500) {
        try {
          const checkRes = await orderService.getCustomerOrders({ limit: 5 });
          const matchedRecent = checkRes.success && checkRes.data?.orders?.find((ord) => {
            const createdMs = new Date(ord.createdAt).getTime();
            return Number.isFinite(createdMs) && createdMs >= submitStartedAt - 15000;
          });
          if (matchedRecent) {
            const gid = matchedRecent.orderGroupId || matchedRecent._id;
            orderIdempRef.current = null;
            queryClient.invalidateQueries({ queryKey: ['user', 'wallet'] });
            queryClient.invalidateQueries({ queryKey: CUSTOMER_ORDERS_KEYS.activeCount });
            await refreshCart();
            submitLockRef.current = false;
            finishCheckout(gid);
            return;
          }
        } catch {
          // Fall through to helpful retry message keeping idempotency key intact
        }
        setOrderError(
          'الاتصال بالإنترنت بطيء ولم تصل استجابة التأكيد بعد. لا تقلق: لن يتم الخصم مرتين — يمكنك إعادة المحاولة أو مراجعة «طلباتي».'
        );
        submitLockRef.current = false;
        setIsSubmitting(false);
        return;
      }

      setOrderError(res.message || 'تعذر تأكيد الطلب، يرجى التحقق من الرصيد أو المحاولة مجدداً');
      submitLockRef.current = false;
      setIsSubmitting(false);
      await refreshCart();
      return;
    }
    const jawwalIdempotencyKey = paymentMethod === 'jawwalpay'
      ? orderIdempRef.current.key
      : null;
    orderIdempRef.current = null;

    const createdGroup = res.data.order.createdOrderGroup;
    const createdOrders = res.data.order.createdOrders;
    const realOrderId =
      createdGroup?._id || createdOrders?.[0]?.orderGroupId || createdOrders?.[0]?._id;

    try {
      const wRes = await walletService.getWallet();
      if (wRes.success && wRes.data) {
        const spendable =
          (wRes.data.withdrawableBalance || 0) + (wRes.data.storeCreditBalance || 0) ||
          wRes.data.balance ||
          0;
        setFetchedWalletBalance(spendable);
        if (user) {
          updateUser({ walletBalance: spendable });
        }
      }
    } catch {
      // ignore wallet refresh failure
    }

    const jawwalPayment = res.data.order.jawwalPayment;
    if (paymentMethod === 'jawwalpay') {
      if (jawwalPayment) {
        if (jawwalIdempotencyKey) {
          saveJawwalPendingCheckout({
            payload: orderPayload,
            idempotencyKey: jawwalIdempotencyKey,
            paymentId: jawwalPayment._id,
          });
        }
      }
      if (jawwalPayment && jawwalPayment.status === 'paid') {
        clearJawwalPendingCheckout();
        queryClient.invalidateQueries({ queryKey: ['user', 'wallet'] });
        queryClient.invalidateQueries({ queryKey: CUSTOMER_ORDERS_KEYS.activeCount });
        await refreshCart();
        submitLockRef.current = false;
        finishCheckout(jawwalPayment.orderGroupId || realOrderId);
        return;
      }
      setIsSubmitting(false);
      setJawwalOtp('');
      setJawwalError(res.data.order.providerError || null);
      setJawwalSession(
        jawwalPayment
          ? {
              orderGroupId: jawwalPayment.orderGroupId || realOrderId || null,
              payment: jawwalPayment,
              providerError: res.data.order.providerError,
            }
          : null
      );
      submitLockRef.current = false;
      return;
    }

    queryClient.invalidateQueries({ queryKey: ['user', 'wallet'] });
    queryClient.invalidateQueries({ queryKey: CUSTOMER_ORDERS_KEYS.activeCount });
    await refreshCart();
    submitLockRef.current = false;

    finishCheckout(realOrderId);
  };

  const handleStartOrder = () => {
    if (submitLockRef.current || isSubmitting || timing.error) return;
    setOrderError(null);
    if (!activeSelectedAddress) {
      setOrderError('لازم تحدد عنوان التوصيل أولاً لحساب أجرة التوصيل');
      return;
    }
    if (isCalculatingFee || dynamicDeliveryFee === null) {
      setOrderError(
        feeCalcError || 'يرجى الانتظار حتى يتم حساب أجرة التوصيل من الخادم'
      );
      return;
    }
    if (activeSelectedAddress.details.trim().length < 5) {
      setOrderError('يرجى استكمال تفاصيل عنوان التوصيل (5 أحرف على الأقل)');
      return;
    }
    if (!isDeliveryPhoneValid) {
      setOrderError('يرجى إدخال رقم جوال صحيح للتوصيل (8 أرقام على الأقل)');
      return;
    }
    const effectiveJawwalMobile = normalizePhoneDigits(jawwalMobile ?? normalizedDeliveryPhone);
    if (paymentMethod === 'jawwalpay' && !isValidJawwalMobile(effectiveJawwalMobile)) {
      setOrderError('الدفع عبر جوال باي يتطلب إدخال رقم جوال فلسطيني صالح (059 أو 056)');
      return;
    }
    if (!canCheckout) {
      setOrderError('راجع السلة قبل تأكيد الطلب');
      return;
    }
    if (totals && Math.round(totals.subtotal * 100) !== Math.round(subtotal * 100)) {
      setOrderError('تغيرت أسعار السلة. راجع الأسعار والإجمالي الجديد ثم أكّد الطلب مجدداً.');
      void refreshCart();
      retryFeeCalculation();
      return;
    }
    if (items.some(item => item.priceChanged) &&
        !window.confirm(`تغيرت أسعار في السلة. هل تؤكد الطلب بالإجمالي الجديد ${totals?.totalAmount} ₪؟`)) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setCountdown(3);

    let remaining = 3;
    const interval = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        setTimerId(null);
        void executeOrderPlacement();
      }
    }, 1000);

    setTimerId(interval as unknown as NodeJS.Timeout);
  };

  const handleCancelUndo = () => {
    if (timerId) {
      clearInterval(timerId);
      setTimerId(null);
    }
    submitLockRef.current = false;
    setIsSubmitting(false);
    setCountdown(3);
  };

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-[var(--brand-bg)]">
        <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-4 py-24 text-center">
          <div className="w-10 h-10 rounded-full border-2 border-[var(--brand-primary)] border-t-transparent animate-spin mx-auto mb-4" />
          <p className="text-[13px] text-[var(--brand-muted)] font-bold">
            جارٍ التحقق من الحساب ونقلك لمتابعة إتمام الطلب...
          </p>
        </main>
      </div>
    );
  }

  if (jawwalSession) {
    return (
      <div className="min-h-screen bg-[var(--brand-bg)]">
        <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-8 sm:py-12">
          <div className="relative overflow-hidden max-w-lg mx-auto rounded-[26px] border border-[#EEEEF4] bg-white shadow-[0_14px_40px_rgba(23,25,49,0.08)] text-right">
            {/* V6 Fintech Header Band */}
            <div className="px-5 sm:px-6 py-5 [background:linear-gradient(121deg,#23166C_0%,#4F36DC_60%,#302087_100%)] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/payment/jawwal-pay.png"
                  alt="Jawwal Pay"
                  width={42}
                  height={42}
                  className="w-[42px] h-[42px] rounded-[12px] bg-white p-1 object-contain shadow-xs shrink-0"
                />
                <div>
                  <h1 className="font-alexandria text-base sm:text-lg font-extrabold text-white m-0">
                    تأكيد الدفع عبر جوال باي
                  </h1>
                  <p className="text-[11.5px] text-[#E1DBFF] m-0 mt-0.5">
                    الطلب محجوز وبانتظار إدخال رمز التحقق لإتمام الدفع
                  </p>
                </div>
              </div>
              <div className="px-3.5 py-1.5 rounded-full bg-white/15 border border-white/20 text-sm sm:text-base font-extrabold tabular-nums text-[#FFDF86] shrink-0">
                <bdi>{jawwalSession.payment.amount.toLocaleString('en-US')} ₪</bdi>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
            <div className="p-3.5 rounded-[16px] bg-[#FAFAFD] border border-[#EEEEF4] text-xs text-[#63687C] flex items-center justify-between flex-wrap gap-2">
              {jawwalSession.payment.checkoutPayload?.couponCode && <p className="w-full font-bold text-brand-trust">
                كود الخصم <bdi>{jawwalSession.payment.checkoutPayload.couponCode}</bdi>
              </p>}
              <div>
                تم إرسال رمز التحقق إلى:{' '}
                <bdi className="font-extrabold text-[#151731]" dir="ltr">
                  {jawwalSession.payment.mobile}
                </bdi>
              </div>
              {typeof jawwalSession.payment.remainingOtpAttempts === 'number' && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EFEDFF] text-[#4936D7] font-bold tabular-nums">
                  المحاولات المتبقية: {jawwalSession.payment.remainingOtpAttempts}
                </span>
              )}
            </div>

          <OrderTimingBadge timing={jawwalSession.payment.checkoutPayload} />
          {jawwalError && (
            <div
              role="alert"
              className="p-3 rounded-[10px] bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-[var(--brand-rose)] text-xs font-bold"
            >
              {jawwalError}
            </div>
          )}

          {jawwalSession.payment.status === 'failed' || jawwalSession.payment.status === 'cancelled' ? (
            <Button
              variant="glow"
              size="lg"
              className="w-full"
              onClick={() => {
                clearJawwalPendingCheckout();
                setJawwalSession(null);
                setJawwalOtp('');
                setJawwalError(null);
              }}
            >
              العودة وإعادة المحاولة
            </Button>
          ) : jawwalSession.payment.status === 'paid_pending_order' || jawwalSession.payment.status === 'pending' ? (
            <div className="p-4 rounded-[10px] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] flex items-center gap-3">
              <div className="w-5 h-5 rounded-full border-2 border-[var(--brand-primary)] border-t-transparent animate-spin shrink-0" />
              <div className="text-xs font-bold text-[var(--brand-dark)]">
                {jawwalSession.payment.status === 'paid_pending_order'
                  ? 'تم تأكيد الدفع، وجاري إنشاء الطلب وتأكيده نهائياً'
                  : 'جاري التحقق من عملية الدفع مع بوابة جوال باي...'}
              </div>
            </div>
          ) : jawwalSession.payment.status === 'unknown' ? (
            <div className="p-4 rounded-[10px] bg-[var(--brand-surface-alt)] border border-[var(--brand-border)] space-y-3">
              <div className="text-xs font-bold text-[var(--brand-dark)]">
                حالة الدفع غير مؤكدة حتى الآن. لا تعاد محاولة دفع أخرى ولا يُعلن الفشل تلقائياً.
              </div>
              <Button
                variant="glow"
                size="lg"
                className="w-full"
                disabled={jawwalBusy}
                onClick={async () => {
                  setJawwalBusy(true);
                  setJawwalError(null);
                  const res = await orderService.getJawwalPayment(jawwalSession.payment._id);
                  setJawwalBusy(false);
                  if (res.success && res.data?.payment) {
                    const updated = res.data.payment;
                    setJawwalSession({ ...jawwalSession, payment: updated, orderGroupId: updated.orderGroupId || jawwalSession.orderGroupId });
                    if (updated.status === 'paid' && updated.orderGroupId) {
                      clearJawwalPendingCheckout();
                      queryClient.invalidateQueries({ queryKey: CUSTOMER_ORDERS_KEYS.activeCount });
                      await refreshCart();
                      setJawwalSession(null);
                      finishCheckout(updated.orderGroupId);
                    }
                  } else if (res.statusCode === 429) {
                    setJawwalError('تم تقييد الاستعلام مؤقتاً، يرجى الانتظار قبل المحاولة مرة أخرى');
                  } else {
                    setJawwalError(res.message || 'تعذر التحقق من حالة الدفع الآن');
                  }
                }}
              >
                تحديث حالة الدفع الآن
              </Button>
            </div>
          ) : jawwalSession.payment.status === 'otp_sent'
            || jawwalSession.payment.status === 'otp_rejected' ? (
            <div className="space-y-3">
              <label
                htmlFor="jawwal-otp-inline-input"
                className="block text-xs font-bold text-[var(--brand-dark)]"
              >
                أدخل رمز التحقق (OTP) المرسل إلى جوالك
              </label>
              <input
                id="jawwal-otp-inline-input"
                type="text"
                inputMode="numeric"
                dir="ltr"
                autoFocus
                maxLength={10}
                value={jawwalOtp}
                onChange={(e) => setJawwalOtp(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="••••••"
                className="w-full h-14 px-4 rounded-[16px] border-2 border-[#D8D4F9] bg-[#FAFAFD] text-center text-2xl font-extrabold tracking-[0.35em] text-[#151731] focus:outline-none focus:border-[#4936D7] focus:bg-white transition-colors"
              />
              <Button
                variant="glow"
                size="lg"
                className="w-full"
                disabled={jawwalBusy || jawwalOtp.length < 4}
                onClick={async () => {
                  setJawwalBusy(true);
                  setJawwalError(null);
                  const res = await orderService.confirmJawwalPayment(
                    jawwalSession.payment._id,
                    jawwalOtp
                  );
                  setJawwalBusy(false);
                  if (res.success && res.data?.payment) {
                    const updated = res.data.payment;
                    if (updated.status === 'paid') {
                      if (!updated.orderGroupId) {
                        setJawwalSession({ ...jawwalSession, payment: updated });
                        setJawwalError('تم تأكيد الدفع وجاري التحقق من اكتمال إنشاء الطلب');
                        return;
                      }
                      clearJawwalPendingCheckout();
                      queryClient.invalidateQueries({
                        queryKey: CUSTOMER_ORDERS_KEYS.activeCount,
                      });
                      await refreshCart();
                      setJawwalSession(null);
                      finishCheckout(updated.orderGroupId || jawwalSession.orderGroupId || '');
                      return;
                    }
                    setJawwalSession({ ...jawwalSession, payment: updated });
                    if (updated.status === 'otp_rejected') {
                      const remaining = typeof updated.remainingOtpAttempts === 'number'
                        ? ` (المحاولات المتبقية: ${updated.remainingOtpAttempts})`
                        : '';
                      setJawwalError(`رمز التحقق (OTP) غير صحيح أو تعذر الخصم لعدم كفاية الرصيد${remaining}`);
                    } else if (updated.status === 'paid_pending_order') {
                      setJawwalError(null);
                    } else if (updated.status === 'failed' || updated.status === 'cancelled') {
                      clearJawwalPendingCheckout();
                      setJawwalError(
                        updated.failureCode === 'settlement_unfulfillable'
                          ? (updated.failureMessage || 'تعذر إتمام الطلب بعد الدفع، وتمت إعادة المبلغ إلى محفظتك في سديم.')
                          : updated.status === 'cancelled' && updated.remainingOtpAttempts === 0
                            ? 'تم إلغاء العملية لتجاوز الحد الأقصى لمحاولات رمز التحقق (OTP).'
                            : (updated.failureMessage || updated.providerMessage || 'تعذر إتمام الدفع عبر جوال باي')
                      );
                    }
                  } else if (res.statusCode === 408) {
                    const refreshed = await orderService.getJawwalPayment(jawwalSession.payment._id);
                    if (refreshed.success && refreshed.data?.payment) {
                      const updated = refreshed.data.payment;
                      setJawwalSession({ ...jawwalSession, payment: updated, orderGroupId: updated.orderGroupId || jawwalSession.orderGroupId });
                      if (updated.status === 'paid' && updated.orderGroupId) {
                        clearJawwalPendingCheckout();
                        queryClient.invalidateQueries({ queryKey: CUSTOMER_ORDERS_KEYS.activeCount });
                        await refreshCart();
                        setJawwalSession(null);
                        finishCheckout(updated.orderGroupId);
                        return;
                      }
                      setJawwalError('انتهت مهلة التأكيد. تم التحقق من حالة الدفع دون بدء محاولة جديدة.');
                    } else {
                      setJawwalError('انتهت مهلة التأكيد ولم تصل نتيجة مزامنة موثوقة. يمكنك تحديث الحالة دون إعادة إرسال OTP.');
                    }
                  } else if (res.statusCode === 429) {
                    setJawwalError('تم تقييد المحاولات مؤقتاً، يرجى الانتظار قبل إعادة إدخال OTP');
                  } else {
                    setJawwalError(res.message || 'تعذر تأكيد الدفع');
                  }
                }}
              >
                {jawwalBusy ? 'جارٍ التأكيد...' : 'تأكيد الدفع وإتمام الطلب'}
              </Button>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--brand-border)]">
            <button
              type="button"
              disabled={jawwalBusy}
              onClick={async () => {
                setJawwalBusy(true);
                setJawwalError(null);
                const res = await orderService.getJawwalPayment(jawwalSession.payment._id);
                setJawwalBusy(false);
                if (res.success && res.data?.payment) {
                  const updated = res.data.payment;
                  if (updated.status === 'paid') {
                    if (!updated.orderGroupId) {
                      setJawwalSession({ ...jawwalSession, payment: updated });
                      setJawwalError('تم تأكيد الدفع وجاري التحقق من اكتمال إنشاء الطلب');
                      return;
                    }
                    queryClient.invalidateQueries({
                      queryKey: CUSTOMER_ORDERS_KEYS.activeCount,
                    });
                    await refreshCart();
                    setJawwalSession(null);
                    clearJawwalPendingCheckout();
                    finishCheckout(updated.orderGroupId);
                    return;
                  }
                  setJawwalSession({ ...jawwalSession, payment: updated });
                } else {
                  setJawwalError(res.message || 'تعذر تحديث الحالة');
                }
              }}
              className="text-xs font-bold text-[var(--brand-primary-hover)] bg-transparent border-0 cursor-pointer hover:underline"
            >
              تحديث حالة الدفع
            </button>

            {canCancelJawwalPayment(jawwalSession.payment.status) ? (
              <button
                type="button"
                disabled={jawwalBusy}
                onClick={async () => {
                  if (!window.confirm('هل تريد إلغاء عملية الدفع؟ لن يتم إنشاء الطلب قبل تأكيد الدفع.')) return;
                  setJawwalBusy(true);
                  setJawwalError(null);
                  const res = await orderService.cancelJawwalPayment(jawwalSession.payment._id);
                  setJawwalBusy(false);
                  if (res.success && res.data?.payment) {
                    const updated = res.data.payment;
                    if (updated.status === 'paid' && updated.orderGroupId) {
                      clearJawwalPendingCheckout();
                      queryClient.invalidateQueries({ queryKey: CUSTOMER_ORDERS_KEYS.activeCount });
                      await refreshCart();
                      setJawwalSession(null);
                      finishCheckout(updated.orderGroupId);
                      return;
                    }
                    setJawwalSession({ ...jawwalSession, payment: updated, orderGroupId: updated.orderGroupId || jawwalSession.orderGroupId });
                    if (updated.status === 'cancelled') setJawwalError('تم تأكيد إلغاء عملية الدفع');
                    if (updated.status === 'unknown') setJawwalError('لم تكتمل حالة الإلغاء بعد؛ يتم التحقق من البوابة');
                  } else if (res.statusCode === 409) {
                    const refreshed = await orderService.getJawwalPayment(jawwalSession.payment._id);
                    if (refreshed.success && refreshed.data?.payment) {
                      setJawwalSession({ ...jawwalSession, payment: refreshed.data.payment });
                    } else {
                      setJawwalError('لم يعد بالإمكان إلغاء الدفع؛ تم تحديث الحالة أو اكتمال الدفع');
                    }
                  } else if (res.statusCode === 429) {
                    setJawwalError('تم تقييد الإلغاء مؤقتاً، يرجى الانتظار قبل المحاولة');
                  } else {
                    setJawwalError(res.message || 'تعذر تأكيد إلغاء الدفع');
                  }
                }}
                className="text-xs font-bold text-[#EC466D] bg-transparent border-0 cursor-pointer hover:underline"
              >
                إلغاء الدفع والعودة
              </button>
            ) : null}
          </div>
          </div>
        </div>
      </main>
    </div>
    );
  }

  if (status === 'ready' && items.length === 0) {
    return (
      <div className="min-h-screen bg-[var(--brand-bg)]">
        <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-16 text-center">
          <div className="max-w-md mx-auto p-8 rounded-[24px] border border-[var(--brand-border)] bg-white shadow-[0_8px_28px_rgba(13,18,48,0.06)] flex flex-col items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl [background:var(--sd-brand-gradient)] text-white flex items-center justify-center shadow-md">
              <IconShoppingBag size={26} aria-hidden="true" />
            </div>
            <h1 className="font-alexandria text-lg font-extrabold text-[var(--brand-dark)] m-0">
              سلة الشراء فارغة
            </h1>
            <p className="text-[13px] text-[var(--brand-muted)] m-0 leading-[1.6]">
              أضف منتجات إلى سلتك أولاً لتتمكن من إتمام الطلب واختيار عنوان التوصيل.
            </p>
            <Link
              href="/explore"
              className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-extrabold no-underline transition-colors shadow-[var(--shadow-cta)]"
            >
              تصفح المنتجات
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const totalPieces = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen bg-[var(--brand-bg)]">
      {/* Sadeem V6 Clean Checkout Header Band */}
      <header className="bg-white border-b border-[#EEEEF4]">
        <div className="w-[91%] max-w-[var(--container-max)] mx-auto py-4 min-[801px]:py-5 text-right">
          <Breadcrumbs
            items={[
              { label: 'الرئيسية', href: '/' },
              { label: 'السلة', href: '/cart' },
              { label: 'إتمام الطلب' },
            ]}
            className="mb-2.5"
          />
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h1 className="text-[21px] min-[801px]:text-[26px] font-extrabold leading-[1.35] text-[#151731] m-0">
                إتمام الطلب
              </h1>
              <p className="text-[12.5px] sm:text-[13px] text-[#63687C] m-0 mt-1 inline-flex items-center gap-1.5 flex-wrap">
                <IconShieldCheck size={14} className="text-[#147964]" aria-hidden="true" />
                <span>توصيل آمن وحساب شفاف لأجرة التوصيل حسب عنوانك</span>
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[#FAFAFD] border border-[#EEEEF4] px-3.5 py-1.5 text-[11.5px] font-bold text-[#63687C]">
                <span className="text-[#151731]">1. العنوان</span>
                <span aria-hidden="true">←</span>
                <span className="text-[#151731]">2. المراجعة</span>
                <span aria-hidden="true">←</span>
                <span className="text-[#4936D7] font-extrabold">3. الدفع</span>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFEDFF] border border-[#D8D4F9] px-3.5 py-1.5 text-xs font-extrabold text-[#4936D7] tabular-nums">
                <span>{totalPieces} {totalPieces === 1 ? 'قطعة' : 'قطع'}</span>
                <span aria-hidden="true">·</span>
                <bdi>{totalLabel}</bdi>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="w-[91%] max-w-[var(--container-max)] mx-auto py-5 min-[801px]:py-7 pb-28 min-[801px]:pb-12 text-right">

        {/* Main Checkout Grid */}
        {isRestaurantOrder && (
          <div className="mb-4 rounded-[18px] border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] font-bold text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              طلب مطعم مباشر{restaurantVendor?.name ? ` من ${restaurantVendor.name}` : ''} — التوصيل مباشرةً من المطعم إلى موقعك
            </span>
            <span className="text-[11px] font-extrabold text-amber-700">
              يُرجى التأكد من دقة الموقع لحساب رسوم المسافة
            </span>
          </div>
        )}

        {feeCalcError && (
          <div
            role="alert"
            className="mb-4 rounded-[18px] border border-rose-200 bg-rose-50 px-4 py-2.5 text-[12px] font-bold text-rose-800 flex items-center justify-between gap-2 flex-wrap"
          >
            <span>{feeCalcError}</span>
            <button
              type="button"
              onClick={retryFeeCalculation}
              className="px-3.5 py-1.5 rounded-full bg-rose-700 text-white text-[11px] font-bold cursor-pointer border-0"
            >
              إعادة حساب التوصيل
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 min-[801px]:grid-cols-[minmax(0,1fr)_clamp(18.5rem,36%,25.5rem)] items-start gap-5 min-[801px]:gap-6">
          {/* Start Column: Address + Product Review */}
          <div className="space-y-4 min-w-0">
            {restaurantId && <OrderTimingPicker
              restaurantId={restaurantId} selection={selection} timing={timing.payload}
              now={now} disabled={isSubmitting}
              error={timing.error || (!requestedCode && scheduledAt ? confirmationQuote.error?.message : undefined)}
              change={value => { setNow(Date.now()); setSelection(value); setOrderError(null); }}
            />}
            {/* Delivery Address Section */}
            <section
              aria-labelledby="checkout-address-title"
              className="p-5 sm:p-6 rounded-[24px] border border-[#EEEEF4] bg-white shadow-[0_6px_24px_rgba(23,25,49,0.04)]"
            >
              <div className="flex items-center justify-between flex-wrap gap-2 mb-3.5">
                <h2
                  id="checkout-address-title"
                  className="font-alexandria m-0 text-base font-extrabold text-[#151731] inline-flex items-center gap-2"
                >
                  <span className="w-6 h-6 rounded-full bg-[#4936D7] text-white text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                    1
                  </span>
                  <IconMapPin size={17} className="text-[#4936D7]" aria-hidden="true" />
                  <span>عنوان التوصيل</span>
                </h2>
              <div className="flex items-center gap-2">
                {savedAddresses.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openAddressModal('list')}
                  >
                    تغيير
                  </Button>
                )}
                <Button
                  variant={!activeSelectedAddress ? 'soft' : 'ghost'}
                  size="sm"
                  onClick={() => openAddressModal('add')}
                >
                  <IconPlus size={14} aria-hidden="true" />
                  <span>إضافة عنوان</span>
                </Button>
              </div>
            </div>

            {activeSelectedAddress ? (
              <div className="p-3.5 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-bg)] space-y-2.5">
                <div className="flex items-center flex-wrap gap-2">
                  <strong className="text-sm font-extrabold text-[var(--brand-dark)]">
                    {activeSelectedAddress.city}
                  </strong>
                  <Badge variant="neutral" size="sm">
                    {activeSelectedAddress.tag}
                  </Badge>
                </div>
                <p className="m-0 text-[13px] text-[var(--brand-muted)] leading-[1.6]">
                  {activeSelectedAddress.governorateName} — {activeSelectedAddress.details}
                </p>
                <div className="flex items-center justify-between flex-wrap gap-2 pt-1 text-[12px] text-[var(--brand-muted)]">
                  <span>
                    المستلم: <strong className="text-[var(--brand-dark)]">{activeSelectedAddress.recipientName}</strong>
                  </span>
                  {activeSelectedAddress.coordinates && (
                    <a
                      href={getGoogleMapsUrl(
                        activeSelectedAddress.coordinates.lat,
                        activeSelectedAddress.coordinates.lng
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-[var(--brand-primary-hover)] hover:underline"
                    >
                      عرض على الخريطة
                    </a>
                  )}
                </div>

                {/* Delivery Phone (Read-only display; opens edit modal on click) */}
                <div className="pt-2.5 border-t border-[var(--brand-border)] flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs">
                    <span className="text-[var(--brand-muted)] font-bold block">رقم جوال التوصيل</span>
                    <strong className="text-[13px] font-extrabold text-[var(--brand-dark)] font-mono" dir="ltr">
                      {activeDeliveryPhone || 'غير محدد'}
                    </strong>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDraftPhone(activeDeliveryPhone);
                      setPhoneModalError(null);
                      setPhoneModalOpen(true);
                    }}
                  >
                    تعديل رقم الجوال
                  </Button>
                </div>
                {!isDeliveryPhoneValid && (
                  <p className="m-0 text-[11px] font-bold text-[var(--brand-rose)]">
                    رقم الجوال الحالي غير صالح — اضغط «تعديل رقم الجوال» لتحديثه (8 أرقام على الأقل).
                  </p>
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl border border-dashed border-[var(--brand-border)] bg-[var(--brand-bg)] text-[13px] text-[var(--brand-muted)]">
                أضف عنوان التوصيل لتتمكن من تأكيد الطلب والدفع.
              </div>
            )}
          </section>

          {/* 2. Product Review */}
          <details
            open
            className="p-5 sm:p-6 rounded-[24px] border border-[#EEEEF4] bg-white shadow-[0_6px_24px_rgba(23,25,49,0.04)] group"
          >
            <summary className="list-none cursor-pointer flex items-center justify-between gap-2 text-base font-extrabold font-alexandria text-[#151731] min-h-[36px]">
              <span className="inline-flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#4936D7] text-white text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                  2
                </span>
                <IconShoppingBag size={17} className="text-[#4936D7]" aria-hidden="true" />
                <span>مراجعة المنتجات</span>
                <span className="text-xs font-almarai font-bold text-[#63687C]">
                  ({totalPieces} {totalPieces === 1 ? 'قطعة' : 'قطع'})
                </span>
              </span>
              <IconChevronDown
                size={18}
                className="text-[var(--brand-muted)] transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>

            <ul className="m-0 mt-3 pt-3 border-t border-[var(--brand-border)] p-0 list-none divide-y divide-[var(--brand-border)]">
              {items.map((item, idx) => {
                const options = cartOptions(item);
                return (
                  <li
                    key={`${item.product.id}-${item.selectedVariantId || ''}-${item.selectedSize || ''}-${item.selectedColor || ''}-${idx}`}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center gap-3"
                  >
                    <div className="w-12 h-12 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)] shrink-0 overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={productImageUrl((item.product.image && item.product.image.trim()) || '/placeholder_product.svg', 'cart')}
                        alt={item.product.title}
                        className="w-full h-full object-contain p-0.5"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] sm:text-sm font-bold text-[var(--brand-dark)] truncate">
                        {item.product.title}
                      </div>
                      <div className="text-[11.5px] text-[var(--brand-muted)] flex flex-wrap gap-x-2">
                        {options.length > 0 && (
                          <span>{formatVariantOptions(options, item.product.vendor?.storeType)}</span>
                        )}
                        <span>
                          الكمية: <bdi>{item.quantity}</bdi>
                        </span>
                      </div>
                    </div>
                    <strong className="text-[13px] sm:text-sm font-extrabold text-[var(--brand-dark)] whitespace-nowrap tabular-nums">
                      <bdi>{(item.product.price * item.quantity).toLocaleString('en-US')} ₪</bdi>
                    </strong>
                  </li>
                );
              })}
            </ul>
          </details>
        </div>

        {/* End Column: Order Summary & Payment */}
        <aside
          aria-label="ملخص الطلب والدفع"
          className="p-5 sm:p-6 rounded-[24px] border border-[#EEEEF4] bg-white shadow-[0_8px_28px_rgba(23,25,49,0.05)] space-y-4 min-[801px]:sticky min-[801px]:top-24"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-base sm:text-lg font-extrabold text-[#151731]">
              ملخص الفاتورة
            </h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#EFEDFF] text-[#4936D7] text-[11px] font-bold">
              {totalPieces} {totalPieces === 1 ? 'قطعة' : 'قطع'}
            </span>
          </div>

          {restaurantId && <OrderTimingBadge timing={timing.payload} />}
          <form className="rounded-2xl border border-brand-border bg-brand-bg p-3 space-y-2 text-sm"
            onSubmit={e => {
              e.preventDefault();
              if (isSubmitting) return;
              setOrderError(null);
              if (requestedCode) {
                setRequestedCode('');
                setDraftCode('');
              } else setRequestedCode(draftCode.trim().toUpperCase());
            }}>
            <label className="font-bold" htmlFor="coupon">كود الخصم</label>
            <div className="flex gap-2">
              <input id="coupon" dir="ltr" maxLength={40} autoComplete="off" placeholder="SADEEM10"
                className="min-w-0 flex-1 rounded-xl border border-brand-border bg-white px-3 py-2 uppercase"
                disabled={isSubmitting || !!requestedCode} value={requestedCode || draftCode}
                onChange={e => setDraftCode(e.target.value)} />
              <button disabled={isSubmitting || (!requestedCode && (!draftCode.trim() || !checkoutQuote))}
                className="rounded-xl bg-brand-primary px-4 text-white font-bold disabled:opacity-50">
                {requestedCode ? 'إزالة' : 'تطبيق'}
              </button>
            </div>
            <div aria-live="polite">
              {requestedCode && (confirmationQuote.isFetching ? 'جارٍ التحقق من الكود…' : confirmationQuote.error
                ? <span className="text-rose-700">{confirmationQuote.error.message}</span>
                : totals?.couponCode && <span className="text-brand-trust">تم تطبيق الكود {totals.couponCode}</span>)}
            </div>
          </form>
          <dl className="m-0 grid gap-2.5 text-[13px] sm:text-sm">
            {discount > 0 && <div className="flex justify-between text-brand-trust font-bold">
              <dt>خصم {totals?.deliveryDiscount ? 'التوصيل' : 'المنتجات'} · {totals?.couponCode}</dt><dd><bdi>−{discount.toFixed(2)} ₪</bdi></dd>
            </div>}
            {!!totals?.deliveryDiscount && <div className="flex justify-between">
              <dt>التوصيل بعد الخصم</dt><dd>{totals.finalDeliveryFee?.toFixed(2)} ₪</dd>
            </div>}
            <div className="flex items-baseline justify-between">
              <dt className="text-[var(--brand-muted)]">مجموع المنتجات</dt>
              <dd className="m-0 font-bold text-[var(--brand-dark)] tabular-nums">
                <bdi>{(totals?.subtotal ?? subtotal).toLocaleString('en-US')} ₪</bdi>
              </dd>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-[var(--brand-muted)]">
                {isRestaurantOrder ? 'أجرة التوصيل (حسب المسافة)' : 'أجرة التوصيل'}
              </dt>
              <dd className="m-0 font-bold text-[var(--brand-dark)] tabular-nums text-left">
                {dynamicDeliveryFee !== null ? (
                  <bdi>{dynamicDeliveryFee.toLocaleString('en-US')} ₪</bdi>
                ) : !activeSelectedAddress ? (
                  <span className="text-xs text-amber-700 font-bold">
                    لازم تحدد عنواناً لحساب التوصيل
                  </span>
                ) : isCalculatingFee ? (
                  <span className="text-xs text-[var(--brand-muted)]">جارٍ الحساب...</span>
                ) : feeCalcError ? (
                  <span className="text-xs text-rose-700 font-bold">تعذر الحساب</span>
                ) : (
                  <span className="text-xs text-[var(--brand-muted)]">بانتظار الحساب...</span>
                )}
              </dd>
            </div>

            {gatewayFee > 0 && (
              <div className="flex items-baseline justify-between text-[var(--brand-primary-hover)]">
                <dt>رسوم بوابة الدفع (3%)</dt>
                <dd className="m-0 font-bold tabular-nums">
                  <bdi>+{gatewayFee} ₪</bdi>
                </dd>
              </div>
            )}

            <div className="flex items-baseline justify-between p-3.5 rounded-[16px] bg-[#F7F6FE] border border-[#E5E1FA] font-extrabold">
              <dt className="text-[#151731] text-sm sm:text-base">
                {dynamicDeliveryFee !== null ? 'الإجمالي المستحق' : 'مجموع المنتجات (قبل التوصيل)'}
              </dt>
              <dd className="m-0 text-xl sm:text-[22px] font-black text-[#4936D7] tabular-nums">
                <bdi>{totalLabel}</bdi>
              </dd>
            </div>
          </dl>

          {/* Payment Options */}
          <section aria-labelledby="checkout-payment-title" className="pt-4 border-t border-[#EEEEF4] space-y-3">
            <h2 id="checkout-payment-title" className="font-alexandria m-0 text-sm sm:text-base font-extrabold text-[#151731] inline-flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-[#4936D7] text-white text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                3
              </span>
              <span>طريقة الدفع</span>
            </h2>

            <div className="grid gap-2">
              {/* Sadeem Wallet */}
              <label
                className={`flex items-center gap-3 min-h-[60px] px-3.5 py-2.5 rounded-2xl border cursor-pointer transition-colors ${
                  paymentMethod === 'wallet'
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                    : 'border-[var(--brand-border)] bg-white hover:border-[var(--brand-primary)]/40'
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  value="wallet"
                  checked={paymentMethod === 'wallet'}
                  onChange={() => setPaymentMethod('wallet')}
                  className="w-4 h-4 accent-[var(--brand-primary-hover)] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <strong className="block text-[13px] sm:text-sm font-extrabold text-[var(--brand-dark)]">
                    محفظة {SITE_BRAND.name}
                  </strong>
                  <small className="block text-xs text-[var(--brand-muted)]">
                    الرصيد المتاح{' '}
                    <bdi className="font-bold text-[var(--brand-dark)] tabular-nums">
                      {walletBalance.toLocaleString('en-US')} ₪
                    </bdi>
                  </small>
                </div>
                <span className="w-[40px] h-[40px] rounded-[10px] bg-white border border-[var(--brand-border)] grid place-items-center text-[var(--brand-primary-hover)] shrink-0">
                  <IconWallet size={20} aria-hidden="true" />
                </span>
              </label>

              {/* Jawwal Pay */}
              <label
                className={`flex items-center gap-3 min-h-[60px] px-3.5 py-2.5 rounded-2xl border cursor-pointer transition-colors ${
                  paymentMethod === 'jawwalpay'
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-tint)]'
                    : 'border-[var(--brand-border)] bg-white hover:border-[var(--brand-primary)]/40'
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  value="jawwalpay"
                  checked={paymentMethod === 'jawwalpay'}
                  onChange={() => setPaymentMethod('jawwalpay')}
                  className="w-4 h-4 accent-[var(--brand-primary)] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <strong className="block text-[13px] sm:text-sm font-extrabold text-[var(--brand-dark)]">
                    جوال باي (Jawwal Pay)
                  </strong>
                  <small className="block text-xs text-[var(--brand-muted)]">
                    الدفع الفوري عبر رمز التحقق OTP على رقمك
                  </small>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/payment/jawwal-pay.png"
                  alt=""
                  width={40}
                  height={40}
                  className="w-[40px] h-[40px] rounded-[8px] bg-white p-1 object-contain border border-[var(--brand-border)] shrink-0"
                />
              </label>
            </div>

            {/* Jawwal Pay Mobile Input */}
            {paymentMethod === 'jawwalpay' && (
              <div className="p-3.5 rounded-2xl bg-[var(--brand-bg)] border border-[var(--brand-border)] space-y-2">
                <label
                  htmlFor="jawwal-mobile-input"
                  className="block text-xs font-bold text-[var(--brand-dark)]"
                >
                  رقم جوال محفظة جوال باي (لإرسال رمز التحقق OTP)
                </label>
                <input
                  id="jawwal-mobile-input"
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  value={jawwalMobile ?? normalizedDeliveryPhone}
                  onChange={(e) => setJawwalMobile(e.target.value)}
                  placeholder="059xxxxxxx"
                  className="w-full h-10 px-3 rounded-[8px] border border-[var(--brand-border)] bg-white text-sm font-bold text-[var(--brand-dark)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
                <p className="m-0 text-[11px] text-[var(--brand-muted)]">
                  بعد الضغط على تأكيد الدفع، سيصلك رمز تحقق OTP وتظهر خانة إدخاله هنا في نفس الصفحة.
                </p>
              </div>
            )}

            {/* Wallet Shortfall Helper */}
            {paymentMethod === 'wallet' && grandTotal != null && !isWalletSufficient && (
              <div className="p-3 rounded-[10px] bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] space-y-1.5 text-xs">
                <p className="m-0 text-[var(--brand-rose)] font-bold">
                  رصيد محفظة {SITE_BRAND.name} أقل من الإجمالي بـ{' '}
                  <bdi>{shortfallAmount.toLocaleString('en-US')} ₪</bdi>.
                </p>
                <Link
                  href="/account/wallet"
                  className="inline-flex items-center gap-1 min-h-[36px] font-bold text-[var(--brand-primary-hover)] hover:underline"
                >
                  <span>شحن المحفظة</span>
                  <IconChevronLeft size={14} aria-hidden="true" />
                </Link>
              </div>
            )}
          </section>

          {stores.map(([id, name]) => {
            const note = noteFor(id);
            return (
              <div key={id} dir="rtl" className="space-y-2 border-t border-[#EEEEF4] pt-4">
                <label htmlFor={`order-note-${id}`} className="block text-sm font-extrabold text-[#151731]">
                  ملاحظات على الطلب (اختياري)
                  {stores.length > 1 && <span className="block text-xs text-brand-primary">{name}</span>}
                </label>
                <textarea
                  id={`order-note-${id}`}
                  rows={3}
                  maxLength={500}
                  disabled={isSubmitting}
                  value={note}
                  onChange={event => {
                    if (!user || revision === null) return;
                    setNoteDraft({
                      ownerId: user.id,
                      cartRevision: revision,
                      customerNotesByStore: { ...draft?.customerNotesByStore, [id]: event.target.value },
                    });
                  }}
                  placeholder="مثال: بدون بصل، أو يرجى تغليف الوجبات بشكل منفصل..."
                  className="block w-full resize-y rounded-xl border border-brand-border bg-white p-3 text-sm leading-6 text-brand-dark placeholder:text-brand-muted focus:border-brand-primary focus:outline-brand-primary"
                />
                <span dir="ltr" className="block text-left text-xs tabular-nums text-brand-muted">{note.length}/500</span>
              </div>
            );
          })}

          {orderError && (
            <div
              role="alert"
              className="p-3 rounded-[10px] bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-[var(--brand-rose)] text-xs font-bold flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-1.5">
                <IconAlertTriangle size={15} className="shrink-0" aria-hidden="true" />
                <span>{orderError}</span>
              </span>
              <button
                type="button"
                onClick={() => setOrderError(null)}
                aria-label="إغلاق التنبيه"
                className="bg-transparent border-0 text-[var(--brand-rose)] cursor-pointer p-1"
              >
                <IconX size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          {cartError && (
            <p role="alert" className="m-0 text-xs font-bold text-[var(--brand-rose)] text-center">
              {cartError}
            </p>
          )}

          <button type="button" className="min-[801px]:hidden text-sm font-bold text-brand-primary"
            onClick={() => setBillSheetOpen(true)}>
            تفاصيل الفاتورة
          </button>
          <Button
            ref={summaryRef}
            variant="glow"
            size="lg"
            onClick={handleStartOrder}
            disabled={!canConfirmOrder}
            className="w-full rounded-full"
          >
            <span>
              {!activeSelectedAddress
                ? 'حدّد عنوان التوصيل أولاً'
                : isCalculatingFee
                ? 'جارٍ حساب التوصيل...'
                : dynamicDeliveryFee === null
                ? 'بانتظار حساب التوصيل...'
                : `تأكيد الدفع (${totalLabel})`}
            </span>
          </Button>

          <p className="m-0 text-[12px] text-[var(--brand-muted)] leading-relaxed inline-flex items-center gap-1.5">
            <IconTruck size={14} className="shrink-0 text-[var(--brand-trust)]" aria-hidden="true" />
            <span>توصيل مباشر وآمن إلى عنوانك المحدد.</span>
          </p>
        </aside>
      </div>

      {/* 3-SECOND UNDO COUNTDOWN TOAST */}
      {isSubmitting && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed bottom-24 min-[801px]:bottom-6 left-1/2 -translate-x-1/2 z-[var(--z-toast)] w-[min(92vw,460px)] bg-[#171931] text-white px-4 py-3.5 rounded-[22px] border border-white/15 shadow-[0_18px_44px_rgba(17,17,45,0.36)] flex items-center justify-between gap-3.5"
        >
          <div className="flex items-center gap-3 min-w-0">
            {countdown > 0 ? (
              <span className="w-10 h-10 rounded-full bg-[#4936D7] border-2 border-[#FFCB52] text-white text-base font-black grid place-items-center shrink-0 tabular-nums">
                {countdown}
              </span>
            ) : (
              <span className="w-10 h-10 rounded-full bg-white/10 grid place-items-center shrink-0">
                <span className="w-5 h-5 rounded-full border-2 border-[#FFCB52] border-t-transparent animate-spin" />
              </span>
            )}
            <div className="min-w-0">
              <div className="font-extrabold text-[13px] sm:text-sm truncate">
                {countdown > 0
                  ? `جارٍ تثبيت طلبك خلال ${countdown} ثوانٍ...`
                  : 'جارٍ سداد الفاتورة واعتماد الشحنة...'}
              </div>
              <div className="text-[11px] text-[#D8D4F9]">
                {countdown > 0 ? 'لديك 3 ثوانٍ للإلغاء إذا ضغطت بالخطأ' : 'يرجى الانتظار لحظات'}
              </div>
            </div>
          </div>
          {countdown > 0 && (
            <button
              type="button"
              onClick={handleCancelUndo}
              className="min-h-[40px] px-4 py-1.5 rounded-full bg-[#FFCB52] hover:bg-[#FFD878] text-[#171931] text-xs font-extrabold cursor-pointer border-0 inline-flex items-center gap-1.5 shrink-0 shadow-xs transition-colors"
            >
              <span>تراجع / إلغاء</span>
              <IconX size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* MOBILE STICKY ACTION BAR (Checkout page hides BottomNav per AppShell) */}
      {!summaryVisible && !billSheetOpen && (
      <aside
        aria-label="شريط تأكيد الطلب للجوال"
        className="min-[801px]:hidden fixed bottom-2 inset-x-3 z-40 rounded-[20px] bg-white/95 backdrop-blur-md border border-[var(--brand-border)] px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] shadow-[0_10px_30px_rgba(13,18,48,0.14)] flex items-center justify-between gap-3"
      >
        <button
          type="button"
          onClick={() => setBillSheetOpen(true)}
          className="bg-transparent border-0 p-0 text-right cursor-pointer"
        >
          <span className="text-[11px] text-[var(--brand-muted)] block font-bold">الإجمالي المستحق</span>
          <span className="text-base font-extrabold text-[var(--brand-dark)] inline-flex items-center gap-1.5 tabular-nums">
            <bdi>{totalLabel}</bdi>
            <span className="text-[11px] font-bold text-[var(--brand-primary-hover)] bg-[var(--brand-primary-soft)] px-2 py-0.5 rounded-[6px] inline-flex items-center gap-0.5">
              <span>التفاصيل</span>
              <IconChevronDown size={11} className="rotate-180" aria-hidden="true" />
            </span>
          </span>
        </button>

        <Button
          variant="glow"
          size="md"
          onClick={handleStartOrder}
          disabled={!canConfirmOrder}
          className="min-w-[140px] rounded-full"
        >
          {!activeSelectedAddress
            ? 'حدّد العنوان أولاً'
            : isCalculatingFee
            ? 'جارٍ الحساب...'
            : 'تأكيد الطلب'}
        </Button>
      </aside>
      )}

      {/* EDIT DELIVERY PHONE MODAL */}
      <BottomSheet
        isOpen={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        title="تعديل رقم جوال التوصيل"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const normalized = normalizePhoneDigits(draftPhone);
            if (!DELIVERY_PHONE_REGEX.test(normalized)) {
              setPhoneModalError('يرجى إدخال رقم جوال صحيح (8 أرقام على الأقل، مثال: 0599123456)');
              return;
            }
            setCustomDeliveryPhone(normalized);
            setPhoneModalOpen(false);
            setOrderError(null);
          }}
          className="space-y-4 text-right"
        >
          <div>
            <label
              htmlFor="modal-delivery-phone"
              className="block text-xs font-bold text-[var(--brand-dark)] mb-1.5"
            >
              رقم الجوال للتواصل عند التسليم
            </label>
            <input
              id="modal-delivery-phone"
              type="tel"
              dir="ltr"
              autoFocus
              value={draftPhone}
              onChange={(e) => {
                setDraftPhone(e.target.value);
                setPhoneModalError(null);
              }}
              placeholder="059xxxxxxx أو 056xxxxxxx"
              className="w-full min-h-[44px] px-3.5 text-sm rounded-[var(--radius-field)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-dark)] text-right font-mono tabular-nums focus:outline-none focus:border-[var(--brand-primary)]"
            />
            {phoneModalError && (
              <p role="alert" className="mt-1.5 mb-0 text-xs font-bold text-[var(--brand-rose)]">
                {phoneModalError}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="md" className="flex-1">
              حفظ الرقم
            </Button>
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => setPhoneModalOpen(false)}
            >
              إلغاء
            </Button>
          </div>
        </form>
      </BottomSheet>

      {/* MOBILE BILL SHEET */}
      <BottomSheet
        isOpen={billSheetOpen}
        onClose={() => setBillSheetOpen(false)}
        title="ملخص الفاتورة"
      >
        <div className="flex flex-col gap-3 text-right text-[13px] sm:text-sm">
          {restaurantId && <OrderTimingBadge timing={timing.payload} />}
          <div className="flex justify-between text-[var(--brand-dark)]">
            <span>مجموع المنتجات ({totalPieces}):</span>
            <strong className="tabular-nums">
              <bdi>{(totals?.subtotal ?? subtotal).toLocaleString('en-US')} ₪</bdi>
            </strong>
          </div>
          <div className="flex justify-between text-[var(--brand-dark)]">
            <span>أجرة التوصيل:</span>
            <strong className="tabular-nums">
              {dynamicDeliveryFee !== null ? (
                <bdi>{dynamicDeliveryFee.toLocaleString('en-US')} ₪</bdi>
              ) : !activeSelectedAddress ? (
                <span className="text-xs text-amber-700">لازم تحدد عنواناً لحساب التوصيل</span>
              ) : isCalculatingFee ? (
                <span className="text-xs text-[var(--brand-muted)]">جارٍ الحساب...</span>
              ) : (
                <span className="text-xs text-rose-700">تعذر الحساب</span>
              )}
            </strong>
          </div>
          {discount > 0 && <div className="flex justify-between text-brand-trust font-bold">
            <span>خصم {totals?.deliveryDiscount ? 'التوصيل' : 'المنتجات'} · {totals?.couponCode}</span><bdi>−{discount.toFixed(2)} ₪</bdi>
          </div>}
          {!!totals?.deliveryDiscount && <div className="flex justify-between">
            <span>التوصيل بعد الخصم</span><bdi>{totals.finalDeliveryFee?.toFixed(2)} ₪</bdi>
          </div>}
          {gatewayFee > 0 && (
            <div className="flex justify-between text-[var(--brand-primary-hover)] font-bold">
              <span>رسوم البوابة (3%):</span>
              <span className="tabular-nums">
                <bdi>+{gatewayFee} ₪</bdi>
              </span>
            </div>
          )}

          <div className="border-t border-[var(--brand-border)] pt-3 flex justify-between items-center">
            <span className="text-sm font-extrabold text-[var(--brand-dark)]">
              {dynamicDeliveryFee !== null ? 'الإجمالي المستحق' : 'مجموع المنتجات (قبل التوصيل)'}
            </span>
            <strong className="text-xl font-extrabold text-[var(--brand-dark)] tabular-nums">
              <bdi>{totalLabel}</bdi>
            </strong>
          </div>

          <Button
            variant="glow"
            size="lg"
            className="w-full mt-1 rounded-full"
            onClick={() => {
              setBillSheetOpen(false);
              handleStartOrder();
            }}
            disabled={!canConfirmOrder}
          >
            {!activeSelectedAddress
              ? 'حدّد عنوان التوصيل أولاً'
              : dynamicDeliveryFee === null
              ? 'بانتظار حساب التوصيل...'
              : 'تأكيد وحجز الطلب الآن'}
          </Button>
        </div>
      </BottomSheet>
      </main>
    </div>
  );
}
