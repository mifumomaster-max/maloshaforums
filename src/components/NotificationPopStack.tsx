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

function WhatsAppGlyph({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2a9.9 9.9 0 0 0-8.54 14.95L2 22l5.2-1.38A9.92 9.92 0 1 0 12 2Zm0 18.08a8.15 8.15 0 0 1-4.16-1.14l-.3-.18-3.08.82.82-3-.2-.31A8.16 8.16 0 1 1 12 20.08Zm4.47-6.11c-.24-.12-1.45-.72-1.67-.8s-.39-.12-.55.12-.63.8-.78.96-.28.18-.53.06a6.65 6.65 0 0 1-1.96-1.21 7.3 7.3 0 0 1-1.36-1.69c-.14-.24-.02-.38.1-.5.11-.11.24-.28.37-.43.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.43.06-.65.3-.22.24-.85.83-.85 2.02s.87 2.34.99 2.5c.12.16 1.71 2.61 4.14 3.66.58.25 1.03.4 1.38.51.58.18 1.11.16 1.53.1.47-.07 1.45-.59 1.65-1.16.2-.57.2-1.06.14-1.16-.06-.1-.22-.16-.46-.28Z" />
    </svg>
  );
}

function FacebookGlyph({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.25-1.52 1.54-1.52H16.7V4.6c-.29-.04-1.28-.12-2.44-.12-2.42 0-4.07 1.48-4.07 4.19v2.23H7.5V14h2.69v8h3.31Z" />
    </svg>
  );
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
        headerBgClass: 'bg-gradient-to-r from-[#1877F2] to-[#0E4DA4] text-white',
        borderClass: 'border-sky-200/95 shadow-[0_18px_40px_rgba(24,119,242,0.22)]',
        badgeBgClass: 'bg-[#D97706] text-white',
        ctaTextClass: 'text-[#1877F2]',
        dotClass: 'bg-[#1877F2]',
        badgeIcon: <Coffee className="h-2.5 w-2.5" aria-hidden="true" />,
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
        const isWhatsApp = item.platform === 'whatsapp';
        const timeText = formatPopTimeAgo(item.timestampMs, tr);
        const thumbUrl = item.thumbnailUrl ? optimizeCloudinaryUrl(item.thumbnailUrl, 128) : '';

        return (
          <div
            key={item.id}
            role="region"
            aria-label={`${item.sourceLabel}: ${item.title}`}
            className={`animate-malosha-toast-in pointer-events-auto overflow-hidden rounded-2xl border bg-white/98 backdrop-blur-md transition-transform ${meta.borderClass}`}
          >
            {/* Authentic WhatsApp / Facebook Styled Header Bar */}
            <div className={`flex items-center justify-between gap-2 px-3 py-1.5 ${meta.headerBgClass}`}>
              <div className="flex min-w-0 items-center gap-1.5">
                {isWhatsApp ? (
                  <WhatsAppGlyph className="h-3.5 w-3.5 shrink-0 text-[#25D366]" />
                ) : (
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white text-[#1877F2]">
                    <FacebookGlyph className="h-3 w-3" />
                  </span>
                )}
                <span className="truncate text-[11px] font-extrabold tracking-wide">
                  {isWhatsApp ? 'WhatsApp' : 'Facebook'} · {item.sourceLabel}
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
                  {isWhatsApp ? (
                    <MessageCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : null}
                  <span>
                    {item.source === 'mpoll'
                      ? tr('Gusa kufungua na kupiga kura', 'Tap to open and vote')
                      : isWhatsApp
                        ? tr('Gusa kufungua ujumbe na kusoma', 'Tap to open message and read')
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
