'use client';

import { useState, useMemo, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { taxonomyService, type CategoryItem } from '@/features/store/services/taxonomy.service';
import { withNormalizedAttributeType } from '@/shared/lib/attributeUtils';
import { merchantKeys } from '../queries/merchant.keys';
import { MerchantPublicQueryClientContext } from '../queries/merchantPublicClient';

const EMPTY_CATEGORIES: CategoryItem[] = [];

export function useProductCategories(initialCategoryId?: string, autoSelect = true) {
  const publicClient = useContext(MerchantPublicQueryClientContext);
  const query = useQuery({
    queryKey: merchantKeys.productCategories(),
    queryFn: taxonomyService.fetchCategoriesStrict,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  }, publicClient);
  const categories = query.data ?? EMPTY_CATEGORIES;
  const [chosenCategoryId, setCategoryId] = useState<string | undefined>(initialCategoryId);
  const categoryId = chosenCategoryId ?? (autoSelect ? categories[0]?._id ?? '' : '');
  if (chosenCategoryId === undefined && categoryId) setCategoryId(categoryId);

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
