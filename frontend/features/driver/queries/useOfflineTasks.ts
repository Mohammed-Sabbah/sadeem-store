import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { saveOffline } from '@/features/pwa/offlinePages';
import type { DriverDeliveryTask } from '../types/driver.types';

// The tasks themselves already live in driverStorage. Keep only the last fetch time here.
export function useOfflineTasks(
  result: { success: boolean; fromCache?: boolean; tasks?: DriverDeliveryTask[]; task?: DriverDeliveryTask } | undefined,
  saved: number
) {
  const { user } = useAuth();
  useEffect(() => {
    if (user?.role !== 'courier' || !result?.success || result.fromCache) return;
    const tasks = result.tasks ?? (result.task && [result.task]);
    if (tasks && tasks.every(task => task.driverId === user.id)) {
      saveOffline('driver', 'courier:' + user.id, true, saved);
    }
  }, [result, saved, user?.id, user?.role]);
}
