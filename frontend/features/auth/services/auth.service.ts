import { postRequest, getRequest, patchRequest } from '@/shared/lib/coreApi';
import { normalizePhoneDigits } from '@/shared/lib/geolocation';
import {
  normalizePalestinianPhoneClient,
  type LoginFormValues,
  type RegisterFormValues,
  type MerchantJoinFormValues,
} from '../schemas/auth.schema';

export interface BackendAddress {
  _id?: string;
  label?: string;
  region?: string;
  governorate?: string;
  city?: string;
  detailedAddress: string;
  coordinates?: { lat: number; lng: number };
  phone?: string;
  isDefault?: boolean;
}

export interface BackendUserDto {
  id?: string;
  _id?: string;
  name: string;
  phone?: string;
  phoneNumber?: string;
  role?: 'user' | 'seller' | 'driver' | 'admin' | 'customer' | 'merchant' | 'courier';
  status?: 'active' | 'inActive' | 'pendingApproval' | 'pending_approval' | 'suspended';
  isPhoneVerified?: boolean;
  mustChangePassword?: boolean;
  city?: string;
  address?: string;
  addresses?: BackendAddress[];
  walletBalance?: number;
  ordersCount?: number;
  merchantId?: string | null;
}

export interface UserResponse {
  message?: string;
  requiresVerification?: boolean;
  user: BackendUserDto;
  wallet?: {
    withdrawableBalance?: number;
    storeCreditBalance?: number;
    balance?: number;
  };
  store?: Record<string, unknown>;
}

export interface AuthMessageResponse {
  message: string;
}

function cleanPhone(raw?: string): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  return normalizePalestinianPhoneClient(raw) || normalizePhoneDigits(raw).replace(/[\s()-]/g, '');
}

export const authService = {
  login: (data: LoginFormValues | { phoneNumber: string; password: string }) =>
    postRequest<UserResponse>('/api/auth/login', {
      phoneNumber: cleanPhone(data.phoneNumber) || '',
      password: data.password,
    }),

  register: (
    data:
      | RegisterFormValues
      | { name: string; password: string; phoneNumber: string }
  ) =>
    postRequest<UserResponse>('/api/auth/register', {
      name: data.name.trim(),
      phoneNumber: cleanPhone(data.phoneNumber) || '',
      password: data.password,
    }),

  verifyPhone: (otp: string) =>
    postRequest<UserResponse>('/api/auth/verify-phone', { otp: normalizePhoneDigits(otp).trim() }),

  resendVerification: (phoneNumber: string) =>
    postRequest<AuthMessageResponse>('/api/auth/resend-verification', {
      phoneNumber: cleanPhone(phoneNumber) || '',
    }),

  registerMerchant: (data: MerchantJoinFormValues) => {
    const cleanedPhone = cleanPhone(data.phone) || '';
    const payload = {
      user: {
        name: data.name.trim(),
        phoneNumber: cleanedPhone,
        password: data.password,
      },
      store: {
        name: data.storeName.trim(),
        storeType: data.storeType || 'general',
        ...(data.storeType !== 'restaurant' && data.category
          ? { categoryId: data.category }
          : {}),
        ...(data.storeType === 'restaurant'
          ? {
              openingTime: data.openingTime?.trim(),
              closingTime: data.closingTime?.trim(),
            }
          : {}),
        address: {
          region: data.governorate,
          city: data.city,
          detailedAddress: data.storeAddress.trim(),
          coordinates: {
            lat: data.lat,
            lng: data.lng,
          },
          isDefault: false,
        },
        phoneNumber: cleanedPhone,
      },
    };
    return postRequest<{
      message?: string;
      requiresVerification?: boolean;
      user?: BackendUserDto;
      store?: Record<string, unknown>;
    }>('/api/auth/register/seller', payload);
  },

  getMe: () => getRequest<UserResponse>('/api/auth/me'),

  changePassword: (data: { oldPassword: string; newPassword: string }) =>
    postRequest<AuthMessageResponse>('/api/auth/change-password', data),

  forgotPassword: (phoneNumber: string) =>
    postRequest<AuthMessageResponse>('/api/auth/forgot-password', {
      phoneNumber: cleanPhone(phoneNumber) || '',
    }),

  verifyOtp: (otp: string) =>
    postRequest<AuthMessageResponse>('/api/auth/verify-otp', {
      otp: normalizePhoneDigits(otp).trim(),
    }),

  resetPassword: (password: string) =>
    postRequest<AuthMessageResponse>('/api/auth/reset-password', { password }),

  refreshToken: () => postRequest<AuthMessageResponse>('/api/auth/refresh'),

  logout: () => postRequest<AuthMessageResponse>('/api/auth/logout'),

  updateProfile: (data: {
    name?: string;
    phoneNumber?: string;
    addresses?: Array<unknown>;
  }) => {
    const payload: Record<string, unknown> = {};
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.phoneNumber !== undefined) payload.phoneNumber = cleanPhone(data.phoneNumber);
    if (data.addresses !== undefined) payload.addresses = data.addresses;
    return patchRequest<UserResponse>('/api/users/profile', payload);
  },
} as const;
