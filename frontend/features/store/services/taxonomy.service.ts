import { getRequest } from '@/shared/lib/coreApi';
import { RESTAURANT_FOOD_SLUG } from '@/shared/lib/restaurantCategory';
import { withNormalizedAttributeType } from '@/shared/lib/attributeUtils';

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

const fetchCategories = async (strict: boolean): Promise<CategoryItem[]> => {
  const res = await getRequest<{ categories: CategoryItem[] }>('/api/categories');
  if (res.success && Array.isArray(res.data?.categories)) {
    // Normalize legacy capitalized attribute types at the fetch boundary.
    return res.data.categories.filter(category => category.slug !== RESTAURANT_FOOD_SLUG).map((category) => ({
      ...category,
      variantAttributes: (category.variantAttributes || []).map(withNormalizedAttributeType),
    }));
  }
  if (strict) throw new Error(res.message || 'تعذر تحميل الأقسام');
  return [];
};

export const taxonomyService = {
  async fetchRestaurantCategory(): Promise<CategoryItem[]> {
    const res = await getRequest<{ category: CategoryItem }>(`/api/categories/${RESTAURANT_FOOD_SLUG}`);
    const category = res.data?.category;
    if (!res.success || !category?._id || category.slug !== RESTAURANT_FOOD_SLUG) {
      throw new Error(res.message || 'تعذر تحميل خيارات الوجبات');
    }
    return [category];
  },
  fetchCategories: () => fetchCategories(false),
  fetchCategoriesStrict: () => fetchCategories(true),
};
