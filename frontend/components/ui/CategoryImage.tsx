'use client';

import { useState } from 'react';
import { Shapes } from 'lucide-react';

export function CategoryImage({ src, alt = '' }: { src?: string; alt?: string }) {
  const [failed, setFailed] = useState<string>();
  if (!src?.trim() || src === failed) {
    return (
      <span aria-hidden="true" className="grid size-full place-items-center bg-brand-primary-soft text-brand-primary">
        <Shapes className="size-1/2" strokeWidth={1.5} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" onError={() => setFailed(src)}
      className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
  );
}
