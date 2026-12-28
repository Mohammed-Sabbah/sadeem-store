export function mapDeliveryErrorMessage(statusCode?: number, rawMessage?: string): string {
  const msg = (rawMessage || '').toLowerCase();

  if (statusCode === 409 && msg.includes('موعد')) return msg;
  if (statusCode === 403) {
    return 'ليس لديك صلاحية تنفيذ هذا الإجراء.';
  }
  if (statusCode === 404) {
    return 'المهمة أو الطلب غير موجود (ربما تم تحديثه أو إلغاؤه).';
  }
  if (msg.includes('wait_all')) {
    return 'لا يمكن إسناد التوصيل النهائي قبل وصول كل طلبات المجموعة إلى الهب.';
  }
  if (msg.includes('already') && msg.includes('active')) {
    return 'أحد الطلبات المختارة موجود بالفعل ضمن مهمة توصيل نشطة.';
  }
  if (msg.includes('compatible') || msg.includes('same delivery') || msg.includes('origin') || msg.includes('destination')) {
    return 'الطلبات المختارة غير متوافقة في نوع المهمة أو الوجهة.';
  }
  if (statusCode === 400 || statusCode === 409) {
    return 'تغيّرت حالة المهمة أو الطلب أثناء العمل، تم تحديث البيانات.';
  }
  if (statusCode && statusCode >= 500) {
    return 'حدث خطأ في الخادم، يرجى إعادة المحاولة.';
  }
  return rawMessage || 'تعذر تنفيذ العملية، يرجى المحاولة مجدداً.';
}

export function getTaskTypeBadge(type: string): { label: string; cls: string } {
  switch (type) {
    case 'COLLECTING':
      return { label: 'تجميع', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'HUB_TRANSFER':
      return { label: 'تحويل هب', cls: 'bg-purple-50 text-purple-800 border-purple-200' };
    case 'FINAL_DELIVERY':
      return { label: 'نهائي', cls: 'bg-blue-50 text-blue-800 border-blue-200' };
    case 'LOCAL_DELIVERY':
      return { label: 'محلي', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'RESTAURANT_DIRECT':
      return { label: 'مطعم', cls: 'bg-orange-50 text-orange-800 border-orange-200' };
    default:
      return { label: type, cls: 'bg-stone-100 text-stone-700 border-stone-200' };
  }
}

export function formatRelativeMinutes(iso?: string | null): { text: string; minutes: number } {
  if (!iso) return { text: 'الآن', minutes: 0 };
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return { text: 'منذ لحظات', minutes: 0 };
  if (minutes < 60) return { text: `منذ ${minutes} د`, minutes };
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return { text: rem > 0 ? `منذ ${hours} س ${rem} د` : `منذ ${hours} س`, minutes };
}
