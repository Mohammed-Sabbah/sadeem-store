'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authService, type BackendUserDto, type UserResponse } from '@/features/auth/services/auth.service';
import { clearDriverCache, setDriverStorageOwner } from '@/features/driver/services/driverStorage';
import type { ServiceResult } from '@/shared/types/api.types';
import { syncOfflineOwner } from '@/features/pwa/offlinePages';
import { releaseDevicePush, restoreDevicePush } from '@/features/notifications/services/pushLifecycle';

export type UserRole = 'customer' | 'merchant' | 'seller' | 'courier' | 'admin';

export interface UserAddress {
  _id?: string;
  label?: string;
  region?: string;
  governorate?: string;
  city?: string;
  detailedAddress: string;
  coordinates?: { lat: number; lng: number };
  phone?: string;
  landmark?: string;
  notes?: string;
  isDefault?: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  phone: string;

  city?: string;
  address?: string;
  addresses?: UserAddress[];
  role: UserRole;
  isInfluencer?: boolean;
  status: 'active' | 'pending_approval' | 'suspended';
  isPhoneVerified?: boolean;
  mustChangePassword?: boolean;
  walletBalance: number;
  ordersCount: number;
  merchantId?: string | null;
}

export interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  verifiedMerchant: { accountId: string; storeId: string | null; generation: number } | null;
  setSessionUser: (user: BackendUserDto | Record<string, unknown>) => void;
  logout: () => Promise<void>;
  updateUser: (fields: Partial<UserProfile>) => void;
  checkSession: () => Promise<ServiceResult<UserResponse>>;
}

function syncDeviceOwner(profile?: UserProfile) {
  const nextId = profile?.status === 'active' && profile.role !== 'admin' ? profile.id : undefined;
  syncOfflineOwner(nextId, profile?.role);
  return releaseDevicePush(nextId).then(() => {
    if (nextId) void restoreDevicePush(nextId);
  });
}

function normalizeRole(role?: string): UserRole {
  if (role === 'admin') return 'admin';
  if (role === 'merchant' || role === 'seller') return 'merchant';
  if (role === 'courier' || role === 'driver') return 'courier';
  return 'customer';
}

function normalizeStatus(status?: string): UserProfile['status'] {
  if (status === 'active') return 'active';
  if (status === 'pendingApproval' || status === 'pending_approval') return 'pending_approval';
  if (status === 'inActive' || status === 'suspended') return 'suspended';
  return 'active';
}

function mapBackendUserToProfile(
  rawUser: BackendUserDto | Record<string, unknown>,
  wallet?: UserResponse['wallet'],
  store?: Record<string, unknown>
): UserProfile {
  const u = rawUser as BackendUserDto;
  const walletBalance =
    u.walletBalance ??
    (wallet
      ? Number(wallet.withdrawableBalance || 0) + Number(wallet.storeCreditBalance || 0) ||
        Number(wallet.balance || 0)
      : 0);

  return {
    id: (u.id || u._id || '') as string,
    name: u.name || '',
    phone: u.phoneNumber || u.phone || '',

    city: u.city || u.addresses?.[0]?.city || '',
    address: u.address,
    addresses: u.addresses || [],
    role: normalizeRole(u.role),
    isInfluencer: !!u.isInfluencer,
    status: normalizeStatus(u.status),
    isPhoneVerified: u.isPhoneVerified,
    mustChangePassword: u.mustChangePassword,
    walletBalance,
    ordersCount: u.ordersCount || 0,
    merchantId: u.merchantId || (store?._id as string | undefined) || null,
  };
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_STORAGE_KEY = 'sadeem_user_session';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [verifiedMerchant, setVerifiedMerchant] = useState<AuthContextType['verifiedMerchant']>(null);
  const sessionCheck = useRef<Promise<ServiceResult<UserResponse>> | null>(null);
  const sessionGeneration = useRef(0);
  const logoutPending = useRef(false);

  const checkSession = useCallback((): Promise<ServiceResult<UserResponse>> => {
    if (logoutPending.current) return Promise.resolve({ success: false, statusCode: 401, message: 'جارٍ تسجيل الخروج.' });
    if (sessionCheck.current) return sessionCheck.current;
    const generation = sessionGeneration.current;
    setIsLoading(true);
    const pending = (async () => {
      try {
        const res = await authService.getMe();
        if (generation !== sessionGeneration.current) return res;
        if (res.success && res.data?.user) {
          const profile = mapBackendUserToProfile(
            res.data.user,
            res.data.wallet,
            res.data.store
          );

          void syncDeviceOwner(profile);
          if (profile.status === 'active') {
            setDriverStorageOwner(profile.role === 'courier' ? profile.id : null);
            setUser(profile);
            setVerifiedMerchant(res.data.user.role === 'seller' && res.data.user.status === 'active' && typeof profile.id === 'string' && Boolean(profile.id.trim())
              ? { accountId: profile.id, storeId: typeof res.data.store?._id === 'string' ? res.data.store._id : null, generation }
              : null);
          } else {
            setDriverStorageOwner(null);
            setUser(null);
            setVerifiedMerchant(null);
          }
        } else {
          if (res.statusCode === 401) syncOfflineOwner();
          setDriverStorageOwner(null);
          setUser(null);
          setVerifiedMerchant(null);
        }
        return res;
      } catch {
        if (generation === sessionGeneration.current) {
          setUser(null);
          setVerifiedMerchant(null);
        }
        return { success: false, statusCode: 500, message: 'تعذر الاتصال بالخادم، يرجى المحاولة لاحقاً.' };
      } finally {
        if (generation === sessionGeneration.current) setIsLoading(false);
      }
    })();
    sessionCheck.current = pending;
    void pending.finally(() => { if (sessionCheck.current === pending) sessionCheck.current = null; });
    return pending;
  }, []);

  // Check session on mount and listen to session expiration
  useEffect(() => {
    if (location.pathname === '/offline-view') return;
    void checkSession();

    const handleSessionExpired = () => {
      void syncDeviceOwner();
      sessionGeneration.current++;
      sessionCheck.current = null;
      setDriverStorageOwner(null);
      void clearDriverCache();
      setUser(null);
      setVerifiedMerchant(null);
      setIsLoading(false);
      queryClient.clear();
      try {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      } catch {}
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('auth:session_expired', handleSessionExpired);
      return () => {
        window.removeEventListener('auth:session_expired', handleSessionExpired);
      };
    }
  }, [checkSession, queryClient]);

  const setSessionUser = useCallback((rawUser: BackendUserDto | Record<string, unknown>) => {
    sessionGeneration.current++;
    sessionCheck.current = null;
    setIsLoading(false);
    setVerifiedMerchant(null);
    const profile = mapBackendUserToProfile(rawUser);
    void syncDeviceOwner(profile);
    queryClient.clear();

    if (profile.status === 'active') {
      setDriverStorageOwner(profile.role === 'courier' ? profile.id : null);
      setUser(profile);
    } else {
      setDriverStorageOwner(null);
      setUser(null);
    }
  }, [queryClient]);

  const logout = useCallback(async () => {
    if (logoutPending.current) return;
    logoutPending.current = true;
    sessionGeneration.current++;
    const generation = sessionGeneration.current;
    sessionCheck.current = null;
    setDriverStorageOwner(null);
    void clearDriverCache();
    setUser(null);
    setVerifiedMerchant(null);
    setIsLoading(true);
    queryClient.clear();
    try {
      await Promise.all([authService.logout(), syncDeviceOwner()]);
    } catch (e) {
      console.error('Logout error:', e);
    } finally {
      logoutPending.current = false;
      if (generation === sessionGeneration.current) setIsLoading(false);
      try {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        localStorage.removeItem('sadeem_last_order');
      } catch (e) {
        console.error(e);
      }
    }
  }, [queryClient]);

  const updateUser = useCallback((fields: Partial<UserProfile>) => {
    setUser((prev) => {
      if (!prev) return null;
      return { ...prev, ...fields };
    });
  }, []);

  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      isAuthenticated: !!user && user.status === 'active',
      isLoading,
      verifiedMerchant,
      setSessionUser,
      logout,
      updateUser,
      checkSession,
    }),
    [user, isLoading, verifiedMerchant, setSessionUser, logout, updateUser, checkSession]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
