import React, { useEffect, useRef, useState } from 'react';
import { Download, Edit3, Image as ImageIcon, Share2, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  POSTER_THEMES,
  PosterAspect,
  PosterSpec,
  PosterThemeId,
  readImageAttachment,
  renderPosterToCanvas,
} from '../utils/maloshaAiExports';

interface MaloshaAiPosterCardProps {
  initialSpec: PosterSpec;
  onClose?: () => void;
  onToast?: (message: string, kind?: 'success' | 'error') => void;
}

export const MaloshaAiPosterCard: React.FC<MaloshaAiPosterCardProps> = ({
  initialSpec,
  onClose,
  onToast,
}) => {
  const { tr } = useLanguage();
  const [spec, setSpec] = useState<PosterSpec>(initialSpec);
  const [editing, setEditing] = useState(false);
  const [highlightsText, setHighlightsText] = useState(initialSpec.highlights.join('\n'));
  const [busyDownload, setBusyDownload] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSpec(initialSpec);
    setHighlightsText(initialSpec.highlights.join('\n'));
  }, [initialSpec]);

  useEffect(() => {
    if (!canvasRef.current) return;
    void renderPosterToCanvas(canvasRef.current, spec);
  }, [spec]);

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
        spec.title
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
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: spec.title, files: [file] });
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

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold text-[#0E2640]">
            {tr('Studio ya Poster · Malosha AI', 'Poster Studio · Malosha AI')}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11.5px] font-medium text-[#075E54] hover:bg-emerald-50"
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{editing ? tr('Maliza', 'Done') : tr('Hariri', 'Edit')}</span>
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
        <div className="mx-auto max-w-[340px] overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-sm">
          <canvas
            ref={canvasRef}
            className={`block h-auto w-full ${
              spec.aspect === 'square' ? 'aspect-square' : 'aspect-[4/5]'
            }`}
          />
        </div>

        {/* Theme & Ratio controls */}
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
                    active ? 'scale-110 border-[#075E54]' : 'border-white shadow-xs'
                  }`}
                  style={{ backgroundColor: t.swatch }}
                >
                  <span className="sr-only">{t.label}</span>
                </button>
              );
            })}
          </div>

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
        </div>

        {/* Inline Editor */}
        {editing && (
          <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[12.5px]">
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                {tr('Kichwa cha Poster', 'Title')}
              </label>
              <input
                type="text"
                value={spec.title}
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
                value={spec.subtitle}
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
