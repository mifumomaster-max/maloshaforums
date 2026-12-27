import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { isFirestoreInternalAssertionError, recoverFromFirestoreAssertion } from './firebase';
import './index.css';

const ASSERTION_RELOAD_KEY = 'malosha_fs_c050_reload_at';

function triggerFirestoreAssertionRecovery(err: unknown): boolean {
  if (!isFirestoreInternalAssertionError(err)) return false;
  void recoverFromFirestoreAssertion().finally(() => {
    try {
      const last = Number(window.sessionStorage.getItem(ASSERTION_RELOAD_KEY) || '0');
      if (!Number.isFinite(last) || Date.now() - last > 20_000) {
        window.sessionStorage.setItem(ASSERTION_RELOAD_KEY, String(Date.now()));
        window.location.reload();
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
  });
  return true;
}

if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : String((reason as { message?: unknown } | null)?.message || '');
    if (message.includes('Pending promise was never set')) {
      event.preventDefault();
      return;
    }
    if (triggerFirestoreAssertionRecovery(reason || message)) {
      event.preventDefault();
    }
  });

  window.addEventListener('error', (event) => {
    if (triggerFirestoreAssertionRecovery(event.error || event.message)) {
      event.preventDefault();
    }
  });
}

if (typeof window !== 'undefined' && 'caches' in window) {
  void window.caches.delete('malosha-media-cache').catch(() => {});
  void window.caches.delete('malosha-local-images').catch(() => {});
  void window.caches.delete('malosha-shell-v3').catch(() => {});
  void window.caches.delete('malosha-static-v3').catch(() => {});
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    void navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        void reg.update().catch(() => {});
      })
      .catch((error) => {
        console.error('PWA service worker registration error:', error);
        void navigator.serviceWorker
          .register('/sw-notifications.js', { scope: '/' })
          .catch(() => {});
      });
  } else {
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        let hasPushSw = false;
        registrations.forEach((registration) => {
          const scriptUrl =
            registration.active?.scriptURL ||
            registration.waiting?.scriptURL ||
            registration.installing?.scriptURL ||
            '';
          if (scriptUrl.includes('sw-notifications.js')) {
            hasPushSw = true;
          } else {
            void registration.unregister();
          }
        });
        if (!hasPushSw) {
          void navigator.serviceWorker
            .register('/sw-notifications.js', { scope: '/' })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(<App />);
