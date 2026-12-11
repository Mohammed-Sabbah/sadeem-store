/**
 * أداة استخراج خصائص المتغيرات من بيانات قاعدة البيانات مباشرة (Category Attributes Helper)
 * لا تحتوي على أي بيانات وهمية أو قواميس ثابتة - تعتمد 100% على كائن الفئة القادم من MongoDB
 */

export interface AttributeLike {
  key?: string;
  name: string;
  values?: string[];
  type?: string;
}

export type AttributeValueType = 'string' | 'number' | 'boolean';

/**
 * Canonical form of a category attribute type. Legacy category documents may
 * store capitalized types ('String', 'Number', ...); every comparison and every
 * write must go through this helper so those values behave like their lowercase
 * canonical forms instead of failing strict equality checks.
 */
export function normalizeAttributeType(type?: string | null): AttributeValueType {
  const normalized = String(type || '').trim().toLowerCase();
  return normalized === 'number' || normalized === 'boolean' ? normalized : 'string';
}

export function withNormalizedAttributeType<T extends AttributeLike>(attribute: T): T & { type: AttributeValueType } {
  return { ...attribute, type: normalizeAttributeType(attribute.type) };
}

/**
 * Convert one editor attribute value (always stored as a string in form state)
 * to the JSON type the API expects for its category attribute type.
 * Values that cannot be converted are returned unchanged so the API error
 * names the real problem instead of a silent null/NaN being sent.
 */
export function coerceAttributeValueForSave(value: string, type?: string | null): string | number | boolean {
  const attributeType = normalizeAttributeType(type);
  const trimmed = String(value).trim();
  if (attributeType === 'number') {
    const parsed = trimmed === '' ? NaN : Number(trimmed);
    return Number.isFinite(parsed) ? parsed : value;
  }
  if (attributeType === 'boolean') {
    const lowered = trimmed.toLowerCase();
    if (lowered === 'true' || trimmed === 'نعم') return true;
    if (lowered === 'false' || trimmed === 'لا') return false;
    return value;
  }
  return value;
}

export function coerceAttributesForSave(
  attributes: Record<string, string>,
  attributeTypes?: Record<string, string>
): Record<string, string | number | boolean> {
  const typesByLowerKey = new Map(
    Object.entries(attributeTypes || {}).map(([key, type]) => [key.trim().toLowerCase(), type])
  );
  return Object.fromEntries(
    Object.entries(attributes).map(([key, value]) => [
      key,
      coerceAttributeValueForSave(value, attributeTypes?.[key] ?? typesByLowerKey.get(key.trim().toLowerCase())),
    ])
  );
}

/**
 * استخراج المفتاح التقني القادم من قاعدة البيانات
 * إن وُجد key نستخدمه، وإن لم يوجد نستخدم name كما هو من قاعدة البيانات
 */
export function getAttributeKey(attr: AttributeLike | string): string {
  if (typeof attr === 'string') {
    return attr.trim();
  }
  return (attr.key && attr.key.trim()) || (attr.name && attr.name.trim()) || '';
}

/**
 * استخراج الاسم المعروض للمستخدم القادم من قاعدة البيانات
 * إن وُجد name نستخدمه كما هو من قاعدة البيانات
 */
export function getAttributeDisplayName(attr: AttributeLike | string): string {
  if (typeof attr === 'string') {
    return attr.trim();
  }
  return (attr.name && attr.name.trim()) || (attr.key && attr.key.trim()) || '';
}

/**
 * فحص ما إذا كانت الخاصية لوناً لعرض الدائرة اللونية (بناءً على الاسم القادم من DB)
 */
export function isColorAttribute(keyOrName: string): boolean {
  const norm = (keyOrName || '').trim().toLowerCase();
  return norm.includes('لون') || norm.includes('color');
}

/**
 * فحص ما إذا كانت الخاصية مقاساً لعرض دليل المقاسات إن لزم (بناءً على الاسم القادم من DB)
 */
export function isSizeAttribute(keyOrName: string): boolean {
  const norm = (keyOrName || '').trim().toLowerCase();
  return norm.includes('مقاس') || norm.includes('size');
}
