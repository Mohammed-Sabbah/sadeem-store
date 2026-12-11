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

export interface CityItem {
  id: string;
  name: string;
  center: {
    lat: number;
    lng: number;
  };
}

export type RegionStatus = 'closed' | 'delivery_only' | 'hub';

export interface RegionItem {
  id?: string;
  code: string;
  name: string;
  status: RegionStatus;
  isActive: boolean;
  isHub?: boolean;
  isDeliveryAllowed?: boolean;
  center: {
    lat: number;
    lng: number;
  };
  cities: CityItem[];
  order?: number;
}

export interface RegionsResponse {
  count?: number;
  regions: Record<
    string,
    {
      id: string;
      name: string;
      status: RegionStatus;
      isActive: boolean;
      isHub?: boolean;
      isDeliveryAllowed?: boolean;
      center: { lat: number; lng: number };
      cities: CityItem[];
    }
  >;
  list?: RegionItem[];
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

  /**
   * المسار الموحد لجلب المحافظات من /api/regions
   * يدعم ?scope=hub لجلب مراكز المتاجر، أو ?scope=delivery لزبائن التوصيل
   */
  fetchRegions: async (scope?: 'hub' | 'delivery'): Promise<RegionItem[]> => {
    const query = scope ? `?scope=${scope}` : '';
    const res = await getRequest<RegionsResponse>(`/api/regions${query}`);
    if (res.success && res.data) {
      if (res.data.list && res.data.list.length > 0) {
        return res.data.list.map((r) => {
          const code = r.code || r.id || '';
          const status = (r.status || (r.isActive ? 'hub' : 'closed')) as RegionStatus;
          return {
            ...r,
            code,
            status,
            isHub: status === 'hub',
            isDeliveryAllowed: status !== 'closed',
          };
        });
      }
      if (res.data.regions) {
        return Object.values(res.data.regions).map((r) => ({
          code: r.id,
          name: r.name,
          status: (r.status || (r.isActive ? 'hub' : 'closed')) as RegionStatus,
          isActive: r.status !== 'closed',
          isHub: r.status === 'hub',
          isDeliveryAllowed: r.status !== 'closed',
          center: r.center,
          cities: r.cities,
        }));
      }
    }
    return [];
  },
};
