import { NotePptxThemeId } from '../types';

export const PPTX_THEME_IDS: NotePptxThemeId[] = [
  'office_cobalt',
  'facet_emerald',
  'ion_boardroom',
  'integral_teal',
  'wisp_editorial',
  'berlin_dark',
];

export interface PptxThemeDefinition {
  id: NotePptxThemeId;
  labelSw: string;
  labelEn: string;
  subtitleSw: string;
  subtitleEn: string;
  isDarkSlide: boolean;
  swatchPrimary: string;
  swatchAccent: string;
  swatchSurface: string;
  coverBgClass: string;
  coverKickerColor: string;
  coverTitleColor: string;
  coverSubtitleColor: string;
  coverBarColor: string;
  coverFooterBorder: string;
  slideSurfaceClass: string;
  slideBorderClass: string;
  slideHeaderBgClass: string;
  slideHeaderBorderClass: string;
  slideTitleColorClass: string;
  slideKickerColorClass: string;
  slideBadgeClass: string;
  slideFooterClass: string;
  accentHex: string;
  secondaryHex: string;
  railHex: string;
}

export const PPTX_THEMES: PptxThemeDefinition[] = [
  {
    id: 'office_cobalt',
    labelSw: 'Office Cobalt',
    labelEn: 'Office Cobalt',
    subtitleSw: 'PowerPoint Rasmi ya Bluu',
    subtitleEn: 'Classic Microsoft Office Blue',
    isDarkSlide: false,
    swatchPrimary: '#1E3A8A',
    swatchAccent: '#F59E0B',
    swatchSurface: '#FFFFFF',
    coverBgClass: 'bg-gradient-to-br from-[#0F2754] via-[#1B428A] to-[#112A5C]',
    coverKickerColor: 'text-amber-300',
    coverTitleColor: 'text-white',
    coverSubtitleColor: 'text-blue-100',
    coverBarColor: 'bg-amber-400',
    coverFooterBorder: 'border-white/20',
    slideSurfaceClass: 'bg-white',
    slideBorderClass: 'border-blue-200/80',
    slideHeaderBgClass: 'bg-gradient-to-r from-[#EEF3FB] via-[#F7FAFF] to-white',
    slideHeaderBorderClass: 'border-b-2 border-[#1E40AF]',
    slideTitleColorClass: 'text-[#0F2754]',
    slideKickerColorClass: 'text-[#1E40AF]',
    slideBadgeClass: 'bg-[#1E40AF] text-white',
    slideFooterClass: 'border-t border-blue-100 bg-[#F4F7FC] text-[#1E3A8A]/75',
    accentHex: '#1E40AF',
    secondaryHex: '#F59E0B',
    railHex: '#1E40AF',
  },
  {
    id: 'facet_emerald',
    labelSw: 'Facet Emerald',
    labelEn: 'Facet Emerald',
    subtitleSw: 'Pembetatu za PowerPoint Facet',
    subtitleEn: 'PowerPoint Facet Geometric Green',
    isDarkSlide: false,
    swatchPrimary: '#065F46',
    swatchAccent: '#10B981',
    swatchSurface: '#FFFFFF',
    coverBgClass: 'bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#022C22]',
    coverKickerColor: 'text-emerald-300',
    coverTitleColor: 'text-white',
    coverSubtitleColor: 'text-emerald-100',
    coverBarColor: 'bg-[#34D399]',
    coverFooterBorder: 'border-emerald-200/20',
    slideSurfaceClass: 'bg-white',
    slideBorderClass: 'border-emerald-200/80',
    slideHeaderBgClass: 'bg-gradient-to-r from-[#ECFDF5] via-[#F5FFFA] to-white',
    slideHeaderBorderClass: 'border-b-2 border-[#059669]',
    slideTitleColorClass: 'text-[#064E3B]',
    slideKickerColorClass: 'text-[#047857]',
    slideBadgeClass: 'bg-[#065F46] text-emerald-100',
    slideFooterClass: 'border-t border-emerald-100 bg-[#F2FBF7] text-[#065F46]/80',
    accentHex: '#059669',
    secondaryHex: '#34D399',
    railHex: '#059669',
  },
  {
    id: 'ion_boardroom',
    labelSw: 'Ion Boardroom',
    labelEn: 'Ion Boardroom',
    subtitleSw: 'Muonekano wa Ukumbi wa Kikazi',
    subtitleEn: 'PowerPoint Ion Executive Maroon',
    isDarkSlide: false,
    swatchPrimary: '#701A3C',
    swatchAccent: '#E11D48',
    swatchSurface: '#FFFDFD',
    coverBgClass: 'bg-gradient-to-br from-[#4C0D26] via-[#701A3C] to-[#2E0717]',
    coverKickerColor: 'text-rose-300',
    coverTitleColor: 'text-white',
    coverSubtitleColor: 'text-rose-100',
    coverBarColor: 'bg-rose-400',
    coverFooterBorder: 'border-rose-200/20',
    slideSurfaceClass: 'bg-[#FFFEFE]',
    slideBorderClass: 'border-rose-200/80',
    slideHeaderBgClass: 'bg-gradient-to-r from-[#FFF1F5] via-[#FFF8FA] to-white',
    slideHeaderBorderClass: 'border-b-2 border-[#9F1239]',
    slideTitleColorClass: 'text-[#4C0D26]',
    slideKickerColorClass: 'text-[#9F1239]',
    slideBadgeClass: 'bg-[#701A3C] text-rose-100',
    slideFooterClass: 'border-t border-rose-100 bg-[#FDF5F7] text-[#701A3C]/80',
    accentHex: '#9F1239',
    secondaryHex: '#FB7185',
    railHex: '#701A3C',
  },
  {
    id: 'integral_teal',
    labelSw: 'Integral Teal',
    labelEn: 'Integral Teal',
    subtitleSw: 'Muonekano wa Teknolojia & Teal',
    subtitleEn: 'PowerPoint Integral Clean Teal',
    isDarkSlide: false,
    swatchPrimary: '#0F4C5C',
    swatchAccent: '#06B6D4',
    swatchSurface: '#FFFFFF',
    coverBgClass: 'bg-gradient-to-br from-[#0A3642] via-[#0F4C5C] to-[#08262E]',
    coverKickerColor: 'text-cyan-300',
    coverTitleColor: 'text-white',
    coverSubtitleColor: 'text-cyan-100',
    coverBarColor: 'bg-cyan-400',
    coverFooterBorder: 'border-cyan-200/20',
    slideSurfaceClass: 'bg-white',
    slideBorderClass: 'border-cyan-200/80',
    slideHeaderBgClass: 'bg-gradient-to-r from-[#ECFEFF] via-[#F6FEFF] to-white',
    slideHeaderBorderClass: 'border-b-2 border-[#0E7490]',
    slideTitleColorClass: 'text-[#0A3642]',
    slideKickerColorClass: 'text-[#0E7490]',
    slideBadgeClass: 'bg-[#0F4C5C] text-cyan-100',
    slideFooterClass: 'border-t border-cyan-100 bg-[#F2FAFC] text-[#0F4C5C]/80',
    accentHex: '#0E7490',
    secondaryHex: '#22D3EE',
    railHex: '#0F4C5C',
  },
  {
    id: 'wisp_editorial',
    labelSw: 'Wisp Classic',
    labelEn: 'Wisp Classic',
    subtitleSw: 'Karatasi ya Dhahabu & Shaba',
    subtitleEn: 'Warm PowerPoint Wisp Amber',
    isDarkSlide: false,
    swatchPrimary: '#9A3412',
    swatchAccent: '#D97706',
    swatchSurface: '#FFFBF5',
    coverBgClass: 'bg-gradient-to-br from-[#431407] via-[#7C2D12] to-[#290D04]',
    coverKickerColor: 'text-amber-300',
    coverTitleColor: 'text-amber-50',
    coverSubtitleColor: 'text-orange-100',
    coverBarColor: 'bg-amber-400',
    coverFooterBorder: 'border-amber-200/20',
    slideSurfaceClass: 'bg-[#FFFDF8]',
    slideBorderClass: 'border-amber-200/90',
    slideHeaderBgClass: 'bg-gradient-to-r from-[#FEF3C7]/60 via-[#FFFBEB] to-[#FFFDF8]',
    slideHeaderBorderClass: 'border-b-2 border-[#B45309]',
    slideTitleColorClass: 'text-[#431407]',
    slideKickerColorClass: 'text-[#B45309]',
    slideBadgeClass: 'bg-[#7C2D12] text-amber-100',
    slideFooterClass: 'border-t border-amber-200/70 bg-[#FEF8EC] text-[#7C2D12]/80',
    accentHex: '#B45309',
    secondaryHex: '#F59E0B',
    railHex: '#9A3412',
  },
  {
    id: 'berlin_dark',
    labelSw: 'Berlin Dark Slate',
    labelEn: 'Berlin Dark Slate',
    subtitleSw: 'PowerPoint Nyeusi ya Kisasa',
    subtitleEn: 'PowerPoint Berlin Executive Dark',
    isDarkSlide: true,
    swatchPrimary: '#0F172A',
    swatchAccent: '#F59E0B',
    swatchSurface: '#141B29',
    coverBgClass: 'bg-gradient-to-br from-[#090D16] via-[#141B29] to-[#1E293B]',
    coverKickerColor: 'text-amber-400',
    coverTitleColor: 'text-white',
    coverSubtitleColor: 'text-slate-300',
    coverBarColor: 'bg-amber-400',
    coverFooterBorder: 'border-amber-400/25',
    slideSurfaceClass: 'bg-[#141B29]',
    slideBorderClass: 'border-slate-700',
    slideHeaderBgClass: 'bg-gradient-to-r from-[#0F172A] via-[#192338] to-[#141B29]',
    slideHeaderBorderClass: 'border-b-2 border-amber-500/80',
    slideTitleColorClass: 'text-white',
    slideKickerColorClass: 'text-amber-400',
    slideBadgeClass: 'bg-amber-400 text-[#0F172A]',
    slideFooterClass: 'border-t border-slate-700/80 bg-[#0F172A] text-slate-400',
    accentHex: '#F59E0B',
    secondaryHex: '#38BDF8',
    railHex: '#F59E0B',
  },
];

export function sanitizeNotePptxTheme(raw?: unknown): NotePptxThemeId {
  if (typeof raw === 'string' && PPTX_THEME_IDS.includes(raw as NotePptxThemeId)) {
    return raw as NotePptxThemeId;
  }
  return 'office_cobalt';
}

export function getPptxThemeMeta(id?: NotePptxThemeId | null): PptxThemeDefinition {
  const safeId = sanitizeNotePptxTheme(id);
  return PPTX_THEMES.find((t) => t.id === safeId) || PPTX_THEMES[0];
}
