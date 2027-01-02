'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';
import { getOrThrow, generateIdempotencyKey, postOrThrow } from '@/shared/lib/coreApi';

export interface Influencer {
  _id: string;
  name: string;
  phoneNumber: string;
  isActive: boolean;
  accountActive: boolean;
  coupon?: { code: string; startsAt?: string; maximumDiscountAmount?: number; discountMethod?: string; discountAmount?: number; discountPercentage?: number; fixedRewardAmount: number; expiresAt?: string };
  orders: number;
  completed: number;
  pendingRewards: number;
  approvedRewards: number;
  reversedRewards: number;
  totalPaid: number;
  availableBalance: number;
}
export type Influencers = { influencers: Influencer[]; total: number };
export interface History {
  total: number;
  usages: {
    _id: string; code: string; status: 'reserved' | 'released' | 'used'; createdAt: string;
    reward?: number; rewardApproved?: boolean; orderGroupId?: string; paymentId?: string;
    discount?: number; remainingDiscount?: number;
  }[];
}
interface Dashboard extends History {
  influencer: Influencer;
  payoutCount: number;
  payouts: { _id: string; amount: number; paidAt: string; payoutReference: string; payoutNotes?: string; createdBy?: string }[];
}

export const panel = 'space-y-4 rounded-2xl border border-brand-border bg-brand-card p-4 sm:p-5';
export const field = 'block w-full rounded-xl border border-brand-border bg-brand-card px-3 py-2.5 text-sm';
export const action = 'rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50';
export const secondary = 'rounded-xl border border-brand-border px-4 py-2 text-sm font-bold text-brand-dark disabled:opacity-50';
export const ils = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: 2 }) + ' ₪';
const date = (value: string) => new Date(value).toLocaleString('ar-PS', { timeZone: 'Asia/Gaza' });
export function localTime(value: string) {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function Pages({ page, total, change }: { page: number; total: number; change: (page: number) => void }) {
  return total > 20 ? <AdminPaginationBar page={page} totalPages={Math.ceil(total / 20)}
    total={total} onPageChange={change} /> : null;
}

export function UsageList({ history, page, change }: { history: History; page: number; change: (p: number) => void }) {
  return <section className={panel}>
    <h2 className="text-lg font-bold">سجل استخدام الكود</h2>
    {!history.total && <p>لا توجد استخدامات بعد.</p>}
    {history.usages.map(u => <div key={u._id} className="flex flex-wrap justify-between gap-2 border-t border-brand-border pt-3">
      <div className="min-w-0">
        <strong dir="ltr" className="break-all">{u.code}</strong>
        <p className="text-xs text-brand-muted">{date(u.createdAt)}</p>
        {(u.orderGroupId || u.paymentId) && <p className="break-all text-xs">{u.orderGroupId ? 'الطلب' : 'محاولة الدفع'} {u.orderGroupId || u.paymentId}</p>}
      </div>
      <div className="text-end">
        <b>{{ reserved: 'محجوز', used: 'مكتمل', released: 'أُلغي الحجز' }[u.status]}</b>
        {u.discount != null && <p>الخصم الأصلي {ils(u.discount)}{u.remainingDiscount != null && u.discount !== u.remainingDiscount && ' · المتبقي ' + ils(u.remainingDiscount)}</p>}
        {u.reward != null && <p>{u.rewardApproved ? 'مكافأة معتمدة ' + ils(u.reward)
          : u.status === 'reserved' && u.reward > 0 ? 'قيد الانتظار ' + ils(u.reward) : 'دون مكافأة'}</p>}
      </div>
    </div>)}
    <Pages page={page} total={history.total} change={change} />
  </section>;
}

function PayoutForm({ owner, onSaved }: { owner: Influencer; onSaved: () => void }) {
  const client = useQueryClient();
  const attempt = useRef({ signature: '', key: '' });
  const payout = useMutation({
    mutationFn: (data: FormData) => {
      const body = { amount: Number(data.get('amount')), paidAt: new Date(String(data.get('paidAt'))).toISOString(),
        payoutReference: String(data.get('reference')).trim(), notes: String(data.get('notes')).trim() };
      const signature = JSON.stringify(body);
      if (attempt.current.signature !== signature) attempt.current = { signature, key: generateIdempotencyKey() };
      return postOrThrow('/api/admin/influencers/' + owner._id + '/payouts', body, {
        headers: { 'Idempotency-Key': attempt.current.key },
      });
    },
    onSuccess: async () => {
      onSaved();
      await client.invalidateQueries({ queryKey: ['influencers'] });
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!payout.isPending) payout.mutate(new FormData(form), { onSuccess: () => form.reset() });
  }
  return <form className={panel} onSubmit={submit}>
    <h2 className="font-bold">تسجيل دفعة خارجية</h2>
    <p>سجّل المبلغ الذي سددته فعلاً إلى {owner.name}. لا يُجري هذا النموذج تحويلاً مالياً.</p>
    {payout.isSuccess && <p role="status" className="text-brand-trust">تم تسجيل الدفعة.</p>}
    {payout.error && <p role="alert" className="text-red-600">{payout.error.message}</p>}
    {owner.availableBalance > 0 && <fieldset disabled={payout.isPending} className="grid gap-3 sm:grid-cols-2">
      <label>المبلغ بالشيكل<input name="amount" className={field} required type="number" min="0.01" step="0.01" max={owner.availableBalance} /></label>
      <label>تاريخ الدفع<input name="paidAt" className={field} required type="datetime-local" /></label>
      <label>مرجع الدفعة<input name="reference" className={field} maxLength={100} required /></label>
      <label>ملاحظات اختيارية<input name="notes" className={field} maxLength={500} /></label>
      <button className={action} disabled={payout.isPending}>{payout.isPending ? 'جارٍ التسجيل…' : 'تسجيل الدفعة'}</button>
    </fieldset>}
  </form>;
}

export function InfluencerDashboard({ userId, admin = false }: { userId: string; admin?: boolean }) {
  const [page, setPage] = useState(1);
  const [payoutPage, setPayoutPage] = useState(1);
  const [copy, setCopy] = useState('');
  const path = admin ? '/api/admin/influencers/' + userId : '/api/users/me/influencer';
  const { data, error, dataUpdatedAt } = useQuery({
    queryKey: ['influencers', path, userId, page, payoutPage],
    queryFn: () => getOrThrow<Dashboard>(path + '?page=' + page + '&payoutPage=' + payoutPage, { cache: 'no-store' }),
    retry: false,
  });
  if (error) return <p role="alert">{error.message}</p>;
  if (!data) return <p role="status">جارٍ تحميل المستحقات…</p>;
  const { influencer: owner } = data;
  const { coupon } = owner;
  const active = owner.isActive && owner.accountActive;
  const scheduled = coupon?.startsAt && Date.parse(coupon.startsAt) > dataUpdatedAt;
  const expired = coupon?.expiresAt && Date.parse(coupon.expiresAt) <= dataUpdatedAt;
  return <div dir="rtl" className="space-y-4 text-sm text-brand-dark">
    <section className={panel}>
      <h2 className="text-lg font-bold">{owner.name}</h2>
      {!active && <p>التسويق متوقف حالياً. يبقى سجل مستحقاتك متاحاً.</p>}
      {coupon ? <>
        <div className="flex flex-wrap items-center gap-3">
          <strong dir="ltr" className="break-all text-2xl font-black text-brand-trust">{coupon.code}</strong>
          {expired ? <span>انتهت صلاحية الكود</span> : scheduled ? <span>يبدأ {date(coupon.startsAt!)}</span> : active && <button className={secondary} onClick={async () => {
            try { await navigator.clipboard.writeText(coupon.code); setCopy('تم النسخ'); }
            catch { setCopy('حدّد الكود وانسخه يدوياً'); }
          }}>نسخ الكود</button>}
          <span role="status">{copy}</span>
        </div>
        <p>خصم الزبون {coupon.discountMethod === 'free_delivery' ? 'توصيل مجاني' : coupon.discountAmount != null
          ? ils(coupon.discountAmount) + (coupon.discountMethod === 'delivery_discount' ? ' على التوصيل' : '')
          : coupon.discountPercentage + '%'} · المكافأة لكل طلب مؤهل {ils(coupon.fixedRewardAmount)}</p>
        {coupon.maximumDiscountAmount && <p>الحد الأقصى للخصم {ils(coupon.maximumDiscountAmount)}</p>}
        {coupon.expiresAt && <p>انتهاء الصلاحية {date(coupon.expiresAt)}</p>}
      </> : <p>لا يوجد كود فعّال.</p>}
    </section>
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {Object.entries({ 'الرصيد المستحق': ils(owner.availableBalance), 'قيد الانتظار': ils(owner.pendingRewards),
        'إجمالي المكافآت المعتمدة': ils(owner.approvedRewards), 'إجمالي المدفوع': ils(owner.totalPaid),
        'الطلبات المكتملة': owner.completed, 'جميع الطلبات': owner.orders,
        ...(owner.reversedRewards ? { 'مكافآت معكوسة': ils(owner.reversedRewards) } : {}),
      }).map(([name, value]) => <div className={panel} key={name}><dt>{name}</dt><dd className="text-lg font-bold">{value}</dd></div>)}
    </dl>
    {admin && <PayoutForm owner={owner} onSaved={() => setPayoutPage(1)} />}
    <UsageList history={data} page={page} change={setPage} />
    <section className={panel}>
      <h2 className="text-lg font-bold">سجل الدفعات</h2>
      {!data.payoutCount && <p>لا توجد دفعات بعد.</p>}
      {data.payouts.map(p => <div key={p._id} className="break-words border-t border-brand-border pt-3">
        <strong>{ils(p.amount)}</strong> · {date(p.paidAt)}
        <div>المرجع <bdi>{p.payoutReference}</bdi></div>
        {admin && <p className="text-xs">سجّلها {p.createdBy} {p.payoutNotes}</p>}
      </div>)}
      <Pages page={payoutPage} total={data.payoutCount} change={setPayoutPage} />
    </section>
  </div>;
}
