'use client';

import React, { useState } from 'react';
import { ArrowLeftRight, ImageIcon, Package } from 'lucide-react';
import { Drawer } from '@/components/ui/drawer';
import { productImageUrl } from '@/shared/lib/productImages';
import type { ReturnRequestRecord } from '../types/return.types';
import { formatReturnPrice, formatVariantText } from '../utils/returnCalculations';

export function ReturnItemsSummary({ record }: { record: ReturnRequestRecord }) {
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      {/* Returned / Covered Items */}
      {record.type !== 'compensation' && record.items.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black text-[var(--brand-dark)] m-0 flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>
                {record.type === 'exchange'
                  ? `الأصناف المستبدلة من الطلب (${record.items.length})`
                  : `الأصناف المرتجعة (${record.items.length})`}
              </span>
            </h4>
            {typeof record.restoreStock === 'boolean' && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  record.restoreStock
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                {record.restoreStock ? 'أُعيدت للمخزون (سليمة)' : 'تالفة (لم تُعد للمخزون)'}
              </span>
            )}
          </div>

        <div className="divide-y divide-[var(--brand-border-subtle)] rounded-2xl border border-[var(--brand-border)] bg-white overflow-hidden">
          {record.items.map((item, idx) => {
            const variantLabel = formatVariantText(item.variantDetails);
            return (
              <div key={`${item.orderItemId}-${idx}`} className="p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={productImageUrl(item.image || '/placeholder_product.svg', 'thumbnail')}
                    alt={item.productTitle}
                    className="w-11 h-11 rounded-xl object-contain border border-[var(--brand-border)] bg-[var(--brand-bg)] p-0.5 shrink-0"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-extrabold text-[var(--brand-dark)] truncate">
                      {item.productTitle}
                    </div>
                    {variantLabel && (
                      <div className="text-[11px] text-[var(--brand-muted)] truncate">
                        {variantLabel}
                      </div>
                    )}
                    <div className="text-[11px] text-[var(--brand-muted)] tabular-nums">
                      الكمية: <strong className="text-[var(--brand-dark)]">{item.quantity}</strong> ×{' '}
                      {formatReturnPrice(item.unitPrice)}
                    </div>
                  </div>
                </div>

                <div className="text-left shrink-0 space-y-0.5">
                  <div className="text-xs font-black text-[var(--brand-dark)] tabular-nums">
                    {formatReturnPrice(item.netPaidAmount)}
                  </div>
                  {item.grossAmount !== item.netPaidAmount && (
                    <div className="text-[10px] text-[var(--brand-muted)] tabular-nums">
                      الأصل: {formatReturnPrice(item.grossAmount)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        </section>
      )}

      {/* Exchange Replacement Items */}
      {record.type === 'exchange' && (
        <section className="space-y-2">
          <h4 className="text-xs font-black text-[var(--brand-dark)] m-0 flex items-center gap-1.5">
            <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>الأصناف البديلة المطلوبة ({record.exchangeItems?.length || 0})</span>
          </h4>

          {(!record.exchangeItems || record.exchangeItems.length === 0) ? (
            <div className="rounded-xl border border-dashed border-[var(--brand-border)] p-3 text-xs text-[var(--brand-muted)]">
              لم تُرفق أصناف بديلة.
            </div>
          ) : (
            <div className="divide-y divide-[var(--brand-primary-border)]/50 rounded-2xl border border-[var(--brand-primary-border)] bg-[var(--brand-primary-soft)]/35 overflow-hidden">
              {record.exchangeItems.map((ex, idx) => {
                const variantLabel = formatVariantText(ex.variantDetails);
                return (
                  <div key={`${ex.variantId}-${idx}`} className="p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-extrabold text-[var(--brand-dark)] truncate">
                        {ex.productTitle}
                      </div>
                      {variantLabel && (
                        <div className="text-[11px] text-[var(--brand-primary-hover)] font-bold truncate">
                          {variantLabel}
                        </div>
                      )}
                      <div className="text-[11px] text-[var(--brand-muted)] tabular-nums">
                        الكمية: <strong className="text-[var(--brand-dark)]">{ex.quantity}</strong> ×{' '}
                        {formatReturnPrice(ex.unitPrice)}
                      </div>
                    </div>
                    <strong className="text-xs font-black text-[var(--brand-primary-hover)] tabular-nums shrink-0">
                      {formatReturnPrice(ex.subtotal)}
                    </strong>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Proof Images */}
      {record.images && record.images.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-xs font-black text-[var(--brand-dark)] m-0 flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>الصور المرفقة من الزبون ({record.images.length})</span>
          </h4>
          <div className="flex flex-wrap gap-2">
            {record.images.map((img, i) => (
              <button
                key={`${img.url}-${i}`}
                type="button"
                onClick={() => setPreviewImageUrl(img.url)}
                className="group relative w-16 h-16 rounded-xl overflow-hidden border border-[var(--brand-border)] bg-[var(--brand-bg)] cursor-pointer p-0 hover:border-[var(--brand-primary)] transition-colors"
                aria-label={`عرض صورة الإثبات ${i + 1}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={`صورة إثبات ${i + 1}`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              </button>
            ))}
          </div>
        </section>
      )}

      <Drawer
        isOpen={Boolean(previewImageUrl)}
        onClose={() => setPreviewImageUrl(null)}
        title="معاينة صورة الإثبات"
        size="lg"
      >
        {previewImageUrl && (
          <div className="flex items-center justify-center bg-[var(--brand-bg)] rounded-2xl p-2 border border-[var(--brand-border)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImageUrl}
              alt="صورة إثبات مكبرة"
              className="max-h-[68vh] w-auto max-w-full rounded-xl object-contain"
            />
          </div>
        )}
      </Drawer>
    </div>
  );
}
