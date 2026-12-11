import type { StrokePoint } from '../cartoonStrokeEngine';
import type { BrushDynamicsSettings, ExtendedToolId } from './studioTypes';

export interface BrushStrokePoint extends StrokePoint {
  p?: number;
}

export type PaintingBrushId = Extract<
  ExtendedToolId,
  | 'pencil'
  | 'pen'
  | 'brush'
  | 'airbrush'
  | 'marker'
  | 'calligraphy'
  | 'ink'
  | 'watercolor'
  | 'oil'
  | 'acrylic'
  | 'charcoal'
  | 'crayon'
  | 'spray'
  | 'pixel'
  | 'dots'
  | 'crosshatch'
  | 'shadow_soft'
  | 'highlight_glow'
  | 'eraser'
>;

export const PAINTING_BRUSH_IDS = new Set<string>([
  'pencil',
  'pen',
  'brush',
  'airbrush',
  'marker',
  'calligraphy',
  'ink',
  'watercolor',
  'oil',
  'acrylic',
  'charcoal',
  'crayon',
  'spray',
  'pixel',
  'dots',
  'crosshatch',
  'shadow_soft',
  'highlight_glow',
  'eraser',
]);

export interface BrushPresetMeta {
  id: PaintingBrushId;
  labelSw: string;
  labelEn: string;
  category: 'draw' | 'paint' | 'ink' | 'fx';
  defaultSize: number;
  defaultHardness: number;
  defaultOpacity: number;
  defaultSpacing: number;
}

export const STUDIO_BRUSH_PRESETS: BrushPresetMeta[] = [
  { id: 'ink', labelSw: 'Wino Halisi', labelEn: 'Cartoon Ink', category: 'ink', defaultSize: 7, defaultHardness: 96, defaultOpacity: 100, defaultSpacing: 14 },
  { id: 'pen', labelSw: 'Kalamu Ndogo', labelEn: 'Technical Pen', category: 'ink', defaultSize: 3, defaultHardness: 100, defaultOpacity: 100, defaultSpacing: 12 },
  { id: 'calligraphy', labelSw: 'Kalamu Bapa', labelEn: 'Calligraphy Nib', category: 'ink', defaultSize: 12, defaultHardness: 95, defaultOpacity: 100, defaultSpacing: 10 },
  { id: 'pencil', labelSw: 'Penseli', labelEn: 'Graphite Pencil', category: 'draw', defaultSize: 5, defaultHardness: 70, defaultOpacity: 85, defaultSpacing: 18 },
  { id: 'charcoal', labelSw: 'Mkaa', labelEn: 'Charcoal', category: 'draw', defaultSize: 18, defaultHardness: 38, defaultOpacity: 78, defaultSpacing: 22 },
  { id: 'crayon', labelSw: 'Krayoni', labelEn: 'Wax Crayon', category: 'draw', defaultSize: 16, defaultHardness: 65, defaultOpacity: 92, defaultSpacing: 20 },
  { id: 'brush', labelSw: 'Brashi Laini', labelEn: 'Round Brush', category: 'paint', defaultSize: 22, defaultHardness: 75, defaultOpacity: 95, defaultSpacing: 15 },
  { id: 'watercolor', labelSw: 'Rangi ya Maji', labelEn: 'Watercolor', category: 'paint', defaultSize: 34, defaultHardness: 25, defaultOpacity: 48, defaultSpacing: 20 },
  { id: 'oil', labelSw: 'Rangi ya Mafuta', labelEn: 'Oil Paint', category: 'paint', defaultSize: 26, defaultHardness: 78, defaultOpacity: 92, defaultSpacing: 16 },
  { id: 'acrylic', labelSw: 'Acrylic Nzito', labelEn: 'Acrylic Heavy', category: 'paint', defaultSize: 24, defaultHardness: 86, defaultOpacity: 96, defaultSpacing: 15 },
  { id: 'marker', labelSw: 'Marker', labelEn: 'Marker', category: 'draw', defaultSize: 18, defaultHardness: 90, defaultOpacity: 62, defaultSpacing: 12 },
  { id: 'airbrush', labelSw: 'Airbrush', labelEn: 'Airbrush', category: 'paint', defaultSize: 42, defaultHardness: 12, defaultOpacity: 42, defaultSpacing: 18 },
  { id: 'spray', labelSw: 'Spray / Povu', labelEn: 'Spray Spatter', category: 'fx', defaultSize: 36, defaultHardness: 45, defaultOpacity: 70, defaultSpacing: 28 },
  { id: 'pixel', labelSw: 'Pixel Brush', labelEn: 'Pixel Art', category: 'fx', defaultSize: 12, defaultHardness: 100, defaultOpacity: 100, defaultSpacing: 25 },
  { id: 'dots', labelSw: 'Halftone Dots', labelEn: 'Comic Dots', category: 'fx', defaultSize: 16, defaultHardness: 95, defaultOpacity: 85, defaultSpacing: 45 },
  { id: 'crosshatch', labelSw: 'Crosshatch', labelEn: 'Crosshatch', category: 'fx', defaultSize: 18, defaultHardness: 90, defaultOpacity: 80, defaultSpacing: 35 },
  { id: 'shadow_soft', labelSw: 'Kivuli Laini', labelEn: 'Shade Brush', category: 'fx', defaultSize: 28, defaultHardness: 20, defaultOpacity: 36, defaultSpacing: 20 },
  { id: 'highlight_glow', labelSw: 'Mwanga / Shine', labelEn: 'Highlight Glow', category: 'fx', defaultSize: 24, defaultHardness: 22, defaultOpacity: 50, defaultSpacing: 20 },
  { id: 'eraser', labelSw: 'Kifutio', labelEn: 'Eraser', category: 'draw', defaultSize: 24, defaultHardness: 85, defaultOpacity: 100, defaultSpacing: 14 },
];

function seededNoise(x: number, y: number, idx: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + idx * 43.17) * 43758.5453;
  return s - Math.floor(s);
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 15, g: 23, b: 42 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

/** Generate symmetrical point sets across the canvas center */
export function expandSymmetryTransforms(
  symmetry: BrushDynamicsSettings['symmetry'],
  w: number,
  h: number
): ((pt: BrushStrokePoint) => BrushStrokePoint)[] {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const fns: ((pt: BrushStrokePoint) => BrushStrokePoint)[] = [(pt) => pt];

  if (symmetry === 'horizontal' || symmetry === 'quad') {
    fns.push((pt) => ({ ...pt, x: w - pt.x }));
  }
  if (symmetry === 'vertical' || symmetry === 'quad') {
    fns.push((pt) => ({ ...pt, y: h - pt.y }));
  }
  if (symmetry === 'quad') {
    fns.push((pt) => ({ ...pt, x: w - pt.x, y: h - pt.y }));
  }
  if (symmetry === 'radial_6' || symmetry === 'radial_8') {
    const count = symmetry === 'radial_6' ? 6 : 8;
    for (let i = 1; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      fns.push((pt) => {
        const dx = pt.x - cx;
        const dy = pt.y - cy;
        return {
          ...pt,
          x: cx + dx * cos - dy * sin,
          y: cy + dx * sin + dy * cos,
        };
      });
    }
  }
  return fns;
}

/** Smoothly stamp a single dab or short segment from `from` to `to` onto a raster Canvas 2D context */
export function stampRasterBrushSegment(
  ctx: CanvasRenderingContext2D,
  from: BrushStrokePoint,
  to: BrushStrokePoint,
  brush: PaintingBrushId,
  color: string,
  settings: BrushDynamicsSettings,
  strokeSeed = 1
): void {
  const rgb = hexToRgb(color);
  const pFrom = typeof from.p === 'number' && from.p > 0 ? from.p : 0.5;
  const pTo = typeof to.p === 'number' && to.p > 0 ? to.p : 0.5;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const baseSize = Math.max(1, settings.size);
  const spacingPx = Math.max(1.2, (baseSize * Math.max(6, settings.spacing)) / 100);
  const steps = Math.max(1, Math.ceil(dist / spacingPx));

  ctx.save();
  if (brush === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
  }

  for (let i = 0; i <= steps; i += 1) {
    const t = steps === 0 ? 1 : i / steps;
    const x = from.x + dx * t;
    const y = from.y + dy * t;
    const pressure = pFrom + (pTo - pFrom) * t;
    const sizeScale = settings.pressureSize ? 0.35 + pressure * 0.95 : 1;
    const alphaScale = settings.pressureOpacity ? 0.3 + pressure * 0.7 : 1;
    const dabDiameter = Math.max(1, baseSize * sizeScale);
    const radius = dabDiameter * 0.5;
    const baseAlpha = Math.max(0.02, Math.min(1, (settings.opacity / 100) * (settings.flow / 100) * alphaScale));

    if (brush === 'pixel') {
      const grid = Math.max(4, settings.pixelGridSize || Math.round(baseSize));
      const gx = Math.floor(x / grid) * grid;
      const gy = Math.floor(y / grid) * grid;
      ctx.globalAlpha = baseAlpha;
      ctx.fillStyle = color;
      ctx.fillRect(gx, gy, grid, grid);
      continue;
    }

    if (brush === 'spray') {
      const count = Math.max(8, Math.round(dabDiameter * 0.8));
      ctx.fillStyle = color;
      for (let k = 0; k < count; k += 1) {
        const ang = seededNoise(x + k, y, strokeSeed + i) * Math.PI * 2;
        const r = Math.pow(seededNoise(y, x + k * 2, i + k), 0.65) * radius * 1.45;
        const dotR = Math.max(0.7, seededNoise(x, y + k, k) * Math.max(2, radius * 0.14));
        ctx.globalAlpha = baseAlpha * (0.3 + 0.7 * seededNoise(k, x, y));
        ctx.beginPath();
        ctx.arc(x + Math.cos(ang) * r, y + Math.sin(ang) * r, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      continue;
    }

    if (brush === 'charcoal' || brush === 'crayon') {
      const grains = Math.max(10, Math.round(dabDiameter * (brush === 'charcoal' ? 1.15 : 0.85)));
      ctx.fillStyle = color;
      for (let k = 0; k < grains; k += 1) {
        const ox = (seededNoise(x + k, y, strokeSeed) - 0.5) * dabDiameter;
        const oy = (seededNoise(y, x + k, strokeSeed + 7) - 0.5) * dabDiameter;
        if (ox * ox + oy * oy > radius * radius) continue;
        const gs = Math.max(1, dabDiameter * (brush === 'crayon' ? 0.18 : 0.14) * seededNoise(k, x, y));
        ctx.globalAlpha = baseAlpha * (brush === 'crayon' ? 0.52 : 0.32) * (0.4 + 0.6 * seededNoise(x, k, y));
        ctx.fillRect(x + ox, y + oy, gs, gs);
      }
      continue;
    }

    if (brush === 'watercolor') {
      // Soft watery core + slightly darker pigment pool rim (classic watercolor wet-edge feel)
      const grad = ctx.createRadialGradient(x, y, radius * 0.15, x, y, radius * 1.25);
      grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(baseAlpha * 0.18).toFixed(3)})`);
      grad.addColorStop(0.72, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(baseAlpha * 0.28).toFixed(3)})`);
      grad.addColorStop(0.92, `rgba(${Math.max(0, rgb.r - 22)}, ${Math.max(0, rgb.g - 22)}, ${Math.max(0, rgb.b - 22)}, ${(baseAlpha * 0.38).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius * 1.25, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    if (brush === 'oil' || brush === 'acrylic') {
      const angle = dist > 0.5 ? Math.atan2(dy, dx) : Math.PI * 0.25;
      const bristles = brush === 'oil' ? 6 : 4;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      for (let b = 0; b < bristles; b += 1) {
        const offsetRatio = (b / Math.max(1, bristles - 1)) - 0.5;
        const by = offsetRatio * dabDiameter * 0.72;
        const bh = Math.max(1.8, (dabDiameter / bristles) * (brush === 'acrylic' ? 1.15 : 0.9));
        const shadeDelta = Math.round((seededNoise(x + b, y, strokeSeed) - 0.5) * (brush === 'oil' ? 32 : 16));
        const r = Math.max(0, Math.min(255, rgb.r + shadeDelta));
        const g = Math.max(0, Math.min(255, rgb.g + shadeDelta));
        const bl = Math.max(0, Math.min(255, rgb.b + shadeDelta));
        ctx.globalAlpha = baseAlpha * (brush === 'acrylic' ? 0.82 : 0.65);
        ctx.fillStyle = `rgb(${r}, ${g}, ${bl})`;
        ctx.beginPath();
        ctx.ellipse(0, by, Math.max(2, radius * 0.85), bh * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (brush === 'calligraphy') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-Math.PI / 5);
      ctx.globalAlpha = baseAlpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.35, Math.max(1.4, radius * 0.34), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    if (brush === 'dots') {
      const cell = Math.max(6, dabDiameter * 0.7);
      const qx = Math.round(x / cell) * cell;
      const qy = Math.round(y / cell) * cell;
      ctx.globalAlpha = baseAlpha * 0.85;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(qx, qy, Math.max(1.5, radius * 0.35), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    if (brush === 'crosshatch') {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, radius * 0.14);
      ctx.globalAlpha = baseAlpha * 0.75;
      ctx.beginPath();
      ctx.moveTo(x - radius * 0.7, y - radius * 0.7);
      ctx.lineTo(x + radius * 0.7, y + radius * 0.7);
      ctx.moveTo(x + radius * 0.7, y - radius * 0.7);
      ctx.lineTo(x - radius * 0.7, y + radius * 0.7);
      ctx.stroke();
      continue;
    }

    if (brush === 'airbrush' || brush === 'shadow_soft' || brush === 'highlight_glow' || settings.hardness < 82) {
      const hardRatio = brush === 'airbrush' || brush === 'shadow_soft' || brush === 'highlight_glow'
        ? 0.08
        : Math.max(0.05, Math.min(0.95, settings.hardness / 100));
      const mult = brush === 'shadow_soft' ? 0.25 : brush === 'highlight_glow' ? 0.35 : brush === 'airbrush' ? 0.24 : 1;
      const grad = ctx.createRadialGradient(x, y, radius * hardRatio, x, y, Math.max(radius + 0.5, 1.5));
      if (brush === 'eraser') {
        grad.addColorStop(0, `rgba(0,0,0,${baseAlpha.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        grad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(baseAlpha * mult).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(radius, 1.5), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    // Crisp Ink / Pen / Pencil / Marker / Hard Brush / Eraser
    ctx.globalAlpha = brush === 'marker' ? baseAlpha * 0.45 : baseAlpha;
    ctx.fillStyle = brush === 'eraser' ? 'rgba(0,0,0,1)' : color;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.8, radius), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** Real-time exponential + velocity weighted stabilizer filter */
export function applyStabilizerPoint(
  prev: BrushStrokePoint | null,
  raw: BrushStrokePoint,
  smoothLevel: number
): BrushStrokePoint {
  if (!prev || smoothLevel <= 0) return raw;
  const factor = Math.max(0.14, 1 - smoothLevel * 0.075);
  return {
    x: prev.x + (raw.x - prev.x) * factor,
    y: prev.y + (raw.y - prev.y) * factor,
    p: raw.p ?? prev.p ?? 0.5,
  };
}
