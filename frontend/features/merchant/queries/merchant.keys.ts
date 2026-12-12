export const merchantKeys = {
  all: ['merchant'] as const,
  profile: () => [...merchantKeys.all, 'profile'] as const,
  dashboard: () => [...merchantKeys.all, 'dashboard'] as const,
  collectingQueue: (limit = 5) => [...merchantKeys.all, 'collecting-queue', limit] as const,
  balance: () => [...merchantKeys.all, 'balance'] as const,
  products: () => [...merchantKeys.all, 'products'] as const,
  productCategories: () => [...merchantKeys.all, 'product-categories'] as const,
  productList: (query: string) => [...merchantKeys.products(), query] as const,
  productDetail: (id: string) => [...merchantKeys.all, 'product', id] as const,
  productEditor: (id: string, storeId: string) => [...merchantKeys.productDetail(id), 'editor', storeId] as const,
};
