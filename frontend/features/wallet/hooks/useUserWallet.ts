'use client';

import { useQuery, useMutation, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { walletService, type UserWalletTransaction } from '../services/wallet.service';
import type { TransferProvider, UserWalletData } from '../types/wallet.types';

export const USER_WALLET_KEYS = {
  wallet: ['user', 'wallet'] as const,
  transactions: (params?: { offset?: number; limit?: number }) => ['user', 'wallet', 'transactions', params] as const,
  paymentAccounts: ['public', 'payment-accounts'] as const,
};

export function usePublicPaymentAccountsQuery() {
  return useQuery({
    queryKey: USER_WALLET_KEYS.paymentAccounts,
    queryFn: async () => {
      const res = await walletService.getPublicPaymentAccounts();
      if (!res.success) {
        throw new Error(res.message || 'تعذر جلب حسابات التحويل المفعّلة');
      }
      return res.data;
    },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
}

type UserWalletQueryKey = typeof USER_WALLET_KEYS.wallet;
type UserTransactionsQueryKey = ReturnType<typeof USER_WALLET_KEYS.transactions>;

type UserTransactionsResult = {
  success: boolean;
  data: UserWalletTransaction[];
  total: number;
  message?: string;
};

export function useUserWalletQuery(options?: {
  enabled?: boolean;
  refetchInterval?: UseQueryOptions<UserWalletData, Error, UserWalletData, UserWalletQueryKey>['refetchInterval'];
}) {
  return useQuery({
    queryKey: USER_WALLET_KEYS.wallet,
    queryFn: async () => {
      const res = await walletService.getWallet();
      if (!res.success || !res.data) {
        throw new Error(res.message || 'تعذر استرجاع المحفظة');
      }
      return res.data;
    },
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 3,
    refetchInterval: options?.refetchInterval ?? false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useUserTransactionsQuery(params?: {
  offset?: number;
  limit?: number;
  enabled?: boolean;
  refetchInterval?: UseQueryOptions<
    UserTransactionsResult,
    Error,
    UserTransactionsResult,
    UserTransactionsQueryKey
  >['refetchInterval'];
}) {
  return useQuery({
    queryKey: USER_WALLET_KEYS.transactions({ offset: params?.offset, limit: params?.limit }),
    queryFn: async () => {
      const res = await walletService.getUserTransactions({
        offset: params?.offset,
        limit: params?.limit,
      });
      return res;
    },
    enabled: params?.enabled ?? true,
    staleTime: 1000 * 3,
    refetchInterval:
      params?.refetchInterval ??
      ((query) => {
        const items = query.state.data?.data;
        if (Array.isArray(items) && items.some((t) => t.status === 'pending')) {
          return 3000;
        }
        return false;
      }),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useUserWalletOperations() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const depositMutation = useMutation({
    mutationFn: ({
      idempotencyKey,
      ...data
    }: {
      amount: number;
      transferProvider: TransferProvider;
      proofImage: File | string;
      referenceId?: string;
      idempotencyKey?: string;
    }) => walletService.submitDeposit(data, idempotencyKey),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم إرسال طلب الشحن بنجاح وهو قيد التدقيق لدى الإدارة');
        queryClient.invalidateQueries({
          queryKey: ['user', 'wallet'],
          refetchType: 'all',
        });
      } else {
        toast.error(res.message || 'تعذر إرسال طلب الشحن');
        queryClient.invalidateQueries({
          queryKey: ['user', 'wallet'],
          refetchType: 'all',
        });
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء إرسال طلب الشحن');
    },
  });

  const withdrawalMutation = useMutation({
    mutationFn: ({
      idempotencyKey,
      ...data
    }: {
      amount: number;
      payoutDetails: {
        transferProvider: TransferProvider;
        accountNumber: string;
        accountName: string;
      };
      idempotencyKey?: string;
    }) => walletService.submitWithdrawal(data, idempotencyKey),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تقديم طلب سحب الرصيد بنجاح');
        queryClient.invalidateQueries({
          queryKey: ['user', 'wallet'],
          refetchType: 'all',
        });
      } else {
        toast.error(res.message || 'تعذر تقديم طلب السحب');
        queryClient.invalidateQueries({
          queryKey: ['user', 'wallet'],
          refetchType: 'all',
        });
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء تقديم طلب السحب');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (input: string | { transactionId: string; idempotencyKey?: string }) => {
      const transactionId = typeof input === 'string' ? input : input.transactionId;
      const idempotencyKey = typeof input === 'string' ? undefined : input.idempotencyKey;
      return walletService.cancelTransaction(transactionId, idempotencyKey);
    },
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم إلغاء المعاملة المعلقة بنجاح');
        queryClient.invalidateQueries({
          queryKey: ['user', 'wallet'],
          refetchType: 'all',
        });
      } else {
        toast.error(res.message || 'تعذر إلغاء المعاملة');
      }
    },
    onError: () => {
      toast.error('حدث خطأ أثناء إلغاء المعاملة');
    },
  });

  return {
    submitDeposit: depositMutation.mutate,
    isSubmittingDeposit: depositMutation.isPending,
    submitWithdrawal: withdrawalMutation.mutate,
    isSubmittingWithdrawal: withdrawalMutation.isPending,
    cancelTransaction: cancelMutation.mutate,
    isCancelling: cancelMutation.isPending,
  };
}
