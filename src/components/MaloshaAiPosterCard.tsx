import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Check,
  Crop,
  Download,
  Edit3,
  Image as ImageIcon,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Trash2,
  UserCircle2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  POSTER_THEMES,
  PosterAspect,
  PosterLayoutMode,
  PosterSpec,
  PosterThemeId,
  readImageAttachment,
  renderPosterToCanvas,
} from '../utils/maloshaAiExports';
import { buildStudioSocialCaption } from '../utils/studioSocialShare';

interface MaloshaAiPosterCardProps {
  sourceKey?: string;
  initialSpec: PosterSpec;
  onClose?: () => void;
  onToast?: (message: string, kind?: 'success' | 'error') => void;
}

type CropRatioId = '16:9' | '4:3' | '1:1' | '4:5';

const CROP_RATIOS: Record<CropRatioId, { label: string; value: number }> = {
  '16:9': { label: '16:9', value: 16 / 9 },
  '4:3': { label: '4:3', value: 4 / 3 },
  '1:1': { label: '1:1', value: 1 },
  '4:5': { label: '4:5', value: 4 / 5 },
};

interface CropState {
  src: string;
  natW: number;
  natH: number;
  ratio: CropRatioId;
  zoom: number;
  normX: number; // -1..1
  normY: number; // -1..1
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function loadRawImageForCrop(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export const MaloshaAiPosterCard: React.FC<MaloshaAiPosterCardProps> = ({
  sourceKey,
  initialSpec,
  onClose,
  onToast,
}) => {
  const { tr, lang } = useLanguage();
  const [spec, setSpec] = useState<PosterSpec>(initialSpec);
  const [editing, setEditing] = useState(true);
  const [highlightsText, setHighlightsText] = useState(initialSpec.highlights.join('\n'));
  const [busyDownload, setBusyDownload] = useState(false);

  // Interactive cropper state
  const [cropState, setCropState] = useState<CropState | null>(null);
  const [applyingCrop, setApplyingCrop] = useState(false);
  const cropBoxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startNormX: number;
    startNormY: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const lastSourceKeyRef = useRef<string | undefined>(sourceKey);

  useEffect(() => {
    if (lastSourceKeyRef.current !== sourceKey) {
      lastSourceKeyRef.current = sourceKey;
      setSpec(initialSpec);
      setHighlightsText(initialSpec.highlights.join('\n'));
      setCropState(null);
    }
  }, [sourceKey, initialSpec]);

  useEffect(() => {
    if (!canvasRef.current) return;
    void renderPosterToCanvas(canvasRef.current, spec);
  }, [spec]);

  const isSocialMode = spec.layoutMode !== 'classic';

  const handleDownloadPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusyDownload(true);
    try {
      await renderPosterToCanvas(canvas, spec);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png', 1)
      );
      if (!blob) throw new Error('export failed');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug =
        (isSocialMode ? spec.authorName || 'poster' : spec.title)
          .toLowerCase()
          .replace(/[^a-z0-9]+/gi, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 36) || 'poster';
      a.href = url;
      a.download = `malosha-poster-${slug}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onToast?.(tr('Poster imepakuliwa (PNG)!', 'Poster downloaded (PNG)!'));
    } catch {
      onToast?.(tr('Imeshindikana kupakua poster.', 'Failed to download poster.'), 'error');
    } finally {
      setBusyDownload(false);
    }
  };

  const handleSharePng = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !navigator.share) {
      await handleDownloadPng();
      return;
    }
    try {
      await renderPosterToCanvas(canvas, spec);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png', 1)
      );
      if (!blob) return;
      const file = new File([blob], 'malosha-poster.png', { type: 'image/png' });
      const shareCaption = buildStudioSocialCaption({
        title: isSocialMode ? spec.authorName || spec.title : spec.title,
        subheadline: spec.subtitle,
        quoteText: isSocialMode ? spec.quoteText : '',
        quoteAuthor: isSocialMode ? spec.authorName : '',
        highlights: spec.highlights,
        categoryOrBoard: 'Makala',
        shareUrl: 'https://maloshaforums.web.app',
        lang: lang === 'en' ? 'en' : 'sw',
        length: 'long',
      });
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(shareCaption).catch(() => {});
      }
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: isSocialMode ? spec.authorName || 'Malosha Poster' : spec.title,
          text: shareCaption,
          files: [file],
        });
      } else {
        await handleDownloadPng();
      }
    } catch {
      // User cancelled share
    }
  };

  const handleUploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await readImageAttachment(file, 1400, 0.85);
      setSpec((prev) => ({ ...prev, backgroundImageUrl: compressed.dataUrl }));
      onToast?.(tr('Picha ya mandharinyuma imeongezwa.', 'Background image added.'));
    } catch {
      onToast?.(tr('Imeshindikana kupakia picha.', 'Failed to load image.'), 'error');
    }
  };

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await readImageAttachment(file, 512, 0.9);
      setSpec((prev) => ({ ...prev, avatarImageUrl: compressed.dataUrl }));
      onToast?.(tr('Picha ya profaili imewekwa.', 'Profile avatar updated.'));
    } catch {
      onToast?.(tr('Imeshindikana kupakia picha ya profaili.', 'Failed to load avatar.'), 'error');
    }
  };

  const openCropperWithSource = async (src: string) => {
    try {
      const img = await loadRawImageForCrop(src);
      setCropState({
        src,
        natW: img.naturalWidth || img.width || 1200,
        natH: img.naturalHeight || img.height || 800,
        ratio: '16:9',
        zoom: 1,
        normX: 0,
        normY: 0,
      });
    } catch {
      onToast?.(
        tr('Imeshindikana kufungua picha kwa ajili ya kukata (crop).', 'Could not open image for cropping.'),
        'error'
      );
    }
  };

  const handleUploadFeaturedPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await readImageAttachment(file, 1800, 0.9);
      setSpec((prev) => ({
        ...prev,
        originalPhotoUrl: compressed.dataUrl,
      }));
      await openCropperWithSource(compressed.dataUrl);
    } catch {
      onToast?.(tr('Imeshindikana kupakia picha.', 'Failed to load photo.'), 'error');
    }
  };

  const handleCropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropState) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startNormX: cropState.normX,
      startNormY: cropState.normY,
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || !cropState || !cropBoxRef.current) return;
    if (dragRef.current.pointerId !== e.pointerId) return;

    const rect = cropBoxRef.current.getBoundingClientRect();
    const boxW = rect.width;
    const boxH = rect.height;
    const baseScale = Math.max(boxW / cropState.natW, boxH / cropState.natH);
    const dispW = cropState.natW * baseScale * cropState.zoom;
    const dispH = cropState.natH * baseScale * cropState.zoom;
    const maxOffsetX = Math.max(0, (dispW - boxW) / 2);
    const maxOffsetY = Math.max(0, (dispH - boxH) / 2);

    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;

    const nextNormX =
      maxOffsetX > 1 ? clamp(dragRef.current.startNormX + dx / maxOffsetX, -1, 1) : 0;
    const nextNormY =
      maxOffsetY > 1 ? clamp(dragRef.current.startNormY + dy / maxOffsetY, -1, 1) : 0;

    setCropState((prev) => (prev ? { ...prev, normX: nextNormX, normY: nextNormY } : prev));
  };

  const handleCropPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleApplyCrop = async () => {
    if (!cropState) return;
    setApplyingCrop(true);
    try {
      const img = await loadRawImageForCrop(cropState.src);
      const ratioVal = CROP_RATIOS[cropState.ratio].value;
      const outW = 1200;
      const outH = Math.round(outW / ratioVal);

      const baseScale = Math.max(outW / cropState.natW, outH / cropState.natH);
      const cropNatW = outW / (baseScale * cropState.zoom);
      const cropNatH = outH / (baseScale * cropState.zoom);

      const maxNatShiftX = Math.max(0, (cropState.natW - cropNatW) / 2);
      const maxNatShiftY = Math.max(0, (cropState.natH - cropNatH) / 2);

      const sx = clamp(maxNatShiftX - cropState.normX * maxNatShiftX, 0, cropState.natW - cropNatW);
      const sy = clamp(maxNatShiftY - cropState.normY * maxNatShiftY, 0, cropState.natH - cropNatH);

      const offscreen = document.createElement('canvas');
      offscreen.width = outW;
      offscreen.height = outH;
      const octx = offscreen.getContext('2d');
      if (!octx) throw new Error('no canvas');

      octx.drawImage(img, sx, sy, cropNatW, cropNatH, 0, 0, outW, outH);
      const croppedUrl = offscreen.toDataURL('image/jpeg', 0.92);

      setSpec((prev) => ({
        ...prev,
        originalPhotoUrl: prev.originalPhotoUrl || cropState.src,
        photoImageUrl: croppedUrl,
      }));
      setCropState(null);
      onToast?.(tr('Picha imekatwa na kuwekwa kwenye poster!', 'Cropped photo applied!'));
    } catch {
      onToast?.(tr('Imeshindikana kukata picha.', 'Failed to crop image.'), 'error');
    } finally {
      setApplyingCrop(false);
    }
  };

  // Compute live preview style for the interactive cropper viewport
  const renderCropPreview = () => {
    if (!cropState) return null;
    const ratioVal = CROP_RATIOS[cropState.ratio].value;
    const natRatio = cropState.natW / cropState.natH;

    // Determine CSS percentage sizing so zoom=1 perfectly covers the viewport
    let baseWidthPct = 100;
    let baseHeightPct = 100;
    if (natRatio > ratioVal) {
      // Image is wider than crop box -> height fits 100%, width exceeds 100%
      baseWidthPct = (natRatio / ratioVal) * 100;
      baseHeightPct = 100;
    } else {
      // Image is taller than crop box -> width fits 100%, height exceeds 100%
      baseWidthPct = 100;
      baseHeightPct = (ratioVal / natRatio) * 100;
    }

    const scaledW = baseWidthPct * cropState.zoom;
    const scaledH = baseHeightPct * cropState.zoom;
    const maxShiftPctX = Math.max(0, (scaledW - 100) / 2);
    const maxShiftPctY = Math.max(0, (scaledH - 100) / 2);
    const leftPct = 50 + cropState.normX * maxShiftPctX;
    const topPct = 50 + cropState.normY * maxShiftPctY;

    return (
      <div className="mt-3 rounded-xl border border-[#075E54]/30 bg-slate-950 p-3 text-white">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold">
            <Crop className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>{tr('Sogeza & Zoom kuchagua kipande cha picha', 'Drag & Zoom to crop photo')}</span>
          </div>
          <button
            type="button"
            onClick={() => setCropState(null)}
            className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10"
          >
            {tr('Ghairi', 'Cancel')}
          </button>
        </div>

        {/* Aspect ratio selector */}
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          {(Object.keys(CROP_RATIOS) as CropRatioId[]).map((rId) => (
            <button
              key={rId}
              type="button"
              onClick={() =>
                setCropState((prev) =>
                  prev ? { ...prev, ratio: rId, normX: 0, normY: 0 } : prev
                )
              }
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                cropState.ratio === rId
                  ? 'bg-white text-slate-950'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {CROP_RATIOS[rId].label}
            </button>
          ))}
        </div>

        {/* Interactive drag box */}
        <div
          ref={cropBoxRef}
          onPointerDown={handleCropPointerDown}
          onPointerMove={handleCropPointerMove}
          onPointerUp={handleCropPointerUp}
          onPointerCancel={handleCropPointerUp}
          style={{ aspectRatio: `${ratioVal}` }}
          className="relative mx-auto w-full max-w-[340px] cursor-grab touch-none overflow-hidden rounded-xl border-2 border-white bg-black select-none active:cursor-grabbing"
        >
          <img
            src={cropState.src}
            alt=""
            draggable={false}
            style={{
              position: 'absolute',
              width: `${scaledW}%`,
              height: `${scaledH}%`,
              maxWidth: 'none',
              maxHeight: 'none',
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
            }}
          />
          {/* Subtle rule-of-thirds overlay */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }).map((_, idx) => (
              <div key={idx} className="border border-white/20" />
            ))}
          </div>
        </div>

        {/* Zoom slider + apply */}
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <div className="flex min-w-[160px] flex-1 items-center gap-2">
            <ZoomIn className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
            <input
              type="range"
              min={1}
              max={3.5}
              step={0.05}
              value={cropState.zoom ?? 1}
              onChange={(e) => {
                const z = Number(e.target.value);
                setCropState((prev) => (prev ? { ...prev, zoom: z } : prev));
              }}
              aria-label={tr('Zoom picha', 'Zoom image')}
              className="h-1.5 w-full accent-emerald-400"
            />
            <span className="w-10 text-right text-[11px] font-semibold tabular-nums text-slate-300">
              {cropState.zoom.toFixed(1)}x
            </span>
          </div>
          <button
            type="button"
            disabled={applyingCrop}
            onClick={() => void handleApplyCrop()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-[12px] font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{tr('Kata & Weka Picha', 'Crop & Apply')}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold text-[#0E2640]">
            {tr('Studio ya Poster · Malosha AI', 'Poster Studio · Malosha AI')}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {/* Layout switch */}
          <div className="flex items-center rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: 'social_quote', label: tr('Nukuu (X)', 'Quote Card') },
                { id: 'classic', label: tr('Bango', 'Banner') },
              ] as { id: PosterLayoutMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  setSpec((prev) => ({
                    ...prev,
                    layoutMode: opt.id,
                    theme:
                      opt.id === 'social_quote' &&
                      prev.theme !== 'social_dark' &&
                      prev.theme !== 'social_light'
                        ? 'social_dark'
                        : opt.id === 'classic' &&
                            (prev.theme === 'social_dark' || prev.theme === 'social_light')
                          ? 'emerald'
                          : prev.theme,
                  }))
                }
                className={`rounded-md px-2 py-1 transition-colors ${
                  (spec.layoutMode || 'social_quote') === opt.id
                    ? 'bg-white text-[#0E2640] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11.5px] font-medium text-[#075E54] hover:bg-emerald-50"
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{editing ? tr('Ficha Hariri', 'Hide Editor') : tr('Hariri', 'Edit')}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={tr('Funga', 'Close')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="p-3.5">
        {/* Live Canvas Preview */}
        <div className="mx-auto max-w-[380px] overflow-hidden rounded-xl border border-slate-200 bg-black shadow-sm">
          <canvas ref={canvasRef} className="block h-auto w-full" />
        </div>

        {/* Theme Swatches + Aspect (classic) */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(POSTER_THEMES) as PosterThemeId[]).map((tid) => {
              const t = POSTER_THEMES[tid];
              const active = spec.theme === tid;
              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() => setSpec((prev) => ({ ...prev, theme: tid }))}
                  title={t.label}
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform ${
                    active ? 'scale-110 border-[#075E54] ring-2 ring-[#075E54]/30' : 'border-slate-300 shadow-2xs'
                  }`}
                  style={{ backgroundColor: t.swatch }}
                >
                  <span className="sr-only">{t.label}</span>
                </button>
              );
            })}
          </div>

          {!isSocialMode && (
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium">
              {(['portrait', 'square'] as PosterAspect[]).map((asp) => (
                <button
                  key={asp}
                  type="button"
                  onClick={() => setSpec((prev) => ({ ...prev, aspect: asp }))}
                  className={`rounded-md px-2 py-1 transition-colors ${
                    spec.aspect === asp
                      ? 'bg-white text-[#0E2640] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {asp === 'portrait' ? '4:5' : '1:1'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Image Cropper Overlay */}
        {renderCropPreview()}

        {/* Full Editor Panel */}
        {editing && (
          <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[12.5px]">
            {isSocialMode ? (
              <>
                {/* Avatar + Verified + Author / Handle */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleUploadAvatar(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-[12px] font-medium text-slate-800 hover:bg-slate-100"
                  >
                    <UserCircle2 className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                    <span>
                      {spec.avatarImageUrl
                        ? tr('Badili Logo / Profaili', 'Change Avatar')
                        : tr('Weka Logo / Profaili', 'Upload Avatar')}
                    </span>
                  </button>
                  {spec.avatarImageUrl && (
                    <button
                      type="button"
                      onClick={() => setSpec((p) => ({ ...p, avatarImageUrl: undefined }))}
                      className="text-[11.5px] font-medium text-rose-600 hover:underline"
                    >
                      {tr('Ondoa Avatar', 'Remove Avatar')}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setSpec((p) => ({ ...p, verified: p.verified === false }))
                    }
                    className={`ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-semibold transition-colors ${
                      spec.verified !== false
                        ? 'border-[#1D9BF0]/40 bg-[#1D9BF0]/10 text-[#0E2640]'
                        : 'border-slate-300 bg-white text-slate-600'
                    }`}
                  >
                    <BadgeCheck
                      className={`h-4 w-4 ${
                        spec.verified !== false ? 'text-[#1D9BF0]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {spec.verified !== false
                        ? tr('Tiki ya Bluu: Imewashwa', 'Verified: ON')
                        : tr('Tiki ya Bluu: Imezimwa', 'Verified: OFF')}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11.5px] font-medium text-slate-700">
                      {tr('Jina la Mwandishi / Ukurasa', 'Display Name')}
                    </label>
                    <input
                      type="text"
                      value={spec.authorName || ''}
                      onChange={(e) => setSpec((p) => ({ ...p, authorName: e.target.value }))}
                      placeholder="Human psychology"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-medium text-slate-700">
                      {tr('Jina la @Handle', '@Handle')}
                    </label>
                    <input
                      type="text"
                      value={spec.authorHandle || ''}
                      onChange={(e) => setSpec((p) => ({ ...p, authorHandle: e.target.value }))}
                      placeholder="@mss_studio"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Main Quote / Message Textarea */}
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="font-medium text-slate-700">
                      {tr('Ujumbe / Nukuu ya Poster', 'Poster Message / Quote')}
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSpec((p) => ({
                          ...p,
                          quoteText: initialSpec.quoteText || p.quoteText,
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#075E54] hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>{tr('Tumia ujumbe wa sehemu hii', 'Use this message')}</span>
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={spec.quoteText ?? ''}
                    onChange={(e) => setSpec((p) => ({ ...p, quoteText: e.target.value }))}
                    placeholder={tr('Andika au hariri ujumbe wa poster hapa...', 'Edit poster text...')}
                    className="w-full resize-y rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 focus:border-[#075E54] focus:outline-none"
                  />
                </div>

                {/* Featured Photo Upload + Re-Crop + Remove */}
                <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                  <p className="mb-2 text-[11.5px] font-semibold text-slate-700">
                    {tr('Picha ya Ndani ya Poster (yenye Crop)', 'Featured Poster Photo (with Crop)')}
                  </p>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleUploadFeaturedPhoto(e)}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#075E54] px-3 text-[12px] font-semibold text-white hover:bg-[#064d45]"
                    >
                      <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {spec.photoImageUrl
                          ? tr('Pakia Picha Mpya & Crop', 'Upload New & Crop')
                          : tr('Chagua Picha & Crop', 'Pick Photo & Crop')}
                      </span>
                    </button>

                    {(spec.originalPhotoUrl || spec.photoImageUrl) && (
                      <button
                        type="button"
                        onClick={() =>
                          void openCropperWithSource(
                            spec.originalPhotoUrl || spec.photoImageUrl || ''
                          )
                        }
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-[12px] font-semibold text-[#0E2640] hover:bg-slate-100"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tr('Kata Kipande (Crop)', 'Re-crop Photo')}</span>
                      </button>
                    )}

                    {spec.photoImageUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setCropState(null);
                          setSpec((p) => ({
                            ...p,
                            photoImageUrl: undefined,
                            originalPhotoUrl: undefined,
                          }));
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-[12px] font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tr('Ondoa', 'Remove')}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Footer Metadata Row (Timestamp & Views/Label) */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11.5px] font-medium text-slate-700">
                      {tr('Muda & Tarehe (Chini Kushoto)', 'Timestamp & Date (Bottom Left)')}
                    </label>
                    <input
                      type="text"
                      value={spec.timestampLabel || ''}
                      onChange={(e) =>
                        setSpec((p) => ({ ...p, timestampLabel: e.target.value }))
                      }
                      placeholder="10:23 PM · DEC 22, 2026"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-medium text-slate-700">
                      {tr('Maoni / Lebo (Chini Kulia)', 'Views / Label (Bottom Right)')}
                    </label>
                    <input
                      type="text"
                      value={spec.viewsLabel || ''}
                      onChange={(e) => setSpec((p) => ({ ...p, viewsLabel: e.target.value }))}
                      placeholder="1.2M VIEWS"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Classic Poster Editor Fields */}
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    {tr('Kichwa cha Poster', 'Title')}
                  </label>
                  <input
                    type="text"
                    value={spec.title ?? ''}
                    onChange={(e) => setSpec((p) => ({ ...p, title: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 focus:border-[#075E54] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    {tr('Maelezo Mafupi', 'Subtitle')}
                  </label>
                  <textarea
                    rows={2}
                    value={spec.subtitle ?? ''}
                    onChange={(e) => setSpec((p) => ({ ...p, subtitle: e.target.value }))}
                    className="w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 focus:border-[#075E54] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    {tr('Hoja Muhimu (mstari mmoja kwa kila hoja)', 'Key Points (one per line)')}
                  </label>
                  <textarea
                    rows={3}
                    value={highlightsText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHighlightsText(val);
                      setSpec((p) => ({
                        ...p,
                        highlights: val
                          .split(/\r?\n/)
                          .map((l) => l.trim())
                          .filter(Boolean)
                          .slice(0, 5),
                      }));
                    }}
                    className="w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 focus:border-[#075E54] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder={tr('Tarehe / Mahali', 'Date / Venue')}
                    value={spec.dateOrMeta || ''}
                    onChange={(e) => setSpec((p) => ({ ...p, dateOrMeta: e.target.value }))}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 focus:border-[#075E54] focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder={tr('Wito (mf. Jiunge Sasa)', 'Call to Action')}
                    value={spec.cta || ''}
                    onChange={(e) => setSpec((p) => ({ ...p, cta: e.target.value }))}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 focus:border-[#075E54] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    ref={bgInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleUploadBg(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => bgInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-[12px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Weka Picha ya Nyuma', 'Background Image')}</span>
                  </button>
                  {spec.backgroundImageUrl && (
                    <button
                      type="button"
                      onClick={() => setSpec((p) => ({ ...p, backgroundImageUrl: undefined }))}
                      className="text-[12px] font-medium text-rose-600 hover:underline"
                    >
                      {tr('Ondoa Picha', 'Remove')}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Download & Share */}
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            disabled={busyDownload}
            onClick={() => void handleDownloadPng()}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#075E54] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#064d45] disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{tr('Pakua PNG', 'Download PNG')}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSharePng()}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-[13px] font-semibold text-[#0E2640] transition-colors hover:bg-slate-50"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>{tr('Shiriki', 'Share')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
