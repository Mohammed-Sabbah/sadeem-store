import type {
  DeliveryLegType,
  DeliveryLocationKind,
  DeliveryTaskItem,
  DeliveryTaskItemOutcome,
  DeliveryTaskStatus,
  DriverDeliveryTask,
  TaskAddress,
  TaskLocation,
} from '../types/driver.types';

const REGION_LABELS: Record<string, string> = {
  north: 'شمال غزة',
  gaza: 'غزة',
  central: 'الوسطى',
  khan_younis: 'خانيونس',
  rafah: 'رفح',
};

const CITY_LABELS: Record<string, string> = {
  gaza_city: 'مدينة غزة',
  deir_al_balah: 'دير البلح',
  nuseirat: 'النصيرات',
  bureij: 'البريج',
  maghazi: 'المغازي',
  zawaida: 'الزوايدة',
  khan_younis_city: 'مدينة خانيونس',
  bani_suheila: 'بني سهيلا',
  abasan: 'عبسان',
  rafah_city: 'مدينة رفح',
  jabalia: 'جباليا',
  beit_lahia: 'بيت لاهيا',
  beit_hanoun: 'بيت حانون',
};

export function formatMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return Number.isInteger(safe) ? `${safe} ₪` : `${safe.toFixed(2)} ₪`;
}

export function formatShortId(id: string): string {
  if (!id) return '—';
  return id.length > 8 ? `#${id.slice(-6).toUpperCase()}` : `#${id}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-PS', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getRegionLabel(regionId?: string | null): string {
  if (!regionId) return 'غير محدد';
  return REGION_LABELS[regionId] || regionId;
}

export function getCityLabel(cityId?: string | null): string {
  if (!cityId) return '';
  return CITY_LABELS[cityId] || cityId;
}

export function formatTaskAddress(address?: TaskAddress | null): string {
  if (!address) return '';
  const parts = [
    getRegionLabel(address.region),
    getCityLabel(address.city),
    address.detailedAddress?.trim(),
  ].filter(Boolean);
  return parts.join(' — ');
}

export function getLocationKindLabel(kind: DeliveryLocationKind): string {
  switch (kind) {
    case 'STORE':
      return 'متجر';
    case 'HUB':
      return 'مركز تجميع (Hub)';
    case 'CUSTOMER':
      return 'عنوان الزبون';
  }
}

export function formatTaskLocation(
  location?: TaskLocation | null,
  details?: {
    storeName?: string | null;
    storeAddress?: string | null;
    hubName?: string | null;
    hubAddress?: string | null;
  } | null
): string {
  if (!location) return 'غير محدد';
  const regionLabel = getRegionLabel(location.regionId);
  if (location.kind === 'STORE') {
    if (details?.storeName) {
      return details.storeAddress
        ? `${details.storeName} — ${details.storeAddress}`
        : `${details.storeName} (${regionLabel})`;
    }
    return `متجر • ${regionLabel}`;
  }
  if (location.kind === 'HUB') {
    if (details?.hubName) {
      return `${details.hubName} (${regionLabel})`;
    }
    return `مركز تجميع • ${regionLabel}`;
  }
  if (location.kind === 'CUSTOMER' && location.address) {
    return formatTaskAddress(location.address);
  }
  return `${getLocationKindLabel(location.kind)} • ${regionLabel}`;
}

export function getTaskTypeMeta(type: DeliveryLegType): {
  label: string;
  shortLabel: string;
  badgeClass: string;
} {
  switch (type) {
    case 'LOCAL_DELIVERY':
      return {
        label: 'توصيل محلي مباشر',
        shortLabel: 'محلي',
        badgeClass: 'bg-brand-primary-soft text-brand-primary border-brand-primary-border',
      };
    case 'COLLECTING':
      return {
        label: 'تجميع إلى المركز',
        shortLabel: 'تجميع',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'HUB_TRANSFER':
      return {
        label: 'نقل بين المراكز',
        shortLabel: 'نقل مراكز',
        badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
      };
    case 'FINAL_DELIVERY':
      return {
        label: 'توصيل نهائي للزبون',
        shortLabel: 'نهائي',
        badgeClass: 'bg-brand-trust-soft text-brand-trust border-brand-trust-border',
      };
    case 'RESTAURANT_DIRECT':
      return {
        label: 'توصيل مطعم مباشر',
        shortLabel: 'مطعم مباشر',
        badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
      };
  }
}

export function getTaskStatusMeta(status: DeliveryTaskStatus): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  switch (status) {
    case 'assigned':
      return {
        label: 'مسندة إليك',
        badgeClass: 'bg-brand-primary-soft text-brand-primary border-brand-primary-border',
        dotClass: 'bg-brand-primary',
      };
    case 'inprogress':
      return {
        label: 'قيد التنفيذ',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        dotClass: 'bg-amber-500',
      };
    case 'completed':
      return {
        label: 'مكتملة',
        badgeClass: 'bg-brand-trust-soft text-brand-trust border-brand-trust-border',
        dotClass: 'bg-brand-trust',
      };
    case 'failed':
      return {
        label: 'فاشلة',
        badgeClass: 'bg-brand-rose-soft text-brand-rose border-brand-rose-border',
        dotClass: 'bg-brand-rose',
      };
    case 'cancelled':
      return {
        label: 'ملغاة',
        badgeClass: 'bg-stone-100 text-stone-600 border-stone-200',
        dotClass: 'bg-stone-400',
      };
    case 'pending':
    default:
      return {
        label: 'بانتظار الإسناد',
        badgeClass: 'bg-stone-100 text-stone-700 border-stone-200',
        dotClass: 'bg-stone-400',
      };
  }
}

export function getItemOutcomeMeta(outcome: DeliveryTaskItemOutcome): {
  label: string;
  badgeClass: string;
} {
  switch (outcome) {
    case 'succeeded':
      return {
        label: 'تم بنجاح',
        badgeClass: 'bg-brand-trust-soft text-brand-trust border-brand-trust-border',
      };
    case 'failed':
      return {
        label: 'تعذر التنفيذ',
        badgeClass: 'bg-brand-rose-soft text-brand-rose border-brand-rose-border',
      };
    case 'cancelled':
      return {
        label: 'ملغى',
        badgeClass: 'bg-stone-100 text-stone-600 border-stone-200',
      };
    case 'pending':
    default:
      return {
        label: 'قيد الانتظار',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      };
  }
}

export function canStartTask(task: DriverDeliveryTask): boolean {
  return task.status === 'assigned';
}

export function isTaskInProgress(task: DriverDeliveryTask): boolean {
  return task.status === 'inprogress';
}

export function requiresPickupConfirm(task: DriverDeliveryTask): boolean {
  return task.type === 'LOCAL_DELIVERY';
}

export function hasPendingPickupConfirm(task: DriverDeliveryTask): boolean {
  if (!requiresPickupConfirm(task)) return false;
  return task.items.some(
    (item) => item.outcome === 'pending' && !item.pickedUpAt
  );
}

export function canReportUnavailableItem(task: DriverDeliveryTask): boolean {
  return (
    task.status === 'inprogress' &&
    (task.type === 'LOCAL_DELIVERY' || task.type === 'COLLECTING')
  );
}

export function requiresVerificationCode(task: DriverDeliveryTask): boolean {
  return (
    task.type === 'COLLECTING' ||
    task.type === 'HUB_TRANSFER' ||
    task.type === 'FINAL_DELIVERY' ||
    task.type === 'RESTAURANT_DIRECT'
  );
}

export function requiresOrderGroupIdForCompletion(
  task: DriverDeliveryTask
): boolean {
  return (
    task.type === 'LOCAL_DELIVERY' ||
    task.type === 'FINAL_DELIVERY' ||
    task.type === 'RESTAURANT_DIRECT'
  );
}

export function getPendingTaskItems(
  task: DriverDeliveryTask
): DeliveryTaskItem[] {
  return task.items.filter((item) => item.outcome === 'pending');
}
