'use client';

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Download, Share, X } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';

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
  if (window.matchMedia(standaloneQuery).matches || (navigator as Navigator & { standalone?: boolean }).standalone) {
    return 'installed';
  }
  const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return appleMobile ? 'ios' : 'browser';
}

export function InstallProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const mode = useSyncExternalStore(watchDisplayMode, displayMode, () => 'unknown');
  const [installed, setInstalled] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [suggest, setSuggest] = useState<'waiting' | 'show' | 'dismissed'>('waiting');
  const [help, setHelp] = useState(false);

  useEffect(() => {
    function capture(event: Event) {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    }
    function complete() {
      setInstalled(true);
      setPrompt(null);
      setHelp(false);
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
    if (!prompt) {
      setHelp(true);
      return;
    }
    // Native install prompts can only be used once, including after cancellation.
    setPrompt(null);
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === 'accepted') setInstalled(true);
    } catch {
      setHelp(true);
    }
  }

  const available = !installed && mode !== 'installed' && mode !== 'unknown';
  return (
    <InstallContext.Provider value={available ? install : null}>
      {children}
      {available && suggest === 'show' && suggestionPages.has(pathname) && (prompt || mode === 'ios') && (
        <aside aria-label="تثبيت تطبيق سديم" className="peer-data-[update=available]:hidden fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] min-[801px]:bottom-5 z-40 mx-auto flex max-w-sm items-center gap-2 rounded-2xl border border-brand-border bg-white p-2 ps-4 text-brand-dark shadow-lg">
          <Download aria-hidden size={18} className="shrink-0 text-brand-primary" />
          <strong className="grow text-sm">سديم على شاشتك الرئيسية</strong>
          <button type="button" onClick={install} className="min-h-11 rounded-xl bg-brand-primary px-4 text-sm font-bold text-white">تثبيت</button>
          <button type="button" onClick={dismiss} aria-label="تأجيل التثبيت" className="grid size-11 shrink-0 place-items-center text-brand-muted">
            <X aria-hidden size={18} />
          </button>
        </aside>
      )}
      <BottomSheet isOpen={help} onClose={() => setHelp(false)} title="تثبيت تطبيق سديم" size="sm" containFocus>
        {mode === 'ios' ? (
          <ol className="list-decimal space-y-3 ps-5 text-sm leading-7">
            <li>افتح سديم في Safari.</li>
            <li>اضغط على «مشاركة» <Share aria-hidden size={17} className="inline" /> من شريط الأدوات أو قائمة المزيد.</li>
            <li>اختر «إضافة إلى الشاشة الرئيسية».</li>
            <li>فعّل «فتح كتطبيق ويب» إذا ظهر، ثم اضغط على «إضافة».</li>
          </ol>
        ) : (
          <p className="text-sm leading-7">افتح قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». إذا لم يظهر الخيار، تأكد من أن سديم غير مثبّت أو جرّب فتح الموقع في Chrome أو Edge.</p>
        )}
      </BottomSheet>
    </InstallContext.Provider>
  );
}

export function InstallButton() {
  const install = useContext(InstallContext);
  if (!install) return null;
  return (
    <button type="button" onClick={install} className="flex w-full items-center gap-3 px-4 py-3.5 text-start text-[13px] font-bold text-brand-dark hover:bg-brand-bg sm:px-5 sm:text-sm">
      <span className="grid size-9 place-items-center rounded-xl border border-brand-border bg-brand-bg text-brand-primary-hover">
        <Download aria-hidden size={17} />
      </span>
      تثبيت تطبيق سديم
    </button>
  );
}
