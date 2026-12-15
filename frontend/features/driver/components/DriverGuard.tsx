'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { authService } from '@/features/auth/services/auth.service';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { setDriverStorageOwner } from '../services/driverStorage';
import { DriverShell } from './DriverShell';
import { DriverPwaRegister } from './DriverPwaRegister';

export function DriverGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isLoading, updateUser, logout } = useAuth();

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [isSavingPwd, setIsSavingPwd] = useState(false);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'courier' && user.id) {
      setDriverStorageOwner(user.id);
    } else if (!isLoading) {
      setDriverStorageOwner(null);
    }
  }, [isAuthenticated, isLoading, user?.id, user?.role]);

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      router.replace(`/auth/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }

    if (user?.role !== 'courier') {
      router.replace('/');
    }
  }, [isLoading, isAuthenticated, user, pathname, router]);

  const handleForcedPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);

    if (!oldPassword) {
      setPwdError('يرجى إدخال كلمة المرور المؤقتة الحالية.');
      return;
    }
    if (newPassword.length < 8 || !/^(?=.*[A-Za-z])(?=.*\d)/.test(newPassword)) {
      setPwdError('كلمة المرور الجديدة يجب أن تكون 8 خانات على الأقل وتحتوي على حرف ورقم.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setIsSavingPwd(true);
    try {
      const res = await authService.changePassword({ oldPassword, newPassword });
      if (!res.success) {
        setPwdError(res.message || 'تعذر تغيير كلمة المرور. تأكد من كلمة المرور الحالية.');
        return;
      }
      updateUser({ mustChangePassword: false });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } finally {
      setIsSavingPwd(false);
    }
  };

  if (isLoading) {
    return <BrandLoader fullScreen label="جارٍ التحقق من حساب المندوب..." />;
  }

  if (!isAuthenticated || user?.role !== 'courier') {
    return null;
  }

  if (user.mustChangePassword) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--brand-bg)] p-4 font-almarai text-right" dir="rtl">
        <div className="w-full max-w-md rounded-2xl bg-white border border-[var(--brand-border)] shadow-sm p-6 space-y-5">
          <div className="space-y-1">
            <h1 className="text-lg font-black text-[var(--brand-dark)] m-0">
              تعيين كلمة مرور جديدة
            </h1>
            <p className="text-xs text-[var(--brand-muted)] m-0 leading-relaxed">
              لأمان حسابك، يجب تغيير كلمة المرور المؤقتة قبل بدء العمل على بوابة المندوب.
            </p>
          </div>

          {pwdError && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-xs font-bold text-red-700">
              {pwdError}
            </div>
          )}

          <form onSubmit={handleForcedPasswordChange} className="space-y-3.5">
            <div>
              <label htmlFor="driver-old-pwd" className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
                كلمة المرور المؤقتة
              </label>
              <input
                id="driver-old-pwd"
                type="password"
                dir="ltr"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                required
                className="w-full h-11 px-3 rounded-xl border border-[var(--brand-border)] text-sm outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <div>
              <label htmlFor="driver-new-pwd" className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
                كلمة المرور الجديدة
              </label>
              <input
                id="driver-new-pwd"
                type="password"
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="w-full h-11 px-3 rounded-xl border border-[var(--brand-border)] text-sm outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <div>
              <label htmlFor="driver-confirm-pwd" className="block text-xs font-bold text-[var(--brand-dark)] mb-1">
                تأكيد كلمة المرور الجديدة
              </label>
              <input
                id="driver-confirm-pwd"
                type="password"
                dir="ltr"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full h-11 px-3 rounded-xl border border-[var(--brand-border)] text-sm outline-none focus:border-[var(--brand-primary)]"
              />
            </div>

            <button
              type="submit"
              disabled={isSavingPwd}
              className="w-full h-11 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              {isSavingPwd ? 'جارٍ الحفظ...' : 'حفظ كلمة المرور والمتابعة'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => void logout()}
            className="w-full h-10 rounded-xl border border-[var(--brand-border)] bg-transparent text-xs font-bold text-[var(--brand-muted)] hover:text-[var(--brand-dark)] cursor-pointer"
          >
            تسجيل الخروج
          </button>
        </div>
      </div>
    );
  }

  return (
    <DriverShell topNotice={<DriverPwaRegister />}>
      {children}
    </DriverShell>
  );
}
