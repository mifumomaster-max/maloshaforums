import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AtSign,
  BadgeCheck,
  BookmarkPlus,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CirclePlus,
  Clipboard,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Film,
  FlipHorizontal2,
  Globe,
  Hand,
  ImagePlus,
  Italic,
  LayoutGrid,
  Loader2,
  Lock,
  MessageSquareQuote,
  Move,
  Newspaper,
  Palette,
  Pause,
  PenTool,
  Play,
  QrCode,
  RotateCcw,
  Save,
  Send,
  Share2,
  ShieldAlert,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Square,
  Stamp,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  UserCircle2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  SafeRangeSlider,
  ScrollGuardBanner,
  StudioAccordion,
} from './StudioUiPrimitives';
import { useLanguage } from '../context/LanguageContext';
import {
  uploadImageToCloudinary,
  uploadVideoToCloudinary,
} from '../services/cloudinaryService';
import {
  loadUserStudioDraftCloud,
  saveUserStudioDraftCloud,
} from '../services/forumService';
import { POSTER_CARD_TAG, PrimaryBoard, TopicCategory } from '../types';
import { parseTagsInput } from '../utils/formatters';
import {
  blobToImageElement,
  clearStudioDraft,
  deleteStudioMediaBlob,
  isReadableBlob,
  loadStudioDraft,
  loadStudioMediaBlob,
  materializeToStableBlob,
  requestPersistentStudioStorage,
  saveStudioDraft,
  saveStudioMediaBlob,
} from '../utils/studioDraftStorage';
import {
  buildStudioMakalaBody,
  resolveStudioAccountScope,
  saveStudioMakalaSnapshot,
  setPendingStudioMakalaImportId,
} from '../utils/studioMakalaBridge';
import {
  StudioShareCaptionLength,
  buildStudioSocialCaption,
  normalizeStudioShareUrl,
} from '../utils/studioSocialShare';
import {
  LikedKijiweniStudioPost,
  consumePendingStudioKijiweniImport,
  fetchImageBlobForCanvas,
  listLikedKijiweniPostsForStudio,
  removeLikedKijiweniPostForStudio,
  subscribeKijiweniStudioChange,
} from '../utils/kijiweniStudioBridge';
import {
  exportPosterVideoWithAudio,
  formatVideoClock,
} from './posterStudioVideoExport';
import {
  createAllDefaultTemplatesMap,
  createDefaultTemplateState,
  DEFAULT_FACT_STAMP,
  DEFAULT_TOP_HEADLINE_CARD,
  DocumentStudioConfig,
  ExportScale,
  FactStampConfig,
  FactStampStyle,
  FontStyleId,
  getFormattedSwahiliTodayStamp,
  getFormattedTodayStamp,
  getFormattedXTimeStamp,
  HeadlineAlign,
  HeadlineBgMode,
  HeadlineBoxStyle,
  HeadlineLineSpacing,
  HeadlineSize,
  HeadlineTracking,
  isDocumentLetterTemplate,
  isDocumentOrQuoteTemplate,
  LETTER_INK_THEMES,
  LetterEmblemStyle,
  MediaFilterPreset,
  MediaFitMode,
  PALETTE_PRESETS,
  POSTER_TEMPLATE_CARDS,
  PosterAspect,
  PosterCardFrameMode,
  PosterLayoutId,
  PosterMediaMode,
  PosterPalette,
  PosterTemplateId,
  PublishMode,
  QUOTE_EDITORIAL_THEMES,
  QuoteFrameShape,
  SocialIconStyle,
  SocialPlatformKey,
  StampSealId,
  StudioTabId,
  TemplateSnapshotState,
  TopHeadlineCardConfig,
  TopHeadlineCardStyle,
  WatermarkPatternMode,
  XCardTheme,
  XVerifyType,
} from './posterStudioTemplates';
import {
  renderInstitutionalLetterPoster,
  renderOfficialStatementPoster,
  renderQuoteEditorialPoster,
} from './posterStudioCustomRenderers';

interface SavedPosterPreset {
  id: string;
  name: string;
  posterTemplate: PosterTemplateId;
  layoutId: PosterLayoutId;
  aspect: PosterAspect;
  fontStyle: FontStyleId;
  headlineAlign: HeadlineAlign;
  headlineStyle?: HeadlineBoxStyle;
  headlineItalic?: boolean;
  headlineFirstLineAccent?: boolean;
  headlineLineSpacing?: HeadlineLineSpacing;
  headlineLetterSpacing?: HeadlineTracking;
  headlineTextShadow?: boolean;
  headlineUppercase: boolean;
  mastheadUppercase: boolean;
  socialIconStyle: SocialIconStyle;
  paletteId: string;
  colors: PosterPalette;
  showMonogram: boolean;
  monogramText: string;
  channelLabel: string;
  showVerifiedMasthead: boolean;
  showHeaderBar: boolean;
  showLivePill: boolean;
  showRibbon: boolean;
  ribbonText: string;
  showResultsBanner: boolean;
  showOuterBorder: boolean;
  outerBorderColor: string;
  outerBorderWidth: number;
  headlineBgMode: HeadlineBgMode;
  posterCardFrame?: PosterCardFrameMode;
  hideBottomHeadline?: boolean;
  topHeadlineCard?: TopHeadlineCardConfig;
}

interface CirclePhotoItem {
  id: string;
  objectUrl: string;
  img: HTMLImageElement | null;
  xPct: number;
  yPct: number;
  sizePct: number;
  borderWidth: number;
  borderColor: string;
  caption: string;
}

interface XCardConfig {
  enabled: boolean;
  theme: XCardTheme;
  displayName: string;
  handle: string;
  verifyType: XVerifyType;
  body: string;
  timestamp: string;
  showMetrics: boolean;
  replies: string;
  reposts: string;
  likes: string;
  views: string;
  avatarUrl: string | null;
  avatarImg: HTMLImageElement | null;
  xPct: number;
  yPct: number;
  widthPct: number;
}

const POSTER_DRAFT_KEY_V3_PREFIX = 'poster_studio_draft_v3';
const POSTER_VIDEO_BLOB_KEY_V2_PREFIX = 'poster_studio_video_blob_v2';
const SAVED_POSTER_PRESETS_KEY_V2_PREFIX = 'malosha_poster_saved_presets_v2';

interface PosterStudioDraftV2Payload {
  activeTemplate: PosterTemplateId;
  templates: Record<PosterTemplateId, TemplateSnapshotState>;
  savedAt: number;
}


const LAYOUT_OPTIONS: {
  id: PosterLayoutId;
  nameSw: string;
  nameEn: string;
  descSw: string;
  descEn: string;
}[] = [
  {
    id: 'bbc_classic',
    nameSw: 'BBC Breaking',
    nameEn: 'BBC Breaking',
    descSw: 'Picha kubwa + utepe chini',
    descEn: 'Full photo + lower scrim',
  },
  {
    id: 'portrait_transparent',
    nameSw: 'Portrait (Transparent)',
    nameEn: 'Portrait (Transparent)',
    descSw: 'Picha halisi + maandishi angavu',
    descEn: 'Natural photo + transparent text',
  },
  {
    id: 'split_editorial',
    nameSw: 'Jarida Split',
    nameEn: 'Editorial Split',
    descSw: 'Picha kubwa juu + kadi chini',
    descEn: 'Large top photo + lower card',
  },
  {
    id: 'diagonal_magazine',
    nameSw: 'Mshazari (Diagonal)',
    nameEn: 'Diagonal Spotlight',
    descSw: 'Mchoro wa mshazari wa kisasa',
    descEn: 'Angled broadcast panel',
  },
  {
    id: 'framed_spotlight',
    nameSw: 'Fremu ya Studio',
    nameEn: 'Studio Frame',
    descSw: 'Picha kubwa ndani ya fremu',
    descEn: 'Large inset media frame',
  },
  {
    id: 'urgent_ticker',
    nameSw: 'Tahadhari / Alert',
    nameEn: 'Urgent Alert',
    descSw: 'Kadi ya dharura yenye mstari',
    descEn: 'High-contrast alert card',
  },
  {
    id: 'social_quote_stage',
    nameSw: 'Jukwaa la X & Picha',
    nameEn: 'X & Cutout Stage',
    descSw: 'Nafasi pana ya Kadi ya X & duara',
    descEn: 'Wide stage for X card & cutouts',
  },
];

const ASPECT_OPTIONS: {
  id: PosterAspect;
  labelSw: string;
  labelEn: string;
  width: number;
  height: number;
  hintSw: string;
}[] = [
  { id: '5:6', labelSw: '5:6 Wastani', labelEn: '5:6 Balanced', width: 960, height: 1152, hintSw: 'Bora Mitandaoni' },
  { id: '3:4', labelSw: '3:4 Wima', labelEn: '3:4 Portrait', width: 900, height: 1200, hintSw: 'Wima Safi' },
  { id: '1:1', labelSw: '1:1 Mraba', labelEn: '1:1 Square', width: 1000, height: 1000, hintSw: 'Mraba' },
  { id: '4:5', labelSw: '4:5 IG', labelEn: '4:5 IG', width: 960, height: 1200, hintSw: 'Instagram' },
  { id: '4:3', labelSw: '4:3 Fupi', labelEn: '4:3 Compact', width: 1040, height: 780, hintSw: 'Fupi' },
  { id: '16:9', labelSw: '16:9 Wide', labelEn: '16:9 Landscape', width: 1200, height: 675, hintSw: 'X / FB / YT' },
];

const RIBBON_PRESETS = [
  'HABARI',
  'BREAKING NEWS',
  'HABARI MPYA',
  'TAARIFA MAALUM',
  'EXCLUSIVE',
  'MICHEZO',
  'MATOKEO',
  'FURSA MPYA',
];

const OUTER_FRAME_COLORS = ['#FFFFFF', '#F5A623', '#082147', '#BB1919', '#10B981', '#0F172A'];

const CIRCLE_RING_COLORS = ['#FFFFFF', '#FACC15', '#DC2626', '#1D9BF0', '#10B981', '#0E2640'];

const FACT_STAMP_PRESETS: {
  text: string;
  subtitle: string;
  color: string;
  labelSw: string;
}[] = [
  { text: 'FAKE', subtitle: 'TAARIFA YA UONGO', color: '#DC2626', labelSw: 'FAKE (Uongo)' },
  { text: 'UZUSHI', subtitle: 'SI KWELI', color: '#B91C1C', labelSw: 'UZUSHI' },
  { text: 'IMEPOTOSHWA', subtitle: 'FACT CHECK', color: '#EA580C', labelSw: 'IMEPOTOSHWA' },
  { text: 'UONGO', subtitle: 'KANUSHO RASMI', color: '#DC2626', labelSw: 'UONGO' },
  { text: 'UKWELI', subtitle: 'IMETHIBITISHWA', color: '#15803D', labelSw: 'UKWELI ✓' },
  { text: 'RASMI ✓', subtitle: 'TAARIFA HALALI', color: '#082147', labelSw: 'RASMI' },
];

const STAMP_COLOR_SWATCHES = ['#DC2626', '#B91C1C', '#EA580C', '#15803D', '#082147', '#0F172A'];

const TOP_HEADLINE_CARD_STYLES: {
  id: TopHeadlineCardStyle;
  labelSw: string;
  labelEn: string;
}[] = [
  { id: 'solid_editorial', labelSw: 'Solid Editorial', labelEn: 'Solid Editorial' },
  { id: 'glass_dark', labelSw: 'Glass Angavu', labelEn: 'Glass Dark' },
  { id: 'news_banner', labelSw: 'Bango la TV', labelEn: 'News Banner' },
  { id: 'pill_floating', labelSw: 'Floating Pill', labelEn: 'Floating Pill' },
  { id: 'accent_split', labelSw: 'Mbili (Split)', labelEn: 'Accent Split' },
  { id: 'minimal_clean', labelSw: 'Minimal Safi', labelEn: 'Minimal Clean' },
];

const TOP_HEADLINE_CARD_THEMES: {
  id: string;
  labelSw: string;
  bgColor: string;
  textColor: string;
  accentColor: string;
  borderColor: string;
}[] = [
  {
    id: 'navy_gold',
    labelSw: 'Navy Gold',
    bgColor: '#082147',
    textColor: '#FFFFFF',
    accentColor: '#F5A623',
    borderColor: '#F5A623',
  },
  {
    id: 'bbc_red',
    labelSw: 'Nyekundu',
    bgColor: '#991B1B',
    textColor: '#FFFFFF',
    accentColor: '#FACC15',
    borderColor: '#FCA5A5',
  },
  {
    id: 'crisp_white',
    labelSw: 'Nyeupe Safi',
    bgColor: '#FFFFFF',
    textColor: '#0F172A',
    accentColor: '#BB1919',
    borderColor: '#CBD5E1',
  },
  {
    id: 'obsidian_gold',
    labelSw: 'Giza & Dhahabu',
    bgColor: '#090D16',
    textColor: '#F8FAFC',
    accentColor: '#FACC15',
    borderColor: '#FACC15',
  },
  {
    id: 'emerald_pro',
    labelSw: 'Kijani',
    bgColor: '#064E3B',
    textColor: '#FFFFFF',
    accentColor: '#34D399',
    borderColor: '#6EE7B7',
  },
  {
    id: 'royal_plum',
    labelSw: 'Zambarau',
    bgColor: '#3B0764',
    textColor: '#FFFFFF',
    accentColor: '#F472B6',
    borderColor: '#E879F9',
  },
];

const POSTER_CARD_FRAME_OPTIONS: {
  id: PosterCardFrameMode;
  labelSw: string;
  labelEn: string;
  descSw: string;
  descEn: string;
}[] = [
  {
    id: 'full_bleed',
    labelSw: 'Poster Kamili (BBC / TBC / ITV)',
    labelEn: 'Full Broadcast Poster',
    descSw: 'Inajaa kingo zote bila nafasi pembeni',
    descEn: 'Edge-to-edge news broadcast look',
  },
  {
    id: 'canva_light',
    labelSw: 'Kadi Nyeupe',
    labelEn: 'Light Card Mat',
    descSw: 'Kadi nyeupe yenye ukingo',
    descEn: 'Centered studio mat',
  },
  {
    id: 'canva_dark',
    labelSw: 'Kadi Nyeusi',
    labelEn: 'Dark Card Mat',
    descSw: 'Mandhari meusi pembeni',
    descEn: 'Dark elevation border',
  },
  {
    id: 'canva_brand',
    labelSw: 'Kadi ya Rangi',
    labelEn: 'Brand Card Mat',
    descSw: 'Rangi ya mada pembeni',
    descEn: 'Matched brand border',
  },
];

const SOCIAL_PLATFORMS: { id: SocialPlatformKey; label: string }[] = [
  { id: 'x', label: 'X' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'whatsapp', label: 'WhatsApp' },
];

const FONT_STYLE_OPTIONS: {
  id: FontStyleId;
  labelSw: string;
  labelEn: string;
  tagSw?: string;
  tagEn?: string;
  fontFamily: string;
  weight: string;
}[] = [
  {
    id: 'sans',
    labelSw: 'Plus Jakarta (Primary)',
    labelEn: 'Plus Jakarta (Primary)',
    tagSw: 'Primary',
    tagEn: 'Primary',
    fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
    weight: '800',
  },
  {
    id: 'montserrat',
    labelSw: 'Montserrat',
    labelEn: 'Montserrat',
    tagSw: 'Bango',
    tagEn: 'Poster',
    fontFamily: '"Montserrat", system-ui, sans-serif',
    weight: '800',
  },
  {
    id: 'oswald',
    labelSw: 'Oswald',
    labelEn: 'Oswald',
    tagSw: 'Habari',
    tagEn: 'Newsroom',
    fontFamily: '"Oswald", system-ui, sans-serif',
    weight: '700',
  },
  {
    id: 'bebas',
    labelSw: 'Bebas Neue',
    labelEn: 'Bebas Neue',
    tagSw: 'Ndefu',
    tagEn: 'Tall',
    fontFamily: '"Bebas Neue", system-ui, sans-serif',
    weight: '400',
  },
  {
    id: 'anton',
    labelSw: 'Anton',
    labelEn: 'Anton',
    tagSw: 'Nzito',
    tagEn: 'Impact',
    fontFamily: '"Anton", system-ui, sans-serif',
    weight: '400',
  },
  {
    id: 'space',
    labelSw: 'Space Grotesk',
    labelEn: 'Space Grotesk',
    tagSw: 'Kisasa',
    tagEn: 'Modern',
    fontFamily: '"Space Grotesk", system-ui, sans-serif',
    weight: '700',
  },
  {
    id: 'serif',
    labelSw: 'Fraunces',
    labelEn: 'Fraunces',
    tagSw: 'Jarida',
    tagEn: 'Editorial',
    fontFamily: '"Fraunces", Georgia, serif',
    weight: '800',
  },
  {
    id: 'playfair',
    labelSw: 'Playfair Display',
    labelEn: 'Playfair Display',
    tagSw: 'Kawaida',
    tagEn: 'Classic',
    fontFamily: '"Playfair Display", Georgia, serif',
    weight: '800',
  },
  {
    id: 'merriweather',
    labelSw: 'Merriweather',
    labelEn: 'Merriweather',
    tagSw: 'Gazeti',
    tagEn: 'Press',
    fontFamily: '"Merriweather", Georgia, serif',
    weight: '900',
  },
  {
    id: 'cormorant',
    labelSw: 'Cormorant',
    labelEn: 'Cormorant',
    tagSw: 'Kifahari',
    tagEn: 'Luxury',
    fontFamily: '"Cormorant Garamond", Georgia, serif',
    weight: '700',
  },
  {
    id: 'lora',
    labelSw: 'Lora',
    labelEn: 'Lora',
    tagSw: 'Laini',
    tagEn: 'Book',
    fontFamily: '"Lora", Georgia, serif',
    weight: '700',
  },
  {
    id: 'caveat',
    labelSw: 'Caveat',
    labelEn: 'Caveat',
    tagSw: 'Mkono',
    tagEn: 'Script',
    fontFamily: '"Caveat", cursive',
    weight: '700',
  },
];

const HEADLINE_STYLE_OPTIONS: {
  id: HeadlineBoxStyle;
  labelSw: string;
  labelEn: string;
  descSw: string;
  descEn: string;
}[] = [
  {
    id: 'classic',
    labelSw: 'Kawaida',
    labelEn: 'Classic',
    descSw: 'Mpangilio safi wa kawaida',
    descEn: 'Clean standard box',
  },
  {
    id: 'highlight_strips',
    labelSw: 'Mistari ya Rangi',
    labelEn: 'Highlight Strips',
    descSw: 'Kila mstari una utepe wake',
    descEn: 'Per-line color strips',
  },
  {
    id: 'double_rule',
    labelSw: 'Fremu Mistari',
    labelEn: 'Double Rule',
    descSw: 'Mistari juu na chini ya maneno',
    descEn: 'Top & bottom accent rules',
  },
  {
    id: 'quote_accent',
    labelSw: 'Nukuu “ ”',
    labelEn: 'Editorial Quote',
    descSw: 'Alama kubwa ya nukuu na mshale',
    descEn: 'Quote mark & side accent bar',
  },
  {
    id: 'solid_accent',
    labelSw: 'Bango Zito',
    labelEn: 'Bold Banner',
    descSw: 'Kadi yenye rangi nzito ya habari',
    descEn: 'Full bold accent card',
  },
  {
    id: 'pill_badge',
    labelSw: 'Kadi Mviringo',
    labelEn: 'Capsule Card',
    descSw: 'Kona za mviringo za kisasa',
    descEn: 'Rounded editorial capsule',
  },
  {
    id: 'floating_shadow',
    labelSw: 'Angavu Shadow',
    labelEn: 'Floating Pop',
    descSw: 'Maneno yanayoelea na kivuli kizito',
    descEn: 'Borderless high-contrast shadow',
  },
  {
    id: 'split_divider',
    labelSw: 'Mstari Kati',
    labelEn: 'Split Divider',
    descSw: 'Mstari wa pambo kati ya kichwa na maelezo',
    descEn: 'Ornate divider under headline',
  },
];

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const clean = para.trim();
    if (!clean) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('');
      continue;
    }
    const words = clean.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

function getTrackingPx(tracking: HeadlineTracking, fontSize: number): number {
  if (tracking === 'tight') return Math.max(-2.2, -0.025 * fontSize);
  if (tracking === 'wide') return Math.min(5.5, 0.085 * fontSize);
  return 0;
}

function getLineHeightFactor(spacing: HeadlineLineSpacing): number {
  if (spacing === 'tight') return 1.04;
  if (spacing === 'relaxed') return 1.32;
  return 1.16;
}

function measureTrackedLineWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  trackingPx: number
): number {
  if (!text) return 0;
  if (Math.abs(trackingPx) < 0.05) return ctx.measureText(text).width;
  const chars = Array.from(text);
  let total = 0;
  for (let i = 0; i < chars.length; i++) {
    total += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) total += trackingPx;
  }
  return Math.max(0, total);
}

function wrapCanvasTextTracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  trackingPx: number
): string[] {
  if (Math.abs(trackingPx) < 0.05) {
    return wrapCanvasText(ctx, text, maxWidth);
  }
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const clean = para.trim();
    if (!clean) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('');
      continue;
    }
    const words = clean.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (measureTrackedLineWidth(ctx, test, trackingPx) <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        if (measureTrackedLineWidth(ctx, word, trackingPx) > maxWidth) {
          let chunk = '';
          for (const ch of Array.from(word)) {
            if (measureTrackedLineWidth(ctx, chunk + ch, trackingPx) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

function drawStyledHeadlineLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  boxLeftX: number,
  boxWidth: number,
  y: number,
  align: HeadlineAlign,
  trackingPx: number,
  allowJustify: boolean,
  strokeWidth = 0
) {
  if (!line) return;
  const words = line.trim().split(/\s+/);
  const canJustify = align === 'justify' && allowJustify && words.length >= 2;

  const drawSegment = (seg: string, x: number, segAlign: 'left' | 'center' | 'right') => {
    if (Math.abs(trackingPx) < 0.05) {
      ctx.textAlign = segAlign;
      if (strokeWidth > 0) ctx.strokeText(seg, x, y, boxWidth);
      ctx.fillText(seg, x, y, boxWidth);
      return;
    }
    const segW = measureTrackedLineWidth(ctx, seg, trackingPx);
    let cursorX =
      segAlign === 'center'
        ? x - segW / 2
        : segAlign === 'right'
          ? x - segW
          : x;
    ctx.textAlign = 'left';
    for (const ch of Array.from(seg)) {
      if (strokeWidth > 0) ctx.strokeText(ch, cursorX, y);
      ctx.fillText(ch, cursorX, y);
      cursorX += ctx.measureText(ch).width + trackingPx;
    }
  };

  if (canJustify) {
    const wordWidths = words.map((w) => measureTrackedLineWidth(ctx, w, trackingPx));
    const wordsTotal = wordWidths.reduce((sum, w) => sum + w, 0);
    const remaining = Math.max(0, boxWidth - wordsTotal);
    const spaceGap = Math.min(boxWidth * 0.24, remaining / (words.length - 1));
    let cursorX = boxLeftX;
    for (let i = 0; i < words.length; i++) {
      drawSegment(words[i], cursorX, 'left');
      cursorX += wordWidths[i] + spaceGap;
    }
    return;
  }

  const effectiveAlign: 'left' | 'center' | 'right' =
    align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';
  const anchorX =
    effectiveAlign === 'center'
      ? boxLeftX + boxWidth / 2
      : effectiveAlign === 'right'
        ? boxLeftX + boxWidth
        : boxLeftX;
  drawSegment(line, anchorX, effectiveAlign);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImageInRect(
  ctx: CanvasRenderingContext2D,
  media: HTMLImageElement | HTMLVideoElement,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  zoom = 1,
  offsetXPct = 0,
  offsetYPct = 0,
  canvasFilter = 'none',
  fitMode: MediaFitMode = 'cover',
  flipX = false,
  solidFillColor = '#090D16'
) {
  const natW = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const natH = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  if (!natW || !natH) return;

  const imgRatio = natW / Math.max(1, natH);
  const boxRatio = rw / Math.max(1, rh);

  const drawSingle = (
    targetW: number,
    targetH: number,
    dx: number,
    dy: number,
    filterCss: string
  ) => {
    ctx.save();
    if (filterCss && filterCss !== 'none') {
      ctx.filter = filterCss;
    }
    if (flipX) {
      const cx = dx + targetW / 2;
      ctx.translate(cx, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(media, -targetW / 2, dy, targetW, targetH);
    } else {
      ctx.drawImage(media, dx, dy, targetW, targetH);
    }
    ctx.restore();
  };

  if (fitMode === 'contain_blur' || fitMode === 'contain_solid') {
    if (fitMode === 'contain_blur') {
      let bgW: number;
      let bgH: number;
      if (imgRatio > boxRatio) {
        bgH = rh * 1.12;
        bgW = bgH * imgRatio;
      } else {
        bgW = rw * 1.12;
        bgH = bgW / imgRatio;
      }
      const bgDx = rx + (rw - bgW) / 2;
      const bgDy = ry + (rh - bgH) / 2;
      drawSingle(bgW, bgH, bgDx, bgDy, 'blur(24px) brightness(0.68)');
    } else {
      ctx.fillStyle = solidFillColor;
      ctx.fillRect(rx, ry, rw, rh);
    }

    const safeInset = zoom <= 1.02 ? 4 : 0;
    const availW = Math.max(20, rw - safeInset * 2);
    const availH = Math.max(20, rh - safeInset * 2);
    let fitW: number;
    let fitH: number;
    if (imgRatio > boxRatio) {
      fitW = availW * zoom;
      fitH = fitW / imgRatio;
    } else {
      fitH = availH * zoom;
      fitW = fitH * imgRatio;
    }
    const maxPanX = Math.max(40, Math.abs(fitW - rw) / 2 + 50);
    const maxPanY = Math.max(40, Math.abs(fitH - rh) / 2 + 50);
    const dx = rx + (rw - fitW) / 2 + (offsetXPct / 100) * maxPanX;
    const dy = ry + (rh - fitH) / 2 + (offsetYPct / 100) * maxPanY;
    drawSingle(fitW, fitH, dx, dy, canvasFilter);
    return;
  }

  let drawW: number;
  let drawH: number;
  if (imgRatio > boxRatio) {
    drawH = rh * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = rw * zoom;
    drawH = drawW / imgRatio;
  }

  const maxPanX = Math.max(50, (drawW - rw) / 2 + 60);
  const maxPanY = Math.max(50, (drawH - rh) / 2 + 60);
  const dx = rx + (rw - drawW) / 2 + (offsetXPct / 100) * maxPanX;
  const dy = ry + (rh - drawH) / 2 + (offsetYPct / 100) * maxPanY;

  drawSingle(drawW, drawH, dx, dy, canvasFilter);
}

function drawXVerifiedBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  type: XVerifyType
) {
  if (type === 'none') return;
  const r = size / 2;
  const fill = type === 'gold' ? '#E2B714' : type === 'gray' ? '#829AAB' : '#1D9BF0';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fill;

  if (type === 'gold') {
    // Scalloped/square-ish official gold badge
    drawRoundedRect(ctx, -r, -r, size, size, r * 0.35);
    ctx.fill();
  } else {
    // 8-point X verification seal
    const points = 16;
    ctx.beginPath();
    for (let i = 0; i < points; i++) {
      const angle = (i * Math.PI * 2) / points;
      const rad = i % 2 === 0 ? r * 1.05 : r * 0.84;
      const px = Math.cos(angle) * rad;
      const py = Math.sin(angle) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Crisp white checkmark
  ctx.strokeStyle = type === 'gold' ? '#111827' : '#FFFFFF';
  ctx.lineWidth = Math.max(2, size * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, r * 0.04);
  ctx.lineTo(-r * 0.1, r * 0.36);
  ctx.lineTo(r * 0.44, -r * 0.32);
  ctx.stroke();

  ctx.restore();
}

function drawSocialGlyph(
  ctx: CanvasRenderingContext2D,
  platform: SocialPlatformKey,
  cx: number,
  cy: number,
  size: number
) {
  const r = size / 2;
  ctx.save();
  ctx.translate(cx, cy);

  if (platform === 'x') {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(size * 0.56)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('𝕏', 0, 1);
  } else if (platform === 'facebook') {
    ctx.fillStyle = '#1877F2';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(size * 0.68)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('f', 0.5, 1.5);
  } else if (platform === 'instagram') {
    const grad = ctx.createLinearGradient(-r, r, r, -r);
    grad.addColorStop(0, '#F58529');
    grad.addColorStop(0.5, '#DD2A7B');
    grad.addColorStop(1, '#515BD4');
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, -r, -r, size, size, r * 0.55);
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, size * 0.09);
    const box = size * 0.54;
    drawRoundedRect(ctx, -box / 2, -box / 2, box, box, box * 0.28);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, size * 0.14, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(size * 0.17, -size * 0.17, size * 0.045, 0, Math.PI * 2);
    ctx.fill();
  } else if (platform === 'youtube') {
    ctx.fillStyle = '#FF0000';
    drawRoundedRect(ctx, -r, -r * 0.76, size, size * 0.76, r * 0.42);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-size * 0.12, -size * 0.2);
    ctx.lineTo(size * 0.22, 0);
    ctx.lineTo(-size * 0.12, size * 0.2);
    ctx.closePath();
    ctx.fill();
  } else if (platform === 'whatsapp') {
    ctx.fillStyle = '#25D366';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.8, size * 0.1);
    ctx.beginPath();
    ctx.arc(0, -size * 0.02, size * 0.27, 0.75 * Math.PI, 2.52 * Math.PI);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-size * 0.18, size * 0.14);
    ctx.lineTo(-size * 0.28, size * 0.3);
    ctx.lineTo(-size * 0.08, size * 0.24);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawWhiteCircleSocialGlyph(
  ctx: CanvasRenderingContext2D,
  platform: SocialPlatformKey,
  cx: number,
  cy: number,
  size: number,
  glyphColor = '#082147'
) {
  const r = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = glyphColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (platform === 'facebook') {
    ctx.font = `800 ${Math.round(size * 0.62)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText('f', 0.4, 1);
  } else if (platform === 'instagram') {
    ctx.font = `800 ${Math.round(size * 0.4)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText('IG', 0, 0.5);
  } else if (platform === 'x') {
    ctx.font = `800 ${Math.round(size * 0.54)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText('x', 0, 0);
  } else if (platform === 'youtube') {
    ctx.beginPath();
    ctx.moveTo(-size * 0.14, -size * 0.18);
    ctx.lineTo(size * 0.2, 0);
    ctx.lineTo(-size * 0.14, size * 0.18);
    ctx.closePath();
    ctx.fill();
  } else if (platform === 'whatsapp') {
    ctx.font = `800 ${Math.round(size * 0.38)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText('WA', 0, 0.5);
  }
  ctx.restore();
}

function drawVectorClockIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = Math.max(1.2, r * 0.16);
  ctx.stroke();

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = Math.max(1.4, r * 0.18);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.52);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx + r * 0.42, cy + r * 0.24);
  ctx.stroke();
  ctx.restore();
}

function drawVectorLocationPin(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.25, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = Math.max(1.4, r * 0.18);
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.42);
  ctx.lineTo(cx, cy + r * 1.02);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.arc(cx - r * 0.2, cy - r * 0.42, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(8, 33, 71, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return `rgba(8, 33, 71, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

interface BreakingNewsPosterStudioProps {
  userUid?: string | null;
  onPublishToPlatform: (data: {
    title: string;
    body: string;
    category: TopicCategory;
    tags: string[];
    coverImage: string;
  }) => Promise<string>;
  onOpenPublishedTopic: (topicId: string) => void;
  onNavigateBoard: (board: PrimaryBoard) => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

export const BreakingNewsPosterStudio: React.FC<BreakingNewsPosterStudioProps> = ({
  userUid = null,
  onPublishToPlatform,
  onOpenPublishedTopic,
  onNavigateBoard,
  onToast,
}) => {
  const { tr, lang } = useLanguage();
  const accountScope = resolveStudioAccountScope(userUid);
  const posterDraftKey = `${POSTER_DRAFT_KEY_V3_PREFIX}__${accountScope}`;
  const posterVideoBlobKey = `${POSTER_VIDEO_BLOB_KEY_V2_PREFIX}__${accountScope}`;
  const savedPresetsKey = `${SAVED_POSTER_PRESETS_KEY_V2_PREFIX}__${accountScope}`;
  const [studioExpanded, setStudioExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<StudioTabId>('design');

  // Primary Poster Template (1 = BBC/Studio 7-Layout, 2 = Malosha Navy Press Card)
  const [posterTemplate, setPosterTemplate] = useState<PosterTemplateId>('poster_1');
  const [mediaMode, setMediaMode] = useState<PosterMediaMode>('image');

  // Layout, Size, Font & Customizable Palette State
  const [layoutId, setLayoutId] = useState<PosterLayoutId>('bbc_classic');
  const [aspect, setAspect] = useState<PosterAspect>('5:6');
  const [fontStyle, setFontStyle] = useState<FontStyleId>('sans');
  const [headlineAlign, setHeadlineAlign] = useState<HeadlineAlign>('left');
  const [headlineStyle, setHeadlineStyle] = useState<HeadlineBoxStyle>('classic');
  const [headlineItalic, setHeadlineItalic] = useState(false);
  const [headlineFirstLineAccent, setHeadlineFirstLineAccent] = useState(false);
  const [headlineLineSpacing, setHeadlineLineSpacing] = useState<HeadlineLineSpacing>('normal');
  const [headlineLetterSpacing, setHeadlineLetterSpacing] = useState<HeadlineTracking>('normal');
  const [headlineTextShadow, setHeadlineTextShadow] = useState(false);
  const [headlineUppercase, setHeadlineUppercase] = useState(false);
  const [mastheadUppercase, setMastheadUppercase] = useState(true);
  const [socialIconStyle, setSocialIconStyle] = useState<SocialIconStyle>('color');
  const [bylineText, setBylineText] = useState('');
  const [photoCredit, setPhotoCredit] = useState('');
  const [showOuterBorder, setShowOuterBorder] = useState(false);
  const [outerBorderColor, setOuterBorderColor] = useState('#F5A623');
  const [outerBorderWidth, setOuterBorderWidth] = useState(6);
  const [mediaFilterPreset, setMediaFilterPreset] = useState<MediaFilterPreset>('none');
  const [mediaBrightness, setMediaBrightness] = useState(100);
  const [mediaContrast, setMediaContrast] = useState(100);
  const [mediaSaturation, setMediaSaturation] = useState(100);
  const [mediaFitMode, setMediaFitMode] = useState<MediaFitMode>('cover');
  const [mediaFlipX, setMediaFlipX] = useState(false);
  const [mediaVignette, setMediaVignette] = useState(0);
  const [exportScale, setExportScale] = useState<ExportScale>(1);
  const [paletteId, setPaletteId] = useState<string>('bbc_crimson');
  const [colors, setColors] = useState<PosterPalette>(PALETTE_PRESETS[0]);

  // Masthead, Official Verification Marks & Copy State
  const [showMonogram, setShowMonogram] = useState(true);
  const [monogramText, setMonogramText] = useState('MLS');
  const [channelLabel, setChannelLabel] = useState('MALOSHA FORUMS');
  const [showVerifiedMasthead, setShowVerifiedMasthead] = useState(true);
  const [stampSeal, setStampSeal] = useState<StampSealId>('none');
  const [showWatermarkMark, setShowWatermarkMark] = useState(false);
  const [showHeaderBar, setShowHeaderBar] = useState(true);
  const [showLivePill, setShowLivePill] = useState(true);
  const [dateStamp, setDateStamp] = useState(() => getFormattedTodayStamp());

  const [showRibbon, setShowRibbon] = useState(true);
  const [ribbonText, setRibbonText] = useState('BREAKING NEWS');
  const [locationTag, setLocationTag] = useState('TANZANIA');
  const [headline, setHeadline] = useState(
    'Taarifa Muhimu: Fursa Mpya za Kidijitali na Elimu kwa Vijana Zazinduliwa Rasmi'
  );
  const [subheadline, setSubheadline] = useState(
    'Fuata uchambuzi kamili na majadiliano ya wadau moja kwa moja ndani ya jukwaa.'
  );
  const [headlineSize, setHeadlineSize] = useState<HeadlineSize>('normal');
  const [scrimStrength, setScrimStrength] = useState(44);
  const [headlineBgMode, setHeadlineBgMode] = useState<HeadlineBgMode>('solid');
  const [hideBottomHeadline, setHideBottomHeadline] = useState(false);
  const [topHeadlineCard, setTopHeadlineCard] = useState<TopHeadlineCardConfig>(
    DEFAULT_TOP_HEADLINE_CARD
  );
  const [posterCardFrame, setPosterCardFrame] = useState<PosterCardFrameMode>('full_bleed');
  const [posterFrameExplicit, setPosterFrameExplicit] = useState(false);
  const [textBackdropOpacity, setTextBackdropOpacity] = useState(0);
  const [circlesBehindText, setCirclesBehindText] = useState(false);

  // Custom Footer, Web Link, Social Icons & Malosha Results System Promo
  const [footerLink, setFooterLink] = useState('https://maloshaforums.web.app');
  const [footerHandle, setFooterHandle] = useState('');
  const [enabledSocials, setEnabledSocials] = useState<SocialPlatformKey[]>([
    'x',
    'facebook',
    'instagram',
    'youtube',
    'whatsapp',
  ]);
  const [showResultsBanner, setShowResultsBanner] = useState(true);
  const [resultsPromoText, setResultsPromoText] = useState(
    'Powered by Malosha Results System — Mfumo wa Matokeo Mtandaoni'
  );

  // Main Background Photo State
  const [photoObjectUrl, setPhotoObjectUrl] = useState<string | null>(null);
  const [loadedPhoto, setLoadedPhoto] = useState<HTMLImageElement | null>(null);
  const [photoZoom, setPhotoZoom] = useState(1);
  const [photoOffsetX, setPhotoOffsetX] = useState(0);
  const [photoOffsetY, setPhotoOffsetY] = useState(0);

  // Main Background Video State (used when mediaMode === 'video')
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [videoMuted, setVideoMuted] = useState(true);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [videoFileName, setVideoFileName] = useState('');
  const [exportingVideo, setExportingVideo] = useState(false);
  const [videoExportProgress, setVideoExportProgress] = useState(0);
  const [publishRawVideoFallback, setPublishRawVideoFallback] = useState(false);
  const videoExportAbortRef = useRef<AbortController | null>(null);

  // Draggable Circular Cutout Photos State
  const [circlePhotos, setCirclePhotos] = useState<CirclePhotoItem[]>([]);
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(null);

  // Authentic X (Twitter) Comment Card State
  const [xCard, setXCard] = useState<XCardConfig>({
    enabled: false,
    theme: 'light',
    displayName: 'Malosha Official',
    handle: '@maloshaforums',
    verifyType: 'blue',
    body: 'Tunahakikisha taarifa sahihi, majadiliano huru na matokeo ya uhakika yanawafikia wananchi wote kwa wakati kupitia mfumo wetu.',
    timestamp: getFormattedXTimeStamp(),
    showMetrics: true,
    replies: '148',
    reposts: '620',
    likes: '3.4K',
    views: '89K',
    avatarUrl: null,
    avatarImg: null,
    xPct: 50,
    yPct: 40,
    widthPct: 76,
  });

  // Big Resizable & Draggable Verification / Refutation Stamp (FAKE, UZUSHI, UKWELI, etc.)
  const [factStamp, setFactStamp] = useState<FactStampConfig>(DEFAULT_FACT_STAMP);

  // Document & Academic Quote Template Config + Independent Custom Emblem & Signature Media
  const [docConfig, setDocConfig] = useState<DocumentStudioConfig>(
    () => createDefaultTemplateState('poster_1').docConfig
  );
  const [emblemObjectUrl, setEmblemObjectUrl] = useState<string | null>(null);
  const [loadedEmblemImg, setLoadedEmblemImg] = useState<HTMLImageElement | null>(null);
  const [signatureObjectUrl, setSignatureObjectUrl] = useState<string | null>(null);
  const [loadedSignatureImg, setLoadedSignatureImg] = useState<HTMLImageElement | null>(null);

  // Saved Custom Studio Presets & Undo Stack (strictly isolated per account)
  const [savedPresets, setSavedPresets] = useState<SavedPosterPreset[]>(() => {
    try {
      const raw = localStorage.getItem(savedPresetsKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [presetSaveName, setPresetSaveName] = useState('');
  const [copiedImage, setCopiedImage] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  const undoStackRef = useRef<
    {
      posterTemplate: PosterTemplateId;
      layoutId: PosterLayoutId;
      aspect: PosterAspect;
      fontStyle: FontStyleId;
      headlineAlign: HeadlineAlign;
      headlineStyle: HeadlineBoxStyle;
      headlineItalic: boolean;
      headlineFirstLineAccent: boolean;
      headlineLineSpacing: HeadlineLineSpacing;
      headlineLetterSpacing: HeadlineTracking;
      headlineTextShadow: boolean;
      headlineUppercase: boolean;
      mastheadUppercase: boolean;
      socialIconStyle: SocialIconStyle;
      paletteId: string;
      colors: PosterPalette;
      headline: string;
      subheadline: string;
      ribbonText: string;
      showRibbon: boolean;
      headlineBgMode: HeadlineBgMode;
      hideBottomHeadline: boolean;
      topHeadlineCard: TopHeadlineCardConfig;
      posterCardFrame: PosterCardFrameMode;
      showResultsBanner: boolean;
      factStamp: FactStampConfig;
      docConfig: DocumentStudioConfig;
    }[]
  >([]);

  // Canvas Drag Interaction State & Mobile Scroll-Down Protection
  const [dragModeEnabled, setDragModeEnabled] = useState(true);
  const [positionsLocked, setPositionsLocked] = useState(false);
  const [scrollGuardLocked, setScrollGuardLocked] = useState<boolean>(true);
  const [selectedTarget, setSelectedTarget] = useState<'xcard' | 'factstamp' | string | null>(null);
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);

  const isEditingLocked = scrollGuardLocked || positionsLocked;

  const unlockForEditing = () => {
    setScrollGuardLocked(false);
    setPositionsLocked(false);
    setDragModeEnabled(true);
  };

  const toggleScrollGuard = () => {
    setScrollGuardLocked((prev) => {
      const next = !prev;
      if (!next) {
        setPositionsLocked(false);
        setDragModeEnabled(true);
      }
      return next;
    });
  };

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const mainFileInputRef = useRef<HTMLInputElement>(null);
  const mainVideoInputRef = useRef<HTMLInputElement>(null);
  const circleFileInputRef = useRef<HTMLInputElement>(null);
  const xAvatarFileInputRef = useRef<HTMLInputElement>(null);
  const emblemFileInputRef = useRef<HTMLInputElement>(null);
  const signatureFileInputRef = useRef<HTMLInputElement>(null);

  // Keep latest hitboxes & stage bounds in refs for exact 1:1 pointer dragging
  const circleHitboxesRef = useRef<{ id: string; cx: number; cy: number; r: number }[]>([]);
  const xCardHitboxRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const factStampHitboxRef = useRef<{
    cx: number;
    cy: number;
    w: number;
    h: number;
    angleRad: number;
  } | null>(null);
  const stageBoundsRef = useRef<{ top: number; bottom: number; width: number; height: number }>({
    top: 84,
    bottom: 1056,
    width: 960,
    height: 1152,
  });
  const cardFrameTransformRef = useRef<{ cardX: number; cardY: number; cardScale: number }>({
    cardX: 0,
    cardY: 0,
    cardScale: 1,
  });
  const dragSessionRef = useRef<{
    target: 'xcard' | 'factstamp' | string;
    startXPct: number;
    startYPct: number;
    startClientX: number;
    startClientY: number;
    minXPct: number;
    maxXPct: number;
    minYPct: number;
    maxYPct: number;
  } | null>(null);

  // Cleanup URLs on unmount
  const circleUrlsRef = useRef<string[]>([]);
  useEffect(() => {
    circleUrlsRef.current = circlePhotos.map((c) => c.objectUrl);
  }, [circlePhotos]);

  useEffect(() => {
    return () => {
      if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
    };
  }, [photoObjectUrl]);

  useEffect(() => {
    return () => {
      if (emblemObjectUrl) URL.revokeObjectURL(emblemObjectUrl);
    };
  }, [emblemObjectUrl]);

  useEffect(() => {
    return () => {
      if (signatureObjectUrl) URL.revokeObjectURL(signatureObjectUrl);
    };
  }, [signatureObjectUrl]);

  useEffect(() => {
    return () => {
      if (xCard.avatarUrl) URL.revokeObjectURL(xCard.avatarUrl);
    };
  }, [xCard.avatarUrl]);

  useEffect(() => {
    return () => {
      circleUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  useEffect(() => {
    return () => {
      if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
    };
  }, [videoObjectUrl]);

  useEffect(() => {
    return () => {
      videoExportAbortRef.current?.abort();
    };
  }, []);

  // Load Custom Emblem / Logo & Signature Images
  useEffect(() => {
    if (!emblemObjectUrl) {
      setLoadedEmblemImg(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setLoadedEmblemImg(img);
    };
    img.onerror = () => {
      if (!cancelled) setLoadedEmblemImg(null);
    };
    img.src = emblemObjectUrl;
    return () => {
      cancelled = true;
    };
  }, [emblemObjectUrl]);

  useEffect(() => {
    if (!signatureObjectUrl) {
      setLoadedSignatureImg(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setLoadedSignatureImg(img);
    };
    img.onerror = () => {
      if (!cancelled) setLoadedSignatureImg(null);
    };
    img.src = signatureObjectUrl;
    return () => {
      cancelled = true;
    };
  }, [signatureObjectUrl]);

  // Publish State
  const [publishBoard, setPublishBoard] = useState<PrimaryBoard>('Kijiweni');
  const [publishMode, setPublishMode] = useState<PublishMode>('with_text');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [hasCustomPostTitle, setHasCustomPostTitle] = useState(false);
  const [hasCustomPostBody, setHasCustomPostBody] = useState(false);
  const [postTagsRaw, setPostTagsRaw] = useState('habari, malosha');
  const [publishing, setPublishing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [sendingToMakala, setSendingToMakala] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [publishedResult, setPublishedResult] = useState<{
    topicId: string;
    board: PrimaryBoard;
  } | null>(null);
  const [likedKijiweniPosts, setLikedKijiweniPosts] = useState<LikedKijiweniStudioPost[]>(() =>
    listLikedKijiweniPostsForStudio(userUid)
  );
  const [importingKijiweniId, setImportingKijiweniId] = useState<string | null>(null);
  const [shareCaptionLength, setShareCaptionLength] = useState<StudioShareCaptionLength>('long');
  const [shareModalData, setShareModalData] = useState<{
    open: boolean;
    previewUrl: string;
    blob: Blob | null;
    fileName: string;
    caption: string;
    shareUrl: string;
    captionLength: StudioShareCaptionLength;
  }>({
    open: false,
    previewUrl: '',
    blob: null,
    fileName: 'malosha-poster.png',
    caption: '',
    shareUrl: 'https://maloshaforums.web.app',
    captionLength: 'long',
  });
  const pendingKijiweniImportRef = useRef<LikedKijiweniStudioPost | null>(
    consumePendingStudioKijiweniImport(userUid)
  );

  // Independent Per-Template Persistent Vault & Blob Refs
  const templateVaultRef = useRef<Record<PosterTemplateId, TemplateSnapshotState>>(
    createAllDefaultTemplatesMap()
  );
  const mainPhotoBlobRef = useRef<Blob | null>(null);
  const emblemBlobRef = useRef<Blob | null>(null);
  const signatureBlobRef = useRef<Blob | null>(null);
  const mainVideoBlobRef = useRef<File | Blob | null>(null);
  const circleBlobsRef = useRef<Map<string, Blob>>(new Map());
  const xAvatarBlobRef = useRef<Blob | null>(null);
  const draftHydratedRef = useRef(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const snapshotCurrentTemplate = useCallback(
    (targetId: PosterTemplateId = posterTemplate): TemplateSnapshotState => ({
      posterTemplate: targetId,
      mediaMode,
      activeTab,
      layoutId,
      aspect,
      fontStyle,
      headlineAlign,
      headlineStyle,
      headlineItalic,
      headlineFirstLineAccent,
      headlineLineSpacing,
      headlineLetterSpacing,
      headlineTextShadow,
      headlineUppercase,
      mastheadUppercase,
      socialIconStyle,
      bylineText,
      photoCredit,
      showOuterBorder,
      outerBorderColor,
      outerBorderWidth,
      mediaFilterPreset,
      mediaBrightness,
      mediaContrast,
      mediaSaturation,
      mediaFitMode,
      mediaFlipX,
      mediaVignette,
      exportScale,
      paletteId,
      colors,
      showMonogram,
      monogramText,
      channelLabel,
      showVerifiedMasthead,
      stampSeal,
      showWatermarkMark,
      showHeaderBar,
      showLivePill,
      dateStamp,
      showRibbon,
      ribbonText,
      locationTag,
      headline,
      subheadline,
      headlineSize,
      scrimStrength,
      headlineBgMode,
      hideBottomHeadline,
      topHeadlineCard,
      posterCardFrame,
      posterFrameExplicit,
      textBackdropOpacity,
      circlesBehindText,
      footerLink,
      footerHandle,
      enabledSocials,
      showResultsBanner,
      resultsPromoText,
      photoZoom,
      photoOffsetX,
      photoOffsetY,
      mainPhotoBlob: mainPhotoBlobRef.current,
      emblemBlob: emblemBlobRef.current,
      signatureBlob: signatureBlobRef.current,
      circles: circlePhotos.map((c) => ({
        id: c.id,
        blob: circleBlobsRef.current.get(c.id) || null,
        xPct: c.xPct,
        yPct: c.yPct,
        sizePct: c.sizePct,
        borderWidth: c.borderWidth,
        borderColor: c.borderColor,
        caption: c.caption,
      })),
      xCard: {
        enabled: xCard.enabled,
        theme: xCard.theme,
        displayName: xCard.displayName,
        handle: xCard.handle,
        verifyType: xCard.verifyType,
        body: xCard.body,
        timestamp: xCard.timestamp,
        showMetrics: xCard.showMetrics,
        replies: xCard.replies,
        reposts: xCard.reposts,
        likes: xCard.likes,
        views: xCard.views,
        xPct: xCard.xPct,
        yPct: xCard.yPct,
        widthPct: xCard.widthPct,
        avatarBlob: xAvatarBlobRef.current,
      },
      factStamp,
      docConfig,
      dragModeEnabled,
      positionsLocked,
      publishBoard,
      publishMode,
      postTitle,
      postBody,
      postTagsRaw,
      hasCustomPostTitle,
      hasCustomPostBody,
    }),
    [
      posterTemplate,
      mediaMode,
      activeTab,
      layoutId,
      aspect,
      fontStyle,
      headlineAlign,
      headlineStyle,
      headlineItalic,
      headlineFirstLineAccent,
      headlineLineSpacing,
      headlineLetterSpacing,
      headlineTextShadow,
      headlineUppercase,
      mastheadUppercase,
      socialIconStyle,
      bylineText,
      photoCredit,
      showOuterBorder,
      outerBorderColor,
      outerBorderWidth,
      mediaFilterPreset,
      mediaBrightness,
      mediaContrast,
      mediaSaturation,
      mediaFitMode,
      mediaFlipX,
      mediaVignette,
      exportScale,
      paletteId,
      colors,
      showMonogram,
      monogramText,
      channelLabel,
      showVerifiedMasthead,
      stampSeal,
      showWatermarkMark,
      showHeaderBar,
      showLivePill,
      dateStamp,
      showRibbon,
      ribbonText,
      locationTag,
      headline,
      subheadline,
      headlineSize,
      scrimStrength,
      headlineBgMode,
      hideBottomHeadline,
      topHeadlineCard,
      posterCardFrame,
      posterFrameExplicit,
      textBackdropOpacity,
      circlesBehindText,
      footerLink,
      footerHandle,
      enabledSocials,
      showResultsBanner,
      resultsPromoText,
      photoZoom,
      photoOffsetX,
      photoOffsetY,
      circlePhotos,
      xCard,
      factStamp,
      docConfig,
      dragModeEnabled,
      positionsLocked,
      publishBoard,
      publishMode,
      postTitle,
      postBody,
      postTagsRaw,
      hasCustomPostTitle,
      hasCustomPostBody,
      photoObjectUrl,
    ]
  );

  const hydrateSeqRef = useRef(0);

  const hydrateTemplateState = useCallback((snap: TemplateSnapshotState) => {
    const seq = ++hydrateSeqRef.current;

    setPosterTemplate(snap.posterTemplate);
    setMediaMode(snap.mediaMode || 'image');
    if (snap.activeTab) setActiveTab(snap.activeTab);
    setLayoutId(snap.layoutId || 'bbc_classic');
    setAspect(snap.aspect || '5:6');
    setFontStyle(snap.fontStyle || 'sans');
    setHeadlineAlign(snap.headlineAlign || 'left');
    setHeadlineStyle(snap.headlineStyle || 'classic');
    setHeadlineItalic(Boolean(snap.headlineItalic));
    setHeadlineFirstLineAccent(Boolean(snap.headlineFirstLineAccent));
    setHeadlineLineSpacing(snap.headlineLineSpacing || 'normal');
    setHeadlineLetterSpacing(snap.headlineLetterSpacing || 'normal');
    setHeadlineTextShadow(Boolean(snap.headlineTextShadow));
    setHeadlineUppercase(Boolean(snap.headlineUppercase));
    setMastheadUppercase(snap.mastheadUppercase !== false);
    setSocialIconStyle(snap.socialIconStyle || 'color');
    setBylineText(snap.bylineText || '');
    setPhotoCredit(snap.photoCredit || '');
    setShowOuterBorder(Boolean(snap.showOuterBorder));
    setOuterBorderColor(snap.outerBorderColor || '#F5A623');
    setOuterBorderWidth(typeof snap.outerBorderWidth === 'number' ? snap.outerBorderWidth : 6);
    setMediaFilterPreset(snap.mediaFilterPreset || 'none');
    setMediaBrightness(typeof snap.mediaBrightness === 'number' ? snap.mediaBrightness : 100);
    setMediaContrast(typeof snap.mediaContrast === 'number' ? snap.mediaContrast : 100);
    setMediaSaturation(typeof snap.mediaSaturation === 'number' ? snap.mediaSaturation : 100);
    setMediaFitMode(snap.mediaFitMode || 'cover');
    setMediaFlipX(Boolean(snap.mediaFlipX));
    setMediaVignette(typeof snap.mediaVignette === 'number' ? snap.mediaVignette : 0);
    setExportScale(snap.exportScale === 2 ? 2 : 1);
    setPaletteId(snap.paletteId || 'bbc_crimson');
    setColors(snap.colors || PALETTE_PRESETS[0]);
    setShowMonogram(Boolean(snap.showMonogram));
    setMonogramText(typeof snap.monogramText === 'string' ? snap.monogramText : 'MLS');
    setChannelLabel(typeof snap.channelLabel === 'string' ? snap.channelLabel : 'MALOSHA FORUMS');
    setShowVerifiedMasthead(Boolean(snap.showVerifiedMasthead));
    setStampSeal(snap.stampSeal || 'none');
    setShowWatermarkMark(Boolean(snap.showWatermarkMark));
    setShowHeaderBar(snap.showHeaderBar !== false);
    setShowLivePill(Boolean(snap.showLivePill));
    setDateStamp(typeof snap.dateStamp === 'string' ? snap.dateStamp : getFormattedTodayStamp());
    setShowRibbon(Boolean(snap.showRibbon));
    setRibbonText(typeof snap.ribbonText === 'string' ? snap.ribbonText : 'BREAKING NEWS');
    setLocationTag(typeof snap.locationTag === 'string' ? snap.locationTag : '');
    setHeadline(typeof snap.headline === 'string' ? snap.headline : '');
    setSubheadline(typeof snap.subheadline === 'string' ? snap.subheadline : '');
    setHeadlineSize(snap.headlineSize || 'normal');
    setScrimStrength(typeof snap.scrimStrength === 'number' ? snap.scrimStrength : 44);
    setHeadlineBgMode(snap.headlineBgMode || 'solid');
    setHideBottomHeadline(Boolean(snap.hideBottomHeadline));
    setTopHeadlineCard({ ...DEFAULT_TOP_HEADLINE_CARD, ...(snap.topHeadlineCard || {}) });
    setPosterCardFrame(
      snap.posterCardFrame === 'full_bleed' || snap.posterFrameExplicit
        ? snap.posterCardFrame
        : 'full_bleed'
    );
    setPosterFrameExplicit(Boolean(snap.posterFrameExplicit));
    setTextBackdropOpacity(typeof snap.textBackdropOpacity === 'number' ? snap.textBackdropOpacity : 0);
    setCirclesBehindText(Boolean(snap.circlesBehindText));
    setFooterLink(typeof snap.footerLink === 'string' ? snap.footerLink : 'https://maloshaforums.web.app');
    setFooterHandle(typeof snap.footerHandle === 'string' ? snap.footerHandle : '');
    setEnabledSocials(Array.isArray(snap.enabledSocials) ? snap.enabledSocials : []);
    setShowResultsBanner(Boolean(snap.showResultsBanner));
    setResultsPromoText(
      typeof snap.resultsPromoText === 'string'
        ? snap.resultsPromoText
        : 'Powered by Malosha Results System — Mfumo wa Matokeo Mtandaoni'
    );
    setPhotoZoom(typeof snap.photoZoom === 'number' ? snap.photoZoom : 1);
    setPhotoOffsetX(typeof snap.photoOffsetX === 'number' ? snap.photoOffsetX : 0);
    setPhotoOffsetY(typeof snap.photoOffsetY === 'number' ? snap.photoOffsetY : 0);
    setDragModeEnabled(snap.dragModeEnabled !== false);
    setPositionsLocked(Boolean(snap.positionsLocked));
    setPublishBoard(snap.publishBoard || 'Kijiweni');
    setPublishMode(snap.publishMode || 'with_text');
    setPostTitle(typeof snap.postTitle === 'string' ? snap.postTitle : '');
    setPostBody(typeof snap.postBody === 'string' ? snap.postBody : '');
    setPostTagsRaw(typeof snap.postTagsRaw === 'string' ? snap.postTagsRaw : 'habari, malosha');
    setHasCustomPostTitle(Boolean(snap.hasCustomPostTitle));
    setHasCustomPostBody(Boolean(snap.hasCustomPostBody));
    setFactStamp({ ...DEFAULT_FACT_STAMP, ...(snap.factStamp || {}) });
    setDocConfig({
      ...createDefaultTemplateState(snap.posterTemplate).docConfig,
      ...(snap.docConfig || {}),
    });
    setSelectedTarget(null);
    setSelectedCircleId(null);

    // Main Photo Blob
    mainPhotoBlobRef.current = snap.mainPhotoBlob || null;
    if (snap.mainPhotoBlob && snap.mainPhotoBlob.size > 0) {
      setPhotoObjectUrl(URL.createObjectURL(snap.mainPhotoBlob));
    } else {
      setPhotoObjectUrl(null);
      setLoadedPhoto(null);
    }

    // Emblem Blob
    emblemBlobRef.current = snap.emblemBlob || null;
    if (snap.emblemBlob && snap.emblemBlob.size > 0) {
      setEmblemObjectUrl(URL.createObjectURL(snap.emblemBlob));
    } else {
      setEmblemObjectUrl(null);
      setLoadedEmblemImg(null);
    }

    // Signature Blob
    signatureBlobRef.current = snap.signatureBlob || null;
    if (snap.signatureBlob && snap.signatureBlob.size > 0) {
      setSignatureObjectUrl(URL.createObjectURL(snap.signatureBlob));
    } else {
      setSignatureObjectUrl(null);
      setLoadedSignatureImg(null);
    }

    // Circles & X Card Avatar Blobs
    circleBlobsRef.current.clear();
    if (!Array.isArray(snap.circles) || snap.circles.length === 0) {
      setCirclePhotos([]);
    } else {
      void (async () => {
        const restoredCircles: CirclePhotoItem[] = [];
        for (const c of snap.circles) {
          const loaded = await blobToImageElement(c.blob);
          if (hydrateSeqRef.current !== seq) return;
          if (loaded && c.blob) {
            circleBlobsRef.current.set(c.id, c.blob);
            restoredCircles.push({
              id: c.id,
              objectUrl: loaded.objectUrl,
              img: loaded.img,
              xPct: c.xPct,
              yPct: c.yPct,
              sizePct: c.sizePct,
              borderWidth: c.borderWidth,
              borderColor: c.borderColor,
              caption: c.caption,
            });
          }
        }
        if (hydrateSeqRef.current === seq) {
          setCirclePhotos(restoredCircles);
        }
      })();
    }

    const xSnap = snap.xCard;
    xAvatarBlobRef.current = xSnap?.avatarBlob || null;
    if (xSnap?.avatarBlob && xSnap.avatarBlob.size > 0) {
      void blobToImageElement(xSnap.avatarBlob).then((loadedAvatar) => {
        if (hydrateSeqRef.current !== seq) return;
        const { avatarBlob: _b, ...restX } = xSnap;
        setXCard({
          ...restX,
          avatarUrl: loadedAvatar?.objectUrl || null,
          avatarImg: loadedAvatar?.img || null,
        });
      });
    } else {
      const { avatarBlob: _b, ...restX } = xSnap || createDefaultTemplateState(snap.posterTemplate).xCard;
      setXCard({
        ...restX,
        avatarUrl: null,
        avatarImg: null,
      });
    }
  }, []);

  const buildDraftPayload = useCallback((): PosterStudioDraftV2Payload => {
    const activeSnap = snapshotCurrentTemplate(posterTemplate);
    const updatedMap: Record<PosterTemplateId, TemplateSnapshotState> = {
      ...templateVaultRef.current,
      [posterTemplate]: activeSnap,
    };
    templateVaultRef.current = updatedMap;
    return {
      activeTemplate: posterTemplate,
      templates: updatedMap,
      savedAt: Date.now(),
    };
  }, [posterTemplate, snapshotCurrentTemplate]);

  const latestDraftBuilderRef = useRef(buildDraftPayload);
  useEffect(() => {
    latestDraftBuilderRef.current = buildDraftPayload;
  }, [buildDraftPayload]);

  const mediaSlotKey = useCallback(
    (tplId: PosterTemplateId, slot: string) => `${posterDraftKey}__${tplId}__${slot}`,
    [posterDraftKey]
  );

  const persistPosterDraft = useCallback(
    async (payload: PosterStudioDraftV2Payload) => {
      await saveStudioDraft(posterDraftKey, payload);
      // Redundantly persist every template's active media blobs in the dedicated media_blobs store
      const templateIds: PosterTemplateId[] = [
        'poster_1',
        'poster_2',
        'bbc_card',
        'quote_editorial',
        'letter_family',
        'letter_official',
      ];
      const mediaTasks: Promise<unknown>[] = [];
      for (const tplId of templateIds) {
        const snap = payload.templates[tplId];
        if (!snap) continue;
        if (isReadableBlob(snap.mainPhotoBlob)) {
          mediaTasks.push(
            saveStudioMediaBlob(mediaSlotKey(tplId, 'main'), snap.mainPhotoBlob)
          );
        }
        if (isReadableBlob(snap.emblemBlob)) {
          mediaTasks.push(
            saveStudioMediaBlob(mediaSlotKey(tplId, 'emblem'), snap.emblemBlob)
          );
        }
        if (isReadableBlob(snap.signatureBlob)) {
          mediaTasks.push(
            saveStudioMediaBlob(mediaSlotKey(tplId, 'signature'), snap.signatureBlob)
          );
        }
        if (isReadableBlob(snap.xCard?.avatarBlob)) {
          mediaTasks.push(
            saveStudioMediaBlob(mediaSlotKey(tplId, 'xavatar'), snap.xCard!.avatarBlob!)
          );
        }
        if (Array.isArray(snap.circles)) {
          for (const circle of snap.circles) {
            if (isReadableBlob(circle.blob)) {
              mediaTasks.push(
                saveStudioMediaBlob(
                  mediaSlotKey(tplId, `circle_${circle.id}`),
                  circle.blob
                )
              );
            }
          }
        }
      }
      if (mediaTasks.length > 0) {
        await Promise.allSettled(mediaTasks);
      }
      setDraftSavedAt(payload.savedAt);
      if (userUid) {
        void saveUserStudioDraftCloud(
          userUid,
          'poster',
          {
            activeTemplate: payload.activeTemplate,
            templates: payload.templates,
          },
          payload.savedAt
        ).catch(() => {});
      }
    },
    [mediaSlotKey, posterDraftKey, userUid]
  );

  const latestPersistRef = useRef(persistPosterDraft);
  useEffect(() => {
    latestPersistRef.current = persistPosterDraft;
  }, [persistPosterDraft]);

  // Hydrate strictly per-account multi-template draft (uid-scoped local + owner-only private cloud)
  useEffect(() => {
    let cancelled = false;
    draftHydratedRef.current = false;
    void (async () => {
      try {
        const [draftV3Local, savedVideo, cloudDraft, cloudPresets] = await Promise.all([
          loadStudioDraft<PosterStudioDraftV2Payload>(posterDraftKey),
          loadStudioDraft<{ blob: Blob; fileName: string }>(posterVideoBlobKey),
          userUid
            ? loadUserStudioDraftCloud<{
                activeTemplate?: PosterTemplateId;
                templates?: Partial<Record<PosterTemplateId, Partial<TemplateSnapshotState>>>;
              }>(userUid, 'poster').catch(() => null)
            : Promise.resolve(null),
          userUid
            ? loadUserStudioDraftCloud<{ items?: SavedPosterPreset[] }>(
                userUid,
                'poster_presets'
              ).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (cancelled) return;

        if (savedVideo?.blob && savedVideo.blob.size > 0) {
          mainVideoBlobRef.current = savedVideo.blob;
          setVideoFileName(savedVideo.fileName || 'video-ya-poster.mp4');
          setVideoObjectUrl(URL.createObjectURL(savedVideo.blob));
        }

        if (cloudPresets?.payload && Array.isArray(cloudPresets.payload.items)) {
          const cloudPresetItems = cloudPresets.payload.items;
          setSavedPresets((localList) => {
            if (localList.length === 0 && cloudPresetItems.length > 0) {
              try {
                localStorage.setItem(savedPresetsKey, JSON.stringify(cloudPresetItems));
              } catch {
                // Ignore
              }
              return cloudPresetItems;
            }
            return localList;
          });
        }

        const mergeSnap = (
          baseSnap: TemplateSnapshotState,
          cloudSnap?: Partial<TemplateSnapshotState> | null
        ): TemplateSnapshotState => {
          if (!cloudSnap) return baseSnap;
          return {
            ...baseSnap,
            ...cloudSnap,
            docConfig: cloudSnap.docConfig
              ? { ...baseSnap.docConfig, ...cloudSnap.docConfig }
              : baseSnap.docConfig,
            xCard: cloudSnap.xCard
              ? {
                  ...baseSnap.xCard,
                  ...cloudSnap.xCard,
                  avatarBlob: baseSnap.xCard?.avatarBlob ?? null,
                }
              : baseSnap.xCard,
            mainPhotoBlob: baseSnap.mainPhotoBlob ?? null,
            emblemBlob: baseSnap.emblemBlob ?? null,
            signatureBlob: baseSnap.signatureBlob ?? null,
            circles: Array.isArray(baseSnap.circles) ? baseSnap.circles : [],
          };
        };

        const defaults = createAllDefaultTemplatesMap();
        const localTemplates = draftV3Local?.templates;
        const cloudTemplates = cloudDraft?.payload?.templates;
        const cloudIsNewer = Boolean(
          cloudDraft && cloudDraft.savedAtMs > (draftV3Local?.savedAt || 0)
        );

        if (localTemplates || cloudTemplates) {
          const baseMap: Record<PosterTemplateId, TemplateSnapshotState> = {
            poster_1: { ...defaults.poster_1, ...(localTemplates?.poster_1 || {}) },
            poster_2: { ...defaults.poster_2, ...(localTemplates?.poster_2 || {}) },
            bbc_card: { ...defaults.bbc_card, ...(localTemplates?.bbc_card || {}) },
            quote_editorial: { ...defaults.quote_editorial, ...(localTemplates?.quote_editorial || {}) },
            letter_family: { ...defaults.letter_family, ...(localTemplates?.letter_family || {}) },
            letter_official: { ...defaults.letter_official, ...(localTemplates?.letter_official || {}) },
          };
          const mergedMap: Record<PosterTemplateId, TemplateSnapshotState> = cloudIsNewer
            ? {
                poster_1: mergeSnap(baseMap.poster_1, cloudTemplates?.poster_1),
                poster_2: mergeSnap(baseMap.poster_2, cloudTemplates?.poster_2),
                bbc_card: mergeSnap(baseMap.bbc_card, cloudTemplates?.bbc_card),
                quote_editorial: mergeSnap(baseMap.quote_editorial, cloudTemplates?.quote_editorial),
                letter_family: mergeSnap(baseMap.letter_family, cloudTemplates?.letter_family),
                letter_official: mergeSnap(baseMap.letter_official, cloudTemplates?.letter_official),
              }
            : baseMap;

          const templateIds: PosterTemplateId[] = [
            'poster_1',
            'poster_2',
            'bbc_card',
            'quote_editorial',
            'letter_family',
            'letter_official',
          ];
          await Promise.all(
            templateIds.map(async (tplId) => {
              const snap = mergedMap[tplId];
              if (!isReadableBlob(snap.mainPhotoBlob)) {
                const recovered = await loadStudioMediaBlob(mediaSlotKey(tplId, 'main'));
                if (isReadableBlob(recovered)) snap.mainPhotoBlob = recovered;
              }
              if (!isReadableBlob(snap.emblemBlob)) {
                const recovered = await loadStudioMediaBlob(mediaSlotKey(tplId, 'emblem'));
                if (isReadableBlob(recovered)) snap.emblemBlob = recovered;
              }
              if (!isReadableBlob(snap.signatureBlob)) {
                const recovered = await loadStudioMediaBlob(mediaSlotKey(tplId, 'signature'));
                if (isReadableBlob(recovered)) snap.signatureBlob = recovered;
              }
              if (snap.xCard && !isReadableBlob(snap.xCard.avatarBlob)) {
                const recovered = await loadStudioMediaBlob(mediaSlotKey(tplId, 'xavatar'));
                if (isReadableBlob(recovered)) snap.xCard.avatarBlob = recovered;
              }
              if (Array.isArray(snap.circles) && snap.circles.length > 0) {
                for (const c of snap.circles) {
                  if (!isReadableBlob(c.blob)) {
                    const recovered = await loadStudioMediaBlob(
                      mediaSlotKey(tplId, `circle_${c.id}`)
                    );
                    if (isReadableBlob(recovered)) c.blob = recovered;
                  }
                }
              }
            })
          );
          if (cancelled) return;

          templateVaultRef.current = mergedMap;
          const activeId =
            (cloudIsNewer ? cloudDraft?.payload?.activeTemplate : draftV3Local?.activeTemplate) ||
            draftV3Local?.activeTemplate ||
            cloudDraft?.payload?.activeTemplate ||
            'poster_1';
          hydrateTemplateState(mergedMap[activeId] || mergedMap.poster_1);
          const effectiveSavedAt = Math.max(
            draftV3Local?.savedAt || 0,
            cloudDraft?.savedAtMs || 0
          );
          if (effectiveSavedAt > 0) setDraftSavedAt(effectiveSavedAt);
        }
        void requestPersistentStudioStorage();
      } finally {
        if (!cancelled) {
          draftHydratedRef.current = true;
          const queued =
            pendingKijiweniImportRef.current || consumePendingStudioKijiweniImport(userUid);
          pendingKijiweniImportRef.current = null;
          if (queued) {
            void applyKijiweniPostToPosterRef.current(queued);
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mediaSlotKey, posterDraftKey, posterVideoBlobKey, savedPresetsKey, userUid, hydrateTemplateState]);

  const applyKijiweniPostToPoster = useCallback(
    async (item: LikedKijiweniStudioPost) => {
      const cleanTitle = (item.title || '').trim().replace(/\s*\n+\s*/g, ' ');
      setImportingKijiweniId(item.id);
      try {
        if (cleanTitle) {
          setHeadline(cleanTitle);
          setPostTitle((prev) =>
            hasCustomPostTitle && prev.trim() ? prev : cleanTitle.slice(0, 140)
          );
        }
        setMediaMode('image');

        if (item.imageUrl) {
          const blob = await fetchImageBlobForCanvas(item.imageUrl);
          if (blob) {
            const stableBlob = (await materializeToStableBlob(blob)) || blob;
            // Atomically replace any existing photo or video in Studio with the imported Kijiweni image
            mainVideoBlobRef.current = null;
            setVideoObjectUrl(null);
            setVideoFileName('');
            mainPhotoBlobRef.current = stableBlob;
            void saveStudioMediaBlob(mediaSlotKey(posterTemplate, 'main'), stableBlob);
            setLoadedPhoto(null);
            setPhotoObjectUrl(URL.createObjectURL(stableBlob));
            setPhotoZoom(1);
            setPhotoOffsetX(0);
            setPhotoOffsetY(0);
            setPublishedResult(null);
          } else {
            onToast(
              tr(
                'Kichwa kimewekwa! Picha ya nje haikupakuliwa moja kwa moja — unaweza kuipakia kutoka kifaa chako.',
                'Headline applied! External photo was blocked by source — please upload image manually.'
              ),
              'error'
            );
            return;
          }
        }
        onToast(
          tr(
            'Kichwa na picha kutoka Kijiweni vimewekwa bila kubadili mpangilio wako wa Poster!',
            'Kijiweni headline & photo applied with all your poster settings preserved!'
          )
        );
      } finally {
        setImportingKijiweniId((curr) => (curr === item.id ? null : curr));
      }
    },
    [hasCustomPostTitle, mediaSlotKey, onToast, posterTemplate, tr]
  );
  const applyKijiweniPostToPosterRef = useRef(applyKijiweniPostToPoster);
  applyKijiweniPostToPosterRef.current = applyKijiweniPostToPoster;

  useEffect(() => {
    setLikedKijiweniPosts(listLikedKijiweniPostsForStudio(userUid));
    return subscribeKijiweniStudioChange(() => {
      setLikedKijiweniPosts(listLikedKijiweniPostsForStudio(userUid));
      const pending = consumePendingStudioKijiweniImport(userUid);
      if (pending) {
        if (draftHydratedRef.current) {
          void applyKijiweniPostToPosterRef.current(pending);
        } else {
          pendingKijiweniImportRef.current = pending;
        }
      }
    });
  }, [userUid]);

  useEffect(() => {
    return () => {
      if (shareModalData.previewUrl) {
        URL.revokeObjectURL(shareModalData.previewUrl);
      }
    };
  }, [shareModalData.previewUrl]);

  // Fast Auto-Save on every edit & uploaded photo/media change (survives phone shutdown across weeks)
  useEffect(() => {
    if (!draftHydratedRef.current) return;
    const timer = window.setTimeout(() => {
      const payload = buildDraftPayload();
      void persistPosterDraft(payload);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [buildDraftPayload, persistPosterDraft]);

  // Immediate flush on unmount / tab switch / phone sleep / pagehide
  useEffect(() => {
    const flushNow = () => {
      if (!draftHydratedRef.current) return;
      void latestPersistRef.current(latestDraftBuilderRef.current());
    };
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      flushNow();
    };
  }, []);

  const applyPoster2SignatureLook = (force = false) => {
    const pressNavy = PALETTE_PRESETS.find((p) => p.id === 'malosha_press_navy') || PALETTE_PRESETS[1];
    applyPalettePreset(pressNavy);
    setAspect('5:6');
    setFontStyle('sans');
    setHeadlineAlign('center');
    setHeadlineUppercase(true);
    setMastheadUppercase(false);
    setSocialIconStyle('white_circle');
    setEnabledSocials(['facebook', 'instagram', 'x']);
    setShowMonogram(false);
    setShowLivePill(false);
    setShowVerifiedMasthead(false);
    setShowHeaderBar(true);
    setShowRibbon(true);
    setHeadlineBgMode('solid');
    setShowResultsBanner(false);
    setShowOuterBorder(false);
    setStampSeal('none');
    setShowWatermarkMark(false);

    if (force) {
      setChannelLabel('maloshaforums.com');
      setFooterLink('maloshaforums.com');
      setRibbonText('HABARI');
      setLocationTag('Pwani, Tanzania');
      setDateStamp(getFormattedSwahiliTodayStamp());
      setHeadline('RAIS SAMIA AZINDUA MRADI MKUBWA WA MAJI MKURANGA LEO');
      setSubheadline('');
    }
  };

  const handleSelectPosterTemplate = (next: PosterTemplateId) => {
    if (next === posterTemplate) return;
    // Freeze active template edits inside its own independent vault slot before switching
    templateVaultRef.current[posterTemplate] = snapshotCurrentTemplate(posterTemplate);
    const nextSnap = templateVaultRef.current[next] || createDefaultTemplateState(next);
    hydrateTemplateState(nextSnap);

    // Immediately persist so reload keeps the chosen template & saved slot
    if (draftHydratedRef.current) {
      const nextPayload: PosterStudioDraftV2Payload = {
        activeTemplate: next,
        templates: templateVaultRef.current,
        savedAt: Date.now(),
      };
      void persistPosterDraft(nextPayload);
    }

    const cardInfo = POSTER_TEMPLATE_CARDS.find((c) => c.id === next);
    onToast(
      tr(
        `${cardInfo?.nameSw || next} imefunguliwa — kila muundo unahifadhiwa peke yake!`,
        `${cardInfo?.nameEn || next} active — each template keeps independent edits!`
      )
    );
  };

  const applyFilterPreset = (preset: MediaFilterPreset) => {
    setMediaFilterPreset(preset);
    if (preset === 'none') {
      setMediaBrightness(100);
      setMediaContrast(100);
      setMediaSaturation(100);
    } else if (preset === 'vivid') {
      setMediaBrightness(104);
      setMediaContrast(114);
      setMediaSaturation(126);
    } else if (preset === 'cinema') {
      setMediaBrightness(96);
      setMediaContrast(118);
      setMediaSaturation(88);
    } else if (preset === 'bw') {
      setMediaBrightness(104);
      setMediaContrast(120);
      setMediaSaturation(0);
    }
  };

  const pushUndoSnapshot = () => {
    undoStackRef.current = [
      ...undoStackRef.current.slice(-14),
      {
        posterTemplate,
        layoutId,
        aspect,
        fontStyle,
        headlineAlign,
        headlineStyle,
        headlineItalic,
        headlineFirstLineAccent,
        headlineLineSpacing,
        headlineLetterSpacing,
        headlineTextShadow,
        headlineUppercase,
        mastheadUppercase,
        socialIconStyle,
        paletteId,
        colors,
        headline,
        subheadline,
        ribbonText,
        showRibbon,
        headlineBgMode,
        hideBottomHeadline,
        topHeadlineCard,
        posterCardFrame,
        showResultsBanner,
        factStamp,
        docConfig,
      },
    ];
    setUndoCount(undoStackRef.current.length);
  };

  const handleUndoDesign = () => {
    const prev = undoStackRef.current.pop();
    setUndoCount(undoStackRef.current.length);
    if (!prev) return;
    setPosterTemplate(prev.posterTemplate);
    setLayoutId(prev.layoutId);
    setAspect(prev.aspect);
    setFontStyle(prev.fontStyle);
    setHeadlineAlign(prev.headlineAlign);
    setHeadlineStyle(prev.headlineStyle);
    setHeadlineItalic(prev.headlineItalic);
    setHeadlineFirstLineAccent(prev.headlineFirstLineAccent);
    setHeadlineLineSpacing(prev.headlineLineSpacing);
    setHeadlineLetterSpacing(prev.headlineLetterSpacing);
    setHeadlineTextShadow(prev.headlineTextShadow);
    setHeadlineUppercase(prev.headlineUppercase);
    setMastheadUppercase(prev.mastheadUppercase);
    setSocialIconStyle(prev.socialIconStyle);
    setPaletteId(prev.paletteId);
    setColors(prev.colors);
    setHeadline(prev.headline);
    setSubheadline(prev.subheadline);
    setRibbonText(prev.ribbonText);
    setShowRibbon(prev.showRibbon);
    setHeadlineBgMode(prev.headlineBgMode);
    setHideBottomHeadline(prev.hideBottomHeadline);
    setTopHeadlineCard(prev.topHeadlineCard);
    setPosterCardFrame(prev.posterCardFrame);
    setShowResultsBanner(prev.showResultsBanner);
    setFactStamp(prev.factStamp);
    setDocConfig(prev.docConfig);
    onToast(tr('Hatua iliyopita imerudishwa.', 'Previous design restored.'));
  };

  const handleToggleQuickFakeStamp = () => {
    pushUndoSnapshot();
    setFactStamp((prev) => {
      const nextEnabled = !prev.enabled;
      if (nextEnabled) {
        setSelectedTarget('factstamp');
        setPositionsLocked(false);
        setDragModeEnabled(true);
        setActiveTab('stamp');
      } else if (selectedTarget === 'factstamp') {
        setSelectedTarget(null);
      }
      return {
        ...prev,
        enabled: nextEnabled,
        text: prev.text.trim() ? prev.text : 'FAKE',
        color: prev.color || '#DC2626',
      };
    });
  };

  const applyQuickStudioScenario = (
    scenario: 'breaking' | 'fake_factcheck' | 'press_card' | 'sports' | 'urgent'
  ) => {
    pushUndoSnapshot();
    if (scenario === 'breaking') {
      setPosterTemplate('poster_1');
      setLayoutId('bbc_classic');
      setAspect('5:6');
      setFontStyle('sans');
      setHeadlineAlign('left');
      setHeadlineUppercase(false);
      setHeadlineBgMode('solid');
      applyPalettePreset(PALETTE_PRESETS[0]);
      setShowHeaderBar(true);
      setShowLivePill(true);
      setShowRibbon(true);
      setRibbonText('BREAKING NEWS');
      setFactStamp((p) => ({ ...p, enabled: false }));
      onToast(tr('Muonekano wa Breaking Kuu umewekwa.', 'Breaking News look applied.'));
    } else if (scenario === 'fake_factcheck') {
      setPosterTemplate('poster_2');
      applyPoster2SignatureLook(false);
      setRibbonText('UKANUSHO');
      setFactStamp({
        ...DEFAULT_FACT_STAMP,
        enabled: true,
        text: 'FAKE',
        subtitle: 'TAARIFA YA UONGO',
        style: 'grunge_stamp',
        color: '#DC2626',
        scalePct: 120,
        rotationDeg: -15,
        opacityPct: 95,
        xPct: 50,
        yPct: 36,
      });
      setSelectedTarget('factstamp');
      setPositionsLocked(false);
      setDragModeEnabled(true);
      setActiveTab('stamp');
      onToast(tr('Studio ya Ukanusho (FAKE) imeamilishwa!', 'Fake Fact-Check studio active!'));
    } else if (scenario === 'press_card') {
      setPosterTemplate('poster_2');
      applyPoster2SignatureLook(true);
      setFactStamp((p) => ({ ...p, enabled: false }));
      onToast(tr('Malosha Press Card imewekwa.', 'Malosha Press Card applied.'));
    } else if (scenario === 'sports') {
      const sport = PALETTE_PRESETS.find((p) => p.id === 'gold_sport') || PALETTE_PRESETS[8];
      setPosterTemplate('poster_1');
      setLayoutId('diagonal_magazine');
      applyPalettePreset(sport);
      setHeadlineUppercase(true);
      setHeadlineAlign('left');
      setRibbonText('MATOKEO');
      setShowRibbon(true);
      setFactStamp((p) => ({ ...p, enabled: false }));
      onToast(tr('Muonekano wa Michezo & Matokeo umewekwa.', 'Sports & Results look applied.'));
    } else if (scenario === 'urgent') {
      setPosterTemplate('poster_1');
      setLayoutId('urgent_ticker');
      applyPalettePreset(PALETTE_PRESETS[0]);
      setHeadlineUppercase(true);
      setRibbonText('TAARIFA MAALUM');
      setShowRibbon(true);
      setShowLivePill(true);
      setFactStamp((p) => ({ ...p, enabled: false }));
      onToast(tr('Muonekano wa Tahadhari umewekwa.', 'Urgent Alert look applied.'));
    }
  };

  const handleSaveCustomPreset = () => {
    const name = presetSaveName.trim() || `${posterTemplate === 'poster_2' ? 'Press Card' : 'Studio'} ${savedPresets.length + 1}`;
    const item: SavedPosterPreset = {
      id: `preset-${Date.now()}`,
      name: name.slice(0, 28),
      posterTemplate,
      layoutId,
      aspect,
      fontStyle,
      headlineAlign,
      headlineStyle,
      headlineItalic,
      headlineFirstLineAccent,
      headlineLineSpacing,
      headlineLetterSpacing,
      headlineTextShadow,
      headlineUppercase,
      mastheadUppercase,
      socialIconStyle,
      paletteId,
      colors,
      showMonogram,
      monogramText,
      channelLabel,
      showVerifiedMasthead,
      showHeaderBar,
      showLivePill,
      showRibbon,
      ribbonText,
      showResultsBanner,
      showOuterBorder,
      outerBorderColor,
      outerBorderWidth,
      headlineBgMode,
      posterCardFrame,
      hideBottomHeadline,
      topHeadlineCard,
    };
    const next = [item, ...savedPresets].slice(0, 6);
    setSavedPresets(next);
    setPresetSaveName('');
    try {
      localStorage.setItem(savedPresetsKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
    if (userUid) {
      void saveUserStudioDraftCloud(userUid, 'poster_presets', { items: next }, Date.now()).catch(
        () => {}
      );
    }
    onToast(tr(`Kiolezo "${item.name}" kimehifadhiwa!`, `Preset "${item.name}" saved!`));
  };

  const handleApplySavedPreset = (preset: SavedPosterPreset) => {
    pushUndoSnapshot();
    setPosterTemplate(preset.posterTemplate);
    setLayoutId(preset.layoutId);
    setAspect(preset.aspect);
    setFontStyle(preset.fontStyle);
    setHeadlineAlign(preset.headlineAlign);
    setHeadlineStyle(preset.headlineStyle || 'classic');
    setHeadlineItalic(Boolean(preset.headlineItalic));
    setHeadlineFirstLineAccent(Boolean(preset.headlineFirstLineAccent));
    setHeadlineLineSpacing(preset.headlineLineSpacing || 'normal');
    setHeadlineLetterSpacing(preset.headlineLetterSpacing || 'normal');
    setHeadlineTextShadow(Boolean(preset.headlineTextShadow));
    setHeadlineUppercase(preset.headlineUppercase);
    setMastheadUppercase(preset.mastheadUppercase);
    setSocialIconStyle(preset.socialIconStyle);
    setPaletteId(preset.paletteId);
    setColors(preset.colors);
    setShowMonogram(preset.showMonogram);
    setMonogramText(preset.monogramText);
    setChannelLabel(preset.channelLabel);
    setShowVerifiedMasthead(preset.showVerifiedMasthead);
    setShowHeaderBar(preset.showHeaderBar);
    setShowLivePill(preset.showLivePill);
    setShowRibbon(preset.showRibbon);
    setRibbonText(preset.ribbonText);
    setShowResultsBanner(preset.showResultsBanner);
    setShowOuterBorder(preset.showOuterBorder);
    setOuterBorderColor(preset.outerBorderColor);
    setOuterBorderWidth(preset.outerBorderWidth);
    setHeadlineBgMode(preset.headlineBgMode);
    if (preset.posterCardFrame) setPosterCardFrame(preset.posterCardFrame);
    if (typeof preset.hideBottomHeadline === 'boolean') setHideBottomHeadline(preset.hideBottomHeadline);
    if (preset.topHeadlineCard) setTopHeadlineCard({ ...DEFAULT_TOP_HEADLINE_CARD, ...preset.topHeadlineCard });
    onToast(tr(`Kiolezo "${preset.name}" kimetumika!`, `Preset "${preset.name}" applied!`));
  };

  const handleDeleteSavedPreset = (id: string) => {
    const next = savedPresets.filter((p) => p.id !== id);
    setSavedPresets(next);
    try {
      localStorage.setItem(savedPresetsKey, JSON.stringify(next));
    } catch {
      // Ignore
    }
    if (userUid) {
      void saveUserStudioDraftCloud(userUid, 'poster_presets', { items: next }, Date.now()).catch(
        () => {}
      );
    }
  };

  const handleResetPosterDraft = async () => {
    const fresh = createDefaultTemplateState(posterTemplate);
    templateVaultRef.current[posterTemplate] = fresh;
    hydrateTemplateState(fresh);
    if (draftHydratedRef.current) {
      await persistPosterDraft({
        activeTemplate: posterTemplate,
        templates: templateVaultRef.current,
        savedAt: Date.now(),
      });
    }
    undoStackRef.current = [];
    setUndoCount(0);
    onToast(
      tr(
        'Muundo huu umeanzishwa upya — miundo yako mingine imebaki salama!',
        'This template was reset — your other templates remain untouched!'
      )
    );
  };

  const applyPalettePreset = (preset: PosterPalette) => {
    setPaletteId(preset.id);
    setColors(preset);
  };

  const updateCustomColor = (key: keyof PosterPalette, value: string) => {
    setPaletteId('custom');
    setColors((prev) => ({ ...prev, [key]: value }));
  };

  const handleRandomizeDesign = () => {
    if (posterTemplate === 'quote_editorial') {
      const idx = QUOTE_EDITORIAL_THEMES.findIndex((t) => t.paperBg === docConfig.paperBg);
      const next = QUOTE_EDITORIAL_THEMES[(idx + 1) % QUOTE_EDITORIAL_THEMES.length];
      setDocConfig((prev) => ({
        ...prev,
        paperBg: next.paperBg,
        accentColor: next.accentColor,
        inkColor: next.inkColor,
        mutedColor: next.mutedColor,
      }));
      onToast(tr(`Mandhari ya Nukuu: ${next.labelSw}`, `Quote theme: ${next.labelSw}`));
      return;
    }
    if (isDocumentLetterTemplate(posterTemplate)) {
      const idx = LETTER_INK_THEMES.findIndex((t) => t.accentColor === docConfig.accentColor);
      const next = LETTER_INK_THEMES[(idx + 1) % LETTER_INK_THEMES.length];
      setDocConfig((prev) => ({
        ...prev,
        paperBg: next.paperBg,
        accentColor: next.accentColor,
        inkColor: next.inkColor,
        signatureColor: next.signatureColor,
      }));
      onToast(tr(`Rangi ya Barua: ${next.labelSw}`, `Letter theme: ${next.labelSw}`));
      return;
    }
    const otherPalettes = PALETTE_PRESETS.filter((p) => p.id !== paletteId);
    const nextPalette = otherPalettes[Math.floor(Math.random() * otherPalettes.length)] || PALETTE_PRESETS[0];
    applyPalettePreset(nextPalette);
    if (posterTemplate === 'poster_1') {
      const otherLayouts = LAYOUT_OPTIONS.filter((l) => l.id !== layoutId);
      const nextLayout = otherLayouts[Math.floor(Math.random() * otherLayouts.length)] || LAYOUT_OPTIONS[0];
      setLayoutId(nextLayout.id);
      setFontStyle((prev) => (nextLayout.id === 'diagonal_magazine' || nextLayout.id === 'split_editorial' ? 'serif' : prev));
      onToast(
        tr(
          `Muonekano umebadilishwa: ${nextLayout.nameSw} (${nextPalette.nameSw})`,
          `Switched look: ${nextLayout.nameEn} (${nextPalette.nameEn})`
        )
      );
    } else {
      onToast(
        tr(
          `Rangi ya Poster 2 imebadilishwa: ${nextPalette.nameSw}`,
          `Poster 2 palette changed: ${nextPalette.nameEn}`
        )
      );
    }
  };

  // Load main background photo cleanly
  useEffect(() => {
    if (!photoObjectUrl) {
      setLoadedPhoto(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setLoadedPhoto(img);
    };
    img.onerror = () => {
      if (!cancelled) {
        setLoadedPhoto(null);
        onToast(tr('Imeshindwa kusoma picha uliyochagua.', 'Could not read selected image.'), 'error');
      }
    };
    img.src = photoObjectUrl;
    return () => {
      cancelled = true;
    };
  }, [photoObjectUrl, onToast, tr]);

  const handleSelectMainPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast(tr('Tafadhali chagua faili la picha pekee.', 'Please choose an image file only.'), 'error');
      return;
    }
    const targetTpl = posterTemplate;
    void (async () => {
      const stableBlob = (await materializeToStableBlob(file)) || file;
      if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
      mainPhotoBlobRef.current = stableBlob;
      void saveStudioMediaBlob(mediaSlotKey(targetTpl, 'main'), stableBlob);
      setPhotoObjectUrl(URL.createObjectURL(stableBlob));
      setMediaMode('image');
      setPhotoZoom(1);
      setPhotoOffsetX(0);
      setPhotoOffsetY(0);
      setPublishedResult(null);
      window.setTimeout(() => {
        if (draftHydratedRef.current) {
          void latestPersistRef.current(latestDraftBuilderRef.current());
        }
      }, 60);
    })();
  };

  const handleClearMainPhoto = () => {
    if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
    mainPhotoBlobRef.current = null;
    void deleteStudioMediaBlob(mediaSlotKey(posterTemplate, 'main'));
    setPhotoObjectUrl(null);
    setLoadedPhoto(null);
    setPhotoZoom(1);
    setPhotoOffsetX(0);
    setPhotoOffsetY(0);
  };

  const handleSelectCustomEmblem = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) {
      if (file) onToast(tr('Chagua faili la picha pekee.', 'Choose an image file only.'), 'error');
      return;
    }
    const targetTpl = posterTemplate;
    void (async () => {
      const stableBlob = (await materializeToStableBlob(file)) || file;
      if (emblemObjectUrl) URL.revokeObjectURL(emblemObjectUrl);
      emblemBlobRef.current = stableBlob;
      void saveStudioMediaBlob(mediaSlotKey(targetTpl, 'emblem'), stableBlob);
      setEmblemObjectUrl(URL.createObjectURL(stableBlob));
      setDocConfig((prev) => ({ ...prev, emblemStyle: 'custom' }));
      onToast(tr('Nembo yako maalum imepakiwa!', 'Custom emblem uploaded!'));
    })();
  };

  const handleClearCustomEmblem = () => {
    if (emblemObjectUrl) URL.revokeObjectURL(emblemObjectUrl);
    emblemBlobRef.current = null;
    void deleteStudioMediaBlob(mediaSlotKey(posterTemplate, 'emblem'));
    setEmblemObjectUrl(null);
    setLoadedEmblemImg(null);
    setDocConfig((prev) => ({
      ...prev,
      emblemStyle: posterTemplate === 'letter_official' ? 'state_arms' : 'malosha_crest',
    }));
  };

  const handleSelectCustomSignature = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) {
      if (file) onToast(tr('Chagua picha ya sahihi (PNG/JPG).', 'Choose signature image (PNG/JPG).'), 'error');
      return;
    }
    const targetTpl = posterTemplate;
    void (async () => {
      const stableBlob = (await materializeToStableBlob(file)) || file;
      if (signatureObjectUrl) URL.revokeObjectURL(signatureObjectUrl);
      signatureBlobRef.current = stableBlob;
      void saveStudioMediaBlob(mediaSlotKey(targetTpl, 'signature'), stableBlob);
      setSignatureObjectUrl(URL.createObjectURL(stableBlob));
      onToast(tr('Picha ya sahihi imewekwa kwenye barua!', 'Custom signature attached!'));
    })();
  };

  const handleClearCustomSignature = () => {
    if (signatureObjectUrl) URL.revokeObjectURL(signatureObjectUrl);
    signatureBlobRef.current = null;
    void deleteStudioMediaBlob(mediaSlotKey(posterTemplate, 'signature'));
    setSignatureObjectUrl(null);
    setLoadedSignatureImg(null);
  };

  const handleSelectMainVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const isVideo =
      file.type.startsWith('video/') ||
      ['mp4', 'webm', 'mov', 'm4v', '3gp', 'mkv', 'mpeg', 'avi'].includes(ext);
    if (!isVideo) {
      onToast(
        tr('Tafadhali chagua faili la video (MP4, MOV, WEBM).', 'Please choose a video file (MP4, MOV, WEBM).'),
        'error'
      );
      return;
    }
    if (file.size > 95 * 1024 * 1024) {
      onToast(tr('Video ni kubwa sana. Ukubwa usizidi MB 95.', 'Video exceeds 95MB limit.'), 'error');
      return;
    }
    if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
    mainVideoBlobRef.current = file;
    setVideoFileName(file.name);
    setVideoLoaded(false);
    setVideoCurrentTime(0);
    setVideoDuration(0);
    setVideoPlaying(true);
    setVideoObjectUrl(URL.createObjectURL(file));
    setMediaMode('video');
    // Always display uploaded video uncropped inside the media box by default
    setMediaFitMode((prev) => (prev === 'contain_solid' ? 'contain_solid' : 'contain_blur'));
    setPhotoZoom(1);
    setPhotoOffsetX(0);
    setPhotoOffsetY(0);
    setPublishedResult(null);
    void saveStudioDraft(posterVideoBlobKey, { blob: file, fileName: file.name });
    onToast(
      tr(
        'Video imepakiwa kamili bila kukatwa! Unaweza pia kuwasha Card ya Headline kwa juu.',
        'Video loaded uncropped! You can also enable the Top Headline Card.'
      )
    );
  };

  const handleClearMainVideo = () => {
    if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
    mainVideoBlobRef.current = null;
    setVideoObjectUrl(null);
    setVideoLoaded(false);
    setVideoDuration(0);
    setVideoCurrentTime(0);
    setVideoFileName('');
    setMediaMode('image');
    void clearStudioDraft(posterVideoBlobKey);
  };

  // Add Draggable Circular Photo
  const handleAddCirclePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast(tr('Chagua faili la picha pekee.', 'Choose an image file only.'), 'error');
      return;
    }
    const targetTpl = posterTemplate;
    void (async () => {
      const stableBlob = (await materializeToStableBlob(file)) || file;
      const objUrl = URL.createObjectURL(stableBlob);
      const img = new Image();
      img.onload = () => {
        const id = `circle-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        circleBlobsRef.current.set(id, stableBlob);
        void saveStudioMediaBlob(mediaSlotKey(targetTpl, `circle_${id}`), stableBlob);
        const colSlot = circlePhotos.length % 3;
        const newItem: CirclePhotoItem = {
          id,
          objectUrl: objUrl,
          img,
          xPct: colSlot === 0 ? 80 : colSlot === 1 ? 20 : 50,
          yPct: colSlot === 2 ? 20 : 25,
          sizePct: 24,
          borderWidth: 6,
          borderColor: '#FFFFFF',
          caption: '',
        };
        setCirclePhotos((prev) => [...prev, newItem]);
        setSelectedCircleId(id);
        setSelectedTarget(id);
        setPositionsLocked(false);
        setDragModeEnabled(true);
        onToast(
          tr(
            'Picha ya duara imeongezwa juu! Iburute popote kisha bofya "Funga Nafasi" ikishakaa sawa.',
            'Circle photo added! Drag anywhere then lock position when ready.'
          )
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        onToast(tr('Imeshindwa kupakia picha ya duara.', 'Failed to load circle photo.'), 'error');
      };
      img.src = objUrl;
    })();
  };

  const updateCirclePhoto = (id: string, patch: Partial<CirclePhotoItem>) => {
    setCirclePhotos((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeCirclePhoto = (id: string) => {
    circleBlobsRef.current.delete(id);
    void deleteStudioMediaBlob(mediaSlotKey(posterTemplate, `circle_${id}`));
    setCirclePhotos((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.objectUrl);
      const next = prev.filter((c) => c.id !== id);
      if (selectedCircleId === id) {
        setSelectedCircleId(next[0]?.id || null);
      }
      return next;
    });
    if (selectedTarget === id) setSelectedTarget(null);
  };

  // Load X Card Avatar
  const handleSelectXAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast(tr('Chagua faili la picha pekee.', 'Choose an image file only.'), 'error');
      return;
    }
    const targetTpl = posterTemplate;
    void (async () => {
      const stableBlob = (await materializeToStableBlob(file)) || file;
      const objUrl = URL.createObjectURL(stableBlob);
      const img = new Image();
      img.onload = () => {
        xAvatarBlobRef.current = stableBlob;
        void saveStudioMediaBlob(mediaSlotKey(targetTpl, 'xavatar'), stableBlob);
        setXCard((prev) => {
          if (prev.avatarUrl) URL.revokeObjectURL(prev.avatarUrl);
          return { ...prev, avatarUrl: objUrl, avatarImg: img, enabled: true };
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        onToast(tr('Imeshindwa kupakia picha ya akaunti ya X.', 'Failed to load X avatar.'), 'error');
      };
      img.src = objUrl;
    })();
  };

  const handleToggleSocial = (key: SocialPlatformKey) => {
    setEnabledSocials((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  // Master Canvas Renderer (supports offscreen 2x HD export & live/recorded Video frames)
  const renderPosterToCanvas = useCallback(
    (
      showSelectionGuide = false,
      targetCanvas?: HTMLCanvasElement,
      overrideVideoEl?: HTMLVideoElement | null,
      scaleMultiplier = 1
    ) => {
      const canvas = targetCanvas || canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const isExportCanvas = Boolean(targetCanvas && targetCanvas !== canvasRef.current);

      const aspectCfg = ASPECT_OPTIONS.find((a) => a.id === aspect) || ASPECT_OPTIONS[0];
      const W = aspectCfg.width;
      const H = aspectCfg.height;
      const targetW = Math.round(W * scaleMultiplier);
      const targetH = Math.round(H * scaleMultiplier);
      if (canvas.width !== targetW) canvas.width = targetW;
      if (canvas.height !== targetH) canvas.height = targetH;

      ctx.save();
      if (scaleMultiplier !== 1) {
        ctx.scale(scaleMultiplier, scaleMultiplier);
      }

      const isCompactH = H <= 810;
      const padX = W >= 1150 ? 54 : 42;

      const useCanvaCard = posterCardFrame !== 'full_bleed';
      const cardScale = useCanvaCard ? 0.92 : 1;
      const outerCardW = Math.round(W * cardScale);
      const outerCardH = Math.round(H * cardScale);
      const outerCardX = useCanvaCard ? Math.round((W - outerCardW) / 2) : 0;
      const outerCardY = useCanvaCard ? Math.round((H - outerCardH) / 2) : 0;
      const outerCardRadius = useCanvaCard ? (isCompactH ? 20 : 26) : 0;

      if (!isExportCanvas) {
        cardFrameTransformRef.current = {
          cardX: outerCardX,
          cardY: outerCardY,
          cardScale,
        };
      }

      if (useCanvaCard) {
        if (posterCardFrame === 'canva_dark') {
          const matGrad = ctx.createLinearGradient(0, 0, W, H);
          matGrad.addColorStop(0, '#0F172A');
          matGrad.addColorStop(1, '#050811');
          ctx.fillStyle = matGrad;
          ctx.fillRect(0, 0, W, H);
        } else if (posterCardFrame === 'canva_brand') {
          const matGrad = ctx.createLinearGradient(0, 0, W, H);
          matGrad.addColorStop(0, colors.topBarBg);
          matGrad.addColorStop(1, colors.studioBgBottom);
          ctx.fillStyle = matGrad;
          ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
          ctx.fillRect(0, 0, W, H);
        } else {
          const matGrad = ctx.createLinearGradient(0, 0, W, H);
          matGrad.addColorStop(0, '#EDF2F7');
          matGrad.addColorStop(1, '#DFE6F0');
          ctx.fillStyle = matGrad;
          ctx.fillRect(0, 0, W, H);
          const glow = ctx.createRadialGradient(W * 0.5, H * 0.2, 40, W * 0.5, H * 0.5, W * 0.8);
          glow.addColorStop(0, 'rgba(255,255,255,0.65)');
          glow.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, W, H);
        }

        ctx.save();
        ctx.shadowColor =
          posterCardFrame === 'canva_light' ? 'rgba(15, 23, 42, 0.24)' : 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = isCompactH ? 28 : 38;
        ctx.shadowOffsetY = isCompactH ? 12 : 16;
        ctx.fillStyle = '#0F172A';
        drawRoundedRect(ctx, outerCardX, outerCardY, outerCardW, outerCardH, outerCardRadius);
        ctx.fill();
        ctx.restore();

        ctx.save();
        drawRoundedRect(ctx, outerCardX, outerCardY, outerCardW, outerCardH, outerCardRadius);
        ctx.clip();
        ctx.translate(outerCardX, outerCardY);
        ctx.scale(cardScale, cardScale);
      }

      const finishPosterCanvas = () => {
        if (useCanvaCard) {
          ctx.restore();
          ctx.save();
          drawRoundedRect(ctx, outerCardX, outerCardY, outerCardW, outerCardH, outerCardRadius);
          ctx.strokeStyle =
            posterCardFrame === 'canva_light'
              ? 'rgba(15, 23, 42, 0.14)'
              : 'rgba(255, 255, 255, 0.22)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      };

      const mediaFilterCss =
        mediaBrightness !== 100 || mediaContrast !== 100 || mediaSaturation !== 100
          ? `brightness(${mediaBrightness}%) contrast(${mediaContrast}%) saturate(${mediaSaturation}%)`
          : 'none';

      const activeVideoEl =
        mediaMode === 'video'
          ? overrideVideoEl ||
            (videoLoaded && previewVideoRef.current && previewVideoRef.current.readyState >= 2
              ? previewVideoRef.current
              : null)
          : null;
      const activeMedia: HTMLImageElement | HTMLVideoElement | null =
        mediaMode === 'video' ? activeVideoEl : loadedPhoto;

      const activeFontCfg =
        FONT_STYLE_OPTIONS.find((f) => f.id === fontStyle) || FONT_STYLE_OPTIONS[0];
      const displayFont = activeFontCfg.fontFamily;
      const displayFontWeight = activeFontCfg.weight;
      const displayFontStylePrefix = headlineItalic ? 'italic ' : '';
      const headlineLineFactor = getLineHeightFactor(headlineLineSpacing);
      const sansFont = '"Plus Jakarta Sans", system-ui, sans-serif';
      const monoFont = '"JetBrains Mono", monospace';

      interface TopCardLayoutMetrics {
        cardX: number;
        cardY: number;
        cardW: number;
        cardH: number;
        bottomY: number;
        radius: number;
        innerPadX: number;
        innerPadY: number;
        ribH: number;
        ribLabel: string;
        hFont: string;
        hLineH: number;
        hTrackingPx: number;
        hLines: string[];
        subFontSize: number;
        subLineH: number;
        sLines: string[];
      }

      const measureTopHeadlineCard = (
        stageTopY: number,
        maxBottomY: number
      ): TopCardLayoutMetrics | null => {
        if (!topHeadlineCard.enabled) return null;
        const isBanner = topHeadlineCard.style === 'news_banner';
        const isPill = topHeadlineCard.style === 'pill_floating';
        const isSplit = topHeadlineCard.style === 'accent_split';
        const cardX = isBanner ? 0 : Math.round(W * (isPill ? 0.055 : 0.04));
        const cardW = W - cardX * 2;
        const cardY = isBanner ? stageTopY : stageTopY + 10;
        const innerPadX = isBanner ? padX : isSplit ? 34 : 24;
        const innerPadY = isCompactH ? 12 : 16;
        const radius = isBanner ? 0 : isPill ? 28 : 16;

        const rawHead = headline.trim().replace(/\s*\n+\s*/g, ' ');
        const cleanHead = headlineUppercase ? rawHead.toUpperCase() : rawHead;
        const cleanSub = subheadline.trim().replace(/\s*\n+\s*/g, ' ');
        const ribLabel = showRibbon ? (ribbonText.trim() || 'HABARI').toUpperCase() : '';
        const ribH = ribLabel ? (isCompactH ? 24 : 28) : 0;
        const ribGap = ribLabel && cleanHead ? 8 : 0;

        const textW = Math.max(140, cardW - innerPadX * 2);
        const maxCardH = Math.max(88, Math.min(Math.round(H * 0.44), maxBottomY - cardY));
        const availTextH = Math.max(54, maxCardH - innerPadY * 2 - ribH - ribGap);

        let fitSize =
          headlineSize === 'xlarge'
            ? 38
            : headlineSize === 'large'
              ? 34
              : headlineSize === 'normal'
                ? 30
                : 25;
        if (isCompactH) fitSize = Math.round(fitSize * 0.85);

        let hFont = `${displayFontStylePrefix}${displayFontWeight} ${fitSize}px ${displayFont}`;
        let hLineH = Math.round(fitSize * headlineLineFactor);
        let hTrackingPx = getTrackingPx(headlineLetterSpacing, fitSize);
        let hLines: string[] = [];
        let subFontSize = isCompactH ? 14 : 16;
        let subLineH = Math.round(subFontSize * 1.25);
        let sLines: string[] = [];
        const gapSub = cleanHead && cleanSub ? 6 : 0;

        while (fitSize >= 13) {
          hFont = `${displayFontStylePrefix}${displayFontWeight} ${fitSize}px ${displayFont}`;
          hLineH = Math.round(fitSize * headlineLineFactor);
          hTrackingPx = getTrackingPx(headlineLetterSpacing, fitSize);
          ctx.font = hFont;
          hLines = cleanHead ? wrapCanvasTextTracked(ctx, cleanHead, textW, hTrackingPx) : [];

          subFontSize = Math.max(12, Math.min(isCompactH ? 15 : 17, Math.round(fitSize * 0.5)));
          subLineH = Math.round(subFontSize * 1.24);
          ctx.font = `500 ${subFontSize}px ${sansFont}`;
          sLines = cleanSub ? wrapCanvasText(ctx, cleanSub, textW).slice(0, 2) : [];

          const neededH =
            hLines.length * hLineH + (sLines.length > 0 ? gapSub + sLines.length * subLineH : 0);
          if (neededH <= availTextH || fitSize <= 13) break;
          fitSize -= 2;
        }

        const maxRows = Math.max(1, Math.floor(availTextH / hLineH));
        if (hLines.length > maxRows) {
          hLines = hLines.slice(0, maxRows);
          const last = hLines[maxRows - 1];
          hLines[maxRows - 1] = `${last.slice(0, Math.max(0, last.length - 3))}...`;
        }
        if (hLines.length * hLineH + (sLines.length > 0 ? gapSub + subLineH : 0) > availTextH) {
          sLines = [];
        }

        const contentH =
          ribH +
          ribGap +
          hLines.length * hLineH +
          (sLines.length > 0 ? gapSub + sLines.length * subLineH : 0);
        const cardH = Math.max(66, Math.min(maxCardH, innerPadY * 2 + contentH));

        return {
          cardX,
          cardY,
          cardW,
          cardH,
          bottomY: cardY + cardH,
          radius,
          innerPadX,
          innerPadY,
          ribH,
          ribLabel,
          hFont,
          hLineH,
          hTrackingPx,
          hLines,
          subFontSize,
          subLineH,
          sLines,
        };
      };

      const drawTopHeadlineCard = (m: TopCardLayoutMetrics) => {
        const style = topHeadlineCard.style;
        const alpha = Math.max(0.35, Math.min(1, topHeadlineCard.opacityPct / 100));
        const effectiveAlpha = style === 'glass_dark' ? Math.min(0.84, alpha) : alpha;

        ctx.save();
        if (style !== 'minimal_clean') {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
          ctx.shadowBlur = style === 'pill_floating' ? 24 : 18;
          ctx.shadowOffsetY = 6;
        }
        ctx.fillStyle = hexToRgba(topHeadlineCard.bgColor, effectiveAlpha);
        drawRoundedRect(ctx, m.cardX, m.cardY, m.cardW, m.cardH, m.radius);
        ctx.fill();
        ctx.restore();

        // Style-specific accents & borders
        ctx.save();
        drawRoundedRect(ctx, m.cardX, m.cardY, m.cardW, m.cardH, m.radius);
        ctx.clip();
        if (style === 'news_banner') {
          ctx.fillStyle = topHeadlineCard.accentColor;
          ctx.fillRect(m.cardX, m.cardY + m.cardH - 5, m.cardW, 5);
        } else if (style === 'accent_split') {
          ctx.fillStyle = topHeadlineCard.accentColor;
          ctx.fillRect(m.cardX, m.cardY, 12, m.cardH);
        } else if (style === 'solid_editorial') {
          ctx.fillStyle = topHeadlineCard.accentColor;
          ctx.fillRect(m.cardX, m.cardY, m.cardW, 4);
        }
        ctx.restore();

        if (style !== 'news_banner') {
          ctx.save();
          drawRoundedRect(ctx, m.cardX, m.cardY, m.cardW, m.cardH, m.radius);
          ctx.strokeStyle =
            style === 'glass_dark'
              ? hexToRgba(topHeadlineCard.borderColor, 0.65)
              : topHeadlineCard.borderColor;
          ctx.lineWidth = style === 'pill_floating' || style === 'minimal_clean' ? 2.2 : 1.5;
          ctx.stroke();
          ctx.restore();
        }

        let cursorY = m.cardY + m.innerPadY;
        const innerW = m.cardW - m.innerPadX * 2;
        const boxLeftX = m.cardX + m.innerPadX;

        if (m.ribLabel) {
          ctx.save();
          ctx.font = `800 ${isCompactH ? 12 : 14}px ${sansFont}`;
          const ribW = Math.min(innerW, ctx.measureText(m.ribLabel).width + 24);
          const ribX =
            headlineAlign === 'center'
              ? boxLeftX + (innerW - ribW) / 2
              : headlineAlign === 'right'
                ? boxLeftX + innerW - ribW
                : boxLeftX;
          ctx.fillStyle = topHeadlineCard.accentColor;
          drawRoundedRect(ctx, ribX, cursorY, ribW, m.ribH, style === 'pill_floating' ? 999 : 6);
          ctx.fill();
          ctx.fillStyle = isLightHex(topHeadlineCard.accentColor) ? '#0F172A' : '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(m.ribLabel, ribX + ribW / 2, cursorY + m.ribH / 2 + 0.5, ribW - 12);
          ctx.restore();
          cursorY += m.ribH + 8;
        }

        if (m.hLines.length > 0) {
          ctx.font = m.hFont;
          ctx.textBaseline = 'top';
          for (let i = 0; i < m.hLines.length; i++) {
            const line = m.hLines[i];
            const isLast = i === m.hLines.length - 1 || line === '';
            if (headlineTextShadow || style === 'glass_dark') {
              ctx.shadowColor = 'rgba(0,0,0,0.65)';
              ctx.shadowBlur = 8;
              ctx.shadowOffsetY = 2;
            } else {
              ctx.shadowColor = 'transparent';
              ctx.shadowBlur = 0;
              ctx.shadowOffsetY = 0;
            }
            ctx.fillStyle =
              i === 0 && headlineFirstLineAccent
                ? topHeadlineCard.accentColor
                : topHeadlineCard.textColor;
            drawStyledHeadlineLine(
              ctx,
              line,
              boxLeftX,
              innerW,
              cursorY,
              headlineAlign,
              m.hTrackingPx,
              !isLast,
              0
            );
            cursorY += m.hLineH;
          }
          ctx.shadowColor = 'transparent';
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
        }

        if (m.sLines.length > 0) {
          cursorY += 5;
          const subAlign: 'left' | 'center' | 'right' =
            headlineAlign === 'center' ? 'center' : headlineAlign === 'right' ? 'right' : 'left';
          const subX =
            subAlign === 'center'
              ? boxLeftX + innerW / 2
              : subAlign === 'right'
                ? boxLeftX + innerW
                : boxLeftX;
          ctx.font = `500 ${m.subFontSize}px ${sansFont}`;
          ctx.fillStyle = hexToRgba(topHeadlineCard.textColor, 0.84);
          ctx.textAlign = subAlign;
          ctx.textBaseline = 'top';
          ctx.fillText(m.sLines[0], subX, cursorY, innerW);
        }
      };

      // Shared helper: Draggable Circular Cutout Photos Layer
      const drawCircleCutoutsLayer = (minBoundY: number, maxBoundY: number) => {
        const nextHitboxes: { id: string; cx: number; cy: number; r: number }[] = [];
        for (const item of circlePhotos) {
          if (!item.img) continue;
          const r = Math.round(((item.sizePct / 100) * Math.min(W, H)) / 2);
          const minCx = r + 12;
          const maxCx = W - r - 12;
          const minCy = minBoundY + r + 10;
          const maxCy = Math.max(minCy, maxBoundY - r - 10);
          const cx = Math.max(minCx, Math.min(maxCx, Math.round((item.xPct / 100) * W)));
          const cy = Math.max(minCy, Math.min(maxCy, Math.round((item.yPct / 100) * H)));

          nextHitboxes.push({ id: item.id, cx, cy, r });

          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.45)';
          ctx.shadowBlur = 20;
          ctx.shadowOffsetY = 8;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fillStyle = item.borderColor;
          ctx.fill();
          ctx.restore();

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(8, r - item.borderWidth), 0, Math.PI * 2);
          ctx.clip();
          drawCoverImageInRect(ctx, item.img, cx - r, cy - r, r * 2, r * 2, 1, 0, 0);
          ctx.restore();

          if (item.borderWidth > 0) {
            ctx.beginPath();
            ctx.arc(cx, cy, r - item.borderWidth / 2, 0, Math.PI * 2);
            ctx.strokeStyle = item.borderColor;
            ctx.lineWidth = item.borderWidth;
            ctx.stroke();
          }

          if (item.caption.trim()) {
            const cap = item.caption.trim();
            ctx.font = `700 17px ${sansFont}`;
            const capW = Math.min(r * 2.4, ctx.measureText(cap).width + 24);
            const capH = 28;
            const capX = cx - capW / 2;
            const capY = cy + r - 10;
            ctx.fillStyle = '#0F172A';
            drawRoundedRect(ctx, capX, capY, capW, capH, 14);
            ctx.fill();
            ctx.strokeStyle = item.borderColor;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(cap, cx, capY + capH / 2 + 1, capW - 14);
          }

          if (showSelectionGuide && !positionsLocked && selectedTarget === item.id) {
            ctx.save();
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 3.5;
            ctx.setLineDash([9, 6]);
            ctx.beginPath();
            ctx.arc(cx, cy, r + 7, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
        if (!isExportCanvas) {
          circleHitboxesRef.current = nextHitboxes;
        }
      };

      // Shared helper: Draggable Authentic X (Twitter) Comment Card
      const drawXCardOverlay = (minBoundY: number, maxBoundY: number) => {
        if (xCard.enabled) {
          const cardW = Math.round((xCard.widthPct / 100) * W);
          const cardPad = 26;
          const avatarSize = 56;
          const isDark = xCard.theme !== 'light';
          const cardBg =
            xCard.theme === 'dark' ? '#000000' : xCard.theme === 'dim' ? '#15202B' : '#FFFFFF';
          const cardBorder =
            xCard.theme === 'dark' ? '#2F3336' : xCard.theme === 'dim' ? '#38444D' : '#E2E8F0';
          const primaryText = isDark ? '#F7F9F9' : '#0F1419';
          const mutedText = isDark ? '#8B98A5' : '#536471';

          const bodyFontSize = cardW < 620 ? 22 : 25;
          const bodyLineH = Math.round(bodyFontSize * 1.38);
          ctx.font = `400 ${bodyFontSize}px ${sansFont}`;
          const xBodyLines = wrapCanvasText(
            ctx,
            xCard.body.trim() || 'Andika maoni au ujumbe wa akaunti ya X hapa...',
            cardW - cardPad * 2
          ).slice(0, 6);

          const headerH = avatarSize + 14;
          const bodyH = xBodyLines.length * bodyLineH;
          const timeH = xCard.timestamp.trim() ? 32 : 0;
          const metricsH = xCard.showMetrics ? 42 : 0;
          const cardH = cardPad * 2 + headerH + bodyH + timeH + metricsH + 8;

          const cx = Math.max(
            20,
            Math.min(W - cardW - 20, Math.round((xCard.xPct / 100) * W - cardW / 2))
          );
          const cy = Math.max(
            minBoundY + 14,
            Math.min(Math.max(minBoundY + 14, maxBoundY - cardH - 14), Math.round((xCard.yPct / 100) * H - cardH / 2))
          );

          if (!isExportCanvas) {
            xCardHitboxRef.current = { x: cx, y: cy, w: cardW, h: cardH };
          }

          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.38)';
          ctx.shadowBlur = 26;
          ctx.shadowOffsetY = 10;
          ctx.fillStyle = cardBg;
          drawRoundedRect(ctx, cx, cy, cardW, cardH, 22);
          ctx.fill();
          ctx.restore();

          ctx.strokeStyle = cardBorder;
          ctx.lineWidth = 2;
          drawRoundedRect(ctx, cx, cy, cardW, cardH, 22);
          ctx.stroke();

          const avX = cx + cardPad;
          const avY = cy + cardPad;
          ctx.save();
          ctx.beginPath();
          ctx.arc(avX + avatarSize / 2, avY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
          ctx.clip();
          if (xCard.avatarImg) {
            drawCoverImageInRect(ctx, xCard.avatarImg, avX, avY, avatarSize, avatarSize, 1, 0, 0);
          } else {
            ctx.fillStyle = '#0E2640';
            ctx.fillRect(avX, avY, avatarSize, avatarSize);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `800 24px ${sansFont}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const initial = (xCard.displayName.trim()[0] || 'M').toUpperCase();
            ctx.fillText(initial, avX + avatarSize / 2, avY + avatarSize / 2 + 1);
          }
          ctx.restore();

          const nameX = avX + avatarSize + 14;
          const nameText = xCard.displayName.trim() || 'Malosha Official';
          ctx.font = `800 22px ${sansFont}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = primaryText;

          const maxNameW = cardW - cardPad * 2 - avatarSize - 64;
          let renderedName = nameText;
          while (ctx.measureText(renderedName).width > maxNameW && renderedName.length > 3) {
            renderedName = `${renderedName.slice(0, -4)}...`;
          }
          ctx.fillText(renderedName, nameX, avY + 18);

          if (xCard.verifyType !== 'none') {
            const nameW = ctx.measureText(renderedName).width;
            drawXVerifiedBadge(ctx, nameX + nameW + 15, avY + 18, 22, xCard.verifyType);
          }

          const cleanHandle = xCard.handle.trim()
            ? xCard.handle.trim().startsWith('@')
              ? xCard.handle.trim()
              : `@${xCard.handle.trim()}`
            : '@maloshaforums';
          ctx.font = `500 18px ${sansFont}`;
          ctx.fillStyle = mutedText;
          ctx.fillText(cleanHandle, nameX, avY + 43);

          ctx.fillStyle = primaryText;
          ctx.font = `800 26px ${sansFont}`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'top';
          ctx.fillText('𝕏', cx + cardW - cardPad, avY + 4);

          let xBodyY = avY + headerH;
          ctx.font = `400 ${bodyFontSize}px ${sansFont}`;
          ctx.fillStyle = primaryText;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          for (const line of xBodyLines) {
            ctx.fillText(line, cx + cardPad, xBodyY);
            xBodyY += bodyLineH;
          }

          if (xCard.timestamp.trim()) {
            xBodyY += 10;
            ctx.font = `500 17px ${sansFont}`;
            ctx.fillStyle = mutedText;
            ctx.fillText(xCard.timestamp.trim(), cx + cardPad, xBodyY);
            xBodyY += 26;
          }

          if (xCard.showMetrics) {
            xBodyY += 6;
            ctx.fillStyle = cardBorder;
            ctx.fillRect(cx + cardPad, xBodyY, cardW - cardPad * 2, 1.5);
            xBodyY += 12;

            const items = [
              { icon: '💬', val: xCard.replies || '0' },
              { icon: '🔁', val: xCard.reposts || '0' },
              { icon: '♥', val: xCard.likes || '0' },
              { icon: '📊', val: xCard.views || '0' },
            ];
            ctx.font = `600 17px ${sansFont}`;
            ctx.textBaseline = 'top';
            let mx = cx + cardPad;
            const colStep = Math.floor((cardW - cardPad * 2) / 4);
            for (const it of items) {
              ctx.fillStyle = it.icon === '♥' ? '#F91880' : mutedText;
              ctx.fillText(`${it.icon} ${it.val}`, mx, xBodyY);
              mx += colStep;
            }
          }

          if (showSelectionGuide && !positionsLocked && selectedTarget === 'xcard') {
            ctx.save();
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 3;
            ctx.setLineDash([10, 6]);
            drawRoundedRect(ctx, cx - 5, cy - 5, cardW + 10, cardH + 10, 26);
            ctx.stroke();
            ctx.restore();
          }
        } else if (!isExportCanvas) {
          xCardHitboxRef.current = null;
        }
      };

      // Shared helper: Watermark & Corner Seal
      const drawStageWatermarkAndStamp = (stageStartTop: number) => {
        if (showWatermarkMark) {
          ctx.save();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
          ctx.font = `800 18px ${sansFont}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText('MALOSHA FORUMS', padX, stageStartTop + 18);
          ctx.restore();
        }

        if (stampSeal !== 'none') {
          const sealMap: Record<Exclude<StampSealId, 'none'>, { label: string; badge: XVerifyType }> = {
            verified: { label: 'TAARIFA YA KWELI', badge: 'blue' },
            exclusive: { label: 'EXCLUSIVE DESK', badge: 'gold' },
            breaking: { label: 'HABARI KUU', badge: 'gold' },
          };
          const sealCfg = sealMap[stampSeal];
          if (sealCfg) {
            ctx.save();
            ctx.font = `800 14px ${sansFont}`;
            const labelW = ctx.measureText(sealCfg.label).width;
            const sealW = labelW + 46;
            const sealH = 32;
            const sealX = W - padX - sealW;
            const sealY = stageStartTop + 16;

            ctx.fillStyle = 'rgba(9, 17, 32, 0.76)';
            drawRoundedRect(ctx, sealX, sealY, sealW, sealH, 999);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            drawXVerifiedBadge(ctx, sealX + 18, sealY + sealH / 2, 18, sealCfg.badge);
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(sealCfg.label, sealX + 33, sealY + sealH / 2 + 0.5);
            ctx.restore();
          }
        }
      };

      // Shared helper: Vignette & Photo Credit inside active media box
      const drawMediaStageOverlays = (
        rx: number,
        ry: number,
        rw: number,
        rh: number,
        creditBottomPad = 14
      ) => {
        if (mediaVignette > 0 && activeMedia) {
          ctx.save();
          const cx = rx + rw / 2;
          const cy = ry + rh / 2;
          const outerR = Math.hypot(rw, rh) * 0.56;
          const innerR = Math.min(rw, rh) * 0.24;
          const vig = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
          const alpha = Math.min(0.86, (mediaVignette / 100) * 0.85);
          vig.addColorStop(0, 'rgba(0,0,0,0)');
          vig.addColorStop(0.6, `rgba(0,0,0,${(alpha * 0.35).toFixed(3)})`);
          vig.addColorStop(1, `rgba(0,0,0,${alpha.toFixed(3)})`);
          ctx.fillStyle = vig;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.restore();
        }

        const cleanCredit = photoCredit.trim();
        if (cleanCredit) {
          ctx.save();
          ctx.font = `600 13px ${sansFont}`;
          const label = cleanCredit.startsWith('📷') ? cleanCredit : `📷 ${cleanCredit}`;
          const tw = ctx.measureText(label).width;
          const bw = Math.min(rw - 24, tw + 20);
          const bh = 24;
          const bx = rx + rw - bw - 14;
          const by = ry + rh - bh - creditBottomPad;
          ctx.fillStyle = 'rgba(6, 12, 24, 0.72)';
          drawRoundedRect(ctx, bx, by, bw, bh, 6);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5, bw - 12);
          ctx.restore();
        }
      };

      // Shared helper: Big Resizable & Draggable Verification / Refutation Stamp (FAKE, UZUSHI, UKWELI, etc.)
      const drawFactStampOverlay = (showGuide: boolean) => {
        if (!factStamp.enabled) {
          if (!isExportCanvas) factStampHitboxRef.current = null;
          return;
        }
        const mainText = (factStamp.text.trim() || 'FAKE').toUpperCase();
        const subText = factStamp.subtitle.trim().toUpperCase();
        const scale = Math.max(0.35, Math.min(1.8, factStamp.scalePct / 100));
        const cx = Math.round((W * Math.max(6, Math.min(94, factStamp.xPct))) / 100);
        const cy = Math.round((H * Math.max(8, Math.min(92, factStamp.yPct))) / 100);
        const angleRad = (factStamp.rotationDeg * Math.PI) / 180;
        const alpha = Math.max(0.2, Math.min(1, factStamp.opacityPct / 100));
        const stampColor = factStamp.color || '#DC2626';

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angleRad);
        ctx.globalAlpha = alpha;

        let hitW = 320;
        let hitH = 140;

        if (factStamp.style === 'circular_seal') {
          const baseRadius = Math.round(108 * scale);
          const outerR = Math.min(Math.round(W * 0.44), baseRadius);
          const innerR = Math.round(outerR * 0.84);
          hitW = outerR * 2;
          hitH = outerR * 2;

          // Subtle dark frosted disc so stamp pops over busy photos
          ctx.beginPath();
          ctx.arc(0, 0, outerR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.fill();

          ctx.shadowColor = 'rgba(0,0,0,0.35)';
          ctx.shadowBlur = 14;
          ctx.strokeStyle = stampColor;
          ctx.lineWidth = Math.max(6, Math.round(10 * scale));
          ctx.beginPath();
          ctx.arc(0, 0, outerR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.shadowBlur = 0;
          ctx.lineWidth = Math.max(2, Math.round(3.5 * scale));
          ctx.setLineDash([Math.max(5, Math.round(8 * scale)), Math.max(3, Math.round(5 * scale))]);
          ctx.beginPath();
          ctx.arc(0, 0, innerR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Solid center band for main label
          const bandH = Math.round(outerR * (subText ? 0.62 : 0.72));
          const bandW = Math.round(outerR * 2.08);
          ctx.fillStyle = stampColor;
          drawRoundedRect(ctx, -bandW / 2, -bandH / 2, bandW, bandH, Math.round(10 * scale));
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(2, Math.round(3 * scale));
          ctx.stroke();

          let fSize = Math.round(54 * scale);
          ctx.font = `900 ${fSize}px ${sansFont}`;
          while (ctx.measureText(mainText).width > bandW - 24 * scale && fSize > 18) {
            fSize -= 2;
            ctx.font = `900 ${fSize}px ${sansFont}`;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(mainText, 0, subText ? -Math.round(4 * scale) : 1);

          if (subText) {
            const subFont = Math.max(11, Math.round(16 * scale));
            ctx.font = `800 ${subFont}px ${sansFont}`;
            ctx.fillStyle = '#FEF08A';
            ctx.fillText(subText, 0, Math.round(bandH * 0.28), bandW - 20);
          }
        } else {
          let fontSize = Math.round(74 * scale);
          ctx.font = `900 ${fontSize}px ${sansFont}`;
          const maxAllowW = W * 0.88;
          while (ctx.measureText(mainText).width > maxAllowW - 60 && fontSize > 22) {
            fontSize -= 2;
            ctx.font = `900 ${fontSize}px ${sansFont}`;
          }
          const textW = ctx.measureText(mainText).width;
          const padH = Math.round(28 * scale);
          const padV = Math.round(16 * scale);
          const subFontSize = Math.max(11, Math.round(18 * scale));
          const subGap = subText ? Math.round(10 * scale) + subFontSize : 0;

          hitW = Math.max(Math.round(190 * scale), Math.round(textW + padH * 2));
          hitH = Math.round(fontSize * 1.05 + padV * 2 + subGap);

          const rx = -hitW / 2;
          const ry = -hitH / 2;

          if (factStamp.style === 'solid_banner') {
            ctx.shadowColor = 'rgba(0,0,0,0.42)';
            ctx.shadowBlur = 18;
            ctx.shadowOffsetY = 6;
            ctx.fillStyle = stampColor;
            drawRoundedRect(ctx, rx, ry, hitW, hitH, Math.round(12 * scale));
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;

            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = Math.max(2.5, Math.round(4 * scale));
            drawRoundedRect(
              ctx,
              rx + Math.round(6 * scale),
              ry + Math.round(6 * scale),
              hitW - Math.round(12 * scale),
              hitH - Math.round(12 * scale),
              Math.round(8 * scale)
            );
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const mainY = subText ? -Math.round(subGap * 0.42) : 2;
            ctx.font = `900 ${fontSize}px ${sansFont}`;
            ctx.fillText(mainText, 0, mainY);

            if (subText) {
              ctx.font = `800 ${subFontSize}px ${sansFont}`;
              ctx.fillStyle = '#FEF08A';
              ctx.fillText(subText, 0, hitH / 2 - Math.round(padV * 0.85) - subFontSize * 0.3, hitW - 24);
            }
          } else if (factStamp.style === 'outline_box') {
            ctx.shadowColor = 'rgba(0,0,0,0.38)';
            ctx.shadowBlur = 14;
            ctx.fillStyle = 'rgba(8, 12, 22, 0.72)';
            drawRoundedRect(ctx, rx, ry, hitW, hitH, Math.round(12 * scale));
            ctx.fill();
            ctx.shadowBlur = 0;

            ctx.strokeStyle = stampColor;
            ctx.lineWidth = Math.max(4, Math.round(8 * scale));
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const mainY = subText ? -Math.round(subGap * 0.42) : 2;
            ctx.font = `900 ${fontSize}px ${sansFont}`;
            ctx.fillText(mainText, 0, mainY);

            if (subText) {
              ctx.font = `800 ${subFontSize}px ${sansFont}`;
              ctx.fillStyle = stampColor;
              ctx.fillText(subText, 0, hitH / 2 - Math.round(padV * 0.8) - subFontSize * 0.3, hitW - 24);
            }
          } else {
            // 'grunge_stamp' — bold double-frame rubber stamp (deterministic marks, no Math.random)
            ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
            drawRoundedRect(ctx, rx, ry, hitW, hitH, Math.round(10 * scale));
            ctx.fill();

            ctx.shadowColor = 'rgba(0,0,0,0.32)';
            ctx.shadowBlur = 10;
            ctx.strokeStyle = stampColor;
            ctx.lineWidth = Math.max(5, Math.round(9 * scale));
            drawRoundedRect(ctx, rx, ry, hitW, hitH, Math.round(10 * scale));
            ctx.stroke();
            ctx.shadowBlur = 0;

            const inset = Math.round(10 * scale);
            ctx.lineWidth = Math.max(2, Math.round(3 * scale));
            drawRoundedRect(
              ctx,
              rx + inset,
              ry + inset,
              hitW - inset * 2,
              hitH - inset * 2,
              Math.round(5 * scale)
            );
            ctx.stroke();

            const mainY = subText ? -Math.round(subGap * 0.42) : 2;
            ctx.font = `900 ${fontSize}px ${sansFont}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = Math.max(3, Math.round(5 * scale));
            ctx.strokeStyle = 'rgba(255,255,255,0.88)';
            ctx.strokeText(mainText, 0, mainY);
            ctx.fillStyle = stampColor;
            ctx.fillText(mainText, 0, mainY);

            if (subText) {
              ctx.font = `800 ${subFontSize}px ${sansFont}`;
              ctx.fillStyle = stampColor;
              ctx.fillText(subText, 0, hitH / 2 - Math.round(padV * 0.78) - subFontSize * 0.3, hitW - 28);
            }

            // Deterministic subtle ink distress slashes across stamp corners
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
            ctx.lineWidth = Math.max(1.5, Math.round(2.5 * scale));
            for (let k = -3; k <= 3; k++) {
              const sx = (k * hitW) / 8;
              ctx.beginPath();
              ctx.moveTo(sx - 10 * scale, ry + 2);
              ctx.lineTo(sx + 6 * scale, ry + 14 * scale);
              ctx.stroke();
            }
          }
        }

        if (showGuide && !positionsLocked && selectedTarget === 'factstamp') {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3;
          ctx.setLineDash([10, 6]);
          drawRoundedRect(ctx, -hitW / 2 - 8, -hitH / 2 - 8, hitW + 16, hitH + 16, 14);
          ctx.stroke();
        }

        ctx.restore();

        if (!isExportCanvas) {
          factStampHitboxRef.current = { cx, cy, w: hitW, h: hitH, angleRad };
        }
      };

      // =========================================================================
      // TEMPLATES 3, 4 & 5: ACADEMIC EDITORIAL QUOTE + 2 OFFICIAL LETTERHEADS
      // =========================================================================
      if (isDocumentOrQuoteTemplate(posterTemplate)) {
        const docRenderArgs = {
          ctx,
          W,
          H,
          doc: docConfig,
          fontStyle,
          headlineAlign,
          headlineSize,
          headline,
          subheadline,
          bylineText,
          channelLabel,
          dateStamp,
          locationTag,
          footerLink,
          enabledSocials,
          socialIconStyle,
          activeMedia,
          mediaFilterCss,
          mediaFitMode,
          mediaFlipX,
          mediaVignette,
          photoZoom,
          photoOffsetX,
          photoOffsetY,
          customEmblemImg: loadedEmblemImg,
          customSigImg: loadedSignatureImg,
          showWatermarkMark,
          showOuterBorder,
          outerBorderColor,
          outerBorderWidth,
          isLightHex,
          wrapCanvasText,
          drawCoverImageInRect,
          drawSocialGlyph,
          drawWhiteCircleSocialGlyph,
        };

        const bounds =
          posterTemplate === 'quote_editorial'
            ? renderQuoteEditorialPoster(docRenderArgs)
            : posterTemplate === 'letter_family'
              ? renderInstitutionalLetterPoster(docRenderArgs)
              : renderOfficialStatementPoster(docRenderArgs);

        if (!isExportCanvas) {
          stageBoundsRef.current = {
            top: bounds.stageTop,
            bottom: bounds.stageBottom,
            width: W,
            height: H,
          };
        }

        drawCircleCutoutsLayer(bounds.stageTop, bounds.stageBottom);
        drawXCardOverlay(bounds.stageTop, bounds.stageBottom);
        drawFactStampOverlay(showSelectionGuide);
        finishPosterCanvas();
        return;
      }

      // =========================================================================
      // BBC NEWS SWAHILI TEMPLATE (Exact Faithful Replica, 100% Editable)
      // =========================================================================
      if (posterTemplate === 'bbc_card') {
        const photoZoneH = Math.round(H * 0.632);
        const dividerH = Math.max(8, Math.round(H * 0.0155));
        const bottomZoneY = photoZoneH + dividerH;
        const bottomZoneH = H - bottomZoneY;
        const redAccent = colors.accentColor || '#CC0000';
        const bottomBg = colors.blockBg || '#000000';
        const headTextColor = colors.headlineColor || '#FFFFFF';

        if (!isExportCanvas) {
          stageBoundsRef.current = { top: 0, bottom: photoZoneH, width: W, height: H };
        }

        // 1. Solid black base
        ctx.fillStyle = bottomBg;
        ctx.fillRect(0, 0, W, H);

        // 2. Top edge-to-edge full-bleed photo
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, photoZoneH);
        ctx.clip();
        if (activeMedia) {
          drawCoverImageInRect(
            ctx,
            activeMedia,
            0,
            0,
            W,
            photoZoneH,
            photoZoom,
            photoOffsetX,
            photoOffsetY,
            mediaFilterCss,
            mediaFitMode,
            false,
            mediaFitMode === 'contain_solid' ? '#0B0F17' : '#090D16'
          );
        } else {
          // Subtle studio placeholder when no photo uploaded yet
          const phGrad = ctx.createLinearGradient(0, 0, W, photoZoneH);
          phGrad.addColorStop(0, '#1F2937');
          phGrad.addColorStop(1, '#0F172A');
          ctx.fillStyle = phGrad;
          ctx.fillRect(0, 0, W, photoZoneH);
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.font = `600 ${Math.round(W * 0.032)}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            tr('Pakia picha ya habari hapa juu', 'Upload news photo here'),
            W / 2,
            photoZoneH / 2
          );
        }

        // Optional subtle vignette on top-right so credit stays crisp
        const creditText = photoCredit.trim();
        if (creditText) {
          const topGrad = ctx.createLinearGradient(0, 0, 0, Math.round(photoZoneH * 0.22));
          topGrad.addColorStop(0, 'rgba(0,0,0,0.42)');
          topGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = topGrad;
          ctx.fillRect(0, 0, W, Math.round(photoZoneH * 0.22));

          ctx.save();
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.font = `500 ${Math.round(W * 0.0245)}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'top';
          ctx.shadowColor = 'rgba(0,0,0,0.6)';
          ctx.shadowBlur = 4;
          ctx.fillText(creditText.toUpperCase(), W - Math.round(W * 0.068), Math.round(W * 0.064));
          ctx.restore();
        }
        ctx.restore();

        // 3. Signature full-width red divider bar
        ctx.fillStyle = redAccent;
        ctx.fillRect(0, photoZoneH, W, dividerH);

        // 4. Pitch-black bottom section with centered crisp white headline
        ctx.fillStyle = bottomBg;
        ctx.fillRect(0, bottomZoneY, W, bottomZoneH);

        const rawHead = (headline || '').trim();
        const displayHead = headlineUppercase ? rawHead.toUpperCase() : rawHead;
        if (displayHead) {
          const padX = Math.round(W * 0.088);
          const maxHeadW = W - padX * 2;
          const sizeScale =
            headlineSize === 'small'
              ? 0.044
              : headlineSize === 'normal'
                ? 0.052
                : headlineSize === 'xlarge'
                  ? 0.066
                  : 0.0585;
          let headPx = Math.round(W * sizeScale);
          const minHeadPx = Math.round(W * 0.036);
          const lineHeightMul =
            headlineLineSpacing === 'tight'
              ? 1.15
              : headlineLineSpacing === 'relaxed'
                ? 1.38
                : 1.24;

          let lines: string[] = [];
          while (headPx >= minHeadPx) {
            ctx.font = `${headlineItalic ? 'italic ' : ''}800 ${headPx}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
            lines = wrapCanvasText(ctx, displayHead, maxHeadW).slice(0, 4);
            if (lines.length <= 3) break;
            headPx -= 2;
          }

          const lineStep = Math.round(headPx * lineHeightMul);
          const textBlockH = lines.length * lineStep;
          const badgeReserveH = Math.round(bottomZoneH * 0.28);
          const availHeadH = Math.max(textBlockH, bottomZoneH - badgeReserveH);
          const startY = bottomZoneY + Math.round((availHeadH - textBlockH) / 2) + Math.round(headPx * 0.14);

          ctx.save();
          ctx.fillStyle = headTextColor;
          ctx.textBaseline = 'top';
          ctx.textAlign =
            headlineAlign === 'left'
              ? 'left'
              : headlineAlign === 'right'
                ? 'right'
                : 'center';
          const textX =
            headlineAlign === 'left'
              ? padX
              : headlineAlign === 'right'
                ? W - padX
                : W / 2;
          if (headlineTextShadow) {
            ctx.shadowColor = 'rgba(0,0,0,0.65)';
            ctx.shadowBlur = 10;
          }
          lines.forEach((ln, idx) => {
            ctx.fillText(ln, textX, startY + idx * lineStep);
          });
          ctx.restore();
        }

        // 5. Bottom-left iconic boxed monogram + red brand word + white subtitle (100% editable!)
        const badgeLeftX = Math.round(W * 0.098);
        const badgeCenterY = H - Math.round(bottomZoneH * 0.21);
        const letters = (monogramText || 'BBC')
          .toUpperCase()
          .replace(/\s+/g, '')
          .slice(0, 4)
          .split('');
        let cursorX = badgeLeftX;

        if (showMonogram && letters.length > 0) {
          const boxSize = Math.round(W * 0.0365);
          const boxGap = Math.round(W * 0.0085);
          const boxTopY = badgeCenterY - Math.round(boxSize / 2);

          ctx.save();
          ctx.font = `900 ${Math.round(boxSize * 0.72)}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          letters.forEach((ch) => {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(cursorX, boxTopY, boxSize, boxSize);
            ctx.fillStyle = '#000000';
            ctx.fillText(ch, cursorX + boxSize / 2, boxTopY + boxSize / 2 + 1);
            cursorX += boxSize + boxGap;
          });
          ctx.restore();
          cursorX += Math.round(W * 0.01);
        }

        const primaryBrandWord = (channelLabel || 'NEWS').trim();
        const secondaryBrandWord = (footerHandle || 'SWAHILI').trim();
        const brandFontPx = Math.round(W * 0.0345);
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        if (primaryBrandWord) {
          const word1 = mastheadUppercase ? primaryBrandWord.toUpperCase() : primaryBrandWord;
          ctx.font = `800 ${brandFontPx}px system-ui, -apple-system, sans-serif`;
          ctx.fillStyle = redAccent;
          ctx.fillText(word1, cursorX, badgeCenterY + 1);
          cursorX += Math.ceil(ctx.measureText(word1).width) + Math.round(W * 0.016);
        }
        if (secondaryBrandWord) {
          const word2 = mastheadUppercase ? secondaryBrandWord.toUpperCase() : secondaryBrandWord;
          ctx.font = `600 ${Math.round(brandFontPx * 0.94)}px system-ui, -apple-system, sans-serif`;
          ctx.fillStyle = headTextColor;
          ctx.fillText(word2, cursorX, badgeCenterY + 1);
        }
        ctx.restore();

        // Allow full draggable overlays, circle cutouts, X card & stamp just like every other template
        drawCircleCutoutsLayer(0, photoZoneH);
        drawXCardOverlay(0, photoZoneH);
        drawFactStampOverlay(showSelectionGuide);
        finishPosterCanvas();
        return;
      }

      // =========================================================================
      // POSTER 2: MALOSHA PRESS CARD (100% Editable Replica of Reference Design)
      // =========================================================================
      if (posterTemplate === 'poster_2') {
        const topBarH = showHeaderBar ? (isCompactH ? 66 : 82) : 0;
        const goldStripeH = showHeaderBar ? 5 : 0;
        const promoBarH = showResultsBanner ? (isCompactH ? 30 : 34) : 0;
        const footerBarH = isCompactH ? 52 : 66;
        const totalFooterH = footerBarH + promoBarH;
        const footerY = H - totalFooterH;

        const cleanDate = dateStamp.trim();
        const cleanLoc = locationTag.trim();
        const metaStripOnlyH = hideBottomHeadline && (cleanDate || cleanLoc) ? (isCompactH ? 40 : 46) : 0;
        const lowerZoneH = hideBottomHeadline ? metaStripOnlyH : Math.round(H * (isCompactH ? 0.29 : 0.235));
        const lowerZoneTop = footerY - lowerZoneH;
        const stageTop = topBarH + goldStripeH;
        const overlapPx = isCompactH ? 30 : 58;
        const effectiveTransparent =
          headlineBgMode === 'transparent' || headlineStyle === 'floating_shadow';
        const mediaBottomY = hideBottomHeadline
          ? lowerZoneTop
          : effectiveTransparent
            ? footerY
            : lowerZoneTop + overlapPx;

        const topCardMetrics = measureTopHeadlineCard(
          stageTop + 4,
          Math.max(stageTop + 110, (hideBottomHeadline ? lowerZoneTop : lowerZoneTop) - 100)
        );
        const p2RibH = showRibbon ? (isCompactH ? 38 : 48) : 0;
        const p2CardY = lowerZoneTop - overlapPx;
        const p2BottomLimit = hideBottomHeadline
          ? lowerZoneTop
          : effectiveTransparent
            ? footerY
            : (showRibbon ? p2CardY - Math.round(p2RibH * 0.66) : p2CardY) - 6;

        const visibleMediaTop =
          mediaFitMode !== 'cover' && topCardMetrics ? topCardMetrics.bottomY + 8 : stageTop;
        const visibleMediaBottom =
          mediaFitMode !== 'cover' ? Math.max(visibleMediaTop + 80, p2BottomLimit) : mediaBottomY;

        if (!isExportCanvas) {
          stageBoundsRef.current = { top: stageTop, bottom: footerY, width: W, height: H };
        }

        // 1. Studio / Stage Background
        const bgGrad = ctx.createLinearGradient(0, 0, W, H);
        bgGrad.addColorStop(0, colors.studioBgTop);
        bgGrad.addColorStop(1, colors.studioBgBottom);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Clean light/studio subtle grid if no photo or video loaded
        if (!activeMedia) {
          ctx.save();
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(0, stageTop, W, Math.max(80, mediaBottomY - stageTop));
          ctx.strokeStyle = 'rgba(8, 33, 71, 0.06)';
          ctx.lineWidth = 1.5;
          for (let gx = 0; gx < W; gx += 64) {
            ctx.beginPath();
            ctx.moveTo(gx, stageTop);
            ctx.lineTo(gx, mediaBottomY);
            ctx.stroke();
          }
          for (let gy = stageTop; gy < mediaBottomY; gy += 64) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(W, gy);
            ctx.stroke();
          }
          ctx.restore();
        } else {
          if (
            mediaFitMode === 'contain_blur' &&
            (visibleMediaTop > stageTop || visibleMediaBottom < mediaBottomY)
          ) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, stageTop, W, Math.max(40, mediaBottomY - stageTop));
            ctx.clip();
            drawCoverImageInRect(
              ctx,
              activeMedia,
              0,
              stageTop,
              W,
              Math.max(40, mediaBottomY - stageTop),
              1.1,
              0,
              0,
              'blur(26px) brightness(0.62)',
              'cover',
              mediaFlipX,
              colors.studioBgBottom
            );
            ctx.restore();
          }

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, visibleMediaTop, W, Math.max(40, visibleMediaBottom - visibleMediaTop));
          ctx.clip();
          drawCoverImageInRect(
            ctx,
            activeMedia,
            0,
            visibleMediaTop,
            W,
            Math.max(40, visibleMediaBottom - visibleMediaTop),
            photoZoom,
            photoOffsetX,
            photoOffsetY,
            mediaFilterCss,
            mediaFitMode,
            mediaFlipX,
            colors.studioBgBottom
          );
          drawMediaStageOverlays(
            0,
            visibleMediaTop,
            W,
            Math.max(40, visibleMediaBottom - visibleMediaTop),
            mediaFitMode !== 'cover' || hideBottomHeadline || effectiveTransparent ? 14 : overlapPx + 14
          );
          ctx.restore();
        }

        if (!hideBottomHeadline && scrimStrength > 0 && (effectiveTransparent || scrimStrength > 55)) {
          const alphaStrong = Math.min(0.84, Math.max(0, scrimStrength / 100));
          const scrimStart = Math.round(lowerZoneTop - 70);
          const scrim = ctx.createLinearGradient(0, scrimStart, 0, footerY);
          scrim.addColorStop(0, 'rgba(4,12,28,0)');
          scrim.addColorStop(0.45, `rgba(4,12,28,${alphaStrong * 0.48})`);
          scrim.addColorStop(1, `rgba(4,12,28,${alphaStrong})`);
          ctx.fillStyle = scrim;
          ctx.fillRect(0, scrimStart, W, footerY - scrimStart);
        }

        // 2. Top Navy Masthead Bar + Crisp Golden Underline
        if (showHeaderBar) {
          ctx.fillStyle = colors.topBarBg;
          ctx.fillRect(0, 0, W, topBarH);

          // Bottom gold stripe directly under masthead
          ctx.fillStyle = colors.accentColor;
          ctx.fillRect(0, topBarH, W, goldStripeH);

          const rawChannel = channelLabel.trim() || 'maloshaforums.com';
          const cleanChannel = mastheadUppercase ? rawChannel.toUpperCase() : rawChannel;

          ctx.save();
          ctx.font = `800 ${isCompactH ? 28 : 35}px ${sansFont}`;
          const chanW = ctx.measureText(cleanChannel).width;
          const cleanMono = monogramText.trim().toUpperCase().slice(0, 3);
          const monoBlockSize = isCompactH ? 26 : 30;
          const monoGap = 4;
          const monoTotalW =
            showMonogram && cleanMono.length > 0
              ? cleanMono.length * monoBlockSize + (cleanMono.length - 1) * monoGap + 12
              : 0;
          const badgeW = showVerifiedMasthead ? 28 : 0;
          const groupW = monoTotalW + chanW + badgeW;
          let groupX = Math.max(padX, Math.round((W - groupW) / 2));

          if (showLivePill && groupX + groupW > W - padX - 96) {
            groupX = Math.max(padX, W - padX - 96 - groupW);
          }

          if (showMonogram && cleanMono.length > 0) {
            const by = (topBarH - monoBlockSize) / 2;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            for (const ch of cleanMono.split('')) {
              ctx.fillStyle = colors.blockBg;
              drawRoundedRect(ctx, groupX, by, monoBlockSize, monoBlockSize, 4);
              ctx.fill();
              ctx.fillStyle = colors.blockText;
              ctx.font = `800 ${isCompactH ? 16 : 18}px ${sansFont}`;
              ctx.fillText(ch, groupX + monoBlockSize / 2, topBarH / 2 + 1);
              groupX += monoBlockSize + monoGap;
            }
            groupX += 8;
          }

          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = colors.topBarText;
          ctx.font = `800 ${isCompactH ? 28 : 35}px ${sansFont}`;
          ctx.fillText(cleanChannel, groupX, topBarH / 2 + 1);

          if (showVerifiedMasthead) {
            drawXVerifiedBadge(ctx, groupX + chanW + 16, topBarH / 2, 20, 'blue');
          }

          if (showLivePill) {
            const liveText = 'LIVE';
            ctx.font = `800 ${isCompactH ? 15 : 17}px ${sansFont}`;
            const pillW = ctx.measureText(liveText).width + 34;
            const pillH = isCompactH ? 28 : 32;
            const pillX = W - padX - pillW;
            const pillY = (topBarH - pillH) / 2;
            ctx.fillStyle = '#DC2626';
            drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(pillX + 13, topBarH / 2, 4.4, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(liveText, pillX + 24, topBarH / 2 + 1);
          }
          ctx.restore();
        }

        drawStageWatermarkAndStamp(stageTop);

        // 3. Lower Navy Editorial Zone + Floating White Headline Card + Overlapping Gold Ribbon (Optional when hideBottomHeadline is true)
        const cardX = Math.round(W * 0.042);
        const cardW = W - cardX * 2;
        const metaRowH = isCompactH ? 40 : 58;
        const baseCardY = lowerZoneTop - overlapPx;
        const baseCardH = Math.max(isCompactH ? 116 : 172, footerY - metaRowH - 4 - baseCardY);

        const rawHeadline = headline.trim().replace(/\s*\n+\s*/g, ' ');
        const cleanHeadline = headlineUppercase ? rawHeadline.toUpperCase() : rawHeadline;
        const cleanSub = subheadline.trim().replace(/\s*\n+\s*/g, ' ');
        const cleanByline = bylineText.trim();

        const leftBarW = isCompactH ? 9 : 11;
        const p2SolidCardBg =
          headlineStyle === 'solid_accent' ? colors.ribbonBg : colors.cardSurfaceBg;
        const p2Radius = headlineStyle === 'pill_badge' ? 28 : 0;

        const isQuoteStyle = headlineStyle === 'quote_accent';
        const isRuleStyle = headlineStyle === 'double_rule';
        const isStripStyle = headlineStyle === 'highlight_strips';
        const isDividerStyle = headlineStyle === 'split_divider';
        const extraQuoteIndent = isQuoteStyle ? 34 : 0;
        const leftStripePad =
          (effectiveTransparent || p2Radius > 0 ? 22 : leftBarW + 18) +
          (headlineAlign !== 'right' ? extraQuoteIndent : 0);
        const rightPad = 24 + (isQuoteStyle && headlineAlign === 'right' ? extraQuoteIndent : 0);
        const innerTextW = Math.max(120, cardW - leftStripePad - rightPad);
        const rulePad = isRuleStyle ? 10 : 0;
        const stripPadY = isStripStyle ? 4 : 0;
        const dividerReserve = isDividerStyle && (cleanSub || cleanByline) ? 14 : 0;
        const ribH = showRibbon ? (isCompactH ? 38 : 48) : 0;
        const textTopPad = (showRibbon ? Math.round(ribH * 0.34) + 12 : 18) + rulePad;
        const textBotPad = 14 + rulePad;
        const maxPossibleCardH = Math.max(baseCardH, Math.round(H * 0.44));
        const baseAvailTextH = Math.max(64, baseCardH - textTopPad - textBotPad - dividerReserve);
        const expandedAvailTextH = Math.max(64, maxPossibleCardH - textTopPad - textBotPad - dividerReserve);

        let fitSize =
          headlineSize === 'xlarge'
            ? 60
            : headlineSize === 'large'
              ? 54
              : headlineSize === 'normal'
                ? 48
                : 38;
        if (isCompactH) fitSize = Math.round(fitSize * 0.84);
        if (isStripStyle) fitSize = Math.round(fitSize * 0.92);

        let hFont = `${displayFontStylePrefix}${displayFontWeight} ${fitSize}px ${displayFont}`;
        let hLineH = Math.round(fitSize * headlineLineFactor) + stripPadY * 2;
        let hTrackingPx = getTrackingPx(headlineLetterSpacing, fitSize);
        let hLines: string[] = [];
        let subSize = isCompactH ? 17 : 20;
        let subLineH = Math.round(subSize * 1.24);
        let sLines: string[] = [];
        const gapHeadSub = cleanHeadline && cleanSub ? 8 : 0;
        const bylineH = cleanByline ? 24 : 0;
        let neededTextH = 0;

        while (fitSize >= 14) {
          hFont = `${displayFontStylePrefix}${displayFontWeight} ${fitSize}px ${displayFont}`;
          hLineH = Math.round(fitSize * headlineLineFactor) + stripPadY * 2;
          hTrackingPx = getTrackingPx(headlineLetterSpacing, fitSize);
          ctx.font = hFont;
          const wrapW = isStripStyle ? Math.max(100, innerTextW - 28) : innerTextW;
          hLines = cleanHeadline ? wrapCanvasTextTracked(ctx, cleanHeadline, wrapW, hTrackingPx) : [];

          subSize = Math.max(12, Math.min(isCompactH ? 18 : 21, Math.round(fitSize * 0.44)));
          subLineH = Math.round(subSize * 1.24);
          ctx.font = `500 ${subSize}px ${sansFont}`;
          sLines = cleanSub ? wrapCanvasText(ctx, cleanSub, innerTextW).slice(0, 2) : [];

          neededTextH =
            hLines.length * hLineH +
            (sLines.length > 0 ? gapHeadSub + sLines.length * subLineH : 0) +
            bylineH;
          if (neededTextH <= baseAvailTextH) break;
          // Allow shrinking cleanly down to 22px in base box, then grow box smoothly up to expandedAvailTextH if needed
          if (fitSize <= 22 && neededTextH <= expandedAvailTextH) break;
          if (fitSize <= 14) break;
          fitSize -= 2;
        }

        const extraNeededH = Math.max(0, neededTextH - baseAvailTextH);
        const cardH = Math.min(maxPossibleCardH, baseCardH + extraNeededH);
        const cardY = Math.max(stageTop + 28, footerY - metaRowH - 4 - cardH);
        const availTextH = Math.max(64, cardH - textTopPad - textBotPad - dividerReserve);

        if (circlesBehindText) {
          drawCircleCutoutsLayer(stageTop, footerY);
        }

        if (!hideBottomHeadline) {
          if (!effectiveTransparent) {
            ctx.fillStyle = colors.footerBg;
            ctx.fillRect(0, lowerZoneTop, W, footerY - lowerZoneTop);
          }

          if (!effectiveTransparent) {
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
            ctx.shadowBlur = 18;
            ctx.shadowOffsetY = 6;
            ctx.fillStyle = p2SolidCardBg;
            if (p2Radius > 0) {
              drawRoundedRect(ctx, cardX, cardY, cardW, cardH, p2Radius);
              ctx.fill();
            } else {
              ctx.fillRect(cardX, cardY, cardW, cardH);
            }
            ctx.restore();

            if (p2Radius > 0) {
              ctx.save();
              drawRoundedRect(ctx, cardX, cardY, cardW, cardH, p2Radius);
              ctx.strokeStyle = colors.accentColor;
              ctx.lineWidth = 3;
              ctx.stroke();
              ctx.restore();
            } else {
              ctx.fillStyle = colors.accentColor;
              ctx.fillRect(cardX, cardY, leftBarW, cardH);
            }
          } else if (textBackdropOpacity > 2 && headlineStyle !== 'floating_shadow') {
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(0.85, textBackdropOpacity / 100));
            ctx.fillStyle = colors.cardSurfaceBg;
            drawRoundedRect(ctx, cardX, cardY, cardW, cardH, p2Radius || 12);
            ctx.fill();
            ctx.restore();
          }

          // Overlapping top-left gold category badge (e.g. "HABARI")
          if (showRibbon) {
            const cleanRibbon = (ribbonText.trim() || 'HABARI').toUpperCase();
            ctx.font = `800 ${isCompactH ? 19 : 23}px ${sansFont}`;
            const ribW = Math.min(cardW * 0.65, ctx.measureText(cleanRibbon).width + 48);
            const ribX = cardX - 2;
            const ribY = cardY - Math.round(ribH * 0.66);

            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.22)';
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 3;
            ctx.fillStyle = colors.ribbonBg;
            ctx.fillRect(ribX, ribY, ribW, ribH);
            ctx.restore();

            ctx.fillStyle = colors.ribbonText;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(cleanRibbon, ribX + ribW / 2, ribY + ribH / 2 + 1);
          }

          const reserveSub = (sLines.length > 0 ? gapHeadSub + sLines.length * subLineH : 0) + bylineH;
          const maxRows = Math.max(1, Math.floor((availTextH - reserveSub) / hLineH));
          if (hLines.length > maxRows) {
            hLines = hLines.slice(0, maxRows);
            const last = hLines[maxRows - 1];
            hLines[maxRows - 1] = `${last.slice(0, Math.max(0, last.length - 3))}...`;
          }

          const totalBlockH =
            hLines.length * hLineH +
            dividerReserve +
            (sLines.length > 0 ? gapHeadSub + sLines.length * subLineH : 0) +
            bylineH;
          const usableCenterTop = cardY + textTopPad;
          const usableCenterH = cardH - textTopPad - textBotPad;
          let textCursorY = usableCenterTop + Math.max(0, Math.round((usableCenterH - totalBlockH) / 2));

          const solidIsLight = !effectiveTransparent && isLightHex(p2SolidCardBg);
          const headColor = effectiveTransparent
            ? isLightHex(colors.headlineColor)
              ? colors.headlineColor
              : '#FFFFFF'
            : headlineStyle === 'solid_accent'
              ? isLightHex(p2SolidCardBg)
                ? '#0F172A'
                : '#FFFFFF'
              : solidIsLight && isLightHex(colors.headlineColor)
                ? '#0F172A'
                : !solidIsLight && !isLightHex(colors.headlineColor)
                  ? '#FFFFFF'
                  : colors.headlineColor;
          const subColor = effectiveTransparent
            ? isLightHex(colors.subheadlineColor)
              ? colors.subheadlineColor
              : '#E2E8F0'
            : headlineStyle === 'solid_accent'
              ? isLightHex(p2SolidCardBg)
                ? '#1E293B'
                : '#F1F5F9'
              : solidIsLight && isLightHex(colors.subheadlineColor)
                ? '#475569'
                : !solidIsLight && !isLightHex(colors.subheadlineColor)
                  ? '#E2E8F0'
                  : colors.subheadlineColor;

          const firstLineAccentColor =
            solidIsLight && isLightHex(colors.accentColor)
              ? colors.ribbonBg === p2SolidCardBg || isLightHex(colors.ribbonBg)
                ? '#B45309'
                : colors.ribbonBg
              : isLightHex(colors.accentColor) || !solidIsLight
                ? colors.accentColor
                : colors.ribbonBg;

          const boxLeftX = cardX + leftStripePad;

          if (isRuleStyle && hLines.length > 0) {
            ctx.save();
            ctx.fillStyle = colors.accentColor;
            const ruleW = Math.min(innerTextW, Math.round(innerTextW * 0.92));
            const ruleX =
              headlineAlign === 'center'
                ? boxLeftX + (innerTextW - ruleW) / 2
                : headlineAlign === 'right'
                  ? boxLeftX + innerTextW - ruleW
                  : boxLeftX;
            ctx.fillRect(ruleX, textCursorY - 7, ruleW, 3.5);
            ctx.fillRect(ruleX, textCursorY + hLines.length * hLineH + 3, ruleW, 3.5);
            ctx.restore();
          }

          if (isQuoteStyle && hLines.length > 0) {
            ctx.save();
            ctx.fillStyle = colors.accentColor;
            const barX = headlineAlign === 'right' ? boxLeftX + innerTextW + 14 : boxLeftX - 22;
            drawRoundedRect(ctx, barX, textCursorY + 2, 5, Math.max(28, hLines.length * hLineH - 4), 2.5);
            ctx.fill();
            ctx.font = `900 ${Math.max(42, Math.round(fitSize * 1.15))}px Georgia, serif`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.globalAlpha = 0.9;
            ctx.fillText('“', headlineAlign === 'right' ? boxLeftX + innerTextW + 2 : boxLeftX - 30, textCursorY - 12);
            ctx.restore();
          }

          if (hLines.length > 0) {
            ctx.font = hFont;
            ctx.textBaseline = 'top';
            const useShadow = effectiveTransparent || headlineTextShadow;
            const useStroke =
              headlineStyle === 'floating_shadow' ||
              (effectiveTransparent && textBackdropOpacity <= 12 && !isStripStyle);

            for (let idx = 0; idx < hLines.length; idx++) {
              const line = hLines[idx];
              const isLastOrSingle = idx === hLines.length - 1 || line === '';

              if (isStripStyle && line.trim()) {
                const lineW = Math.min(
                  innerTextW,
                  measureTrackedLineWidth(ctx, line, hTrackingPx) + 28
                );
                const stripX =
                  headlineAlign === 'center'
                    ? boxLeftX + (innerTextW - lineW) / 2
                    : headlineAlign === 'right'
                      ? boxLeftX + innerTextW - lineW
                      : boxLeftX;
                const stripFill =
                  idx === 0 && headlineFirstLineAccent
                    ? colors.accentColor
                    : effectiveTransparent
                      ? colors.topBarBg
                      : solidIsLight
                        ? colors.topBarBg
                        : colors.ribbonBg;
                const stripTextCol = isLightHex(stripFill) ? '#0F172A' : '#FFFFFF';
                ctx.save();
                ctx.shadowColor = 'rgba(0,0,0,0.28)';
                ctx.shadowBlur = 10;
                ctx.shadowOffsetY = 3;
                ctx.fillStyle = stripFill;
                drawRoundedRect(
                  ctx,
                  stripX,
                  textCursorY + 1,
                  lineW,
                  Math.max(24, hLineH - 4),
                  7
                );
                ctx.fill();
                ctx.restore();

                ctx.fillStyle = stripTextCol;
                drawStyledHeadlineLine(
                  ctx,
                  line,
                  stripX + 14,
                  Math.max(40, lineW - 28),
                  textCursorY + stripPadY + 2,
                  headlineAlign === 'justify' ? 'left' : headlineAlign,
                  hTrackingPx,
                  false,
                  0
                );
                textCursorY += hLineH;
                continue;
              }

              if (useShadow) {
                ctx.shadowColor =
                  headlineStyle === 'floating_shadow' ? 'rgba(0,0,0,0.92)' : 'rgba(0,0,0,0.82)';
                ctx.shadowBlur = headlineStyle === 'floating_shadow' ? 18 : 12;
                ctx.shadowOffsetY = headlineStyle === 'floating_shadow' ? 4 : 2;
              } else {
                ctx.shadowColor = 'transparent';
                ctx.shadowBlur = 0;
                ctx.shadowOffsetY = 0;
              }
              if (useStroke) {
                ctx.strokeStyle = 'rgba(0,0,0,0.72)';
                ctx.lineWidth = headlineStyle === 'floating_shadow' ? 4.5 : 3;
                ctx.lineJoin = 'round';
              }
              ctx.fillStyle =
                idx === 0 && headlineFirstLineAccent ? firstLineAccentColor : headColor;
              drawStyledHeadlineLine(
                ctx,
                line,
                boxLeftX,
                innerTextW,
                textCursorY,
                headlineAlign,
                hTrackingPx,
                !isLastOrSingle,
                useStroke ? ctx.lineWidth : 0
              );
              textCursorY += hLineH;
            }
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;
          }

          if (isDividerStyle && (sLines.length > 0 || cleanByline)) {
            const divY = textCursorY + 5;
            const divW = Math.min(innerTextW, 210);
            const divX =
              headlineAlign === 'center'
                ? boxLeftX + (innerTextW - divW) / 2
                : headlineAlign === 'right'
                  ? boxLeftX + innerTextW - divW
                  : boxLeftX;
            ctx.save();
            ctx.fillStyle = colors.accentColor;
            ctx.fillRect(divX, divY, divW, 3);
            const dotX =
              headlineAlign === 'center'
                ? boxLeftX + innerTextW / 2
                : headlineAlign === 'right'
                  ? boxLeftX + innerTextW - 6
                  : boxLeftX + 6;
            ctx.translate(dotX, divY + 1.5);
            ctx.rotate(Math.PI / 4);
            ctx.fillRect(-5, -5, 10, 10);
            ctx.restore();
            textCursorY += dividerReserve;
          }

          const subAlignStyle: 'left' | 'center' | 'right' =
            headlineAlign === 'center' ? 'center' : headlineAlign === 'right' ? 'right' : 'left';
          const subAnchorX =
            subAlignStyle === 'center'
              ? boxLeftX + innerTextW / 2
              : subAlignStyle === 'right'
                ? boxLeftX + innerTextW
                : boxLeftX;

          if (sLines.length > 0) {
            textCursorY += gapHeadSub;
            ctx.font = `500 ${subSize}px ${sansFont}`;
            ctx.textAlign = subAlignStyle;
            ctx.textBaseline = 'top';
            ctx.fillStyle = subColor;
            if (effectiveTransparent || headlineTextShadow) {
              ctx.shadowColor = 'rgba(0,0,0,0.82)';
              ctx.shadowBlur = 10;
              ctx.shadowOffsetY = 2;
            }
            for (const sl of sLines) {
              ctx.fillText(sl, subAnchorX, textCursorY, innerTextW);
              textCursorY += subLineH;
            }
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;
          }

          if (cleanByline) {
            textCursorY += 4;
            ctx.font = `700 ${isCompactH ? 13 : 15}px ${sansFont}`;
            ctx.textAlign = subAlignStyle;
            ctx.textBaseline = 'top';
            ctx.fillStyle =
              headlineStyle === 'solid_accent' && !isLightHex(p2SolidCardBg)
                ? '#FDE68A'
                : colors.accentColor;
            ctx.fillText(cleanByline, subAnchorX, textCursorY, innerTextW);
          }
        } else if (metaStripOnlyH > 0) {
          ctx.fillStyle = colors.footerBg;
          ctx.fillRect(0, lowerZoneTop, W, metaStripOnlyH);
          ctx.fillStyle = 'rgba(255,255,255,0.1)';
          ctx.fillRect(0, lowerZoneTop, W, 1);
        }

        // 4. Metadata Row Directly Below White Card (or slim strip when bottom headline hidden)
        const rowInsetX = cardX + (isCompactH ? 24 : 32);
        const metaMidY = hideBottomHeadline
          ? lowerZoneTop + Math.round(metaStripOnlyH / 2)
          : cardY + cardH + Math.round((footerY - (cardY + cardH)) * 0.56);
        if (cleanDate || cleanLoc) {
          const metaFontSize = isCompactH ? 17 : 20;
          const metaTextColor = isLightHex(colors.footerBg) ? '#0F172A' : '#F8FAFC';
          ctx.save();
          ctx.font = `700 ${metaFontSize}px ${sansFont}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          let mx = rowInsetX;

          if (cleanDate) {
            drawVectorClockIcon(ctx, mx + 10, metaMidY, isCompactH ? 9 : 11);
            mx += isCompactH ? 25 : 30;
            ctx.fillStyle = metaTextColor;
            ctx.fillText(cleanDate, mx, metaMidY + 0.5);
            mx += ctx.measureText(cleanDate).width;
          }

          if (cleanDate && cleanLoc) {
            mx += 15;
            ctx.fillStyle = isLightHex(colors.footerBg)
              ? 'rgba(15,23,42,0.55)'
              : 'rgba(255,255,255,0.65)';
            ctx.fillRect(mx, metaMidY - 10, 2, 20);
            mx += 17;
          }

          if (cleanLoc) {
            drawVectorLocationPin(ctx, mx + 8, metaMidY, isCompactH ? 9 : 11);
            mx += isCompactH ? 22 : 26;
            ctx.fillStyle = metaTextColor;
            ctx.fillText(cleanLoc, mx, metaMidY + 0.5);
          }
          ctx.restore();
        }

        if (topCardMetrics) {
          drawTopHeadlineCard(topCardMetrics);
        }

        // Draggable X card & front circle cutouts
        drawXCardOverlay(stageTop, footerY);
        if (!circlesBehindText) {
          drawCircleCutoutsLayer(stageTop, footerY);
        }

        // 5. Footer Social Circles + Centered Domain + Optional Results Promo
        ctx.fillStyle = colors.footerBg;
        ctx.fillRect(0, footerY, W, footerBarH);
        const midFooterY = footerY + Math.round(footerBarH * 0.44);
        const cleanWebUrl = footerLink.trim() || 'maloshaforums.com';

        let socialX = rowInsetX;
        if (enabledSocials.length > 0) {
          const iconSize = isCompactH ? 28 : 32;
          const iconGap = 12;
          for (const sp of enabledSocials) {
            const icx = socialX + iconSize / 2;
            if (socialIconStyle === 'white_circle') {
              drawWhiteCircleSocialGlyph(ctx, sp, icx, midFooterY, iconSize, colors.footerBg);
            } else {
              drawSocialGlyph(ctx, sp, icx, midFooterY, iconSize);
            }
            socialX += iconSize + iconGap;
          }
        }

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = colors.footerText;
        ctx.font = `700 ${isCompactH ? 20 : 23}px ${sansFont}`;
        const linkW = ctx.measureText(cleanWebUrl).width;
        const centeredX =
          W / 2 - linkW / 2 > socialX + 16
            ? W / 2
            : Math.min(W - cardX - linkW / 2, socialX + 16 + linkW / 2);
        const maxLinkW = Math.max(180, W - cardX - socialX - 24);
        ctx.fillText(cleanWebUrl, centeredX, midFooterY, maxLinkW);

        if (footerHandle.trim()) {
          ctx.textAlign = 'right';
          ctx.font = `600 ${isCompactH ? 15 : 17}px ${sansFont}`;
          ctx.fillStyle = isLightHex(colors.footerBg)
            ? 'rgba(15,23,42,0.75)'
            : 'rgba(255,255,255,0.85)';
          ctx.fillText(footerHandle.trim(), W - cardX, midFooterY);
        }
        ctx.restore();

        if (showResultsBanner) {
          const promoY = footerY + footerBarH;
          ctx.fillStyle = colors.promoBg;
          ctx.fillRect(0, promoY, W, promoBarH);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(0, promoY, W, 1);
          const promoMidY = promoY + promoBarH / 2 + 1;
          const cleanPromo =
            resultsPromoText.trim() ||
            'Powered by Malosha Results System — Mfumo wa Matokeo Mtandaoni';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = colors.promoText;
          ctx.font = `700 ${isCompactH ? 14 : 15}px ${sansFont}`;
          ctx.fillText(`⚡  ${cleanPromo.toUpperCase()}`, W / 2, promoMidY, W - padX * 2);
        }

        drawFactStampOverlay(showSelectionGuide);

        if (showOuterBorder && outerBorderWidth > 0) {
          ctx.save();
          ctx.strokeStyle = outerBorderColor;
          ctx.lineWidth = outerBorderWidth;
          ctx.strokeRect(
            outerBorderWidth / 2,
            outerBorderWidth / 2,
            W - outerBorderWidth,
            H - outerBorderWidth
          );
          ctx.restore();
        }

        finishPosterCanvas();
        return;
      }

      // =========================================================================
      // POSTER 1: CLASSIC / PRO STUDIO (7 STRUCTURAL LAYOUTS)
      // =========================================================================
      const topBarH = showHeaderBar ? (isCompactH ? 70 : 78) : 0;
      const promoBarH = showResultsBanner ? (isCompactH ? 32 : 36) : 0;
      const mainFooterH = isCompactH ? 48 : 54;
      const footerH = mainFooterH + promoBarH;

      // 1. Studio Backdrop
      const studioGrad = ctx.createLinearGradient(0, 0, W, H);
      studioGrad.addColorStop(0, colors.studioBgTop);
      studioGrad.addColorStop(1, colors.studioBgBottom);
      ctx.fillStyle = studioGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle architectural grid when no background media or framed layout
      if (!activeMedia || layoutId === 'framed_spotlight' || layoutId === 'social_quote_stage') {
        ctx.save();
        ctx.strokeStyle = isLightHex(colors.studioBgTop)
          ? 'rgba(15, 23, 42, 0.06)'
          : 'rgba(255, 255, 255, 0.055)';
        ctx.lineWidth = 1.5;
        const step = 64;
        for (let gx = 0; gx < W; gx += step) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, H);
          ctx.stroke();
        }
        for (let gy = 0; gy < H; gy += step) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(W, gy);
          ctx.stroke();
        }
        const rad = ctx.createRadialGradient(W * 0.72, H * 0.28, 30, W * 0.72, H * 0.28, W * 0.65);
        rad.addColorStop(0, 'rgba(255,255,255,0.12)');
        rad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      // 2. Layout-Specific Background Media & FIXED Headline Zone Geometry
      const stageTop = topBarH;
      const stageBottom = H - footerH;
      const stageH = stageBottom - stageTop;
      if (!isExportCanvas) {
        stageBoundsRef.current = { top: stageTop, bottom: stageBottom, width: W, height: H };
      }

      const baseFixedZoneH = Math.round(stageH * (isCompactH ? 0.35 : 0.31));
      const maxFixedZoneH = Math.max(baseFixedZoneH, Math.round(stageH * 0.44));
      const cardMarginX = Math.max(26, Math.round(padX * 0.68));
      const cardMarginBottom = 16;
      const headlineCardX = cardMarginX;
      const headlineCardW = W - cardMarginX * 2;
      let fixedZoneH = baseFixedZoneH;
      if (!hideBottomHeadline) {
        const preRawHead = headline.trim().replace(/\s*\n+\s*/g, ' ');
        const preCleanHead = headlineUppercase ? preRawHead.toUpperCase() : preRawHead;
        if (preCleanHead.length > 0) {
          const preIsQuote = headlineStyle === 'quote_accent';
          const preIsRule = headlineStyle === 'double_rule';
          const preIsStrip = headlineStyle === 'highlight_strips';
          const preIsDiv = headlineStyle === 'split_divider';
          const preWrapW = Math.max(120, headlineCardW - 52 - (preIsQuote ? 30 : 0) - (preIsStrip ? 28 : 0));
          const preRibbonH = showRibbon ? (isCompactH ? 38 : 42) : 0;
          const preSubClean = subheadline.trim().replace(/\s*\n+\s*/g, ' ');
          const preReserve =
            32 +
            preRibbonH +
            (showRibbon ? 12 : 0) +
            (bylineText.trim() ? 24 : 0) +
            (preIsRule ? 16 : 0) +
            (preIsDiv && (preSubClean || bylineText.trim()) ? 14 : 0);
          const preBaseAvailH = Math.max(72, baseFixedZoneH - cardMarginBottom - 4 - preReserve);
          const preMaxAvailH = Math.max(preBaseAvailH, maxFixedZoneH - cardMarginBottom - 4 - preReserve);
          const preStripPadY = preIsStrip ? 4 : 0;
          let preFontSize =
            headlineSize === 'xlarge' ? 56 : headlineSize === 'large' ? 48 : headlineSize === 'normal' ? 40 : 32;
          if (isCompactH) preFontSize = Math.round(preFontSize * 0.84);
          if (preIsStrip) preFontSize = Math.round(preFontSize * 0.92);
          let neededH = 0;
          while (preFontSize >= 14) {
            const pLineH = Math.round(preFontSize * headlineLineFactor) + preStripPadY * 2;
            const pTrack = getTrackingPx(headlineLetterSpacing, preFontSize);
            ctx.font = `${displayFontStylePrefix}${displayFontWeight} ${preFontSize}px ${displayFont}`;
            const pLines = wrapCanvasTextTracked(ctx, preCleanHead, preWrapW, pTrack);
            const pSubSize = Math.max(12, Math.min(isCompactH ? 19 : 22, Math.round(preFontSize * 0.56)));
            const pSubLineH = Math.round(pSubSize * 1.28);
            ctx.font = `500 ${pSubSize}px ${sansFont}`;
            const pSubLines = preSubClean ? wrapCanvasText(ctx, preSubClean, headlineCardW - 52).slice(0, 2) : [];
            neededH = pLines.length * pLineH + (pSubLines.length > 0 ? 10 + pSubLines.length * pSubLineH : 0);
            if (neededH <= preBaseAvailH) break;
            if (preFontSize <= 22 && neededH <= preMaxAvailH) break;
            if (preFontSize <= 14) break;
            preFontSize -= 2;
          }
          const extraH = Math.max(0, neededH - preBaseAvailH);
          fixedZoneH = Math.min(maxFixedZoneH, baseFixedZoneH + extraH);
        }
      }
      const headlineZoneBottom = stageBottom;
      const headlineZoneTop = headlineZoneBottom - fixedZoneH;
      const headlineCardY = headlineZoneTop + 4;
      const headlineCardH = Math.max(120, fixedZoneH - cardMarginBottom - 4);
      const headlineCardRadius = 20;

      const splitTopY = headlineZoneTop - 8;
      const effectiveTransparent =
        headlineBgMode === 'transparent' || headlineStyle === 'floating_shadow';

      const topCardMetrics = measureTopHeadlineCard(
        stageTop + 4,
        Math.max(stageTop + 110, (hideBottomHeadline ? stageBottom : headlineCardY) - 90)
      );
      const visibleMediaTop =
        mediaFitMode !== 'cover' && topCardMetrics ? topCardMetrics.bottomY + 8 : stageTop;
      const visibleMediaBottom = hideBottomHeadline
        ? stageBottom
        : mediaFitMode !== 'cover' && !effectiveTransparent
          ? headlineCardY - 6
          : stageBottom;

      const frameTop = topCardMetrics ? topCardMetrics.bottomY + 12 : stageTop + 16;
      const frameH = Math.max(
        160,
        (hideBottomHeadline ? stageBottom - 16 : headlineCardY - 14) - frameTop
      );
      const framePadX = 24;

      if (layoutId === 'split_editorial') {
        const photoTop = topCardMetrics && mediaFitMode !== 'cover' ? topCardMetrics.bottomY + 8 : stageTop;
        const photoBottom = effectiveTransparent || hideBottomHeadline ? stageBottom : splitTopY;
        const photoH = Math.max(80, photoBottom - photoTop);
        if (activeMedia) {
          if (mediaFitMode === 'contain_blur' && photoTop > stageTop) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, stageTop, W, Math.max(40, photoBottom - stageTop));
            ctx.clip();
            drawCoverImageInRect(
              ctx,
              activeMedia,
              0,
              stageTop,
              W,
              Math.max(40, photoBottom - stageTop),
              1.1,
              0,
              0,
              'blur(26px) brightness(0.62)',
              'cover',
              mediaFlipX,
              colors.studioBgBottom
            );
            ctx.restore();
          }
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, photoTop, W, photoH);
          ctx.clip();
          drawCoverImageInRect(
            ctx,
            activeMedia,
            0,
            photoTop,
            W,
            photoH,
            photoZoom,
            photoOffsetX,
            photoOffsetY,
            mediaFilterCss,
            mediaFitMode,
            mediaFlipX,
            colors.studioBgBottom
          );
          drawMediaStageOverlays(0, photoTop, W, photoH, 16);
          ctx.restore();
        }
        if (!hideBottomHeadline) {
          const edge = ctx.createLinearGradient(0, splitTopY - 32, 0, splitTopY);
          edge.addColorStop(0, 'rgba(0,0,0,0)');
          edge.addColorStop(1, 'rgba(0,0,0,0.28)');
          ctx.fillStyle = edge;
          ctx.fillRect(0, splitTopY - 32, W, 32);
        }
      } else if (layoutId === 'framed_spotlight') {
        const frameW = W - framePadX * 2;

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 10;
        ctx.fillStyle = colors.cardSurfaceBg;
        drawRoundedRect(ctx, framePadX, frameTop, frameW, frameH, 20);
        ctx.fill();
        ctx.restore();

        if (activeMedia) {
          ctx.save();
          drawRoundedRect(ctx, framePadX, frameTop, frameW, frameH, 20);
          ctx.clip();
          drawCoverImageInRect(
            ctx,
            activeMedia,
            framePadX,
            frameTop,
            frameW,
            frameH,
            photoZoom,
            photoOffsetX,
            photoOffsetY,
            mediaFilterCss,
            mediaFitMode,
            mediaFlipX,
            colors.studioBgBottom
          );
          drawMediaStageOverlays(framePadX, frameTop, frameW, frameH, 12);
          ctx.restore();
        }
        ctx.strokeStyle = colors.accentColor;
        ctx.lineWidth = 3;
        drawRoundedRect(ctx, framePadX, frameTop, frameW, frameH, 20);
        ctx.stroke();
      } else {
        if (activeMedia) {
          if (
            mediaFitMode === 'contain_blur' &&
            (visibleMediaTop > stageTop || visibleMediaBottom < stageBottom)
          ) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, stageTop, W, stageH);
            ctx.clip();
            drawCoverImageInRect(
              ctx,
              activeMedia,
              0,
              stageTop,
              W,
              stageH,
              1.1,
              0,
              0,
              'blur(26px) brightness(0.62)',
              'cover',
              mediaFlipX,
              colors.studioBgBottom
            );
            ctx.restore();
          }
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, visibleMediaTop, W, Math.max(40, visibleMediaBottom - visibleMediaTop));
          ctx.clip();
          drawCoverImageInRect(
            ctx,
            activeMedia,
            0,
            visibleMediaTop,
            W,
            Math.max(40, visibleMediaBottom - visibleMediaTop),
            photoZoom,
            photoOffsetX,
            photoOffsetY,
            mediaFilterCss,
            mediaFitMode,
            mediaFlipX,
            colors.studioBgBottom
          );
          drawMediaStageOverlays(
            0,
            visibleMediaTop,
            W,
            Math.max(40, visibleMediaBottom - visibleMediaTop),
            hideBottomHeadline || mediaFitMode !== 'cover' ? 14 : fixedZoneH + 14
          );
          ctx.restore();
        }

        if (effectiveTransparent && !hideBottomHeadline && scrimStrength > 0) {
          const alphaStrong = Math.min(0.88, Math.max(0, scrimStrength / 100));
          const scrimStart = Math.round(headlineZoneTop - 48);
          const scrim = ctx.createLinearGradient(0, scrimStart, 0, stageBottom);
          scrim.addColorStop(0, 'rgba(6,10,18,0)');
          scrim.addColorStop(0.35, `rgba(6,10,18,${alphaStrong * 0.45})`);
          scrim.addColorStop(1, `rgba(6,10,18,${alphaStrong})`);
          ctx.fillStyle = scrim;
          ctx.fillRect(0, scrimStart, W, stageBottom - scrimStart);
        }
      }

      drawStageWatermarkAndStamp(stageTop);

      // 3. Top Broadcast Header Bar
      if (showHeaderBar) {
        ctx.fillStyle = colors.topBarBg;
        ctx.fillRect(0, 0, W, topBarH);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(0, topBarH - 2, W, 2);

        let cursorX = padX;
        const cleanMono = monogramText.trim().toUpperCase().slice(0, 3);
        if (showMonogram && cleanMono.length > 0) {
          const letters = cleanMono.split('');
          const blockSize = isCompactH ? 32 : 36;
          const blockGap = 5;
          const blockY = (topBarH - blockSize) / 2;
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          for (const ch of letters) {
            ctx.fillStyle = colors.blockBg;
            drawRoundedRect(ctx, cursorX, blockY, blockSize, blockSize, 4);
            ctx.fill();
            ctx.fillStyle = colors.blockText;
            ctx.font = `800 ${isCompactH ? 19 : 22}px ${sansFont}`;
            ctx.fillText(ch, cursorX + blockSize / 2, topBarH / 2 + 1);
            cursorX += blockSize + blockGap;
          }
          cursorX += 10;
        }

        const rawChannel = channelLabel.trim() || 'MALOSHA FORUMS';
        const cleanChannel = mastheadUppercase ? rawChannel.toUpperCase() : rawChannel;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = colors.topBarText;
        ctx.font = `800 ${isCompactH ? 21 : 24}px ${sansFont}`;
        ctx.fillText(cleanChannel, cursorX, topBarH / 2 + 1);

        if (showVerifiedMasthead) {
          const chanW = ctx.measureText(cleanChannel).width;
          drawXVerifiedBadge(ctx, cursorX + chanW + 16, topBarH / 2, 20, 'blue');
        }

        let rightEdge = W - padX;
        if (showLivePill) {
          const liveText = 'LIVE';
          ctx.font = `800 ${isCompactH ? 17 : 19}px ${sansFont}`;
          const pillW = ctx.measureText(liveText).width + 38;
          const pillH = isCompactH ? 30 : 34;
          const pillX = rightEdge - pillW;
          const pillY = (topBarH - pillH) / 2;

          ctx.fillStyle = colors.topBarBg.toUpperCase() === '#BB1919' ? '#111827' : '#DC2626';
          drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
          ctx.fill();

          ctx.beginPath();
          ctx.arc(pillX + 15, topBarH / 2, 4.8, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();

          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'left';
          ctx.fillText(liveText, pillX + 26, topBarH / 2 + 1);
          rightEdge = pillX - 16;
        }

        if (dateStamp.trim()) {
          ctx.textAlign = 'right';
          ctx.fillStyle = isLightHex(colors.topBarBg) ? 'rgba(15,23,42,0.8)' : 'rgba(255,255,255,0.88)';
          ctx.font = `600 ${isCompactH ? 17 : 19}px ${monoFont}`;
          ctx.fillText(dateStamp.trim().toUpperCase(), rightEdge, topBarH / 2 + 1);
        }
      }

      // 4. FIXED Centered Headline Card, Ribbon & Subheadline Rendering
      const contentWidth = headlineCardW;
      const rawHeadline = headline.trim().replace(/\s*\n+\s*/g, ' ');
      const cleanHeadline = headlineUppercase ? rawHeadline.toUpperCase() : rawHeadline;
      const cleanSub = subheadline.trim().replace(/\s*\n+\s*/g, ' ');
      const cleanByline = bylineText.trim();

      const isUrgentCard = layoutId === 'urgent_ticker';
      const isQuoteStyle = headlineStyle === 'quote_accent';
      const isRuleStyle = headlineStyle === 'double_rule';
      const isStripStyle = headlineStyle === 'highlight_strips';
      const isDividerStyle = headlineStyle === 'split_divider';
      const activeCardRadius = headlineStyle === 'pill_badge' ? 30 : headlineCardRadius;
      const p1SolidCardBg =
        headlineStyle === 'solid_accent' ? colors.ribbonBg : colors.cardSurfaceBg;

      const cardInnerPadX = 26;
      const quoteIndent = isQuoteStyle ? 30 : 0;
      const textWrapWidth = Math.max(120, contentWidth - cardInnerPadX * 2 - quoteIndent);

      const bandPadTop = 18;
      const bandPadBottom = 14;
      const bandContentTop = headlineCardY + bandPadTop;
      const bandContentBottom = headlineCardY + headlineCardH - bandPadBottom;

      const ribbonH = showRibbon ? (isCompactH ? 38 : 42) : 0;
      const gapRibbonToHead = showRibbon && cleanHeadline.length > 0 ? 12 : 0;
      const gapHeadToSub = cleanHeadline.length > 0 && cleanSub.length > 0 ? 10 : 0;
      const bylineReserve = cleanByline ? 24 : 0;
      const ruleReserve = isRuleStyle ? 16 : 0;
      const dividerReserve = isDividerStyle && (cleanSub || cleanByline) ? 14 : 0;
      const stripPadY = isStripStyle ? 4 : 0;
      const availTextH = Math.max(
        72,
        bandContentBottom -
          bandContentTop -
          ribbonH -
          gapRibbonToHead -
          bylineReserve -
          ruleReserve -
          dividerReserve
      );

      let fitFontSize =
        headlineSize === 'xlarge'
          ? 56
          : headlineSize === 'large'
            ? 48
            : headlineSize === 'normal'
              ? 40
              : 32;
      if (isCompactH) fitFontSize = Math.round(fitFontSize * 0.84);
      if (isStripStyle) fitFontSize = Math.round(fitFontSize * 0.92);

      let headlineFont = `${displayFontStylePrefix}${displayFontWeight} ${fitFontSize}px ${displayFont}`;
      let lineHeight = Math.round(fitFontSize * headlineLineFactor) + stripPadY * 2;
      let hTrackingPx = getTrackingPx(headlineLetterSpacing, fitFontSize);
      let headlineLines: string[] = [];
      let subFontSize = isCompactH ? 18 : 21;
      let subLineHeight = Math.round(subFontSize * 1.28);
      let subLines: string[] = [];

      while (fitFontSize >= 14) {
        headlineFont = `${displayFontStylePrefix}${displayFontWeight} ${fitFontSize}px ${displayFont}`;
        lineHeight = Math.round(fitFontSize * headlineLineFactor) + stripPadY * 2;
        hTrackingPx = getTrackingPx(headlineLetterSpacing, fitFontSize);
        ctx.font = headlineFont;
        const wrapW = isStripStyle ? Math.max(100, textWrapWidth - 28) : textWrapWidth;
        headlineLines = cleanHeadline
          ? wrapCanvasTextTracked(ctx, cleanHeadline, wrapW, hTrackingPx)
          : [];

        subFontSize = Math.max(12, Math.min(isCompactH ? 19 : 22, Math.round(fitFontSize * 0.56)));
        subLineHeight = Math.round(subFontSize * 1.28);
        ctx.font = `500 ${subFontSize}px ${sansFont}`;
        subLines = cleanSub ? wrapCanvasText(ctx, cleanSub, textWrapWidth).slice(0, 2) : [];

        const neededH =
          headlineLines.length * lineHeight +
          (subLines.length > 0 ? gapHeadToSub + subLines.length * subLineHeight : 0);
        if (neededH <= availTextH || fitFontSize <= 14) break;
        fitFontSize -= 2;
      }

      const reserveSubH = subLines.length > 0 ? gapHeadToSub + subLines.length * subLineHeight : 0;
      const maxHeadRows = Math.max(1, Math.floor((availTextH - reserveSubH) / lineHeight));
      if (headlineLines.length > maxHeadRows) {
        headlineLines = headlineLines.slice(0, maxHeadRows);
        const last = headlineLines[maxHeadRows - 1];
        headlineLines[maxHeadRows - 1] = `${last.slice(0, Math.max(0, last.length - 3))}...`;
      }
      const actualHeadH = headlineLines.length * lineHeight;
      const maxSubRows = Math.max(
        0,
        Math.floor((availTextH - actualHeadH - (actualHeadH > 0 ? gapHeadToSub : 0)) / subLineHeight)
      );
      if (subLines.length > maxSubRows) {
        subLines = subLines.slice(0, maxSubRows);
        if (maxSubRows > 0) {
          const lastSub = subLines[maxSubRows - 1];
          subLines[maxSubRows - 1] = `${lastSub.slice(0, Math.max(0, lastSub.length - 3))}...`;
        }
      }

      if (circlesBehindText) {
        drawCircleCutoutsLayer(stageTop, stageBottom);
      }

      if (!hideBottomHeadline) {
        if (!effectiveTransparent) {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 8;
        ctx.fillStyle = p1SolidCardBg;
        drawRoundedRect(ctx, headlineCardX, headlineCardY, headlineCardW, headlineCardH, activeCardRadius);
        ctx.fill();
        ctx.restore();

        ctx.save();
        drawRoundedRect(ctx, headlineCardX, headlineCardY, headlineCardW, headlineCardH, activeCardRadius);
        ctx.clip();
        ctx.fillStyle =
          headlineStyle === 'solid_accent' || isUrgentCard ? colors.accentColor : colors.ribbonBg;
        ctx.fillRect(headlineCardX, headlineCardY, headlineCardW, 5);
        ctx.restore();

        ctx.save();
        drawRoundedRect(ctx, headlineCardX, headlineCardY, headlineCardW, headlineCardH, activeCardRadius);
        ctx.strokeStyle =
          headlineStyle === 'pill_badge' || isUrgentCard
            ? colors.accentColor
            : isLightHex(p1SolidCardBg)
              ? 'rgba(15, 23, 42, 0.14)'
              : 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = headlineStyle === 'pill_badge' || isUrgentCard ? 2.8 : 1.5;
        ctx.stroke();
        ctx.restore();
      } else if (textBackdropOpacity > 2 && headlineStyle !== 'floating_shadow') {
        const panelAlpha = Math.max(0, Math.min(0.85, textBackdropOpacity / 100));
        ctx.save();
        ctx.globalAlpha = panelAlpha;
        ctx.fillStyle = colors.cardSurfaceBg;
        drawRoundedRect(ctx, headlineCardX, headlineCardY, headlineCardW, headlineCardH, activeCardRadius);
        ctx.fill();
        ctx.globalAlpha = Math.min(0.45, panelAlpha + 0.14);
        ctx.strokeStyle = 'rgba(255,255,255,0.42)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      if (showSelectionGuide && isDraggingCanvas) {
        ctx.save();
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        drawRoundedRect(ctx, headlineCardX - 4, headlineCardY - 4, headlineCardW + 8, headlineCardH + 8, activeCardRadius + 2);
        ctx.stroke();
        ctx.restore();
      }

      const contentStartX =
        headlineCardX + cardInnerPadX + (isQuoteStyle && headlineAlign !== 'right' ? quoteIndent : 0);
      const blockTopY = bandContentTop;

      if (showRibbon) {
        const cleanRibbon = (ribbonText.trim() || 'BREAKING NEWS').toUpperCase();
        ctx.font = `800 ${isCompactH ? 18 : 21}px ${sansFont}`;
        const ribbonW = Math.min(textWrapWidth, ctx.measureText(cleanRibbon).width + 44);
        const ribStartX = headlineCardX + cardInnerPadX;

        ctx.save();
        ctx.fillStyle = colors.ribbonBg;
        ctx.beginPath();
        ctx.moveTo(ribStartX, blockTopY);
        ctx.lineTo(ribStartX + ribbonW, blockTopY);
        ctx.lineTo(ribStartX + ribbonW - 10, blockTopY + ribbonH);
        ctx.lineTo(ribStartX, blockTopY + ribbonH);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = colors.accentColor;
        ctx.fillRect(ribStartX, blockTopY, 7, ribbonH);

        ctx.fillStyle = colors.ribbonText;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(cleanRibbon, ribStartX + 18, blockTopY + ribbonH / 2 + 1);
        ctx.restore();

        if (locationTag.trim()) {
          const locText = locationTag.trim().toUpperCase();
          ctx.font = `700 ${isCompactH ? 16 : 18}px ${sansFont}`;
          const locX = ribStartX + ribbonW + 12;
          const locW = Math.min(
            headlineCardX + contentWidth - cardInnerPadX - locX,
            ctx.measureText(locText).width + 26
          );
          if (locW > 60) {
            const lightSurface = !effectiveTransparent && isLightHex(p1SolidCardBg);
            ctx.fillStyle = lightSurface ? '#F1F5F9' : 'rgba(15, 23, 42, 0.85)';
            drawRoundedRect(ctx, locX, blockTopY + 3, locW, ribbonH - 6, 6);
            ctx.fill();
            ctx.strokeStyle = lightSurface ? '#CBD5E1' : 'rgba(255,255,255,0.28)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.fillStyle = lightSurface ? '#0F172A' : '#F8FAFC';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(locText, locX + locW / 2, blockTopY + ribbonH / 2 + 1, locW - 14);
          }
        }
      }

      const solidIsLight = !effectiveTransparent && isLightHex(p1SolidCardBg);
      const headColor = effectiveTransparent
        ? isLightHex(colors.headlineColor)
          ? colors.headlineColor
          : '#FFFFFF'
        : headlineStyle === 'solid_accent'
          ? isLightHex(p1SolidCardBg)
            ? '#0F172A'
            : '#FFFFFF'
          : solidIsLight && isLightHex(colors.headlineColor)
            ? '#0F172A'
            : !solidIsLight && !isLightHex(colors.headlineColor)
              ? '#FFFFFF'
              : colors.headlineColor;

      const subColor = effectiveTransparent
        ? isLightHex(colors.subheadlineColor)
          ? colors.subheadlineColor
          : '#E2E8F0'
        : headlineStyle === 'solid_accent'
          ? isLightHex(p1SolidCardBg)
            ? '#1E293B'
            : '#F1F5F9'
          : solidIsLight && isLightHex(colors.subheadlineColor)
            ? '#475569'
            : !solidIsLight && !isLightHex(colors.subheadlineColor)
              ? '#E2E8F0'
              : colors.subheadlineColor;

      const firstLineAccentColor =
        solidIsLight && isLightHex(colors.accentColor)
          ? colors.ribbonBg === p1SolidCardBg || isLightHex(colors.ribbonBg)
            ? '#B45309'
            : colors.ribbonBg
          : isLightHex(colors.accentColor) || !solidIsLight
            ? colors.accentColor
            : colors.ribbonBg;

      let yCursor = blockTopY + ribbonH + gapRibbonToHead + (isRuleStyle ? 8 : 0);

      if (isRuleStyle && headlineLines.length > 0) {
        ctx.save();
        ctx.fillStyle = colors.accentColor;
        const ruleW = Math.min(textWrapWidth, Math.round(textWrapWidth * 0.94));
        const ruleX =
          headlineAlign === 'center'
            ? contentStartX + (textWrapWidth - ruleW) / 2
            : headlineAlign === 'right'
              ? contentStartX + textWrapWidth - ruleW
              : contentStartX;
        ctx.fillRect(ruleX, yCursor - 7, ruleW, 3.5);
        ctx.fillRect(ruleX, yCursor + headlineLines.length * lineHeight + 3, ruleW, 3.5);
        ctx.restore();
      }

      if (isQuoteStyle && headlineLines.length > 0) {
        ctx.save();
        ctx.fillStyle = colors.accentColor;
        const barX = headlineAlign === 'right' ? contentStartX + textWrapWidth + 14 : contentStartX - 20;
        drawRoundedRect(ctx, barX, yCursor + 2, 5, Math.max(28, headlineLines.length * lineHeight - 4), 2.5);
        ctx.fill();
        ctx.font = `900 ${Math.max(40, Math.round(fitFontSize * 1.15))}px Georgia, serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.globalAlpha = 0.9;
        ctx.fillText('“', headlineAlign === 'right' ? contentStartX + textWrapWidth + 2 : contentStartX - 28, yCursor - 12);
        ctx.restore();
      }

      if (headlineLines.length > 0) {
        ctx.font = headlineFont;
        ctx.textBaseline = 'top';
        const useShadow = effectiveTransparent || headlineTextShadow;
        const useStroke =
          headlineStyle === 'floating_shadow' ||
          (effectiveTransparent && textBackdropOpacity <= 12 && !isStripStyle);

        for (let idx = 0; idx < headlineLines.length; idx++) {
          const line = headlineLines[idx];
          const isLastOrSingle = idx === headlineLines.length - 1 || line === '';

          if (isStripStyle && line.trim()) {
            const lineW = Math.min(
              textWrapWidth,
              measureTrackedLineWidth(ctx, line, hTrackingPx) + 28
            );
            const stripX =
              headlineAlign === 'center'
                ? contentStartX + (textWrapWidth - lineW) / 2
                : headlineAlign === 'right'
                  ? contentStartX + textWrapWidth - lineW
                  : contentStartX;
            const stripFill =
              idx === 0 && headlineFirstLineAccent
                ? colors.accentColor
                : effectiveTransparent
                  ? colors.topBarBg
                  : solidIsLight
                    ? colors.topBarBg
                    : colors.ribbonBg;
            const stripTextCol = isLightHex(stripFill) ? '#0F172A' : '#FFFFFF';
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.32)';
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 3;
            ctx.fillStyle = stripFill;
            drawRoundedRect(
              ctx,
              stripX,
              yCursor + 1,
              lineW,
              Math.max(24, lineHeight - 4),
              7
            );
            ctx.fill();
            ctx.restore();

            ctx.fillStyle = stripTextCol;
            drawStyledHeadlineLine(
              ctx,
              line,
              stripX + 14,
              Math.max(40, lineW - 28),
              yCursor + stripPadY + 2,
              headlineAlign === 'justify' ? 'left' : headlineAlign,
              hTrackingPx,
              false,
              0
            );
            yCursor += lineHeight;
            continue;
          }

          if (useShadow) {
            ctx.shadowColor =
              headlineStyle === 'floating_shadow' ? 'rgba(0,0,0,0.92)' : 'rgba(0,0,0,0.84)';
            ctx.shadowBlur = headlineStyle === 'floating_shadow' ? 18 : 14;
            ctx.shadowOffsetY = headlineStyle === 'floating_shadow' ? 4 : 3;
          } else {
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;
          }
          if (useStroke) {
            ctx.strokeStyle = 'rgba(0,0,0,0.72)';
            ctx.lineWidth = headlineStyle === 'floating_shadow' ? 4.5 : 3;
            ctx.lineJoin = 'round';
          }
          ctx.fillStyle =
            idx === 0 && headlineFirstLineAccent ? firstLineAccentColor : headColor;
          drawStyledHeadlineLine(
            ctx,
            line,
            contentStartX,
            textWrapWidth,
            yCursor,
            headlineAlign,
            hTrackingPx,
            !isLastOrSingle,
            useStroke ? ctx.lineWidth : 0
          );
          yCursor += lineHeight;
        }
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }

      if (isRuleStyle && headlineLines.length > 0) {
        yCursor += 6;
      }

      if (isDividerStyle && (subLines.length > 0 || cleanByline)) {
        const divY = yCursor + 5;
        const divW = Math.min(textWrapWidth, 210);
        const divX =
          headlineAlign === 'center'
            ? contentStartX + (textWrapWidth - divW) / 2
            : headlineAlign === 'right'
              ? contentStartX + textWrapWidth - divW
              : contentStartX;
        ctx.save();
        ctx.fillStyle = colors.accentColor;
        ctx.fillRect(divX, divY, divW, 3);
        const dotX =
          headlineAlign === 'center'
            ? contentStartX + textWrapWidth / 2
            : headlineAlign === 'right'
              ? contentStartX + textWrapWidth - 6
              : contentStartX + 6;
        ctx.translate(dotX, divY + 1.5);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-5, -5, 10, 10);
        ctx.restore();
        yCursor += dividerReserve;
      }

      const subAlignStyle: 'left' | 'center' | 'right' =
        headlineAlign === 'center' ? 'center' : headlineAlign === 'right' ? 'right' : 'left';
      const anchorX =
        subAlignStyle === 'center'
          ? contentStartX + textWrapWidth / 2
          : subAlignStyle === 'right'
            ? contentStartX + textWrapWidth
            : contentStartX;

      if (subLines.length > 0) {
        yCursor += gapHeadToSub;
        ctx.font = `500 ${subFontSize}px ${sansFont}`;
        ctx.fillStyle = subColor;
        ctx.textAlign = subAlignStyle;
        ctx.textBaseline = 'top';
        if (effectiveTransparent || headlineTextShadow) {
          ctx.shadowColor = 'rgba(0,0,0,0.82)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 2;
        }
        for (const sLine of subLines) {
          ctx.fillText(sLine, anchorX, yCursor, textWrapWidth);
          yCursor += subLineHeight;
        }
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }

      if (cleanByline) {
        yCursor += 5;
        ctx.font = `700 ${isCompactH ? 13 : 15}px ${sansFont}`;
        ctx.fillStyle =
          headlineStyle === 'solid_accent' && !isLightHex(p1SolidCardBg)
            ? '#FDE68A'
            : colors.accentColor;
        ctx.textAlign = subAlignStyle;
        ctx.textBaseline = 'top';
        ctx.fillText(cleanByline, anchorX, yCursor, textWrapWidth);
      }
      }

      if (topCardMetrics) {
        drawTopHeadlineCard(topCardMetrics);
      }

      drawXCardOverlay(stageTop, stageBottom);

      if (!circlesBehindText) {
        drawCircleCutoutsLayer(stageTop, stageBottom);
      }

      // 7. Bottom Footer Bar
      const footerY = H - footerH;
      ctx.fillStyle = colors.footerBg;
      ctx.fillRect(0, footerY, W, mainFooterH);

      ctx.fillStyle = colors.ribbonBg;
      ctx.fillRect(0, footerY, W, 3.5);

      const midFooterY = footerY + mainFooterH / 2 + 2;

      const cleanWebUrl = footerLink.trim() || 'https://maloshaforums.web.app';
      ctx.save();
      const globeX = padX + 10;
      const globeR = 9;
      ctx.strokeStyle = colors.accentColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(globeX, midFooterY, globeR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(globeX, midFooterY, globeR * 0.48, globeR, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(globeX - globeR, midFooterY);
      ctx.lineTo(globeX + globeR, midFooterY);
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = colors.footerText;
      ctx.font = `700 ${isCompactH ? 18 : 20}px ${monoFont}`;
      ctx.fillText(cleanWebUrl, padX + 28, midFooterY);

      let socialRightX = W - padX;
      if (footerHandle.trim()) {
        ctx.textAlign = 'right';
        ctx.fillStyle = isLightHex(colors.footerBg)
          ? 'rgba(15,23,42,0.78)'
          : 'rgba(255,255,255,0.88)';
        ctx.font = `600 ${isCompactH ? 17 : 18}px ${sansFont}`;
        ctx.fillText(footerHandle.trim(), socialRightX, midFooterY);
        socialRightX -= ctx.measureText(footerHandle.trim()).width + 16;
      }

      if (enabledSocials.length > 0) {
        const iconSize = isCompactH ? 24 : 26;
        const iconGap = 8;
        for (let i = enabledSocials.length - 1; i >= 0; i--) {
          const iconCx = socialRightX - iconSize / 2;
          if (socialIconStyle === 'white_circle') {
            drawWhiteCircleSocialGlyph(ctx, enabledSocials[i], iconCx, midFooterY, iconSize, colors.footerBg);
          } else {
            drawSocialGlyph(ctx, enabledSocials[i], iconCx, midFooterY, iconSize);
          }
          socialRightX -= iconSize + iconGap;
        }
      }

      if (showResultsBanner) {
        const promoY = footerY + mainFooterH;
        ctx.fillStyle = colors.promoBg;
        ctx.fillRect(0, promoY, W, promoBarH);

        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(0, promoY, W, 1);

        const promoMidY = promoY + promoBarH / 2 + 1;
        const cleanPromo =
          resultsPromoText.trim() ||
          'Powered by Malosha Results System — Mfumo wa Matokeo Mtandaoni';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = colors.promoText;
        ctx.font = `700 ${isCompactH ? 15 : 16}px ${sansFont}`;
        ctx.fillText(`⚡  ${cleanPromo.toUpperCase()}`, W / 2, promoMidY, W - padX * 2);
      }

      drawFactStampOverlay(showSelectionGuide);

      if (showOuterBorder && outerBorderWidth > 0) {
        ctx.save();
        ctx.strokeStyle = outerBorderColor;
        ctx.lineWidth = outerBorderWidth;
        ctx.strokeRect(
          outerBorderWidth / 2,
          outerBorderWidth / 2,
          W - outerBorderWidth,
          H - outerBorderWidth
        );
        ctx.restore();
      }

      finishPosterCanvas();
    },
    [
      posterTemplate,
      mediaMode,
      videoLoaded,
      aspect,
      layoutId,
      fontStyle,
      headlineAlign,
      headlineStyle,
      headlineItalic,
      headlineFirstLineAccent,
      headlineLineSpacing,
      headlineLetterSpacing,
      headlineTextShadow,
      headlineUppercase,
      mastheadUppercase,
      socialIconStyle,
      bylineText,
      showOuterBorder,
      outerBorderColor,
      outerBorderWidth,
      mediaBrightness,
      mediaContrast,
      mediaSaturation,
      mediaFitMode,
      mediaFlipX,
      mediaVignette,
      photoCredit,
      colors,
      showHeaderBar,
      showMonogram,
      monogramText,
      channelLabel,
      showVerifiedMasthead,
      stampSeal,
      showWatermarkMark,
      showLivePill,
      dateStamp,
      showRibbon,
      ribbonText,
      locationTag,
      headline,
      headlineSize,
      subheadline,
      scrimStrength,
      headlineBgMode,
      textBackdropOpacity,
      circlesBehindText,
      loadedPhoto,
      photoZoom,
      photoOffsetX,
      photoOffsetY,
      circlePhotos,
      xCard,
      factStamp,
      footerLink,
      footerHandle,
      enabledSocials,
      showResultsBanner,
      resultsPromoText,
      selectedTarget,
      positionsLocked,
      scrollGuardLocked,
      isEditingLocked,
      isDraggingCanvas,
      hideBottomHeadline,
      topHeadlineCard,
      posterCardFrame,
      docConfig,
      loadedEmblemImg,
      loadedSignatureImg,
    ]
  );

  useEffect(() => {
    renderPosterToCanvas(Boolean(selectedTarget) && !isEditingLocked);
  }, [renderPosterToCanvas, selectedTarget, isEditingLocked]);

  // Smooth real-time canvas video playback loop when Video Mode is active
  useEffect(() => {
    if (mediaMode !== 'video' || !videoLoaded || !videoPlaying) return;
    let rafId = 0;
    let lastTimeSync = 0;

    const tick = (now: number) => {
      const vid = previewVideoRef.current;
      if (vid && vid.readyState >= 2) {
        renderPosterToCanvas(Boolean(selectedTarget) && !isEditingLocked, undefined, vid, 1);
        if (now - lastTimeSync > 220) {
          lastTimeSync = now;
          setVideoCurrentTime(vid.currentTime || 0);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mediaMode, videoLoaded, videoPlaying, renderPosterToCanvas, selectedTarget, isEditingLocked]);

  // Redraw once web fonts finish loading so all 12 display fonts render crisply on canvas
  useEffect(() => {
    let active = true;
    const cfg = FONT_STYLE_OPTIONS.find((f) => f.id === fontStyle) || FONT_STYLE_OPTIONS[0];
    if (typeof document !== 'undefined' && document.fonts) {
      const spec = `${headlineItalic ? 'italic ' : ''}${cfg.weight} 44px ${cfg.fontFamily}`;
      Promise.all([
        document.fonts.ready,
        document.fonts.load(spec).catch(() => []),
      ]).then(() => {
        if (active) renderPosterToCanvas(Boolean(selectedTarget) && !isEditingLocked);
      });
    }
    return () => {
      active = false;
    };
  }, [fontStyle, headlineItalic, renderPosterToCanvas, selectedTarget, isEditingLocked]);

  const handleToggleVideoPlay = () => {
    const vid = previewVideoRef.current;
    if (!vid || !videoLoaded) return;
    if (vid.paused) {
      void vid.play().catch(() => {});
      setVideoPlaying(true);
    } else {
      vid.pause();
      setVideoPlaying(false);
    }
  };

  const handleToggleVideoMute = () => {
    const vid = previewVideoRef.current;
    const nextMuted = !videoMuted;
    setVideoMuted(nextMuted);
    if (vid) {
      vid.muted = nextMuted;
    }
  };

  const handleSeekVideo = (nextTime: number) => {
    const vid = previewVideoRef.current;
    setVideoCurrentTime(nextTime);
    if (vid && Number.isFinite(nextTime)) {
      vid.currentTime = nextTime;
      window.setTimeout(() => {
        renderPosterToCanvas(Boolean(selectedTarget) && !isEditingLocked, undefined, vid, 1);
      }, 60);
    }
  };

  // Guarantee drag state cleans up even if finger/mouse releases outside canvas
  useEffect(() => {
    const clearDrag = () => {
      if (dragSessionRef.current) {
        dragSessionRef.current = null;
        setIsDraggingCanvas(false);
      }
    };
    window.addEventListener('pointerup', clearDrag);
    window.addEventListener('pointercancel', clearDrag);
    return () => {
      window.removeEventListener('pointerup', clearDrag);
      window.removeEventListener('pointercancel', clearDrag);
    };
  }, []);

  // Canvas Pointer Drag Handlers for Circular Photos & X Card
  const getCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const rawX = ((clientX - rect.left) / rect.width) * canvas.width;
    const rawY = ((clientY - rect.top) / rect.height) * canvas.height;
    const { cardX, cardY, cardScale } = cardFrameTransformRef.current;
    const safeScale = cardScale > 0 ? cardScale : 1;
    return {
      x: (rawX - cardX) / safeScale,
      y: (rawY - cardY) / safeScale,
      w: canvas.width,
      h: canvas.height,
      rectW: rect.width,
      rectH: rect.height,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragModeEnabled || positionsLocked || scrollGuardLocked) return;
    const coords = getCanvasCoords(e.clientX, e.clientY);
    if (!coords) return;
    const bounds = stageBoundsRef.current;

    // Hit-test Big Verification / Refutation Stamp first (renders topmost, supports rotation)
    const stampBox = factStampHitboxRef.current;
    if (factStamp.enabled && stampBox) {
      const dx = coords.x - stampBox.cx;
      const dy = coords.y - stampBox.cy;
      const cosA = Math.cos(-stampBox.angleRad);
      const sinA = Math.sin(-stampBox.angleRad);
      const localX = dx * cosA - dy * sinA;
      const localY = dx * sinA + dy * cosA;
      if (Math.abs(localX) <= stampBox.w / 2 + 16 && Math.abs(localY) <= stampBox.h / 2 + 16) {
        const exactXPct = (stampBox.cx / coords.w) * 100;
        const exactYPct = (stampBox.cy / coords.h) * 100;
        setSelectedTarget('factstamp');
        setIsDraggingCanvas(true);
        dragSessionRef.current = {
          target: 'factstamp',
          startXPct: exactXPct,
          startYPct: exactYPct,
          startClientX: e.clientX,
          startClientY: e.clientY,
          minXPct: 6,
          maxXPct: 94,
          minYPct: 8,
          maxYPct: 92,
        };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore on browsers without pointer capture
        }
        return;
      }
    }

    // Hit-test circular photos next (topmost rendered last)
    for (let i = circleHitboxesRef.current.length - 1; i >= 0; i--) {
      const box = circleHitboxesRef.current[i];
      const dist = Math.hypot(coords.x - box.cx, coords.y - box.cy);
      if (dist <= box.r + 14) {
        const item = circlePhotos.find((c) => c.id === box.id);
        if (!item) continue;
        // Start from exact rendered center so there is ZERO jump on drag
        const exactXPct = (box.cx / coords.w) * 100;
        const exactYPct = (box.cy / coords.h) * 100;
        const minXPct = ((box.r + 12) / coords.w) * 100;
        const maxXPct = ((coords.w - box.r - 12) / coords.w) * 100;
        const minYPct = ((bounds.top + box.r + 10) / coords.h) * 100;
        const maxYPct = ((bounds.bottom - box.r - 10) / coords.h) * 100;

        setSelectedCircleId(box.id);
        setSelectedTarget(box.id);
        setIsDraggingCanvas(true);
        dragSessionRef.current = {
          target: box.id,
          startXPct: exactXPct,
          startYPct: exactYPct,
          startClientX: e.clientX,
          startClientY: e.clientY,
          minXPct,
          maxXPct,
          minYPct,
          maxYPct,
        };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore on browsers without pointer capture
        }
        return;
      }
    }

    // Hit-test X Card
    const xBox = xCardHitboxRef.current;
    if (
      xCard.enabled &&
      xBox &&
      coords.x >= xBox.x - 10 &&
      coords.x <= xBox.x + xBox.w + 10 &&
      coords.y >= xBox.y - 10 &&
      coords.y <= xBox.y + xBox.h + 10
    ) {
      const exactXPct = ((xBox.x + xBox.w / 2) / coords.w) * 100;
      const exactYPct = ((xBox.y + xBox.h / 2) / coords.h) * 100;
      const minXPct = ((20 + xBox.w / 2) / coords.w) * 100;
      const maxXPct = ((coords.w - 20 - xBox.w / 2) / coords.w) * 100;
      const minYPct = ((bounds.top + 14 + xBox.h / 2) / coords.h) * 100;
      const maxYPct = ((bounds.bottom - 14 - xBox.h / 2) / coords.h) * 100;

      setSelectedTarget('xcard');
      setIsDraggingCanvas(true);
      dragSessionRef.current = {
        target: 'xcard',
        startXPct: exactXPct,
        startYPct: exactYPct,
        startClientX: e.clientX,
        startClientY: e.clientY,
        minXPct,
        maxXPct,
        minYPct,
        maxYPct,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore on browsers without pointer capture
      }
      return;
    }

    setSelectedTarget(null);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const session = dragSessionRef.current;
    if (!session || positionsLocked || scrollGuardLocked) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const { cardScale } = cardFrameTransformRef.current;
    const safeScale = cardScale > 0 ? cardScale : 1;
    const dxPct = ((e.clientX - session.startClientX) / (rect.width * safeScale)) * 100;
    const dyPct = ((e.clientY - session.startClientY) / (rect.height * safeScale)) * 100;
    const clampedX = Math.max(session.minXPct, Math.min(session.maxXPct, session.startXPct + dxPct));
    const clampedY = Math.max(session.minYPct, Math.min(session.maxYPct, session.startYPct + dyPct));
    const nextX = Math.round(clampedX * 10) / 10;
    const nextY = Math.round(clampedY * 10) / 10;

    if (session.target === 'xcard') {
      setXCard((prev) => ({ ...prev, xPct: nextX, yPct: nextY }));
    } else if (session.target === 'factstamp') {
      setFactStamp((prev) => ({ ...prev, xPct: nextX, yPct: nextY }));
    } else {
      setCirclePhotos((prev) =>
        prev.map((c) => (c.id === session.target ? { ...c, xPct: nextX, yPct: nextY } : c))
      );
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragSessionRef.current) {
      dragSessionRef.current = null;
      setIsDraggingCanvas(false);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
  };

  // Offscreen clean PNG export — supports 1x & 2x Ultra HD and live/paused Video frame
  const exportPosterBlob = async (scaleOverride?: ExportScale): Promise<Blob> => {
    const liveCanvas = canvasRef.current;
    if (!liveCanvas) throw new Error('Canvas haipo.');
    const scale = scaleOverride ?? exportScale;
    const exportCanvas = document.createElement('canvas');
    const activeVid =
      mediaMode === 'video' && videoLoaded ? previewVideoRef.current : null;
    renderPosterToCanvas(false, exportCanvas, activeVid, scale);
    return await new Promise<Blob>((resolve, reject) => {
      exportCanvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Imeshindwa kutengeneza picha ya poster.'));
        },
        'image/png',
        0.96
      );
    });
  };

  const makeSafeFileName = (ext: 'png' | 'mp4' | 'webm' = 'png'): string => {
    const slug = (headline.trim() || 'breaking-news')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36);
    return `malosha-${slug || 'poster'}.${ext}`;
  };

  const handleDownloadPosterVideo = async () => {
    if (exportingVideo) return;
    if (!videoObjectUrl) {
      onToast(tr('Pakia video kwanza kwenye tab ya Media.', 'Upload a video first in Media tab.'), 'error');
      return;
    }

    const aspectCfg = ASPECT_OPTIONS.find((a) => a.id === aspect) || ASPECT_OPTIONS[0];
    const evenW = aspectCfg.width - (aspectCfg.width % 2);
    const evenH = aspectCfg.height - (aspectCfg.height % 2);

    const controller = new AbortController();
    videoExportAbortRef.current = controller;
    setExportingVideo(true);
    setVideoExportProgress(1);

    try {
      const result = await exportPosterVideoWithAudio({
        videoUrl: videoObjectUrl,
        width: evenW,
        height: evenH,
        maxDurationSec: 60,
        renderFrame: (offCanvas, vidEl) => {
          renderPosterToCanvas(false, offCanvas, vidEl, 1);
        },
        onProgress: (pct) => setVideoExportProgress(pct),
        signal: controller.signal,
      });

      const fileName = makeSafeFileName(result.extension);
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);

      onToast(
        tr(
          `Video ya Poster (${result.extension.toUpperCase()}) imepakuliwa kikamilifu!`,
          `Poster Video (${result.extension.toUpperCase()}) downloaded!`
        )
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onToast(tr('Kurekodi video kumesitishwa.', 'Video export cancelled.'));
      } else {
        onToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kurekodi video ya poster.', 'Failed to export poster video.'),
          'error'
        );
      }
    } finally {
      videoExportAbortRef.current = null;
      setExportingVideo(false);
      setVideoExportProgress(0);
    }
  };

  const handleCancelVideoExport = () => {
    videoExportAbortRef.current?.abort();
  };

  const normalizePosterComparable = useCallback((raw: string) => {
    return raw
      .replace(/[“”"'`]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }, []);

  const deduplicateStudioBody = useCallback(
    (titleText: string, bodyText: string): string => {
      const cleanT = titleText.trim();
      const cleanB = bodyText.trim();
      if (!cleanT || !cleanB) return cleanB;
      const normT = normalizePosterComparable(cleanT);
      const normB = normalizePosterComparable(cleanB);
      if (!normT || !normB) return cleanB;
      if (normB === normT) return '';
      if (cleanB.toLowerCase().startsWith(cleanT.toLowerCase())) {
        const rest = cleanB
          .slice(cleanT.length)
          .replace(/^[\s:;\-–—.|•]+/, '')
          .trim();
        if (!rest || normalizePosterComparable(rest) === normT) return '';
        return rest;
      }
      return cleanB;
    },
    [normalizePosterComparable]
  );

  const buildAutoTopTitle = useCallback(() => {
    if (isDocumentLetterTemplate(posterTemplate)) {
      return (docConfig.subject || headline || docConfig.headerLine1)
        .trim()
        .replace(/\n+/g, ' ')
        .slice(0, 140);
    }
    return headline.trim().slice(0, 140);
  }, [posterTemplate, docConfig.subject, docConfig.headerLine1, headline]);

  const buildAutoTopBody = useCallback(
    (forMakala: boolean) => {
      const autoTitleNorm = normalizePosterComparable(buildAutoTopTitle());
      if (isDocumentLetterTemplate(posterTemplate)) {
        const blocks = [
          docConfig.headerLine1.trim(),
          [docConfig.metaLeft.trim(), docConfig.metaRight.trim()].filter(Boolean).join(' · '),
          forMakala || normalizePosterComparable(docConfig.subject) !== autoTitleNorm
            ? docConfig.subject.trim()
            : '',
          docConfig.bodyText.trim(),
          [docConfig.closingPhrase.trim(), docConfig.signerName.trim(), docConfig.signerTitle.trim()]
            .filter(Boolean)
            .join('\n'),
        ].filter(Boolean);
        return blocks.join('\n\n') || (forMakala ? headline.trim() : '');
      }
      if (posterTemplate === 'quote_editorial') {
        const speaker = (bylineText.trim() || docConfig.signerName.trim()).trim();
        const role = (subheadline.trim() || docConfig.signerTitle.trim()).trim();
        const parts = [
          forMakala && headline.trim() ? `“${headline.trim()}”` : '',
          [speaker, role].filter(Boolean).join(' — '),
          xCard.enabled && xCard.body.trim()
            ? `${xCard.body.trim()} — ${xCard.displayName}`
            : '',
        ].filter((p) => Boolean(p) && (forMakala || normalizePosterComparable(p) !== autoTitleNorm));
        return parts.join('\n\n') || (forMakala ? headline.trim() : '');
      }
      if (forMakala) {
        return buildStudioMakalaBody({
          headline,
          subheadline,
          xCardEnabled: xCard.enabled,
          xCardBody: xCard.body,
          xCardAuthor: xCard.displayName,
          ribbonText: showRibbon ? ribbonText : '',
          locationTag,
        });
      }
      const parts = [
        subheadline.trim(),
        xCard.enabled && xCard.body.trim()
          ? `${xCard.body.trim()} — ${xCard.displayName}`
          : '',
      ].filter((p) => Boolean(p) && normalizePosterComparable(p) !== autoTitleNorm);
      return parts.join('\n\n');
    },
    [
      posterTemplate,
      docConfig,
      bylineText,
      headline,
      subheadline,
      xCard.enabled,
      xCard.body,
      xCard.displayName,
      showRibbon,
      ribbonText,
      locationTag,
      buildAutoTopTitle,
      normalizePosterComparable,
    ]
  );

  // Auto-sync top Studio headline/subheadline/X-card text into Publish fields so user never retypes
  useEffect(() => {
    if (!hasCustomPostTitle) {
      setPostTitle(buildAutoTopTitle());
    }
  }, [hasCustomPostTitle, buildAutoTopTitle]);

  useEffect(() => {
    if (!hasCustomPostBody) {
      setPostBody(buildAutoTopBody(publishBoard === 'Makala'));
    }
  }, [hasCustomPostBody, buildAutoTopBody, publishBoard]);

  // Background Studio -> Makala Bridge Sync (keeps latest Poster artwork + text ready in Makala)
  useEffect(() => {
    if (!draftHydratedRef.current) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const blob = await exportPosterBlob(1);
          const finalTitle = (postTitle.trim() || buildAutoTopTitle()).slice(0, 140);
          const makalaBody = hasCustomPostBody && postBody.trim()
            ? postBody.trim()
            : buildAutoTopBody(true);
          await saveStudioMakalaSnapshot({
            id: 'latest_poster',
            ownerUid: accountScope,
            source: 'poster',
            title: finalTitle,
            subheadline: subheadline.trim(),
            bodyDraft: makalaBody,
            ribbonText: showRibbon ? ribbonText.trim() : '',
            locationTag: locationTag.trim(),
            tags: parseTagsInput(postTagsRaw),
            imageBlob: blob,
            updatedAt: Date.now(),
          });
        } catch {
          // Ignore background sync failures
        }
      })();
    }, 1100);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    posterTemplate,
    mediaMode,
    headline,
    subheadline,
    bylineText,
    headlineAlign,
    headlineStyle,
    headlineItalic,
    headlineFirstLineAccent,
    headlineLineSpacing,
    headlineLetterSpacing,
    headlineTextShadow,
    headlineUppercase,
    ribbonText,
    showRibbon,
    locationTag,
    xCard.enabled,
    xCard.body,
    xCard.displayName,
    postTitle,
    postBody,
    hasCustomPostBody,
    postTagsRaw,
    layoutId,
    aspect,
    fontStyle,
    paletteId,
    colors,
    loadedPhoto,
    loadedEmblemImg,
    loadedSignatureImg,
    videoLoaded,
    circlePhotos,
    factStamp,
    docConfig,
    mediaFitMode,
    mediaFlipX,
    mediaVignette,
    photoCredit,
    footerLink,
    socialIconStyle,
    showOuterBorder,
    showResultsBanner,
    resultsPromoText,
    hideBottomHeadline,
    topHeadlineCard,
    posterCardFrame,
  ]);

  const handleResetToTopStudioText = () => {
    setHasCustomPostTitle(false);
    setHasCustomPostBody(false);
    setPostTitle(buildAutoTopTitle());
    setPostBody(buildAutoTopBody(publishBoard === 'Makala'));
    onToast(
      tr(
        'Maneno ya kichwa na maelezo yamesawazishwa moja kwa moja na uliyoandika hapo juu!',
        'Post title & body synced directly from your top Studio text!'
      )
    );
  };

  const handleDownloadPoster = async () => {
    try {
      const blob = await exportPosterBlob(exportScale);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = makeSafeFileName('png');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      await saveStudioMakalaSnapshot(
        {
          id: 'latest_poster',
          ownerUid: accountScope,
          source: 'poster',
          title: (postTitle.trim() || buildAutoTopTitle()).slice(0, 140),
          subheadline: subheadline.trim(),
          bodyDraft: hasCustomPostBody && postBody.trim() ? postBody.trim() : buildAutoTopBody(true),
          ribbonText: showRibbon ? ribbonText.trim() : '',
          locationTag: locationTag.trim(),
          tags: parseTagsInput(postTagsRaw),
          imageBlob: blob,
          updatedAt: Date.now(),
        },
        { saveHistory: true }
      );
      onToast(
        tr(
          `Poster (${exportScale}x PNG) imepakuliwa kwenye kifaa chako!`,
          `Poster (${exportScale}x PNG) saved to your device!`
        )
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kupakua poster.', 'Failed to download poster.'),
        'error'
      );
    }
  };

  const resolveActiveShareUrl = (): string => {
    const origin =
      typeof window !== 'undefined' &&
      /^https?:\/\//i.test(window.location.origin) &&
      !window.location.hostname.includes('localhost') &&
      !window.location.hostname.includes('127.0.0.1')
        ? window.location.origin
        : 'https://maloshaforums.web.app';
    if (publishedResult?.topicId) {
      return publishedResult.board === 'Makala'
        ? `${origin}/m/${publishedResult.topicId}`
        : `${origin}/?mada=${publishedResult.topicId}`;
    }
    return normalizeStudioShareUrl(footerLink.trim() || 'https://maloshaforums.web.app');
  };

  const buildSocialShareCaption = (
    includeUrl = true,
    lengthOverride?: StudioShareCaptionLength,
    maxChars?: number
  ): string => {
    const chosenTitle = postTitle.trim() || buildAutoTopTitle() || headline.trim();
    const rawBody = postBody.trim() || buildAutoTopBody(true);
    const shareUrl = resolveActiveShareUrl();
    const isQuote = posterTemplate === 'quote_editorial';
    const isDocLetter = isDocumentLetterTemplate(posterTemplate);

    return buildStudioSocialCaption({
      title: chosenTitle,
      subheadline: isQuote ? '' : subheadline.trim(),
      body: isDocLetter
        ? postBody.trim() || docConfig.bodyText.trim() || rawBody
        : rawBody,
      ribbonText: showRibbon ? ribbonText.trim() : '',
      showRibbon,
      locationTag: locationTag.trim(),
      bylineText: bylineText.trim() || docConfig.signerName.trim(),
      quoteText: isQuote ? headline.trim() : '',
      quoteAuthor: isQuote ? [bylineText.trim() || docConfig.signerName.trim(), subheadline.trim()].filter(Boolean).join(', ') : '',
      xCardBody: xCard.enabled ? xCard.body.trim() : '',
      xCardAuthor: xCard.enabled ? xCard.displayName.trim() : '',
      rawTags: postTagsRaw,
      categoryOrBoard: publishBoard,
      shareUrl,
      lang: lang === 'en' ? 'en' : 'sw',
      length: lengthOverride ?? shareCaptionLength,
      includeUrl,
      ...(maxChars ? { maxChars } : {}),
    });
  };

  const handleCopyShareCaption = async (overrideText?: string) => {
    try {
      const textToCopy = (overrideText ?? buildSocialShareCaption(true, shareCaptionLength)).trim();
      await navigator.clipboard.writeText(textToCopy);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
      onToast(
        tr(
          shareCaptionLength === 'short'
            ? 'Ujumbe mfupi (pamoja na link na hashtags) umenakiliwa!'
            : 'Ujumbe mrefu wa kisomi (pamoja na link na hashtags) umenakiliwa!',
          'Share caption, link and hashtags copied!'
        )
      );
    } catch {
      onToast(tr('Imeshindwa kunakili maelezo.', 'Failed to copy caption.'), 'error');
    }
  };

  const handleCopyPosterImage = async () => {
    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard?.write ||
        typeof ClipboardItem === 'undefined'
      ) {
        onToast(
          tr(
            'Kivinjari hakiruhusu kunakili picha moja kwa moja — tumia "Pakua Picha".',
            'Browser does not support copying images directly — use Download PNG.'
          ),
          'error'
        );
        return;
      }
      const blob = await exportPosterBlob(exportScale);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedImage(true);
      window.setTimeout(() => setCopiedImage(false), 2200);
      onToast(
        tr(
          'Picha ya Poster imenakiliwa! Paste moja kwa moja WhatsApp, X au Facebook.',
          'Poster PNG copied! Paste directly into WhatsApp, X or Facebook.'
        )
      );
    } catch {
      onToast(
        tr(
          'Imeshindwa kunakili picha kwenye clipboard — tumia "Pakua Picha".',
          'Could not copy image to clipboard — please use Download PNG.'
        ),
        'error'
      );
    }
  };

  const buildShareModalHref = (
    platform: 'facebook' | 'whatsapp' | 'x',
    captionText: string,
    shareUrl: string
  ): string => {
    const cleanUrl = normalizeStudioShareUrl(shareUrl);
    const cleanCaption = captionText.trim();
    if (platform === 'facebook') {
      return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(cleanUrl)}&quote=${encodeURIComponent(cleanCaption)}`;
    }
    if (platform === 'whatsapp') {
      return `https://wa.me/?text=${encodeURIComponent(cleanCaption)}`;
    }
    const xText = buildSocialShareCaption(false, 'short', 235);
    return `https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}&url=${encodeURIComponent(cleanUrl)}`;
  };

  const handleSwitchShareModalCaptionLength = (nextLen: StudioShareCaptionLength) => {
    setShareCaptionLength(nextLen);
    setShareModalData((prev) => ({
      ...prev,
      captionLength: nextLen,
      caption: buildSocialShareCaption(true, nextLen),
    }));
  };

  const handleOpenSocialShareModal = async () => {
    setSharing(true);
    try {
      const blob = await exportPosterBlob(exportScale);
      const fileName = makeSafeFileName('png');
      const previewUrl = URL.createObjectURL(blob);
      const shareUrl = resolveActiveShareUrl();
      const caption = buildSocialShareCaption(true, shareCaptionLength);

      await saveStudioMakalaSnapshot(
        {
          id: 'latest_poster',
          ownerUid: accountScope,
          source: 'poster',
          title: (postTitle.trim() || buildAutoTopTitle()).slice(0, 140),
          subheadline: subheadline.trim(),
          bodyDraft: hasCustomPostBody && postBody.trim() ? postBody.trim() : buildAutoTopBody(true),
          ribbonText: showRibbon ? ribbonText.trim() : '',
          locationTag: locationTag.trim(),
          tags: parseTagsInput(postTagsRaw),
          imageBlob: blob,
          updatedAt: Date.now(),
        },
        { saveHistory: true }
      );

      setShareModalData((prev) => {
        if (prev.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return {
          open: true,
          previewUrl,
          blob,
          fileName,
          caption,
          shareUrl,
          captionLength: shareCaptionLength,
        };
      });
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kuandaa poster ya kushare.', 'Failed to prepare poster share.'),
        'error'
      );
    } finally {
      setSharing(false);
    }
  };

  const handleNativeShareWithImage = async () => {
    if (!shareModalData.blob) return;
    const posterFile = new File([shareModalData.blob], shareModalData.fileName, {
      type: 'image/png',
    });
    const cleanCaption = shareModalData.caption.trim();

    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(cleanCaption).catch(() => {});
    }

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (!navigator.canShare || navigator.canShare({ files: [posterFile] }))
    ) {
      try {
        await navigator.share({
          files: [posterFile],
          title: postTitle.trim() || headline.trim() || 'Malosha Studio',
          text: cleanCaption,
        });
        onToast(tr('Picha, maneno na link zimeshirikiwa!', 'Image, text and link shared!'));
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    const url = URL.createObjectURL(shareModalData.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = shareModalData.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    onToast(
      tr(
        'Picha imepakuliwa na maneno + link yamenakiliwa! Bonyeza kitufe cha Facebook hapa chini.',
        'Poster downloaded and text + link copied! Tap Facebook below.'
      )
    );
  };

  const handleShareToSocial = async () => {
    await handleOpenSocialShareModal();
  };

  const handleSendToMakalaEditor = async () => {
    if (sendingToMakala) return;
    setSendingToMakala(true);
    try {
      const blob = await exportPosterBlob(exportScale);
      const finalTitle = (postTitle.trim() || buildAutoTopTitle()).slice(0, 140);
      const makalaBody = hasCustomPostBody && postBody.trim()
        ? postBody.trim()
        : buildAutoTopBody(true);

      await saveStudioMakalaSnapshot(
        {
          id: 'latest_poster',
          ownerUid: accountScope,
          source: 'poster',
          title: finalTitle,
          subheadline: subheadline.trim(),
          bodyDraft: makalaBody,
          ribbonText: showRibbon ? ribbonText.trim() : '',
          locationTag: locationTag.trim(),
          tags: parseTagsInput(postTagsRaw),
          imageBlob: blob,
          updatedAt: Date.now(),
        },
        { saveHistory: true }
      );
      setPendingStudioMakalaImportId('latest_poster', accountScope);
      onToast(
        tr(
          'Inafungua Makala — picha, kichwa na maelezo ya Studio yatajijaza kiotomatiki!',
          'Opening Makala — Studio headline, cover & notes will auto-fill!'
        )
      );
      onNavigateBoard('Makala');
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kutuma taarifa kwenda Makala.', 'Failed to send Studio draft to Makala.'),
        'error'
      );
    } finally {
      setSendingToMakala(false);
    }
  };

  const handlePublishPosterToForum = async (e: React.FormEvent) => {
    e.preventDefault();
    const isVideoModeActive = mediaMode === 'video' && Boolean(videoObjectUrl);
    const cleanTitle = (postTitle.trim() || buildAutoTopTitle() || headline.trim()).slice(0, 140);
    const cleanBody =
      postBody.trim() || buildAutoTopBody(publishBoard === 'Makala');

    if (publishBoard === 'Makala' || isVideoModeActive) {
      if (cleanTitle.length < 5 || cleanBody.length < 10) {
        onToast(
          tr(
            isVideoModeActive
              ? 'Kwa chapisho la Video, weka kichwa (angalau herufi 5) na maelezo (angalau herufi 10).'
              : 'Kwa Makala, weka headline (angalau herufi 5) na maelezo (angalau herufi 10) hapo juu.',
            isVideoModeActive
              ? 'Video posts require a title (min 5 chars) and description (min 10 chars).'
              : 'For Makala articles, enter a headline (min 5 chars) and details (min 10 chars) above.'
          ),
          'error'
        );
        return;
      }
      if (publishBoard !== 'Makala' && cleanBody.length > 8000) {
        onToast(
          tr('Matini yasizidi herufi 8000.', 'Body cannot exceed 8000 characters.'),
          'error'
        );
        return;
      }
    } else if (publishMode === 'with_text') {
      if (cleanTitle.length > 140) {
        onToast(tr('Kichwa kisizidi herufi 140.', 'Title cannot exceed 140 characters.'), 'error');
        return;
      }
      if (!cleanTitle && !cleanBody) {
        onToast(
          tr(
            'Andika headline au maelezo hapo juu, au chagua "Post Kama Picha Pekee".',
            'Enter a headline or description above, or select "Post as Image Only".'
          ),
          'error'
        );
        return;
      }
    }

    const publishTags = Array.from(new Set([...parseTagsInput(postTagsRaw), POSTER_CARD_TAG]));

    setPublishing(true);
    setPublishedResult(null);
    try {
      if (isVideoModeActive && videoObjectUrl) {
        let videoFileToUpload: File;

        if (!publishRawVideoFallback) {
          const aspectCfg = ASPECT_OPTIONS.find((a) => a.id === aspect) || ASPECT_OPTIONS[0];
          const evenW = aspectCfg.width - (aspectCfg.width % 2);
          const evenH = aspectCfg.height - (aspectCfg.height % 2);
          const controller = new AbortController();
          videoExportAbortRef.current = controller;
          setExportingVideo(true);
          setVideoExportProgress(2);

          try {
            const rendered = await exportPosterVideoWithAudio({
              videoUrl: videoObjectUrl,
              width: evenW,
              height: evenH,
              maxDurationSec: 60,
              renderFrame: (offCanvas, vidEl) => {
                renderPosterToCanvas(false, offCanvas, vidEl, 1);
              },
              onProgress: (pct) => setVideoExportProgress(Math.min(70, Math.round(pct * 0.7))),
              signal: controller.signal,
            });
            videoFileToUpload = new File(
              [rendered.blob],
              makeSafeFileName(rendered.extension),
              { type: rendered.mimeType }
            );
          } finally {
            videoExportAbortRef.current = null;
            setExportingVideo(false);
          }
        } else {
          const rawBlob = mainVideoBlobRef.current;
          if (!rawBlob) throw new Error(tr('Faili la video halipo.', 'Video file missing.'));
          videoFileToUpload =
            rawBlob instanceof File
              ? rawBlob
              : new File([rawBlob], videoFileName || 'malosha-video.mp4', {
                  type: rawBlob.type || 'video/mp4',
                });
        }

        const uploadedVideoUrl = await uploadVideoToCloudinary(videoFileToUpload, (upPct) => {
          setVideoExportProgress(70 + Math.round(upPct * 0.3));
        });

        let coverPngUrl = '';
        const snapBlob = await exportPosterBlob(1);
        if (publishBoard !== 'Kijiweni') {
          const coverFile = new File([snapBlob], makeSafeFileName('png'), { type: 'image/png' });
          coverPngUrl = await uploadImageToCloudinary(coverFile);
        }

        const safeCaption = cleanTitle.replace(/[[\]()]/g, '').trim() || 'Video ya Habari';
        const videoMarkdown = `[video:${safeCaption}](${uploadedVideoUrl})`;
        const finalVideoBody =
          publishBoard === 'Makala'
            ? `${cleanBody}\n\n${videoMarkdown}`
            : `${cleanBody}\n\n${videoMarkdown}`.slice(0, 8000);

        const createdId = await onPublishToPlatform({
          title: cleanTitle,
          body: finalVideoBody,
          category: publishBoard,
          tags: publishTags,
          coverImage: coverPngUrl,
        });

        await saveStudioMakalaSnapshot(
          {
            id: 'latest_poster',
            ownerUid: accountScope,
            source: 'poster',
            title: cleanTitle,
            subheadline: subheadline.trim(),
            bodyDraft: finalVideoBody,
            ribbonText: showRibbon ? ribbonText.trim() : '',
            locationTag: locationTag.trim(),
            tags: publishTags,
            imageBlob: snapBlob,
            uploadedImageUrl: coverPngUrl,
            updatedAt: Date.now(),
          },
          { saveHistory: true }
        );

        setPublishedResult({ topicId: createdId, board: publishBoard });
        onToast(
          tr(
            `Video ya Poster imechapishwa moja kwa moja kwenye ${publishBoard}!`,
            `Poster Video published to ${publishBoard}!`
          )
        );
        return;
      }

      // Standard PNG Poster Publish
      const blob = await exportPosterBlob(exportScale);
      const posterFile = new File([blob], makeSafeFileName('png'), { type: 'image/png' });
      const uploadedUrl = await uploadImageToCloudinary(posterFile);

      const isKijiweniImageOnly =
        publishMode === 'image_only' && publishBoard === 'Kijiweni';
      const finalTitle = isKijiweniImageOnly
        ? ''
        : cleanTitle || headline.trim().slice(0, 140);
      const rawPublishBody = isKijiweniImageOnly ? '' : cleanBody;
      const finalBody =
        publishBoard === 'Kijiweni' && !isKijiweniImageOnly
          ? deduplicateStudioBody(finalTitle, rawPublishBody)
          : rawPublishBody;

      const createdId = await onPublishToPlatform({
        title: finalTitle,
        body: finalBody,
        category: publishBoard,
        tags: publishTags,
        coverImage: uploadedUrl,
      });

      await saveStudioMakalaSnapshot(
        {
          id: 'latest_poster',
          ownerUid: accountScope,
          source: 'poster',
          title: cleanTitle || headline.trim().slice(0, 140),
          subheadline: subheadline.trim(),
          bodyDraft: buildAutoTopBody(true),
          ribbonText: showRibbon ? ribbonText.trim() : '',
          locationTag: locationTag.trim(),
          tags: publishTags,
          imageBlob: blob,
          uploadedImageUrl: uploadedUrl,
          updatedAt: Date.now(),
        },
        { saveHistory: true }
      );

      setPublishedResult({ topicId: createdId, board: publishBoard });
      onToast(
        publishBoard === 'Kijiweni'
          ? tr('Poster imechapishwa moja kwa moja Kijiweni!', 'Poster published straight to Kijiweni!')
          : publishBoard === 'Fursa'
            ? tr('Poster imechapishwa kwenye Fursa!', 'Poster published to Fursa!')
            : tr('Poster imechapishwa kwenye Makala!', 'Poster published to Makala!')
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onToast(tr('Uchapishaji wa video umesitishwa.', 'Video publishing cancelled.'));
      } else {
        onToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kuchapisha poster ndani ya mfumo.', 'Failed to publish poster.'),
          'error'
        );
      }
    } finally {
      setPublishing(false);
      setExportingVideo(false);
      setVideoExportProgress(0);
    }
  };

  const selectedCircle = circlePhotos.find((c) => c.id === selectedCircleId) || null;
  const hasDraggables = circlePhotos.length > 0 || xCard.enabled || factStamp.enabled;

  const studioTabs: { id: StudioTabId; labelSw: string; labelEn: string; icon: React.ReactNode }[] = [
    { id: 'design', labelSw: 'Muundo & Rangi', labelEn: 'Design & Color', icon: <Palette className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'media', labelSw: 'Picha / Video', labelEn: 'Photo / Video', icon: <ImagePlus className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'xcard', labelSw: 'Kadi ya X', labelEn: 'X Post Card', icon: <MessageSquareQuote className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'stamp', labelSw: 'Muhuri / FAKE', labelEn: 'Stamp / FAKE', icon: <Stamp className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'text', labelSw: 'Maandishi', labelEn: 'Text & Footer', icon: <Type className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'publish', labelSw: 'Post / Kijiweni', labelEn: 'Publish', icon: <Send className="h-3.5 w-3.5 shrink-0" /> },
  ];

  const hasActiveBackgroundMedia =
    mediaMode === 'video' ? Boolean(videoObjectUrl) : Boolean(loadedPhoto);

  return (
    <section
      aria-label={tr('Malosha Studio Kamili ya Poster na Barua', 'Malosha Complete Poster & Letter Studio')}
      className="overflow-hidden rounded-none border-x-0 border-y border-slate-200 bg-white sm:rounded-2xl sm:border sm:shadow-sm"
    >
      {/* Hidden video element driving real-time canvas video mode */}
      <video
        ref={previewVideoRef}
        src={videoObjectUrl || undefined}
        muted={videoMuted}
        loop
        playsInline
        preload="auto"
        onLoadedMetadata={(e) => {
          const vid = e.currentTarget;
          if (Number.isFinite(vid.duration)) {
            setVideoDuration(vid.duration);
          }
        }}
        onLoadedData={(e) => {
          const vid = e.currentTarget;
          setVideoLoaded(true);
          if (videoPlaying) {
            void vid.play().catch(() => {});
          }
          renderPosterToCanvas(Boolean(selectedTarget) && !isEditingLocked, undefined, vid, 1);
        }}
        onTimeUpdate={(e) => {
          if (!videoPlaying) {
            setVideoCurrentTime(e.currentTarget.currentTime || 0);
          }
        }}
        onPlay={() => setVideoPlaying(true)}
        onPause={() => setVideoPlaying(false)}
        className="pointer-events-none fixed -left-[9999px] h-px w-px opacity-0"
      />

      {/* Top Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-gradient-to-r from-[#8B0000] via-[#0E2640] to-[#0A1929] px-3 py-3 text-white sm:gap-3 sm:px-5 sm:py-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
            <LayoutGrid className="h-5 w-5 text-amber-300" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold tracking-tight sm:text-xl">
                {tr('Malosha Poster & Barua Studio', 'Malosha Poster & Letter Studio')}
              </h2>
              <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-emerald-200 uppercase">
                {tr('Kwa Wote · Miundo 5', 'Open Studio · 5 Templates')}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-200">
              {tr(
                'Poster 3 za kisasa na Barua 2 rasmi zinazojitegemea — hariri rangi, watermark, sahihi, QR, picha/video na uchapishe.',
                '5 independent templates (3 modern posters + 2 official letters) — edit colors, watermarks, signatures, QR codes, media & publish.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {draftSavedAt && (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-emerald-200">
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Imehifadhiwa', 'Auto-saved')}</span>
            </span>
          )}

          {undoCount > 0 && (
            <button
              type="button"
              onClick={handleUndoDesign}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-300/40 bg-sky-400/15 px-3 py-1.5 text-xs font-bold text-sky-100 transition-colors hover:bg-sky-400/25"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr(`Tengua (${undoCount})`, `Undo (${undoCount})`)}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleResetPosterDraft()}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tr('Anza Upya', 'Reset')}</span>
          </button>

          <button
            type="button"
            onClick={handleRandomizeDesign}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300/40 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-400/25"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tr('Badili Muonekano', 'Shuffle Look')}</span>
          </button>

          <button
            type="button"
            onClick={() => setStudioExpanded((p) => !p)}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            <span>{studioExpanded ? tr('Kunja', 'Minimize') : tr('Fungua', 'Open')}</span>
            {studioExpanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {studioExpanded && (
        <div className="grid grid-cols-1 gap-4 px-2 py-3 sm:gap-6 sm:p-6 lg:grid-cols-12 lg:items-start xl:gap-7">
          {/* BLOCK 1: Scroll Guard + Interactive Live Poster Canvas + Video Scrub Bar */}
          <div className="min-w-0 space-y-3 lg:col-span-5 lg:col-start-1 lg:row-start-1">
            <ScrollGuardBanner locked={isEditingLocked} onToggle={toggleScrollGuard} />

            <div
              className={`border-y border-slate-200 bg-slate-950 sm:border ${
                posterCardFrame === 'full_bleed'
                  ? 'overflow-hidden rounded-none p-0 sm:p-1.5'
                  : 'rounded-none -mx-2 px-2 py-2.5 sm:mx-0 sm:rounded-xl sm:p-4'
              }`}
            >
              {hasDraggables && (
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Move className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    {isEditingLocked
                      ? tr('Scroll Guard iko WAZI — scroll chini kwa uhuru', 'Scroll Guard ON — safe mobile scrolling')
                      : dragModeEnabled
                        ? tr('Gusa na buruta duara, kadi ya X au muhuri wa FAKE popote', 'Touch & drag circle photos, X card or FAKE stamp anywhere')
                        : tr('Kuburuta kumefungwa ili kusogeza ukurasa', 'Dragging paused for page scroll')}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPositionsLocked((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                        positionsLocked
                          ? 'border border-emerald-400/45 bg-emerald-500/20 text-emerald-300'
                          : 'border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {positionsLocked ? (
                        <Lock className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Unlock className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{positionsLocked ? tr('Nafasi: ZIMEFUNGWA', 'Locked') : tr('Funga Nafasi', 'Lock Pos')}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isEditingLocked}
                      onClick={() => setDragModeEnabled((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition-colors disabled:opacity-45 ${
                        dragModeEnabled && !isEditingLocked
                          ? 'border border-amber-400/40 bg-amber-400/20 text-amber-300'
                          : 'border border-slate-700 bg-slate-800 text-slate-300'
                      }`}
                    >
                      <Hand className="h-3 w-3" aria-hidden="true" />
                      <span>{dragModeEnabled ? tr('Kuburuta: WAZI', 'Drag: ON') : tr('Kuburuta: ZIMA', 'Drag: OFF')}</span>
                    </button>
                  </div>
                </div>
              )}

              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                className={`mx-auto block h-auto max-h-[72vh] w-full max-w-full object-contain shadow-2xl sm:max-w-[460px] lg:max-h-[76vh] lg:max-w-full ${
                  posterCardFrame === 'full_bleed' ? 'rounded-none' : 'rounded-lg'
                } ${
                  hasDraggables && dragModeEnabled && !isEditingLocked
                    ? isDraggingCanvas
                      ? 'cursor-grabbing touch-none'
                      : 'cursor-grab touch-none'
                    : 'touch-pan-y'
                }`}
              />

              {/* Live Video Playback & Scrub Bar when Video Mode is active */}
              {mediaMode === 'video' && videoObjectUrl && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white">
                  <button
                    type="button"
                    onClick={handleToggleVideoPlay}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-amber-400 text-[#082147] hover:bg-amber-300"
                    aria-label={videoPlaying ? tr('Simamisha video', 'Pause video') : tr('Cheza video', 'Play video')}
                  >
                    {videoPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleVideoMute}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                    aria-label={videoMuted ? tr('Washa sauti', 'Unmute') : tr('Zima sauti', 'Mute')}
                  >
                    {videoMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, videoDuration || 1)}
                    step={0.1}
                    value={Math.min(videoCurrentTime, videoDuration || 1)}
                    onChange={(e) => handleSeekVideo(Number(e.target.value))}
                    className="min-w-[110px] flex-1 touch-pan-y accent-amber-400"
                    aria-label={tr('Sogeza muda wa video', 'Seek video')}
                  />

                  <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                    {formatVideoClock(videoCurrentTime)} / {formatVideoClock(videoDuration)}
                  </span>

                  <button
                    type="button"
                    onClick={() => void handleDownloadPoster()}
                    title={tr('Pakua picha ya fremu hii ya sasa', 'Download current frame as PNG')}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                  >
                    <Camera className="h-3 w-3 text-amber-300" aria-hidden="true" />
                    <span>{tr('Fremu PNG', 'Snap PNG')}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Video Recording Progress Banner */}
            {exportingVideo && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-4 w-4 animate-spin text-amber-700" aria-hidden="true" />
                    <span>
                      {tr(
                        `Inarekodi Video ya Poster na Sauti... ${videoExportProgress}%`,
                        `Rendering Branded Poster Video... ${videoExportProgress}%`
                      )}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelVideoExport}
                    className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-50"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>{tr('Sitisha', 'Cancel')}</span>
                  </button>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-amber-200">
                  <div
                    className="h-full bg-[#082147] transition-all duration-200"
                    style={{ width: `${Math.max(4, videoExportProgress)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* BLOCK 2: 6 Studio Navigation Tabs FIRST (Directly under poster on mobile, right 7 cols on desktop without overlap) */}
          <div className="min-w-0 space-y-3 lg:col-span-7 lg:col-start-6 lg:row-start-1 lg:row-span-2">
            {/* PRIMARY 6-TAB NAVIGATION BAR — Directly under the poster */}
            <div
              role="tablist"
              aria-label={tr('Zana za Studio', 'Studio tools')}
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1.5 sm:grid-cols-3"
            >
              {studioTabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-all ${
                      active
                        ? 'bg-white text-[#0E2640] shadow-sm ring-1 ring-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.icon}
                    <span className="whitespace-nowrap">{tr(tab.labelSw, tab.labelEn)}</span>
                  </button>
                );
              })}
            </div>

            {/* Hidden file inputs for Custom Letterhead Emblem & Handwritten Signature */}
            <input
              ref={emblemFileInputRef}
              type="file"
              accept="image/*"
              onChange={handleSelectCustomEmblem}
              className="hidden"
            />
            <input
              ref={signatureFileInputRef}
              type="file"
              accept="image/*"
              onChange={handleSelectCustomSignature}
              className="hidden"
            />

            {/* PRIMARY 5-TEMPLATE INDEPENDENT SWITCHER (Accordion - Closed by default) */}
            <StudioAccordion
              title={tr('Chagua Muundo wa Poster au Barua (5)', 'Poster & Letter Templates (5)')}
              subtitle={(() => {
                const currentCard =
                  POSTER_TEMPLATE_CARDS.find((c) => c.id === posterTemplate) || POSTER_TEMPLATE_CARDS[0];
                return tr(`Sasa: ${currentCard.nameSw}`, `Active: ${currentCard.nameEn}`);
              })()}
              icon={<LayoutGrid className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
              tone="slate"
              defaultOpen={false}
              headerRight={
                posterTemplate === 'poster_2' ? (
                  <button
                    type="button"
                    onClick={() => applyPoster2SignatureLook(true)}
                    className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-100"
                  >
                    {tr('Navy & Gold', 'Reset')}
                  </button>
                ) : (
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {tr('Zinajitegemea', 'Isolated')}
                  </span>
                )
              }
            >
              <div className="space-y-2.5">
                <p className="text-[11px] leading-snug text-slate-600">
                  {tr(
                    'Kila muundo unahifadhi maandishi, picha, rangi na mipangilio yake binafsi — ukihama utaikuta kama ulivyoiacha.',
                    'Each template saves its own independent text, photos, colors & settings — switching back preserves everything.'
                  )}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {POSTER_TEMPLATE_CARDS.map((card) => {
                    const active = posterTemplate === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => handleSelectPosterTemplate(card.id)}
                        className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                          active
                            ? 'border-[#082147] bg-white text-[#082147] ring-2 ring-[#082147]/25 shadow-2xs'
                            : 'border-slate-200 bg-white/75 text-slate-700 hover:bg-white'
                        }`}
                      >
                        {/* Bespoke miniature visual swatch */}
                        {card.id === 'poster_1' && (
                          <span className="flex h-10 w-10 shrink-0 flex-col overflow-hidden rounded-lg border border-slate-200">
                            <span className="h-2.5 bg-[#BB1919]" />
                            <span className="flex-1 bg-slate-800" />
                            <span className="h-2 bg-[#090D16]" />
                          </span>
                        )}
                        {card.id === 'poster_2' && (
                          <span className="flex h-10 w-10 shrink-0 flex-col overflow-hidden rounded-lg border border-slate-200">
                            <span className="h-2.5 border-b-2 border-[#F5A623] bg-[#082147]" />
                            <span className="flex-1 bg-white px-1 py-0.5">
                              <span className="block h-full w-1 bg-[#F5A623]" />
                            </span>
                            <span className="h-2 bg-[#082147]" />
                          </span>
                        )}
                        {card.id === 'bbc_card' && (
                          <span className="flex h-10 w-10 shrink-0 flex-col overflow-hidden rounded-lg border border-slate-800 bg-black">
                            <span className="h-6 bg-gradient-to-br from-slate-400 to-slate-700" />
                            <span className="h-0.5 w-full bg-[#CC0000]" />
                            <span className="flex flex-1 flex-col items-center justify-center gap-0.5 px-0.5">
                              <span className="h-0.5 w-7 bg-white" />
                              <span className="h-0.5 w-5 bg-white/80" />
                            </span>
                          </span>
                        )}
                        {card.id === 'quote_editorial' && (
                          <span className="relative flex h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-stone-300 bg-[#DFD5C8] p-1">
                            <span className="h-full w-4 rounded-br-lg bg-[#64748B]/45" />
                            <span className="ml-1 flex flex-1 flex-col justify-between">
                              <span className="h-1 w-full bg-[#0A254E]" />
                              <span className="h-2 w-2 rounded-xs bg-[#0A254E]" />
                              <span className="h-1 w-full bg-slate-600/60" />
                            </span>
                          </span>
                        )}
                        {card.id === 'letter_family' && (
                          <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-between overflow-hidden rounded-lg border border-slate-300 bg-white pt-1">
                            <span className="h-2.5 w-2.5 rounded-full bg-slate-200 ring-1 ring-[#0A3678]" />
                            <span className="h-0.5 w-7 bg-[#0A3678]" />
                            <span className="h-2.5 w-7 rounded-2xs bg-slate-100" />
                            <span className="h-1.5 w-full bg-[#0A3678]" />
                          </span>
                        )}
                        {card.id === 'letter_official' && (
                          <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-between overflow-hidden rounded-lg border border-slate-300 bg-white pt-1">
                            <span className="h-1 w-7 bg-slate-800" />
                            <span className="h-2 w-2 rounded-full bg-amber-400 ring-1 ring-emerald-700" />
                            <span className="flex h-0.5 w-8 overflow-hidden">
                              <span className="flex-1 bg-[#16A34A]" />
                              <span className="flex-1 bg-[#111827]" />
                              <span className="flex-1 bg-[#FACC15]" />
                              <span className="flex-1 bg-[#2563EB]" />
                            </span>
                            <span className="h-3 w-7 bg-slate-100" />
                            <span className="h-0.5 w-8 bg-[#16A34A]" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-extrabold">
                              {tr(card.nameSw, card.nameEn)}
                            </span>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                active ? 'bg-[#082147] text-amber-300' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {card.badgeSw}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[10px] text-slate-500">
                            {tr(card.descSw, card.descEn)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </StudioAccordion>

            {/* LIKED KIJWENI POSTS PICKER — Imports ONLY Title & Photo, preserves all Poster settings */}
            <StudioAccordion
              title={tr('Kutoka Kijiweni (Habari Ulizopenda)', 'From Kijiweni (Liked Posts)')}
              subtitle={
                likedKijiweniPosts.length > 0
                  ? tr(
                      `Machapisho ${likedKijiweniPosts.length} · Bonyeza kuweka kichwa & picha tu`,
                      `${likedKijiweniPosts.length} liked posts · Tap to apply title & photo only`
                    )
                  : tr(
                      'Penda (Like) habari yoyote Kijiweni au chagua "Andaa Poster" itaonekana hapa',
                      'Like any post in Kijiweni or tap "Create Poster" to see it here'
                    )
              }
              icon={<Newspaper className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />}
              tone="slate"
              defaultOpen={false}
              headerRight={
                likedKijiweniPosts.length > 0 ? (
                  <span className="rounded-md bg-[#1D4E89] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                    {likedKijiweniPosts.length}
                  </span>
                ) : undefined
              }
            >
              {likedKijiweniPosts.length === 0 ? (
                <p className="text-xs leading-relaxed text-slate-600">
                  {tr(
                    'Ukibonyeza Penda (Like) kwenye habari yoyote ya Kijiweni, picha na kichwa chake vitakuja hapa moja kwa moja. Ukitumia, mipangilio yako ya sasa ya Poster (rangi, mwandiko, muundo) haitabadilika.',
                    'Whenever you Like a Kijiweni post, its title and photo appear here automatically. Applying it preserves all your current Studio settings.'
                  )}
                </p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {likedKijiweniPosts.map((item) => {
                    const busy = importingKijiweniId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2 shadow-2xs"
                      >
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.title || item.sourceName}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover bg-slate-100"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                            <Newspaper className="h-5 w-5" aria-hidden="true" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-xs font-bold text-slate-900">
                            {item.title || tr('(Chapisho la Picha)', '(Photo Post)')}
                          </p>
                          <p className="mt-0.5 truncate text-[10px] font-semibold text-slate-500">
                            {item.sourceName}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void applyKijiweniPostToPoster(item)}
                            className="inline-flex min-h-[38px] items-center gap-1 whitespace-nowrap rounded-lg bg-[#0E2640] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#1D4E89] disabled:opacity-60"
                          >
                            {busy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                            )}
                            <span>{tr('Tumia', 'Use')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              removeLikedKijiweniPostForStudio(userUid, item.id);
                              setLikedKijiweniPosts(listLikedKijiweniPostsForStudio(userUid));
                            }}
                            title={tr('Ondoa kwenye orodha', 'Remove from list')}
                            aria-label={tr('Ondoa kwenye orodha', 'Remove from list')}
                            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </StudioAccordion>

            {/* CONTEXT-AWARE CONTENT EDITOR ACCORDION (Letters vs Editorial Quote vs News Posters) */}
            {isDocumentLetterTemplate(posterTemplate) ? (
              <StudioAccordion
                title={tr('Maudhui ya Barua, Sahihi & QR', 'Letter Content, Signature & QR')}
                subtitle={
                  docConfig.subject.trim()
                    ? docConfig.subject.trim().slice(0, 48)
                    : tr('Gusa kuhariri kichwa, aya na sahihi ya barua', 'Tap to edit letterhead, body & signature')
                }
                icon={<FileText className="h-4 w-4 text-[#0A3678]" aria-hidden="true" />}
                tone="white"
                defaultOpen={false}
              >
                <div className="space-y-3">
                  {/* Letterhead Lines */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        {posterTemplate === 'letter_official'
                          ? tr('Jina la Taasisi / Jamhuri (Mstari 1)', 'Header Line 1 (Institution / State)')
                          : tr('Jina la Taasisi / Familia', 'Organization / Family Title')}
                      </label>
                      <input
                        type="text"
                        maxLength={90}
                        value={docConfig.headerLine1}
                        onChange={(e) => setDocConfig((p) => ({ ...p, headerLine1: e.target.value }))}
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-900 focus:border-[#0A3678] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        {posterTemplate === 'letter_official'
                          ? tr('Kurugenzi / Idara (Mstari 2)', 'Header Line 2 (Directorate / Dept)')
                          : tr('Anwani / S.L.P', 'Address / Subtitle')}
                      </label>
                      <input
                        type="text"
                        maxLength={90}
                        value={docConfig.headerLine2}
                        onChange={(e) => setDocConfig((p) => ({ ...p, headerLine2: e.target.value }))}
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-800 focus:border-[#0A3678] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Meta Left / Right */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        {posterTemplate === 'letter_official'
                          ? tr('Mji & Tarehe (Kushoto)', 'City & Date (Left)')
                          : tr('Kumb. Na. / Rejea (Kushoto)', 'Ref No. (Left)')}
                      </label>
                      <input
                        type="text"
                        maxLength={70}
                        value={docConfig.metaLeft}
                        onChange={(e) => setDocConfig((p) => ({ ...p, metaLeft: e.target.value }))}
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-900 focus:border-[#0A3678] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        {posterTemplate === 'letter_official'
                          ? tr('Barua Pepe / Anwani (Kulia)', 'Contact Email (Right)')
                          : tr('Tarehe ya Barua (Kulia)', 'Letter Date (Right)')}
                      </label>
                      <input
                        type="text"
                        maxLength={70}
                        value={docConfig.metaRight}
                        onChange={(e) => setDocConfig((p) => ({ ...p, metaRight: e.target.value }))}
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-900 focus:border-[#0A3678] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Subject (YAH / Statement Title) + Formatting Controls */}
                  <div className="border-t border-slate-100 pt-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-800 uppercase">
                        {tr('Kichwa cha Barua (YAH / Taarifa)', 'Letter Subject / Heading')}
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          <input
                            type="checkbox"
                            checked={docConfig.subjectUnderline}
                            onChange={(e) =>
                              setDocConfig((p) => ({ ...p, subjectUnderline: e.target.checked }))
                            }
                            className="h-3 w-3 accent-[#0A3678]"
                          />
                          <span>{tr('Pigia Mstari', 'Underline')}</span>
                        </label>
                        <button
                          type="button"
                          onClick={handleToggleQuickFakeStamp}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${
                            factStamp.enabled
                              ? 'border-red-700 bg-red-600 text-white'
                              : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                          }`}
                        >
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          <span>{factStamp.enabled ? `${factStamp.text || 'FAKE'} ✓` : 'FAKE'}</span>
                        </button>
                      </div>
                    </div>
                    <textarea
                      maxLength={180}
                      value={docConfig.subject}
                      onChange={(e) => setDocConfig((p) => ({ ...p, subject: e.target.value }))}
                      placeholder={tr('Mfano: YAH: TAARIFA KWA UMMA...', 'Subject heading...')}
                      className="mt-1.5 h-[56px] w-full resize-none overflow-y-auto rounded-lg border border-slate-300 bg-slate-50/50 p-2 text-xs font-extrabold text-slate-900 focus:border-[#0A3678] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {/* Body Text + Font & Alignment Controls */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-800 uppercase">
                        {tr('Aya za Barua (Body Paragraphs)', 'Letter Body Paragraphs')}
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
                          {(
                            [
                              { id: 'left', icon: <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" /> },
                              { id: 'center', icon: <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" /> },
                              { id: 'right', icon: <AlignRight className="h-3.5 w-3.5" aria-hidden="true" /> },
                              { id: 'justify', icon: <AlignJustify className="h-3.5 w-3.5" aria-hidden="true" /> },
                            ] as { id: HeadlineAlign; icon: React.ReactNode }[]
                          ).map((al) => (
                            <button
                              key={al.id}
                              type="button"
                              onClick={() => setHeadlineAlign(al.id)}
                              className={`rounded p-1 ${
                                headlineAlign === al.id
                                  ? 'bg-[#0E2640] text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {al.icon}
                            </button>
                          ))}
                        </div>
                        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                          {(
                            [
                              { id: 'small', label: 'S' },
                              { id: 'normal', label: 'M' },
                              { id: 'large', label: 'L' },
                              { id: 'xlarge', label: 'XL' },
                            ] as { id: HeadlineSize; label: string }[]
                          ).map((sz) => (
                            <button
                              key={sz.id}
                              type="button"
                              onClick={() => setHeadlineSize(sz.id)}
                              className={`rounded px-1.5 py-0.5 ${
                                headlineSize === sz.id ? 'bg-[#0E2640] text-white' : 'text-slate-600'
                              }`}
                            >
                              {sz.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <textarea
                      maxLength={2200}
                      value={docConfig.bodyText}
                      onChange={(e) => setDocConfig((p) => ({ ...p, bodyText: e.target.value }))}
                      placeholder={tr(
                        'Andika aya za barua hapa. Acha mstari wazi katikati kuanzisha aya mpya...',
                        'Write letter paragraphs here. Leave a blank line between paragraphs...'
                      )}
                      className="mt-1.5 h-[165px] w-full resize-y overflow-y-auto rounded-lg border border-slate-300 bg-slate-50/50 p-2.5 text-xs leading-relaxed text-slate-900 focus:border-[#0A3678] focus:bg-white focus:outline-none"
                    />
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-500">
                        {tr('Acha mstari mtupu kutenganisha aya.', 'Blank line creates new paragraph.')}
                      </span>
                      <select
                        value={fontStyle}
                        onChange={(e) => setFontStyle(e.target.value as FontStyleId)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-[#082147]"
                      >
                        {FONT_STYLE_OPTIONS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {tr(f.labelSw, f.labelEn)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Closing Phrase & Signature */}
                  <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-800 uppercase">
                      <PenTool className="h-3.5 w-3.5 text-[#0A3678]" aria-hidden="true" />
                      <span>{tr('Hitimisho, Sahihi & Mtia Saini', 'Closing, Signature & Signatory')}</span>
                    </div>

                    {posterTemplate === 'letter_family' && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Maneno ya Kufunga Barua (Closing Phrase)', 'Closing Phrase')}
                        </label>
                        <input
                          type="text"
                          maxLength={70}
                          value={docConfig.closingPhrase}
                          onChange={(e) => setDocConfig((p) => ({ ...p, closingPhrase: e.target.value }))}
                          className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Maandishi ya Sahihi (Cursive Ink)', 'Cursive Signature Text')}
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          value={docConfig.signatureText}
                          onChange={(e) => setDocConfig((p) => ({ ...p, signatureText: e.target.value }))}
                          className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs italic font-semibold text-[#1D4ED8]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Pakia Picha ya Sahihi (PNG/JPG)', 'Upload Signature Image')}
                        </label>
                        <div className="mt-1 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => signatureFileInputRef.current?.click()}
                            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-[#082147] hover:bg-slate-100"
                          >
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {signatureObjectUrl
                                ? tr('Badili Sahihi', 'Replace Img')
                                : tr('Pakia Sahihi', 'Upload PNG')}
                            </span>
                          </button>
                          {signatureObjectUrl && (
                            <button
                              type="button"
                              onClick={handleClearCustomSignature}
                              title={tr('Ondoa picha ya sahihi', 'Remove signature image')}
                              className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-red-200 bg-red-50 px-2 text-red-700 hover:bg-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-600">
                        {tr('Rangi ya Wino wa Sahihi:', 'Signature Ink Color:')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {['#1D4ED8', '#0A3678', '#111827', '#8B0000', '#065F46'].map((ink) => (
                          <button
                            key={ink}
                            type="button"
                            onClick={() => setDocConfig((p) => ({ ...p, signatureColor: ink }))}
                            className={`h-5 w-5 rounded-full border ${
                              docConfig.signatureColor.toUpperCase() === ink
                                ? 'ring-2 ring-[#082147] ring-offset-1'
                                : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: ink }}
                            aria-label={ink}
                          />
                        ))}
                        <input
                          type="color"
                          value={docConfig.signatureColor}
                          onChange={(e) => setDocConfig((p) => ({ ...p, signatureColor: e.target.value }))}
                          className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Jina la Mtia Saini', 'Signatory Name')}
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={docConfig.signerName}
                          onChange={(e) => setDocConfig((p) => ({ ...p, signerName: e.target.value }))}
                          className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Cheo cha Mtia Saini', 'Signatory Title')}
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={docConfig.signerTitle}
                          onChange={(e) => setDocConfig((p) => ({ ...p, signerTitle: e.target.value }))}
                          className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800"
                        />
                      </div>
                    </div>
                  </div>

                  {/* QR Code Verification */}
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-800 uppercase">
                        <QrCode className="h-3.5 w-3.5 text-[#0A3678]" aria-hidden="true" />
                        <span>{tr('Msimbo wa QR (Uthibitisho)', 'Verification QR Code')}</span>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700">
                        <input
                          type="checkbox"
                          checked={docConfig.showQr}
                          onChange={(e) => setDocConfig((p) => ({ ...p, showQr: e.target.checked }))}
                          className="h-4 w-4 rounded accent-[#0A3678]"
                        />
                        <span>{tr('Onyesha QR', 'Show QR')}</span>
                      </label>
                    </div>
                    {docConfig.showQr && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-semibold text-slate-600">
                            {tr('Linki au Namba ya QR', 'QR URL / Verification Payload')}
                          </label>
                          <input
                            type="text"
                            maxLength={180}
                            value={docConfig.qrValue}
                            onChange={(e) => setDocConfig((p) => ({ ...p, qrValue: e.target.value }))}
                            placeholder="https://maloshaforums.web.app"
                            className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-[11px] text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600">
                            {tr('Lebo Chini ya QR', 'QR Label')}
                          </label>
                          <input
                            type="text"
                            maxLength={28}
                            value={docConfig.qrLabel}
                            onChange={(e) => setDocConfig((p) => ({ ...p, qrLabel: e.target.value }))}
                            placeholder="SCAN TO VERIFY"
                            className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold uppercase text-slate-900"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </StudioAccordion>
            ) : posterTemplate === 'quote_editorial' ? (
              <StudioAccordion
                title={tr('Nukuu ya Kisasa, Msemaji & Umbo', 'Editorial Quote, Speaker & Frame')}
                subtitle={
                  headline.trim()
                    ? headline.trim().slice(0, 48)
                    : tr('Gusa kuhariri nukuu, msemaji na fremu ya picha', 'Tap to edit quote & speaker')
                }
                icon={<MessageSquareQuote className="h-4 w-4 text-[#0A254E]" aria-hidden="true" />}
                tone="white"
                defaultOpen={false}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                      {tr('Nukuu Kuu (Quote)', 'Main Quote Text')}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
                        {(
                          [
                            { id: 'left', icon: <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" /> },
                            { id: 'center', icon: <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" /> },
                            { id: 'right', icon: <AlignRight className="h-3.5 w-3.5" aria-hidden="true" /> },
                            { id: 'justify', icon: <AlignJustify className="h-3.5 w-3.5" aria-hidden="true" /> },
                          ] as { id: HeadlineAlign; icon: React.ReactNode }[]
                        ).map((al) => (
                          <button
                            key={al.id}
                            type="button"
                            onClick={() => setHeadlineAlign(al.id)}
                            className={`rounded p-1 ${
                              headlineAlign === al.id
                                ? 'bg-[#0E2640] text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {al.icon}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleQuickFakeStamp}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${
                          factStamp.enabled
                            ? 'border-red-700 bg-red-600 text-white'
                            : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                        }`}
                      >
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        <span>{factStamp.enabled ? `${factStamp.text || 'FAKE'} ✓` : 'FAKE'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeadlineItalic((v) => !v)}
                        className={`rounded-md border p-1 ${
                          headlineItalic
                            ? 'border-[#082147] bg-[#082147] text-amber-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        <Italic className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                        {(
                          [
                            { id: 'small', label: 'S' },
                            { id: 'normal', label: 'M' },
                            { id: 'large', label: 'L' },
                            { id: 'xlarge', label: 'XL' },
                          ] as { id: HeadlineSize; label: string }[]
                        ).map((sz) => (
                          <button
                            key={sz.id}
                            type="button"
                            onClick={() => setHeadlineSize(sz.id)}
                            className={`rounded px-1.5 py-0.5 ${
                              headlineSize === sz.id ? 'bg-[#0E2640] text-white' : 'text-slate-600'
                            }`}
                          >
                            {sz.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <textarea
                    maxLength={280}
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder={tr('Andika nukuu hapa...', 'Enter editorial quote here...')}
                    className="h-[92px] w-full resize-none overflow-y-auto rounded-lg border border-slate-300 bg-slate-50/50 p-2.5 text-sm font-medium text-slate-900 focus:border-[#0A254E] focus:bg-white focus:outline-none"
                  />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        {tr('Jina la Msemaji (Chini Kulia)', 'Speaker Name')}
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={bylineText}
                        onChange={(e) => setBylineText(e.target.value)}
                        placeholder={tr('Mfano: Dkt. Amani K. Juma', 'Speaker Name')}
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        {tr('Cheo / Wasifu wa Msemaji', 'Speaker Title / Role')}
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={subheadline}
                        onChange={(e) => setSubheadline(e.target.value)}
                        placeholder={tr('Mfano: Mhadhiri & Mchambuzi', 'Speaker Role')}
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-800"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        {tr('Chapa ya Juu (Masthead)', 'Top Left Masthead')}
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={docConfig.headerLine1}
                        onChange={(e) => setDocConfig((p) => ({ ...p, headerLine1: e.target.value }))}
                        placeholder="MALOSHA PRESS"
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-extrabold uppercase text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        {tr('Mwandiko wa Nukuu', 'Quote Font')}
                      </label>
                      <select
                        value={fontStyle}
                        onChange={(e) => setFontStyle(e.target.value as FontStyleId)}
                        className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-[#082147]"
                      >
                        {FONT_STYLE_OPTIONS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {tr(f.labelSw, f.labelEn)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700">
                        {tr('Umbo la Picha ya Msemaji:', 'Portrait Frame Shape:')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('media')}
                        className="text-[11px] font-bold text-[#0A254E] underline hover:text-[#1D4E89]"
                      >
                        {tr('Pakia / Sogeza Picha →', 'Upload / Adjust Photo →')}
                      </button>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {(
                        [
                          { id: 'arch_br', labelSw: 'Tao la Kisomi', labelEn: 'Arch Curve' },
                          { id: 'rounded_all', labelSw: 'Kona Laini', labelEn: 'Soft Frame' },
                          { id: 'circle', labelSw: 'Duara', labelEn: 'Portrait Oval' },
                          { id: 'square', labelSw: 'Mraba Mkali', labelEn: 'Sharp Rect' },
                        ] as { id: QuoteFrameShape; labelSw: string; labelEn: string }[]
                      ).map((sh) => (
                        <button
                          key={sh.id}
                          type="button"
                          onClick={() => setDocConfig((p) => ({ ...p, quoteShape: sh.id }))}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                            docConfig.quoteShape === sh.id
                              ? 'border-[#0A254E] bg-[#0A254E] text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {tr(sh.labelSw, sh.labelEn)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </StudioAccordion>
            ) : (
              /* HEADLINE EDITOR FOR POSTER 1 & POSTER 2 */
              <StudioAccordion
                title={tr('Kichwa Kikuu (Headline) & Mwandiko', 'Headline & Typography')}
                subtitle={headline.trim() ? headline.trim().slice(0, 48) : tr('Gusa kufungua na kuhariri headline', 'Tap to edit headline')}
                icon={<Type className="h-4 w-4 text-[#BB1919]" aria-hidden="true" />}
                tone="white"
                defaultOpen={false}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="poster-headline"
                      className="text-xs font-bold tracking-wide text-slate-800 uppercase"
                    >
                      {tr('Sehemu ya Headline', 'Headline Box')}
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5">
                    {/* 4 Alignments: Left / Center / Right / Justify */}
                    <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => setHeadlineAlign('left')}
                        title={tr('Pangilia Kushoto', 'Align Left')}
                        className={`rounded p-1 ${
                          headlineAlign === 'left' ? 'bg-[#0E2640] text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeadlineAlign('center')}
                        title={tr('Pangilia Katikati', 'Align Center')}
                        className={`rounded p-1 ${
                          headlineAlign === 'center' ? 'bg-[#0E2640] text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeadlineAlign('right')}
                        title={tr('Pangilia Kulia', 'Align Right')}
                        className={`rounded p-1 ${
                          headlineAlign === 'right' ? 'bg-[#0E2640] text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <AlignRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeadlineAlign('justify')}
                        title={tr('Sawazisha Pande Zote (Justify)', 'Justify Headline')}
                        className={`rounded p-1 ${
                          headlineAlign === 'justify' ? 'bg-[#0E2640] text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <AlignJustify className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Quick FAKE / Fact-Check Stamp Shortcut */}
                    <button
                      type="button"
                      onClick={handleToggleQuickFakeStamp}
                      title={tr('Washa au zima muhuri wa FAKE', 'Toggle FAKE Refutation Stamp')}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-extrabold transition-colors ${
                        factStamp.enabled
                          ? 'border-red-700 bg-red-600 text-white shadow-2xs'
                          : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                      }`}
                    >
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      <span>{factStamp.enabled ? `${factStamp.text || 'FAKE'} ✓` : 'FAKE'}</span>
                    </button>

                    {/* Uppercase Toggle */}
                    <button
                      type="button"
                      onClick={() => setHeadlineUppercase((v) => !v)}
                      title={tr('Herufi Kubwa Zote', 'ALL CAPS Headline')}
                      className={`rounded-md border px-2 py-1 text-[10px] font-extrabold ${
                        headlineUppercase
                          ? 'border-[#082147] bg-[#082147] text-amber-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      AA
                    </button>

                    {/* Italic Toggle */}
                    <button
                      type="button"
                      onClick={() => setHeadlineItalic((v) => !v)}
                      title={tr('Mwandiko wa Mlazo (Italic)', 'Italic Headline')}
                      className={`rounded-md border p-1 ${
                        headlineItalic
                          ? 'border-[#082147] bg-[#082147] text-amber-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      <Italic className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    {/* Solid vs Transparent Headline Mode Selector */}
                    <div
                      role="group"
                      aria-label={tr('Muonekano wa Headline', 'Headline Background Mode')}
                      className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-[11px] font-bold"
                    >
                      <button
                        type="button"
                        onClick={() => setHeadlineBgMode('solid')}
                        className={`rounded-md px-2 py-0.5 transition-colors ${
                          headlineBgMode === 'solid'
                            ? 'bg-[#0E2640] text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tr('Solid', 'Solid')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeadlineBgMode('transparent')}
                        className={`rounded-md px-2 py-0.5 transition-colors ${
                          headlineBgMode === 'transparent'
                            ? 'bg-[#1D4E89] text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tr('Transparent', 'Transparent')}
                      </button>
                    </div>

                    {/* Headline Size */}
                    <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                      {(
                        [
                          { id: 'small', label: tr('Ndogo', 'S') },
                          { id: 'normal', label: tr('Wastani', 'M') },
                          { id: 'large', label: tr('Kubwa', 'L') },
                          { id: 'xlarge', label: tr('XL', 'XL') },
                        ] as { id: HeadlineSize; label: string }[]
                      ).map((sz) => (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => setHeadlineSize(sz.id)}
                          className={`rounded px-1.5 py-0.5 ${
                            headlineSize === sz.id ? 'bg-[#0E2640] text-white' : 'text-slate-600'
                          }`}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <textarea
                  id="poster-headline"
                  maxLength={400}
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder={tr('Andika kichwa kikuu hapa...', 'Enter main headline here...')}
                  className="mt-2 h-[84px] w-full resize-none overflow-y-auto rounded-lg border border-slate-300 bg-slate-50/50 p-2.5 text-sm font-bold text-slate-900 focus:border-[#BB1919] focus:bg-white focus:outline-none"
                />

                {/* Headline Word Arrangement Styles (8) + Spacing + Primary & Expanded Fonts (12) */}
                <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-2.5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                        {tr('Mpangilio wa Maneno Kwenye Headline (8):', 'Headline Word & Visual Styles (8):')}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setHeadlineFirstLineAccent((v) => !v)}
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                            headlineFirstLineAccent
                              ? 'border-[#082147] bg-[#082147] text-amber-300'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {tr('Mstari 1 Rangi', '1st Line Accent')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setHeadlineTextShadow((v) => !v)}
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                            headlineTextShadow
                              ? 'border-[#0E2640] bg-[#0E2640] text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {tr('Kivuli (Shadow)', 'Text Shadow')}
                        </button>
                      </div>
                    </div>

                    <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {HEADLINE_STYLE_OPTIONS.map((hs) => {
                        const active = headlineStyle === hs.id;
                        return (
                          <button
                            key={hs.id}
                            type="button"
                            onClick={() => setHeadlineStyle(hs.id)}
                            title={tr(hs.descSw, hs.descEn)}
                            className={`rounded-lg border px-2 py-1.5 text-left transition-all ${
                              active
                                ? 'border-[#082147] bg-[#082147] text-white shadow-2xs ring-1 ring-[#082147]'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <div className="truncate text-[10px] font-extrabold">
                              {tr(hs.labelSw, hs.labelEn)}
                            </div>
                            <div
                              className={`truncate text-[9px] ${
                                active ? 'text-amber-200/90' : 'text-slate-500'
                              }`}
                            >
                              {tr(hs.descSw, hs.descEn)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Line Spacing & Letter Tracking + Font Selector (12 Fonts, Primary Kept First) */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                      <span className="text-[10px] font-bold text-slate-600">
                        {tr('Mistari:', 'Lines:')}
                      </span>
                      {(
                        [
                          { id: 'tight', labelSw: 'Bana', labelEn: 'Tight' },
                          { id: 'normal', labelSw: 'Wastani', labelEn: 'Normal' },
                          { id: 'relaxed', labelSw: 'Pana', labelEn: 'Loose' },
                        ] as { id: HeadlineLineSpacing; labelSw: string; labelEn: string }[]
                      ).map((ls) => (
                        <button
                          key={ls.id}
                          type="button"
                          onClick={() => setHeadlineLineSpacing(ls.id)}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            headlineLineSpacing === ls.id
                              ? 'bg-[#0E2640] text-white'
                              : 'bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {tr(ls.labelSw, ls.labelEn)}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                      <span className="text-[10px] font-bold text-slate-600">
                        {tr('Herufi:', 'Track:')}
                      </span>
                      {(
                        [
                          { id: 'tight', labelSw: 'Karibu', labelEn: 'Tight' },
                          { id: 'normal', labelSw: 'Kawaida', labelEn: 'Normal' },
                          { id: 'wide', labelSw: 'Pana', labelEn: 'Wide' },
                        ] as { id: HeadlineTracking; labelSw: string; labelEn: string }[]
                      ).map((trOpt) => (
                        <button
                          key={trOpt.id}
                          type="button"
                          onClick={() => setHeadlineLetterSpacing(trOpt.id)}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            headlineLetterSpacing === trOpt.id
                              ? 'bg-[#0E2640] text-white'
                              : 'bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {tr(trOpt.labelSw, trOpt.labelEn)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Font Picker */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="headline-font-select"
                        className="text-[10px] font-extrabold tracking-wide text-slate-600 uppercase"
                      >
                        {tr('Mwandiko wa Headline (12 · Asili = Primary):', 'Headline Font (12 · Default = Primary):')}
                      </label>
                      <select
                        id="headline-font-select"
                        value={fontStyle}
                        onChange={(e) => setFontStyle(e.target.value as FontStyleId)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#082147] focus:border-[#082147] focus:outline-none"
                      >
                        {FONT_STYLE_OPTIONS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {tr(f.labelSw, f.labelEn)}
                            {f.tagSw && f.id !== 'sans' ? ` · ${tr(f.tagSw, f.tagEn || f.tagSw)}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-1">
                      {FONT_STYLE_OPTIONS.map((f) => {
                        const active = fontStyle === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setFontStyle(f.id)}
                            style={{ fontFamily: f.fontFamily }}
                            className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all ${
                              active
                                ? 'border-[#082147] bg-[#082147] text-amber-300 shadow-2xs'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span>{f.id === 'sans' ? tr('Primary (Asili)', 'Primary') : tr(f.labelSw, f.labelEn)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bottom Headline Visibility & Top Headline Card Customizer */}
                  <div className="space-y-2.5 border-t border-slate-100 pt-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
                        {tr('Nafasi ya Headline (Chini vs Card ya Juu):', 'Headline Placement (Bottom vs Top Card):')}
                      </span>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => {
                            setHideBottomHeadline(false);
                            setTopHeadlineCard((prev) => ({ ...prev, enabled: false }));
                          }}
                          className={`rounded-md px-2 py-0.5 transition-colors whitespace-nowrap ${
                            !hideBottomHeadline && !topHeadlineCard.enabled
                              ? 'bg-[#0E2640] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tr('Headline Chini', 'Bottom Card')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHideBottomHeadline(true);
                            setTopHeadlineCard((prev) => ({ ...prev, enabled: true }));
                          }}
                          className={`rounded-md px-2 py-0.5 transition-colors whitespace-nowrap ${
                            hideBottomHeadline && topHeadlineCard.enabled
                              ? 'bg-[#082147] text-amber-300'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tr('Ficha Chini → Card Juu', 'Hide Bottom → Top Card')}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-slate-700">
                        <input
                          type="checkbox"
                          checked={hideBottomHeadline}
                          onChange={(e) => setHideBottomHeadline(e.target.checked)}
                          className="h-3.5 w-3.5 rounded accent-[#082147]"
                        />
                        <span>{tr('Poteza Headline ya Chini (Eneo la Video)', 'Hide Bottom Headline')}</span>
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-slate-700">
                        <input
                          type="checkbox"
                          checked={topHeadlineCard.enabled}
                          onChange={(e) =>
                            setTopHeadlineCard((prev) => ({ ...prev, enabled: e.target.checked }))
                          }
                          className="h-3.5 w-3.5 rounded accent-[#BB1919]"
                        />
                        <span>{tr('Onyesha Card ya Headline Juu', 'Show Top Headline Card')}</span>
                      </label>
                    </div>

                    {topHeadlineCard.enabled && (
                      <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                        <div>
                          <span className="text-[10px] font-bold text-slate-600 uppercase">
                            {tr('Muonekano wa Card ya Juu (6):', 'Top Card Style (6):')}
                          </span>
                          <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                            {TOP_HEADLINE_CARD_STYLES.map((st) => {
                              const active = topHeadlineCard.style === st.id;
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() =>
                                    setTopHeadlineCard((prev) => ({ ...prev, style: st.id }))
                                  }
                                  className={`rounded-md border px-2 py-1 text-[10px] font-bold transition-colors ${
                                    active
                                      ? 'border-[#082147] bg-[#082147] text-amber-300'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  {tr(st.labelSw, st.labelEn)}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <span className="text-[10px] font-bold text-slate-600 uppercase">
                            {tr('Rangi za Haraka za Card:', 'Quick Card Color Themes:')}
                          </span>
                          <div className="mt-1.5 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                            {TOP_HEADLINE_CARD_THEMES.map((thm) => {
                              const active =
                                topHeadlineCard.bgColor.toUpperCase() === thm.bgColor.toUpperCase() &&
                                topHeadlineCard.accentColor.toUpperCase() === thm.accentColor.toUpperCase();
                              return (
                                <button
                                  key={thm.id}
                                  type="button"
                                  onClick={() =>
                                    setTopHeadlineCard((prev) => ({
                                      ...prev,
                                      bgColor: thm.bgColor,
                                      textColor: thm.textColor,
                                      accentColor: thm.accentColor,
                                      borderColor: thm.borderColor,
                                    }))
                                  }
                                  className={`flex items-center gap-1.5 rounded-md border px-1.5 py-1 text-[10px] font-bold transition-all ${
                                    active
                                      ? 'border-[#082147] bg-white text-slate-900 ring-1 ring-[#082147]'
                                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                  }`}
                                >
                                  <span
                                    className="h-3 w-3 shrink-0 rounded-full border border-black/15"
                                    style={{
                                      background: `linear-gradient(135deg, ${thm.bgColor} 55%, ${thm.accentColor} 45%)`,
                                    }}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{thm.labelSw}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <label className="flex cursor-pointer items-center justify-between gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700">
                            <span>{tr('Mandhari', 'Bg')}</span>
                            <input
                              type="color"
                              value={topHeadlineCard.bgColor}
                              onChange={(e) =>
                                setTopHeadlineCard((prev) => ({ ...prev, bgColor: e.target.value }))
                              }
                              className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                            />
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700">
                            <span>{tr('Maandishi', 'Text')}</span>
                            <input
                              type="color"
                              value={topHeadlineCard.textColor}
                              onChange={(e) =>
                                setTopHeadlineCard((prev) => ({ ...prev, textColor: e.target.value }))
                              }
                              className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                            />
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700">
                            <span>{tr('Alama', 'Accent')}</span>
                            <input
                              type="color"
                              value={topHeadlineCard.accentColor}
                              onChange={(e) =>
                                setTopHeadlineCard((prev) => ({ ...prev, accentColor: e.target.value }))
                              }
                              className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                            />
                          </label>
                          <label className="flex cursor-pointer items-center justify-between gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700">
                            <span>{tr('Ukingo', 'Border')}</span>
                            <input
                              type="color"
                              value={topHeadlineCard.borderColor}
                              onChange={(e) =>
                                setTopHeadlineCard((prev) => ({ ...prev, borderColor: e.target.value }))
                              }
                              className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                            />
                          </label>
                        </div>

                        <SafeRangeSlider
                          label={tr('Uwazi wa Card ya Juu (Opacity)', 'Top Card Opacity')}
                          valueText={`${topHeadlineCard.opacityPct}%`}
                          value={topHeadlineCard.opacityPct}
                          min={45}
                          max={100}
                          step={2}
                          locked={isEditingLocked}
                          onRequestUnlock={unlockForEditing}
                          accentClass="accent-[#082147]"
                          onChange={(v) =>
                            setTopHeadlineCard((prev) => ({
                              ...prev,
                              opacityPct: v,
                            }))
                          }
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
              </StudioAccordion>
            )}

            {/* TAB 1: DESIGN, LAYOUT, SIZE, TYPOGRAPHY, BORDER & CUSTOM COLORS */}
            {activeTab === 'design' && (
              <div className="space-y-3">
                {/* Aspect Ratio & PNG Quality */}
                <StudioAccordion
                  title={tr('Ukubwa wa Mitandao ya Kijamii', 'Social Media Aspect Ratio')}
                  subtitle={`${aspect} · ${exportScale}x PNG`}
                  icon={<LayoutGrid className="h-4 w-4 text-[#BB1919]" aria-hidden="true" />}
                  defaultOpen={false}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-600">
                        {tr('Ubora wa Picha (Export):', 'Export Quality:')}
                      </span>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => setExportScale(1)}
                          className={`rounded-md px-2 py-0.5 ${
                            exportScale === 1 ? 'bg-[#0E2640] text-white' : 'text-slate-600'
                          }`}
                        >
                          1x PNG
                        </button>
                        <button
                          type="button"
                          onClick={() => setExportScale(2)}
                          className={`rounded-md px-2 py-0.5 ${
                            exportScale === 2 ? 'bg-[#082147] text-amber-300' : 'text-slate-600'
                          }`}
                        >
                          2x Ultra HD
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {ASPECT_OPTIONS.map((opt) => {
                        const active = aspect === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setAspect(opt.id)}
                            className={`rounded-lg border px-2.5 py-2 text-left transition-all ${
                              active
                                ? 'border-[#BB1919] bg-red-50/70 text-[#8B0000] ring-1 ring-[#BB1919]'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <div className="text-xs font-bold">{tr(opt.labelSw, opt.labelEn)}</div>
                            <div className="text-[10px] text-slate-500">
                              {opt.width}×{opt.height} · {opt.hintSw}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </StudioAccordion>

                {/* Broadcast Poster Presentation Frame */}
                <StudioAccordion
                  title={tr('Muonekano wa Poster (TBC / Star TV / BBC)', 'Broadcast Poster Format')}
                  subtitle={tr('Inaonekana hivi ukipakua & ukipost', 'Used on download & forum posts')}
                  icon={<Camera className="h-4 w-4 text-[#082147]" aria-hidden="true" />}
                  defaultOpen={false}
                >
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {POSTER_CARD_FRAME_OPTIONS.map((opt) => {
                      const active = posterCardFrame === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setPosterCardFrame(opt.id);
                            setPosterFrameExplicit(true);
                          }}
                          className={`rounded-lg border px-2.5 py-2 text-left transition-all ${
                            active
                              ? 'border-[#082147] bg-[#082147]/5 text-[#082147] ring-1 ring-[#082147]'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <div className="text-xs font-bold">{tr(opt.labelSw, opt.labelEn)}</div>
                          <div className="mt-0.5 text-[10px] leading-tight text-slate-500">
                            {tr(opt.descSw, opt.descEn)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </StudioAccordion>

                {/* Context-aware Layout & Theme Controls */}
                {posterTemplate === 'quote_editorial' ? (
                  <StudioAccordion
                    title={tr('Mandhari ya Nukuu, Rangi & Watermark', 'Quote Themes, Colors & Watermark')}
                    subtitle={docConfig.paperBg}
                    icon={<Palette className="h-4 w-4 text-[#0A254E]" aria-hidden="true" />}
                    defaultOpen={false}
                  >
                    <div className="space-y-3.5">
                      <div>
                        <span className="text-[11px] font-bold text-slate-700">
                          {tr('Mandhari ya Kisomi (Themes):', 'Editorial Color Themes:')}
                        </span>
                        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {QUOTE_EDITORIAL_THEMES.map((thm) => {
                            const active =
                              docConfig.paperBg.toUpperCase() === thm.paperBg.toUpperCase() &&
                              docConfig.accentColor.toUpperCase() === thm.accentColor.toUpperCase();
                            return (
                              <button
                                key={thm.id}
                                type="button"
                                onClick={() =>
                                  setDocConfig((p) => ({
                                    ...p,
                                    paperBg: thm.paperBg,
                                    accentColor: thm.accentColor,
                                    inkColor: thm.inkColor,
                                    mutedColor: thm.mutedColor,
                                  }))
                                }
                                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-bold transition-all ${
                                  active
                                    ? 'border-[#0A254E] bg-slate-50 text-slate-900 ring-1 ring-[#0A254E]'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                <span
                                  className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                                  style={{
                                    background: `linear-gradient(135deg, ${thm.paperBg} 55%, ${thm.accentColor} 45%)`,
                                  }}
                                />
                                <span className="truncate">{thm.labelSw}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <label className="flex cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
                          <span>{tr('Karatasi', 'Paper')}</span>
                          <input
                            type="color"
                            value={docConfig.paperBg}
                            onChange={(e) => setDocConfig((p) => ({ ...p, paperBg: e.target.value }))}
                            className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                        <label className="flex cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
                          <span>{tr('Alama/Bar', 'Accent')}</span>
                          <input
                            type="color"
                            value={docConfig.accentColor}
                            onChange={(e) => setDocConfig((p) => ({ ...p, accentColor: e.target.value }))}
                            className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                        <label className="flex cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
                          <span>{tr('Maandishi', 'Ink')}</span>
                          <input
                            type="color"
                            value={docConfig.inkColor}
                            onChange={(e) => setDocConfig((p) => ({ ...p, inkColor: e.target.value }))}
                            className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                        <label className="flex cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
                          <span>{tr('Cheo/Maelezo', 'Muted')}</span>
                          <input
                            type="color"
                            value={docConfig.mutedColor}
                            onChange={(e) => setDocConfig((p) => ({ ...p, mutedColor: e.target.value }))}
                            className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                      </div>

                      {/* Watermark Controls for Editorial Quote */}
                      <div className="space-y-2.5 border-t border-slate-100 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700">
                            {tr('Watermark ya Usalama:', 'Background Watermark:')}
                          </span>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700">
                            <input
                              type="checkbox"
                              checked={showWatermarkMark}
                              onChange={(e) => setShowWatermarkMark(e.target.checked)}
                              className="h-4 w-4 rounded accent-[#0A254E]"
                            />
                            <span>{tr('Washa Watermark', 'Show Watermark')}</span>
                          </label>
                        </div>
                        {showWatermarkMark && (
                          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                            <div className="flex flex-wrap gap-1.5">
                              {(
                                [
                                  { id: 'diagonal_repeat', labelSw: 'Mlazo Ukutani', labelEn: 'Diagonal Text' },
                                  { id: 'corner_subtle', labelSw: 'Chini Laini', labelEn: 'Subtle Footer' },
                                  { id: 'center_emblem', labelSw: 'Nembo Kati', labelEn: 'Center Seal' },
                                  { id: 'none', labelSw: 'Hakuna', labelEn: 'None' },
                                ] as { id: WatermarkPatternMode; labelSw: string; labelEn: string }[]
                              ).map((wm) => (
                                <button
                                  key={wm.id}
                                  type="button"
                                  onClick={() => setDocConfig((p) => ({ ...p, watermarkMode: wm.id }))}
                                  className={`rounded-md border px-2 py-1 text-[10px] font-bold ${
                                    docConfig.watermarkMode === wm.id
                                      ? 'border-[#0A254E] bg-[#0A254E] text-white'
                                      : 'border-slate-200 bg-white text-slate-700'
                                  }`}
                                >
                                  {tr(wm.labelSw, wm.labelEn)}
                                </button>
                              ))}
                            </div>
                            <input
                              type="text"
                              maxLength={60}
                              value={docConfig.watermarkText}
                              onChange={(e) => setDocConfig((p) => ({ ...p, watermarkText: e.target.value }))}
                              placeholder={tr('Andika neno la watermark...', 'Watermark text...')}
                              className="min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900"
                            />
                            <SafeRangeSlider
                              label={tr('Mwonekano wa Watermark', 'Watermark Opacity')}
                              valueText={`${docConfig.watermarkOpacityPct}%`}
                              value={docConfig.watermarkOpacityPct}
                              min={3}
                              max={35}
                              step={1}
                              locked={isEditingLocked}
                              onRequestUnlock={unlockForEditing}
                              accentClass="accent-[#0A254E]"
                              onChange={(v) =>
                                setDocConfig((p) => ({ ...p, watermarkOpacityPct: v }))
                              }
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </StudioAccordion>
                ) : isDocumentLetterTemplate(posterTemplate) ? (
                  <StudioAccordion
                    title={tr('Mandhari ya Barua, Nembo & Watermark', 'Letterhead Themes, Emblem & Watermark')}
                    subtitle={docConfig.emblemStyle}
                    icon={<Stamp className="h-4 w-4 text-[#0A3678]" aria-hidden="true" />}
                    defaultOpen={false}
                  >
                    <div className="space-y-3.5">
                      {/* Ink & Paper Themes */}
                      <div>
                        <span className="text-[11px] font-bold text-slate-700">
                          {tr('Mandhari ya Karatasi & Wino:', 'Paper & Ink Themes:')}
                        </span>
                        <div className="mt-1.5 grid grid-cols-2 gap-2">
                          {LETTER_INK_THEMES.map((lt) => {
                            const active =
                              docConfig.paperBg.toUpperCase() === lt.paperBg.toUpperCase() &&
                              docConfig.accentColor.toUpperCase() === lt.accentColor.toUpperCase();
                            return (
                              <button
                                key={lt.id}
                                type="button"
                                onClick={() =>
                                  setDocConfig((p) => ({
                                    ...p,
                                    paperBg: lt.paperBg,
                                    accentColor: lt.accentColor,
                                    inkColor: lt.inkColor,
                                    signatureColor: lt.signatureColor,
                                  }))
                                }
                                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-bold transition-all ${
                                  active
                                    ? 'border-[#0A3678] bg-slate-50 text-slate-900 ring-1 ring-[#0A3678]'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                <span
                                  className="h-4 w-4 shrink-0 rounded-full border border-slate-300"
                                  style={{
                                    background: `linear-gradient(135deg, ${lt.paperBg} 50%, ${lt.accentColor} 50%)`,
                                  }}
                                />
                                <span className="truncate">{lt.labelSw}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Custom Colors */}
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <label className="flex cursor-pointer items-center justify-between gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-700">
                          <span>{tr('Karatasi', 'Paper')}</span>
                          <input
                            type="color"
                            value={docConfig.paperBg}
                            onChange={(e) => setDocConfig((p) => ({ ...p, paperBg: e.target.value }))}
                            className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                        <label className="flex cursor-pointer items-center justify-between gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-700">
                          <span>{tr('Mistari', 'Accent')}</span>
                          <input
                            type="color"
                            value={docConfig.accentColor}
                            onChange={(e) => setDocConfig((p) => ({ ...p, accentColor: e.target.value }))}
                            className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                        <label className="flex cursor-pointer items-center justify-between gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-700">
                          <span>{tr('Maandishi', 'Ink')}</span>
                          <input
                            type="color"
                            value={docConfig.inkColor}
                            onChange={(e) => setDocConfig((p) => ({ ...p, inkColor: e.target.value }))}
                            className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                        <label className="flex cursor-pointer items-center justify-between gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-700">
                          <span>{tr('Sahihi', 'Sig Ink')}</span>
                          <input
                            type="color"
                            value={docConfig.signatureColor}
                            onChange={(e) => setDocConfig((p) => ({ ...p, signatureColor: e.target.value }))}
                            className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                      </div>

                      {/* Emblem Style + Custom Logo Upload */}
                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700">
                            {tr('Nembo ya Juu (Crest / Emblem):', 'Header Emblem / Seal:')}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => emblemFileInputRef.current?.click()}
                              className="inline-flex items-center gap-1 rounded-md border border-[#0A3678] bg-[#0A3678] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#082147]"
                            >
                              <Upload className="h-3 w-3" aria-hidden="true" />
                              <span>
                                {emblemObjectUrl
                                  ? tr('Badili Nembo', 'Replace Logo')
                                  : tr('Pakia Nembo Yako', 'Upload Logo')}
                              </span>
                            </button>
                            {emblemObjectUrl && (
                              <button
                                type="button"
                                onClick={handleClearCustomEmblem}
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-bold text-red-700 hover:bg-red-100"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                <span>{tr('Ondoa', 'Clear')}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                          {(
                            [
                              { id: 'malosha_crest', labelSw: 'Nembo ya Taasisi', labelEn: 'Crest Seal' },
                              { id: 'state_arms', labelSw: 'Ngao ya Taifa', labelEn: 'State Arms' },
                              { id: 'academic_seal', labelSw: 'Muhuri wa Duara', labelEn: 'Academic Seal' },
                              { id: 'none', labelSw: 'Bila Nembo', labelEn: 'No Emblem' },
                            ] as { id: LetterEmblemStyle; labelSw: string; labelEn: string }[]
                          ).map((em) => (
                            <button
                              key={em.id}
                              type="button"
                              onClick={() => setDocConfig((p) => ({ ...p, emblemStyle: em.id }))}
                              className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold transition-colors ${
                                docConfig.emblemStyle === em.id
                                  ? 'border-[#0A3678] bg-[#0A3678] text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {tr(em.labelSw, em.labelEn)}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Tricolor Rule Bar Settings (Official Statement & Optional on Family) */}
                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700">
                            {tr('Mstari wa Rangi Nyingi (Divider):', 'Multi-Color Rule Bar:')}
                          </span>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700">
                            <input
                              type="checkbox"
                              checked={docConfig.tricolorBar}
                              onChange={(e) =>
                                setDocConfig((p) => ({ ...p, tricolorBar: e.target.checked }))
                              }
                              className="h-4 w-4 rounded accent-[#0A3678]"
                            />
                            <span>{tr('Tumia Mstari wa Rangi 4', 'Enable Tricolor Bar')}</span>
                          </label>
                        </div>
                        {docConfig.tricolorBar && (
                          <div className="grid grid-cols-4 gap-2">
                            {([0, 1, 2, 3] as const).map((idx) => (
                              <label
                                key={idx}
                                className="flex cursor-pointer items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-600"
                              >
                                <span>#{idx + 1}</span>
                                <input
                                  type="color"
                                  value={docConfig.tricolorColors[idx]}
                                  onChange={(e) => {
                                    const next: [string, string, string, string] = [
                                      ...docConfig.tricolorColors,
                                    ] as [string, string, string, string];
                                    next[idx] = e.target.value;
                                    setDocConfig((p) => ({ ...p, tricolorColors: next }));
                                  }}
                                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                                />
                              </label>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Letterhead Watermark Controls */}
                      <div className="space-y-2.5 border-t border-slate-100 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700">
                            {tr('Watermark Ndani ya Barua:', 'Letterhead Watermark:')}
                          </span>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700">
                            <input
                              type="checkbox"
                              checked={showWatermarkMark}
                              onChange={(e) => setShowWatermarkMark(e.target.checked)}
                              className="h-4 w-4 rounded accent-[#0A3678]"
                            />
                            <span>{tr('Washa Watermark', 'Show Watermark')}</span>
                          </label>
                        </div>
                        {showWatermarkMark && (
                          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                              {(
                                [
                                  { id: 'center_emblem', labelSw: 'Nembo Kati', labelEn: 'Center Seal' },
                                  { id: 'diagonal_repeat', labelSw: 'Maandishi Mlazo', labelEn: 'Diagonal Text' },
                                  { id: 'corner_subtle', labelSw: 'Chini Laini', labelEn: 'Subtle Mark' },
                                  { id: 'none', labelSw: 'Zima', labelEn: 'None' },
                                ] as { id: WatermarkPatternMode; labelSw: string; labelEn: string }[]
                              ).map((wm) => (
                                <button
                                  key={wm.id}
                                  type="button"
                                  onClick={() => setDocConfig((p) => ({ ...p, watermarkMode: wm.id }))}
                                  className={`rounded-md border px-2 py-1 text-[10px] font-bold ${
                                    docConfig.watermarkMode === wm.id
                                      ? 'border-[#0A3678] bg-[#0A3678] text-white'
                                      : 'border-slate-200 bg-white text-slate-700'
                                  }`}
                                >
                                  {tr(wm.labelSw, wm.labelEn)}
                                </button>
                              ))}
                            </div>
                            <input
                              type="text"
                              maxLength={60}
                              value={docConfig.watermarkText}
                              onChange={(e) => setDocConfig((p) => ({ ...p, watermarkText: e.target.value }))}
                              placeholder={tr('Andika neno la watermark (mfano: NAKALA HALISI)', 'Watermark text...')}
                              className="min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900"
                            />
                            <SafeRangeSlider
                              label={tr('Uwazi (Opacity)', 'Watermark Opacity')}
                              valueText={`${docConfig.watermarkOpacityPct}%`}
                              value={docConfig.watermarkOpacityPct}
                              min={3}
                              max={35}
                              step={1}
                              locked={isEditingLocked}
                              onRequestUnlock={unlockForEditing}
                              accentClass="accent-[#0A3678]"
                              onChange={(v) =>
                                setDocConfig((p) => ({ ...p, watermarkOpacityPct: v }))
                              }
                            />
                            {docConfig.watermarkMode === 'diagonal_repeat' && (
                              <SafeRangeSlider
                                label={tr('Mwinamo (Angle)', 'Watermark Angle')}
                                valueText={`${docConfig.watermarkAngleDeg}°`}
                                value={docConfig.watermarkAngleDeg}
                                min={-45}
                                max={45}
                                step={1}
                                locked={isEditingLocked}
                                onRequestUnlock={unlockForEditing}
                                accentClass="accent-[#0A3678]"
                                onChange={(v) =>
                                  setDocConfig((p) => ({ ...p, watermarkAngleDeg: v }))
                                }
                              />
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </StudioAccordion>
                ) : (
                  <>
                    {/* Structural Sub-Layouts (Poster 1) OR Poster 2 Quick Card Info */}
                    {posterTemplate === 'poster_1' ? (
                      <StudioAccordion
                        title={tr('Miundo 7 ya Poster 1', 'Poster 1 Structural Layouts (7)')}
                        subtitle={layoutId}
                        icon={<SlidersHorizontal className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                        defaultOpen={false}
                      >
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-slate-600">
                              {tr('Mandhari ya Headline:', 'Headline Backdrop:')}
                            </span>
                            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
                              <button
                                type="button"
                                onClick={() => setHeadlineBgMode('solid')}
                                className={`rounded-md px-2.5 py-1 transition-colors ${
                                  headlineBgMode === 'solid'
                                    ? 'bg-[#0E2640] text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {tr('Headline: Solid', 'Headline: Solid')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setHeadlineBgMode('transparent')}
                                className={`rounded-md px-2.5 py-1 transition-colors ${
                                  headlineBgMode === 'transparent'
                                    ? 'bg-[#1D4E89] text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {tr('Transparent', 'Transparent')}
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {LAYOUT_OPTIONS.map((lay) => {
                              const active = layoutId === lay.id;
                              return (
                                <button
                                  key={lay.id}
                                  type="button"
                                  onClick={() => {
                                    setLayoutId(lay.id);
                                    if (lay.id === 'portrait_transparent') {
                                      setHeadlineBgMode('transparent');
                                    }
                                  }}
                                  className={`rounded-lg border p-2.5 text-left transition-all ${
                                    active
                                      ? 'border-[#0E2640] bg-sky-50 text-[#0E2640] ring-1 ring-[#0E2640]'
                                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                  }`}
                                >
                                  <div className="text-xs font-bold">{tr(lay.nameSw, lay.nameEn)}</div>
                                  <div className="mt-0.5 text-[10px] leading-tight text-slate-500">
                                    {tr(lay.descSw, lay.descEn)}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </StudioAccordion>
                    ) : (
                      <StudioAccordion
                        title={tr('Poster 2: Malosha Press Card', 'Poster 2: Malosha Press Card')}
                        subtitle={tr('Mipangilio ya kadi ya Press', 'Press Card settings')}
                        tone="navy"
                        defaultOpen={false}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] text-slate-600">
                            {tr(
                              'Imewashwa kikamilifu — badili rangi, fonti, utepe wa HABARI, tarehe, mahali, kadi ya X, picha au video.',
                              'Fully editable — customize colors, typography, ribbon, date, location, X card, photo or video.'
                            )}
                          </p>
                          <button
                            type="button"
                            onClick={() => applyPoster2SignatureLook(true)}
                            className="rounded-lg bg-[#082147] px-3 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-[#0B2B5C]"
                          >
                            {tr('Weka Rangi Halisi', 'Apply Classic Navy')}
                          </button>
                        </div>
                      </StudioAccordion>
                    )}

                    {/* Color Presets + Custom Color Pickers + 12 Fonts + Outer Frame */}
                    <StudioAccordion
                      title={tr('Rangi, Fonti (12) & Fremu ya Nje', 'Colors, Typography (12) & Outer Frame')}
                      subtitle={`${fontStyle} · ${paletteId}`}
                      icon={<Palette className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                      defaultOpen={false}
                    >
                      <div className="space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                            {tr('Fonti (12)', 'Typography (12)')}
                          </h3>
                          <select
                            aria-label={tr('Chagua Fonti ya Mwandiko', 'Choose Typography Font')}
                            value={fontStyle}
                            onChange={(e) => setFontStyle(e.target.value as FontStyleId)}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-[#0E2640]"
                          >
                            {FONT_STYLE_OPTIONS.map((f) => (
                              <option key={f.id} value={f.id}>
                                {tr(f.labelSw, f.labelEn)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {FONT_STYLE_OPTIONS.map((f) => {
                            const active = fontStyle === f.id;
                            return (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setFontStyle(f.id)}
                                style={{ fontFamily: f.fontFamily }}
                                className={`flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-bold transition-all ${
                                  active
                                    ? 'border-[#0E2640] bg-[#0E2640] text-amber-300 ring-1 ring-[#0E2640]'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <span className="truncate">{tr(f.labelSw, f.labelEn)}</span>
                                {f.tagSw && (
                                  <span
                                    className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-sans ${
                                      active ? 'bg-white/15 text-white' : 'bg-slate-200/80 text-slate-600'
                                    }`}
                                  >
                                    {tr(f.tagSw, f.tagEn || f.tagSw)}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {PALETTE_PRESETS.map((p) => {
                            const active = paletteId === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => applyPalettePreset(p)}
                                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-semibold transition-all ${
                                  active
                                    ? 'border-[#BB1919] bg-slate-50 text-slate-900 ring-1 ring-[#BB1919]'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                <span
                                  className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                                  style={{
                                    background: `linear-gradient(135deg, ${p.topBarBg} 50%, ${p.accentColor} 50%)`,
                                  }}
                                  aria-hidden="true"
                                />
                                <span className="truncate">{tr(p.nameSw, p.nameEn)}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Full Custom Color Pickers */}
                        <div className="border-t border-slate-100 pt-3">
                          <div className="mb-2 text-[11px] font-bold text-slate-600">
                            {tr('Buni Rangi Zako Mwenyewe (Custom Colors):', 'Customize Any Color:')}
                          </div>
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                            {(
                              [
                                { key: 'topBarBg', labelSw: 'Baa ya Juu', labelEn: 'Top Bar' },
                                { key: 'ribbonBg', labelSw: 'Utepe (Ribbon)', labelEn: 'Ribbon' },
                                { key: 'accentColor', labelSw: 'Alama / Dhahabu', labelEn: 'Accent' },
                                { key: 'cardSurfaceBg', labelSw: 'Kadi / Mandhari', labelEn: 'Card Bg' },
                                { key: 'headlineColor', labelSw: 'Kichwa Kikuu', labelEn: 'Headline' },
                                { key: 'footerBg', labelSw: 'Chini (Footer)', labelEn: 'Footer Bg' },
                              ] as { key: keyof PosterPalette; labelSw: string; labelEn: string }[]
                            ).map((cItem) => (
                              <label
                                key={cItem.key}
                                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700"
                              >
                                <span className="truncate">{tr(cItem.labelSw, cItem.labelEn)}</span>
                                <input
                                  type="color"
                                  value={colors[cItem.key]}
                                  onChange={(e) => updateCustomColor(cItem.key, e.target.value)}
                                  className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                                />
                              </label>
                            ))}
                          </div>
                        </div>

                        {/* Outer Editorial Poster Border */}
                        <div className="space-y-2 border-t border-slate-100 pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
                              <input
                                type="checkbox"
                                checked={showOuterBorder}
                                onChange={(e) => setShowOuterBorder(e.target.checked)}
                                className="h-4 w-4 rounded accent-[#082147]"
                              />
                              <span>{tr('Fremu ya Nje ya Poster (Outer Frame)', 'Outer Poster Frame Border')}</span>
                            </label>
                            {showOuterBorder && (
                              <span className="font-mono text-[11px] font-bold text-slate-600 tabular-nums">
                                {outerBorderWidth}px
                              </span>
                            )}
                          </div>
                          {showOuterBorder && (
                            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {OUTER_FRAME_COLORS.map((fc) => (
                                  <button
                                    key={fc}
                                    type="button"
                                    onClick={() => setOuterBorderColor(fc)}
                                    className={`h-5 w-5 rounded-full border ${
                                      outerBorderColor === fc ? 'ring-2 ring-[#082147] ring-offset-1' : 'border-slate-300'
                                    }`}
                                    style={{ backgroundColor: fc }}
                                    aria-label={fc}
                                  />
                                ))}
                                <input
                                  type="color"
                                  value={outerBorderColor}
                                  onChange={(e) => setOuterBorderColor(e.target.value)}
                                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                                />
                              </div>
                              <SafeRangeSlider
                                label={tr('Unene wa Fremu', 'Frame Width')}
                                valueText={`${outerBorderWidth}px`}
                                value={outerBorderWidth}
                                min={2}
                                max={20}
                                step={1}
                                locked={isEditingLocked}
                                onRequestUnlock={unlockForEditing}
                                accentClass="accent-[#082147]"
                                onChange={(v) => setOuterBorderWidth(v)}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </StudioAccordion>
                  </>
                )}

                {/* Quick Newsroom Scenarios & Saved Custom Presets */}
                <StudioAccordion
                  title={tr('Miundo ya Haraka & Hifadhi Kiolezo', 'Quick Scenarios & Saved Presets')}
                  subtitle={tr(`${savedPresets.length} zilizohifadhiwa`, `${savedPresets.length} saved presets`)}
                  icon={<BookmarkPlus className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div>
                      <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                        {tr('Miundo ya Haraka (Quick Studio Presets)', 'One-Click Newsroom Scenarios')}
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'breaking', labelSw: 'Breaking Kuu', labelEn: 'Breaking News' },
                            { id: 'fake_factcheck', labelSw: 'Ukanusho (FAKE)', labelEn: 'Fake / Fact-Check' },
                            { id: 'press_card', labelSw: 'Malosha Press Card', labelEn: 'Press Card' },
                            { id: 'sports', labelSw: 'Michezo & Matokeo', labelEn: 'Sports & Results' },
                            { id: 'urgent', labelSw: 'Tahadhari Maalum', labelEn: 'Urgent Alert' },
                          ] as const
                        ).map((sc) => (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => applyQuickStudioScenario(sc.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                              sc.id === 'fake_factcheck'
                                ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                                : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            {tr(sc.labelSw, sc.labelEn)}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Save Current Design as Reusable Custom Preset */}
                    <div className="border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          maxLength={28}
                          value={presetSaveName}
                          onChange={(e) => setPresetSaveName(e.target.value)}
                          placeholder={tr('Jina la kiolezo chako (mfano: Habari Jioni)...', 'Preset name (e.g. Evening News)...')}
                          className="min-h-[34px] min-w-[160px] flex-1 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#0E2640] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleSaveCustomPreset}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#163A5F]"
                        >
                          <BookmarkPlus className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                          <span>{tr('Hifadhi Kiolezo', 'Save Preset')}</span>
                        </button>
                      </div>

                      {savedPresets.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {savedPresets.map((sp) => (
                            <div
                              key={sp.id}
                              className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                            >
                              <button
                                type="button"
                                onClick={() => handleApplySavedPreset(sp)}
                                className="px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                              >
                                {sp.name}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSavedPreset(sp.id)}
                                aria-label={tr(`Futa ${sp.name}`, `Delete ${sp.name}`)}
                                className="border-l border-slate-200 px-1.5 py-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </StudioAccordion>
              </div>
            )}

            {/* TAB 2: PHOTO OR VIDEO MEDIA + COLOR GRADING FILTERS + DRAGGABLE CIRCLES */}
            {activeTab === 'media' && (
              <div className="space-y-3">
                {/* Main Background Media (Photo or Video) */}
                <StudioAccordion
                  title={tr('Picha au Video Kuu (Background)', 'Main Media: Photo or Video')}
                  subtitle={
                    mediaMode === 'video'
                      ? videoObjectUrl
                        ? tr('Video imepakiwa', 'Video loaded')
                        : tr('Hali ya Video', 'Video mode')
                      : loadedPhoto
                        ? tr('Picha imepakiwa', 'Photo loaded')
                        : tr('Pakia picha ya tukio', 'Upload background photo')
                  }
                  icon={<ImagePlus className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />}
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        {tr('Chagua Aina ya Media:', 'Media Type:')}
                      </span>

                      {/* Photo vs Video Mode Toggle */}
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setMediaMode('image')}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                            mediaMode === 'image' ? 'bg-[#1D4E89] text-white' : 'text-slate-600'
                          }`}
                        >
                          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tr('Picha', 'Photo')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMediaMode('video');
                            setMediaFitMode((prev) => (prev === 'cover' ? 'contain_blur' : prev));
                          }}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                            mediaMode === 'video' ? 'bg-[#082147] text-amber-300' : 'text-slate-600'
                          }`}
                        >
                          <Film className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tr('Video', 'Video')}</span>
                        </button>
                      </div>
                    </div>

                    {/* Upload Controls for Active Mode */}
                    {mediaMode === 'image' ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <span className="text-xs text-slate-600">
                          {loadedPhoto
                            ? tr('Picha ipo — fungua Zoom/Nafasi hapo chini.', 'Photo loaded — open Zoom/Position below.')
                            : tr('Pakia picha (JPG, PNG, WebP).', 'Upload an image (JPG, PNG, WebP).')}
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            ref={mainFileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            onChange={handleSelectMainPhoto}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => mainFileInputRef.current?.click()}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5F]"
                          >
                            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{loadedPhoto ? tr('Badilisha Picha', 'Change Photo') : tr('Pakia Picha', 'Upload Photo')}</span>
                          </button>
                          {loadedPhoto && (
                            <button
                              type="button"
                              onClick={handleClearMainPhoto}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{tr('Ondoa', 'Remove')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
                        <div className="min-w-0 flex-1 text-xs text-slate-700">
                          {videoObjectUrl ? (
                            <div className="truncate font-semibold text-[#082147]">
                              {videoFileName || tr('Video ya Poster', 'Poster Video')} · {formatVideoClock(videoDuration)}
                            </div>
                          ) : (
                            <span>
                              {tr(
                                'Pakia video (MP4, MOV, WEBM — hadi MB 95) icheze moja kwa moja ndani ya poster!',
                                'Upload video (MP4, MOV, WEBM — up to 95MB) to play inside the poster!'
                              )}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            ref={mainVideoInputRef}
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/*"
                            onChange={handleSelectMainVideo}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => mainVideoInputRef.current?.click()}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#082147] px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-[#0B2B5C]"
                          >
                            <Film className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{videoObjectUrl ? tr('Badili Video', 'Change Video') : tr('Pakia Video', 'Upload Video')}</span>
                          </button>
                          {videoObjectUrl && (
                            <button
                              type="button"
                              onClick={handleClearMainVideo}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{tr('Ondoa', 'Remove')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {hasActiveBackgroundMedia ? (
                      <div className="space-y-2.5">
                        {/* Closed Accordion for Zoom, Pan X/Y, Scrim & Vignette */}
                        <StudioAccordion
                          title={tr('Zoom, Kusogeza (Kushoto/Kulia · Juu/Chini) & Giza', 'Zoom, Pan (Left/Right · Up/Down) & Scrim')}
                          subtitle={`${photoZoom.toFixed(2)}x · X ${photoOffsetX}% · Y ${photoOffsetY}%`}
                          icon={<Move className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />}
                          tone="slate"
                          defaultOpen={false}
                        >
                          <div className="space-y-3">
                            {/* Media Fit Mode + Flip X + Reset Pan/Zoom */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                              <div className="flex flex-wrap items-center gap-1">
                                {(
                                  [
                                    { id: 'cover', labelSw: 'Jaza Fremu', labelEn: 'Cover' },
                                    { id: 'contain_blur', labelSw: 'Nzima + Blur', labelEn: 'Fit + Blur' },
                                    { id: 'contain_solid', labelSw: 'Nzima + Rangi', labelEn: 'Fit + Solid' },
                                  ] as { id: MediaFitMode; labelSw: string; labelEn: string }[]
                                ).map((fm) => (
                                  <button
                                    key={fm.id}
                                    type="button"
                                    onClick={() => setMediaFitMode(fm.id)}
                                    className={`rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                                      mediaFitMode === fm.id
                                        ? 'bg-[#082147] text-amber-300'
                                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                    }`}
                                  >
                                    {tr(fm.labelSw, fm.labelEn)}
                                  </button>
                                ))}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setMediaFlipX((v) => !v)}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold ${
                                    mediaFlipX
                                      ? 'bg-[#1D4E89] text-white'
                                      : 'border border-slate-300 bg-white text-slate-700'
                                  }`}
                                >
                                  <FlipHorizontal2 className="h-3 w-3" aria-hidden="true" />
                                  <span>{tr('Geuza', 'Flip X')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPhotoZoom(1);
                                    setPhotoOffsetX(0);
                                    setPhotoOffsetY(0);
                                    setMediaFlipX(false);
                                    setMediaVignette(0);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                                >
                                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                  <span>{tr('Sawazisha', 'Reset')}</span>
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              <SafeRangeSlider
                                label={tr('Zoom', 'Zoom')}
                                valueText={`${photoZoom.toFixed(2)}x`}
                                value={photoZoom}
                                min={1}
                                max={2}
                                step={0.02}
                                locked={isEditingLocked}
                                onRequestUnlock={unlockForEditing}
                                accentClass="accent-[#BB1919]"
                                onChange={(v) => setPhotoZoom(v)}
                              />
                              <SafeRangeSlider
                                label={tr('Giza la Nyuma (Scrim)', 'Scrim Darkness')}
                                valueText={`${scrimStrength}%`}
                                value={scrimStrength}
                                min={0}
                                max={95}
                                step={1}
                                locked={isEditingLocked}
                                onRequestUnlock={unlockForEditing}
                                accentClass="accent-[#BB1919]"
                                onChange={(v) => setScrimStrength(v)}
                              />
                              <SafeRangeSlider
                                label={tr('Kushoto / Kulia (X)', 'Pan X')}
                                valueText={`${photoOffsetX}%`}
                                value={photoOffsetX}
                                min={-100}
                                max={100}
                                step={2}
                                locked={isEditingLocked}
                                onRequestUnlock={unlockForEditing}
                                accentClass="accent-[#1D4E89]"
                                onChange={(v) => setPhotoOffsetX(v)}
                              />
                              <SafeRangeSlider
                                label={tr('Juu / Chini (Y)', 'Pan Y')}
                                valueText={`${photoOffsetY}%`}
                                value={photoOffsetY}
                                min={-100}
                                max={100}
                                step={2}
                                locked={isEditingLocked}
                                onRequestUnlock={unlockForEditing}
                                accentClass="accent-[#1D4E89]"
                                onChange={(v) => setPhotoOffsetY(v)}
                              />
                            </div>

                            {/* Vignette & Photo Credit */}
                            <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-2.5 sm:grid-cols-2">
                              <SafeRangeSlider
                                label={tr('Kivuli Pembeni (Vignette)', 'Edge Vignette')}
                                valueText={`${mediaVignette}%`}
                                value={mediaVignette}
                                min={0}
                                max={90}
                                step={2}
                                locked={isEditingLocked}
                                onRequestUnlock={unlockForEditing}
                                accentClass="accent-[#082147]"
                                onChange={(v) => setMediaVignette(v)}
                              />
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600">
                                  {tr('Chanzo cha Picha (Photo Credit · Hiari)', 'Photo Credit (Optional)')}
                                </label>
                                <input
                                  type="text"
                                  maxLength={32}
                                  value={photoCredit}
                                  onChange={(e) => setPhotoCredit(e.target.value)}
                                  placeholder={tr('mfano: Picha / Maktaba', 'e.g. Photo / Archive')}
                                  className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-[#0E2640] focus:outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        </StudioAccordion>

                        {/* Closed Accordion for Color Grading Filters */}
                        <StudioAccordion
                          title={tr('Vichujio vya Rangi (Mwangaza / Tofauti / Ukolezi)', 'Color Grading Filters')}
                          subtitle={`${mediaBrightness}% · ${mediaContrast}% · ${mediaSaturation}%`}
                          icon={<Sparkles className="h-3.5 w-3.5 text-[#082147]" aria-hidden="true" />}
                          tone="slate"
                          defaultOpen={false}
                        >
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap gap-1.5">
                              {(
                                [
                                  { id: 'none', labelSw: 'Asili', labelEn: 'Normal' },
                                  { id: 'vivid', labelSw: 'Habari Kali', labelEn: 'Vivid' },
                                  { id: 'cinema', labelSw: 'Sinema', labelEn: 'Cinema' },
                                  { id: 'bw', labelSw: 'B&W', labelEn: 'B&W' },
                                ] as { id: MediaFilterPreset; labelSw: string; labelEn: string }[]
                              ).map((fp) => (
                                <button
                                  key={fp.id}
                                  type="button"
                                  onClick={() => applyFilterPreset(fp.id)}
                                  className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                                    mediaFilterPreset === fp.id
                                      ? 'bg-[#082147] text-amber-300'
                                      : 'border border-slate-300 bg-white text-slate-700'
                                  }`}
                                >
                                  {tr(fp.labelSw, fp.labelEn)}
                                </button>
                              ))}
                            </div>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <SafeRangeSlider
                                label={tr('Mwangaza', 'Bright')}
                                valueText={`${mediaBrightness}%`}
                                value={mediaBrightness}
                                min={55}
                                max={145}
                                step={2}
                                locked={isEditingLocked}
                                onRequestUnlock={unlockForEditing}
                                accentClass="accent-[#082147]"
                                onChange={(v) => {
                                  setMediaFilterPreset('none');
                                  setMediaBrightness(v);
                                }}
                              />
                              <SafeRangeSlider
                                label={tr('Tofauti', 'Contrast')}
                                valueText={`${mediaContrast}%`}
                                value={mediaContrast}
                                min={60}
                                max={160}
                                step={2}
                                locked={isEditingLocked}
                                onRequestUnlock={unlockForEditing}
                                accentClass="accent-[#082147]"
                                onChange={(v) => {
                                  setMediaFilterPreset('none');
                                  setMediaContrast(v);
                                }}
                              />
                              <SafeRangeSlider
                                label={tr('Ukolezi Rangi', 'Saturate')}
                                valueText={`${mediaSaturation}%`}
                                value={mediaSaturation}
                                min={0}
                                max={180}
                                step={2}
                                locked={isEditingLocked}
                                onRequestUnlock={unlockForEditing}
                                accentClass="accent-[#082147]"
                                onChange={(v) => {
                                  setMediaFilterPreset('none');
                                  setMediaSaturation(v);
                                }}
                              />
                            </div>
                          </div>
                        </StudioAccordion>
                      </div>
                    ) : (
                      <p className="flex items-center gap-1.5 text-xs text-slate-500">
                        <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>
                          {tr(
                            'Pakia picha au video ya tukio, au tumia mandhari safi ya studio.',
                            'Upload an event photo or video, or keep the studio backdrop.'
                          )}
                        </span>
                      </p>
                    )}
                  </div>
                </StudioAccordion>

                {/* Headline Solid vs Transparent Backdrop Controls */}
                <StudioAccordion
                  title={tr('Mandhari ya Nyuma ya Headline (Solid / Transparent)', 'Headline Box Backdrop Style')}
                  subtitle={
                    headlineBgMode === 'transparent'
                      ? `${tr('Transparent', 'Transparent')} · ${textBackdropOpacity}%`
                      : tr('Solid (Rangi Kamili)', 'Solid')
                  }
                  tone="sky"
                  defaultOpen={false}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0E2640]">
                        {tr('Mtindo wa Sanduku:', 'Box Mode:')}
                      </span>
                      <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setHeadlineBgMode('solid')}
                          className={`rounded-md px-2.5 py-1 transition-colors ${
                            headlineBgMode === 'solid'
                              ? 'bg-[#0E2640] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tr('Solid (Rangi Kamili)', 'Solid')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setHeadlineBgMode('transparent')}
                          className={`rounded-md px-2.5 py-1 transition-colors ${
                            headlineBgMode === 'transparent'
                              ? 'bg-[#1D4E89] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tr('Transparent (Angavu)', 'Transparent')}
                        </button>
                      </div>
                    </div>

                    {headlineBgMode === 'transparent' && (
                      <SafeRangeSlider
                        label={tr('Uwazi wa Sanduku la Headline (0% = Wazi Kabisa)', 'Headline Tint Opacity')}
                        valueText={`${textBackdropOpacity}%`}
                        value={textBackdropOpacity}
                        min={0}
                        max={85}
                        step={2}
                        locked={isEditingLocked}
                        onRequestUnlock={unlockForEditing}
                        accentClass="accent-[#1D4E89]"
                        onChange={(v) => setTextBackdropOpacity(v)}
                      />
                    )}
                  </div>
                </StudioAccordion>

                {/* Draggable Circular Cutout Photos */}
                <StudioAccordion
                  title={tr('Picha za Duara za Kuburuta (Overlays)', 'Draggable Circle Cutouts')}
                  subtitle={tr(`${circlePhotos.length} duara zimewekwa`, `${circlePhotos.length} circle overlays`)}
                  icon={<CirclePlus className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-slate-500">
                        {tr(
                          'Ongeza picha moja au nyingi za duara kisha uziburute popote kwenye poster.',
                          'Add one or more circular photos and drag them anywhere on the canvas.'
                        )}
                      </p>
                      <div>
                        <input
                          ref={circleFileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          onChange={handleAddCirclePhoto}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => circleFileInputRef.current?.click()}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#163A5F]"
                        >
                          <CirclePlus className="h-4 w-4 text-amber-300" aria-hidden="true" />
                          <span>{tr('Ongeza Picha ya Duara', 'Add Circle Photo')}</span>
                        </button>
                      </div>
                    </div>

                    {circlePhotos.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                            <span>{tr('Mpangilio na Maandishi:', 'Text Layer Order:')}</span>
                            <button
                              type="button"
                              onClick={() => setCirclesBehindText(false)}
                              className={`rounded px-2 py-0.5 text-[10px] font-bold transition-colors ${
                                !circlesBehindText
                                  ? 'bg-[#0E2640] text-white'
                                  : 'border border-slate-300 bg-white text-slate-600'
                              }`}
                            >
                              {tr('Mbele ya Maandishi', 'In Front')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCirclesBehindText(true)}
                              className={`rounded px-2 py-0.5 text-[10px] font-bold transition-colors ${
                                circlesBehindText
                                  ? 'bg-[#0E2640] text-white'
                                  : 'border border-slate-300 bg-white text-slate-600'
                              }`}
                            >
                              {tr('Nyuma ya Maandishi', 'Behind Headline')}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setPositionsLocked((v) => !v)}
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold transition-colors ${
                              positionsLocked
                                ? 'bg-emerald-600 text-white'
                                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {positionsLocked ? (
                              <Lock className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <Unlock className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>{positionsLocked ? tr('Nafasi Zimefungwa', 'Locked') : tr('Funga Nafasi', 'Lock Positions')}</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {circlePhotos.map((item, idx) => {
                            const isSel = item.id === selectedCircleId;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setSelectedCircleId(item.id);
                                  setSelectedTarget(item.id);
                                }}
                                className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-bold transition-all ${
                                  isSel
                                    ? 'border-[#BB1919] bg-red-50 text-[#8B0000]'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <img
                                  src={item.objectUrl}
                                  alt=""
                                  className="h-7 w-7 rounded-full object-cover"
                                />
                                <span>
                                  {tr(`Duara ${idx + 1}`, `Circle ${idx + 1}`)}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {selectedCircle && (
                          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <StudioAccordion
                              title={tr('Ukubwa, Unene & Nafasi (Kushoto/Kulia · Juu/Chini)', 'Circle Size, Ring & Position (X/Y)')}
                              subtitle={`${selectedCircle.sizePct}% · X ${Math.round(selectedCircle.xPct)}% · Y ${Math.round(selectedCircle.yPct)}%`}
                              icon={<Move className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />}
                              tone="white"
                              defaultOpen={false}
                            >
                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <SafeRangeSlider
                                  label={tr('Ukubwa wa Duara', 'Circle Size')}
                                  valueText={`${selectedCircle.sizePct}%`}
                                  value={selectedCircle.sizePct}
                                  min={10}
                                  max={48}
                                  step={1}
                                  locked={isEditingLocked}
                                  onRequestUnlock={unlockForEditing}
                                  accentClass="accent-[#BB1919]"
                                  onChange={(v) => updateCirclePhoto(selectedCircle.id, { sizePct: v })}
                                />
                                <SafeRangeSlider
                                  label={tr('Unene wa Fremu', 'Border Ring')}
                                  valueText={`${selectedCircle.borderWidth}px`}
                                  value={selectedCircle.borderWidth}
                                  min={0}
                                  max={14}
                                  step={1}
                                  locked={isEditingLocked}
                                  onRequestUnlock={unlockForEditing}
                                  accentClass="accent-[#0E2640]"
                                  onChange={(v) => updateCirclePhoto(selectedCircle.id, { borderWidth: v })}
                                />
                                <SafeRangeSlider
                                  label={tr('Nafasi Mlalo (X)', 'Position X')}
                                  valueText={`${Math.round(selectedCircle.xPct)}%`}
                                  value={selectedCircle.xPct}
                                  min={8}
                                  max={92}
                                  step={1}
                                  locked={isEditingLocked}
                                  onRequestUnlock={unlockForEditing}
                                  accentClass="accent-[#1D4E89]"
                                  onChange={(v) => updateCirclePhoto(selectedCircle.id, { xPct: v })}
                                />
                                <SafeRangeSlider
                                  label={tr('Nafasi Wima (Y)', 'Position Y')}
                                  valueText={`${Math.round(selectedCircle.yPct)}%`}
                                  value={selectedCircle.yPct}
                                  min={12}
                                  max={88}
                                  step={1}
                                  locked={isEditingLocked}
                                  onRequestUnlock={unlockForEditing}
                                  accentClass="accent-[#1D4E89]"
                                  onChange={(v) => updateCirclePhoto(selectedCircle.id, { yPct: v })}
                                />
                              </div>
                            </StudioAccordion>

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-semibold text-slate-600">
                                  {tr('Rangi ya Mzingo:', 'Ring Color:')}
                                </span>
                                {CIRCLE_RING_COLORS.map((rc) => (
                                  <button
                                    key={rc}
                                    type="button"
                                    onClick={() =>
                                      updateCirclePhoto(selectedCircle.id, { borderColor: rc })
                                    }
                                    className={`h-5 w-5 rounded-full border ${
                                      selectedCircle.borderColor === rc
                                        ? 'ring-2 ring-[#0E2640] ring-offset-1'
                                        : 'border-slate-300'
                                    }`}
                                    style={{ backgroundColor: rc }}
                                    aria-label={rc}
                                  />
                                ))}
                                <input
                                  type="color"
                                  value={selectedCircle.borderColor}
                                  onChange={(e) =>
                                    updateCirclePhoto(selectedCircle.id, { borderColor: e.target.value })
                                  }
                                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => removeCirclePhoto(selectedCircle.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{tr('Ondoa Duara Hii', 'Remove')}</span>
                              </button>
                            </div>

                            <input
                              type="text"
                              maxLength={24}
                              value={selectedCircle.caption}
                              onChange={(e) =>
                                updateCirclePhoto(selectedCircle.id, { caption: e.target.value })
                              }
                              placeholder={tr('Jina fupi chini ya duara (hiari)...', 'Optional short label under circle...')}
                              className="min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-[#1D4E89] focus:outline-none"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </StudioAccordion>
              </div>
            )}


            {/* TAB 3: AUTHENTIC X (TWITTER) COMMENT CARD DESIGNER */}
            {activeTab === 'xcard' && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-800 uppercase">
                      <BadgeCheck className="h-4 w-4 text-[#1D9BF0]" aria-hidden="true" />
                      <span>{tr('Kadi ya Maoni ya Akaunti ya X (Twitter)', 'X (Twitter) Account Comment Card')}</span>
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {tr(
                        'Fungua sehemu unayotaka kuhariri hapa chini — zimefungwa kulinda mguso wa bahati mbaya.',
                        'Open any section below to edit — collapsed to prevent accidental mobile taps.'
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setXCard((prev) => {
                        const nextEnabled = !prev.enabled;
                        if (nextEnabled) setSelectedTarget('xcard');
                        return { ...prev, enabled: nextEnabled };
                      });
                    }}
                    className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                      xCard.enabled
                        ? 'bg-[#1D9BF0] text-white'
                        : 'border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {xCard.enabled ? tr('Kadi Imewashwa ✓', 'Card Active ✓') : tr('Washa Kadi ya X', 'Enable X Card')}
                  </button>
                </div>

                {/* X Avatar + Card Theme + Verification Badge */}
                <StudioAccordion
                  title={tr('Picha, Rangi & Tiki ya Akaunti ya X', 'X Avatar, Theme & Verification Badge')}
                  subtitle={`${xCard.theme} · ${xCard.verifyType}`}
                  icon={<UserCircle2 className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                  tone="slate"
                  defaultOpen={false}
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-3">
                      <input
                        ref={xAvatarFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handleSelectXAvatar}
                        className="hidden"
                      />
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-300 bg-[#0E2640] text-white">
                        {xCard.avatarUrl ? (
                          <img src={xCard.avatarUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <UserCircle2 className="h-6 w-6 text-slate-200" aria-hidden="true" />
                        )}
                      </div>
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => xAvatarFileInputRef.current?.click()}
                          className="rounded-md bg-[#0E2640] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#163A5F]"
                        >
                          {xCard.avatarUrl
                            ? tr('Badili Picha ya X', 'Change Avatar')
                            : tr('Pakia Picha ya X', 'Upload Avatar')}
                        </button>
                        {xCard.avatarUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setXCard((p) => {
                                if (p.avatarUrl) URL.revokeObjectURL(p.avatarUrl);
                                return { ...p, avatarUrl: null, avatarImg: null };
                              })
                            }
                            className="ml-2 text-[11px] font-semibold text-red-600 hover:underline"
                          >
                            {tr('Ondoa', 'Clear')}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Theme & Badge */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-600">{tr('Rangi:', 'Theme:')}</span>
                        {(
                          [
                            { id: 'light', label: 'Nyeupe' },
                            { id: 'dim', label: 'Dim' },
                            { id: 'dark', label: 'Nyeusi' },
                          ] as { id: XCardTheme; label: string }[]
                        ).map((th) => (
                          <button
                            key={th.id}
                            type="button"
                            onClick={() => setXCard((p) => ({ ...p, theme: th.id, enabled: true }))}
                            className={`rounded px-2 py-1 text-[10px] font-bold ${
                              xCard.theme === th.id
                                ? 'bg-[#0F172A] text-white'
                                : 'border border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {th.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-600">{tr('Tiki:', 'Badge:')}</span>
                        {(
                          [
                            { id: 'blue', label: 'Blue ✓', color: '#1D9BF0' },
                            { id: 'gold', label: 'Gold ✓', color: '#E2B714' },
                            { id: 'gray', label: 'Gray ✓', color: '#829AAB' },
                            { id: 'none', label: 'Hakuna', color: '#64748B' },
                          ] as { id: XVerifyType; label: string; color: string }[]
                        ).map((vb) => (
                          <button
                            key={vb.id}
                            type="button"
                            onClick={() => setXCard((p) => ({ ...p, verifyType: vb.id, enabled: true }))}
                            className={`rounded px-2 py-1 text-[10px] font-bold transition-all ${
                              xCard.verifyType === vb.id
                                ? 'text-white shadow-sm'
                                : 'border border-slate-200 bg-white text-slate-600'
                            }`}
                            style={xCard.verifyType === vb.id ? { backgroundColor: vb.color } : undefined}
                          >
                            {vb.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </StudioAccordion>

                {/* Display Name, Handle, Content & Stats */}
                <StudioAccordion
                  title={tr('Jina, @username, Ujumbe & Muda wa X', 'X Name, Handle, Message & Stats')}
                  subtitle={`${xCard.displayName} · ${xCard.handle}`}
                  icon={<MessageSquareQuote className="h-4 w-4 text-[#1D9BF0]" aria-hidden="true" />}
                  tone="white"
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Jina la Akaunti (Display Name)', 'Display Name')}
                        </label>
                        <input
                          type="text"
                          maxLength={36}
                          value={xCard.displayName}
                          onChange={(e) => setXCard((p) => ({ ...p, displayName: e.target.value, enabled: true }))}
                          className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-900 focus:border-[#1D9BF0] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Username (@handle)', 'Handle')}
                        </label>
                        <input
                          type="text"
                          maxLength={30}
                          value={xCard.handle}
                          onChange={(e) => setXCard((p) => ({ ...p, handle: e.target.value, enabled: true }))}
                          className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs font-mono text-slate-800 focus:border-[#1D9BF0] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600">
                        {tr('Ujumbe / Maoni ya X', 'X Post / Comment Text')}
                      </label>
                      <textarea
                        rows={3}
                        maxLength={280}
                        value={xCard.body}
                        onChange={(e) => setXCard((p) => ({ ...p, body: e.target.value, enabled: true }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs text-slate-900 focus:border-[#1D9BF0] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Muda & Tarehe (Kadi ya X)', 'X Post Timestamp')}
                        </label>
                        <input
                          type="text"
                          maxLength={34}
                          value={xCard.timestamp}
                          onChange={(e) => setXCard((p) => ({ ...p, timestamp: e.target.value }))}
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-800 focus:border-[#1D9BF0] focus:outline-none"
                        />
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={xCard.showMetrics}
                            onChange={(e) => setXCard((p) => ({ ...p, showMetrics: e.target.checked }))}
                            className="h-4 w-4 rounded accent-[#1D9BF0]"
                          />
                          <span>{tr('Onyesha idadi ya Likes / Views', 'Show Likes / Views row')}</span>
                        </label>
                      </div>
                    </div>

                    {xCard.showMetrics && (
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <span className="text-[10px] font-semibold text-slate-500">Replies</span>
                          <input
                            type="text"
                            maxLength={8}
                            value={xCard.replies}
                            onChange={(e) => setXCard((p) => ({ ...p, replies: e.target.value }))}
                            className="mt-0.5 min-h-[32px] w-full rounded border border-slate-300 px-2 text-xs"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-500">Reposts</span>
                          <input
                            type="text"
                            maxLength={8}
                            value={xCard.reposts}
                            onChange={(e) => setXCard((p) => ({ ...p, reposts: e.target.value }))}
                            className="mt-0.5 min-h-[32px] w-full rounded border border-slate-300 px-2 text-xs"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-500">Likes</span>
                          <input
                            type="text"
                            maxLength={8}
                            value={xCard.likes}
                            onChange={(e) => setXCard((p) => ({ ...p, likes: e.target.value }))}
                            className="mt-0.5 min-h-[32px] w-full rounded border border-slate-300 px-2 text-xs"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-500">Views</span>
                          <input
                            type="text"
                            maxLength={8}
                            value={xCard.views}
                            onChange={(e) => setXCard((p) => ({ ...p, views: e.target.value }))}
                            className="mt-0.5 min-h-[32px] w-full rounded border border-slate-300 px-2 text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </StudioAccordion>

                {/* X Card Width & Left/Right (X) & Up/Down (Y) Position Sliders — Closed Accordion */}
                <StudioAccordion
                  title={tr('Upana & Nafasi (Kushoto/Kulia · Juu/Chini)', 'X Card Width & Position (X / Y)')}
                  subtitle={`${xCard.widthPct}% · X ${Math.round(xCard.xPct)}% · Y ${Math.round(xCard.yPct)}%`}
                  icon={<Move className="h-4 w-4 text-[#1D9BF0]" aria-hidden="true" />}
                  tone="sky"
                  defaultOpen={false}
                >
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <SafeRangeSlider
                      label={tr('Upana wa Kadi', 'Width')}
                      valueText={`${xCard.widthPct}%`}
                      value={xCard.widthPct}
                      min={50}
                      max={92}
                      step={1}
                      locked={isEditingLocked}
                      onRequestUnlock={unlockForEditing}
                      accentClass="accent-[#1D9BF0]"
                      onChange={(v) => setXCard((p) => ({ ...p, widthPct: v }))}
                    />
                    <SafeRangeSlider
                      label={tr('Mlalo (X · Kushoto/Kulia)', 'Pos X')}
                      valueText={`${Math.round(xCard.xPct)}%`}
                      value={xCard.xPct}
                      min={15}
                      max={85}
                      step={1}
                      locked={isEditingLocked}
                      onRequestUnlock={unlockForEditing}
                      accentClass="accent-[#0E2640]"
                      onChange={(v) => setXCard((p) => ({ ...p, xPct: v }))}
                    />
                    <SafeRangeSlider
                      label={tr('Wima (Y · Juu/Chini)', 'Pos Y')}
                      valueText={`${Math.round(xCard.yPct)}%`}
                      value={xCard.yPct}
                      min={15}
                      max={85}
                      step={1}
                      locked={isEditingLocked}
                      onRequestUnlock={unlockForEditing}
                      accentClass="accent-[#0E2640]"
                      onChange={(v) => setXCard((p) => ({ ...p, yPct: v }))}
                    />
                  </div>
                </StudioAccordion>
              </div>
            )}

            {/* TAB 4: BIG RESIZABLE VERIFICATION / REFUTATION STAMP (FAKE, UZUSHI, UKWELI, ETC.) */}
            {activeTab === 'stamp' && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-800 uppercase">
                      <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
                      <span>{tr('Muhuri Mkubwa wa Kukanusha / FAKE', 'Large Refutation & FAKE Stamp')}</span>
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {tr(
                        'Chagua muhuri au fungua sehemu ya kuhariri ukubwa na nafasi (X/Y) hapa chini.',
                        'Pick a stamp or expand size & X/Y position controls below.'
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleQuickFakeStamp}
                    className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                      factStamp.enabled
                        ? 'bg-red-600 text-white'
                        : 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                    }`}
                  >
                    {factStamp.enabled ? tr('Muhuri Umewashwa ✓', 'Stamp Active ✓') : tr('Washa Muhuri (FAKE)', 'Enable FAKE Stamp')}
                  </button>
                </div>

                {/* Preset Refutation / Verification Labels */}
                <StudioAccordion
                  title={tr('Lebo za Haraka, Maneno & Rangi ya Muhuri', 'Stamp Labels, Text & Style')}
                  subtitle={`${factStamp.text || 'FAKE'} · ${factStamp.style}`}
                  icon={<Stamp className="h-4 w-4 text-red-600" aria-hidden="true" />}
                  tone="slate"
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div>
                      <span className="block text-[11px] font-semibold text-slate-600">
                        {tr('Chagua Lebo ya Haraka:', 'Quick Stamp Labels:')}
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {FACT_STAMP_PRESETS.map((preset) => {
                          const active =
                            factStamp.enabled && factStamp.text.trim().toUpperCase() === preset.text;
                          return (
                            <button
                              key={preset.text}
                              type="button"
                              onClick={() => {
                                setFactStamp((p) => ({
                                  ...p,
                                  enabled: true,
                                  text: preset.text,
                                  subtitle: preset.subtitle,
                                  color: preset.color,
                                }));
                                setSelectedTarget('factstamp');
                                setPositionsLocked(false);
                                setDragModeEnabled(true);
                              }}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-all ${
                                active
                                  ? 'text-white shadow-sm'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                              style={active ? { backgroundColor: preset.color, borderColor: preset.color } : undefined}
                            >
                              {preset.labelSw}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Neno Kuu la Muhuri (mfano: FAKE)', 'Main Stamp Text (e.g. FAKE)')}
                        </label>
                        <input
                          type="text"
                          maxLength={22}
                          value={factStamp.text}
                          onChange={(e) =>
                            setFactStamp((p) => ({ ...p, text: e.target.value, enabled: true }))
                          }
                          placeholder="FAKE"
                          className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-black uppercase text-slate-900 focus:border-red-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Maelezo Chini (Hiari)', 'Subtitle Line (Optional)')}
                        </label>
                        <input
                          type="text"
                          maxLength={32}
                          value={factStamp.subtitle}
                          onChange={(e) =>
                            setFactStamp((p) => ({ ...p, subtitle: e.target.value, enabled: true }))
                          }
                          placeholder={tr('TAARIFA YA UONGO', 'MISLEADING CLAIM')}
                          className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold uppercase text-slate-800 focus:border-red-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold text-slate-600">
                        {tr('Muundo wa Muhuri (Stamp Style):', 'Stamp Visual Style:')}
                      </span>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {(
                          [
                            { id: 'grunge_stamp', labelSw: 'Muhuri Halisi', labelEn: 'Rubber Stamp' },
                            { id: 'solid_banner', labelSw: 'Bango Zito', labelEn: 'Solid Banner' },
                            { id: 'outline_box', labelSw: 'Sanduku Nyeusi', labelEn: 'Dark Outline' },
                            { id: 'circular_seal', labelSw: 'Duara Rasmi', labelEn: 'Circular Seal' },
                          ] as { id: FactStampStyle; labelSw: string; labelEn: string }[]
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setFactStamp((p) => ({ ...p, style: st.id, enabled: true }))}
                            className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                              factStamp.style === st.id
                                ? 'border-[#082147] bg-[#082147] text-amber-300'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {tr(st.labelSw, st.labelEn)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-600">
                          {tr('Rangi ya Muhuri:', 'Stamp Color:')}
                        </span>
                        {STAMP_COLOR_SWATCHES.map((sc) => (
                          <button
                            key={sc}
                            type="button"
                            onClick={() => setFactStamp((p) => ({ ...p, color: sc, enabled: true }))}
                            className={`h-5 w-5 rounded-full border ${
                              factStamp.color === sc
                                ? 'ring-2 ring-[#0E2640] ring-offset-1'
                                : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: sc }}
                            aria-label={sc}
                          />
                        ))}
                        <input
                          type="color"
                          value={factStamp.color}
                          onChange={(e) =>
                            setFactStamp((p) => ({ ...p, color: e.target.value, enabled: true }))
                          }
                          className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setFactStamp((p) => ({
                              ...p,
                              xPct: 50,
                              yPct: 38,
                              rotationDeg: -14,
                              scalePct: 110,
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>{tr('Katikati', 'Center')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPositionsLocked((v) => !v)}
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold transition-colors ${
                            positionsLocked
                              ? 'bg-emerald-600 text-white'
                              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {positionsLocked ? (
                            <Lock className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Unlock className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{positionsLocked ? tr('Nafasi Zimefungwa', 'Locked') : tr('Funga Nafasi', 'Lock Pos')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </StudioAccordion>

                {/* Big Resize, Tilt Rotation, Opacity & Position (Left/Right · Up/Down) Sliders — Closed Accordion */}
                <StudioAccordion
                  title={tr('Ukubwa, Mzunguko, Uwazi & Nafasi (Kushoto/Kulia · Juu/Chini)', 'Stamp Size, Tilt, Opacity & Position (X / Y)')}
                  subtitle={`${factStamp.scalePct}% · ${factStamp.rotationDeg}° · X ${Math.round(factStamp.xPct)}% · Y ${Math.round(factStamp.yPct)}%`}
                  icon={<Move className="h-4 w-4 text-red-600" aria-hidden="true" />}
                  tone="red"
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-700">
                      <span>{tr('Ukubwa wa Haraka:', 'Quick Scale:')}</span>
                      <div className="flex items-center gap-1">
                        {[85, 115, 145, 175].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() =>
                              setFactStamp((p) => ({ ...p, scalePct: pct, enabled: true }))
                            }
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              factStamp.scalePct === pct
                                ? 'bg-red-600 text-white'
                                : 'border border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <SafeRangeSlider
                      label={tr('Ukubwa wa Muhuri (Resize)', 'Stamp Size (Scale)')}
                      valueText={`${factStamp.scalePct}%`}
                      value={factStamp.scalePct}
                      min={35}
                      max={175}
                      step={2}
                      locked={isEditingLocked}
                      onRequestUnlock={unlockForEditing}
                      accentClass="accent-red-600"
                      onChange={(v) => setFactStamp((p) => ({ ...p, scalePct: v, enabled: true }))}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
                      <span>{tr('Mzunguko wa Haraka (Tilt):', 'Quick Tilt:')}</span>
                      <div className="flex items-center gap-1">
                        {[-18, 0, 18].map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            onClick={() =>
                              setFactStamp((p) => ({ ...p, rotationDeg: deg, enabled: true }))
                            }
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              factStamp.rotationDeg === deg
                                ? 'bg-[#082147] text-white'
                                : 'border border-slate-300 bg-white text-slate-600'
                            }`}
                          >
                            {deg}°
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <SafeRangeSlider
                        label={tr('Mzunguko (Tilt)', 'Rotation')}
                        valueText={`${factStamp.rotationDeg}°`}
                        value={factStamp.rotationDeg}
                        min={-45}
                        max={45}
                        step={1}
                        locked={isEditingLocked}
                        onRequestUnlock={unlockForEditing}
                        accentClass="accent-[#082147]"
                        onChange={(v) => setFactStamp((p) => ({ ...p, rotationDeg: v, enabled: true }))}
                      />
                      <SafeRangeSlider
                        label={tr('Uwazi (Opacity)', 'Opacity')}
                        valueText={`${factStamp.opacityPct}%`}
                        value={factStamp.opacityPct}
                        min={25}
                        max={100}
                        step={1}
                        locked={isEditingLocked}
                        onRequestUnlock={unlockForEditing}
                        accentClass="accent-[#082147]"
                        onChange={(v) => setFactStamp((p) => ({ ...p, opacityPct: v, enabled: true }))}
                      />
                      <SafeRangeSlider
                        label={tr('Nafasi Mlalo (X · Kushoto/Kulia)', 'Pos X')}
                        valueText={`${Math.round(factStamp.xPct)}%`}
                        value={factStamp.xPct}
                        min={8}
                        max={92}
                        step={1}
                        locked={isEditingLocked}
                        onRequestUnlock={unlockForEditing}
                        accentClass="accent-[#1D4E89]"
                        onChange={(v) => setFactStamp((p) => ({ ...p, xPct: v, enabled: true }))}
                      />
                      <SafeRangeSlider
                        label={tr('Nafasi Wima (Y · Juu/Chini)', 'Pos Y')}
                        valueText={`${Math.round(factStamp.yPct)}%`}
                        value={factStamp.yPct}
                        min={8}
                        max={92}
                        step={1}
                        locked={isEditingLocked}
                        onRequestUnlock={unlockForEditing}
                        accentClass="accent-[#1D4E89]"
                        onChange={(v) => setFactStamp((p) => ({ ...p, yPct: v, enabled: true }))}
                      />
                    </div>
                  </div>
                </StudioAccordion>
              </div>
            )}

            {/* TAB 5: RIBBON, SUBHEADLINE, TOP BAR & CUSTOM WEB/SOCIAL/RESULTS FOOTER */}
            {activeTab === 'text' && (
              <div className="space-y-3">
                {/* Ribbon & Subheadline */}
                <StudioAccordion
                  title={tr('Utepe & Maelezo Mafupi', 'Ribbon & Sub-headline')}
                  subtitle={showRibbon ? ribbonText || 'BREAKING NEWS' : tr('Utepe umezimwa', 'Ribbon hidden')}
                  icon={<Type className="h-4 w-4 text-[#BB1919]" aria-hidden="true" />}
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        {tr('Utepe wa Habari:', 'News Ribbon:')}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={showRibbon}
                          onChange={(e) => setShowRibbon(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#BB1919]"
                        />
                        <span>{tr('Onyesha Utepe', 'Show Ribbon')}</span>
                      </label>
                    </div>

                    {showRibbon && (
                      <div>
                        <div className="flex flex-wrap gap-1.5">
                          {RIBBON_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setRibbonText(preset)}
                              className={`rounded-md border px-2 py-1 text-[10px] font-bold transition-colors ${
                                ribbonText.toUpperCase() === preset
                                  ? 'border-[#BB1919] bg-[#BB1919] text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            maxLength={28}
                            value={ribbonText}
                            onChange={(e) => setRibbonText(e.target.value)}
                            placeholder="BREAKING NEWS"
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-bold uppercase text-slate-900 focus:border-[#BB1919] focus:outline-none"
                          />
                          <input
                            type="text"
                            maxLength={26}
                            value={locationTag}
                            onChange={(e) => setLocationTag(e.target.value)}
                            placeholder={tr('Mahali (mfano: TANZANIA)', 'Location tag')}
                            className="min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-semibold uppercase text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label htmlFor="poster-sub" className="block text-xs font-semibold text-slate-700">
                          {tr('Maelezo Mafupi (Hiari)', 'Sub-headline (Optional)')}
                        </label>
                        <textarea
                          id="poster-sub"
                          maxLength={220}
                          value={subheadline}
                          onChange={(e) => setSubheadline(e.target.value)}
                          className="mt-1 h-[64px] w-full resize-none overflow-y-auto rounded-lg border border-slate-300 p-2.5 text-xs text-slate-800 focus:border-[#1D4E89] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="poster-byline" className="block text-xs font-semibold text-slate-700">
                          {tr('Mwandishi / Chanzo (Byline · Hiari)', 'Reporter / Source Byline (Optional)')}
                        </label>
                        <input
                          id="poster-byline"
                          type="text"
                          maxLength={48}
                          value={bylineText}
                          onChange={(e) => setBylineText(e.target.value)}
                          placeholder={tr('mfano: Na Mhariri wa Malosha', 'e.g. By Malosha News Desk')}
                          className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-800 focus:border-[#1D4E89] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </StudioAccordion>

                {/* Top Masthead Controls */}
                <StudioAccordion
                  title={tr('Baa ya Juu (Masthead)', 'Top Masthead Bar')}
                  subtitle={showHeaderBar ? `${channelLabel} · ${dateStamp}` : tr('Imezimwa', 'Hidden')}
                  icon={<LayoutGrid className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        {tr('Mpangilio wa Masthead:', 'Masthead Display:')}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={showHeaderBar}
                          onChange={(e) => setShowHeaderBar(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#0E2640]"
                        />
                        <span>{tr('Onyesha Baa ya Juu', 'Show Top Bar')}</span>
                      </label>
                    </div>

                    {showHeaderBar && (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600">
                              {tr('Herufi za Logo (3)', 'Logo Letters')}
                            </label>
                            <input
                              type="text"
                              maxLength={3}
                              value={monogramText}
                              onChange={(e) => setMonogramText(e.target.value)}
                              className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-bold uppercase text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600">
                              {tr('Jina la Kituo / Tovuti', 'Channel / Domain')}
                            </label>
                            <input
                              type="text"
                              maxLength={30}
                              value={channelLabel}
                              onChange={(e) => setChannelLabel(e.target.value)}
                              placeholder="maloshaforums.com"
                              className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600">
                              {tr('Tarehe', 'Date')}
                            </label>
                            <input
                              type="text"
                              maxLength={24}
                              value={dateStamp}
                              onChange={(e) => setDateStamp(e.target.value)}
                              className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-mono text-slate-900"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                          <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                            <input
                              type="checkbox"
                              checked={mastheadUppercase}
                              onChange={(e) => setMastheadUppercase(e.target.checked)}
                              className="h-4 w-4 rounded accent-[#082147]"
                            />
                            <span>{tr('Herufi Kubwa Juu', 'Uppercase Title')}</span>
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                            <input
                              type="checkbox"
                              checked={showMonogram}
                              onChange={(e) => setShowMonogram(e.target.checked)}
                              className="h-4 w-4 rounded accent-[#0E2640]"
                            />
                            <span>{tr('Viboksi vya Logo', 'Show Logo Blocks')}</span>
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                            <input
                              type="checkbox"
                              checked={showLivePill}
                              onChange={(e) => setShowLivePill(e.target.checked)}
                              className="h-4 w-4 rounded accent-[#BB1919]"
                            />
                            <span>{tr('Alama ya LIVE', 'Show LIVE badge')}</span>
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                            <input
                              type="checkbox"
                              checked={showVerifiedMasthead}
                              onChange={(e) => setShowVerifiedMasthead(e.target.checked)}
                              className="h-4 w-4 rounded accent-[#1D9BF0]"
                            />
                            <span>{tr('Tiki (Blue Check)', 'Verified Badge')}</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                </StudioAccordion>

                {/* Corner Seals & Watermark */}
                <StudioAccordion
                  title={tr('Muhuri wa Kona & Watermark', 'Corner Stamp & Watermark')}
                  subtitle={isDocumentOrQuoteTemplate(posterTemplate) ? docConfig.watermarkMode : stampSeal}
                  icon={<BadgeCheck className="h-4 w-4 text-[#1D9BF0]" aria-hidden="true" />}
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        {tr('Alama ya Watermark:', 'Watermark:')}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={showWatermarkMark}
                          onChange={(e) => setShowWatermarkMark(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#0E2640]"
                        />
                        <span>{tr('Onyesha Watermark', 'Show Watermark')}</span>
                      </label>
                    </div>

                    {isDocumentOrQuoteTemplate(posterTemplate) && showWatermarkMark && (
                      <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                          {(
                            [
                              { id: 'center_emblem', labelSw: 'Nembo Kati', labelEn: 'Center Seal' },
                              { id: 'diagonal_repeat', labelSw: 'Maandishi Mlazo', labelEn: 'Diagonal Text' },
                              { id: 'corner_subtle', labelSw: 'Chini Laini', labelEn: 'Subtle Mark' },
                              { id: 'none', labelSw: 'Zima', labelEn: 'None' },
                            ] as { id: WatermarkPatternMode; labelSw: string; labelEn: string }[]
                          ).map((wm) => (
                            <button
                              key={wm.id}
                              type="button"
                              onClick={() => setDocConfig((p) => ({ ...p, watermarkMode: wm.id }))}
                              className={`rounded-md border px-2 py-1 text-[10px] font-bold ${
                                docConfig.watermarkMode === wm.id
                                  ? 'border-[#0A3678] bg-[#0A3678] text-white'
                                  : 'border-slate-200 bg-white text-slate-700'
                              }`}
                            >
                              {tr(wm.labelSw, wm.labelEn)}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          maxLength={60}
                          value={docConfig.watermarkText}
                          onChange={(e) => setDocConfig((p) => ({ ...p, watermarkText: e.target.value }))}
                          placeholder={tr('Andika maandishi ya watermark...', 'Watermark text...')}
                          className="min-h-[34px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900"
                        />
                        <SafeRangeSlider
                          label={tr('Uwazi (Opacity)', 'Watermark Opacity')}
                          valueText={`${docConfig.watermarkOpacityPct}%`}
                          value={docConfig.watermarkOpacityPct}
                          min={3}
                          max={35}
                          step={1}
                          locked={isEditingLocked}
                          onRequestUnlock={unlockForEditing}
                          accentClass="accent-[#0A3678]"
                          onChange={(v) => setDocConfig((p) => ({ ...p, watermarkOpacityPct: v }))}
                        />
                      </div>
                    )}

                    {!isDocumentOrQuoteTemplate(posterTemplate) && (
                      <div>
                        <span className="block text-[11px] font-semibold text-slate-600">
                          {tr('Muhuri wa Kona (Corner Stamp):', 'Corner Stamp:')}
                        </span>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {(
                            [
                              { id: 'none', labelSw: 'Hakuna', labelEn: 'None' },
                              { id: 'verified', labelSw: 'Taarifa ya Kweli ✓', labelEn: 'Verified ✓' },
                              { id: 'exclusive', labelSw: 'Exclusive Desk', labelEn: 'Exclusive' },
                              { id: 'breaking', labelSw: 'Habari Kuu', labelEn: 'Breaking' },
                            ] as { id: StampSealId; labelSw: string; labelEn: string }[]
                          ).map((seal) => {
                            const active = stampSeal === seal.id;
                            return (
                              <button
                                key={seal.id}
                                type="button"
                                onClick={() => setStampSeal(seal.id)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                  active
                                    ? 'border-[#BB1919] bg-[#BB1919] text-white'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {tr(seal.labelSw, seal.labelEn)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </StudioAccordion>

                {/* Custom Footer: Link + Social Icons Style + Malosha Results System */}
                <StudioAccordion
                  title={tr('Chini ya Poster: Linki & Mitandao', 'Footer: Link, Social Icons & Promo')}
                  subtitle={footerLink}
                  icon={<Globe className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />}
                  defaultOpen={false}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        {tr('Mtindo wa Ikoni:', 'Social Icon Style:')}
                      </span>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => setSocialIconStyle('color')}
                          className={`rounded-md px-2 py-0.5 ${
                            socialIconStyle === 'color' ? 'bg-[#0E2640] text-white' : 'text-slate-600'
                          }`}
                        >
                          {tr('Rangi Halisi', 'Color')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSocialIconStyle('white_circle')}
                          className={`rounded-md px-2 py-0.5 ${
                            socialIconStyle === 'white_circle' ? 'bg-[#082147] text-amber-300' : 'text-slate-600'
                          }`}
                        >
                          {tr('Miduara Myeupe', 'White Circles')}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {tr('Linki ya Tovuti (Web Link)', 'Website Link')}
                        </label>
                        <input
                          type="text"
                          maxLength={48}
                          value={footerLink}
                          onChange={(e) => setFooterLink(e.target.value)}
                          placeholder="https://maloshaforums.web.app"
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs font-mono text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                          <AtSign className="h-3 w-3" aria-hidden="true" />
                          <span>{tr('Handle ya Ziada (Hiari)', 'Extra Handle (Optional)')}</span>
                        </label>
                        <input
                          type="text"
                          maxLength={28}
                          value={footerHandle}
                          onChange={(e) => setFooterHandle(e.target.value)}
                          placeholder={tr('Acha wazi au weka jina...', 'Leave blank or enter handle...')}
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Social Media Icons Selector */}
                    <div>
                      <span className="block text-[11px] font-semibold text-slate-600">
                        {tr('Ikoni za Mitandao ya Kijamii Zinazoonekana:', 'Visible Social Media Icons:')}
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {SOCIAL_PLATFORMS.map((sp) => {
                          const active = enabledSocials.includes(sp.id);
                          return (
                            <button
                              key={sp.id}
                              type="button"
                              onClick={() => handleToggleSocial(sp.id)}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                active
                                  ? 'border-[#0E2640] bg-[#0E2640] text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {sp.label} {active ? '✓' : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Official Letter Footer Social Handles Text */}
                    {posterTemplate === 'letter_official' && (
                      <div className="border-t border-slate-100 pt-3">
                        <label className="block text-[11px] font-bold text-slate-700">
                          {tr(
                            'Anwani za Mitandao Chini ya Barua (Mistari 2)',
                            'Footer Social Handles (2 Lines)'
                          )}
                        </label>
                        <textarea
                          maxLength={180}
                          value={docConfig.socialHandlesText}
                          onChange={(e) =>
                            setDocConfig((p) => ({ ...p, socialHandlesText: e.target.value }))
                          }
                          className="mt-1 h-[54px] w-full resize-none rounded-lg border border-slate-300 p-2 text-xs italic text-slate-800 focus:border-[#0A3678] focus:outline-none"
                        />
                      </div>
                    )}

                    {/* Malosha Results System Promo Bar */}
                    {!isDocumentOrQuoteTemplate(posterTemplate) && (
                      <div className="border-t border-slate-100 pt-3">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
                          <input
                            type="checkbox"
                            checked={showResultsBanner}
                            onChange={(e) => setShowResultsBanner(e.target.checked)}
                            className="h-4 w-4 rounded accent-[#D97706]"
                          />
                          <span>
                            {tr(
                              'Onyesha Tangazo la "Powered by Malosha Results System"',
                              'Show "Powered by Malosha Results System" Banner'
                            )}
                          </span>
                        </label>
                        {showResultsBanner && (
                          <input
                            type="text"
                            maxLength={78}
                            value={resultsPromoText}
                            onChange={(e) => setResultsPromoText(e.target.value)}
                            className="mt-2 min-h-[36px] w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 text-xs font-semibold text-slate-900 focus:border-[#D97706] focus:outline-none"
                          />
                        )}
                      </div>
                    )}
                  </div>
                </StudioAccordion>
              </div>
            )}

            {/* TAB 5: DIRECT PUBLISH TO ANY BOARD (KIJIWENI / MAKALA / FURSA) & SHARE POPOTE */}
            {activeTab === 'publish' && (
              <form
                onSubmit={handlePublishPosterToForum}
                className="space-y-3.5 rounded-xl border border-[#BFD7F2] bg-sky-50/45 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#0E2640] uppercase">
                    <Sparkles className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                    <span>{tr('Post Popote Ndani ya Mfumo', 'Publish Anywhere in Malosha')}</span>
                  </h3>
                  <div
                    role="group"
                    aria-label={tr('Chagua sehemu ya kupost', 'Choose destination board')}
                    className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold"
                  >
                    <button
                      type="button"
                      onClick={() => setPublishBoard('Kijiweni')}
                      className={`rounded-md px-2.5 py-1 transition-colors ${
                        publishBoard === 'Kijiweni'
                          ? 'bg-[#1D4E89] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Kijiweni
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPublishBoard('Makala');
                        setPublishMode('with_text');
                      }}
                      className={`rounded-md px-2.5 py-1 transition-colors ${
                        publishBoard === 'Makala'
                          ? 'bg-[#B80000] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Makala
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPublishBoard('Fursa');
                        setPublishMode('with_text');
                      }}
                      className={`rounded-md px-2.5 py-1 transition-colors ${
                        publishBoard === 'Fursa'
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Fursa
                    </button>
                  </div>
                </div>

                {mediaMode === 'video' && videoObjectUrl ? (
                  <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <div className="flex items-center gap-1.5 font-extrabold">
                      <Film className="h-4 w-4 text-[#082147]" aria-hidden="true" />
                      <span>
                        {tr(
                          'Modi ya Video Imewashwa — itapakiwa kama Video ndani ya chapisho!',
                          'Video Mode Active — will publish with embedded video player!'
                        )}
                      </span>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={publishRawVideoFallback}
                        onChange={(e) => setPublishRawVideoFallback(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[#082147]"
                      />
                      <span>
                        {tr(
                          'Pakia video halisi bila kurekodi muundo wa poster (haraka zaidi)',
                          'Upload raw video directly without poster overlay (faster)'
                        )}
                      </span>
                    </label>
                  </div>
                ) : (
                  publishBoard === 'Kijiweni' && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setPublishMode('image_only')}
                        className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-bold transition-all ${
                          publishMode === 'image_only'
                            ? 'border-[#1D4E89] bg-[#1D4E89] text-white shadow-sm'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{tr('Post Kama Picha Pekee', 'Post as Poster Image Only')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPublishMode('with_text')}
                        className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-bold transition-all ${
                          publishMode === 'with_text'
                            ? 'border-[#1D4E89] bg-[#1D4E89] text-white shadow-sm'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Newspaper className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{tr('Tumia Maneno ya Juu Kisha Post', 'Use Studio Text & Post')}</span>
                      </button>
                    </div>
                  )
                )}

                {((mediaMode === 'video' && Boolean(videoObjectUrl)) ||
                  publishMode === 'with_text' ||
                  publishBoard !== 'Kijiweni') && (
                  <StudioAccordion
                    title={tr('Hariri Kichwa, Maelezo & Lebo za Chapisho (Hiari)', 'Edit Post Title, Details & Tags (Optional)')}
                    subtitle={
                      !hasCustomPostTitle && !hasCustomPostBody
                        ? tr('Inatumia maneno ya headline kiotomatiki', 'Auto-synced with top headline')
                        : tr('Imerekebishwa binafsi', 'Custom post copy')
                    }
                    tone="white"
                    defaultOpen={false}
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-[11px] text-emerald-900">
                        <span className="font-semibold">
                          {!hasCustomPostTitle && !hasCustomPostBody
                            ? tr(
                                'Inatumia Kichwa & Maelezo uliyoandika hapo juu kiotomatiki — huhitaji kuandika tena.',
                                'Auto-using your top Headline & Notes — no re-typing needed.'
                              )
                            : tr(
                                'Umehariri baadhi ya maneno hapa chini (au rudisha maneno ya juu).',
                                'Custom text below (or re-sync from top).'
                              )}
                        </span>
                        {(hasCustomPostTitle || hasCustomPostBody) && (
                          <button
                            type="button"
                            onClick={handleResetToTopStudioText}
                            className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>{tr('Vuta ya Juu', 'Sync Top')}</span>
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        maxLength={140}
                        value={postTitle}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPostTitle(val);
                          setHasCustomPostTitle(val.trim().length > 0 && val.trim() !== buildAutoTopTitle());
                        }}
                        placeholder={tr('Kichwa cha chapisho (kinatoka juu kiotomatiki)...', 'Post title (auto-filled from above)...')}
                        className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 placeholder:font-normal focus:border-[#1D4E89] focus:outline-none"
                      />
                      <textarea
                        rows={3}
                        maxLength={publishBoard === 'Makala' ? undefined : 8000}
                        value={postBody}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPostBody(val);
                          setHasCustomPostBody(
                            val.trim().length > 0 && val.trim() !== buildAutoTopBody(publishBoard === 'Makala')
                          );
                        }}
                        placeholder={tr(
                          'Maelezo yanavutwa kutoka hapo juu kiotomatiki (ongeza ukitaka)...',
                          'Details auto-filled from above (edit or add more if desired)...'
                        )}
                        className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={postTagsRaw}
                        onChange={(e) => setPostTagsRaw(e.target.value)}
                        placeholder={tr('Lebo (hiari): habari, malosha', 'Tags (optional): news, malosha')}
                        className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-[#1D4E89] focus:outline-none"
                      />
                    </div>
                  </StudioAccordion>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="submit"
                    disabled={publishing}
                    className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors disabled:opacity-60 sm:text-sm ${
                      publishBoard === 'Makala'
                        ? 'bg-[#B80000] hover:bg-[#990000]'
                        : publishBoard === 'Fursa'
                          ? 'bg-emerald-700 hover:bg-emerald-800'
                          : 'bg-[#1D4E89] hover:bg-[#163A5F]'
                    }`}
                  >
                    {publishing ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {publishing
                        ? mediaMode === 'video' && videoObjectUrl
                          ? tr(`Inapakia Video (${videoExportProgress}%)...`, `Publishing Video (${videoExportProgress}%)...`)
                          : tr('Inapakia na Kuchapisha...', 'Uploading & Publishing...')
                        : mediaMode === 'video' && videoObjectUrl
                          ? tr(`Post Video ${publishBoard} Sasa`, `Publish Video to ${publishBoard}`)
                          : publishBoard === 'Kijiweni'
                            ? publishMode === 'image_only'
                              ? tr('Post Picha Kijiweni', 'Post Image to Kijiweni')
                              : tr('Post Kijiweni Sasa', 'Post to Kijiweni Now')
                            : publishBoard === 'Fursa'
                              ? tr('Post Kwenye Fursa Sasa', 'Post to Fursa Now')
                              : tr('Chapisha Makala Sasa', 'Publish Makala Now')}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={sendingToMakala}
                    onClick={() => void handleSendToMakalaEditor()}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#B80000] bg-white px-4 py-2.5 text-xs font-bold text-[#B80000] transition-colors hover:bg-red-50 disabled:opacity-60 sm:text-sm"
                  >
                    {sendingToMakala ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Newspaper className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{tr('Andalia Makala & Ongeza Vitu', 'Open in Makala & Edit')}</span>
                  </button>
                </div>

                {publishedResult && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                    <span className="font-semibold">
                      {tr(
                        `Imetumwa kikamilifu kwenye ${publishedResult.board}!`,
                        `Successfully published to ${publishedResult.board}!`
                      )}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigateBoard(publishedResult.board)}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#163A5F] hover:bg-emerald-100"
                      >
                        <span>{tr(`Nenda ${publishedResult.board}`, `View ${publishedResult.board}`)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPublishedTopic(publishedResult.topicId)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                      >
                        <span>{tr('Fungua Chapisho', 'Open Post')}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>

          {/* BLOCK 3: Download, Share & Auto-Fill Makala (Col 1 Row 2 on Desktop, Below Controls on Mobile) */}
          <div className="min-w-0 space-y-3 lg:col-span-5 lg:col-start-1 lg:row-start-2">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {mediaMode === 'video' && videoObjectUrl ? (
                <button
                  type="button"
                  disabled={exportingVideo}
                  onClick={() => void handleDownloadPosterVideo()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-extrabold text-[#082147] transition-colors hover:bg-amber-400 disabled:opacity-60 sm:col-span-2 sm:text-sm"
                >
                  {exportingVideo ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Film className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {exportingVideo
                      ? tr(`Inatayarisha Video (${videoExportProgress}%)...`, `Exporting Video (${videoExportProgress}%)...`)
                      : tr('Pakua Video ya Poster (MP4 / WebM)', 'Download Poster Video (MP4 / WebM)')}
                  </span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => void handleDownloadPoster()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 sm:text-sm"
              >
                <Download className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
                <span>
                  {tr(`Pakua Picha (${exportScale}x PNG)`, `Download ${exportScale}x PNG`)}
                </span>
              </button>

              <button
                type="button"
                disabled={sharing}
                onClick={() => void handleShareToSocial()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0E2640] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#163A5F] disabled:opacity-60 sm:text-sm"
              >
                {sharing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Share2 className="h-4 w-4 text-amber-400" aria-hidden="true" />
                )}
                <span>
                  {sharing
                    ? tr('Inaandaa...', 'Preparing...')
                    : tr('Shiriki Mitandaoni (Picha)', 'Share Poster Image')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyPosterImage()}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-100 sm:col-span-2 sm:text-sm"
              >
                {copiedImage ? (
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Clipboard className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />
                )}
                <span>
                  {copiedImage
                    ? tr('Picha Imenakiliwa — Paste Popote!', 'Image Copied — Paste Anywhere!')
                    : tr('Nakili Picha ya Poster (Paste WhatsApp / X)', 'Copy Poster PNG to Clipboard')}
                </span>
              </button>
              <button
                type="button"
                disabled={sendingToMakala}
                onClick={() => void handleSendToMakalaEditor()}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#B80000]/30 bg-red-50 px-4 py-2 text-xs font-bold text-[#B80000] transition-colors hover:bg-red-100 disabled:opacity-60 sm:col-span-2 sm:text-sm"
              >
                {sendingToMakala ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Newspaper className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {tr(
                    'Andika Makala na Taarifa Hizi (Jaza Automatic)',
                    'Write Makala Article With This Poster (Auto-Fill)'
                  )}
                </span>
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">
                  {tr('Shiriki Picha + Ujumbe wa Kisomi + Link:', 'Share Image + Editorial Caption + Link:')}
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label={tr('Urefu wa ujumbe', 'Caption length')}>
                  <button
                    type="button"
                    onClick={() => setShareCaptionLength('short')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      shareCaptionLength === 'short'
                        ? 'bg-[#0E2640] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tr('Mfupi', 'Short')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareCaptionLength('long')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      shareCaptionLength === 'long'
                        ? 'bg-[#0E2640] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tr('Mrefu', 'Long')}
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={sharing}
                  onClick={() => void handleOpenSocialShareModal()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1877F2] px-3 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-[#166FE5] disabled:opacity-60"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Facebook (Picha + Link)', 'Facebook (Image + Link)')}</span>
                </button>
                <a
                  href={buildShareModalHref(
                    'whatsapp',
                    buildSocialShareCaption(true, shareCaptionLength),
                    resolveActiveShareUrl()
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (navigator.clipboard?.writeText) {
                      void navigator.clipboard
                        .writeText(buildSocialShareCaption(true, shareCaptionLength))
                        .catch(() => {});
                    }
                  }}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  WhatsApp
                </a>
                <a
                  href={buildShareModalHref(
                    'x',
                    buildSocialShareCaption(false, 'short', 235),
                    resolveActiveShareUrl()
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                >
                  X
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyShareCaption()}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                >
                  {copiedCaption ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  )}
                  <span>{copiedCaption ? tr('Imenakiliwa', 'Copied') : tr('Nakili Ujumbe', 'Copy Caption')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {shareModalData.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tr('Shiriki Poster Mitandaoni', 'Share Studio Poster')}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <h3 className="truncate font-display text-sm font-extrabold text-[#0E2640]">
                  {tr('Shiriki Poster (Picha + Ujumbe + Link)', 'Share Poster (Image + Caption + Link)')}
                </h3>
                <p className="truncate text-[11px] text-slate-500">
                  {tr('Chagua ujumbe mfupi au mrefu wenye hashtags na link ya Malosha Forums.', 'Choose short or long editorial caption with hashtags and Malosha Forums link.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setShareModalData((prev) => {
                    if (prev.previewUrl) URL.revokeObjectURL(prev.previewUrl);
                    return { ...prev, open: false, previewUrl: '', blob: null };
                  })
                }
                className="inline-flex h-10 items-center rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                {tr('Funga', 'Close')}
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {shareModalData.previewUrl && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                  <img
                    src={shareModalData.previewUrl}
                    alt={headline || 'Malosha Studio Poster'}
                    className="mx-auto max-h-52 w-auto object-contain"
                  />
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Ujumbe wa Kisomi, Link & Hashtags (Hariri ukitaka)', 'Editorial Caption, Link & Hashtags (Editable)')}
                  </label>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label={tr('Chagua mtindo wa ujumbe', 'Select caption length')}>
                    <button
                      type="button"
                      onClick={() => handleSwitchShareModalCaptionLength('short')}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        shareModalData.captionLength === 'short'
                          ? 'bg-[#0E2640] text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-white/70'
                      }`}
                    >
                      {tr('Ujumbe Mfupi', 'Short')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchShareModalCaptionLength('long')}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        shareModalData.captionLength === 'long'
                          ? 'bg-[#0E2640] text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-white/70'
                      }`}
                    >
                      {tr('Ujumbe Mrefu', 'Long')}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={8}
                  value={shareModalData.caption}
                  onChange={(e) =>
                    setShareModalData((prev) => ({ ...prev, caption: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 focus:border-[#1877F2] focus:bg-white focus:outline-none"
                />
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>{tr(`${shareModalData.caption.length} herufi`, `${shareModalData.caption.length} chars`)}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareCaption(shareModalData.caption)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-bold text-[#0E2640] hover:bg-slate-50"
                  >
                    {copiedCaption ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    )}
                    <span>{copiedCaption ? tr('Imenakiliwa!', 'Copied!') : tr('Nakili Ujumbe', 'Copy Caption')}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleNativeShareWithImage()}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E2640] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[#163A5F]"
              >
                <Share2 className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>
                  {tr(
                    'Shiriki Picha + Maneno + Link (Chagua Facebook / Simu)',
                    'Share Poster File + Caption + Link'
                  )}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <a
                  href={buildShareModalHref('facebook', shareModalData.caption, shareModalData.shareUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (navigator.clipboard?.writeText) {
                      void navigator.clipboard.writeText(shareModalData.caption).catch(() => {});
                    }
                    onToast(
                      tr(
                        'Maneno + link vimenakiliwa! Paste kwenye Facebook.',
                        'Caption + link copied! Paste into Facebook.'
                      )
                    );
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1877F2] px-3 py-2 text-xs font-bold text-white hover:bg-[#166FE5]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Facebook</span>
                </a>
                <a
                  href={buildShareModalHref('whatsapp', shareModalData.caption, shareModalData.shareUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#075E54] px-3 py-2 text-xs font-bold text-white hover:bg-[#064E46]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={buildShareModalHref('x', shareModalData.caption, shareModalData.shareUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>X</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    if (!shareModalData.blob) return;
                    const url = URL.createObjectURL(shareModalData.blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = shareModalData.fileName;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
                    onToast(tr('Picha imepakuliwa!', 'Poster downloaded!'));
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
                  <span>{tr('Pakua PNG', 'Save PNG')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
