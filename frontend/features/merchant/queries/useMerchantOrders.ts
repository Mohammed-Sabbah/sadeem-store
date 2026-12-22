'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { orderService } from '@/features/orders/services/order.service';
import { useMerchantKeys } from './useMerchantKeys';
import { shouldRetryMerchantQuery } from './useMerchantQueries';
import { merchantOrderDetailRefetchInterval, merchantOrderListRefetchInterval } from './merchantOrderPolling';

const visibilityState = () => (typeof document === 'undefined' ? undefined : document.visibilityState);

export const PENDING_ORDERS_QUERY = 'status=pending&page=1&limit=50&sortBy=createdAt&sortOrder=desc';

export function useMerchantOrders(query: string, enabled: boolean) {
  const { keys, owner } = useMerchantKeys();
  return useQuery({
    queryKey: keys.orderList(query),
    queryFn: () => orderService.getStoreOrdersOrThrow(query),
    enabled: enabled && Boolean(owner?.storeId),
    retry: shouldRetryMerchantQuery,
    staleTime: 0,
    refetchInterval: () => merchantOrderListRefetchInterval(visibilityState()),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useMerchantOrder(id: string, enabled: boolean) {
  const { keys, owner } = useMerchantKeys();
  return useQuery({
    queryKey: keys.orderDetail(id),
    queryFn: () => orderService.getStoreOrderOrThrow(id),
    enabled: enabled && Boolean(owner?.storeId),
    retry: shouldRetryMerchantQuery,
    staleTime: 0,
    refetchInterval: (query) => merchantOrderDetailRefetchInterval(query.state.data?.status, visibilityState()),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useRefreshMerchantOrders() {
  const { keys, isCurrent } = useMerchantKeys();
  const client = useQueryClient();
  return () => {
    if (!isCurrent()) return;
    void client.invalidateQueries({ queryKey: keys.orders() });
    void client.invalidateQueries({ queryKey: keys.dashboardRoot() });
    void client.invalidateQueries({ queryKey: keys.collectingQueues() });
    void client.invalidateQueries({ queryKey: keys.products() });
    void client.invalidateQueries({ queryKey: keys.productDetails() });
    void client.invalidateQueries({ queryKey: keys.balance() });
    void client.invalidateQueries({ queryKey: keys.walletOrdersSummary() });
    void client.invalidateQueries({ queryKey: keys.transactions() });
  };
}
