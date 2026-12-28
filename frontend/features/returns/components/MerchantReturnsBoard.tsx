'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Info, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  MerchantListToolbar,
  MerchantTable,
} from '@/features/merchant/components/MerchantListPresentation';
import { RETURN_QUERY_KEYS, returnRequestService } from '../services/returnRequest.service';
import {
  RETURN_REASON_LABELS,
  type ReturnRequestRecord,
} from '../types/return.types';
import {
  formatReturnDate,
  formatReturnPrice,
  getReturnOrderInfo,
  getReturnUserInfo,
} from '../utils/returnCalculations';
import { ReturnFaultBadge, ReturnStatusBadge, ReturnTypeBadge } from './ReturnStatusBadge';
import { MerchantReturnDetailDrawer } from './MerchantReturnDetailDrawer';

type MerchantTypeFilter = 'all' | 'exchange' | 'return' | 'compensation';

const cell =
  'border-t border-brand-border px-[16px] py-[14px] text-[13px] align-top max-[900px]:block max-[900px]:border-0 max-[900px]:p-0';

export function MerchantReturnsBoard() {
  const [typeFilter, setTypeFilter] = useState<MerchantTypeFilter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReturnRequestRecord | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const { data: settings } = useQuery({
    queryKey: RETURN_QUERY_KEYS.settings,
    queryFn: () => returnRequestService.getSettings(),
    staleTime: 60_000,
  });

  const {
    data,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: [...RETURN_QUERY_KEYS.merchant, page],
    queryFn: () => returnRequestService.getStoreReturnRequests({ page, limit: 50 }),
    staleTime: 15_000,
  });

  const requests = useMemo(() => data?.requests || [], [data]);
  const pagination = data?.pagination;
  const storeBalance = data?.storeBalance;

  const typeCounts = useMemo(
    () => ({
      all: requests.length,
      exchange: requests.filter((r) => r.type === 'exchange').length,
      return: requests.filter((r) => r.type === 'return').length,
      compensation: requests.filter((r) => r.type === 'compensation').length,
    }),
    [requests]
  );

  const filteredRequests = useMemo(() => {
    const byType =
      typeFilter === 'all' ? requests : requests.filter((req) => req.type === typeFilter);

    const q = search.trim().toLowerCase();
    if (!q) return byType;

    return byType.filter((req) => {
      const orderNum = getReturnOrderInfo(req)?.orderNumber || '';
      const customerName = getReturnUserInfo(req)?.name || '';
      return (
        req.returnNumber.toLowerCase().includes(q) ||
        orderNum.toLowerCase().includes(q) ||
        customerName.toLowerCase().includes(q) ||
        req.items.some((i) => i.productTitle.toLowerCase().includes(q))
      );
    });
  }, [requests, typeFilter, search]);

  return (
    <div className="space-y-5 text-right">
      {/* Page Title & Policy Banner */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-[1.65rem] font-extrabold text-brand-dark m-0">
            سجل الاستبدال والترجيع والتسويات
          </h1>
          <p className="text-xs text-brand-muted mt-1 m-0 leading-relaxed">
            مهلة تواصل الزبائن: <strong>{settings?.returnWindowHours || 24} ساعة</strong> · حجز أرباح المتاجر العامة بعد التسليم:{' '}
            <strong>{settings?.earningHoldHours ?? 36} ساعة</strong> لضمان تغطية أي استبدال أو ترجيع ثم تتحرر تلقائياً لرصيدك المتاح.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>تحديث</span>
        </Button>
      </div>

      {/* Store Balance Snapshot (with Hold & Debt transparency) */}
      {storeBalance && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-brand-border bg-brand-surface p-4 space-y-1">
            <span className="text-xs font-bold text-brand-muted block">المتاح للسحب</span>
            <strong className="text-2xl font-black text-emerald-700 tabular-nums block">
              {formatReturnPrice(storeBalance.available)}
            </strong>
            <span className="text-[11px] text-brand-muted block">
              أرباح مكتملة تجاوزت فترة الضمان وجاهزة للصرف.
            </span>
          </div>

          <div className="rounded-2xl border border-brand-border bg-brand-surface p-4 space-y-1">
            <span className="text-xs font-bold text-brand-muted block">
              معلّق (التوصيل وفترة الضمان {settings?.earningHoldHours ?? 36} س)
            </span>
            <strong className="text-2xl font-black text-brand-primary tabular-nums block">
              {formatReturnPrice(storeBalance.pending)}
            </strong>
            <span className="text-[11px] text-brand-muted block">
              يتحرر تلقائياً للمتاح فور انتهاء مدة الضمان.
            </span>
          </div>

          <div
            className={`rounded-2xl border p-4 space-y-1 ${
              storeBalance.debt > 0
                ? 'border-[var(--brand-rose-border)] bg-[var(--brand-rose-soft)]/50'
                : 'border-brand-border bg-brand-surface'
            }`}
          >
            <span className="text-xs font-bold text-brand-muted flex items-center gap-1">
              {storeBalance.debt > 0 && (
                <AlertTriangle className="w-3.5 h-3.5 text-[var(--brand-rose)]" aria-hidden="true" />
              )}
              <span>ذمم / مستحقات على المتجر</span>
            </span>
            <strong
              className={`text-2xl font-black tabular-nums block ${
                storeBalance.debt > 0 ? 'text-[var(--brand-rose)]' : 'text-brand-dark'
              }`}
            >
              {formatReturnPrice(storeBalance.debt)}
            </strong>
            <span className="text-[11px] text-brand-muted block">
              {storeBalance.debt > 0
                ? 'تُخصم تلقائياً من أول أرباح قادمة تتحرر للمتجر.'
                : 'لا توجد أي ذمم مستحقة على متجرك حالياً.'}
            </span>
          </div>
        </div>
      )}

      {settings?.returnsEnabled === false && (
        <div className="rounded-xl border border-[var(--brand-warning-border)] bg-[var(--brand-warning-soft)] px-4 py-3 flex items-center gap-2 text-xs font-bold text-[var(--brand-dark)]">
          <Info className="w-4 h-4 text-[var(--brand-warning)] shrink-0" aria-hidden="true" />
          <span>استقبال طلبات الاستبدال والترجيع متوقف حالياً من إدارة المنصة.</span>
        </div>
      )}

      {/* Table / List Section */}
      <section className="rounded-[14px] border border-brand-border bg-brand-surface overflow-hidden">
        <MerchantListToolbar
          searchLabel="بحث في تسويات المتجر"
          searchPlaceholder="ابحث برقم التسوية، رقم الطلب، الصنف أو الزبون..."
          searchInputRef={searchRef}
          searchDefaultValue={search}
          onSearchChange={(val) => setSearch(val)}
          filterLabel="تصفية حسب النوع"
          filters={[
            {
              key: 'all',
              label: `الكل (${typeCounts.all})`,
              pressed: typeFilter === 'all',
              onClick: () => setTypeFilter('all'),
            },
            {
              key: 'exchange',
              label: `الاستبدال (${typeCounts.exchange})`,
              pressed: typeFilter === 'exchange',
              onClick: () => setTypeFilter('exchange'),
            },
            {
              key: 'return',
              label: `الترجيع (${typeCounts.return})`,
              pressed: typeFilter === 'return',
              onClick: () => setTypeFilter('return'),
            },
            {
              key: 'compensation',
              label: `التعويضات (${typeCounts.compensation})`,
              pressed: typeFilter === 'compensation',
              onClick: () => setTypeFilter('compensation'),
            },
          ]}
        />

        {isLoading ? (
          <div className="px-4 py-12 text-center text-xs text-brand-muted" role="status">
            جارٍ تحميل سجل الاستبدال والترجيع...
          </div>
        ) : isError ? (
          <div className="px-4 py-12 text-center space-y-3" role="alert">
            <p className="text-xs font-bold text-brand-rose m-0">
              تعذر تحميل سجل الاستبدال والترجيع.
            </p>
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              إعادة المحاولة
            </Button>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="px-4 py-12 text-center space-y-2.5 text-brand-muted">
            <RotateCcw className="w-8 h-8 mx-auto opacity-50" aria-hidden="true" />
            <p className="text-sm font-bold text-brand-dark m-0">
              لا توجد تسويات استبدال أو ترجيع مسجلة على متجرك.
            </p>
          </div>
        ) : (
          <MerchantTable columns={['المرجع والطلب', 'النوع والمسؤولية', 'التفاصيل والأصناف', 'الأثر على المتجر', 'الإجراء']}>
            {filteredRequests.map((req) => {
              const order = getReturnOrderInfo(req);
              const customer = getReturnUserInfo(req);

              return (
                <tr
                  key={req._id}
                  className="hover:bg-brand-primary-soft/35 transition-colors max-[900px]:grid max-[900px]:gap-3 max-[900px]:border-t max-[900px]:border-brand-border max-[900px]:p-4"
                >
                  <td className={cell}>
                    <bdi dir="ltr" className="font-mono font-black text-brand-dark block">
                      {req.returnNumber}
                    </bdi>
                    <span className="text-[11px] text-brand-muted block mt-0.5">
                      الطلب #{order?.orderNumber || '—'} · {customer?.name || 'عميل'}
                    </span>
                    <span className="text-[11px] text-brand-muted block tabular-nums">
                      {formatReturnDate(req.settledAt || req.createdAt)}
                    </span>
                  </td>

                  <td className={cell}>
                    <div className="flex flex-wrap gap-1.5">
                      <ReturnTypeBadge type={req.type} />
                      <ReturnStatusBadge status={req.status} />
                      <ReturnFaultBadge faultParty={req.adminDecision?.faultParty} />
                    </div>
                  </td>

                  <td className={cell}>
                    <div className="space-y-1">
                      {req.reason && RETURN_REASON_LABELS[req.reason] && (
                        <div className="text-xs font-bold text-brand-dark">
                          {RETURN_REASON_LABELS[req.reason]}
                        </div>
                      )}
                      {req.items.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {req.items.map((it, idx) => (
                            <span
                              key={`${it.orderItemId}-${idx}`}
                              className="px-2 py-0.5 rounded-md bg-brand-bg border border-brand-border text-[11px]"
                            >
                              {it.productTitle} × {it.quantity}
                            </span>
                          ))}
                          {req.type === 'exchange' && req.exchangeItems?.length > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-brand-primary-soft border border-brand-primary-border text-[11px] font-bold text-brand-primary-hover">
                              بديل: {req.exchangeItems[0].productTitle}
                              {req.exchangeItems.length > 1 ? ` +${req.exchangeItems.length - 1}` : ''}
                            </span>
                          )}
                        </div>
                      )}
                      {req.adminDecision?.note && (
                        <p className="text-[11px] text-brand-muted m-0 line-clamp-2">
                          {req.adminDecision.note}
                        </p>
                      )}
                    </div>
                  </td>

                  <td className={cell}>
                    <span className="text-[11px] text-brand-muted block">صافي الخصم على المتجر</span>
                    <strong className="text-sm font-black text-brand-rose tabular-nums">
                      {formatReturnPrice(req.financialBreakdown.storeNetDeduction)}
                    </strong>
                    {req.financialBreakdown.merchantDeliveryDeduction > 0 && (
                      <span className="text-[10px] text-brand-muted block tabular-nums">
                        منها توصيل: {formatReturnPrice(req.financialBreakdown.merchantDeliveryDeduction)}
                      </span>
                    )}
                  </td>

                  <td className={cell}>
                    <Button variant="soft" size="sm" onClick={() => setSelected(req)}>
                      عرض التفاصيل
                    </Button>
                  </td>
                </tr>
              );
            })}
          </MerchantTable>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-brand-border flex items-center justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              السابق
            </Button>
            <span className="text-xs font-bold text-brand-muted tabular-nums">
              صفحة {page} من {pagination.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              التالي
            </Button>
          </div>
        )}
      </section>

      <MerchantReturnDetailDrawer
        record={selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
