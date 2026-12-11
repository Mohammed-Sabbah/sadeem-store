import { getRequest } from '@/shared/lib/coreApi';
import { GAZA_REGIONS_CLIENT } from '@/shared/lib/geolocation';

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

export const clientRegionFallbacks: RegionItem[] = Object.values(GAZA_REGIONS_CLIENT).map(
  (region, order) => ({
    ...region,
    code: region.id,
    isActive: region.status !== 'closed',
    isDeliveryAllowed: true,
    order,
  })
);

function normalizeRegion(region: Partial<RegionItem>): RegionItem | null {
  const code = region.code || region.id;
  const name = region.name;
  if (!code || !name || !region.center || !Array.isArray(region.cities)) return null;

  const isActive = typeof region.isActive === 'boolean'
    ? region.isActive
    : region.status === 'hub';

  return {
    ...region,
    id: region.id || code,
    code,
    name,
    status: isActive ? 'hub' : 'delivery_only',
    isActive,
    isHub: isActive,
    isDeliveryAllowed: true,
    center: region.center,
    cities: region.cities,
  };
}

export function mergeRegionsWithClientFallback(regions: RegionItem[]): RegionItem[] {
  const merged = new Map(clientRegionFallbacks.map((region) => [region.code, region]));
  regions.forEach((region) => {
    const normalized = normalizeRegion(region);
    if (normalized) merged.set(normalized.code, normalized);
  });
  return Array.from(merged.values());
}

export const taxonomyService = {
  fetchCategories: async (): Promise<CategoryItem[]> => {
    const res = await getRequest<{ categories: CategoryItem[] }>('/api/categories');
    if (res.success && res.data?.categories) {
      return res.data.categories;
    }
    return [];
  },

  /**
   * المسار الموحد لجلب المحافظات من /api/regions
   * يدعم ?scope=hub لجلب مراكز المتاجر، أو ?scope=delivery لزبائن التوصيل
   */
  fetchRegions: async (scope?: 'hub' | 'delivery'): Promise<RegionItem[]> => {
    const query = scope ? `?scope=${scope}` : '';
    const res = await getRequest<RegionsResponse>(`/api/regions${query}`);
    if (res.success && res.data) {
      const source = res.data.list?.length
        ? res.data.list
        : Object.values(res.data.regions || {});
      return source.map((region) => normalizeRegion(region)).filter(
        (region): region is RegionItem => region !== null
      );
    }
    return [];
  },
};
