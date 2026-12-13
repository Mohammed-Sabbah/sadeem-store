'use client';

import React, { useState } from 'react';

interface CopyableIdProps {
  id: string;
  prefix?: string;
  sliceLength?: number;
}

export const CopyableId: React.FC<CopyableIdProps> = ({
  id,
  prefix = '#',
  sliceLength = 6,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`نسخ المعرف الكامل: ${id}`}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-brand-surface border border-brand-border text-[11px] font-mono font-bold text-brand-dark hover:border-brand-primary cursor-pointer"
    >
      <span>{prefix}{String(id).slice(-sliceLength)}</span>
      <span className="text-[10px] text-brand-muted">{copied ? '✓' : '❐'}</span>
    </button>
  );
};
