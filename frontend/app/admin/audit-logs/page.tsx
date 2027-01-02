'use client';

import React, { useState } from 'react';
import { BrandLoader } from '@/components/ui/BrandLoader';
import { useAdminAuditLogsQuery } from '@/features/admin/queries/useAdminQueries';
import type { AdminAuditLogItem } from '@/features/admin/types/admin.types';
import { CopyableId } from '@/features/admin/components/CopyableId';
import { AdminPaginationBar } from '@/features/admin/components/AdminPaginationBar';

const ACTION_LABELS: Record<string, string> = {
  // المدفوعات والمحفظة
  deposit_approved: 'اعتماد إيداع',
  deposit_rejected: 'رفض إيداع',
  withdrawal_approved: 'اعتماد سحب رصيد',
  withdrawal_rejected: 'رفض سحب رصيد',
  store_payout_created: 'صرف مستحقات متجر',
  driver_payout_created: 'صرف مستحقات مندوب',
  payment_account_created: 'إضافة حساب دفع',
  payment_account_updated: 'تعديل حساب دفع',
  payment_account_toggled: 'تغيير حالة حساب دفع',
  // الطلبات والتوصيل
  order_group_cancelled: 'إلغاء مجموعة طلبات',
  restaurant_order_accepted: 'قبول طلب مطعم (إدارة)',
  restaurant_order_ready: 'تحديد جاهزية طلب مطعم (إدارة)',
  delivery_task_created: 'إنشاء مهمة توصيل',
  delivery_task_assigned: 'إسناد / تغيير سائق',
  delivery_task_retried: 'إعادة محاولة مهمة توصيل',
  delivery_task_cancelled: 'إلغاء مهمة توصيل',
  // المرتجعات والاستبدال
  return_settlement_executed: 'تنفيذ تسوية ما بعد التسليم',
  return_request_closed: 'إغلاق سجل مرتجع',
  order_earning_frozen: 'تجميد أرباح طلب للمراجعة',
  order_earning_unfrozen: 'فك تجميد أرباح طلب',
  return_settings_updated: 'تحديث إعدادات الاستبدال والترجيع',
  // المتاجر والمنتجات والتصنيفات
  store_approved: 'اعتماد متجر',
  store_rejected: 'رفض متجر',
  store_frozen: 'تجميد متجر',
  store_activated: 'تفعيل متجر',
  product_approved: 'اعتماد منتج',
  product_rejected: 'رفض منتج',
  product_featured: 'تمييز منتج',
  product_unfeatured: 'إلغاء تمييز منتج',
  hero_slider_updated: 'تحديث سلايدر الرئيسية',
  restaurant_menu_item_deactivated: 'إيقاف صنف مطعم بالقائمة',
  variants_approval_updated: 'مراجعة خيارات منتج',
  category_created: 'إضافة تصنيف',
  category_updated: 'تعديل تصنيف',
  category_deleted: 'حذف تصنيف',
  category_attribute_deleted: 'حذف سمة تصنيف',
  // الحملات والإشعارات
  coupon_created: 'إنشاء كود خصم',
  coupon_updated: 'تعديل كود خصم',
  influencer_linked: 'ربط صانع محتوى',
  influencer_status_changed: 'تغيير حالة صانع محتوى',
  influencer_payout_created: 'صرف مستحقات صانع محتوى',
  SEND_PROMO_NOTIFICATION: 'إرسال إشعار تسويقي',
  // المستخدمون والمناديب
  driver_created: 'إنشاء حساب مندوب',
  user_status_changed: 'تغيير حالة مستخدم',
  driver_status_changed: 'تغيير حالة مندوب',
  // المناطق والمراكز والإعدادات
  hub_created: 'إضافة مركز توزيع',
  hub_updated: 'تعديل مركز توزيع',
  hub_status_toggled: 'تغيير حالة مركز توزيع',
  region_created: 'إضافة منطقة',
  city_created: 'إضافة مدينة',
  region_status_updated: 'تغيير حالة منطقة',
  region_center_updated: 'تحديث إحداثيات منطقة',
  city_center_updated: 'تحديث إحداثيات مدينة',
  commission_updated: 'تعديل العمولة',
  delivery_earnings_updated: 'تعديل نسب التوصيل',
};

const MODEL_LABELS: Record<string, string> = {
  Transaction: 'المدفوعات والمحفظة',
  PaymentAccount: 'حسابات الدفع',
  OrderGroup: 'مجموعات الطلبات',
  Order: 'الطلبات الفرعية',
  DeliveryTask: 'التوصيل',
  ReturnRequest: 'الاستبدال والترجيع',
  Store: 'المتاجر',
  Product: 'المنتجات',
  Category: 'التصنيفات',
  Coupon: 'أكواد الخصم',
  Notification: 'الإشعارات التسويقية',
  User: 'المستخدمون والمناديب',
  Hub: 'مراكز التوزيع',
  Region: 'المناطق والمدن',
  PlatformCommission: 'الإعدادات المالية',
  DeliveryEarningsConfig: 'إعدادات التوصيل',
  PlatformSetting: 'إعدادات المنصة والسلايدر',
};

const DOMAIN_TABS = [
  { value: '', label: 'الكل' },
  { value: 'Transaction,PaymentAccount', label: 'المدفوعات والحسابات' },
  { value: 'OrderGroup,Order,DeliveryTask,ReturnRequest', label: 'الطلبات والتوصيل والمرتجعات' },
  { value: 'Store,Product,Category', label: 'المتاجر والكتالوج' },
  { value: 'Coupon,Notification', label: 'الحملات والإشعارات' },
  { value: 'User', label: 'المستخدمون والمناديب' },
  { value: 'Hub,Region', label: 'المناطق والمراكز' },
  { value: 'PlatformCommission,DeliveryEarningsConfig,PlatformSetting', label: 'الإعدادات' },
];

function formatMetadataChips(
  metadata: AdminAuditLogItem['metadata']
): string[] {
  if (!metadata || typeof metadata !== 'object') return [];
  const chips: string[] = [];
  if (metadata.amount !== undefined && metadata.amount !== null) chips.push(`المبلغ: ${metadata.amount} ₪`);
  if (metadata.transferProvider) chips.push(`الوسيلة: ${metadata.transferProvider}`);
  if (metadata.referenceId) chips.push(`المرجع: ${metadata.referenceId}`);
  if (metadata.payoutReference) chips.push(`مرجع الصرف: ${metadata.payoutReference}`);
  if (metadata.freezeReason) chips.push(`سبب التجميد: ${metadata.freezeReason}`);
  if (metadata.rejectReason) chips.push(`سبب الرفض: ${metadata.rejectReason}`);
  if (metadata.reason) chips.push(`السبب: ${metadata.reason}`);
  if (metadata.phoneNumber) chips.push(`الهاتف: ${metadata.phoneNumber}`);
  if (metadata.status) chips.push(`الحالة: ${metadata.status}`);
  if (metadata.orderCount) chips.push(`الطلبات: ${metadata.orderCount}`);
  return chips;
}

export default function AdminAuditLogsPage() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [domainFilter, setDomainFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');

  const { data, isLoading } = useAdminAuditLogsQuery({
    page,
    limit: 30,
    action: actionFilter,
    targetModel: domainFilter,
    search: searchInput.trim(),
  });

  const logs = data?.logs || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-5 font-almarai text-right">
      <div className="bg-brand-card rounded-2xl border border-brand-border p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-black text-brand-dark m-0">سجل الرقابة الإدارية الشامل</h1>
            <p className="text-xs text-brand-muted mt-1 m-0">
              توثيق كامل لكل إجراءات الإدارة: المدفوعات والمحفظة، حسابات الدفع، الطلبات والتوصيل، المتاجر، المنتجات، المستخدمون، والمناطق.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              placeholder="بحث بالملخص أو المعرف..."
              className="h-10 px-3 rounded-xl border border-brand-border bg-brand-surface text-xs font-medium text-brand-dark w-52 focus:outline-none focus:border-brand-primary"
            />
            <select
              aria-label="تصفية حسب نوع الإجراء"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 px-3 rounded-xl border border-brand-border bg-brand-surface text-xs font-bold text-brand-dark cursor-pointer"
            >
              <option value="">كل الإجراءات</option>
              {Object.entries(ACTION_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-brand-border/60">
          {DOMAIN_TABS.map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => {
                setDomainFilter(tab.value);
                setPage(1);
              }}
              className={`h-8 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                domainFilter === tab.value
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-brand-surface text-brand-muted border-brand-border hover:text-brand-dark'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-brand-card rounded-2xl border border-brand-border overflow-hidden">
        {isLoading ? (
          <BrandLoader label="جارٍ تحميل سجل الرقابة..." />
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-xs text-brand-muted">
            لا توجد سجلات رقابية مطابقة حالياً.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead className="bg-brand-surface border-b border-brand-border text-brand-muted">
                <tr>
                  <th className="p-3.5 font-black">القسم</th>
                  <th className="p-3.5 font-black">الإجراء</th>
                  <th className="p-3.5 font-black">التفاصيل والبيانات</th>
                  <th className="p-3.5 font-black">المسؤول</th>
                  <th className="p-3.5 font-black">المعرف</th>
                  <th className="p-3.5 font-black">التوقيت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border/60">
                {logs.map((log: AdminAuditLogItem) => {
                  const metaChips = formatMetadataChips(log.metadata);
                  return (
                    <tr key={log._id} className="hover:bg-brand-surface/40 align-top transition-colors">
                      <td className="p-3.5 whitespace-nowrap">
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-brand-surface border border-brand-border text-[11px] font-bold text-brand-muted">
                          {MODEL_LABELS[log.targetModel] || log.targetModel}
                        </span>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-brand-primary-soft/60 text-[11px] font-black text-brand-primary">
                          {ACTION_LABELS[log.action] || log.action}
                        </span>
                      </td>
                      <td className="p-3.5 text-brand-dark space-y-1.5 min-w-[240px]">
                        <div className="leading-relaxed font-medium">{log.summary}</div>
                        {metaChips.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {metaChips.map((chip, idx) => (
                              <span
                                key={idx}
                                className="inline-block px-2 py-0.5 rounded-md bg-brand-bg border border-brand-border/60 text-[10px] font-bold text-stone-700 tabular-nums"
                              >
                                {chip}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 font-bold text-brand-muted whitespace-nowrap">
                        <div className="text-brand-dark">{log.actorId?.name || 'إدارة'}</div>
                        {log.actorId?.phoneNumber && (
                          <div className="text-[11px] font-mono text-brand-muted" dir="ltr">
                            {log.actorId.phoneNumber}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5">
                        <CopyableId id={log.targetId} />
                      </td>
                      <td className="p-3.5 text-brand-muted tabular-nums whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('ar-EG')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <AdminPaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          onPageChange={setPage}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
}
