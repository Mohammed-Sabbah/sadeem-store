import { scheduleDateRange, type ScheduleSelection } from '@/features/orders/orderTiming';
import { OrderTimingBadge } from '@/features/orders/components/OrderTimingBadge';
import type { OrderTiming } from '@/features/orders/types/order.types';

export function OrderTimingPicker({ selection, change, restaurantId, timing, now, disabled, error }: {
  selection: ScheduleSelection | null;
  change: (selection: ScheduleSelection | null) => void;
  restaurantId: string;
  timing: OrderTiming;
  now: number;
  disabled: boolean;
  error?: string;
}) {
  const input = 'block w-full min-w-0 min-h-11 rounded-xl border border-brand-border bg-white px-2 text-sm';
  return (
    <fieldset dir="rtl" disabled={disabled} className="min-w-0 space-y-3 rounded-[24px] border border-brand-border bg-white p-5 sm:p-6">
      <legend className="sr-only">موعد الطلب</legend>
      <h2 className="m-0 font-alexandria text-base font-extrabold text-brand-dark">موعد الطلب</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {[false, true].map(scheduled => {
          const checked = Boolean(selection) === scheduled;
          return <label key={String(scheduled)} className={`flex cursor-pointer items-start gap-2 rounded-2xl border p-3 ${checked
            ? 'border-brand-primary bg-brand-primary-soft' : 'border-brand-border'}`}>
            <input className="mt-1 accent-brand-primary" type="radio" name="orderTiming" checked={checked}
              onChange={() => change(scheduled ? { restaurantId, date: '', time: '' } : null)} />
            <span className="text-sm font-bold text-brand-dark">
              {scheduled ? 'طلب مجدول' : 'طلب فوري'}
              <span className="mt-1 block text-xs font-medium leading-5 text-brand-muted">
                {scheduled ? 'حدد التاريخ والوقت المناسبين لطلبك' : 'سيبدأ المطعم بتجهيز طلبك في أقرب وقت ممكن'}
              </span>
            </span>
          </label>;
        })}
      </div>
      {selection && <>
        <div className="grid grid-cols-2 gap-2 text-xs font-bold text-brand-dark">
          <label className="min-w-0 space-y-1">التاريخ
            <input required dir="ltr" className={input} type="date" {...scheduleDateRange(now)}
              value={selection.date} onChange={e => change({ ...selection, date: e.target.value })} />
          </label>
          <label className="min-w-0 space-y-1">الوقت بتوقيت غزة
            <input required dir="ltr" className={input} type="time"
              value={selection.time} onChange={e => change({ ...selection, time: e.target.value })} />
          </label>
        </div>
        <p className="text-xs leading-5 text-brand-muted">اختر موعدًا خلال 48 ساعة. يبدأ تنسيق توصيل طلبك عند الموعد المحدد، وقد يستغرق وصوله بعض الوقت.</p>
        <div aria-live="polite">{error
          ? <span className="text-xs font-bold text-rose-700">{error}</span>
          : <OrderTimingBadge timing={timing} />}</div>
      </>}
    </fieldset>
  );
}
