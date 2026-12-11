import type {
  CanvasGuideLine,
  CanvasUnit,
  DiagramShapeKind,
  ExtendedGuideMode,
  StudioDiagramConnector,
  StudioDiagramNode,
} from './studioTypes';

export const DIAGRAM_PALETTE_ITEMS: {
  kind: DiagramShapeKind;
  labelSw: string;
  labelEn: string;
  category: 'flow' | 'org_uml' | 'network' | 'elec_sci';
}[] = [
  { kind: 'process_rect', labelSw: 'Hatua (Process)', labelEn: 'Process Box', category: 'flow' },
  { kind: 'decision_diamond', labelSw: 'Uamuzi (Decision)', labelEn: 'Decision ◇', category: 'flow' },
  { kind: 'terminator_pill', labelSw: 'Mwanzo/Mwisho', labelEn: 'Start / End', category: 'flow' },
  { kind: 'database_cyl', labelSw: 'Hifadhidata (DB)', labelEn: 'Database', category: 'flow' },
  { kind: 'document', labelSw: 'Nyaraka (Doc)', labelEn: 'Document', category: 'flow' },
  { kind: 'org_card', labelSw: 'Chati ya Uongozi', labelEn: 'Org Card', category: 'org_uml' },
  { kind: 'uml_class', labelSw: 'UML Class', labelEn: 'UML Class', category: 'org_uml' },
  { kind: 'mindmap_node', labelSw: 'Ramani ya Mawazo', labelEn: 'Mind Map', category: 'org_uml' },
  { kind: 'network_server', labelSw: 'Seva (Server)', labelEn: 'Server', category: 'network' },
  { kind: 'network_cloud', labelSw: 'Wingu (Cloud)', labelEn: 'Cloud', category: 'network' },
  { kind: 'network_router', labelSw: 'Ruta (Router)', labelEn: 'Router', category: 'network' },
  { kind: 'elec_resistor', labelSw: 'Resistor', labelEn: 'Resistor', category: 'elec_sci' },
  { kind: 'elec_capacitor', labelSw: 'Capacitor', labelEn: 'Capacitor', category: 'elec_sci' },
  { kind: 'elec_battery', labelSw: 'Betri (Power)', labelEn: 'Battery', category: 'elec_sci' },
  { kind: 'elec_ground', labelSw: 'Ardhi (Ground)', labelEn: 'Ground', category: 'elec_sci' },
  { kind: 'sci_beaker', labelSw: 'Sayansi (Beaker)', labelEn: 'Lab Beaker', category: 'elec_sci' },
];

export function formatCanvasMeasurement(px: number, dpi: number, unit: CanvasUnit): string {
  if (unit === 'px') return `${Math.round(px)} px`;
  const inches = px / Math.max(72, dpi || 150);
  const cm = inches * 2.54;
  if (unit === 'mm') return `${(cm * 10).toFixed(1)} mm`;
  if (unit === 'cm') return `${cm.toFixed(1)} cm`;
  return `${(cm / 100).toFixed(2)} m`;
}

export function renderDiagramNode(
  ctx: CanvasRenderingContext2D,
  node: StudioDiagramNode,
  selected = false
): void {
  const { x, y, width: w, height: h, kind, fillColor, strokeColor, textColor, strokeWidth } = node;
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  if (node.rotationDeg) ctx.rotate((node.rotationDeg * Math.PI) / 180);
  ctx.translate(-cx, -cy);

  ctx.fillStyle = fillColor || '#FFFFFF';
  ctx.strokeStyle = strokeColor || '#0E2640';
  ctx.lineWidth = Math.max(1.5, strokeWidth || 2.5);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'decision_diamond') {
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(x + w, cy);
    ctx.lineTo(cx, y + h);
    ctx.lineTo(x, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'terminator_pill' || kind === 'mindmap_node') {
    const r = kind === 'mindmap_node' ? 22 : Math.min(w, h) * 0.45;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'database_cyl') {
    const ry = Math.min(18, h * 0.18);
    ctx.beginPath();
    ctx.moveTo(x, y + ry);
    ctx.lineTo(x, y + h - ry);
    ctx.ellipse(cx, y + h - ry, w * 0.5, ry, 0, Math.PI, 0, true);
    ctx.lineTo(x + w, y + ry);
    ctx.ellipse(cx, y + ry, w * 0.5, ry, 0, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, y + ry, w * 0.5, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'document') {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - 14);
    ctx.quadraticCurveTo(x + w * 0.75, y + h, cx, y + h - 12);
    ctx.quadraticCurveTo(x + w * 0.25, y + h - 24, x, y + h - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'network_cloud') {
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.18, cy + h * 0.08, w * 0.3, h * 0.28, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + w * 0.18, cy + h * 0.08, w * 0.3, h * 0.28, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy - h * 0.12, w * 0.34, h * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'network_router') {
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.48, h * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.25, cy);
    ctx.lineTo(cx + w * 0.25, cy);
    ctx.moveTo(cx, cy - h * 0.22);
    ctx.lineTo(cx, cy + h * 0.22);
    ctx.stroke();
  } else if (kind === 'elec_resistor') {
    ctx.beginPath();
    ctx.moveTo(x, cy);
    ctx.lineTo(x + w * 0.2, cy);
    const zigW = (w * 0.6) / 6;
    for (let i = 0; i < 6; i += 1) {
      const zx = x + w * 0.2 + (i + 0.5) * zigW;
      const zy = cy + (i % 2 === 0 ? -h * 0.3 : h * 0.3);
      ctx.lineTo(zx, zy);
    }
    ctx.lineTo(x + w * 0.8, cy);
    ctx.lineTo(x + w, cy);
    ctx.stroke();
  } else if (kind === 'elec_capacitor') {
    ctx.beginPath();
    ctx.moveTo(x, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.moveTo(cx - 8, y + h * 0.15);
    ctx.lineTo(cx - 8, y + h * 0.85);
    ctx.moveTo(cx + 8, y + h * 0.15);
    ctx.lineTo(cx + 8, y + h * 0.85);
    ctx.moveTo(cx + 8, cy);
    ctx.lineTo(x + w, cy);
    ctx.stroke();
  } else if (kind === 'elec_battery') {
    ctx.beginPath();
    ctx.moveTo(x, cy);
    ctx.lineTo(cx - 10, cy);
    ctx.moveTo(cx - 10, y + h * 0.12);
    ctx.lineTo(cx - 10, y + h * 0.88);
    ctx.moveTo(cx + 10, y + h * 0.3);
    ctx.lineTo(cx + 10, y + h * 0.7);
    ctx.moveTo(cx + 10, cy);
    ctx.lineTo(x + w, cy);
    ctx.stroke();
  } else if (kind === 'elec_ground') {
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx, cy);
    ctx.moveTo(x + w * 0.15, cy);
    ctx.lineTo(x + w * 0.85, cy);
    ctx.moveTo(x + w * 0.28, cy + h * 0.18);
    ctx.lineTo(x + w * 0.72, cy + h * 0.18);
    ctx.moveTo(x + w * 0.4, cy + h * 0.36);
    ctx.lineTo(x + w * 0.6, cy + h * 0.36);
    ctx.stroke();
  } else if (kind === 'sci_beaker') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.22, y + 6);
    ctx.lineTo(x + w * 0.78, y + 6);
    ctx.lineTo(x + w * 0.88, y + h - 8);
    ctx.lineTo(x + w * 0.12, y + h - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.globalAlpha = 0.45;
    ctx.fillRect(x + w * 0.18, y + h * 0.55, w * 0.64, h * 0.32);
    ctx.globalAlpha = 1;
  } else if (kind === 'uml_class' || kind === 'org_card' || kind === 'network_server') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y + 32);
    ctx.lineTo(x + w, y + 32);
    ctx.stroke();
    if (kind === 'network_server') {
      ctx.fillStyle = strokeColor;
      ctx.fillRect(x + 12, y + 12, 8, 8);
      ctx.fillRect(x + 26, y + 12, 8, 8);
    }
  } else {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  // Labels
  ctx.fillStyle = textColor || '#0F172A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const isSchematic = kind.startsWith('elec_');
  ctx.font = `700 ${isSchematic ? 12 : 15}px "Plus Jakarta Sans", sans-serif`;
  const textY = isSchematic ? y + h + 12 : node.subtitle ? cy - 8 : cy;
  ctx.fillText(node.title || kind, cx, textY, w - 14);
  if (node.subtitle && !isSchematic) {
    ctx.font = `500 12px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(node.subtitle, cx, cy + 14, w - 14);
  }

  if (selected) {
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(x - 5, y - 5, w + 10, h + 10);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

export function resolveConnectorEndpoints(
  conn: StudioDiagramConnector,
  nodes: StudioDiagramNode[]
): { x1: number; y1: number; x2: number; y2: number } {
  const fromNode = conn.fromNodeId ? nodes.find((n) => n.id === conn.fromNodeId) : undefined;
  const toNode = conn.toNodeId ? nodes.find((n) => n.id === conn.toNodeId) : undefined;
  if (!fromNode && !toNode) return { x1: conn.x1, y1: conn.y1, x2: conn.x2, y2: conn.y2 };

  const x1c = fromNode ? fromNode.x + fromNode.width * 0.5 : conn.x1;
  const y1c = fromNode ? fromNode.y + fromNode.height * 0.5 : conn.y1;
  const x2c = toNode ? toNode.x + toNode.width * 0.5 : conn.x2;
  const y2c = toNode ? toNode.y + toNode.height * 0.5 : conn.y2;

  const snapEdge = (n: StudioDiagramNode, tx: number, ty: number) => {
    const cx = n.x + n.width * 0.5;
    const cy = n.y + n.height * 0.5;
    const dx = tx - cx;
    const dy = ty - cy;
    if (Math.abs(dx) * n.height > Math.abs(dy) * n.width) {
      return { x: dx >= 0 ? n.x + n.width : n.x, y: cy };
    }
    return { x: cx, y: dy >= 0 ? n.y + n.height : n.y };
  };

  const p1 = fromNode ? snapEdge(fromNode, x2c, y2c) : { x: conn.x1, y: conn.y1 };
  const p2 = toNode ? snapEdge(toNode, x1c, y1c) : { x: conn.x2, y: conn.y2 };
  return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
}

export function renderDiagramConnector(
  ctx: CanvasRenderingContext2D,
  conn: StudioDiagramConnector,
  nodes: StudioDiagramNode[],
  dpi: number,
  unit: CanvasUnit
): void {
  const { x1, y1, x2, y2 } = resolveConnectorEndpoints(conn, nodes);
  ctx.save();
  ctx.strokeStyle = conn.strokeColor || '#0F172A';
  ctx.fillStyle = conn.strokeColor || '#0F172A';
  ctx.lineWidth = Math.max(1.5, conn.strokeWidth || 2.5);
  if (conn.dashed) ctx.setLineDash([7, 5]);

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  let lastAng = Math.atan2(y2 - y1, x2 - x1);

  if (conn.routing === 'elbow') {
    const mx = (x1 + x2) * 0.5;
    ctx.lineTo(mx, y1);
    ctx.lineTo(mx, y2);
    ctx.lineTo(x2, y2);
    lastAng = x2 >= mx ? 0 : Math.PI;
  } else if (conn.routing === 'curved') {
    const dx = (x2 - x1) * 0.45;
    ctx.bezierCurveTo(x1 + dx, y1, x2 - dx, y2, x2, y2);
  } else {
    ctx.lineTo(x2, y2);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Arrow head / cap
  if (conn.endCap === 'arrow' || conn.endCap === 'double_arrow') {
    const sz = Math.max(9, conn.strokeWidth * 3.4);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - Math.cos(lastAng - 0.42) * sz, y2 - Math.sin(lastAng - 0.42) * sz);
    ctx.lineTo(x2 - Math.cos(lastAng + 0.42) * sz, y2 - Math.sin(lastAng + 0.42) * sz);
    ctx.closePath();
    ctx.fill();
  }

  // Dimension ticks + measured readout
  if (conn.isDimensionLine) {
    const lenPx = Math.hypot(x2 - x1, y2 - y1);
    const label = conn.label || formatCanvasMeasurement(lenPx, dpi, unit);
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const perp = lastAng + Math.PI * 0.5;
    for (const pt of [{ x: x1, y: y1 }, { x: x2, y: y2 }]) {
      ctx.beginPath();
      ctx.moveTo(pt.x - Math.cos(perp) * 8, pt.y - Math.sin(perp) * 8);
      ctx.lineTo(pt.x + Math.cos(perp) * 8, pt.y + Math.sin(perp) * 8);
      ctx.stroke();
    }
    ctx.font = '700 12px "JetBrains Mono", monospace';
    const tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = '#0E2640';
    ctx.beginPath();
    ctx.roundRect(mx - tw * 0.5, my - 11, tw, 22, 4);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mx, my);
  } else if (conn.label) {
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    const tw = ctx.measureText(conn.label).width + 12;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(mx - tw * 0.5, my - 10, tw, 20);
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(conn.label, mx, my);
  }

  ctx.restore();
}

/** Draw Perspective Grids (1-pt/2-pt), Isometric Grid, Golden Ratio, Guides & Symmetry Axis */
export function renderExtendedGuides(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  guideMode: ExtendedGuideMode,
  gridSizePx: number,
  guides: CanvasGuideLine[],
  symmetry: string
): void {
  ctx.save();

  if (guideMode === 'iso_grid') {
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.22)';
    ctx.lineWidth = 1;
    const step = Math.max(16, gridSizePx * 1.4);
    const tan30 = Math.tan(Math.PI / 6);
    for (let y = -w; y < h + w; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + w * tan30);
      ctx.moveTo(0, y);
      ctx.lineTo(w, y - w * tan30);
      ctx.stroke();
    }
    for (let x = 0; x < w; x += step * 0.866) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  } else if (guideMode === 'persp_1pt') {
    const vx = w * 0.5;
    const vy = h * 0.42;
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.28)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 16; i += 1) {
      const a = (Math.PI * 2 * i) / 16;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      ctx.lineTo(vx + Math.cos(a) * Math.max(w, h) * 1.5, vy + Math.sin(a) * Math.max(w, h) * 1.5);
      ctx.stroke();
    }
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.arc(vx, vy, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (guideMode === 'persp_2pt') {
    const hy = h * 0.48;
    const v1x = w * 0.08;
    const v2x = w * 0.92;
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, hy);
    ctx.lineTo(w, hy);
    ctx.stroke();
    for (let i = -5; i <= 5; i += 1) {
      const targetY = hy + i * (h * 0.14);
      ctx.beginPath();
      ctx.moveTo(v1x, hy);
      ctx.lineTo(w, targetY);
      ctx.moveTo(v2x, hy);
      ctx.lineTo(0, targetY);
      ctx.stroke();
    }
  } else if (guideMode === 'golden_ratio') {
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
    ctx.lineWidth = 1.4;
    const phi = 0.618;
    const x1 = w * (1 - phi);
    const x2 = w * phi;
    const y1 = h * (1 - phi);
    const y2 = h * phi;
    ctx.beginPath();
    ctx.moveTo(x1, 0); ctx.lineTo(x1, h);
    ctx.moveTo(x2, 0); ctx.lineTo(x2, h);
    ctx.moveTo(0, y1); ctx.lineTo(w, y1);
    ctx.moveTo(0, y2); ctx.lineTo(w, y2);
    ctx.stroke();
  } else if (guideMode === 'ruled') {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 1;
    const step = Math.max(12, gridSizePx);
    for (let x = step; x < w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  } else if (guideMode === 'thirds') {
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.3)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(w / 3, 0); ctx.lineTo(w / 3, h);
    ctx.moveTo((2 * w) / 3, 0); ctx.lineTo((2 * w) / 3, h);
    ctx.moveTo(0, h / 3); ctx.lineTo(w, h / 3);
    ctx.moveTo(0, (2 * h) / 3); ctx.lineTo(w, (2 * h) / 3);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (guideMode === 'face_head') {
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.36, w * 0.16, h * 0.2, 0, 0, Math.PI * 2);
    ctx.moveTo(w * 0.5, h * 0.12); ctx.lineTo(w * 0.5, h * 0.62);
    ctx.moveTo(w * 0.32, h * 0.36); ctx.lineTo(w * 0.68, h * 0.36);
    ctx.stroke();
  }

  // User dragged guides
  if (guides.length > 0) {
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 3]);
    for (const g of guides) {
      ctx.beginPath();
      if (g.axis === 'h') {
        ctx.moveTo(0, g.posPx);
        ctx.lineTo(w, g.posPx);
      } else {
        ctx.moveTo(g.posPx, 0);
        ctx.lineTo(g.posPx, h);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Symmetry Axes
  if (symmetry && symmetry !== 'none') {
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 4]);
    if (symmetry === 'horizontal' || symmetry === 'quad') {
      ctx.beginPath(); ctx.moveTo(w * 0.5, 0); ctx.lineTo(w * 0.5, h); ctx.stroke();
    }
    if (symmetry === 'vertical' || symmetry === 'quad') {
      ctx.beginPath(); ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5); ctx.stroke();
    }
    if (symmetry === 'radial_6' || symmetry === 'radial_8') {
      const cnt = symmetry === 'radial_6' ? 6 : 8;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const rad = Math.hypot(w, h);
      for (let i = 0; i < cnt; i += 1) {
        const a = (Math.PI * 2 * i) / cnt;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
  }

  ctx.restore();
}
