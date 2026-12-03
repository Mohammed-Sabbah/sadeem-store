'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { cartOptions } from '@/features/cart/cart.types';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { HybridAddressPicker, type AddressFormData } from '@/features/checkout/components/HybridAddressPicker';
import { orderService } from '@/features/orders/services/order.service';
import { walletService } from '@/features/wallet/services/wallet.service';
import { getGoogleMapsUrl } from '@/shared/lib/geolocation';

interface SavedAddress {
  id: string;
  tag: string;
  recipientName: string;
  phone: string;
  governorateId: string;
  governorateName: string;
  city: string;
  details: string;
  coordinates?: { lat: number; lng: number };
  isGpsVerified?: boolean;
  isDefault?: boolean;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, deliveryFee, revision, canCheckout, error: cartError, refreshCart } = useCart();
  const { user, isAuthenticated, isLoading, updateUser } = useAuth();

  // Route guard: Must be authenticated to checkout
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/auth/login?redirect=/checkout');
    }
  }, [isLoading, isAuthenticated, router]);

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [addressDrawerOpen, setAddressDrawerOpen] = useState<boolean>(false);
  const [drawerMode, setDrawerMode] = useState<'list' | 'add'>('list');
  const [pickerData, setPickerData] = useState<AddressFormData | null>(null);
  const [addressFormError, setAddressFormError] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<'jawwal' | 'wallet'>('wallet');
  const [orderError, setOrderError] = useState<string | null>(null);
  const [billSheetOpen, setBillSheetOpen] = useState(false);
  const [walletBalance, setWalletBalance] = useState(user?.walletBalance ?? 0);

  // Fetch live wallet balance on mount
  useEffect(() => {
    walletService
      .getWallet()
      .then((res) => {
        if (res.success && res.data) {
          const spendable =
            (res.data.withdrawableBalance || 0) + (res.data.storeCreditBalance || 0) ||
            res.data.balance ||
            0;
          setWalletBalance(spendable);
        }
      })
      .catch(() => {});
  }, []);

  // Sync authenticated user data
  useEffect(() => {
    if (user) {
      if (user.walletBalance !== undefined) setWalletBalance(user.walletBalance);
      if (user.addresses && user.addresses.length > 0) {
        const mapped: SavedAddress[] = user.addresses.map((a, idx) => ({
          id: a._id || `user-addr-${idx}`,
          tag: a.label || 'المنزل',
          recipientName: user.name,
          phone: a.phone || user.phone || '',
          governorateId: a.governorate || 'central',
          governorateName: a.governorate || 'المحافظة الوسطى',
          city: a.city || 'دير البلح',
          details: a.detailedAddress,
          coordinates: (a as { coordinates?: { lat: number; lng: number } }).coordinates,
          isDefault: a.isDefault,
        }));
        setSavedAddresses(mapped);
        const def = mapped.find((m) => m.isDefault);
        setSelectedAddressId(def ? def.id : mapped[0].id);
      } else if (user.address) {
        const userAddr: SavedAddress = {
          id: 'user-addr-profile',
          tag: 'عنوان الملف الشخصي',
          recipientName: user.name,
          phone: user.phone || '',
          governorateId: 'central',
          governorateName: 'المحافظة الوسطى',
          city: user.city || 'دير البلح',
          details: user.address,
          isDefault: true,
        };
        setSavedAddresses([userAddr]);
        setSelectedAddressId(userAddr.id);
      } else {
        setSavedAddresses([]);
        setSelectedAddressId('');
      }
    }
  }, [user]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [countdown, setCountdown] = useState<number>(3);
  const [timerId, setTimerId] = useState<NodeJS.Timeout | null>(null);

  const activeSelectedAddress =
    savedAddresses.find((a) => a.id === selectedAddressId) || savedAddresses[0] || null;

  const dynamicDeliveryFee = deliveryFee;
  const baseTotal = subtotal + dynamicDeliveryFee;
  const gatewayFee = paymentMethod === 'jawwal' ? Math.round(baseTotal * 0.03) : 0;
  const grandTotal = baseTotal + gatewayFee;
  const isWalletSufficient = walletBalance >= grandTotal;
  const shortfallAmount = Math.max(0, grandTotal - walletBalance);

  useEffect(() => {
    return () => {
      if (timerId) clearTimeout(timerId);
    };
  }, [timerId]);

  const handleSaveNewAddress = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAddressFormError(null);
    if (
      !pickerData ||
      !pickerData.recipientName.trim() ||
      !pickerData.phone.trim() ||
      !pickerData.detailedAddress.trim()
    ) {
      setAddressFormError('يرجى ملء جميع الحقول الإلزامية للعنوان (الاسم، الهاتف، والعنوان بالتفصيل)');
      return;
    }

    const newAddr: SavedAddress = {
      id: `addr-${Date.now()}`,
      tag: pickerData.tag || 'المنزل',
      recipientName: pickerData.recipientName.trim(),
      phone: pickerData.phone.trim(),
      governorateId: pickerData.governorateId,
      governorateName: pickerData.governorateName,
      city: pickerData.cityName,
      details: pickerData.detailedAddress.trim(),
      coordinates: pickerData.coordinates,
      isGpsVerified: pickerData.isGpsVerified,
      isDefault: false,
    };

    setSavedAddresses((prev) => [newAddr, ...prev]);
    setSelectedAddressId(newAddr.id);
    setAddressDrawerOpen(false);
    setDrawerMode('list');
  };

  const executeOrderPlacement = async () => {
    setOrderError(null);
    if (!canCheckout || revision === null || !user || !activeSelectedAddress) {
      setOrderError('راجع السلة والعنوان قبل تأكيد الطلب');
      setIsSubmitting(false);
      return;
    }

    const addressParts = [
      activeSelectedAddress.governorateName,
      activeSelectedAddress.city,
      activeSelectedAddress.details,
    ].filter(Boolean);
    let fullAddress = addressParts.join(' - ');
    if (fullAddress.trim().length < 5) {
      fullAddress = `${fullAddress} - المحافظة الوسطى، قطاع غزة`;
    }

    const phone = (activeSelectedAddress.phone || user?.phone || '').trim();
    if (!/^\+?[0-9\s()-]{8,20}$/.test(phone)) {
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

    const res = await orderService.placeOrder({
      ownerId: user.id,
      cartRevision: revision,
      expectedSubtotal: subtotal,
      items: payloadItems,
      deliveryAddress: fullAddress,
      deliveryPhone: phone,
      paymentMethod: 'wallet',
    });

    if (!res.success || !res.data) {
      setOrderError(res.message || 'تعذر تأكيد الطلب، يرجى التحقق من الرصيد أو المحاولة مجدداً');
      setIsSubmitting(false);
      await refreshCart();
      return;
    }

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
        setWalletBalance(spendable);
        if (user) {
          updateUser({ walletBalance: spendable });
        }
      }
    } catch {
      // ignore wallet refresh failure
    }

    await refreshCart();
    router.push(`/order-success?orderId=${realOrderId}`);
  };

  const handleStartOrder = () => {
    setOrderError(null);
    if (!activeSelectedAddress) {
      setOrderError('يرجى إضافة عنوان التوصيل أولاً');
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
      <main className="max-w-[var(--container-max)] mx-auto px-4 py-24 text-center font-almarai">
        <div className="w-10 h-10 rounded-full border-2 border-brand-primary border-t-transparent animate-spin mx-auto mb-4" />
        <p className="text-xs sm:text-sm text-brand-muted">
          جارٍ التحقق من الحساب ونقلك لمتابعة إتمام الطلب...
        </p>
      </main>
    );
  }

  const totalPieces = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <main className="max-w-[var(--container-max)] mx-auto px-4 min-[801px]:px-8 py-5 min-[801px]:py-7 pb-28 min-[801px]:pb-12 text-right font-almarai w-full">
      {/* Page Heading */}
      <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-1 mb-5">
        <div>
          <h1 className="font-alexandria text-[22px] min-[801px]:text-[26px] font-bold leading-[1.4] text-brand-dark m-0">
            إتمام الطلب
          </h1>
          <p className="text-xs sm:text-sm text-brand-muted m-0 mt-0.5">
            طرد سَدِيم الموحد · توصيل {dynamicDeliveryFee} ₪ ومعاينة عند الاستلام
          </p>
        </div>
        <Link
          href="/cart"
          className="inline-flex items-center gap-1.5 min-h-[44px] text-xs sm:text-sm font-bold text-brand-primary-hover hover:underline underline-offset-4 no-underline"
        >
          <span>تعديل السلة</span>
          <span aria-hidden="true">←</span>
        </Link>
      </div>

      {/* Main Checkout Grid (CHECKOUT-DEMO-03) */}
      <div className="grid grid-cols-1 min-[801px]:grid-cols-[minmax(0,1fr)_clamp(18rem,36%,25rem)] items-start gap-4 min-[801px]:gap-6">
        {/* Start Column: Address + Product Review */}
        <div className="space-y-4 min-w-0">
          {/* 1. Delivery Address Section */}
          <section
            aria-labelledby="checkout-address-title"
            className="p-4 sm:p-5 rounded-[14px] border border-brand-border bg-white"
          >
            <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
              <h2
                id="checkout-address-title"
                className="m-0 text-base font-extrabold text-brand-dark"
              >
                عنوان التوصيل
              </h2>
              <div className="flex items-center gap-3">
                {savedAddresses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerMode('list');
                      setAddressDrawerOpen(true);
                    }}
                    className="min-h-[44px] px-1 border-0 bg-transparent text-xs sm:text-sm font-bold text-brand-primary-hover hover:underline cursor-pointer"
                  >
                    تغيير
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDrawerMode('add');
                    setAddressDrawerOpen(true);
                  }}
                  className={`min-h-[44px] border-0 text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                    !activeSelectedAddress
                      ? 'px-3.5 rounded-[8px] bg-brand-primary-soft text-brand-primary-hover hover:bg-[#E5DDFF]'
                      : 'px-1 bg-transparent text-brand-primary-hover hover:underline'
                  }`}
                >
                  إضافة عنوان
                </button>
              </div>
            </div>

            {activeSelectedAddress ? (
              <div className="p-3.5 rounded-[10px] border border-brand-border bg-brand-bg space-y-1.5">
                <div className="flex items-center flex-wrap gap-2">
                  <strong className="text-sm font-extrabold text-brand-dark">
                    {activeSelectedAddress.city}
                  </strong>
                  <span className="px-2 py-0.5 rounded-[6px] bg-white border border-brand-border text-[11px] font-bold text-brand-primary-hover">
                    {activeSelectedAddress.tag}
                  </span>
                </div>
                <p className="m-0 text-xs sm:text-sm text-brand-muted leading-relaxed">
                  {activeSelectedAddress.governorateName} — {activeSelectedAddress.details}
                </p>
                <div className="flex items-center justify-between flex-wrap gap-2 pt-1 text-xs text-brand-muted">
                  <span>
                    المستلم: <strong className="text-brand-dark">{activeSelectedAddress.recipientName}</strong> · رقم التوصيل{' '}
                    <bdi dir="ltr" className="font-bold text-brand-dark">
                      {activeSelectedAddress.phone}
                    </bdi>
                  </span>
                  {activeSelectedAddress.coordinates && (
                    <a
                      href={getGoogleMapsUrl(
                        activeSelectedAddress.coordinates.lat,
                        activeSelectedAddress.coordinates.lng
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-brand-primary-hover hover:underline"
                    >
                      عرض على الخريطة
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <p className="m-0 text-xs sm:text-sm text-brand-muted">
                أضف عنوان التوصيل لتتمكن من تأكيد الطلب والدفع.
              </p>
            )}
          </section>

          {/* 2. Product Review (Collapsible on mobile, open by default on desktop) */}
          <details
            open
            className="p-4 sm:p-5 rounded-[14px] border border-brand-border bg-white group"
          >
            <summary className="list-none cursor-pointer flex items-center justify-between gap-2 text-base font-extrabold text-brand-dark min-h-[36px]">
              <span>
                مراجعة المنتجات{' '}
                <span className="text-xs font-bold text-brand-muted">({totalPieces} قطعة)</span>
              </span>
              <svg
                className="w-4 h-4 text-brand-muted transition-transform group-open:rotate-180"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>

            <ul className="m-0 mt-3 pt-3 border-t border-brand-border p-0 list-none divide-y divide-brand-border">
              {items.map((item, idx) => {
                const options = cartOptions(item);
                return (
                  <li
                    key={`${item.product.id}-${item.selectedVariantId || ''}-${item.selectedSize || ''}-${item.selectedColor || ''}-${idx}`}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center gap-3"
                  >
                    <div className="w-12 h-12 rounded-[8px] border border-brand-border bg-brand-bg shrink-0 overflow-hidden">
                      <img
                        src={(item.product.image && item.product.image.trim()) || '/placeholder_product.svg'}
                        alt={item.product.title}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-brand-dark truncate">
                        {item.product.title}
                      </div>
                      <div className="text-[11px] text-brand-muted flex flex-wrap gap-x-2">
                        {options.length > 0 && (
                          <span>{options.map(([k, v]) => `${k}: ${v}`).join(' · ')}</span>
                        )}
                        <span>الكمية: <bdi>{item.quantity}</bdi></span>
                      </div>
                    </div>
                    <strong className="text-xs sm:text-sm font-extrabold text-brand-dark whitespace-nowrap tabular-nums">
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
          className="p-4 sm:p-6 rounded-[14px] border border-brand-border bg-white space-y-4 min-[801px]:sticky min-[801px]:top-24"
        >
          <h2 className="m-0 text-base sm:text-lg font-extrabold text-brand-dark">
            ملخص الطلب
          </h2>

          <dl className="m-0 grid gap-2.5 text-xs sm:text-sm">
            <div className="flex items-baseline justify-between">
              <dt className="text-brand-muted">مجموع المنتجات</dt>
              <dd className="m-0 font-bold text-brand-dark tabular-nums">
                <bdi>{subtotal.toLocaleString('en-US')} ₪</bdi>
              </dd>
            </div>

            <div className="flex items-baseline justify-between">
              <dt className="text-brand-muted">التوصيل الموحد للوسطى</dt>
              <dd className="m-0 font-bold text-brand-dark tabular-nums">
                <bdi>{dynamicDeliveryFee.toLocaleString('en-US')} ₪</bdi>
              </dd>
            </div>

            {gatewayFee > 0 && (
              <div className="flex items-baseline justify-between text-brand-primary-hover">
                <dt>رسوم بوابة الدفع (3%)</dt>
                <dd className="m-0 font-bold tabular-nums">
                  <bdi>+{gatewayFee} ₪</bdi>
                </dd>
              </div>
            )}

            <div className="flex items-baseline justify-between pt-2.5 border-t border-brand-border font-extrabold">
              <dt className="text-brand-dark text-sm sm:text-base">الإجمالي المستحق</dt>
              <dd className="m-0 text-xl sm:text-[22px] font-extrabold text-brand-dark tabular-nums">
                <bdi>{grandTotal.toLocaleString('en-US')} ₪</bdi>
              </dd>
            </div>
          </dl>

          {/* Payment Options (PAY-01) */}
          <section aria-labelledby="checkout-payment-title" className="pt-3 border-t border-brand-border space-y-2.5">
            <h2 id="checkout-payment-title" className="m-0 text-sm sm:text-base font-extrabold text-brand-dark">
              طريقة الدفع
            </h2>

            <div className="grid gap-2">
              {/* Sadeem Wallet */}
              <label
                className={`flex items-center gap-3 min-h-[60px] px-3 py-2.5 rounded-[9px] border cursor-pointer transition-colors ${
                  paymentMethod === 'wallet'
                    ? 'border-brand-primary bg-brand-primary-soft'
                    : 'border-brand-border bg-white hover:border-brand-primary/40'
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  value="wallet"
                  checked={paymentMethod === 'wallet'}
                  onChange={() => setPaymentMethod('wallet')}
                  className="w-4 h-4 accent-brand-primary-hover shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <strong className="block text-xs sm:text-sm font-extrabold text-brand-dark">
                    محفظة سَدِيم
                  </strong>
                  <small className="block text-xs text-brand-muted">
                    الرصيد المتاح <bdi className="font-bold text-brand-dark">{walletBalance.toLocaleString('en-US')} ₪</bdi>
                  </small>
                </div>
                <span className="w-[40px] h-[40px] rounded-[8px] bg-white border border-brand-border grid place-items-center text-brand-primary-hover shrink-0">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="6" width="18" height="15" rx="2" />
                    <path d="M3 8V5a2 2 0 0 1 2-2h13v3" />
                    <path d="M21 11h-5a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h5M18 14h.01" />
                  </svg>
                </span>
              </label>

              {/* Jawwal Pay (Disabled pending backend gateway integration) */}
              <div
                aria-disabled="true"
                className="flex items-center gap-3 min-h-[60px] px-3 py-2.5 rounded-[9px] border border-brand-border bg-brand-bg opacity-75"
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
                    <strong className="text-xs sm:text-sm font-extrabold text-brand-dark">
                      جوال باي
                    </strong>
                    <span className="px-2 py-0.5 rounded-[6px] bg-white border border-brand-border text-[10px] font-bold text-brand-muted">
                      قريباً
                    </span>
                  </div>
                  <small className="block text-xs text-brand-muted">الدفع عبر البوابة</small>
                </div>
                <img
                  src="/icons/payment/jawwal-pay.png"
                  alt=""
                  width={40}
                  height={40}
                  className="w-[40px] h-[40px] rounded-[8px] bg-white p-1 object-contain border border-brand-border shrink-0"
                />
              </div>
            </div>

            {/* Wallet Shortfall Helper (CHECKOUT-DEMO-03) */}
            {paymentMethod === 'wallet' && !isWalletSufficient && (
              <div className="p-3 rounded-[9px] bg-brand-bg border border-brand-border space-y-1.5 text-xs">
                <p className="m-0 text-brand-rose font-bold">
                  رصيد محفظة سَدِيم أقل من الإجمالي بـ <bdi>{shortfallAmount.toLocaleString('en-US')} ₪</bdi>.
                </p>
                <Link
                  href="/account/wallet"
                  className="inline-flex items-center min-h-[36px] font-bold text-brand-primary-hover hover:underline"
                >
                  شحن المحفظة ←
                </Link>
              </div>
            )}
          </section>

          {orderError && (
            <div
              role="alert"
              className="p-3 rounded-[9px] bg-brand-rose-soft border border-brand-rose-border text-brand-rose text-xs font-bold flex items-center justify-between gap-2"
            >
              <span>{orderError}</span>
              <button
                type="button"
                onClick={() => setOrderError(null)}
                aria-label="إغلاق التنبيه"
                className="bg-transparent border-0 text-brand-rose cursor-pointer text-sm"
              >
                ✕
              </button>
            </div>
          )}

          {cartError && (
            <p role="alert" className="m-0 text-xs font-bold text-brand-rose text-center">
              {cartError}
            </p>
          )}

          {/* Desktop Primary Confirm Button */}
          <button
            type="button"
            onClick={handleStartOrder}
            disabled={
              !activeSelectedAddress ||
              !canCheckout ||
              isSubmitting ||
              (paymentMethod === 'wallet' && !isWalletSufficient)
            }
            className="hidden min-[801px]:flex w-full min-h-[48px] px-4 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold items-center justify-center gap-2 border-0 cursor-pointer transition-colors"
          >
            <span>تأكيد الدفع من محفظة سَدِيم ({grandTotal.toLocaleString('en-US')} ₪)</span>
          </button>

          <p className="m-0 text-[11px] text-brand-muted leading-relaxed">
            حق المعاينة والفحص عند الباب مكفول قبل إتمام الاستلام.
          </p>
        </aside>
      </div>

      {/* 3-SECOND UNDO COUNTDOWN TOAST */}
      {isSubmitting && (
        <div
          role="status"
          className="fixed bottom-20 min-[801px]:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-brand-dark text-white px-5 py-3 rounded-full text-xs sm:text-sm font-bold shadow-2xl flex items-center gap-4"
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
              className="min-h-[36px] px-3 py-1 rounded-full bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold cursor-pointer border-0"
            >
              تراجع ✕
            </button>
          ) : (
            <div className="w-5 h-5 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
          )}
        </div>
      )}

      {/* MOBILE STICKY ACTION BAR */}
      <aside
        aria-label="شريط تأكيد الطلب للجوال"
        className="min-[801px]:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-brand-border px-4 py-2.5 shadow-[0_-4px_16px_rgba(23,23,42,0.08)] flex items-center justify-between gap-3"
      >
        <button
          type="button"
          onClick={() => setBillSheetOpen(true)}
          className="bg-transparent border-0 p-0 text-right cursor-pointer"
        >
          <span className="text-[10px] text-brand-muted block">الإجمالي المستحق</span>
          <span className="text-base font-extrabold text-brand-dark inline-flex items-center gap-1 tabular-nums">
            <bdi>{grandTotal.toLocaleString('en-US')} ₪</bdi>
            <span className="text-[10px] font-bold text-brand-primary-hover bg-brand-primary-soft px-1.5 py-0.5 rounded">
              التفاصيل ▴
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={handleStartOrder}
          disabled={
            !activeSelectedAddress ||
            !canCheckout ||
            isSubmitting ||
            (paymentMethod === 'wallet' && !isWalletSufficient)
          }
          className="min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold border-0 cursor-pointer transition-colors"
        >
          تأكيد الطلب
        </button>
      </aside>

      {/* ADAPTIVE ADDRESS MANAGEMENT */}
      <BottomSheet
        isOpen={addressDrawerOpen}
        onClose={() => setAddressDrawerOpen(false)}
        title={drawerMode === 'add' ? 'إضافة عنوان توصيل جديد' : 'عناوين التوصيل'}
      >
        {drawerMode === 'list' ? (
          <div className="flex flex-col gap-3.5 text-right font-almarai">
            <p className="m-0 text-xs text-brand-muted leading-relaxed">
              اختر عنوان التوصيل المعتمد لطلبك الحالي:
            </p>

            <div className="space-y-2.5">
              {savedAddresses.map((addr) => {
                const isSelected = selectedAddressId === addr.id;
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setSelectedAddressId(addr.id);
                      setAddressDrawerOpen(false);
                    }}
                    className={`w-full text-right p-3 rounded-[10px] border transition-colors cursor-pointer flex flex-col gap-1 ${
                      isSelected
                        ? 'bg-brand-primary-soft border-brand-primary'
                        : 'bg-white border-brand-border hover:border-brand-primary/40'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-[6px] bg-white border border-brand-border text-[11px] font-bold text-brand-dark">
                          {addr.tag}
                        </span>
                        {addr.isDefault && (
                          <span className="text-[11px] text-brand-primary-hover font-bold">
                            الافتراضي
                          </span>
                        )}
                      </div>
                      {isSelected && (
                        <span className="text-xs font-extrabold text-brand-primary-hover">✓</span>
                      )}
                    </div>

                    <div className="text-xs font-extrabold text-brand-dark">
                      {addr.recipientName} · <bdi dir="ltr">{addr.phone}</bdi>
                    </div>
                    <div className="text-[11px] text-brand-muted">
                      {addr.governorateName} · {addr.city} — {addr.details}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setDrawerMode('add')}
              className="w-full min-h-[44px] px-4 rounded-[8px] bg-brand-bg border border-brand-border hover:border-brand-primary text-brand-dark text-xs font-bold cursor-pointer transition-colors"
            >
              ＋ إضافة عنوان جديد
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveNewAddress} className="flex flex-col gap-4 text-right font-almarai">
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
              <p role="alert" className="m-0 text-xs font-bold text-brand-rose">
                {addressFormError}
              </p>
            )}

            <div className="flex gap-2 pt-2 border-t border-brand-border">
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold cursor-pointer border-0"
              >
                استخدم هذا العنوان
              </button>
              {savedAddresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDrawerMode('list')}
                  className="min-h-[44px] px-4 rounded-[8px] bg-white border border-brand-border text-brand-muted text-xs font-bold hover:text-brand-dark cursor-pointer"
                >
                  رجوع
                </button>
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
        <div className="flex flex-col gap-3 text-right font-almarai text-xs sm:text-sm">
          <div className="flex justify-between text-brand-dark">
            <span>مجموع المنتجات ({totalPieces}):</span>
            <strong className="tabular-nums"><bdi>{subtotal.toLocaleString('en-US')} ₪</bdi></strong>
          </div>
          <div className="flex justify-between text-brand-dark">
            <span>التوصيل الموحد للوسطى:</span>
            <strong className="tabular-nums"><bdi>{dynamicDeliveryFee.toLocaleString('en-US')} ₪</bdi></strong>
          </div>
          {gatewayFee > 0 && (
            <div className="flex justify-between text-brand-primary-hover font-bold">
              <span>رسوم البوابة (3%):</span>
              <span className="tabular-nums"><bdi>+{gatewayFee} ₪</bdi></span>
            </div>
          )}

          <div className="border-t border-brand-border pt-2.5 flex justify-between items-center">
            <span className="text-sm font-extrabold text-brand-dark">الإجمالي المستحق</span>
            <strong className="text-xl font-extrabold text-brand-dark tabular-nums">
              <bdi>{grandTotal.toLocaleString('en-US')} ₪</bdi>
            </strong>
          </div>

          <button
            type="button"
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
            className="w-full min-h-[48px] rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 text-white text-sm font-bold border-0 cursor-pointer mt-1"
          >
            تأكيد وحجز الطلب الآن
          </button>
        </div>
      </BottomSheet>
    </main>
  );
}
