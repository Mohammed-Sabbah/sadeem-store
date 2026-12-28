import type { OrderTiming } from '../types/order.types';
import { formatScheduledAt } from '../orderTiming';

export function OrderTimingBadge({ timing, dispatch = false }: {
  timing?: OrderTiming | null;
  dispatch?: boolean;
}) {
  const scheduled = timing?.orderTiming === 'scheduled';
  const at = scheduled && formatScheduledAt(timing.scheduledAt);
  return (
    <span dir="rtl" className="my-1 flex flex-wrap items-center gap-1.5 whitespace-normal text-xs leading-5">
      <span className={`inline-flex rounded-full border px-2 py-0.5 font-bold ${scheduled
        ? 'border-amber-200 bg-amber-50 text-amber-900'
        : 'border-brand-border bg-brand-bg text-brand-muted'}`}>
        {scheduled ? 'طلب مجدول' : 'طلب فوري'}
      </span>
      {at && <time className="font-bold text-brand-dark" dateTime={timing.scheduledAt ?? undefined}>موعد الطلب: {at}</time>}
      {dispatch && scheduled && <span className="text-brand-muted">
        {at ? 'يمكن إنشاء مهمة التوصيل ابتداءً من الموعد المحدد للطلب بعد الجاهزية والدفع' : 'تعذر التحقق من الموعد'}
      </span>}
    </span>
  );
}
