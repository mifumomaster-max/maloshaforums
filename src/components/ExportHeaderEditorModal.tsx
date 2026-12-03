import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  Eraser,
  Eye,
  EyeOff,
  ImagePlus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  DEFAULT_DIARY_EXPORT_HEADER,
  DEFAULT_SLIDE_EXPORT_HEADER,
  DiaryExportHeaderConfig,
  SlideExportHeaderConfig,
} from '../utils/exportHeaderSettings';

const COLOR_PRESETS: { label: string; primary: string; accent: string }[] = [
  { label: 'Navy & Gold', primary: '#0E2640', accent: '#D97706' },
  { label: 'Emerald & Gold', primary: '#075E54', accent: '#D97706' },
  { label: 'Midnight Black', primary: '#111827', accent: '#10B981' },
  { label: 'Royal Blue', primary: '#1E3A8A', accent: '#F59E0B' },
  { label: 'Burgundy Crimson', primary: '#7F1D1D', accent: '#D97706' },
];

async function resizeLogoFileToPngDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const size = 240;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const natW = img.naturalWidth || img.width || size;
        const natH = img.naturalHeight || img.height || size;
        const scale = Math.min(size / natW, size / natH);
        const w = natW * scale;
        const h = natH * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Failed to load logo image'));
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface SlideHeaderModalProps {
  mode: 'slide';
  open: boolean;
  inline?: boolean;
  initialConfig: SlideExportHeaderConfig;
  ownerDisplayName?: string;
  hasPendingDownload?: boolean;
  onClose: () => void;
  onSave: (cfg: SlideExportHeaderConfig) => void;
  onSaveAndDownload?: (cfg: SlideExportHeaderConfig) => void;
}

interface DiaryHeaderModalProps {
  mode: 'diary';
  open: boolean;
  inline?: boolean;
  initialConfig: DiaryExportHeaderConfig;
  ownerDisplayName?: string;
  hasPendingDownload?: boolean;
  onClose: () => void;
  onSave: (cfg: DiaryExportHeaderConfig) => void;
  onSaveAndDownload?: (cfg: DiaryExportHeaderConfig) => void;
}

type ExportHeaderEditorModalProps = SlideHeaderModalProps | DiaryHeaderModalProps;

export const ExportHeaderEditorModal: React.FC<ExportHeaderEditorModalProps> = (props) => {
  const { tr } = useLanguage();
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [slideDraft, setSlideDraft] = useState<SlideExportHeaderConfig>(() =>
    props.mode === 'slide' ? { ...props.initialConfig } : { ...DEFAULT_SLIDE_EXPORT_HEADER }
  );
  const [diaryDraft, setDiaryDraft] = useState<DiaryExportHeaderConfig>(() =>
    props.mode === 'diary' ? { ...props.initialConfig } : { ...DEFAULT_DIARY_EXPORT_HEADER }
  );
  const [logoError, setLogoError] = useState<string | null>(null);

  if (!props.open) return null;

  const isSlide = props.mode === 'slide';
  const activeShowHeader = isSlide ? slideDraft.showHeader : diaryDraft.showHeader;
  const activeShowLogo = isSlide ? slideDraft.showLogo : diaryDraft.showLogo;
  const activeLogoDataUrl = isSlide ? slideDraft.customLogoDataUrl : diaryDraft.customLogoDataUrl;
  const activePrimary = isSlide ? slideDraft.primaryColorHex : diaryDraft.primaryColorHex;
  const activeAccent = isSlide ? slideDraft.accentColorHex : diaryDraft.accentColorHex;

  const handleUploadLogo = async (file?: File | null) => {
    if (!file) return;
    setLogoError(null);
    if (!file.type.startsWith('image/')) {
      setLogoError(tr('Chagua faili la picha (PNG/JPG/WEBP).', 'Please select an image file.'));
      return;
    }
    try {
      const dataUrl = await resizeLogoFileToPngDataUrl(file);
      if (isSlide) {
        setSlideDraft((prev) => ({ ...prev, customLogoDataUrl: dataUrl, showLogo: true }));
      } else {
        setDiaryDraft((prev) => ({ ...prev, customLogoDataUrl: dataUrl, showLogo: true }));
      }
    } catch {
      setLogoError(tr('Imeshindwa kupakia picha ya logo.', 'Could not process logo image.'));
    }
  };

  const handleClearAllText = () => {
    if (isSlide) {
      setSlideDraft((prev) => ({
        ...prev,
        organizationName: '',
        departmentSubtitle: '',
        tagline: '',
        footerText: '',
      }));
    } else {
      setDiaryDraft((prev) => ({
        ...prev,
        eyebrowText: '',
        mainHeading: '',
        ownerLabel: '',
        footerText: '',
      }));
    }
  };

  const handleResetDefaults = () => {
    if (isSlide) {
      setSlideDraft({ ...DEFAULT_SLIDE_EXPORT_HEADER });
    } else {
      setDiaryDraft({ ...DEFAULT_DIARY_EXPORT_HEADER });
    }
  };

  const handleConfirmSave = (downloadNow: boolean) => {
    if (props.mode === 'slide') {
      props.onSave(slideDraft);
      if (downloadNow && props.onSaveAndDownload) {
        props.onSaveAndDownload(slideDraft);
      } else {
        props.onClose();
      }
    } else {
      props.onSave(diaryDraft);
      if (downloadNow && props.onSaveAndDownload) {
        props.onSaveAndDownload(diaryDraft);
      } else {
        props.onClose();
      }
    }
  };

  const isInline = Boolean(props.inline);

  const editorCard = (
    <div
      className={
        isInline
          ? 'flex h-full min-h-0 w-full flex-col overflow-hidden bg-white'
          : 'flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl'
      }
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-[#0E2640] px-4 py-3 text-white">
        <div className="flex min-w-0 items-center gap-2.5">
          {isInline ? (
            <button
              type="button"
              onClick={props.onClose}
              aria-label={tr('Rudi', 'Back')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 text-xs font-bold text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Rudi', 'Back')}</span>
            </button>
          ) : (
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold">
              {isSlide
                ? tr('Hariri Header ya Kupakua Slide', 'Edit Slide Export Header')
                : tr('Hariri Header ya Kupakua My Diary', 'Edit Diary Export Header')}
            </h3>
            <p className="truncate text-[11px] text-slate-300">
              {tr(
                'Futa au badilisha neno lolote ili litoke unavyotaka wewe tu',
                'Edit or clear any field so only your chosen header appears'
              )}
            </p>
          </div>
        </div>
        {!isInline && (
          <button
            type="button"
            onClick={props.onClose}
            aria-label={tr('Funga', 'Close')}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

        {/* Scrollable Editor Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {/* Live Header Preview */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-1.5">
              <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                {tr('Mwonekano wa Header Itakayotoka', 'Live Export Header Preview')}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleClearAllText}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100"
                >
                  <Eraser className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('Safisha Maneno', 'Clear All')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('Chaguo-msingi', 'Reset')}</span>
                </button>
              </div>
            </div>

            {!activeShowHeader ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs font-semibold text-slate-500">
                <EyeOff className="h-4 w-4" aria-hidden="true" />
                <span>
                  {tr(
                    'Header imefichwa — faili litapakuliwa na kichwa cha somo tu.',
                    'Header hidden — document will export with entry content only.'
                  )}
                </span>
              </div>
            ) : isSlide ? (
              <div className="bg-white">
                <div style={{ backgroundColor: activePrimary }} className="h-2 w-full" />
                <div style={{ backgroundColor: activeAccent }} className="h-0.5 w-full" />
                <div className="flex flex-col items-center px-4 py-3 text-center">
                  {activeShowLogo && (
                    activeLogoDataUrl ? (
                      <img
                        src={activeLogoDataUrl}
                        alt="Logo"
                        className="mb-1.5 h-10 w-10 rounded-lg object-contain"
                      />
                    ) : (
                      <div
                        style={{
                          backgroundColor: activePrimary,
                          borderColor: activeAccent,
                        }}
                        className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-full border-2 text-[11px] font-bold text-white"
                      >
                        {(slideDraft.logoText || 'MF').slice(0, 4)}
                      </div>
                    )
                  )}
                  {slideDraft.organizationName.trim() && (
                    <p
                      style={{ color: activePrimary }}
                      className="text-sm font-extrabold tracking-wide"
                    >
                      {slideDraft.organizationName}
                    </p>
                  )}
                  {slideDraft.departmentSubtitle.trim() && (
                    <p className="text-[10px] font-bold text-[#075E54]">
                      {slideDraft.departmentSubtitle}
                    </p>
                  )}
                  {slideDraft.tagline.trim() && (
                    <p className="text-[10px] text-slate-500">{slideDraft.tagline}</p>
                  )}
                  {!slideDraft.showLogo &&
                    !slideDraft.organizationName.trim() &&
                    !slideDraft.departmentSubtitle.trim() &&
                    !slideDraft.tagline.trim() && (
                      <p className="text-[11px] text-slate-400 italic">
                        {tr('Hakuna maandishi ya header yatakayotoka', 'No header text will appear')}
                      </p>
                    )}
                </div>
              </div>
            ) : (
              <div
                style={{
                  backgroundColor: activePrimary,
                  borderBottomColor: activeAccent,
                }}
                className="flex items-center justify-between gap-3 border-b-4 px-4 py-3 text-white"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {activeShowLogo && (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/10 ring-1 ring-white/20">
                      {activeLogoDataUrl ? (
                        <img src={activeLogoDataUrl} alt="Logo" className="h-full w-full object-contain" />
                      ) : (
                        <span className="text-[10px] font-bold text-[#FBBF24]">DIARY</span>
                      )}
                    </div>
                  )}
                  <div className="min-w-0">
                    {diaryDraft.eyebrowText.trim() && (
                      <p className="truncate text-[9px] font-bold tracking-wider text-[#FBBF24] uppercase">
                        {diaryDraft.eyebrowText}
                      </p>
                    )}
                    {diaryDraft.mainHeading.trim() && (
                      <p className="truncate font-serif text-base font-bold text-white">
                        {diaryDraft.mainHeading}
                      </p>
                    )}
                    {diaryDraft.showOwnerLine && (
                      <p className="truncate text-[10px] text-slate-300">
                        {diaryDraft.ownerLabel.trim() ||
                          `Owner: ${props.ownerDisplayName || 'Personal Owner'}`}
                      </p>
                    )}
                    {!diaryDraft.eyebrowText.trim() &&
                      !diaryDraft.mainHeading.trim() &&
                      !diaryDraft.showOwnerLine && (
                        <p className="text-[10px] text-slate-300 italic">
                          {tr('Header safi isiyo na maandishi ya chaguo-msingi', 'Clean banner with no extra text')}
                        </p>
                      )}
                  </div>
                </div>
                {diaryDraft.showRightMetaBox && (
                  <div className="shrink-0 rounded-lg bg-[#074B42] px-2.5 py-1.5 text-right text-[9px]">
                    <p className="font-bold text-emerald-200">CATEGORY</p>
                    <p className="text-white">Date · Folder</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Visibility Toggles */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                isSlide
                  ? setSlideDraft((p) => ({ ...p, showHeader: !p.showHeader }))
                  : setDiaryDraft((p) => ({ ...p, showHeader: !p.showHeader }))
              }
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                activeShowHeader
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              <span>{tr('Onyesha Header Juu', 'Show Top Header')}</span>
              {activeShowHeader ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>

            <button
              type="button"
              disabled={!activeShowHeader}
              onClick={() =>
                isSlide
                  ? setSlideDraft((p) => ({ ...p, showLogo: !p.showLogo }))
                  : setDiaryDraft((p) => ({ ...p, showLogo: !p.showLogo }))
              }
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition-colors disabled:opacity-45 ${
                activeShowLogo && activeShowHeader
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              <span>{tr('Onyesha Logo', 'Show Logo')}</span>
              {activeShowLogo ? <Check className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>
          </div>

          {/* Logo Upload & Color Theme */}
          {activeShowHeader && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              {activeShowLogo && (
                <div>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleUploadLogo(f);
                    }}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      {tr('Logo ya Header (Hiari)', 'Header Logo (Optional)')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                      >
                        <ImagePlus className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
                        <span>{tr('Pakia Logo Yako', 'Upload Logo')}</span>
                      </button>
                      {activeLogoDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            isSlide
                              ? setSlideDraft((p) => ({ ...p, customLogoDataUrl: '' }))
                              : setDiaryDraft((p) => ({ ...p, customLogoDataUrl: '' }))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tr('Ondoa', 'Remove')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {logoError && <p className="mt-1 text-[11px] font-semibold text-red-600">{logoError}</p>}
                  {isSlide && !activeLogoDataUrl && (
                    <div className="mt-2 flex items-center gap-2">
                      <label className="text-[11px] font-semibold text-slate-600">
                        {tr('Herufi za Nembo (mfano MF):', 'Emblem Initials:')}
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        value={slideDraft.logoText}
                        onChange={(e) =>
                          setSlideDraft((p) => ({ ...p, logoText: e.target.value.toUpperCase() }))
                        }
                        placeholder="MF"
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-center text-xs font-bold text-slate-900 focus:border-[#075E54] focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <p className="mb-1.5 text-[11px] font-bold text-slate-700">
                  {tr('Rangi ya Header', 'Header Color Theme')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_PRESETS.map((preset) => {
                    const selected = activePrimary.toUpperCase() === preset.primary.toUpperCase();
                    return (
                      <button
                        key={preset.primary}
                        type="button"
                        onClick={() =>
                          isSlide
                            ? setSlideDraft((p) => ({
                                ...p,
                                primaryColorHex: preset.primary,
                                accentColorHex: preset.accent,
                              }))
                            : setDiaryDraft((p) => ({
                                ...p,
                                primaryColorHex: preset.primary,
                                accentColorHex: preset.accent,
                              }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                          selected
                            ? 'border-[#075E54] bg-white text-slate-900 ring-2 ring-[#075E54]/30'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <span
                          style={{ backgroundColor: preset.primary }}
                          className="h-3 w-3 rounded-full"
                        />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Editable Text Fields */}
          {isSlide ? (
            <div className="space-y-3">
              {slideDraft.showHeader && (
                <>
                  <label className="block">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {tr('Kichwa Kikuu cha Header (mfano Jina la Taasisi/Binafsi)', 'Main Header Title')}
                      </span>
                      {slideDraft.organizationName && (
                        <button
                          type="button"
                          onClick={() => setSlideDraft((p) => ({ ...p, organizationName: '' }))}
                          className="text-[10px] font-bold text-rose-600 hover:underline"
                        >
                          {tr('Futa', 'Clear')}
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={120}
                      value={slideDraft.organizationName}
                      onChange={(e) => setSlideDraft((p) => ({ ...p, organizationName: e.target.value }))}
                      placeholder={tr('Acha wazi kama huhitaji itokee...', 'Leave blank to hide...')}
                      className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {tr('Kichwa Kidogo / Sehemu ya Pili', 'Subtitle / Division Line')}
                      </span>
                      {slideDraft.departmentSubtitle && (
                        <button
                          type="button"
                          onClick={() => setSlideDraft((p) => ({ ...p, departmentSubtitle: '' }))}
                          className="text-[10px] font-bold text-rose-600 hover:underline"
                        >
                          {tr('Futa', 'Clear')}
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={140}
                      value={slideDraft.departmentSubtitle}
                      onChange={(e) => setSlideDraft((p) => ({ ...p, departmentSubtitle: e.target.value }))}
                      placeholder={tr('Acha wazi kama huhitaji itokee...', 'Leave blank to hide...')}
                      className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {tr('Kaulimbiu / Maelezo ya Chini ya Header', 'Header Tagline')}
                      </span>
                      {slideDraft.tagline && (
                        <button
                          type="button"
                          onClick={() => setSlideDraft((p) => ({ ...p, tagline: '' }))}
                          className="text-[10px] font-bold text-rose-600 hover:underline"
                        >
                          {tr('Futa', 'Clear')}
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={160}
                      value={slideDraft.tagline}
                      onChange={(e) => setSlideDraft((p) => ({ ...p, tagline: e.target.value }))}
                      placeholder={tr('Acha wazi kama huhitaji itokee...', 'Leave blank to hide...')}
                      className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </label>
                </>
              )}

              <label className="block">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    {tr('Maandishi ya Chini (Footer)', 'Document Footer Text')}
                  </span>
                  {slideDraft.footerText && (
                    <button
                      type="button"
                      onClick={() => setSlideDraft((p) => ({ ...p, footerText: '' }))}
                      className="text-[10px] font-bold text-rose-600 hover:underline"
                    >
                      {tr('Futa', 'Clear')}
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  maxLength={160}
                  value={slideDraft.footerText}
                  onChange={(e) => setSlideDraft((p) => ({ ...p, footerText: e.target.value }))}
                  placeholder={tr('Acha wazi kama huhitaji footer...', 'Leave blank to omit footer...')}
                  className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap gap-3 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={slideDraft.showMetaBar}
                    onChange={(e) => setSlideDraft((p) => ({ ...p, showMetaBar: e.target.checked }))}
                    className="h-4 w-4 accent-[#075E54]"
                  />
                  <span>{tr('Onyesha Kumbukumbu / Mwandishi / Tarehe', 'Show Ref / Author / Date')}</span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={slideDraft.showPageNumbers}
                    onChange={(e) =>
                      setSlideDraft((p) => ({ ...p, showPageNumbers: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#075E54]"
                  />
                  <span>{tr('Onyesha Namba za Kurasa', 'Show Page Numbers')}</span>
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {diaryDraft.showHeader && (
                <>
                  <label className="block">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {tr('Neno Dogo la Juu (Eyebrow / Lebo)', 'Top Eyebrow Label')}
                      </span>
                      {diaryDraft.eyebrowText && (
                        <button
                          type="button"
                          onClick={() => setDiaryDraft((p) => ({ ...p, eyebrowText: '' }))}
                          className="text-[10px] font-bold text-rose-600 hover:underline"
                        >
                          {tr('Futa', 'Clear')}
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={120}
                      value={diaryDraft.eyebrowText}
                      onChange={(e) => setDiaryDraft((p) => ({ ...p, eyebrowText: e.target.value }))}
                      placeholder={tr('Acha wazi kama huhitaji itokee...', 'Leave blank to hide...')}
                      className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {tr('Kichwa Kikuu cha Header', 'Main Header Heading')}
                      </span>
                      {diaryDraft.mainHeading && (
                        <button
                          type="button"
                          onClick={() => setDiaryDraft((p) => ({ ...p, mainHeading: '' }))}
                          className="text-[10px] font-bold text-rose-600 hover:underline"
                        >
                          {tr('Futa', 'Clear')}
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={120}
                      value={diaryDraft.mainHeading}
                      onChange={(e) => setDiaryDraft((p) => ({ ...p, mainHeading: e.target.value }))}
                      placeholder={tr('Mfano: Personal Journal / Jina Lako', 'e.g., Personal Journal or Organization')}
                      className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </label>

                  {diaryDraft.showOwnerLine && (
                    <label className="block">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">
                          {tr('Mstari wa Mmiliki / Maelezo (Hiari)', 'Owner / Subtitle Line')}
                        </span>
                        {diaryDraft.ownerLabel && (
                          <button
                            type="button"
                            onClick={() => setDiaryDraft((p) => ({ ...p, ownerLabel: '' }))}
                            className="text-[10px] font-bold text-rose-600 hover:underline"
                          >
                            {tr('Futa', 'Clear')}
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        maxLength={100}
                        value={diaryDraft.ownerLabel}
                        onChange={(e) => setDiaryDraft((p) => ({ ...p, ownerLabel: e.target.value }))}
                        placeholder={`Owner: ${props.ownerDisplayName || 'Personal Owner'}`}
                        className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
                      />
                    </label>
                  )}
                </>
              )}

              <label className="block">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    {tr('Maandishi ya Chini (Footer)', 'Document Footer Text')}
                  </span>
                  {diaryDraft.footerText && (
                    <button
                      type="button"
                      onClick={() => setDiaryDraft((p) => ({ ...p, footerText: '' }))}
                      className="text-[10px] font-bold text-rose-600 hover:underline"
                    >
                      {tr('Futa', 'Clear')}
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  maxLength={160}
                  value={diaryDraft.footerText}
                  onChange={(e) => setDiaryDraft((p) => ({ ...p, footerText: e.target.value }))}
                  placeholder={tr('Acha wazi kama huhitaji footer...', 'Leave blank to omit footer...')}
                  className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap gap-3 pt-1">
                {diaryDraft.showHeader && (
                  <>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={diaryDraft.showOwnerLine}
                        onChange={(e) =>
                          setDiaryDraft((p) => ({ ...p, showOwnerLine: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#075E54]"
                      />
                      <span>{tr('Onyesha Mstari wa Mmiliki', 'Show Owner Line')}</span>
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={diaryDraft.showRightMetaBox}
                        onChange={(e) =>
                          setDiaryDraft((p) => ({ ...p, showRightMetaBox: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#075E54]"
                      />
                      <span>{tr('Onyesha Kisanduku cha Tarehe/Folda Kulia', 'Show Right Info Box')}</span>
                    </label>
                  </>
                )}

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={diaryDraft.showPageNumbers}
                    onChange={(e) =>
                      setDiaryDraft((p) => ({ ...p, showPageNumbers: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#075E54]"
                  />
                  <span>{tr('Onyesha Namba za Kurasa', 'Show Page Numbers')}</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Modal Footer Buttons */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
          <button
            type="button"
            onClick={props.onClose}
            className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            {tr('Ghairi', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={() => handleConfirmSave(false)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0E2640] px-4 text-xs font-bold text-white hover:bg-[#163A5F]"
          >
            <Check className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
            <span>{tr('Hifadhi Header', 'Save Header')}</span>
          </button>
          {props.onSaveAndDownload && props.hasPendingDownload && (
            <button
              type="button"
              onClick={() => handleConfirmSave(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#075E54] px-4 text-xs font-bold text-white hover:bg-[#064E46]"
            >
              <Download className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
              <span>{tr('Hifadhi & Pakua', 'Save & Download')}</span>
            </button>
          )}
        </div>
      </div>
  );

  if (isInline) {
    return editorCard;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      onClick={props.onClose}
    >
      {editorCard}
    </div>
  );
};
