// Shared by push and the existing newest-first pending list for one merchant session.
export function createOrderAlertTracker() {
  const seen = new Set<string>();
  let newest: number | undefined;

  function accept(id: string) {
    if (!id || seen.has(id)) return false;
    seen.add(id);
    if (seen.size > 500) seen.delete(seen.values().next().value!);
    return true;
  }

  function observe(orders: { _id: string; createdAt: string }[]) {
    const previous = newest;
    newest ??= 0;
    const incoming: string[] = [];
    for (const order of orders) {
      const time = Date.parse(order.createdAt);
      if (!Number.isFinite(time)) continue;
      newest = Math.max(newest, time);
      // Seed the initial snapshot silently. Ignore older rows filling vacated slots.
      if (accept(order._id) && previous !== undefined && time >= previous) incoming.push(order._id);
    }
    return incoming;
  }

  return { accept, observe };
}
