'use client';

import { useQuery } from '@tanstack/react-query';
import { orderService } from '../services/order.service';

const ACTIVE_ORDER_STATUSES = new Set([
  'pending',
  'collecting',
  'collected',
  'in_delivery',
]);

export const CUSTOMER_ORDERS_KEYS = {
  activeCount: ['user', 'orders', 'active-indicator'] as const,
};

/**
 * Fetches active (non-delivered, non-cancelled) order groups count
 * for showing a live indicator dot on the mobile navigation bar.
 */
export function useActiveOrdersCountQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: CUSTOMER_ORDERS_KEYS.activeCount,
    queryFn: async () => {
      const res = await orderService.getCustomerOrders({ page: 1, limit: 20 });
      if (!res.success || !res.data) return 0;

      const activeGroupIds = new Set<string>();
      for (const order of res.data.orders) {
        if (ACTIVE_ORDER_STATUSES.has(order.status)) {
          activeGroupIds.add(order.orderGroupId || order._id);
        }
      }
      return activeGroupIds.size;
    },
    enabled: Boolean(options?.enabled),
    staleTime: 1000 * 30,
    refetchOnWindowFocus: true,
  });
}
