'use client';

import React from 'react';
import { Drawer } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';

interface ReviewDeleteDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isDeleting: boolean;
}

export function ReviewDeleteDrawer({
  isOpen,
  onClose,
  onConfirm,
  isDeleting,
}: ReviewDeleteDrawerProps) {
  return (
    <Drawer
      isOpen={isOpen}
      onClose={() => {
        if (!isDeleting) onClose();
      }}
      title="حذف التقييم"
      size="sm"
      containFocus
      dismissOnBackdrop={!isDeleting}
      showCloseButton={!isDeleting}
      footer={
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1" disabled={isDeleting} onClick={onClose}>
            إلغاء
          </Button>
          <Button type="button" variant="danger" className="flex-1" isLoading={isDeleting} onClick={onConfirm}>
            حذف التقييم
          </Button>
        </div>
      }
    >
      <p className="m-0 text-sm leading-6 text-[var(--brand-muted)]">
        هل تريد حذف تقييمك؟ سيُزال من صفحة المنتج ويُحدّث متوسط التقييم.
      </p>
    </Drawer>
  );
}
