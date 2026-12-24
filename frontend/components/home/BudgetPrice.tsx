'use client';

import { useLayoutEffect, useRef } from 'react';
import styles from './BudgetDealsSection.module.css';

export function BudgetPrice({ price, varies }: { price: number; varies: boolean }) {
  const containerRef = useRef<HTMLElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const text = textRef.current;
    if (!container || !text) return;
    let active = true;
    const fit = () => {
      if (!active || container.clientWidth === 0) return;
      text.style.fontSize = '1em';
      const naturalWidth = text.getBoundingClientRect().width;
      if (naturalWidth > container.clientWidth) {
        text.style.fontSize = `${Math.max(0, container.clientWidth - 1) / naturalWidth}em`;
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    void document.fonts.ready.then(fit);
    document.fonts.addEventListener('loadingdone', fit);
    return () => {
      active = false;
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', fit);
    };
  }, [price, varies]);

  return (
    <b ref={containerRef} className={styles.amount}>
      <span ref={textRef} className={styles.priceText}>
        {varies && <span className={styles.priceLabel}>من </span>}
        <bdi>{price.toLocaleString('en-US')} <span className={styles.priceLabel}>₪</span></bdi>
      </span>
    </b>
  );
}
