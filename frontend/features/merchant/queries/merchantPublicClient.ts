import { createContext } from 'react';
import type { QueryClient } from '@tanstack/react-query';

export const MerchantPublicQueryClientContext = createContext<QueryClient | undefined>(undefined);
export const MerchantCacheActiveContext = createContext<() => boolean>(() => false);
