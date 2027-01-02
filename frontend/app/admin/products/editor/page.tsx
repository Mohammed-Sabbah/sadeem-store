'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { getOrThrow } from '@/shared/lib/coreApi';
import { useAdminStoresPageQuery } from '@/features/admin/queries/useAdminQueries';
import { merchantService } from '@/features/merchant/services/merchant.service';
import { ProductEditor } from '@/features/merchant/components/product-editor';
import type { AdminEditor } from '@/features/merchant/hooks/useProductEditor';

function ChooseStore({ back }: { back: string }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const stores = useAdminStoresPageQuery({ search, page, limit: 20 });
  return <section className="mx-auto max-w-xl space-y-4 rounded-2xl bg-brand-card p-6">
    <h1 className="text-xl font-black">إضافة منتج · اختر المتجر</h1>
    <input type="search" placeholder="ابحث باسم المتجر" className="w-full rounded-xl border p-3"
      value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
    {stores.isError ? <button onClick={() => void stores.refetch()}>تعذر التحميل · إعادة المحاولة</button>
      : stores.isFetching ? <p>جارٍ التحميل…</p> : stores.data?.data.length ? stores.data.data.map(store =>
        <Link key={store._id} className="block border-b border-brand-border py-2 font-bold text-brand-primary"
          href={`/admin/products/editor?storeId=${store._id}&returnQuery=${encodeURIComponent(back)}`}>
          {store.name} · {store.storeType === 'restaurant' ? 'مطعم' : 'متجر'}
        </Link>) : <p>لا توجد نتائج</p>}
    <div className="flex justify-between">
      <button disabled={page <= 1 || stores.isFetching} onClick={() => setPage(page - 1)}>السابق</button>
      <Link href={'/admin/products?' + back}>إلغاء</Link>
      <button disabled={page >= (stores.data?.pagination.totalPages ?? 1) || stores.isFetching}
        onClick={() => setPage(page + 1)}>التالي</button>
    </div>
  </section>;
}

function EditorScreen() {
  const params = useSearchParams();
  const back = params.get('returnQuery') || '';
  const [next, setNext] = useState({ count: 0, category: '' });
  const edit = params.get('edit');
  const id = edit || params.get('sourceId');
  const selected = params.get('storeId');
  const query = useQuery({
    queryKey: ['admin', 'product-editor', selected, id],
    enabled: Boolean(id || selected),
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    queryFn: async () => {
      if ([id, selected].some(value => value !== null && !/^[a-f0-9]{24}$/i.test(value))) throw new Error('معرّف غير صالح');
      const initial = id ? merchantService.mapProductItem(
        (await getOrThrow<{ product: unknown }>('/api/products/admin/' + id)).product
      ) : undefined;
      const storeId = initial?.storeId || selected;
      if (!storeId || (id && !initial?.storeId)) throw new Error('تعذر تحديد المتجر');
      const { store } = await getOrThrow<{ store: AdminEditor['store'] }>('/api/products/admin/stores/' + storeId);
      return { initial, store };
    },
  });
  if (!id && !selected) return <ChooseStore back={back} />;
  if (query.error) return <div role="alert">{query.error.message} <button onClick={() => void query.refetch()}>إعادة المحاولة</button></div>;
  if (!query.isFetchedAfterMount || !query.data) return <p>جارٍ تحميل المنتج والمتجر…</p>;
  const { store, initial } = query.data;
  return <ProductEditor key={next.count} mode={edit ? 'edit' : 'create'}
    productId={next.count ? undefined : id || undefined}
    admin={{ store, initial: next.count ? undefined : initial, category: next.category,
      listHref: '/admin/products?' + (back || 'storeId=' + store._id),
      another: category => setNext({ count: next.count + 1, category }) }} />;
}

function Screen() {
  const params = useSearchParams();
  return <EditorScreen key={params.toString()} />;
}

export default function Page() {
  return <Suspense fallback={<p>جارٍ التحميل…</p>}><Screen /></Suspense>;
}
