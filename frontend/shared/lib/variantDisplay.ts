export function formatVariantOptions(options: [string, string][], storeType?: string) {
  return options.map(([key, value]) => {
    let label = key;
    if (storeType === 'restaurant') {
      if (key === 'size') label = 'الحجم';
      if (key === 'flavor') label = 'النكهة';
      if (key === 'piece_count') label = 'عدد القطع';
      if (key === 'weight') label = 'الوزن';
    }
    return `${label}: ${value}`;
  }).join(' · ');
}

// Older order snapshots can contain display text instead of serialized attributes.
export function formatOrderVariant(details?: string, storeType?: string) {
  if (!details || storeType !== 'restaurant') return details;
  try {
    const attributes = JSON.parse(details);
    if (!attributes || typeof attributes !== 'object' || Array.isArray(attributes)) return details;
    const entries = Object.entries(attributes);
    if (entries.some(([, value]) => !['string', 'number', 'boolean'].includes(typeof value))) return details;
    return formatVariantOptions(entries.map(([key, value]) => [key, String(value)]), storeType);
  } catch {
    return details;
  }
}
