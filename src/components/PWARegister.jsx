'use client';

import { useEffect, useState } from 'react';

export default function PWARegister({ buildVersion }) {
  const [waiting, setWaiting] = useState(null);
  const [reloadReady, setReloadReady] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;

    const workers = navigator.serviceWorker;
    let controller = workers.controller;
    const listeners = new AbortController();
    const { signal } = listeners;

    workers.addEventListener('controllerchange', () => {
      const previous = controller;
      controller = workers.controller;
      if (previous && controller && previous !== controller) {
        setWaiting(null);
        setReloadReady(true);
      }
    }, { signal });

    async function register() {
      try {
        const old = await workers.getRegistration('/');
        const previous = old?.active ?? old?.waiting ?? old?.installing;
        if (previous && new URL(previous.scriptURL).pathname !== '/sw.js') {
          await old.unregister();
        }
        if (signal.aborted) return;

        const registration = await workers.register(
          `/sw.js?v=${encodeURIComponent(buildVersion || 'dev')}`,
          { scope: '/', updateViaCache: 'none' }
        );
        if (signal.aborted) return;

        const showWaiting = () => {
          if (registration.waiting && workers.controller) setWaiting(registration.waiting);
        };
        const watchInstalling = () => {
          registration.installing?.addEventListener('statechange', showWaiting, { signal });
        };
        registration.addEventListener('updatefound', watchInstalling, { signal });
        watchInstalling();
        showWaiting();

        const check = () => {
          if (document.visibilityState === 'visible') void registration.update().catch(() => {});
        };
        document.addEventListener('visibilitychange', check, { signal });
        window.addEventListener('online', check, { signal });
        check();
      } catch (error) {
        console.warn('[PWA] Service worker registration failed:', error);
      }
    }

    if (document.readyState === 'complete') void register();
    else window.addEventListener('load', register, { once: true, signal });

    return () => listeners.abort();
  }, [buildVersion]);

  useEffect(() => {
    if (applying && reloadReady) window.location.reload();
    if (applying && !reloadReady) {
      const timer = setTimeout(() => setApplying(false), 8000);
      return () => clearTimeout(timer);
    }
  }, [applying, reloadReady]);

  if (!waiting && !reloadReady) return null;

  return (
    <aside className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2 text-sm text-foreground shadow-lg">
      <p role="status">{applying ? 'Installing the update…' : 'A Tasally update is available.'}</p>
      <button
        type="button"
        className="min-h-11 shrink-0 rounded-lg bg-button-primary px-4 font-semibold text-button-text"
        disabled={applying}
        onClick={() => {
          if (reloadReady) window.location.reload();
          else if (waiting) {
            setApplying(true);
            waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }}
      >
        {reloadReady ? 'Reload to update' : 'Update now'}
      </button>
    </aside>
  );
}
