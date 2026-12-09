'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { cartOptions } from '@/features/cart/cart.types';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { HybridAddressPicker, type AddressFormData } from '@/features/checkout/components/HybridAddressPicker';
import { orderService } from '@/features/orders/services/order.service';
import { generateIdempotencyKey } from '@/shared/lib/coreApi';
import { walletService } from '@/features/wallet/services/wallet.service';
import {
  getGoogleMapsUrl,
  normalizePhoneDigits,
  resolveRegionAndCity,
} from '@/shared/lib/geolocation';
import {
  IconAlertTriangle,
  IconCheck,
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

interface SavedAddress {
  id: string;
  tag: string;
  recipientName: string;
  phone: string;
  governorateId: string;
  governorateName: string;
  cityId: string;
  city: string;
  details: string;
  coordinates?: { lat: number; lng: number };
  isGpsVerified?: boolean;
  isDefault?: boolean;
}

const DELIVERY_PHONE_REGEX = /^\+?[0-9\s()-]{8,20}$/;

export default function CheckoutPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const orderIdempRef = useRef<{ signature: string; key: string } | null>(null);
  const { items, subtotal, deliveryFee, revision, canCheckout, status, error: cartError, refreshCart } = useCart();
  const { user, isAuthenticated, isLoading, updateUser } = useAuth();

  // Route guard: Must be authenticated to checkout
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/auth/login?redirect=/checkout');
    }
  }, [isLoading, isAuthenticated, router]);

  // Derive user addresses cleanly without synchronous setState in useEffect
  const userAddresses = useMemo<SavedAddress[]>(() => {
    if (!user) return [];
    if (user.addresses && user.addresses.length > 0) {
      return user.addresses.map((a, idx) => {
        const resolved = resolveRegionAndCity(a.region || a.governorate, a.city);
        const rawCoords = (a as { coordinates?: { lat?: number; lng?: number } }).coordinates;
        const hasValidCoords =
          rawCoords &&
          typeof rawCoords.lat === 'number' &&
          Number.isFinite(rawCoords.lat) &&
          typeof rawCoords.lng === 'number' &&
          Number.isFinite(rawCoords.lng);

        return {
          id: a._id || `user-addr-${idx}`,
          tag: a.label || 'المنزل',
          recipientName: user.name,
          phone: a.phone || user.phone || '',
          governorateId: resolved.regionId,
          governorateName: resolved.regionName,
          cityId: resolved.cityId,
          city: resolved.cityName,
          details: a.detailedAddress || '',
          coordinates: hasValidCoords
            ? { lat: rawCoords.lat as number, lng: rawCoords.lng as number }
            : resolved.defaultCenter,
          isDefault: a.isDefault,
        };
      });
    }
    if (user.address) {
      const resolved = resolveRegionAndCity('central', user.city);
      return [
        {
          id: 'user-addr-profile',
          tag: 'عنوان الملف الشخصي',
          recipientName: user.name,
          phone: user.phone || '',
          governorateId: resolved.regionId,
          governorateName: resolved.regionName,
          cityId: resolved.cityId,
          city: resolved.cityName,
          details: user.address,
          coordinates: resolved.defaultCenter,
          isDefault: true,
        },
      ];
    }
    return [];
  }, [user]);

  const [addedAddresses, setAddedAddresses] = useState<SavedAddress[]>([]);
  const [manualAddressId, setManualAddressId] = useState<string>('');
  const [customDeliveryPhone, setCustomDeliveryPhone] = useState<string | null>(null);
  const [addressDrawerOpen, setAddressDrawerOpen] = useState<boolean>(false);
  const [drawerMode, setDrawerMode] = useState<'list' | 'add'>('list');
  const [pickerData, setPickerData] = useState<AddressFormData | null>(null);
  const [addressFormError, setAddressFormError] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<'jawwal' | 'wallet'>('wallet');
  const [orderError, setOrderError] = useState<string | null>(null);
  const [billSheetOpen, setBillSheetOpen] = useState(false);
  const [fetchedWalletBalance, setFetchedWalletBalance] = useState<number | null>(null);
  const [calculatedDeliveryFee, setCalculatedDeliveryFee] = useState<{
    key: string;
    fee: number;
  } | null>(null);

  const savedAddresses = useMemo(() => {
    const merged: SavedAddress[] = [...addedAddresses];
    const seen = new Set(
      addedAddresses.map(
        (a) => `${a.governorateId}:${a.cityId}:${a.details.trim()}`
      )
    );
    for (const ua of userAddresses) {
      const sig = `${ua.governorateId}:${ua.cityId}:${ua.details.trim()}`;
      if (!seen.has(sig)) {
        seen.add(sig);
        merged.push(ua);
      }
    }
    return merged;
  }, [addedAddresses, userAddresses]);

  const defaultAddressId = useMemo(() => {
    const def = savedAddresses.find((m) => m.isDefault);
    return def ? def.id : savedAddresses[0]?.id || '';
  }, [savedAddresses]);

  const selectedAddressId = manualAddressId || defaultAddressId;
  const activeSelectedAddress =
    savedAddresses.find((a) => a.id === selectedAddressId) || savedAddresses[0] || null;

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

  // Build valid order items payload for total calculation & submission
  const validOrderItems = useMemo(() => {
    const aggregated = new Map<string, number>();
    for (const it of items) {
      const vId = (it.selectedVariantId || it.product.variantId || '').toLowerCase();
      if (/^[0-9a-f]{24}$/.test(vId)) {
        aggregated.set(vId, (aggregated.get(vId) || 0) + it.quantity);
      }
    }
    return Array.from(aggregated.entries()).map(([variantId, quantity]) => ({
      variantId,
      quantity,
    }));
  }, [items]);

  const feeCalculationKey = useMemo(() => {
    if (!activeSelectedAddress || validOrderItems.length === 0) return '';
    return JSON.stringify({
      items: validOrderItems,
      region: activeSelectedAddress.governorateId,
      city: activeSelectedAddress.cityId,
      coordinates: activeSelectedAddress.coordinates,
    });
  }, [activeSelectedAddress, validOrderItems]);

  // Fetch backend-calculated delivery fee whenever items or selected address change
  useEffect(() => {
    if (!isAuthenticated || !activeSelectedAddress || validOrderItems.length === 0 || !feeCalculationKey) {
      return;
    }

    let active = true;
    orderService
      .calculateOrderTotal({
        items: validOrderItems,
        deliveryAddress: {
          region: activeSelectedAddress.governorateId,
          city: activeSelectedAddress.cityId,
          ...(activeSelectedAddress.coordinates
            ? { coordinates: activeSelectedAddress.coordinates }
            : {}),
        },
      })
      .then((res) => {
        if (!active) return;
        if (res.success && res.data?.totals && typeof res.data.totals.deliveryFee === 'number') {
          setCalculatedDeliveryFee({
            key: feeCalculationKey,
            fee: res.data.totals.deliveryFee,
          });
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isAuthenticated, activeSelectedAddress, validOrderItems, feeCalculationKey]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [countdown, setCountdown] = useState<number>(3);
  const [timerId, setTimerId] = useState<NodeJS.Timeout | null>(null);

  const dynamicDeliveryFee =
    calculatedDeliveryFee && calculatedDeliveryFee.key === feeCalculationKey
      ? calculatedDeliveryFee.fee
      : deliveryFee;
  const baseTotal = subtotal + dynamicDeliveryFee;
  const gatewayFee = paymentMethod === 'jawwal' ? Math.round(baseTotal * 0.03) : 0;
  const grandTotal = baseTotal + gatewayFee;
  const isWalletSufficient = walletBalance >= grandTotal;
  const shortfallAmount = Math.max(0, grandTotal - walletBalance);

  useEffect(() => {
    return () => {
      if (timerId) clearInterval(timerId);
    };
  }, [timerId]);

  const handleSaveNewAddress = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAddressFormError(null);
    if (!pickerData || !pickerData.recipientName.trim()) {
      setAddressFormError('يرجى إدخال الاسم الكامل للمستلم');
      return;
    }

    const cleanPhone = normalizePhoneDigits(pickerData.phone || '');
    if (!DELIVERY_PHONE_REGEX.test(cleanPhone)) {
      setAddressFormError('يرجى إدخال رقم جوال صحيح للتوصيل (8 أرقام على الأقل)');
      return;
    }

    const cleanDetails = pickerData.detailedAddress.trim();
    if (cleanDetails.length < 5) {
      setAddressFormError('يرجى كتابة العنوان بالتفصيل (5 أحرف على الأقل)');
      return;
    }

    const resolved = resolveRegionAndCity(pickerData.governorateId, pickerData.cityId);

    const newAddr: SavedAddress = {
      id: `addr-${Date.now()}`,
      tag: pickerData.tag || 'المنزل',
      recipientName: pickerData.recipientName.trim(),
      phone: cleanPhone,
      governorateId: resolved.regionId,
      governorateName: resolved.regionName,
      cityId: resolved.cityId,
      city: resolved.cityName,
      details: cleanDetails,
      coordinates: pickerData.coordinates ?? resolved.defaultCenter,
      isGpsVerified: pickerData.isGpsVerified,
      isDefault: false,
    };

    setAddedAddresses((prev) => [newAddr, ...prev]);
    setManualAddressId(newAddr.id);
    setCustomDeliveryPhone(cleanPhone);
    setAddressDrawerOpen(false);
    setDrawerMode('list');
    setOrderError(null);
  };

  const executeOrderPlacement = async () => {
    setOrderError(null);
    if (!canCheckout || revision === null || !user || !activeSelectedAddress) {
      setOrderError('راجع السلة والعنوان قبل تأكيد الطلب');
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
      setIsSubmitting(false);
      return;
    }

    if (!DELIVERY_PHONE_REGEX.test(normalizedDeliveryPhone)) {
      setOrderError('يرجى التأكد من كتابة رقم هاتف صحيح للتوصيل (8 أرقام على الأقل)');
      setIsSubmitting(false);
      return;
    }

    if (!items || items.length === 0) {
      setOrderError('سلة الشراء فارغة. يرجى إضافة منتجات للمتابعة.');
      setIsSubmitting(false);
      return;
    }

    const aggregated = new Map<string, number>();
    for (const it of items) {
      const vId = it.selectedVariantId || it.product.variantId;
      if (!vId) {
        setOrderError(
          `الصنف "${it.product.title}" يفتقر لتحديد المتغير (المقاس/اللون). يرجى حذفه وإعادة اختياره من المتجر.`
        );
        setIsSubmitting(false);
        return;
      }
      if (!/^[0-9a-fA-F]{24}$/.test(vId)) {
        setOrderError(
          `الصنف "${it.product.title}" يحتوي على معرف غير صالح. يرجى حذفه وإعادة اختياره.`
        );
        setIsSubmitting(false);
        return;
      }
      aggregated.set(vId, (aggregated.get(vId) || 0) + it.quantity);
    }

    const payloadItems = Array.from(aggregated.entries()).map(([variantId, quantity]) => ({
      variantId,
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

    const orderPayload = {
      ownerId: user.id,
      cartRevision: revision,
      expectedSubtotal: subtotal,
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
      paymentMethod: 'wallet' as const,
    };
    const payloadSignature = JSON.stringify(orderPayload);
    if (orderIdempRef.current?.signature !== payloadSignature) {
      orderIdempRef.current = { signature: payloadSignature, key: generateIdempotencyKey() };
    }

    const res = await orderService.placeOrder(orderPayload, orderIdempRef.current.key);

    if (!res.success || !res.data) {
      setOrderError(res.message || 'تعذر تأكيد الطلب، يرجى التحقق من الرصيد أو المحاولة مجدداً');
      setIsSubmitting(false);
      await refreshCart();
      return;
    }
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

    queryClient.invalidateQueries({ queryKey: ['user', 'wallet'] });
    await refreshCart();
    router.push(`/order-success?orderId=${realOrderId}`);
  };

  const handleStartOrder = () => {
    setOrderError(null);
    if (!activeSelectedAddress) {
      setOrderError('يرجى إضافة عنوان التوصيل أولاً');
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
    if (!canCheckout) {
      setOrderError('راجع السلة قبل تأكيد الطلب');
      return;
    }
    setIsSubmitting(true);
    setCountdown(3);

    let remaining = 3;
    const interval = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        setTimerId(null);
        executeOrderPlacement();
      }
    }, 1000);

    setTimerId(interval as unknown as NodeJS.Timeout);
  };

  const handleCancelUndo = () => {
    if (timerId) {
      clearInterval(timerId);
      setTimerId(null);
    }
    setIsSubmitting(false);
    setCountdown(3);
  };

  if (isLoading || !isAuthenticated) {
    return (
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-4 py-24 text-center">
        <div className="w-10 h-10 rounded-full border-2 border-[var(--brand-primary)] border-t-transparent animate-spin mx-auto mb-4" />
        <p className="text-[13px] text-[var(--brand-muted)] font-bold">
          جارٍ التحقق من الحساب ونقلك لمتابعة إتمام الطلب...
        </p>
      </main>
    );
  }

  if (status === 'ready' && items.length === 0) {
    return (
      <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-16 text-center">
        <div className="max-w-md mx-auto p-8 rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)] flex flex-col items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
            <IconShoppingBag size={24} aria-hidden="true" />
          </div>
          <h1 className="font-alexandria text-lg font-bold text-[var(--brand-dark)] m-0">
            سلة الشراء فارغة
          </h1>
          <p className="text-[13px] text-[var(--brand-muted)] m-0 leading-[1.6]">
            أضف منتجات إلى سلتك أولاً لتتمكن من إتمام الطلب واختيار عنوان التوصيل.
          </p>
          <Link
            href="/explore"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-[13px] font-bold no-underline transition-colors"
          >
            تصفح المنتجات
          </Link>
        </div>
      </main>
    );
  }

  const totalPieces = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <main className="w-full min-w-0 max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 min-[801px]:py-7 pb-28 min-[801px]:pb-12 text-right w-full">
      <Breadcrumbs
        items={[
          { label: 'الرئيسية', href: '/' },
          { label: 'السلة', href: '/cart' },
          { label: 'إتمام الطلب' },
        ]}
        className="mb-3"
      />
      {/* Page Heading */}
      <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-2 mb-5">
        <div>
          <h1 className="font-alexandria text-[22px] min-[801px]:text-[26px] font-bold leading-[1.35] text-[var(--brand-dark)] m-0">
            إتمام الطلب
          </h1>
          <p className="text-[13px] text-[var(--brand-muted)] m-0 mt-1 inline-flex items-center gap-1.5 flex-wrap">
            <span>التوصيل إلى مناطق {SITE_BRAND.defaultRegionLabel}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 text-[var(--brand-trust-deep)] font-bold">
              <IconShieldCheck size={14} aria-hidden="true" />
              <span>معاينة عند الاستلام</span>
            </span>
          </p>
        </div>
      </div>

      {/* Main Checkout Grid */}
      <div className="grid grid-cols-1 min-[801px]:grid-cols-[minmax(0,1fr)_clamp(18.5rem,36%,25.5rem)] items-start gap-5 min-[801px]:gap-6">
        {/* Start Column: Address + Product Review */}
        <div className="space-y-4 min-w-0">
          {/* 1. Delivery Address Section */}
          <section
            aria-labelledby="checkout-address-title"
            className="p-4 sm:p-5 rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)]"
          >
            <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
              <h2
                id="checkout-address-title"
                className="font-alexandria m-0 text-base font-bold text-[var(--brand-dark)] inline-flex items-center gap-2"
              >
                <IconMapPin size={18} className="text-[var(--brand-primary)]" aria-hidden="true" />
                <span>عنوان التوصيل</span>
              </h2>
              <div className="flex items-center gap-2">
                {savedAddresses.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setAddressFormError(null);
                      setDrawerMode('list');
                      setAddressDrawerOpen(true);
                    }}
                  >
                    تغيير
                  </Button>
                )}
                <Button
                  variant={!activeSelectedAddress ? 'soft' : 'ghost'}
                  size="sm"
                  onClick={() => {
                    setAddressFormError(null);
                    setDrawerMode('add');
                    setAddressDrawerOpen(true);
                  }}
                >
                  <IconPlus size={14} aria-hidden="true" />
                  <span>إضافة عنوان</span>
                </Button>
              </div>
            </div>

            {activeSelectedAddress ? (
              <div className="p-3.5 rounded-[12px] border border-[var(--brand-border)] bg-[var(--brand-surface-alt)] space-y-2.5">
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

                {/* Delivery Phone (Editable inline so user can verify/update before confirming) */}
                <div className="pt-2 border-t border-[var(--brand-border)] flex flex-col sm:flex-row sm:items-center gap-2">
                  <label
                    htmlFor="checkout-delivery-phone"
                    className="text-xs font-bold text-[var(--brand-dark)] shrink-0"
                  >
                    رقم جوال التوصيل <span className="text-[var(--brand-primary)]">*</span>
                  </label>
                  <div className="flex-1 min-w-0">
                    <input
                      id="checkout-delivery-phone"
                      type="tel"
                      dir="ltr"
                      value={activeDeliveryPhone}
                      onChange={(e) => setCustomDeliveryPhone(e.target.value)}
                      placeholder="059xxxxxxx أو 056xxxxxxx"
                      className={`w-full min-h-[40px] px-3 text-xs sm:text-sm rounded-[var(--radius-field)] border bg-[var(--brand-surface)] text-[var(--brand-dark)] text-right tabular-nums focus:outline-none transition-colors ${
                        activeDeliveryPhone && !isDeliveryPhoneValid
                          ? 'border-[var(--brand-rose)] focus:border-[var(--brand-rose)]'
                          : 'border-[var(--brand-border)] focus:border-[var(--brand-primary)]'
                      }`}
                    />
                  </div>
                </div>
                {!isDeliveryPhoneValid && (
                  <p className="m-0 text-[11px] font-bold text-[var(--brand-rose)]">
                    أدخل رقم جوال صحيح (8 أرقام على الأقل، مثال: 0599123456)
                  </p>
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-[12px] border border-dashed border-[var(--brand-border)] bg-[var(--brand-surface-alt)] text-[13px] text-[var(--brand-muted)]">
                أضف عنوان التوصيل لتتمكن من تأكيد الطلب والدفع.
              </div>
            )}
          </section>

          {/* 2. Product Review */}
          <details
            open
            className="p-4 sm:p-5 rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)] group"
          >
            <summary className="list-none cursor-pointer flex items-center justify-between gap-2 text-base font-bold font-alexandria text-[var(--brand-dark)] min-h-[36px]">
              <span className="inline-flex items-center gap-2">
                <IconShoppingBag size={17} className="text-[var(--brand-primary)]" aria-hidden="true" />
                <span>مراجعة المنتجات</span>
                <span className="text-xs font-almarai font-bold text-[var(--brand-muted)]">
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
                    <div className="w-12 h-12 rounded-[10px] border border-[var(--brand-border)] bg-[var(--brand-surface-alt)] shrink-0 overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={(item.product.image && item.product.image.trim()) || '/placeholder_product.svg'}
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
                          <span>{options.map(([k, v]) => `${k}: ${v}`).join(' · ')}</span>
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
          className="p-4 sm:p-6 rounded-[var(--radius-card)] border border-[var(--brand-border)] bg-[var(--brand-surface)] shadow-[var(--shadow-subtle)] space-y-4 min-[801px]:sticky min-[801px]:top-24"
        >
          <h2 className="font-alexandria m-0 text-base sm:text-lg font-bold text-[var(--brand-dark)]">
            ملخص الفاتورة
          </h2>

          <dl className="m-0 grid gap-2.5 text-[13px] sm:text-sm">
            <div className="flex items-baseline justify-between">
              <dt className="text-[var(--brand-muted)]">مجموع المنتجات</dt>
              <dd className="m-0 font-bold text-[var(--brand-dark)] tabular-nums">
                <bdi>{subtotal.toLocaleString('en-US')} ₪</bdi>
              </dd>
            </div>

            <div className="flex items-baseline justify-between">
              <dt className="text-[var(--brand-muted)]">أجرة التوصيل</dt>
              <dd className="m-0 font-bold text-[var(--brand-dark)] tabular-nums">
                <bdi>{dynamicDeliveryFee.toLocaleString('en-US')} ₪</bdi>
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

            <div className="flex items-baseline justify-between pt-3 border-t border-[var(--brand-border)] font-extrabold">
              <dt className="text-[var(--brand-dark)] text-sm sm:text-base">الإجمالي المستحق</dt>
              <dd className="m-0 text-xl sm:text-[22px] font-extrabold text-[var(--brand-dark)] tabular-nums">
                <bdi>{grandTotal.toLocaleString('en-US')} ₪</bdi>
              </dd>
            </div>
          </dl>

          {/* Payment Options */}
          <section aria-labelledby="checkout-payment-title" className="pt-3 border-t border-[var(--brand-border)] space-y-2.5">
            <h2 id="checkout-payment-title" className="font-alexandria m-0 text-sm sm:text-base font-bold text-[var(--brand-dark)]">
              طريقة الدفع
            </h2>

            <div className="grid gap-2">
              {/* Sadeem Wallet */}
              <label
                className={`flex items-center gap-3 min-h-[60px] px-3 py-2.5 rounded-[10px] border cursor-pointer transition-colors ${
                  paymentMethod === 'wallet'
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                    : 'border-[var(--brand-border)] bg-[var(--brand-surface)] hover:border-[var(--brand-primary)]/40'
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

              {/* Jawwal Pay (Coming soon) */}
              <div
                aria-disabled="true"
                className="flex items-center gap-3 min-h-[60px] px-3 py-2.5 rounded-[10px] border border-[var(--brand-border)] bg-[var(--brand-surface-alt)] opacity-75"
              >
                <input
                  type="radio"
                  name="payment"
                  value="jawwal"
                  disabled
                  checked={paymentMethod === 'jawwal'}
                  className="w-4 h-4 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong className="text-[13px] sm:text-sm font-extrabold text-[var(--brand-dark)]">
                      جوال باي
                    </strong>
                    <Badge variant="neutral" size="sm">
                      قريباً
                    </Badge>
                  </div>
                  <small className="block text-xs text-[var(--brand-muted)]">الدفع عبر البوابة</small>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/payment/jawwal-pay.png"
                  alt=""
                  width={40}
                  height={40}
                  className="w-[40px] h-[40px] rounded-[8px] bg-white p-1 object-contain border border-[var(--brand-border)] shrink-0"
                />
              </div>
            </div>

            {/* Wallet Shortfall Helper */}
            {paymentMethod === 'wallet' && !isWalletSufficient && (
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

          {/* Desktop Primary Confirm Button */}
          <Button
            variant="glow"
            size="lg"
            onClick={handleStartOrder}
            disabled={
              !activeSelectedAddress ||
              !canCheckout ||
              isSubmitting ||
              (paymentMethod === 'wallet' && !isWalletSufficient)
            }
            className="hidden min-[801px]:flex w-full"
          >
            <span>تأكيد الدفع ({grandTotal.toLocaleString('en-US')} ₪)</span>
          </Button>

          <p className="m-0 text-[12px] text-[var(--brand-muted)] leading-relaxed inline-flex items-center gap-1.5">
            <IconTruck size={14} className="shrink-0 text-[var(--brand-trust)]" aria-hidden="true" />
            <span>حق المعاينة والفحص عند الباب مكفول قبل إتمام الاستلام.</span>
          </p>
        </aside>
      </div>

      {/* 3-SECOND UNDO COUNTDOWN TOAST */}
      {isSubmitting && (
        <div
          role="status"
          className="fixed bottom-20 min-[801px]:bottom-6 left-1/2 -translate-x-1/2 z-[var(--z-toast)] bg-[var(--brand-dark)] text-white px-5 py-3 rounded-full text-xs sm:text-sm font-bold shadow-2xl flex items-center gap-4 max-w-[calc(100vw-2rem)]"
        >
          <div>
            <div className="font-extrabold">
              {countdown > 0
                ? `جارٍ تثبيت طلبك... (${countdown})`
                : 'جارٍ سداد الفاتورة واعتماد الشحنة...'}
            </div>
            <div className="text-[11px] text-white/80">
              {countdown > 0 ? 'لديك 3 ثوانٍ للتراجع إن ضغطت بالخطأ' : 'يرجى الانتظار لحظات'}
            </div>
          </div>
          {countdown > 0 ? (
            <button
              type="button"
              onClick={handleCancelUndo}
              className="min-h-[36px] px-3.5 py-1 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold cursor-pointer border-0 inline-flex items-center gap-1 shrink-0"
            >
              <span>تراجع</span>
              <IconX size={13} aria-hidden="true" />
            </button>
          ) : (
            <div className="w-5 h-5 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
          )}
        </div>
      )}

      {/* MOBILE STICKY ACTION BAR (Checkout page hides BottomNav per AppShell) */}
      <aside
        aria-label="شريط تأكيد الطلب للجوال"
        className="min-[801px]:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[var(--brand-border)] px-3.5 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] shadow-[0_-6px_18px_rgba(23,23,42,0.08)] flex items-center justify-between gap-3"
      >
        <button
          type="button"
          onClick={() => setBillSheetOpen(true)}
          className="bg-transparent border-0 p-0 text-right cursor-pointer"
        >
          <span className="text-[11px] text-[var(--brand-muted)] block font-bold">الإجمالي المستحق</span>
          <span className="text-base font-extrabold text-[var(--brand-dark)] inline-flex items-center gap-1.5 tabular-nums">
            <bdi>{grandTotal.toLocaleString('en-US')} ₪</bdi>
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
          disabled={
            !activeSelectedAddress ||
            !canCheckout ||
            isSubmitting ||
            (paymentMethod === 'wallet' && !isWalletSufficient)
          }
          className="min-w-[140px]"
        >
          تأكيد الطلب
        </Button>
      </aside>

      {/* ADAPTIVE ADDRESS MANAGEMENT */}
      <BottomSheet
        isOpen={addressDrawerOpen}
        onClose={() => setAddressDrawerOpen(false)}
        title={drawerMode === 'add' ? 'إضافة عنوان توصيل جديد' : 'عناوين التوصيل'}
      >
        {drawerMode === 'list' ? (
          <div className="flex flex-col gap-3.5 text-right">
            <p className="m-0 text-[13px] text-[var(--brand-muted)] leading-relaxed">
              اختر عنوان التوصيل لطلبك الحالي:
            </p>

            <div className="space-y-2.5">
              {savedAddresses.map((addr) => {
                const isSelected = selectedAddressId === addr.id;
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setManualAddressId(addr.id);
                      setCustomDeliveryPhone(null);
                      setAddressDrawerOpen(false);
                    }}
                    className={`w-full text-right p-3.5 rounded-[12px] border transition-colors cursor-pointer flex flex-col gap-1 ${
                      isSelected
                        ? 'bg-[var(--brand-primary-soft)] border-[var(--brand-primary)]'
                        : 'bg-[var(--brand-surface)] border-[var(--brand-border)] hover:border-[var(--brand-primary)]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        <Badge variant="neutral" size="sm">
                          {addr.tag}
                        </Badge>
                        {addr.isDefault && (
                          <span className="text-[11px] text-[var(--brand-primary-hover)] font-bold">
                            الافتراضي
                          </span>
                        )}
                      </div>
                      {isSelected && (
                        <IconCheck size={16} className="text-[var(--brand-primary-hover)]" aria-hidden="true" />
                      )}
                    </div>

                    <div className="text-[13px] font-extrabold text-[var(--brand-dark)]">
                      {addr.recipientName} · <bdi dir="ltr">{addr.phone}</bdi>
                    </div>
                    <div className="text-xs text-[var(--brand-muted)]">
                      {addr.governorateName} · {addr.city} — {addr.details}
                    </div>
                  </button>
                );
              })}
            </div>

            <Button
              variant="secondary"
              size="md"
              className="w-full"
              onClick={() => setDrawerMode('add')}
            >
              <IconPlus size={15} aria-hidden="true" />
              <span>إضافة عنوان جديد</span>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSaveNewAddress} className="flex flex-col gap-4 text-right">
            <HybridAddressPicker
              initialData={{
                recipientName: user?.name || '',
                phone: user?.phone || '',
                governorateId: 'central',
                cityId: 'deir_albalah',
              }}
              onAddressChange={(data) => setPickerData(data)}
            />

            {addressFormError && (
              <p role="alert" className="m-0 text-xs font-bold text-[var(--brand-rose)]">
                {addressFormError}
              </p>
            )}

            <div className="flex gap-2 pt-2 border-t border-[var(--brand-border)]">
              <Button type="submit" variant="primary" size="md" className="flex-1">
                استخدم هذا العنوان
              </Button>
              {savedAddresses.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => setDrawerMode('list')}
                >
                  رجوع
                </Button>
              )}
            </div>
          </form>
        )}
      </BottomSheet>

      {/* MOBILE BILL SHEET */}
      <BottomSheet
        isOpen={billSheetOpen}
        onClose={() => setBillSheetOpen(false)}
        title="ملخص الفاتورة"
      >
        <div className="flex flex-col gap-3 text-right text-[13px] sm:text-sm">
          <div className="flex justify-between text-[var(--brand-dark)]">
            <span>مجموع المنتجات ({totalPieces}):</span>
            <strong className="tabular-nums">
              <bdi>{subtotal.toLocaleString('en-US')} ₪</bdi>
            </strong>
          </div>
          <div className="flex justify-between text-[var(--brand-dark)]">
            <span>أجرة التوصيل:</span>
            <strong className="tabular-nums">
              <bdi>{dynamicDeliveryFee.toLocaleString('en-US')} ₪</bdi>
            </strong>
          </div>
          {gatewayFee > 0 && (
            <div className="flex justify-between text-[var(--brand-primary-hover)] font-bold">
              <span>رسوم البوابة (3%):</span>
              <span className="tabular-nums">
                <bdi>+{gatewayFee} ₪</bdi>
              </span>
            </div>
          )}

          <div className="border-t border-[var(--brand-border)] pt-3 flex justify-between items-center">
            <span className="text-sm font-extrabold text-[var(--brand-dark)]">الإجمالي المستحق</span>
            <strong className="text-xl font-extrabold text-[var(--brand-dark)] tabular-nums">
              <bdi>{grandTotal.toLocaleString('en-US')} ₪</bdi>
            </strong>
          </div>

          <Button
            variant="glow"
            size="lg"
            className="w-full mt-1"
            onClick={() => {
              setBillSheetOpen(false);
              handleStartOrder();
            }}
            disabled={
              !activeSelectedAddress ||
              !canCheckout ||
              isSubmitting ||
              (paymentMethod === 'wallet' && !isWalletSufficient)
            }
          >
            تأكيد وحجز الطلب الآن
          </Button>
        </div>
      </BottomSheet>
    </main>
  );
}
