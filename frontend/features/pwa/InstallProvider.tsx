'use client';

import { createContext, Suspense, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Copy, Download, Share, SquarePlus, X } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/button';
import { isTransactionalPath } from '@/config/siteConfig';
import { copyInstallUrl, installMode, isPublicInstallPage, publicInstallUrl } from './install';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const InstallContext = createContext<(() => void) | null>(null);
const dismissalKey = 'sadeem:install-later';
const suggestionPages = new Set(['/', '/driver', '/merchant', '/merchant/dashboard']);
const standaloneQuery = '(display-mode: standalone)';

function watchDisplayMode(update: () => void) {
  const media = window.matchMedia(standaloneQuery);
  media.addEventListener('change', update);
  return () => media.removeEventListener('change', update);
}

function displayMode() {
  return installMode(navigator, window.matchMedia(standaloneQuery).matches);
}

export function InstallProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const mode = useSyncExternalStore(watchDisplayMode, displayMode, () => 'unknown');
  const [installed, setInstalled] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [suggest, setSuggest] = useState<'waiting' | 'show' | 'dismissed'>('waiting');
  const [help, setHelp] = useState<string | null>(null);

  useEffect(() => {
    function capture(event: Event) {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    }
    function complete() {
      setInstalled(true);
      setPrompt(null);
      setHelp(null);
    }
    function interacted() {
      try {
        if (sessionStorage.getItem(dismissalKey)) return;
      } catch { /* Storage may be disabled. */ }
      setSuggest(current => current === 'waiting' ? 'show' : current);
    }
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('appinstalled', complete);
    window.addEventListener('click', interacted, { once: true });
    window.addEventListener('scroll', interacted, { once: true });
    return () => {
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', complete);
      window.removeEventListener('click', interacted);
      window.removeEventListener('scroll', interacted);
    };
  }, []);

  function dismiss() {
    setSuggest('dismissed');
    try {
      sessionStorage.setItem(dismissalKey, '1');
    } catch { /* Keep the dismissal in memory. */ }
  }

  async function install() {
    dismiss();
    const page = pathname + window.location.search;
    if (!prompt) {
      setHelp(page);
      return;
    }
    // Native install prompts can only be used once, including after cancellation.
    setPrompt(null);
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === 'accepted') setInstalled(true);
    } catch {
      if (page === window.location.pathname + window.location.search) setHelp(page);
    }
  }

  const available = !installed && mode !== 'installed' && mode !== 'unknown' && !isTransactionalPath(pathname)
    && (isPublicInstallPage(pathname) || pathname === '/account' || suggestionPages.has(pathname));
  const ios = mode === 'ios' || mode === 'safari' || mode === 'embedded-ios';
  if (help && (!available || help.split('?')[0] !== pathname)) setHelp(null);
  return (
    <InstallContext.Provider value={available ? install : null}>
      {children}
      {available && suggest === 'show' && suggestionPages.has(pathname) && (prompt || ios) && (
        <aside aria-label="تثبيت تطبيق سديم" className="peer-data-[update=available]:hidden fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] min-[801px]:bottom-5 z-40 mx-auto flex max-w-sm items-center gap-2 rounded-2xl border border-brand-border bg-white p-2 ps-4 text-brand-dark shadow-lg">
          <Download aria-hidden size={18} className="shrink-0 text-brand-primary" />
          <strong className="grow text-sm">سديم على شاشتك الرئيسية</strong>
          <button type="button" onClick={install} className="min-h-11 rounded-xl bg-brand-primary px-4 text-sm font-bold text-white">تثبيت</button>
          <button type="button" onClick={dismiss} aria-label="تأجيل التثبيت" className="grid size-11 shrink-0 place-items-center text-brand-muted">
            <X aria-hidden size={18} />
          </button>
        </aside>
      )}
      {available && help && (
        <Suspense fallback={null}>
          <InstallHelp page={help} mode={mode} close={() => setHelp(null)} />
        </Suspense>
      )}
    </InstallContext.Provider>
  );
}

function InstallHelp({ page, mode, close }: { page: string; mode: string; close: () => void }) {
  const search = useSearchParams();
  const [copy, setCopy] = useState<'copied' | 'manual' | null>(null);
  const embedded = mode.startsWith('embedded');
  const ios = mode === 'safari' || mode === 'ios';
  const browser = mode === 'embedded-ios' ? 'Safari' : mode === 'embedded-android' ? 'Chrome' : 'متصفح جهازك';
  const link = embedded ? publicInstallUrl(new URL(window.location.href),
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin) : '';

  useEffect(() => {
    if (page !== window.location.pathname + window.location.search) close();
  }, [page, search, close]);

  return (
    <BottomSheet isOpen onClose={close} size="sm" containFocus
      title={embedded ? 'خطوة بسيطة لتثبيت سديم' : ios ? 'ثبّت سديم على جهازك' : 'تثبيت تطبيق سديم'}>
      <div className="space-y-4 leading-7">
        {embedded ? (
          <>
            <p>للتثبيت، قد تحتاج تفتح سديم في {browser}.</p>
            <ol className="list-decimal space-y-2 ps-5 marker:font-bold marker:text-brand-primary">
              <li>اضغط على قائمة المتصفح أو النقاط الثلاث.</li>
              <li>اختر «فتح في المتصفح» إذا كان متاحًا.</li>
              <li>إذا ما لقيت الخيار، انسخ الرابط والصقه في شريط العنوان في {browser}.</li>
            </ol>
            <Button type="button" className="w-full" onClick={async () => setCopy(await copyInstallUrl(link))}>
              <Copy aria-hidden size={17} /> نسخ رابط الصفحة
            </Button>
            <div role="status">
              {copy === 'copied' && 'تم نسخ الرابط بنجاح'}
              {copy === 'manual' && (
                <label>تعذّر النسخ التلقائي. اضغط مطوّلًا على الرابط وانسخه يدويًا.
                  <input readOnly dir="ltr" value={link} onFocus={event => event.target.select()}
                    className="w-full rounded-xl border border-brand-border bg-brand-bg p-2 text-base" />
                </label>
              )}
            </div>
          </>
        ) : ios ? (
          <>
            <p>خلّي سديم قريب منك وضيفه لشاشتك الرئيسية.</p>
            <ol className="list-decimal space-y-2 ps-5 marker:font-bold marker:text-brand-primary">
              <li>اضغط على «مشاركة» <Share aria-hidden size={18} className="inline text-brand-primary" /> من شريط الأدوات أو قائمة الصفحة.</li>
              <li>اختر <SquarePlus aria-hidden size={18} className="inline text-brand-primary" /> «إضافة إلى الشاشة الرئيسية» <bdi>(Add to Home Screen)</bdi>.</li>
              <li>فعّل «فتح كتطبيق ويب» إذا ظهر الخيار.</li>
              <li>اضغط على «إضافة».</li>
            </ol>
            <details className="rounded-xl bg-brand-bg p-3">
              <summary className="cursor-pointer font-bold text-brand-primary">مش لاقي خيار الإضافة؟</summary>
              انزل لآخر قائمة المشاركة، واختر «تعديل الإجراءات» إذا ظهر، ثم أضف «إضافة إلى الشاشة الرئيسية».
              {mode !== 'safari' && ' إذا ما ظهر الخيار، افتح الموقع في Safari وجرّب مرة ثانية.'}
            </details>
          </>
        ) : (
          <p>افتح قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» إذا ظهر الخيار.
            {mode === 'android' && ' إذا ما ظهر، جرّب فتح الموقع في Chrome.'}</p>
        )}
        <Button type="button" variant={embedded ? 'secondary' : 'primary'} className="w-full" onClick={close}>
          {embedded ? 'متابعة التسوق' : 'تمام، فهمت'}
        </Button>
      </div>
    </BottomSheet>
  );
}

export function InstallButton({ header = false }: { header?: boolean }) {
  const install = useContext(InstallContext);
  const pathname = usePathname();
  if (!install || (header && !isPublicInstallPage(pathname))) return null;
  if (header) return (
    <button type="button" onClick={install} aria-label="تثبيت تطبيق سديم" title="تثبيت تطبيق سديم"
      className="inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-xl bg-white/15 px-2 text-xs font-bold text-white hover:bg-white/25">
      <Download aria-hidden size={18} />
      <span className="hidden min-[400px]:inline min-[550px]:hidden lg:inline">تثبيت</span>
    </button>
  );
  return (
    <button type="button" onClick={install} className="flex w-full items-center gap-3 px-4 py-3.5 text-start text-[13px] font-bold text-brand-dark hover:bg-brand-bg sm:px-5 sm:text-sm">
      <span className="grid size-9 place-items-center rounded-xl border border-brand-border bg-brand-bg text-brand-primary-hover">
        <Download aria-hidden size={17} />
      </span>
      تثبيت تطبيق سديم
    </button>
  );
}
