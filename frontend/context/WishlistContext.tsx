'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useAuth } from '@/context/AuthContext';
import { wishlistService } from '@/features/wishlist/wishlist.service';
import {
  wishlistItems,
  type WishlistMutation,
  type WishlistProduct,
  type WishlistResult,
} from '@/features/wishlist/wishlist.types';
import {
  claimGuestWishlist,
  isMongoId,
  readGuestWishlist,
  saveGuestWishlist,
} from '@/features/wishlist/wishlist.storage';

export type { WishlistProduct };

type Status = 'loading' | 'ready' | 'saving' | 'error';

interface WishlistState {
  owner: string | null;
  items: WishlistProduct[];
  revision: number | null;
  status: Status;
  error: string | null;
}

interface WishlistContextValue {
  items: WishlistProduct[];
  totalWished: number;
  status: Status;
  error: string | null;
  isWished: (productId: string) => boolean;
  refreshWishlist: () => Promise<void>;
  toggleWishlist: (product: WishlistProduct) => Promise<WishlistResult>;
  removeFromWishlist: (productId: string) => Promise<WishlistResult>;
  clearWishlist: () => Promise<WishlistResult>;
}

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

const loadingState = (owner: string | null): WishlistState => ({
  owner,
  items: [],
  revision: null,
  status: 'loading',
  error: null,
});

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'تعذر حفظ المفضلة، حاول مجددًا';

async function transferLock<T>(work: () => T): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('sadeem-wishlist-transfer', work);
  }
  return work();
}

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const owner = user?.role === 'customer' ? user.id : null;
  const [state, setState] = useState<WishlistState>(() => loadingState(null));

  const identity = useRef({ owner, isLoading });
  identity.current = { owner, isLoading };
  const current = useRef(state);
  current.current = state;
  const generation = useRef(0);
  const busy = useRef(false);

  const refreshWishlist = useCallback(async (transferGuest = false) => {
    const { owner: account, isLoading: authLoading } = identity.current;
    if (authLoading || busy.current) return;

    const token = ++generation.current;
    const active = () =>
      generation.current === token &&
      identity.current.owner === account &&
      !identity.current.isLoading;

    setState((previous) => ({
      ...previous,
      owner: account,
      status: 'loading',
      error: null,
      items: previous.owner === account ? previous.items : [],
    }));

    try {
      if (!account) {
        const items = readGuestWishlist(localStorage);
        if (active()) {
          setState({ owner: null, items, revision: null, status: 'ready', error: null });
        }
        return;
      }

      const fetchAccount = async () => {
        const response = await wishlistService.get();
        if (!response.success || !response.data) {
          throw new Error(response.message || 'تعذر تحميل المفضلة');
        }
        if (response.data.wishlist.ownerId !== account) {
          throw new Error('تغيّر الحساب، أعد تحميل المفضلة');
        }
        return response.data.wishlist;
      };

      let wishlist = await fetchAccount();
      if (!active()) return;

      let warning: string | null = null;
      if (transferGuest) {
        let guest: WishlistProduct[] = [];
        try {
          guest = await transferLock(() => (active() ? claimGuestWishlist(localStorage) : []));
        } catch (error) {
          warning = messageOf(error);
        }
        if (!active()) return;

        const importIds = Array.from(
          new Set(
            guest
              .map((item) => item.id)
              .filter((id) => isMongoId(id))
              .map((id) => id.toLowerCase())
          )
        );

        if (importIds.length > 0) {
          try {
            const response = await wishlistService.import(
              account,
              wishlist.revision,
              importIds.map((productId) => ({ productId }))
            );
            if (!active()) return;

            if (response.success && response.data?.wishlist.ownerId === account) {
              wishlist = response.data.wishlist;
            } else {
              warning =
                response.statusCode === 409
                  ? 'تغيّرت مفضلة الحساب ولم تُنقل بعض العناصر المحلية'
                  : 'لم نتأكد من نقل عناصر المفضلة المحلية بالكامل';
              wishlist = await fetchAccount();
            }
          } catch {
            warning = 'لم نتأكد من نقل عناصر المفضلة المحلية بالكامل';
            wishlist = await fetchAccount();
          }
        }
      }

      if (active()) {
        setState({
          owner: account,
          items: wishlistItems(wishlist),
          revision: wishlist.revision,
          status: 'ready',
          error: warning,
        });
      }
    } catch (error) {
      if (active()) {
        setState((previous) => ({
          ...previous,
          status: account ? 'error' : 'ready',
          error: messageOf(error),
        }));
      }
    }
  }, []);

  useEffect(() => {
    if (isLoading) return;
    busy.current = false;
    void refreshWishlist(true);
    return () => {
      generation.current += 1;
    };
  }, [owner, isLoading, refreshWishlist]);

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && identity.current.owner) {
        void refreshWishlist();
      }
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [refreshWishlist]);

  const change = async (
    mutation: Omit<WishlistMutation, 'ownerId' | 'revision'>,
    guestChange: (items: WishlistProduct[]) => WishlistProduct[],
    addedFlag?: boolean
  ): Promise<WishlistResult> => {
    const snapshot = current.current;
    const account = identity.current.owner;
    if (
      identity.current.isLoading ||
      snapshot.owner !== account ||
      snapshot.status !== 'ready' ||
      busy.current
    ) {
      return { success: false, message: 'انتظر تحميل المفضلة أو أعد المحاولة' };
    }

    busy.current = true;
    const token = ++generation.current;
    const active = () => generation.current === token && identity.current.owner === account;
    const commit = (next: WishlistState) => {
      current.current = next;
      setState(next);
    };

    commit({ ...snapshot, status: 'saving', error: null });

    try {
      if (!account) {
        const writeGuest = () => {
          if (!active()) return null;
          const stored = readGuestWishlist(localStorage);
          const items = guestChange(stored);
          if (items.length > 50) {
            throw new Error('الحد الأقصى للمفضلة هو 50 منتجًا');
          }
          try {
            saveGuestWishlist(localStorage, items);
          } catch {
            return { items, error: 'تعذر حفظ المفضلة على هذا الجهاز' };
          }
          return { items, error: null };
        };

        const result = await transferLock(writeGuest);
        if (!result || !active()) {
          return { success: false, message: 'تغيّر الحساب، أعد المحاولة' };
        }
        commit({ ...snapshot, items: result.items, status: 'ready', error: result.error });
        if (result.error) return { success: false, message: result.error };
        return { success: true, ...(addedFlag !== undefined && { added: addedFlag }) };
      }

      if (snapshot.revision === null) throw new Error('أعد تحميل المفضلة');
      const response = await wishlistService.mutate({
        ...mutation,
        ownerId: account,
        revision: snapshot.revision,
      });

      if (!active()) {
        return { success: false, message: 'تغيّر الحساب، أعد المحاولة' };
      }

      if (!response.success || !response.data) {
        if (response.statusCode === 409) {
          const fresh = await wishlistService.get();
          if (active() && fresh.success && fresh.data && fresh.data.wishlist.ownerId === account) {
            commit({
              owner: account,
              items: wishlistItems(fresh.data.wishlist),
              revision: fresh.data.wishlist.revision,
              status: 'ready',
              error: 'تغيّرت المفضلة من جهاز آخر، راجعها وأعد المحاولة',
            });
          } else {
            throw new Error('تعذر تحديث المفضلة، أعد تحميلها');
          }
          return { success: false, message: 'تغيّرت المفضلة، راجعها وأعد المحاولة' };
        }
        throw new Error(response.message || 'تعذر حفظ المفضلة');
      }

      if (response.data.wishlist.ownerId !== account) {
        throw new Error('تغيّر الحساب، أعد تحميل المفضلة');
      }

      commit({
        owner: account,
        items: wishlistItems(response.data.wishlist),
        revision: response.data.wishlist.revision,
        status: 'ready',
        error: null,
      });

      return { success: true, ...(addedFlag !== undefined && { added: addedFlag }) };
    } catch (error) {
      if (active()) {
        commit({
          ...snapshot,
          status: account ? 'error' : 'ready',
          error: messageOf(error),
        });
      }
      return { success: false, message: messageOf(error) };
    } finally {
      if (active()) busy.current = false;
    }
  };

  const isWished = useCallback(
    (productId: string) => state.items.some((p) => p.id === productId),
    [state.items]
  );

  const toggleWishlist = async (product: WishlistProduct): Promise<WishlistResult> => {
    const account = identity.current.owner;
    if (account && !isMongoId(product.id)) {
      return { success: false, message: 'معرّف المنتج غير صالح' };
    }

    const exists = current.current.items.some((p) => p.id === product.id);
    if (exists) {
      return change(
        { action: 'remove', productId: product.id },
        (items) => items.filter((p) => p.id !== product.id),
        false
      );
    }

    return change(
      { action: 'add', productId: product.id },
      (items) => (items.some((p) => p.id === product.id) ? items : [product, ...items]),
      true
    );
  };

  const removeFromWishlist = async (productId: string): Promise<WishlistResult> => {
    const account = identity.current.owner;
    if (account && !isMongoId(productId)) {
      return { success: false, message: 'معرّف المنتج غير صالح' };
    }
    return change(
      { action: 'remove', productId },
      (items) => items.filter((p) => p.id !== productId),
      false
    );
  };

  const clearWishlist = async (): Promise<WishlistResult> =>
    change({ action: 'clear' }, () => [], false);

  return (
    <WishlistContext.Provider
      value={{
        items: state.items,
        totalWished: state.items.length,
        status: state.status,
        error: state.error,
        isWished,
        refreshWishlist: () => refreshWishlist(false),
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
  if (!ctx) throw new Error('useWishlist must be used within a WishlistProvider');
  return ctx;
}
