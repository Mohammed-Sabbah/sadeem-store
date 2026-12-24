'use client';

import { useRef, type ReactNode } from 'react';
import styles from './BudgetDealsSection.module.css';

export function BudgetDealsSlider({ children }: { children: ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null);
  function move(direction: 'next' | 'previous') {
    const track = trackRef.current;
    const card = track?.firstElementChild;
    if (!track || !card) return;
    const step = card.getBoundingClientRect().width + (parseFloat(getComputedStyle(track).columnGap) || 0);
    track.scrollBy({
      left: direction === 'next' ? -step : step,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  return (
    <div className={styles.slider}>
      <div
        id="budget-products"
        ref={trackRef}
        dir="rtl"
        className={styles.track}
        role="region"
        aria-roledescription="سلايدر"
        aria-label="منتجات ضمن ميزانيتك"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            move(event.key === 'ArrowLeft' ? 'next' : 'previous');
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
