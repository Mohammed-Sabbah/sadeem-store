import { getRequest } from '@/shared/lib/coreApi';
import type { RegionItem, RegionsResponse } from '../types/region.types';

function normalizeRegion(region: Partial<RegionItem>): RegionItem | null {
  if (
    typeof region.id !== 'string' ||
    !region.id ||
    typeof region.name !== 'string' ||
    !region.name ||
    !region.center ||
    !Array.isArray(region.cities)
  ) {
    return null;
  }

  return {
    id: region.id,
    name: region.name,
    isActive: region.isActive === true,
    center: region.center,
    cities: region.cities,
  };
}

export const regionService = {
  fetchRegions: async (): Promise<RegionItem[]> => {
    const result = await getRequest<RegionsResponse>('/api/regions');
    if (!result.success || !result.data) return [];

    const source = Array.isArray(result.data.list)
      ? result.data.list
      : Object.values(result.data.regions || {});

    return source
      .map((region) => normalizeRegion(region))
      .filter((region): region is RegionItem => region !== null);
  },
};
