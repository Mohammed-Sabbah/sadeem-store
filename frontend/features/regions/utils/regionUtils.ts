import type { RegionItem } from '../types/region.types';

export function getActiveRegions(regions: RegionItem[]): RegionItem[] {
  return regions.filter((region) => region.isActive === true);
}

export function findRegionById(regions: RegionItem[], id?: string | null): RegionItem | undefined {
  if (!id) return undefined;
  return regions.find((region) => region.id === id);
}

export function getRegionName(
  regions: RegionItem[],
  id?: string | null
): string {
  if (!id) return '';
  return findRegionById(regions, id)?.name || id;
}

export function getRegionCityName(
  regions: RegionItem[],
  regionId?: string | null,
  cityId?: string | null
): string {
  if (!cityId) return '';
  const region = findRegionById(regions, regionId);
  return region?.cities.find((city) => city.id === cityId)?.name || cityId;
}
