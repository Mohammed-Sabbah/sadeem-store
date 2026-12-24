'use client';

import React from 'react';
import { ProductCreateGallery } from './ProductCreateGallery';
import { ProductDetailsFields } from './ProductDetailsFields';
import type { CategoryItem } from '@/features/store/services/taxonomy.service';

interface ProductInfoAndMediaCardProps {
  isRestaurantStore?: boolean;
  title: string;
  setTitle: (value: string) => void;
  categoryId: string;
  onCategoryChange: (newId: string) => void;
  categories: CategoryItem[];
  isLoadingCategories: boolean;
  isCategoriesError: boolean;
  onRetryCategories: () => void;
  sectionField: React.ReactNode;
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
  isRestaurantStore = false,
  title,
  setTitle,
  categoryId,
  onCategoryChange,
  categories,
  isLoadingCategories,
  isCategoriesError,
  onRetryCategories,
  sectionField,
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
        <h2 className="m-0 border-b border-brand-border/40 pb-3 text-sm font-black text-brand-dark">بيانات المنتج</h2>
        <ProductDetailsFields sectionField={sectionField} isRestaurantStore={isRestaurantStore} title={title} setTitle={setTitle} categoryId={categoryId}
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
