import { getRequest } from '@/shared/lib/coreApi';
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
    return res.data.categories.map((category) => ({
      ...category,
      variantAttributes: (category.variantAttributes || []).map(withNormalizedAttributeType),
    }));
  }
  if (strict) throw new Error(res.message || 'تعذر تحميل الأقسام');
  return [];
};

export const taxonomyService = {
  fetchCategories: () => fetchCategories(false),
  fetchCategoriesStrict: () => fetchCategories(true),
};
