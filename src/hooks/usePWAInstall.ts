import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __deferredPWAPrompt?: BeforeInstallPromptEvent | null;
  }
}

const MALOSHA_PWA_INSTALLED_KEY = 'malosha_pwa_installed_v1';

function readPersistedInstalledFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MALOSHA_PWA_INSTALLED_KEY) === '1';
  } catch {
    return false;
  }
}

function writePersistedInstalledFlag(installed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (installed) {
      window.localStorage.setItem(MALOSHA_PWA_INSTALLED_KEY, '1');
    } else {
      window.localStorage.removeItem(MALOSHA_PWA_INSTALLED_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneDisplay =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches;
  const iosStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const androidTwa =
    typeof document !== 'undefined' && document.referrer.startsWith('android-app://');
  return standaloneDisplay || iosStandalone || androidTwa;
}

function checkIsIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isLegacyIOS = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' &&
    typeof window.navigator.maxTouchPoints === 'number' &&
    window.navigator.maxTouchPoints > 1;
  return isLegacyIOS || isIPadOS;
}

function checkIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return /android|iphone|ipad|ipod|mobile/i.test(window.navigator.userAgent);
}

function checkIsAndroidInAppBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  if (!/android/i.test(ua)) return false;
  return (
    /; wv\)/i.test(ua) ||
    /\b(FBAN|FBAV|Instagram|WhatsApp|Telegram|Line|MicroMessenger)\b/i.test(ua)
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.__deferredPWAPrompt || null;
  });
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return checkStandalone();
  });
  const [isIOS] = useState<boolean>(() => checkIsIOS());
  const [isMobile] = useState<boolean>(() => checkIsMobile());
  const [isAndroidInAppBrowser] = useState<boolean>(() => checkIsAndroidInAppBrowser());
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (checkStandalone()) {
      writePersistedInstalledFlag(true);
      setIsInstalled(true);
    } else if (readPersistedInstalledFlag()) {
      writePersistedInstalledFlag(false);
    }

    const syncFromWindow = () => {
      if (window.__deferredPWAPrompt) {
        writePersistedInstalledFlag(false);
        setIsInstalled(false);
        setDeferredPrompt(window.__deferredPWAPrompt);
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__deferredPWAPrompt = promptEvent;
      writePersistedInstalledFlag(false);
      setIsInstalled(false);
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      writePersistedInstalledFlag(true);
      setIsInstalled(true);
      setDeferredPrompt(null);
      window.__deferredPWAPrompt = null;
      window.dispatchEvent(new CustomEvent('malosha-pwa-installed'));
    };

    const handleCustomInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = (e: MediaQueryListEvent) => {
      if (e.matches || checkStandalone()) {
        writePersistedInstalledFlag(true);
        setIsInstalled(true);
      }
    };

    // Immediately sync in case beforeinstallprompt fired during hydration
    syncFromWindow();

    window.addEventListener('malosha-pwa-prompt-ready', syncFromWindow);
    window.addEventListener('malosha-pwa-installed', handleCustomInstalled);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery.addEventListener('change', handleDisplayChange);

    return () => {
      window.removeEventListener('malosha-pwa-prompt-ready', syncFromWindow);
      window.removeEventListener('malosha-pwa-installed', handleCustomInstalled);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery.removeEventListener('change', handleDisplayChange);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    let promptEvent = deferredPrompt || window.__deferredPWAPrompt;

    if (promptEvent) {
      try {
        const promptPromise = promptEvent.prompt();
        setInstalling(true);
        await promptPromise;
        const { outcome } = await promptEvent.userChoice;
        // BeforeInstallPromptEvent is single-use regardless of outcome — always clear it
        setDeferredPrompt(null);
        window.__deferredPWAPrompt = null;
        if (outcome === 'accepted') {
          writePersistedInstalledFlag(true);
          setIsInstalled(true);
          window.dispatchEvent(new CustomEvent('malosha-pwa-installed'));
        }
        return outcome;
      } catch {
        setDeferredPrompt(null);
        window.__deferredPWAPrompt = null;
        return 'unavailable';
      } finally {
        setInstalling(false);
      }
    }

    // Brief wait only if the browser is still finishing installability check
    if (typeof window !== 'undefined') {
      promptEvent = await new Promise<BeforeInstallPromptEvent | null>((resolve) => {
        let settled = false;
        const finish = (ev: BeforeInstallPromptEvent | null) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          window.removeEventListener('malosha-pwa-prompt-ready', onReady);
          resolve(ev);
        };
        const onReady = () => finish(window.__deferredPWAPrompt || null);
        const timer = window.setTimeout(() => finish(window.__deferredPWAPrompt || null), 500);
        window.addEventListener('malosha-pwa-prompt-ready', onReady, { once: true });
      });
    }

    if (!promptEvent) return 'unavailable';

    setInstalling(true);
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      setDeferredPrompt(null);
      window.__deferredPWAPrompt = null;
      if (outcome === 'accepted') {
        writePersistedInstalledFlag(true);
        setIsInstalled(true);
        window.dispatchEvent(new CustomEvent('malosha-pwa-installed'));
      }
      return outcome;
    } catch {
      setDeferredPrompt(null);
      window.__deferredPWAPrompt = null;
      return 'unavailable';
    } finally {
      setInstalling(false);
    }
  }, [deferredPrompt]);

  const openInChrome = useCallback(() => {
    if (typeof window === 'undefined') return;
    const hostAndPath = `${window.location.host}${window.location.pathname}${window.location.search}`;
    window.location.href = `intent://${hostAndPath}#Intent;scheme=https;package=com.android.chrome;end`;
  }, []);

  const dismissPrompt = useCallback(() => {
    // No permanent dismissal: banner component handles brief snooze and reminds again until installed
  }, []);

  const hasPromptReady = Boolean(
    deferredPrompt || (typeof window !== 'undefined' && window.__deferredPWAPrompt)
  );

  return {
    isInstallable: hasPromptReady,
    isInstalled,
    isIOS,
    isMobile,
    isAndroidInAppBrowser,
    isDismissed: false,
    installing,
    install,
    openInChrome,
    dismissPrompt,
  };
}
