import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
  Phone,
  Store,
  X,
} from 'lucide-react';
import { BusinessAd } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  deriveCloudinaryVideoThumbnail,
  optimizeCloudinaryUrl,
  optimizeCloudinaryVideoPlaybackUrl,
} from '../services/cloudinaryService';
import { BusinessPosterStage } from './BusinessPosterStage';
import {
  downloadBusinessPhotoHd,
  downloadBusinessPosterHd,
  formatContactHref,
  formatWhatsappHref,
} from '../utils/businessPosterExport';

interface InlineBusinessShowcaseProps {
  ads: BusinessAd[];
  isAdmin: boolean;
  onClose: () => void;
  className?: string;
}

export const InlineBusinessShowcase: React.FC<InlineBusinessShowcaseProps> = ({
  ads,
  isAdmin,
  onClose,
  className = 'mt-3',
}) => {
  const { tr } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);
  const [savingPoster, setSavingPoster] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string>('');

  useEffect(() => {
    if (activeIndex >= ads.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, ads.length]);

  const currentAd = ads[activeIndex] || null;

  useEffect(() => {
    setSaveNotice('');
  }, [currentAd?.adId, currentAd?.imageUrl, currentAd?.logoImageUrl]);

  const handleSavePoster = async () => {
    if (!currentAd || savingPoster) return;
    setSavingPoster(true);
    setSaveNotice('');
    try {
      const mode = await downloadBusinessPosterHd(currentAd);
      setSaveNotice(
        mode === 'poster'
          ? tr('Poster (HD) imehifadhiwa kwenye kifaa chako!', 'HD Business Poster saved!')
          : tr('Picha (HD) imehifadhiwa!', 'HD photo saved!')
      );
    } catch {
      setSaveNotice(tr('Imeshindwa kuhifadhi poster.', 'Failed to save poster.'));
    } finally {
      setSavingPoster(false);
    }
  };

  const handleSaveRawPhoto = async () => {
    if (!currentAd?.imageUrl || savingPhoto) return;
    setSavingPhoto(true);
    setSaveNotice('');
    try {
      await downloadBusinessPhotoHd(currentAd.imageUrl, currentAd.title);
      setSaveNotice(tr('Picha kamili (HD) imehifadhiwa!', 'Full HD photo saved!'));
    } catch {
      setSaveNotice(tr('Imeshindwa kupakua picha.', 'Failed to save photo.'));
    } finally {
      setSavingPhoto(false);
    }
  };

  const whatsappHref = currentAd
    ? formatWhatsappHref(currentAd.whatsappNumber || '', currentAd.title)
    : null;
  const contactHref = currentAd?.contactInfo ? formatContactHref(currentAd.contactInfo) : null;

  return (
    <section
      aria-label={tr('Poster ya Biashara', 'Commercial Business Poster')}
      className={`overflow-hidden rounded-2xl border border-slate-200 bg-[#FAFBFD] shadow-md ${className}`}
    >
      {/* Quiet Top Control Strip */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#091A30] px-3.5 py-2.5 text-white sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-[#091A30]">
            <Store className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-200">
            <span className="truncate whitespace-nowrap">
              {tr('Tangazo Rasmi la Biashara', 'Featured Commercial Poster')}
            </span>
            {ads.length > 1 && (
              <>
                <span aria-hidden="true" className="text-slate-500">
                  ·
                </span>
                <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums whitespace-nowrap">
                  {activeIndex + 1}/{ads.length}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {currentAd && (
            <button
              type="button"
              disabled={savingPoster}
              onClick={() => void handleSavePoster()}
              title={tr('Hifadhi Poster ya Kibiashara (HD)', 'Save HD Poster')}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition-colors hover:bg-amber-400/25 disabled:opacity-60 whitespace-nowrap"
            >
              {savingPoster ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{tr('Hifadhi Poster (HD)', 'Save Poster HD')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Funga tangazo la biashara', 'Close business showcase')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!currentAd ? (
        <div className="p-6 text-center text-xs text-slate-600">
          <p className="font-semibold text-slate-900">
            {tr('Hakuna tangazo la biashara lililowekwa kwa sasa.', 'No business ads published yet.')}
          </p>
          {isAdmin && (
            <p className="mt-1.5 text-[11px] text-slate-500">
              {tr(
                'Fungua kichupo cha Wasifu (Profile) kisha "Matangazo ya Biashara" kuandaa poster ya picha full, nembo ya duara, video na WhatsApp.',
                'Open your Owner Profile -> "Business Ads Showcase" to build a commercial poster with full photo, circle logo, video, and WhatsApp.'
              )}
            </p>
          )}
        </div>
      ) : (
        <div>
          {/* Multiple Businesses Switcher Bar */}
          {ads.length > 1 && (
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2 sm:px-4">
              <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                {ads.map((item, idx) => (
                  <button
                    key={item.adId}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                      idx === activeIndex
                        ? 'bg-[#091A30] text-amber-300'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}. {item.title.slice(0, 22)}
                    {item.title.length > 22 ? '…' : ''}
                  </button>
                ))}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => (prev - 1 + ads.length) % ads.length)}
                  aria-label={tr('Biashara iliyotangulia', 'Previous business')}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % ads.length)}
                  aria-label={tr('Biashara inayofuata', 'Next business')}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          <BusinessPosterStage
            data={currentAd}
            renderVideo={
              currentAd.videoUrl ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                  <video
                    key={currentAd.adId + currentAd.videoUrl}
                    src={optimizeCloudinaryVideoPlaybackUrl(currentAd.videoUrl)}
                    poster={
                      currentAd.imageUrl ||
                      deriveCloudinaryVideoThumbnail(currentAd.videoUrl) ||
                      undefined
                    }
                    controls
                    playsInline
                    preload="metadata"
                    className="max-h-[460px] w-full object-contain"
                  />
                </div>
              ) : undefined
            }
          />

          {saveNotice && (
            <p className="px-4 pb-3 text-xs font-semibold text-emerald-700 sm:px-6" role="status">
              {saveNotice}
            </p>
          )}

          {/* Commercial Conversion Action Footer (WhatsApp + Link + Call + Download HD) */}
          {(whatsappHref || currentAd.linkUrl || currentAd.contactInfo || currentAd.imageUrl) && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-100/75 px-4 py-3.5 sm:px-6">
              <div className="flex flex-wrap items-center gap-2">
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#128C7E] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#0F766A] whitespace-nowrap"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{tr('Chat WhatsApp Sasa', 'WhatsApp Now')}</span>
                  </a>
                )}

                {currentAd.linkUrl && (
                  <a
                    href={currentAd.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#091A30] px-4 py-2 text-xs font-bold text-amber-300 shadow-xs transition-colors hover:bg-[#143054] whitespace-nowrap"
                  >
                    <span>
                      {currentAd.ctaLabel.trim() || tr('Tembelea Biashara', 'Visit Business')}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                )}

                {currentAd.contactInfo &&
                  (contactHref ? (
                    <a
                      href={contactHref}
                      target={contactHref.startsWith('http') ? '_blank' : undefined}
                      rel={contactHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#091A30]" aria-hidden="true" />
                      <span>{currentAd.contactInfo}</span>
                    </a>
                  ) : (
                    <span className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap">
                      <Phone className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span>{currentAd.contactInfo}</span>
                    </span>
                  ))}
              </div>

              {currentAd.imageUrl && (
                <button
                  type="button"
                  disabled={savingPhoto}
                  onClick={() => void handleSaveRawPhoto()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                >
                  {savingPhoto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#091A30]" aria-hidden="true" />
                  ) : (
                    <Download className="h-3.5 w-3.5 text-[#091A30]" aria-hidden="true" />
                  )}
                  <span>{tr('Pakua Picha (HD)', 'Save Photo HD')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
