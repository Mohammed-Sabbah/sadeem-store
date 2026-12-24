'use client';

import { useEffect, useId, useState } from 'react';
import type { SectionList } from '../queries/useStoreSections';
import { MAX_SECTIONS } from '../utils/sectionDraft';
import { ProductSelect } from './product-editor/ProductSelect';
import { SectionNameField } from './SectionNameField';

export function SectionPicker({ list, value, onChange, label, hint, onEditing, onPending }: {
  list: SectionList;
  value?: string | null;
  onChange: (id: string | null) => void;
  label: string;
  hint: string;
  onEditing?: (editing: boolean) => void;
  onPending?: (pending: boolean) => void;
}) {
  const id = useId();
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState('');
  const [createdId, setCreatedId] = useState('');
  useEffect(() => {
    if (!createdId) return;
    const timer = setTimeout(() => setCreatedId(''), 3500);
    return () => clearTimeout(timer);
  }, [createdId]);
  const full = list.sections.length >= MAX_SECTIONS;
  function edit(next: boolean) {
    setCreating(next);
    onEditing?.(next);
    setSearch('');
    setCreatedId('');
  }
  const filtered = list.sections.filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase()));
  const field = 'w-full min-h-11 min-w-0 rounded-xl border border-brand-border bg-brand-surface-alt px-3 text-sm focus:outline-brand-primary';

  return <div className="min-w-0 space-y-1">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pb-0.5 text-xs font-bold">
      <label htmlFor={creating ? undefined : id}>{label} <span className="font-normal text-brand-muted">(اختياري)</span></label>
      {!creating && <button type="button" className="-my-2 min-h-10 shrink-0 cursor-pointer text-brand-primary-hover disabled:text-brand-muted" disabled={full}
        onClick={() => edit(true)}>＋ قسم جديد</button>}
    </div>
    {creating ? <SectionNameField list={list} onPending={onPending} onCancel={() => edit(false)} onDone={(section, created) => {
      edit(false);
      onChange(section._id);
      if (created) setCreatedId(section._id);
    }} /> : <>
      {list.sections.length > 10 && <input type="search" className={field} aria-label="ابحث عن قسم" placeholder="ابحث عن قسم" value={search}
        onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} />}
      <ProductSelect id={id} hint={hint} value={value === undefined ? 'unset' : list.sections.some(item => item._id === value) ? value ?? '' : ''}
        onChange={e => { onChange(e.target.value || null); setSearch(''); setCreatedId(''); }}>
        {value === undefined && <option disabled value="unset">اختر القسم</option>}
        <option value="">بدون قسم</option>
        {list.sections.filter(item => item._id === value || filtered.includes(item)).map(item =>
          <option key={item._id} value={item._id}>{item.name}</option>)}
      </ProductSelect>
      {!!search && !filtered.length && <p role="status" className="text-xs text-brand-muted">لا يوجد قسم مطابق.</p>}
      {full && <p className="text-xs text-brand-muted">وصلت للحد الأقصى (٥٠ قسمًا).</p>}
      {createdId && createdId === value && <p role="status" className="text-xs text-brand-trust">تم إنشاء القسم وتحديده.</p>}
    </>}
  </div>;
}
