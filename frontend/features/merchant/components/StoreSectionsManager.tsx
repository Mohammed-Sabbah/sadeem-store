'use client';

import { useState } from 'react';
import { Button as MenuButton, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
import Link from 'next/link';
import { SectionContents } from './SectionContents';
import { ArrowDown, ArrowUp, ChevronDown, Ellipsis, ExternalLink, GripVertical, Layers, ListOrdered, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { Drawer } from '@/components/ui/drawer';
import type { StoreSection } from '@/features/store/utils/storeSections';
import { useMerchantContext } from '../context/MerchantContext';
import { useSaveSections, useSectionCounts, useStoreSections, type SectionList } from '../queries/useStoreSections';
import { MAX_SECTIONS, reorder, unassignedCount } from '../utils/sectionDraft';
import { SectionNameField } from './SectionNameField';

type Dialog = { mode: 'new' } | { mode: 'rename' | 'delete'; section: StoreSection; revision: number };


export function StoreSectionsManager() {
  const { store } = useMerchantContext();
  const [expanded, setExpanded] = useState('');
  function toggle(id: string) {
    setExpanded(current => current === id ? '' : id);
  }
  const sections = useStoreSections();
  const counts = useSectionCounts();
  const save = useSaveSections();
  const [draft, setDraft] = useState<SectionList | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [naming, setNaming] = useState(false);
  const { success } = useToast();
  const [dragging, setDragging] = useState('');
  const list = sections.data;
  const busy = save.isPending || naming;
  if (!list) return sections.isError ? <div role="alert">تعذّر تحميل الأقسام. <Button onClick={() => void sections.refetch()}>إعادة المحاولة</Button></div>
    : <p role="status">جارٍ تحميل الأقسام…</p>;

  function close() {
    setDialog(null);
    setDraft(null);
    save.reset();
  }
  function commit(next: SectionList, notice: string) {
    save.mutate(next, { onSuccess: () => { close(); success(notice); } });
  }
  function count(id: string) {
    if (!counts.data) return counts.isError ? 'تعذّر تحميل العدد' : '…';
    const n = id === 'unassigned' ? unassignedCount(list!.sections, counts.data.counts) : counts.data.counts[id] ?? 0;
    if (!n) return 'لا توجد منتجات';
    if (n === 1) return 'منتج واحد';
    if (n === 2) return 'منتجان';
    return n.toLocaleString('ar') + (n % 100 >= 3 && n % 100 <= 10 ? ' منتجات' : ' منتجًا');
  }
  function move(from: number, to: number) {
    setDraft(current => current && ({ ...current, sections: reorder(current.sections, from, to) }));
  }
  const full = list.sections.length >= MAX_SECTIONS;
  const row = 'flex flex-wrap min-w-0 items-center gap-3 border-b border-brand-border px-3 py-2 last:border-0 sm:px-5';
  const entry = 'flex min-h-14 min-w-0 cursor-pointer text-start flex-1 items-center gap-3 text-brand-dark no-underline hover:text-brand-primary-hover';
  return <div dir="rtl" className="mx-auto flex max-w-4xl flex-col gap-3 pb-32 text-brand-dark">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="m-0 text-xl font-bold sm:text-2xl">{store?.storeType === 'restaurant' ? 'أقسام القائمة' : 'أقسام المتجر'}</h1>
      {store && <Link className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-brand-primary-hover" href={'/store/' + store._id} target="_blank" rel="noopener">
        معاينة المتجر <ExternalLink size={16} /></Link>}
    </header>
    {draft ? <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm">اسحب الأقسام أو استخدم الأسهم لتغيير ترتيبها.</p>
      <div className="flex gap-2">
        <Button isLoading={busy} onClick={() => commit(draft, 'تم حفظ ترتيب الأقسام.')}>حفظ الترتيب</Button>
        <Button variant="outline" disabled={busy} onClick={close}>إلغاء</Button>
      </div>
    </div> : <>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={full || busy} onClick={() => setDialog({ mode: 'new' })}><Plus size={16} />قسم جديد</Button>
        {list.sections.length > 1 && <Button size="sm" disabled={busy} variant="secondary" onClick={() => setDraft(list)}><ListOrdered size={16} />ترتيب الأقسام</Button>}
      </div>
      {full && <p className="text-sm">وصلت للحد الأقصى (٥٠ قسمًا).</p>}
    </>}
    {draft && save.error && <p role="alert">{save.error.message} ألغِ الترتيب لمراجعة أحدث قائمة.</p>}
    {counts.isError && <Button variant="ghost" onClick={() => void counts.refetch()}>إعادة تحميل الأعداد</Button>}
    <ol onLostPointerCapture={() => setDragging('')}
      onPointerMove={e => {
        if (!draft || busy || !dragging || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-order]');
        if (target) move(draft.sections.findIndex(item => item._id === dragging), Number(target.getAttribute('data-order')));
      }}
      className="m-0 list-none rounded-2xl border border-brand-border bg-brand-surface p-0">
      {!(draft ?? list).sections.length && <li className="p-8 text-center text-sm">أنشئ أول قسم، ثم أضف إليه منتجاتك.</li>}
      {(draft ?? list).sections.map((section, index) => <li key={section._id} data-order={index} id={'merchant-section-' + section._id}
        className={row + (dragging === section._id ? ' bg-brand-primary-soft' : !draft && expanded === section._id ? ' bg-brand-surface-alt' : '')}>
        {draft ? <>
          <span className="grid size-11 shrink-0 touch-none cursor-grab select-none place-items-center text-brand-muted"
            onPointerDown={e => {
              if (busy) return;
              e.currentTarget.closest('ol')?.setPointerCapture(e.pointerId);
              setDragging(section._id);
            }}><GripVertical /></span>
          <strong className="min-w-0 flex-1 [overflow-wrap:anywhere]">{section.name}</strong>
          <Button size="icon" variant="outline" aria-label={'رفع ' + section.name} disabled={busy || !index} onClick={() => move(index, index - 1)}><ArrowUp size={18} /></Button>
          <Button size="icon" variant="outline" aria-label={'خفض ' + section.name} disabled={busy || index === draft.sections.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={18} /></Button>
        </> : <>
          <button type="button" className={entry} aria-expanded={expanded === section._id} onClick={() => toggle(section._id)}>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><strong>{section.name}</strong>
              <small className="mt-1 block text-brand-muted">{count(section._id)}</small></span>
            <ChevronDown size={18} className={'shrink-0 transition-transform ' + (expanded === section._id ? 'rotate-180' : '')} />
          </button>
          <MenuTrigger>
            <MenuButton isDisabled={busy} aria-label={'خيارات ' + section.name} className="grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-brand-bg"><Ellipsis /></MenuButton>
            <Popover placement="bottom end" className="section-panel z-[var(--z-modal)] min-w-40 rounded-xl border border-brand-border bg-brand-surface p-1 text-sm shadow-lg">
              <Menu aria-label="خيارات القسم" className="outline-none" onAction={mode => {
                setDialog({ mode: mode === 'rename' ? 'rename' : 'delete', section, revision: list.revision });
              }}>
                <MenuItem id="rename" className="cursor-pointer rounded-lg px-4 py-3 outline-none data-focused:bg-brand-bg">تعديل الاسم</MenuItem>
                <MenuItem id="delete" className="cursor-pointer rounded-lg px-4 py-3 text-brand-rose outline-none data-focused:bg-brand-rose-soft">حذف القسم</MenuItem>
              </Menu>
            </Popover>
          </MenuTrigger>
          {expanded === section._id && <SectionContents list={list} id={section._id} counts={counts.data?.counts} loadingCounts={counts.isPending} />}
        </>}
      </li>)}
    </ol>
    {!draft && <div className="rounded-xl border border-brand-border bg-brand-surface px-4 py-2">
      <button className={entry + ' w-full'} type="button" aria-expanded={expanded === 'unassigned'} onClick={() => toggle('unassigned')}>
        <Layers size={20} /><strong className="flex-1">منتجات بدون قسم</strong><small>{count('unassigned')}</small>
        <ChevronDown size={18} className={expanded === 'unassigned' ? 'rotate-180' : ''} />
      </button>
      {expanded === 'unassigned' && <SectionContents list={list} id="unassigned" />}
    </div>}
    {dialog && <Drawer className="section-panel" isOpen containFocus size="sm" onClose={() => { if (!busy) close(); }}
      title={dialog.mode === 'new' ? 'قسم جديد' : dialog.mode === 'rename' ? 'تعديل اسم القسم' : 'حذف القسم؟'}>
      {dialog.mode !== 'delete' ? <SectionNameField list={list} editing={dialog.mode === 'rename' ? dialog.section : undefined}
        onPending={setNaming} onCancel={close} onDone={section => {
          close();
          if (dialog.mode === 'rename') { success('تم تعديل اسم القسم'); return; }
          setExpanded(section._id);
          requestAnimationFrame(() => document.getElementById('merchant-section-' + section._id)?.scrollIntoView({ block: 'center' }));
        }} /> : <div className="space-y-4">
          <p className="[overflow-wrap:anywhere]">سيُحذف قسم «{dialog.section.name}» ({count(dialog.section._id)}). ستبقى منتجاته بدون قسم ولن تتغير حالة ظهورها.</p>
          {save.error && <p role="alert">{save.error.message}</p>}
          <div className="flex gap-2">
            <Button variant="danger" isLoading={busy} onClick={() => commit({
              revision: dialog.revision, sections: list.sections.filter(item => item._id !== dialog.section._id),
            }, 'تم حذف القسم والاحتفاظ بالمنتجات.')}>حذف القسم</Button>
            <Button variant="outline" disabled={busy} onClick={close}>إلغاء</Button>
          </div>
        </div>}
    </Drawer>}
  </div>;
}
