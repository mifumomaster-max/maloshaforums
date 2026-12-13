import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Clock,
  CloudCheck,
  Columns,
  Heart,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Loader2,
  Maximize2,
  MessageCircle,
  MonitorSmartphone,
  Palette,
  PanelTop,
  RotateCcw,
  Save,
  Share2,
  Shuffle,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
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
import {
  DEFAULT_KIJIWENI_APPEARANCE,
  KIJIWENI_APPEARANCE_PRESETS,
  getKijiweniCardChromeClasses,
  getKijiweniFeedContainerClasses,
  getKijiweniImageBackdropClass,
  getKijiweniImageFrameClasses,
} from '../utils/kijiweniAppearance';
import { NavSectionIcon } from './NavIcons';

interface KijiweniAppearanceStudioProps {
  currentSettings: KijiweniAppearanceSettings;
  onSaveSettings: (settings: KijiweniAppearanceSettings) => Promise<void>;
  onResetSettings: () => Promise<void>;
  onToast?: (message: string, kind?: 'success' | 'error') => void;
}

type StudioSectionKey = 'switches' | 'media' | 'layout' | 'mixing' | 'style';

const MIX_BATCH_PRESETS = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50, 100];

const FRESH_TIMER_PRESETS: { minutes: number; labelSw: string; labelEn: string }[] = [
  { minutes: 0, labelSw: '0m (Zima)', labelEn: '0m (Off)' },
  { minutes: 5, labelSw: 'Dak 5', labelEn: '5 min' },
  { minutes: 10, labelSw: 'Dak 10', labelEn: '10 min' },
  { minutes: 15, labelSw: 'Dak 15', labelEn: '15 min' },
  { minutes: 30, labelSw: 'Dak 30 (Asili)', labelEn: '30m (Default)' },
  { minutes: 45, labelSw: 'Dak 45', labelEn: '45 min' },
  { minutes: 60, labelSw: 'Saa 1', labelEn: '1 hr' },
  { minutes: 120, labelSw: 'Saa 2', labelEn: '2 hrs' },
  { minutes: 240, labelSw: 'Saa 4', labelEn: '4 hrs' },
  { minutes: 360, labelSw: 'Saa 6', labelEn: '6 hrs' },
  { minutes: 720, labelSw: 'Saa 12', labelEn: '12 hrs' },
  { minutes: 1440, labelSw: 'Saa 24', labelEn: '24 hrs' },
];

export const KijiweniAppearanceStudio: React.FC<KijiweniAppearanceStudioProps> = ({
  currentSettings,
  onSaveSettings,
  onResetSettings,
  onToast,
}) => {
  const { tr } = useLanguage();
  const [draft, setDraft] = useState<KijiweniAppearanceSettings>(currentSettings);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<'synced' | 'saving' | 'error'>('synced');
  const [timeUnit, setTimeUnit] = useState<'minutes' | 'hours'>(() =>
    (currentSettings.freshPostPinMinutes ?? 30) >= 60 &&
    (currentSettings.freshPostPinMinutes ?? 30) % 60 === 0
      ? 'hours'
      : 'minutes'
  );
  const [openSections, setOpenSections] = useState<Record<StudioSectionKey, boolean>>({
    switches: true,
    media: true,
    layout: true,
    mixing: false,
    style: false,
  });

  const hasLocalEditRef = useRef(false);
  const savingRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const latestDraftRef = useRef<KijiweniAppearanceSettings>(currentSettings);

  useEffect(() => {
    latestDraftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    if (!hasLocalEditRef.current && !savingRef.current) {
      setDraft(currentSettings);
      latestDraftRef.current = currentSettings;
    }
  }, [currentSettings]);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  const commitSave = useCallback(
    async (targetSettings: KijiweniAppearanceSettings, silentAuto: boolean) => {
      if (savingRef.current) return;
      savingRef.current = true;
      setSaving(true);
      setCloudStatus('saving');
      try {
        await onSaveSettings(targetSettings);
        hasLocalEditRef.current = false;
        setCloudStatus('synced');
        if (!silentAuto) {
          onToast?.(
            tr(
              'Muonekano mpya wa Kijiweni umehifadhiwa kwenye Database na unatumika kwa akaunti zote!',
              'New Kijiweni appearance saved to the database for all accounts!'
            )
          );
        }
      } catch {
        setCloudStatus('error');
        if (!silentAuto) {
          onToast?.(
            tr(
              'Imeshindwa kuhifadhi kwenye Database. Hakikisha uko online kisha jaribu tena.',
              'Failed to save to database. Please check connection and try again.'
            ),
            'error'
          );
        }
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [onSaveSettings, onToast, tr]
  );

  const scheduleCloudAutoSave = useCallback(
    (nextDraft: KijiweniAppearanceSettings) => {
      hasLocalEditRef.current = true;
      setCloudStatus('saving');
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
      autoSaveTimerRef.current = window.setTimeout(() => {
        autoSaveTimerRef.current = null;
        void commitSave(latestDraftRef.current, true);
      }, 1000);
    },
    [commitSave]
  );

  const isDirty =
    JSON.stringify({ ...draft, updatedAt: null, updatedBy: '' }) !==
    JSON.stringify({ ...currentSettings, updatedAt: null, updatedBy: '' });

  const toggleSection = (key: StudioSectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyDraftChange = (
    updater: (prev: KijiweniAppearanceSettings) => KijiweniAppearanceSettings
  ) => {
    setDraft((prev) => {
      const next = updater(prev);
      latestDraftRef.current = next;
      scheduleCloudAutoSave(next);
      return next;
    });
  };

  const updateField = <K extends keyof KijiweniAppearanceSettings>(
    key: K,
    value: KijiweniAppearanceSettings[K]
  ) => {
    applyDraftChange((prev) => ({
      ...prev,
      presetId: 'custom',
      [key]: value,
    }));
  };

  const applyPreset = (presetId: string) => {
    const preset = KIJIWENI_APPEARANCE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    applyDraftChange((prev) => ({
      ...prev,
      ...preset.settings,
      presetId: preset.id,
    }));
  };

  const handleSave = async () => {
    if (resetting) return;
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    await commitSave(draft, false);
  };

  const handleReset = async () => {
    if (saving || resetting) return;
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setResetting(true);
    setCloudStatus('saving');
    try {
      await onResetSettings();
      hasLocalEditRef.current = false;
      setDraft({ ...DEFAULT_KIJIWENI_APPEARANCE });
      latestDraftRef.current = { ...DEFAULT_KIJIWENI_APPEARANCE };
      setCloudStatus('synced');
      onToast?.(
        tr('Muonekano wa Kijiweni umerejeshwa chaguo-msingi.', 'Kijiweni appearance reset to default.')
      );
    } catch {
      setCloudStatus('error');
      onToast?.(
        tr('Imeshindwa kurejesha chaguo-msingi.', 'Failed to reset appearance.'),
        'error'
      );
    } finally {
      setResetting(false);
    }
  };

  const previewFeedClasses = getKijiweniFeedContainerClasses(draft);
  const previewCardChrome = getKijiweniCardChromeClasses(draft, {});
  const previewImgFrame = getKijiweniImageFrameClasses(draft);
  const previewBackdropClass = getKijiweniImageBackdropClass(draft.imageBackdropStyle);
  const previewIsFullWidth =
    draft.imageFitPresentation === 'full_width_balanced' ||
    draft.imageFitPresentation === 'full_width_natural' ||
    draft.imageFitPresentation === 'framed_card';
  const previewIsScholarly = draft.scholarlyEditorialMode !== false;
  const previewImgHeightClass =
    draft.imageHeightPreset === 'compact'
      ? previewIsFullWidth
        ? 'h-[115px]'
        : 'max-h-[120px]'
      : draft.imageHeightPreset === 'medium'
        ? previewIsFullWidth
          ? 'h-[145px]'
          : 'max-h-[150px]'
        : draft.imageHeightPreset === 'tall'
          ? previewIsFullWidth
            ? 'h-[175px]'
            : 'max-h-[185px]'
          : previewIsFullWidth
            ? 'h-[205px]'
            : 'max-h-[215px]';

  const navPreviewItems = [
    { id: 'kijiweni', label: 'Kijiweni', active: true },
    { id: 'fursa', label: 'Fursa', active: false },
    { id: 'makala', label: 'Makala', active: false },
    { id: 'chat', label: 'Mchat', active: false },
    { id: 'votes', label: 'Mpoll', active: false },
  ] as const;

  const freshMinutes = draft.freshPostPinMinutes ?? 30;
  const freshFormatted =
    freshMinutes === 0
      ? tr('Zima (Dakika 0)', 'Off (0 min)')
      : freshMinutes >= 60 && freshMinutes % 60 === 0
        ? tr(`Saa ${freshMinutes / 60}`, `${freshMinutes / 60} hr(s)`)
        : tr(`Dakika ${freshMinutes}`, `${freshMinutes} min`);

  return (
    <div className="space-y-4">
      {/* Studio Intro & Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-gradient-to-r from-[#0E2640] via-[#163A5F] to-[#1D4E89] px-4 py-3 text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <h3 className="font-display text-sm font-extrabold sm:text-base">
              {tr('Studio Kamili ya Muonekano wa Kijiweni', 'Kijiweni Full Appearance Studio')}
            </h3>
          </div>
          <p className="mt-0.5 text-[11px] text-sky-100">
            {tr(
              'Kila mabadiliko utakayohifadhi yatatumika moja kwa moja kwenye akaunti zote za watumiaji.',
              'Every setting you save applies live across all user accounts.'
            )}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10.5px] font-extrabold uppercase ${
            cloudStatus === 'error'
              ? 'bg-rose-500 text-white'
              : cloudStatus === 'saving' || saving || isDirty
                ? 'bg-amber-400 text-[#0A1E33]'
                : 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/40'
          }`}
        >
          <CloudCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {cloudStatus === 'error'
              ? tr('Jaribu Hifadhi Tena', 'Retry Save')
              : cloudStatus === 'saving' || saving || isDirty
                ? tr('Inahifadhi Database...', 'Saving to DB...')
                : tr('Imehifadhiwa Milele ✔', 'Saved Permanently ✔')}
          </span>
        </span>
      </div>

      {/* Live Preview Canvas */}
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-100 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E2640]">
            <MonitorSmartphone className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
            <span>{tr('Mwonekano wa Moja kwa Moja (Live Preview)', 'Live Mobile Preview')}</span>
          </span>
          <span className="text-[11px] font-semibold text-slate-500">
            {draft.fullScreenFeed
              ? tr('Full kama Mchat (Bila Header)', 'Mchat Fullscreen (Headerless)')
              : tr('Header ya Kawaida', 'Standard Header')}
          </span>
        </div>

        <div className="mx-auto my-3 w-full max-w-[360px] overflow-hidden rounded-2xl border-2 border-slate-800 bg-white shadow-lg">
          {/* Simulated Header vs FullScreen Top Strip */}
          {!draft.fullScreenFeed ? (
            <div className="bg-gradient-to-r from-[#0A1E33] to-[#123050] text-white">
              <div className="flex items-center justify-between px-3 py-2 text-xs font-extrabold">
                <span>Malosha Forums</span>
                <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Wasifu</span>
              </div>
              {draft.moveMobileNavUnderHeader && (
                <div className="grid grid-cols-5 border-t border-white/15 bg-[#081A2E] py-1.5 text-center text-[9px] font-bold">
                  {navPreviewItems.map((nav) => (
                    <div
                      key={nav.id}
                      className={`flex flex-col items-center gap-0.5 ${
                        nav.active ? 'text-amber-300' : 'text-slate-300'
                      }`}
                    >
                      <NavSectionIcon section={nav.id} className="h-3.5 w-3.5" />
                      <span>{nav.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="border-b border-slate-200 bg-white text-[#0E2640]">
              <div className="flex items-center justify-between px-3 py-2">
                <div className="flex items-center gap-1.5">
                  <span className="h-5 w-5 rounded-md bg-[#1D4E89] text-center text-[10px] font-black leading-5 text-white">
                    K
                  </span>
                  <span className="text-xs font-extrabold">Kijiweni Full</span>
                </div>
                <span className="rounded-md bg-[#1D4E89] px-2 py-0.5 text-[10px] font-bold text-white">
                  + Chapisha
                </span>
              </div>
              {draft.moveMobileNavUnderHeader && (
                <div className="grid grid-cols-5 border-t border-slate-200 bg-slate-50 py-1.5 text-center text-[9px] font-bold">
                  {navPreviewItems.map((nav) => (
                    <div
                      key={nav.id}
                      className={`flex flex-col items-center gap-0.5 ${
                        nav.active ? 'text-[#1D4E89]' : 'text-slate-500'
                      }`}
                    >
                      <NavSectionIcon section={nav.id} className="h-3.5 w-3.5" />
                      <span>{nav.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Simulated Feed Container */}
          <div className={`${previewFeedClasses.feedBgClass} ${previewFeedClasses.outerMarginClass} py-2`}>
            <div className={previewCardChrome}>
              {/* Post Header */}
              <div
                className={
                  draft.postDensity === 'compact'
                    ? 'px-2.5 pt-2'
                    : draft.postDensity === 'spacious'
                      ? 'px-3.5 pt-3'
                      : 'px-3 pt-2.5'
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-full bg-gradient-to-br from-[#1D4E89] to-amber-500" />
                    <div>
                      <p className="text-[11px] font-bold text-slate-900">Juma Mwananchi</p>
                      <p className="text-[9px] text-slate-500">Dakika 5 · 124 Views</p>
                    </div>
                  </div>
                  {draft.showCategoryPill && (
                    <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold text-[#1D4E89]">
                      Kijiweni
                    </span>
                  )}
                </div>
                <p
                  className={`mt-1.5 leading-snug ${
                    previewIsScholarly
                      ? 'font-display text-[12px] font-bold text-[#0E2640]'
                      : 'text-[11px] font-semibold text-slate-800'
                  } ${
                    draft.postDensity === 'compact' ? 'line-clamp-1' : 'line-clamp-2'
                  }`}
                >
                  {previewIsScholarly
                    ? 'Uchambuzi wa Kisomi: Mpangilio mzuri na picha full screen bila kukata pembeni.'
                    : 'Hivi ndivyo post ya Kijiweni itaonekana kwa urefu wa wastani!'}
                </p>
              </div>

              {/* Simulated Full-Width Edge-to-Edge Preview */}
              <div className={`mt-1.5 ${previewIsFullWidth ? 'px-0 py-0' : previewImgFrame.outerWrapClass}`}>
                <div
                  className={`relative overflow-hidden ${
                    previewIsFullWidth ? 'rounded-none bg-white' : `${previewImgFrame.innerCornerClass} ${previewBackdropClass}`
                  } flex items-center justify-center`}
                >
                  {!previewIsFullWidth && draft.imageBackdropStyle === 'blur_ambience' && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-tr from-[#1D4E89]/60 via-amber-400/30 to-emerald-500/50 blur-xl"
                    />
                  )}
                  <div
                    className={`relative z-10 flex items-center justify-center bg-gradient-to-br from-sky-600 via-[#0E2640] to-amber-600 p-2 text-center text-white shadow-sm ${
                      previewIsFullWidth
                        ? `w-full ${previewImgHeightClass}`
                        : `mx-auto aspect-[3/4] w-[140px] ${previewImgHeightClass}`
                    }`}
                  >
                    <span className="text-[9.5px] font-extrabold leading-tight">
                      {previewIsFullWidth
                        ? tr('Poster Full Page (Upana Wote)', 'Full Page Width Poster')
                        : tr('Picha Halisi 100% Bila Kujikata', '100% Uncropped Centered')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Row */}
              <div
                className={`mt-1.5 grid grid-cols-3 border-t border-slate-100 px-2 py-1 text-[10px] font-bold ${
                  draft.actionBarStyle === 'tinted_pills' ? 'gap-1 bg-slate-50/70' : ''
                }`}
              >
                <span className="flex items-center justify-center gap-1 rounded py-1 text-rose-600">
                  <Heart className="h-3 w-3" /> 42
                </span>
                <span className="flex items-center justify-center gap-1 rounded py-1 text-[#1877F2]">
                  <MessageCircle className="h-3 w-3" /> 18
                </span>
                <span className="flex items-center justify-center gap-1 rounded py-1 text-[#16A34A]">
                  <Share2 className="h-3 w-3" /> 9
                </span>
              </div>
            </div>
          </div>

          {/* Simulated Bottom Nav if NOT moved under header */}
          {!draft.moveMobileNavUnderHeader && (
            <div className="grid grid-cols-5 border-t border-slate-200 bg-white py-1.5 text-center text-[9px] font-bold">
              {navPreviewItems.map((nav) => (
                <div
                  key={nav.id}
                  className={`flex flex-col items-center gap-0.5 ${
                    nav.active ? 'text-[#1D4E89]' : 'text-slate-500'
                  }`}
                >
                  <NavSectionIcon section={nav.id} className="h-3.5 w-3.5" />
                  <span>{nav.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Modern Presets */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <p className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold text-[#0E2640] uppercase">
          <Sparkles className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
          <span>{tr('Mipangilio ya Haraka (Modern Presets)', 'Quick Modern Presets')}</span>
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {KIJIWENI_APPEARANCE_PRESETS.map((preset) => {
            const active = draft.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-[#1D4E89] bg-sky-50/70 ring-1 ring-[#1D4E89]'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <span
                  style={{ backgroundColor: preset.swatchAccent }}
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                >
                  {active ? <Check className="h-3.5 w-3.5" /> : <Palette className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900">
                    {tr(preset.labelSw, preset.labelEn)}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                    {tr(preset.descSw, preset.descEn)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 1: Main Navigation & Full-Screen Switches */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('switches')}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
        >
          <span className="flex items-center gap-2 text-xs font-extrabold text-[#0E2640] uppercase">
            <PanelTop className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
            <span>{tr('Switch za Navigation & Skrini Kamili', 'Navigation & Fullscreen Switches')}</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform ${
              openSections.switches ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.switches && (
          <div className="space-y-3 border-t border-slate-100 p-4">
            {/* Switch 1: Move Mobile Icons Under Header */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-900 sm:text-sm">
                  {tr(
                    'Hamishia Button Icons Juu Chini ya Header',
                    'Move Navigation Icons Under Top Header'
                  )}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                  {tr(
                    'Ukiwasha switch hii, icons za Kijiweni, Video, Fursa, Makala, Mchat na Mpoll zitahama kutoka chini na kukaa moja kwa moja chini ya Header.',
                    'When turned on, the mobile nav icon bar moves from the bottom to sit directly beneath the header.'
                  )}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.moveMobileNavUnderHeader}
                onClick={() =>
                  applyDraftChange((prev) => ({
                    ...prev,
                    moveMobileNavUnderHeader: !prev.moveMobileNavUnderHeader,
                  }))
                }
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  draft.moveMobileNavUnderHeader ? 'bg-[#1D4E89]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    draft.moveMobileNavUnderHeader ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Switch 2: Kijiweni Full Screen Mode Like Mchat */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-900 sm:text-sm">
                  {tr(
                    'Fungua Kijiweni Full Screen kama Mchat (Bila Header)',
                    'Open Kijiweni Full Screen Like Mchat (No Main Header)'
                  )}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                  {tr(
                    'Ukiwasha hii, Kijiweni itaficha Header kubwa na kufunguka full screen kama Mchat ikiwa na upau mwepesi wa juu.',
                    'Hides the main site header inside Kijiweni feed for an immersive Mchat-style full-screen layout.'
                  )}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.fullScreenFeed}
                onClick={() =>
                  applyDraftChange((prev) => ({
                    ...prev,
                    presetId: 'custom',
                    fullScreenFeed: !prev.fullScreenFeed,
                  }))
                }
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  draft.fullScreenFeed ? 'bg-[#1D4E89]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    draft.fullScreenFeed ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Photos & Albums Studio */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('media')}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
        >
          <span className="flex items-center gap-2 text-xs font-extrabold text-[#0E2640] uppercase">
            <ImageIcon className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
            <span>{tr('Mipangilio ya Picha & Albamu (Bila Kujikata)', 'Photo & Album Controls (Zero Crop)')}</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform ${
              openSections.media ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.media && (
          <div className="space-y-4 border-t border-slate-100 p-4">
            {/* Max Height Without Distortion */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-800">
                {tr(
                  'Urefu wa Juu wa Picha Kushuka Chini (Haikati wala Kuharibu Picha)',
                  'Photo Max Vertical Height (Zero Crop & Zero Distortion)'
                )}
              </label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    { id: 'compact', label: tr('Ndogo (310px)', 'Compact (310px)') },
                    { id: 'medium', label: tr('Kati Safi (430px)', 'Medium (430px)') },
                    { id: 'tall', label: tr('Kubwa (490px)', 'Tall (490px)') },
                    { id: 'natural', label: tr('Asili Yote', 'Natural Full') },
                  ] as { id: KijiweniImageHeightPreset; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('imageHeightPreset', opt.id)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition-colors ${
                      draft.imageHeightPreset === opt.id
                        ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Image Backdrop */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-800">
                {tr('Rangi / Ukungu Nyuma ya Picha (Kama Picha Ipo Katikati)', 'Photo Stage Backdrop (Contain Mode)')}
              </label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    { id: 'blur_ambience', label: tr('Ukungu wa Kisasa', 'Blur Ambience') },
                    { id: 'soft_slate', label: tr('Slate Laini', 'Soft Slate') },
                    { id: 'clean_white', label: tr('Nyeupe Safi', 'Clean White') },
                    { id: 'dark_cinema', label: tr('Giza Cinema', 'Dark Cinema') },
                  ] as { id: KijiweniImageBackdropStyle; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('imageBackdropStyle', opt.id)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition-colors ${
                      draft.imageBackdropStyle === opt.id
                        ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Image Frame Presentation & Corner Radius */}
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">
                  {tr(
                    'Upana & Mpangilio wa Picha Kwenye Simu (Mobile View)',
                    'Photo Width & Presentation (Mobile View)'
                  )}
                </label>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {(
                    [
                      {
                        id: 'full_width_balanced',
                        label: tr('Full Page Smart (Kulia-Kushoto)', 'Full Page Smart'),
                      },
                      {
                        id: 'full_width_natural',
                        label: tr('Full Page Asili (Bila Kukata)', 'Full Page Natural'),
                      },
                      { id: 'contain_full', label: tr('Katikati + Ukungu', 'Centered + Blur') },
                      { id: 'gallery_padding', label: tr('Gallery Ndani', 'Gallery Padding') },
                    ] as { id: KijiweniImageFitPresentation; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('imageFitPresentation', opt.id)}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        draft.imageFitPresentation === opt.id
                          ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[10.5px] text-slate-500">
                  {tr(
                    'Chagua "Full Page Smart" ili picha zote zijae kulia hadi kushoto kwa urefu wa wastani, au "Full Page Asili" kwa urefu kamili wa picha.',
                    'Choose "Full Page Smart" for 100% edge-to-edge photos at balanced height, or "Full Page Natural" for zero-crop natural height.'
                  )}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">
                  {tr('Kona za Picha', 'Photo Corner Radius')}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'none', label: '0px' },
                      { id: 'sm', label: tr('Ndogo', 'Soft') },
                      { id: 'lg', label: tr('Kati', 'Modern') },
                      { id: 'xl', label: tr('Duara', 'Round') },
                    ] as { id: KijiweniImageCornerStyle; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('imageCornerStyle', opt.id)}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        draft.imageCornerStyle === opt.id
                          ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Album Mode & AutoSlide */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">
                  {tr('Albamu ya Picha Nyingi Ifunguke Kwa:', 'Multi-Photo Album Default Mode')}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'slide', label: tr('Slide', 'Slide') },
                      { id: 'grid', label: tr('Gridi', 'Grid') },
                      { id: 'respect_post', label: tr('Kawaida', 'Default') },
                    ] as { id: KijiweniAlbumDefaultMode; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('albumDefaultMode', opt.id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        draft.albumDefaultMode === opt.id
                          ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.id === 'grid' && <LayoutGrid className="h-3 w-3" />}
                      {opt.id === 'slide' && <Maximize2 className="h-3 w-3" />}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {tr('Auto-Slide Picha za Albamu', 'Auto-Slide Album Photos')}
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    {tr('Picha zisogee zenyewe polepole.', 'Advance multi-photo slides automatically.')}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.albumAutoSlide}
                  onClick={() => updateField('albumAutoSlide', !draft.albumAutoSlide)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    draft.albumAutoSlide ? 'bg-[#1D4E89]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      draft.albumAutoSlide ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 3: Post Sizing & Margins */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('layout')}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
        >
          <span className="flex items-center gap-2 text-xs font-extrabold text-[#0E2640] uppercase">
            <Columns className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
            <span>{tr('Ukubwa wa Post & Pembezoni mwa Simu', 'Post Size & Mobile Margins')}</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform ${
              openSections.layout ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.layout && (
          <div className="space-y-4 border-t border-slate-100 p-4">
            {/* Mobile Side Margin */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-800">
                {tr(
                  'Nafasi Pembeni Kulia & Kushoto (Card Margin - Mobile View)',
                  'Left & Right Card Margin (Mobile View)'
                )}
              </label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(
                  [
                    { id: 'none', label: tr('Full Edge (0px)', 'Full Edge (0px)') },
                    { id: 'micro', label: tr('Ndogo (6px Card)', 'Micro (6px Card)') },
                    { id: 'slim', label: tr('Wastani (10px Card)', 'Slim (10px Card)') },
                    { id: 'comfortable', label: tr('Kubwa (16px Card)', 'Large (16px Card)') },
                  ] as { id: KijiweniFeedMarginSize; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        presetId: 'custom',
                        feedHorizontalMargin: opt.id,
                        postCardRadius:
                          opt.id !== 'none' && prev.postCardRadius === 'none'
                            ? 'lg'
                            : prev.postCardRadius,
                      }))
                    }
                    className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition-colors ${
                      draft.feedHorizontalMargin === opt.id
                        ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[10.5px] text-slate-500">
                {tr(
                  'Chagua Ndogo (6px), Wastani (10px) au Kubwa (16px) ili post zionekane kama card zilizotengana pembeni kulia na kushoto.',
                  'Pick Micro (6px), Slim (10px), or Large (16px) so posts render as clean separated cards on mobile.'
                )}
              </p>
            </div>

            {/* Post Density & Gap */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">
                  {tr('Urefu & Ukubwa wa Post (Density)', 'Post Vertical Compactness')}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'compact', label: tr('Ndogo Fupi', 'Compact') },
                      { id: 'medium', label: tr('Size ya Kati', 'Medium') },
                      { id: 'spacious', label: tr('Nafasi Kubwa', 'Spacious') },
                    ] as { id: KijiweniPostDensity; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('postDensity', opt.id)}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        draft.postDensity === opt.id
                          ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">
                  {tr('Nafasi Kati ya Post & Post', 'Gap Between Posts')}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'tight', label: tr('Karibu', 'Tight') },
                      { id: 'balanced', label: tr('Wastani', 'Balanced') },
                      { id: 'airy', label: tr('Kubwa', 'Airy') },
                    ] as { id: KijiweniPostGapSize; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('postGapSize', opt.id)}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        draft.postGapSize === opt.id
                          ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Card Corner Radius */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-800">
                {tr('Kona za Kila Post (Card Corners)', 'Post Card Corner Radius')}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'none', label: '0px' },
                    { id: 'md', label: tr('Wastani', 'Medium') },
                    { id: 'lg', label: tr('Kisasa', 'Modern') },
                    { id: '2xl', label: tr('Duara', 'Rounded') },
                  ] as { id: KijiweniPostCardRadius; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        presetId: 'custom',
                        postCardRadius: opt.id,
                        feedHorizontalMargin:
                          opt.id !== 'none' && prev.feedHorizontalMargin === 'none'
                            ? 'micro'
                            : prev.feedHorizontalMargin,
                      }))
                    }
                    className={`rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                      draft.postCardRadius === opt.id
                        ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scholarly Typography & Presentation Controls */}
            <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/45 p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#0E2640]">
                    {tr(
                      'Post za Kijiweni Zikae Kisomi & Kitaalamu',
                      'Scholarly Editorial Formatting for Kijiweni Posts'
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                    {tr(
                      'Inapamba vichwa vya habari, aya, nukta na nukuu za post za Kijiweni kwa mtindo safi wa kitaaluma.',
                      'Applies crisp display headlines, balanced line height, and scholarly editorial polish to Kijiweni posts.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.scholarlyEditorialMode !== false}
                  onClick={() =>
                    updateField(
                      'scholarlyEditorialMode',
                      !(draft.scholarlyEditorialMode !== false)
                    )
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    draft.scholarlyEditorialMode !== false ? 'bg-[#1D4E89]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                      draft.scholarlyEditorialMode !== false ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">
                  {tr(
                    'Ukubwa wa Maandishi & Vichwa Kijiweni',
                    'Post Headline & Body Typography Scale'
                  )}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'compact', label: tr('Fupi (Compact)', 'Compact') },
                      { id: 'standard', label: tr('Wastani', 'Standard') },
                      { id: 'scholarly', label: tr('Kisomi (Kitaalamu)', 'Scholarly') },
                    ] as { id: KijiweniPostTypographyScale; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('postTypographyScale', opt.id)}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        (draft.postTypographyScale || 'scholarly') === opt.id
                          ? 'border-[#0E2640] bg-[#0E2640] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 4 (Optional): Custom Kijiweni Post Mixing & Fresh-Post Top Window */}
      <div className="overflow-hidden rounded-xl border border-amber-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('mixing')}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-amber-50/50"
        >
          <span className="flex items-center gap-2 text-xs font-extrabold text-[#0E2640] uppercase">
            <Shuffle className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <span>
              {tr(
                'Hiari: Mzunguko wa Post Kijiweni & Muda wa Juu',
                'Optional: Kijiweni Feed Mixing & Top Pin Window'
              )}
            </span>
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform ${
              openSections.mixing ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.mixing && (
          <div className="space-y-4 border-t border-amber-100 p-4">
            {/* Master Optional Switch */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-900 sm:text-sm">
                  {tr(
                    'Hiari: Washa Mpangilio Wangu wa Kujibadilisha Kijiweni',
                    'Optional: Enable Custom Kijiweni Post Mixing'
                  )}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                  {draft.customFeedMixingEnabled
                    ? tr(
                        'Mpangilio wako maalumu wa kubadilishana post unatumika kwa akaunti zote.',
                        'Your custom mixing strategy and batch rotation count are active for everyone.'
                      )
                    : tr(
                        'Imezimwa: Mfumo unaendelea kutumia mpangilio uliopo wa sasa (Zigzag ya asili).',
                        'Off: Kijiweni continues using the default built-in mixing order.'
                      )}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(draft.customFeedMixingEnabled)}
                onClick={() =>
                  applyDraftChange((prev) => ({
                    ...prev,
                    customFeedMixingEnabled: !prev.customFeedMixingEnabled,
                  }))
                }
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  draft.customFeedMixingEnabled ? 'bg-amber-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    draft.customFeedMixingEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Fresh Post Top-Pin Duration (Minutes or Hours, Default 30 mins) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E2640]">
                  <Clock className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
                  <span>
                    {tr(
                      'Muda wa Post Mpya Kukaa Juu (Asili: Dakika 30)',
                      'Fresh Post Top-Pin Duration (Default: 30m)'
                    )}
                  </span>
                </label>
                <span className="rounded-md bg-[#1D4E89] px-2 py-0.5 text-[11px] font-bold text-white">
                  {freshFormatted}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {tr(
                  'Ongeza au punguza muda ambao post mpya itakaa juu kabisa Kijiweni kwa dakika au saa.',
                  'Increase or decrease how long new posts stay pinned at the top in minutes or hours.'
                )}
              </p>

              <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {FRESH_TIMER_PRESETS.map((preset) => (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        freshPostPinMinutes: preset.minutes,
                      }))
                    }
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                      freshMinutes === preset.minutes
                        ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {tr(preset.labelSw, preset.labelEn)}
                  </button>
                ))}
              </div>

              {/* Custom Minute / Hour Input */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white">
                  <button
                    type="button"
                    onClick={() => setTimeUnit('minutes')}
                    className={`px-2.5 py-1 text-[11px] font-bold ${
                      timeUnit === 'minutes'
                        ? 'bg-[#1D4E89] text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {tr('Dakika', 'Minutes')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimeUnit('hours')}
                    className={`px-2.5 py-1 text-[11px] font-bold ${
                      timeUnit === 'hours'
                        ? 'bg-[#1D4E89] text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {tr('Saa', 'Hours')}
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  max={timeUnit === 'hours' ? 24 : 1440}
                  value={
                    timeUnit === 'hours'
                      ? Math.round((freshMinutes / 60) * 10) / 10
                      : freshMinutes
                  }
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (!Number.isFinite(num)) return;
                    const mins =
                      timeUnit === 'hours'
                        ? Math.max(0, Math.min(1440, Math.round(num * 60)))
                        : Math.max(0, Math.min(1440, Math.round(num)));
                    applyDraftChange((prev) => ({
                      ...prev,
                      freshPostPinMinutes: mins,
                    }));
                  }}
                  aria-label={tr('Weka muda maalum', 'Custom top duration')}
                  className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-900"
                />
                <span className="text-[11px] font-semibold text-slate-500">
                  {timeUnit === 'hours'
                    ? tr('saa (hadi saa 24)', 'hours (max 24h)')
                    : tr('dakika (0 – 1440)', 'minutes (0 – 1440)')}
                </span>
              </div>
            </div>

            {/* Feed Mix Strategy */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-800">
                {tr(
                  'Mtindo wa Post Kujibadilisha Kijiweni',
                  'How Kijiweni Posts Mix & Rotate'
                )}
              </label>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {(
                  [
                    {
                      id: 'default_zigzag',
                      label: tr('Zigzag (Mpya + Zamani Kati)', 'Default Zigzag Mix'),
                    },
                    {
                      id: 'batch_rotation',
                      label: tr('Zungusha kwa Mafungu (N kwa N)', 'Batch Rotation (N by N)'),
                    },
                    {
                      id: 'alternate_new_old',
                      label: tr('Pishana Mpya & Zamani Sana', 'Alternate New & Old'),
                    },
                    {
                      id: 'oldest_comeback_first',
                      label: tr('Leta za Zamani Kabisa Kwanza', 'Oldest Comeback First'),
                    },
                    {
                      id: 'engagement_interleave',
                      label: tr('Changanya Zenye Likes/Maoni Mengi', 'Hot Engagement Interleave'),
                    },
                    {
                      id: 'newest_only',
                      label: tr('Mpya Zaidi Mfululizo (Bila Mchanganyiko)', 'Newest Only (Chronological)'),
                    },
                  ] as { id: KijiweniFeedMixStrategy; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        customFeedMixingEnabled: true,
                        feedMixStrategy: opt.id,
                      }))
                    }
                    className={`rounded-lg border px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                      (draft.feedMixStrategy || 'default_zigzag') === opt.id
                        ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Rotation Batch Size (Many Numbers) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-800">
                  {tr(
                    'Idadi ya Post za Kubadilishana kwa Awamu (Chagua Namba)',
                    'Number of Posts to Rotate Per Batch'
                  )}
                </label>
                <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                  {tr(`Kila Post ${draft.feedMixBatchSize ?? 3}`, `Every ${draft.feedMixBatchSize ?? 3} posts`)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MIX_BATCH_PRESETS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        customFeedMixingEnabled: true,
                        feedMixBatchSize: count,
                      }))
                    }
                    className={`min-w-[40px] rounded-lg border px-2.5 py-1.5 text-xs font-extrabold tabular-nums transition-colors ${
                      (draft.feedMixBatchSize ?? 3) === count
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {count}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={draft.feedMixBatchSize ?? 3}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (!Number.isFinite(num)) return;
                    const clamped = Math.max(1, Math.min(100, Math.round(num)));
                    applyDraftChange((prev) => ({
                      ...prev,
                      customFeedMixingEnabled: true,
                      feedMixBatchSize: clamped,
                    }));
                  }}
                  aria-label={tr('Weka namba nyingine ya post', 'Custom post swap count')}
                  className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 4: Modern Visual Styling */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('style')}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
        >
          <span className="flex items-center gap-2 text-xs font-extrabold text-[#0E2640] uppercase">
            <Layers className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
            <span>{tr('Urembo wa Kisasa & Vitufe vya Post', 'Modern Styling & Action Buttons')}</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform ${
              openSections.style ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openSections.style && (
          <div className="space-y-4 border-t border-slate-100 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">
                  {tr('Rangi ya Uso wa Post', 'Post Surface Tone')}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'pure_white', label: tr('Nyeupe Safi', 'Pure White') },
                      { id: 'warm_paper', label: tr('Karatasi Joto', 'Warm Paper') },
                      { id: 'soft_sky', label: tr('Anga Laini', 'Soft Sky') },
                      { id: 'modern_glass', label: tr('Kioo Kisasa', 'Modern Glass') },
                    ] as { id: KijiweniCardSurfaceTheme; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('cardSurfaceTheme', opt.id)}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        draft.cardSurfaceTheme === opt.id
                          ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-800">
                  {tr('Ukingo & Kivuli cha Kisasa', 'Modern Frame & Accent')}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'shadow_float', label: tr('Kivuli Laini', 'Soft Float') },
                      { id: 'top_stripe', label: tr('Mstari wa Juu', 'Top Accent') },
                      { id: 'left_rail', label: tr('Mstari Kushoto', 'Left Rail') },
                      { id: 'subtle', label: tr('Laini Sana', 'Subtle Line') },
                    ] as { id: KijiweniAccentBorderStyle; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('accentBorderStyle', opt.id)}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        draft.accentBorderStyle === opt.id
                          ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-800">
                {tr('Mtindo wa Vitufe (Like, Maoni, Share)', 'Social Action Bar Style')}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'colored_modern', label: tr('Kisasa Rangi', 'Modern Color') },
                    { id: 'tinted_pills', label: tr('Chips Rangi', 'Tinted Chips') },
                    { id: 'minimal_split', label: tr('Safi Nyepesi', 'Minimal Split') },
                  ] as { id: KijiweniActionBarStyle; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('actionBarStyle', opt.id)}
                    className={`rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                      draft.actionBarStyle === opt.id
                        ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => updateField('showCategoryPill', !draft.showCategoryPill)}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold ${
                  draft.showCategoryPill
                    ? 'border-[#1D4E89] bg-sky-50 text-[#0E2640]'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <span>{tr('Onyesha Nembo ya Kijiweni', 'Show Kijiweni Tag Badge')}</span>
                <span>{draft.showCategoryPill ? tr('Washa', 'On') : tr('Zima', 'Off')}</span>
              </button>

              <button
                type="button"
                onClick={() => updateField('showReadingBadge', !draft.showReadingBadge)}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold ${
                  draft.showReadingBadge
                    ? 'border-[#1D4E89] bg-sky-50 text-[#0E2640]'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <span>{tr('Onyesha Muda wa Kusoma', 'Show Reading Time Tag')}</span>
                <span>{draft.showReadingBadge ? tr('Washa', 'On') : tr('Zima', 'Off')}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Save / Reset Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <button
          type="button"
          disabled={saving || resetting}
          onClick={() => void handleReset()}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60"
        >
          {resetting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{tr('Rejesha Chaguo-Msingi', 'Reset to Default')}</span>
        </button>

        <button
          type="button"
          disabled={saving || resetting}
          onClick={() => void handleSave()}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1D4E89] px-5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[#163A5F] disabled:opacity-60 sm:text-sm"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4 text-amber-300" aria-hidden="true" />
          )}
          <span>
            {saving
              ? tr('Inahifadhi Kwa Wote...', 'Publishing to All Users...')
              : tr('Hifadhi & Tuma Kwa Akaunti Zote', 'Save & Apply to All Accounts')}
          </span>
        </button>
      </div>
    </div>
  );
};
