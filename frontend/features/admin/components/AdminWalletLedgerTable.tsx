'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { AdminWalletTransactionItem } from '../types/admin.types';
import { AdminPaginationBar } from './AdminPaginationBar';
import {
  Search,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Receipt,
  Calendar,
  RotateCcw,
  Store,
  ShieldCheck,
  Percent,
} from 'lucide-react';

function formatRelativeAr(dateStr: string): string {
  const diffSec = Math.round((new Date(dateStr).getTime() - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' });
  if (absSec < 60) return rtf.format(diffSec, 'second');
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return rtf.format(diffHr, 'hour');
  const diffDay = Math.round(diffHr / 24);
  return rtf.format(diffDay, 'day');
}

interface AdminWalletLedgerTableProps {
  transactions: AdminWalletTransactionItem[];
  total: number;
  page: number;
  totalPages: number;
  isLoading: boolean;
  isFetching?: boolean;
  statusFilter: string;
  onStatusChange: (status: string) => void;
  typeFilter: string;
  onTypeChange: (type: string) => void;
  searchQuery: string;
  onSearchChange: (search: string) => void;
  createdFrom: string;
  onCreatedFromChange: (date: string) => void;
  createdTo: string;
  onCreatedToChange: (date: string) => void;
  onPageChange: (nextPage: number) => void;
  onClearFilters: () => void;
}

const CREDIT_TYPES = new Set([
  'deposit',
  'refund',
  'store_earning',
  'driver_earning',
  'platform_commission',
  'delivery_platform_commission',
]);

const DEBIT_TYPES = new Set([
  'withdrawal',
  'purchase',
  'store_payout',
  'driver_payout',
  'store_earning_refund',
  'return_delivery_charge',
  'store_compensation_charge',
  'store_order_refund',
  'platform_commission_refund',
  'jawwal_pay_commission',
]);

const TYPE_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  deposit: { label: 'إيداع رصيد', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  withdrawal: { label: 'سحب رصيد', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  purchase: { label: 'دفع طلب', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  refund: { label: 'استرداد للعميل', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  store_earning: { label: 'أرباح متجر', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  driver_earning: { label: 'أرباح سائق', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  platform_commission: { label: 'عمولة منصة (طلبات)', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  delivery_platform_commission: { label: 'عمولة منصة (توصيل 30%)', badgeClass: 'bg-violet-50 text-violet-700 border-violet-200' },
  influencer_reward: { label: 'مكافأة صانع محتوى', badgeClass: 'bg-indigo-50 text-indigo-700' },
  influencer_reward_reversal: { label: 'عكس مكافأة', badgeClass: 'bg-rose-50 text-rose-700' },
  influencer_payout: { label: 'دفعة صانع محتوى', badgeClass: 'bg-teal-50 text-teal-700' },
  jawwal_pay_commission: { label: 'عمولة جوال باي (1%)', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  store_payout: { label: 'تحويل لمستحقات متجر', badgeClass: 'bg-orange-50 text-orange-700 border-orange-200' },
  driver_payout: { label: 'تحويل لمستحقات سائق', badgeClass: 'bg-orange-50 text-orange-700 border-orange-200' },
  store_earning_refund: { label: 'عكس أرباح متجر', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  return_delivery_charge: { label: 'رسوم توصيل إرجاع/استبدال', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  store_compensation_charge: { label: 'خصم تعويض عميل (متجر)', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  store_debt_settlement: { label: 'سداد مديونية متجر', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  store_order_refund: { label: 'عكس طلب متجر', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  platform_commission_refund: { label: 'عكس عمولة منصة', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  store_order_amount: { label: 'قيمة طلب (مرجعي)', badgeClass: 'bg-slate-50 text-slate-500 border-slate-200' },
};

const TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'كل الأنواع' },
  { value: 'deposit', label: 'إيداع رصيد' },
  { value: 'withdrawal', label: 'سحب رصيد' },
  { value: 'purchase', label: 'دفع طلب' },
  { value: 'refund', label: 'استرداد للعميل' },
  { value: 'store_earning', label: 'أرباح متجر' },
  { value: 'driver_earning', label: 'أرباح سائق' },
  { value: 'platform_commission', label: 'عمولة منصة (طلبات)' },
  { value: 'delivery_platform_commission', label: 'عمولة منصة (توصيل 30%)' },
  { value: 'jawwal_pay_commission', label: 'عمولة جوال باي (1%)' },
  { value: 'store_payout', label: 'تحويل لمستحقات متجر' },
  { value: 'driver_payout', label: 'تحويل لمستحقات سائق' },
  { value: 'store_earning_refund', label: 'عكس أرباح متجر' },
  { value: 'return_delivery_charge', label: 'رسوم توصيل إرجاع/استبدال' },
  { value: 'store_compensation_charge', label: 'خصم تعويض عميل (متجر)' },
  { value: 'store_debt_settlement', label: 'سداد مديونية متجر' },
  { value: 'platform_commission_refund', label: 'عكس عمولة منصة' },
];

const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'كل الحالات' },
  { value: 'pending', label: 'قيد المراجعة' },
  { value: 'approved', label: 'معتمد' },
  { value: 'completed', label: 'مكتمل' },
  { value: 'rejected', label: 'مرفوض' },
];

export const AdminWalletLedgerTable: React.FC<AdminWalletLedgerTableProps> = ({
  transactions,
  total,
  page,
  totalPages,
  isLoading,
  isFetching = false,
  statusFilter,
  onStatusChange,
  typeFilter,
  onTypeChange,
  searchQuery,
  onSearchChange,
  createdFrom,
  onCreatedFromChange,
  createdTo,
  onCreatedToChange,
  onPageChange,
  onClearFilters,
}) => {
  const [selectedProofUrl, setSelectedProofUrl] = useState<string | null>(null);

  const hasActiveFilters =
    statusFilter !== 'all' ||
    typeFilter !== 'all' ||
    searchQuery.trim().length > 0 ||
    createdFrom.length > 0 ||
    createdTo.length > 0;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-brand-trust/10 text-brand-trust border border-brand-trust/20">
            <CheckCircle2 className="w-3 h-3" />
            معتمد
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" />
            مكتمل
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-brand-solar/15 text-amber-800 border border-brand-solar/30">
            <Clock className="w-3 h-3" />
            قيد المراجعة
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-brand-danger/10 text-brand-danger border border-brand-danger/20">
            <XCircle className="w-3 h-3" />
            مرفوض
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
            {status}
          </span>
        );
    }
  };

  const getDirectionInfo = (type: string) => {
    if (CREDIT_TYPES.has(type)) {
      return {
        sign: '+',
        amountClass: 'text-brand-trust',
        iconBg: 'bg-brand-trust/10 text-brand-trust',
        Icon: ArrowDownLeft,
      };
    }
    if (DEBIT_TYPES.has(type)) {
      return {
        sign: '-',
        amountClass: 'text-slate-900',
        iconBg: 'bg-amber-500/10 text-amber-700',
        Icon: ArrowUpRight,
      };
    }
    return {
      sign: '',
      amountClass: 'text-slate-600',
      iconBg: 'bg-slate-100 text-slate-500',
      Icon: ArrowRightLeft,
    };
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
      {/* Filter Bar */}
      <div className="p-4 border-b border-slate-100 space-y-3 bg-slate-50/60">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ابحث بالاسم، الهاتف، المتجر، رقم المرجع أو المعاملة..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pr-9 pl-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-ocean/20 focus:border-brand-ocean"
            />
          </div>

          {/* Type + Date Range + Reset */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => onTypeChange(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-ocean/20"
            >
              {TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-[11px] font-bold text-slate-500">من</span>
              <input
                type="date"
                value={createdFrom}
                onChange={(e) => onCreatedFromChange(e.target.value)}
                className="text-xs font-mono text-slate-700 bg-transparent focus:outline-none"
              />
              <span className="text-[11px] font-bold text-slate-400">إلى</span>
              <input
                type="date"
                value={createdTo}
                onChange={(e) => onCreatedToChange(e.target.value)}
                className="text-xs font-mono text-slate-700 bg-transparent focus:outline-none"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                مسح الفلاتر
              </button>
            )}
          </div>
        </div>

        {/* Status Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-lg border border-slate-200">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onStatusChange(opt.value)}
                className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                  statusFilter === opt.value
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="text-xs font-bold text-slate-500">
            {isFetching && !isLoading ? (
              <span className="text-brand-ocean">جاري تحديث النتائج...</span>
            ) : (
              <span>إجمالي المطابق: {total.toLocaleString()} حركة</span>
            )}
          </div>
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-3 px-4">نوع المعاملة</th>
              <th className="py-3 px-4">الحساب / المتجر</th>
              <th className="py-3 px-4">المبلغ</th>
              <th className="py-3 px-4">المرجع والتفاصيل</th>
              <th className="py-3 px-4">الحالة والاعتماد</th>
              <th className="py-3 px-4">التاريخ</th>
              <th className="py-3 px-4 text-left">إيصال</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {isLoading ? (
              [...Array(6)].map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td colSpan={7} className="p-4">
                    <div className="h-6 bg-slate-100 rounded w-full"></div>
                  </td>
                </tr>
              ))
            ) : transactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-500">
                  <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-bold text-slate-700">لا توجد معاملات مطابقة للبحث</p>
                  <p className="text-xs text-slate-400 mt-1">
                    جرّب تعديل الفلاتر أو مسح نطاق التاريخ
                  </p>
                </td>
              </tr>
            ) : (
              transactions.map((tx) => {
                const direction = getDirectionInfo(tx.type);
                const TypeIcon = direction.Icon;
                const typeMeta = TYPE_META[tx.type] ?? {
                  label: tx.type,
                  badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                };

                return (
                  <tr key={tx._id} className="hover:bg-slate-50/70 transition-colors align-top">
                    {/* Type */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-start gap-2.5">
                        <div className={`p-1.5 rounded-lg shrink-0 ${direction.iconBg}`}>
                          <TypeIcon className="w-4 h-4" />
                        </div>
                        <div className="space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-bold ${typeMeta.badgeClass}`}
                          >
                            {typeMeta.label}
                          </span>
                          <p className="text-[11px] font-mono text-slate-400 m-0">
                            #{tx._id.slice(-8)}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Account & Store */}
                    <td className="py-3.5 px-4 min-w-[170px]">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-bold text-slate-900 m-0">
                            {tx.userId?.name || (tx.storeId?.name ? `متجر: ${tx.storeId.name}` : 'النظام / غير محدد')}
                          </p>
                          {tx.userId?.role && (
                            <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 uppercase">
                              {tx.userId.role}
                            </span>
                          )}
                        </div>
                        {tx.userId?.phoneNumber && (
                          <p className="text-xs font-mono text-slate-500 m-0" dir="ltr">
                            {tx.userId.phoneNumber}
                          </p>
                        )}
                        {tx.storeId?.name && tx.userId?.name && (
                          <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md m-0">
                            <Store className="w-3 h-3 shrink-0" />
                            <span>{tx.storeId.name}</span>
                          </p>
                        )}
                      </div>
                    </td>

                    {/* Amount */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`font-mono font-black text-base block ${direction.amountClass}`}>
                        {direction.sign}
                        {tx.amount.toFixed(2)} ₪
                      </span>
                      {typeof tx.commissionPercentage === 'number' && tx.commissionPercentage > 0 && (
                        <p className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-500 mt-1 m-0">
                          <Percent className="w-3 h-3" />
                          نسبة {tx.commissionPercentage}%
                        </p>
                      )}
                    </td>

                    {/* Reference & Transfer Details */}
                    <td className="py-3.5 px-4 min-w-[200px] max-w-[260px]">
                      <div className="space-y-1">
                        {tx.referenceId ? (
                          <span className="font-mono text-xs bg-slate-100 px-2 py-0.5 rounded text-slate-700 inline-block break-all">
                            {tx.referenceId}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">بدون مرجع</span>
                        )}
                        {tx.transferProvider && (
                          <p className="text-[11px] font-bold text-brand-ocean m-0">
                            مزود الحوالة: {tx.transferProvider}
                          </p>
                        )}
                        {tx.payoutDetails?.accountName && (
                          <p className="text-[11px] text-slate-600 truncate m-0">
                            {tx.payoutDetails.accountName}
                            {tx.payoutDetails.accountNumber ? ` (${tx.payoutDetails.accountNumber})` : ''}
                          </p>
                        )}
                        {(tx.payoutDetails?.notes || tx.rejectReason) && (
                          <p className="text-[11px] text-slate-500 line-clamp-2 m-0">
                            {tx.rejectReason ? `سبب الرفض: ${tx.rejectReason}` : tx.payoutDetails?.notes}
                          </p>
                        )}
                      </div>
                    </td>

                    {/* Status & Verified By */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="space-y-1">
                        {getStatusBadge(tx.status)}
                        {tx.verifiedBy?.name && (
                          <p className="flex items-center gap-1 text-[11px] text-slate-500 m-0">
                            <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span>بواسطة: {tx.verifiedBy.name}</span>
                          </p>
                        )}
                      </div>
                    </td>

                    {/* Date */}
                    <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                      <p className="font-semibold text-slate-700 m-0">
                        {new Date(tx.createdAt).toLocaleDateString('ar-EG', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </p>
                      <span className="text-[11px] text-slate-400">
                        {formatRelativeAr(tx.createdAt)}
                      </span>
                    </td>

                    {/* Proof Image */}
                    <td className="py-3.5 px-4 text-left whitespace-nowrap">
                      {tx.proofImage ? (
                        <button
                          type="button"
                          onClick={() => setSelectedProofUrl(tx.proofImage || null)}
                          className="text-xs font-bold text-brand-ocean hover:underline bg-brand-ocean/10 px-2.5 py-1 rounded-md transition-colors"
                        >
                          عرض الإيصال
                        </button>
                      ) : (
                        <span className="text-xs text-slate-300">-</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      <AdminPaginationBar
        page={page}
        totalPages={totalPages}
        total={total}
        onPageChange={onPageChange}
        isLoading={isLoading || isFetching}
      />

      {/* Proof Modal */}
      {selectedProofUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedProofUrl(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-4 relative shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-3 mb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">صورة إيصال التحويل</h3>
              <button
                type="button"
                onClick={() => setSelectedProofUrl(null)}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            <div className="relative w-full h-[65vh] rounded-xl overflow-hidden bg-slate-50">
              <Image
                src={selectedProofUrl}
                alt="إيصال التحويل"
                fill
                unoptimized
                className="object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
