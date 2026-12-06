export type HouseBuildStage =
  | 'foundation'
  | 'walls'
  | 'openings'
  | 'interior'
  | 'finished_roof';

export type RoofStyleKind = 'gable' | 'hip' | 'modern_flat';

export type OpeningKind = 'main_door' | 'inner_door' | 'window';

export type FurnitureKind =
  | 'sofa'
  | 'bed'
  | 'dining_table'
  | 'kitchen_counter'
  | 'toilet_bath'
  | 'tv_unit';

export interface HouseWall {
  id: string;
  x1M: number;
  z1M: number;
  x2M: number;
  z2M: number;
  thicknessM: number;
  heightM: number;
  isExterior?: boolean;
}

export interface HouseOpening {
  id: string;
  kind: OpeningKind;
  xM: number;
  zM: number;
  angleDeg: number;
  widthM: number;
}

export interface HouseRoomLabel {
  id: string;
  name: string;
  xM: number;
  zM: number;
}

export interface HouseFurnitureItem {
  id: string;
  kind: FurnitureKind;
  xM: number;
  zM: number;
  rotYDeg: number;
}

export interface HousePlanState {
  plotWidthM: number;
  plotDepthM: number;
  stage: HouseBuildStage;
  roofStyle: RoofStyleKind;
  roofColor: string;
  wallColor: string;
  floorColor: string;
  foundationColor: string;
  showRoofIn3D: boolean;
  cutawayRoof3D: boolean;
  walls: HouseWall[];
  openings: HouseOpening[];
  rooms: HouseRoomLabel[];
  furniture: HouseFurnitureItem[];
}

export type HouseTemplatePresetId =
  | 'blank_foundation'
  | 'two_bed_bungalow'
  | 'three_bed_family';

export function createHousePlanPreset(preset: HouseTemplatePresetId): HousePlanState {
  if (preset === 'blank_foundation') {
    return {
      plotWidthM: 12,
      plotDepthM: 10,
      stage: 'foundation',
      roofStyle: 'hip',
      roofColor: '#991B1B',
      wallColor: '#F8FAFC',
      floorColor: '#E2E8F0',
      foundationColor: '#64748B',
      showRoofIn3D: true,
      cutawayRoof3D: true,
      walls: [
        { id: 'w_ext_t', x1M: -5, z1M: -4, x2M: 5, z2M: -4, thicknessM: 0.22, heightM: 3.0, isExterior: true },
        { id: 'w_ext_r', x1M: 5, z1M: -4, x2M: 5, z2M: 4, thicknessM: 0.22, heightM: 3.0, isExterior: true },
        { id: 'w_ext_b', x1M: 5, z1M: 4, x2M: -5, z2M: 4, thicknessM: 0.22, heightM: 3.0, isExterior: true },
        { id: 'w_ext_l', x1M: -5, z1M: 4, x2M: -5, z2M: -4, thicknessM: 0.22, heightM: 3.0, isExterior: true },
      ],
      openings: [{ id: 'op_main', kind: 'main_door', xM: 0, zM: 4, angleDeg: 0, widthM: 1.2 }],
      rooms: [{ id: 'rm_1', name: 'Msingi (Chora Vyumba)', xM: 0, zM: 0 }],
      furniture: [],
    };
  }

  if (preset === 'two_bed_bungalow') {
    return {
      plotWidthM: 12,
      plotDepthM: 10,
      stage: 'finished_roof',
      roofStyle: 'gable',
      roofColor: '#1D4ED8',
      wallColor: '#FFFBEB',
      floorColor: '#E7D8C5',
      foundationColor: '#64748B',
      showRoofIn3D: true,
      cutawayRoof3D: true,
      walls: [
        // Exterior perimeter (-5..5 x -4..4)
        { id: 'w1', x1M: -5, z1M: -4, x2M: 5, z2M: -4, thicknessM: 0.22, heightM: 3.0, isExterior: true },
        { id: 'w2', x1M: 5, z1M: -4, x2M: 5, z2M: 4, thicknessM: 0.22, heightM: 3.0, isExterior: true },
        { id: 'w3', x1M: 5, z1M: 4, x2M: -5, z2M: 4, thicknessM: 0.22, heightM: 3.0, isExterior: true },
        { id: 'w4', x1M: -5, z1M: 4, x2M: -5, z2M: -4, thicknessM: 0.22, heightM: 3.0, isExterior: true },
        // Interior rooms
        { id: 'w5', x1M: 0, z1M: -4, x2M: 0, z2M: 4, thicknessM: 0.16, heightM: 3.0 },
        { id: 'w6', x1M: 0, z1M: 0, x2M: 5, z2M: 0, thicknessM: 0.16, heightM: 3.0 },
        { id: 'w7', x1M: -5, z1M: -0.6, x2M: 0, z2M: -0.6, thicknessM: 0.16, heightM: 3.0 },
      ],
      openings: [
        { id: 'o1', kind: 'main_door', xM: -2.5, zM: 4, angleDeg: 0, widthM: 1.2 },
        { id: 'o2', kind: 'inner_door', xM: 0, zM: 2, angleDeg: 90, widthM: 0.9 },
        { id: 'o3', kind: 'inner_door', xM: 0, zM: -2.2, angleDeg: 90, widthM: 0.9 },
        { id: 'o4', kind: 'inner_door', xM: -2.4, zM: -0.6, angleDeg: 0, widthM: 0.9 },
        { id: 'o5', kind: 'window', xM: -2.5, zM: -4, angleDeg: 0, widthM: 1.5 },
        { id: 'o6', kind: 'window', xM: 2.5, zM: 4, angleDeg: 0, widthM: 1.5 },
        { id: 'o7', kind: 'window', xM: 5, zM: -2, angleDeg: 90, widthM: 1.4 },
      ],
      rooms: [
        { id: 'r1', name: 'Sebule', xM: -2.5, zM: 1.8 },
        { id: 'r2', name: 'Jiko', xM: -2.5, zM: -2.3 },
        { id: 'r3', name: 'Chumba 1', xM: 2.5, zM: 2.0 },
        { id: 'r4', name: 'Chumba 2', xM: 2.5, zM: -2.0 },
      ],
      furniture: [
        { id: 'f1', kind: 'sofa', xM: -3.2, zM: 1.7, rotYDeg: 90 },
        { id: 'f2', kind: 'tv_unit', xM: -0.8, zM: 1.7, rotYDeg: -90 },
        { id: 'f3', kind: 'kitchen_counter', xM: -3.4, zM: -3.2, rotYDeg: 0 },
        { id: 'f4', kind: 'dining_table', xM: -1.8, zM: -2.0, rotYDeg: 0 },
        { id: 'f5', kind: 'bed', xM: 3.0, zM: 2.2, rotYDeg: 0 },
        { id: 'f6', kind: 'bed', xM: 3.0, zM: -2.2, rotYDeg: 180 },
      ],
    };
  }

  // three_bed_family
  return {
    plotWidthM: 14,
    plotDepthM: 11,
    stage: 'finished_roof',
    roofStyle: 'hip',
    roofColor: '#991B1B',
    wallColor: '#F8FAFC',
    floorColor: '#EADBC8',
    foundationColor: '#64748B',
    showRoofIn3D: true,
    cutawayRoof3D: true,
    walls: [
      { id: 'w1', x1M: -6, z1M: -4.5, x2M: 6, z2M: -4.5, thicknessM: 0.24, heightM: 3.1, isExterior: true },
      { id: 'w2', x1M: 6, z1M: -4.5, x2M: 6, z2M: 4.5, thicknessM: 0.24, heightM: 3.1, isExterior: true },
      { id: 'w3', x1M: 6, z1M: 4.5, x2M: -6, z2M: 4.5, thicknessM: 0.24, heightM: 3.1, isExterior: true },
      { id: 'w4', x1M: -6, z1M: 4.5, x2M: -6, z2M: -4.5, thicknessM: 0.24, heightM: 3.1, isExterior: true },
      // Split living & bedrooms
      { id: 'w5', x1M: -0.6, z1M: -4.5, x2M: -0.6, z2M: 4.5, thicknessM: 0.16, heightM: 3.1 },
      { id: 'w6', x1M: -6, z1M: -0.4, x2M: -0.6, z2M: -0.4, thicknessM: 0.16, heightM: 3.1 },
      { id: 'w7', x1M: -0.6, z1M: 0.2, x2M: 6, z2M: 0.2, thicknessM: 0.16, heightM: 3.1 },
      { id: 'w8', x1M: 2.6, z1M: -4.5, x2M: 2.6, z2M: 0.2, thicknessM: 0.16, heightM: 3.1 },
    ],
    openings: [
      { id: 'o1', kind: 'main_door', xM: -3.3, zM: 4.5, angleDeg: 0, widthM: 1.3 },
      { id: 'o2', kind: 'inner_door', xM: -0.6, zM: 2.4, angleDeg: 90, widthM: 0.95 },
      { id: 'o3', kind: 'inner_door', xM: -0.6, zM: -2.2, angleDeg: 90, widthM: 0.95 },
      { id: 'o4', kind: 'inner_door', xM: 2.6, zM: -2.2, angleDeg: 90, widthM: 0.85 },
      { id: 'o5', kind: 'inner_door', xM: -3.3, zM: -0.4, angleDeg: 0, widthM: 0.95 },
      { id: 'o6', kind: 'window', xM: -6, zM: 2.0, angleDeg: 90, widthM: 1.6 },
      { id: 'o7', kind: 'window', xM: 2.7, zM: 4.5, angleDeg: 0, widthM: 1.6 },
      { id: 'o8', kind: 'window', xM: 6, zM: -2.2, angleDeg: 90, widthM: 1.4 },
    ],
    rooms: [
      { id: 'r1', name: 'Sebule', xM: -3.3, zM: 2.1 },
      { id: 'r2', name: 'Jiko & Chakula', xM: -3.3, zM: -2.5 },
      { id: 'r3', name: 'Master Bedroom', xM: 2.7, zM: 2.4 },
      { id: 'r4', name: 'Chumba 2', xM: 1.0, zM: -2.2 },
      { id: 'r5', name: 'Bafu & Choo', xM: 4.3, zM: -2.2 },
    ],
    furniture: [
      { id: 'f1', kind: 'sofa', xM: -4.2, zM: 2.1, rotYDeg: 90 },
      { id: 'f2', kind: 'tv_unit', xM: -1.4, zM: 2.1, rotYDeg: -90 },
      { id: 'f3', kind: 'kitchen_counter', xM: -4.4, zM: -3.6, rotYDeg: 0 },
      { id: 'f4', kind: 'dining_table', xM: -2.5, zM: -2.3, rotYDeg: 0 },
      { id: 'f5', kind: 'bed', xM: 3.4, zM: 2.5, rotYDeg: 0 },
      { id: 'f6', kind: 'bed', xM: 1.0, zM: -2.4, rotYDeg: 180 },
      { id: 'f7', kind: 'toilet_bath', xM: 4.6, zM: -2.8, rotYDeg: 0 },
    ],
  };
}

/** Convert Canvas pixel coordinates <-> House Plan meters centered at plot origin */
export function canvasPtToHouseMeters(
  px: number,
  py: number,
  canvasW: number,
  canvasH: number,
  plan: HousePlanState
): { xM: number; zM: number } {
  const margin = Math.min(canvasW, canvasH) * 0.1;
  const usableW = canvasW - margin * 2;
  const usableH = canvasH - margin * 2;
  const scale = Math.min(usableW / plan.plotWidthM, usableH / plan.plotDepthM);
  const snap = 0.25; // Snap to crisp 0.25m architectural grid
  const rawX = (px - canvasW * 0.5) / scale;
  const rawZ = (py - canvasH * 0.5) / scale;
  return {
    xM: Math.round(rawX / snap) * snap,
    zM: Math.round(rawZ / snap) * snap,
  };
}

export function houseMetersToCanvasPt(
  xM: number,
  zM: number,
  canvasW: number,
  canvasH: number,
  plan: HousePlanState
): { x: number; y: number; pxPerMeter: number } {
  const margin = Math.min(canvasW, canvasH) * 0.1;
  const usableW = canvasW - margin * 2;
  const usableH = canvasH - margin * 2;
  const scale = Math.min(usableW / plan.plotWidthM, usableH / plan.plotDepthM);
  return {
    x: canvasW * 0.5 + xM * scale,
    y: canvasH * 0.5 + zM * scale,
    pxPerMeter: scale,
  };
}

/** Draw clean 2D Architectural Blueprint (Foundation -> Walls -> Openings -> Furniture -> Labels) onto 2D Canvas */
export function renderHousePlan2D(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: HousePlanState,
  forExport: boolean
) {
  ctx.save();
  const origin = houseMetersToCanvasPt(0, 0, w, h, plan);
  const pxM = origin.pxPerMeter;
  const plotPxW = plan.plotWidthM * pxM;
  const plotPxD = plan.plotDepthM * pxM;
  const left = origin.x - plotPxW / 2;
  const top = origin.y - plotPxD / 2;

  // 1. Blueprint Plot Grid & Foundation Base
  if (!forExport) {
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.14)';
    ctx.lineWidth = 1;
    const halfM = Math.ceil(plan.plotWidthM / 2) + 1;
    const halfD = Math.ceil(plan.plotDepthM / 2) + 1;
    for (let mx = -halfM; mx <= halfM; mx += 1) {
      const gx = origin.x + mx * pxM;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let mz = -halfD; mz <= halfD; mz += 1) {
      const gy = origin.y + mz * pxM;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }
  }

  // Concrete Foundation Slab Footprint
  ctx.fillStyle = plan.stage === 'foundation' ? '#CBD5E1' : plan.floorColor;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.5;
  ctx.setLineDash(plan.stage === 'foundation' ? [10, 6] : []);
  ctx.fillRect(left, top, plotPxW, plotPxD);
  ctx.strokeRect(left, top, plotPxW, plotPxD);
  ctx.setLineDash([]);

  // Dimensions Annotation
  ctx.fillStyle = '#0E2640';
  ctx.font = '800 16px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${plan.plotWidthM}m × ${plan.plotDepthM}m`, origin.x, top - 16);

  // 2. Walls (if stage >= walls)
  if (plan.stage !== 'foundation') {
    for (const wall of plan.walls) {
      const a = houseMetersToCanvasPt(wall.x1M, wall.z1M, w, h, plan);
      const b = houseMetersToCanvasPt(wall.x2M, wall.z2M, w, h, plan);
      ctx.save();
      ctx.strokeStyle = '#0F172A';
      ctx.lineCap = 'square';
      ctx.lineWidth = Math.max(8, wall.thicknessM * pxM);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = wall.isExterior ? '#334155' : '#64748B';
      ctx.lineWidth = Math.max(4, wall.thicknessM * pxM * 0.55);
      ctx.stroke();

      // Wall length label
      const lenM = Math.hypot(wall.x2M - wall.x1M, wall.z2M - wall.z1M);
      if (lenM >= 1.5) {
        ctx.fillStyle = '#0369A1';
        ctx.font = '700 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${lenM.toFixed(1)}m`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 8);
      }
      ctx.restore();
    }
  }

  // 3. Doors & Windows (if stage >= openings)
  if (
    plan.stage === 'openings' ||
    plan.stage === 'interior' ||
    plan.stage === 'finished_roof'
  ) {
    for (const op of plan.openings) {
      const p = houseMetersToCanvasPt(op.xM, op.zM, w, h, plan);
      const pw = op.widthM * pxM;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((op.angleDeg * Math.PI) / 180);
      if (op.kind === 'window') {
        ctx.fillStyle = '#BAE6FD';
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 2.5;
        ctx.fillRect(-pw / 2, -6, pw, 12);
        ctx.strokeRect(-pw / 2, -6, pw, 12);
      } else {
        // Door Leaf + Swing Arc
        ctx.fillStyle = op.kind === 'main_door' ? '#F59E0B' : '#D97706';
        ctx.fillRect(-pw / 2, -5, pw, 10);
        ctx.strokeStyle = '#9A3412';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(-pw / 2, 0, pw, 0, Math.PI * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 4. Interior Furniture & Rooms (if stage >= interior)
  if (plan.stage === 'interior' || plan.stage === 'finished_roof') {
    for (const item of plan.furniture) {
      const p = houseMetersToCanvasPt(item.xM, item.zM, w, h, plan);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((item.rotYDeg * Math.PI) / 180);
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 2;
      if (item.kind === 'bed') {
        ctx.fillStyle = '#DBEAFE';
        ctx.fillRect(-0.85 * pxM, -1.0 * pxM, 1.7 * pxM, 2.0 * pxM);
        ctx.strokeRect(-0.85 * pxM, -1.0 * pxM, 1.7 * pxM, 2.0 * pxM);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-0.7 * pxM, -0.88 * pxM, 0.6 * pxM, 0.4 * pxM);
        ctx.fillRect(0.1 * pxM, -0.88 * pxM, 0.6 * pxM, 0.4 * pxM);
      } else if (item.kind === 'sofa') {
        ctx.fillStyle = '#FDE68A';
        ctx.fillRect(-1.05 * pxM, -0.45 * pxM, 2.1 * pxM, 0.9 * pxM);
        ctx.strokeRect(-1.05 * pxM, -0.45 * pxM, 2.1 * pxM, 0.9 * pxM);
      } else if (item.kind === 'dining_table') {
        ctx.fillStyle = '#D97706';
        ctx.beginPath();
        ctx.arc(0, 0, 0.65 * pxM, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (item.kind === 'kitchen_counter') {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(-1.2 * pxM, -0.35 * pxM, 2.4 * pxM, 0.7 * pxM);
        ctx.strokeRect(-1.2 * pxM, -0.35 * pxM, 2.4 * pxM, 0.7 * pxM);
      } else if (item.kind === 'toilet_bath') {
        ctx.fillStyle = '#F0F9FF';
        ctx.fillRect(-0.75 * pxM, -0.4 * pxM, 1.5 * pxM, 0.8 * pxM);
        ctx.strokeRect(-0.75 * pxM, -0.4 * pxM, 1.5 * pxM, 0.8 * pxM);
      } else {
        ctx.fillStyle = '#334155';
        ctx.fillRect(-0.8 * pxM, -0.25 * pxM, 1.6 * pxM, 0.5 * pxM);
        ctx.strokeRect(-0.8 * pxM, -0.25 * pxM, 1.6 * pxM, 0.5 * pxM);
      }
      ctx.restore();
    }
  }

  // Room Labels
  for (const rm of plan.rooms) {
    const p = houseMetersToCanvasPt(rm.xM, rm.zM, w, h, plan);
    ctx.save();
    ctx.font = '800 15px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    const tw = ctx.measureText(rm.name).width + 14;
    ctx.fillRect(p.x - tw / 2, p.y - 12, tw, 24);
    ctx.fillStyle = '#0E2640';
    ctx.fillText(rm.name, p.x, p.y);
    ctx.restore();
  }

  ctx.restore();
}
