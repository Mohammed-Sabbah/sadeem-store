import { saveBalance } from '@/features/pwa/offlinePages';
import { getRequest, postRequest, patchRequest, generateIdempotencyKey } from '@/shared/lib/coreApi';
import type {
  PublicPaymentAccount,
  TransferProvider,
  UserWalletData,
  WalletTransactionItem,
} from '../types/wallet.types';

export * from '../types/wallet.types';
export { generateIdempotencyKey };
export type UserWalletTransaction = WalletTransactionItem;

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export const walletService = {
  /**
   * جلب بيانات محفظة المستخدم ورصيده
   */
  async getWallet(): Promise<{ success: boolean; data?: UserWalletData; message?: string }> {
    try {
      const res = await getRequest<{ wallet: UserWalletData }>('/api/wallet', { cache: 'no-store' });
      if (res.success && res.data?.wallet) {
        saveBalance(res.data.wallet);
        return { success: true, data: res.data.wallet };
      }
      return { success: false, message: res.message || 'تعذر استرجاع المحفظة' };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر استرجاع المحفظة') };
    }
  },

  /**
   * جلب سجل حركات المحفظة للمستخدم
   */
  async getUserTransactions(params?: {
    offset?: number;
    limit?: number;
  }): Promise<{ success: boolean; data: UserWalletTransaction[]; total: number; message?: string }> {
    try {
      const query = new URLSearchParams();
      if (params?.offset !== undefined) query.set('offset', String(params.offset));
      if (params?.limit !== undefined) query.set('limit', String(params.limit));
      const qs = query.toString() ? `?${query.toString()}` : '';

      const res = await getRequest<{ transactions: UserWalletTransaction[]; total: number }>(
        `/api/transactions/user${qs}`
      );
      if (res.success && res.data) {
        return {
          success: true,
          data: res.data.transactions || [],
          total: res.data.total || 0,
        };
      }
      return { success: false, data: [], total: 0, message: res.message };
    } catch (err: unknown) {
      return { success: false, data: [], total: 0, message: getErrorMessage(err, 'تعذر جلب الحركات') };
    }
  },

  /**
   * تقديم طلب شحن رصيد وإرفاق إشعار التحويل
   */
  async submitDeposit(
    data: { amount: number; transferProvider: TransferProvider; proofImage: File | string; referenceId?: string },
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: unknown }> {
    try {
      let body: FormData | Record<string, unknown>;
      if (data.proofImage instanceof File) {
        const formData = new FormData();
        formData.append('amount', String(data.amount));
        formData.append('transferProvider', data.transferProvider);
        formData.append('proofImage', data.proofImage);
        if (data.referenceId) {
          formData.append('referenceId', data.referenceId);
        }
        body = formData;
      } else {
        body = {
          amount: data.amount,
          transferProvider: data.transferProvider,
          proofImage: data.proofImage,
          ...(data.referenceId ? { referenceId: data.referenceId } : {}),
        };
      }

      const res = await postRequest('/api/deposits', body, {
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
      });
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إرسال طلب الشحن') };
    }
  },

  /**
   * تقديم طلب سحب رصيد
   */
  async submitWithdrawal(
    data: {
      amount: number;
      payoutDetails: {
        transferProvider: 'palestine' | 'jawwalpay' | 'palpay';
        accountNumber: string;
        accountName: string;
      };
    },
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string; data?: unknown }> {
    try {
      const res = await postRequest('/api/withdrawals', data, {
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
      });
      return { success: res.success, message: res.message, data: res.data };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إرسال طلب السحب') };
    }
  },

  /**
   * إلغاء معاملة معلقة بواسطة صاحب المحفظة
   */
  async cancelTransaction(
    transactionId: string,
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<{ success: boolean; message?: string }> {
    try {
      const res = await patchRequest(
        `/api/transactions/${transactionId}/cancel`,
        {},
        {
          headers: {
            'Idempotency-Key': idempotencyKey,
          },
        }
      );
      return { success: res.success, message: res.message };
    } catch (err: unknown) {
      return { success: false, message: getErrorMessage(err, 'تعذر إلغاء المعاملة') };
    }
  },

  /**
   * جلب حسابات الدفع المفعلة من الخادم
   */
  async getPublicPaymentAccounts(): Promise<{
    success: boolean;
    data: PublicPaymentAccount[];
    message?: string;
  }> {
    try {
      const res = await getRequest<{ accounts: PublicPaymentAccount[] }>('/api/payment-accounts');
      const accounts = Array.isArray(res.data?.accounts)
        ? res.data.accounts.filter((acc) => acc && acc.isActive !== false)
        : [];
      return { success: res.success, data: accounts, message: res.message };
    } catch (err: unknown) {
      return {
        success: false,
        data: [],
        message: err instanceof Error ? err.message : 'تعذر جلب حسابات التحويل المفعّلة',
      };
    }
  },
};
