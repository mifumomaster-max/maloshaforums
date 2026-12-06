export interface StrokePoint {
  x: number;
  y: number;
  t?: number;
}

export type VectorBrushType = 'ink' | 'pencil' | 'marker' | 'airbrush' | 'calligraphy';
export type VectorGeometryKind = 'freehand' | 'line' | 'curve' | 'circle' | 'ellipse' | 'rect';

export interface CartoonVectorStroke {
  id: string;
  layerId: string;
  brush: VectorBrushType;
  geometry: VectorGeometryKind;
  points: StrokePoint[];
  color: string;
  fillColor?: string;
  size: number;
  opacity: number;
  closed?: boolean;
  /** Optional raw original points before geometric beautification so user can toggle/re-smooth anytime */
  rawPoints?: StrokePoint[];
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

  // 1. Pre-filter micro-jitter points closer than 2px
  const filtered: StrokePoint[] = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length - 1; i += 1) {
    const prev = filtered[filtered.length - 1];
    if (Math.hypot(rawPoints[i].x - prev.x, rawPoints[i].y - prev.y) >= 2.2) {
      filtered.push(rawPoints[i]);
    }
  }
  filtered.push(rawPoints[rawPoints.length - 1]);
  if (filtered.length <= 2) return filtered;

  // 2. Weighted moving-average window depending on smoothLevel (1..10)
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

  // 3. Simplify slight hand tremor while keeping artistic curves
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

/**
 * Pure computational geometry shape detector & stroke beautifier (no AI).
 * Inspects a hand-drawn stroke and refines it into:
 * - Straight line if chord deviation is minimal
 * - Clean circle / ellipse if nearly closed with consistent radial profile
 * - Clean rectangle if nearly closed 4-corner box
 * - Otherwise smoothly stabilized freehand cartoon ink curve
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
    // 1. Check Straight Line: chord length close to total path length and small max perpendicular deviation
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

    // 2. Check Closed Shape (Circle / Ellipse / Rectangle)
    const closeDist = Math.hypot(end.x - start.x, end.y - start.y);
    const maxSide = Math.max(bounds.width, bounds.height);
    const minSide = Math.min(bounds.width, bounds.height);
    const isNearlyClosed = closeDist <= Math.max(26, maxSide * 0.3);

    if (isNearlyClosed && minSide >= 18 && totalPathLen >= maxSide * 2.2) {
      const rx = bounds.width / 2;
      const ry = bounds.height / 2;

      // Normalized radial error against ellipse equation ((x-cx)/rx)^2 + ((y-cy)/ry)^2 = 1
      let radialErrSum = 0;
      let cornerHitCount = 0;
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
      cornerHitCount = cornerHits.filter(Boolean).length;
      const meanRadialErr = radialErrSum / rawPoints.length;

      // Check how closely points hug the bounding box perimeter (rectangle test)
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

/** Deterministic PRNG for textured pencil / airbrush rendering so redraws never flicker */
function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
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
    } else if (stroke.geometry === 'rect' || stroke.geometry === 'line') {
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

  if (stroke.fillColor && stroke.fillColor !== 'transparent' && (stroke.closed || pts.length >= 3)) {
    traceSmoothPolyline();
    ctx.fillStyle = stroke.fillColor;
    ctx.fill();
  }

  if (pts.length === 1) {
    ctx.fillStyle = stroke.color;
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, Math.max(1.5, stroke.size / 2), 0, Math.PI * 2);
    ctx.fill();
  } else if (stroke.brush === 'airbrush') {
    let seed = hashSeed(stroke.id);
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    ctx.fillStyle = stroke.color;
    const radius = Math.max(6, stroke.size * 2.2);
    const baseAlpha = ctx.globalAlpha;
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      const dots = Math.max(4, Math.round(stroke.size * 0.9));
      for (let d = 0; d < dots; d += 1) {
        const angle = rand() * Math.PI * 2;
        const dist = Math.sqrt(rand()) * radius;
        const dotR = 0.8 + rand() * 1.6;
        ctx.globalAlpha = baseAlpha * (0.12 + rand() * 0.25);
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(angle) * dist, p.y + Math.sin(angle) * dist, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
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
    // Variable-width cartoon brush pen: subtle taper on entry/exit + speed sensitivity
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
    const b = computePointsBounds(pts);
    const pad = Math.max(8, stroke.size * 0.8);
    ctx.globalAlpha = 1;
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0284C7';
    ctx.strokeRect(b.minX - pad, b.minY - pad, b.width + pad * 2, b.height + pad * 2);
    ctx.setLineDash([]);
    const handlePts = [
      { x: b.minX - pad, y: b.minY - pad },
      { x: b.maxX + pad, y: b.minY - pad },
      { x: b.maxX + pad, y: b.maxY + pad },
      { x: b.minX - pad, y: b.maxY + pad },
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

  // If stroke has a solid fill and is closed, allow clicking inside its interior
  if (stroke.fillColor && stroke.fillColor !== 'transparent' && stroke.closed && pts.length >= 3) {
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

/**
 * Scanline Flood Fill on targetPaintCtx using boundaryMaskData (composite lines + paint)
 * so hand-drawn ink outlines enclose regions cleanly.
 */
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
