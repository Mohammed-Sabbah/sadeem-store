import { createContext, useContext } from 'react';
import type { BackendOrder } from '@/features/orders/types/order.types';
import type { CartItem } from '@/types';
import type { DriverDeliveryTask } from '@/features/driver/types/driver.types';

export type OfflineData = {
  path: string;
  balance?: { totalBalance: number; withdrawableBalance: number; storeCreditBalance: number };
  orders?: BackendOrder[];
  orderId?: string;
  cart?: CartItem[];
  tasks?: DriverDeliveryTask[];
  taskId?: string;
};

export const OfflineContext = createContext<OfflineData | null>(null);
export const useOfflineData = () => useContext(OfflineContext);
