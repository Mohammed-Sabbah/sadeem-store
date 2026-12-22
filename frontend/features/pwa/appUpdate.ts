export const checkInterval = 30 * 60 * 1000;

export async function fetchVersion(): Promise<string> {
  const response = await fetch('/app-version', {
    cache: 'no-store',
    credentials: 'omit',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Version unavailable');
  const data = await response.json();
  if (typeof data?.version !== 'string' || !data.version) throw new Error('Invalid version');
  return data.version;
}

// A frontend-only release does not change sw.js and needs only a page reload.
export async function activateWaitingWorker(worker?: ServiceWorker | null) {
  if (!worker || worker.state === 'activated') return;
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => finish(false), 10000);
    function finish(success: boolean) {
      clearTimeout(timeout);
      worker!.removeEventListener('statechange', changed);
      if (success) resolve();
      else reject(new Error('Worker activation failed'));
    }
    function changed() {
      if (worker!.state === 'activated') finish(true);
      if (worker!.state === 'redundant') finish(false);
    }
    worker.addEventListener('statechange', changed);
    worker.postMessage({ type: 'SKIP_WAITING' });
  });
}
