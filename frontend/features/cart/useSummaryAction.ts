import { useEffect, useState } from 'react';

export function useSummaryAction() {
  // The summary mounts after the cart and session have loaded.
  const [button, summaryRef] = useState<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!button || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
    });
    observer.observe(button);
    return () => observer.disconnect();
  }, [button]);

  return { summaryRef, visible: Boolean(button && visible) };
}
