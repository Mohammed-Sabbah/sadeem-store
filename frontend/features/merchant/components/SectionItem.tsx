import { useState } from 'react';
import Image from 'next/image';
import { productImageUrl } from '@/shared/lib/productImages';
import type { SellerProduct } from '../services/product.service';

export function SectionItem({ product, detail }: { product: SellerProduct; detail?: string }) {
  const [failed, setFailed] = useState('');
  const image = product.images?.[0] || product.image;
  const prices = product.variants.map(v => v.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return <>
    {image && failed !== image ? <Image onError={() => setFailed(image)} unoptimized src={productImageUrl(image, 'thumbnail')} alt="" width={40} height={40}
      className="size-10 shrink-0 rounded-lg object-cover" /> : <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-bg">س</span>}
    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{product.title}
      {detail && <small className="block text-brand-muted">{detail}</small>}
    </span>
    {prices.length ? <bdi className="text-xs font-bold tabular-nums">{min === max ? min : min + ' – ' + max} ₪</bdi> : <small className="text-brand-muted">السعر غير متاح</small>}
  </>;
}
