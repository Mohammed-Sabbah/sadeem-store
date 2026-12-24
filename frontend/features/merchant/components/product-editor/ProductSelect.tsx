import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';

export function ProductSelect({ hint, id, ...props }: ComponentProps<'select'> & { id: string; hint: string }) {
  return <div>
    <div className="relative">
      <select {...props} id={id} aria-describedby={id + '-hint'}
        className="h-11 w-full min-w-0 cursor-pointer appearance-none truncate rounded-xl border border-brand-border bg-brand-surface-alt ps-3.5 pe-10 text-sm font-bold text-brand-dark transition-colors focus:border-brand-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20" />
      <ChevronDown size={16} aria-hidden className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-brand-muted" />
    </div>
    <p id={id + '-hint'} className="m-0 mt-1.5 text-xs leading-5 text-brand-muted">{hint}</p>
  </div>;
}
