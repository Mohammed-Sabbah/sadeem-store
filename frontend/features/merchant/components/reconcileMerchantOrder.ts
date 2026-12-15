export async function reconcileMerchantOrder(
  result: { success: boolean; message?: string },
  refreshRelated: () => void,
  refetchDetail: () => Promise<{ isSuccess: boolean }>,
) {
  refreshRelated();
  let isFresh = false;
  try { isFresh = (await refetchDetail()).isSuccess; } catch {}
  return {
    needsRefresh: !isFresh,
    feedback: {
      type: result.success && isFresh ? 'success' as const : 'error' as const,
      message: !isFresh ? 'تعذر تحديث الطلب. حدّث الحالة قبل تنفيذ إجراء آخر.'
        : result.success ? 'تم تحديث الطلب.' : `${result.message || 'تعذر تأكيد العملية'}. تم جلب أحدث حالة للطلب.`,
    },
  };
}
