'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Store } from 'lucide-react';
import type { AdminStoreItem } from '../types/admin.types';
import { AdminStoreDetailsModal } from './AdminStoreDetailsModal';

interface AdminRecentApplicationsProps {
  pendingStores: AdminStoreItem[];
  onApprove: (storeId: string) => void;
  onReject: (storeId: string) => void;
  isApproving?: boolean;
  isRejecting?: boolean;
}

export const AdminRecentApplications: React.FC<AdminRecentApplicationsProps> = ({
  pendingStores,
  onApprove,
  onReject,
  isApproving = false,
  isRejecting = false,
}) => {
  const isBusy = isApproving || isRejecting;
  const [selectedStore, setSelectedStore] = useState<AdminStoreItem | null>(null);

  if (pendingStores.length === 0) {
    return null;
  }

  return (
    <section
      id="pending-stores"
      className="bg-brand-card rounded-2xl border border-brand-border/75 shadow-[0_1px_3px_rgba(23,23,42,0.03)] overflow-hidden font-almarai text-right"
    >
      {/* Header */}
      <div className="px-5 sm:px-6 py-4 border-b border-brand-border/60 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-primary-soft text-brand-primary flex items-center justify-center shrink-0">
            <Store className="w-4 h-4" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[15px] font-bold text-brand-dark m-0">
              طلبات انضمام المتاجر الجديدة
            </h3>
            <p className="text-xs text-brand-muted m-0 mt-0.5">
              {pendingStores.length} طلب بانتظار المراجعة والاعتماد
            </p>
          </div>
        </div>

        <Link
          href="/admin/stores"
          className="text-xs font-bold text-brand-primary hover:underline no-underline shrink-0"
        >
          إدارة المتاجر &larr;
        </Link>
      </div>

      {/* Pending Items List */}
      <div className="divide-y divide-brand-border/50">
        {pendingStores.map((store) => {
          const city = store.cityName || store.regionName || store.address?.city || 'غير محدد';
          const ownerPhone = store.ownerId?.phoneNumber || 'غير محدد';
          const ownerName = store.ownerId?.name || 'تاجر جديد';
          const isRestaurant = store.storeType === 'restaurant';

          return (
            <div
              key={store._id}
              className="px-5 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-brand-bg/50 transition-colors"
            >
              {/* Store Profile Info */}
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-11 h-11 rounded-xl bg-brand-bg border border-brand-border/80 overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold text-brand-dark">
                  {store.logo ? (
                    <img
                      src={store.logo}
                      alt={store.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    store.name.charAt(0)
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-brand-dark truncate">
                      {store.name}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-brand-primary-soft text-brand-primary">
                      {city}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-brand-bg border border-brand-border/70 text-brand-muted">
                      {isRestaurant ? 'مطعم' : 'متجر'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-brand-muted flex-wrap">
                    <span>المالك: {ownerName}</span>
                    <span className="text-brand-border">&bull;</span>
                    {store.ownerId?.phoneNumber ? (
                      <a
                        href={`tel:${store.ownerId.phoneNumber}`}
                        dir="ltr"
                        className="text-sm font-extrabold font-mono tracking-wide text-brand-dark hover:text-brand-primary no-underline"
                      >
                        {ownerPhone}
                      </a>
                    ) : (
                      <span dir="ltr" className="text-sm font-bold font-mono text-brand-muted">
                        {ownerPhone}
                      </span>
                    )}
                    {store.createdAt && (
                      <>
                        <span className="text-brand-border">&bull;</span>
                        <span>{new Date(store.createdAt).toLocaleDateString('ar-EG')}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions: In-Place Modal Inspection */}
              <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedStore(store)}
                  className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold hover:bg-brand-primary-hover transition-colors cursor-pointer"
                >
                  مراجعة الطلب
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Store Inspection Modal */}
      <AdminStoreDetailsModal
        store={selectedStore}
        isOpen={Boolean(selectedStore)}
        onClose={() => setSelectedStore(null)}
        onApprove={(id) => {
          setSelectedStore(null);
          onApprove(id);
        }}
        onReject={(id) => {
          setSelectedStore(null);
          onReject(id);
        }}
        isBusy={isBusy}
      />
    </section>
  );
};
