'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { adminService } from '@/features/admin/services/admin.service';
import {
  ADMIN_QUERY_KEYS,
  useAdminPaymentAccountsQuery,
} from '@/features/admin/queries/useAdminQueries';
import type { PaymentAccountItem } from '@/features/admin/types/admin.types';

const EMPTY_FORM: Omit<PaymentAccountItem, '_id'> = {
  provider: 'palestine',
  code: 'BANK_OF_PALESTINE',
  name: '',
  shortName: '',
  type: 'bank',
  badge: '',
  accountNumber: '',
  iban: '',
  accountHolder: '',
  instruction: '',
  processingTime: '',
  accountLabel: '',
  accountPlaceholder: '',
  isActive: true,
  sortOrder: 0,
};

export default function AdminPaymentAccountsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: accounts = [], isLoading, isError, refetch } = useAdminPaymentAccountsQuery();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<PaymentAccountItem, '_id'>>(EMPTY_FORM);

  const saveMutation = useMutation({
    mutationFn: () =>
      editingId
        ? adminService.updatePaymentAccount(editingId, form)
        : adminService.createPaymentAccount(form),
    onSuccess: (res) => {
      if (res.success) {
        toast.success(editingId ? 'تم تحديث حساب الدفع بنجاح' : 'تم إنشاء حساب الدفع بنجاح');
        setIsModalOpen(false);
        setEditingId(null);
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.paymentAccounts });
      } else {
        toast.error(res.message || 'تعذر حفظ حساب الدفع');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء حفظ حساب الدفع'),
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => adminService.togglePaymentAccountStatus(id),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث حالة الحساب');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.paymentAccounts });
      } else {
        toast.error(res.message || 'تعذر تغيير حالة الحساب');
      }
    },
    onError: () => toast.error('حدث خطأ أثناء تغيير حالة حساب الدفع'),
  });

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEdit = (acc: PaymentAccountItem) => {
    setEditingId(acc._id);
    setForm({
      provider: acc.provider,
      code: acc.code,
      name: acc.name,
      shortName: acc.shortName,
      type: acc.type,
      badge: acc.badge || '',
      accountNumber: acc.accountNumber,
      iban: acc.iban || '',
      accountHolder: acc.accountHolder,
      instruction: acc.instruction || '',
      processingTime: acc.processingTime || '',
      accountLabel: acc.accountLabel || '',
      accountPlaceholder: acc.accountPlaceholder || '',
      isActive: acc.isActive,
      sortOrder: acc.sortOrder || 0,
    });
    setIsModalOpen(true);
  };

  if (isLoading) {
    return <BrandLoader label="جارٍ تحميل حسابات الدفع..." />;
  }

  if (isError) {
    return (
      <div className="bg-brand-card rounded-2xl border border-rose-200 p-8 text-center space-y-3 font-almarai">
        <p className="m-0 text-sm font-bold text-rose-700">
          تعذر تحميل حسابات الدفع والتحويل من الخادم.
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="h-9 px-4 rounded-xl bg-brand-primary text-white text-xs font-bold hover:bg-brand-primary-hover cursor-pointer"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-almarai text-right">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-brand-dark">حسابات الدفع والتحويل</h1>
          <p className="text-xs text-brand-muted mt-1">
            إدارة حسابات الاستقبال (بنك فلسطين، بال باي، جوال باي، وغيرها) التي تظهر للزبائن عند شحن المحفظة.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="h-10 px-4 rounded-xl bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-black cursor-pointer"
        >
          + إضافة حساب دفع
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">إجمالي حسابات الدفع</span>
          <strong className="text-2xl font-black text-brand-dark tabular-nums block">
            {accounts.length}
          </strong>
        </div>
        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">الحسابات المفعّلة</span>
          <strong className="text-2xl font-black text-brand-trust tabular-nums block">
            {accounts.filter((a) => a.isActive).length}
          </strong>
        </div>
        <div className="bg-brand-card rounded-2xl border border-brand-border p-4 space-y-1 shadow-2xs">
          <span className="text-xs font-bold text-brand-muted block">الحسابات المعطّلة</span>
          <strong className="text-2xl font-black text-brand-muted tabular-nums block">
            {accounts.filter((a) => !a.isActive).length}
          </strong>
        </div>
      </div>

      {accounts.length === 0 ? (
        <div className="bg-brand-card rounded-2xl border border-brand-border p-10 text-center text-xs text-brand-muted">
          لا توجد حسابات دفع مسجلة في قاعدة البيانات بعد. أضف حساباً لتظهر البيانات الحية للزبائن.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.map((acc) => (
            <div key={acc._id} className="bg-brand-card rounded-2xl border border-brand-border p-5 shadow-2xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-brand-dark m-0">{acc.name}</h2>
                  <p className="text-xs text-brand-muted mt-0.5 m-0">
                    {acc.provider} · {acc.type === 'bank' ? 'حساب بنكي' : 'محفظة إلكترونية'} · <span className="font-mono">{acc.code}</span>
                  </p>
                </div>
                <span
                  className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${
                    acc.isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-stone-100 text-stone-600 border-stone-200'
                  }`}
                >
                  {acc.isActive ? 'مفعّل' : 'معطّل'}
                </span>
              </div>

              <div className="bg-brand-surface rounded-xl p-3 border border-brand-border/60 space-y-1 text-xs">
                <div><span className="text-brand-muted">رقم الحساب:</span> <strong className="font-mono">{acc.accountNumber}</strong></div>
                {acc.iban && <div><span className="text-brand-muted">IBAN:</span> <strong className="font-mono">{acc.iban}</strong></div>}
                <div><span className="text-brand-muted">اسم المستفيد:</span> <strong>{acc.accountHolder}</strong></div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openEdit(acc)}
                  className="h-8 px-3 rounded-lg border border-brand-border text-xs font-bold text-brand-dark hover:bg-brand-surface cursor-pointer"
                >
                  تعديل
                </button>
                <button
                  type="button"
                  disabled={toggleMutation.isPending}
                  onClick={() => toggleMutation.mutate(acc._id)}
                  className="h-8 px-3 rounded-lg border border-brand-border text-xs font-bold text-brand-dark hover:bg-brand-surface cursor-pointer"
                >
                  {acc.isActive ? 'تعطيل' : 'تفعيل'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-brand-card rounded-2xl max-w-lg w-full p-6 space-y-4 border border-brand-border shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-sm font-black text-brand-dark m-0">
              {editingId ? 'تعديل حساب الدفع' : 'إضافة حساب دفع جديد'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold mb-1">المزود (Provider)</label>
                <select
                  value={form.provider}
                  onChange={(e) => setForm((p) => ({ ...p, provider: e.target.value as PaymentAccountItem['provider'] }))}
                  className="w-full h-9 px-2 rounded-lg border border-brand-border bg-brand-surface"
                >
                  <option value="palestine">بنك (palestine)</option>
                  <option value="jawwalpay">جوال باي (jawwalpay)</option>
                  <option value="palpay">بال باي (palpay)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">النوع</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm((p) => ({ ...p, type: e.target.value as PaymentAccountItem['type'] }))}
                  className="w-full h-9 px-2 rounded-lg border border-brand-border bg-brand-surface"
                >
                  <option value="bank">حساب بنكي</option>
                  <option value="wallet">محفظة إلكترونية</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">المعرّف (Code)</label>
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="BANK_OF_PALESTINE"
                  className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface font-mono"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">الاسم المختصر</label>
                <input
                  type="text"
                  value={form.shortName}
                  onChange={(e) => setForm((p) => ({ ...p, shortName: e.target.value }))}
                  placeholder="بنك فلسطين"
                  className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">الاسم الكامل للقناة</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="بنك فلسطين (Bank of Palestine)"
                  className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">رقم الحساب / المحفظة</label>
                <input
                  type="text"
                  value={form.accountNumber}
                  onChange={(e) => setForm((p) => ({ ...p, accountNumber: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface font-mono"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">رقم الآيبان (IBAN اختياري)</label>
                <input
                  type="text"
                  value={form.iban || ''}
                  onChange={(e) => setForm((p) => ({ ...p, iban: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">اسم المستفيد (صاحب الحساب)</label>
                <input
                  type="text"
                  value={form.accountHolder}
                  onChange={(e) => setForm((p) => ({ ...p, accountHolder: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-brand-border bg-brand-surface"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1">تعليمات التحويل للزبون</label>
                <textarea
                  rows={2}
                  value={form.instruction || ''}
                  onChange={(e) => setForm((p) => ({ ...p, instruction: e.target.value }))}
                  className="w-full p-2.5 rounded-lg border border-brand-border bg-brand-surface"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="h-9 px-4 rounded-xl border border-brand-border text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="h-9 px-5 rounded-xl bg-brand-primary text-white text-xs font-black cursor-pointer"
              >
                {saveMutation.isPending ? 'جارٍ الحفظ...' : 'حفظ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
