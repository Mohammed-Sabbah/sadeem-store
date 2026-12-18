'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { CategoryImage } from '@/components/ui/CategoryImage';

interface Props {
  original?: string;
  value?: File | '';
  onChange: (value: File | '' | undefined) => void;
  disabled: boolean;
}

export function CategoryImageField({ original, value, onChange, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const src = value === undefined ? original : value ? preview : '';
  function select(file?: File) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setError('اختر صورة بصيغة JPG أو PNG أو WebP.');
    } else if (file.size > 10 * 1024 * 1024 || !file.size) {
      setError('اختر صورة غير فارغة بحجم لا يتجاوز 10 ميغابايت.');
    } else {
      setError('');
      setPreview(URL.createObjectURL(file));
      onChange(file);
    }
  }

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-2">
      <legend className="text-xs font-bold text-brand-dark">صورة الفئة <span className="font-normal text-brand-muted">(اختياري)</span></legend>
      <div className="flex items-center gap-3">
        <div className="size-20 shrink-0 overflow-hidden rounded-[18px] border border-brand-border bg-white">
          <CategoryImage src={src} alt="معاينة صورة الفئة" />
        </div>
        <div className="min-w-0 space-y-1">
          <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp"
            onChange={event => { select(event.target.files?.[0]); event.target.value = ''; }} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => input.current?.click()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-primary-soft px-3 text-xs font-bold text-brand-primary focus-visible:outline-2">
              <ImagePlus size={16} aria-hidden />{src ? 'تغيير الصورة' : 'اختيار صورة'}
            </button>
            {src && <button type="button" onClick={() => { setError(''); setPreview(''); onChange(original ? '' : undefined); }}
              className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-red-700">
              <Trash2 size={14} aria-hidden />إزالة
            </button>}
            {original && value !== undefined && <button type="button" onClick={() => { setError(''); setPreview(''); onChange(undefined); }}
              className="min-h-10 text-xs text-brand-primary underline">استعادة الأصلية</button>}
          </div>
          <p className="text-[11px] leading-relaxed text-brand-muted">يفضّل استخدام صورة مربعة. الحد الأقصى 10 ميغابايت بصيغة JPG أو PNG أو WebP.</p>
        </div>
      </div>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </fieldset>
  );
}
