import { z } from 'zod';
import {
  matchNearestGazaCity,
  normalizePhoneDigits,
  type LocationRegion,
} from '@/shared/lib/geolocation';

export const palestinianPhoneRegex = /^(\+?970|00970|970|0)?5[96]\d{7}$/;

/**
 * تطبيع رقم الجوال الفلسطيني (059 أو 056) إلى صيغة محلية من 10 أرقام متوافقة مع الباك إند
 */
export function normalizePalestinianPhoneClient(raw: string): string | null {
  let cleaned = normalizePhoneDigits(raw || '').replace(/[\s()-]/g, '');
  if (!cleaned) return null;

  if (cleaned.startsWith('+970')) {
    cleaned = `0${cleaned.slice(4)}`;
  } else if (cleaned.startsWith('00970')) {
    cleaned = `0${cleaned.slice(5)}`;
  } else if (cleaned.startsWith('970')) {
    cleaned = `0${cleaned.slice(3)}`;
  } else if (/^5[96]\d{7}$/.test(cleaned)) {
    cleaned = `0${cleaned}`;
  }

  return /^(059|056)\d{7}$/.test(cleaned) ? cleaned : null;
}

export const loginSchema = z.object({
  phoneNumber: z
    .string()
    .trim()
    .min(1, 'يرجى إدخال رقم الجوال')
    .refine(
      (val) => normalizePalestinianPhoneClient(val) !== null,
      'يرجى إدخال رقم جوال فلسطيني صالح (059xxxxxxx أو 056xxxxxxx)'
    ),
  password: z
    .string()
    .min(1, 'يرجى إدخال كلمة المرور'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'الاسم الكامل يجب ألا يقل عن حرفين')
      .max(100, 'الاسم الكامل يجب ألا يتجاوز 100 حرف'),
    phoneNumber: z
      .string()
      .trim()
      .min(1, 'يرجى إدخال رقم الجوال للتواصل عند التوصيل')
      .refine(
        (val) => normalizePalestinianPhoneClient(val) !== null,
        'يرجى إدخال رقم جوال فلسطيني صالح (مثال: 0599123456 أو 056xxxxxxx)'
      ),
    password: z
      .string()
      .min(8, 'كلمة المرور يجب ألا تقل عن 8 خانات')
      .regex(/^(?=.*[A-Za-z])(?=.*\d)/, 'كلمة المرور يجب أن تحتوي على حرف واحد ورقم واحد على الأقل'),
    confirmPassword: z
      .string()
      .min(8, 'يرجى تأكيد كلمة المرور'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'كلمتا المرور غير متطابقتين، يرجى التأكد',
    path: ['confirmPassword'],
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;

export function createMerchantJoinSchema(
  regions: Array<LocationRegion & { isActive?: boolean }>
) {
  return z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'يرجى إدخال اسم صاحب المتجر أو المسؤول'),
    phone: z
      .string()
      .trim()
      .refine(
        (val) => normalizePalestinianPhoneClient(val) !== null,
        'يرجى إدخال رقم جوال فلسطيني صالح للتواصل (059xxxxxxx أو 056xxxxxxx)'
      ),
    password: z
      .string()
      .min(8, 'كلمة المرور يجب ألا تقل عن 8 خانات')
      .regex(/^(?=.*[A-Za-z])(?=.*\d)/, 'كلمة المرور يجب أن تحتوي على حرف واحد ورقم واحد على الأقل'),
    confirmPassword: z
      .string()
      .min(8, 'يرجى تأكيد كلمة المرور'),
    storeName: z
      .string()
      .trim()
      .min(2, 'يرجى إدخال الاسم التجاري لمتجرك'),
    storeType: z.enum(['general', 'restaurant']),
    openingTime: z.string().trim().optional(),
    closingTime: z.string().trim().optional(),

    category: z
      .string()
      .optional(),
    governorate: z
      .string()
      .min(1, 'يرجى تحديد المحافظة'),
    city: z
      .string()
      .min(1, 'يرجى تحديد المدينة أو المخيم'),
    storeAddress: z
      .string()
      .trim()
      .min(5, 'يرجى كتابة العنوان بالتفصيل (اسم الشارع ومعلَم بارز)'),
    lat: z
      .number({ message: 'تحديد موقع المتجر على الخريطة إلزامي للتوصيل' })
      .min(31.18, 'موقع المتجر خارج حدود قطاع غزة')
      .max(31.62, 'موقع المتجر خارج حدود قطاع غزة'),
    lng: z
      .number({ message: 'تحديد موقع المتجر على الخريطة إلزامي للتوصيل' })
      .min(34.15, 'موقع المتجر خارج حدود قطاع غزة')
      .max(34.60, 'موقع المتجر خارج حدود قطاع غزة'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'كلمتا المرور غير متطابقتين، يرجى التأكد',
    path: ['confirmPassword'],
  })
  .refine(
    (data) => {
      if (typeof data.lat !== 'number' || typeof data.lng !== 'number') return false;
      const matched = matchNearestGazaCity(data.lat, data.lng, regions);
      const selectedRegion = regions.find(
        (region) => region.id === data.governorate
      );
      return matched.governorateId === data.governorate && selectedRegion?.isActive === true;
    },
    {
      message: 'الموقع المحدد على الخريطة لا يتطابق مع المحافظة المختارة',
      path: ['lat'],
    }
  )
  .superRefine((data, ctx) => {
    if (data.storeType !== 'restaurant') {
      if (!data.category || !data.category.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'يرجى اختيار تصنيف المتجر من القائمة المعتمدة',
          path: ['category'],
        });
      }
      return;
    }
    if (data.category && data.category.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'لا يمكن تحديد فئة عند التسجيل كمطعم',
        path: ['category'],
      });
    }
    const hhmmRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (!data.openingTime || !hhmmRegex.test(data.openingTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'يرجى تحديد وقت فتح المطعم بصيغة HH:mm (مثال 09:00)',
        path: ['openingTime'],
      });
    }
    if (!data.closingTime || !hhmmRegex.test(data.closingTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'يرجى تحديد وقت إغلاق المطعم بصيغة HH:mm (مثال 23:00)',
        path: ['closingTime'],
      });
    }
    if (
      data.openingTime &&
      data.closingTime &&
      hhmmRegex.test(data.openingTime) &&
      hhmmRegex.test(data.closingTime) &&
      data.openingTime === data.closingTime
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'وقت الإغلاق يجب أن يختلف عن وقت الفتح',
        path: ['closingTime'],
      });
    }
  });
}

export type MerchantJoinFormValues = z.infer<ReturnType<typeof createMerchantJoinSchema>>;

// استعادة كلمة المرور: الخطوة 1 (طلب الرمز عبر الجوال المسجل)
export const forgotPasswordSchema = z.object({
  phoneNumber: z
    .string()
    .trim()
    .min(1, 'يرجى إدخال رقم الجوال المسجل')
    .refine(
      (val) => normalizePalestinianPhoneClient(val) !== null,
      'يرجى إدخال رقم جوال فلسطيني صالح (059xxxxxxx أو 056xxxxxxx)'
    ),
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

// استعادة كلمة المرور: الخطوة 2 (التحقق من OTP)
export const verifyOtpSchema = z.object({
  otp: z
    .string()
    .trim()
    .length(6, 'رمز التحقق يتكون من 6 أرقام')
    .regex(/^\d{6}$/, 'رمز التحقق يجب أن يحتوي على أرقام فقط'),
});

export type VerifyOtpFormValues = z.infer<typeof verifyOtpSchema>;

// استعادة كلمة المرور: الخطوة 3 (إعادة تعيين كلمة المرور)
export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'كلمة المرور يجب ألا تقل عن 8 خانات')
      .regex(/^(?=.*[A-Za-z])(?=.*\d)/, 'كلمة المرور يجب أن تحتوي على حرف واحد ورقم واحد على الأقل'),
    confirmPassword: z
      .string()
      .min(8, 'يرجى تأكيد كلمة المرور الجديدة'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'كلمتا المرور غير متطابقتين',
    path: ['confirmPassword'],
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
