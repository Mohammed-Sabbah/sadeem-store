'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '@/features/admin/services/admin.service';
import { ADMIN_QUERY_KEYS } from '@/features/admin/queries/useAdminQueries';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useToast } from '@/components/ui/toast';
import { IconUser } from '@/components/ui/icons';

export default function AdminCustomersPage() {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inActive'>('all');

  const { data: usersRes, isLoading } = useQuery({
    queryKey: ADMIN_QUERY_KEYS.customers,
    queryFn: () => adminService.getUsers({ role: 'user', limit: 100 }),
    staleTime: 20_000,
  });

  const customers = useMemo(() => {
    const list = usersRes?.data || [];
    return list.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          u.name.toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.phoneNumber || '').includes(q)
        );
      }
      return true;
    });
  }, [usersRes, statusFilter, search]);

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'inActive' }) =>
      adminService.changeUserStatus(id, status),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('تم تحديث حالة حساب الزبون');
        void queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEYS.customers });
      } else {
        toast.error(res.message || 'تعذر تغيير حالة الحساب');
      }
    },
  });

  return (
    <div className="space-y-6 font-almarai text-right">
      {/* Header */}
      <div className="bg-brand-card rounded-2xl border border-brand-border p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-brand-dark m-0">
            حسابات الزبائن
          </h2>
          <p className="text-xs text-brand-muted mt-1 m-0">
            استعراض الزبائن المسجلين وإدارة تفعيل أو إيقاف الحسابات.
          </p>
        </div>

        <span className="text-xs font-bold text-brand-muted">
          إجمالي الحسابات: <strong className="text-brand-dark">{usersRes?.data?.length || 0}</strong>
        </span>
      </div>

      {/* Filters & Table */}
      <div className="bg-brand-card rounded-2xl border border-brand-border shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-brand-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'active', label: 'نشط' },
                { id: 'inActive', label: 'موقوف' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-brand-primary text-white border-brand-primary'
                    : 'bg-brand-surface text-brand-muted border-brand-border hover:text-brand-dark'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم، الهاتف، أو البريد..."
            className="w-full sm:w-72 h-9 px-3 rounded-lg border border-brand-border bg-brand-surface text-xs text-brand-dark focus:bg-white focus:border-brand-primary focus:outline-none"
          />
        </div>

        {isLoading ? (
          <BrandLoader label="جارٍ تحميل حسابات الزبائن..." />
        ) : customers.length === 0 ? (
          <div className="py-16 text-center text-xs text-brand-muted space-y-2">
            <IconUser size={24} className="mx-auto text-brand-muted" aria-hidden="true" />
            <p className="m-0 font-bold">لا توجد حسابات مطابقة</p>
          </div>
        ) : (
          <div className="divide-y divide-brand-border">
            {customers.map((customer) => {
              const isActive = customer.status === 'active';
              return (
                <div
                  key={customer._id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <strong className="text-sm font-black text-brand-dark">
                        {customer.name}
                      </strong>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                          isActive
                            ? 'bg-brand-trust-soft text-brand-trust border-brand-trust-border'
                            : 'bg-stone-100 text-stone-600 border-stone-200'
                        }`}
                      >
                        {isActive ? 'نشط' : 'موقوف'}
                      </span>
                    </div>
                    <p className="text-xs text-brand-muted m-0">
                      <bdi dir="ltr" className="font-mono">
                        {customer.phoneNumber || 'بدون هاتف'}
                      </bdi>
                      {' · '}
                      <span>{customer.email}</span>
                      {' · '}
                      <span>انضم في {new Date(customer.createdAt).toLocaleDateString('ar-EG')}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={toggleStatusMutation.isPending}
                    onClick={() =>
                      toggleStatusMutation.mutate({
                        id: customer._id,
                        status: isActive ? 'inActive' : 'active',
                      })
                    }
                    className={`h-9 px-3.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors self-start sm:self-auto ${
                      isActive
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-brand-trust-border bg-brand-trust-soft text-brand-trust hover:bg-emerald-100'
                    }`}
                  >
                    {isActive ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
