import React, { useRef, useState } from 'react';
import { Bell, Calendar, Eye, Info, Move, Sparkles, X } from 'lucide-react';
import {
  HeaderAnimationSpeed,
  HeaderLetterDecor,
  HeaderPeopleScene,
  HeaderStickerItem,
  HeaderStickerKind,
  HeaderThemeSettings,
} from '../types';
import { optimizeCloudinaryUrl } from '../services/cloudinaryService';
import {
  resolveHeaderAccentBackground,
  resolveHeaderFontClass,
} from '../utils/headerThemePresets';

function speedScale(speed: HeaderAnimationSpeed): number {
  if (speed === 'calm') return 1.45;
  if (speed === 'lively') return 0.65;
  return 1;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(10, 30, 51, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const HeaderBackgroundBackdrop: React.FC<{ theme: HeaderThemeSettings }> = ({ theme }) => {
  if (!theme.enabled || !theme.backgroundImageUrl) return null;
  const imgSrc = optimizeCloudinaryUrl(theme.backgroundImageUrl, 1600);
  const posClass =
    theme.backgroundImagePosition === 'top'
      ? 'object-top'
      : theme.backgroundImagePosition === 'bottom'
        ? 'object-bottom'
        : 'object-center';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <img
        src={imgSrc}
        alt=""
        decoding="async"
        referrerPolicy="no-referrer"
        style={{
          opacity: Math.max(0.1, Math.min(1, theme.backgroundImageOpacity / 100)),
          filter: theme.backgroundImageBlur > 0 ? `blur(${theme.backgroundImageBlur}px)` : undefined,
          transform: theme.backgroundImageBlur > 0 ? 'scale(1.06)' : undefined,
        }}
        className={`h-full w-full object-cover ${posClass}`}
      />
      <div
        style={{
          backgroundColor: `rgba(6, 15, 28, ${Math.max(0, Math.min(0.92, theme.backgroundScrimOpacity / 100))})`,
        }}
        className="absolute inset-0"
      />
    </div>
  );
};

const SNOW_SEEDS = [6, 14, 22, 31, 39, 48, 57, 66, 74, 83, 91, 96];
const CONFETTI_COLORS = ['#FBBF24', '#38BDF8', '#F43F5E', '#34D399', '#A78BFA', '#FB923C'];
const STAR_POSITIONS = [
  { left: '6%', top: '18%', size: 11, delay: '0s' },
  { left: '15%', top: '58%', size: 8, delay: '0.7s' },
  { left: '27%', top: '24%', size: 12, delay: '1.3s' },
  { left: '42%', top: '14%', size: 9, delay: '0.4s' },
  { left: '58%', top: '20%', size: 10, delay: '1.8s' },
  { left: '72%', top: '62%', size: 11, delay: '0.9s' },
  { left: '84%', top: '22%', size: 13, delay: '1.5s' },
  { left: '93%', top: '50%', size: 9, delay: '0.2s' },
];
const FIREWORK_CENTERS = [
  { left: '14%', top: '34%', color: '#FDE047', delay: '0s' },
  { left: '82%', top: '32%', color: '#38BDF8', delay: '1.1s' },
  { left: '48%', top: '22%', color: '#FB7185', delay: '2.0s' },
  { left: '29%', top: '68%', color: '#34D399', delay: '1.6s' },
  { left: '68%', top: '64%', color: '#FBBF24', delay: '0.6s' },
];

export const HeaderAmbientEffects: React.FC<{ theme: HeaderThemeSettings }> = ({ theme }) => {
  if (!theme.enabled || theme.animationEffect === 'none') return null;

  const mult = speedScale(theme.animationSpeed);
  const countLimit = theme.animationIntensity === 1 ? 5 : theme.animationIntensity === 2 ? 8 : 12;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {theme.animationEffect === 'aurora' && (
        <>
          <div
            style={{
              ['--hdr-dur' as string]: `${9 * mult}s`,
              background: `radial-gradient(ellipse at 25% 40%, ${hexToRgba(theme.accentColor || '#38BDF8', 0.38)} 0%, transparent 65%)`,
            }}
            className="animate-malosha-hdr-aurora absolute -inset-x-16 -top-6 h-32 blur-xl"
          />
          <div
            style={{
              ['--hdr-dur' as string]: `${11 * mult}s`,
              animationDelay: '1.8s',
              background: `radial-gradient(ellipse at 75% 60%, ${hexToRgba(theme.kickerColor || '#FDE68A', 0.28)} 0%, transparent 65%)`,
            }}
            className="animate-malosha-hdr-aurora absolute -inset-x-12 bottom-0 h-28 blur-xl"
          />
        </>
      )}

      {theme.animationEffect === 'flag_wave' && (
        <>
          <div
            style={{
              ['--hdr-dur' as string]: `${6.5 * mult}s`,
              background:
                'linear-gradient(90deg, transparent 0%, rgba(30,181,58,0.16) 28%, rgba(252,209,22,0.22) 50%, rgba(0,163,221,0.18) 72%, transparent 100%)',
            }}
            className="animate-malosha-hdr-flag-wave absolute inset-y-0 w-1/2"
          />
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#1EB53A] via-[#FCD116] to-[#00A3DD] opacity-75" />
        </>
      )}

      {theme.animationEffect === 'snow' &&
        SNOW_SEEDS.slice(0, countLimit).map((leftPct, idx) => (
          <span
            key={`snow-${idx}`}
            style={{
              left: `${leftPct}%`,
              top: '-8px',
              width: idx % 3 === 0 ? '6px' : '4px',
              height: idx % 3 === 0 ? '6px' : '4px',
              ['--hdr-dur' as string]: `${(4.2 + (idx % 4) * 0.7) * mult}s`,
              animationDelay: `${(idx * 0.45) % 3.5}s`,
            }}
            className="animate-malosha-hdr-snow absolute rounded-full bg-white/85 shadow-[0_0_6px_rgba(255,255,255,0.8)]"
          />
        ))}

      {theme.animationEffect === 'confetti' &&
        SNOW_SEEDS.slice(0, countLimit).map((leftPct, idx) => (
          <span
            key={`conf-${idx}`}
            style={{
              left: `${leftPct}%`,
              top: '-10px',
              width: idx % 2 === 0 ? '7px' : '5px',
              height: idx % 2 === 0 ? '4px' : '8px',
              backgroundColor: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
              ['--hdr-dur' as string]: `${(3.8 + (idx % 3) * 0.8) * mult}s`,
              animationDelay: `${(idx * 0.4) % 3.2}s`,
            }}
            className="animate-malosha-hdr-confetti absolute rounded-[1px]"
          />
        ))}

      {(theme.animationEffect === 'stars' || theme.animationEffect === 'sparkles') &&
        STAR_POSITIONS.slice(0, Math.min(STAR_POSITIONS.length, countLimit)).map((star, idx) => (
          <svg
            key={`star-${idx}`}
            width={star.size}
            height={star.size}
            viewBox="0 0 24 24"
            fill="none"
            style={{
              left: star.left,
              top: star.top,
              ['--hdr-dur' as string]: `${(2.3 + (idx % 3) * 0.5) * mult}s`,
              animationDelay: star.delay,
            }}
            className="animate-malosha-hdr-twinkle absolute"
          >
            <path
              d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z"
              fill={
                theme.animationEffect === 'sparkles'
                  ? theme.kickerColor || '#FDE68A'
                  : '#FEF08A'
              }
            />
          </svg>
        ))}

      {theme.animationEffect === 'fireworks' &&
        FIREWORK_CENTERS.slice(0, theme.animationIntensity === 1 ? 2 : theme.animationIntensity === 2 ? 3 : 5).map(
          (fw, idx) => (
            <svg
              key={`fw-${idx}`}
              width="34"
              height="34"
              viewBox="0 0 36 36"
              fill="none"
              style={{
                left: fw.left,
                top: fw.top,
                ['--hdr-dur' as string]: `${(2.9 + (idx % 2) * 0.6) * mult}s`,
                animationDelay: fw.delay,
              }}
              className="animate-malosha-hdr-firework absolute -translate-x-1/2 -translate-y-1/2"
            >
              <circle cx="18" cy="18" r="2.2" fill={fw.color} />
              <path
                d="M18 3v6M18 27v6M3 18h6M27 18h6M7.4 7.4l4.2 4.2M24.4 24.4l4.2 4.2M28.6 7.4l-4.2 4.2M11.6 24.4l-4.2 4.2"
                stroke={fw.color}
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          )
        )}
    </div>
  );
};

export const HeaderLetterTopper: React.FC<{ decor: HeaderLetterDecor; accentColor: string }> = ({
  decor,
  accentColor,
}) => {
  if (decor === 'none') return null;

  if (decor === 'santa_hat') {
    return (
      <svg
        width="16"
        height="13"
        viewBox="0 0 20 16"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute -top-[9px] -left-[3px] -rotate-12"
      >
        <path d="M4 12C5 5 11 2 16 5L14 12H4Z" fill="#DC2626" />
        <rect x="2.5" y="11" width="13" height="3.2" rx="1.6" fill="#FFFFFF" />
        <circle cx="16.5" cy="5" r="2.2" fill="#FFFFFF" />
      </svg>
    );
  }

  if (decor === 'party_hat') {
    return (
      <svg
        width="15"
        height="14"
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute -top-[11px] left-1/2 -translate-x-1/2 rotate-6"
      >
        <path d="M9 2L15 15H3L9 2Z" fill={accentColor || '#FBBF24'} />
        <path d="M6.2 9L12.8 10.5M4.8 12.2L13.8 13.5" stroke="#FB7185" strokeWidth="1.5" />
        <circle cx="9" cy="2" r="2" fill="#38BDF8" />
      </svg>
    );
  }

  if (decor === 'star_crown') {
    return (
      <svg
        width="15"
        height="12"
        viewBox="0 0 20 14"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute -top-[9px] left-1/2 -translate-x-1/2"
      >
        <path
          d="M2 12L4 4L8 8L10 2L12 8L16 4L18 12H2Z"
          fill="#FACC15"
          stroke="#FEF08A"
          strokeWidth="1"
        />
      </svg>
    );
  }

  if (decor === 'mini_flag') {
    return (
      <svg
        width="16"
        height="14"
        viewBox="0 0 18 16"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute -top-[10px] left-[2px]"
      >
        <line x1="2" y1="2" x2="2" y2="15" stroke="#E2E8F0" strokeWidth="1.5" />
        <rect x="2.5" y="2" width="12" height="8" rx="1" fill="#1EB53A" />
        <path d="M2.5 10L14.5 2" stroke="#FCD116" strokeWidth="2.4" />
        <path d="M2.5 10L14.5 2" stroke="#0F172A" strokeWidth="1.1" />
      </svg>
    );
  }

  if (decor === 'lantern_hang') {
    return (
      <svg
        width="12"
        height="15"
        viewBox="0 0 14 18"
        fill="none"
        aria-hidden="true"
        className="animate-malosha-hdr-lantern-sway pointer-events-none absolute -bottom-[11px] left-1/2 -translate-x-1/2"
      >
        <line x1="7" y1="0" x2="7" y2="4" stroke="#FDE047" strokeWidth="1.2" />
        <rect x="3.5" y="4" width="7" height="9" rx="3" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.1" />
        <circle cx="7" cy="8.5" r="1.5" fill="#FEF9C3" />
      </svg>
    );
  }

  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="animate-malosha-hdr-twinkle pointer-events-none absolute -top-[9px] -right-[5px]"
    >
      <path d="M12 2L14.3 9.7L22 12L14.3 14.3L12 22L9.7 14.3L2 12L9.7 9.7L12 2Z" fill="#FDE047" />
    </svg>
  );
};

export const HeaderWordmarkDoodle: React.FC<{
  theme: HeaderThemeSettings;
  compact?: boolean;
  onClickWordmark?: () => void;
}> = ({ theme, compact = false, onClickWordmark }) => {
  if (
    theme.enabled &&
    theme.wordmarkDoodleStyle === 'custom_image' &&
    theme.customDoodleLogoUrl
  ) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <img
          src={optimizeCloudinaryUrl(theme.customDoodleLogoUrl, 480)}
          alt={theme.wordmarkCustomText || 'Malosha Forums'}
          referrerPolicy="no-referrer"
          className={`${compact ? 'h-7' : 'h-8 sm:h-9'} w-auto max-w-[165px] rounded-lg object-contain`}
        />
      </span>
    );
  }

  const label = (theme.enabled && theme.wordmarkCustomText.trim()) || 'Malosha Forums';
  const useDoodleMode = theme.enabled && theme.wordmarkDoodleStyle !== 'classic';

  if (!useDoodleMode) {
    return (
      <span
        style={{ color: theme.enabled ? theme.textColor || '#FFFFFF' : '#FFFFFF' }}
        className={`font-display font-bold tracking-tight ${
          compact ? 'text-[15px] sm:text-lg' : 'text-[15.5px] sm:text-xl'
        }`}
      >
        {label}
      </span>
    );
  }

  const animClass =
    theme.wordmarkAnimation === 'wave'
      ? 'animate-malosha-hdr-doodle-wave'
      : theme.wordmarkAnimation === 'bounce'
        ? 'animate-malosha-hdr-doodle-bounce'
        : theme.wordmarkAnimation === 'swing'
          ? 'animate-malosha-hdr-doodle-swing'
          : '';

  const chars = Array.from(label);
  const firstWordLen = label.indexOf(' ') === -1 ? chars.length : label.indexOf(' ');
  let colorCursor = 0;

  return (
    <span
      onClick={onClickWordmark}
      className={`relative inline-flex items-center whitespace-nowrap font-display font-extrabold tracking-tight ${
        compact ? 'text-[15.5px] sm:text-lg' : 'text-[16px] sm:text-xl'
      }`}
    >
      {chars.map((ch, idx) => {
        if (ch === ' ') {
          return (
            <span key={`sp-${idx}`} className="inline-block w-1.5" aria-hidden="true">
              {' '}
            </span>
          );
        }

        const cIdx = colorCursor++;
        const paletteColor =
          theme.letterColors[cIdx % Math.max(1, theme.letterColors.length)] ||
          theme.textColor ||
          '#FFFFFF';

        const letterColor =
          theme.wordmarkDoodleStyle === 'neon_gold'
            ? '#FDE68A'
            : paletteColor;

        const hasPrimaryTopper = idx === 0 && theme.letterDecor !== 'none';
        const hasSecondaryTopper =
          theme.letterDecor !== 'none' &&
          firstWordLen >= 5 &&
          idx === firstWordLen - 1 &&
          (theme.letterDecor === 'lantern_hang' ||
            theme.letterDecor === 'spark_halo' ||
            theme.letterDecor === 'star_crown');

        return (
          <span
            key={`ch-${idx}`}
            style={{
              color: letterColor,
              animationDelay: animClass ? `${(idx % 7) * 85}ms` : undefined,
              textShadow:
                theme.wordmarkDoodleStyle === 'neon_gold'
                  ? `0 0 10px ${hexToRgba(theme.accentColor || '#FBBF24', 0.85)}, 0 2px 4px rgba(0,0,0,0.45)`
                  : '0 2px 4px rgba(0,0,0,0.35)',
            }}
            className={`relative inline-block transition-transform duration-150 hover:-translate-y-0.5 ${animClass}`}
          >
            {hasPrimaryTopper && (
              <HeaderLetterTopper decor={theme.letterDecor} accentColor={theme.accentColor} />
            )}
            {hasSecondaryTopper && (
              <HeaderLetterTopper decor={theme.letterDecor} accentColor={theme.accentColor} />
            )}
            {ch}
          </span>
        );
      })}
      {(theme.doodleStoryTitle || theme.doodleStoryBody) && (
        <span
          aria-hidden="true"
          title={theme.doodleStoryTitle || 'Doodle Info'}
          className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/15 text-amber-200 ring-1 ring-white/25"
        >
          <Info className="h-2.5 w-2.5" />
        </span>
      )}
    </span>
  );
};

export const HeaderStickerIllustration: React.FC<{ kind: HeaderStickerKind; size?: number }> = ({
  kind,
  size = 32,
}) => {
  switch (kind) {
    case 'firework':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <circle cx="20" cy="20" r="3.5" fill="#FEF08A" />
          <path
            d="M20 4V12M20 28V36M4 20H12M28 20H36M8.5 8.5L14 14M26 26L31.5 31.5M31.5 8.5L26 14M14 26L8.5 31.5"
            stroke="#FBBF24"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="20" cy="4" r="2" fill="#FB7185" />
          <circle cx="36" cy="20" r="2" fill="#38BDF8" />
          <circle cx="8.5" cy="8.5" r="2" fill="#34D399" />
          <circle cx="31.5" cy="31.5" r="2" fill="#A78BFA" />
        </svg>
      );
    case 'christmas_tree':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path d="M20 3L21.5 6.5L25 7L22.3 9.2L23 12.5L20 10.6L17 12.5L17.7 9.2L15 7L18.5 6.5L20 3Z" fill="#FACC15" />
          <path d="M20 10L30 22H10L20 10Z" fill="#16A34A" />
          <path d="M20 16L33 30H7L20 16Z" fill="#15803D" />
          <rect x="17.5" y="30" width="5" height="6" rx="1" fill="#92400E" />
          <circle cx="17" cy="21" r="1.6" fill="#F87171" />
          <circle cx="24" cy="25" r="1.6" fill="#FACC15" />
          <circle cx="14" cy="27" r="1.6" fill="#38BDF8" />
        </svg>
      );
    case 'santa_gift':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <rect x="7" y="15" width="26" height="20" rx="3" fill="#DC2626" />
          <rect x="5" y="12" width="30" height="6" rx="2" fill="#EF4444" />
          <rect x="17.5" y="12" width="5" height="23" fill="#FACC15" />
          <path d="M20 12C15 6 11 9 14 12H20ZM20 12C25 6 29 9 26 12H20Z" fill="#FDE047" />
        </svg>
      );
    case 'crescent_lantern':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path d="M19 6a10 10 0 1 0 10.5 13.5A8 8 0 0 1 19 6Z" fill="#FDE047" />
          <line x1="29" y1="4" x2="29" y2="11" stroke="#FEF08A" strokeWidth="1.5" />
          <rect x="24" y="11" width="10" height="14" rx="4" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.5" />
          <circle cx="29" cy="18" r="2.2" fill="#FEF9C3" />
          <circle cx="26" cy="9" r="1.4" fill="#FDE047" />
        </svg>
      );
    case 'tz_flag':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <line x1="6" y1="6" x2="6" y2="35" stroke="#E2E8F0" strokeWidth="2.4" strokeLinecap="round" />
          <clipPath id="tzFlagClip">
            <rect x="7" y="7" width="27" height="18" rx="2.5" />
          </clipPath>
          <g clipPath="url(#tzFlagClip)">
            <rect x="7" y="7" width="27" height="18" fill="#1EB53A" />
            <path d="M7 25L34 7V25H7Z" fill="#00A3DD" />
            <path d="M5 27L36 5" stroke="#FCD116" strokeWidth="7" />
            <path d="M5 27L36 5" stroke="#0F172A" strokeWidth="4.2" />
          </g>
        </svg>
      );
    case 'balloon_cluster':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <ellipse cx="14" cy="14" rx="7" ry="9" fill="#FB7185" />
          <ellipse cx="26" cy="12" rx="7" ry="9" fill="#38BDF8" />
          <ellipse cx="20" cy="18" rx="6.5" ry="8.5" fill="#FACC15" />
          <path d="M14 23C14 28 18 32 18 36M26 21C25 27 21 31 21 36M20 26.5V36" stroke="#E2E8F0" strokeWidth="1.3" />
        </svg>
      );
    case 'confetti_popper':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path d="M8 32L14 14L26 26L8 32Z" fill="#F59E0B" />
          <path d="M12 20L20 28" stroke="#FFFFFF" strokeWidth="2.2" />
          <circle cx="24" cy="10" r="2" fill="#38BDF8" />
          <circle cx="31" cy="15" r="2" fill="#FB7185" />
          <rect x="27" y="7" width="4" height="4" rx="1" fill="#34D399" />
          <path d="M18 11L21 6M28 21L34 20" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'crown':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path d="M5 29L8 12L15 19L20 8L25 19L32 12L35 29H5Z" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.5" />
          <rect x="6" y="30" width="28" height="4" rx="2" fill="#D97706" />
          <circle cx="20" cy="8" r="2.2" fill="#FEF9C3" />
        </svg>
      );
    case 'dove_peace':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path d="M9 22C12 14 20 13 24 18C26 12 31 9 34 11C31 15 30 22 25 26C19 30 11 28 7 24L9 22Z" fill="#FFFFFF" />
          <circle cx="29" cy="13" r="1.3" fill="#0E2640" />
          <path d="M33 13L36 14" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M32 16C34 18 35 20 33 22" stroke="#22C55E" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'star_burst':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path d="M20 3L23.8 14.2L35 18L23.8 21.8L20 33L16.2 21.8L5 18L16.2 14.2L20 3Z" fill="#FDE047" />
          <circle cx="20" cy="18" r="4" fill="#FFFFFF" />
        </svg>
      );
    case 'trophy':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path d="M12 9H28V18C28 22.4 24.4 26 20 26C15.6 26 12 22.4 12 18V9Z" fill="#FACC15" />
          <path d="M12 11H7C7 16 9 18 12 18M28 11H33C33 16 31 18 28 18" stroke="#FDE047" strokeWidth="2.2" />
          <rect x="18" y="26" width="4" height="6" fill="#D97706" />
          <rect x="13" y="32" width="14" height="4" rx="1.5" fill="#B45309" />
        </svg>
      );
    case 'heart_spark':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path d="M20 33C20 33 7 24.5 7 15.5C7 11.4 10.2 8.5 14 8.5C16.5 8.5 18.8 9.8 20 11.8C21.2 9.8 23.5 8.5 26 8.5C29.8 8.5 33 11.4 33 15.5C33 24.5 20 33 20 33Z" fill="#F43F5E" />
          <path d="M31 7L32 10L35 11L32 12L31 15L30 12L27 11L30 10L31 7Z" fill="#FDE047" />
        </svg>
      );
    case 'people_cheer':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <circle cx="13" cy="12" r="3.6" fill="#FDE68A" />
          <path d="M6 31C6.5 22.5 9.2 18.5 13 18.5C16.8 18.5 19.5 22.5 20 31H6Z" fill="#38BDF8" />
          <path d="M8 21L3 13M18 21L22 14" stroke="#FDE68A" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="27" cy="13" r="3.4" fill="#FCD34D" />
          <path d="M20.5 31C21 23 23.5 19.5 27 19.5C30.5 19.5 33 23 33.5 31H20.5Z" fill="#F59E0B" />
          <path d="M22.5 22L19 15M31.5 22L36 14" stroke="#FCD34D" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'graduation':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path d="M20 9L36 16L20 23L4 16L20 9Z" fill="#1E293B" stroke="#FACC15" strokeWidth="1.5" />
          <path d="M11 19.5V26.5C11 26.5 15 30 20 30C25 30 29 26.5 29 26.5V19.5" fill="#0F172A" />
          <line x1="33" y1="17" x2="33" y2="28" stroke="#FACC15" strokeWidth="2" />
          <circle cx="33" cy="29" r="2.2" fill="#FDE047" />
        </svg>
      );
  }
};

export const HeaderStickersOverlay: React.FC<{
  stickers: HeaderStickerItem[];
  editable?: boolean;
  selectedStickerId?: string | null;
  onSelectSticker?: (id: string | null) => void;
  onMoveSticker?: (id: string, xPct: number, yPct: number) => void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
}> = ({
  stickers,
  editable = false,
  selectedStickerId = null,
  onSelectSticker,
  onMoveSticker,
  containerRef,
}) => {
  const dragStateRef = useRef<{ id: string } | null>(null);

  if (!stickers || stickers.length === 0) return null;

  const updatePointerPos = (clientX: number, clientY: number) => {
    const active = dragStateRef.current;
    const box = containerRef?.current?.getBoundingClientRect();
    if (!active || !box || !onMoveSticker || box.width <= 0 || box.height <= 0) return;
    const xPct = Math.max(2, Math.min(98, Math.round(((clientX - box.left) / box.width) * 100)));
    const yPct = Math.max(8, Math.min(92, Math.round(((clientY - box.top) / box.height) * 100)));
    onMoveSticker(active.id, xPct, yPct);
  };

  return (
    <div
      className={
        editable
          ? 'absolute inset-0 z-20 overflow-hidden'
          : 'pointer-events-none absolute inset-0 z-10 overflow-hidden'
      }
      onPointerMove={(e) => {
        if (editable && dragStateRef.current) {
          updatePointerPos(e.clientX, e.clientY);
        }
      }}
      onPointerUp={() => {
        dragStateRef.current = null;
      }}
      onPointerCancel={() => {
        dragStateRef.current = null;
      }}
    >
      {stickers.map((stk) => {
        const motionClass =
          stk.motion === 'float'
            ? 'animate-malosha-hdr-sticker-float'
            : stk.motion === 'sway'
              ? 'animate-malosha-hdr-lantern-sway'
              : stk.motion === 'pulse'
                ? 'animate-malosha-hdr-sticker-pulse'
                : '';

        const isSelected = editable && selectedStickerId === stk.id;

        return (
          <div
            key={stk.id}
            style={{
              left: `${stk.xPct}%`,
              top: `${stk.yPct}%`,
              transform: `translate(-50%, -50%) rotate(${stk.rotationDeg}deg) scale(${stk.scalePct / 100})`,
            }}
            onPointerDown={(e) => {
              if (!editable) return;
              e.stopPropagation();
              (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
              dragStateRef.current = { id: stk.id };
              onSelectSticker?.(stk.id);
            }}
            className={`absolute select-none ${
              editable
                ? `touch-none cursor-grab active:cursor-grabbing rounded-xl p-1 transition-shadow ${
                    isSelected
                      ? 'ring-2 ring-amber-400 bg-white/15 shadow-lg'
                      : 'hover:ring-1 hover:ring-white/60'
                  }`
                : 'pointer-events-none'
            }`}
          >
            <div className={motionClass}>
              <HeaderStickerIllustration kind={stk.kind} size={34} />
            </div>
            {isSelected && (
              <span className="pointer-events-none absolute -top-2 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[#0E2640] shadow">
                <Move className="h-2.5 w-2.5" />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const HeaderMarqueeBar: React.FC<{ theme: HeaderThemeSettings }> = ({ theme }) => {
  if (!theme.enabled || !theme.marqueeEnabled || !theme.marqueeText.trim()) return null;
  const text = theme.marqueeText.trim();
  return (
    <div
      style={{
        backgroundColor: hexToRgba(theme.topStripBgFrom || '#061322', 0.92),
        color: theme.kickerColor || '#FDE68A',
      }}
      className="relative z-10 overflow-hidden border-t border-white/10 py-1 text-[11px] font-semibold"
    >
      <div className="animate-malosha-hdr-marquee flex w-max items-center gap-10 whitespace-nowrap px-4">
        <span>{text}</span>
        <span aria-hidden="true">·</span>
        <span aria-hidden="true">{text}</span>
        <span aria-hidden="true">·</span>
        <span aria-hidden="true">{text}</span>
      </div>
    </div>
  );
};

interface PeopleStageProps {
  scene: HeaderPeopleScene;
  welcomeLabel: string;
  textColor: string;
  accentColor: string;
  speed: HeaderAnimationSpeed;
}

export const HeaderPeopleStage: React.FC<PeopleStageProps> = ({
  scene,
  welcomeLabel,
  textColor,
  accentColor,
  speed,
}) => {
  const mult = speedScale(speed);
  const durStyle = { ['--hdr-dur' as string]: `${1.85 * mult}s` };

  if (scene === 'handshake') {
    return (
      <div className="relative mx-auto mt-0.5 flex h-[24px] w-full max-w-[320px] items-center justify-center overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <svg
            width="34"
            height="24"
            viewBox="0 0 36 26"
            fill="none"
            className="animate-malosha-youth-left -mr-2 will-change-transform"
          >
            <circle cx="13" cy="6.2" r="3.4" fill="#FDE68A" />
            <path d="M9.7 5.5C10.2 3.2 12.6 2.3 15 3.1C16 3.5 16.4 4.4 16.4 5.2C14.3 4.4 11.7 4.4 9.7 5.5Z" fill="#0F172A" />
            <path d="M6.8 22C7.2 14.5 9.8 11.2 13.4 11.2C16.8 11.2 18.8 13.6 19.4 22H6.8Z" fill="#38BDF8" />
            <path d="M16.8 13.8L31.5 14.8" stroke="#FDE68A" strokeWidth="2.8" strokeLinecap="round" />
          </svg>

          <div className="animate-malosha-handshake-clasp relative z-10 flex items-center justify-center">
            <span className="h-3 w-3 rounded-full bg-amber-300/35 blur-[2px]" />
            <span className="absolute h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.95)]" />
          </div>

          <svg
            width="34"
            height="24"
            viewBox="0 0 36 26"
            fill="none"
            className="animate-malosha-youth-right -ml-2 will-change-transform"
          >
            <circle cx="23" cy="6.2" r="3.4" fill="#FCD34D" />
            <path d="M19.5 5.4C19.8 3.1 22.3 2.2 24.8 3C26.1 3.5 26.6 4.5 26.4 5.4C24.4 4.5 21.7 4.5 19.5 5.4Z" fill="#1E293B" />
            <path d="M16.6 22C17.2 13.6 19.2 11.2 22.6 11.2C26.2 11.2 28.8 14.5 29.2 22H16.6Z" fill="#F59E0B" />
            <path d="M19.2 13.8L4.5 14.8" stroke="#FCD34D" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
        </div>

        <div className="animate-malosha-welcome-name relative z-10 flex max-w-full items-center justify-center gap-1.5 px-2 will-change-transform">
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]"
            aria-hidden="true"
          />
          <span
            style={{ color: textColor }}
            className="truncate text-[11.5px] font-bold tracking-tight sm:text-xs"
          >
            {welcomeLabel}
          </span>
        </div>
      </div>
    );
  }

  if (scene === 'none') {
    return (
      <div className="mx-auto mt-0.5 flex h-[22px] max-w-[360px] items-center justify-center gap-1.5 px-2">
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]"
          aria-hidden="true"
        />
        <span
          style={{ color: textColor }}
          className="truncate text-[11.5px] font-bold tracking-tight sm:text-xs"
        >
          {welcomeLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="relative mx-auto mt-0.5 flex h-[26px] w-full max-w-[420px] items-center justify-center gap-2.5 overflow-hidden px-2">
      {scene === 'celebrating' && (
        <svg
          width="36"
          height="24"
          viewBox="0 0 36 24"
          fill="none"
          style={durStyle}
          aria-hidden="true"
          className="animate-malosha-hdr-people-cheer shrink-0"
        >
          <circle cx="11" cy="6.2" r="3" fill="#FDE68A" />
          <path d="M5 22c.5-6.4 2.8-9.2 6-9.2s5.5 2.8 6 9.2H5Z" fill="#38BDF8" />
          <path d="M6.5 14L2.5 7.5M15.5 14l4-6.5" stroke="#FDE68A" strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="25" cy="7.2" r="2.8" fill="#FCD34D" />
          <path d="M19.5 22c.4-5.8 2.4-8.4 5.5-8.4s5.1 2.6 5.5 8.4h-11Z" fill={accentColor || '#F59E0B'} />
          <path d="M21 14.5l-3.2-6M29 14.5l3.5-6" stroke="#FCD34D" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      )}

      {scene === 'greeting_pair' && (
        <svg
          width="32"
          height="24"
          viewBox="0 0 32 24"
          fill="none"
          style={durStyle}
          aria-hidden="true"
          className="animate-malosha-hdr-people-cheer shrink-0"
        >
          <circle cx="11" cy="6.5" r="3.1" fill="#FDE68A" />
          <path d="M5.5 22c.4-6.2 2.6-9 5.5-9s5.1 2.8 5.5 9h-11Z" fill="#F43F5E" />
          <path d="M15.5 15l5.5-3.2" stroke="#FDE68A" strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="24" cy="7" r="2.9" fill="#FCD34D" />
          <path d="M19 22c.4-5.5 2.3-8.2 5-8.2s4.6 2.7 5 8.2H19Z" fill="#22C55E" />
        </svg>
      )}

      {scene === 'national_parade' && (
        <svg
          width="34"
          height="24"
          viewBox="0 0 34 24"
          fill="none"
          style={durStyle}
          aria-hidden="true"
          className="animate-malosha-hdr-people-cheer shrink-0"
        >
          <rect x="2" y="3" width="12" height="8" rx="1.2" fill="#1EB53A" />
          <path d="M2 11L14 3" stroke="#FCD116" strokeWidth="2.4" />
          <path d="M2 11L14 3" stroke="#0F172A" strokeWidth="1.2" />
          <line x1="2.5" y1="3" x2="2.5" y2="22" stroke="#E2E8F0" strokeWidth="1.6" />
          <circle cx="22" cy="6.5" r="3" fill="#FDE68A" />
          <path d="M16.5 22c.4-6 2.5-8.8 5.5-8.8s5.1 2.8 5.5 8.8h-11Z" fill="#0EA5E9" />
          <path d="M26 14l4.5-6" stroke="#FDE68A" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )}

      {scene === 'lanterns_people' && (
        <svg
          width="32"
          height="24"
          viewBox="0 0 32 24"
          fill="none"
          style={{ ['--hdr-dur' as string]: `${3 * mult}s` }}
          aria-hidden="true"
          className="animate-malosha-hdr-lantern-sway shrink-0"
        >
          <line x1="10" y1="0" x2="10" y2="5" stroke="#FDE047" strokeWidth="1.2" />
          <rect x="6.5" y="5" width="7" height="10" rx="3" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.2" />
          <circle cx="10" cy="10" r="1.6" fill="#FEF9C3" />
          <circle cx="23" cy="8.5" r="2.8" fill="#FDE68A" />
          <path d="M18 22c.4-5.2 2.2-7.5 5-7.5s4.6 2.3 5 7.5H18Z" fill="#10B981" />
        </svg>
      )}

      <div className="flex min-w-0 items-center justify-center gap-1.5">
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]"
          aria-hidden="true"
        />
        <span
          style={{ color: textColor }}
          className="truncate text-[11.5px] font-bold tracking-tight sm:text-xs"
        >
          {welcomeLabel}
        </span>
      </div>

      {scene === 'celebrating' && (
        <svg
          width="32"
          height="24"
          viewBox="0 0 32 24"
          fill="none"
          style={{ ['--hdr-dur' as string]: `${2.1 * mult}s` }}
          aria-hidden="true"
          className="animate-malosha-hdr-people-cheer-alt hidden shrink-0 min-[380px]:block"
        >
          <circle cx="16" cy="6.5" r="3" fill="#FCD34D" />
          <path d="M10 22c.5-6.2 2.7-9 6-9s5.5 2.8 6 9H10Z" fill="#A78BFA" />
          <path d="M11.5 14l-4-6.5M20.5 14l4-6.5" stroke="#FCD34D" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )}

      {scene === 'greeting_pair' && (
        <svg
          width="28"
          height="24"
          viewBox="0 0 28 24"
          fill="none"
          style={{ ['--hdr-dur' as string]: `${2.1 * mult}s` }}
          aria-hidden="true"
          className="animate-malosha-hdr-people-cheer-alt hidden shrink-0 min-[380px]:block"
        >
          <circle cx="14" cy="6.5" r="3" fill="#FDE68A" />
          <path d="M8.5 22c.4-6 2.5-8.8 5.5-8.8s5.1 2.8 5.5 8.8h-11Z" fill={accentColor || '#F59E0B'} />
          <path d="M9.5 14.5l-4.5-4" stroke="#FDE68A" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )}

      {scene === 'national_parade' && (
        <svg
          width="32"
          height="24"
          viewBox="0 0 32 24"
          fill="none"
          style={{ ['--hdr-dur' as string]: `${2.1 * mult}s` }}
          aria-hidden="true"
          className="animate-malosha-hdr-people-cheer-alt hidden shrink-0 min-[380px]:block"
        >
          <circle cx="10" cy="6.5" r="3" fill="#FCD34D" />
          <path d="M4.5 22c.4-6 2.5-8.8 5.5-8.8s5.1 2.8 5.5 8.8h-11Z" fill="#1EB53A" />
          <rect x="18" y="3" width="11" height="7.5" rx="1.2" fill="#00A3DD" />
          <line x1="18" y1="3" x2="18" y2="22" stroke="#E2E8F0" strokeWidth="1.6" />
        </svg>
      )}

      {scene === 'lanterns_people' && (
        <svg
          width="30"
          height="24"
          viewBox="0 0 30 24"
          fill="none"
          style={{ ['--hdr-dur' as string]: `${3.3 * mult}s` }}
          aria-hidden="true"
          className="animate-malosha-hdr-lantern-sway hidden shrink-0 min-[380px]:block"
        >
          <path
            d="M17 4.5a6.5 6.5 0 1 0 6.5 9.2A5.3 5.3 0 0 1 17 4.5Z"
            fill="#FDE047"
          />
          <circle cx="23" cy="6" r="1.4" fill="#FEF08A" />
          <circle cx="9" cy="9" r="2.7" fill="#FCD34D" />
          <path d="M4.5 22c.4-5 2.1-7.2 4.5-7.2s4.1 2.2 4.5 7.2h-9Z" fill="#0EA5E9" />
        </svg>
      )}
    </div>
  );
};

export const HeaderPreviewCanvas: React.FC<{
  theme: HeaderThemeSettings;
  userDisplayName: string;
  lang: 'sw' | 'en';
  viewportMode: 'desktop' | 'mobile';
  selectedStickerId?: string | null;
  onSelectSticker?: (id: string | null) => void;
  onMoveSticker?: (id: string, xPct: number, yPct: number) => void;
}> = ({
  theme,
  userDisplayName,
  lang,
  viewportMode,
  selectedStickerId = null,
  onSelectSticker,
  onMoveSticker,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [storyOpen, setStoryOpen] = useState(false);

  const fontClass = resolveHeaderFontClass(theme.fontStyle);
  const accentBg = resolveHeaderAccentBackground(theme.accentStyle, theme.accentColor);

  const welcomePrefix = lang === 'en' ? theme.welcomePrefixEn : theme.welcomePrefixSw;
  const displayPerson = userDisplayName.trim() || (lang === 'en' ? 'Member' : 'Mwanachama');
  const welcomeLine = `${welcomePrefix} ${displayPerson}`;

  const mainBgStyle =
    theme.surfaceStyle === 'solid'
      ? { backgroundColor: theme.mainBgVia }
      : theme.surfaceStyle === 'glass'
        ? {
            backgroundImage: `linear-gradient(180deg, ${hexToRgba(theme.mainBgFrom, 0.84)} 0%, ${hexToRgba(theme.mainBgVia, 0.8)} 52%, ${hexToRgba(theme.mainBgTo, 0.86)} 100%)`,
          }
        : {
            backgroundImage: `linear-gradient(180deg, ${theme.mainBgFrom} 0%, ${theme.mainBgVia} 52%, ${theme.mainBgTo} 100%)`,
          };

  const topStripStyle =
    theme.surfaceStyle === 'solid'
      ? { backgroundColor: theme.topStripBgVia }
      : {
          backgroundImage: `linear-gradient(90deg, ${theme.topStripBgFrom} 0%, ${theme.topStripBgVia} 50%, ${theme.topStripBgTo} 100%)`,
        };

  const isCompact = theme.layoutStyle === 'compact';
  const navSampleLinks =
    lang === 'en'
      ? ['Kijiweni', 'Video', 'Opportunities', 'Articles', 'Mchat', 'Mpoll']
      : ['Kijiweni', 'Video', 'Fursa', 'Makala', 'Mchat', 'Mpoll'];

  const sampleDate = new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  return (
    <div
      className={`relative mx-auto transition-all duration-300 ${
        viewportMode === 'mobile' ? 'max-w-[390px]' : 'w-full'
      }`}
    >
      <div
        ref={stageRef}
        onClick={() => onSelectSticker?.(null)}
        style={{
          ...mainBgStyle,
          color: theme.textColor,
          borderColor: hexToRgba(theme.borderColor || '#FFFFFF', 0.16),
        }}
        className={`relative overflow-hidden rounded-2xl border shadow-[0_12px_36px_rgba(10,25,47,0.28)] ${
          theme.surfaceStyle === 'glass' ? 'backdrop-blur-md' : ''
        } ${fontClass}`}
      >
        <HeaderBackgroundBackdrop theme={theme} />
        <HeaderAmbientEffects theme={theme} />
        {theme.enabled && (
          <HeaderStickersOverlay
            stickers={theme.stickers}
            editable={Boolean(onMoveSticker)}
            selectedStickerId={selectedStickerId}
            onSelectSticker={onSelectSticker}
            onMoveSticker={onMoveSticker}
            containerRef={stageRef}
          />
        )}

        {/* Top Accent Line */}
        {theme.accentStyle !== 'none' && (
          <div
            style={{ backgroundImage: accentBg }}
            className={theme.layoutStyle === 'editorial_luxe' ? 'relative z-10 h-[4px] w-full' : 'relative z-10 h-[3px] w-full'}
          />
        )}

        {/* Top Festive / Welcome Strip */}
        <div
          style={theme.backgroundImageUrl ? undefined : topStripStyle}
          className={`relative z-10 border-b border-white/10 px-3 text-center ${
            isCompact ? 'py-0.5' : 'py-1.5'
          } ${theme.backgroundImageUrl ? 'bg-black/25' : ''}`}
        >
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {theme.occasionBadgeText && (
              <span
                style={{
                  backgroundColor: hexToRgba(theme.accentColor || '#F59E0B', 0.22),
                  borderColor: hexToRgba(theme.kickerColor || '#FCD34D', 0.55),
                  color: theme.kickerColor || '#FDE68A',
                }}
                className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-black tracking-wider uppercase"
              >
                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                <span>{theme.occasionBadgeText}</span>
              </span>
            )}
            <p
              style={{ color: theme.kickerColor || '#FCD34D' }}
              className="text-[10.5px] font-extrabold tracking-[0.14em] uppercase sm:text-[11.5px]"
            >
              {theme.topKickerText || 'Welcome to Malosha Forums'}
            </p>
          </div>

          {!isCompact && theme.taglineText && (
            <p
              style={{ color: hexToRgba(theme.textColor || '#FFFFFF', 0.88) }}
              className="mx-auto mt-0.5 max-w-2xl truncate text-[10.5px] font-medium"
            >
              {theme.taglineText}
            </p>
          )}

          <HeaderPeopleStage
            scene={theme.peopleScene}
            welcomeLabel={welcomeLine}
            textColor={theme.textColor}
            accentColor={theme.accentColor}
            speed={theme.animationSpeed}
          />
        </div>

        {/* Main Navigation Preview Bar */}
        <div
          className={`relative z-10 mx-auto flex items-center justify-between gap-2 px-3 sm:px-5 ${
            isCompact ? 'h-[48px]' : 'h-[58px]'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (theme.doodleStoryTitle || theme.doodleStoryBody) {
                setStoryOpen((prev) => !prev);
              }
            }}
            className="flex items-center gap-2 shrink-0 text-left focus:outline-none"
          >
            {theme.wordmarkDoodleStyle !== 'custom_image' && (
              <span
                style={{
                  background: `linear-gradient(135deg, ${theme.accentColor || '#F59E0B'}, #D97706)`,
                  boxShadow: theme.brandMarkGlow
                    ? `0 0 14px ${hexToRgba(theme.accentColor || '#F59E0B', 0.72)}`
                    : undefined,
                }}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-white ring-1 ring-white/25"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 6.5C4 5.12 5.12 4 6.5 4h11C18.88 4 20 5.12 20 6.5v7.5c0 1.38-1.12 2.5-2.5 2.5H10l-4.5 3.5V16.5H6.5C5.12 16.5 4 15.38 4 14V6.5Z"
                    fill="currentColor"
                  />
                  <circle cx="9" cy="10.25" r="1.25" fill="#0E2640" />
                  <circle cx="12" cy="10.25" r="1.25" fill="#0E2640" />
                  <circle cx="15" cy="10.25" r="1.25" fill="#0E2640" />
                </svg>
              </span>
            )}
            <HeaderWordmarkDoodle theme={theme} compact={isCompact} />
          </button>

          {viewportMode === 'desktop' && (
            <div className="hidden md:flex items-center gap-3 text-xs font-semibold">
              {navSampleLinks.map((lbl, idx) => (
                <span
                  key={lbl}
                  style={
                    idx === 0
                      ? {
                          color: theme.textColor,
                          borderBottom: `2px solid ${theme.accentColor || '#F59E0B'}`,
                        }
                      : { color: hexToRgba(theme.textColor || '#FFFFFF', 0.82) }
                  }
                  className="px-1.5 py-1 whitespace-nowrap"
                >
                  {lbl}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10">
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E11D48] px-1 text-[9px] font-bold text-white">
                3
              </span>
            </span>
            <span
              style={{ borderColor: hexToRgba(theme.accentColor || '#F59E0B', 0.65) }}
              className="flex h-8 w-8 items-center justify-center rounded-full border-2 bg-white/15 text-xs font-extrabold"
            >
              {displayPerson.slice(0, 1).toUpperCase()}
            </span>
          </div>
        </div>

        {/* Scrolling Marquee Ticker */}
        <HeaderMarqueeBar theme={theme} />

        {/* Bottom Date Strip */}
        {theme.showDateStrip && (
          <div
            style={
              theme.backgroundImageUrl
                ? undefined
                : { backgroundColor: hexToRgba(theme.bottomStripBg || '#081A2E', 0.92) }
            }
            className={`relative z-10 border-t border-white/10 px-3 py-1 sm:px-5 ${
              theme.backgroundImageUrl ? 'bg-black/35' : ''
            }`}
          >
            <div className="flex items-center justify-end gap-2 text-[10.5px] font-medium">
              <span className="inline-flex items-center gap-1.5 opacity-90">
                <Calendar
                  className="h-3 w-3 shrink-0"
                  style={{ color: theme.kickerColor || '#FCD34D' }}
                  aria-hidden="true"
                />
                <span>{sampleDate}</span>
              </span>
              <span className="opacity-30">|</span>
              <Eye className="h-3 w-3 opacity-80" aria-hidden="true" />
            </div>
          </div>
        )}
      </div>

      {/* Clickable Doodle Story Card Preview */}
      {storyOpen && (theme.doodleStoryTitle || theme.doodleStoryBody) && (
        <div className="mt-2 rounded-xl border border-amber-300/60 bg-slate-900 p-3 text-left text-white shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-amber-300">
                {theme.doodleStoryTitle || theme.wordmarkCustomText}
              </p>
              {theme.doodleStoryBody && (
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  {theme.doodleStoryBody}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setStoryOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
