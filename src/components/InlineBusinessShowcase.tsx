import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Phone,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { BusinessAd } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  deriveCloudinaryVideoThumbnail,
  optimizeCloudinaryPhotoUrl,
  optimizeCloudinaryVideoPlaybackUrl,
} from '../services/cloudinaryService';

interface InlineBusinessShowcaseProps {
  ads: BusinessAd[];
  isAdmin: boolean;
  onClose: () => void;
  className?: string;
}

function formatContactHref(raw: string): string | null {
  const clean = raw.trim();
  if (!clean) return null;
  if (clean.startsWith('https://') || clean.startsWith('http://')) return clean;
  const digits = clean.replace(/[^0-9+]/g, '');
  if (digits.length >= 7) {
    return `tel:${digits}`;
  }
  return null;
}

export const InlineBusinessShowcase: React.FC<InlineBusinessShowcaseProps> = ({
  ads,
  isAdmin,
  onClose,
  className = 'mt-3',
}) => {
  const { tr } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (activeIndex >= ads.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, ads.length]);

  const currentAd = ads[activeIndex] || null;

  return (
    <div
      className={`overflow-hidden rounded-xl border border-amber-300/90 bg-gradient-to-br from-[#FFFDF7] via-white to-[#FFF7E6] shadow-sm ${className}`}
    >
      {/* Inline Header */}
      <div className="flex items-center justify-between gap-2 border-b border-amber-200/80 bg-gradient-to-r from-[#0E2640] via-[#15365A] to-[#1D4E89] px-3.5 py-2.5 text-white">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-[#0E2640] shadow-xs">
            <Store className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-extrabold tracking-wide uppercase">
                {tr('Biashara & Huduma · Mmiliki', 'Featured Business · Owner')}
              </span>
              {ads.length > 1 && (
                <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200 tabular-nums">
                  {activeIndex + 1}/{ads.length}
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={tr('Funga tangazo la biashara', 'Close business showcase')}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/25"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {!currentAd ? (
        <div className="p-4 text-center text-xs text-slate-600">
          <p className="font-semibold text-slate-800">
            {tr('Hakuna tangazo la biashara lililowekwa kwa sasa.', 'No business ads published yet.')}
          </p>
          {isAdmin && (
            <p className="mt-1 text-[11px] text-slate-500">
              {tr(
                'Fungua kichupo cha Wasifu (Profile) kisha sehemu ya "Matangazo ya Biashara Kijiweni" kuongeza picha, video, link au maelezo ya biashara.',
                'Open your Owner Profile -> "Business Ads Showcase" to add photos, videos, links, and business details.'
              )}
            </p>
          )}
        </div>
      ) : (
        <div className="p-3.5 sm:p-4">
          {/* Multiple Businesses Switcher Bar */}
          {ads.length > 1 && (
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-amber-100 pb-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                {ads.map((item, idx) => (
                  <button
                    key={item.adId}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      idx === activeIndex
                        ? 'bg-[#0E2640] text-amber-300 shadow-xs'
                        : 'border border-amber-200 bg-white text-slate-700 hover:bg-amber-50'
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
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-200 bg-white text-slate-700 hover:bg-amber-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % ads.length)}
                  aria-label={tr('Biashara inayofuata', 'Next business')}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-200 bg-white text-slate-700 hover:bg-amber-50"
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {/* Video + Photo Media */}
            {(currentAd.videoUrl || currentAd.imageUrl) && (
              <div
                className={`grid gap-2.5 ${
                  currentAd.videoUrl && currentAd.imageUrl ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {currentAd.videoUrl && (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                    <video
                      key={currentAd.adId + currentAd.videoUrl}
                      src={optimizeCloudinaryVideoPlaybackUrl(currentAd.videoUrl)}
                      poster={currentAd.imageUrl || deriveCloudinaryVideoThumbnail(currentAd.videoUrl) || undefined}
                      controls
                      playsInline
                      preload="metadata"
                      className="max-h-72 w-full object-contain"
                    />
                  </div>
                )}

                {currentAd.imageUrl && (
                  <div className="overflow-hidden rounded-xl border border-amber-200/80 bg-slate-100">
                    <img
                      src={optimizeCloudinaryPhotoUrl(currentAd.imageUrl)}
                      alt={currentAd.title}
                      loading="lazy"
                      className="max-h-72 w-full object-cover"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Text & Details */}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {currentAd.badgeLabel && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-900">
                    <Sparkles className="h-3 w-3 text-amber-700" aria-hidden="true" />
                    <span>{currentAd.badgeLabel}</span>
                  </span>
                )}
                <h3 className="font-display text-base font-bold text-[#0E2640] sm:text-lg">
                  {currentAd.title}
                </h3>
              </div>

              {currentAd.description && (
                <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-700">
                  {currentAd.description}
                </p>
              )}
            </div>

            {/* Action Link & Contact Buttons */}
            {(currentAd.linkUrl || currentAd.contactInfo) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {currentAd.linkUrl && (
                  <a
                    href={currentAd.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-4 py-2 text-xs font-bold text-amber-300 shadow-xs transition-colors hover:bg-[#163A5F]"
                  >
                    <span>
                      {currentAd.ctaLabel.trim() || tr('Tembelea Biashara', 'Visit Business')}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}

                {currentAd.contactInfo && (() => {
                  const contactHref = formatContactHref(currentAd.contactInfo);
                  if (contactHref) {
                    return (
                      <a
                        href={contactHref}
                        target={contactHref.startsWith('http') ? '_blank' : undefined}
                        rel={contactHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100"
                      >
                        <Phone className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span>{currentAd.contactInfo}</span>
                      </a>
                    );
                  }
                  return (
                    <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
                      <Phone className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span>{currentAd.contactInfo}</span>
                    </span>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
