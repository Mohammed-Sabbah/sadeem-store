'use client';

import { useState, useMemo, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { taxonomyService, type CategoryItem } from '@/features/store/services/taxonomy.service';
import { withNormalizedAttributeType } from '@/shared/lib/attributeUtils';
import { RESTAURANT_FOOD_SLUG } from '@/shared/lib/restaurantCategory';
import { merchantKeys } from '../queries/merchant.keys';
import { MerchantPublicQueryClientContext } from '../queries/merchantPublicClient';

const EMPTY_CATEGORIES: CategoryItem[] = [];

export function useProductCategories(storeType: 'restaurant' | 'general' | undefined, autoSelect: boolean) {
  const publicClient = useContext(MerchantPublicQueryClientContext);
  const restaurant = storeType === 'restaurant';
  const key = merchantKeys.productCategories();
  const query = useQuery({
    queryKey: restaurant ? [...key, RESTAURANT_FOOD_SLUG] : key,
    queryFn: restaurant ? taxonomyService.fetchRestaurantCategory : taxonomyService.fetchCategoriesStrict,
    enabled: Boolean(storeType),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  }, publicClient);
  const categories = storeType ? query.data ?? EMPTY_CATEGORIES : EMPTY_CATEGORIES;
  const [chosenCategoryId, setCategoryId] = useState<string>();
  // Only new meals inherit the protected category. Existing meals must actually reference it.
  const defaultId = autoSelect ? categories[0]?._id ?? '' : '';
  const categoryId = restaurant && autoSelect ? defaultId : chosenCategoryId ?? defaultId;
  if (!restaurant && chosenCategoryId === undefined && categoryId) setCategoryId(categoryId);

  const activeCategory = useMemo(() => {
    return categories.find((c) => c._id === categoryId);
  }, [categories, categoryId]);

  const categoryAttributes = useMemo(() => {
    // Types are already normalized in taxonomyService.fetchCategories; keep this
    // mapping as a guard so editor consumers always see canonical lowercase types.
    return (activeCategory?.variantAttributes || []).map(withNormalizedAttributeType);
  }, [activeCategory]);

  const categorySupportsVariants = categoryAttributes.length > 0;

  return {
    categories,
    isLoadingCategories: query.isPending || query.isFetching,
    isCategoriesError: query.isError,
    retryCategories: query.refetch,
    categoryId,
    setCategoryId,
    activeCategory,
    categoryAttributes,
    categorySupportsVariants,
  };
}
