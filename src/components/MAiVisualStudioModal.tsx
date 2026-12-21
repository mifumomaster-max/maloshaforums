import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  FlipHorizontal2,
  Image as ImageIcon,
  Palette,
  RotateCw,
  Share2,
  SlidersHorizontal,
  Smile,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { PosterSpec, readImageAttachment } from '../utils/maloshaAiExports';
import { MaloshaAiPosterCard } from './MaloshaAiPosterCard';

export type VisualStudioTab = 'poster' | 'editor' | 'cartoon';

interface MAiVisualStudioModalProps {
  isOpen: boolean;
  initialTab?: VisualStudioTab;
  initialImageUrl?: string | null;
  initialPosterSpec?: PosterSpec;
  onClose: () => void;
  onToast?: (message: string, kind?: 'success' | 'error') => void;
}

type EditorFilterPreset = 'none' | 'bw' | 'sepia' | 'cool' | 'warm' | 'cartoon';
type CartoonSceneId = 'tech' | 'edu' | 'celebration' | 'news' | 'business' | 'greeting';

const CARTOON_SCENES: Record<
  CartoonSceneId,
  {
    label: string;
    bgFrom: string;
    bgTo: string;
    accent: string;
    bubbleBg: string;
    bubbleText: string;
    shirt: string;
    skin: string;
  }
> = {
  tech: {
    label: 'Teknolojia',
    bgFrom: '#0B1F38',
    bgTo: '#0D5C54',
    accent: '#5EEAD4',
    bubbleBg: '#FFFFFF',
    bubbleText: '#0E2640',
    shirt: '#0EA5E9',
    skin: '#8D5524',
  },
  edu: {
    label: 'Elimu',
    bgFrom: '#1E3A5F',
    bgTo: '#2D6A4F',
    accent: '#FBBF24',
    bubbleBg: '#FFFBEB',
    bubbleText: '#1E293B',
    shirt: '#075E54',
    skin: '#6F4324',
  },
  celebration: {
    label: 'Sherehe',
    bgFrom: '#4C0519',
    bgTo: '#B45309',
    accent: '#FDE047',
    bubbleBg: '#FFFFFF',
    bubbleText: '#450A0A',
    shirt: '#E11D48',
    skin: '#A5693E',
  },
  news: {
    label: 'Habari',
    bgFrom: '#0F172A',
    bgTo: '#334155',
    accent: '#38BDF8',
    bubbleBg: '#F8FAFC',
    bubbleText: '#0F172A',
    shirt: '#1D4ED8',
    skin: '#7A4B27',
  },
  business: {
    label: 'Biashara',
    bgFrom: '#064E3B',
    bgTo: '#0F172A',
    accent: '#F59E0B',
    bubbleBg: '#FFFFFF',
    bubbleText: '#064E3B',
    shirt: '#F59E0B',
    skin: '#8D5524',
  },
  greeting: {
    label: 'Salamu',
    bgFrom: '#155E75',
    bgTo: '#065F46',
    accent: '#FDE68A',
    bubbleBg: '#FFFFFF',
    bubbleText: '#0E2640',
    shirt: '#10B981',
    skin: '#9C6136',
  },
};

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const next = `${line} ${words[i]}`;
    if (ctx.measureText(next).width <= maxW) {
      line = next;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  return lines;
}

function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string, onToast?: MAiVisualStudioModalProps['onToast']) {
  canvas.toBlob(
    (blob) => {
      if (!blob) {
        onToast?.('Imeshindikana kupakua picha.', 'error');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onToast?.('Picha imepakuliwa (PNG)!');
    },
    'image/png',
    1
  );
}

export const MAiVisualStudioModal: React.FC<MAiVisualStudioModalProps> = ({
  isOpen,
  initialTab = 'editor',
  initialImageUrl = null,
  initialPosterSpec,
  onClose,
  onToast,
}) => {
  const { tr } = useLanguage();
  const [tab, setTab] = useState<VisualStudioTab>(initialTab);

  // Photo editor state
  const [editorImageUrl, setEditorImageUrl] = useState<string | null>(initialImageUrl);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [preset, setPreset] = useState<EditorFilterPreset>('none');
  const [rotation, setRotation] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [caption, setCaption] = useState('');
  const editorCanvasRef = useRef<HTMLCanvasElement>(null);
  const editorFileRef = useRef<HTMLInputElement>(null);

  // Cartoon illustration state
  const [scene, setScene] = useState<CartoonSceneId>('tech');
  const [cartoonTitle, setCartoonTitle] = useState(tr('Habari za Teknolojia', 'Tech Updates'));
  const [bubbleText, setBubbleText] = useState(
    tr('Karibu tujifunze pamoja na M-Ai!', 'Let us learn together with M-Ai!')
  );
  const cartoonCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      if (initialImageUrl) {
        setEditorImageUrl(initialImageUrl);
      }
    }
  }, [isOpen, initialTab, initialImageUrl]);

  // Draw Photo Editor preview
  useEffect(() => {
    if (!isOpen || tab !== 'editor' || !editorImageUrl || !editorCanvasRef.current) return;
    const canvas = editorCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const isSwapped = rotation % 180 !== 0;
      const maxDim = 1080;
      const baseW = isSwapped ? img.height : img.width;
      const baseH = isSwapped ? img.width : img.height;
      const scale = Math.min(1, maxDim / Math.max(baseW || 1, baseH || 1));
      const cw = Math.max(1, Math.round(baseW * scale));
      const ch = Math.max(1, Math.round(baseH * scale));
      canvas.width = cw;
      canvas.height = ch;

      let filterStr = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
      if (preset === 'bw') filterStr += ' grayscale(100%)';
      else if (preset === 'sepia') filterStr += ' sepia(80%)';
      else if (preset === 'cool') filterStr += ' hue-rotate(18deg) saturate(115%)';
      else if (preset === 'warm') filterStr += ' sepia(25%) saturate(130%)';
      else if (preset === 'cartoon') filterStr += ' contrast(155%) saturate(165%)';

      ctx.save();
      ctx.filter = filterStr;
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      if (flipped) ctx.scale(-1, 1);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();

      // Subtle posterize outline effect for cartoon preset
      if (preset === 'cartoon') {
        try {
          const imgData = ctx.getImageData(0, 0, cw, ch);
          const d = imgData.data;
          const step = 36;
          for (let i = 0; i < d.length; i += 4) {
            d[i] = Math.round(d[i] / step) * step;
            d[i + 1] = Math.round(d[i + 1] / step) * step;
            d[i + 2] = Math.round(d[i + 2] / step) * step;
          }
          ctx.putImageData(imgData, 0, 0);
        } catch {
          // Cross-origin tainted canvas
        }
      }

      if (caption.trim()) {
        ctx.font = `700 ${Math.max(22, Math.round(cw * 0.048))}px "Plus Jakarta Sans", sans-serif`;
        const lines = wrapCanvasText(ctx, caption.trim(), cw - 64).slice(0, 2);
        const lineH = Math.max(28, Math.round(cw * 0.06));
        const barH = lines.length * lineH + 34;
        ctx.fillStyle = 'rgba(10, 22, 36, 0.72)';
        ctx.fillRect(0, ch - barH, cw, barH);
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        lines.forEach((l, idx) => {
          ctx.fillText(l, cw / 2, ch - barH + 24 + idx * lineH + lineH * 0.4);
        });
        ctx.textAlign = 'left';
      }
    };
    img.src = editorImageUrl;
  }, [isOpen, tab, editorImageUrl, brightness, contrast, saturation, preset, rotation, flipped, caption]);

  // Draw Cartoon illustration card
  useEffect(() => {
    if (!isOpen || tab !== 'cartoon' || !cartoonCanvasRef.current) return;
    const canvas = cartoonCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 1080;
    const h = 1080;
    canvas.width = w;
    canvas.height = h;
    const s = CARTOON_SCENES[scene];

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, s.bgFrom);
    grad.addColorStop(1, s.bgTo);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Decorative clouds / circles
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.arc(170, 210, 110, 0, Math.PI * 2);
    ctx.arc(920, 170, 150, 0, Math.PI * 2);
    ctx.arc(880, 900, 180, 0, Math.PI * 2);
    ctx.fill();

    // Accent ground arc
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(w / 2, 1020, 620, 210, 0, 0, Math.PI * 2);
    ctx.fill();

    // Top title
    ctx.fillStyle = s.accent;
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('M-Ai · MALOSHA FORUMS', 72, 92);

    if (cartoonTitle.trim()) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 58px "Fraunces", Georgia, serif';
      const titleLines = wrapCanvasText(ctx, cartoonTitle.trim(), w - 144).slice(0, 2);
      titleLines.forEach((l, i) => ctx.fillText(l, 72, 168 + i * 68));
    }

    // Stylized friendly cartoon character (left-center)
    const cx = 310;
    const cy = 660;
    // Shoulders / body
    ctx.fillStyle = s.shirt;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(cx - 115, cy + 55, 230, 270, 86);
    ctx.fill();
    ctx.stroke();

    // Shirt collar stripe
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy + 68, 42, 0, Math.PI);
    ctx.fill();

    // Neck
    ctx.fillStyle = s.skin;
    ctx.fillRect(cx - 28, cy + 20, 56, 56);

    // Head
    ctx.fillStyle = s.skin;
    ctx.beginPath();
    ctx.arc(cx, cy - 60, 108, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hair / cap arc
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(cx, cy - 82, 110, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - 34, cy - 68, 22, 0, Math.PI * 2);
    ctx.arc(cx + 34, cy - 68, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(cx - 28, cy - 68, 10, 0, Math.PI * 2);
    ctx.arc(cx + 40, cy - 68, 10, 0, Math.PI * 2);
    ctx.fill();

    // Warm smile
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy - 28, 38, 0.2, Math.PI - 0.2);
    ctx.stroke();

    // Waving hand
    ctx.fillStyle = s.skin;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx + 152, cy + 56, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp speech bubble (right)
    const bx = 468;
    const by = 370;
    const bw = 540;
    const bh = 285;
    ctx.fillStyle = s.bubbleBg;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 42);
    ctx.fill();
    ctx.stroke();

    // Bubble tail pointing to character
    ctx.fillStyle = s.bubbleBg;
    ctx.beginPath();
    ctx.moveTo(bx + 4, by + 185);
    ctx.lineTo(bx - 58, by + 232);
    ctx.lineTo(bx + 54, by + 245);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bx + 4, by + 185);
    ctx.lineTo(bx - 58, by + 232);
    ctx.lineTo(bx + 46, by + 244);
    ctx.stroke();

    // Speech text
    ctx.fillStyle = s.bubbleText;
    ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
    const bLines = wrapCanvasText(ctx, bubbleText.trim() || 'Karibu M-Ai!', bw - 76).slice(0, 4);
    const startY = by + (bh - bLines.length * 52) / 2 + 38;
    bLines.forEach((l, i) => ctx.fillText(l, bx + 38, startY + i * 52));

    // Footer badge
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Imetengenezwa na M-Ai Studio', 72, h - 52);
  }, [isOpen, tab, scene, cartoonTitle, bubbleText]);

  const handleUploadEditorPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await readImageAttachment(file, 1280, 0.88);
      setEditorImageUrl(compressed.dataUrl);
      setBrightness(100);
      setContrast(100);
      setSaturation(100);
      setPreset('none');
      setRotation(0);
      setFlipped(false);
    } catch {
      onToast?.(tr('Imeshindikana kupakia picha.', 'Failed to load image.'), 'error');
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[115] flex flex-col bg-[#F4F6F9] sm:items-center sm:justify-center sm:bg-slate-950/60 sm:p-4 sm:backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="M-Ai Studio"
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-3xl sm:shadow-2xl">
        {/* Header */}
        <div className="flex h-[56px] shrink-0 items-center justify-between border-b border-slate-200 bg-[#075E54] px-4 text-white">
          <h2 className="font-display text-[17px] font-semibold">
            {tr('M-Ai Studio · Picha, Poster & Katuni', 'M-Ai Studio · Photos, Posters & Cartoons')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Funga', 'Close')}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="grid shrink-0 grid-cols-3 border-b border-slate-200 bg-slate-50 p-1.5 text-[12.5px] font-semibold">
          <button
            type="button"
            onClick={() => setTab('editor')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl transition-colors ${
              tab === 'editor' ? 'bg-white text-[#075E54] shadow-xs' : 'text-slate-600'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>{tr('Hariri Picha', 'Photo Edit')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('cartoon')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl transition-colors ${
              tab === 'cartoon' ? 'bg-white text-[#075E54] shadow-xs' : 'text-slate-600'
            }`}
          >
            <Smile className="h-4 w-4" aria-hidden="true" />
            <span>{tr('Katuni', 'Cartoon')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('poster')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl transition-colors ${
              tab === 'poster' ? 'bg-white text-[#075E54] shadow-xs' : 'text-slate-600'
            }`}
          >
            <Palette className="h-4 w-4" aria-hidden="true" />
            <span>Poster</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'poster' && (
            <MaloshaAiPosterCard
              initialSpec={
                initialPosterSpec || {
                  title: tr('Tangazo la Malosha Forums', 'Malosha Forums Announcement'),
                  subtitle: tr(
                    'Hariri maandishi, chagua rangi na pakua poster safi.',
                    'Edit text, pick a theme, and download a crisp poster.'
                  ),
                  highlights: [
                    tr('Mafunzo ya teknolojia & MDAI', 'Technology courses & MDAI'),
                    tr('Mazungumzo na M-Ai muda wowote', 'Chat with M-Ai anytime'),
                  ],
                  dateOrMeta: new Date().toLocaleDateString('sw-TZ', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  }),
                  cta: tr('Jiunge Sasa', 'Join Now'),
                  brand: 'MALOSHA FORUMS',
                  theme: 'emerald',
                  aspect: 'portrait',
                }
              }
              onToast={onToast}
            />
          )}

          {tab === 'editor' && (
            <div className="space-y-4">
              <input
                ref={editorFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleUploadEditorPhoto(e)}
                className="hidden"
              />

              {!editorImageUrl ? (
                <button
                  type="button"
                  onClick={() => editorFileRef.current?.click()}
                  className="flex min-h-[220px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 text-center text-slate-600 transition-colors hover:border-[#075E54] hover:bg-emerald-50/40"
                >
                  <ImageIcon className="h-10 w-10 text-[#075E54]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[#0E2640]">
                    {tr('Chagua Picha ya Kuhariri', 'Pick a Photo to Edit')}
                  </span>
                  <span className="text-xs text-slate-500">
                    {tr(
                      'Rekebisha mwanga, rangi, filter ya katuni, zungusha na ongeza maandishi.',
                      'Adjust brightness, color, cartoon filter, rotate, and add text.'
                    )}
                  </span>
                </button>
              ) : (
                <>
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                    <canvas
                      ref={editorCanvasRef}
                      className="mx-auto block max-h-[340px] w-auto max-w-full object-contain"
                    />
                  </div>

                  {/* Quick Filter Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['none', 'Asili'],
                        ['cartoon', 'Katuni'],
                        ['bw', 'B&W'],
                        ['sepia', 'Sepia'],
                        ['warm', 'Joto'],
                        ['cool', 'Baridi'],
                      ] as Array<[EditorFilterPreset, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPreset(id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          preset === id
                            ? 'bg-[#075E54] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Sliders */}
                  <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3">
                    <label className="space-y-1">
                      <span className="flex justify-between font-medium text-slate-700">
                        <span>{tr('Mwanga', 'Brightness')}</span>
                        <span className="tabular-nums">{brightness}%</span>
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={160}
                        value={brightness}
                        onChange={(e) => setBrightness(Number(e.target.value))}
                        className="w-full accent-[#075E54]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between font-medium text-slate-700">
                        <span>{tr('Tofauti', 'Contrast')}</span>
                        <span className="tabular-nums">{contrast}%</span>
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={180}
                        value={contrast}
                        onChange={(e) => setContrast(Number(e.target.value))}
                        className="w-full accent-[#075E54]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between font-medium text-slate-700">
                        <span>{tr('Rangi', 'Saturation')}</span>
                        <span className="tabular-nums">{saturation}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={200}
                        value={saturation}
                        onChange={(e) => setSaturation(Number(e.target.value))}
                        className="w-full accent-[#075E54]"
                      />
                    </label>
                  </div>

                  <input
                    type="text"
                    placeholder={tr('Andika maandishi juu ya picha (hiari)…', 'Add caption overlay (optional)…')}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-[#075E54] focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCw className="h-4 w-4" aria-hidden="true" />
                      <span>{tr('Zungusha', 'Rotate')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
                      <span>{tr('Geuza', 'Flip')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => editorFileRef.current?.click()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      <span>{tr('Badili Picha', 'Replace')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        editorCanvasRef.current &&
                        downloadCanvasPng(editorCanvasRef.current, 'm-ai-edited-photo.png', onToast)
                      }
                      className="ml-auto inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#075E54] px-4 text-xs font-semibold text-white hover:bg-[#064d45]"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>{tr('Pakua PNG', 'Download PNG')}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'cartoon' && (
            <div className="space-y-3.5">
              <div className="mx-auto max-w-[340px] overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
                <canvas ref={cartoonCanvasRef} className="block aspect-square h-auto w-full" />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(CARTOON_SCENES) as CartoonSceneId[]).map((sid) => (
                  <button
                    key={sid}
                    type="button"
                    onClick={() => setScene(sid)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      scene === sid
                        ? 'bg-[#075E54] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {CARTOON_SCENES[sid].label}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={cartoonTitle}
                onChange={(e) => setCartoonTitle(e.target.value)}
                placeholder={tr('Kichwa cha katuni', 'Cartoon title')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#075E54] focus:outline-none"
              />
              <textarea
                rows={2}
                value={bubbleText}
                onChange={(e) => setBubbleText(e.target.value)}
                placeholder={tr('Maneno ndani ya speech bubble…', 'Speech bubble text…')}
                className="w-full resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#075E54] focus:outline-none"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    cartoonCanvasRef.current &&
                    downloadCanvasPng(cartoonCanvasRef.current, 'm-ai-katuni.png', onToast)
                  }
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#075E54] px-4 text-sm font-semibold text-white hover:bg-[#064d45]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{tr('Pakua Katuni (PNG)', 'Download PNG')}</span>
                </button>
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={() => {
                      const canvas = cartoonCanvasRef.current;
                      if (!canvas) return;
                      canvas.toBlob(async (blob) => {
                        if (!blob) return;
                        const file = new File([blob], 'm-ai-katuni.png', { type: 'image/png' });
                        try {
                          if (navigator.canShare?.({ files: [file] })) {
                            await navigator.share({ title: cartoonTitle, files: [file] });
                          }
                        } catch {
                          // Cancelled
                        }
                      }, 'image/png');
                    }}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-[#0E2640] hover:bg-slate-50"
                  >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    <span>{tr('Shiriki', 'Share')}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
