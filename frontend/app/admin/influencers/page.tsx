'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { adminService } from '@/features/admin/services/admin.service';
import { action, field, ils, InfluencerDashboard, Pages, panel, secondary, type Influencers } from '@/features/influencer/InfluencerDashboard';
import { getOrThrow, patchOrThrow, postOrThrow } from '@/shared/lib/coreApi';

const path = '/api/admin/influencers';

export default function InfluencersPage() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [linking, setLinking] = useState(false);
  const [customer, setCustomer] = useState('');
  const [selected, setSelected] = useState('');
  const list = useQuery({
    queryKey: ['influencers', 'list', search, page],
    queryFn: () => getOrThrow<Influencers>(path + '?search=' + encodeURIComponent(search) + '&page=' + page),
  });
  const users = useQuery({
    queryKey: ['influencers', 'lookup', customer],
    enabled: linking && customer.trim().length >= 3,
    queryFn: async () => {
      const result = await adminService.getUsers({ search: customer, role: 'user', status: 'active', limit: 20 });
      if (!result.success) throw new Error('تعذر البحث عن الحساب.');
      return result.data;
    },
  });
  const save = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive?: boolean }) =>
      isActive === undefined ? postOrThrow(path, { userId }) : patchOrThrow(path + '/' + userId, { isActive }),
    onSuccess: async () => {
      if (linking) { setLinking(false); setSearch(''); setCustomer(''); setPage(1); }
      await client.invalidateQueries({ queryKey: ['influencers'] });
    },
  });
  return <div dir="rtl" className="space-y-5 font-almarai text-sm text-brand-dark">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-black">صنّاع المحتوى</h1>
      <div className="flex gap-2">
        <Link className={secondary} href="/admin/coupons">أكواد الخصم</Link>
        <button className={action} onClick={() => { save.reset(); setLinking(true); }}>ربط حساب</button>
      </div>
    </header>
    <input className={field} type="search" placeholder="البحث بالاسم أو الهاتف" maxLength={80} value={search}
      onChange={e => { setSearch(e.target.value); setPage(1); }} />
    {list.isLoading && <p>جارٍ التحميل…</p>}
    {list.error && <p role="alert">{list.error.message}</p>}
    {!linking && save.error && <p role="alert">{save.error.message}</p>}
    {list.data?.total === 0 && <p>لم نجد حسابات مطابقة.</p>}
    <div className="grid gap-4 xl:grid-cols-2">
      {list.data?.influencers.map(owner => {
        const badgeCls = !owner.accountActive
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : owner.isActive
            ? 'bg-brand-trust-soft text-brand-trust border-brand-trust-border'
            : 'bg-stone-100 text-stone-600 border-stone-200';
        const badgeLabel = !owner.accountActive ? 'الحساب موقوف' : owner.isActive ? 'التسويق فعّال' : 'التسويق متوقف';

        return (
          <article key={owner._id} className={`${panel} space-y-3`}>
            <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-brand-border/50">
              <div className="space-y-0.5 min-w-0">
                <h2 className="text-base font-extrabold text-brand-dark m-0">{owner.name}</h2>
                <div className="flex items-center gap-2 flex-wrap text-xs text-brand-muted">
                  <bdi dir="ltr" className="font-mono">{owner.phoneNumber}</bdi>
                  <span>·</span>
                  <bdi className="break-all font-bold text-brand-trust">{owner.coupon?.code || 'دون كود فعّال'}</bdi>
                </div>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${badgeCls}`}>
                {badgeLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-x-reverse divide-brand-border/50 border-y border-brand-border/50 py-2.5 text-xs tabular-nums gap-y-2">
              <div className="pl-2">
                <span className="text-[10px] text-brand-muted block">الطلبات</span>
                <strong className="text-brand-dark font-extrabold">{owner.completed} / {owner.orders}</strong>
              </div>
              <div className="px-2">
                <span className="text-[10px] text-brand-muted block">قيد الانتظار</span>
                <strong className="text-brand-dark font-extrabold">{ils(owner.pendingRewards)}</strong>
              </div>
              <div className="px-2">
                <span className="text-[10px] text-brand-muted block">معتمد</span>
                <strong className="text-brand-dark font-extrabold">{ils(owner.approvedRewards)}</strong>
              </div>
              <div className="pr-2">
                <span className="text-[10px] text-brand-trust block">مستحق</span>
                <strong className="text-brand-trust font-extrabold">{ils(owner.availableBalance)}</strong>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button className={action} onClick={() => setSelected(owner._id)}>السجل والدفعات</button>
              <button className={secondary} disabled={save.isPending || (!owner.isActive && !owner.accountActive)}
                onClick={() => save.mutate({ userId: owner._id, isActive: !owner.isActive })}>
                {owner.isActive ? 'إيقاف التسويق' : 'تفعيل التسويق'}
              </button>
            </div>
          </article>
        );
      })}
    </div>
    <Pages total={list.data?.total ?? 0} page={page} change={setPage} />
    <BottomSheet title="ربط حساب زبون" isOpen={linking} onClose={() => { if (!save.isPending) setLinking(false); }}>
      <div className="space-y-4 p-4">
        <p>للحسابات الجديدة، اطلب من الزبون التسجيل عبر صفحة <Link className="underline" href="/auth/register" target="_blank">إنشاء حساب</Link> والتحقق من هاتفه أولاً.</p>
        <input className={field} placeholder="أدخل 3 أحرف أو أرقام على الأقل" type="search" value={customer}
          onChange={e => setCustomer(e.target.value)} maxLength={80} />
        {save.error && <p role="alert">{save.error.message}</p>}
        {users.isLoading && <p>جارٍ البحث…</p>}
        {users.error && <p role="alert">{users.error.message}</p>}
        {customer.trim().length >= 3 && users.data?.length === 0 && <p>لم نجد حساباً مطابقاً.</p>}
        {users.data?.map(user => <div key={user._id} className="flex flex-wrap items-center justify-between gap-2">
          <span>{user.name} · <bdi>{user.phoneNumber}</bdi></span>
          <button className={action} disabled={save.isPending} onClick={() => save.mutate({ userId: user._id })}>ربط الحساب</button>
        </div>)}
      </div>
    </BottomSheet>
    <BottomSheet title="التفاصيل المالية" size="xl" isOpen={!!selected} onClose={() => setSelected('')}>
      {selected && <div className="p-4"><InfluencerDashboard key={selected} userId={selected} admin /></div>}
    </BottomSheet>
  </div>;
}
