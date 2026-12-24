'use client';

import { useEffect, useRef, useState } from 'react';
import { List } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import type { StoreSection } from '../utils/storeSections';

type Group = StoreSection & { products: unknown[] };

function headerHeight() {
  return document.querySelector('#root-wrapper > header')?.getBoundingClientRect().height ?? 0;
}

function motion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
}

export function StoreSectionNav({ groups }: { groups: Group[] }) {
  const bar = useRef<HTMLElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(groups[0]._id);

  useEffect(() => {
    const nav = bar.current!;
    const header = document.querySelector('#root-wrapper > header');
    const sections = groups.map(group => document.getElementById('store-section-' + group._id));
    let frame = 0;
    function update() {
      frame = 0;
      const top = headerHeight();
      const line = top + nav.offsetHeight + 24;
      const atEnd = window.scrollY > 0 && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      let current = 0;
      for (let i = 1; i < sections.length; i++) {
        if (!atEnd && (sections[i]?.getBoundingClientRect().top ?? Infinity) > line) break;
        current = i;
      }
      nav.style.top = top + 'px';
      setActive(groups[current]._id);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    const observer = new ResizeObserver(schedule);
    if (header) observer.observe(header);
    observer.observe(nav);
    sections.forEach(section => { if (section) observer.observe(section); });
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [groups]);

  useEffect(() => {
    const container = strip.current;
    const item = container?.querySelector('[aria-current="location"]');
    if (!container || !item) return;
    const view = container.getBoundingClientRect();
    const button = item.getBoundingClientRect();
    if (button.left < view.left || button.right > view.right) {
      container.scrollBy({ left: button.left + button.width / 2 - view.left - view.width / 2, behavior: motion() });
    }
  }, [active, groups]);

  function jump(id: string) {
    setOpen(false);
    requestAnimationFrame(() => {
      const section = document.getElementById('store-section-' + id);
      if (!section || !bar.current) return;
      const top = window.scrollY + section.getBoundingClientRect().top - headerHeight() - bar.current.offsetHeight - 12;
      window.scrollTo({ top, behavior: motion() });
    });
  }

  return <>
    <nav ref={bar} aria-label="أقسام المتجر" className="sticky top-0 z-30 flex items-center gap-1 rounded-2xl border border-brand-border bg-brand-surface p-1 shadow-sm">
      {groups.length > 3 && <button type="button" aria-label="جميع الأقسام" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen(true)} className="grid size-11 shrink-0 cursor-pointer place-items-center border-e border-brand-border text-brand-primary-hover">
        <List size={21} aria-hidden />
      </button>}
      <div ref={strip} className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto overscroll-x-contain">
        {groups.map(group => <a key={group._id} href={'#store-section-' + group._id}
          aria-current={active === group._id ? 'location' : undefined}
          onClick={event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            jump(group._id);
          }}
          className={'flex min-h-11 max-w-[85%] shrink-0 items-center justify-center rounded-xl px-4 text-sm font-bold no-underline transition-colors ' +
            (groups.length <= 3 ? 'flex-1 ' : '') +
            (active === group._id ? 'bg-brand-primary text-white' : 'text-brand-dark hover:bg-brand-primary-soft')}>
          <span className="truncate">{group.name}</span>
        </a>)}
      </div>
    </nav>
    <BottomSheet isOpen={open} containFocus onClose={() => setOpen(false)} title="جميع الأقسام">
      <div className="divide-y divide-brand-border">
        {groups.map(group => <button key={group._id} type="button" aria-current={active === group._id ? 'location' : undefined}
          onClick={() => jump(group._id)} className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 text-start font-bold aria-[current=location]:text-brand-primary-hover">
          <span className="[overflow-wrap:anywhere]">{group.name}</span>
          <bdi className="text-xs tabular-nums text-brand-muted">{group.products.length.toLocaleString('ar')}</bdi>
        </button>)}
      </div>
    </BottomSheet>
  </>;
}
