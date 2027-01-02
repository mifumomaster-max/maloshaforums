import { PrimaryBoard } from '../types';

export type PosterTemplateId =
  | 'poster_1'
  | 'poster_2'
  | 'bbc_card'
  | 'quote_editorial'
  | 'letter_family'
  | 'letter_official';

export type PosterMediaMode = 'image' | 'video';

export type PosterLayoutId =
  | 'bbc_classic'
  | 'portrait_transparent'
  | 'split_editorial'
  | 'diagonal_magazine'
  | 'framed_spotlight'
  | 'urgent_ticker'
  | 'social_quote_stage';

export type PosterAspect = '5:6' | '3:4' | '1:1' | '4:5' | '4:3' | '16:9';
export type HeadlineSize = 'small' | 'normal' | 'large' | 'xlarge';
export type FontStyleId =
  | 'sans'
  | 'montserrat'
  | 'oswald'
  | 'bebas'
  | 'anton'
  | 'space'
  | 'serif'
  | 'playfair'
  | 'merriweather'
  | 'cormorant'
  | 'lora'
  | 'caveat';
export type HeadlineAlign = 'left' | 'center' | 'right' | 'justify';
export type HeadlineBoxStyle =
  | 'classic'
  | 'highlight_strips'
  | 'double_rule'
  | 'quote_accent'
  | 'solid_accent'
  | 'pill_badge'
  | 'floating_shadow'
  | 'split_divider';
export type HeadlineLineSpacing = 'tight' | 'normal' | 'relaxed';
export type HeadlineTracking = 'tight' | 'normal' | 'wide';
export type SocialIconStyle = 'color' | 'white_circle';
export type MediaFilterPreset = 'none' | 'vivid' | 'cinema' | 'bw';
export type MediaFitMode = 'cover' | 'contain_blur' | 'contain_solid';
export type FactStampStyle = 'grunge_stamp' | 'solid_banner' | 'outline_box' | 'circular_seal';
export type ExportScale = 1 | 2;
export type PublishMode = 'image_only' | 'with_text';
export type XVerifyType = 'blue' | 'gold' | 'gray' | 'none';
export type XCardTheme = 'light' | 'dark' | 'dim';
export type StudioTabId = 'design' | 'media' | 'xcard' | 'stamp' | 'text' | 'publish';
export type SocialPlatformKey = 'x' | 'facebook' | 'instagram' | 'youtube' | 'whatsapp';
export type StampSealId = 'none' | 'verified' | 'exclusive' | 'breaking';
export type HeadlineBgMode = 'solid' | 'transparent';
export type TopHeadlineCardStyle =
  | 'solid_editorial'
  | 'glass_dark'
  | 'news_banner'
  | 'pill_floating'
  | 'accent_split'
  | 'minimal_clean';
export type PosterCardFrameMode = 'canva_light' | 'canva_dark' | 'canva_brand' | 'full_bleed';

export type LetterEmblemStyle = 'malosha_crest' | 'state_arms' | 'academic_seal' | 'none' | 'custom';
export type QuoteFrameShape = 'arch_br' | 'rounded_all' | 'circle' | 'square';
export type WatermarkPatternMode = 'center_emblem' | 'diagonal_repeat' | 'corner_subtle' | 'none';

export interface TopHeadlineCardConfig {
  enabled: boolean;
  style: TopHeadlineCardStyle;
  bgColor: string;
  textColor: string;
  accentColor: string;
  borderColor: string;
  opacityPct: number;
}

export interface FactStampConfig {
  enabled: boolean;
  text: string;
  subtitle: string;
  style: FactStampStyle;
  color: string;
  scalePct: number;
  rotationDeg: number;
  opacityPct: number;
  xPct: number;
  yPct: number;
}

export interface PosterPalette {
  id: string;
  nameSw: string;
  nameEn: string;
  topBarBg: string;
  topBarText: string;
  blockBg: string;
  blockText: string;
  ribbonBg: string;
  ribbonText: string;
  accentColor: string;
  cardSurfaceBg: string;
  headlineColor: string;
  subheadlineColor: string;
  footerBg: string;
  footerText: string;
  studioBgTop: string;
  studioBgBottom: string;
  promoBg: string;
  promoText: string;
}

export interface DocumentStudioConfig {
  paperBg: string;
  inkColor: string;
  accentColor: string;
  mutedColor: string;
  headerLine1: string;
  headerLine2: string;
  metaLeft: string;
  metaRight: string;
  subject: string;
  subjectUnderline: boolean;
  bodyText: string;
  closingPhrase: string;
  signatureText: string;
  signatureColor: string;
  signerName: string;
  signerTitle: string;
  emblemStyle: LetterEmblemStyle;
  showQr: boolean;
  qrValue: string;
  qrLabel: string;
  tricolorBar: boolean;
  tricolorColors: [string, string, string, string];
  socialHandlesText: string;
  quoteShape: QuoteFrameShape;
  watermarkMode: WatermarkPatternMode;
  watermarkText: string;
  watermarkOpacityPct: number;
  watermarkAngleDeg: number;
}

export interface TemplateSerializedCircle {
  id: string;
  blob: Blob | null;
  xPct: number;
  yPct: number;
  sizePct: number;
  borderWidth: number;
  borderColor: string;
  caption: string;
}

export interface TemplateSerializedXCard {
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
  xPct: number;
  yPct: number;
  widthPct: number;
  avatarBlob: Blob | null;
}

export interface TemplateSnapshotState {
  posterTemplate: PosterTemplateId;
  mediaMode: PosterMediaMode;
  activeTab: StudioTabId;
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
  bylineText: string;
  photoCredit: string;
  showOuterBorder: boolean;
  outerBorderColor: string;
  outerBorderWidth: number;
  mediaFilterPreset: MediaFilterPreset;
  mediaBrightness: number;
  mediaContrast: number;
  mediaSaturation: number;
  mediaFitMode: MediaFitMode;
  mediaFlipX: boolean;
  mediaVignette: number;
  exportScale: ExportScale;
  paletteId: string;
  colors: PosterPalette;
  showMonogram: boolean;
  monogramText: string;
  channelLabel: string;
  showVerifiedMasthead: boolean;
  stampSeal: StampSealId;
  showWatermarkMark: boolean;
  showHeaderBar: boolean;
  showLivePill: boolean;
  dateStamp: string;
  showRibbon: boolean;
  ribbonText: string;
  locationTag: string;
  headline: string;
  subheadline: string;
  headlineSize: HeadlineSize;
  scrimStrength: number;
  headlineBgMode: HeadlineBgMode;
  hideBottomHeadline: boolean;
  topHeadlineCard: TopHeadlineCardConfig;
  posterCardFrame: PosterCardFrameMode;
  posterFrameExplicit: boolean;
  textBackdropOpacity: number;
  circlesBehindText: boolean;
  footerLink: string;
  footerHandle: string;
  enabledSocials: SocialPlatformKey[];
  showResultsBanner: boolean;
  resultsPromoText: string;
  photoZoom: number;
  photoOffsetX: number;
  photoOffsetY: number;
  mainPhotoBlob: Blob | null;
  emblemBlob: Blob | null;
  signatureBlob: Blob | null;
  circles: TemplateSerializedCircle[];
  xCard: TemplateSerializedXCard;
  factStamp: FactStampConfig;
  docConfig: DocumentStudioConfig;
  dragModeEnabled: boolean;
  positionsLocked: boolean;
  publishBoard: PrimaryBoard;
  publishMode: PublishMode;
  postTitle: string;
  postBody: string;
  postTagsRaw: string;
  hasCustomPostTitle: boolean;
  hasCustomPostBody: boolean;
}

export const POSTER_TEMPLATE_CARDS: {
  id: PosterTemplateId;
  nameSw: string;
  nameEn: string;
  descSw: string;
  descEn: string;
  badgeSw: string;
}[] = [
  {
    id: 'poster_1',
    nameSw: 'Poster 1 · Studio ya Habari',
    nameEn: 'Poster 1 · News Studio',
    descSw: 'Miundo 7 ya BBC, Jarida & Tahadhari',
    descEn: '7 BBC, Magazine & Alert layouts',
    badgeSw: '7 Layouts',
  },
  {
    id: 'poster_2',
    nameSw: 'Poster 2 · Malosha Press Card',
    nameEn: 'Poster 2 · Malosha Press Card',
    descSw: 'Navy, kadi nyeupe & mstari wa dhahabu',
    descEn: 'Navy & gold press card',
    badgeSw: 'Press Card',
  },
  {
    id: 'bbc_card',
    nameSw: 'BBC News Swahili',
    nameEn: 'BBC News Swahili Card',
    descSw: 'Picha juu, mstari mwekundu, nyeusi chini & nembo ya BBC NEWS SWAHILI',
    descEn: 'Top photo, red divider, black headline box & boxed monogram footer',
    badgeSw: 'BBC Style',
  },
  {
    id: 'quote_editorial',
    nameSw: 'Poster 3 · Nukuu ya Kisasa',
    nameEn: 'Poster 3 · Editorial Quote',
    descSw: 'Picha ya safu ya kisomi & nukuu maridadi',
    descEn: 'Modern academic quote card',
    badgeSw: 'Kisasa',
  },
  {
    id: 'letter_family',
    nameSw: 'Barua 1 · Taasisi / Familia',
    nameEn: 'Letter 1 · Institutional Letterhead',
    descSw: 'Nembo ya duara, Kumb. Na., sahihi & QR',
    descEn: 'Circular seal, Ref No., signature & QR',
    badgeSw: 'Barua',
  },
  {
    id: 'letter_official',
    nameSw: 'Barua 2 · Taarifa Rasmi / Ikulu',
    nameEn: 'Letter 2 · Official Statement',
    descSw: 'Mstari wa rangi 3, anwani, sahihi, QR & mitandao',
    descEn: 'Formal letterhead, tricolor rule, QR & handles',
    badgeSw: 'Rasmi',
  },
];

export const QUOTE_EDITORIAL_THEMES: {
  id: string;
  labelSw: string;
  paperBg: string;
  accentColor: string;
  inkColor: string;
  mutedColor: string;
}[] = [
  {
    id: 'sand_academic',
    labelSw: 'Mchanga (Kisomi)',
    paperBg: '#DFD5C8',
    accentColor: '#0A254E',
    inkColor: '#111827',
    mutedColor: '#374151',
  },
  {
    id: 'alabaster_linen',
    labelSw: 'Alabaster Laini',
    paperBg: '#F6F2EA',
    accentColor: '#1E3A8A',
    inkColor: '#1C1917',
    mutedColor: '#57534E',
  },
  {
    id: 'oxford_slate',
    labelSw: 'Oxford Usiku',
    paperBg: '#111827',
    accentColor: '#F59E0B',
    inkColor: '#F8FAFC',
    mutedColor: '#CBD5E1',
  },
  {
    id: 'forest_archive',
    labelSw: 'Kijani ya Taasisi',
    paperBg: '#E6ECE6',
    accentColor: '#064E3B',
    inkColor: '#0F172A',
    mutedColor: '#334155',
  },
  {
    id: 'deep_navy_gold',
    labelSw: 'Navy Kifahari',
    paperBg: '#082147',
    accentColor: '#FACC15',
    inkColor: '#FFFFFF',
    mutedColor: '#CBD5E1',
  },
];

export const LETTER_INK_THEMES: {
  id: string;
  labelSw: string;
  paperBg: string;
  accentColor: string;
  inkColor: string;
  signatureColor: string;
}[] = [
  {
    id: 'classic_navy',
    labelSw: 'Navy & Wino Buluu',
    paperBg: '#FFFFFF',
    accentColor: '#0A3678',
    inkColor: '#111827',
    signatureColor: '#1D4ED8',
  },
  {
    id: 'archival_cream',
    labelSw: 'Karatasi ya Cream',
    paperBg: '#FBF9F5',
    accentColor: '#1C1917',
    inkColor: '#1C1917',
    signatureColor: '#1E3A8A',
  },
  {
    id: 'emerald_state',
    labelSw: 'Kijani Rasmi',
    paperBg: '#FFFFFF',
    accentColor: '#065F46',
    inkColor: '#0F172A',
    signatureColor: '#0F4C81',
  },
  {
    id: 'crimson_seal',
    labelSw: 'Muhuri Mwekundu',
    paperBg: '#FFFFFF',
    accentColor: '#8B0000',
    inkColor: '#111827',
    signatureColor: '#1E40AF',
  },
];

export const DEFAULT_FACT_STAMP: FactStampConfig = {
  enabled: false,
  text: 'FAKE',
  subtitle: 'TAARIFA YA UONGO',
  style: 'grunge_stamp',
  color: '#DC2626',
  scalePct: 110,
  rotationDeg: -14,
  opacityPct: 95,
  xPct: 50,
  yPct: 38,
};

export const DEFAULT_TOP_HEADLINE_CARD: TopHeadlineCardConfig = {
  enabled: false,
  style: 'solid_editorial',
  bgColor: '#082147',
  textColor: '#FFFFFF',
  accentColor: '#F5A623',
  borderColor: '#F5A623',
  opacityPct: 96,
};

export const PALETTE_PRESETS: PosterPalette[] = [
  {
    id: 'bbc_crimson',
    nameSw: 'BBC Nyekundu',
    nameEn: 'BBC Crimson',
    topBarBg: '#BB1919',
    topBarText: '#FFFFFF',
    blockBg: '#FFFFFF',
    blockText: '#111827',
    ribbonBg: '#DC2626',
    ribbonText: '#FFFFFF',
    accentColor: '#FACC15',
    cardSurfaceBg: '#0B1220',
    headlineColor: '#FFFFFF',
    subheadlineColor: '#E2E8F0',
    footerBg: '#090D16',
    footerText: '#F8FAFC',
    studioBgTop: '#450A0A',
    studioBgBottom: '#090D16',
    promoBg: '#141B2D',
    promoText: '#FACC15',
  },
  {
    id: 'malosha_press_navy',
    nameSw: 'Malosha Press (Navy & Gold)',
    nameEn: 'Malosha Press (Navy & Gold)',
    topBarBg: '#082147',
    topBarText: '#FFFFFF',
    blockBg: '#F5A623',
    blockText: '#082147',
    ribbonBg: '#F5A623',
    ribbonText: '#FFFFFF',
    accentColor: '#F5A623',
    cardSurfaceBg: '#FFFFFF',
    headlineColor: '#0F172A',
    subheadlineColor: '#475569',
    footerBg: '#082147',
    footerText: '#FFFFFF',
    studioBgTop: '#0B2B5C',
    studioBgBottom: '#061633',
    promoBg: '#05152E',
    promoText: '#FACC15',
  },
  {
    id: 'malosha_navy',
    nameSw: 'Malosha Buluu',
    nameEn: 'Malosha Navy',
    topBarBg: '#0E2640',
    topBarText: '#FFFFFF',
    blockBg: '#F59E0B',
    blockText: '#0E2640',
    ribbonBg: '#D97706',
    ribbonText: '#FFFFFF',
    accentColor: '#38BDF8',
    cardSurfaceBg: '#091A2E',
    headlineColor: '#FFFFFF',
    subheadlineColor: '#CBD5E1',
    footerBg: '#071422',
    footerText: '#F8FAFC',
    studioBgTop: '#163A5F',
    studioBgBottom: '#071422',
    promoBg: '#0F2E4D',
    promoText: '#FBBF24',
  },
  {
    id: 'clean_broadsheet',
    nameSw: 'Nyeupe Safi',
    nameEn: 'Crisp White',
    topBarBg: '#BB1919',
    topBarText: '#FFFFFF',
    blockBg: '#FFFFFF',
    blockText: '#111827',
    ribbonBg: '#BB1919',
    ribbonText: '#FFFFFF',
    accentColor: '#1D4ED8',
    cardSurfaceBg: '#FFFFFF',
    headlineColor: '#0F172A',
    subheadlineColor: '#475569',
    footerBg: '#0F172A',
    footerText: '#FFFFFF',
    studioBgTop: '#E2E8F0',
    studioBgBottom: '#CBD5E1',
    promoBg: '#1E293B',
    promoText: '#FDE047',
  },
  {
    id: 'emerald_civic',
    nameSw: 'Kijani Kijanja',
    nameEn: 'Emerald Press',
    topBarBg: '#064E3B',
    topBarText: '#FFFFFF',
    blockBg: '#A7F3D0',
    blockText: '#064E3B',
    ribbonBg: '#059669',
    ribbonText: '#FFFFFF',
    accentColor: '#FDE047',
    cardSurfaceBg: '#022C22',
    headlineColor: '#FFFFFF',
    subheadlineColor: '#D1FAE5',
    footerBg: '#02221A',
    footerText: '#ECFDF5',
    studioBgTop: '#065F46',
    studioBgBottom: '#02221A',
    promoBg: '#064E3B',
    promoText: '#6EE7B7',
  },
  {
    id: 'midnight_obsidian',
    nameSw: 'Usiku (Obsidian)',
    nameEn: 'Midnight Dark',
    topBarBg: '#111827',
    topBarText: '#FFFFFF',
    blockBg: '#1D9BF0',
    blockText: '#FFFFFF',
    ribbonBg: '#1D9BF0',
    ribbonText: '#FFFFFF',
    accentColor: '#38BDF8',
    cardSurfaceBg: '#090D16',
    headlineColor: '#F8FAFC',
    subheadlineColor: '#94A3B8',
    footerBg: '#030712',
    footerText: '#F8FAFC',
    studioBgTop: '#1E293B',
    studioBgBottom: '#030712',
    promoBg: '#0F172A',
    promoText: '#38BDF8',
  },
  {
    id: 'royal_indigo',
    nameSw: 'Zambarau Royal',
    nameEn: 'Royal Indigo',
    topBarBg: '#311042',
    topBarText: '#FFFFFF',
    blockBg: '#F43F5E',
    blockText: '#FFFFFF',
    ribbonBg: '#E11D48',
    ribbonText: '#FFFFFF',
    accentColor: '#FBBF24',
    cardSurfaceBg: '#1E092B',
    headlineColor: '#FFFFFF',
    subheadlineColor: '#E9D5FF',
    footerBg: '#14051D',
    footerText: '#FAF5FF',
    studioBgTop: '#4C1D95',
    studioBgBottom: '#14051D',
    promoBg: '#2E1065',
    promoText: '#FDE047',
  },
  {
    id: 'warm_cream_press',
    nameSw: 'Gazeti (Cream)',
    nameEn: 'Print Cream',
    topBarBg: '#1C1917',
    topBarText: '#FAFAF9',
    blockBg: '#EA580C',
    blockText: '#FFFFFF',
    ribbonBg: '#C2410C',
    ribbonText: '#FFFFFF',
    accentColor: '#EA580C',
    cardSurfaceBg: '#FAF7F2',
    headlineColor: '#1C1917',
    subheadlineColor: '#57534E',
    footerBg: '#1C1917',
    footerText: '#FAFAF9',
    studioBgTop: '#E7E5E4',
    studioBgBottom: '#D6D3D1',
    promoBg: '#292524',
    promoText: '#FDBA74',
  },
  {
    id: 'gold_sport',
    nameSw: 'Dhahabu Michezo',
    nameEn: 'Gold Sports',
    topBarBg: '#18181B',
    topBarText: '#FFFFFF',
    blockBg: '#EAB308',
    blockText: '#18181B',
    ribbonBg: '#CA8A04',
    ribbonText: '#FFFFFF',
    accentColor: '#FACC15',
    cardSurfaceBg: '#18181B',
    headlineColor: '#FFFFFF',
    subheadlineColor: '#D4D4D8',
    footerBg: '#09090B',
    footerText: '#FAFAFA',
    studioBgTop: '#3F3F46',
    studioBgBottom: '#09090B',
    promoBg: '#27272A',
    promoText: '#FACC15',
  },
];

export function getFormattedTodayStamp(): string {
  try {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
  } catch {
    return 'LEO';
  }
}

export function getFormattedSwahiliTodayStamp(): string {
  try {
    const d = new Date();
    const day = d.getDate();
    const months = [
      'Januari',
      'Februari',
      'Machi',
      'Aprili',
      'Mei',
      'Juni',
      'Julai',
      'Agosti',
      'Septemba',
      'Oktoba',
      'Novemba',
      'Desemba',
    ];
    return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
  } catch {
    return '3 Desemba 2026';
  }
}

export function getFormattedXTimeStamp(): string {
  try {
    const d = new Date();
    const hours = d.getHours();
    const mins = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const h12 = hours % 12 || 12;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${h12}:${mins} ${ampm} · ${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  } catch {
    return '10:30 AM · Leo';
  }
}

export function isDocumentLetterTemplate(id: PosterTemplateId): boolean {
  return id === 'letter_family' || id === 'letter_official';
}

export function isDocumentOrQuoteTemplate(id: PosterTemplateId): boolean {
  return id === 'quote_editorial' || id === 'letter_family' || id === 'letter_official';
}

function makeDefaultXCard(body?: string): TemplateSerializedXCard {
  return {
    enabled: false,
    theme: 'light',
    displayName: 'Malosha Official',
    handle: '@maloshaforums',
    verifyType: 'blue',
    body:
      body ||
      'Tunahakikisha taarifa sahihi, majadiliano huru na matokeo ya uhakika yanawafikia wananchi wote kwa wakati kupitia mfumo wetu.',
    timestamp: getFormattedXTimeStamp(),
    showMetrics: true,
    replies: '148',
    reposts: '620',
    likes: '3.4K',
    views: '89K',
    xPct: 50,
    yPct: 40,
    widthPct: 76,
    avatarBlob: null,
  };
}

function makeDefaultDocConfig(id: PosterTemplateId): DocumentStudioConfig {
  const swToday = getFormattedSwahiliTodayStamp();
  if (id === 'letter_family') {
    return {
      paperBg: '#FFFFFF',
      inkColor: '#111827',
      accentColor: '#0A3678',
      mutedColor: '#475569',
      headerLine1: 'MALOSHA FAMILY',
      headerLine2: 'Anuani: S.L.P 452, Malosha Forums, Tanzania',
      metaLeft: 'Kumb. Na. MF/ADM/2026/08',
      metaRight: swToday,
      subject: 'YAH: OMBI LA MCHANGO WA KUSAIDIA\nSHUGHULI ZA KILIMO NYUMBANI',
      subjectUnderline: true,
      bodyText:
        'Ndugu zangu, kaka na dada zangu, Napenda kuwataarifu kuwa Mzee ameomba msaada wetu kwa ajili ya kugharamia na kuwezesha shughuli za kilimo nyumbani. Kutokana na ombi hilo, napenda kupendekeza kila mmoja wetu achangie kiasi cha Tsh 10,000 ili tuweze kukusanya fedha hizo kwa pamoja na kumtumia Mzee kwa ajili ya shughuli husika. Ninaamini kuwa tukishirikiana, hata kwa kiasi kidogo, tunaweza kutoa msaada wenye maana. Huu ni wakati wa kuonyesha upendo, mshikamano na wajibu wetu kama familia.\n\nNaomba kila mmoja wetu alichukulie jambo hili kwa uzito na tushirikiane kukamilisha zoezi hili kwa wakati. Ushirikiano wetu ndiyo nguvu ya familia yetu. Asanteni kwa ushirikiano wenu. Tujitahidi kutoa kufikia Jumatatu tuwasilishe mchango wetu.',
      closingPhrase: 'Wako katika ujenzi wa Taifa,',
      signatureText: 'David Malosha',
      signatureColor: '#1D4ED8',
      signerName: 'DAVID MALOSHA AMOS',
      signerTitle: 'MKURUGENZI MKUU WA MRS',
      emblemStyle: 'malosha_crest',
      showQr: true,
      qrValue: 'https://maloshaforums.web.app/verify/MF-ADM-2026-08',
      qrLabel: 'SCAN TO VERIFY',
      tricolorBar: false,
      tricolorColors: ['#15803D', '#EAB308', '#0284C7', '#1E3A8A'],
      socialHandlesText: '',
      quoteShape: 'arch_br',
      watermarkMode: 'center_emblem',
      watermarkText: 'MALOSHA FAMILY OFFICIAL',
      watermarkOpacityPct: 8,
      watermarkAngleDeg: -26,
    };
  }

  if (id === 'letter_official') {
    return {
      paperBg: '#FFFFFF',
      inkColor: '#0F172A',
      accentColor: '#0A3678',
      mutedColor: '#475569',
      headerLine1: 'JAMHURI YA MUUNGANO WA TANZANIA',
      headerLine2: 'KURUGENZI YA MAWASILIANO YA RAIS, IKULU',
      metaLeft: `Dar es Salaam\n${swToday}`,
      metaRight: 'Baruapepe: press@maloshaforums.com',
      subject: 'TAARIFA KWA UMMA',
      subjectUnderline: false,
      bodyText:
        'Kurugenzi ya Mawasiliano inapenda kuutaarifu umma kuhusu utekelezaji wa mpango mpya wa maboresho ya huduma za kijamii, elimu na mawasiliano ya kidijitali katika ngazi zote kuanzia mwezi huu.\n\nMpango huu unalenga kuimarisha uwazi, kurahisisha upatikanaji wa taarifa sahihi kwa wananchi wote kwa wakati na kuhamasisha ushirikiano endelevu baina ya taasisi na jamii.\n\nAidha, wadau wote wanaombwa kuendelea kufuatilia taarifa rasmi kupitia vyanzo vilivyoidhinishwa na kushiriki katika mijadala yenye tija kwa maendeleo ya Taifa letu.',
      closingPhrase: '',
      signatureText: 'B. Machumu',
      signatureColor: '#1D4ED8',
      signerName: 'Bakari S. Machumu',
      signerTitle: 'Mkurugenzi wa Mawasiliano Rasmi',
      emblemStyle: 'state_arms',
      showQr: true,
      qrValue: 'https://maloshaforums.web.app/taarifa-rasmi',
      qrLabel: 'SCAN TO VERIFY',
      tricolorBar: true,
      tricolorColors: ['#15803D', '#FACC15', '#1E293B', '#0284C7'],
      socialHandlesText:
        'Malosha_Mawasiliano / malosha_rasmi /\nMalosha_Tanzania / Malosha Forums',
      quoteShape: 'arch_br',
      watermarkMode: 'center_emblem',
      watermarkText: 'TAARIFA RASMI · MALOSHA',
      watermarkOpacityPct: 7,
      watermarkAngleDeg: -28,
    };
  }

  if (id === 'quote_editorial') {
    return {
      paperBg: '#DFD5C8',
      inkColor: '#111827',
      accentColor: '#0A254E',
      mutedColor: '#374151',
      headerLine1: 'MALOSHA PRESS',
      headerLine2: 'UCHAMBUZI WA KISOMI',
      metaLeft: 'AFRIKA MASHARIKI',
      metaRight: swToday,
      subject: 'Nukuu ya Siku',
      subjectUnderline: false,
      bodyText: '',
      closingPhrase: '',
      signatureText: '',
      signatureColor: '#0A254E',
      signerName: 'Mheshimiwa Kiongozi',
      signerTitle: 'Mhadhiri & Mchambuzi wa Sera',
      emblemStyle: 'none',
      showQr: false,
      qrValue: 'https://maloshaforums.web.app',
      qrLabel: 'SCAN TO VERIFY',
      tricolorBar: false,
      tricolorColors: ['#15803D', '#EAB308', '#0284C7', '#1E3A8A'],
      socialHandlesText: '@maloshaforums',
      quoteShape: 'arch_br',
      watermarkMode: 'corner_subtle',
      watermarkText: 'MALOSHA PRESS',
      watermarkOpacityPct: 16,
      watermarkAngleDeg: -24,
    };
  }

  return {
    paperBg: '#FFFFFF',
    inkColor: '#111827',
    accentColor: '#0A3678',
    mutedColor: '#475569',
    headerLine1: 'MALOSHA FORUMS',
    headerLine2: 'Tanzania',
    metaLeft: swToday,
    metaRight: 'maloshaforums.com',
    subject: 'TAARIFA RASMI',
    subjectUnderline: false,
    bodyText: '',
    closingPhrase: 'Wako katika ujenzi wa Taifa,',
    signatureText: 'Malosha',
    signatureColor: '#1D4ED8',
    signerName: 'Mhariri Mkuu',
    signerTitle: 'Malosha Forums',
    emblemStyle: 'malosha_crest',
    showQr: false,
    qrValue: 'https://maloshaforums.web.app',
    qrLabel: 'SCAN TO VERIFY',
    tricolorBar: false,
    tricolorColors: ['#15803D', '#EAB308', '#0284C7', '#1E3A8A'],
    socialHandlesText: '',
    quoteShape: 'arch_br',
    watermarkMode: 'corner_subtle',
    watermarkText: 'MALOSHA FORUMS',
    watermarkOpacityPct: 15,
    watermarkAngleDeg: -24,
  };
}

export function createDefaultTemplateState(templateId: PosterTemplateId): TemplateSnapshotState {
  const swToday = getFormattedSwahiliTodayStamp();
  const base: TemplateSnapshotState = {
    posterTemplate: templateId,
    mediaMode: 'image',
    activeTab: 'design',
    layoutId: 'bbc_classic',
    aspect: '5:6',
    fontStyle: 'sans',
    headlineAlign: 'left',
    headlineStyle: 'classic',
    headlineItalic: false,
    headlineFirstLineAccent: false,
    headlineLineSpacing: 'normal',
    headlineLetterSpacing: 'normal',
    headlineTextShadow: false,
    headlineUppercase: false,
    mastheadUppercase: true,
    socialIconStyle: 'color',
    bylineText: '',
    photoCredit: '',
    showOuterBorder: false,
    outerBorderColor: '#F5A623',
    outerBorderWidth: 6,
    mediaFilterPreset: 'none',
    mediaBrightness: 100,
    mediaContrast: 100,
    mediaSaturation: 100,
    mediaFitMode: 'cover',
    mediaFlipX: false,
    mediaVignette: 0,
    exportScale: 1,
    paletteId: 'bbc_crimson',
    colors: PALETTE_PRESETS[0],
    showMonogram: true,
    monogramText: 'MLS',
    channelLabel: 'MALOSHA FORUMS',
    showVerifiedMasthead: true,
    stampSeal: 'none',
    showWatermarkMark: false,
    showHeaderBar: true,
    showLivePill: true,
    dateStamp: getFormattedTodayStamp(),
    showRibbon: true,
    ribbonText: 'BREAKING NEWS',
    locationTag: 'TANZANIA',
    headline: 'Taarifa Muhimu: Fursa Mpya za Kidijitali na Elimu kwa Vijana Zazinduliwa Rasmi',
    subheadline: 'Fuata uchambuzi kamili na majadiliano ya wadau moja kwa moja ndani ya jukwaa.',
    headlineSize: 'normal',
    scrimStrength: 44,
    headlineBgMode: 'solid',
    hideBottomHeadline: false,
    topHeadlineCard: { ...DEFAULT_TOP_HEADLINE_CARD },
    posterCardFrame: 'full_bleed',
    posterFrameExplicit: false,
    textBackdropOpacity: 0,
    circlesBehindText: false,
    footerLink: 'https://maloshaforums.web.app',
    footerHandle: '',
    enabledSocials: ['x', 'facebook', 'instagram', 'youtube', 'whatsapp'],
    showResultsBanner: true,
    resultsPromoText: 'Powered by Malosha Results System — Mfumo wa Matokeo Mtandaoni',
    photoZoom: 1,
    photoOffsetX: 0,
    photoOffsetY: 0,
    mainPhotoBlob: null,
    emblemBlob: null,
    signatureBlob: null,
    circles: [],
    xCard: makeDefaultXCard(),
    factStamp: { ...DEFAULT_FACT_STAMP },
    docConfig: makeDefaultDocConfig(templateId),
    dragModeEnabled: true,
    positionsLocked: false,
    publishBoard: 'Kijiweni',
    publishMode: 'with_text',
    postTitle: '',
    postBody: '',
    postTagsRaw: 'habari, malosha',
    hasCustomPostTitle: false,
    hasCustomPostBody: false,
  };

  if (templateId === 'poster_2') {
    const pressNavy =
      PALETTE_PRESETS.find((p) => p.id === 'malosha_press_navy') || PALETTE_PRESETS[1];
    return {
      ...base,
      posterTemplate: 'poster_2',
      paletteId: pressNavy.id,
      colors: pressNavy,
      aspect: '5:6',
      fontStyle: 'sans',
      headlineAlign: 'center',
      headlineUppercase: true,
      mastheadUppercase: false,
      socialIconStyle: 'white_circle',
      enabledSocials: ['facebook', 'instagram', 'x'],
      showMonogram: false,
      showLivePill: false,
      showVerifiedMasthead: false,
      showHeaderBar: true,
      showRibbon: true,
      ribbonText: 'HABARI',
      locationTag: 'Pwani, Tanzania',
      dateStamp: swToday,
      channelLabel: 'maloshaforums.com',
      footerLink: 'maloshaforums.com',
      showResultsBanner: false,
      headline: 'RAIS SAMIA AZINDUA MRADI MKUBWA WA MAJI MKURANGA LEO',
      subheadline: '',
    };
  }

  if (templateId === 'bbc_card') {
    const bbcPalette: PosterPalette = {
      id: 'bbc_swahili_exact',
      nameSw: 'BBC News Swahili',
      nameEn: 'BBC News Swahili',
      topBarBg: '#000000',
      topBarText: '#FFFFFF',
      blockBg: '#000000',
      blockText: '#FFFFFF',
      ribbonBg: '#CC0000',
      ribbonText: '#FFFFFF',
      accentColor: '#CC0000',
      cardSurfaceBg: '#000000',
      headlineColor: '#FFFFFF',
      subheadlineColor: '#FFFFFF',
      footerBg: '#000000',
      footerText: '#FFFFFF',
      studioBgTop: '#000000',
      studioBgBottom: '#000000',
      promoBg: '#CC0000',
      promoText: '#FFFFFF',
    };
    return {
      ...base,
      posterTemplate: 'bbc_card',
      paletteId: bbcPalette.id,
      colors: bbcPalette,
      aspect: '1:1',
      fontStyle: 'sans',
      headlineAlign: 'center',
      headlineSize: 'large',
      headlineLineSpacing: 'normal',
      headlineUppercase: false,
      headlineTextShadow: false,
      mastheadUppercase: true,
      showHeaderBar: false,
      showMonogram: true,
      monogramText: 'BBC',
      channelLabel: 'NEWS',
      footerHandle: 'SWAHILI',
      footerLink: '',
      photoCredit: 'BLOOMBERG VIA GETTY',
      showLivePill: false,
      showVerifiedMasthead: false,
      showRibbon: false,
      showResultsBanner: false,
      showWatermarkMark: false,
      showOuterBorder: false,
      enabledSocials: [],
      headline: 'Mfahamu Saeed Jalili aliyeuawa Iran ni nani',
      subheadline: '',
      bylineText: '',
      locationTag: '',
      dateStamp: '',
    };
  }

  if (templateId === 'quote_editorial') {
    return {
      ...base,
      posterTemplate: 'quote_editorial',
      aspect: '4:5',
      fontStyle: 'sans',
      headlineAlign: 'left',
      headlineSize: 'normal',
      headlineLineSpacing: 'relaxed',
      mastheadUppercase: true,
      showHeaderBar: true,
      showMonogram: false,
      showLivePill: false,
      showVerifiedMasthead: false,
      showRibbon: false,
      showResultsBanner: false,
      showWatermarkMark: true,
      channelLabel: 'MALOSHA PRESS',
      locationTag: 'AFRIKA MASHARIKI',
      dateStamp: swToday,
      headline:
        'Elimu ya kisasa na teknolojia bunifu ndiyo msingi thabiti wa kujenga uchumi imara na ajira endelevu kwa vizazi vijavyo.',
      subheadline: 'Mhadhiri & Mchambuzi wa Sera',
      bylineText: 'Dkt. Amani K. Juma',
      footerLink: 'maloshaforums.com',
      enabledSocials: ['x', 'facebook', 'instagram'],
      socialIconStyle: 'color',
      postTagsRaw: 'nukuu, maoni, malosha',
    };
  }

  if (templateId === 'letter_family') {
    return {
      ...base,
      posterTemplate: 'letter_family',
      aspect: '3:4',
      fontStyle: 'lora',
      headlineAlign: 'justify',
      headlineSize: 'normal',
      headlineLineSpacing: 'relaxed',
      showHeaderBar: true,
      showMonogram: false,
      showLivePill: false,
      showVerifiedMasthead: false,
      showRibbon: false,
      showResultsBanner: false,
      showWatermarkMark: true,
      channelLabel: 'MALOSHA FAMILY',
      dateStamp: swToday,
      headline: 'YAH: OMBI LA MCHANGO WA KUSAIDIA SHUGHULI ZA KILIMO NYUMBANI',
      subheadline: 'Barua Rasmi · Kumb. Na. MF/ADM/2026/08',
      footerLink: 'https://maloshaforums.web.app',
      enabledSocials: [],
      postTagsRaw: 'barua, taarifa, malosha',
    };
  }

  if (templateId === 'letter_official') {
    return {
      ...base,
      posterTemplate: 'letter_official',
      aspect: '3:4',
      fontStyle: 'merriweather',
      headlineAlign: 'justify',
      headlineSize: 'normal',
      headlineLineSpacing: 'relaxed',
      showHeaderBar: true,
      showMonogram: false,
      showLivePill: false,
      showVerifiedMasthead: false,
      showRibbon: false,
      showResultsBanner: false,
      showWatermarkMark: true,
      channelLabel: 'JAMHURI YA MUUNGANO WA TANZANIA',
      dateStamp: swToday,
      headline: 'TAARIFA KWA UMMA',
      subheadline: 'Kurugenzi ya Mawasiliano Rasmi',
      footerLink: 'https://maloshaforums.web.app',
      enabledSocials: ['facebook', 'instagram', 'x', 'youtube'],
      socialIconStyle: 'color',
      postTagsRaw: 'taarifa, barua-rasmi, malosha',
    };
  }

  return base;
}

export function createAllDefaultTemplatesMap(): Record<PosterTemplateId, TemplateSnapshotState> {
  return {
    poster_1: createDefaultTemplateState('poster_1'),
    poster_2: createDefaultTemplateState('poster_2'),
    bbc_card: createDefaultTemplateState('bbc_card'),
    quote_editorial: createDefaultTemplateState('quote_editorial'),
    letter_family: createDefaultTemplateState('letter_family'),
    letter_official: createDefaultTemplateState('letter_official'),
  };
}
