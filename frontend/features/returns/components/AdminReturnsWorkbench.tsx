'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Coins,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { Button } from '@/components/ui/button';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';
import { RETURN_QUERY_KEYS, returnRequestService } from '../services/returnRequest.service';
import {
  RETURN_REASON_LABELS,
  type ReturnRequestRecord,
} from '../types/return.types';
import {
  formatReturnDate,
  formatReturnPrice,
  getReturnDriverInfo,
  getReturnOrderInfo,
  getReturnStoreInfo,
  getReturnUserInfo,
  roundMoney,
} from '../utils/returnCalculations';
import { ReturnFaultBadge, ReturnStatusBadge, ReturnTypeBadge } from './ReturnStatusBadge';
import { AdminReturnDetailDrawer } from './AdminReturnDetailDrawer';
import { AdminSettlementDrawer } from './AdminSettlementDrawer';

export function AdminReturnsWorkbench() {
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [selected, setSelected] = useState<ReturnRequestRecord | null>(null);
  const [isNewSettlementOpen, setIsNewSettlementOpen] = useState(false);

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
    queryKey: [...RETURN_QUERY_KEYS.admin, typeFilter, page],
    queryFn: () =>
      returnRequestService.getAdminReturnRequests({
        type: typeFilter || undefined,
        page,
        limit: 50,
      }),
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  });

  const requests = useMemo(() => data?.requests || [], [data]);
  const pagination = data?.pagination;

  const summary = useMemo(() => {
    let exchanges = 0;
    let returns = 0;
    let compensations = 0;
    let completed = 0;
    for (const r of requests) {
      if (r.type === 'exchange') exchanges += 1;
      if (r.type === 'return') returns += 1;
      if (r.type === 'compensation') compensations += 1;
      if (r.status === 'completed') completed += 1;
    }
    return {
      total: pagination?.total ?? requests.length,
      exchanges,
      returns,
      compensations,
      completed,
    };
  }, [requests, pagination]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter((req) => {
      const storeName = getReturnStoreInfo(req)?.name || '';
      const customerName = getReturnUserInfo(req)?.name || '';
      const customerPhone = getReturnUserInfo(req)?.phoneNumber || '';
      const orderNum = getReturnOrderInfo(req)?.orderNumber || '';
      return (
        req.returnNumber.toLowerCase().includes(q) ||
        orderNum.toLowerCase().includes(q) ||
        storeName.toLowerCase().includes(q) ||
        customerName.toLowerCase().includes(q) ||
        customerPhone.toLowerCase().includes(q) ||
        req.items.some((i) => i.productTitle.toLowerCase().includes(q))
      );
    });
  }, [requests, searchQuery]);

  if (isLoading && !data) {
    return <BrandLoader label="جارٍ تحميل سجل الاستبدال والترجيع..." />;
  }

  return (
    <div className="space-y-6 text-right">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-alexandria text-xl sm:text-2xl font-bold text-brand-dark m-0">
            إدارة الاستبدال والترجيع والتعويضات
          </h1>
          <p className="text-xs text-brand-muted mt-1 m-0 leading-relaxed">
            مهلة الزبون عبر الواتساب: <strong>{settings?.returnWindowHours || 24} ساعة</strong> · حجز أرباح المتاجر العامة:{' '}
            <strong>{settings?.earningHoldHours ?? 36} ساعة</strong> · مع الترحيل التلقائي لذمم المتجر عند نقص الرصيد.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsNewSettlementOpen(true)}
          >
            <Plus className="w-4 h-4 ml-1" aria-hidden="true" />
            <span>تنفيذ تسوية جديدة (واتساب)</span>
          </Button>
          <Link
            href="/admin/settings"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-brand-border bg-white text-xs font-bold text-brand-dark hover:border-brand-primary no-underline"
          >
            <Settings className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
            <span>إعدادات المهلة والحجز</span>
          </Link>
          <Button
            variant="secondary"
            size="sm"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>تحديث</span>
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-brand-border rounded-2xl p-4 space-y-1">
          <span className="text-xs font-bold text-brand-muted flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" /> تسويات الاستبدال
          </span>
          <strong className="text-2xl font-black text-brand-dark tabular-nums block">
            {summary.exchanges}
          </strong>
        </div>
        <div className="bg-white border border-brand-border rounded-2xl p-4 space-y-1">
          <span className="text-xs font-bold text-brand-muted flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" /> تسويات الترجيع
          </span>
          <strong className="text-2xl font-black text-indigo-600 tabular-nums block">
            {summary.returns}
          </strong>
        </div>
        <div className="bg-white border border-brand-border rounded-2xl p-4 space-y-1">
          <span className="text-xs font-bold text-brand-muted flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" /> التعويضات المالية
          </span>
          <strong className="text-2xl font-black text-emerald-600 tabular-nums block">
            {summary.compensations}
          </strong>
        </div>
        <div className="bg-white border border-brand-border rounded-2xl p-4 space-y-1">
          <span className="text-xs font-bold text-brand-muted flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" /> مكتملة وإجمالي
          </span>
          <strong className="text-2xl font-black text-brand-dark tabular-nums block">
            {summary.completed} / {summary.total}
          </strong>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-brand-border rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-brand-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث برقم التسوية، الطلب، المتجر، الزبون أو المنتج..."
            className="w-full h-10 pr-9 pl-8 rounded-xl border border-brand-border bg-brand-bg text-xs text-brand-dark focus:outline-none focus:border-brand-primary"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="مسح البحث"
              onClick={() => setSearchQuery('')}
              className="w-7 h-7 rounded-full flex items-center justify-center text-brand-muted hover:text-brand-dark absolute left-1 top-1/2 -translate-y-1/2 bg-transparent border-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="فصل الأنواع">
          {(
            [
              { id: '', label: 'الكل' },
              { id: 'exchange', label: 'الاستبدال فقط' },
              { id: 'return', label: 'الترجيع فقط' },
              { id: 'compensation', label: 'التعويضات فقط' },
            ] as const
          ).map((opt) => {
            const active = typeFilter === opt.id;
            return (
              <button
                key={opt.id || 'all-types'}
                type="button"
                onClick={() => {
                  setTypeFilter(opt.id);
                  setPage(1);
                }}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-extrabold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-brand-dark text-white border-brand-dark'
                    : 'bg-white text-brand-dark border-brand-border hover:border-brand-primary'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Queue List */}
      {isError ? (
        <div className="bg-white border border-brand-rose-border rounded-2xl p-8 text-center space-y-3">
          <p className="text-xs font-bold text-brand-rose m-0">
            تعذر تحميل سجل الاستبدال والترجيع.
          </p>
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            إعادة المحاولة
          </Button>
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="bg-white border border-brand-border rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm font-bold text-brand-muted m-0">
            لا توجد تسويات مسجلة مطابقة للبحث الحالي.
          </p>
          <Button variant="primary" size="sm" onClick={() => setIsNewSettlementOpen(true)}>
            تنفيذ تسوية جديدة
          </Button>
        </div>
      ) : (
        <div className="grid gap-3">
          {filteredRequests.map((req) => {
            const customer = getReturnUserInfo(req);
            const store = getReturnStoreInfo(req);
            const order = getReturnOrderInfo(req);
            const driver = getReturnDriverInfo(req);
            const fb = req.financialBreakdown;
            const customerOwes =
              req.type === 'exchange'
                ? roundMoney(Math.max(0, fb.exchangePriceDifference + fb.customerDeliveryDeduction))
                : 0;

            return (
              <div
                key={req._id}
                className="bg-white border border-brand-border rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <bdi dir="ltr" className="font-mono font-black text-sm text-brand-dark">
                      {req.returnNumber}
                    </bdi>
                    <ReturnTypeBadge type={req.type} />
                    <ReturnStatusBadge status={req.status} />
                    <ReturnFaultBadge faultParty={req.adminDecision?.faultParty} />
                  </div>

                  <div className="text-xs text-brand-muted flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      الطلب: <strong className="text-brand-dark">#{order?.orderNumber || '—'}</strong>
                    </span>
                    <span>
                      المتجر: <strong className="text-brand-dark">{store?.name || '—'}</strong>
                    </span>
                    <span>
                      الزبون: <strong className="text-brand-dark">{customer?.name || '—'}</strong>{' '}
                      {customer?.phoneNumber ? <bdi dir="ltr">({customer.phoneNumber})</bdi> : ''}
                    </span>
                    {req.reason && RETURN_REASON_LABELS[req.reason] && (
                      <span>
                        التصنيف: <strong className="text-brand-dark">{RETURN_REASON_LABELS[req.reason]}</strong>
                      </span>
                    )}
                    {driver?.name && (
                      <span className="text-brand-primary font-bold">
                        السائق: {driver.name}
                      </span>
                    )}
                    <span className="tabular-nums">{formatReturnDate(req.settledAt || req.createdAt)}</span>
                  </div>

                  {req.items.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {req.items.map((it, idx) => (
                        <span
                          key={`${it.orderItemId}-${idx}`}
                          className="px-2 py-0.5 rounded-md bg-brand-bg border border-brand-border text-brand-dark font-bold"
                        >
                          {it.productTitle} × {it.quantity}
                        </span>
                      ))}
                      {req.type === 'exchange' && req.exchangeItems?.length > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-brand-primary-soft border border-brand-primary-border text-brand-primary-hover font-bold">
                          بديل: {req.exchangeItems[0].productTitle}
                          {req.exchangeItems.length > 1 ? ` +${req.exchangeItems.length - 1}` : ''}
                        </span>
                      )}
                    </div>
                  )}

                  {req.adminDecision?.note && (
                    <p className="text-[11px] text-brand-muted m-0">{req.adminDecision.note}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-brand-border-subtle">
                  <div className="text-right lg:text-left">
                    <span className="text-[11px] text-brand-muted block">
                      {customerOwes > 0 ? 'يُسدد من الزبون' : 'مسترد / تعويض للزبون'}
                    </span>
                    <strong
                      className={`text-sm font-black tabular-nums ${
                        customerOwes > 0 ? 'text-brand-rose' : 'text-brand-trust'
                      }`}
                    >
                      {customerOwes > 0
                        ? formatReturnPrice(customerOwes)
                        : formatReturnPrice(fb.customerRefundAmount)}
                    </strong>
                    <span className="text-[10px] text-brand-muted block tabular-nums">
                      خصم المتجر: {formatReturnPrice(fb.storeNetDeduction)}
                    </span>
                  </div>

                  <Button variant="soft" size="sm" onClick={() => setSelected(req)}>
                    عرض التفاصيل
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <AdminPaginationBar
          page={page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          onPageChange={setPage}
        />
      )}

      <AdminReturnDetailDrawer
        record={selected}
        onClose={() => setSelected(null)}
        onUpdated={(updated) => setSelected(updated)}
      />

      <AdminSettlementDrawer
        isOpen={isNewSettlementOpen}
        settings={settings}
        onClose={() => setIsNewSettlementOpen(false)}
        onSettled={() => {
          setIsNewSettlementOpen(false);
          void refetch();
        }}
      />
    </div>
  );
}
