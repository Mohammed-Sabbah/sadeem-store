'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { authService } from '@/features/auth/services/auth.service';
import { orderService } from '@/features/orders/services/order.service';
import { resolveRegionAndCity, normalizePhoneDigits } from '@/shared/lib/geolocation';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { IconCheck, IconPlus } from '@/components/ui/icons';
import {
  HybridAddressPicker,
  type AddressFormData,
} from '@/features/checkout/components/HybridAddressPicker';

export interface SavedDeliveryAddress {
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

function storageKeyAddresses(ownerKey: string) {
  return `sadeem_delivery_addresses:${ownerKey}`;
}

function storageKeySelected(ownerKey: string) {
  return `sadeem_selected_address:${ownerKey}`;
}

function readStoredAddresses(ownerKey: string): SavedDeliveryAddress[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(storageKeyAddresses(ownerKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedDeliveryAddress[]) : [];
  } catch {
    return [];
  }
}

function readStoredSelectedId(ownerKey: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(storageKeySelected(ownerKey)) || '';
  } catch {
    return '';
  }
}

import type { CheckoutTotals } from '@/features/orders/types/order.types';
import type { CalculateOrderTotalPayload } from '@/features/orders/services/order.service';

interface DeliveryAddressContextValue {
  checkoutQuote: { totals: CheckoutTotals; payload: CalculateOrderTotalPayload } | null;
  savedAddresses: SavedDeliveryAddress[];
  selectedAddress: SavedDeliveryAddress | null;
  selectAddress: (id: string) => void;
  addAddress: (addr: SavedDeliveryAddress) => void;
  deliveryFee: number | null;
  isCalculatingFee: boolean;
  feeCalcError: string | null;
  retryFeeCalculation: () => void;
  openAddressModal: (mode?: 'list' | 'add') => void;
  closeAddressModal: () => void;
}

const DeliveryAddressContext = createContext<DeliveryAddressContextValue | undefined>(undefined);

export function DeliveryAddressProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, updateUser } = useAuth();
  const { items, revision, subtotal } = useCart();
  const { regions } = useRegionCatalog();
  const ownerKey = user?.id || 'guest';

  const [addedByOwner, setAddedByOwner] = useState<Record<string, SavedDeliveryAddress[]>>({});
  const [selectedByOwner, setSelectedByOwner] = useState<Record<string, string>>({});

  // Hydrate persisted custom addresses & selection once per ownerKey on client
  const hydratedOwnerRef = useRef<string>('');
  useEffect(() => {
    if (hydratedOwnerRef.current === ownerKey) return;
    hydratedOwnerRef.current = ownerKey;
    const storedAddrs = readStoredAddresses(ownerKey);
    const storedSel = readStoredSelectedId(ownerKey);
    const timer = window.setTimeout(() => {
      if (storedAddrs.length > 0) {
        setAddedByOwner((prev) => ({ ...prev, [ownerKey]: storedAddrs }));
      }
      if (storedSel) {
        setSelectedByOwner((prev) => ({ ...prev, [ownerKey]: storedSel }));
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ownerKey]);

  const userAddresses = useMemo<SavedDeliveryAddress[]>(() => {
    if (!user) return [];
    if (user.addresses && user.addresses.length > 0) {
      return user.addresses.map((a, idx) => {
        const resolved = resolveRegionAndCity(a.region || a.governorate, a.city, regions);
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
      const resolved = resolveRegionAndCity('', user.city, regions);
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
  }, [user, regions]);

  const addedAddresses = useMemo(
    () => addedByOwner[ownerKey] || [],
    [addedByOwner, ownerKey]
  );

  const savedAddresses = useMemo(() => {
    const merged: SavedDeliveryAddress[] = [...addedAddresses];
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

  const manualAddressId = selectedByOwner[ownerKey] || '';
  const selectedAddress = useMemo(() => {
    if (savedAddresses.length === 0) return null;
    if (manualAddressId) {
      const match = savedAddresses.find((a) => a.id === manualAddressId);
      if (match) return match;
    }
    return savedAddresses.find((a) => a.isDefault) || savedAddresses[0] || null;
  }, [savedAddresses, manualAddressId]);

  const selectAddress = useCallback(
    (id: string) => {
      setSelectedByOwner((prev) => ({ ...prev, [ownerKey]: id }));
      try {
        localStorage.setItem(storageKeySelected(ownerKey), id);
      } catch {
        // Ignore storage errors
      }
    },
    [ownerKey]
  );

  const addAddress = useCallback(
    (addr: SavedDeliveryAddress) => {
      const currentAdded = addedByOwner[ownerKey] || [];
      const nextList = [addr, ...currentAdded];

      // Profile addresses only store location. Keep recipient details in the local list.
      setAddedByOwner((prev) => ({ ...prev, [ownerKey]: nextList }));
      try {
        localStorage.setItem(storageKeyAddresses(ownerKey), JSON.stringify(nextList));
      } catch {
        // Ignore storage errors
      }
      selectAddress(addr.id);

      if (isAuthenticated && user) {
        const mergedForProfile = [...nextList, ...userAddresses];
        const seen = new Set<string>();
        const payload = mergedForProfile
          .filter((a) => {
            const sig = `${a.governorateId}:${a.cityId}:${a.details.trim()}`;
            if (seen.has(sig)) return false;
            seen.add(sig);
            return true;
          })
          .map((a, idx) => ({
            region: a.governorateId,
            city: a.cityId,
            detailedAddress: a.details,
            coordinates: a.coordinates || resolveRegionAndCity(a.governorateId, a.cityId, regions).defaultCenter,
            isDefault: idx === 0,
          }));

        void authService.updateProfile({ addresses: payload }).then((res) => {
          if (res.success && res.data?.user) {
            updateUser({ addresses: res.data.user.addresses || payload });
          }
        }).catch(() => {});
      }
    },
    [addedByOwner, ownerKey, selectAddress, isAuthenticated, user, userAddresses, updateUser, regions]
  );

  // Build valid order items payload for backend calculate-total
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
    if (!selectedAddress || validOrderItems.length === 0) return '';
    return JSON.stringify({
      items: validOrderItems, ownerKey, revision, subtotal,
      region: selectedAddress.governorateId,
      city: selectedAddress.cityId,
      coordinates: selectedAddress.coordinates,
    });
  }, [selectedAddress, validOrderItems, ownerKey, revision, subtotal]);

  const [calculatedFee, setCalculatedFee] = useState<{
    key: string;
    totals: CheckoutTotals;
    payload: CalculateOrderTotalPayload;
  } | null>(null);
  const [isCalculatingFee, setIsCalculatingFee] = useState(false);
  const [feeCalcError, setFeeCalcError] = useState<string | null>(null);
  const [feeRetryNonce, setFeeRetryNonce] = useState(0);
  const lastFeeKeyRef = useRef<string>('');

  const retryFeeCalculation = useCallback(() => {
    lastFeeKeyRef.current = '';
    setFeeRetryNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !selectedAddress || validOrderItems.length === 0 || !feeCalculationKey) {
      lastFeeKeyRef.current = '';
      return;
    }

    const requestSig = `${feeCalculationKey}#${feeRetryNonce}`;
    if (lastFeeKeyRef.current === requestSig) return;

    let active = true;
    const timer = window.setTimeout(() => {
      lastFeeKeyRef.current = requestSig;
      setIsCalculatingFee(true);
      setFeeCalcError(null);

      const payload = {
          items: validOrderItems,
          deliveryAddress: {
            region: selectedAddress.governorateId,
            city: selectedAddress.cityId,
            ...(selectedAddress.coordinates
              ? { coordinates: selectedAddress.coordinates }
              : {}),
          },
        };
      orderService.calculateOrderTotal(payload)
        .then((res) => {
          if (!active) return;
          if (res.success && res.data?.totals && typeof res.data.totals.deliveryFee === 'number') {
            setFeeCalcError(null);
            setCalculatedFee({ key: feeCalculationKey, totals: res.data.totals, payload });
          } else {
            lastFeeKeyRef.current = '';
            setFeeCalcError(res.message || 'تعذر احتساب أجرة التوصيل من الخادم');
          }
        })
        .catch(() => {
          if (!active) return;
          lastFeeKeyRef.current = '';
          setFeeCalcError('تعذر الاتصال بالخادم لاحتساب أجرة التوصيل');
        })
        .finally(() => {
          if (active) setIsCalculatingFee(false);
        });
    }, 150);

    return () => {
      active = false;
      if (lastFeeKeyRef.current === requestSig) lastFeeKeyRef.current = '';
      window.clearTimeout(timer);
    };
  }, [isAuthenticated, selectedAddress, validOrderItems, feeCalculationKey, feeRetryNonce]);

  const checkoutQuote = selectedAddress && calculatedFee?.key === feeCalculationKey ? calculatedFee : null;
  const deliveryFee = checkoutQuote?.totals.deliveryFee ?? null;

  // Shared Address Modal state
  const [addressDrawerOpen, setAddressDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'list' | 'add'>('list');
  const [isOnboardingPrompt, setIsOnboardingPrompt] = useState(false);
  const [pickerData, setPickerData] = useState<AddressFormData | null>(null);
  const [addressFormError, setAddressFormError] = useState<string | null>(null);

  // Trigger optional first-time address prompt right after customer registration/verification
  useEffect(() => {
    if (!isAuthenticated || !user || savedAddresses.length > 0) return;
    if (typeof window === 'undefined') return;
    try {
      const shouldPrompt = window.sessionStorage.getItem('sadeem_prompt_address_once') === '1';
      if (!shouldPrompt) return;
      window.sessionStorage.removeItem('sadeem_prompt_address_once');
      const timer = window.setTimeout(() => {
        setIsOnboardingPrompt(true);
        setAddressFormError(null);
        setDrawerMode('add');
        setAddressDrawerOpen(true);
      }, 250);
      return () => window.clearTimeout(timer);
    } catch {
      // Ignore sessionStorage errors
    }
  }, [isAuthenticated, user, savedAddresses.length]);

  const openAddressModal = useCallback(
    (mode?: 'list' | 'add') => {
      setIsOnboardingPrompt(false);
      setAddressFormError(null);
      setDrawerMode(mode || (savedAddresses.length > 0 ? 'list' : 'add'));
      setAddressDrawerOpen(true);
    },
    [savedAddresses.length]
  );

  const closeAddressModal = useCallback(() => {
    setIsOnboardingPrompt(false);
    setAddressDrawerOpen(false);
  }, []);

  const handleSaveNewAddress = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAddressFormError(null);
    if (!regions.some((region) => region.cities?.length)) {
      setAddressFormError('تعذر تحميل قائمة المحافظات والمدن. يرجى المحاولة مرة أخرى قبل حفظ العنوان.');
      return;
    }

    if (!pickerData || !pickerData.recipientName.trim()) {
      setAddressFormError('يرجى إدخال الاسم الكامل للمستلم');
      return;
    }

    const selectedRegion = regions.find((region) => region.id === pickerData.governorateId);
    if (!selectedRegion?.cities?.some((city) => city.id === pickerData.cityId)) {
      setAddressFormError('يرجى تحديد المحافظة والمدينة من القوائم.');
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

    const resolved = resolveRegionAndCity(pickerData.governorateId, pickerData.cityId, regions);

    const newAddr: SavedDeliveryAddress = {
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

    addAddress(newAddr);
    setAddressDrawerOpen(false);
    setDrawerMode('list');
  };

  return (
    <DeliveryAddressContext.Provider
      value={{
        savedAddresses,
        selectedAddress,
        selectAddress,
        addAddress,
        deliveryFee,
        checkoutQuote,
        isCalculatingFee,
        feeCalcError,
        retryFeeCalculation,
        openAddressModal,
        closeAddressModal,
      }}
    >
      {children}

      <BottomSheet
        isOpen={addressDrawerOpen}
        onClose={closeAddressModal}
        title={
          isOnboardingPrompt
            ? 'حدّد عنوان التوصيل (اختياري)'
            : drawerMode === 'add'
            ? 'إضافة عنوان توصيل جديد'
            : 'عناوين التوصيل'
        }
        description={
          isOnboardingPrompt
            ? 'مرحباً بك في سَدِيم! حدّد عنوانك على الخريطة لحساب التوصيل تلقائياً، أو تخطَّ هذه الخطوة وتصفح المتجر.'
            : undefined
        }
      >
        {drawerMode === 'list' ? (
          <div className="flex flex-col gap-3.5 text-right">
            <p className="m-0 text-[13px] text-[var(--brand-muted)] leading-relaxed">
              اختر عنوان التوصيل لطلبك الحالي:
            </p>

            <div className="space-y-2.5">
              {savedAddresses.map((addr) => {
                const isSelected = selectedAddress?.id === addr.id;
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      selectAddress(addr.id);
                      closeAddressModal();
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
              }}
              onAddressChange={setPickerData}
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
              {isOnboardingPrompt ? (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={closeAddressModal}
                >
                  تخطي وتصفح المتجر
                </Button>
              ) : (
                savedAddresses.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={() => setDrawerMode('list')}
                  >
                    رجوع
                  </Button>
                )
              )}
            </div>
          </form>
        )}
      </BottomSheet>
    </DeliveryAddressContext.Provider>
  );
}

export function useDeliveryAddress() {
  const ctx = useContext(DeliveryAddressContext);
  if (!ctx) {
    throw new Error('useDeliveryAddress must be used within a DeliveryAddressProvider');
  }
  return ctx;
}
