'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { StoreSection } from '@/features/store/utils/storeSections';
import { useSaveSections, type SectionList } from '../queries/useStoreSections';
import { checkName, MAX_NAME } from '../utils/sectionDraft';

export function SectionNameField({ list, editing, onDone, onCancel, onPending }: {
  list: SectionList;
  editing?: StoreSection;
  onDone: (section: StoreSection, created: boolean) => void;
  onCancel: () => void;
  onPending?: (pending: boolean) => void;
}) {
  const [value, setValue] = useState(editing?.name ?? '');
  const [attempted, setAttempted] = useState(false);
  const save = useSaveSections();
  const { name, duplicate, error } = checkName(list.sections, value, editing?._id);
  const removed = editing && !list.sections.some(item => item._id === editing._id);
  function submit() {
    if (save.isPending) return;
    setAttempted(true);
    if (error) return;
    if (removed) return;
    onPending?.(true);
    const sections = editing ? list.sections.map(item => item._id === editing._id ? { ...item, name } : item)
      : [...list.sections, { name }];
    save.mutate({ revision: list.revision, sections }, {
      onSuccess: result => onDone(result.sections.find(item => item.name === name)!, !editing),
      onSettled: () => onPending?.(false),
    });
  }

  return <fieldset disabled={save.isPending} className="min-w-0 space-y-2">
    <label className="block text-sm font-bold">اسم القسم
      <input autoFocus className="mt-2 min-h-11 w-full rounded-xl border border-brand-border bg-brand-surface-alt px-3 text-base font-normal focus:outline-brand-primary"
        value={value} maxLength={MAX_NAME} placeholder="مثلاً المشروبات" onChange={e => {
          setValue(e.target.value);
          if (save.isError) save.reset();
        }} onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') { e.preventDefault(); submit(); }
          if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
        }} />
    </label>
    <div className="flex items-center justify-between gap-2 text-xs">
      <span role="alert" className="text-brand-rose">{removed ? 'تم حذف القسم. أغلق النافذة لمراجعة الأقسام.' : ((attempted || name) && error) || save.error?.message}</span>
      <bdi className="text-brand-muted">{value.length}/{MAX_NAME}</bdi>
    </div>
    <div className="flex flex-wrap gap-2">
      {duplicate && !editing
        ? <Button type="button" onClick={() => onDone(duplicate, false)}>اختيار القسم الموجود</Button>
        : <Button type="button" disabled={removed} isLoading={save.isPending} onClick={submit}>{editing ? 'حفظ الاسم' : 'إنشاء القسم'}</Button>}
      <Button type="button" variant="ghost" onClick={onCancel}>إلغاء</Button>
    </div>
  </fieldset>;
}
