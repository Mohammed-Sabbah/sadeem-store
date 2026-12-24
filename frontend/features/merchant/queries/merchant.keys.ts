export type MerchantOwner = { accountId: string; storeId: string | null };

export const merchantKeys = {
  public: ['merchant', 'public'] as const,
  productCategories: () => [...merchantKeys.public, 'product-categories'] as const,
  private: ['merchant', 'private'] as const,
  forOwner: (owner: MerchantOwner | null) => {
    const account = [...merchantKeys.private, owner?.accountId ?? null] as const;
    const store = [...account, 'store', owner?.storeId ?? null] as const;
    const dashboardRoot = () => [...store, 'dashboard'] as const;
    const products = () => [...store, 'products'] as const;
    const productDetails = () => [...store, 'product'] as const;
    const productDetail = (id: string) => [...productDetails(), id] as const;
    return {
      profile: () => [...account, 'profile'] as const,
      orders: () => [...store, 'orders'] as const,
      orderList: (query: string) => [...store, 'orders', 'list', query] as const,
      orderDetail: (id: string) => [...store, 'orders', 'detail', id] as const,
      dashboardRoot,
      dashboard: (period: string) => [...dashboardRoot(), period] as const,
      collectingQueues: () => [...store, 'collecting-queue'] as const,
      collectingQueue: (limit = 5) => [...store, 'collecting-queue', limit] as const,
      balance: () => [...store, 'balance'] as const,
      payoutAccounts: () => [...store, 'payout-accounts'] as const,
      walletOrdersSummary: () => [...store, 'wallet-orders-summary'] as const,
      transactions: () => [...store, 'transactions'] as const,
      transactionList: (query: string) => [...store, 'transactions', 'list', query] as const,
      sections: () => [...store, 'sections'] as const,
      products,
      productList: (query: string) => [...products(), query] as const,
      productDetails,
      productDetail,
      productEditor: (id: string, storeId: string) => [...productDetail(id), 'editor', storeId] as const,
    };
  },
};
