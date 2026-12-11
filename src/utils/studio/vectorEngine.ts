import { StudioVectorObject, VectorAnchorNode, VectorPatternKind } from './studioTypes';

export interface VecPoint {
  x: number;
  y: number;
}

/** Sample cubic Bézier nodes into dense polyline points for hit-testing, boolean ops, and snapping */
export function flattenVectorNodes(nodes: VectorAnchorNode[], closed: boolean, stepsPerSeg = 14): VecPoint[] {
  if (nodes.length === 0) return [];
  if (nodes.length === 1) return [{ x: nodes[0].x, y: nodes[0].y }];

  const out: VecPoint[] = [{ x: nodes[0].x, y: nodes[0].y }];
  const segCount = closed ? nodes.length : nodes.length - 1;

  for (let i = 0; i < segCount; i += 1) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    const hasCurve =
      a.outX !== undefined || a.outY !== undefined || b.inX !== undefined || b.inY !== undefined;

    if (!hasCurve) {
      out.push({ x: b.x, y: b.y });
      continue;
    }

    const c1x = a.outX ?? a.x;
    const c1y = a.outY ?? a.y;
    const c2x = b.inX ?? b.x;
    const c2y = b.inY ?? b.y;

    for (let s = 1; s <= stepsPerSeg; s += 1) {
      const t = s / stepsPerSeg;
      const mt = 1 - t;
      const x =
        mt * mt * mt * a.x +
        3 * mt * mt * t * c1x +
        3 * mt * t * t * c2x +
        t * t * t * b.x;
      const y =
        mt * mt * mt * a.y +
        3 * mt * mt * t * c1y +
        3 * mt * t * t * c2y +
        t * t * t * b.y;
      out.push({ x, y });
    }
  }
  return out;
}

export function getVectorObjectBounds(obj: StudioVectorObject): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
} {
  const pts = flattenVectorNodes(obj.nodes, obj.closed, 10);
  if (pts.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
  };
}

export function buildVectorShapeNodes(
  shape: 'rect' | 'rounded_rect' | 'circle' | 'ellipse' | 'triangle' | 'polygon' | 'star' | 'arrow_line' | 'spiral' | 'line' | 'curve',
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  options?: { sides?: number; cornerRadius?: number }
): { nodes: VectorAnchorNode[]; closed: boolean } {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  const w = Math.max(8, maxX - minX);
  const h = Math.max(8, maxY - minY);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  if (shape === 'line') {
    return {
      closed: false,
      nodes: [
        { x: x1, y: y1 },
        { x: x2, y: y2 },
      ],
    };
  }

  if (shape === 'curve') {
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5 - Math.max(24, Math.hypot(x2 - x1, y2 - y1) * 0.28);
    return {
      closed: false,
      nodes: [
        { x: x1, y: y1, outX: (x1 + mx) * 0.5, outY: my },
        { x: x2, y: y2, inX: (x2 + mx) * 0.5, inY: my },
      ],
    };
  }

  if (shape === 'rect') {
    return {
      closed: true,
      nodes: [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY },
      ],
    };
  }

  if (shape === 'rounded_rect') {
    const r = Math.min(w * 0.35, h * 0.35, options?.cornerRadius ?? Math.min(w, h) * 0.22);
    const k = 0.5522847498 * r;
    return {
      closed: true,
      nodes: [
        { x: minX + r, y: minY, inX: minX + r - k, inY: minY },
        { x: maxX - r, y: minY, outX: maxX - r + k, outY: minY },
        { x: maxX, y: minY + r, inX: maxX, inY: minY + r - k },
        { x: maxX, y: maxY - r, outX: maxX, outY: maxY - r + k },
        { x: maxX - r, y: maxY, inX: maxX - r + k, inY: maxY },
        { x: minX + r, y: maxY, outX: minX + r - k, outY: maxY },
        { x: minX, y: maxY - r, inX: minX, inY: maxY - r + k },
        { x: minX, y: minY + r, outX: minX, outY: minY + r - k },
      ],
    };
  }

  if (shape === 'circle' || shape === 'ellipse') {
    const rx = shape === 'circle' ? Math.max(w, h) * 0.5 : w * 0.5;
    const ry = shape === 'circle' ? Math.max(w, h) * 0.5 : h * 0.5;
    const kx = rx * 0.5522847498;
    const ky = ry * 0.5522847498;
    return {
      closed: true,
      nodes: [
        { x: cx, y: cy - ry, inX: cx - kx, inY: cy - ry, outX: cx + kx, outY: cy - ry, smooth: true },
        { x: cx + rx, y: cy, inX: cx + rx, inY: cy - ky, outX: cx + rx, outY: cy + ky, smooth: true },
        { x: cx, y: cy + ry, inX: cx + kx, inY: cy + ry, outX: cx - kx, outY: cy + ry, smooth: true },
        { x: cx - rx, y: cy, inX: cx - rx, inY: cy + ky, outX: cx - rx, outY: cy - ky, smooth: true },
      ],
    };
  }

  if (shape === 'triangle') {
    return {
      closed: true,
      nodes: [
        { x: cx, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY },
      ],
    };
  }

  if (shape === 'polygon') {
    const sides = Math.max(3, Math.min(12, options?.sides ?? 6));
    const rx = w * 0.5;
    const ry = h * 0.5;
    const nodes: VectorAnchorNode[] = [];
    for (let i = 0; i < sides; i += 1) {
      const a = -Math.PI * 0.5 + (Math.PI * 2 * i) / sides;
      nodes.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
    }
    return { closed: true, nodes };
  }

  if (shape === 'star') {
    const pts = Math.max(4, options?.sides ?? 5);
    const outerRx = w * 0.5;
    const outerRy = h * 0.5;
    const innerRx = outerRx * 0.42;
    const innerRy = outerRy * 0.42;
    const nodes: VectorAnchorNode[] = [];
    for (let i = 0; i < pts * 2; i += 1) {
      const a = -Math.PI * 0.5 + (Math.PI * i) / pts;
      const isOuter = i % 2 === 0;
      nodes.push({
        x: cx + Math.cos(a) * (isOuter ? outerRx : innerRx),
        y: cy + Math.sin(a) * (isOuter ? outerRy : innerRy),
      });
    }
    return { closed: true, nodes };
  }

  if (shape === 'arrow_line') {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = Math.max(20, Math.hypot(x2 - x1, y2 - y1));
    const headLen = Math.min(34, len * 0.34);
    const shaftHalf = Math.max(4, headLen * 0.24);
    const headHalf = headLen * 0.56;
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const neckX = x2 - ux * headLen;
    const neckY = y2 - uy * headLen;
    return {
      closed: true,
      nodes: [
        { x: x1 + nx * shaftHalf, y: y1 + ny * shaftHalf },
        { x: neckX + nx * shaftHalf, y: neckY + ny * shaftHalf },
        { x: neckX + nx * headHalf, y: neckY + ny * headHalf },
        { x: x2, y: y2 },
        { x: neckX - nx * headHalf, y: neckY - ny * headHalf },
        { x: neckX - nx * shaftHalf, y: neckY - ny * shaftHalf },
        { x: x1 - nx * shaftHalf, y: y1 - ny * shaftHalf },
      ],
    };
  }

  // spiral
  const maxR = Math.max(18, Math.min(w, h) * 0.5);
  const turns = 3;
  const steps = 36;
  const nodes: VectorAnchorNode[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = t * maxR;
    nodes.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return { closed: false, nodes };
}

function createVectorPattern(
  ctx: CanvasRenderingContext2D,
  kind: VectorPatternKind,
  fgColor: string,
  bgColor: string
): CanvasPattern | string {
  if (kind === 'none') return bgColor;
  const tile = document.createElement('canvas');
  tile.width = 16;
  tile.height = 16;
  const tctx = tile.getContext('2d');
  if (!tctx) return bgColor;

  tctx.fillStyle = bgColor && bgColor !== 'transparent' ? bgColor : '#FFFFFF';
  tctx.fillRect(0, 0, 16, 16);
  tctx.fillStyle = fgColor;
  tctx.strokeStyle = fgColor;

  if (kind === 'dots') {
    tctx.beginPath();
    tctx.arc(4, 4, 2.2, 0, Math.PI * 2);
    tctx.arc(12, 12, 2.2, 0, Math.PI * 2);
    tctx.fill();
  } else if (kind === 'stripes') {
    tctx.lineWidth = 3;
    tctx.beginPath();
    tctx.moveTo(0, 16);
    tctx.lineTo(16, 0);
    tctx.moveTo(-8, 8);
    tctx.lineTo(8, -8);
    tctx.moveTo(8, 24);
    tctx.lineTo(24, 8);
    tctx.stroke();
  } else if (kind === 'crosshatch') {
    tctx.lineWidth = 1.6;
    tctx.beginPath();
    tctx.moveTo(0, 0);
    tctx.lineTo(16, 16);
    tctx.moveTo(16, 0);
    tctx.lineTo(0, 16);
    tctx.stroke();
  } else if (kind === 'checker') {
    tctx.fillRect(0, 0, 8, 8);
    tctx.fillRect(8, 8, 8, 8);
  }
  return ctx.createPattern(tile, 'repeat') || bgColor;
}

function traceNodesPath(ctx: CanvasRenderingContext2D, nodes: VectorAnchorNode[], closed: boolean) {
  if (nodes.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  const segCount = closed ? nodes.length : nodes.length - 1;
  for (let i = 0; i < segCount; i += 1) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    const c1x = a.outX ?? a.x;
    const c1y = a.outY ?? a.y;
    const c2x = b.inX ?? b.x;
    const c2y = b.inY ?? b.y;
    if (c1x === a.x && c1y === a.y && c2x === b.x && c2y === b.y) {
      ctx.lineTo(b.x, b.y);
    } else {
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, b.x, b.y);
    }
  }
  if (closed) ctx.closePath();
}

export function renderVectorObject(
  ctx: CanvasRenderingContext2D,
  obj: StudioVectorObject,
  selected = false,
  nodeEditMode = false
): void {
  if (obj.nodes.length === 0) return;
  const b = getVectorObjectBounds(obj);

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, obj.opacity));

  // Optional 3D style extrusion layers rendered behind object
  if (obj.extrude3D?.enabled && obj.extrude3D.depthPx > 0) {
    const depth = Math.min(48, Math.round(obj.extrude3D.depthPx));
    const rad = ((obj.extrude3D.angleDeg || 45) * Math.PI) / 180;
    const stepX = Math.cos(rad);
    const stepY = Math.sin(rad);

    ctx.save();
    if (obj.extrude3D.shadowBlur > 0) {
      ctx.shadowColor = `rgba(15, 23, 42, ${Math.min(0.8, obj.extrude3D.shadowOpacity || 0.35)})`;
      ctx.shadowBlur = obj.extrude3D.shadowBlur;
      ctx.shadowOffsetX = stepX * (depth + 4);
      ctx.shadowOffsetY = stepY * (depth + 4);
    }
    for (let d = depth; d >= 1; d -= 1) {
      ctx.save();
      ctx.translate(stepX * d, stepY * d);
      ctx.translate(b.cx, b.cy);
      if (obj.rotationDeg) ctx.rotate((obj.rotationDeg * Math.PI) / 180);
      if (obj.skewXDeg || obj.skewYDeg) {
        ctx.transform(1, Math.tan(((obj.skewYDeg || 0) * Math.PI) / 180), Math.tan(((obj.skewXDeg || 0) * Math.PI) / 180), 1, 0, 0);
      }
      ctx.translate(-b.cx, -b.cy);
      traceNodesPath(ctx, obj.nodes, obj.closed);
      ctx.fillStyle = obj.extrude3D.sideColor || '#1E293B';
      if (obj.closed) ctx.fill();
      else {
        ctx.strokeStyle = obj.extrude3D.sideColor || '#1E293B';
        ctx.lineWidth = obj.strokeWidth;
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.translate(b.cx, b.cy);
  if (obj.rotationDeg) ctx.rotate((obj.rotationDeg * Math.PI) / 180);
  if (obj.skewXDeg || obj.skewYDeg) {
    ctx.transform(
      1,
      Math.tan(((obj.skewYDeg || 0) * Math.PI) / 180),
      Math.tan(((obj.skewXDeg || 0) * Math.PI) / 180),
      1,
      0,
      0
    );
  }
  ctx.translate(-b.cx, -b.cy);

  traceNodesPath(ctx, obj.nodes, obj.closed);

  // Fill
  if (obj.closed && obj.fillType !== 'none') {
    if (obj.fillType === 'solid') {
      ctx.fillStyle = obj.fillColor;
    } else if (obj.fillType === 'linear' && obj.fillGradient) {
      const rad = ((obj.fillGradient.angleDeg || 0) * Math.PI) / 180;
      const r = Math.max(b.width, b.height) * 0.5;
      const gx = Math.cos(rad) * r;
      const gy = Math.sin(rad) * r;
      const grad = ctx.createLinearGradient(b.cx - gx, b.cy - gy, b.cx + gx, b.cy + gy);
      grad.addColorStop(0, obj.fillGradient.from);
      if (obj.fillGradient.mid) grad.addColorStop(0.5, obj.fillGradient.mid);
      grad.addColorStop(1, obj.fillGradient.to);
      ctx.fillStyle = grad;
    } else if (obj.fillType === 'radial' && obj.fillGradient) {
      const grad = ctx.createRadialGradient(b.cx, b.cy, 2, b.cx, b.cy, Math.max(b.width, b.height) * 0.58);
      grad.addColorStop(0, obj.fillGradient.from);
      if (obj.fillGradient.mid) grad.addColorStop(0.5, obj.fillGradient.mid);
      grad.addColorStop(1, obj.fillGradient.to);
      ctx.fillStyle = grad;
    } else if (obj.fillType === 'pattern') {
      ctx.fillStyle = createVectorPattern(
        ctx,
        obj.patternKind || 'dots',
        obj.patternColor || '#0F172A',
        obj.fillColor || '#FFFFFF'
      );
    }
    ctx.fill();
  }

  // Stroke
  if (obj.strokeWidth > 0 && obj.strokeOpacity > 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, obj.opacity * obj.strokeOpacity));
    ctx.strokeStyle = obj.strokeColor;
    ctx.lineWidth = obj.strokeWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (obj.strokeDash && obj.strokeDash.length > 0) ctx.setLineDash(obj.strokeDash);
    ctx.stroke();
    ctx.restore();
  }

  // Selection or Bézier Node handles
  if (selected) {
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(b.minX - 5, b.minY - 5, b.width + 10, b.height + 10);
    ctx.setLineDash([]);

    if (nodeEditMode) {
      for (const node of obj.nodes) {
        if (node.inX !== undefined && node.inY !== undefined) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(node.inX, node.inY);
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#0284C7';
          ctx.beginPath();
          ctx.arc(node.inX, node.inY, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (node.outX !== undefined && node.outY !== undefined) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(node.outX, node.outY);
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#0284C7';
          ctx.beginPath();
          ctx.arc(node.outX, node.outY, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = node.smooth ? '#0284C7' : '#F59E0B';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.rect(node.x - 5, node.y - 5, 10, 10);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

export function hitTestVectorObject(obj: StudioVectorObject, x: number, y: number): boolean {
  const b = getVectorObjectBounds(obj);
  const pad = Math.max(10, obj.strokeWidth * 0.8);
  return x >= b.minX - pad && x <= b.maxX + pad && y >= b.minY - pad && y <= b.maxY + pad;
}

export function hitTestVectorNodeHandle(
  obj: StudioVectorObject,
  x: number,
  y: number,
  radius = 12
): { nodeIdx: number; handle: 'anchor' | 'in' | 'out' } | null {
  for (let i = 0; i < obj.nodes.length; i += 1) {
    const n = obj.nodes[i];
    if (n.inX !== undefined && n.inY !== undefined && Math.hypot(x - n.inX, y - n.inY) <= radius) {
      return { nodeIdx: i, handle: 'in' };
    }
    if (n.outX !== undefined && n.outY !== undefined && Math.hypot(x - n.outX, y - n.outY) <= radius) {
      return { nodeIdx: i, handle: 'out' };
    }
    if (Math.hypot(x - n.x, y - n.y) <= radius) {
      return { nodeIdx: i, handle: 'anchor' };
    }
  }
  return null;
}

/** 2D Boolean operations (Union, Subtract, Intersect) via high-res Marching Squares contour extraction */
export function booleanOperateVectorObjects(
  a: StudioVectorObject,
  b: StudioVectorObject,
  op: 'union' | 'subtract' | 'intersect'
): StudioVectorObject | null {
  const ba = getVectorObjectBounds(a);
  const bb = getVectorObjectBounds(b);
  const minX = Math.floor(Math.min(ba.minX, bb.minX)) - 8;
  const minY = Math.floor(Math.min(ba.minY, bb.minY)) - 8;
  const maxX = Math.ceil(Math.max(ba.maxX, bb.maxX)) + 8;
  const maxY = Math.ceil(Math.max(ba.maxY, bb.maxY)) + 8;
  const spanW = Math.max(8, maxX - minX);
  const spanH = Math.max(8, maxY - minY);

  // Sample onto an integer grid (128x128 max) so concave & curved shapes boolean cleanly
  const gridSize = 96;
  const stepX = spanW / gridSize;
  const stepY = spanH / gridSize;

  const polyA = flattenVectorNodes(a.nodes, true, 16);
  const polyB = flattenVectorNodes(b.nodes, true, 16);

  const inside = (pts: VecPoint[], px: number, py: number) => {
    let hit = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x;
      const yi = pts[i].y;
      const xj = pts[j].x;
      const yj = pts[j].y;
      const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
      if (intersect) hit = !hit;
    }
    return hit;
  };

  const grid: number[][] = [];
  for (let gy = 0; gy <= gridSize; gy += 1) {
    const row: number[] = [];
    const wy = minY + gy * stepY;
    for (let gx = 0; gx <= gridSize; gx += 1) {
      const wx = minX + gx * stepX;
      const inA = inside(polyA, wx, wy);
      const inB = inside(polyB, wx, wy);
      const val =
        op === 'union' ? (inA || inB ? 1 : 0) : op === 'subtract' ? (inA && !inB ? 1 : 0) : inA && inB ? 1 : 0;
      row.push(val);
    }
    grid.push(row);
  }

  // Extract boundary edges from Marching Squares & chain largest outer loop
  const segments: { p1: VecPoint; p2: VecPoint }[] = [];
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const tl = grid[y][x];
      const tr = grid[y][x + 1];
      const br = grid[y + 1][x + 1];
      const bl = grid[y + 1][x];
      const code = (tl << 3) | (tr << 2) | (br << 1) | bl;
      if (code === 0 || code === 15) continue;

      const top: VecPoint = { x: minX + (x + 0.5) * stepX, y: minY + y * stepY };
      const right: VecPoint = { x: minX + (x + 1) * stepX, y: minY + (y + 0.5) * stepY };
      const bottom: VecPoint = { x: minX + (x + 0.5) * stepX, y: minY + (y + 1) * stepY };
      const left: VecPoint = { x: minX + x * stepX, y: minY + (y + 0.5) * stepY };

      const addSeg = (p1: VecPoint, p2: VecPoint) => segments.push({ p1, p2 });
      switch (code) {
        case 1: case 14: addSeg(left, bottom); break;
        case 2: case 13: addSeg(bottom, right); break;
        case 3: case 12: addSeg(left, right); break;
        case 4: case 11: addSeg(top, right); break;
        case 6: case 9: addSeg(top, bottom); break;
        case 7: case 8: addSeg(left, top); break;
        case 5: addSeg(left, top); addSeg(bottom, right); break;
        case 10: addSeg(top, right); addSeg(left, bottom); break;
        default: break;
      }
    }
  }

  if (segments.length < 3) return null;

  // Chain segments greedily into closed contour
  const used = new Uint8Array(segments.length);
  let bestChain: VecPoint[] = [];

  for (let i = 0; i < segments.length; i += 1) {
    if (used[i]) continue;
    used[i] = 1;
    const chain: VecPoint[] = [segments[i].p1, segments[i].p2];
    let extended = true;
    while (extended) {
      extended = false;
      const tail = chain[chain.length - 1];
      let bestIdx = -1;
      let bestDist = stepX * 1.8;
      let reverse = false;
      for (let j = 0; j < segments.length; j += 1) {
        if (used[j]) continue;
        const d1 = Math.hypot(segments[j].p1.x - tail.x, segments[j].p1.y - tail.y);
        if (d1 < bestDist) {
          bestDist = d1;
          bestIdx = j;
          reverse = false;
        }
        const d2 = Math.hypot(segments[j].p2.x - tail.x, segments[j].p2.y - tail.y);
        if (d2 < bestDist) {
          bestDist = d2;
          bestIdx = j;
          reverse = true;
        }
      }
      if (bestIdx >= 0) {
        used[bestIdx] = 1;
        chain.push(reverse ? segments[bestIdx].p1 : segments[bestIdx].p2);
        extended = true;
      }
    }
    if (chain.length > bestChain.length) bestChain = chain;
  }

  if (bestChain.length < 3) return null;

  // Subsample cleanly with RDP-like tolerance so editable node count stays manageable (12..48 nodes)
  const simplified: VectorAnchorNode[] = [];
  const stride = Math.max(1, Math.floor(bestChain.length / 36));
  for (let i = 0; i < bestChain.length; i += stride) {
    simplified.push({ x: Number(bestChain[i].x.toFixed(1)), y: Number(bestChain[i].y.toFixed(1)) });
  }

  return {
    ...a,
    id: `vec_bool_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name: `${a.name} (${op})`,
    closed: true,
    nodes: simplified,
    rotationDeg: 0,
  };
}

export function alignVectorObjects(
  objects: StudioVectorObject[],
  targetIds: string[],
  align: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom',
  canvasW: number,
  canvasH: number
): StudioVectorObject[] {
  const selected = objects.filter((o) => targetIds.includes(o.id));
  if (selected.length === 0) return objects;

  const boundsList = selected.map((o) => ({ id: o.id, b: getVectorObjectBounds(o) }));
  const refBounds =
    selected.length === 1
      ? { minX: 0, minY: 0, maxX: canvasW, maxY: canvasH, cx: canvasW * 0.5, cy: canvasH * 0.5 }
      : {
          minX: Math.min(...boundsList.map((x) => x.b.minX)),
          minY: Math.min(...boundsList.map((x) => x.b.minY)),
          maxX: Math.max(...boundsList.map((x) => x.b.maxX)),
          maxY: Math.max(...boundsList.map((x) => x.b.maxY)),
          cx: (Math.min(...boundsList.map((x) => x.b.minX)) + Math.max(...boundsList.map((x) => x.b.maxX))) * 0.5,
          cy: (Math.min(...boundsList.map((x) => x.b.minY)) + Math.max(...boundsList.map((x) => x.b.maxY))) * 0.5,
        };

  return objects.map((o) => {
    const match = boundsList.find((x) => x.id === o.id);
    if (!match) return o;
    let dx = 0;
    let dy = 0;
    if (align === 'left') dx = refBounds.minX - match.b.minX;
    else if (align === 'center') dx = refBounds.cx - match.b.cx;
    else if (align === 'right') dx = refBounds.maxX - match.b.maxX;
    else if (align === 'top') dy = refBounds.minY - match.b.minY;
    else if (align === 'middle') dy = refBounds.cy - match.b.cy;
    else if (align === 'bottom') dy = refBounds.maxY - match.b.maxY;

    return {
      ...o,
      nodes: o.nodes.map((n) => ({
        ...n,
        x: n.x + dx,
        y: n.y + dy,
        inX: n.inX !== undefined ? n.inX + dx : undefined,
        inY: n.inY !== undefined ? n.inY + dy : undefined,
        outX: n.outX !== undefined ? n.outX + dx : undefined,
        outY: n.outY !== undefined ? n.outY + dy : undefined,
      })),
    };
  });
}

export function vectorObjectToSvg(obj: StudioVectorObject, idx: number): { defs: string; element: string } {
  const b = getVectorObjectBounds(obj);
  const defs: string[] = [];
  let fillAttr = 'none';

  if (obj.closed && obj.fillType !== 'none') {
    if (obj.fillType === 'solid') {
      fillAttr = obj.fillColor;
    } else if (obj.fillType === 'linear' && obj.fillGradient) {
      const id = `vg_${idx}_${obj.id.replace(/[^a-zA-Z0-9]/g, '')}`;
      defs.push(
        `<linearGradient id="${id}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${obj.fillGradient.from}"/><stop offset="100%" stop-color="${obj.fillGradient.to}"/></linearGradient>`
      );
      fillAttr = `url(#${id})`;
    } else if (obj.fillType === 'radial' && obj.fillGradient) {
      const id = `vr_${idx}_${obj.id.replace(/[^a-zA-Z0-9]/g, '')}`;
      defs.push(
        `<radialGradient id="${id}" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${obj.fillGradient.from}"/><stop offset="100%" stop-color="${obj.fillGradient.to}"/></radialGradient>`
      );
      fillAttr = `url(#${id})`;
    } else {
      fillAttr = obj.fillColor;
    }
  }

  let d = '';
  if (obj.nodes.length > 0) {
    d = `M ${obj.nodes[0].x.toFixed(1)} ${obj.nodes[0].y.toFixed(1)}`;
    const segCount = obj.closed ? obj.nodes.length : obj.nodes.length - 1;
    for (let i = 0; i < segCount; i += 1) {
      const a = obj.nodes[i];
      const n = obj.nodes[(i + 1) % obj.nodes.length];
      const c1x = a.outX ?? a.x;
      const c1y = a.outY ?? a.y;
      const c2x = n.inX ?? n.x;
      const c2y = n.inY ?? n.y;
      if (c1x === a.x && c1y === a.y && c2x === n.x && c2y === n.y) {
        d += ` L ${n.x.toFixed(1)} ${n.y.toFixed(1)}`;
      } else {
        d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${n.x.toFixed(1)} ${n.y.toFixed(1)}`;
      }
    }
    if (obj.closed) d += ' Z';
  }

  const transformAttr = obj.rotationDeg
    ? ` transform="rotate(${obj.rotationDeg.toFixed(1)} ${b.cx.toFixed(1)} ${b.cy.toFixed(1)})"`
    : '';
  const element = `<path d="${d}" fill="${fillAttr}" stroke="${obj.strokeColor}" stroke-width="${obj.strokeWidth}" stroke-opacity="${obj.strokeOpacity}" stroke-linecap="round" stroke-linejoin="round" opacity="${obj.opacity}"${transformAttr}/>`;
  return { defs: defs.join('\n'), element };
}

/** Parse basic SVG documents (path/rect/circle/ellipse/polygon/line) into editable StudioVectorObjects */
export function parseSvgToVectorObjects(
  svgText: string,
  targetLayerId: string,
  canvasW: number,
  canvasH: number
): StudioVectorObject[] {
  if (typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return [];

  let vbW = canvasW;
  let vbH = canvasH;
  const vb = svgEl.getAttribute('viewBox');
  if (vb) {
    const nums = vb.trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
      vbW = nums[2];
      vbH = nums[3];
    }
  } else {
    const aw = parseFloat(svgEl.getAttribute('width') || '');
    const ah = parseFloat(svgEl.getAttribute('height') || '');
    if (Number.isFinite(aw) && aw > 0) vbW = aw;
    if (Number.isFinite(ah) && ah > 0) vbH = ah;
  }

  const scale = Math.min((canvasW * 0.8) / Math.max(1, vbW), (canvasH * 0.8) / Math.max(1, vbH));
  const offX = (canvasW - vbW * scale) * 0.5;
  const offY = (canvasH - vbH * scale) * 0.5;
  const tx = (v: number) => offX + v * scale;
  const ty = (v: number) => offY + v * scale;

  const out: StudioVectorObject[] = [];
  const elems = Array.from(svgEl.querySelectorAll('path, rect, circle, ellipse, polygon, polyline, line'));

  elems.slice(0, 120).forEach((el, idx) => {
    const tag = el.tagName.toLowerCase();
    const fillAttr = el.getAttribute('fill');
    const strokeAttr = el.getAttribute('stroke') || '#0F172A';
    const swAttr = parseFloat(el.getAttribute('stroke-width') || '3');
    const fill = fillAttr && fillAttr !== 'none' ? fillAttr : '#38BDF8';
    const hasFill = fillAttr !== 'none';

    let nodes: VectorAnchorNode[] = [];
    let closed = false;

    if (tag === 'rect') {
      const x = parseFloat(el.getAttribute('x') || '0');
      const y = parseFloat(el.getAttribute('y') || '0');
      const w = parseFloat(el.getAttribute('width') || '40');
      const h = parseFloat(el.getAttribute('height') || '40');
      closed = true;
      nodes = [
        { x: tx(x), y: ty(y) },
        { x: tx(x + w), y: ty(y) },
        { x: tx(x + w), y: ty(y + h) },
        { x: tx(x), y: ty(y + h) },
      ];
    } else if (tag === 'circle' || tag === 'ellipse') {
      const cx = parseFloat(el.getAttribute('cx') || '50');
      const cy = parseFloat(el.getAttribute('cy') || '50');
      const rx = parseFloat(el.getAttribute(tag === 'circle' ? 'r' : 'rx') || '30');
      const ry = parseFloat(el.getAttribute(tag === 'circle' ? 'r' : 'ry') || String(rx));
      const built = buildVectorShapeNodes('ellipse', tx(cx - rx), ty(cy - ry), tx(cx + rx), ty(cy + ry));
      nodes = built.nodes;
      closed = true;
    } else if (tag === 'line') {
      const x1 = parseFloat(el.getAttribute('x1') || '0');
      const y1 = parseFloat(el.getAttribute('y1') || '0');
      const x2 = parseFloat(el.getAttribute('x2') || '100');
      const y2 = parseFloat(el.getAttribute('y2') || '100');
      nodes = [{ x: tx(x1), y: ty(y1) }, { x: tx(x2), y: ty(y2) }];
    } else if (tag === 'polygon' || tag === 'polyline') {
      const ptsStr = el.getAttribute('points') || '';
      const nums = ptsStr.trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      for (let i = 0; i + 1 < nums.length; i += 2) {
        nodes.push({ x: tx(nums[i]), y: ty(nums[i + 1]) });
      }
      closed = tag === 'polygon';
    } else if (tag === 'path') {
      const d = el.getAttribute('d') || '';
      const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
      let cmd = 'M';
      let cx = 0;
      let cy = 0;
      let i = 0;
      const num = () => parseFloat(tokens[i++] || '0') || 0;
      while (i < tokens.length) {
        if (/^[a-zA-Z]$/.test(tokens[i])) {
          cmd = tokens[i++];
          if (cmd === 'Z' || cmd === 'z') {
            closed = true;
            continue;
          }
        }
        if (cmd === 'M' || cmd === 'L' || cmd === 'm' || cmd === 'l') {
          const nx = num();
          const ny = num();
          cx = cmd === 'm' || cmd === 'l' ? cx + nx : nx;
          cy = cmd === 'm' || cmd === 'l' ? cy + ny : ny;
          nodes.push({ x: tx(cx), y: ty(cy) });
        } else if (cmd === 'H' || cmd === 'h') {
          const nx = num();
          cx = cmd === 'h' ? cx + nx : nx;
          nodes.push({ x: tx(cx), y: ty(cy) });
        } else if (cmd === 'V' || cmd === 'v') {
          const ny = num();
          cy = cmd === 'v' ? cy + ny : ny;
          nodes.push({ x: tx(cx), y: ty(cy) });
        } else if (cmd === 'C' || cmd === 'c') {
          const x1 = num();
          const y1 = num();
          const x2 = num();
          const y2 = num();
          const ex = num();
          const ey = num();
          const abs = cmd === 'C';
          const c1x = abs ? x1 : cx + x1;
          const c1y = abs ? y1 : cy + y1;
          const c2x = abs ? x2 : cx + x2;
          const c2y = abs ? y2 : cy + y2;
          cx = abs ? ex : cx + ex;
          cy = abs ? ey : cy + ey;
          if (nodes.length > 0) {
            nodes[nodes.length - 1].outX = tx(c1x);
            nodes[nodes.length - 1].outY = ty(c1y);
          }
          nodes.push({ x: tx(cx), y: ty(cy), inX: tx(c2x), inY: ty(c2y), smooth: true });
        } else if (cmd === 'Q' || cmd === 'q') {
          const qx = num();
          const qy = num();
          const ex = num();
          const ey = num();
          const abs = cmd === 'Q';
          const cqx = abs ? qx : cx + qx;
          const cqy = abs ? qy : cy + qy;
          cx = abs ? ex : cx + ex;
          cy = abs ? ey : cy + ey;
          if (nodes.length > 0) {
            nodes[nodes.length - 1].outX = tx(cqx);
            nodes[nodes.length - 1].outY = ty(cqy);
          }
          nodes.push({ x: tx(cx), y: ty(cy), inX: tx(cqx), inY: ty(cqy), smooth: true });
        } else {
          i += 1;
        }
      }
    }

    if (nodes.length >= 2) {
      out.push({
        id: `svg_${idx}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        layerId: targetLayerId,
        name: `SVG ${tag.toUpperCase()} #${idx + 1}`,
        closed,
        nodes,
        strokeColor: strokeAttr === 'none' ? 'transparent' : strokeAttr,
        strokeWidth: strokeAttr === 'none' ? 0 : Math.max(1, swAttr * scale),
        strokeOpacity: strokeAttr === 'none' ? 0 : 1,
        fillType: hasFill ? 'solid' : 'none',
        fillColor: fill,
        opacity: 1,
        rotationDeg: 0,
      });
    }
  });

  return out;
}
