'use client';

import React from 'react';
import { Coins, RefreshCw, RotateCcw, ShieldAlert, ShieldCheck, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  RETURN_FAULT_META,
  RETURN_STATUS_META,
  RETURN_TYPE_META,
  type ReturnFaultParty,
  type ReturnRequestStatus,
  type ReturnRequestType,
} from '../types/return.types';

export function ReturnStatusBadge({
  status,
  size = 'sm',
}: {
  status: ReturnRequestStatus;
  size?: 'sm' | 'md';
}) {
  const meta = RETURN_STATUS_META[status] || RETURN_STATUS_META.requested;
  return (
    <Badge variant={meta.badgeVariant} size={size}>
      {meta.label}
    </Badge>
  );
}

export function ReturnTypeBadge({
  type,
  size = 'sm',
}: {
  type: ReturnRequestType;
  size?: 'sm' | 'md';
}) {
  const meta = RETURN_TYPE_META[type];
  const variant =
    type === 'exchange' ? 'primary' : type === 'compensation' ? 'trust' : 'neutral';

  return (
    <Badge variant={variant} size={size}>
      {type === 'exchange' ? (
        <RefreshCw className="w-3 h-3 shrink-0" aria-hidden="true" />
      ) : type === 'compensation' ? (
        <Coins className="w-3 h-3 shrink-0" aria-hidden="true" />
      ) : (
        <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
      )}
      <span>{meta.shortLabel}</span>
    </Badge>
  );
}

export function ReturnFaultBadge({
  faultParty,
  size = 'sm',
}: {
  faultParty?: ReturnFaultParty | null;
  size?: 'sm' | 'md';
}) {
  if (!faultParty) return null;
  const meta = RETURN_FAULT_META[faultParty];
  const variant =
    faultParty === 'merchant' ? 'warning' : faultParty === 'platform' ? 'trust' : 'outline';

  return (
    <Badge variant={variant} size={size}>
      {faultParty === 'merchant' ? (
        <ShieldAlert className="w-3 h-3 shrink-0" aria-hidden="true" />
      ) : faultParty === 'platform' ? (
        <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
      ) : (
        <UserCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
      )}
      <span>{meta.label}</span>
    </Badge>
  );
}
