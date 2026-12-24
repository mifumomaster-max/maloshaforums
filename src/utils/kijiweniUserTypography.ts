import { useEffect, useState } from 'react';
import {
  KIJIWENI_FONT_STYLES,
  KijiweniFontOption,
  KijiweniFontStyle,
  getKijiweniFontMeta,
  normalizeKijiweniFontStyle,
} from '../types';

export type KijiweniUserFontChoice = 'auto' | KijiweniFontStyle;

export interface KijiweniUserTypographyPrefs {
  titleFont: KijiweniUserFontChoice;
  bodyFont: KijiweniUserFontChoice;
  updatedAt: number;
}

const STORAGE_PREFIX = 'malosha_kijiweni_user_fonts_v1:';
const GLOBAL_STORAGE_KEY = `${STORAGE_PREFIX}global`;
const USER_FONTS_CHANGE_EVENT = 'malosha-kijiweni-user-fonts-changed';

const DEFAULT_PREFS: KijiweniUserTypographyPrefs = {
  titleFont: 'auto',
  bodyFont: 'auto',
  updatedAt: 0,
};

function sanitizeChoice(raw: unknown): KijiweniUserFontChoice {
  if (raw === 'auto' || !raw) return 'auto';
  return normalizeKijiweniFontStyle(raw);
}

function storageKeyForUid(uid?: string | null): string {
  return `${STORAGE_PREFIX}${uid || 'global'}`;
}

function parseStoredPrefs(raw: string | null): KijiweniUserTypographyPrefs | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<KijiweniUserTypographyPrefs>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      titleFont: sanitizeChoice(parsed.titleFont),
      bodyFont: sanitizeChoice(parsed.bodyFont),
      updatedAt: Number(parsed.updatedAt || 0) || 0,
    };
  } catch {
    return null;
  }
}

export function readKijiweniUserTypography(uid?: string | null): KijiweniUserTypographyPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS };
  try {
    if (uid) {
      const scoped = parseStoredPrefs(window.localStorage.getItem(storageKeyForUid(uid)));
      if (scoped) return scoped;
    }
    const globalPrefs = parseStoredPrefs(window.localStorage.getItem(GLOBAL_STORAGE_KEY));
    if (globalPrefs) return globalPrefs;
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_PREFS };
}

export function writeKijiweniUserTypography(
  uid: string | null | undefined,
  patch: Partial<Pick<KijiweniUserTypographyPrefs, 'titleFont' | 'bodyFont'>>
): KijiweniUserTypographyPrefs {
  const current = readKijiweniUserTypography(uid);
  const next: KijiweniUserTypographyPrefs = {
    titleFont: patch.titleFont !== undefined ? sanitizeChoice(patch.titleFont) : current.titleFont,
    bodyFont: patch.bodyFont !== undefined ? sanitizeChoice(patch.bodyFont) : current.bodyFont,
    updatedAt: Date.now(),
  };

  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(next);
    try {
      if (uid) {
        window.localStorage.setItem(storageKeyForUid(uid), serialized);
      }
      window.localStorage.setItem(GLOBAL_STORAGE_KEY, serialized);
      window.dispatchEvent(new CustomEvent(USER_FONTS_CHANGE_EVENT));
    } catch {
      // ignore storage quota errors
    }
  }

  return next;
}

export function resetKijiweniUserTypography(uid?: string | null): KijiweniUserTypographyPrefs {
  const next: KijiweniUserTypographyPrefs = { ...DEFAULT_PREFS, updatedAt: Date.now() };
  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(next);
    try {
      if (uid) {
        window.localStorage.setItem(storageKeyForUid(uid), serialized);
      }
      window.localStorage.setItem(GLOBAL_STORAGE_KEY, serialized);
      window.dispatchEvent(new CustomEvent(USER_FONTS_CHANGE_EVENT));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function subscribeKijiweniUserTypography(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange();
  window.addEventListener(USER_FONTS_CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(USER_FONTS_CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function useKijiweniUserTypography(uid?: string | null): KijiweniUserTypographyPrefs {
  const [prefs, setPrefs] = useState<KijiweniUserTypographyPrefs>(() =>
    readKijiweniUserTypography(uid)
  );

  useEffect(() => {
    setPrefs(readKijiweniUserTypography(uid));
    return subscribeKijiweniUserTypography(() => {
      setPrefs(readKijiweniUserTypography(uid));
    });
  }, [uid]);

  return prefs;
}

export function getUserFontOptionMeta(choice: KijiweniUserFontChoice): KijiweniFontOption | null {
  if (choice === 'auto') return null;
  return getKijiweniFontMeta(choice);
}

export const USER_FONT_CHOICES: ReadonlyArray<{
  id: KijiweniUserFontChoice;
  labelSw: string;
  labelEn: string;
  fontFamilyCss?: string;
}> = [
  {
    id: 'auto',
    labelSw: 'Chaguo-msingi',
    labelEn: 'Default',
  },
  ...KIJIWENI_FONT_STYLES.map((opt) => ({
    id: opt.id as KijiweniUserFontChoice,
    labelSw: opt.labelSw,
    labelEn: opt.labelEn,
    fontFamilyCss: opt.fontFamilyCss,
  })),
];
