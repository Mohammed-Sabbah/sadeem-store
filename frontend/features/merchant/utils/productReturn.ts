export function productListHref(returnQuery: string | null): string {
  const query = returnQuery ? new URLSearchParams(returnQuery).toString() : '';
  return query ? `/merchant/products?${query}` : '/merchant/products';
}
