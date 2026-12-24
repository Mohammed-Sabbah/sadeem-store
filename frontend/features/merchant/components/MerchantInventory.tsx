'use client';
import { productImageUrl } from '@/shared/lib/productImages';
import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Eye, EyeOff, Pencil, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/drawer';
import { MerchantListToolbar, MerchantTable } from './MerchantListPresentation';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/shared/lib/coreApi';
import { merchantInventoryService } from '../services/merchantInventory.service';
import { MERCHANT_INVENTORY_PAGE_SIZE } from '../services/inventory.constants';
import type { SellerProduct, SellerVariant } from '../services/product.service';
import { useMerchantKeys } from '../queries/useMerchantKeys';
import { shouldRetryMerchantQuery, useMerchantDashboardQuery, useMerchantProfileQuery } from '../queries/useMerchantQueries';
import { useStoreSections } from '../queries/useStoreSections';
import { merchantService, variantStockConflict } from '../services/merchant.service';

const stockLabels: Record<string, string> = { in_stock: 'متوفر', low_stock: 'مخزون منخفض', out_of_stock: 'نافد' };
const allowed = (v: string | null, values: string[]) => v && values.includes(v) ? v : '';

const panelState = 'rounded-[14px] bg-brand-surface px-4 py-12 text-center leading-[1.8] text-brand-muted';
const boxedState = 'rounded-[14px] border border-brand-border bg-brand-surface px-4 py-12 text-center leading-[1.8] text-brand-muted';
const stateHeading = 'text-base text-brand-dark';
const rowBase = 'relative cursor-pointer transition-colors hover:bg-brand-primary-soft has-[:focus-visible]:bg-brand-primary-soft max-[900px]:grid max-[900px]:grid-cols-2 max-[900px]:gap-x-3 max-[900px]:gap-y-2 max-[900px]:border-t max-[900px]:border-brand-border max-[900px]:px-[18px] max-[900px]:py-4 max-[700px]:p-3';
const cellBase = 'border-t border-brand-border px-[18px] py-[14px] align-middle text-[13px] max-[900px]:block max-[900px]:border-0 max-[900px]:p-0';
const cellLabel = 'max-[900px]:before:mb-[3px] max-[900px]:before:block max-[900px]:before:text-xs max-[900px]:before:font-bold max-[900px]:before:text-brand-muted max-[900px]:before:content-[attr(data-label)]';
const primaryAction = 'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-[9px] border border-brand-primary bg-brand-primary px-3.5 py-2 text-[13px] font-bold text-[var(--palette-on-primary)] no-underline max-[700px]:px-[9px]';

function filters(params: URLSearchParams) {
    const n = Number(params.get('page'));
    return {
        page: Number.isInteger(n) && n >= 1 && n <= 1000000 ? n : 1,
        sectionId: /^(unassigned|[a-f0-9]{24})$/.test(params.get('sectionId') || '') ? params.get('sectionId')! : '',
        search: (params.get('search') || '').trim().slice(0, 100),
        status: allowed(params.get('status'), ['active', 'inActive']),
        approveStatus: allowed(params.get('approveStatus'), ['pending', 'approved', 'rejected']),
        stockStatus: params.get('stock') === 'alert-out' ? 'out_of_stock' : allowed(params.get('stockStatus'), Object.keys(stockLabels)),
        sortBy: allowed(params.get('sortBy'), ['createdAt', 'title', 'price', 'stock']) || 'createdAt',
        sortOrder: allowed(params.get('sortOrder'), ['asc', 'desc']) || 'desc',
    };
}
function listQuery(f: ReturnType<typeof filters>) {
    const p = new URLSearchParams({ page: String(f.page), limit: String(MERCHANT_INVENTORY_PAGE_SIZE), sortBy: f.sortBy, sortOrder: f.sortOrder });
    for (const key of ['sectionId', 'search', 'status', 'approveStatus', 'stockStatus'] as const)
        if (f[key])
            p.set(key, f[key]);
    return p.toString();
}
function stockSummary(variants: SellerVariant[]) {
    if (!variants.length || variants.some(v => typeof v.stock !== 'number' || !Number.isSafeInteger(v.stock) || v.stock < 0))
        return { label: 'المخزون غير محدد', detail: '' };
    const empty = variants.filter(v => v.stock === 0);
    if (empty.length === variants.length)
        return { label: variants.length === 1 && !Object.keys(variants[0].attributes || {}).length ? 'نافد' : 'نافد بالكامل', detail: '' };
    if (empty.length) {
        const label = empty.length === 1 ? 'توليفة واحدة نافدة' : empty.length === 2 ? 'توليفتان نافدتان' : empty.length <= 10 ? `${empty.length} توليفات نافدة` : `${empty.length} توليفة نافدة`;
        return { label, detail: empty.length === 1 ? Object.values(empty[0].attributes || {}).filter(Boolean).join(' · ') : '' };
    }
    return { label: `${variants.reduce((sum, v) => sum + v.stock, 0)} قطعة`, detail: '' };
}
function InventoryDialog({ product, editorHref, onClose, onEdit, onSaved }: {
    product: SellerProduct;
    editorHref: string;
    onClose: () => void;
    onEdit: () => void;
    onSaved: () => void;
}) {
    const { keys: merchantKeys } = useMerchantKeys();
    const body = useRef<HTMLDivElement>(null);
    const client = useQueryClient();
    const [stocks, setStocks] = useState<Record<string, string>>(() => Object.fromEntries(product.variants.map(v => [v._id, typeof v.stock === 'number' ? String(v.stock) : ''])));
    const [isVisible, setIsVisible] = useState(product.status === 'active');
    const [baselineStocks, setBaselineStocks] = useState(() => Object.fromEntries(product.variants.map(v => [v._id, v.stock])) as Record<string, number>);
    const [editedStocks, setEditedStocks] = useState<Record<string, boolean>>({});
    const [baselineVisible, setBaselineVisible] = useState(product.status === 'active');
    const [confirmExit, setConfirmExit] = useState<'close' | 'edit' | null>(null);
    const continueButton = useRef<HTMLButtonElement>(null);
    const previousFocus = useRef<HTMLElement | null>(null);
    const previousScrollTop = useRef(0);
    const [message, setMessage] = useState('');
    const validStock = (value: string | undefined) => value !== undefined && value.trim() !== '' && Number.isSafeInteger(Number(value)) && Number(value) >= 0;
    const dirty = isVisible !== baselineVisible || product.variants.some(v => !validStock(stocks[v._id]) ? Boolean(editedStocks[v._id]) || Number.isSafeInteger(baselineStocks[v._id]) : Number(stocks[v._id]) !== baselineStocks[v._id]);
    const invalidate = () => Promise.all([client.invalidateQueries({ queryKey: merchantKeys.products() }), client.invalidateQueries({ queryKey: merchantKeys.productDetail(product._id) }), client.invalidateQueries({ queryKey: merchantKeys.dashboardRoot() })]);
    const mutation = useMutation({
        mutationFn: async () => {
            const updates = product.variants
                .filter(v => validStock(stocks[v._id]))
                .map(v => ({ variantId: v._id, stock: Number(stocks[v._id]), expectedStock: baselineStocks[v._id] }))
                .filter(item => item.stock !== item.expectedStock);
            const statusChanged = isVisible !== baselineVisible;
            let stockRefresh: Promise<unknown> | undefined;
            if (updates.length) {
                await merchantInventoryService.setVariantsStock(product._id, updates);
                setBaselineStocks(previous => ({ ...previous, ...Object.fromEntries(updates.map(item => [item.variantId, item.stock])) }));
                stockRefresh = invalidate();
            }
            if (statusChanged) {
                try {
                    await merchantInventoryService.setVisibility(product._id, isVisible ? 'active' : 'inActive');
                } catch (error) {
                    throw new Error(`${updates.length ? 'حُفظت الكميات، لكن تعذّر تغيير الظهور: ' : 'تعذّر تغيير الظهور: '}${error instanceof Error ? error.message : 'حاول مرة أخرى.'}`);
                }
                setBaselineVisible(isVisible);
            }
            return { stockRefresh, statusChanged };
        },
        onSuccess: async ({ stockRefresh, statusChanged }) => {
            await stockRefresh;
            if (statusChanged) await invalidate();
            onSaved();
            onClose();
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                const conflict = variantStockConflict(error.status, error.code, error.message);
                if (conflict === 'reserved') {
                    setMessage('الكمية أقل من المخزون المحجوز لطلبات الدفع. أدخل كمية أعلى ثم حاول الحفظ مجددًا.');
                    return;
                }
                if (conflict === 'changed') {
                    void invalidate();
                    setMessage('تغيّر المخزون أثناء التعديل. ما زالت تعديلاتك في هذه النافذة. دوّن الكميات، ثم أعد فتح التعديل لمراجعة المخزون الحالي.');
                    return;
                }
            }
            setMessage(error instanceof Error ? error.message : 'تعذر حفظ التغييرات');
        },
    });
    useEffect(() => {
        (body.current?.querySelector<HTMLElement>('input[type="number"]') || body.current?.querySelector<HTMLElement>('[role="switch"]'))?.focus();
    }, []);
    useEffect(() => {
        if (confirmExit) continueButton.current?.focus();
    }, [confirmExit]);
    function requestExit(destination: 'close' | 'edit') {
        if (mutation.isPending || confirmExit) return;
        if (dirty) {
            if (body.current?.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
                previousFocus.current = document.activeElement;
            }
            previousScrollTop.current = body.current?.parentElement?.scrollTop ?? 0;
            setConfirmExit(destination);
        } else if (destination === 'edit') onEdit();
        else onClose();
    }
    function continueEditing() {
        setConfirmExit(null);
        requestAnimationFrame(() => {
            const scroller = body.current?.parentElement;
            if (scroller) scroller.scrollTop = previousScrollTop.current;
            const target = previousFocus.current?.isConnected ? previousFocus.current : body.current?.querySelector<HTMLElement>('input[type="number"], [role="switch"]');
            target?.focus({ preventScroll: true });
        });
    }
    function save() {
        if (mutation.isPending)
            return;
        for (const variant of product.variants) {
            const value = stocks[variant._id];
            if (!validStock(value) && (editedStocks[variant._id] || Number.isSafeInteger(baselineStocks[variant._id]))) {
                setMessage('أدخل كمية صحيحة لا تقل عن صفر لكل المتغيرات.');
                body.current?.querySelector<HTMLInputElement>(`#stock-${variant._id}`)?.focus();
                return;
            }
        }
        if (!dirty) {
            setMessage('لم تتغير أي كمية أو حالة.');
            return;
        }
        setMessage('');
        mutation.mutate();
    }
    return <Drawer isOpen onClose={() => confirmExit ? continueEditing() : requestExit('close')} dismissOnBackdrop={!confirmExit} showCloseButton={!confirmExit} title={confirmExit ? 'تعديلات غير محفوظة' : 'تعديل المخزون'} description={confirmExit ? 'ستفقد تغييرات الكمية والظهور غير المحفوظة.' : product.title} size={confirmExit ? 'sm' : 'md'} className={`[&_p]:[overflow-wrap:anywhere] ${confirmExit ? 'md:max-w-sm!' : ''}`} footer={confirmExit ? (
        <div className="grid grid-cols-2 gap-2">
            <Button ref={continueButton} type="button" size="sm" className="min-h-11 whitespace-normal md:min-h-11" onClick={continueEditing}>
                متابعة التعديل
            </Button>
            <Button variant="ghost" size="sm" type="button" className="min-h-11 whitespace-normal text-brand-rose! hover:bg-brand-rose-soft! focus-visible:outline-brand-rose! md:min-h-11" onClick={() => confirmExit === 'edit' ? onEdit() : onClose()}>
                خروج بدون حفظ
            </Button>
        </div>
    ) : <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 text-[13px] leading-[1.7] text-brand-muted" role="status" aria-live="polite">
          {message}
          </p>
          <div className="flex flex-wrap gap-2">
          <Button type="submit" form="inventory-stock-form" size="sm" isLoading={mutation.isPending}>حفظ التغيير</Button>
          <Button variant="secondary" size="sm" type="button" disabled={mutation.isPending} onClick={() => requestExit('close')}>إلغاء</Button>
          </div>
          </div>} bodyClassName={confirmExit ? 'hidden' : undefined}>
    <div ref={body} inert={Boolean(confirmExit)} onFocusCapture={event => { previousFocus.current = event.target as HTMLElement; }} className="space-y-4">
    <div className="flex items-center justify-between gap-4 rounded-[12px] border border-brand-border bg-brand-bg px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className={`grid h-9 w-9 flex-none place-items-center rounded-full ${isVisible ? 'bg-brand-trust-soft text-brand-trust' : 'bg-brand-surface text-brand-muted'}`}>{isVisible ? <Eye size={18}/> : <EyeOff size={18}/>}</span>
          <span className="min-w-0">
          <strong id="inventory-visibility-label" className="block text-[13px]">ظهور المنتج في المتجر</strong>
          <span id="inventory-visibility-state" className="text-xs text-brand-muted">{isVisible ? 'ظاهر للعملاء الآن' : 'مخفي عن العملاء الآن'}</span>
          </span>
          </div>
          <button type="button" role="switch" aria-checked={isVisible} aria-labelledby="inventory-visibility-label" aria-describedby="inventory-visibility-state" disabled={mutation.isPending} onClick={() => { setIsVisible(value => !value); if (message)
        setMessage(''); }} className={`relative h-6 w-11 flex-none cursor-pointer rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-60 ${isVisible ? 'border-brand-primary bg-brand-primary' : 'border-brand-border bg-brand-bg'}`}>
          <span aria-hidden="true" className={`absolute top-[3px] h-[18px] w-[18px] rounded-full border border-brand-border bg-brand-surface shadow-sm transition-all ${isVisible ? 'start-[23px]' : 'start-[3px]'}`}/>
          </button>
          </div>
    <form id="inventory-stock-form" onSubmit={(event) => { event.preventDefault(); save(); }}>
          {product.variants.length ? product.variants.map((v, index) => {
            const value = stocks[v._id] ?? '';
            const isOut = value !== '' && Number(value) === 0;
            return <div key={v._id} className={`flex items-center justify-between gap-3 py-3 ${index > 0 ? 'border-t border-brand-border' : ''}`}>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <label htmlFor={`stock-${v._id}`} className="min-w-0 text-[13px] leading-[1.6] [overflow-wrap:anywhere]">
          {Object.entries(v.attributes || {}).map(([k, val]) => `${k}: ${val}`).join(' · ') || 'الكمية المتوفرة'}
          </label>
          {isOut && <span className="inline-flex items-center rounded-full border border-brand-rose-border bg-brand-rose-soft px-2 py-0.5 text-[11px] font-bold leading-normal text-brand-rose">نافد</span>}
          </div>
          <div className="flex w-[112px] shrink-0 items-center rounded-[10px] border border-brand-border bg-brand-surface transition-colors focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/15 min-[900px]:w-[132px]">
          <input id={`stock-${v._id}`} type="number" min="0" step="1" inputMode="numeric" disabled={mutation.isPending} value={value} onChange={e => { setStocks({ ...stocks, [v._id]: e.target.value }); setEditedStocks(previous => ({ ...previous, [v._id]: true })); if (message)
                setMessage(''); }} className={`h-11 min-w-0 flex-1 appearance-none rounded-[10px] border-0 bg-transparent px-2 text-center text-base font-bold tabular-nums outline-none disabled:opacity-60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${isOut ? 'text-brand-rose' : 'text-brand-dark'}`}/>
          <span className="shrink-0 pe-2.5 ps-1 text-xs font-bold text-brand-muted" aria-hidden="true">قطعة</span>
          </div>
          </div>;
        }) : <p className="py-3 text-[13px] leading-[1.7] text-brand-muted">
          لا توجد متغيرات لهذا المنتج. أضف متغيرًا من <Link className="font-bold text-brand-primary-hover" href={editorHref} onClick={event => { event.preventDefault(); requestExit('edit'); }}>صفحة المنتج</Link> لتتمكن من تعديل المخزون.
          </p>}
          </form>
    </div>
  </Drawer>;
}
function InventoryContent() {
    const { keys: merchantKeys, owner } = useMerchantKeys();
    const params = useSearchParams();
    const router = useRouter();
    const current = params.toString();
    const f = filters(new URLSearchParams(current));
    const profileQuery = useMerchantProfileQuery();
    const isRestaurantStore = profileQuery.data?.storeType === 'restaurant';
    const unsupported = !isRestaurantStore && params.get('stock') === 'alert-variants';
    const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const searchInput = useRef<HTMLInputElement>(null);
    const [selected, setSelected] = useState<SellerProduct | null>(null);
    const [saved, setSaved] = useState(false);
    const queryClient = useQueryClient();
    const trigger = useRef<HTMLButtonElement | null>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const effectiveFilters = isRestaurantStore
        ? { ...f, stockStatus: '', sortBy: f.sortBy === 'stock' ? 'createdAt' : f.sortBy }
        : f;
    const query = listQuery(effectiveFilters);
    const result = useQuery({ queryKey: merchantKeys.productList(query), queryFn: () => merchantInventoryService.list(query), enabled: Boolean(owner?.storeId) && !unsupported });
    const sections = useStoreSections();
    const currentSection = sections.data?.sections.find(section => section._id === f.sectionId);
    const dashboard = useMerchantDashboardQuery();
    const outQuery = 'stockStatus=out_of_stock&limit=1';
    const outCount = useQuery({ queryKey: merchantKeys.productList(outQuery), queryFn: () => merchantInventoryService.list(outQuery), enabled: Boolean(owner?.storeId) && !isRestaurantStore, staleTime: 30_000, retry: shouldRetryMerchantQuery });
    function summaryValue(value: number | undefined, loading: boolean, error: boolean) {
        if (loading) return <span role="status" className="text-xs font-normal text-brand-muted">جارٍ التحميل…</span>;
        if (error || value === undefined) return <span role="status" className="text-xs font-normal text-brand-muted">تعذر التحميل</span>;
        return value.toLocaleString('ar');
    }
    function change(values: Record<string, string>, resetPage = true) {
        if (searchTimer.current) clearTimeout(searchTimer.current);
        setSaved(false);
        const p = new URLSearchParams(current);
        for (const [key, value] of Object.entries(values)) {
            if (value)
                p.set(key, value);
            else
                p.delete(key);
        }
        if (resetPage)
            p.delete('page');
        router.replace(`/merchant/products${p.size ? `?${p}` : ''}`, { scroll: false });
    }
    useEffect(() => { if (searchInput.current) searchInput.current.value = f.search; }, [f.search]);
    useEffect(() => () => { if (searchTimer.current)
        clearTimeout(searchTimer.current); }, []);
    function closeDialog() { setSelected(null); requestAnimationFrame(() => { if (trigger.current?.isConnected)
        trigger.current.focus();
    else
        heading.current?.focus(); }); }
    const hasFilters = Boolean(f.sectionId || f.search || f.status || f.approveStatus || (!isRestaurantStore && f.stockStatus) || unsupported);
    const hasChanges = hasFilters || f.sortBy !== 'createdAt' || f.sortOrder !== 'desc';
    const advancedActive = Boolean(f.approveStatus || f.status === 'active' || f.stockStatus === 'low_stock' || f.sortBy !== 'createdAt' || f.sortOrder !== 'desc');
    const quickFilter = isRestaurantStore
        ? f.status === 'active' ? 'active' : f.status === 'inActive' ? 'inactive' : ''
        : f.approveStatus ? '' : f.status === 'inActive' && !f.stockStatus ? 'hidden' : !f.status && f.stockStatus === 'in_stock' ? 'in' : !f.status && f.stockStatus === 'out_of_stock' ? 'out' : !f.status && !f.stockStatus && !advancedActive ? 'all' : '';
    const returnQuery = new URLSearchParams({ returnQuery: current }).toString();
    const editorLink = (id: string) => `/merchant/products/${id}${current ? `?${returnQuery}` : ''}`;
    return <div className="mx-auto max-w-[1500px] text-brand-dark" dir="rtl">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 ref={heading} tabIndex={-1} className="m-0 min-w-0 text-xl [overflow-wrap:anywhere] sm:text-2xl">
          {currentSection?.name ?? (f.sectionId === 'unassigned' ? 'منتجات بدون قسم' : isRestaurantStore ? 'قائمة الطعام' : 'المنتجات والمخزون')}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Link className={primaryAction} href={editorLink('new')}>+ إضافة منتج</Link>
          <Link className="inline-flex min-h-11 items-center rounded-[9px] border border-brand-border bg-brand-surface px-3 text-[13px] font-bold text-brand-dark no-underline hover:bg-brand-primary-soft" href="/merchant/sections">إدارة الأقسام</Link>
        </div>
      </header>
      {!f.sectionId &&
    <dl className={`m-0 mb-5 grid ${isRestaurantStore ? 'grid-cols-1' : 'grid-cols-3'} rounded-xl border border-brand-border bg-brand-surface [&>div+div]:border-s [&>div+div]:border-brand-border max-[700px]:mb-3`} aria-label={isRestaurantStore ? 'ملخص قائمة الطعام' : 'ملخص المنتجات والمخزون'}>
      <div className="min-w-0 px-[18px] py-3.5 max-[700px]:p-2"><dt className="text-xs text-brand-muted">إجمالي المنتجات</dt><dd className="mt-[5px] text-xl font-bold max-[700px]:mt-0.5">{summaryValue(dashboard.data?.products.inventory.totalProducts, dashboard.isLoading, dashboard.isError)}</dd></div>
      {!isRestaurantStore && <>
        <div className="min-w-0 px-[18px] py-3.5 max-[700px]:p-2"><dt className="text-xs text-brand-muted">منتجات نافدة بالكامل</dt><dd className="mt-[5px] text-xl font-bold max-[700px]:mt-0.5">{summaryValue(outCount.data?.count, outCount.isLoading, outCount.isError)}</dd></div>
        <div className="min-w-0 px-[18px] py-3.5 max-[700px]:p-2"><dt className="text-xs text-brand-muted">قطع بالمخزون</dt><dd className="mt-[5px] text-xl font-bold max-[700px]:mt-0.5">{summaryValue(dashboard.data?.products.inventory.totalPhysicalStockUnits, dashboard.isLoading, dashboard.isError)}</dd></div>
      </>}
    </dl>}
    {unsupported ? <section className={boxedState}>
          <h2 className={stateHeading}>تنبيه المتغيرات غير متاح هنا بعد</h2>
          <p>لا يدعم الخادم تصفية المنتجات حسب هذا التنبيه حاليًا.</p>
          <Button variant="secondary" size="sm" onClick={() => change({ stock: '' })}>عرض كل المنتجات</Button>
          </section> : <section className="rounded-[14px] border border-brand-border bg-brand-surface" aria-label="قائمة المنتجات">
      <MerchantListToolbar
          searchLabel="بحث باسم المنتج"
          searchPlaceholder="ابحث باسم المنتج"
          searchInputRef={searchInput}
          searchDefaultValue={f.search}
          searchMaxLength={100}
          onSearchChange={value => { if (searchTimer.current)
            clearTimeout(searchTimer.current); searchTimer.current = setTimeout(() => change({ search: value.trim().slice(0, 100) }), 350); }}
          filterLabel="تصفية المنتجات"
          filters={isRestaurantStore
            ? ([['all', 'الكل', '', ''], ['active', 'متاح', 'active', ''], ['inactive', 'غير متاح', 'inActive', '']] as const).map(([key, label, status]) => ({ key, label, pressed: quickFilter === key, onClick: () => change({ status, stockStatus: '', stock: '' }) }))
            : ([['all', 'الكل', '', ''], ['in', 'متوفر', '', 'in_stock'], ['out', 'نافد', '', 'out_of_stock'], ['hidden', 'مخفي', 'inActive', '']] as const).map(([key, label, status, stockStatus]) => ({ key, label, pressed: quickFilter === key, onClick: () => change({ status, stockStatus, stock: '' }) }))}
      />
      {sections.data && (!!sections.data.sections.length || f.sectionId) && <div className="flex items-center gap-2 px-3 pb-3">
        <select aria-label="تصفية حسب قسم المتجر" className="min-h-11 min-w-0 flex-1 rounded-lg border border-brand-border bg-brand-surface px-3 text-sm sm:max-w-xs"
          value={f.sectionId} onChange={e => change({ sectionId: e.target.value })}>
          <option value="">كل الأقسام</option>
          <option value="unassigned">بدون قسم</option>
          {sections.data.sections.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}
        </select>
      </div>}
      {hasChanges && <div className="flex items-center justify-end gap-2 px-[18px]"><button type="button" className="min-h-11 cursor-pointer border-0 bg-transparent text-xs font-bold text-brand-primary-hover" onClick={() => { if (searchTimer.current) clearTimeout(searchTimer.current); router.replace('/merchant/products'); }}>مسح الفلاتر والترتيب</button></div>}
      {saved && <p role="status" className="m-0 flex items-center gap-1.5 px-[18px] pb-3.5 text-[13px] font-bold text-brand-trust">تم حفظ التغييرات.</p>}
      {!isRestaurantStore && f.stockStatus && <p className="m-0 px-[18px] pb-3.5 text-xs text-brand-muted">فلتر المخزون يشمل المنتجات النشطة والمعتمدة ومتغيراتها الصالحة للبيع فقط.</p>}
      {result.isLoading ? <div className={panelState} role="status">جارٍ تحميل المنتجات…</div> : result.isError ? <div className={panelState} role="alert">
          <h2 className={stateHeading}>تعذر تحميل المنتجات</h2>
          <p>
          {result.error instanceof Error ? result.error.message : 'حاول مرة أخرى.'}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void result.refetch()}>إعادة المحاولة</Button>
          </div> : !result.data?.products.length ? <div className={panelState}>
          <h2 className={stateHeading}>لا توجد منتجات مطابقة</h2>
          <p>جرّب تغيير الفلاتر أو أضف منتجًا جديدًا.</p>
          <Button variant="secondary" size="sm" onClick={() => { if (searchTimer.current)
                clearTimeout(searchTimer.current); router.replace('/merchant/products'); }}>مسح الفلاتر</Button>
          </div> : <>

          <MerchantTable columns={isRestaurantStore ? ['المنتج', 'السعر', 'التوفر', 'الإجراءات'] : ['المنتج', 'السعر', 'المخزون', 'الظهور', 'الإجراءات']}>
          {result.data.products.map(product => {
                    const variants = product.variants || [];
                    const prices = variants.map(v => v.price);
                    const stock = isRestaurantStore ? null : stockSummary(variants);
                    return <tr role="row" key={product._id} className={rowBase}>
          <td role="cell" data-label="المنتج" className={`${cellBase} max-[900px]:col-span-2`}>
          {!!sections.data?.sections.length && <span className="mb-1 block text-xs text-brand-muted [overflow-wrap:anywhere]">
            {sections.data.sections.find(section => section._id === product.sectionId)?.name ?? 'بدون قسم'}
          </span>}
          <Link className="group flex min-h-12 min-w-0 items-center gap-3 text-inherit no-underline after:absolute after:inset-0 after:content-['']" href={editorLink(product._id)} onClick={() => queryClient.setQueryData(merchantKeys.productDetail(product._id), merchantService.mapProductItem(product))}>
          <div className="grid h-12 w-12 flex-none place-items-center overflow-hidden rounded-[8px] bg-brand-bg">
          {(product.images?.[0] || product.image) ? <Image src={productImageUrl(product.images?.[0] || product.image, 'thumbnail')} alt="" width={48} height={48} unoptimized className="h-full w-full object-cover"/> : 'س'}
          </div>
          <div className="min-w-0 leading-[1.6]">
          <strong className="[overflow-wrap:anywhere] group-hover:text-brand-primary-hover group-hover:underline">{product.title}</strong> <Pencil size={14} aria-hidden="true" className="ms-1 inline align-middle text-brand-muted"/>
          <span className="hidden max-[900px]:mt-0.5 max-[900px]:inline-flex"><Badge>{isRestaurantStore ? product.status === 'active' ? 'متاح' : 'غير متاح' : product.status === 'active' ? 'ظاهر' : 'مخفي'}</Badge></span>
          <span className="sr-only">، تعديل المنتج</span>
          </div>
          </Link>
          </td>
          <td role="cell" data-label="السعر" className={`${cellBase} ${cellLabel}`}>
          <bdi className="tabular-nums">{prices.length ? `${Math.min(...prices)}${Math.min(...prices) !== Math.max(...prices) ? ` – ${Math.max(...prices)}` : ''} ₪` : '—'}</bdi>
          </td>
          {stock && <td role="cell" data-label="المخزون" className={`${cellBase} ${cellLabel}`}>
          <div className="[&>small]:block"><span>{stock.label}</span>{stock.detail && <small className="mt-1 block text-xs text-brand-muted [overflow-wrap:anywhere]">{stock.detail}</small>}</div>
          </td>}
          <td role="cell" data-label={isRestaurantStore ? 'التوفر' : 'الظهور'} className={`${cellBase} ${isRestaurantStore ? '' : 'max-[900px]:hidden'}`}>
          <Badge>{isRestaurantStore ? product.status === 'active' ? 'متاح' : 'غير متاح' : product.status === 'active' ? 'ظاهر' : 'مخفي'}</Badge>
          </td>
          <td role="cell" data-label="الإجراءات" className={`${cellBase} relative z-[1] max-[900px]:col-span-2`}>
          <div className="flex flex-wrap gap-1.5">
          {isRestaurantStore ? <Link className="inline-flex min-h-11 items-center gap-2 rounded-[9px] border border-brand-primary bg-brand-primary px-3.5 py-2 text-[13px] font-bold text-white no-underline" href={editorLink(product._id)}><Pencil size={16} aria-hidden="true"/>إدارة الصنف</Link> :
          <Button variant="hoverPrimary" size="sm" aria-haspopup="dialog" onClick={e => { trigger.current = e.currentTarget; setSaved(false); setSelected(product); }}><Settings2 size={16} aria-hidden="true" className="shrink-0"/>تعديل المخزون<span className="sr-only"> {product.title}
          </span>
          </Button>}
          </div>
          </td>
          </tr>;
                })}
          </MerchantTable>
          <nav className="flex items-center justify-center gap-4 border-t border-brand-border p-4 text-center text-xs max-[900px]:gap-2" aria-label="صفحات المنتجات">
          <Button variant="secondary" size="sm" disabled={!result.data.pagination.hasPreviousPage} onClick={() => change({ page: String(f.page - 1) }, false)}>السابق</Button>
          <span aria-live="polite">{result.data.count} منتج مطابق · صفحة {result.data.pagination.page} من {Math.max(1, result.data.pagination.totalPages)}{result.isFetching && ' · جارٍ التحديث'}
          </span>
          <Button variant="secondary" size="sm" disabled={!result.data.pagination.hasNextPage} onClick={() => change({ page: String(f.page + 1) }, false)}>التالي</Button>
          </nav>
          </>}
    </section>}{selected && !isRestaurantStore && <InventoryDialog key={selected._id} product={selected} editorHref={editorLink(selected._id)} onClose={closeDialog} onSaved={() => setSaved(true)} onEdit={() => { router.push(editorLink(selected._id)); setSelected(null); }}/> }
          </div>;
}
export default function MerchantInventory() { return <Suspense fallback={<div role="status">جارٍ تحميل المنتجات…</div>}>
          <InventoryContent />
          </Suspense>; }
