import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkPlus,
  Check,
  Copy,
  Eye,
  Flag,
  Image as ImageIcon,
  Landmark,
  Layers,
  Loader2,
  Monitor,
  Move,
  Palette,
  PartyPopper,
  Redo2,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Smartphone,
  Snowflake,
  Sparkles,
  Star,
  Sticker,
  Trash2,
  Type,
  Undo2,
  Upload,
  Users,
  Wand2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { uploadImageToCloudinaryWithProgress } from '../services/cloudinaryService';
import {
  HeaderAccentStyle,
  HeaderAnimationEffect,
  HeaderAnimationSpeed,
  HeaderFontStyle,
  HeaderLayoutStyle,
  HeaderLetterDecor,
  HeaderOccasionCategory,
  HeaderPeopleScene,
  HeaderStickerItem,
  HeaderStickerKind,
  HeaderStickerMotion,
  HeaderSurfaceStyle,
  HeaderThemeSettings,
  HeaderWordmarkAnimation,
  HeaderWordmarkDoodleStyle,
} from '../types';
import {
  DEFAULT_HEADER_THEME_SETTINGS,
  DOODLE_LETTER_PALETTES,
  HEADER_COPY_INSPIRATIONS,
  HEADER_OCCASION_PRESETS,
  sanitizeHeaderThemeSettings,
} from '../utils/headerThemePresets';
import {
  HeaderPreviewCanvas,
  HeaderStickerIllustration,
} from './HeaderVisualLayers';
import { SafeRangeSlider, ScrollGuardBanner, StudioAccordion } from './StudioUiPrimitives';

interface HeaderThemeStudioProps {
  currentTheme: HeaderThemeSettings;
  userDisplayName: string;
  onPublishTheme: (theme: HeaderThemeSettings) => Promise<void>;
  onResetTheme: () => Promise<void>;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

const LIBRARY_STORAGE_KEY = 'malosha_header_studio_library_v2';

interface SavedLibraryTheme {
  id: string;
  name: string;
  savedAt: string;
  theme: HeaderThemeSettings;
}

type StudioToolId =
  | 'doodle'
  | 'stickers_people'
  | 'presets'
  | 'colors_bg'
  | 'copy_ticker'
  | 'structure_fx';

const OCCASION_CATEGORIES: {
  id: 'all' | HeaderOccasionCategory;
  labelSw: string;
  labelEn: string;
}[] = [
  { id: 'all', labelSw: 'Zote', labelEn: 'All' },
  { id: 'new_year', labelSw: 'Mwaka Mpya', labelEn: 'New Year' },
  { id: 'christmas', labelSw: 'Krismasi', labelEn: 'Christmas' },
  { id: 'religious', labelSw: 'Kidini', labelEn: 'Religious' },
  { id: 'government', labelSw: 'Kiserikali', labelEn: 'National' },
  { id: 'system', labelSw: 'Kimfumo', labelEn: 'Platform' },
  { id: 'default', labelSw: 'Kawaida', labelEn: 'Classic' },
];

const STICKER_CATALOG: { kind: HeaderStickerKind; sw: string; en: string }[] = [
  { kind: 'firework', sw: 'Fashifashi', en: 'Firework' },
  { kind: 'christmas_tree', sw: 'Mti wa Krismasi', en: 'Christmas Tree' },
  { kind: 'santa_gift', sw: 'Zawadi', en: 'Holiday Gift' },
  { kind: 'crescent_lantern', sw: 'Mwezi & Taa (Eid)', en: 'Crescent & Lantern' },
  { kind: 'tz_flag', sw: 'Bendera ya Taifa', en: 'National Flag' },
  { kind: 'balloon_cluster', sw: 'Maputo', en: 'Balloons' },
  { kind: 'confetti_popper', sw: 'Popper', en: 'Confetti Popper' },
  { kind: 'crown', sw: 'Taji la Dhahabu', en: 'Gold Crown' },
  { kind: 'dove_peace', sw: 'Njiwa wa Amani', en: 'Peace Dove' },
  { kind: 'star_burst', sw: 'Nyota Angavu', en: 'Star Burst' },
  { kind: 'trophy', sw: 'Kombe la Ushindi', en: 'Trophy' },
  { kind: 'heart_spark', sw: 'Moyo wa Upendo', en: 'Spark Heart' },
  { kind: 'people_cheer', sw: 'Watu Wakishangilia', en: 'Cheering People' },
  { kind: 'graduation', sw: 'Kofia ya Elimu', en: 'Graduation Cap' },
];

export const HeaderThemeStudio: React.FC<HeaderThemeStudioProps> = ({
  currentTheme,
  userDisplayName,
  onPublishTheme,
  onResetTheme,
  onToast,
}) => {
  const { lang, tr } = useLanguage();
  const [draft, setDraft] = useState<HeaderThemeSettings>(() =>
    sanitizeHeaderThemeSettings(currentTheme)
  );
  const [undoStack, setUndoStack] = useState<HeaderThemeSettings[]>([]);
  const [redoStack, setRedoStack] = useState<HeaderThemeSettings[]>([]);
  const [activeTool, setActiveTool] = useState<StudioToolId>('doodle');
  const [occasionFilter, setOccasionFilter] = useState<'all' | HeaderOccasionCategory>('all');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewBackdrop, setPreviewBackdrop] = useState<'light' | 'dark'>('light');
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [selectedLetterIdx, setSelectedLetterIdx] = useState<number>(0);
  const [scrollGuardLocked, setScrollGuardLocked] = useState<boolean>(false);
  const unlockForEditing = () => {
    setScrollGuardLocked(false);
    onToast(
      tr(
        'Ulinzi umefunguliwa — sasa unaweza kuburuta stika na kubadili vipimo.',
        'Editing unlocked — you can now drag stickers and adjust sliders.'
      )
    );
  };
  const toggleScrollGuard = () => {
    setScrollGuardLocked((prev) => {
      const next = !prev;
      onToast(
        next
          ? tr(
              'Ulinzi wa Scroll Umewashwa — stika na vipimo vimefungwa.',
              'Scroll Guard ON — stickers & sliders locked for safe scrolling.'
            )
          : tr(
              'Ulinzi Umezimwa — buruta stika na badili vipimo.',
              'Scroll Guard OFF — sticker dragging and sliders enabled.'
            )
      );
      return next;
    });
  };

  const [publishing, setPublishing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadingDoodle, setUploadingDoodle] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryNameInput, setLibraryNameInput] = useState('');
  const [savedLibrary, setSavedLibrary] = useState<SavedLibraryTheme[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(LIBRARY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const doodleFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(sanitizeHeaderThemeSettings(currentTheme));
    setUndoStack([]);
    setRedoStack([]);
  }, [currentTheme]);

  const hasPendingChanges = useMemo(() => {
    const a = sanitizeHeaderThemeSettings(draft);
    const b = sanitizeHeaderThemeSettings(currentTheme);
    return (
      JSON.stringify({ ...a, updatedAt: null, updatedBy: '' }) !==
      JSON.stringify({ ...b, updatedAt: null, updatedBy: '' })
    );
  }, [draft, currentTheme]);

  const commitDraft = (
    updater: HeaderThemeSettings | ((prev: HeaderThemeSettings) => HeaderThemeSettings),
    recordHistory = true
  ) => {
    setDraft((prev) => {
      const nextRaw = typeof updater === 'function' ? updater(prev) : updater;
      const next: HeaderThemeSettings = {
        ...nextRaw,
        enabled:
          typeof updater === 'function'
            ? nextRaw.enabled
            : nextRaw.enabled,
      };
      if (recordHistory) {
        setUndoStack((u) => [...u.slice(-29), prev]);
        setRedoStack([]);
      }
      return next;
    });
  };

  const updateDraft = (patch: Partial<HeaderThemeSettings>, recordHistory = true) => {
    commitDraft(
      (prev) => ({
        ...prev,
        ...patch,
        enabled: patch.enabled !== undefined ? patch.enabled : true,
      }),
      recordHistory
    );
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, draft]);
    setDraft(prevSnapshot);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, draft]);
    setDraft(nextSnapshot);
  };

  const handleInspireRandom = () => {
    const festive = HEADER_OCCASION_PRESETS.filter((p) => p.id !== 'default');
    const others = festive.filter((p) => p.id !== draft.presetId);
    const pool = others.length > 0 ? others : festive;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    commitDraft({ ...pick.theme });
    setSelectedStickerId(pick.theme.stickers[0]?.id || null);
    onToast(
      tr(
        `Wazo jipya la Doodle: "${pick.nameSw}" limewekwa kwenye Stage!`,
        `Doodle inspiration: "${pick.nameEn}" loaded onto Stage!`
      )
    );
  };

  const applyPreset = (presetId: string) => {
    const found = HEADER_OCCASION_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    commitDraft({
      ...found.theme,
      backgroundImageUrl: draft.backgroundImageUrl,
      backgroundImageOpacity: draft.backgroundImageOpacity,
      backgroundScrimOpacity: draft.backgroundScrimOpacity,
      backgroundImageBlur: draft.backgroundImageBlur,
      backgroundImagePosition: draft.backgroundImagePosition,
    });
    setSelectedStickerId(found.theme.stickers[0]?.id || null);
    onToast(
      tr(
        `Kiolezo "${found.nameSw}" kimewekwa kwenye Preview!`,
        `Preset "${found.nameEn}" loaded into Preview!`
      )
    );
  };

  const handleUploadBgImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBg(true);
    setUploadProgress(5);
    try {
      const url = await uploadImageToCloudinaryWithProgress(file, (pct) => setUploadProgress(pct));
      updateDraft({
        backgroundImageUrl: url,
        surfaceStyle: draft.surfaceStyle === 'solid' ? 'image_scrim' : draft.surfaceStyle,
      });
      onToast(tr('Picha ya background imepakiwa!', 'Background photo uploaded!'));
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kupakia picha.', 'Failed to upload image.'),
        'error'
      );
    } finally {
      setUploadingBg(false);
      setUploadProgress(0);
    }
  };

  const handleUploadDoodleLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingDoodle(true);
    setUploadProgress(5);
    try {
      const url = await uploadImageToCloudinaryWithProgress(file, (pct) => setUploadProgress(pct));
      updateDraft({
        customDoodleLogoUrl: url,
        wordmarkDoodleStyle: 'custom_image',
      });
      onToast(tr('Picha yako ya Doodle ya Jina imepakiwa!', 'Custom Doodle wordmark image uploaded!'));
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kupakia Doodle.', 'Failed to upload Doodle.'),
        'error'
      );
    } finally {
      setUploadingDoodle(false);
      setUploadProgress(0);
    }
  };

  const addSticker = (kind: HeaderStickerKind) => {
    if (draft.stickers.length >= 8) {
      onToast(
        tr('Unaweza kuweka stika zisizozidi 8 kwa wakati mmoja.', 'Maximum 8 stickers allowed on the Header.'),
        'error'
      );
      return;
    }
    const id = `stk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const xOffsets = [10, 88, 22, 76, 36, 64, 14, 84];
    const newStk: HeaderStickerItem = {
      id,
      kind,
      xPct: xOffsets[draft.stickers.length % xOffsets.length],
      yPct: draft.stickers.length % 2 === 0 ? 34 : 62,
      scalePct: 100,
      rotationDeg: 0,
      motion: 'float',
    };
    updateDraft({ stickers: [...draft.stickers, newStk] });
    setSelectedStickerId(id);
  };

  const updateSticker = (id: string, patch: Partial<HeaderStickerItem>, recordHistory = false) => {
    commitDraft(
      (prev) => ({
        ...prev,
        enabled: true,
        stickers: prev.stickers.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }),
      recordHistory
    );
  };

  const moveStickerDirect = (id: string, xPct: number, yPct: number) => {
    if (scrollGuardLocked) return;
    updateSticker(id, { xPct, yPct }, false);
  };

  const removeSticker = (id: string) => {
    updateDraft({ stickers: draft.stickers.filter((s) => s.id !== id) });
    if (selectedStickerId === id) setSelectedStickerId(null);
  };

  const duplicateSticker = (stk: HeaderStickerItem) => {
    if (draft.stickers.length >= 8) {
      onToast(tr('Kikomo cha stika 8 kimefikiwa.', 'Sticker limit (8) reached.'), 'error');
      return;
    }
    const copyId = `stk-${Date.now().toString(36)}`;
    const copy: HeaderStickerItem = {
      ...stk,
      id: copyId,
      xPct: Math.min(95, stk.xPct + 6),
      yPct: Math.min(88, stk.yPct + 8),
    };
    updateDraft({ stickers: [...draft.stickers, copy] });
    setSelectedStickerId(copyId);
  };

  const persistLibrary = (items: SavedLibraryTheme[]) => {
    setSavedLibrary(items);
    try {
      window.localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage error
    }
  };

  const handleSaveToLibrary = () => {
    const cleanName =
      libraryNameInput.trim() ||
      draft.doodleStoryTitle ||
      draft.occasionBadgeText ||
      `Doodle ${new Date().toLocaleDateString()}`;
    const nextItem: SavedLibraryTheme = {
      id: `lib-${Date.now().toString(36)}`,
      name: cleanName.slice(0, 48),
      savedAt: new Date().toISOString(),
      theme: sanitizeHeaderThemeSettings(draft),
    };
    persistLibrary([nextItem, ...savedLibrary].slice(0, 16));
    setLibraryNameInput('');
    onToast(tr(`Imehifadhiwa kwenye Maktaba: "${nextItem.name}"`, `Saved to Library: "${nextItem.name}"`));
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await onPublishTheme(sanitizeHeaderThemeSettings(draft));
      onToast(
        draft.enabled
          ? tr(
              'Muonekano wa Kisasa wa Header umechapishwa live kwa watumiaji wote!',
              'Modern Header Doodle published live to all users!'
            )
          : tr('Header imerejeshwa kwenye muonekano wa kawaida.', 'Header restored to classic look.')
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kuchapisha Header.', 'Failed to publish Header.'),
        'error'
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      commitDraft({ ...DEFAULT_HEADER_THEME_SETTINGS });
      setSelectedStickerId(null);
      await onResetTheme();
      onToast(tr('Header imerejeshwa kwenye muonekano wa kawaida.', 'Header reset to classic Malosha style.'));
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kurejesha Header.', 'Failed to reset Header.'),
        'error'
      );
    } finally {
      setResetting(false);
    }
  };

  const visiblePresets = useMemo(() => {
    if (occasionFilter === 'all') return HEADER_OCCASION_PRESETS;
    return HEADER_OCCASION_PRESETS.filter((p) => p.category === occasionFilter);
  }, [occasionFilter]);

  const selectedSticker = useMemo(
    () => draft.stickers.find((s) => s.id === selectedStickerId) || null,
    [draft.stickers, selectedStickerId]
  );

  const wordmarkChars = useMemo(
    () => Array.from(draft.wordmarkCustomText || 'Malosha Forums').filter((c) => c !== ' '),
    [draft.wordmarkCustomText]
  );

  return (
    <section className="space-y-3 sm:space-y-4">
      {/* Studio Top Command Bar */}
      <div className="rounded-none border-x-0 border-y border-slate-200 bg-white sm:rounded-2xl sm:border sm:shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0E2640] to-[#1D4E89] text-amber-300 shadow-xs">
              <Wand2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                {tr('Malosha Header & Doodle Studio', 'Malosha Header & Doodle Studio')}
              </h2>
              <p className="text-xs text-slate-500">
                {tr(
                  'Buni muonekano wa jina la mfumo kama Google Doodle, panga stika kwa mkono, na hakiki live.',
                  'Transform the brand wordmark like Google Doodles, drag animated stickers, and preview live.'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Undo / Redo */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                title={tr('Rudisha nyuma (Undo)', 'Undo')}
                aria-label={tr('Rudisha nyuma', 'Undo')}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white disabled:opacity-35"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                title={tr('Songa mbele (Redo)', 'Redo')}
                aria-label={tr('Songa mbele', 'Redo')}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white disabled:opacity-35"
              >
                <Redo2 className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleInspireRandom}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-100"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Nipe Wazo', 'Inspire Me')}</span>
            </button>

            <button
              type="button"
              onClick={() => setLibraryOpen((p) => !p)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                libraryOpen
                  ? 'border-[#0E2640] bg-[#0E2640] text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Maktaba', 'Library')} ({savedLibrary.length})</span>
            </button>

            <button
              type="button"
              onClick={() =>
                commitDraft((prev) => ({
                  ...prev,
                  enabled: !prev.enabled,
                }))
              }
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                draft.enabled
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-slate-100 text-slate-700'
              }`}
            >
              <span>
                {draft.enabled ? tr('Imewashwa', 'Decor Active') : tr('Imezimwa', 'Decor Off')}
              </span>
            </button>
          </div>
        </div>

        {/* Collapsible Personal Theme Library Drawer */}
        {libraryOpen && (
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 items-center gap-2">
                <input
                  type="text"
                  maxLength={48}
                  value={libraryNameInput}
                  onChange={(e) => setLibraryNameInput(e.target.value)}
                  placeholder={tr('Andika jina la kuhifadhi design hii...', 'Name this header design...')}
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveToLibrary}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0E2640] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#163A5F]"
                >
                  <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{tr('Hifadhi', 'Save')}</span>
                </button>
              </div>
            </div>

            {savedLibrary.length === 0 ? (
              <p className="mt-2.5 text-xs text-slate-500">
                {tr(
                  'Bado hujatunza design kwenye maktaba yako. Buni Header hapo chini kisha uihifadhi hapa kwa matumizi ya baadaye.',
                  'No saved custom designs yet. Customize your Header below and save snapshots here to reuse anytime.'
                )}
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {savedLibrary.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        commitDraft(sanitizeHeaderThemeSettings(item.theme));
                        onToast(tr(`Design "${item.name}" imefunguliwa!`, `Loaded "${item.name}"!`));
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-bold text-slate-900">{item.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {item.theme.wordmarkCustomText} · {item.theme.stickers.length}{' '}
                        {tr('stika', 'stickers')}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => persistLibrary(savedLibrary.filter((x) => x.id !== item.id))}
                      aria-label={tr('Futa', 'Delete')}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Interactive Live Canvas Stage */}
        <div className="p-2.5 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
              <Eye className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
              <span className="font-extrabold">
                {tr('Stage ya Moja kwa Moja (Live Interactive Canvas)', 'Live Interactive Studio Stage')}
              </span>
              {draft.stickers.length > 0 && (
                <span className="text-[11px] text-slate-500">
                  · {tr('Buruta stika kubadilisha nafasi', 'Drag stickers directly on header')}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasPendingChanges ? (
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                  {tr('Mabadiliko hayajachapishwa', 'Unpublished edits')}
                </span>
              ) : (
                <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                  {tr('Iko hewani sasa', 'Synced live')}
                </span>
              )}

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewBackdrop('light')}
                  className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                    previewBackdrop === 'light'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  {tr('Mwangaza', 'Light')}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewBackdrop('dark')}
                  className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                    previewBackdrop === 'dark'
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  {tr('Giza', 'Dark')}
                </button>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold ${
                    previewViewport === 'desktop'
                      ? 'bg-white text-[#0E2640] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Kompyuta', 'Desktop')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold ${
                    previewViewport === 'mobile'
                      ? 'bg-white text-[#0E2640] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Simu', 'Mobile')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Scroll Guard Banner */}
          <div className="mb-3">
            <ScrollGuardBanner locked={scrollGuardLocked} onToggle={toggleScrollGuard} compact />
          </div>

          {/* Realistic Page Canvas Surrounding Header */}
          <div
            className={`rounded-2xl border p-3 sm:p-4 transition-colors ${
              previewBackdrop === 'dark'
                ? 'border-slate-800 bg-slate-950'
                : 'border-slate-200 bg-[#F1F4F8]'
            }`}
          >
            <HeaderPreviewCanvas
              theme={draft}
              userDisplayName={userDisplayName}
              lang={lang}
              viewportMode={previewViewport}
              selectedStickerId={selectedStickerId}
              onSelectSticker={scrollGuardLocked ? undefined : setSelectedStickerId}
              onMoveSticker={scrollGuardLocked ? undefined : moveStickerDirect}
            />

            {/* Subtle Simulated Feed Skeleton Below Header for Real Context */}
            <div
              aria-hidden="true"
              className={`mx-auto mt-3 grid gap-2.5 opacity-45 ${
                previewViewport === 'mobile' ? 'max-w-[390px] grid-cols-1' : 'grid-cols-3'
              }`}
            >
              <div
                className={`h-8 rounded-xl border ${
                  previewBackdrop === 'dark'
                    ? 'border-slate-800 bg-slate-900'
                    : 'border-slate-200 bg-white'
                }`}
              />
              {previewViewport === 'desktop' && (
                <>
                  <div
                    className={`h-8 rounded-xl border ${
                      previewBackdrop === 'dark'
                        ? 'border-slate-800 bg-slate-900'
                        : 'border-slate-200 bg-white'
                    }`}
                  />
                  <div
                    className={`h-8 rounded-xl border ${
                      previewBackdrop === 'dark'
                        ? 'border-slate-800 bg-slate-900'
                        : 'border-slate-200 bg-white'
                    }`}
                  />
                </>
              )}
            </div>
          </div>

          {/* Publish / Reset Action Footer */}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              disabled={resetting || publishing}
              onClick={() => void handleReset()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
            >
              {resetting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{tr('Rejesha Muonekano Halisi', 'Reset Classic Look')}</span>
            </button>

            <button
              type="button"
              disabled={publishing || resetting}
              onClick={() => void handlePublish()}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0E2640] via-[#163A5F] to-[#1D4E89] px-6 py-2.5 text-sm font-extrabold text-white shadow-md transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            >
              {publishing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
              )}
              <span>
                {publishing
                  ? tr('Inachapisha...', 'Publishing...')
                  : tr('Chapisha Kwenye Header', 'Publish to Live Header')}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 2-Column Pro Studio Inspector Dock */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Studio Tool Rail */}
        <aside className="lg:col-span-3">
          <div
            role="tablist"
            aria-label={tr('Zana za Studio ya Header', 'Header Studio Tools')}
            className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs sm:grid-cols-3 lg:grid-cols-1"
          >
            {(
              [
                {
                  id: 'doodle',
                  icon: Wand2,
                  sw: 'Doodle ya Jina',
                  en: 'Wordmark Doodle',
                  subSw: 'Herufi, kofia & picha ya nembo',
                  subEn: 'Letters, caps & logo art',
                },
                {
                  id: 'stickers_people',
                  icon: Sticker,
                  sw: 'Stika & Watu',
                  en: 'Stickers & People',
                  subSw: 'Buruta stika + matukio ya watu',
                  subEn: 'Draggable props + people scenes',
                },
                {
                  id: 'presets',
                  icon: PartyPopper,
                  sw: 'Maktaba ya Sikukuu',
                  en: 'Holiday Gallery',
                  subSw: 'Violezo vya papo hapo',
                  subEn: 'Curated event themes',
                },
                {
                  id: 'colors_bg',
                  icon: Palette,
                  sw: 'Rangi & Picha',
                  en: 'Colors & Photo',
                  subSw: 'Picha ya nyuma & palette',
                  subEn: 'Backdrop image & gradients',
                },
                {
                  id: 'copy_ticker',
                  icon: Type,
                  sw: 'Maneno & Mkanda',
                  en: 'Copy & Ticker',
                  subSw: 'Salamu & mkanda unaopita',
                  subEn: 'Greetings & scrolling marquee',
                },
                {
                  id: 'structure_fx',
                  icon: SlidersHorizontal,
                  sw: 'Muundo & Animation',
                  en: 'Layout & FX',
                  subSw: 'Muundo, fonti & cheche',
                  subEn: 'Structure, typography & particles',
                },
              ] as const
            ).map((tool) => {
              const Icon = tool.icon;
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTool(tool.id)}
                  className={`flex min-h-[48px] items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all ${
                    active
                      ? 'bg-[#0E2640] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-amber-300' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold">{tr(tool.sw, tool.en)}</p>
                    <p
                      className={`hidden truncate text-[10px] lg:block ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {tr(tool.subSw, tool.subEn)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Active Inspector Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:col-span-9">
          {/* PANEL 1: GOOGLE-DOODLE WORDMARK DESIGNER */}
          {activeTool === 'doodle' && (
            <div className="space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {tr('Badilisha Neno "Malosha" Kama Google Doodle', 'Google-Doodle Wordmark Designer')}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {tr(
                    'Pamba herufi moja moja kwa rangi, kofia za sherehe, bendera, taa, mwendo, au pakia mchoro wako wa nembo.',
                    'Color individual letters, perch festive caps/flags/lanterns on letters, animate them, or upload custom artwork.'
                  )}
                </p>
              </div>

              {/* Wordmark Display, Animation & Style */}
              <StudioAccordion
                title={tr('Jina, Mwendo & Mtindo wa Doodle', 'Wordmark Text, Motion & Style')}
                subtitle={draft.wordmarkCustomText || 'Malosha Forums'}
                icon={<Wand2 className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                defaultOpen={false}
                tone="slate"
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        {tr('Jina Linaloonekana Kwenye Header', 'Wordmark Display Text')}
                      </label>
                      <input
                        type="text"
                        maxLength={36}
                        value={draft.wordmarkCustomText ?? ''}
                        onChange={(e) => updateDraft({ wordmarkCustomText: e.target.value })}
                        placeholder="Malosha Forums"
                        className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        {tr('Mwendo wa Herufi za Doodle', 'Wordmark Animation')}
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                        {(
                          [
                            { id: 'none', sw: 'Tulia', en: 'Still' },
                            { id: 'wave', sw: 'Wimbi', en: 'Wave' },
                            { id: 'bounce', sw: 'Dunda', en: 'Bounce' },
                            { id: 'swing', sw: 'Bembea', en: 'Swing' },
                            { id: 'shimmer', sw: 'Ng’aa', en: 'Glow' },
                          ] as { id: HeaderWordmarkAnimation; sw: string; en: string }[]
                        ).map((anim) => (
                          <button
                            key={anim.id}
                            type="button"
                            onClick={() => updateDraft({ wordmarkAnimation: anim.id })}
                            className={`min-h-[42px] rounded-xl border text-xs font-bold ${
                              draft.wordmarkAnimation === anim.id
                                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {tr(anim.sw, anim.en)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Wordmark Style Cards */}
                  <div>
                    <label className="mb-2 block text-xs font-bold text-slate-700">
                      {tr('Mtindo wa Doodle ya Jina', 'Doodle Wordmark Style')}
                    </label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(
                        [
                          { id: 'classic', sw: 'Kawaida (Nyeupe)', en: 'Classic Solid' },
                          { id: 'multicolor', sw: 'Rangi Za Google Doodle', en: 'Doodle Multicolor' },
                          { id: 'festive_hats', sw: 'Sherehe & Kofia', en: 'Festive & Hats' },
                          { id: 'neon_gold', sw: 'Dhahabu Inayong’aa', en: 'Luminous Gold' },
                          { id: 'national_colors', sw: 'Rangi za Taifa', en: 'National Colors' },
                          { id: 'lantern_lit', sw: 'Taa za Sikukuu', en: 'Lantern Lit' },
                          { id: 'custom_image', sw: 'Picha Yangu ya Nembo', en: 'Custom Logo Art' },
                        ] as { id: HeaderWordmarkDoodleStyle; sw: string; en: string }[]
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => updateDraft({ wordmarkDoodleStyle: st.id })}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                            draft.wordmarkDoodleStyle === st.id
                              ? 'border-[#1D4E89] bg-[#1D4E89] text-white shadow-xs'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {tr(st.sw, st.en)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </StudioAccordion>

              {/* Custom Doodle Artwork Upload when custom_image selected */}
              {draft.wordmarkDoodleStyle === 'custom_image' ? (
                <StudioAccordion
                  title={tr('Pakia Mchoro Wako wa Doodle', 'Upload Custom Doodle Logo')}
                  icon={<Upload className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                  defaultOpen={false}
                  tone="sky"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">
                        {tr('Pakia Mchoro Wako wa Doodle (PNG/WEBP yenye uwazi ni bora zaidi)', 'Upload Custom Illustrated Doodle Logo')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {tr('Itachukua nafasi ya jina la kawaida kwenye Header.', 'Replaces the standard text wordmark on the Header.')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={doodleFileInputRef}
                        type="file"
                        accept="image/png,image/webp,image/gif,image/jpeg"
                        className="hidden"
                        onChange={(e) => void handleUploadDoodleLogo(e)}
                      />
                      <button
                        type="button"
                        disabled={uploadingDoodle}
                        onClick={() => doodleFileInputRef.current?.click()}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0E2640] px-4 py-2 text-xs font-bold text-white hover:bg-[#163A5F]"
                      >
                        {uploadingDoodle ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                        <span>
                          {uploadingDoodle
                            ? `${uploadProgress}%`
                            : tr('Pakia Nembo ya Doodle', 'Upload Doodle Art')}
                        </span>
                      </button>
                      {draft.customDoodleLogoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft({ customDoodleLogoUrl: '', wordmarkDoodleStyle: 'multicolor' })
                          }
                          className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-red-200 bg-white px-3 text-xs font-bold text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </StudioAccordion>
              ) : (
                <>
                  {/* Letter-by-Letter Color & Topper Customizer */}
                  <StudioAccordion
                    title={tr('Rangi za Kila Herufi & Pambo la Herufi', 'Letter Colors & Festive Toppers')}
                    icon={<Palette className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />}
                    defaultOpen={false}
                    tone="slate"
                  >
                    <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-800">
                        {tr('Rangi ya Kila Herufi (Gusa Herufi Uibadilishe):', 'Letter-by-Letter Color Studio:')}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {DOODLE_LETTER_PALETTES.map((pal) => (
                          <button
                            key={pal.id}
                            type="button"
                            onClick={() =>
                              updateDraft({
                                letterColors: [...pal.colors],
                                wordmarkDoodleStyle:
                                  draft.wordmarkDoodleStyle === 'classic'
                                    ? 'multicolor'
                                    : draft.wordmarkDoodleStyle,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-bold text-slate-700 hover:border-[#1D4E89]"
                          >
                            <span className="flex -space-x-1">
                              {pal.colors.slice(0, 4).map((c, ci) => (
                                <span
                                  key={ci}
                                  style={{ backgroundColor: c }}
                                  className="h-2.5 w-2.5 rounded-full ring-1 ring-white"
                                />
                              ))}
                            </span>
                            <span>{tr(pal.nameSw.split(' ')[0], pal.nameEn.split(' ')[0])}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#0E2640] p-3">
                      {wordmarkChars.slice(0, 14).map((ch, idx) => {
                        const color =
                          draft.letterColors[idx % Math.max(1, draft.letterColors.length)] || '#FFFFFF';
                        const isSel = selectedLetterIdx === idx;
                        return (
                          <button
                            key={`pick-${idx}`}
                            type="button"
                            onClick={() => setSelectedLetterIdx(idx)}
                            style={{ color }}
                            className={`flex h-10 w-9 items-center justify-center rounded-lg font-display text-lg font-extrabold transition-all ${
                              isSel ? 'bg-white/20 ring-2 ring-amber-400 scale-105' : 'bg-white/5 hover:bg-white/10'
                            }`}
                          >
                            {ch}
                          </button>
                        );
                      })}

                      <div className="ml-auto flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-300">
                          {tr(`Herufi #${selectedLetterIdx + 1}:`, `Letter #${selectedLetterIdx + 1}:`)}
                        </span>
                        <input
                          type="color"
                          value={
                            draft.letterColors[
                              selectedLetterIdx % Math.max(1, draft.letterColors.length)
                            ] || '#FBBF24'
                          }
                          onChange={(e) => {
                            const nextColors = [...draft.letterColors];
                            while (nextColors.length <= selectedLetterIdx) {
                              nextColors.push('#FFFFFF');
                            }
                            nextColors[selectedLetterIdx] = e.target.value.toUpperCase();
                            updateDraft({
                              letterColors: nextColors,
                              wordmarkDoodleStyle:
                                draft.wordmarkDoodleStyle === 'classic'
                                  ? 'multicolor'
                                  : draft.wordmarkDoodleStyle,
                            });
                          }}
                          className="h-9 w-9 cursor-pointer rounded-lg border border-white/30 bg-transparent"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-700">
                        {tr('Pambo Juu / Kwenye Herufi (Letter Toppers)', 'Festive Letter Toppers')}
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
                        {(
                          [
                            { id: 'none', sw: 'Hakuna', en: 'None' },
                            { id: 'santa_hat', sw: 'Kofia ya Krismasi', en: 'Santa Hat' },
                            { id: 'party_hat', sw: 'Kofia ya Sherehe', en: 'Party Hat' },
                            { id: 'star_crown', sw: 'Taji', en: 'Crown' },
                            { id: 'mini_flag', sw: 'Bendera', en: 'Mini Flag' },
                            { id: 'lantern_hang', sw: 'Taa ya Eid', en: 'Lantern' },
                            { id: 'spark_halo', sw: 'Nyota Angavu', en: 'Sparkle' },
                          ] as { id: HeaderLetterDecor; sw: string; en: string }[]
                        ).map((dec) => (
                          <button
                            key={dec.id}
                            type="button"
                            onClick={() =>
                              updateDraft({
                                letterDecor: dec.id,
                                wordmarkDoodleStyle:
                                  draft.wordmarkDoodleStyle === 'classic'
                                    ? 'festive_hats'
                                    : draft.wordmarkDoodleStyle,
                              })
                            }
                            className={`min-h-[40px] rounded-xl border px-2 py-1.5 text-[11px] font-bold ${
                              draft.letterDecor === dec.id
                                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {tr(dec.sw, dec.en)}
                          </button>
                        ))}
                      </div>
                    </div>
                    </div>
                  </StudioAccordion>
                </>
              )}

              {/* Google-Doodle Interactive Clickable Story Card */}
              <StudioAccordion
                title={tr('Ujumbe wa Kufunguka Mtu Akigusa Doodle', 'Clickable Doodle Story Card')}
                subtitle={draft.doodleStoryTitle || tr('Hiari', 'Optional')}
                icon={<Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />}
                defaultOpen={false}
                tone="slate"
              >
                <div className="space-y-3">
                  <p className="text-[11px] text-slate-600">
                    {tr(
                      'Mwanachama akibonyeza nembo ya Malosha kwenye Header, kadi hii nzuri ya sherehe itafunguka!',
                      'When a member taps the decorated logo on the Header, this celebration story pops open!'
                    )}
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      maxLength={80}
                      value={draft.doodleStoryTitle ?? ''}
                      onChange={(e) => updateDraft({ doodleStoryTitle: e.target.value })}
                      placeholder={tr('Kichwa cha Doodle Story...', 'Doodle Story Title...')}
                      className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                    />
                    <input
                      type="text"
                      maxLength={260}
                      value={draft.doodleStoryBody ?? ''}
                      onChange={(e) => updateDraft({ doodleStoryBody: e.target.value })}
                      placeholder={tr('Ujumbe wa sherehe utakaosoma mtu akigusa...', 'Celebration message shown when clicked...')}
                      className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                    />
                  </div>
                </div>
              </StudioAccordion>
            </div>
          )}

          {/* PANEL 2: DRAGGABLE STICKERS & ANIMATED PEOPLE SCENE */}
          {activeTool === 'stickers_people' && (
            <div className="space-y-3">
              <StudioAccordion
                title={tr('Ongeza Stika za Sherehe Kwenye Header (Hadi 8)', 'Interactive Header Stickers (Up to 8)')}
                subtitle={`${draft.stickers.length} / 8`}
                icon={<Sticker className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                defaultOpen={false}
              >
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-500">
                    {tr(
                      'Gusa stika yoyote kuiweka kwenye Header, kisha fungua ulinzi hapo juu uiburutie popote!',
                      'Tap any sticker to drop it on the Header, then unlock editing above to drag it!'
                    )}
                  </p>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                    {STICKER_CATALOG.map((item) => (
                      <button
                        key={item.kind}
                        type="button"
                        onClick={() => addSticker(item.kind)}
                        className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-900 p-2 text-white transition-transform hover:scale-[1.03] hover:border-amber-400"
                      >
                        <HeaderStickerIllustration kind={item.kind} size={30} />
                        <span className="line-clamp-1 text-[10px] font-bold text-slate-200">
                          + {tr(item.sw, item.en)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </StudioAccordion>

              {/* Selected Sticker Transform Controls */}
              {draft.stickers.length > 0 && (
                <StudioAccordion
                  title={tr('Rekebisha Stika Zilizowekwa (Ukubwa, Mwinamo, Mwendo)', 'Selected Sticker Transform Controls')}
                  subtitle={`${draft.stickers.length} ${tr('stika', 'stickers')}`}
                  icon={<Move className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />}
                  defaultOpen={false}
                  tone="slate"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {draft.stickers.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelectedStickerId(s.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                            selectedStickerId === s.id
                              ? 'border-[#0E2640] bg-[#0E2640] text-white'
                              : 'border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          <span>#{idx + 1}</span>
                          <span className="capitalize">{s.kind.replace('_', ' ')}</span>
                        </button>
                      ))}
                    </div>

                    {selectedSticker ? (
                      <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
                        <SafeRangeSlider
                          label={tr('Ukubwa wa Stika', 'Sticker Scale')}
                          valueText={`${selectedSticker.scalePct}%`}
                          value={selectedSticker.scalePct}
                          min={50}
                          max={180}
                          locked={scrollGuardLocked}
                          onRequestUnlock={unlockForEditing}
                          onChange={(val) => updateSticker(selectedSticker.id, { scalePct: val })}
                        />

                        <SafeRangeSlider
                          label={tr('Mwinamo (Rotation)', 'Sticker Rotation')}
                          valueText={`${selectedSticker.rotationDeg}°`}
                          value={selectedSticker.rotationDeg}
                          min={-45}
                          max={45}
                          locked={scrollGuardLocked}
                          onRequestUnlock={unlockForEditing}
                          onChange={(val) => updateSticker(selectedSticker.id, { rotationDeg: val })}
                        />

                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            {tr('Mwendo wa Stika', 'Sticker Motion')}
                          </label>
                          <div className="grid grid-cols-2 gap-1">
                            {(['static', 'float', 'sway', 'pulse'] as HeaderStickerMotion[]).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => updateSticker(selectedSticker.id, { motion: m }, true)}
                                className={`min-h-[34px] rounded-lg border text-[11px] font-bold capitalize ${
                                  selectedSticker.motion === m
                                    ? 'border-[#0E2640] bg-[#0E2640] text-white'
                                    : 'border-slate-300 bg-white text-slate-700'
                                }`}
                              >
                                {m}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-end gap-2">
                          <button
                            type="button"
                            onClick={() => duplicateSticker(selectedSticker)}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>{tr('Nakili', 'Clone')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeSticker(selectedSticker.id)}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 text-xs font-bold text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{tr('Futa', 'Remove')}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        {tr(
                          'Bofya stika kwenye orodha hapo juu kuirekebisha.',
                          'Tap a sticker in the list above to resize, tilt, or delete it.'
                        )}
                      </p>
                    )}
                  </div>
                </StudioAccordion>
              )}

              {/* Animated People Scene Selector */}
              <StudioAccordion
                title={tr('Watu Kwenye Ukanda wa Juu (People Stage)', 'Animated People Scene')}
                icon={<Users className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />}
                defaultOpen={false}
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {(
                    [
                      { id: 'handshake', sw: 'Vijana Wakishikana Mikono', en: 'Youth Handshake' },
                      { id: 'celebrating', sw: 'Watu Wakishangilia Sherehe', en: 'Celebrating People' },
                      { id: 'greeting_pair', sw: 'Watu Wakisalimiana', en: 'Festive Greeting Pair' },
                      { id: 'national_parade', sw: 'Gwaride & Bendera ya Taifa', en: 'National Parade' },
                      { id: 'lanterns_people', sw: 'Watu & Taa za Sikukuu', en: 'Lanterns & People' },
                      { id: 'none', sw: 'Bila Watu (Maandishi Pekee)', en: 'No People' },
                    ] as { id: HeaderPeopleScene; sw: string; en: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => updateDraft({ peopleScene: item.id })}
                      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-xs font-bold transition-colors ${
                        draft.peopleScene === item.id
                          ? 'border-[#0E2640] bg-[#0E2640] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {tr(item.sw, item.en)}
                    </button>
                  ))}
                </div>
              </StudioAccordion>
            </div>
          )}

          {/* PANEL 3: HOLIDAY DOODLE GALLERY PRESETS */}
          {activeTool === 'presets' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {OCCASION_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setOccasionFilter(cat.id)}
                    className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                      occasionFilter === cat.id
                        ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {tr(cat.labelSw, cat.labelEn)}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {visiblePresets.map((preset) => {
                  const selected = draft.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all ${
                        selected
                          ? 'border-[#1D4E89] bg-sky-50/70 ring-2 ring-[#1D4E89]/25'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <div>
                        <div
                          style={{
                            backgroundImage: `linear-gradient(90deg, ${preset.theme.mainBgFrom}, ${preset.theme.mainBgVia}, ${preset.theme.mainBgTo})`,
                          }}
                          className="mb-3 flex h-12 items-center justify-between rounded-xl px-3 text-white shadow-xs"
                        >
                          <div className="flex items-center gap-1 font-display text-sm font-extrabold">
                            {Array.from(preset.theme.wordmarkCustomText.split(' ')[0] || 'Malosha').map(
                              (ch, ci) => (
                                <span
                                  key={ci}
                                  style={{
                                    color:
                                      preset.theme.wordmarkDoodleStyle === 'classic'
                                        ? '#FFFFFF'
                                        : preset.theme.letterColors[
                                            ci % preset.theme.letterColors.length
                                          ],
                                  }}
                                >
                                  {ch}
                                </span>
                              )
                            )}
                          </div>
                          <span
                            style={{ color: preset.theme.kickerColor }}
                            className="truncate text-[10px] font-black tracking-wide uppercase"
                          >
                            {preset.theme.occasionBadgeText || tr('Kawaida', 'Classic')}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-extrabold text-slate-900">
                            {tr(preset.nameSw, preset.nameEn)}
                          </h3>
                          {selected && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#1D4E89] px-2 py-0.5 text-[10px] font-bold text-white">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>{tr('Imechaguliwa', 'Active')}</span>
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {tr(preset.descSw, preset.descEn)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* PANEL 4: COLORS & BACKGROUND IMAGE */}
          {activeTool === 'colors_bg' && (
            <div className="space-y-3">
              <StudioAccordion
                title={tr('Picha ya Background ya Header', 'Header Background Photo')}
                subtitle={draft.backgroundImageUrl ? tr('Picha imewekwa', 'Photo uploaded') : tr('Chagua picha ya nyuma', 'Upload backdrop photo')}
                icon={<ImageIcon className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />}
                defaultOpen={false}
                tone="slate"
              >
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-slate-600">
                      {tr(
                        'Pakia picha yoyote nzuri ya mandhari au sherehe; dhibiti uwazi na kivuli ili maandishi yabaki angavu.',
                        'Upload any scenic or festive photo backdrop; tune opacity, blur, and contrast scrim.'
                      )}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={bgFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => void handleUploadBgImage(e)}
                      />
                      <button
                        type="button"
                        disabled={uploadingBg}
                        onClick={() => bgFileInputRef.current?.click()}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0E2640] px-4 py-2 text-xs font-bold text-white hover:bg-[#163A5F] disabled:opacity-60"
                      >
                        {uploadingBg ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Upload className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {uploadingBg
                            ? `${tr('Inapakia...', 'Uploading...')} ${uploadProgress}%`
                            : tr('Pakia Picha', 'Upload Photo')}
                        </span>
                      </button>

                      {draft.backgroundImageUrl && (
                        <button
                          type="button"
                          onClick={() => updateDraft({ backgroundImageUrl: '' })}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          <span>{tr('Ondoa', 'Remove')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {draft.backgroundImageUrl && (
                    <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
                      <SafeRangeSlider
                        label={tr('Uwazi wa Picha', 'Opacity')}
                        valueText={`${draft.backgroundImageOpacity}%`}
                        value={draft.backgroundImageOpacity}
                        min={10}
                        max={100}
                        locked={scrollGuardLocked}
                        onRequestUnlock={unlockForEditing}
                        onChange={(val) => updateDraft({ backgroundImageOpacity: val }, false)}
                      />

                      <SafeRangeSlider
                        label={tr('Kivuli (Scrim)', 'Dark Scrim')}
                        valueText={`${draft.backgroundScrimOpacity}%`}
                        value={draft.backgroundScrimOpacity}
                        min={0}
                        max={90}
                        locked={scrollGuardLocked}
                        onRequestUnlock={unlockForEditing}
                        onChange={(val) => updateDraft({ backgroundScrimOpacity: val }, false)}
                      />

                      <SafeRangeSlider
                        label={tr('Ukungu (Blur)', 'Blur')}
                        valueText={`${draft.backgroundImageBlur}px`}
                        value={draft.backgroundImageBlur}
                        min={0}
                        max={12}
                        locked={scrollGuardLocked}
                        onRequestUnlock={unlockForEditing}
                        onChange={(val) => updateDraft({ backgroundImageBlur: val }, false)}
                      />

                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          {tr('Mkao wa Picha', 'Position')}
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['top', 'center', 'bottom'] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => updateDraft({ backgroundImagePosition: pos })}
                              className={`min-h-[36px] rounded-lg border text-[11px] font-bold ${
                                draft.backgroundImagePosition === pos
                                  ? 'border-[#0E2640] bg-[#0E2640] text-white'
                                  : 'border-slate-300 bg-white text-slate-700'
                              }`}
                            >
                              {pos === 'top'
                                ? tr('Juu', 'Top')
                                : pos === 'bottom'
                                  ? tr('Chini', 'Bottom')
                                  : tr('Kati', 'Center')}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </StudioAccordion>

              <StudioAccordion
                title={tr('Rangi za Header & Maandishi', 'Header Gradients & Typography Colors')}
                icon={<Palette className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                defaultOpen={false}
              >
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(
                    [
                      { key: 'mainBgFrom', sw: 'Mwili Juu', en: 'Main Top' },
                      { key: 'mainBgVia', sw: 'Mwili Kati', en: 'Main Mid' },
                      { key: 'mainBgTo', sw: 'Mwili Chini', en: 'Main Bottom' },
                      { key: 'topStripBgVia', sw: 'Mkanda wa Juu', en: 'Top Strip' },
                      { key: 'bottomStripBg', sw: 'Mkanda wa Tarehe', en: 'Date Strip' },
                      { key: 'kickerColor', sw: 'Rangi ya Kichwa', en: 'Headline Gold' },
                      { key: 'textColor', sw: 'Maandishi', en: 'Text Color' },
                      { key: 'accentColor', sw: 'Msisitizo', en: 'Accent Color' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex min-h-[54px] cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 hover:border-slate-300"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-bold text-slate-800">
                          {tr(item.sw, item.en)}
                        </p>
                        <p className="font-mono text-[10px] text-slate-500 uppercase">
                          {draft[item.key]}
                        </p>
                      </div>
                      <input
                        type="color"
                        value={draft[item.key] ?? '#FFFFFF'}
                        onChange={(e) =>
                          updateDraft(
                            {
                              [item.key]: e.target.value.toUpperCase(),
                              presetId: 'custom',
                            } as Partial<HeaderThemeSettings>,
                            false
                          )
                        }
                        className="h-8 w-8 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-transparent p-0"
                      />
                    </label>
                  ))}
                </div>
              </StudioAccordion>
            </div>
          )}

          {/* PANEL 5: MANENO MAZURI & MARQUEE TICKER */}
          {activeTool === 'copy_ticker' && (
            <div className="space-y-3">
              <StudioAccordion
                title={tr('Beji, Kichwa & Salamu za Header', 'Badge, Headlines & Greeting Prefixes')}
                icon={<Type className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                defaultOpen={false}
              >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      {tr('Beji ya Sikukuu (Hiari)', 'Occasion Badge (Optional)')}
                    </label>
                    <input
                      type="text"
                      maxLength={48}
                      value={draft.occasionBadgeText ?? ''}
                      onChange={(e) => updateDraft({ occasionBadgeText: e.target.value })}
                      placeholder={tr('Mfano: HERI YA MWAKA MPYA', 'e.g. HAPPY NEW YEAR')}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      {tr('Kichwa Kikuu cha Juu', 'Top Strip Headline')}
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={draft.topKickerText ?? ''}
                      onChange={(e) => updateDraft({ topKickerText: e.target.value })}
                      placeholder="Welcome to Malosha Forums"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      {tr('Ujumbe Mzuri Chini ya Kichwa (Hiari)', 'Inspirational Subtitle (Optional)')}
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={draft.taglineText ?? ''}
                      onChange={(e) => updateDraft({ taglineText: e.target.value })}
                      placeholder={tr(
                        'Amani, Upendo na Mafanikio kwa Familia Yote ya Malosha!',
                        'Peace, Love, and Success to the Entire Malosha Family!'
                      )}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      {tr('Salamu Kabla ya Jina (SW)', 'Greeting Prefix (SW)')}
                    </label>
                    <input
                      type="text"
                      maxLength={48}
                      value={draft.welcomePrefixSw ?? ''}
                      onChange={(e) => updateDraft({ welcomePrefixSw: e.target.value })}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      {tr('Salamu Kabla ya Jina (EN)', 'Greeting Prefix (EN)')}
                    </label>
                    <input
                      type="text"
                      maxLength={48}
                      value={draft.welcomePrefixEn ?? ''}
                      onChange={(e) => updateDraft({ welcomePrefixEn: e.target.value })}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                    />
                  </div>
                </div>
              </StudioAccordion>

              {/* Scrolling Marquee Ticker Section */}
              <StudioAccordion
                title={tr('Mkanda wa Matangazo Unaopita (Ticker) & Maneno ya Haraka', 'Scrolling Ticker & Quick Wishes')}
                icon={<Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />}
                defaultOpen={false}
                tone="slate"
              >
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                    <label className="flex cursor-pointer items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-extrabold text-slate-900">
                          {tr('Mkanda wa Matangazo Unaopita (Scrolling Ticker)', 'Scrolling Festive News Ticker')}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {tr('Utaonekana kama mstari wa habari unaotembea chini ya Header.', 'Displays a smooth scrolling greeting bar beneath the nav bar.')}
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(draft.marqueeEnabled)}
                        onChange={(e) => updateDraft({ marqueeEnabled: e.target.checked })}
                        className="h-4 w-4 accent-[#0E2640]"
                      />
                    </label>

                    {draft.marqueeEnabled && (
                      <input
                        type="text"
                        maxLength={200}
                        value={draft.marqueeText ?? ''}
                        onChange={(e) => updateDraft({ marqueeText: e.target.value })}
                        placeholder={tr(
                          'Andika ujumbe wa kupita hapa... Mfano: Heri ya Mwaka Mpya kwa Familia ya Malosha!',
                          'Type scrolling ticker message here...'
                        )}
                        className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                      />
                    )}
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-extrabold text-slate-800">
                      {tr('Weka Maneno Mazuri ya Haraka:', 'Quick-Insert Good Wishes:')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {HEADER_COPY_INSPIRATIONS.map((insp) => (
                        <button
                          key={insp.occasion}
                          type="button"
                          onClick={() =>
                            updateDraft({
                              occasionBadgeText: insp.badgeSw,
                              topKickerText: insp.kickerSw,
                              taglineText: insp.taglineSw,
                            })
                          }
                          className="min-h-[38px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-left text-xs font-semibold text-slate-800 hover:border-[#1D4E89] hover:bg-sky-50"
                        >
                          + {insp.badgeSw}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </StudioAccordion>
            </div>
          )}

          {/* PANEL 6: STRUCTURE & PARTICLE EFFECTS */}
          {activeTool === 'structure_fx' && (
            <div className="space-y-3">
              <StudioAccordion
                title={tr('Muundo, Uso, Utepe & Fonti', 'Header Structure, Surface & Font')}
                icon={<SlidersHorizontal className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
                defaultOpen={false}
              >
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div className="space-y-2.5">
                    <label className="block text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                      {tr('Muundo wa Header (Layout)', 'Header Structure')}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'classic', sw: 'Classic (Mstari 3)', en: 'Classic (3-Band)' },
                          { id: 'festive_ribbon', sw: 'Sherehe & Beji', en: 'Festive Ribbon' },
                          { id: 'editorial_luxe', sw: 'Editorial Luxe', en: 'Editorial Luxe' },
                          { id: 'compact', sw: 'Compact Nyembamba', en: 'Compact Sleek' },
                        ] as { id: HeaderLayoutStyle; sw: string; en: string }[]
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => updateDraft({ layoutStyle: item.id })}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold ${
                            draft.layoutStyle === item.id
                              ? 'border-[#0E2640] bg-[#0E2640] text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {tr(item.sw, item.en)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <label className="block text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                      {tr('Mtindo wa Uso (Surface)', 'Surface Finish')}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'gradient', sw: 'Gradient Laini', en: 'Rich Gradient' },
                          { id: 'glass', sw: 'Kioo (Glass)', en: 'Frosted Glass' },
                          { id: 'solid', sw: 'Rangi Moja Thabiti', en: 'Solid Bold' },
                          { id: 'image_scrim', sw: 'Picha & Kivuli', en: 'Photo & Scrim' },
                        ] as { id: HeaderSurfaceStyle; sw: string; en: string }[]
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => updateDraft({ surfaceStyle: item.id })}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold ${
                            draft.surfaceStyle === item.id
                              ? 'border-[#0E2640] bg-[#0E2640] text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {tr(item.sw, item.en)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <label className="block text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                      {tr('Utepe wa Juu (Accent Ribbon)', 'Top Accent Ribbon')}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {(
                        [
                          { id: 'default', sw: 'Malosha', en: 'Malosha' },
                          { id: 'gold', sw: 'Dhahabu', en: 'Gold' },
                          { id: 'holiday', sw: 'Krismasi', en: 'Holiday' },
                          { id: 'tz_flag', sw: 'Taifa', en: 'National' },
                          { id: 'emerald', sw: 'Zumaridi', en: 'Emerald' },
                          { id: 'crimson', sw: 'Nyekundu', en: 'Crimson' },
                          { id: 'none', sw: 'Ficha', en: 'Hide' },
                        ] as { id: HeaderAccentStyle; sw: string; en: string }[]
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => updateDraft({ accentStyle: item.id })}
                          className={`min-h-[40px] rounded-xl border px-2 py-1.5 text-xs font-bold ${
                            draft.accentStyle === item.id
                              ? 'border-[#0E2640] bg-[#0E2640] text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {tr(item.sw, item.en)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <label className="block text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                      {tr('Aina ya Maandishi (Font)', 'Font Family')}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'sans', sw: 'Kisasa (Sans)', en: 'Modern Sans' },
                          { id: 'display', sw: 'Kifahari (Display)', en: 'Editorial Display' },
                          { id: 'serif', sw: 'Heshima (Serif)', en: 'Classic Serif' },
                          { id: 'mono', sw: 'Teknolojia (Mono)', en: 'Tech Mono' },
                        ] as { id: HeaderFontStyle; sw: string; en: string }[]
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => updateDraft({ fontStyle: item.id })}
                          className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-bold ${
                            draft.fontStyle === item.id
                              ? 'border-[#0E2640] bg-[#0E2640] text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {tr(item.sw, item.en)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </StudioAccordion>

              {/* Ambient Particle Effect Engine */}
              <StudioAccordion
                title={tr('Madoido ya Animation (Particle FX)', 'Ambient Particle Engine')}
                icon={<Layers className="h-4 w-4 text-amber-500" aria-hidden="true" />}
                defaultOpen={false}
                tone="slate"
              >
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        { id: 'none', icon: Sparkles, sw: 'Hakuna', en: 'None' },
                        { id: 'fireworks', icon: PartyPopper, sw: 'Fashifashi', en: 'Fireworks' },
                        { id: 'snow', icon: Snowflake, sw: 'Theluji', en: 'Snowfall' },
                        { id: 'confetti', icon: PartyPopper, sw: 'Confetti', en: 'Confetti' },
                        { id: 'stars', icon: Star, sw: 'Nyota', en: 'Stars' },
                        { id: 'sparkles', icon: Sparkles, sw: 'Cheche', en: 'Sparkles' },
                        { id: 'flag_wave', icon: Flag, sw: 'Wimbi la Taifa', en: 'Flag Wave' },
                        { id: 'aurora', icon: Landmark, sw: 'Aurora Glow', en: 'Aurora' },
                      ] as { id: HeaderAnimationEffect; icon: React.ComponentType<{ className?: string }>; sw: string; en: string }[]
                    ).map((fx) => {
                      const Icon = fx.icon;
                      return (
                        <button
                          key={fx.id}
                          type="button"
                          onClick={() => updateDraft({ animationEffect: fx.id })}
                          className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
                            draft.animationEffect === fx.id
                              ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{tr(fx.sw, fx.en)}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-700">
                        {tr('Kasi ya Animation', 'Animation Speed')}
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'calm', sw: 'Taratibu', en: 'Calm' },
                            { id: 'normal', sw: 'Kawaida', en: 'Normal' },
                            { id: 'lively', sw: 'Changamfu', en: 'Lively' },
                          ] as { id: HeaderAnimationSpeed; sw: string; en: string }[]
                        ).map((sp) => (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => updateDraft({ animationSpeed: sp.id })}
                            className={`min-h-[38px] rounded-lg border text-xs font-bold ${
                              draft.animationSpeed === sp.id
                                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {tr(sp.sw, sp.en)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-700">
                        {tr('Wingi wa Cheche / Theluji', 'Particle Density')}
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { v: 1, sw: 'Kidogo', en: 'Subtle' },
                            { v: 2, sw: 'Wastani', en: 'Balanced' },
                            { v: 3, sw: 'Nyingi', en: 'Rich' },
                          ] as const
                        ).map((dens) => (
                          <button
                            key={dens.v}
                            type="button"
                            onClick={() => updateDraft({ animationIntensity: dens.v })}
                            className={`min-h-[38px] rounded-lg border text-xs font-bold ${
                              draft.animationIntensity === dens.v
                                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            {tr(dens.sw, dens.en)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex min-h-[46px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2">
                      <span className="text-xs font-bold text-slate-800">
                        {tr('Onyesha Mstari wa Tarehe Chini', 'Show Bottom Date Strip')}
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(draft.showDateStrip)}
                        onChange={(e) => updateDraft({ showDateStrip: e.target.checked })}
                        className="h-4 w-4 accent-[#0E2640]"
                      />
                    </label>

                    <label className="flex min-h-[46px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2">
                      <span className="text-xs font-bold text-slate-800">
                        {tr('Mwangaza wa Nembo ya Malosha', 'Brand Emblem Soft Glow')}
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(draft.brandMarkGlow)}
                        onChange={(e) => updateDraft({ brandMarkGlow: e.target.checked })}
                        className="h-4 w-4 accent-[#0E2640]"
                      />
                    </label>
                  </div>
                </div>
              </StudioAccordion>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
