'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ClipboardList, ExternalLink, Home, LayoutGrid, LogOut, Store, Wallet } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useMerchantContext } from '../context/MerchantContext';

const CITY_LABELS: Record<string, string> = {
  deir_albalah: 'دير البلح', nuseirat: 'النصيرات', zawayda: 'الزوايدة',
  bureij: 'البريج', maghazi: 'المغازي',
};

const LINKS = [
  { title: 'الرئيسية', href: '/merchant/dashboard', icon: Home },
  { title: 'المنتجات والمخزون', href: '/merchant/products', icon: LayoutGrid },
  { title: 'طلبات المتجر', href: '/merchant/orders', icon: ClipboardList },
  { title: 'المحفظة والمستحقات', href: '/merchant/wallet', icon: Wallet },
  { title: 'بيانات المتجر', href: '/merchant/store', icon: Store },
];

interface MerchantSidebarProps { onNavigate?: () => void }

const linkBase =
  'flex min-h-11 items-center gap-[10px] rounded-[8px] border border-transparent px-[10px] py-2 text-[0.8rem] font-bold no-underline text-brand-dark';
const activeLink = 'border-brand-primary-border bg-brand-primary-soft text-brand-primary-hover';

export default function MerchantSidebar({ onNavigate }: MerchantSidebarProps) {
  const pathname = usePathname();
  const { logout } = useAuth();
  const { store } = useMerchantContext();
  const city = store?.address?.city || '';

  return (
    <nav
      className="flex min-h-full flex-col gap-4 min-[1100px]:sticky min-[1100px]:top-0 min-[1100px]:min-h-[calc(100dvh_-_60px)] min-[1100px]:px-3 min-[1100px]:py-[18px]"
      aria-label="أقسام لوحة التاجر"
    >
      {store && (
        <div className="flex min-w-0 items-center gap-[10px] rounded-[10px] border border-brand-border bg-brand-bg p-[10px]">
          <span className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[9px] border border-brand-primary-border bg-brand-primary-soft font-extrabold text-brand-primary" aria-hidden="true">
            {store.name.slice(0, 1)}
          </span>
          <span className="grid min-w-0 gap-1">
            <strong className="truncate text-[0.8rem]">{store.name}</strong>
            <small className="flex items-center gap-1.5 text-[0.7rem] text-brand-muted">
              {CITY_LABELS[city] || city || 'المحافظة الوسطى'}
              {store.approveStatus === 'approved' && <span className="font-bold text-brand-trust-deep">معتمد</span>}
            </small>
          </span>
        </div>
      )}

      <div className="grid gap-1">
        {LINKS.map(({ title, href, icon: Icon }) => {
          const active = href === '/merchant/dashboard'
            ? pathname === href
            : pathname?.startsWith(href) ?? false;
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? pathname === href ? 'page' : 'location' : undefined}
              className={`${linkBase} hover:bg-brand-bg ${active ? activeLink : ''}`}
            >
              <Icon className="h-[18px] w-[18px] flex-none" strokeWidth={1.8} aria-hidden="true" />
              <span>{title}</span>
            </Link>
          );
        })}
      </div>

      <div className="mt-auto grid gap-[2px] border-t border-brand-border pt-[10px]">
        <Link
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={onNavigate}
          className={`${linkBase} text-brand-muted hover:bg-brand-bg`}
        >
          <span>معاينة السوق</span>
          <ExternalLink className="ms-auto h-[15px] w-[15px] flex-none" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={() => { onNavigate?.(); void logout(); }}
          className={`${linkBase} w-full cursor-pointer bg-transparent text-start hover:bg-brand-rose-soft hover:text-brand-rose`}
        >
          <LogOut className="h-[18px] w-[18px] flex-none" strokeWidth={1.8} aria-hidden="true" /><span>تسجيل الخروج</span>
        </button>
      </div>
    </nav>
  );
}
