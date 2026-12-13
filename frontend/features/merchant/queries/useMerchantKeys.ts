'use client';

import { useAuth } from '@/context/AuthContext';
import { useContext } from 'react';
import { merchantKeys } from './merchant.keys';
import { MerchantCacheActiveContext } from './merchantPublicClient';

export function useMerchantKeys() {
  const { verifiedMerchant } = useAuth();
  const isCurrent = useContext(MerchantCacheActiveContext);
  return { keys: merchantKeys.forOwner(verifiedMerchant), owner: verifiedMerchant, isCurrent };
}
