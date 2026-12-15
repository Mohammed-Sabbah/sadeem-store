'use client';

import React from 'react';
import { ProductCreateGallery } from './ProductCreateGallery';
import { ProductDetailsFields } from './ProductDetailsFields';
import type { CategoryItem } from '@/features/store/services/taxonomy.service';
import type { ProductItem } from '../../types/merchant.types';
import type { ProductEditorMode } from '../../types/product-studio.types';

interface ProductInfoAndMediaCardProps {
  mode: ProductEditorMode;
  isRestaurantStore?: boolean;
  product?: ProductItem | null;
  title: string;
  setTitle: (value: string) => void;
  categoryId: string;
  onCategoryChange: (newId: string) => void;
  categories: CategoryItem[];
  isLoadingCategories: boolean;
  isCategoriesError: boolean;
  onRetryCategories: () => void;
  description: string;
  setDescription: (value: string) => void;
  images: string[];
  isUploadingImages: boolean;
  mediaMessage: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFilesSelected: (e: React.ChangeEvent<HTMLInputElement> | FileList | File[]) => void;
  onRemoveImage: (index: number) => void;
  onMoveImage?: (fromIndex: number, toIndex: number) => void;
  onSetCoverImage?: (index: number) => void;
  protectedImages?: string[];
}

export function ProductInfoAndMediaCard({
  mode,
  isRestaurantStore = false,
  product,
  title,
  setTitle,
  categoryId,
  onCategoryChange,
  categories,
  isLoadingCategories,
  isCategoriesError,
  onRetryCategories,
  description,
  setDescription,
  images,
  isUploadingImages,
  mediaMessage,
  fileInputRef,
  onFilesSelected,
  onRemoveImage,
  onMoveImage,
  onSetCoverImage,
  protectedImages,
}: ProductInfoAndMediaCardProps) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[3fr_2fr]">
      <section className="min-w-0 space-y-5 rounded-2xl border border-brand-border/70 bg-brand-surface p-5 shadow-xs sm:p-7">
        <div className="flex items-center justify-between border-b border-brand-border/40 pb-3">
          <h2 className="text-sm font-black text-brand-dark">بيانات المنتج</h2>
          {mode === 'edit' && product?._id && <span className="text-[10px] font-bold text-brand-muted">المعرف: {product._id.slice(-6)}</span>}
        </div>
        <ProductDetailsFields mode={mode} isRestaurantStore={isRestaurantStore} title={title} setTitle={setTitle} categoryId={categoryId}
          onCategoryChange={onCategoryChange} categories={categories} isLoadingCategories={isLoadingCategories}
          isCategoriesError={isCategoriesError} onRetryCategories={onRetryCategories}
          description={description} setDescription={setDescription} />
      </section>
      <ProductCreateGallery images={images} isUploadingImages={isUploadingImages} mediaMessage={mediaMessage}
        fileInputRef={fileInputRef} onFilesSelected={onFilesSelected} onRemoveImage={onRemoveImage}
        onMoveImage={onMoveImage} onSetCoverImage={onSetCoverImage} protectedImages={protectedImages} />
    </div>
  );
}
