'use client';

import { useQuery } from '@tanstack/react-query';
import {
  clientRegionFallbacks,
  mergeRegionsWithClientFallback,
  taxonomyService,
  type RegionItem,
} from '@/features/store/services/taxonomy.service';

export function useRegionCatalog() {
  const query = useQuery<RegionItem[]>({
    queryKey: ['region-catalog'],
    queryFn: async () =>
      mergeRegionsWithClientFallback(await taxonomyService.fetchRegions('delivery')),
    staleTime: 10 * 60 * 1000,
  });

  return {
    ...query,
    regions: query.data ?? clientRegionFallbacks,
  };
}