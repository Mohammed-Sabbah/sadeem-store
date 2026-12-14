'use client';

import React from 'react';

interface AdminPaginationBarProps {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (nextPage: number) => void;
  isLoading?: boolean;
}

export const AdminPaginationBar: React.FC<AdminPaginationBarProps> = ({
  page,
  totalPages,
  total,
  onPageChange,
  isLoading = false,
}) => {
  if (totalPages <= 1 && total <= 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-brand-border bg-brand-surface/50 text-xs font-almarai">
      <span className="text-brand-muted font-bold">
        صفحة <strong className="text-brand-dark">{page}</strong> من{' '}
        <strong className="text-brand-dark">{Math.max(1, totalPages)}</strong> — إجمالي{' '}
        <strong className="text-brand-dark">{total}</strong> سجل
      </span>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={isLoading || page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="h-8 px-3 rounded-lg border border-brand-border bg-white text-brand-dark font-bold hover:border-brand-primary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          السابق
        </button>
        <button
          type="button"
          disabled={isLoading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="h-8 px-3 rounded-lg border border-brand-border bg-white text-brand-dark font-bold hover:border-brand-primary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          التالي
        </button>
      </div>
    </div>
  );
};
