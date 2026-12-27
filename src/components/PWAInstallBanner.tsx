import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface PWAInstallBannerProps {
  isInstalled: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  isMobile: boolean;
  isAndroidInAppBrowser?: boolean;
  isDismissed: boolean;
  installing: boolean;
  splashReady: boolean;
  externalGuideOpen: boolean;
  onCloseExternalGuide: () => void;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onOpenInChrome?: () => void;
  onDismiss: () => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  isInstalled,
  isInstallable,
  isAndroidInAppBrowser = false,
  installing,
  splashReady,
  externalGuideOpen,
  onCloseExternalGuide,
  onInstall,
  onOpenInChrome,
  onDismiss,
  onToast,
}) => {
  const { tr } = useLanguage();
  const [bannerVisible, setBannerVisible] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState<number>(0);

  const canShowChromeHandoff = !isInstallable && isAndroidInAppBrowser && Boolean(onOpenInChrome);

  // Show banner only for native one-tap installation or Android in-app WebView handoff to Chrome
  useEffect(() => {
    if (isInstalled || !splashReady || (!isInstallable && !canShowChromeHandoff)) {
      setBannerVisible(false);
      return;
    }

    const now = Date.now();
    const delayMs = snoozedUntil > now ? snoozedUntil - now : 600;

    const timer = window.setTimeout(() => {
      setBannerVisible(true);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [isInstalled, splashReady, isInstallable, canShowChromeHandoff, snoozedUntil]);

  // Never display an "Add to Home Screen" instructional modal — close any external guide request cleanly
  useEffect(() => {
    if (externalGuideOpen) {
      onCloseExternalGuide();
    }
  }, [externalGuideOpen, onCloseExternalGuide]);

  const snoozeBrieflyAndRemind = () => {
    setBannerVisible(false);
    onDismiss();
    setSnoozedUntil(Date.now() + 30000);
  };

  const handleInstallClick = async () => {
    if (canShowChromeHandoff && onOpenInChrome) {
      onOpenInChrome();
      return;
    }
    const outcome = await onInstall();
    if (outcome === 'accepted') {
      setBannerVisible(false);
      onCloseExternalGuide();
      onToast(
        tr(
          'Malosha Forums imesakinishwa kwenye kifaa chako!',
          'Malosha Forums has been installed on your device!'
        )
      );
      return;
    }
    if (outcome === 'dismissed') {
      snoozeBrieflyAndRemind();
      return;
    }
    setBannerVisible(false);
    onCloseExternalGuide();
    onToast(
      tr(
        'Kivinjari bado kinaandaa usakinishaji wa moja kwa moja. Jaribu tena baada ya sekunde chache.',
        'Your browser is still preparing direct installation. Please try again in a few seconds.'
      )
    );
  };

  if (isInstalled || !bannerVisible) return null;

  return (
    <aside
      role="region"
      aria-label={tr('Arifa ya kusakinisha app', 'Install app notification')}
      className="fixed inset-x-3 top-[calc(var(--malosha-header-h,98px)+8px)] z-45 mx-auto max-w-md rounded-2xl border border-amber-300/60 bg-white/97 p-3 shadow-[0_14px_34px_rgba(14,38,64,0.22)] backdrop-blur-md md:right-5 md:left-auto md:w-[392px]"
    >
      <div className="flex items-center gap-3">
        <img
          src="/pwa-192x192.png"
          alt="Malosha Forums"
          className="h-11 w-11 shrink-0 rounded-xl shadow-sm ring-1 ring-slate-200"
        />

        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold text-slate-900">
            {tr('Sakinisha App ya Malosha', 'Install Malosha App')}
          </p>
          <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-slate-600">
            {canShowChromeHandoff
              ? tr(
                  'Fungua kwenye Chrome usakinishe app moja kwa moja kwenye simu yako.',
                  'Open in Chrome to install the standalone app directly on your device.'
                )
              : tr(
                  'Bonyeza Sakinisha uweke app ya Malosha moja kwa moja kwenye simu yako.',
                  'Tap Install to install Malosha Forums directly on your device.'
                )}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={installing}
            onClick={handleInstallClick}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0E2640] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#163A5F] active:scale-[0.98] disabled:opacity-60 whitespace-nowrap"
          >
            {canShowChromeHandoff ? (
              <ExternalLink className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            )}
            <span>
              {canShowChromeHandoff
                ? tr('Fungua Chrome', 'Open Chrome')
                : installing
                  ? tr('Inasakinisha...', 'Installing...')
                  : tr('Sakinisha', 'Install')}
            </span>
          </button>

          <button
            type="button"
            onClick={snoozeBrieflyAndRemind}
            aria-label={tr('Funga kwa muda', 'Remind me shortly')}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
};
