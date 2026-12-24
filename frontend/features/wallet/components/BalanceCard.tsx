import { IconWallet, IconPlus, IconArrowUp } from '@/components/ui/icons';

export function BalanceCard({ totalBalance, withdrawableBalance, storeCreditBalance,
  pendingCount = 0, isLoadingWallet = false, setActiveForm }: {
  totalBalance: number;
  withdrawableBalance: number;
  storeCreditBalance: number;
  pendingCount?: number;
  isLoadingWallet?: boolean;
  setActiveForm?: (action: 'deposit' | 'withdraw') => void;
}) {
  return (
    <section className="relative rounded-[18px] [background:var(--sd-brand-gradient)] text-white shadow-[0_10px_28px_rgba(48,35,137,0.22)] overflow-hidden">
      <div className="relative p-[22px] space-y-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-bold text-[#E1DBFF]">
            <IconWallet size={15} className="text-[#FFDC7A]" aria-hidden="true" />
            <span>الرصيد الإجمالي</span>
          </span>

          {pendingCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#201854] bg-[#FFCB52] px-2.5 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#201854] animate-pulse" />
              <span>{pendingCount} قيد المراجعة</span>
            </span>
          )}
        </div>

        <div className="flex items-baseline gap-1.5">
          <strong className="text-[32px] font-extrabold tracking-tight tabular-nums text-white leading-none">
            {isLoadingWallet ? '—' : totalBalance.toFixed(2)}
          </strong>
          <span className="text-base font-bold text-[#FFCF59]">₪</span>
        </div>

        {/* Breakdown */}
        <dl className="grid grid-cols-2 gap-4 py-3.5 border-y border-white/15 m-0">
          <div>
            <dt className="text-[11px] font-semibold text-[#E1DBFF]">قابل للسحب</dt>
            <dd className="m-0 mt-0.5 text-base font-extrabold text-white tabular-nums">
              {withdrawableBalance.toFixed(2)} ₪
            </dd>
            <span className="block text-[10px] text-white/75 mt-0.5">
              متاح للشراء أو السحب النقدي
            </span>
          </div>
          <div>
            <dt className="text-[11px] font-semibold text-[#E1DBFF]">رصيد متاجر</dt>
            <dd className="m-0 mt-0.5 text-base font-extrabold text-[#FFDF86] tabular-nums">
              {storeCreditBalance.toFixed(2)} ₪
            </dd>
            <span className="block text-[10px] text-white/75 mt-0.5">
              يُخصم أولاً عند الشراء فقط
            </span>
          </div>
        </dl>

        {setActiveForm && <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveForm('deposit')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] w-full px-4 rounded-[14px] bg-white hover:bg-[#EFEFFD] text-[#3825B9] text-sm font-bold border-0 transition-all active:scale-[0.98] cursor-pointer"
          >
            <IconPlus size={15} aria-hidden="true" />
            <span>شحن المحفظة</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveForm('withdraw')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] w-full px-4 rounded-[14px] bg-white/15 hover:bg-white/24 text-white text-sm font-semibold border-0 transition-all active:scale-[0.98] cursor-pointer"
          >
            <IconArrowUp size={15} aria-hidden="true" />
            <span>سحب نقدي</span>
          </button>
        </div>}
      </div>
    </section>
  );
}
