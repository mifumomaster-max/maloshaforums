import { ActiveSelectionState, StudioAdjustmentParams } from './studioTypes';

/** Apply Smudge tool along a segment on the target raster layer canvas */
export function applySmudgeSegment(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  radius: number,
  strength = 0.65
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const r = Math.max(4, Math.min(64, Math.round(radius)));
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.5) return;

  const steps = Math.max(1, Math.ceil(dist / Math.max(2, r * 0.28)));
  const temp = document.createElement('canvas');
  temp.width = r * 2;
  temp.height = r * 2;
  const tctx = temp.getContext('2d');
  if (!tctx) return;

  for (let i = 0; i < steps; i += 1) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const sx = Math.round(from.x + dx * t0 - r);
    const sy = Math.round(from.y + dy * t0 - r);
    const tx = from.x + dx * t1;
    const ty = from.y + dy * t1;

    const readX = Math.max(0, Math.min(w - 1, sx));
    const readY = Math.max(0, Math.min(h - 1, sy));
    const copyW = Math.min(r * 2, w - readX);
    const copyH = Math.min(r * 2, h - readY);
    if (copyW <= 1 || copyH <= 1) continue;

    tctx.clearRect(0, 0, r * 2, r * 2);
    tctx.save();
    tctx.beginPath();
    tctx.arc(r, r, r, 0, Math.PI * 2);
    tctx.clip();
    tctx.drawImage(ctx.canvas, readX, readY, copyW, copyH, 0, 0, copyW, copyH);
    tctx.restore();

    ctx.save();
    ctx.globalAlpha = Math.max(0.15, Math.min(0.88, strength));
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(temp, tx - r, ty - r);
    ctx.restore();
  }
}

/** Apply real local Gaussian/Box blur brush inside a circular dab */
export function applyBlurBrushSegment(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  radius: number
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const r = Math.max(4, Math.min(54, Math.round(radius)));
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / Math.max(3, r * 0.4)));

  for (let s = 0; s <= steps; s += 1) {
    const t = steps === 0 ? 1 : s / steps;
    const cx = Math.round(from.x + dx * t);
    const cy = Math.round(from.y + dy * t);
    const x0 = Math.max(0, cx - r);
    const y0 = Math.max(0, cy - r);
    const bw = Math.min(w - x0, r * 2);
    const bh = Math.min(h - y0, r * 2);
    if (bw < 3 || bh < 3) continue;

    const img = ctx.getImageData(x0, y0, bw, bh);
    const src = new Uint8ClampedArray(img.data);
    const dst = img.data;
    const rSq = r * r;

    for (let py = 1; py < bh - 1; py += 1) {
      for (let px = 1; px < bw - 1; px += 1) {
        const wx = x0 + px - cx;
        const wy = y0 + py - cy;
        if (wx * wx + wy * wy > rSq) continue;

        let rr = 0;
        let gg = 0;
        let bb = 0;
        let aa = 0;
        for (let ky = -1; ky <= 1; ky += 1) {
          for (let kx = -1; kx <= 1; kx += 1) {
            const idx = ((py + ky) * bw + (px + kx)) * 4;
            rr += src[idx];
            gg += src[idx + 1];
            bb += src[idx + 2];
            aa += src[idx + 3];
          }
        }
        const outIdx = (py * bw + px) * 4;
        dst[outIdx] = Math.round(rr / 9);
        dst[outIdx + 1] = Math.round(gg / 9);
        dst[outIdx + 2] = Math.round(bb / 9);
        dst[outIdx + 3] = Math.round(aa / 9);
      }
    }
    ctx.putImageData(img, x0, y0);
  }
}

/** Apply Clone Stamp brush sampling from a fixed offset relative to brush pointer */
export function applyCloneStampSegment(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  from: { x: number; y: number },
  to: { x: number; y: number },
  offsetX: number,
  offsetY: number,
  radius: number,
  opacity = 0.9
): void {
  const r = Math.max(4, Math.min(72, Math.round(radius)));
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / Math.max(2, r * 0.3)));

  ctx.save();
  ctx.globalAlpha = Math.max(0.1, Math.min(1, opacity));
  for (let i = 0; i <= steps; i += 1) {
    const t = steps === 0 ? 1 : i / steps;
    const tx = from.x + dx * t;
    const ty = from.y + dy * t;
    const sx = tx + offsetX;
    const sy = ty + offsetY;
    if (sx + r < 0 || sy + r < 0 || sx - r > sourceCanvas.width || sy - r > sourceCanvas.height) {
      continue;
    }
    ctx.save();
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sourceCanvas, sx - r, sy - r, r * 2, r * 2, tx - r, ty - r, r * 2, r * 2);
    ctx.restore();
  }
  ctx.restore();
}

/** Paint Linear or Radial Gradient directly onto a target raster layer */
export function applyInteractiveGradient(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  colorFrom: string,
  colorTo: string,
  mode: 'linear' | 'radial',
  opacity = 1
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opacity));
  if (mode === 'radial') {
    const r = Math.max(12, Math.hypot(x2 - x1, y2 - y1));
    const grad = ctx.createRadialGradient(x1, y1, 0, x1, y1, r);
    grad.addColorStop(0, colorFrom);
    grad.addColorStop(1, colorTo);
    ctx.fillStyle = grad;
  } else {
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, colorFrom);
    grad.addColorStop(1, colorTo);
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Magic-Wand connected pixel region selector (deterministic color tolerance BFS) */
export function computeMagicWandSelection(
  sourceCanvas: HTMLCanvasElement,
  startX: number,
  startY: number,
  tolerance = 36
): ActiveSelectionState | null {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const sx = Math.max(0, Math.min(w - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(h - 1, Math.floor(startY)));
  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const seedOff = (sy * w + sx) * 4;
  const sr = data[seedOff];
  const sg = data[seedOff + 1];
  const sb = data[seedOff + 2];
  const sa = data[seedOff + 3];

  const visited = new Uint8Array(w * h);
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mctx = maskCanvas.getContext('2d');
  if (!mctx) return null;
  const maskImg = mctx.createImageData(w, h);
  const mdata = maskImg.data;

  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  queue[tail++] = sy * w + sx;
  visited[sy * w + sx] = 1;

  let minX = sx;
  let minY = sy;
  let maxX = sx;
  let maxY = sy;

  const maxDistSq = tolerance * tolerance * 3.5;

  while (head < tail) {
    const idx = queue[head++];
    const px = idx % w;
    const py = (idx - px) / w;
    const off = idx * 4;

    const dr = data[off] - sr;
    const dg = data[off + 1] - sg;
    const db = data[off + 2] - sb;
    const da = data[off + 3] - sa;
    const distSq = dr * dr + dg * dg + db * db + da * da * 0.5;
    if (distSq > maxDistSq) continue;

    mdata[off] = 56;
    mdata[off + 1] = 189;
    mdata[off + 2] = 248;
    mdata[off + 3] = 255;

    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;

    if (px > 0 && !visited[idx - 1]) {
      visited[idx - 1] = 1;
      queue[tail++] = idx - 1;
    }
    if (px + 1 < w && !visited[idx + 1]) {
      visited[idx + 1] = 1;
      queue[tail++] = idx + 1;
    }
    if (py > 0 && !visited[idx - w]) {
      visited[idx - w] = 1;
      queue[tail++] = idx - w;
    }
    if (py + 1 < h && !visited[idx + w]) {
      visited[idx + w] = 1;
      queue[tail++] = idx + w;
    }
  }

  mctx.putImageData(maskImg, 0, 0);
  return {
    kind: 'wand',
    bounds: {
      x: minX,
      y: minY,
      w: Math.max(1, maxX - minX + 1),
      h: Math.max(1, maxY - minY + 1),
    },
    maskDataUrl: maskCanvas.toDataURL('image/png'),
  };
}

/** Erase or fill active selection inside a target raster layer canvas (great for manual BG removal/replacement!) */
export async function clearOrFillSelectionOnCanvas(
  ctx: CanvasRenderingContext2D,
  selection: ActiveSelectionState,
  mode: 'erase' | 'fill',
  fillColor = '#FFFFFF'
): Promise<void> {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.save();

  if (selection.kind === 'wand' && selection.maskDataUrl) {
    const img = await loadHtmlImage(selection.maskDataUrl);
    if (img) {
      if (mode === 'erase') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(img, 0, 0, w, h);
      } else {
        const tmp = document.createElement('canvas');
        tmp.width = w;
        tmp.height = h;
        const tctx = tmp.getContext('2d');
        if (tctx) {
          tctx.drawImage(img, 0, 0, w, h);
          tctx.globalCompositeOperation = 'source-in';
          tctx.fillStyle = fillColor;
          tctx.fillRect(0, 0, w, h);
          ctx.drawImage(tmp, 0, 0);
        }
      }
      ctx.restore();
      return;
    }
  }

  ctx.beginPath();
  if (selection.kind === 'lasso' && selection.polygon && selection.polygon.length >= 3) {
    ctx.moveTo(selection.polygon[0].x, selection.polygon[0].y);
    for (let i = 1; i < selection.polygon.length; i += 1) {
      ctx.lineTo(selection.polygon[i].x, selection.polygon[i].y);
    }
    ctx.closePath();
  } else {
    ctx.rect(selection.bounds.x, selection.bounds.y, selection.bounds.w, selection.bounds.h);
  }
  ctx.clip();

  if (mode === 'erase') {
    ctx.clearRect(0, 0, w, h);
  } else {
    ctx.fillStyle = fillColor;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Build CSS filter string for fast non-destructive preview + export */
export function buildCssFilterFromAdjustments(adj: StudioAdjustmentParams): string {
  const parts: string[] = [];
  const bright = Math.max(10, 100 + adj.brightness + adj.exposure * 0.7);
  const contrast = Math.max(10, 100 + adj.contrast);
  const sat = Math.max(0, 100 + adj.saturation);
  if (bright !== 100) parts.push(`brightness(${bright.toFixed(0)}%)`);
  if (contrast !== 100) parts.push(`contrast(${contrast.toFixed(0)}%)`);
  if (sat !== 100) parts.push(`saturate(${sat.toFixed(0)}%)`);
  if (adj.hueRotate !== 0) parts.push(`hue-rotate(${adj.hueRotate}deg)`);
  if (adj.blurPx > 0) parts.push(`blur(${adj.blurPx}px)`);
  if (adj.grayscale > 0) parts.push(`grayscale(${adj.grayscale}%)`);
  if (adj.sepia > 0) parts.push(`sepia(${adj.sepia}%)`);
  if (adj.invert) parts.push('invert(100%)');
  return parts.length > 0 ? parts.join(' ') : 'none';
}

/** Apply pixel-level adjustments (temperature, posterize, sharpness, vignette) to a canvas */
export function applyPixelAdjustmentsToCanvas(
  ctx: CanvasRenderingContext2D,
  adj: StudioAdjustmentParams
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const needsPixelPass =
    adj.temperature !== 0 ||
    adj.posterizeLevels >= 2 ||
    adj.sharpness > 0 ||
    adj.exposure !== 0 ||
    adj.brightness !== 0 ||
    adj.contrast !== 0 ||
    adj.saturation !== 0 ||
    adj.grayscale > 0 ||
    adj.sepia > 0 ||
    adj.invert;

  if (needsPixelPass) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const cFactor = (259 * (adj.contrast * 2.55 + 255)) / (255 * (259 - adj.contrast * 2.55));
    const brightOffset = (adj.brightness + adj.exposure * 0.75) * 2.1;
    const satMult = Math.max(0, 1 + adj.saturation / 100);
    const tempShift = adj.temperature * 0.65;
    const levels = adj.posterizeLevels >= 2 ? adj.posterizeLevels : 0;

    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      let r = d[i] + brightOffset + tempShift;
      let g = d[i + 1] + brightOffset;
      let b = d[i + 2] + brightOffset - tempShift;

      if (adj.contrast !== 0) {
        r = cFactor * (r - 128) + 128;
        g = cFactor * (g - 128) + 128;
        b = cFactor * (b - 128) + 128;
      }

      if (satMult !== 1) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = lum + (r - lum) * satMult;
        g = lum + (g - lum) * satMult;
        b = lum + (b - lum) * satMult;
      }

      if (adj.grayscale > 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const t = adj.grayscale / 100;
        r = r * (1 - t) + lum * t;
        g = g * (1 - t) + lum * t;
        b = b * (1 - t) + lum * t;
      }

      if (adj.sepia > 0) {
        const t = adj.sepia / 100;
        const sr = r * 0.393 + g * 0.769 + b * 0.189;
        const sg = r * 0.349 + g * 0.686 + b * 0.168;
        const sb = r * 0.272 + g * 0.534 + b * 0.131;
        r = r * (1 - t) + sr * t;
        g = g * (1 - t) + sg * t;
        b = b * (1 - t) + sb * t;
      }

      if (adj.invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }

      if (levels >= 2) {
        const step = 255 / (levels - 1);
        r = Math.round(r / step) * step;
        g = Math.round(g / step) * step;
        b = Math.round(b / step) * step;
      }

      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, g));
      d[i + 2] = Math.max(0, Math.min(255, b));
    }
    ctx.putImageData(img, 0, 0);
  }

  if (adj.vignette > 0) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy);
    const grad = ctx.createRadialGradient(cx, cy, maxR * 0.38, cx, cy, maxR);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${((adj.vignette / 100) * 0.78).toFixed(3)})`);
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}
