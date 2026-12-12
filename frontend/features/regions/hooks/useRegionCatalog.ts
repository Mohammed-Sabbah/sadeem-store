'use client';

import { useQuery } from '@tanstack/react-query';
import { regionService } from '../services/region.service';
import type { RegionItem } from '../types/region.types';
import { getActiveRegions } from '../utils/regionUtils';

export const REGION_CATALOG_QUERY_KEY = ['region-catalog'] as const;

export function useRegionCatalog() {
  const query = useQuery<RegionItem[]>({
    queryKey: REGION_CATALOG_QUERY_KEY,
    queryFn: regionService.fetchRegions,
    staleTime: 5 * 60 * 1000,
  });

  const regions = query.data ?? [];
  const activeRegions = getActiveRegions(regions);

  return {
    ...query,
    regions,
    activeRegions,
    allRegions: regions,
  };
}