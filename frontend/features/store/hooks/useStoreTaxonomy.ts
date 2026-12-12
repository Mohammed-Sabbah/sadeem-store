'use client';

import { useQuery } from '@tanstack/react-query';
import { taxonomyService, type CategoryItem } from '../services/taxonomy.service';
import type { RegionCity } from '@/features/regions/types/region.types';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';
import { calculateHaversineDistance } from '@/shared/lib/geolocation';

export function useStoreTaxonomy() {
  const {
    data: categories = [],
    isLoading: isLoadingCategories,
    isError: isCategoriesError,
  } = useQuery<CategoryItem[]>({
    queryKey: ['store-categories'],
    queryFn: taxonomyService.fetchCategories,
    staleTime: 5 * 60 * 1000,
  });

  const {
    regions,
    isLoading: isLoadingRegions,
    isError: isRegionsError,
  } = useRegionCatalog();

  // 1. المحافظات ذات isActive=true المتاحة لتسجيل المتاجر
  const hubGovernorates = regions.filter((r) => r.isActive === true);

  // Customer-facing region choices do not use isActive.
  const deliveryGovernorates = regions;

  // 3. كامل المحافظات المسجلة
  const allGovernorates = regions;

  // للتوافق العكسي مع الكود القديم
  const availableGovernorates = hubGovernorates;

  const getCitiesForGovernorate = (regionIdOrName: string): RegionCity[] => {
    const found = regions.find(
      (r) => r.id === regionIdOrName || r.name === regionIdOrName
    );
    return found ? found.cities : [];
  };

  const findNearestCity = (lat: number, lng: number) => {
    let bestCity: RegionCity | null = null;
    let bestGov: (typeof regions)[number] | null = null;
    let minDistance = Infinity;

    regions.forEach((reg) => {
      reg.cities.forEach((city) => {
        const d = calculateHaversineDistance(lat, lng, city.center.lat, city.center.lng);
        if (d < minDistance) {
          minDistance = d;
          bestCity = city;
          bestGov = reg;
        }
      });
    });

    return {
      governorate: bestGov,
      city: bestCity,
      distanceKm: minDistance,
    };
  };

  return {
    categories,
    regions,
    hubGovernorates,
    deliveryGovernorates,
    availableGovernorates,
    allGovernorates,
    getCitiesForGovernorate,
    findNearestCity,
    isLoading: isLoadingCategories || isLoadingRegions,
    isError: isCategoriesError || isRegionsError,
  };
}
