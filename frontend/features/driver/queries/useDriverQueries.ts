'use client';

import { useOfflineData } from '@/features/pwa/OfflineContext';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DRIVER_QUEUE_EVENT,
  driverService,
  type GetDriverTasksParams,
} from '../services/driver.service';
import type { CompleteTaskPayload } from '../types/driver.types';

export const DRIVER_QUERY_KEYS = {
  all: ['driver'] as const,
  tasks: (params: GetDriverTasksParams = {}) => ['driver', 'tasks', params] as const,
  task: (taskId: string) => ['driver', 'task', taskId] as const,
  balance: ['driver', 'balance'] as const,
};

export function useDriverTasks(params: GetDriverTasksParams = {}) {
  const offline = useOfflineData();
  return useQuery({
    enabled: !offline,
    networkMode: 'always',
    refetchOnReconnect: 'always',
    queryKey: DRIVER_QUERY_KEYS.tasks(params),
    queryFn: () => driverService.getTasks(params),
    staleTime: 15_000,
  });
}

export function useDriverTask(taskId: string) {
  const offline = useOfflineData();
  return useQuery({
    networkMode: 'always',
    refetchOnReconnect: 'always',
    queryKey: DRIVER_QUERY_KEYS.task(taskId),
    queryFn: () => driverService.getTaskById(taskId),
    enabled: !offline && Boolean(taskId),
    staleTime: 10_000,
  });
}

export function useDriverBalance() {
  const offline = useOfflineData();
  return useQuery({
    enabled: !offline,
    networkMode: 'always',
    refetchOnReconnect: 'always',
    queryKey: DRIVER_QUERY_KEYS.balance,
    queryFn: () => driverService.getMyBalance(),
    staleTime: 20_000,
  });
}

export function useStartDriverTask(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: () => driverService.startTask(taskId),
    onSuccess: (res) => {
      if (res.success && !res.offline) {
        void queryClient.invalidateQueries({ queryKey: DRIVER_QUERY_KEYS.all });
      }
    },
  });
}

export function useConfirmOrderPickup(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (orderId: string) => driverService.confirmOrderPickup(taskId, orderId),
    onSuccess: (res) => {
      if (res.success && !res.offline) {
        void queryClient.invalidateQueries({ queryKey: DRIVER_QUERY_KEYS.task(taskId) });
        void queryClient.invalidateQueries({ queryKey: ['driver', 'tasks'] });
      }
    },
  });
}

export function useCancelUnavailableItem(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (vars: {
      orderId: string;
      variantId: string;
      cancellationReason: string;
    }) =>
      driverService.cancelUnavailableItem(
        taskId,
        vars.orderId,
        vars.variantId,
        vars.cancellationReason
      ),
    onSuccess: (res) => {
      if (res.success && !res.offline) {
        void queryClient.invalidateQueries({ queryKey: DRIVER_QUERY_KEYS.all });
      }
    },
  });
}

export function useCompleteDriverTask(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (payload: CompleteTaskPayload) =>
      driverService.completeTask(taskId, payload),
    onSuccess: (res) => {
      if (res.success && !res.offline) {
        void queryClient.invalidateQueries({ queryKey: DRIVER_QUERY_KEYS.all });
      }
    },
  });
}

export function useDriverOfflineSync(options?: {
  onSynced?: (count: number) => void;
  onSyncError?: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const syncing = useRef(false);
  const callbacks = useRef(options);
  useEffect(() => { callbacks.current = options; }, [options]);

  const refreshPendingCount = useCallback(async () => {
    const count = await driverService.getPendingActionsCount();
    setPendingCount(count);
  }, []);

  const syncNow = useCallback(async () => {
    if (syncing.current) return;
    syncing.current = true;
    setIsSyncing(true);
    try {
      const result = await driverService.syncQueuedActions();
      setPendingCount(result.remaining);
      if (result.synced > 0) {
        void queryClient.invalidateQueries({ queryKey: DRIVER_QUERY_KEYS.all });
        callbacks.current?.onSynced?.(result.synced);
      }
      for (const msg of result.droppedErrors) {
        callbacks.current?.onSyncError?.(msg);
      }
    } catch {
      callbacks.current?.onSyncError?.('تعذّرت المزامنة. أعد المحاولة عند استقرار الاتصال.');
    } finally {
      syncing.current = false;
      setIsSyncing(false);
    }
  }, [queryClient]);

  useEffect(() => {
    void refreshPendingCount();

    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleQueueChange = () => {
      void refreshPendingCount();
    };

    window.addEventListener('focus', handleQueueChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(DRIVER_QUEUE_EVENT, handleQueueChange);

    if (navigator.onLine) {
      void syncNow();
    }

    return () => {
      window.removeEventListener('focus', handleQueueChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(DRIVER_QUEUE_EVENT, handleQueueChange);
    };
  }, [refreshPendingCount, syncNow]);

  return { isOnline, pendingCount, isSyncing, syncNow };
}
