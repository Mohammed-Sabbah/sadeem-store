export type MerchantOwner = { accountId: string; storeId: string | null };

export const merchantKeys = {
  public: ['merchant', 'public'] as const,
  productCategories: () => [...merchantKeys.public, 'product-categories'] as const,
  private: ['merchant', 'private'] as const,
  forOwner: (owner: MerchantOwner | null) => {
    const account = [...merchantKeys.private, owner?.accountId ?? null] as const;
    const store = [...account, 'store', owner?.storeId ?? null] as const;
    const products = () => [...store, 'products'] as const;
    const productDetail = (id: string) => [...store, 'product', id] as const;
    return {
      profile: () => [...account, 'profile'] as const,
      dashboard: () => [...store, 'dashboard'] as const,
      collectingQueue: (limit = 5) => [...store, 'collecting-queue', limit] as const,
      balance: () => [...store, 'balance'] as const,
      walletOrdersSummary: () => [...store, 'wallet-orders-summary'] as const,
      products,
      productList: (query: string) => [...products(), query] as const,
      productDetail,
      productEditor: (id: string, storeId: string) => [...productDetail(id), 'editor', storeId] as const,
    };
  },
};
