import type { VariantRowState } from '../../types/product-studio.types';

type BulkResult = { rows: VariantRowState[]; error?: undefined } | { rows: VariantRowState[]; error: 'compare' | 'missingPrice'; row: VariantRowState } | { rows: VariantRowState[]; error: 'money' | 'stock' };

export function prepareBulk(
  rows: VariantRowState[],
  priceInput: string,
  stockInput: string,
  compareInput: string,
  manageStock = true
): BulkResult {
  const price = priceInput === '' ? undefined : Number(priceInput);
  const stock = stockInput === '' ? undefined : Number(stockInput);
  const compare = compareInput === '' ? undefined : Number(compareInput);
  const validMoney = (input: string, value: number | undefined) => value === undefined || (/^\d+(?:\.\d{1,2})?$/.test(input) && Number.isFinite(value) && value > 0);
  if (!validMoney(priceInput, price) || !validMoney(compareInput, compare)) return { rows, error: 'money' };
  if (manageStock && stock !== undefined && (!Number.isInteger(stock) || stock < 0)) return { rows, error: 'stock' };
  const active = rows.filter((row) => row.status !== 'inActive' && row.isEnabled !== false);
  const missingPrice = compare !== undefined && active.find((row) => (price ?? row.price) === '');
  if (missingPrice) return { rows, error: 'missingPrice', row: missingPrice };
  const invalid = (price !== undefined || compare !== undefined) && active.find((row) => {
    const effectivePrice = price ?? row.price;
    const effectiveCompare = compare ?? row.compareAtPrice;
    return effectivePrice !== '' && effectiveCompare !== '' && effectiveCompare !== undefined && Number(effectiveCompare) <= Number(effectivePrice);
  });
  if (invalid) return { rows, error: 'compare', row: invalid };
  return { rows: rows.map((row) => row.status === 'inActive' || row.isEnabled === false ? row : { ...row, ...(price !== undefined && { price }), ...(manageStock && stock !== undefined && { stock }), ...(compare !== undefined && { compareAtPrice: compare }) }) };
}
