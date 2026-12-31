export interface MchatThemePreset {
  id: string;
  nameSw: string;
  nameEn: string;
  isDark: boolean;
  canvasBackground: string;
  footerBackground: string;
  doodleOpacity: number;
  ownBubbleBg: string;
  ownBubbleText: string;
  ownMetaText: string;
  peerBubbleBg: string;
  peerBubbleText: string;
  peerMetaText: string;
  dateBadgeBg: string;
  dateBadgeText: string;
  previewSwatches: [string, string, string];
}

export const MCHAT_THEMES: readonly MchatThemePreset[] = [
  {
    id: 'whatsapp_classic',
    nameSw: 'WhatsApp Asilia',
    nameEn: 'WhatsApp Classic',
    isDark: false,
    canvasBackground: '#EFEAE2',
    footerBackground: '#EFEAE2',
    doodleOpacity: 0.08,
    ownBubbleBg: '#D9FDD3',
    ownBubbleText: '#111B21',
    ownMetaText: '#667781',
    peerBubbleBg: '#FFFFFF',
    peerBubbleText: '#111B21',
    peerMetaText: '#667781',
    dateBadgeBg: 'rgba(255,255,255,0.95)',
    dateBadgeText: '#475569',
    previewSwatches: ['#EFEAE2', '#D9FDD3', '#075E54'],
  },
  {
    id: 'midnight_whatsapp',
    nameSw: 'Usiku wa WhatsApp',
    nameEn: 'WhatsApp Midnight',
    isDark: true,
    canvasBackground: 'linear-gradient(180deg, #0B141A 0%, #0E1A22 100%)',
    footerBackground: '#0B141A',
    doodleOpacity: 0.06,
    ownBubbleBg: '#005C4B',
    ownBubbleText: '#E9EDEF',
    ownMetaText: '#99BEB7',
    peerBubbleBg: '#202C33',
    peerBubbleText: '#E9EDEF',
    peerMetaText: '#94A3B8',
    dateBadgeBg: 'rgba(32,44,51,0.92)',
    dateBadgeText: '#CBD5E1',
    previewSwatches: ['#0B141A', '#005C4B', '#25D366'],
  },
  {
    id: 'emerald_mist',
    nameSw: 'Bustani ya Kijani',
    nameEn: 'Emerald Garden',
    isDark: false,
    canvasBackground: 'linear-gradient(155deg, #E2F8EB 0%, #CBEFD9 55%, #BCE6CE 100%)',
    footerBackground: '#CCEEDF',
    doodleOpacity: 0.07,
    ownBubbleBg: '#B7F0C5',
    ownBubbleText: '#0B281B',
    ownMetaText: '#2F6649',
    peerBubbleBg: '#FFFFFF',
    peerBubbleText: '#111B21',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.94)',
    dateBadgeText: '#065F46',
    previewSwatches: ['#D3F4E1', '#B7F0C5', '#059669'],
  },
  {
    id: 'ocean_breeze',
    nameSw: 'Bahari ya Bluu',
    nameEn: 'Ocean Breeze',
    isDark: false,
    canvasBackground: 'linear-gradient(155deg, #E3F2FD 0%, #CEE7FC 55%, #BBDDFB 100%)',
    footerBackground: '#CBE4FB',
    doodleOpacity: 0.07,
    ownBubbleBg: '#C7EAFF',
    ownBubbleText: '#0C2438',
    ownMetaText: '#3A6080',
    peerBubbleBg: '#FFFFFF',
    peerBubbleText: '#0F172A',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.94)',
    dateBadgeText: '#1E40AF',
    previewSwatches: ['#DCEFFE', '#C7EAFF', '#0284C7'],
  },
  {
    id: 'royal_navy',
    nameSw: 'Samawati ya Usiku',
    nameEn: 'Royal Navy Night',
    isDark: true,
    canvasBackground: 'linear-gradient(160deg, #09152B 0%, #102447 55%, #163362 100%)',
    footerBackground: '#0C1A34',
    doodleOpacity: 0.06,
    ownBubbleBg: '#1D4ED8',
    ownBubbleText: '#F8FAFC',
    ownMetaText: '#BFDBFE',
    peerBubbleBg: '#1B2D4B',
    peerBubbleText: '#F1F5F9',
    peerMetaText: '#94A3B8',
    dateBadgeBg: 'rgba(15,23,42,0.88)',
    dateBadgeText: '#93C5FD',
    previewSwatches: ['#0B1A36', '#1D4ED8', '#60A5FA'],
  },
  {
    id: 'sunset_coral',
    nameSw: 'Jioni ya Dhahabu',
    nameEn: 'Sunset Coral',
    isDark: false,
    canvasBackground: 'linear-gradient(150deg, #FFF0E5 0%, #FFE0D1 55%, #FFD1C2 100%)',
    footerBackground: '#FFDDD0',
    doodleOpacity: 0.07,
    ownBubbleBg: '#FFDCC9',
    ownBubbleText: '#3D190C',
    ownMetaText: '#844B37',
    peerBubbleBg: '#FFFFFF',
    peerBubbleText: '#1E293B',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.95)',
    dateBadgeText: '#9A3412',
    previewSwatches: ['#FFE6D8', '#FFDCC9', '#EA580C'],
  },
  {
    id: 'lavender_dream',
    nameSw: 'Zambarau Laini',
    nameEn: 'Lavender Dream',
    isDark: false,
    canvasBackground: 'linear-gradient(155deg, #F3EEFF 0%, #E7DCFF 55%, #DACBFA 100%)',
    footerBackground: '#E5DAFF',
    doodleOpacity: 0.07,
    ownBubbleBg: '#E3D5FF',
    ownBubbleText: '#261447',
    ownMetaText: '#624894',
    peerBubbleBg: '#FFFFFF',
    peerBubbleText: '#1E1B4B',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.94)',
    dateBadgeText: '#5B21B6',
    previewSwatches: ['#EAE0FF', '#E3D5FF', '#7C3AED'],
  },
  {
    id: 'deep_forest',
    nameSw: 'Msitu wa Usiku',
    nameEn: 'Deep Forest',
    isDark: true,
    canvasBackground: 'linear-gradient(160deg, #081C15 0%, #0E2B21 55%, #163E2F 100%)',
    footerBackground: '#0A2018',
    doodleOpacity: 0.06,
    ownBubbleBg: '#146C43',
    ownBubbleText: '#ECFDF5',
    ownMetaText: '#A7F3D0',
    peerBubbleBg: '#163228',
    peerBubbleText: '#E2E8F0',
    peerMetaText: '#94A3B8',
    dateBadgeBg: 'rgba(10,32,24,0.9)',
    dateBadgeText: '#6EE7B7',
    previewSwatches: ['#0B241B', '#146C43', '#34D399'],
  },
  {
    id: 'rose_petal',
    nameSw: 'Waridi Laini',
    nameEn: 'Rose Petal',
    isDark: false,
    canvasBackground: 'linear-gradient(155deg, #FFF0F5 0%, #FFE0EB 55%, #FAD1E0 100%)',
    footerBackground: '#FCDCE8',
    doodleOpacity: 0.07,
    ownBubbleBg: '#FFD5E4',
    ownBubbleText: '#4A0D25',
    ownMetaText: '#8C3B5B',
    peerBubbleBg: '#FFFFFF',
    peerBubbleText: '#1E293B',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.95)',
    dateBadgeText: '#9D174D',
    previewSwatches: ['#FFE3EE', '#FFD5E4', '#DB2777'],
  },
  {
    id: 'warm_sahara',
    nameSw: 'Mchanga wa Dhahabu',
    nameEn: 'Warm Sahara',
    isDark: false,
    canvasBackground: 'linear-gradient(155deg, #FBF2E1 0%, #F4E3C3 55%, #ECD4AA 100%)',
    footerBackground: '#F1DFBF',
    doodleOpacity: 0.08,
    ownBubbleBg: '#F6E2B3',
    ownBubbleText: '#3A280A',
    ownMetaText: '#7D602E',
    peerBubbleBg: '#FFFDF9',
    peerBubbleText: '#1E293B',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.95)',
    dateBadgeText: '#92400E',
    previewSwatches: ['#F6E8CC', '#F6E2B3', '#D97706'],
  },
  {
    id: 'aurora_night',
    nameSw: 'Mwangaza wa Anga',
    nameEn: 'Cosmic Aurora',
    isDark: true,
    canvasBackground: 'linear-gradient(145deg, #0D1326 0%, #1B183B 50%, #0E3138 100%)',
    footerBackground: '#0E1428',
    doodleOpacity: 0.06,
    ownBubbleBg: '#0F766E',
    ownBubbleText: '#F0FDFA',
    ownMetaText: '#99F6E4',
    peerBubbleBg: '#1E223D',
    peerBubbleText: '#E2E8F0',
    peerMetaText: '#94A3B8',
    dateBadgeBg: 'rgba(17,24,47,0.9)',
    dateBadgeText: '#5EEAD4',
    previewSwatches: ['#151835', '#0F766E', '#2DD4BF'],
  },
  {
    id: 'mint_fresh',
    nameSw: 'Minti Baridi',
    nameEn: 'Crisp Mint',
    isDark: false,
    canvasBackground: 'linear-gradient(155deg, #E5FBF8 0%, #CDF5EE 55%, #B8ECE3 100%)',
    footerBackground: '#CAF3EC',
    doodleOpacity: 0.07,
    ownBubbleBg: '#BDF3E8',
    ownBubbleText: '#0A2E28',
    ownMetaText: '#2A6E61',
    peerBubbleBg: '#FFFFFF',
    peerBubbleText: '#0F172A',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.95)',
    dateBadgeText: '#0F766E',
    previewSwatches: ['#D2F7F0', '#BDF3E8', '#0D9488'],
  },
  {
    id: 'obsidian_gold',
    nameSw: 'Dhahabu Nyeusi',
    nameEn: 'Obsidian Gold',
    isDark: true,
    canvasBackground: 'linear-gradient(160deg, #121215 0%, #1D1B17 55%, #272219 100%)',
    footerBackground: '#141312',
    doodleOpacity: 0.05,
    ownBubbleBg: '#785616',
    ownBubbleText: '#FEF9C3',
    ownMetaText: '#FDE68A',
    peerBubbleBg: '#262420',
    peerBubbleText: '#F1F5F9',
    peerMetaText: '#A8A29E',
    dateBadgeBg: 'rgba(38,36,32,0.92)',
    dateBadgeText: '#FCD34D',
    previewSwatches: ['#181715', '#785616', '#FBBF24'],
  },
  {
    id: 'berry_velvet',
    nameSw: 'Zabibu ya Usiku',
    nameEn: 'Berry Velvet',
    isDark: true,
    canvasBackground: 'linear-gradient(155deg, #1A0E24 0%, #2C153D 55%, #3C1B50 100%)',
    footerBackground: '#1C0F26',
    doodleOpacity: 0.06,
    ownBubbleBg: '#7E22CE',
    ownBubbleText: '#FAF5FF',
    ownMetaText: '#E9D5FF',
    peerBubbleBg: '#2F1D3E',
    peerBubbleText: '#F3E8FF',
    peerMetaText: '#C4B5FD',
    dateBadgeBg: 'rgba(42,22,58,0.92)',
    dateBadgeText: '#D8B4FE',
    previewSwatches: ['#231230', '#7E22CE', '#C084FC'],
  },
  {
    id: 'terracotta_earth',
    nameSw: 'Udongo wa Afrika',
    nameEn: 'African Terracotta',
    isDark: false,
    canvasBackground: 'linear-gradient(155deg, #F9EBE1 0%, #F1D7C6 55%, #E7C4AE 100%)',
    footerBackground: '#EED4C2',
    doodleOpacity: 0.07,
    ownBubbleBg: '#F4D1B8',
    ownBubbleText: '#3E1C0A',
    ownMetaText: '#7D4B32',
    peerBubbleBg: '#FFFDFB',
    peerBubbleText: '#1E293B',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.94)',
    dateBadgeText: '#9A3412',
    previewSwatches: ['#F3DDD0', '#F4D1B8', '#C2410C'],
  },
  {
    id: 'sky_cloud',
    nameSw: 'Mawingu ya Asubuhi',
    nameEn: 'Morning Sky',
    isDark: false,
    canvasBackground: 'linear-gradient(155deg, #EDF7FF 0%, #DBEEFD 55%, #CAE3FB 100%)',
    footerBackground: '#D9ECFC',
    doodleOpacity: 0.07,
    ownBubbleBg: '#D4ECFF',
    ownBubbleText: '#0C2D48',
    ownMetaText: '#3B668C',
    peerBubbleBg: '#FFFFFF',
    peerBubbleText: '#0F172A',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.95)',
    dateBadgeText: '#0369A1',
    previewSwatches: ['#E0F0FE', '#D4ECFF', '#0EA5E9'],
  },
  {
    id: 'sunflower_glow',
    nameSw: 'Alizeti Angavu',
    nameEn: 'Sunflower Glow',
    isDark: false,
    canvasBackground: 'linear-gradient(155deg, #FFFBE8 0%, #FEF2C3 55%, #FDE8A2 100%)',
    footerBackground: '#FCEFBF',
    doodleOpacity: 0.07,
    ownBubbleBg: '#FDE89D',
    ownBubbleText: '#3B2C06',
    ownMetaText: '#7A611C',
    peerBubbleBg: '#FFFFFF',
    peerBubbleText: '#1E293B',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.95)',
    dateBadgeText: '#A16207',
    previewSwatches: ['#FEF4C8', '#FDE89D', '#CA8A04'],
  },
  {
    id: 'slate_minimal',
    nameSw: 'Kijivu Safi',
    nameEn: 'Clean Slate',
    isDark: false,
    canvasBackground: 'linear-gradient(155deg, #F1F5F9 0%, #E2E8F0 55%, #CBD5E1 100%)',
    footerBackground: '#E2E8F0',
    doodleOpacity: 0.06,
    ownBubbleBg: '#DCFCE7',
    ownBubbleText: '#0F172A',
    ownMetaText: '#475569',
    peerBubbleBg: '#FFFFFF',
    peerBubbleText: '#0F172A',
    peerMetaText: '#64748B',
    dateBadgeBg: 'rgba(255,255,255,0.95)',
    dateBadgeText: '#334155',
    previewSwatches: ['#E2E8F0', '#DCFCE7', '#334155'],
  },
];

export const DEFAULT_MCHAT_THEME_ID = 'whatsapp_classic';

export function getMchatThemeById(themeId?: string | null): MchatThemePreset {
  const clean = (themeId || '').trim();
  return MCHAT_THEMES.find((t) => t.id === clean) || MCHAT_THEMES[0];
}

function themeLocalStorageKey(uid: string): string {
  return `malosha_mchat_theme_v1:${uid}`;
}

export function readLocalUserMchatTheme(uid?: string | null): string {
  if (typeof window === 'undefined' || !uid) return DEFAULT_MCHAT_THEME_ID;
  try {
    const val = window.localStorage.getItem(themeLocalStorageKey(uid));
    return val ? getMchatThemeById(val).id : DEFAULT_MCHAT_THEME_ID;
  } catch {
    return DEFAULT_MCHAT_THEME_ID;
  }
}

export function writeLocalUserMchatTheme(uid: string | null | undefined, themeId: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(themeLocalStorageKey(uid), getMchatThemeById(themeId).id);
  } catch {
    // Ignore storage errors
  }
}

export const MAI_CLASSIC_THEME: MchatThemePreset = {
  id: 'mai_classic',
  nameSw: 'M-Ai Asilia',
  nameEn: 'M-Ai Classic',
  isDark: false,
  canvasBackground: '#EFEAE2',
  footerBackground: 'transparent',
  doodleOpacity: 0.11,
  ownBubbleBg: '#D9FDD3',
  ownBubbleText: '#111B21',
  ownMetaText: '#667781',
  peerBubbleBg: '#FFFFFF',
  peerBubbleText: '#111B21',
  peerMetaText: '#667781',
  dateBadgeBg: 'rgba(255,255,255,0.94)',
  dateBadgeText: '#54656F',
  previewSwatches: ['#EFEAE2', '#FFFFFF', '#008069'],
};

export const MAI_THEMES: readonly MchatThemePreset[] = [MAI_CLASSIC_THEME, ...MCHAT_THEMES];

export const DEFAULT_MAI_THEME_ID = 'mai_classic';

export function getMAiThemeById(themeId?: string | null): MchatThemePreset {
  const clean = (themeId || '').trim();
  return MAI_THEMES.find((t) => t.id === clean) || MAI_CLASSIC_THEME;
}

function mAiThemeLocalStorageKey(uid?: string | null): string {
  return `malosha_mai_theme_v1:${uid || 'guest'}`;
}

export function readLocalUserMAiTheme(uid?: string | null): string {
  if (typeof window === 'undefined') return DEFAULT_MAI_THEME_ID;
  try {
    const val = window.localStorage.getItem(mAiThemeLocalStorageKey(uid));
    return val ? getMAiThemeById(val).id : DEFAULT_MAI_THEME_ID;
  } catch {
    return DEFAULT_MAI_THEME_ID;
  }
}

export function writeLocalUserMAiTheme(uid: string | null | undefined, themeId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(mAiThemeLocalStorageKey(uid), getMAiThemeById(themeId).id);
  } catch {
    // Ignore storage errors
  }
}

export type MAiDoodleLevel = 'faint' | 'medium' | 'none';

function mAiDoodleLevelStorageKey(uid?: string | null): string {
  return `malosha_mai_doodle_v1:${uid || 'guest'}`;
}

export function readLocalUserMAiDoodleLevel(uid?: string | null): MAiDoodleLevel {
  if (typeof window === 'undefined') return 'faint';
  try {
    const val = window.localStorage.getItem(mAiDoodleLevelStorageKey(uid));
    if (val === 'faint' || val === 'medium' || val === 'none') return val;
    return 'faint';
  } catch {
    return 'faint';
  }
}

export function writeLocalUserMAiDoodleLevel(
  uid: string | null | undefined,
  level: MAiDoodleLevel
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(mAiDoodleLevelStorageKey(uid), level);
  } catch {
    // Ignore storage errors
  }
}

export interface MAiCustomWallpaper {
  dataUrl: string;
  dimOpacity: number;
  isDarkBackdrop: boolean;
}

function mAiWallpaperStorageKey(uid?: string | null): string {
  return `malosha_mai_wallpaper_v1:${uid || 'guest'}`;
}

export function readLocalUserMAiWallpaper(uid?: string | null): MAiCustomWallpaper | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(mAiWallpaperStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MAiCustomWallpaper>;
    if (typeof parsed?.dataUrl !== 'string' || !parsed.dataUrl.startsWith('data:image/')) {
      return null;
    }
    return {
      dataUrl: parsed.dataUrl,
      dimOpacity:
        typeof parsed.dimOpacity === 'number' && parsed.dimOpacity >= 0 && parsed.dimOpacity <= 0.85
          ? parsed.dimOpacity
          : 0.35,
      isDarkBackdrop: Boolean(parsed.isDarkBackdrop),
    };
  } catch {
    return null;
  }
}

export function writeLocalUserMAiWallpaper(
  uid: string | null | undefined,
  wallpaper: MAiCustomWallpaper | null
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const key = mAiWallpaperStorageKey(uid);
    if (!wallpaper) {
      window.localStorage.removeItem(key);
      return true;
    }
    window.localStorage.setItem(key, JSON.stringify(wallpaper));
    return true;
  } catch {
    return false;
  }
}

