export type WalletTransactionType =
  | 'deposit'
  | 'withdrawal'
  | 'purchase'
  | 'refund'
  | 'driver_earning'
  | 'driver_payout'
  | 'store_order_amount'
  | 'store_earning'
  | 'platform_commission'
  | 'platform_commission_refund'
  | 'store_earning_refund'
  | 'store_order_refund'
  | 'store_payout';

export type WalletTransactionStatus =
  | 'pending'
  | 'approved'
  | 'completed'
  | 'rejected'
  | 'cancelled'
  | 'refunded'
  | 'partially_refund';

export type TransferProvider = 'palestine' | 'jawwalpay' | 'palpay';

export interface PublicPaymentAccount {
  _id: string;
  provider: TransferProvider;
  code: string;
  name: string;
  shortName: string;
  type: 'wallet' | 'bank';
  badge?: string;
  accountNumber: string;
  iban?: string;
  accountHolder: string;
  instruction?: string;
  processingTime?: string;
  accountLabel?: string;
  accountPlaceholder?: string;
  isActive: boolean;
  sortOrder?: number;
}

export type BalanceType = 'withdrawable' | 'storeCredit';

export interface PayoutDetails {
  transferProvider: TransferProvider;
  accountNumber: string;
  accountName: string;
}

export interface WalletTransactionItem {
  _id: string;
  walletId: string;
  userId: string;
  type: WalletTransactionType;
  status: WalletTransactionStatus;
  amount: number;
  requestedAmount?: number;
  balanceType: BalanceType;
  transferProvider?: TransferProvider;
  proofImage?: string;
  rejectReason?: string;
  referenceId?: string;
  payoutDetails?: PayoutDetails;
  reviewedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface UserWalletData {
  _id: string;
  userId: string;
  balance: number;
  withdrawableBalance: number;
  storeCreditBalance?: number;
  isFrozen: boolean;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}
