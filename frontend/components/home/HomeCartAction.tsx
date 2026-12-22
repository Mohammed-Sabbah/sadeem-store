'use client';

import Link from 'next/link';
import { useState } from 'react';
import { IconPlus } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useCart } from '@/context/CartContext';
import type { CatalogProduct } from '@/features/catalog/catalog.service';
import { isRestaurantOpenNow, isRestaurantStore } from '@/features/store/utils/restaurantHours';

interface HomeCartActionProps {
  product: CatalogProduct;
  placement: 'meal' | 'budget';
}

export function HomeCartAction({ product, placement }: HomeCartActionProps) {
  const { addToCart, openQuickCart } = useCart();
  const { success, error } = useToast();
  const [adding, setAdding] = useState(false);
  const closed = isRestaurantStore(product.vendor) && !isRestaurantOpenNow(product.vendor);
  const available = product.inStock && !closed;
  const colors = placement === 'meal'
    ? 'bg-[#F47C21] hover:bg-[#E06A12] text-white'
    : 'bg-[#EFEDFF] hover:bg-[var(--brand-primary)] text-[#4836C3] hover:text-white';

  // The catalog price can refer to a different variant than the default ID.
  if (available && (!product.isSimple || product.variants.length !== 1 || !product.variantId)) {
    return (
      <Link
        href={`/product/${product.id}`}
        aria-label={`عرض خيارات ${product.title}`}
        className={`shrink-0 rounded-full px-2.5 min-h-[33px] inline-flex items-center text-[11px] font-semibold no-underline ${colors}`}
      >
        الخيارات
      </Link>
    );
  }

  async function handleAdd() {
    if (!available) {
      error('غير متوفر حالياً', closed ? 'المطعم مغلق حالياً' : 'هذا الصنف غير متوفر حالياً');
      return;
    }
    if (adding) return;
    setAdding(true);
    try {
      const result = await addToCart(product, 1);
      if (result.success) {
        success('أضيف إلى السلة', product.title, {
          label: 'عرض السلة',
          onClick: () => openQuickCart(),
        });
      } else {
        error(result.message || 'تعذر حفظ السلة');
      }
    } finally {
      setAdding(false);
    }
  }

  return (
    <button
      type="button"
      disabled={adding}
      aria-label={`أضف ${product.title}`}
      onClick={handleAdd}
      className={`relative shrink-0 rounded-full grid place-items-center border-0 cursor-pointer transition-colors active:scale-95 after:content-[''] after:absolute after:-inset-1.5 disabled:opacity-60 ${
        placement === 'meal' ? 'size-[30px]' : 'size-[33px]'
      } ${available ? colors : 'bg-[#EEEEF4] text-[#787E92]'}`}
    >
      <IconPlus size={16} aria-hidden="true" />
    </button>
  );
}
