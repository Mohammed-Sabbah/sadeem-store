export type StoreSection = { _id: string; name: string };

type SectionProduct = { sectionId?: string | null };

export function groupStoreProducts<T extends SectionProduct>(sections: StoreSection[], products: T[]) {
  const groups = new Map(sections.map(section => [section._id, { ...section, products: [] as T[] }]));
  const other: T[] = [];
  for (const product of products) {
    const group = product.sectionId && groups.get(product.sectionId);
    if (group) group.products.push(product);
    else other.push(product);
  }
  const populated = [...groups.values()].filter(group => group.products.length > 0);
  if (!populated.length) return [];
  return other.length ? [...populated, { _id: 'unassigned', name: 'منتجات أخرى', products: other }] : populated;
}
