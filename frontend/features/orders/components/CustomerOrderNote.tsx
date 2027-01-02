import { MessageCircle } from 'lucide-react';

export function CustomerOrderNote({ note, customer, store }: {
  note?: string;
  customer?: boolean;
  store?: string;
}) {
  if (!note?.trim()) return null;

  return (
    <section className="min-w-0 rounded-xl border border-brand-primary-border bg-brand-primary-soft p-3 [overflow-wrap:anywhere]">
      <h3 className="m-0 flex items-center gap-2 text-xs font-extrabold text-brand-primary">
        <MessageCircle size={16} aria-hidden="true" className="shrink-0" />
        {customer ? 'ملاحظاتك على الطلب' : 'ملاحظات الزبون'}
        {store && <span>{store}</span>}
      </h3>
      <p dir="auto" className="m-0 mt-2 whitespace-pre-wrap text-sm leading-6 text-brand-dark">{note}</p>
    </section>
  );
}
