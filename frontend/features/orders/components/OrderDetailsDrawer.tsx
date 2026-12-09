'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Drawer } from '@/components/ui/drawer';
import { IconCheck, IconChevronLeft, IconCopy, IconPhone } from '@/components/ui/icons';
import type { OrderDetail } from '../types/order.types';

interface OrderDetailsDrawerProps {
  order: OrderDetail | null;
  onClose: () => void;
}

const formatPrice = (val: number) => {
  return Number.isInteger(val) ? `${val} ₪` : `${val.toFixed(2)} ₪`;
};

export const OrderDetailsDrawer: React.FC<OrderDetailsDrawerProps> = ({ order, onClose }) => {
  const [copiedId, setCopiedId] = useState(false);

  if (!order) return null;

  const isActive = order.status === 'pending';
  const shortOrderCode = order.id.length > 8 ? order.id.slice(-8).toUpperCase() : order.id;

  const handleCopyOrderCode = async () => {
    try {
      await navigator.clipboard.writeText(shortOrderCode);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <Drawer
      isOpen={Boolean(order)}
      onClose={onClose}
      size="sm"
      title={`تفاصيل الطلب #${shortOrderCode}`}
      description={`${order.date} • ${order.itemsCount} منتجات`}
      bodyClassName="space-y-4 select-text"
      footer={
        isActive ? (
          <Link
            href={`/tracking?orderId=${order.orderGroupId || order.id}`}
            className="w-full min-h-[44px] rounded-[var(--radius-btn)] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs sm:text-sm font-black shadow-[var(--shadow-cta)] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-1.5 no-underline"
          >
            <span>تتبع مسار الشحنة</span>
            <IconChevronLeft size={16} />
          </Link>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-[var(--radius-btn)] bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[var(--brand-dark)] text-xs sm:text-sm font-bold hover:bg-[var(--brand-surface-alt)] active:scale-[0.98] transition-all cursor-pointer"
          >
            إغلاق
          </button>
        )
      }
    >
      {/* Quick Order Reference Copy Strip */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--brand-bg)] border border-[var(--brand-border-subtle)]">
        <span className="text-[11px] font-bold text-[var(--brand-muted)]">المرجع:</span>
        <div className="flex items-center gap-2">
          <bdi dir="ltr" className="text-xs font-black text-[var(--brand-primary)] tabular-nums">
            #{shortOrderCode}
          </bdi>
          <button
            type="button"
            onClick={handleCopyOrderCode}
            aria-label="نسخ رقم الطلب"
            className="min-w-[36px] min-h-[36px] px-2 rounded-[var(--radius-chip)] border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-muted)] hover:text-[var(--brand-dark)] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            {copiedId ? (
              <>
                <IconCheck size={13} className="text-[var(--brand-trust)]" />
                <span className="text-[var(--brand-trust)]">تم النسخ</span>
              </>
            ) : (
              <>
                <IconCopy size={13} />
                <span>نسخ</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Active Courier Strip */}
      {isActive ? (
        <div className="p-3 rounded-[var(--radius-md)] bg-[var(--brand-surface-alt)]/60 border border-[var(--brand-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--brand-trust)]/60 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[var(--brand-trust)]" />
            </span>
            <span className="text-xs font-bold text-[var(--brand-dark)] truncate">
              {order.courier ? `مع الكابتن ${order.courier.name} باتجاه عنوانك` : order.statusText}
            </span>
          </div>

          {order.courier && (
            <a
              href={`tel:${order.courier.phone}`}
              className="min-h-[36px] px-3 rounded-[var(--radius-btn)] bg-[var(--brand-trust)] text-white text-xs font-bold inline-flex items-center gap-1.5 active:scale-95 no-underline shrink-0 shadow-[var(--shadow-subtle)]"
            >
              <IconPhone size={13} />
              <span>اتصال</span>
            </a>
          )}
        </div>
      ) : (
        <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--brand-trust-soft)] border border-[var(--brand-trust-border)] flex items-center gap-2 text-xs font-bold text-[var(--brand-trust)]">
          <IconCheck size={15} />
          <span>تم التسليم والمعاينة بنجاح</span>
        </div>
      )}

      {/* Itemized Products */}
      <div className="space-y-1.5">
        <span className="text-xs font-black text-[var(--brand-dark)] block">
          المنتجات ({order.items.length})
        </span>

        <div className="divide-y divide-[var(--brand-border-subtle)] border-y border-[var(--brand-border-subtle)]">
          {order.items.map((item) => (
            <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={item.image || '/placeholder_product.svg'}
                  alt={item.title}
                  className="w-11 h-11 rounded-[var(--radius-sm)] object-contain border border-[var(--brand-border)] bg-[var(--brand-card-inset)] p-0.5 shrink-0"
                />
                <div className="min-w-0 space-y-0.5">
                  <h4 className="text-xs font-bold text-[var(--brand-dark)] truncate m-0">
                    {item.title}
                  </h4>
                  <div className="flex items-center gap-1.5 text-[10px] text-[var(--brand-muted)]">
                    <span>{item.storeName}</span>
                    {item.variant && (
                      <>
                        <span>•</span>
                        <span className="text-[var(--brand-dark)]">{item.variant}</span>
                      </>
                    )}
                  </div>
                  <span className="text-[10px] text-[var(--brand-muted)] block tabular-nums">
                    {item.quantity > 1 ? `${item.quantity} × ${formatPrice(item.price)}` : 'الكمية: 1'}
                  </span>
                </div>
              </div>

              <span className="text-xs sm:text-sm font-black tabular-nums text-[var(--brand-dark)] shrink-0">
                {formatPrice(item.price * item.quantity)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Delivery Address */}
      <div className="space-y-1 text-xs">
        <span className="text-xs font-black text-[var(--brand-dark)] block">
          عنوان الاستلام
        </span>
        <p className="text-[var(--brand-dark)] m-0">
          {(order.destination.detailedAddress || '').includes(order.destination.town)
            ? order.destination.detailedAddress
            : `${order.destination.town}${order.destination.detailedAddress ? `، ${order.destination.detailedAddress}` : ''}`}
          {order.destination.landmark && (
            <span className="text-[var(--brand-muted)]"> ({order.destination.landmark})</span>
          )}
        </p>
        <p className="text-[11px] text-[var(--brand-muted)] m-0 tabular-nums">
          {order.destination.recipientName} • <bdi dir="ltr">{order.destination.phone}</bdi>
        </p>
      </div>

      {/* Financial Summary */}
      <div className="pt-2.5 border-t border-[var(--brand-border-subtle)] space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-[var(--brand-muted)]">
          <span>المنتجات:</span>
          <span className="tabular-nums font-bold text-[var(--brand-dark)]">{formatPrice(order.subtotal)}</span>
        </div>

        <div className="flex items-center justify-between text-[var(--brand-muted)]">
          <span>التوصيل:</span>
          <span className="tabular-nums font-bold text-[var(--brand-trust)]">{formatPrice(order.deliveryFee)}</span>
        </div>

        <div className="flex items-center justify-between text-[var(--brand-muted)]">
          <span>الدفع:</span>
          <span className="text-[var(--brand-dark)] font-medium">{order.paymentMethod}</span>
        </div>

        <div className="pt-2 border-t border-[var(--brand-border-subtle)] flex items-center justify-between">
          <span className="text-sm font-black text-[var(--brand-dark)]">الإجمالي:</span>
          <span className="text-base sm:text-lg font-black tabular-nums text-[var(--brand-primary)]">
            {formatPrice(order.total)}
          </span>
        </div>
      </div>
    </Drawer>
  );
};
