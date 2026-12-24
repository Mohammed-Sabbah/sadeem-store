import type { StoreSection } from '../../store/utils/storeSections';

export const MAX_SECTIONS = 50;
export const MAX_NAME = 80;
export const MAX_MOVE = 100;

export function checkName(sections: StoreSection[], value: string, editingId?: string) {
  const name = value.trim();
  const duplicate = sections.find(item => item._id !== editingId && item.name.toLowerCase() === name.toLowerCase());
  const error = !name ? 'أدخل اسم القسم.' : name.length > MAX_NAME ? 'الحد الأقصى ٨٠ حرفًا.'
    : duplicate ? 'اسم القسم موجود بالفعل.' : !editingId && sections.length >= MAX_SECTIONS ? 'وصلت للحد الأقصى (٥٠ قسمًا).' : '';
  return { name, duplicate, error };
}

export function reorder(sections: StoreSection[], from: number, to: number) {
  if (!sections[from] || !sections[to] || from === to) return sections;
  const next = [...sections];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function toggleSelection(ids: string[], page: string[]) {
  if (page.every(id => ids.includes(id))) return ids.filter(id => !page.includes(id));
  const next = [...new Set([...ids, ...page])];
  return next.length <= MAX_MOVE ? next : ids;
}

export function initialSectionQuery(destination: string, sections: StoreSection[], counts?: Record<string, number>) {
  const params = new URLSearchParams({ page: '1', limit: String(MAX_MOVE), excludeSectionId: destination });
  if (counts && unassignedCount(sections, counts) > 0) params.set('sectionId', 'unassigned');
  return params;
}

export function unassignedCount(sections: StoreSection[], counts: Record<string, number>) {
  const active = new Set(sections.map(item => item._id));
  return Object.entries(counts).reduce((sum, [id, count]) => active.has(id) ? sum : sum + count, 0);
}
