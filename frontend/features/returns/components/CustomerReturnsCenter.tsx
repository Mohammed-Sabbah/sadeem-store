'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronLeft,
  Clock,
  MessageCircle,
  PackageCheck,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { getAdminWhatsAppHref } from '@/shared/config/contact';
import { RETURN_QUERY_KEYS, returnRequestService } from '../services/returnRequest.service';
import {
  RETURN_REASON_LABELS,
  type ReturnRequestRecord,
} from '../types/return.types';
import {
  formatReturnDate,
  formatReturnPrice,
  getReturnOrderInfo,
  getReturnStoreInfo,
  roundMoney,
} from '../utils/returnCalculations';
import { ReturnFaultBadge, ReturnStatusBadge, ReturnTypeBadge } from './ReturnStatusBadge';
import { CustomerReturnDetailDrawer } from './CustomerReturnDetailDrawer';

type CustomerTypeFilter = 'all' | 'exchange' | 'return' | 'compensation';

export function CustomerReturnsCenter() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [typeTab, setTypeTab] = useState<CustomerTypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReturnRequestRecord | null>(null);

  const { data: settings } = useQuery({
    queryKey: RETURN_QUERY_KEYS.settings,
    queryFn: () => returnRequestService.getSettings(),
    staleTime: 60_000,
  });

  const {
    data,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: [...RETURN_QUERY_KEYS.my, page],
    queryFn: () => returnRequestService.getMyReturnRequests({ page, limit: 50 }),
    enabled: Boolean(isAuthenticated),
    staleTime: 15_000,
  });

  const requests = useMemo(() => data?.requests || [], [data]);
  const pagination = data?.pagination;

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
      typeTab === 'all' ? requests : requests.filter((req) => req.type === typeTab);

    const q = searchQuery.trim().toLowerCase();
    if (!q) return byType;

    return byType.filter((req) => {
      const storeName = getReturnStoreInfo(req)?.name || '';
      const orderNumber = getReturnOrderInfo(req)?.orderNumber || '';
      return (
        req.returnNumber.toLowerCase().includes(q) ||
        storeName.toLowerCase().includes(q) ||
        orderNumber.toLowerCase().includes(q) ||
        req.items.some((it) => it.productTitle.toLowerCase().includes(q))
      );
    });
  }, [requests, typeTab, searchQuery]);

  const supportWaHref = getAdminWhatsAppHref('مرحباً إدارة سديم، لدي استفسار بخصوص استبدال أو ترجيع.');

  if (authLoading) {
    return (
      <div className="space-y-3">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="h-36 rounded-[20px] bg-white border border-[var(--brand-border)] animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="rounded-[22px] bg-white border border-[var(--brand-border)] p-8 text-center space-y-3 max-w-lg mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] grid place-items-center mx-auto">
          <RotateCcw className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="font-alexandria text-base font-extrabold text-[var(--brand-dark)] m-0">
          سجّل دخولك لمتابعة تسويات الاستبدال والترجيع
        </h2>
        <p className="text-xs text-[var(--brand-muted)] m-0 leading-relaxed">
          ستجد هنا سجل كافة طلبات الاستبدال والترجيع والتعويضات المالية المنفذة على حسابك.
        </p>
        <Link
          href="/auth/login?redirect=/account/returns"
          className="inline-flex items-center justify-center min-h-[42px] px-6 rounded-full bg-[var(--brand-primary)] text-white text-xs font-extrabold no-underline"
        >
          تسجيل الدخول
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Live Policy Strip */}
      <div className="rounded-2xl border border-[var(--brand-border)] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs">
          <Clock className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <strong className="text-[var(--brand-dark)] block">
              {settings?.returnsEnabled === false
                ? 'استقبال طلبات الاستبدال والترجيع متوقف مؤقتاً'
                : `مهلة طلب الاستبدال أو الترجيع: خلال ${settings?.returnWindowHours || 24} ساعة من التسليم عبر الإدارة`}
            </strong>
            <span className="text-[var(--brand-muted)] block">
              تتواصل مع الإدارة من صفحة «طلباتي»، وتُنفّذ الإدارة التسوية وتُظهر تفاصيلها هنا فوراً · الإجمالي: {requests.length}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {supportWaHref && (
            <a
              href={supportWaHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold no-underline"
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>واتساب الإدارة</span>
            </a>
          )}
          <Link
            href="/orders"
            className="inline-flex items-center gap-1 min-h-[38px] px-4 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-extrabold no-underline"
          >
            <span>طلباتي</span>
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `الكل (${typeCounts.all})` },
              { id: 'exchange', label: `الاستبدال (${typeCounts.exchange})` },
              { id: 'return', label: `الترجيع (${typeCounts.return})` },
              { id: 'compensation', label: `التعويضات (${typeCounts.compensation})` },
            ] as const
          ).map((item) => {
            const active = typeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTypeTab(item.id)}
                className={`min-h-[36px] px-4 rounded-full text-xs font-extrabold border transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)] shadow-xs'
                    : 'bg-white text-[var(--brand-dark)] border-[var(--brand-border)] hover:border-[var(--brand-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search
            className="w-4 h-4 text-[var(--brand-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث برقم التسوية، المتجر أو المنتج..."
            className="w-full h-10 pr-10 pl-9 rounded-full bg-white border border-[var(--brand-border)] text-xs text-[var(--brand-dark)] focus:outline-none focus:border-[var(--brand-primary)]"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="مسح البحث"
              onClick={() => setSearchQuery('')}
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--brand-muted)] hover:text-[var(--brand-dark)] absolute left-1.5 top-1/2 -translate-y-1/2 bg-transparent border-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-32 rounded-[20px] bg-white border border-[var(--brand-border)] animate-pulse"
            />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-[20px] bg-white border border-[var(--brand-rose-border)] p-8 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-[var(--brand-rose)] mx-auto" />
          <p className="text-xs font-bold text-[var(--brand-dark)] m-0">
            تعذر تحميل سجل الاستبدال والترجيع حالياً.
          </p>
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            إعادة المحاولة
          </Button>
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="rounded-[22px] bg-white border border-[var(--brand-border)] p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--brand-bg)] text-[var(--brand-muted)] grid place-items-center mx-auto">
            <PackageCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-black text-[var(--brand-dark)] m-0">
            {requests.length === 0
              ? 'لا توجد تسويات استبدال أو ترجيع مسجلة حتى الآن'
              : 'لا توجد نتائج مطابقة للفلتر الحالي'}
          </h3>
          <p className="text-xs text-[var(--brand-muted)] m-0 max-w-md mx-auto leading-relaxed">
            لبدء استبدال أو ترجيع لأي طلب مستلم حديثاً، افتح صفحة «طلباتي» واضغط زر التواصل مع الإدارة خلال المهلة المحددة.
          </p>
          <div className="pt-1">
            <Link
              href="/orders"
              className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[var(--brand-primary)] text-white text-xs font-extrabold no-underline"
            >
              الانتقال إلى طلباتي
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          {filteredRequests.map((req) => {
            const store = getReturnStoreInfo(req);
            const order = getReturnOrderInfo(req);
            const fb = req.financialBreakdown;
            const customerOwes =
              req.type === 'exchange'
                ? roundMoney(Math.max(0, fb.exchangePriceDifference + fb.customerDeliveryDeduction))
                : 0;

            return (
              <article
                key={req._id}
                className="rounded-[20px] bg-white border border-[var(--brand-border)] p-4 sm:p-5 shadow-[0_4px_16px_rgba(13,18,48,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <bdi dir="ltr" className="font-mono text-sm font-black text-[var(--brand-dark)]">
                      {req.returnNumber}
                    </bdi>
                    <ReturnTypeBadge type={req.type} />
                    <ReturnStatusBadge status={req.status} />
                    <ReturnFaultBadge faultParty={req.adminDecision?.faultParty} />
                  </div>

                  <div className="text-xs text-[var(--brand-muted)] flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      المتجر: <strong className="text-[var(--brand-dark)]">{store?.name || '—'}</strong>
                    </span>
                    <span>
                      الطلب: <strong className="text-[var(--brand-dark)]">#{order?.orderNumber || '—'}</strong>
                    </span>
                    {req.reason && RETURN_REASON_LABELS[req.reason] && (
                      <span>
                        التصنيف: <strong className="text-[var(--brand-dark)]">{RETURN_REASON_LABELS[req.reason]}</strong>
                      </span>
                    )}
                    <span className="tabular-nums">{formatReturnDate(req.settledAt || req.createdAt)}</span>
                  </div>

                  {req.items.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {req.items.map((item, i) => (
                        <span
                          key={`${item.orderItemId}-${i}`}
                          className="px-2.5 py-1 rounded-lg bg-[var(--brand-bg)] border border-[var(--brand-border-subtle)] text-[11px] font-bold text-[var(--brand-dark)]"
                        >
                          {item.productTitle} × {item.quantity}
                        </span>
                      ))}
                      {req.type === 'exchange' && req.exchangeItems?.length > 0 && (
                        <span className="px-2.5 py-1 rounded-lg bg-[var(--brand-primary-soft)] border border-[var(--brand-primary-border)] text-[11px] font-bold text-[var(--brand-primary-hover)]">
                          بديل: {req.exchangeItems[0].productTitle}
                          {req.exchangeItems.length > 1 ? ` +${req.exchangeItems.length - 1}` : ''}
                        </span>
                      )}
                    </div>
                  )}

                  {req.adminDecision?.note && (
                    <p className="text-[11px] text-[var(--brand-dark)] bg-[var(--brand-bg)]/80 border border-[var(--brand-border-subtle)] rounded-xl px-3 py-1.5 m-0">
                      <strong>ملاحظة الإدارة:</strong> {req.adminDecision.note}
                    </p>
                  )}
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-[var(--brand-border-subtle)]">
                  <div className="text-right sm:text-left">
                    <span className="text-[11px] text-[var(--brand-muted)] block">
                      {customerOwes > 0
                        ? 'مخصوم من المحفظة'
                        : req.type === 'compensation'
                        ? 'تعويض مضاف للمحفظة'
                        : 'مسترد للمحفظة'}
                    </span>
                    <strong
                      className={`text-sm font-black tabular-nums ${
                        customerOwes > 0 ? 'text-[var(--brand-rose)]' : 'text-[var(--brand-trust)]'
                      }`}
                    >
                      {customerOwes > 0
                        ? formatReturnPrice(customerOwes)
                        : formatReturnPrice(fb.customerRefundAmount)}
                    </strong>
                  </div>

                  <Button variant="soft" size="sm" onClick={() => setSelected(req)}>
                    عرض التفاصيل
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            السابق
          </Button>
          <span className="text-xs font-bold text-[var(--brand-muted)] tabular-nums">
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

      <CustomerReturnDetailDrawer
        record={selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
