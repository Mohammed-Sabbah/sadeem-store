'use client';

import React from 'react';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';

interface ProductDeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isDeleting: boolean;
  productTitle: string;
}

export function ProductDeleteModal({
  isOpen,
  onClose,
  onConfirm,
  isDeleting,
  productTitle,
}: ProductDeleteModalProps) {
  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="تأكيد حذف المنتج" size="sm"
      dismissOnBackdrop={!isDeleting} showCloseButton={!isDeleting}
      footer={<div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" disabled={isDeleting} onClick={onClose}>إلغاء</Button>
        <Button type="button" variant="danger" className="flex-1" isLoading={isDeleting} onClick={onConfirm}>حذف المنتج</Button>
      </div>}>
      <p className="text-sm leading-6 text-brand-muted">هل تريد حذف المنتج «{productTitle}»؟</p>
    </Drawer>
  );
}
