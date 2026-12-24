'use client';

import { SectionItem } from './SectionItem';
import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Plus, ListChecks } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMerchantKeys } from '../queries/useMerchantKeys';
import type { SectionList } from '../queries/useStoreSections';
import { merchantInventoryService } from '../services/merchantInventory.service';
import { MAX_MOVE, toggleSelection } from '../utils/sectionDraft';
import { SectionTransfer, type TransferMode } from './SectionTransfer';

export function SectionContents({ list, id, counts, loadingCounts }: { list: SectionList; id: string; counts?: Record<string, number>; loadingCounts?: boolean }) {
  const { keys } = useMerchantKeys();
  const [transfer, setTransfer] = useState<TransferMode | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  function finish() {
    setSelecting(false);
    setIds([]);
  }
  const [saved, setSaved] = useState(false);
  const products = useInfiniteQuery({
    queryKey: [...keys.products(), 'section-preview', id],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => merchantInventoryService.list('sectionId=' + id + '&limit=5&page=' + pageParam),
    getNextPageParam: ({ pagination }) => pagination.hasNextPage ? pagination.page + 1 : undefined,
  });
  const items = products.data?.pages.flatMap(page => page.products) ?? [];
  const visible = items.map(item => item._id);
  const selected = ids.filter(id => visible.includes(id));
  const all = visible.length > 0 && selected.length === visible.length;
  return <div className="section-panel w-full min-w-0 basis-full space-y-2 border-t border-brand-border py-2 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      {selecting ? <>
        <Button variant="ghost" size="sm" disabled={toggleSelection(ids, visible) === ids}
          onClick={() => setIds(toggleSelection(ids, visible))}>{all ? 'إلغاء تحديد المعروض' : 'تحديد المعروض'}</Button>
        <Button variant="ghost" size="sm" onClick={finish}>إلغاء</Button>
      </> : <>
        {id !== 'unassigned' && <Button disabled={loadingCounts} variant="ghost" size="sm" className="text-brand-primary-hover" onClick={() => setTransfer('add')}><Plus size={16} />إضافة منتجات</Button>}
        {!!items.length && <Button variant="secondary" size="sm" className="gap-2" onClick={() => { setSelecting(true); setSaved(false); }}>
          <ListChecks size={17} aria-hidden />تحديد المنتجات
        </Button>}
      </>}
    </div>
    {saved && <p role="status" className="text-brand-trust">تم تحديث منتجات القسم.</p>}
    {products.isPending ? <p role="status">جارٍ تحميل المنتجات…</p> : products.isError ?
      <Button variant="ghost" onClick={() => void (products.isFetchNextPageError ? products.fetchNextPage() : products.refetch())}>تعذّر التحميل، أعد المحاولة</Button>
      : !items.length && <p className="text-brand-muted">{id === 'unassigned' ? 'كل المنتجات موزّعة على الأقسام.' : 'القسم فارغ. اختر منتجات موجودة لإضافتها.'}</p>}
    <ul className="m-0 list-none divide-y divide-brand-border p-0">
      {items.map(product => <li key={product._id}>
        {selecting ? <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 transition-colors has-checked:bg-brand-primary-soft">
          <input type="checkbox" className="section-panel size-5 shrink-0 accent-brand-primary" checked={selected.includes(product._id)}
            disabled={selected.length >= MAX_MOVE && !selected.includes(product._id)} onChange={() => setIds(toggleSelection(selected, [product._id]))} />
          <SectionItem product={product} />
        </label> : <div className="flex items-center gap-3 px-2 py-2"><SectionItem product={product} /></div>}
      </li>)}
    </ul>
    {products.hasNextPage && !products.isError && <Button variant="ghost" className="w-full" isLoading={products.isFetchingNextPage}
      onClick={() => void products.fetchNextPage()}>عرض المزيد</Button>}
    {!!selected.length && <div className="section-panel fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center justify-center gap-2 border-t border-brand-border bg-brand-surface p-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-lg min-[1100px]:right-[224px]">
      <Button size="sm" onClick={() => setTransfer('move')}>نقل إلى قسم ({selected.length})</Button>
      {id !== 'unassigned' && <Button size="sm" variant="ghost" onClick={() => setTransfer('remove')}>إزالة</Button>}
      <Button size="sm" variant="ghost" onClick={finish}>إلغاء</Button>
    </div>}
    {transfer && <SectionTransfer counts={counts} list={list} sectionId={id} mode={transfer} selected={selected}
      onClose={success => { setTransfer(null); setSaved(success); if (success) finish(); }} />}
  </div>;
}
