import React from 'react';
import {
  BookOpen,
  Briefcase,
  ChevronRight,
  Coffee,
  CornerDownRight,
  Lock,
  MessageCircle,
  Newspaper,
  Play,
  ShieldAlert,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { optimizeCloudinaryUrl } from '../services/cloudinaryService';
import { NotificationPopItem, NotificationPopSource } from '../types';
import { Avatar } from './Avatar';

interface NotificationPopStackProps {
  items: NotificationPopItem[];
  onOpen: (item: NotificationPopItem) => void;
  onDismiss: (item: NotificationPopItem) => void;
  onDismissAll?: () => void;
}

function formatPopTimeAgo(timestampMs: number, tr: (sw: string, en: string) => string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return tr('Sasa hivi', 'Just now');
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return tr(`Dak ${diffMin} zilizopita`, `${diffMin}m ago`);
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return tr(`Saa ${diffHr} zilizopita`, `${diffHr}h ago`);
  const diffDays = Math.floor(diffHr / 24);
  return tr(`Siku ${diffDays}`, `${diffDays}d ago`);
}

function getSourceVisualMeta(source: NotificationPopSource): {
  headerBgClass: string;
  borderClass: string;
  badgeBgClass: string;
  ctaTextClass: string;
  dotClass: string;
  badgeIcon: React.ReactNode;
} {
  switch (source) {
    case 'mchart_group':
      return {
        headerBgClass: 'bg-gradient-to-r from-[#075E54] to-[#0B7A6B] text-white',
        borderClass: 'border-emerald-300/90 shadow-[0_18px_40px_rgba(7,94,84,0.24)]',
        badgeBgClass: 'bg-[#25D366] text-[#05382B]',
        ctaTextClass: 'text-[#075E54]',
        dotClass: 'bg-[#25D366]',
        badgeIcon: <Users className="h-2.5 w-2.5" aria-hidden="true" />,
      };
    case 'mchart_dm':
      return {
        headerBgClass: 'bg-gradient-to-r from-[#064E46] to-[#128C7E] text-white',
        borderClass: 'border-emerald-300/90 shadow-[0_18px_40px_rgba(7,94,84,0.24)]',
        badgeBgClass: 'bg-[#1DAB61] text-white',
        ctaTextClass: 'text-[#075E54]',
        dotClass: 'bg-[#1DAB61]',
        badgeIcon: <Lock className="h-2.5 w-2.5" aria-hidden="true" />,
      };
    case 'mchart_note':
      return {
        headerBgClass: 'bg-gradient-to-r from-[#075E54] to-[#0F766E] text-white',
        borderClass: 'border-teal-300/90 shadow-[0_18px_40px_rgba(15,118,110,0.22)]',
        badgeBgClass: 'bg-[#25D366] text-[#05382B]',
        ctaTextClass: 'text-[#0F766E]',
        dotClass: 'bg-[#25D366]',
        badgeIcon: <BookOpen className="h-2.5 w-2.5" aria-hidden="true" />,
      };
    case 'makala':
      return {
        headerBgClass: 'bg-gradient-to-r from-[#1877F2] via-[#1558B0] to-[#B80000] text-white',
        borderClass: 'border-sky-200/95 shadow-[0_18px_40px_rgba(24,119,242,0.22)]',
        badgeBgClass: 'bg-[#B80000] text-white',
        ctaTextClass: 'text-[#B80000]',
        dotClass: 'bg-[#B80000]',
        badgeIcon: <Newspaper className="h-2.5 w-2.5" aria-hidden="true" />,
      };
    case 'fursa':
      return {
        headerBgClass: 'bg-gradient-to-r from-[#1877F2] to-[#0369A1] text-white',
        borderClass: 'border-sky-200/95 shadow-[0_18px_40px_rgba(3,105,161,0.22)]',
        badgeBgClass: 'bg-[#0284C7] text-white',
        ctaTextClass: 'text-[#0369A1]',
        dotClass: 'bg-[#0284C7]',
        badgeIcon: <Briefcase className="h-2.5 w-2.5" aria-hidden="true" />,
      };
    case 'mpoll':
      return {
        headerBgClass: 'bg-gradient-to-r from-[#1877F2] to-[#1D4E89] text-white',
        borderClass: 'border-blue-200/95 shadow-[0_18px_40px_rgba(29,78,137,0.24)]',
        badgeBgClass: 'bg-[#1D4E89] text-white',
        ctaTextClass: 'text-[#1D4E89]',
        dotClass: 'bg-[#1877F2]',
        badgeIcon: <Vote className="h-2.5 w-2.5" aria-hidden="true" />,
      };
    case 'video':
      return {
        headerBgClass: 'bg-gradient-to-r from-[#0F172A] to-[#1877F2] text-white',
        borderClass: 'border-slate-300 shadow-[0_18px_40px_rgba(15,23,42,0.24)]',
        badgeBgClass: 'bg-[#E11D48] text-white',
        ctaTextClass: 'text-[#1877F2]',
        dotClass: 'bg-[#E11D48]',
        badgeIcon: <Play className="h-2.5 w-2.5" aria-hidden="true" />,
      };
    case 'moderation':
      return {
        headerBgClass: 'bg-gradient-to-r from-rose-700 to-rose-600 text-white',
        borderClass: 'border-rose-300 shadow-[0_18px_40px_rgba(225,29,72,0.24)]',
        badgeBgClass: 'bg-rose-600 text-white',
        ctaTextClass: 'text-rose-700',
        dotClass: 'bg-rose-600',
        badgeIcon: <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />,
      };
    case 'reply':
      return {
        headerBgClass: 'bg-gradient-to-r from-[#1877F2] to-[#166FE5] text-white',
        borderClass: 'border-sky-200/95 shadow-[0_18px_40px_rgba(24,119,242,0.24)]',
        badgeBgClass: 'bg-[#1877F2] text-white',
        ctaTextClass: 'text-[#1877F2]',
        dotClass: 'bg-[#1877F2]',
        badgeIcon: <CornerDownRight className="h-2.5 w-2.5" aria-hidden="true" />,
      };
    case 'kijiweni':
    default:
      return {
        headerBgClass: 'bg-gradient-to-r from-[#1D9BF0] to-[#0E7490] text-white',
        borderClass: 'border-sky-300/95 shadow-[0_18px_40px_rgba(29,155,240,0.28)]',
        badgeBgClass: 'bg-[#1D9BF0] text-white',
        ctaTextClass: 'text-[#1D9BF0]',
        dotClass: 'bg-[#1D9BF0]',
        badgeIcon: <Newspaper className="h-2.5 w-2.5" aria-hidden="true" />,
      };
  }
}

export const NotificationPopStack: React.FC<NotificationPopStackProps> = ({
  items,
  onOpen,
  onDismiss,
  onDismissAll,
}) => {
  const { tr } = useLanguage();

  if (items.length === 0) return null;

  const visibleItems = items.slice(0, 2);
  const remainingCount = items.length - visibleItems.length;

  return (
    <aside
      aria-label={tr('Arifa za Moja kwa Moja', 'Live Notification Popups')}
      className="pointer-events-none fixed top-2.5 right-2.5 z-[92] flex w-[min(calc(100vw-20px),374px)] flex-col gap-2 sm:top-4 sm:right-5"
    >
      {visibleItems.map((item) => {
        const meta = getSourceVisualMeta(item.source);
        const isMchart = item.platform === 'whatsapp';
        const timeText = formatPopTimeAgo(item.timestampMs, tr);
        const thumbUrl = item.thumbnailUrl ? optimizeCloudinaryUrl(item.thumbnailUrl, 128) : '';

        return (
          <div
            key={item.id}
            role="region"
            aria-label={`${item.sourceLabel}: ${item.title}`}
            className={`animate-malosha-toast-in pointer-events-auto overflow-hidden rounded-2xl border bg-white/98 backdrop-blur-md transition-transform ${meta.borderClass}`}
          >
            {/* Malosha Forums Pop Notification Header Bar */}
            <div className={`flex items-center justify-between gap-2 px-3 py-1.5 ${meta.headerBgClass}`}>
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white text-[9.5px] font-black leading-none shadow-xs ${
                    isMchart ? 'text-[#075E54]' : 'text-[#0E2640]'
                  }`}
                  aria-hidden="true"
                >
                  M
                </span>
                <span className="truncate text-[11px] font-extrabold tracking-wide">
                  Malosha Forums · {item.sourceLabel}
                </span>
                {typeof item.unreadCount === 'number' && item.unreadCount > 1 && (
                  <span className="shrink-0 rounded-full bg-white/22 px-1.5 py-0.5 text-[10px] font-extrabold leading-none tabular-nums">
                    {item.unreadCount > 99 ? '99+' : item.unreadCount}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <span className="text-[10px] font-semibold text-white/90">{timeText}</span>
                <button
                  type="button"
                  onClick={() => onDismiss(item)}
                  aria-label={tr('Funga arifa hii', 'Dismiss notification')}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/20 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Interactive Open Area */}
            <button
              type="button"
              onClick={() => onOpen(item)}
              className="group flex w-full items-start gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50/90 active:bg-slate-100/80"
            >
              {item.source === 'kijiweni' && item.extraAvatars && item.extraAvatars.length > 1 ? (
                <div className="relative flex shrink-0 items-center -space-x-2 pt-0.5">
                  {item.extraAvatars.slice(0, 3).map((av, idx) =>
                    av.photo ? (
                      <img
                        key={`${av.name}-${idx}`}
                        src={optimizeCloudinaryUrl(av.photo, 96)}
                        alt={av.name}
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 rounded-full bg-[#0E2640] object-cover ring-2 ring-[#1D9BF0]"
                      />
                    ) : (
                      <span
                        key={`${av.name}-${idx}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0E2640] text-xs font-extrabold text-white ring-2 ring-[#1D9BF0]"
                      >
                        {(av.name || 'K').slice(0, 1).toUpperCase()}
                      </span>
                    )
                  )}
                </div>
              ) : (
                <div className="relative shrink-0">
                  <Avatar
                    name={item.avatarName || item.title}
                    photoURL={item.avatarPhoto}
                    uid={item.actorUid}
                    size="md"
                  />
                  <span
                    className={`absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-white ${meta.badgeBgClass}`}
                    aria-hidden="true"
                  >
                    {meta.badgeIcon}
                  </span>
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[13px] font-extrabold text-[#111B21]">
                    {item.title}
                  </p>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                </div>

                <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug font-medium text-[#3B4A54] break-words">
                  {item.body}
                </p>

                <div className={`mt-1.5 flex items-center gap-1 text-[11px] font-bold ${meta.ctaTextClass}`}>
                  {isMchart ? (
                    <MessageCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : null}
                  <span>
                    {item.source === 'mpoll'
                      ? tr('Gusa kufungua na kupiga kura', 'Tap to open and vote')
                      : isMchart
                        ? tr('Gusa kufungua ujumbe na kusoma', 'Tap to open message and read')
                        : item.source === 'kijiweni'
                          ? tr('Gusa kufungua habari husika', 'Tap to open this story')
                          : tr('Gusa kufungua chapisho kamili', 'Tap to open full post')}
                  </span>
                  <ChevronRight
                    className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </div>

              {thumbUrl && (
                <img
                  src={thumbUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover"
                />
              )}
            </button>
          </div>
        );
      })}

      {remainingCount > 0 && (
        <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-lg backdrop-blur-md">
          <span>
            {tr(
              `+${remainingCount} taarifa nyingine mpya ambazo hazijasomwa`,
              `+${remainingCount} more unread notifications`
            )}
          </span>
          {onDismissAll && (
            <button
              type="button"
              onClick={onDismissAll}
              className="rounded-md px-2 py-0.5 text-[10.5px] font-extrabold text-[#1D4E89] hover:bg-sky-50"
            >
              {tr('Ficha zote', 'Hide all')}
            </button>
          )}
        </div>
      )}
    </aside>
  );
};
