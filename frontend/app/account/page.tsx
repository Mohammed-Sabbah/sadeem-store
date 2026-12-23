'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAuth, type UserAddress } from '@/context/AuthContext';
import { useDeliveryAddress } from '@/context/DeliveryAddressContext';
import { authService } from '@/features/auth/services/auth.service';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { useUserWalletQuery } from '@/features/wallet/hooks/useUserWallet';
import { orderService, resolveParcelTotals } from '@/features/orders/services/order.service';
import type { BackendOrder } from '@/features/orders/types/order.types';
import { useToast } from '@/components/ui/toast';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { InstallButton } from '@/features/pwa/InstallProvider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import {
  IconCheck,
  IconChevronLeft,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconHeart,
  IconInfo,
  IconLock,
  IconLogOut,
  IconMapPin,
  IconPackage,
  IconPlus,
  IconRotateCcw,
  IconShoppingCart,
  IconStar,
  IconStore,
  IconTrash,
  IconUser,
  IconWallet,
} from '@/components/ui/icons';
import { SITE_BRAND } from '@/config/siteConfig';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';
import {
  resolveRegionAndCity,
} from '@/shared/lib/geolocation';

interface AddressItem {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  regionId: string;
  cityId: string;
  city: string;
  area: string;
  detailedAddress: string;
  coordinates?: { lat: number; lng: number };
  landmark: string;
  notes?: string;
  isDefault: boolean;
}

type ExpandableSection = 'addresses' | 'profile' | null;

function toProfileAddressPayload(list: AddressItem[], regions: Parameters<typeof resolveRegionAndCity>[2]): UserAddress[] {
  return list.map((a) => {
    const resolved = resolveRegionAndCity(a.regionId || a.area, a.cityId || a.city, regions);
    return {
      region: resolved.regionId,
      city: resolved.cityId,
      detailedAddress: a.detailedAddress,
      coordinates: a.coordinates || resolved.defaultCenter,
      isDefault: a.isDefault,
    };
  });
}

export default function AccountPage() {
  const { user, isAuthenticated, isLoading: authLoading, logout, updateUser } = useAuth();
  const { regions } = useRegionCatalog();
  const { openAddressModal } = useDeliveryAddress();
  const { totalItems } = useCart();
  const { totalWished } = useWishlist();
  const { data: walletData, isLoading: isLoadingWallet } = useUserWalletQuery({
    enabled: Boolean(isAuthenticated),
  });
  const { success: toastSuccess, error: toastError } = useToast();

  const [openSection, setOpenSection] = useState<ExpandableSection>(null);

  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [isAddAddressOpen, setIsAddAddressOpen] = useState(false);
  const [newAddressLabel, setNewAddressLabel] = useState('المنزل');
  const [newAddressRegion, setNewAddressRegion] = useState('');
  const [newAddressCity, setNewAddressCity] = useState('');
  const [newAddressArea, setNewAddressArea] = useState('');
  const [newAddressDetails, setNewAddressDetails] = useState('');
  const [newAddressLandmark, setNewAddressLandmark] = useState('');
  const [newAddressNotes, setNewAddressNotes] = useState('');
  const [newAddressIsDefault, setNewAddressIsDefault] = useState(false);

  useEffect(() => {
    if (!newAddressRegion && regions.length > 0) {
      setNewAddressRegion(regions[0].id);
      setNewAddressCity(regions[0].cities[0]?.id || '');
    }
  }, [regions, newAddressRegion]);

  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  const [userOrders, setUserOrders] = useState<BackendOrder[]>([]);
  const [ordersLoadedForUser, setOrdersLoadedForUser] = useState<string | null>(null);

  const addresses = useMemo<AddressItem[]>(() => {
    if (!user?.addresses || user.addresses.length === 0) return [];
    return user.addresses.map((a, idx) => {
      const resolved = resolveRegionAndCity(a.region || a.governorate, a.city, regions);
      return {
        id: a._id || `addr-${idx}`,
        label: a.label || 'المنزل',
        recipientName: user.name,
        phone: a.phone || user.phone || '',
        regionId: resolved.regionId,
        cityId: resolved.cityId,
        city: resolved.cityName,
        area: resolved.regionName,
        detailedAddress: a.detailedAddress,
        coordinates: a.coordinates || resolved.defaultCenter,
        landmark: a.landmark || 'وسط المدينة',
        notes: a.notes,
        isDefault: a.isDefault ?? idx === 0,
      };
    });
  }, [user, regions]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    let active = true;

    orderService
      .getCustomerOrders({ limit: 50 })
      .then((res) => {
        if (active && res.success && res.data && Array.isArray(res.data.orders)) {
          setUserOrders(res.data.orders);
        }
      })
      .catch(() => {
        if (active) setUserOrders([]);
      })
      .finally(() => {
        if (active) setOrdersLoadedForUser(user.id);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id]);

  const isLoadingOrders = Boolean(isAuthenticated && user?.id && ordersLoadedForUser !== user.id);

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
      const { subtotal, total } = resolveParcelTotals(ords, 0);
      const stores = Array.from(
        new Set(
          ords.map((ord) =>
            typeof ord.storeId === 'object' ? ord.storeId.name : 'متجر مشارك'
          )
        )
      );

      let stage: BackendOrder['status'] = 'pending';
      if (ords.every((ord) => ord.status === 'cancelled')) stage = 'cancelled';
      else if (ords.every((ord) => ord.status === 'delivered')) stage = 'delivered';
      else if (ords.some((ord) => ord.status === 'in_delivery')) stage = 'in_delivery';
      else if (ords.some((ord) => ord.status === 'collected')) stage = 'collected';
      else if (ords.some((ord) => ord.status === 'collecting')) stage = 'collecting';

      const statusBucket =
        stage === 'cancelled' ? 'cancelled' : stage === 'delivered' ? 'delivered' : 'pending';

      return {
        groupId,
        totalItems: totalItemsCount,
        subtotal,
        total,
        stores,
        stage,
        status: statusBucket,
      };
    });
  }, [userOrders]);

  const totalOrdersCount = groupedOrders.length;
  const activeOrders = groupedOrders.filter((g) => g.status === 'pending');

  const withdrawableBalance = walletData?.withdrawableBalance ?? user?.walletBalance ?? 0;
  const storeCreditBalance = walletData?.storeCreditBalance ?? 0;
  const currentBalance = walletData?.balance ?? withdrawableBalance + storeCreditBalance;

  const toggleSection = (section: Exclude<ExpandableSection, null>) => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const persistAddresses = async (nextList: AddressItem[], successMessage: string) => {
    const previousAddresses = user?.addresses || [];
    const payload = toProfileAddressPayload(nextList, regions);
    updateUser({ addresses: payload });
    try {
      const res = await authService.updateProfile({ addresses: payload });
      if (!res.success) {
        updateUser({ addresses: previousAddresses });
        toastError(res.message || 'تعذر مزامنة العناوين مع الخادم');
        return;
      }
      if (res.data?.user?.addresses) {
        updateUser({ addresses: res.data.user.addresses });
      }
      toastSuccess(successMessage);
    } catch {
      updateUser({ addresses: previousAddresses });
      toastError('تعذر مزامنة العناوين مع الخادم');
    }
  };

  const handleOpenEditProfile = () => {
    if (!user) return;
    setEditName(user.name);
    setIsEditProfileOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = editName.trim();
    if (trimmedName.length < 2) {
      toastError('الاسم الكامل يجب ألا يقل عن حرفين');
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await authService.updateProfile({
        name: trimmedName,
      });
      if (res.success && res.data?.user) {
        updateUser({
          name: res.data.user.name || trimmedName,
        });
        setIsEditProfileOpen(false);
        toastSuccess('تم تحديث بياناتك الشخصية');
      } else {
        toastError(res.message || 'تعذر تحديث البيانات');
      }
    } catch {
      toastError('تعذر الاتصال بالخادم لحفظ التعديلات');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    if (newPassword.length < 8 || !/^(?=.*[A-Za-z])(?=.*\d)/.test(newPassword)) {
      setPasswordError('كلمة المرور يجب أن تكون 8 خانات على الأقل وتحتوي على حرف ورقم');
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
      toastSuccess('تم تحديث كلمة المرور بنجاح');
    } catch {
      setPasswordError('تعذر الاتصال بالخادم، يرجى المحاولة لاحقاً');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleSetDefaultAddress = async (id: string) => {
    const nextList = addresses.map((a) => ({
      ...a,
      isDefault: a.id === id,
    }));
    await persistAddresses(nextList, 'تم تعيين العنوان الافتراضي للتوصيل');
  };

  const handleDeleteAddress = async (id: string) => {
    if (addresses.length <= 1) {
      toastError('يجب الاحتفاظ بعنوان واحد على الأقل');
      return;
    }
    const filtered = addresses.filter((a) => a.id !== id);
    if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {
      filtered[0] = { ...filtered[0], isDefault: true };
    }
    await persistAddresses(filtered, 'تم حذف العنوان');
  };

  const handleAddNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddressDetails.trim() || !newAddressLandmark.trim()) {
      toastError('يرجى كتابة الشارع وأقرب معلم بارز للمندوب');
      return;
    }

    const resolved = resolveRegionAndCity(newAddressRegion, newAddressCity, regions);
    const combinedDetailed = [
      newAddressArea.trim(),
      newAddressDetails.trim(),
      newAddressLandmark.trim() ? `بالقرب من ${newAddressLandmark.trim()}` : '',
    ]
      .filter(Boolean)
      .join('، ');

    if (combinedDetailed.length < 5) {
      toastError('يرجى كتابة عنوان تفصيلي أوضح (5 أحرف على الأقل)');
      return;
    }

    const shouldBeDefault = newAddressIsDefault || addresses.length === 0;
    const newAddr: AddressItem = {
      id: `addr-${Date.now()}`,
      label: newAddressLabel,
      recipientName: user?.name || 'العميل',
      phone: user?.phone || '',
      regionId: resolved.regionId,
      cityId: resolved.cityId,
      city: resolved.cityName,
      area: resolved.regionName,
      detailedAddress: combinedDetailed,
      coordinates: resolved.defaultCenter,
      landmark: newAddressLandmark.trim(),
      notes: newAddressNotes.trim(),
      isDefault: shouldBeDefault,
    };

    const nextList = shouldBeDefault
      ? [...addresses.map((a) => ({ ...a, isDefault: false })), newAddr]
      : [...addresses, newAddr];

    setIsAddAddressOpen(false);
    setNewAddressRegion(regions[0]?.id || '');
    setNewAddressCity(regions[0]?.cities[0]?.id || '');
    setNewAddressArea('');
    setNewAddressDetails('');
    setNewAddressLandmark('');
    setNewAddressNotes('');
    setNewAddressIsDefault(false);

    await persistAddresses(nextList, 'تمت إضافة العنوان الجديد');
  };

  const handleConfirmLogout = () => {
    setIsLogoutConfirmOpen(false);
    void logout();
    toastSuccess('تم تسجيل الخروج بنجاح');
  };

  if (authLoading) {
    return (
      <div className="min-h-[75vh] bg-[var(--brand-bg)] py-8 px-3.5 min-[801px]:px-6">
        <div className="max-w-[var(--container-max)] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-5 h-64 rounded-[22px] bg-white border border-[var(--brand-border)]" />
          <div className="lg:col-span-7 h-80 rounded-[22px] bg-white border border-[var(--brand-border)]" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] bg-[var(--brand-bg)] text-[var(--brand-dark)]">
      <main className="w-full max-w-[var(--container-max)] mx-auto px-3.5 min-[801px]:px-6 py-5 sm:py-8 pb-24 text-right">
        <Breadcrumbs items={[{ label: 'الرئيسية', href: '/' }, { label: 'حسابي' }]} className="mb-4" />
        {!isAuthenticated || !user ? (
          <div className="max-w-lg mx-auto py-8 space-y-4">
            <div className="rounded-[24px] bg-white border border-[var(--brand-border)] shadow-[0_8px_28px_rgba(13,18,48,0.06)] p-7 sm:p-10 text-center space-y-4">
              <span className="w-14 h-14 rounded-2xl [background:var(--sd-brand-gradient)] text-white inline-flex items-center justify-center mx-auto shadow-md">
                <IconUser size={26} aria-hidden="true" />
              </span>
              <h1 className="font-alexandria text-xl sm:text-2xl font-extrabold text-[var(--brand-dark)] m-0">
                حسابك في {SITE_BRAND.name}
              </h1>
              <p className="text-[13px] sm:text-sm text-[var(--brand-muted)] m-0 max-w-sm mx-auto leading-relaxed">
                سجّل دخولك لمتابعة الطلبات، إدارة عناوين التوصيل، والوصول لمحفظتك.
              </p>
              <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
                <Link
                  href="/auth/login?redirect=/account"
                  className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-extrabold transition-colors no-underline shadow-[var(--shadow-cta)]"
                >
                  تسجيل الدخول
                </Link>
                <Link
                  href="/auth/register?redirect=/account"
                  className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-dark)] hover:border-[var(--brand-primary)] text-sm font-bold transition-colors no-underline"
                >
                  حساب جديد
                </Link>
              </div>
              <InstallButton />
            </div>

            <div className="p-4 rounded-[22px] bg-white border border-[var(--brand-border)] shadow-[0_6px_22px_rgba(13,18,48,0.05)] flex items-center justify-between flex-wrap gap-3">
              <span className="text-[13px] font-bold text-[var(--brand-dark)]">
                السلة الحالية: <strong className="text-[var(--brand-primary-hover)] tabular-nums">{totalItems}</strong> أصناف
              </span>
              <div className="flex items-center gap-2">
                <Link
                  href="/cart"
                  className="inline-flex items-center min-h-[40px] px-4 rounded-full bg-[var(--brand-bg)] border border-[var(--brand-border)] text-xs font-bold text-[var(--brand-dark)] hover:border-[var(--brand-primary)] no-underline transition-colors"
                >
                  السلة
                </Link>
                <Link
                  href="/wishlist"
                  className="inline-flex items-center min-h-[40px] px-4 rounded-[var(--radius-btn)] bg-[var(--brand-bg)] border border-[var(--brand-border)] text-xs font-bold text-[var(--brand-dark)] hover:border-[var(--brand-primary)] no-underline transition-colors"
                >
                  المفضلة
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Compact Identity Header */}
            <header className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--brand-border)]">
              <div className="flex items-center gap-3.5 min-w-0">
                <span
                  className="w-12 h-12 rounded-2xl [background:var(--sd-brand-gradient)] border border-white/20 text-white font-alexandria text-lg font-bold grid place-items-center shrink-0 shadow-[var(--shadow-cta)]"
                  aria-hidden="true"
                >
                  {user.name.charAt(0)}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-[var(--brand-dark)] m-0 truncate">
                      {user.name}
                    </h1>
                    {user.role === 'merchant' && (
                      <Badge variant="primary" size="sm">
                        تاجر
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-[var(--brand-muted)] m-0 mt-0.5 truncate" dir="ltr">
                    <bdi dir="ltr">{user.phone}</bdi>
                  </p>
                </div>
              </div>

              {user.role === 'merchant' && (
                <Link
                  href="/merchant/dashboard"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[var(--radius-btn)] bg-white border border-[var(--brand-border)] hover:border-[var(--brand-primary)] text-xs font-bold text-[var(--brand-dark)] no-underline transition-colors"
                >
                  <IconStore size={15} className="text-[var(--brand-primary)]" aria-hidden="true" />
                  <span>لوحة التاجر</span>
                </Link>
              )}
            </header>

            {/* 2-Column Compact Account Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* START COLUMN (5 cols): Sadeem V6 Wallet Balance Card */}
              <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
                <section className="relative overflow-hidden rounded-[18px] [background:var(--sd-brand-gradient)] text-white shadow-[0_10px_28px_rgba(48,35,137,0.22)] p-[22px] space-y-5">
                  <div className="relative flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-white">
                      <span className="w-8 h-8 rounded-[11px] bg-white/15 flex items-center justify-center text-[#FFDC7A]">
                        <IconWallet size={16} aria-hidden="true" />
                      </span>
                      <span>محفظة {SITE_BRAND.name}</span>
                    </span>

                    <Link
                      href="/account/wallet"
                      className="inline-flex items-center gap-0.5 text-xs font-semibold text-white/85 hover:text-white hover:underline no-underline"
                    >
                      <span>عرض المحفظة</span>
                      <IconChevronLeft size={13} aria-hidden="true" />
                    </Link>
                  </div>

                  <div className="relative">
                    <span className="text-[11px] font-semibold text-[#E1DBFF] block">
                      الرصيد المتاح
                    </span>
                    <div className="flex items-baseline gap-1.5 mt-1">
                      <strong className="text-[30px] sm:text-[34px] font-extrabold text-white tabular-nums leading-tight">
                        {isLoadingWallet ? '...' : currentBalance.toFixed(2)}
                      </strong>
                      <span className="text-base font-bold text-[#FFCF59]">₪</span>
                    </div>
                    {storeCreditBalance > 0 && (
                      <span className="text-[11px] text-[#E1DBFF] block mt-1 tabular-nums">
                        قابل للسحب: {withdrawableBalance.toFixed(2)} ₪ · رصيد متاجر: {storeCreditBalance.toFixed(2)} ₪
                      </span>
                    )}
                  </div>

                  <div className="relative grid grid-cols-2 gap-2.5 pt-1">
                    <Link
                      href="/account/wallet?action=deposit"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-[14px] bg-white hover:bg-[#EFEFFD] text-[#3825B9] text-xs font-bold no-underline transition-colors"
                    >
                      <IconPlus size={14} aria-hidden="true" />
                      <span>شحن المحفظة</span>
                    </Link>
                    <Link
                      href="/account/wallet"
                      className="inline-flex items-center justify-center min-h-[40px] rounded-[14px] bg-white/15 hover:bg-white/24 text-white text-xs font-semibold no-underline transition-colors"
                    >
                      سجل الحركات
                    </Link>
                  </div>
                </section>

              </div>

              {/* END COLUMN (7 cols): Closed Settings-Style Menu List */}
              <div className="lg:col-span-7 space-y-5">
                {/* Group 1: Shopping */}
                <section aria-labelledby="acc-shopping-title" className="space-y-2">
                  <h2
                    id="acc-shopping-title"
                    className="text-xs font-extrabold text-[var(--brand-muted)] px-1 m-0"
                  >
                    التسوّق والطلبات
                  </h2>
                  <div className="rounded-2xl bg-white border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] divide-y divide-[var(--brand-border)] overflow-hidden">
                    <Link
                      href="/orders"
                      className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-[var(--brand-bg)] transition-colors no-underline text-[var(--brand-dark)]"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
                          <IconPackage size={17} aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <strong className="text-[13px] sm:text-sm font-bold block">طلباتي</strong>
                          <small className="text-xs text-[var(--brand-muted)] block">
                            {isLoadingOrders
                              ? 'جارٍ التحميل...'
                              : activeOrders.length > 0
                              ? `${activeOrders.length} قيد التنفيذ · إجمالي ${totalOrdersCount}`
                              : `سجل الطلبات والتتبع (${totalOrdersCount})`}
                          </small>
                        </span>
                      </span>
                      <IconChevronLeft size={16} className="text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
                    </Link>

                    <Link
                      href="/cart"
                      className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-[var(--brand-bg)] transition-colors no-underline text-[var(--brand-dark)]"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
                          <IconShoppingCart size={17} aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <strong className="text-[13px] sm:text-sm font-bold block">سلة المشتريات</strong>
                          <small className="text-xs text-[var(--brand-muted)] block tabular-nums">
                            {totalItems} أصناف حالياً
                          </small>
                        </span>
                      </span>
                      <IconChevronLeft size={16} className="text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
                    </Link>

                    <Link
                      href="/wishlist"
                      className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-[var(--brand-bg)] transition-colors no-underline text-[var(--brand-dark)]"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
                          <IconHeart size={17} aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <strong className="text-[13px] sm:text-sm font-bold block">المفضلة</strong>
                          <small className="text-xs text-[var(--brand-muted)] block tabular-nums">
                            {totalWished} منتجات محفوظة
                          </small>
                        </span>
                      </span>
                      <IconChevronLeft size={16} className="text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
                    </Link>

                    {user.role === 'customer' && (
                      <Link
                        href="/account/reviews"
                        className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-[var(--brand-bg)] transition-colors no-underline text-[var(--brand-dark)]"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
                            <IconStar size={17} aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <strong className="text-[13px] sm:text-sm font-bold block">تقييماتي</strong>
                            <small className="text-xs text-[var(--brand-muted)] block">
                              قيّم المنتجات التي استلمتها وأدر مراجعاتك
                            </small>
                          </span>
                        </span>
                        <IconChevronLeft size={16} className="text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </section>

                {/* Group 2: Closed Expandable Account & Security Menu */}
                <section aria-labelledby="acc-manage-title" className="space-y-2">
                  <h2
                    id="acc-manage-title"
                    className="text-xs font-extrabold text-[var(--brand-muted)] px-1 m-0"
                  >
                    إدارة الحساب والأمان
                  </h2>
                  <div className="rounded-2xl bg-white border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] divide-y divide-[var(--brand-border)] overflow-hidden">
                    {/* 1. Delivery Addresses (Closed by default, expands smoothly on click) */}
                    <div>
                      <button
                        type="button"
                        aria-expanded={openSection === 'addresses'}
                        onClick={() => toggleSection('addresses')}
                        className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-transparent hover:bg-[var(--brand-bg)] border-0 cursor-pointer text-start transition-colors text-[var(--brand-dark)]"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
                            <IconMapPin size={17} aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <strong className="text-[13px] sm:text-sm font-bold block">عناوين التوصيل</strong>
                            <small className="text-xs text-[var(--brand-muted)] block">
                              {addresses.length} عناوين محفوظة
                            </small>
                          </span>
                        </span>
                        <IconChevronLeft
                          size={16}
                          className={`text-[var(--brand-muted)] shrink-0 transition-transform duration-200 ${
                            openSection === 'addresses' ? '-rotate-90 text-[var(--brand-primary)]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {openSection === 'addresses' && (
                        <div className="px-4 sm:px-5 pb-4 pt-3 bg-[var(--brand-bg)]/55 border-t border-[var(--brand-border)] space-y-2.5">
                          {addresses.length === 0 ? (
                            <p className="text-xs text-[var(--brand-muted)] m-0 py-1">
                              لا توجد عناوين محفوظة حالياً.
                            </p>
                          ) : (
                            addresses.map((addr) => (
                              <div
                                key={addr.id}
                                className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                                  addr.isDefault
                                    ? 'bg-[var(--brand-primary-soft)] border-[var(--brand-primary-border)]'
                                    : 'bg-white border-[var(--brand-border)]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <strong className="text-[13px] font-bold text-[var(--brand-dark)]">
                                    {addr.label} · {addr.city}
                                  </strong>
                                  {addr.isDefault && (
                                    <Badge variant="primary" size="sm">
                                      <IconCheck size={11} aria-hidden="true" />
                                      <span>افتراضي</span>
                                    </Badge>
                                  )}
                                </div>
                                <p className="m-0 text-[var(--brand-muted)] leading-relaxed">
                                  {addr.area} — {addr.detailedAddress} ({addr.landmark})
                                </p>
                                <div className="flex items-center justify-between pt-1">
                                  {!addr.isDefault ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleSetDefaultAddress(addr.id)}
                                      className="text-xs font-bold text-[var(--brand-primary)] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                                    >
                                      تعيين كافتراضي
                                    </button>
                                  ) : (
                                    <span />
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteAddress(addr.id)}
                                    aria-label={`حذف عنوان ${addr.label}`}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-rose)] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                                  >
                                    <IconTrash size={13} aria-hidden="true" />
                                    <span>حذف</span>
                                  </button>
                                </div>
                              </div>
                            ))
                          )}

                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openAddressModal('add')}
                            className="w-full bg-white"
                          >
                            <IconPlus size={14} aria-hidden="true" />
                            <span>إضافة عنوان جديد</span>
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* 2. Personal Details (Closed by default, expands on click) */}
                    <div>
                      <button
                        type="button"
                        aria-expanded={openSection === 'profile'}
                        onClick={() => toggleSection('profile')}
                        className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-transparent hover:bg-[var(--brand-bg)] border-0 cursor-pointer text-start transition-colors text-[var(--brand-dark)]"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
                            <IconUser size={17} aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <strong className="text-[13px] sm:text-sm font-bold block">البيانات الشخصية</strong>
                            <small className="text-xs text-[var(--brand-muted)] block truncate">
                              {user.name}
                            </small>
                          </span>
                        </span>
                        <IconChevronLeft
                          size={16}
                          className={`text-[var(--brand-muted)] shrink-0 transition-transform duration-200 ${
                            openSection === 'profile' ? '-rotate-90 text-[var(--brand-primary)]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {openSection === 'profile' && (
                        <div className="px-4 sm:px-5 pb-4 pt-2 bg-[var(--brand-bg)]/55 border-t border-[var(--brand-border)] space-y-3">
                          <dl className="m-0 text-[13px] divide-y divide-[var(--brand-border)]">
                            <div className="flex justify-between gap-3 py-2.5">
                              <dt className="text-[var(--brand-muted)]">الاسم</dt>
                              <dd className="m-0 font-bold text-[var(--brand-dark)]">{user.name}</dd>
                            </div>
                            <div className="flex justify-between gap-3 py-2.5">
                              <dt className="text-[var(--brand-muted)]">رقم الجوال</dt>
                              <dd className="m-0 font-mono font-bold text-[var(--brand-dark)]" dir="ltr">
                                {user.phone || 'غير مسجل'}
                              </dd>
                            </div>
                          </dl>

                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={handleOpenEditProfile}
                            className="bg-white"
                          >
                            <IconEdit size={14} aria-hidden="true" />
                            <span>تعديل البيانات</span>
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* 3. Security & Password (Opens BottomSheet directly) */}
                    <button
                      type="button"
                      onClick={() => {
                        setPasswordError('');
                        setIsPasswordModalOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-transparent hover:bg-[var(--brand-bg)] border-0 cursor-pointer text-start transition-colors text-[var(--brand-dark)]"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
                          <IconLock size={17} aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <strong className="text-[13px] sm:text-sm font-bold block">الأمان وكلمة المرور</strong>
                          <small className="text-xs text-[var(--brand-muted)] block">
                            تحديث كلمة المرور الخاصة بحسابك
                          </small>
                        </span>
                      </span>
                      <IconChevronLeft size={16} className="text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                </section>

                {/* Group 3: Support & Policies + Logout */}
                <section aria-labelledby="acc-support-title" className="space-y-2">
                  <h2
                    id="acc-support-title"
                    className="text-xs font-extrabold text-[var(--brand-muted)] px-1 m-0"
                  >
                    الدعم والسياسات
                  </h2>
                  <div className="rounded-2xl bg-white border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] divide-y divide-[var(--brand-border)] overflow-hidden">
                    <Link
                      href="/returns"
                      className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-[var(--brand-bg)] transition-colors no-underline text-[var(--brand-dark)]"
                    >
                      <span className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
                          <IconRotateCcw size={17} aria-hidden="true" />
                        </span>
                        <strong className="text-[13px] sm:text-sm font-bold">سياسة الاستبدال والاسترجاع</strong>
                      </span>
                      <IconChevronLeft size={16} className="text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
                    </Link>

                    <Link
                      href="/policy"
                      className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-[var(--brand-bg)] transition-colors no-underline text-[var(--brand-dark)]"
                    >
                      <span className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
                          <IconInfo size={17} aria-hidden="true" />
                        </span>
                        <strong className="text-[13px] sm:text-sm font-bold">الشروط والضمان الميداني</strong>
                      </span>
                      <IconChevronLeft size={16} className="text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
                    </Link>

                    <InstallButton />
                    <button
                      type="button"
                      onClick={() => setIsLogoutConfirmOpen(true)}
                      className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-transparent hover:bg-[var(--brand-rose-soft)]/50 border-0 cursor-pointer text-start transition-colors text-[var(--brand-rose)]"
                    >
                      <span className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-xl bg-[var(--brand-rose-soft)] grid place-items-center shrink-0">
                          <IconLogOut size={17} aria-hidden="true" />
                        </span>
                        <strong className="text-[13px] sm:text-sm font-bold">تسجيل الخروج</strong>
                      </span>
                      <IconChevronLeft size={16} aria-hidden="true" />
                    </button>
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Edit Profile BottomSheet */}
      <BottomSheet
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        title="تعديل البيانات الشخصية"
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setIsEditProfileOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" form="edit-profile-form" size="sm" isLoading={isSavingProfile}>
              حفظ التعديلات
            </Button>
          </div>
        }
      >
        <form id="edit-profile-form" onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label htmlFor="acc-edit-name" className="text-xs font-bold text-[var(--brand-dark)] block mb-1.5">
              الاسم الكامل
            </label>
            <input
              id="acc-edit-name"
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              className="w-full h-11 px-3.5 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="acc-edit-phone" className="text-xs font-bold text-[var(--brand-dark)] block mb-1.5">
              رقم الجوال (لتسجيل الدخول)
            </label>
            <input
              id="acc-edit-phone"
              type="tel"
              value={user?.phone || ''}
              readOnly
              disabled
              dir="ltr"
              className="w-full h-11 px-3.5 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)]/60 text-sm font-mono text-[var(--brand-muted)] cursor-not-allowed"
            />
            <p className="text-[11px] text-[var(--brand-muted)] mt-1 mb-0">
              رقم الجوال مرتبط بتسجيل الدخول ولا يمكن تعديله من هنا. يمكنك تحديد رقم مختلف عند إتمام الطلب.
            </p>
          </div>
        </form>
      </BottomSheet>

      {/* Change Password BottomSheet */}
      <BottomSheet
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        title="تغيير كلمة المرور"
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setIsPasswordModalOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" form="change-password-form" size="sm" isLoading={isChangingPassword}>
              تحديث كلمة المرور
            </Button>
          </div>
        }
      >
        <form id="change-password-form" onSubmit={handleChangePassword} className="space-y-3.5">
          {passwordError && (
            <div className="p-3 rounded-xl bg-[var(--brand-rose-soft)] border border-[var(--brand-rose-border)] text-[var(--brand-rose)] text-xs font-bold">
              {passwordError}
            </div>
          )}

          <div>
            <label htmlFor="acc-cur-pw" className="text-xs font-bold text-[var(--brand-dark)] block mb-1.5">
              كلمة المرور الحالية
            </label>
            <div className="relative">
              <input
                id="acc-cur-pw"
                type={showCurrentPassword ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full h-11 pr-3.5 pl-10 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword((v) => !v)}
                aria-label={showCurrentPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--brand-muted)] hover:text-[var(--brand-dark)] bg-transparent border-0 p-1 cursor-pointer"
              >
                {showCurrentPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="acc-new-pw" className="text-xs font-bold text-[var(--brand-dark)] block mb-1.5">
              كلمة المرور الجديدة (8 خانات على الأقل)
            </label>
            <div className="relative">
              <input
                id="acc-new-pw"
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                placeholder="••••••••"
                className="w-full h-11 pr-3.5 pl-10 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                aria-label={showNewPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--brand-muted)] hover:text-[var(--brand-dark)] bg-transparent border-0 p-1 cursor-pointer"
              >
                {showNewPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="acc-conf-pw" className="text-xs font-bold text-[var(--brand-dark)] block mb-1.5">
              تأكيد كلمة المرور الجديدة
            </label>
            <input
              id="acc-conf-pw"
              type={showNewPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              placeholder="••••••••"
              className="w-full h-11 px-3.5 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>
        </form>
      </BottomSheet>

      {/* Add Address BottomSheet */}
      <BottomSheet
        isOpen={isAddAddressOpen}
        onClose={() => setIsAddAddressOpen(false)}
        title="إضافة عنوان توصيل جديد"
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setIsAddAddressOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" form="add-address-form" size="sm">
              إضافة العنوان
            </Button>
          </div>
        }
      >
        <form id="add-address-form" onSubmit={handleAddNewAddress} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="addr-label" className="text-xs font-bold text-[var(--brand-dark)] block mb-1">
                التصنيف
              </label>
              <select
                id="addr-label"
                value={newAddressLabel}
                onChange={(e) => setNewAddressLabel(e.target.value)}
                className="w-full h-11 px-2.5 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-xs sm:text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
              >
                <option value="المنزل">المنزل</option>
                <option value="العمل">العمل</option>
                <option value="الأهل">بيت الأهل</option>
                <option value="أخرى">أخرى</option>
              </select>
            </div>

            <div>
              <label htmlFor="addr-region" className="text-xs font-bold text-[var(--brand-dark)] block mb-1">
                المحافظة
              </label>
              <select
                id="addr-region"
                value={newAddressRegion}
                onChange={(e) => {
                  const nextRegionId = e.target.value;
                  setNewAddressRegion(nextRegionId);
                    const gov = regions.find((region) => region.id === nextRegionId);
                    if (!gov) return;
                  setNewAddressCity(gov.cities[0].id);
                }}
                className="w-full h-11 px-2.5 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-xs sm:text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
              >
                {regions.map((gov) => (
                    <option key={gov.id} value={gov.id}>
                      {gov.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label htmlFor="addr-city" className="text-xs font-bold text-[var(--brand-dark)] block mb-1">
                المدينة / المخيم
              </label>
              <select
                id="addr-city"
                value={newAddressCity}
                onChange={(e) => setNewAddressCity(e.target.value)}
                className="w-full h-11 px-2.5 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-xs sm:text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
              >
                {(regions.find((region) => region.id === newAddressRegion)?.cities || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="addr-area" className="text-xs font-bold text-[var(--brand-dark)] block mb-1">
              المنطقة أو الحي
            </label>
            <input
              id="addr-area"
              type="text"
              value={newAddressArea}
              onChange={(e) => setNewAddressArea(e.target.value)}
              placeholder="مثال: البلد، مخيم 2، شارع السلام"
              className="w-full h-11 px-3 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="addr-details" className="text-xs font-bold text-[var(--brand-dark)] block mb-1">
              تفاصيل الشارع والعقار
            </label>
            <input
              id="addr-details"
              type="text"
              value={newAddressDetails}
              onChange={(e) => setNewAddressDetails(e.target.value)}
              required
              placeholder="مثال: شارع السلام، بناية النخيل"
              className="w-full h-11 px-3 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="addr-landmark" className="text-xs font-bold text-[var(--brand-dark)] block mb-1">
              أقرب معلم بارز للمندوب
            </label>
            <input
              id="addr-landmark"
              type="text"
              value={newAddressLandmark}
              onChange={(e) => setNewAddressLandmark(e.target.value)}
              required
              placeholder="مثال: بالقرب من ملعب الدرة"
              className="w-full h-11 px-3 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="addr-notes" className="text-xs font-bold text-[var(--brand-dark)] block mb-1">
              ملاحظة للمندوب (اختياري)
            </label>
            <input
              id="addr-notes"
              type="text"
              value={newAddressNotes}
              onChange={(e) => setNewAddressNotes(e.target.value)}
              placeholder="مثال: الطابق الثاني / الاتصال قبل الوصول"
              className="w-full h-11 px-3 rounded-[var(--radius-btn)] border border-[var(--brand-border)] bg-[var(--brand-bg)] text-sm text-[var(--brand-dark)] focus:bg-white focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>

          <label
            htmlFor="defaultCheck"
            className="flex items-center gap-2 pt-1 text-xs text-[var(--brand-dark)] cursor-pointer font-bold"
          >
            <input
              type="checkbox"
              id="defaultCheck"
              checked={newAddressIsDefault}
              onChange={(e) => setNewAddressIsDefault(e.target.checked)}
              className="rounded text-[var(--brand-primary)] focus:ring-[var(--brand-primary)] cursor-pointer"
            />
            <span>تعيين هذا العنوان كافتراضي</span>
          </label>
        </form>
      </BottomSheet>

      {/* Logout Confirm BottomSheet */}
      <BottomSheet
        isOpen={isLogoutConfirmOpen}
        onClose={() => setIsLogoutConfirmOpen(false)}
        title="تسجيل الخروج؟"
        description="ستحتاج لإعادة تسجيل الدخول للوصول إلى محفظتك وسجل شحناتك."
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setIsLogoutConfirmOpen(false)}>
              إلغاء
            </Button>
            <Button variant="danger" size="sm" onClick={handleConfirmLogout}>
              تسجيل الخروج
            </Button>
          </div>
        }
      >
        <div className="text-xs text-[var(--brand-muted)]">
          تأكد من حفظ أي تعديلات قبل المتابعة.
        </div>
      </BottomSheet>
    </div>
  );
}
