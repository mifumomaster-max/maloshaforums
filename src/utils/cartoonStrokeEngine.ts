export interface StrokePoint {
  x: number;
  y: number;
  t?: number;
}

export type VectorBrushType =
  | 'ink'
  | 'pencil'
  | 'marker'
  | 'airbrush'
  | 'calligraphy'
  | 'dots'
  | 'crosshatch'
  | 'chalk'
  | 'shadow_soft'
  | 'highlight_glow';

export type VectorGeometryKind =
  | 'freehand'
  | 'line'
  | 'curve'
  | 'circle'
  | 'ellipse'
  | 'rect'
  | 'triangle'
  | 'star';

export interface GradientFillSpec {
  type: 'linear' | 'radial';
  from: string;
  to: string;
  angleDeg: number;
}

export interface CartoonVectorStroke {
  id: string;
  layerId: string;
  brush: VectorBrushType;
  geometry: VectorGeometryKind;
  points: StrokePoint[];
  color: string;
  fillColor?: string;
  gradientFill?: GradientFillSpec | null;
  size: number;
  opacity: number;
  closed?: boolean;
  /** Optional raw original points before geometric beautification so user can toggle/re-smooth anytime */
  rawPoints?: StrokePoint[];
}

export type ScenicBackgroundId =
  | 'sky_clouds'
  | 'city_horizon'
  | 'studio_spotlight'
  | 'park_meadow';

export interface CartoonBackgroundConfig {
  mode: 'solid' | 'gradient' | 'transparent' | 'scenic';
  color: string;
  gradientTo?: string;
  gradientAngle?: number;
  scenicId?: ScenicBackgroundId;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export function computePointsBounds(points: StrokePoint[]): BoundingBox {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 };
  }
  let minX = points[0].x;
  let minY = points[0].y;
  let maxX = points[0].x;
  let maxY = points[0].y;
  for (let i = 1; i < points.length; i += 1) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const width = maxX - minX;
  const height = maxY - minY;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    cx: minX + width / 2,
    cy: minY + height / 2,
  };
}

function pointSegmentDistance(p: StrokePoint, a: StrokePoint, b: StrokePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) {
    return Math.hypot(p.x - a.x, p.y - a.y);
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Ramer-Douglas-Peucker polyline simplification */
export function simplifyPointsRDP(points: StrokePoint[], epsilon: number): StrokePoint[] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i += 1) {
    const d = pointSegmentDistance(points[i], points[0], points[end]);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyPointsRDP(points.slice(0, index + 1), epsilon);
    const right = simplifyPointsRDP(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[end]];
}

/** Chaikin corner-cutting smoothing (preserves endpoints) */
export function smoothPointsChaikin(points: StrokePoint[], iterations = 2): StrokePoint[] {
  if (points.length <= 2) return points;
  let current = [...points];
  for (let iter = 0; iter < iterations; iter += 1) {
    if (current.length <= 2) break;
    const next: StrokePoint[] = [current[0]];
    for (let i = 0; i < current.length - 1; i += 1) {
      const a = current[i];
      const b = current[i + 1];
      next.push({
        x: 0.75 * a.x + 0.25 * b.x,
        y: 0.75 * a.y + 0.25 * b.y,
        t: a.t,
      });
      next.push({
        x: 0.25 * a.x + 0.75 * b.x,
        y: 0.25 * a.y + 0.75 * b.y,
        t: b.t,
      });
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}

/** Moving-average + RDP + Chaikin hand-stroke stabilizer & smoother (100% geometric, zero AI) */
export function smoothFreehandStroke(
  rawPoints: StrokePoint[],
  smoothLevel: number
): StrokePoint[] {
  if (rawPoints.length <= 2 || smoothLevel <= 0) return rawPoints;

  const filtered: StrokePoint[] = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length - 1; i += 1) {
    const prev = filtered[filtered.length - 1];
    if (Math.hypot(rawPoints[i].x - prev.x, rawPoints[i].y - prev.y) >= 2.2) {
      filtered.push(rawPoints[i]);
    }
  }
  filtered.push(rawPoints[rawPoints.length - 1]);
  if (filtered.length <= 2) return filtered;

  const passes = Math.min(4, Math.max(1, Math.round(smoothLevel / 2.5)));
  let working = filtered.map((p) => ({ ...p }));
  for (let pass = 0; pass < passes; pass += 1) {
    const next: StrokePoint[] = [working[0]];
    for (let i = 1; i < working.length - 1; i += 1) {
      const prev = working[i - 1];
      const curr = working[i];
      const nxt = working[i + 1];
      next.push({
        x: prev.x * 0.22 + curr.x * 0.56 + nxt.x * 0.22,
        y: prev.y * 0.22 + curr.y * 0.56 + nxt.y * 0.22,
        t: curr.t,
      });
    }
    next.push(working[working.length - 1]);
    working = next;
  }

  const epsilon = Math.max(1.2, smoothLevel * 0.75);
  const simplified = simplifyPointsRDP(working, epsilon);
  return smoothPointsChaikin(simplified, smoothLevel >= 6 ? 2 : 1);
}

/** Generate clean closed ellipse/circle polygon points */
export function buildEllipsePoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  steps = 48
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    pts.push({
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
    });
  }
  return pts;
}

/** Generate clean rectangle points */
export function buildRectPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): StrokePoint[] {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  return [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
    { x: minX, y: minY },
  ];
}

/** Generate clean isosceles triangle points */
export function buildTrianglePoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): StrokePoint[] {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  const midX = (minX + maxX) / 2;
  return [
    { x: midX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
    { x: midX, y: minY },
  ];
}

/** Generate 5-point comic star polygon points */
export function buildStarPoints(
  cx: number,
  cy: number,
  outerR: number,
  innerR?: number,
  spikes = 5
): StrokePoint[] {
  const rOut = Math.max(12, outerR);
  const rIn = innerR ?? rOut * 0.44;
  const pts: StrokePoint[] = [];
  const total = spikes * 2;
  for (let i = 0; i <= total; i += 1) {
    const ang = -Math.PI / 2 + (i / total) * Math.PI * 2;
    const rad = i % 2 === 0 ? rOut : rIn;
    pts.push({
      x: cx + Math.cos(ang) * rad,
      y: cy + Math.sin(ang) * rad,
    });
  }
  return pts;
}

/**
 * Pure computational geometry shape detector & stroke beautifier (no AI).
 */
export function refineHandDrawnStroke(
  rawPoints: StrokePoint[],
  opts?: { smoothLevel?: number; snapShapes?: boolean }
): { geometry: VectorGeometryKind; points: StrokePoint[]; closed: boolean } {
  const smoothLevel = opts?.smoothLevel ?? 6;
  const snapShapes = opts?.snapShapes !== false;

  if (rawPoints.length <= 2) {
    return {
      geometry: rawPoints.length === 2 ? 'line' : 'freehand',
      points: rawPoints,
      closed: false,
    };
  }

  const start = rawPoints[0];
  const end = rawPoints[rawPoints.length - 1];
  const bounds = computePointsBounds(rawPoints);
  const diag = Math.hypot(bounds.width, bounds.height);

  if (diag < 8) {
    return {
      geometry: 'freehand',
      points: smoothFreehandStroke(rawPoints, smoothLevel),
      closed: false,
    };
  }

  let totalPathLen = 0;
  for (let i = 1; i < rawPoints.length; i += 1) {
    totalPathLen += Math.hypot(
      rawPoints[i].x - rawPoints[i - 1].x,
      rawPoints[i].y - rawPoints[i - 1].y
    );
  }

  if (snapShapes) {
    const chordLen = Math.hypot(end.x - start.x, end.y - start.y);
    if (chordLen > 18 && totalPathLen > 0) {
      let maxDev = 0;
      for (let i = 1; i < rawPoints.length - 1; i += 1) {
        const d = pointSegmentDistance(rawPoints[i], start, end);
        if (d > maxDev) maxDev = d;
      }
      if (maxDev <= Math.max(8, chordLen * 0.065) && chordLen / totalPathLen >= 0.9) {
        return {
          geometry: 'line',
          points: [{ x: start.x, y: start.y }, { x: end.x, y: end.y }],
          closed: false,
        };
      }
    }

    const closeDist = Math.hypot(end.x - start.x, end.y - start.y);
    const maxSide = Math.max(bounds.width, bounds.height);
    const minSide = Math.min(bounds.width, bounds.height);
    const isNearlyClosed = closeDist <= Math.max(26, maxSide * 0.3);

    if (isNearlyClosed && minSide >= 18 && totalPathLen >= maxSide * 2.2) {
      const rx = bounds.width / 2;
      const ry = bounds.height / 2;

      let radialErrSum = 0;
      const cornerThreshold = Math.max(10, Math.min(rx, ry) * 0.34);
      const corners: StrokePoint[] = [
        { x: bounds.minX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.maxY },
        { x: bounds.minX, y: bounds.maxY },
      ];
      const cornerHits = [false, false, false, false];

      for (const p of rawPoints) {
        const nx = (p.x - bounds.cx) / Math.max(1, rx);
        const ny = (p.y - bounds.cy) / Math.max(1, ry);
        const normR = Math.hypot(nx, ny);
        radialErrSum += Math.abs(normR - 1);

        corners.forEach((c, ci) => {
          if (Math.hypot(p.x - c.x, p.y - c.y) <= cornerThreshold) {
            cornerHits[ci] = true;
          }
        });
      }
      const cornerHitCount = cornerHits.filter(Boolean).length;
      const meanRadialErr = radialErrSum / rawPoints.length;

      let boxPerimeterErr = 0;
      for (const p of rawPoints) {
        const dLeft = Math.abs(p.x - bounds.minX);
        const dRight = Math.abs(p.x - bounds.maxX);
        const dTop = Math.abs(p.y - bounds.minY);
        const dBot = Math.abs(p.y - bounds.maxY);
        boxPerimeterErr += Math.min(dLeft, dRight, dTop, dBot);
      }
      const meanBoxErr = boxPerimeterErr / rawPoints.length;

      if (cornerHitCount >= 4 && meanBoxErr <= Math.max(10, minSide * 0.16)) {
        return {
          geometry: 'rect',
          points: buildRectPoints(bounds.minX, bounds.minY, bounds.maxX, bounds.maxY),
          closed: true,
        };
      }

      if (meanRadialErr <= 0.175) {
        const aspectRatio = Math.min(rx, ry) / Math.max(1, Math.max(rx, ry));
        if (aspectRatio >= 0.84) {
          const avgR = (rx + ry) / 2;
          return {
            geometry: 'circle',
            points: buildEllipsePoints(bounds.cx, bounds.cy, avgR, avgR),
            closed: true,
          };
        }
        return {
          geometry: 'ellipse',
          points: buildEllipsePoints(bounds.cx, bounds.cy, rx, ry),
          closed: true,
        };
      }
    }
  }

  return {
    geometry: 'freehand',
    points: smoothFreehandStroke(rawPoints, smoothLevel),
    closed: false,
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createCanvasFillStyle(
  ctx: CanvasRenderingContext2D,
  bounds: BoundingBox,
  fillColor?: string,
  gradientFill?: GradientFillSpec | null
): string | CanvasGradient | null {
  if (gradientFill) {
    if (gradientFill.type === 'radial') {
      const r = Math.max(12, Math.hypot(bounds.width, bounds.height) * 0.52);
      const grad = ctx.createRadialGradient(bounds.cx, bounds.cy, r * 0.08, bounds.cx, bounds.cy, r);
      grad.addColorStop(0, gradientFill.from);
      grad.addColorStop(1, gradientFill.to);
      return grad;
    }
    const rad = (gradientFill.angleDeg * Math.PI) / 180;
    const dx = Math.cos(rad) * (Math.max(20, bounds.width) * 0.55);
    const dy = Math.sin(rad) * (Math.max(20, bounds.height) * 0.55);
    const grad = ctx.createLinearGradient(
      bounds.cx - dx,
      bounds.cy - dy,
      bounds.cx + dx,
      bounds.cy + dy
    );
    grad.addColorStop(0, gradientFill.from);
    grad.addColorStop(1, gradientFill.to);
    return grad;
  }
  if (fillColor && fillColor !== 'transparent') {
    return fillColor;
  }
  return null;
}

/** Render background (Solid, Gradient, Scenic Vector, or Transparent checkerboard preview) */
export function renderCartoonBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bg: CartoonBackgroundConfig,
  forExport: boolean
) {
  ctx.save();
  if (bg.mode === 'transparent') {
    if (!forExport) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 0, w, h);
      const tile = 24;
      ctx.fillStyle = '#E2E8F0';
      for (let y = 0; y < h; y += tile) {
        for (let x = ((y / tile) % 2) * tile; x < w; x += tile * 2) {
          ctx.fillRect(x, y, tile, tile);
        }
      }
    }
    ctx.restore();
    return;
  }

  if (bg.mode === 'gradient') {
    const angle = ((bg.gradientAngle ?? 135) * Math.PI) / 180;
    const dx = Math.cos(angle) * w * 0.55;
    const dy = Math.sin(angle) * h * 0.55;
    const grad = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
    grad.addColorStop(0, bg.color || '#EFF6FF');
    grad.addColorStop(1, bg.gradientTo || '#DBEAFE');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return;
  }

  if (bg.mode === 'scenic') {
    const id = bg.scenicId || 'sky_clouds';
    if (id === 'sky_clouds') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#7DD3FC');
      grad.addColorStop(0.75, '#E0F2FE');
      grad.addColorStop(1, '#F8FAFC');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      const clouds = [
        [w * 0.2, h * 0.22, w * 0.1],
        [w * 0.72, h * 0.18, w * 0.12],
        [w * 0.48, h * 0.3, w * 0.08],
      ];
      for (const [cx, cy, r] of clouds) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
        ctx.arc(cx - r * 0.5, cy + r * 0.12, r * 0.42, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.5, cy + r * 0.12, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'city_horizon') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#FDBA74');
      grad.addColorStop(0.55, '#FEF3C7');
      grad.addColorStop(1, '#E2E8F0');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#334155';
      const cols = 10;
      const bw = w / cols;
      const heights = [0.35, 0.52, 0.28, 0.62, 0.44, 0.58, 0.34, 0.48, 0.38, 0.45];
      for (let i = 0; i < cols; i += 1) {
        const bh = h * heights[i % heights.length] * 0.68;
        ctx.fillRect(i * bw + 3, h * 0.82 - bh, bw - 6, bh);
      }
      ctx.fillStyle = '#64748B';
      ctx.fillRect(0, h * 0.82, w, h * 0.18);
    } else if (id === 'studio_spotlight') {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.48, Math.max(w, h) * 0.72);
      grad.addColorStop(0, '#FEF9C3');
      grad.addColorStop(0.45, '#FDE68A');
      grad.addColorStop(1, '#1E293B');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.85, w * 0.36, h * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // park_meadow
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      sky.addColorStop(0, '#BAE6FD');
      sky.addColorStop(1, '#F0F9FF');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#86EFAC';
      ctx.beginPath();
      ctx.ellipse(w * 0.28, h * 0.96, w * 0.62, h * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.ellipse(w * 0.78, h * 0.98, w * 0.58, h * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.fillStyle = bg.color || '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Render a single CartoonVectorStroke onto a 2D canvas context */
export function renderVectorStroke(
  ctx: CanvasRenderingContext2D,
  stroke: CartoonVectorStroke,
  isSelected = false
) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, stroke.opacity));
  ctx.lineCap = stroke.brush === 'calligraphy' ? 'butt' : 'round';
  ctx.lineJoin = 'round';

  const traceSmoothPolyline = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 2) {
      ctx.lineTo(pts[1].x, pts[1].y);
    } else if (
      stroke.geometry === 'rect' ||
      stroke.geometry === 'line' ||
      stroke.geometry === 'triangle' ||
      stroke.geometry === 'star'
    ) {
      for (let i = 1; i < pts.length; i += 1) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
    } else {
      for (let i = 1; i < pts.length - 1; i += 1) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
    }
    if (stroke.closed) {
      ctx.closePath();
    }
  };

  const bounds = computePointsBounds(pts);
  const fillStyle =
    stroke.closed || pts.length >= 3
      ? createCanvasFillStyle(ctx, bounds, stroke.fillColor, stroke.gradientFill)
      : null;

  if (fillStyle) {
    traceSmoothPolyline();
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }

  if (pts.length === 1) {
    ctx.fillStyle = stroke.color;
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, Math.max(1.5, stroke.size / 2), 0, Math.PI * 2);
    ctx.fill();
  } else if (stroke.brush === 'airbrush' || stroke.brush === 'chalk') {
    let seed = hashSeed(stroke.id);
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    ctx.fillStyle = stroke.color;
    const isChalk = stroke.brush === 'chalk';
    const radius = Math.max(isChalk ? 3 : 6, stroke.size * (isChalk ? 0.95 : 2.1));
    const baseAlpha = ctx.globalAlpha;
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      const dots = Math.max(isChalk ? 6 : 4, Math.round(stroke.size * (isChalk ? 1.15 : 0.9)));
      for (let d = 0; d < dots; d += 1) {
        const angle = rand() * Math.PI * 2;
        const dist = Math.sqrt(rand()) * radius;
        const dotR = isChalk ? 0.7 + rand() * 1.4 : 0.8 + rand() * 1.6;
        ctx.globalAlpha = baseAlpha * (isChalk ? 0.25 + rand() * 0.45 : 0.12 + rand() * 0.25);
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(angle) * dist, p.y + Math.sin(angle) * dist, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (stroke.brush === 'dots') {
    // Comic Ben-Day / Halftone Stipple Texture
    ctx.fillStyle = stroke.color;
    const step = Math.max(7, stroke.size * 1.15);
    const dotR = Math.max(1.8, stroke.size * 0.26);
    let accum = 0;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      if (segLen < 0.5) continue;
      const nx = -(b.y - a.y) / segLen;
      const ny = (b.x - a.x) / segLen;
      while (accum <= segLen) {
        const t = accum / segLen;
        const cx = a.x + (b.x - a.x) * t;
        const cy = a.y + (b.y - a.y) * t;
        for (const offset of [-stroke.size * 0.45, 0, stroke.size * 0.45]) {
          ctx.beginPath();
          ctx.arc(cx + nx * offset, cy + ny * offset, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
        accum += step;
      }
      accum -= segLen;
    }
  } else if (stroke.brush === 'crosshatch') {
    // Pen Crosshatch Texture along path
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(1.2, stroke.size * 0.16);
    const half = Math.max(5, stroke.size * 0.75);
    let accum = 0;
    const step = Math.max(5, stroke.size * 0.55);
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      if (segLen < 0.5) continue;
      while (accum <= segLen) {
        const t = accum / segLen;
        const cx = a.x + (b.x - a.x) * t;
        const cy = a.y + (b.y - a.y) * t;
        ctx.beginPath();
        ctx.moveTo(cx - half * 0.7, cy - half * 0.7);
        ctx.lineTo(cx + half * 0.7, cy + half * 0.7);
        ctx.moveTo(cx - half * 0.7, cy + half * 0.7);
        ctx.lineTo(cx + half * 0.7, cy - half * 0.7);
        ctx.stroke();
        accum += step;
      }
      accum -= segLen;
    }
  } else if (stroke.brush === 'shadow_soft') {
    ctx.globalAlpha = Math.max(0.08, ctx.globalAlpha * 0.34);
    ctx.strokeStyle = stroke.color === '#FFFFFF' ? '#334155' : stroke.color;
    ctx.lineWidth = Math.max(8, stroke.size * 2.1);
    ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
    ctx.shadowBlur = Math.max(6, stroke.size * 0.8);
    traceSmoothPolyline();
    ctx.stroke();
  } else if (stroke.brush === 'highlight_glow') {
    ctx.globalAlpha = Math.max(0.15, ctx.globalAlpha * 0.58);
    ctx.strokeStyle = stroke.color === '#0F172A' ? '#FFFFFF' : stroke.color;
    ctx.lineWidth = Math.max(4, stroke.size * 1.4);
    ctx.shadowColor = 'rgba(255, 255, 255, 0.72)';
    ctx.shadowBlur = Math.max(8, stroke.size * 1.1);
    traceSmoothPolyline();
    ctx.stroke();
  } else if (stroke.brush === 'calligraphy') {
    const nibW = Math.max(3, stroke.size * 1.45);
    const angle = Math.PI / 5;
    const dx = Math.cos(angle) * (nibW / 2);
    const dy = Math.sin(angle) * (nibW / 2);
    ctx.fillStyle = stroke.color;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(1.5, stroke.size * 0.35);
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      ctx.beginPath();
      ctx.moveTo(a.x - dx, a.y - dy);
      ctx.lineTo(a.x + dx, a.y + dy);
      ctx.lineTo(b.x + dx, b.y + dy);
      ctx.lineTo(b.x - dx, b.y - dy);
      ctx.closePath();
      ctx.fill();
    }
  } else if (stroke.brush === 'ink' && stroke.geometry === 'freehand' && pts.length > 4) {
    ctx.strokeStyle = stroke.color;
    const segCount = pts.length - 1;
    for (let i = 0; i < segCount; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const progress = i / Math.max(1, segCount);
      const endTaper = Math.min(1, Math.min(progress * 6, (1 - progress) * 6));
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const speedFactor = Math.max(0.62, Math.min(1.18, 1.15 - dist / 45));
      ctx.lineWidth = Math.max(1.2, stroke.size * (0.45 + 0.55 * endTaper) * speedFactor);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  } else {
    traceSmoothPolyline();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    if (stroke.brush === 'pencil') {
      ctx.globalAlpha = Math.max(0.08, ctx.globalAlpha * 0.72);
    }
    ctx.stroke();

    if (stroke.brush === 'pencil') {
      ctx.globalAlpha = Math.max(0.05, ctx.globalAlpha * 0.38);
      ctx.lineWidth = Math.max(1, stroke.size * 0.55);
      ctx.translate(1.2, 1.2);
      traceSmoothPolyline();
      ctx.stroke();
    }
  }

  if (isSelected) {
    const pad = Math.max(8, stroke.size * 0.8);
    ctx.globalAlpha = 1;
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0284C7';
    ctx.strokeRect(bounds.minX - pad, bounds.minY - pad, bounds.width + pad * 2, bounds.height + pad * 2);
    ctx.setLineDash([]);
    const handlePts = [
      { x: bounds.minX - pad, y: bounds.minY - pad },
      { x: bounds.maxX + pad, y: bounds.minY - pad },
      { x: bounds.maxX + pad, y: bounds.maxY + pad },
      { x: bounds.minX - pad, y: bounds.maxY + pad },
    ];
    for (const hp of handlePts) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function hitTestVectorStroke(
  stroke: CartoonVectorStroke,
  x: number,
  y: number,
  tolerance = 14
): boolean {
  const pts = stroke.points;
  if (pts.length === 0) return false;
  const b = computePointsBounds(pts);
  const pad = Math.max(tolerance, stroke.size);
  if (x < b.minX - pad || x > b.maxX + pad || y < b.minY - pad || y > b.maxY + pad) {
    return false;
  }

  if (
    (stroke.gradientFill || (stroke.fillColor && stroke.fillColor !== 'transparent')) &&
    stroke.closed &&
    pts.length >= 3
  ) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x;
      const yi = pts[i].y;
      const xj = pts[j].x;
      const yj = pts[j].y;
      const intersect =
        yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.00001) + xi;
      if (intersect) inside = !inside;
    }
    if (inside) return true;
  }

  const probe: StrokePoint = { x, y };
  for (let i = 0; i < pts.length - 1; i += 1) {
    if (pointSegmentDistance(probe, pts[i], pts[i + 1]) <= pad) {
      return true;
    }
  }
  return Math.hypot(x - pts[0].x, y - pts[0].y) <= pad;
}

export function transformStrokeTranslate(
  stroke: CartoonVectorStroke,
  dx: number,
  dy: number
): CartoonVectorStroke {
  return {
    ...stroke,
    points: stroke.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
    rawPoints: stroke.rawPoints?.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
  };
}

export function transformStrokeScale(
  stroke: CartoonVectorStroke,
  scaleX: number,
  scaleY: number
): CartoonVectorStroke {
  const b = computePointsBounds(stroke.points);
  const scalePts = (arr: StrokePoint[]) =>
    arr.map((p) => ({
      ...p,
      x: b.cx + (p.x - b.cx) * scaleX,
      y: b.cy + (p.y - b.cy) * scaleY,
    }));
  return {
    ...stroke,
    points: scalePts(stroke.points),
    rawPoints: stroke.rawPoints ? scalePts(stroke.rawPoints) : undefined,
  };
}

export function transformStrokeRotate(
  stroke: CartoonVectorStroke,
  angleDeg: number
): CartoonVectorStroke {
  const b = computePointsBounds(stroke.points);
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rotPts = (arr: StrokePoint[]) =>
    arr.map((p) => {
      const rx = p.x - b.cx;
      const ry = p.y - b.cy;
      return {
        ...p,
        x: b.cx + rx * cos - ry * sin,
        y: b.cy + rx * sin + ry * cos,
      };
    });
  return {
    ...stroke,
    points: rotPts(stroke.points),
    rawPoints: stroke.rawPoints ? rotPts(stroke.rawPoints) : undefined,
  };
}

export function transformStrokeFlipHorizontal(stroke: CartoonVectorStroke): CartoonVectorStroke {
  const b = computePointsBounds(stroke.points);
  const flipPts = (arr: StrokePoint[]) =>
    arr.map((p) => ({ ...p, x: b.cx - (p.x - b.cx) }));
  return {
    ...stroke,
    points: flipPts(stroke.points),
    rawPoints: stroke.rawPoints ? flipPts(stroke.rawPoints) : undefined,
  };
}

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

export function scanlineFloodFillWithBoundary(
  targetPaintCtx: CanvasRenderingContext2D,
  boundaryData: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillHex: string,
  tolerance = 42
): boolean {
  const sx = Math.round(startX);
  const sy = Math.round(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return false;

  const [fr, fg, fb, fa] = hexToRgba(fillHex);
  const startIdx = (sy * width + sx) * 4;
  const sr = boundaryData[startIdx];
  const sg = boundaryData[startIdx + 1];
  const sb = boundaryData[startIdx + 2];
  const sa = boundaryData[startIdx + 3];

  if (
    Math.abs(sr - fr) <= 6 &&
    Math.abs(sg - fg) <= 6 &&
    Math.abs(sb - fb) <= 6 &&
    Math.abs(sa - fa) <= 10
  ) {
    return false;
  }

  const paintImg = targetPaintCtx.getImageData(0, 0, width, height);
  const out = paintImg.data;
  const visited = new Uint8Array(width * height);

  const matchesStart = (pixelIndex: number) => {
    const i = pixelIndex * 4;
    return (
      Math.abs(boundaryData[i] - sr) <= tolerance &&
      Math.abs(boundaryData[i + 1] - sg) <= tolerance &&
      Math.abs(boundaryData[i + 2] - sb) <= tolerance &&
      Math.abs(boundaryData[i + 3] - sa) <= tolerance
    );
  };

  const stack: number[] = [sx, sy];
  let filledPixels = 0;

  while (stack.length > 0) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    let idx = y * width + x;
    if (visited[idx] || !matchesStart(idx)) continue;

    while (x > 0 && !visited[y * width + (x - 1)] && matchesStart(y * width + (x - 1))) {
      x -= 1;
    }

    let spanAbove = false;
    let spanBelow = false;

    while (x < width) {
      idx = y * width + x;
      if (visited[idx] || !matchesStart(idx)) break;

      visited[idx] = 1;
      const pi = idx * 4;
      out[pi] = fr;
      out[pi + 1] = fg;
      out[pi + 2] = fb;
      out[pi + 3] = fa;
      filledPixels += 1;

      if (y > 0) {
        const upIdx = (y - 1) * width + x;
        const upMatch = !visited[upIdx] && matchesStart(upIdx);
        if (!spanAbove && upMatch) {
          stack.push(x, y - 1);
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }

      if (y < height - 1) {
        const downIdx = (y + 1) * width + x;
        const downMatch = !visited[downIdx] && matchesStart(downIdx);
        if (!spanBelow && downMatch) {
          stack.push(x, y + 1);
          spanBelow = true;
        } else if (spanBelow && !downMatch) {
          spanBelow = false;
        }
      }
      x += 1;
    }
  }

  if (filledPixels === 0) return false;
  targetPaintCtx.putImageData(paintImg, 0, 0);
  return true;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function strokePointsToSvgPath(pts: StrokePoint[], closed?: boolean): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} l 0.1 0`;
  }
  const segs: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  for (let i = 1; i < pts.length; i += 1) {
    segs.push(`L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`);
  }
  if (closed) segs.push('Z');
  return segs.join(' ');
}

export interface SvgExportBubble {
  id: string;
  kind: 'speech' | 'thought' | 'shout' | 'banner' | 'free_text';
  text: string;
  xPct: number;
  yPct: number;
  widthPct: number;
  fontSize: number;
  textColor?: string;
  bgColor?: string;
}

export function exportCartoonToSvgString(params: {
  width: number;
  height: number;
  background: CartoonBackgroundConfig;
  strokes: CartoonVectorStroke[];
  rigSvgFragment?: string;
  bubbles: SvgExportBubble[];
  showCornerBadge?: boolean;
  cornerBadgeText?: string;
  showSignature?: boolean;
  signatureText?: string;
}): string {
  const { width, height, background, strokes, rigSvgFragment, bubbles } = params;
  const defs: string[] = [];
  const body: string[] = [];

  if (background.mode === 'solid') {
    body.push(`<rect width="${width}" height="${height}" fill="${escapeXml(background.color)}" />`);
  } else if (background.mode === 'gradient') {
    defs.push(
      `<linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${escapeXml(background.color)}"/><stop offset="100%" stop-color="${escapeXml(background.gradientTo || '#DBEAFE')}"/></linearGradient>`
    );
    body.push(`<rect width="${width}" height="${height}" fill="url(#bgGrad)" />`);
  } else if (background.mode === 'scenic') {
    body.push(`<rect width="${width}" height="${height}" fill="#E0F2FE" />`);
  }

  if (rigSvgFragment) {
    body.push(rigSvgFragment);
  }

  strokes.forEach((s, idx) => {
    const d = strokePointsToSvgPath(s.points, s.closed);
    if (!d) return;
    let fillAttr = 'none';
    if (s.gradientFill && s.closed) {
      const gid = `sg_${idx}`;
      if (s.gradientFill.type === 'radial') {
        defs.push(
          `<radialGradient id="${gid}"><stop offset="0%" stop-color="${escapeXml(s.gradientFill.from)}"/><stop offset="100%" stop-color="${escapeXml(s.gradientFill.to)}"/></radialGradient>`
        );
      } else {
        defs.push(
          `<linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${escapeXml(s.gradientFill.from)}"/><stop offset="100%" stop-color="${escapeXml(s.gradientFill.to)}"/></linearGradient>`
        );
      }
      fillAttr = `url(#${gid})`;
    } else if (s.fillColor && s.fillColor !== 'transparent' && s.closed) {
      fillAttr = escapeXml(s.fillColor);
    }
    body.push(
      `<path d="${d}" fill="${fillAttr}" stroke="${escapeXml(s.color)}" stroke-width="${s.size}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${s.opacity.toFixed(2)}" />`
    );
  });

  bubbles.forEach((b) => {
    const bx = (b.xPct / 100) * width;
    const by = (b.yPct / 100) * height;
    const bw = Math.max(140, (b.widthPct / 100) * width);
    const fontPx = Math.max(18, Math.round(b.fontSize * (width / 1100)));
    const bh = fontPx * 2.6;
    if (b.kind !== 'free_text') {
      const bg = b.bgColor || (b.kind === 'banner' ? '#0E2640' : b.kind === 'shout' ? '#FEF08A' : '#FFFFFF');
      body.push(
        `<rect x="${(bx - bw / 2).toFixed(1)}" y="${(by - bh / 2).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="18" fill="${escapeXml(bg)}" stroke="#0F172A" stroke-width="3" />`
      );
    }
    body.push(
      `<text x="${bx.toFixed(1)}" y="${by.toFixed(1)}" fill="${escapeXml(b.textColor || (b.kind === 'banner' ? '#FFFFFF' : '#0F172A'))}" font-family="sans-serif" font-weight="800" font-size="${fontPx}" text-anchor="middle" dominant-baseline="middle">${escapeXml(b.text)}</text>`
    );
  });

  if (params.showCornerBadge && params.cornerBadgeText?.trim()) {
    const label = escapeXml(params.cornerBadgeText.trim().toUpperCase());
    body.push(`<rect x="22" y="22" width="120" height="34" rx="8" fill="#0E2640"/>`);
    body.push(`<text x="82" y="40" fill="#FFFFFF" font-family="sans-serif" font-weight="800" font-size="16" text-anchor="middle" dominant-baseline="middle">${label}</text>`);
  }
  if (params.showSignature && params.signatureText?.trim()) {
    body.push(
      `<text x="${width - 22}" y="${height - 18}" fill="#334155" font-family="sans-serif" font-weight="700" font-size="18" text-anchor="end">© ${escapeXml(params.signatureText.trim())}</text>`
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">\n${defs.length ? `<defs>${defs.join('\n')}</defs>\n` : ''}${body.join('\n')}\n</svg>`;
}
