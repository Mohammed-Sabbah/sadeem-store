'use client';

import { useState, useEffect, useMemo } from 'react';
import { taxonomyService, type CategoryItem } from '@/features/store/services/taxonomy.service';

function isRestaurantCategory(cat: CategoryItem): boolean {
  const haystack = `${cat.slug || ''} ${cat.title || ''}`.toLowerCase();
  return /(restaurant|meal|food|مطعم|مطاعم|وجبات|مأكولات|طعام)/.test(haystack);
}

export function useProductCategories(
  initialCategoryId?: string,
  options?: { isRestaurant?: boolean; lockedCategoryId?: string | null }
) {
  const isRestaurant = Boolean(options?.isRestaurant);
  const lockedCategoryId = options?.lockedCategoryId || '';
  const [allCategories, setAllCategories] = useState<CategoryItem[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoryId, setCategoryId] = useState(initialCategoryId || lockedCategoryId || '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    taxonomyService
      .fetchCategories()
      .then((cats) => {
        if (!isMounted) return;
        setAllCategories(cats);
      })
      .catch((err) => {
        console.error('Error fetching categories:', err);
        if (isMounted) setErrorMessage('تعذر جلب الأقسام من قاعدة البيانات');
      })
      .finally(() => {
        if (isMounted) setIsLoadingCategories(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const categories = useMemo(() => {
    if (lockedCategoryId) {
      const locked = allCategories.filter((c) => c._id === lockedCategoryId);
      if (locked.length > 0) return locked;
    }
    if (!isRestaurant) return allCategories;
    const matched = allCategories.filter(isRestaurantCategory);
    return matched.length > 0 ? matched : allCategories;
  }, [allCategories, isRestaurant, lockedCategoryId]);

  // Keep categoryId aligned with locked/store category
  useEffect(() => {
    if (lockedCategoryId && categories.some((c) => c._id === lockedCategoryId)) {
      if (categoryId !== lockedCategoryId) {
        setCategoryId(lockedCategoryId);
      }
      return;
    }
    if (categories.length === 0) return;
    if (!categoryId || (isRestaurant && !categories.some((c) => c._id === categoryId))) {
      setCategoryId(categories[0]._id);
    }
  }, [categories, categoryId, isRestaurant, lockedCategoryId]);

  // Sync if initialCategoryId is provided later (e.g. edit mode after fetch)
  useEffect(() => {
    if (initialCategoryId && initialCategoryId !== categoryId) {
      setCategoryId(initialCategoryId);
    }
  }, [initialCategoryId]);

  const activeCategory = useMemo(() => {
    return categories.find((c) => c._id === categoryId);
  }, [categories, categoryId]);

  const categoryAttributes = useMemo(() => {
    return activeCategory?.variantAttributes || [];
  }, [activeCategory]);

  const categorySupportsVariants = categoryAttributes.length > 0;

  return {
    categories,
    isLoadingCategories,
    categoryId,
    setCategoryId,
    activeCategory,
    categoryAttributes,
    categorySupportsVariants,
    errorMessage,
  };
}
