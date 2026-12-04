import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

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
    }
  });
}

if (typeof window !== 'undefined' && 'caches' in window) {
  void window.caches.delete('malosha-media-cache').catch(() => {});
  void window.caches.delete('malosha-local-images').catch(() => {});
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    registerSW({
      immediate: true,
      onRegisterError(error) {
        console.error('PWA service worker registration error:', error);
      },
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
