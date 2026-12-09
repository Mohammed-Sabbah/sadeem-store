'use client';

import React, { createContext, useContext, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useMerchantProfileQuery } from '../queries/useMerchantQueries';
import { merchantKeys } from '../queries/merchant.keys';
import type { StoreProfile } from '../types/merchant.types';

interface MerchantContextValue {
  store: StoreProfile | null;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isDrawerOpen: boolean;
  setIsDrawerOpen: (open: boolean) => void;
  drawerTriggerRef: React.RefObject<HTMLButtonElement | null>;
  refreshData: () => Promise<void>;
}

const MerchantContext = createContext<MerchantContextValue | null>(null);

export function MerchantProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const profileQuery = useMerchantProfileQuery();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const drawerTriggerRef = useRef<HTMLButtonElement | null>(null);

  const store = profileQuery.data ?? null;

  const refreshData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: merchantKeys.profile() }),
      queryClient.invalidateQueries({ queryKey: merchantKeys.dashboard() }),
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
