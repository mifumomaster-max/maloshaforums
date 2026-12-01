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
        registrations.forEach((registration) => {
          void registration.unregister();
        });
      })
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(<App />);
