import { postRequest, getRequest, patchRequest } from '@/shared/lib/coreApi';
import type {
  LoginFormValues,
  RegisterFormValues,
  MerchantJoinFormValues,
} from '../schemas/auth.schema';

export interface UserResponse {
  user: {
    id?: string;
    _id?: string;
    name: string;
    phone?: string;
    phoneNumber?: string;
    email?: string;
    role?: 'customer' | 'merchant' | 'seller' | 'courier' | 'admin';
    status?: 'active' | 'pending_approval' | 'suspended';
    city?: string;
    address?: string;
    addresses?: Array<{
      _id?: string;
      label?: string;
      region?: string;
      governorate?: string;
      city?: string;
      detailedAddress: string;
      coordinates?: { lat: number; lng: number };
      phone?: string;
      isDefault?: boolean;
    }>;
    walletBalance?: number;
    ordersCount?: number;
    merchantId?: string | null;
  };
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

export const authService = {
  login: (data: LoginFormValues) => postRequest<UserResponse>('/api/auth/login', data),

  register: (
    data:
      | RegisterFormValues
      | { name: string; email: string; password: string; phoneNumber?: string }
  ) =>
    postRequest<UserResponse>('/api/auth/register', {
      ...data,
      phoneNumber: data.phoneNumber ? data.phoneNumber.replace(/[\s-]/g, '') : undefined,
    }),

  registerMerchant: (data: MerchantJoinFormValues) => {
    const cleanPhone = data.phone.replace(/[\s-]/g, '');
    const payload = {
      user: {
        name: data.name,
        email: data.email,
        phoneNumber: cleanPhone,
        password: data.password,
      },
      store: {
        name: data.storeName,
        storeType: data.storeType || 'retail',
        categoryId: data.category,
        address: {
          region: data.governorate,
          city: data.city,
          detailedAddress: data.storeAddress,
          coordinates: {
            lat: data.lat,
            lng: data.lng,
          },
        },
        phoneNumber: cleanPhone,
      },
    };
    return postRequest<{ merchantId: string; status: string; storeName: string }>(
      '/api/auth/register/seller',
      payload
    );
  },

  getMe: () => getRequest<UserResponse>('/api/auth/me'),

  changePassword: (data: { oldPassword: string; newPassword: string }) =>
    postRequest<AuthMessageResponse>('/api/auth/change-password', data),

  forgotPassword: (email: string) =>
    postRequest<AuthMessageResponse>('/api/auth/forgot-password', { email }),

  verifyOtp: (otp: string) =>
    postRequest<AuthMessageResponse>('/api/auth/verify-otp', { otp }),

  resetPassword: (password: string) =>
    postRequest<AuthMessageResponse>('/api/auth/reset-password', { password }),

  refreshToken: () => postRequest<AuthMessageResponse>('/api/auth/refresh'),

  logout: () => postRequest<AuthMessageResponse>('/api/auth/logout'),

  updateProfile: (data: {
    name?: string;
    phoneNumber?: string;
    addresses?: Array<unknown>;
  }) => patchRequest<UserResponse>('/api/users/profile', data),
} as const;
