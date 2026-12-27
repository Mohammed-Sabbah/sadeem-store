export const homeSettled = 'sadeem:home-settled';

// The shell survives /launch -> /. Never wait indefinitely for the catalog,
// and start immediately on direct visits to driver, merchant and other routes.
export function schedulePwaStartup(start: () => void) {
  const path = window.location.pathname;
  if (path !== '/' && path !== '/launch') {
    start();
    return () => {};
  }

  let finished = false;
  let idle: number | undefined;
  const deadline = window.setTimeout(run, 4000);
  function cancel() {
    finished = true;
    window.clearTimeout(deadline);
    if (idle !== undefined) window.cancelIdleCallback(idle);
    window.removeEventListener(homeSettled, ready);
    document.removeEventListener('visibilitychange', visibilityChanged);
  }
  function run() {
    if (finished) return;
    cancel();
    start();
  }
  function visibilityChanged() {
    if (document.hidden) run();
  }
  function ready() {
    if (typeof window.requestIdleCallback === 'function') {
      idle = window.requestIdleCallback(run, { timeout: 750 });
    } else {
      run();
    }
  }
  window.addEventListener(homeSettled, ready, { once: true });
  document.addEventListener('visibilitychange', visibilityChanged);
  return cancel;
}
