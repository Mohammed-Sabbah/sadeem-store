'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MAX_PRODUCT_IMAGES } from '../../utils/productMedia';

interface Props {
  images: string[];
  isUploadingImages: boolean;
  mediaMessage: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFilesSelected: (event: React.ChangeEvent<HTMLInputElement> | FileList | File[]) => void;
  onRemoveImage: (index: number) => void;
  onMoveImage?: (from: number, to: number) => void;
  onSetCoverImage?: (index: number) => void;
  protectedImages?: string[];
}

export function ProductCreateGallery({
  images,
  isUploadingImages,
  mediaMessage,
  fileInputRef,
  onFilesSelected,
  onRemoveImage,
  onMoveImage,
  onSetCoverImage,
  protectedImages = [],
}: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const index = selected === null ? -1 : images.indexOf(selected);
  const action = 'min-h-11 px-3 rounded-lg border border-brand-border text-xs font-bold text-brand-dark hover:border-brand-primary disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <section onDragOver={(event) => { event.preventDefault(); if (event.dataTransfer.types.includes('Files')) setDragOver(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false); }}
      onDrop={(event) => { event.preventDefault(); setDragOver(false); if (event.dataTransfer.files.length) onFilesSelected(event.dataTransfer.files); }}
      className={`${dragOver ? 'ring-2 ring-brand-primary' : ''} min-w-0 bg-brand-surface rounded-2xl border border-brand-border/70 p-5 sm:p-7 shadow-xs space-y-4`}>
      <div className="flex items-center justify-between gap-2 border-b border-brand-border/40 pb-3">
        <h2 className="text-sm font-black text-brand-dark">صور المنتج <span className="text-red-500">*</span></h2>
        <span className="text-xs text-brand-muted"><bdi>{images.length.toLocaleString("ar")} من {MAX_PRODUCT_IMAGES.toLocaleString("ar")}</bdi></span>
      </div>
      <p className="text-xs leading-6 text-brand-muted">الصورة الأولى هي الغلاف. اختر صورة للتحكم بها، أو اسحب الصور لإضافتها أو لترتيبها.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-3">
        {images.map((url, i) => (
          <button
            key={`${url}-${i}`}
            type="button"
            draggable
            onDragStart={(event) => { setDragged(i); event.dataTransfer.setData('text/plain', String(i)); event.dataTransfer.effectAllowed = 'move'; }}
            onDragEnd={() => setDragged(null)}
            onDragOver={(event) => { if (dragged !== null) event.preventDefault(); }}
            onDrop={(event) => { if (dragged !== null) { event.preventDefault(); event.stopPropagation(); onMoveImage?.(dragged, i); setDragged(null); } }}
            onClick={() => setSelected(url)}
            aria-pressed={index === i}
            aria-label={`اختيار الصورة ${i + 1}${i === 0 ? '، الغلاف' : ''}`}
            className={`relative aspect-square overflow-hidden rounded-xl border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${index === i ? 'border-brand-primary' : 'border-brand-border/70'}`}
          >
            <Image src={url} alt="" fill unoptimized sizes="(max-width: 640px) 50vw, 200px" className="object-cover" />
            {i === 0 && <Badge variant="primary" size="sm" className="absolute right-2 top-2">الغلاف</Badge>}
          </button>
        ))}
        {images.length < MAX_PRODUCT_IMAGES && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploadingImages}
            className="aspect-square rounded-xl border border-dashed border-brand-border text-xs font-bold text-brand-primary hover:border-brand-primary disabled:opacity-50"
          >
            {isUploadingImages ? 'جارٍ تجهيز الصور...' : '+ إضافة صور'}
          </button>
        )}
      </div>
      {index >= 0 && (
        <div className="space-y-2 border-t border-brand-border/50 pt-3">
          <p className="text-xs font-bold text-brand-dark">الصورة {index + 1} {index === 0 && '· الغلاف'}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={action} disabled={index === 0 || !onSetCoverImage} onClick={() => onSetCoverImage?.(index)}>تعيين غلاف</button>
            <button type="button" className={action} disabled={index === 0 || !onMoveImage} onClick={() => onMoveImage?.(index, index - 1)}>نقل للأمام</button>
            <button type="button" className={action} disabled={index === images.length - 1 || !onMoveImage} onClick={() => onMoveImage?.(index, index + 1)}>نقل للخلف</button>
            <Button type="button" variant="danger" disabled={protectedImages.includes(images[index])} onClick={() => { onRemoveImage(index); setSelected(null); }}>حذف</Button>
          </div>
          {protectedImages.includes(images[index]) && <p className="text-xs leading-6 text-brand-muted">لا يمكن حذف الصورة لأنها مرتبطة بتوليفة محفوظة.</p>}
        </div>
      )}
      <p role="status" className="text-xs leading-6 text-brand-muted">{mediaMessage}</p>
      <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={onFilesSelected} className="hidden" />
    </section>
  );
}
