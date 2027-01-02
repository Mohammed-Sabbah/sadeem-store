'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { action, field, ils, localTime, Pages, panel, secondary, UsageList, type Influencers, type History } from '@/features/influencer/InfluencerDashboard';
import { getOrThrow, patchOrThrow, postOrThrow } from '@/shared/lib/coreApi';

interface Coupon {
  _id: string;
  code: string;
  type: 'general' | 'influencer';
  isActive: boolean;
  discountPercentage: number;
  expiresAt?: string;
  minimumOrderAmount?: number;
  maximumDiscountAmount?: number;
  influencerId?: { _id: string; name: string };
  fixedRewardAmount?: number;
  confirmed: number;
}
const path = '/api/admin/coupons';

function CouponForm({ coupon, close }: { coupon?: Coupon; close: () => void }) {
  const client = useQueryClient();
  const [type, setType] = useState<string>(coupon?.type || 'general');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const owners = useQuery({
    queryKey: ['influencers', 'list', search, page],
    queryFn: () => getOrThrow<Influencers>('/api/admin/influencers?search=' + encodeURIComponent(search) + '&page=' + page),
    enabled: !coupon && type === 'influencer',
  });
  const save = useMutation({
    mutationFn: (data: FormData) => {
      const expiry = String(data.get('expiresAt') || '');
      const config = {
        isActive: data.has('isActive'),
        discountPercentage: Number(data.get('discountPercentage')),
        expiresAt: expiry ? new Date(expiry).toISOString() : coupon ? null : undefined,
        minimumOrderAmount: data.get('minimum') ? Number(data.get('minimum')) : coupon ? null : undefined,
        maximumDiscountAmount: data.get('maximum') ? Number(data.get('maximum')) : coupon ? null : undefined,
        ...(type === 'influencer' ? { fixedRewardAmount: Number(data.get('reward')) } : {}),
      };
      if (coupon) return patchOrThrow(path + '/' + coupon._id, config);
      return postOrThrow(path, { ...config, type, code: data.get('code'),
        ...(type === 'influencer' ? { influencerId: data.get('owner') } : {}) });
    },
    onSuccess: async () => {
      await Promise.all(['coupons', 'influencers'].map(key => client.invalidateQueries({ queryKey: [key] })));
      close();
    },
  });
  return <form dir="rtl" className="space-y-4 p-5 text-sm" onSubmit={e => {
    e.preventDefault();
    if (!save.isPending) save.mutate(new FormData(e.currentTarget));
  }}>
    <label className="block">الكود
      <input className={field} name="code" dir="ltr" required maxLength={40} disabled={!!coupon} defaultValue={coupon?.code}
        pattern="[A-Za-z0-9_\-]+" title="حروف إنجليزية أو أرقام أو شرطة أو شرطة سفلية" />
    </label>
    <label className="block">النوع
      <select className={field} disabled={!!coupon} value={type} onChange={e => setType(e.target.value)}>
        <option value="general">عام</option><option value="influencer">صانع محتوى</option>
      </select>
    </label>
    {type === 'influencer' && <>
      {coupon ? <p>صانع المحتوى · {coupon.influencerId?.name}</p> : <>
        <input type="search" className={field} placeholder="بحث باسم صانع المحتوى أو هاتفه" maxLength={80}
          value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
        <select key={page + ':' + search} className={field} required name="owner" defaultValue="">
          <option value="">{owners.isLoading ? 'جارٍ التحميل…' : 'اختر صانع المحتوى'}</option>
          {owners.data?.influencers.map(owner => <option key={owner._id} value={owner._id} disabled={!owner.isActive || !owner.accountActive}>
            {owner.name} · {owner.phoneNumber} {owner.coupon && ' · لديه كود فعّال'}
          </option>)}
        </select>
        {owners.error && <p role="alert">{owners.error.message}</p>}
        <Pages page={page} total={owners.data?.total || 0} change={setPage} />
      </>}
      <label className="block">مكافأة ثابتة لكل طلب بالشيكل
        <input className={field} name="reward" required type="number" min="0" step="0.01" defaultValue={coupon?.fixedRewardAmount} />
      </label>
    </>}
    <label className="block">نسبة الخصم (%)
      <input className={field} name="discountPercentage" required type="number" min="0.01" max="100" step="0.01" defaultValue={coupon?.discountPercentage} />
    </label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label>الحد الأدنى للمنتجات (₪)
        <input className={field} name="minimum" type="number" min="0" step="0.01" placeholder="اختياري" defaultValue={coupon?.minimumOrderAmount} />
      </label>
      <label>أقصى خصم (₪)
        <input className={field} name="maximum" type="number" min="0.01" step="0.01" placeholder="اختياري" defaultValue={coupon?.maximumDiscountAmount} />
      </label>
    </div>
    <label className="block">انتهاء الصلاحية (اختياري)
      <input className={field} name="expiresAt" type="datetime-local" defaultValue={coupon?.expiresAt ? localTime(coupon.expiresAt) : ''} />
    </label>
    <label className="flex gap-2"><input name="isActive" type="checkbox" defaultChecked={coupon?.isActive ?? true} />كود فعّال</label>
    {save.error && <p role="alert" className="text-red-600">{save.error.message}</p>}
    <button className={action} disabled={save.isPending}>{save.isPending ? 'جارٍ الحفظ…' : 'حفظ الكود'}</button>
  </form>;
}

function CouponHistory({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const { data, error } = useQuery({ queryKey: ['coupons', 'history', id, page],
    queryFn: () => getOrThrow<History>(path + '/' + id + '/usages?page=' + page) });
  if (error) return <p role="alert">{error.message}</p>;
  return data ? <UsageList history={data} page={page} change={setPage} /> : <p>جارٍ التحميل…</p>;
}

export default function CouponsPage() {
  const [filters, setFilters] = useState({ search: '', type: '', active: '' });
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Coupon | 'new'>();
  const [history, setHistory] = useState<Coupon>();
  function filter(key: keyof typeof filters, value: string) {
    setFilters({ ...filters, [key]: value });
    setPage(1);
  }
  const { data, error, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ['coupons', filters, page],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(page) });
      for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
      return getOrThrow<{ coupons: Coupon[]; total: number }>(path + '?' + query);
    },
  });
  return <div dir="rtl" className="space-y-5 font-almarai text-sm text-brand-dark">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-black">أكواد الخصم</h1>
      <div className="flex gap-2">
        <Link href="/admin/influencers" className={secondary}>صنّاع المحتوى</Link>
        <button className={action} onClick={() => setEdit('new')}>إنشاء كود</button>
      </div>
    </header>
    <div className="grid gap-3 sm:grid-cols-3">
      <input type="search" className={field} placeholder="بحث بالكود" maxLength={80} value={filters.search} onChange={e => filter('search', e.target.value)} />
      <select className={field} aria-label="النوع" value={filters.type} onChange={e => filter('type', e.target.value)}>
        <option value="">كل الأنواع</option><option value="general">عام</option><option value="influencer">صانع محتوى</option>
      </select>
      <select className={field} aria-label="الحالة" value={filters.active} onChange={e => filter('active', e.target.value)}>
        <option value="">كل الحالات</option><option value="true">فعّال</option><option value="false">متوقف</option>
      </select>
    </div>
    {isLoading && <p>جارٍ التحميل…</p>}
    {error && <p role="alert">{error.message}</p>}
    {data?.total === 0 && <p>لا توجد أكواد مطابقة.</p>}
    <div className="grid gap-4 xl:grid-cols-2">
      {data?.coupons.map(c => {
        const isExpired = Boolean(c.expiresAt && Date.parse(c.expiresAt) <= dataUpdatedAt);
        const statusLabel = !c.isActive ? 'متوقف' : isExpired ? 'منتهي الصلاحية' : 'فعّال';
        const statusCls = !c.isActive
          ? 'bg-stone-100 text-stone-600 border-stone-200'
          : isExpired
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : 'bg-brand-trust-soft text-brand-trust border-brand-trust-border';

        return (
          <article className={`${panel} space-y-3`} key={c._id}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-brand-border/50">
              <div className="flex items-center gap-2 flex-wrap">
                <bdi className="break-all text-lg font-black font-mono text-brand-dark">{c.code}</bdi>
                <span className="px-2 py-0.5 rounded-md bg-brand-bg border border-brand-border text-[11px] font-bold text-brand-muted">
                  {c.type === 'general' ? 'كود عام' : 'صانع محتوى'}
                </span>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusCls}`}>
                {statusLabel}
              </span>
            </div>

            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-brand-border/50 border-y border-brand-border/50 py-2.5 text-xs tabular-nums">
              <div className="pl-3">
                <span className="text-[10px] text-brand-muted block">نسبة الخصم</span>
                <strong className="text-brand-primary font-extrabold">{c.discountPercentage}%</strong>
              </div>
              {c.type === 'influencer' ? (
                <div className="px-3 min-w-0">
                  <span className="text-[10px] text-brand-muted block">صانع المحتوى / المكافأة</span>
                  <strong className="text-brand-dark font-bold block truncate">
                    {c.influencerId?.name || '—'}
                    {c.fixedRewardAmount != null ? ` (${ils(c.fixedRewardAmount)})` : ''}
                  </strong>
                </div>
              ) : (
                <div className="px-3 min-w-0">
                  <span className="text-[10px] text-brand-muted block">الحد الأدنى / السقف</span>
                  <strong className="text-brand-dark font-bold block truncate">
                    {c.minimumOrderAmount != null ? ils(c.minimumOrderAmount) : 'بدون'}
                    {c.maximumDiscountAmount != null ? ` · أقصى ${ils(c.maximumDiscountAmount)}` : ''}
                  </strong>
                </div>
              )}
              <div className="pr-3">
                <span className="text-[10px] text-brand-muted block">الاستخدامات</span>
                <strong className="text-brand-trust font-extrabold">{c.confirmed} مكتمل</strong>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button className={secondary} onClick={() => setEdit(c)}>تعديل الحالة والإعدادات</button>
              <button className={secondary} onClick={() => setHistory(c)}>السجل · {c.confirmed} مكتمل</button>
            </div>
          </article>
        );
      })}
    </div>
    <Pages page={page} total={data?.total ?? 0} change={setPage} />
    <BottomSheet isOpen={!!edit} title={edit === 'new' ? 'إنشاء كود' : 'تعديل الكود'} onClose={() => setEdit(undefined)}>
      {edit && <CouponForm coupon={edit === 'new' ? undefined : edit} close={() => setEdit(undefined)} />}
    </BottomSheet>
    <BottomSheet isOpen={!!history} title={history?.code || 'السجل'} onClose={() => setHistory(undefined)}>
      {history && <CouponHistory id={history._id} />}
    </BottomSheet>
  </div>;
}
