'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BadgePercent, Banknote, Bike, Truck, MapPin, Ticket, Users, SlidersHorizontal, Check } from 'lucide-react';
import { useRegionCatalog } from '@/features/regions/hooks/useRegionCatalog';
import { getRegionName, getRegionCityName } from '@/features/regions/utils/regionUtils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { action, field, ils, Pages, panel, secondary, UsageList, type Influencers, type History } from '@/features/influencer/InfluencerDashboard';
import { getOrThrow, patchOrThrow, postOrThrow } from '@/shared/lib/coreApi';

import { adminService } from '@/features/admin/services/admin.service';
import { gazaInstant, gazaParts } from '@/features/orders/orderTiming';

const methods = { percentage: 'خصم بنسبة مئوية', fixed: 'خصم بمبلغ ثابت', free_delivery: 'توصيل مجاني', delivery_discount: 'خصم على التوصيل' };
const audiences = { all: 'جميع العملاء', first_order: 'العملاء الجدد — أول طلب', returning: 'العملاء السابقون — لديهم طلب مكتمل على الأقل', recent: 'العملاء المسجلون حديثًا ولديهم طلبات مكتملة' };
const scopes = { all: 'جميع المتاجر والمطاعم', restaurants: 'جميع المطاعم فقط', stores: 'جميع المتاجر فقط', selected: 'متاجر أو مطاعم محددة' };
const conditions = {
  minimumOrderAmount: 'الحد الأدنى للمنتجات المؤهلة (₪)', maximumDiscountAmount: 'الحد الأقصى للخصم (₪)',
  usageLimit: 'إجمالي مرات الاستخدام',
  startsAt: 'تاريخ البداية', expiresAt: 'تاريخ الانتهاء',
};
type Condition = keyof typeof conditions;
const keys = Object.keys(conditions) as Condition[];
type Shop = { _id: string; name: string };
const options = (values: Record<string, string>) => Object.entries(values).map(([key, label]) =>
  <option key={key} value={key}>{label}</option>);
const local = (value: string) => gazaParts(Date.parse(value));
function timestamp(value: string, original?: string) {
  if (original && local(original) === value) return original;
  const [date, time] = value.split('T');
  const ms = gazaInstant(date, time, Date.now());
  if (ms == null) throw new Error('الوقت غير صالح بتوقيت فلسطين.');
  return new Date(ms).toISOString();
}

interface Coupon {
  _id: string;
  code: string;
  type: 'general' | 'influencer';
  isActive: boolean;
  discountPercentage?: number;
  discountAmount?: number;
  discountMethod?: keyof typeof methods;
  customerEligibility?: keyof typeof audiences;
  registrationDays?: number;
  storeScope?: keyof typeof scopes;
  storeIds?: Shop[];
  usageLimit?: number;
  deliveryArea?: { region: string; city?: string };
  usageCount: number;
  startsAt?: string;
  expiresAt?: string;
  minimumOrderAmount?: number;
  maximumDiscountAmount?: number;
  influencerId?: { _id: string; name: string };
  fixedRewardAmount?: number;
  confirmed: number;
}
const path = '/api/admin/coupons';

function ShopPicker({ selected, change }: { selected: Shop[]; change: (shops: Shop[]) => void }) {
  const [search, setSearch] = useState('');
  const [storeType, setType] = useState('');
  const [page, setPage] = useState(1);
  const shops = useQuery({
    queryKey: ['coupon-shops', search, storeType, page],
    queryFn: () => adminService.getStores({ search, storeType, page, limit: 20 }),
  });
  return <div className="space-y-2">
    <input className={field} type="search" placeholder="ابحث باسم المتجر" value={search}
      onChange={e => { setSearch(e.target.value); setPage(1); }} />
    <select className={field} aria-label="تصنيف المتجر" value={storeType} onChange={e => { setType(e.target.value); setPage(1); }}>
      <option value="">كل التصنيفات</option><option value="restaurant">مطاعم</option><option value="general">متاجر عامة</option>
    </select>
    <p>المحدد ({selected.length})</p>
    <div className="flex flex-wrap gap-2">{selected.map(shop =>
      <button type="button" key={shop._id} className={secondary} onClick={() => change(selected.filter(s => s._id !== shop._id))}>{shop.name} ×</button>)}</div>
    <div className="max-h-40 overflow-auto">
      {shops.isLoading ? 'جارٍ التحميل…' : !shops.data?.success ? 'تعذر تحميل المتاجر' : !shops.data.data.length ? 'لا توجد نتائج' :
        shops.data.data.map(shop => <button type="button" className="block w-full p-2 text-right disabled:opacity-40" key={shop._id}
          disabled={selected.some(s => s._id === shop._id)} onClick={() => change([...selected, shop])}>+ {shop.name}</button>)}
    </div>
    <Pages page={page} total={shops.data?.pagination.total ?? 0} change={setPage} />
  </div>;
}

const methodIcons = { percentage: BadgePercent, fixed: Banknote, free_delivery: Truck, delivery_discount: Bike };
const section = 'rounded-2xl border border-brand-border bg-brand-card p-4 space-y-3';
const heading = 'flex items-center gap-2 font-bold text-brand-dark [&_svg]:text-brand-primary';

function AreaLabel({ area }: { area?: Coupon['deliveryArea'] }) {
  const { regions } = useRegionCatalog();
  if (!area) return <>جميع مناطق التوصيل</>;
  return <>{getRegionName(regions, area.region)} · {area.city ? getRegionCityName(regions, area.region, area.city) : 'كل المدن'}</>;
}

function Details({ c, now }: { c: Coupon; now: number }) {
  const method = c.discountMethod || 'percentage';
  return <div className="space-y-1">
    <strong>{!c.isActive ? 'غير نشط' : c.expiresAt && Date.parse(c.expiresAt) <= now ? 'منتهي الصلاحية'
      : c.startsAt && Date.parse(c.startsAt) > now ? 'مجدول' : c.usageLimit && c.usageCount >= c.usageLimit ? 'استُنفد عدد الاستخدامات' : 'نشط'}</strong>
    <p>{c.type === 'general' ? 'عام' : 'صانع المحتوى · ' + c.influencerId?.name} · {methods[method]} {method === 'percentage' ? c.discountPercentage + '%' : c.discountAmount && ils(c.discountAmount)}
      {c.fixedRewardAmount != null && ' · مكافأة ' + ils(c.fixedRewardAmount)}</p>
    <p>{audiences[c.customerEligibility || 'all']} {c.registrationDays && '(' + c.registrationDays + ' يوم)'}</p>
    <p>{scopes[c.storeScope || 'all']} {c.storeIds?.map(s => s.name).join('، ')}</p>
    <p className="flex items-center gap-1"><MapPin size={15} /><AreaLabel area={c.deliveryArea} /></p>
    <p>المحجوز والمكتمل {c.usageCount} من {c.usageLimit ?? 'غير محدود'}</p>
    {keys.filter(k => k !== 'usageLimit' && c[k] != null).map(k =>
      <p key={k}>{conditions[k]} · {typeof c[k] === 'string' ? local(String(c[k])).replace('T', ' ') + ' بتوقيت فلسطين' : c[k]}</p>)}
  </div>;
}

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
  const [code, setCode] = useState(coupon?.code || '');
  const [method, setMethod] = useState(coupon?.discountMethod || 'percentage');
  const [value, setValue] = useState(String(coupon?.discountPercentage ?? coupon?.discountAmount ?? ''));
  const [audience, setAudience] = useState(coupon?.customerEligibility || 'all');
  const [days, setDays] = useState(String(coupon?.registrationDays ?? ''));
  const [scope, setScope] = useState(coupon?.storeScope || 'all');
  const [selected, setSelected] = useState<Shop[]>(coupon?.storeIds ?? []);
  const [limits, setLimits] = useState<Partial<Record<Condition, string>>>(() =>
    Object.fromEntries(keys.filter(k => coupon?.[k] != null).map(k => {
      const v = coupon![k];
      return [k, typeof v === 'string' ? local(v) : String(v)];
    })));
  const catalog = useRegionCatalog();
  const [region, setRegion] = useState(coupon?.deliveryArea?.region ?? '');
  const [city, setCity] = useState(coupon?.deliveryArea?.city ?? '');
  const area = region ? { region, ...(city ? { city } : {}) } : undefined;
  const currentRegion = catalog.activeRegions.find(item => item.id === region);
  const cities = currentRegion?.cities ?? [];
  const missingCity = !!city && !cities.some(item => item.id === city);
  const areaUnavailable = !!region && (!currentRegion || missingCity);
  const save = useMutation({
    mutationFn: (data: FormData) => {
      const config = {
        isActive: data.has('isActive'), discountMethod: method,
        ...(method === 'free_delivery' ? {} : { [method === 'percentage' ? 'discountPercentage' : 'discountAmount']: Number(value) }),
        customerEligibility: audience, registrationDays: audience === 'recent' ? Number(days) : null,
        deliveryArea: area ?? null,
        storeScope: scope, storeIds: scope === 'selected' ? selected.map(s => s._id) : [],
        ...Object.fromEntries(keys.map(k => {
          const v = limits[k];
          return [k, !v ? null : k === 'startsAt' || k === 'expiresAt' ? timestamp(v, coupon?.[k]) : Number(v)];
        })),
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
  return <form dir="rtl" className="space-y-4 text-sm text-brand-dark accent-brand-primary" onSubmit={e => {
    e.preventDefault();
    if (!save.isPending) save.mutate(new FormData(e.currentTarget));
  }}>
    <section className={section}>
    <div className="flex flex-wrap justify-between items-center gap-2">
      <h3 className={heading}><Ticket size={18} />بيانات الكود</h3>
      <label className="flex items-center gap-2 rounded-full bg-brand-bg px-3 py-1.5 text-xs font-bold">
        <input name="isActive" type="checkbox" defaultChecked={coupon?.isActive ?? true} />كود فعّال
      </label>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
    <label className="block">الكود
      <input className={field} name="code" placeholder="WELCOME" dir="ltr" required maxLength={40} disabled={!!coupon} value={code} onChange={e => setCode(e.target.value.toUpperCase())}
        pattern="[A-Za-z0-9_\-]+" title="حروف إنجليزية أو أرقام أو شرطة أو شرطة سفلية" />
    </label>
    <label className="block">النوع
      <select className={field} disabled={!!coupon} value={type} onChange={e => setType(e.target.value)}>
        <option value="general">عام</option><option value="influencer">صانع محتوى</option>
      </select>
    </label>
    </div>
    <p className="text-xs text-brand-muted">{type === 'general'
      ? 'يستطيع كل زبون استخدام هذا الكود مرة واحدة فقط.'
      : 'يستطيع كل زبون استخدام كود واحد فقط من جميع أكواد صنّاع المحتوى.'}</p>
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
    </section>
    <fieldset className={section}>
      <legend className="sr-only">طريقة الخصم</legend>
      <h3 className={heading}><BadgePercent size={18} />طريقة الخصم</h3>
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(methods) as (keyof typeof methods)[]).map(key => {
          const Icon = methodIcons[key];
          const chosen = key === method;
          return <label key={key} className={'flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-xs font-bold transition-colors focus-within:ring-2 focus-within:ring-brand-primary sm:text-sm ' +
            (chosen ? 'border-brand-primary bg-brand-primary/5 text-brand-primary' : 'border-brand-border hover:bg-brand-bg')}>
            <input type="radio" name="discountMethod" className="sr-only" value={key} checked={chosen}
              onChange={() => { setMethod(key); setValue(''); }} />
            <Icon size={18} className="shrink-0" />{methods[key]}
            {chosen && <Check size={15} className="ms-auto shrink-0" />}
          </label>;
        })}
      </div>
    {method !== 'free_delivery' && <label className="block">قيمة الخصم ({method === 'percentage' ? '%' : '₪'})
      <input className={field} type="number" min="0.01" step="0.01" max={method === 'percentage' ? 100 : 100000000} required value={value} onChange={e => setValue(e.target.value)} />
    </label>}
    </fieldset>
    <section className={section}>
    <h3 className={heading}><Users size={18} />العملاء والمتاجر</h3>
    <label className="block">العملاء المستهدفون
      <select className={field} value={audience} onChange={e => setAudience(e.target.value as keyof typeof audiences)}>{options(audiences)}</select>
    </label>
    {audience === 'recent' && <label className="block">عدد الأيام منذ التسجيل
      <input className={field} type="number" min="1" required value={days} onChange={e => setDays(e.target.value)} />
    </label>}
    <fieldset>
      <legend className="mb-2 font-bold">أين يمكن استخدام الكود؟</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(Object.keys(scopes) as (keyof typeof scopes)[]).map(key => (
          <label key={key} className={'flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm ' +
            (scope === key ? 'border-brand-primary bg-brand-primary/5 font-bold text-brand-primary' : 'border-brand-border hover:bg-brand-bg')}>
            <input type="radio" name="storeScope" value={key} checked={scope === key} onChange={() => setScope(key)} />
            {scopes[key]}
          </label>
        ))}
      </div>
    </fieldset>
    {scope === 'selected' && <ShopPicker selected={selected} change={setSelected} />}
    </section>
    <section className={section}>
      <h3 className={heading}><MapPin size={18} />منطقة التوصيل</h3>
      <p className="text-xs text-brand-muted">يعتمد الخصم على عنوان توصيل الزبون. لتخصيصه للنصيرات فقط، اختر الوسطى ثم النصيرات.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>المنطقة
          <select className={field} value={region} onChange={e => { setRegion(e.target.value); setCity(''); }}>
            <option value="">جميع مناطق التوصيل</option>
            {region && !currentRegion && <option disabled value={region}>{getRegionName(catalog.regions, region)}</option>}
            {catalog.activeRegions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>المدينة
          <select className={field + ' disabled:opacity-50'} disabled={!currentRegion} value={city} onChange={e => setCity(e.target.value)}>
            <option value="">كل المدن</option>
            {missingCity && <option disabled value={city}>{getRegionCityName(catalog.regions, region, city)}</option>}
            {cities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      </div>
      {catalog.isLoading ? <p>جارٍ تحميل المناطق…</p> : catalog.isError ?
        <button type="button" className={secondary} onClick={() => catalog.refetch()}>تعذّر تحميل المناطق · إعادة المحاولة</button>
        : areaUnavailable && <p role="alert" className="text-red-600">منطقة التوصيل المحفوظة غير متاحة. راجع اختيارك.</p>}
    </section>
    <section className={section}>
      <h3 className={heading}><SlidersHorizontal size={18} />شروط اختيارية</h3>
      <p className="text-xs text-brand-muted">تُطبّق الشروط المحددة معًا. الأوقات بتوقيت فلسطين.</p>
      <div className="grid items-start gap-2 sm:grid-cols-2">
      {keys.map(k => {
        const date = k === 'startsAt' || k === 'expiresAt';
        const count = k.startsWith('usage');
        return <div key={k} className="rounded-xl border border-brand-border px-3 py-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold"><input type="checkbox" checked={limits[k] != null}
            onChange={e => setLimits({ ...limits, [k]: e.target.checked ? '' : undefined })} />{conditions[k]}</label>
          {limits[k] != null && <input aria-label={conditions[k]} className={field} required type={date ? 'datetime-local' : 'number'}
            min={date ? undefined : count ? 1 : k === 'minimumOrderAmount' ? 0 : 0.01} step={date ? 60 : count ? 1 : 0.01}
            value={limits[k]} onChange={e => setLimits({ ...limits, [k]: e.target.value })} />}
        </div>;
      })}
      </div>
    </section>
    <section className="space-y-1.5 rounded-2xl border border-brand-primary/20 bg-brand-primary/5 p-4" aria-live="polite">
      <h3 className="font-bold">ملخص الكود · <bdi>{code}</bdi></h3>
      <p>{type === 'general' ? 'عام · مرة واحدة لكل زبون' : 'صانع محتوى · مرة واحدة عبر كل أكواد صنّاع المحتوى'}</p>
      <p>{methods[method]} {method !== 'free_delivery' && value + (method === 'percentage' ? '%' : ' ₪')}</p>
      <p>{audiences[audience]} {audience === 'recent' && days + ' يوم'}</p>
      <p>{scopes[scope]} {scope === 'selected' && selected.map(s => s.name).join('، ')}</p>
      <p className="flex items-center gap-1"><MapPin size={15} /><AreaLabel area={area} /></p>
      {keys.map(k => limits[k] != null && <p key={k}>{conditions[k]} · {limits[k]?.replace('T', ' ')}</p>)}
    </section>
    {save.error && <p role="alert" className="text-red-600">{save.error.message}</p>}
    <div className="sticky bottom-0 flex gap-2 border-t border-brand-border bg-[var(--brand-surface)] py-3">
    <button className={action + ' flex-1'} disabled={save.isPending || areaUnavailable || (scope === 'selected' && !selected.length)}>{save.isPending ? 'جارٍ الحفظ…' : 'حفظ الكود'}</button>
    <button type="button" className={secondary} onClick={close} disabled={save.isPending}>إلغاء</button>
    </div>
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
        const isScheduled = Boolean(c.startsAt && Date.parse(c.startsAt) > dataUpdatedAt);
        const isExhausted = Boolean(c.usageLimit && c.usageCount >= c.usageLimit);
        const statusLabel = !c.isActive
          ? 'غير نشط'
          : isExpired
            ? 'منتهي الصلاحية'
            : isScheduled
              ? 'مجدول'
              : isExhausted
                ? 'استُنفد'
                : 'نشط';
        const statusCls = !c.isActive
          ? 'bg-stone-100 text-stone-600 border-stone-200'
          : isExpired || isExhausted
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : isScheduled
              ? 'bg-sky-50 text-sky-800 border-sky-200'
              : 'bg-brand-trust-soft text-brand-trust border-brand-trust-border';
        const method = c.discountMethod || 'percentage';
        const valueLabel =
          method === 'free_delivery'
            ? 'توصيل مجاني'
            : method === 'percentage'
              ? `${c.discountPercentage ?? 0}%`
              : ils(c.discountAmount ?? 0);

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

            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-brand-border/50 border-b border-brand-border/50 pb-2.5 text-xs tabular-nums">
              <div className="pl-3 min-w-0">
                <span className="text-[10px] text-brand-muted block truncate">{methods[method]}</span>
                <strong className="text-brand-primary font-extrabold">{valueLabel}</strong>
              </div>
              <div className="px-3 min-w-0">
                <span className="text-[10px] text-brand-muted block">
                  {c.type === 'influencer' ? 'صانع المحتوى / المكافأة' : 'النطاق'}
                </span>
                <strong className="text-brand-dark font-bold block truncate">
                  {c.type === 'influencer'
                    ? `${c.influencerId?.name || '—'}${c.fixedRewardAmount != null ? ` (${ils(c.fixedRewardAmount)})` : ''}`
                    : scopes[c.storeScope || 'all']}
                </strong>
              </div>
              <div className="pr-3">
                <span className="text-[10px] text-brand-muted block">الاستخدامات</span>
                <strong className="text-brand-trust font-extrabold">
                  {c.usageCount} / {c.usageLimit ?? '∞'} ({c.confirmed} مكتمل)
                </strong>
              </div>
            </div>

            <div className="text-xs text-brand-muted space-y-1">
              <Details c={c} now={dataUpdatedAt} />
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
    <BottomSheet size="xl" isOpen={!!edit} title={edit === 'new' ? 'إنشاء كود' : 'تعديل الكود'} onClose={() => setEdit(undefined)}>
      {edit && <CouponForm coupon={edit === 'new' ? undefined : edit} close={() => setEdit(undefined)} />}
    </BottomSheet>
    <BottomSheet isOpen={!!history} title={history?.code || 'السجل'} onClose={() => setHistory(undefined)}>
      {history && <><Details c={history} now={dataUpdatedAt} /><CouponHistory id={history._id} /></>}
    </BottomSheet>
  </div>;
}
