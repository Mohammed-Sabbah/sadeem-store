import type { ReactNode, RefObject } from 'react';
import { Search } from 'lucide-react';

type QuickFilter = { key: string; label: string; pressed: boolean; onClick: () => void };

export function MerchantListToolbar({ searchLabel, searchPlaceholder, searchInputRef, searchDefaultValue, searchMaxLength, onSearchChange, filterLabel, filters }: {
    searchLabel: string;
    searchPlaceholder: string;
    searchInputRef: RefObject<HTMLInputElement | null>;
    searchDefaultValue: string;
    searchMaxLength?: number;
    onSearchChange: (value: string) => void;
    filterLabel: string;
    filters: QuickFilter[];
}) {
    return <div className="flex flex-wrap items-center gap-3 p-3 max-[700px]:gap-2 max-[700px]:px-[10px] max-[700px]:pt-[10px] max-[700px]:pb-4">
        <label className="relative min-w-0 shrink grow basis-[13rem] max-[700px]:basis-full">
            <span className="sr-only">{searchLabel}</span>
            <Search size={17} aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-brand-muted" />
            <input
                type="search"
                maxLength={searchMaxLength}
                placeholder={searchPlaceholder}
                ref={searchInputRef}
                defaultValue={searchDefaultValue}
                onChange={event => onSearchChange(event.target.value)}
                className="min-h-[52px] w-full rounded-[8px] border border-brand-border bg-brand-bg pe-3 ps-9 text-[13px] text-brand-dark"
            />
        </label>
        <div
            role="group"
            aria-label={filterLabel}
            className="grid min-w-0 shrink grow-0 basis-[22rem] auto-cols-[minmax(0,1fr)] grid-flow-col gap-[2px] rounded-xl border border-brand-border bg-brand-bg p-[3px] max-[700px]:basis-full"
        >
            {filters.map(filter => <button
                key={filter.key}
                type="button"
                aria-pressed={filter.pressed}
                onClick={filter.onClick}
                className="min-h-11 min-w-0 shrink cursor-pointer rounded-[8px] border border-transparent bg-transparent text-[13px] font-bold whitespace-nowrap text-brand-muted aria-pressed:border-brand-border aria-pressed:bg-brand-surface aria-pressed:text-brand-primary-hover"
            >{filter.label}</button>)}
        </div>
    </div>;
}

export function MerchantTable({ columns, children, className = '' }: { columns: string[]; children: ReactNode; className?: string }) {
    return <table className={`w-full border-collapse text-right ${className}`} role="table">
        <thead role="rowgroup" className="max-[900px]:sr-only">
            <tr role="row">
                {columns.map(column => <th
                    key={column}
                    scope="col"
                    role="columnheader"
                    className="border-t border-brand-border bg-brand-bg px-[18px] py-[14px] text-xs text-brand-muted"
                >{column}</th>)}
            </tr>
        </thead>
        <tbody role="rowgroup">{children}</tbody>
    </table>;
}
