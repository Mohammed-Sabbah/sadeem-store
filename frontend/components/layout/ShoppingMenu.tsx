import Link from 'next/link';
import { IconChevronLeft, IconHeart, IconPackage, IconShoppingCart, IconWallet } from '@/components/ui/icons';

export function ShoppingMenu({ offline, ordersLabel, totalItems, totalWished, children }: {
  offline?: boolean;
  ordersLabel?: string;
  totalItems?: number;
  totalWished?: number;
  children?: React.ReactNode;
}) {
  return (
    <section aria-labelledby="acc-shopping-title" className="space-y-2">
      <h2
        id="acc-shopping-title"
        className="text-xs font-extrabold text-[var(--brand-muted)] px-1 m-0"
      >
        التسوّق والطلبات
      </h2>
      <div className="rounded-2xl bg-white border border-[var(--brand-border)] shadow-[var(--shadow-subtle)] divide-y divide-[var(--brand-border)] overflow-hidden">
        {offline && (
          <Link href="/account/wallet" className="flex items-center gap-3 px-4 sm:px-5 py-3.5 text-sm font-bold text-[var(--brand-dark)]">
            <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center">
              <IconWallet size={17} />
            </span>
            المحفظة
            <IconChevronLeft size={16} className="ms-auto text-[var(--brand-muted)]" />
          </Link>
        )}
        <Link
          href="/orders"
          className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-[var(--brand-bg)] transition-colors no-underline text-[var(--brand-dark)]"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
              <IconPackage size={17} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <strong className="text-[13px] sm:text-sm font-bold block">طلباتي</strong>
              <small className="text-xs text-[var(--brand-muted)] block">
                {ordersLabel}
              </small>
            </span>
          </span>
          <IconChevronLeft size={16} className="text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
        </Link>

        <Link
          href="/cart"
          className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-[var(--brand-bg)] transition-colors no-underline text-[var(--brand-dark)]"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
              <IconShoppingCart size={17} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <strong className="text-[13px] sm:text-sm font-bold block">سلة المشتريات</strong>
              <small className="text-xs text-[var(--brand-muted)] block tabular-nums">
                {totalItems !== undefined && totalItems + ' أصناف حالياً'}
              </small>
            </span>
          </span>
          <IconChevronLeft size={16} className="text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
        </Link>

        <Link
          href="/wishlist"
          className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-[var(--brand-bg)] transition-colors no-underline text-[var(--brand-dark)]"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[var(--brand-bg)] border border-[var(--brand-border)] text-[var(--brand-primary-hover)] grid place-items-center shrink-0">
              <IconHeart size={17} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <strong className="text-[13px] sm:text-sm font-bold block">المفضلة</strong>
              <small className="text-xs text-[var(--brand-muted)] block tabular-nums">
                {totalWished !== undefined && totalWished + ' منتجات محفوظة'}
              </small>
            </span>
          </span>
          <IconChevronLeft size={16} className="text-[var(--brand-muted)] shrink-0" aria-hidden="true" />
        </Link>

        {children}
      </div>
    </section>
  );
}
