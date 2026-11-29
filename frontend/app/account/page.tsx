'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { authService } from '@/features/auth/services/auth.service';
import { useCart } from '@/context/CartContext';
import { useUserWalletQuery } from '@/features/wallet/hooks/useUserWallet';
import { orderService } from '@/features/orders/services/order.service';
import type { BackendOrder } from '@/features/orders/types/order.types';

interface AddressItem {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  city: string;
  area: string;
  detailedAddress: string;
  landmark: string;
  notes?: string;
  isDefault: boolean;
}

export default function AccountPage() {
  const { user, isAuthenticated, logout, updateUser } = useAuth();
  const { totalItems } = useCart();
  const { data: walletData, isLoading: isLoadingWallet } = useUserWalletQuery({
    enabled: Boolean(isAuthenticated),
  });

  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 2400);
  };

  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editName, setEditName] = useState(user?.name || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [isAddAddressOpen, setIsAddAddressOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  const [addresses, setAddresses] = useState<AddressItem[]>([]);

  useEffect(() => {
    if (!user) return;
    if (user.addresses && user.addresses.length > 0) {
      setAddresses(
        user.addresses.map((a, idx) => ({
          id: a._id || `addr-${idx}`,
          label: a.label || 'المنزل',
          recipientName: user.name,
          phone: a.phone || user.phone || '',
          city: a.city || 'دير البلح',
          area: a.governorate || 'المحافظة الوسطى',
          detailedAddress: a.detailedAddress,
          landmark: a.landmark || 'وسط المدينة',
          notes: a.notes,
          isDefault: a.isDefault ?? idx === 0,
        }))
      );
    } else {
      setAddresses([]);
    }
  }, [user]);

  const [newAddressLabel, setNewAddressLabel] = useState('المنزل');
  const [newAddressCity, setNewAddressCity] = useState('دير البلح');
  const [newAddressArea, setNewAddressArea] = useState('');
  const [newAddressDetails, setNewAddressDetails] = useState('');
  const [newAddressLandmark, setNewAddressLandmark] = useState('');
  const [newAddressNotes, setNewAddressNotes] = useState('');
  const [newAddressIsDefault, setNewAddressIsDefault] = useState(false);

  const [userOrders, setUserOrders] = useState<BackendOrder[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    setIsLoadingOrders(true);
    orderService
      .getCustomerOrders({ limit: 50 })
      .then((res) => {
        if (active && res.success && res.data && Array.isArray(res.data.orders)) {
          setUserOrders(res.data.orders);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingOrders(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const groupedOrders = useMemo(() => {
    const map = new Map<string, BackendOrder[]>();
    for (const o of userOrders) {
      const gid = o.orderGroupId || o._id;
      if (!map.has(gid)) map.set(gid, []);
      map.get(gid)!.push(o);
    }
    return Array.from(map.entries()).map(([groupId, ords]) => {
      const totalItemsCount = ords.reduce(
        (sum, ord) => sum + ord.items.reduce((s, it) => s + it.quantity, 0),
        0
      );
      const subtotal = ords.reduce((sum, ord) => sum + ord.subtotal, 0);
      const stores = Array.from(
        new Set(
          ords.map((ord) =>
            typeof ord.storeId === 'object' ? ord.storeId.name : 'متجر معتمد'
          )
        )
      );
      const allCancelled = ords.every((ord) => ord.status === 'cancelled');
      const allDelivered = ords.every((ord) => ord.status === 'delivered');
      const status = allCancelled ? 'cancelled' : allDelivered ? 'delivered' : 'pending';
      return {
        groupId,
        orders: ords,
        totalItems: totalItemsCount,
        subtotal,
        total: subtotal + 10,
        stores,
        status,
        createdAt: ords[0]?.createdAt,
      };
    });
  }, [userOrders]);

  const totalOrdersCount = groupedOrders.length;
  const activeOrders = groupedOrders.filter((g) => g.status === 'pending');
  const latestActiveOrder = activeOrders[0] || null;

  const withdrawableBalance = walletData?.withdrawableBalance ?? user?.walletBalance ?? 0;
  const storeCreditBalance = walletData?.storeCreditBalance ?? 0;
  const currentBalance = walletData?.balance ?? withdrawableBalance + storeCreditBalance;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      showToast('الاسم الكامل مطلوب');
      return;
    }
    try {
      const res = await authService.updateProfile({
        name: editName.trim(),
        phoneNumber: editPhone.trim(),
      });
      if (res.success && res.data?.user) {
        updateUser({
          name: editName.trim(),
          phone: editPhone.trim(),
        });
        setIsEditProfileOpen(false);
        showToast('تم حفظ البيانات الشخصية في قاعدة البيانات بنجاح');
      } else {
        showToast(res.message || 'تعذر تحديث البيانات');
      }
    } catch {
      showToast('تعذر الاتصال بالخادم لحفظ التعديلات');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    if (newPassword.length < 8) {
      setPasswordError('كلمة المرور يجب ألا تقل عن 8 خانات');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('كلمة المرور الجديدة غير متطابقة مع التأكيد');
      return;
    }
    setIsChangingPassword(true);
    try {
      const res = await authService.changePassword({
        oldPassword: currentPassword,
        newPassword,
      });

      if (!res.success) {
        setPasswordError(res.message || 'تعذر تحديث كلمة المرور');
        return;
      }

      setIsPasswordModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('تم تحديث كلمة المرور بنجاح');
    } catch {
      setPasswordError('تعذر الاتصال بالخادم، يرجى المحاولة لاحقاً');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleSetDefaultAddress = (id: string) => {
    setAddresses((prev) =>
      prev.map((a) => ({
        ...a,
        isDefault: a.id === id,
      }))
    );
    showToast('تم تعيين العنوان الافتراضي للتوصيل');
  };

  const handleDeleteAddress = (id: string) => {
    if (addresses.length <= 1) {
      showToast('يجب الاحتفاظ بعنوان واحد على الأقل');
      return;
    }
    setAddresses((prev) => prev.filter((a) => a.id !== id));
    showToast('تم حذف العنوان بنجاح');
  };

  const handleAddNewAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddressDetails.trim() || !newAddressLandmark.trim()) {
      showToast('يرجى كتابة الشارع وأقرب معلم بارز للمندوب');
      return;
    }
    const newId = `addr-${Date.now()}`;
    const newAddr: AddressItem = {
      id: newId,
      label: newAddressLabel,
      recipientName: user?.name || 'الزبون',
      phone: user?.phone || '',
      city: newAddressCity,
      area: newAddressArea.trim() || 'المنطقة العامة',
      detailedAddress: newAddressDetails.trim(),
      landmark: newAddressLandmark.trim(),
      notes: newAddressNotes.trim(),
      isDefault: newAddressIsDefault || addresses.length === 0,
    };

    const updatedAddresses = [...addresses, newAddr];
    authService
      .updateProfile({
        addresses: updatedAddresses.map((a) => ({
          city: a.city,
          detailedAddress: a.detailedAddress,
          isDefault: a.isDefault,
        })),
      })
      .catch(() => {});
    setAddresses((prev) => {
      if (newAddr.isDefault) {
        return [...prev.map((a) => ({ ...a, isDefault: false })), newAddr];
      }
      return [...prev, newAddr];
    });

    setIsAddAddressOpen(false);
    setNewAddressArea('');
    setNewAddressDetails('');
    setNewAddressLandmark('');
    setNewAddressNotes('');
    setNewAddressIsDefault(false);
    showToast('تمت إضافة العنوان الجديد بنجاح');
  };

  const handleConfirmLogout = () => {
    setIsLogoutConfirmOpen(false);
    logout();
    showToast('تم تسجيل الخروج بنجاح');
  };

  return (
    <div className="min-h-screen bg-brand-bg text-brand-dark font-almarai">
      <main className="w-full max-w-[58rem] mx-auto px-4 pt-[18px] md:pt-9 pb-24 text-right space-y-5">
        {!isAuthenticated || !user ? (
          <div className="space-y-5 max-w-xl mx-auto py-8 text-center">
            <div className="bg-brand-surface border border-brand-border rounded-[16px] p-7 sm:p-10 shadow-card space-y-4">
              <span className="w-14 h-14 rounded-full bg-brand-primary-soft text-brand-primary inline-flex items-center justify-center mx-auto">
                <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </span>
              <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-brand-dark m-0">
                أهلاً بك في سَدِيم
              </h1>
              <p className="text-xs sm:text-sm text-brand-muted leading-relaxed m-0 max-w-md mx-auto">
                سجّل دخولك لمتابعة طلباتك، إدارة عناوين التوصيل، واستخدام محفظة سَدِيم بسهولة.
              </p>
              <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
                <Link
                  href="/auth/login?redirect=/account"
                  className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold transition-colors no-underline"
                >
                  تسجيل الدخول
                </Link>
                <Link
                  href="/auth/register?redirect=/account"
                  className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[8px] bg-brand-surface border border-brand-border text-brand-dark hover:border-brand-primary text-xs sm:text-sm font-bold transition-colors no-underline"
                >
                  إنشاء حساب جديد
                </Link>
              </div>
            </div>

            <div className="p-4 rounded-[12px] bg-brand-surface border border-brand-border flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-brand-dark">
                <span>سلتك الحالية:</span>
                <span className="text-brand-primary font-black font-mono">({totalItems} أصناف)</span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/cart"
                  className="inline-flex items-center min-h-[44px] px-4 rounded-[8px] bg-brand-bg border border-brand-border text-xs font-bold text-brand-dark hover:text-brand-primary transition-colors no-underline"
                >
                  السلة ←
                </Link>
                <Link
                  href="/wishlist"
                  className="inline-flex items-center min-h-[44px] px-4 rounded-[8px] bg-brand-bg border border-brand-border text-xs font-bold text-brand-dark hover:text-brand-primary transition-colors no-underline"
                >
                  المفضلة ←
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div>
            {/* Account Heading (Demo layout) */}
            <header className="flex items-center gap-3 mb-4 md:mb-6">
              <span
                className="w-[42px] h-[42px] rounded-[8px] bg-brand-primary-soft text-brand-primary font-extrabold grid place-items-center shrink-0 text-base"
                aria-hidden="true"
              >
                {user.name.charAt(0)}
              </span>
              <div className="min-w-0">
                <h1 className="font-alexandria text-[1.375rem] md:text-[1.625rem] font-bold text-brand-dark leading-snug m-0">
                  حسابي
                </h1>
                <p className="mt-0.5 mb-0 text-sm font-bold text-brand-dark break-words">
                  <strong>{user.name}</strong>{' '}
                  <span className="text-brand-muted font-normal">
                    · <bdi dir="ltr">{user.phone || user.email}</bdi>
                  </span>
                </p>
              </div>
            </header>

            {/* 2-Column Account Layout */}
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-4 md:gap-7 items-start">
              {/* Right Column: Wallet + Active Parcel + Operational Strip */}
              <div className="space-y-4">
                <Link
                  href="/account/wallet"
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-3 gap-y-3 md:gap-y-4 p-4 md:p-5 rounded-[14px] border border-brand-primary-border bg-brand-primary-soft no-underline text-brand-dark transition-colors hover:border-brand-primary"
                >
                  <span className="col-span-full flex items-center gap-2 font-extrabold text-sm">
                    <span className="text-brand-primary-hover flex">
                      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="2" y="4" width="20" height="16" rx="2" />
                        <path d="M2 10h20" />
                        <circle cx="16" cy="14" r="1.5" fill="currentColor" />
                      </svg>
                    </span>
                    <span>محفظة سَدِيم</span>
                  </span>

                  <span className="grid gap-0.5">
                    <small className="text-xs sm:text-sm text-brand-muted font-normal">الرصيد المتاح</small>
                    <strong className="text-[1.625rem] leading-[1.15] font-extrabold font-mono whitespace-nowrap">
                      <bdi>{isLoadingWallet ? '...' : `${currentBalance.toFixed(2)} ₪`}</bdi>
                    </strong>
                  </span>

                  <span className="flex items-center gap-1.5 text-brand-primary-hover text-sm font-extrabold group-hover:underline underline-offset-4">
                    <span>عرض المحفظة</span>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                      <polyline points="15 18 9 12 15 6" />
                    </svg>
                  </span>
                </Link>

                {/* Active Shipment Summary if exists */}
                {latestActiveOrder && (
                  <div className="p-4 rounded-[12px] bg-brand-surface border border-brand-border space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="relative flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-trust/60 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-brand-trust" />
                        </span>
                        <span className="text-xs font-extrabold text-brand-dark">شحنة نشطة</span>
                      </div>
                      <span className="text-[11px] font-bold text-brand-primary-hover bg-brand-primary-soft px-2 py-0.5 rounded-full font-mono">
                        #{latestActiveOrder.groupId.slice(-8).toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-brand-muted m-0">
                      {latestActiveOrder.totalItems} منتجات · {latestActiveOrder.stores.join('، ')}
                    </p>
                    <Link
                      href={`/tracking?orderId=${latestActiveOrder.groupId}`}
                      className="inline-flex items-center justify-center w-full min-h-[44px] rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold no-underline transition-colors"
                    >
                      متابعة الطلب ←
                    </Link>
                  </div>
                )}

                {/* Merchant Portal Shortcut if merchant */}
                {user.role === 'merchant' && (
                  <Link
                    href="/merchant/dashboard"
                    className="flex items-center justify-between p-4 rounded-[12px] bg-brand-surface border border-brand-border hover:border-brand-primary text-brand-dark no-underline transition-colors"
                  >
                    <span className="text-xs sm:text-sm font-extrabold">لوحة التاجر</span>
                    <span className="text-xs font-bold text-brand-primary">فتح ←</span>
                  </Link>
                )}
              </div>

              {/* Left Column: Account Sections */}
              <div className="grid gap-4">
                {/* Shopping Section */}
                <section aria-labelledby="account-shopping-title">
                  <h2 id="account-shopping-title" className="text-sm font-bold text-brand-muted m-0 mb-1.5">
                    التسوّق
                  </h2>
                  <div className="bg-brand-surface border border-brand-border rounded-[12px] overflow-hidden divide-y divide-brand-border">
                    <Link
                      href="/orders"
                      className="flex items-center gap-2.5 min-h-[49px] px-3 md:px-4 py-2 hover:bg-brand-bg transition-colors no-underline text-brand-dark"
                    >
                      <span className="w-8 h-8 rounded-[8px] bg-brand-bg text-brand-primary-hover grid place-items-center shrink-0">
                        <svg className="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                          <line x1="12" y1="22.08" x2="12" y2="12" />
                        </svg>
                      </span>
                      <span className="min-w-0">
                        <strong className="block text-sm font-bold">طلباتي</strong>
                        <small className="block text-xs sm:text-sm text-brand-muted">
                          {isLoadingOrders
                            ? 'جاري تحميل السجل...'
                            : activeOrders.length > 0
                            ? `${activeOrders.length} قيد التجهيز · إجمالي ${totalOrdersCount}`
                            : `متابعة الطلبات وعرض التفاصيل (${totalOrdersCount})`}
                        </small>
                      </span>
                      <span className="mr-auto text-brand-muted flex">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                          <polyline points="15 18 9 12 15 6" />
                        </svg>
                      </span>
                    </Link>

                    <Link
                      href="/wishlist"
                      className="flex items-center gap-2.5 min-h-[49px] px-3 md:px-4 py-2 hover:bg-brand-bg transition-colors no-underline text-brand-dark"
                    >
                      <span className="w-8 h-8 rounded-[8px] bg-brand-bg text-brand-primary-hover grid place-items-center shrink-0">
                        <svg className="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                        </svg>
                      </span>
                      <strong className="text-sm font-bold">المفضلة</strong>
                      <span className="mr-auto text-brand-muted flex">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                          <polyline points="15 18 9 12 15 6" />
                        </svg>
                      </span>
                    </Link>
                  </div>
                </section>

                {/* Settings Section */}
                <section aria-labelledby="account-settings-title">
                  <h2 id="account-settings-title" className="text-sm font-bold text-brand-muted m-0 mb-1.5">
                    إدارة الحساب
                  </h2>
                  <div className="bg-brand-surface border border-brand-border rounded-[12px] overflow-hidden divide-y divide-brand-border">
                    {/* Addresses Expandable Row */}
                    <details className="group">
                      <summary className="list-none [&::-webkit-details-marker]:hidden flex items-center gap-2.5 min-h-[49px] px-3 md:px-4 py-2 hover:bg-brand-bg transition-colors cursor-pointer">
                        <span className="w-8 h-8 rounded-[8px] bg-brand-bg text-brand-primary-hover grid place-items-center shrink-0">
                          <svg className="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                            <circle cx="12" cy="10" r="3" />
                          </svg>
                        </span>
                        <span className="min-w-0">
                          <strong className="block text-sm font-bold">عناوين التوصيل</strong>
                          <small className="block text-xs text-brand-muted">{addresses.length} عناوين محفوظة</small>
                        </span>
                        <span className="mr-auto text-brand-muted flex transition-transform group-open:-rotate-90">
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                            <polyline points="15 18 9 12 15 6" />
                          </svg>
                        </span>
                      </summary>

                      <div className="px-3 md:px-4 pb-3 pt-1 space-y-2.5 bg-brand-bg/30">
                        {addresses.length === 0 ? (
                          <p className="text-xs text-brand-muted m-0 py-1">لا توجد عناوين محفوظة حالياً.</p>
                        ) : (
                          addresses.map((addr) => (
                            <div
                              key={addr.id}
                              className={`p-3 rounded-[10px] border text-xs space-y-1 ${
                                addr.isDefault
                                  ? 'bg-brand-primary-soft/50 border-brand-primary-border'
                                  : 'bg-brand-surface border-brand-border'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-bold text-brand-dark">
                                  <span>{addr.label}</span>
                                  <span className="text-brand-muted font-normal">· {addr.city}</span>
                                </div>
                                {addr.isDefault && (
                                  <span className="text-[11px] font-extrabold text-brand-primary-hover">الافتراضي</span>
                                )}
                              </div>
                              <p className="m-0 text-brand-muted leading-relaxed">
                                {addr.area} — {addr.detailedAddress} ({addr.landmark})
                              </p>
                              <div className="flex items-center justify-between pt-1">
                                {!addr.isDefault ? (
                                  <button
                                    type="button"
                                    onClick={() => handleSetDefaultAddress(addr.id)}
                                    className="text-brand-primary-hover font-bold hover:underline cursor-pointer bg-transparent border-0 p-0 text-xs"
                                  >
                                    تعيين كافتراضي
                                  </button>
                                ) : (
                                  <span />
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAddress(addr.id)}
                                  className="text-brand-rose hover:underline cursor-pointer bg-transparent border-0 p-0 text-xs font-bold"
                                >
                                  حذف
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                        <button
                          type="button"
                          onClick={() => setIsAddAddressOpen(true)}
                          className="min-h-[44px] px-4 rounded-[8px] border border-brand-border bg-brand-surface hover:bg-brand-bg text-brand-dark text-xs font-bold cursor-pointer transition-colors"
                        >
                          + إضافة عنوان جديد
                        </button>
                      </div>
                    </details>

                    {/* Personal Details Expandable Row */}
                    <details className="group">
                      <summary className="list-none [&::-webkit-details-marker]:hidden flex items-center gap-2.5 min-h-[49px] px-3 md:px-4 py-2 hover:bg-brand-bg transition-colors cursor-pointer">
                        <span className="w-8 h-8 rounded-[8px] bg-brand-bg text-brand-primary-hover grid place-items-center shrink-0">
                          <svg className="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                            <circle cx="12" cy="7" r="4" />
                          </svg>
                        </span>
                        <strong className="text-sm font-bold">البيانات الشخصية</strong>
                        <span className="mr-auto text-brand-muted flex transition-transform group-open:-rotate-90">
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                            <polyline points="15 18 9 12 15 6" />
                          </svg>
                        </span>
                      </summary>

                      <div className="px-3 md:px-4 pb-3">
                        <dl className="m-0 mb-2 text-sm divide-y divide-brand-border border-t border-brand-border">
                          <div className="flex justify-between flex-wrap gap-2 py-2">
                            <dt className="text-brand-dark">الاسم</dt>
                            <dd className="m-0 text-brand-muted">{user.name}</dd>
                          </div>
                          <div className="flex justify-between flex-wrap gap-2 py-2">
                            <dt className="text-brand-dark">رقم الجوال</dt>
                            <dd className="m-0 text-brand-muted font-mono">
                              <bdi dir="ltr">{user.phone || 'غير مسجل'}</bdi>
                            </dd>
                          </div>
                          {user.email && (
                            <div className="flex justify-between flex-wrap gap-2 py-2">
                              <dt className="text-brand-dark">البريد الإلكتروني</dt>
                              <dd className="m-0 text-brand-muted font-mono text-xs">
                                <bdi dir="ltr">{user.email}</bdi>
                              </dd>
                            </div>
                          )}
                        </dl>
                        <button
                          type="button"
                          onClick={() => {
                            setEditName(user.name);
                            setEditPhone(user.phone);
                            setIsEditProfileOpen(true);
                          }}
                          className="min-h-[44px] px-4 rounded-[8px] border border-brand-border bg-brand-surface hover:bg-brand-bg text-brand-dark text-xs font-bold cursor-pointer transition-colors"
                        >
                          تعديل
                        </button>
                      </div>
                    </details>

                    {/* Security Row */}
                    <button
                      type="button"
                      onClick={() => {
                        setPasswordError('');
                        setIsPasswordModalOpen(true);
                      }}
                      className="w-full text-start border-0 bg-transparent flex items-center gap-2.5 min-h-[49px] px-3 md:px-4 py-2 hover:bg-brand-bg transition-colors cursor-pointer text-brand-dark"
                    >
                      <span className="w-8 h-8 rounded-[8px] bg-brand-bg text-brand-primary-hover grid place-items-center shrink-0">
                        <svg className="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                      </span>
                      <strong className="text-sm font-bold">الأمان وكلمة المرور</strong>
                      <span className="mr-auto text-brand-muted flex">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                          <polyline points="15 18 9 12 15 6" />
                        </svg>
                      </span>
                    </button>
                  </div>
                </section>

                {/* Help Link */}
                <Link
                  href="/policy"
                  className="bg-brand-surface border border-brand-border rounded-[12px] flex items-center gap-2.5 min-h-[49px] px-3 md:px-4 py-2 hover:bg-brand-bg transition-colors no-underline text-brand-dark"
                >
                  <span className="w-8 h-8 rounded-[8px] bg-brand-bg text-brand-primary-hover grid place-items-center shrink-0">
                    <svg className="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="16" x2="12" y2="12" />
                      <line x1="12" y1="8" x2="12.01" y2="8" />
                    </svg>
                  </span>
                  <strong className="text-sm font-bold">خدمة الزبائن والضمان الميداني</strong>
                  <span className="mr-auto text-brand-muted flex">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <polyline points="15 18 9 12 15 6" />
                    </svg>
                  </span>
                </Link>

                {/* Logout Button */}
                <button
                  type="button"
                  onClick={() => setIsLogoutConfirmOpen(true)}
                  className="w-full min-h-[44px] px-3 text-start rounded-[10px] border-0 bg-transparent hover:bg-brand-rose-soft text-brand-rose font-bold text-sm cursor-pointer transition-colors"
                >
                  تسجيل الخروج
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Edit Profile Modal */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4" onClick={() => setIsEditProfileOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-profile-title"
            className="bg-brand-surface rounded-[16px] border border-brand-border shadow-xl max-w-sm w-full p-5 space-y-4 text-right font-almarai"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-brand-border">
              <h3 id="account-profile-title" className="text-base font-extrabold text-brand-dark m-0">
                تعديل البيانات الشخصية
              </h3>
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(false)}
                aria-label="إغلاق"
                className="w-9 h-9 rounded-[8px] text-brand-muted hover:text-brand-dark hover:bg-brand-bg flex items-center justify-center cursor-pointer border-0 bg-transparent"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="text-xs sm:text-sm font-bold text-brand-dark block mb-1.5">الاسم الكامل</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-brand-surface text-sm text-brand-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs sm:text-sm font-bold text-brand-dark block mb-1.5">رقم الجوال</label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  dir="ltr"
                  placeholder="059xxxxxxx"
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-brand-surface text-sm font-mono text-brand-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(false)}
                  className="min-h-[44px] px-4 rounded-[8px] border border-brand-border bg-brand-surface text-xs sm:text-sm font-bold text-brand-dark hover:bg-brand-bg cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold cursor-pointer border-0"
                >
                  حفظ التعديلات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4" onClick={() => setIsPasswordModalOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-security-title"
            className="bg-brand-surface rounded-[16px] border border-brand-border shadow-xl max-w-sm w-full p-5 space-y-4 text-right font-almarai"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-brand-border">
              <h3 id="account-security-title" className="text-base font-extrabold text-brand-dark m-0">
                تغيير كلمة المرور
              </h3>
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(false)}
                aria-label="إغلاق"
                className="w-9 h-9 rounded-[8px] text-brand-muted hover:text-brand-dark hover:bg-brand-bg flex items-center justify-center cursor-pointer border-0 bg-transparent"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-3">
              {passwordError && (
                <div className="p-2.5 rounded-[8px] bg-brand-rose-soft border border-brand-rose-border text-brand-rose text-xs font-bold">
                  {passwordError}
                </div>
              )}

              <div>
                <label className="text-xs sm:text-sm font-bold text-brand-dark block mb-1.5">كلمة المرور الحالية</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-brand-surface text-sm text-brand-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs sm:text-sm font-bold text-brand-dark block mb-1.5">
                  كلمة المرور الجديدة (8 خانات على الأقل)
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={8}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-brand-surface text-sm text-brand-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs sm:text-sm font-bold text-brand-dark block mb-1.5">تأكيد كلمة المرور الجديدة</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-brand-surface text-sm text-brand-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-[8px] border border-brand-border bg-brand-surface text-xs sm:text-sm font-bold text-brand-dark hover:bg-brand-bg cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isChangingPassword}
                  className="min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold cursor-pointer border-0 disabled:opacity-50"
                >
                  {isChangingPassword ? 'جارٍ التحديث...' : 'تحديث كلمة المرور'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Address Modal */}
      {isAddAddressOpen && (
        <div className="fixed inset-0 z-55 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4" onClick={() => setIsAddAddressOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-add-address-title"
            className="bg-brand-surface rounded-[16px] border border-brand-border shadow-xl max-w-sm w-full p-5 space-y-3.5 text-right font-almarai max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-brand-border">
              <h3 id="account-add-address-title" className="text-base font-extrabold text-brand-dark m-0">
                إضافة عنوان توصيل جديد
              </h3>
              <button
                type="button"
                onClick={() => setIsAddAddressOpen(false)}
                aria-label="إغلاق"
                className="w-9 h-9 rounded-[8px] text-brand-muted hover:text-brand-dark hover:bg-brand-bg flex items-center justify-center cursor-pointer border-0 bg-transparent"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleAddNewAddress} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-brand-dark block mb-1">تصنيف العنوان</label>
                  <select
                    value={newAddressLabel}
                    onChange={(e) => setNewAddressLabel(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 rounded-[8px] border border-brand-border bg-brand-surface text-xs sm:text-sm text-brand-dark focus:border-brand-primary focus:outline-none"
                  >
                    <option value="المنزل">المنزل</option>
                    <option value="العمل">العمل</option>
                    <option value="الأهل">بيت الأهل</option>
                    <option value="أخرى">أخرى</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-brand-dark block mb-1">المدينة بالوسطى</label>
                  <select
                    value={newAddressCity}
                    onChange={(e) => setNewAddressCity(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 rounded-[8px] border border-brand-border bg-brand-surface text-xs sm:text-sm text-brand-dark focus:border-brand-primary focus:outline-none"
                  >
                    <option value="دير البلح">دير البلح</option>
                    <option value="مخيم النصيرات">مخيم النصيرات</option>
                    <option value="الزوايدة">الزوايدة</option>
                    <option value="مخيم المغازي">مخيم المغازي</option>
                    <option value="مخيم البريج">مخيم البريج</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-brand-dark block mb-1">المنطقة أو الحي</label>
                <input
                  type="text"
                  value={newAddressArea}
                  onChange={(e) => setNewAddressArea(e.target.value)}
                  placeholder="مثال: البلد، مخيم 2، شارع السلام"
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-brand-surface text-sm text-brand-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-brand-dark block mb-1">تفاصيل الشارع والحي</label>
                <input
                  type="text"
                  value={newAddressDetails}
                  onChange={(e) => setNewAddressDetails(e.target.value)}
                  required
                  placeholder="مثال: شارع السلام، منطقة النخيل"
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-brand-surface text-sm text-brand-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-brand-dark block mb-1">أقرب معلم بارز للمندوب</label>
                <input
                  type="text"
                  value={newAddressLandmark}
                  onChange={(e) => setNewAddressLandmark(e.target.value)}
                  required
                  placeholder="مثال: بالقرب من ملعب الدرة"
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-brand-surface text-sm text-brand-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-brand-dark block mb-1">ملاحظة للمندوب</label>
                <input
                  type="text"
                  value={newAddressNotes}
                  onChange={(e) => setNewAddressNotes(e.target.value)}
                  placeholder="مثال: الطابق الثاني / الاتصال قبل الوصول"
                  className="w-full min-h-[44px] px-3 rounded-[8px] border border-brand-border bg-brand-surface text-sm text-brand-dark focus:border-brand-primary focus:outline-none"
                />
              </div>

              <label htmlFor="defaultCheck" className="flex items-center gap-2 pt-1 text-xs text-brand-dark cursor-pointer font-bold">
                <input
                  type="checkbox"
                  id="defaultCheck"
                  checked={newAddressIsDefault}
                  onChange={(e) => setNewAddressIsDefault(e.target.checked)}
                  className="rounded text-brand-primary focus:ring-brand-primary cursor-pointer"
                />
                <span>تعيين هذا العنوان كافتراضي</span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddAddressOpen(false)}
                  className="min-h-[44px] px-4 rounded-[8px] border border-brand-border bg-brand-surface text-xs sm:text-sm font-bold text-brand-dark hover:bg-brand-bg cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-[8px] bg-brand-primary hover:bg-brand-primary-hover text-white text-xs sm:text-sm font-bold cursor-pointer border-0"
                >
                  إضافة العنوان
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Logout Confirm Modal */}
      {isLogoutConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4" onClick={() => setIsLogoutConfirmOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-logout-title"
            className="bg-brand-surface rounded-[16px] border border-brand-border shadow-xl max-w-sm w-full p-5 space-y-4 text-right font-almarai"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 id="account-logout-title" className="text-base font-extrabold text-brand-dark m-0">
                تسجيل الخروج؟
              </h3>
              <p className="text-xs sm:text-sm text-brand-muted m-0 mt-1.5 leading-relaxed">
                ستحتاج لإعادة تسجيل الدخول للوصول إلى محفظتك وسجل شحناتك.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="min-h-[44px] px-4 rounded-[8px] bg-brand-surface border border-brand-border text-xs sm:text-sm font-bold text-brand-dark hover:bg-brand-bg cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="min-h-[44px] px-4 rounded-[8px] bg-brand-rose hover:opacity-90 text-white text-xs sm:text-sm font-bold cursor-pointer border-0"
              >
                تسجيل الخروج
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toastVisible && (
        <div className="fixed bottom-20 sm:bottom-8 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-[10px] bg-brand-dark text-white text-xs sm:text-sm font-bold shadow-md">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
