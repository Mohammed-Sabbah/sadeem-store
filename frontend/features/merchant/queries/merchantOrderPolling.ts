export const MERCHANT_ORDER_LIST_REFETCH_INTERVAL_MS = 15_000;
export const MERCHANT_ORDER_DETAIL_REFETCH_INTERVAL_MS = 15_000;
export const MERCHANT_DASHBOARD_REFETCH_INTERVAL_MS = 30_000;

// Polling pauses while the tab is hidden; TanStack also pauses intervals in
// the background by default (refetchIntervalInBackground: false) and these
// queries opt back in to an immediate refetch on window focus.
export function merchantOrderListRefetchInterval(visibilityState?: string) {
  return visibilityState === 'hidden' ? false : MERCHANT_ORDER_LIST_REFETCH_INTERVAL_MS;
}

export function merchantOrderDetailRefetchInterval(status?: string | null, visibilityState?: string) {
  if (visibilityState === 'hidden') return false;
  if (status === 'delivered' || status === 'cancelled') return false;
  return MERCHANT_ORDER_DETAIL_REFETCH_INTERVAL_MS;
}

export function merchantDashboardRefetchInterval(visibilityState?: string) {
  return visibilityState === 'hidden' ? false : MERCHANT_DASHBOARD_REFETCH_INTERVAL_MS;
}
