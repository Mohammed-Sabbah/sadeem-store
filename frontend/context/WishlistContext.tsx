'use client';

import React, { createContext, useCallback, useContext, useSyncExternalStore } from 'react';
import type { Product } from '@/types';
import type { CatalogProduct } from '@/features/catalog/catalog.service';

export type WishlistProduct = Product | CatalogProduct;

const WISHLIST_STORAGE_KEY = 'sadeem_wishlist_v1';
const WISHLIST_CHANGE_EVENT = 'sadeem:wishlist-change';
const EMPTY_LIST: WishlistProduct[] = [];

let cachedRaw: string | null = null;
let cachedParsed: WishlistProduct[] = EMPTY_LIST;

function readWishlistSnapshot(): WishlistProduct[] {
  if (typeof window === 'undefined') return EMPTY_LIST;
  try {
    const raw = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    if (!raw) {
      cachedParsed = EMPTY_LIST;
      return EMPTY_LIST;
    }
    const parsed = JSON.parse(raw);
    cachedParsed = Array.isArray(parsed) ? parsed : EMPTY_LIST;
    return cachedParsed;
  } catch {
    return EMPTY_LIST;
  }
}

function getServerSnapshot(): WishlistProduct[] {
  return EMPTY_LIST;
}

function subscribeWishlist(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === WISHLIST_STORAGE_KEY) callback();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(WISHLIST_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(WISHLIST_CHANGE_EVENT, callback);
  };
}

function writeWishlistStorage(nextItems: WishlistProduct[]) {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(nextItems);
    cachedRaw = serialized;
    cachedParsed = nextItems;
    window.localStorage.setItem(WISHLIST_STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(WISHLIST_CHANGE_EVENT));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

interface WishlistContextValue {
  items: WishlistProduct[];
  totalWished: number;
  isWished: (productId: string) => boolean;
  toggleWishlist: (product: WishlistProduct) => boolean;
  removeFromWishlist: (productId: string) => void;
  clearWishlist: () => void;
}

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(subscribeWishlist, readWishlistSnapshot, getServerSnapshot);

  const isWished = useCallback(
    (productId: string) => items.some((p) => p.id === productId),
    [items]
  );

  const toggleWishlist = useCallback((product: WishlistProduct): boolean => {
    const current = readWishlistSnapshot();
    const exists = current.some((p) => p.id === product.id);
    if (exists) {
      writeWishlistStorage(current.filter((p) => p.id !== product.id));
      return false;
    }
    writeWishlistStorage([product, ...current]);
    return true;
  }, []);

  const removeFromWishlist = useCallback((productId: string) => {
    const current = readWishlistSnapshot();
    writeWishlistStorage(current.filter((p) => p.id !== productId));
  }, []);

  const clearWishlist = useCallback(() => {
    writeWishlistStorage([]);
  }, []);

  return (
    <WishlistContext.Provider
      value={{
        items,
        totalWished: items.length,
        isWished,
        toggleWishlist,
        removeFromWishlist,
        clearWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist(): WishlistContextValue {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error('useWishlist must be used within WishlistProvider');
  }
  return ctx;
}
