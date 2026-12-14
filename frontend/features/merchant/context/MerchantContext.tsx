'use client';

import React, { createContext, useContext, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { useMerchantProfileQuery } from '../queries/useMerchantQueries';
import { useMerchantKeys } from '../queries/useMerchantKeys';
import { merchantService } from '../services/merchant.service';
import type { StoreProfile } from '../types/merchant.types';

interface MerchantContextValue {
  store: StoreProfile | null;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isDrawerOpen: boolean;
  setIsDrawerOpen: (open: boolean) => void;
  drawerTriggerRef: React.RefObject<HTMLButtonElement | null>;
  isTogglingStoreStatus: boolean;
  handleToggleStoreStatus: () => Promise<void>;
  refreshData: () => Promise<void>;
}

const MerchantContext = createContext<MerchantContextValue | null>(null);

export function MerchantProvider({ children }: { children: React.ReactNode }) {
  const { keys: merchantKeys, isCurrent } = useMerchantKeys();
  const queryClient = useQueryClient();
  const toast = useToast();
  const profileQuery = useMerchantProfileQuery();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const drawerTriggerRef = useRef<HTMLButtonElement | null>(null);

  const store = profileQuery.data ?? null;

  const toggleStoreStatusMutation = useMutation({
    mutationFn: async (nextStatus: 'active' | 'inActive') => {
      const res = await merchantService.toggleStoreStatus(nextStatus);
      if (!res.success || !res.data) {
        throw new Error(res.message || 'تعذر تغيير حالة المتجر، حاول مجدداً');
      }
      return res.data;
    },
    onSuccess: (updatedStore) => {
      if (!isCurrent()) return;
      queryClient.setQueryData(merchantKeys.profile(), updatedStore);
      void queryClient.invalidateQueries({ queryKey: merchantKeys.profile() });
    },
  });

  const handleToggleStoreStatus = async () => {
    if (!store || toggleStoreStatusMutation.isPending) return;
    const currentlyPaused = Boolean(store.isTemporarilyPaused);
    const nextStatus = currentlyPaused ? 'active' : 'inActive';
    try {
      await toggleStoreStatusMutation.mutateAsync(nextStatus);
      if (!isCurrent()) return;
      toast.trust(
        nextStatus === 'active' ? 'تم فتح المتجر' : 'تم إيقاف المتجر مؤقتاً',
        nextStatus === 'active' ? 'تم فتح المتجر لاستقبال الطلبات.' : 'تم إيقاف استقبال الطلبات مؤقتاً.'
      );
    } catch (err: unknown) {
      if (!isCurrent()) return;
      toast.error(
        'تعذر تغيير حالة المتجر',
        err instanceof Error ? err.message : 'تعذر تغيير حالة المتجر، حاول مجدداً'
      );
    }
  };

  const refreshData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: merchantKeys.profile() }),
      queryClient.invalidateQueries({ queryKey: merchantKeys.dashboardRoot() }),
    ]);
  };

  return (
    <MerchantContext.Provider
      value={{
        store,
        isLoading: profileQuery.isLoading,
        isError: profileQuery.isError,
        error: profileQuery.error,
        isDrawerOpen,
        setIsDrawerOpen,
        drawerTriggerRef,
        isTogglingStoreStatus: toggleStoreStatusMutation.isPending,
        handleToggleStoreStatus,
        refreshData,
      }}
    >
      {children}
    </MerchantContext.Provider>
  );
}

export function useMerchantContext() {
  const ctx = useContext(MerchantContext);
  if (!ctx) {
    throw new Error('useMerchantContext must be used within a MerchantProvider');
  }
  return ctx;
}
