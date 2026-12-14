const validStatuses = new Set(['open', 'pending', 'preparing', 'ready', 'collecting', 'collected', 'in_delivery', 'delivered', 'cancelled']);

export function applyPendingOrderSearch(raw: string, values: Record<string, string>, draft: string) {
  if ('search' in values) return { values, resetPage: false };
  const search = draft.trim().slice(0, 100);
  return { values: { ...values, search }, resetPage: search !== parseOrderListParams(raw).search };
}

export function parseOrderListParams(raw: string) {
  const params = new URLSearchParams(raw);
  const requestedStatus = params.get('status') || '';
  const status = requestedStatus;
  const validStatus = status === '' || validStatuses.has(status);
  const search = (params.get('search') || '').trim().slice(0, 100);
  const candidate = Number(params.get('page') || 1);
  const page = Number.isInteger(candidate) && candidate >= 1 && candidate <= 1000000 ? candidate : 1;
  const apiQuery = new URLSearchParams({ page: String(page), limit: '10' });
  if (status && validStatus) apiQuery.set('status', status);
  if (search) apiQuery.set('search', search);
  const normalized = new URLSearchParams(raw);
  if (search) normalized.set('search', search); else normalized.delete('search');
  if (page > 1) normalized.set('page', String(page)); else normalized.delete('page');
  return { status, validStatus, search, page, apiQuery: apiQuery.toString(), normalized: normalized.toString() };
}
