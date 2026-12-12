import { getRequest } from '@/shared/lib/coreApi';

export interface CategoryVariantAttribute {
  key?: string;
  name: string;
  values?: string[];
  type?: string;
}

export interface CategoryItem {
  _id: string;
  title: string;
  slug: string;
  icon?: string;
  order?: number;
  variantAttributes?: CategoryVariantAttribute[];
}

export const taxonomyService = {
  fetchCategories: async (): Promise<CategoryItem[]> => {
    const res = await getRequest<{ categories: CategoryItem[] }>('/api/categories');
    if (res.success && res.data?.categories) {
      return res.data.categories;
    }
    return [];
  },
};
