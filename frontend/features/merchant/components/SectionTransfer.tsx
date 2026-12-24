'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { useMerchantKeys } from '../queries/useMerchantKeys';
import { moveStoreProducts, type SectionList } from '../queries/useStoreSections';
import { merchantInventoryService } from '../services/merchantInventory.service';
import { initialSectionQuery, MAX_SECTIONS, MAX_MOVE, toggleSelection } from '../utils/sectionDraft';
import { SectionItem } from './SectionItem';
import { SectionNameField } from './SectionNameField';

export type TransferMode = 'add' | 'move' | 'remove';

export function SectionTransfer({ list, sectionId, mode, selected, onClose, counts }: {
  list: SectionList;
  counts?: Record<string, number>;
  sectionId: string;
  mode: TransferMode;
  selected: string[];
  onClose: (saved: boolean) => void;
}) {
  const { keys, isCurrent } = useMerchantKeys();
  const client = useQueryClient();
  const adding = mode === 'add';
  const source = list.sections.find(s => s._id === sectionId);
  const [params, setParams] = useState(() => initialSectionQuery(sectionId, list.sections, counts));
  const [term, setTerm] = useState('');
  const [ids, setIds] = useState(adding ? [] : selected);
  const [assigned, setAssigned] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [naming, setNaming] = useState(false);
  const [target, setTarget] = useState(adding ? sectionId : '');
  const activeTarget = list.sections.find(s => s._id === target);
  const query = params.toString();
  const result = useQuery({ queryKey: keys.productList(query), queryFn: () => merchantInventoryService.list(query), enabled: adding });
  const page = result.data?.pagination;
  const visible = result.data?.products.filter(item => item.sectionId !== sectionId) ?? [];
  const available = visible.map(item => item._id);
  const all = available.length > 0 && available.every(id => ids.includes(id));
  const move = useMutation({
    retry: false,
    mutationFn: () => moveStoreProducts(ids, mode === 'remove' ? null : target),
    onSuccess: async () => {
      if (!isCurrent()) return;
      await Promise.all([client.invalidateQueries({ queryKey: keys.products() }), client.invalidateQueries({ queryKey: keys.productDetails() })]);
      onClose(true);
    },
  });
  function change(key: string, value: string) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (key !== 'page') next.set('page', '1');
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }
  const search = params.get('search') || '';
  useEffect(() => {
    if (!adding || term.trim() === search) return;
    const timer = setTimeout(() => change('search', term.trim()), 300);
    return () => clearTimeout(timer);
  }, [term, search, adding]);

  function toggle(products: string[]) {
    const next = toggleSelection(ids, products);
    setIds(next);
    setAssigned(next.filter(id => {
      const item = visible.find(product => product._id === id);
      return item ? list.sections.some(s => s._id === item.sectionId) : assigned.includes(id);
    }));
  }
  const busy = move.isPending || naming;
  const title = adding ? 'إضافة منتجات إلى ' + source?.name : mode === 'move' ? 'نقل إلى قسم' : 'إزالة من القسم؟';
  const action = adding ? 'إضافة' : mode === 'remove' ? 'إزالة من القسم' : 'تأكيد النقل';
  return <Drawer isOpen containFocus title={title} className={'section-panel [overflow-wrap:anywhere] ' + (adding ? 'h-[85dvh]' : '')}
    onClose={() => { if (!busy) onClose(false); }}
    footer={!creating && <div className="space-y-2">
      {!!assigned.length && <p className="text-sm">سيتم نقل {assigned.length} من المنتجات المحددة من أقسام سابقة.</p>}
      {ids.length >= MAX_MOVE && <p role="status">وصلت للحدّ الأقصى للتحديد (١٠٠).</p>}
      {move.error && <p role="alert">{move.error.message}</p>}
      <Button className="w-full" variant={mode === 'remove' ? 'danger' : 'primary'} disabled={!ids.length || (mode !== 'remove' && !activeTarget)}
        isLoading={move.isPending} onClick={() => move.mutate()}>{action}{ids.length ? ' (' + ids.length + ')' : ''}</Button>
    </div>}>
    {mode === 'remove' ? <p>ستبقى المنتجات في المتجر بدون قسم ولن يتم حذفها.</p>
      : mode === 'move' ? creating ? <SectionNameField list={list} onPending={setNaming} onCancel={() => setCreating(false)}
        onDone={section => { setTarget(section._id); setCreating(false); }} /> :
      <fieldset disabled={busy} className="min-w-0 divide-y divide-brand-border">
        {list.sections.filter(s => s._id !== sectionId).map(s => <label key={s._id} className="flex min-h-12 cursor-pointer items-center gap-3 px-2 has-checked:bg-brand-primary-soft">
          <input type="radio" name="destination" className="size-5 shrink-0 accent-brand-primary" checked={target === s._id} onChange={() => setTarget(s._id)} />
          {s.name}
        </label>)}
        {list.sections.length < MAX_SECTIONS && <Button variant="ghost" onClick={() => setCreating(true)}>＋ قسم جديد</Button>}
      </fieldset> :
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <input type="search" value={term} maxLength={100} aria-label="بحث باسم المنتج" placeholder="ابحث باسم المنتج" onChange={e => setTerm(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-brand-border bg-brand-surface px-3" />
        <div className="flex items-center justify-between gap-2">
          <select aria-label="القسم الحالي" className="min-h-11 min-w-0 max-w-[55%] rounded-xl border border-brand-border bg-brand-surface px-3"
            value={params.get('sectionId') ?? ''} onChange={e => change('sectionId', e.target.value)}>
            <option value="">كل الأقسام</option>
            <option value="unassigned">بدون قسم</option>
            {list.sections.filter(s => s._id !== sectionId).map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select>
          {!!available.length && <Button variant="ghost" size="sm" disabled={toggleSelection(ids, available) === ids}
            onClick={() => toggle(available)}>{all ? 'إلغاء تحديد الكل' : 'تحديد الكل'}</Button>}
        </div>
        {page && page.totalPages > 1 && <small className="block text-brand-muted">التحديد يشمل الصفحة الحالية فقط، حتى ١٠٠ منتج.</small>}
        {result.isPending ? <p role="status">جارٍ التحميل…</p> : result.isError ? <Button onClick={() => void result.refetch()}>إعادة المحاولة</Button>
          : !visible.length ? <p>لا توجد منتجات مطابقة خارج القسم.</p> : <div className="divide-y divide-brand-border">
          {visible.map(product => <label key={product._id} className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 transition-colors has-checked:bg-brand-primary-soft">
            <input className="size-5 shrink-0 accent-brand-primary" type="checkbox" checked={ids.includes(product._id)}
              disabled={ids.length >= MAX_MOVE && !ids.includes(product._id)} onChange={() => toggle([product._id])} />
            <SectionItem product={product} detail={list.sections.find(s => s._id === product.sectionId)?.name ?? 'بدون قسم'} />
          </label>)}
        </div>}
        {page && page.totalPages > 1 && <nav className="flex items-center justify-between">
          <Button variant="outline" disabled={!page.hasPreviousPage} onClick={() => change('page', String(page.page - 1))}>السابق</Button>
          <span>{page.page} / {page.totalPages}</span>
          <Button variant="outline" disabled={!page.hasNextPage} onClick={() => change('page', String(page.page + 1))}>التالي</Button>
        </nav>}
      </fieldset>}
  </Drawer>;
}
