'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getOrThrow, patchOrThrow } from '@/shared/lib/coreApi';
import type { StoreSection } from '@/features/store/utils/storeSections';
import { useMerchantKeys } from './useMerchantKeys';

const sectionsPath = '/api/stores/me/sections';

export type SectionList = { sections: StoreSection[]; revision: number };
export type SectionDraft = { _id?: string; name: string };

export function useStoreSections() {
  const { keys, owner } = useMerchantKeys();
  return useQuery({
    queryKey: keys.sections(),
    enabled: Boolean(owner?.storeId),
    queryFn: () => getOrThrow<SectionList>(sectionsPath, { cache: 'no-store' }),
  });
}

export function saveStoreSections(revision: number, sections: SectionDraft[]) {
  return patchOrThrow<SectionList>(sectionsPath, { revision, sections });
}

export function moveStoreProducts(productIds: string[], sectionId: string | null) {
  return patchOrThrow<{ count: number }>(sectionsPath + '/products', { productIds, sectionId });
}

export function useSaveSections() {
  const { keys, isCurrent } = useMerchantKeys();
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ revision, sections }: { revision: number; sections: SectionDraft[] }) =>
      saveStoreSections(revision, sections.map(({ _id, name }) => ({ _id, name }))),
    onSuccess: async result => {
      if (!isCurrent()) return;
      await client.cancelQueries({ queryKey: keys.sections() });
      client.setQueryData(keys.sections(), result);
      void client.invalidateQueries({ queryKey: keys.products() });
    },
    onError: () => {
      if (isCurrent()) void client.invalidateQueries({ queryKey: keys.sections() });
    },
  });
}

export function useSectionCounts() {
  const { keys, owner } = useMerchantKeys();
  return useQuery({
    queryKey: [...keys.products(), 'section-counts'],
    enabled: Boolean(owner?.storeId),
    queryFn: () => getOrThrow<{ counts: Record<string, number> }>(sectionsPath + '/counts', { cache: 'no-store' }),
  });
}
