import {
  KijiweniAccentBorderStyle,
  KijiweniActionBarStyle,
  KijiweniAlbumDefaultMode,
  KijiweniAppearanceSettings,
  KijiweniCardSurfaceTheme,
  KijiweniFeedMarginSize,
  KijiweniFeedMixStrategy,
  KijiweniImageBackdropStyle,
  KijiweniImageCornerStyle,
  KijiweniImageFitPresentation,
  KijiweniImageHeightPreset,
  KijiweniPostCardRadius,
  KijiweniPostDensity,
  KijiweniPostGapSize,
  KijiweniPostTypographyScale,
} from '../types';

export const KIJIWENI_APPEARANCE_CACHE_KEY = 'malosha_kijiweni_appearance_cache_v2';

export const DEFAULT_KIJIWENI_APPEARANCE: KijiweniAppearanceSettings = {
  enabled: true,
  presetId: 'modern_balanced',
  moveMobileNavUnderHeader: false,
  fullScreenFeed: false,
  imageHeightPreset: 'medium',
  imageBackdropStyle: 'blur_ambience',
  imageCornerStyle: 'none',
  imageFitPresentation: 'full_width_balanced',
  albumDefaultMode: 'slide',
  albumAutoSlide: true,
  feedHorizontalMargin: 'micro',
  postGapSize: 'balanced',
  postCardRadius: 'lg',
  cardSurfaceTheme: 'pure_white',
  accentBorderStyle: 'shadow_float',
  postDensity: 'medium',
  actionBarStyle: 'colored_modern',
  showReadingBadge: true,
  showCategoryPill: true,
  scholarlyEditorialMode: true,
  postTypographyScale: 'scholarly',
  customFeedMixingEnabled: false,
  freshPostPinMinutes: 30,
  feedMixStrategy: 'default_zigzag',
  feedMixBatchSize: 3,
  updatedBy: '',
  updatedAt: null,
};

export interface KijiweniAppearancePreset {
  id: string;
  labelSw: string;
  labelEn: string;
  descSw: string;
  descEn: string;
  swatchBg: string;
  swatchAccent: string;
  settings: Partial<KijiweniAppearanceSettings>;
}

export const KIJIWENI_APPEARANCE_PRESETS: KijiweniAppearancePreset[] = [
  {
    id: 'scholarly_journal',
    labelSw: 'Kisomi & Kitaalamu (Card Safi)',
    labelEn: 'Scholarly Editorial (Card)',
    descSw: 'Post zinakaa kama card zenye nafasi kidogo kulia na kushoto, kona laini na picha zinazojaa upana wa card.',
    descEn: 'Authoritative scholarly cards with clean side breathing room, soft corners, and full-width card media.',
    swatchBg: '#F4F7FB',
    swatchAccent: '#0E2640',
    settings: {
      enabled: true,
      presetId: 'scholarly_journal',
      imageHeightPreset: 'medium',
      imageBackdropStyle: 'soft_slate',
      imageCornerStyle: 'none',
      imageFitPresentation: 'full_width_balanced',
      albumDefaultMode: 'slide',
      albumAutoSlide: true,
      feedHorizontalMargin: 'micro',
      postGapSize: 'balanced',
      postCardRadius: 'lg',
      cardSurfaceTheme: 'pure_white',
      accentBorderStyle: 'shadow_float',
      postDensity: 'medium',
      actionBarStyle: 'minimal_split',
      showReadingBadge: true,
      showCategoryPill: true,
      scholarlyEditorialMode: true,
      postTypographyScale: 'scholarly',
    },
  },
  {
    id: 'full_width_posters',
    labelSw: 'Poster Ndani ya Card (Urefu wa Kati)',
    labelEn: 'Balanced Poster Cards',
    descSw: 'Kila post inaonekana kama card yenye nafasi ndogo pembeni na picha inajaa upana wa card bila kujikata.',
    descEn: 'Clean cards with subtle side margins and full-width card media at balanced height.',
    swatchBg: '#EEF4FB',
    swatchAccent: '#0B3B6E',
    settings: {
      enabled: true,
      presetId: 'full_width_posters',
      imageHeightPreset: 'medium',
      imageBackdropStyle: 'soft_slate',
      imageCornerStyle: 'none',
      imageFitPresentation: 'full_width_balanced',
      albumDefaultMode: 'slide',
      albumAutoSlide: true,
      feedHorizontalMargin: 'micro',
      postGapSize: 'balanced',
      postCardRadius: 'lg',
      cardSurfaceTheme: 'pure_white',
      accentBorderStyle: 'shadow_float',
      postDensity: 'compact',
      actionBarStyle: 'colored_modern',
      showReadingBadge: true,
      showCategoryPill: true,
    },
  },
  {
    id: 'modern_balanced',
    labelSw: 'Kisasa Balanced (Kati)',
    labelEn: 'Modern Balanced',
    descSw: 'Post fupi kiasi, picha halisi zenye ukungu laini pembeni na nafasi ndogo safi.',
    descEn: 'Balanced height, crisp uncropped photos with ambient backdrop and micro margins.',
    swatchBg: '#F8FAFC',
    swatchAccent: '#1D4E89',
    settings: {
      ...DEFAULT_KIJIWENI_APPEARANCE,
      presetId: 'modern_balanced',
    },
  },
  {
    id: 'editorial_compact',
    labelSw: 'Compact Safi (Fupi)',
    labelEn: 'Editorial Compact',
    descSw: 'Punguza urefu wa post haraka, maandishi mafupi, na msatari wa kisasa wa juuni.',
    descEn: 'Shorter posts, compact typography, top accent line, fast scrolling.',
    swatchBg: '#FAF8F3',
    swatchAccent: '#B45309',
    settings: {
      enabled: true,
      presetId: 'editorial_compact',
      imageHeightPreset: 'compact',
      imageBackdropStyle: 'soft_slate',
      imageCornerStyle: 'sm',
      imageFitPresentation: 'gallery_padding',
      albumDefaultMode: 'slide',
      albumAutoSlide: true,
      feedHorizontalMargin: 'micro',
      postGapSize: 'tight',
      postCardRadius: 'md',
      cardSurfaceTheme: 'warm_paper',
      accentBorderStyle: 'top_stripe',
      postDensity: 'compact',
      actionBarStyle: 'tinted_pills',
      showReadingBadge: true,
      showCategoryPill: true,
    },
  },
  {
    id: 'cinema_showcase',
    labelSw: 'Cinema & Ukungu',
    labelEn: 'Cinema Showcase',
    descSw: 'Muonekano wa sinema wenye frame ya giza laini na picha halisi zisizojikata.',
    descEn: 'Sleek dark stage behind uncropped photos with high-contrast card chrome.',
    swatchBg: '#0F172A',
    swatchAccent: '#38BDF8',
    settings: {
      enabled: true,
      presetId: 'cinema_showcase',
      imageHeightPreset: 'tall',
      imageBackdropStyle: 'dark_cinema',
      imageCornerStyle: 'xl',
      imageFitPresentation: 'gallery_padding',
      albumDefaultMode: 'slide',
      albumAutoSlide: true,
      feedHorizontalMargin: 'slim',
      postGapSize: 'balanced',
      postCardRadius: '2xl',
      cardSurfaceTheme: 'soft_sky',
      accentBorderStyle: 'left_rail',
      postDensity: 'medium',
      actionBarStyle: 'tinted_pills',
      showReadingBadge: true,
      showCategoryPill: true,
    },
  },
  {
    id: 'edge_stream',
    labelSw: 'Full Screen Edge',
    labelEn: 'Full Edge Stream',
    descSw: 'Ukurasa mpana karibu na ukingo wa simu kama mtiririko huru na picha full width.',
    descEn: 'Full-width mobile stream with tiny edges, full-width posters, and crisp dividers.',
    swatchBg: '#EFF6FF',
    swatchAccent: '#0E2640',
    settings: {
      enabled: true,
      presetId: 'edge_stream',
      moveMobileNavUnderHeader: false,
      fullScreenFeed: true,
      imageHeightPreset: 'medium',
      imageBackdropStyle: 'clean_white',
      imageCornerStyle: 'none',
      imageFitPresentation: 'full_width_balanced',
      albumDefaultMode: 'slide',
      albumAutoSlide: true,
      feedHorizontalMargin: 'none',
      postGapSize: 'tight',
      postCardRadius: 'none',
      cardSurfaceTheme: 'pure_white',
      accentBorderStyle: 'subtle',
      postDensity: 'compact',
      actionBarStyle: 'colored_modern',
      showReadingBadge: false,
      showCategoryPill: true,
    },
  },
  {
    id: 'mchat_fullscreen',
    labelSw: 'Mchat Full + Icons Juu',
    labelEn: 'Mchat Full + Top Nav',
    descSw: 'Fungua Kijiweni full screen bila Header kubwa, button icons juu, na post za kati.',
    descEn: 'Headerless Mchat-style full screen, nav icons moved to top, medium balanced posts.',
    swatchBg: '#E0F2FE',
    swatchAccent: '#0284C7',
    settings: {
      enabled: true,
      presetId: 'mchat_fullscreen',
      moveMobileNavUnderHeader: true,
      fullScreenFeed: true,
      imageHeightPreset: 'medium',
      imageBackdropStyle: 'soft_slate',
      imageCornerStyle: 'none',
      imageFitPresentation: 'full_width_balanced',
      albumDefaultMode: 'slide',
      albumAutoSlide: true,
      feedHorizontalMargin: 'none',
      postGapSize: 'tight',
      postCardRadius: 'none',
      cardSurfaceTheme: 'modern_glass',
      accentBorderStyle: 'shadow_float',
      postDensity: 'compact',
      actionBarStyle: 'tinted_pills',
      showReadingBadge: true,
      showCategoryPill: true,
    },
  },
  {
    id: 'malosha_magazine',
    labelSw: 'Malosha Jarida (Editorial)',
    labelEn: 'Malosha Magazine',
    descSw: 'Muonekano wa kipekee wa jarida la kisasa — karatasi joto, gallery safi na gridi ya picha.',
    descEn: 'Distinctive editorial magazine look — warm paper, gallery framing, grid albums.',
    swatchBg: '#FEF3C7',
    swatchAccent: '#92400E',
    settings: {
      enabled: true,
      presetId: 'malosha_magazine',
      moveMobileNavUnderHeader: true,
      fullScreenFeed: false,
      imageHeightPreset: 'medium',
      imageBackdropStyle: 'soft_slate',
      imageCornerStyle: 'xl',
      imageFitPresentation: 'gallery_padding',
      albumDefaultMode: 'grid',
      albumAutoSlide: false,
      feedHorizontalMargin: 'micro',
      postGapSize: 'balanced',
      postCardRadius: 'lg',
      cardSurfaceTheme: 'warm_paper',
      accentBorderStyle: 'top_stripe',
      postDensity: 'medium',
      actionBarStyle: 'minimal_split',
      showReadingBadge: true,
      showCategoryPill: true,
    },
  },
];

const VALID_IMAGE_HEIGHT: KijiweniImageHeightPreset[] = [
  'compact',
  'medium',
  'tall',
  'natural',
];
const VALID_BACKDROP: KijiweniImageBackdropStyle[] = [
  'blur_ambience',
  'soft_slate',
  'clean_white',
  'dark_cinema',
];
const VALID_IMG_CORNER: KijiweniImageCornerStyle[] = ['none', 'sm', 'lg', 'xl'];
const VALID_FIT_PRES: KijiweniImageFitPresentation[] = [
  'full_width_balanced',
  'full_width_natural',
  'contain_full',
  'framed_card',
  'gallery_padding',
];
const VALID_ALBUM_MODE: KijiweniAlbumDefaultMode[] = ['respect_post', 'slide', 'grid'];
const VALID_MARGIN: KijiweniFeedMarginSize[] = ['none', 'micro', 'slim', 'comfortable'];
const VALID_GAP: KijiweniPostGapSize[] = ['tight', 'balanced', 'airy'];
const VALID_CARD_RADIUS: KijiweniPostCardRadius[] = ['none', 'md', 'lg', '2xl'];
const VALID_SURFACE: KijiweniCardSurfaceTheme[] = [
  'pure_white',
  'warm_paper',
  'soft_sky',
  'modern_glass',
];
const VALID_ACCENT_BORDER: KijiweniAccentBorderStyle[] = [
  'subtle',
  'top_stripe',
  'left_rail',
  'shadow_float',
];
const VALID_DENSITY: KijiweniPostDensity[] = ['compact', 'medium', 'spacious'];
const VALID_ACTION_BAR: KijiweniActionBarStyle[] = [
  'colored_modern',
  'tinted_pills',
  'minimal_split',
];
const VALID_TYPOGRAPHY_SCALE: KijiweniPostTypographyScale[] = [
  'compact',
  'standard',
  'scholarly',
];
const VALID_MIX_STRATEGY: KijiweniFeedMixStrategy[] = [
  'default_zigzag',
  'batch_rotation',
  'alternate_new_old',
  'oldest_comeback_first',
  'engagement_interleave',
  'newest_only',
];

function pickEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val)
    ? (val as T)
    : fallback;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function sanitizeKijiweniAppearance(raw: unknown): KijiweniAppearanceSettings {
  const src =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: src.enabled !== false,
    presetId:
      typeof src.presetId === 'string' && src.presetId.trim()
        ? src.presetId.trim().slice(0, 60)
        : DEFAULT_KIJIWENI_APPEARANCE.presetId,
    moveMobileNavUnderHeader: Boolean(src.moveMobileNavUnderHeader),
    fullScreenFeed: Boolean(src.fullScreenFeed),
    imageHeightPreset: pickEnum(
      src.imageHeightPreset,
      VALID_IMAGE_HEIGHT,
      DEFAULT_KIJIWENI_APPEARANCE.imageHeightPreset
    ),
    imageBackdropStyle: pickEnum(
      src.imageBackdropStyle,
      VALID_BACKDROP,
      DEFAULT_KIJIWENI_APPEARANCE.imageBackdropStyle
    ),
    imageCornerStyle: pickEnum(
      src.imageCornerStyle,
      VALID_IMG_CORNER,
      DEFAULT_KIJIWENI_APPEARANCE.imageCornerStyle
    ),
    imageFitPresentation: pickEnum(
      src.imageFitPresentation,
      VALID_FIT_PRES,
      DEFAULT_KIJIWENI_APPEARANCE.imageFitPresentation
    ),
    albumDefaultMode: pickEnum(
      src.albumDefaultMode,
      VALID_ALBUM_MODE,
      DEFAULT_KIJIWENI_APPEARANCE.albumDefaultMode
    ),
    albumAutoSlide: src.albumAutoSlide !== false,
    feedHorizontalMargin: pickEnum(
      src.feedHorizontalMargin,
      VALID_MARGIN,
      DEFAULT_KIJIWENI_APPEARANCE.feedHorizontalMargin
    ),
    postGapSize: pickEnum(
      src.postGapSize,
      VALID_GAP,
      DEFAULT_KIJIWENI_APPEARANCE.postGapSize
    ),
    postCardRadius: pickEnum(
      src.postCardRadius,
      VALID_CARD_RADIUS,
      DEFAULT_KIJIWENI_APPEARANCE.postCardRadius
    ),
    cardSurfaceTheme: pickEnum(
      src.cardSurfaceTheme,
      VALID_SURFACE,
      DEFAULT_KIJIWENI_APPEARANCE.cardSurfaceTheme
    ),
    accentBorderStyle: pickEnum(
      src.accentBorderStyle,
      VALID_ACCENT_BORDER,
      DEFAULT_KIJIWENI_APPEARANCE.accentBorderStyle
    ),
    postDensity: pickEnum(
      src.postDensity,
      VALID_DENSITY,
      DEFAULT_KIJIWENI_APPEARANCE.postDensity
    ),
    actionBarStyle: pickEnum(
      src.actionBarStyle,
      VALID_ACTION_BAR,
      DEFAULT_KIJIWENI_APPEARANCE.actionBarStyle
    ),
    showReadingBadge: src.showReadingBadge !== false,
    showCategoryPill: src.showCategoryPill !== false,
    scholarlyEditorialMode: src.scholarlyEditorialMode !== false,
    postTypographyScale: pickEnum(
      src.postTypographyScale,
      VALID_TYPOGRAPHY_SCALE,
      'scholarly'
    ),
    customFeedMixingEnabled: Boolean(src.customFeedMixingEnabled),
    freshPostPinMinutes: clampInt(src.freshPostPinMinutes, 0, 1440, 30),
    feedMixStrategy: pickEnum(
      src.feedMixStrategy,
      VALID_MIX_STRATEGY,
      'default_zigzag'
    ),
    feedMixBatchSize: clampInt(src.feedMixBatchSize, 1, 100, 3),
    updatedBy: typeof src.updatedBy === 'string' ? src.updatedBy : '',
    updatedAt: null,
  };
}

export function readCachedKijiweniAppearance(): KijiweniAppearanceSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_KIJIWENI_APPEARANCE };
  try {
    const raw = window.localStorage.getItem(KIJIWENI_APPEARANCE_CACHE_KEY);
    if (!raw) return { ...DEFAULT_KIJIWENI_APPEARANCE };
    return sanitizeKijiweniAppearance(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_KIJIWENI_APPEARANCE };
  }
}

export function writeCachedKijiweniAppearance(settings: KijiweniAppearanceSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      KIJIWENI_APPEARANCE_CACHE_KEY,
      JSON.stringify({
        ...settings,
        updatedAt: null,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getKijiweniFeedContainerClasses(settings: KijiweniAppearanceSettings): {
  outerMarginClass: string;
  gapClass: string;
  feedBgClass: string;
} {
  const outerMarginClass =
    settings.feedHorizontalMargin === 'none'
      ? 'px-0'
      : settings.feedHorizontalMargin === 'micro'
        ? 'px-1.5 sm:px-3.5'
        : settings.feedHorizontalMargin === 'slim'
          ? 'px-2.5 sm:px-5'
          : 'px-4 sm:px-6';

  const gapClass =
    settings.postGapSize === 'tight'
      ? 'space-y-2'
      : settings.postGapSize === 'balanced'
        ? 'space-y-3'
        : 'space-y-4';

  const feedBgClass =
    settings.cardSurfaceTheme === 'warm_paper'
      ? 'bg-[#ECE7DD]'
      : settings.cardSurfaceTheme === 'soft_sky'
        ? 'bg-[#DCE5F0]'
        : settings.cardSurfaceTheme === 'modern_glass'
          ? 'bg-[#E2E8F0]'
          : 'bg-[#DFE5ED]';

  return { outerMarginClass, gapClass, feedBgClass };
}

export function getKijiweniCardChromeClasses(
  settings: KijiweniAppearanceSettings,
  options: { isPrivate?: boolean; isPinned?: boolean }
): string {
  const isTrueFullEdge = settings.feedHorizontalMargin === 'none';
  const radiusClass =
    isTrueFullEdge || settings.postCardRadius === 'none'
      ? 'rounded-none'
      : settings.postCardRadius === 'md'
        ? 'rounded-xl'
        : settings.postCardRadius === 'lg'
          ? 'rounded-2xl'
          : 'rounded-3xl';

  const surfaceClass = options.isPrivate
    ? 'bg-[#FAF7EE] border-amber-300'
    : options.isPinned
      ? 'bg-[#F5F9FF] border-[#C4D6EC]'
      : settings.cardSurfaceTheme === 'warm_paper'
        ? 'bg-[#FFFDF9] border-[#E4DDD0]'
        : settings.cardSurfaceTheme === 'soft_sky'
          ? 'bg-[#F8FBFF] border-[#CEDCEE]'
          : settings.cardSurfaceTheme === 'modern_glass'
            ? 'bg-white/95 border-slate-200/90 backdrop-blur-xs'
            : 'bg-white border-[#D5DCE4]';

  const borderStyleClass = isTrueFullEdge ? 'border-y sm:border' : 'border';

  const elevationClass =
    settings.accentBorderStyle === 'shadow_float'
      ? 'shadow-[0_4px_16px_-6px_rgba(15,23,42,0.12)]'
      : settings.accentBorderStyle === 'left_rail'
        ? 'border-l-[3.5px] border-l-[#1D4E89] shadow-xs'
        : settings.accentBorderStyle === 'top_stripe'
          ? 'border-t-[3px] border-t-[#1D4E89] shadow-xs'
          : '';

  return `${radiusClass} ${borderStyleClass} ${surfaceClass} ${elevationClass}`;
}

export function getKijiweniImageFullWidthCoverHeightClass(
  preset: KijiweniImageHeightPreset
): string {
  if (preset === 'compact') return 'h-[310px] sm:h-[360px] object-cover object-center';
  if (preset === 'medium') return 'h-[430px] sm:h-[490px] object-cover object-center';
  if (preset === 'tall') return 'h-[490px] sm:h-[550px] object-cover object-center';
  return 'h-auto object-contain';
}

export function getKijiweniImageMaxHeightClass(preset: KijiweniImageHeightPreset): string {
  if (preset === 'compact') return 'max-h-[290px] sm:max-h-[340px]';
  if (preset === 'medium') return 'max-h-[395px] sm:max-h-[450px]';
  if (preset === 'tall') return 'max-h-[445px] sm:max-h-[500px]';
  return 'max-h-[495px] sm:max-h-[560px]';
}

export function getKijiweniImageFullWidthBalancedClass(
  preset: KijiweniImageHeightPreset
): string {
  if (preset === 'compact') return 'h-auto max-h-[310px] sm:max-h-[360px] object-contain';
  if (preset === 'medium') return 'h-auto max-h-[430px] sm:max-h-[490px] object-contain';
  if (preset === 'tall') return 'h-auto max-h-[490px] sm:max-h-[550px] object-contain';
  return 'h-auto object-contain';
}

export function getKijiweniImageBackdropClass(backdrop: KijiweniImageBackdropStyle): string {
  if (backdrop === 'dark_cinema') return 'bg-[#0B1220]';
  if (backdrop === 'soft_slate') return 'bg-[#EEF2F7]';
  if (backdrop === 'clean_white') return 'bg-white';
  return 'bg-slate-900';
}

export function getKijiweniImageFrameClasses(settings: KijiweniAppearanceSettings): {
  outerWrapClass: string;
  innerCornerClass: string;
} {
  const isFullEdge =
    settings.imageFitPresentation === 'full_width_balanced' ||
    settings.imageFitPresentation === 'full_width_natural' ||
    settings.imageFitPresentation === 'contain_full';

  const innerCornerClass =
    settings.imageCornerStyle === 'none' || isFullEdge
      ? 'rounded-none'
      : settings.imageFitPresentation === 'gallery_padding'
        ? settings.imageCornerStyle === 'sm'
          ? 'rounded-lg'
          : settings.imageCornerStyle === 'lg'
            ? 'rounded-xl'
            : 'rounded-2xl'
        : 'rounded-none sm:rounded-xl';

  const outerWrapClass =
    settings.imageFitPresentation === 'gallery_padding'
      ? 'px-2.5 py-2 sm:px-4 sm:py-2.5'
      : settings.imageFitPresentation === 'framed_card'
        ? 'px-2 py-1 sm:px-3 sm:py-1.5'
        : 'px-0 py-0';

  return { outerWrapClass, innerCornerClass };
}
