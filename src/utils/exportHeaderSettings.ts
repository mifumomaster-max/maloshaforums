import { auth } from '../firebase';

export interface SlideExportHeaderConfig {
  showHeader: boolean;
  showLogo: boolean;
  logoText: string;
  customLogoDataUrl: string;
  organizationName: string;
  departmentSubtitle: string;
  tagline: string;
  showMetaBar: boolean;
  footerText: string;
  showPageNumbers: boolean;
  primaryColorHex: string;
  accentColorHex: string;
}

export interface DiaryExportHeaderConfig {
  showHeader: boolean;
  showLogo: boolean;
  customLogoDataUrl: string;
  eyebrowText: string;
  mainHeading: string;
  showOwnerLine: boolean;
  ownerLabel: string;
  showRightMetaBox: boolean;
  footerText: string;
  showPageNumbers: boolean;
  primaryColorHex: string;
  accentColorHex: string;
}

export const DEFAULT_SLIDE_EXPORT_HEADER: SlideExportHeaderConfig = {
  showHeader: true,
  showLogo: true,
  logoText: 'MF',
  customLogoDataUrl: '',
  organizationName: 'MALOSHA FORUMS',
  departmentSubtitle: 'MCHAT OFFICIAL STUDY SLIDE & DIGITAL ARCHIVE',
  tagline: 'Nyaraka Rasmi ya Kiofisi  |  Elimu, Fursa na Kumbukumbu',
  showMetaBar: true,
  footerText: 'Malosha Forums  ·  Nyaraka Rasmi ya Mchat Notes',
  showPageNumbers: true,
  primaryColorHex: '#0E2640',
  accentColorHex: '#D97706',
};

export const DEFAULT_DIARY_EXPORT_HEADER: DiaryExportHeaderConfig = {
  showHeader: true,
  showLogo: true,
  customLogoDataUrl: '',
  eyebrowText: 'MALOSHA DIGITAL ARCHIVE  ·  CONFIDENTIAL',
  mainHeading: 'My Private Diary',
  showOwnerLine: true,
  ownerLabel: '',
  showRightMetaBox: true,
  footerText: 'MY PRIVATE DIARY  ·  MALOSHA DIGITAL ARCHIVE',
  showPageNumbers: true,
  primaryColorHex: '#0E2640',
  accentColorHex: '#D97706',
};

const SLIDE_HEADER_STORAGE_KEY = 'malosha_slide_export_header_v2';
const DIARY_HEADER_STORAGE_KEY = 'malosha_diary_export_header_v2';

function getScopedStorageKey(baseKey: string): string {
  const rawUid = auth.currentUser?.uid?.trim() || 'guest';
  const safeScope = rawUid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'guest';
  return `${baseKey}__${safeScope}`;
}

export function loadSlideExportHeaderConfig(): SlideExportHeaderConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_SLIDE_EXPORT_HEADER };
  try {
    const raw = window.localStorage.getItem(getScopedStorageKey(SLIDE_HEADER_STORAGE_KEY));
    if (!raw) return { ...DEFAULT_SLIDE_EXPORT_HEADER };
    const parsed = JSON.parse(raw) as Partial<SlideExportHeaderConfig>;
    return {
      showHeader: typeof parsed.showHeader === 'boolean' ? parsed.showHeader : DEFAULT_SLIDE_EXPORT_HEADER.showHeader,
      showLogo: typeof parsed.showLogo === 'boolean' ? parsed.showLogo : DEFAULT_SLIDE_EXPORT_HEADER.showLogo,
      logoText: typeof parsed.logoText === 'string' ? parsed.logoText.slice(0, 6) : DEFAULT_SLIDE_EXPORT_HEADER.logoText,
      customLogoDataUrl: typeof parsed.customLogoDataUrl === 'string' ? parsed.customLogoDataUrl : '',
      organizationName:
        typeof parsed.organizationName === 'string'
          ? parsed.organizationName.slice(0, 120)
          : DEFAULT_SLIDE_EXPORT_HEADER.organizationName,
      departmentSubtitle:
        typeof parsed.departmentSubtitle === 'string'
          ? parsed.departmentSubtitle.slice(0, 140)
          : DEFAULT_SLIDE_EXPORT_HEADER.departmentSubtitle,
      tagline:
        typeof parsed.tagline === 'string'
          ? parsed.tagline.slice(0, 160)
          : DEFAULT_SLIDE_EXPORT_HEADER.tagline,
      showMetaBar:
        typeof parsed.showMetaBar === 'boolean' ? parsed.showMetaBar : DEFAULT_SLIDE_EXPORT_HEADER.showMetaBar,
      footerText:
        typeof parsed.footerText === 'string'
          ? parsed.footerText.slice(0, 160)
          : DEFAULT_SLIDE_EXPORT_HEADER.footerText,
      showPageNumbers:
        typeof parsed.showPageNumbers === 'boolean'
          ? parsed.showPageNumbers
          : DEFAULT_SLIDE_EXPORT_HEADER.showPageNumbers,
      primaryColorHex:
        typeof parsed.primaryColorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.primaryColorHex)
          ? parsed.primaryColorHex
          : DEFAULT_SLIDE_EXPORT_HEADER.primaryColorHex,
      accentColorHex:
        typeof parsed.accentColorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.accentColorHex)
          ? parsed.accentColorHex
          : DEFAULT_SLIDE_EXPORT_HEADER.accentColorHex,
    };
  } catch {
    return { ...DEFAULT_SLIDE_EXPORT_HEADER };
  }
}

export function saveSlideExportHeaderConfig(cfg: SlideExportHeaderConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getScopedStorageKey(SLIDE_HEADER_STORAGE_KEY), JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadDiaryExportHeaderConfig(): DiaryExportHeaderConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_DIARY_EXPORT_HEADER };
  try {
    const raw = window.localStorage.getItem(getScopedStorageKey(DIARY_HEADER_STORAGE_KEY));
    if (!raw) return { ...DEFAULT_DIARY_EXPORT_HEADER };
    const parsed = JSON.parse(raw) as Partial<DiaryExportHeaderConfig>;
    return {
      showHeader: typeof parsed.showHeader === 'boolean' ? parsed.showHeader : DEFAULT_DIARY_EXPORT_HEADER.showHeader,
      showLogo: typeof parsed.showLogo === 'boolean' ? parsed.showLogo : DEFAULT_DIARY_EXPORT_HEADER.showLogo,
      customLogoDataUrl: typeof parsed.customLogoDataUrl === 'string' ? parsed.customLogoDataUrl : '',
      eyebrowText:
        typeof parsed.eyebrowText === 'string'
          ? parsed.eyebrowText.slice(0, 120)
          : DEFAULT_DIARY_EXPORT_HEADER.eyebrowText,
      mainHeading:
        typeof parsed.mainHeading === 'string'
          ? parsed.mainHeading.slice(0, 120)
          : DEFAULT_DIARY_EXPORT_HEADER.mainHeading,
      showOwnerLine:
        typeof parsed.showOwnerLine === 'boolean'
          ? parsed.showOwnerLine
          : DEFAULT_DIARY_EXPORT_HEADER.showOwnerLine,
      ownerLabel: typeof parsed.ownerLabel === 'string' ? parsed.ownerLabel.slice(0, 100) : '',
      showRightMetaBox:
        typeof parsed.showRightMetaBox === 'boolean'
          ? parsed.showRightMetaBox
          : DEFAULT_DIARY_EXPORT_HEADER.showRightMetaBox,
      footerText:
        typeof parsed.footerText === 'string'
          ? parsed.footerText.slice(0, 160)
          : DEFAULT_DIARY_EXPORT_HEADER.footerText,
      showPageNumbers:
        typeof parsed.showPageNumbers === 'boolean'
          ? parsed.showPageNumbers
          : DEFAULT_DIARY_EXPORT_HEADER.showPageNumbers,
      primaryColorHex:
        typeof parsed.primaryColorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.primaryColorHex)
          ? parsed.primaryColorHex
          : DEFAULT_DIARY_EXPORT_HEADER.primaryColorHex,
      accentColorHex:
        typeof parsed.accentColorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.accentColorHex)
          ? parsed.accentColorHex
          : DEFAULT_DIARY_EXPORT_HEADER.accentColorHex,
    };
  } catch {
    return { ...DEFAULT_DIARY_EXPORT_HEADER };
  }
}

export function saveDiaryExportHeaderConfig(cfg: DiaryExportHeaderConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getScopedStorageKey(DIARY_HEADER_STORAGE_KEY), JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

export function hexToRgbTuple(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}
