'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { driverService, type GetDriverTasksParams } from '../services/driver.service';
import type { CompleteTaskPayload } from '../types/driver.types';

export const DRIVER_QUERY_KEYS = {
  all: ['driver'] as const,
  tasks: (params: GetDriverTasksParams = {}) => ['driver', 'tasks', params] as const,
  task: (taskId: string) => ['driver', 'task', taskId] as const,
  balance: ['driver', 'balance'] as const,
};

export function useDriverTasks(params: GetDriverTasksParams = {}) {
  return useQuery({
    queryKey: DRIVER_QUERY_KEYS.tasks(params),
    queryFn: () => driverService.getTasks(params),
    staleTime: 15_000,
  });
}

export function useDriverTask(taskId: string) {
  return useQuery({
    queryKey: DRIVER_QUERY_KEYS.task(taskId),
    queryFn: () => driverService.getTaskById(taskId),
    enabled: Boolean(taskId),
    staleTime: 10_000,
  });
}

export function useDriverBalance() {
  return useQuery({
    queryKey: DRIVER_QUERY_KEYS.balance,
    queryFn: () => driverService.getMyBalance(),
    staleTime: 20_000,
  });
}

export function useStartDriverTask(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => driverService.startTask(taskId),
    onSuccess: (res) => {
      if (res.success) {
        void queryClient.invalidateQueries({ queryKey: DRIVER_QUERY_KEYS.all });
      }
    },
  });
}

export function useConfirmOrderPickup(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => driverService.confirmOrderPickup(taskId, orderId),
    onSuccess: (res) => {
      if (res.success) {
        void queryClient.invalidateQueries({ queryKey: DRIVER_QUERY_KEYS.task(taskId) });
        void queryClient.invalidateQueries({ queryKey: ['driver', 'tasks'] });
      }
    },
  });
}

export function useCancelUnavailableItem(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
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
      if (res.success) {
        void queryClient.invalidateQueries({ queryKey: DRIVER_QUERY_KEYS.all });
      }
    },
  });
}

export function useCompleteDriverTask(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CompleteTaskPayload) =>
      driverService.completeTask(taskId, payload),
    onSuccess: (res) => {
      if (res.success) {
        void queryClient.invalidateQueries({ queryKey: DRIVER_QUERY_KEYS.all });
      }
    },
  });
}
