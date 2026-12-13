'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { adminService } from '../services/admin.service';
import { deliveryBoardService } from '../services/deliveryBoard.service';
import { mapDeliveryErrorMessage } from '../utils/deliveryErrors';

export const DELIVERY_BOARD_KEYS = {
  all: ['admin', 'delivery-board'] as const,
  board: (filters: {
    hubRegionId?: string;
    type?: string;
    search?: string;
    attention?: string;
    selectedOrderIds?: string[];
  }) => ['admin', 'delivery-board', filters] as const,
  task: (taskId: string) => ['admin', 'delivery-task', taskId] as const,
};

export function useDeliveryBoardQuery(filters: {
  hubRegionId?: string;
  type?: string;
  search?: string;
  attention?: string;
  selectedOrderIds?: string[];
}) {
  return useQuery({
    queryKey: DELIVERY_BOARD_KEYS.board(filters),
    queryFn: async () => {
      const res = await deliveryBoardService.getDeliveryBoard(filters);
      if (!res.success || !res.data) {
        const err: any = new Error(mapDeliveryErrorMessage(res.statusCode, res.message));
        err.statusCode = res.statusCode;
        throw err;
      }
      return res.data;
    },
    staleTime: 10_000,
    refetchInterval: 25_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    placeholderData: (prev) => prev,
  });
}

export function useDeliveryTaskDetailsQuery(taskId: string | null) {
  return useQuery({
    queryKey: DELIVERY_BOARD_KEYS.task(taskId || ''),
    queryFn: async () => {
      if (!taskId) return null;
      const res = await deliveryBoardService.getDeliveryTaskById(taskId);
      if (!res.success || !res.data) {
        const err: any = new Error(mapDeliveryErrorMessage(res.statusCode, res.message));
        err.statusCode = res.statusCode;
        throw err;
      }
      return res.data;
    },
    enabled: Boolean(taskId),
    staleTime: 10_000,
  });
}

export function useDeliveryBoardMutations(onClearSelection?: () => void) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const invalidateBoard = (taskId?: string) => {
    void queryClient.invalidateQueries({ queryKey: DELIVERY_BOARD_KEYS.all });
    if (taskId) {
      void queryClient.invalidateQueries({ queryKey: DELIVERY_BOARD_KEYS.task(taskId) });
    }
  };

  const createTaskMutation = useMutation({
    mutationFn: ({ orderIds, driverId }: { orderIds: string[]; driverId?: string | null }) =>
      adminService.createDeliveryTask(orderIds, driverId),
    onSuccess: (res, vars) => {
      if (res.success) {
        const createdId = res.data?.deliveryTask?._id?.slice(-4) || '';
        toast.success(
          vars.driverId
            ? `تم إنشاء وإسناد المهمة ${createdId ? `T-${createdId}` : ''} بنجاح`
            : `تم إنشاء المهمة ${createdId ? `T-${createdId}` : ''} بدون سائق`
        );
        onClearSelection?.();
        invalidateBoard();
      } else {
        toast.error(mapDeliveryErrorMessage(res.statusCode, res.message));
        if (res.statusCode === 400 || res.statusCode === 409) invalidateBoard();
      }
    },
    onError: () => toast.error('تعذر إنشاء مهمة التوصيل'),
  });

  const assignDriverMutation = useMutation({
    mutationFn: ({ taskId, driverId }: { taskId: string; driverId: string }) =>
      adminService.assignDeliveryTask(taskId, driverId),
    onSuccess: (res: any, vars) => {
      if (res.success) {
        toast.success('تم تعيين/تغيير المندوب بنجاح');
        invalidateBoard(vars.taskId);
      } else {
        toast.error(mapDeliveryErrorMessage(res.statusCode, res.message));
        invalidateBoard(vars.taskId);
      }
    },
    onError: () => toast.error('تعذر تعيين المندوب'),
  });

  const cancelTaskMutation = useMutation({
    mutationFn: (taskId: string) => adminService.cancelDeliveryTask(taskId),
    onSuccess: (res: any, taskId) => {
      if (res.success) {
        toast.success('تم إلغاء المهمة وإعادة الطلبات إلى قائمة الجاهزة');
        invalidateBoard(taskId);
      } else {
        toast.error(mapDeliveryErrorMessage(res.statusCode, res.message));
        invalidateBoard(taskId);
      }
    },
    onError: () => toast.error('تعذر إلغاء المهمة'),
  });

  const retryTaskMutation = useMutation({
    mutationFn: (taskId: string) => adminService.retryDeliveryTask(taskId),
    onSuccess: (res: any, taskId) => {
      if (res.success) {
        toast.success('تم إنشاء مهمة جديدة للطلبات الفاشلة');
        invalidateBoard(taskId);
      } else {
        toast.error(mapDeliveryErrorMessage(res.statusCode, res.message));
        invalidateBoard(taskId);
      }
    },
    onError: () => toast.error('تعذر إعادة محاولة المهمة'),
  });

  return {
    createTaskMutation,
    assignDriverMutation,
    cancelTaskMutation,
    retryTaskMutation,
  };
}
