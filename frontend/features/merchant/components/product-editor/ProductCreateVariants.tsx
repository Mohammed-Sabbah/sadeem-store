'use client';

import { useRef, useState } from 'react';
import { ChevronDown, ImagePlus } from 'lucide-react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { prepareBulk } from './prepareCreateVariantBulk';
import { ProductStatusSwitch } from './ProductStatusSwitch';
import { useToast } from '@/components/ui/toast';
import { getAttributeDisplayName, getAttributeKey } from '@/shared/lib/attributeUtils';
import type { CategoryVariantAttribute } from '@/features/store/services/taxonomy.service';
import type { VariantRowState } from '../../types/product-studio.types';

interface Props {
  rows: VariantRowState[];
  onUpdate: (index: number, updates: Partial<VariantRowState>) => void;
  onRemove: (index: number) => void;
  onPickImage: (index: number) => void;
  onAdd?: () => void;
  attributes: CategoryVariantAttribute[];
  setRows: React.Dispatch<React.SetStateAction<VariantRowState[]>>;
  coverImage?: string;
  mode?: 'create' | 'edit';
  onToggleStatus?: (index: number) => void;
  isRestaurantStore?: boolean;
}

export function ProductCreateVariants({
  rows, onUpdate, onRemove, onPickImage, onAdd,
  attributes, setRows, coverImage, mode = 'create', onToggleStatus,
  isRestaurantStore = false,
}: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkStock, setBulkStock] = useState('');
  const [bulkCompare, setBulkCompare] = useState('');
  const [attempted, setAttempted] = useState(false);
  const toast = useToast();
  const names = Object.fromEntries(attributes.map((attribute) => [getAttributeKey(attribute), getAttributeDisplayName(attribute)]));
  const result = prepareBulk(rows, bulkPrice, bulkStock, bulkCompare, !isRestaurantStore);
  const applyBulk = () => {
    setAttempted(true);
    const next = prepareBulk(rows, bulkPrice, bulkStock, bulkCompare, !isRestaurantStore);
    if (next.error) return;
    setRows(next.rows);
    setBulkPrice('');
    setBulkStock('');
    setBulkCompare('');
    setBulkOpen(false);
    toast.trust('تم التحديث', 'تم تطبيق القيم على التوليفات.');
  };
  const rowButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const addButton = useRef<HTMLButtonElement>(null);
  const inputClass = 'h-11 w-full min-w-0 rounded-lg border border-brand-border bg-white px-3 text-start text-sm font-bold tabular-nums text-brand-dark focus:outline-none focus-visible:outline-2 focus-visible:outline-brand-primary';
  const ready = rows.filter((row) => (
    row.price !== '' && Number(row.price) > 0 &&
    (isRestaurantStore || (row.stock !== '' && Number(row.stock) >= 0)) &&
    (row.compareAtPrice === '' || row.compareAtPrice === undefined || Number(row.compareAtPrice) > Number(row.price))
  )).length;

  const removeRow = (index: number) => {
    if (rows[index].dbId && !window.confirm('هل تريد حذف هذه التوليفة المحفوظة عند حفظ التعديلات؟')) return;
    const nextId = rows[index + 1]?.id ?? rows[index - 1]?.id;
    onRemove(index);
    setOpenId(null);
    requestAnimationFrame(() => (nextId ? rowButtons.current[nextId] : addButton.current)?.focus());
  };

  return (
    <div className="space-y-3 border-t border-brand-border/60 pt-5 [&_button]:min-h-11">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="text-sm font-black text-brand-dark">التوليفات</h3>
          <Badge variant="neutral" size="sm">{ready} من {rows.length} جاهزة</Badge>
        </div>
        <Button type="button" variant="soft" size="sm" aria-expanded={bulkOpen} aria-controls="create-variant-bulk" onClick={() => setBulkOpen(!bulkOpen)}>{isRestaurantStore ? 'تعديل الأسعار' : 'تعديل السعر والكمية'}</Button>
      </div>

      {bulkOpen && (
        <section id="create-variant-bulk" className="rounded-xl border border-brand-primary-border bg-brand-primary-soft p-4" aria-label="تعديل جماعي للتوليفات">
          <h4 className="text-sm font-black text-brand-dark">{isRestaurantStore ? 'تعديل جماعي للأسعار' : 'تعديل جماعي للتوليفات'}</h4>
          <p className="mt-1 text-xs leading-relaxed text-brand-muted">اترك الحقول فارغة للإبقاء على قيمها الحالية.</p>
          <div className={`mt-3 grid gap-3 ${isRestaurantStore ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
            <label className="space-y-1 text-xs font-bold text-brand-dark"><span className="block">السعر (₪)</span><input className={inputClass} type="number" min="0.01" step="0.01" value={bulkPrice} onChange={(event) => setBulkPrice(event.target.value)} /></label>
            {!isRestaurantStore && <label className="space-y-1 text-xs font-bold text-brand-dark"><span className="block">الكمية</span><input className={inputClass} type="number" min="0" step="1" value={bulkStock} onChange={(event) => setBulkStock(event.target.value)} /></label>}
            <label className="space-y-1 text-xs font-bold text-brand-dark"><span className="block">السعر قبل الخصم (اختياري)</span><input className={inputClass} type="number" min="0.01" step="0.01" value={bulkCompare} onChange={(event) => setBulkCompare(event.target.value)} /></label>
          </div>
          {attempted && result.error && <p role="alert" className="mt-3 text-xs font-bold text-brand-rose">{'row' in result ? `${result.error === 'missingPrice' ? 'أدخل السعر أولاً أو مع السعر قبل الخصم في' : 'يجب أن يكون السعر قبل الخصم أعلى من السعر في'} ${Object.entries(result.row.attributes).map(([key, value]) => `${names[key] || key}: ${value}`).join('، ') || 'التوليفة'}.` : result.error === 'money' ? 'أدخل سعراً أكبر من صفر وبحد أقصى منزلتين عشريتين.' : 'أدخل كمية صحيحة غير سالبة.'}</p>}
          <Button className="mt-3" type="button" size="sm" disabled={!bulkPrice && (isRestaurantStore || !bulkStock) && !bulkCompare} onClick={applyBulk}>تطبيق على التوليفات</Button>
        </section>
      )}

      <div className="overflow-hidden rounded-xl border border-brand-border/70">
        <div aria-hidden="true" className={`hidden gap-3 border-b border-brand-border/60 bg-brand-surface px-4 py-2 text-xs font-bold text-brand-muted sm:grid ${isRestaurantStore ? 'grid-cols-[2.5rem_minmax(0,1fr)_7rem_1.25rem]' : 'grid-cols-[2.5rem_minmax(0,1fr)_7rem_7rem_1.25rem]'}`}>
          <span /><span>التوليفة</span><span>السعر</span>{!isRestaurantStore && <span>المخزون</span>}<span />
        </div>
        <div className="divide-y divide-brand-border/60">
          {rows.map((row, index) => {
            const pairs = Object.entries(row.attributes);
            const open = openId === row.id;
            const panelId = `create-variant-panel-${row.id}`;
            const outOfStock = !isRestaurantStore && row.stock !== '' && Number(row.stock) === 0;
            const thumb = row.image || coverImage;
            const compareInvalid = row.compareAtPrice !== '' && row.compareAtPrice !== undefined && row.price !== '' && Number(row.compareAtPrice) <= Number(row.price);
            const compareErrorId = `${panelId}-compare-error`;
            return (
              <div key={row.id} className="bg-white">
                <button
                  ref={(element) => { rowButtons.current[row.id] = element; }}
                  type="button"
                  aria-expanded={open}
                  aria-controls={open ? panelId : undefined}
                  onClick={() => setOpenId(open ? null : row.id)}
                  className={`grid w-full grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-x-3 gap-y-1 px-3 py-3 text-right transition-colors hover:bg-brand-surface focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-primary sm:min-h-14 sm:px-4 ${isRestaurantStore ? 'sm:grid-cols-[2.5rem_minmax(0,1fr)_7rem_1.25rem]' : 'sm:grid-cols-[2.5rem_minmax(0,1fr)_7rem_7rem_1.25rem]'}`}
                >
                  <span className="hidden size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-brand-border/60 bg-brand-surface sm:flex">
                    {thumb && <Image src={thumb} alt="" width={40} height={40} unoptimized className="size-10 object-cover" />}
                  </span>

                  <span className="col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm sm:col-start-2">
                    {pairs.length
                      ? pairs.map(([key, value], pairIndex) => (
                        <span key={key} className="inline-flex min-w-0 max-w-full items-baseline gap-x-1">
                          <span className="hidden text-brand-muted sm:inline">{names[key] || key}:</span>
                          <b className="break-words text-brand-dark"><bdi>{value}</bdi></b>
                          {pairIndex < pairs.length - 1 && <span aria-hidden="true" className="text-brand-subtle">·</span>}
                        </span>
                      ))
                      : <span className="text-brand-dark">توليفة بلا خيارات</span>}
                    {mode === 'edit' && (
                      row.status === 'inActive' || row.isEnabled === false
                        ? <span className="inline-flex items-center rounded-full border border-brand-border bg-brand-bg px-2 py-0.5 text-[11px] font-bold text-brand-muted">معطّلة</span>
                        : <span className="inline-flex items-center rounded-full border border-brand-trust-border bg-brand-trust-soft px-2 py-0.5 text-[11px] font-bold text-brand-trust">مفعّلة</span>
                    )}
                  </span>

                  <span className={`col-start-2 row-start-1 flex min-w-0 flex-col items-end gap-x-3 gap-y-0.5 text-xs sm:col-start-3 sm:grid sm:items-center ${isRestaurantStore ? 'sm:grid-cols-1' : 'sm:col-span-2 sm:grid-cols-[7rem_7rem]'}`}>
                    <b className="font-bold tabular-nums text-brand-dark">{row.price === '' ? '—' : <bdi>{row.price} ₪</bdi>}</b>
                    {!isRestaurantStore && <span className="min-w-0 truncate">
                      {row.stock === '' ? <span className="text-brand-muted">—</span>
                        : outOfStock ? <b className="font-bold text-brand-rose">نفدت</b>
                        : <><b className="font-bold tabular-nums text-brand-dark">{row.stock}</b><span className="text-brand-muted sm:hidden"> بالمخزون</span></>}
                    </span>}
                  </span>

                  <ChevronDown aria-hidden="true" size={18} className={`col-start-3 row-start-1 shrink-0 justify-self-end text-brand-muted transition-transform ${isRestaurantStore ? 'sm:col-start-4' : 'sm:col-start-5'} sm:row-start-1 ${open ? 'rotate-180' : ''}`} />
                </button>

                {open && (
                  <div id={panelId} className="border-t border-brand-border/50 bg-brand-surface/40 px-3 pb-3 pt-3 sm:px-4">
                    <div className={`grid ${isRestaurantStore ? 'grid-cols-1 sm:grid-cols-[repeat(2,minmax(0,11rem))]' : 'grid-cols-2 sm:grid-cols-[repeat(3,minmax(0,11rem))]'} gap-3 sm:justify-start`}>
                      <label className="text-[11px] font-bold text-brand-dark">
                        <span className="block pb-1">السعر (₪)</span>
                        <input className={inputClass} type="number" inputMode="decimal" min="0.01" step="0.01" value={row.price} aria-invalid={compareInvalid || undefined} aria-describedby={compareInvalid ? compareErrorId : undefined} onChange={(e) => onUpdate(index, { price: e.target.value === '' ? '' : parseFloat(e.target.value) })} />
                      </label>
                      {!isRestaurantStore && <label className="text-[11px] font-bold text-brand-dark">
                        <span className="block pb-1">الكمية</span>
                        <input className={inputClass} type="number" inputMode="numeric" min="0" step="1" value={row.stock} onChange={(e) => onUpdate(index, { stock: e.target.value === '' ? '' : parseInt(e.target.value, 10) })} />
                      </label>}
                      <label className={!isRestaurantStore ? 'col-span-2 text-[11px] font-bold text-brand-dark sm:col-span-1' : 'text-[11px] font-bold text-brand-dark'}>
                        <span className="block pb-1">السعر قبل الخصم (اختياري)</span>
                        <input className={inputClass} type="number" inputMode="decimal" min="0.01" step="0.01" value={row.compareAtPrice ?? ''} aria-invalid={compareInvalid || undefined} aria-describedby={compareInvalid ? compareErrorId : undefined} onChange={(e) => onUpdate(index, { compareAtPrice: e.target.value === '' ? '' : parseFloat(e.target.value) })} />
                      </label>
                    </div>
                    {compareInvalid && <p id={compareErrorId} role="alert" className="mt-1 text-xs font-bold text-brand-rose">يجب أن يكون السعر قبل الخصم أكبر من سعر البيع.</p>}
                    <div className="mt-3 flex flex-col gap-3 border-t border-brand-border/50 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-3">
                        {mode === 'edit' && row.dbId && (
                          <ProductStatusSwitch
                            checked={row.status !== 'inActive' && row.isEnabled !== false}
                            label="حالة التوليفة"
                            activeText="التوليفة مفعّلة"
                            inactiveText="التوليفة معطّلة"
                            onToggle={() => onToggleStatus?.(index)}
                            variant="pill"
                            className="w-full justify-between sm:w-auto"
                          />
                        )}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Button type="button" size="sm" variant={row.image ? 'soft' : 'outline'} onClick={() => onPickImage(index)}>
                            <ImagePlus aria-hidden="true" size={16} />
                            {row.image ? 'تغيير الصورة' : 'اختيار صورة'}
                          </Button>
                          {!row.image && <span className="text-[11px] font-medium text-brand-muted">تستخدم صورة الغلاف</span>}
                        </div>
                      </div>
                      <Button type="button" size="sm" variant="danger" className="w-full sm:w-auto" onClick={() => removeRow(index)}>حذف التوليفة</Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {onAdd && <Button ref={addButton} type="button" variant="outline" className="w-full border-dashed" onClick={onAdd}>
        <span aria-hidden="true" className="text-base leading-none">+</span>
        إضافة توليفة يدوياً
      </Button>}
    </div>
  );
}
