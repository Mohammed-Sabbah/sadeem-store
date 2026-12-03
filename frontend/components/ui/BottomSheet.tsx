'use client';

import React from 'react';
import { Drawer, type DrawerProps } from '@/components/ui/drawer';

export interface BottomSheetProps extends Omit<DrawerProps, 'title'> {
  title: string;
}

/**
 * Backward-compatible BottomSheet facade delegating to the unified Drawer primitive.
 */
export function BottomSheet({
  size = 'md',
  ...props
}: BottomSheetProps) {
  return <Drawer size={size} {...props} />;
}
