import { AnatomyRig, renderAnatomyRigStandaloneCanvas } from './cartoonAnatomyEngine';
import { CartoonVectorStroke, computePointsBounds } from './cartoonStrokeEngine';
import { CartoonBubble, renderSpeechBubble } from './studio/cartoonOverlays';
import { renderStudioTextObject } from './studio/typographyEngine';
import { renderVectorObject } from './studio/vectorEngine';
import type {
  StudioImageObject,
  StudioSceneSnapshot,
  StudioTextObject,
  StudioVectorObject,
} from './studio/studioTypes';
import type { RenderRuntimeCaches } from './studio/studioExportEngine';
import { renderStudioSnapshotToCanvas } from './studio/studioExportEngine';

export type Primitive3DKind =
  | 'cube'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'tree'
  | 'car'
  | 'cloud'
  | 'star_3d';

export type Character3DAnim =
  | 'idle'
  | 'walk'
  | 'wave'
  | 'jump'
  | 'dance'
  | 'spin'
  | 'talk';

export interface Scene3DCharacterItem {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotYDeg: number;
  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  anim: Character3DAnim;
  talkBubble?: string;
}

export interface Scene3DShapeItem {
  id: string;
  kind: 'extrude_2d' | 'tube_2d' | 'tube_3d' | 'primitive' | 'textured_card_2d';
  label: string;
  primitive?: Primitive3DKind;
  points2D?: { x: number; y: number }[];
  points3D?: { x: number; y: number; z: number }[];
  closed?: boolean;
  /** High-DPI texture card fields so full 2D art, photos, texts & speech bubbles stay crisp & never mirrored */
  imageDataUrl?: string;
  cardWidth?: number;
  cardHeight?: number;
  doubleSidedReadable?: boolean;
  color: string;
  fillColor?: string;
  depth: number;
  bevel: boolean;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotYDeg: number;
  bounceAnim?: boolean;
}

export interface Video3DTextConfig {
  title: string;
  message: string;
  footerTag: string;
  showTextOverlay: boolean;
  textColor: string;
  bannerColor: string;
}

export type Camera3DAnimPreset = 'orbit_all_angles' | 'orbit_360' | 'orbit_slow' | 'zoom_in' | 'pan_sweep' | 'static';

function cropCanvasToOpaqueBounds(
  src: HTMLCanvasElement,
  pad = 6
): { dataUrl: string; minX: number; minY: number; wPx: number; hPx: number } | null {
  const ctx = src.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const sw = src.width;
  const sh = src.height;
  const img = ctx.getImageData(0, 0, sw, sh).data;
  let minX = sw;
  let minY = sh;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < sh; y += 1) {
    const row = y * sw;
    for (let x = 0; x < sw; x += 1) {
      if (img[(row + x) * 4 + 3] >= 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  const cx0 = Math.max(0, minX - pad);
  const cy0 = Math.max(0, minY - pad);
  const cw = Math.max(4, Math.min(sw - cx0, maxX - minX + 1 + pad * 2));
  const ch = Math.max(4, Math.min(sh - cy0, maxY - minY + 1 + pad * 2));
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const octx = out.getContext('2d');
  if (octx) {
    octx.drawImage(src, cx0, cy0, cw, ch, 0, 0, cw, ch);
  }
  return { dataUrl: out.toDataURL('image/png'), minX: cx0, minY: cy0, wPx: cw, hPx: ch };
}

/**
 * Pure computational geometry converter: maps 2D hand-drawn CartoonVectorStrokes
 * into centered 3D spatial items (Extruded meshes for closed shapes, 3D Tubes for strokes).
 */
export function convert2DStrokesTo3DItems(
  strokes: CartoonVectorStroke[],
  canvasW: number,
  canvasH: number,
  defaultDepth = 0.28
): Scene3DShapeItem[] {
  if (strokes.length === 0) return [];
  const scaleToMeters = 3.6 / Math.max(1, Math.max(canvasW, canvasH));
  const stageCenterY = Math.max(0.4, (canvasH * scaleToMeters) * 0.5 + 0.15);
  const cxAll = canvasW * 0.5;
  const cyAll = canvasH * 0.5;

  return strokes
    .filter((s) => s.points.length >= 2)
    .slice(-90)
    .map((s, idx) => {
      const b = computePointsBounds(s.points);
      const localPts = s.points.map((p) => ({
        x: (p.x - b.cx) * scaleToMeters,
        y: -(p.y - b.cy) * scaleToMeters,
      }));
      const posX = (b.cx - cxAll) * scaleToMeters;
      const posY = Math.max(0.18, stageCenterY - (b.cy - cyAll) * scaleToMeters);
      const posZ = 0.06 + (idx % 6) * 0.02;

      const isClosedShape =
        Boolean(s.closed) ||
        (s.points.length >= 4 &&
          Math.hypot(
            s.points[0].x - s.points[s.points.length - 1].x,
            s.points[0].y - s.points[s.points.length - 1].y
          ) < 28);

      return {
        id: `3d_conv_${s.id}`,
        kind: isClosedShape ? 'extrude_2d' : 'tube_2d',
        label: isClosedShape ? `Umbo 3D #${idx + 1}` : `Mstari 3D #${idx + 1}`,
        points2D: localPts,
        closed: isClosedShape,
        color: s.color || '#0F172A',
        fillColor:
          s.fillColor && s.fillColor !== 'transparent'
            ? s.fillColor
            : s.gradientFill?.from || s.color || '#38BDF8',
        depth: Math.max(0.08, defaultDepth),
        bevel: true,
        x: posX,
        y: posY,
        z: posZ,
        scale: 1,
        rotYDeg: 0,
      };
    });
}

function vectorObjectTo3DItem(v: StudioVectorObject, idx: number, canvasW: number, canvasH: number): Scene3DShapeItem | null {
  if (v.nodes.length < 2) return null;
  const scaleToMeters = 3.6 / Math.max(1, Math.max(canvasW, canvasH));
  const stageCenterY = Math.max(0.4, (canvasH * scaleToMeters) * 0.5 + 0.15);
  const cxAll = canvasW * 0.5;
  const cyAll = canvasH * 0.5;

  // Preserve dashed chains, tilted bills, patterns & outlines cleanly via textured card when detailed
  const needsRichCard =
    Boolean(v.strokeDash?.length) ||
    Boolean(v.rotationDeg) ||
    v.fillType === 'pattern' ||
    v.fillType === 'linear' ||
    v.fillType === 'radial';

  if (needsRichCard) {
    const tmp = document.createElement('canvas');
    tmp.width = canvasW;
    tmp.height = canvasH;
    const tctx = tmp.getContext('2d');
    if (tctx) {
      renderVectorObject(tctx, v, false, false);
      const cropped = cropCanvasToOpaqueBounds(tmp, 8);
      if (cropped) {
        const cx = cropped.minX + cropped.wPx * 0.5;
        const cy = cropped.minY + cropped.hPx * 0.5;
        return {
          id: `3d_vec_${v.id}`,
          kind: 'textured_card_2d',
          label: v.name || `Umbo #${idx + 1}`,
          imageDataUrl: cropped.dataUrl,
          cardWidth: cropped.wPx * scaleToMeters,
          cardHeight: cropped.hPx * scaleToMeters,
          doubleSidedReadable: true,
          color: v.strokeColor || '#0F172A',
          fillColor: v.fillColor || v.strokeColor,
          depth: 0.04,
          bevel: false,
          x: (cx - cxAll) * scaleToMeters,
          y: Math.max(0.16, stageCenterY - (cy - cyAll) * scaleToMeters),
          z: 0.12 + (idx % 6) * 0.025,
          scale: 1,
          rotYDeg: 0,
        };
      }
    }
  }

  const pts = v.nodes.map((n) => ({ x: n.x, y: n.y }));
  const b = computePointsBounds(pts);
  const localPts = pts.map((p) => ({
    x: (p.x - b.cx) * scaleToMeters,
    y: -(p.y - b.cy) * scaleToMeters,
  }));
  const isClosed = Boolean(v.closed && pts.length >= 3);
  return {
    id: `3d_vec_${v.id}`,
    kind: isClosed ? 'extrude_2d' : 'tube_2d',
    label: v.name || `Umbo Vector #${idx + 1}`,
    points2D: localPts,
    closed: isClosed,
    color: v.strokeColor || '#0F172A',
    fillColor: v.fillType === 'none' || v.fillColor === 'transparent' ? v.strokeColor : v.fillColor,
    depth: v.extrude3D?.enabled ? Math.min(0.8, Math.max(0.12, v.extrude3D.depthPx * 0.015)) : 0.16,
    bevel: true,
    x: (b.cx - cxAll) * scaleToMeters,
    y: Math.max(0.18, stageCenterY - (b.cy - cyAll) * scaleToMeters),
    z: 0.12 + (idx % 6) * 0.025,
    scale: 1,
    rotYDeg: 0,
  };
}

function renderBubbleCardExactCrop(
  b: CartoonBubble,
  artW: number,
  artH: number
): { dataUrl: string; cx: number; cy: number; wPx: number; hPx: number } | null {
  const c = document.createElement('canvas');
  c.width = artW;
  c.height = artH;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  renderSpeechBubble(ctx, b, artW, artH, false);
  const cropped = cropCanvasToOpaqueBounds(c, 8);
  if (!cropped) return null;
  return {
    dataUrl: cropped.dataUrl,
    cx: cropped.minX + cropped.wPx * 0.5,
    cy: cropped.minY + cropped.hPx * 0.5,
    wPx: cropped.wPx,
    hPx: cropped.hPx,
  };
}

function renderStudioTextCardExactCrop(
  t: StudioTextObject,
  artW: number,
  artH: number
): { dataUrl: string; cx: number; cy: number; wPx: number; hPx: number } | null {
  const c = document.createElement('canvas');
  c.width = artW;
  c.height = artH;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  renderStudioTextObject(ctx, t, false);
  const cropped = cropCanvasToOpaqueBounds(c, 8);
  if (!cropped) return null;
  return {
    dataUrl: cropped.dataUrl,
    cx: cropped.minX + cropped.wPx * 0.5,
    cy: cropped.minY + cropped.hPx * 0.5,
    wPx: cropped.wPx,
    hPx: cropped.hPx,
  };
}

export function convertAnatomyRigTo3DCharacter(
  rig: AnatomyRig,
  canvasW: number,
  canvasH: number,
  index: number,
  talkBubble?: string
): Scene3DCharacterItem {
  const scaleToMeters = 3.6 / Math.max(1, Math.max(canvasW, canvasH));
  const x = (rig.pelvis.x - canvasW * 0.5) * scaleToMeters;
  const y = Math.max(0, 1.1 - ((rig.pelvis.y - canvasH * 0.52) * scaleToMeters));
  const z = 0.24 + index * 0.22;
  const normScale = Math.max(0.65, Math.min(1.5, ((rig.torsoLen + rig.legUpperLen + rig.legLowerLen) / 420)));
  return {
    id: `3d_rig_${rig.id}_${index}`,
    name: rig.nameLabel || `Mhusika 3D #${index + 1}`,
    x,
    y: Math.min(0.45, Math.max(0, y * 0.2)),
    z,
    scale: normScale,
    rotYDeg: 0,
    skinColor: rig.skinColor,
    hairColor: rig.hairColor,
    shirtColor: rig.shirtColor,
    pantsColor: rig.pantsColor,
    anim: talkBubble ? 'talk' : 'wave',
    talkBubble: talkBubble || rig.nameLabel || undefined,
  };
}

/**
 * Full-Fidelity Ghost-Free 2D -> 3D Converter:
 * Separates background backdrop, raster painting, standalone photos, vectors, strokes,
 * hand-drawn character rigs, speech bubbles, and texts into independent movable & erasable 3D items.
 * Zero duplicate ghosts remain baked on the background when you move or delete any object in 3D!
 * All cards & words render double-sided left-to-right so text NEVER mirrors!
 */
export function buildFull2DSceneTo3D(
  snapshot: StudioSceneSnapshot,
  caches: RenderRuntimeCaches
): { shapes: Scene3DShapeItem[]; characters: Scene3DCharacterItem[] } {
  const { width: w, height: h } = snapshot.artboard;
  const frame = snapshot.frames[snapshot.activeFrameIndex] || snapshot.frames[0];
  const scaleToMeters = 3.6 / Math.max(1, Math.max(w, h));
  const cardW = w * scaleToMeters;
  const cardH = h * scaleToMeters;
  const stageCenterY = Math.max(0.4, cardH * 0.5 + 0.15);
  const to3DX = (cx: number) => (cx - w * 0.5) * scaleToMeters;
  const to3DY = (cy: number, minY = 0.16) => Math.max(minY, stageCenterY - (cy - h * 0.5) * scaleToMeters);

  const shapes: Scene3DShapeItem[] = [];
  const characters: Scene3DCharacterItem[] = [];

  // 1. Clean Background Backdrop Only (zero strokes, zero characters, zero bubbles -> zero ghost duplicates!)
  const hasVisibleBg = !snapshot.artboard.transparentBg && snapshot.artboard.background.mode !== 'transparent';
  if (hasVisibleBg) {
    const bgSnap: StudioSceneSnapshot = {
      ...snapshot,
      layers: [],
      vectorObjects: [],
      imageObjects: [],
      textObjects: [],
      diagramNodes: [],
      diagramConnectors: [],
      frames: [
        {
          id: 'bg_only',
          name: 'bg',
          strokes: [],
          bubbles: [],
          rig: null,
          extraRigs: [],
        },
      ],
      activeFrameIndex: 0,
    };
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = w;
    bgCanvas.height = h;
    const bgCtx = bgCanvas.getContext('2d');
    if (bgCtx) {
      renderStudioSnapshotToCanvas(bgCtx, bgSnap, caches, {
        forExport: true,
        frameIndex: 0,
      });
      shapes.push({
        id: `3d_bg_${Date.now()}`,
        kind: 'textured_card_2d',
        label: 'Mandhari ya Nyuma (Background)',
        imageDataUrl: bgCanvas.toDataURL('image/png'),
        cardWidth: cardW,
        cardHeight: cardH,
        doubleSidedReadable: true,
        color: '#FFFFFF',
        fillColor: '#FFFFFF',
        depth: 0.03,
        bevel: false,
        x: 0,
        y: stageCenterY,
        z: -0.55,
        scale: 1,
        rotYDeg: 0,
      });
    }
  }

  // 2. Raster Brush Paint Layers (transparent composite cropped tightly to drawn pixels)
  const rasterOnlySnap: StudioSceneSnapshot = {
    ...snapshot,
    artboard: { ...snapshot.artboard, transparentBg: true },
    speedLinesAura: false,
    panelLayout: 'single',
    vectorObjects: [],
    imageObjects: [],
    textObjects: [],
    diagramNodes: [],
    diagramConnectors: [],
    frames: [
      {
        id: 'raster_only',
        name: 'raster',
        strokes: [],
        bubbles: [],
        rig: null,
        extraRigs: [],
      },
    ],
    activeFrameIndex: 0,
  };
  const rasterCanvas = document.createElement('canvas');
  rasterCanvas.width = w;
  rasterCanvas.height = h;
  const rctx = rasterCanvas.getContext('2d');
  if (rctx) {
    renderStudioSnapshotToCanvas(rctx, rasterOnlySnap, caches, {
      forExport: true,
      transparentExport: true,
      frameIndex: 0,
    });
    const croppedPaint = cropCanvasToOpaqueBounds(rasterCanvas, 8);
    if (croppedPaint) {
      const pcx = croppedPaint.minX + croppedPaint.wPx * 0.5;
      const pcy = croppedPaint.minY + croppedPaint.hPx * 0.5;
      shapes.push({
        id: `3d_raster_${Date.now()}`,
        kind: 'textured_card_2d',
        label: 'Mchoro wa Brashi (2D)',
        imageDataUrl: croppedPaint.dataUrl,
        cardWidth: croppedPaint.wPx * scaleToMeters,
        cardHeight: croppedPaint.hPx * scaleToMeters,
        doubleSidedReadable: true,
        color: '#FFFFFF',
        fillColor: '#FFFFFF',
        depth: 0.04,
        bevel: false,
        x: to3DX(pcx),
        y: to3DY(pcy, 0.2),
        z: 0.02,
        scale: 1,
        rotYDeg: 0,
      });
    }
  }

  // 3. Standalone Photo/Sticker Objects as independent movable 3D cards
  snapshot.imageObjects.forEach((im: StudioImageObject, idx: number) => {
    const imgEl = caches.loadedImages[im.src];
    if (!imgEl || !imgEl.complete) return;
    const cw = Math.max(0.3, im.width * scaleToMeters);
    const ch = Math.max(0.3, im.height * scaleToMeters);
    shapes.push({
      id: `3d_img_${im.id}`,
      kind: 'textured_card_2d',
      label: im.name || `Picha #${idx + 1}`,
      imageDataUrl: im.src,
      cardWidth: cw,
      cardHeight: ch,
      doubleSidedReadable: true,
      color: '#FFFFFF',
      fillColor: '#FFFFFF',
      depth: 0.04,
      bevel: false,
      x: to3DX(im.x + im.width * 0.5),
      y: to3DY(im.y + im.height * 0.5, 0.2),
      z: 0.08 + idx * 0.035,
      scale: 1,
      rotYDeg: im.rotationDeg || 0,
    });
  });

  // 4. Vector Shapes -> 3D Extruded Geometry or Rich Cutouts
  snapshot.vectorObjects.forEach((v, idx) => {
    const item = vectorObjectTo3DItem(v, idx, w, h);
    if (item) shapes.push(item);
  });

  // 5. Hand-drawn Cartoon Strokes -> 3D Extruded / Tube Relief
  if (frame?.strokes?.length) {
    shapes.push(...convert2DStrokesTo3DItems(frame.strokes, w, h, 0.18));
  }

  // 6. Hand-Drawn Cartoon Character Rigs -> Faithful 3D Cutouts preserving outfits, hats & faces!
  const allRigs: AnatomyRig[] = [];
  if (frame?.rig?.visible) allRigs.push(frame.rig);
  if (frame?.extraRigs?.length) {
    frame.extraRigs.forEach((er) => {
      if (er.visible) allRigs.push(er);
    });
  }
  allRigs.forEach((rig, idx) => {
    const rendered = renderAnatomyRigStandaloneCanvas(rig);
    const cw = rendered.w * scaleToMeters;
    const ch = rendered.h * scaleToMeters;
    const rcx = rendered.minX + rendered.w * 0.5;
    const rcy = rendered.minY + rendered.h * 0.5;
    shapes.push({
      id: `3d_rig_card_${rig.id}_${idx}`,
      kind: 'textured_card_2d',
      label: rig.nameLabel || `Mhusika #${idx + 1}`,
      imageDataUrl: rendered.dataUrl,
      cardWidth: cw,
      cardHeight: ch,
      doubleSidedReadable: true,
      color: rig.shirtColor || '#FFFFFF',
      fillColor: rig.shirtColor || '#FFFFFF',
      depth: 0.04,
      bevel: false,
      x: to3DX(rcx),
      y: to3DY(rcy, ch * 0.5 + 0.04),
      z: 0.25 + idx * 0.06,
      scale: 1,
      rotYDeg: 0,
    });
  });

  // 7. Speech Bubbles as Double-Sided Crisp Non-Mirrored 3D Cards (pixel-exact font size & tail)
  (frame?.bubbles || []).forEach((b, idx) => {
    const rendered = renderBubbleCardExactCrop(b, w, h);
    if (!rendered) return;
    shapes.push({
      id: `3d_bbl_${b.id}`,
      kind: 'textured_card_2d',
      label: `Maneno: ${(b.text || '').slice(0, 18)}`,
      imageDataUrl: rendered.dataUrl,
      cardWidth: rendered.wPx * scaleToMeters,
      cardHeight: rendered.hPx * scaleToMeters,
      doubleSidedReadable: true,
      color: '#FFFFFF',
      fillColor: b.bgColor || '#FFFFFF',
      depth: 0.04,
      bevel: false,
      x: to3DX(rendered.cx),
      y: to3DY(rendered.cy, 0.25),
      z: 0.36 + idx * 0.045,
      scale: 1,
      rotYDeg: 0,
    });
  });

  // 8. Typography Layers as Double-Sided Crisp Non-Mirrored 3D Cards
  snapshot.textObjects.forEach((t, idx) => {
    const rendered = renderStudioTextCardExactCrop(t, w, h);
    if (!rendered) return;
    shapes.push({
      id: `3d_txt_${t.id}`,
      kind: 'textured_card_2d',
      label: `Maandishi: ${(t.text || '').slice(0, 18)}`,
      imageDataUrl: rendered.dataUrl,
      cardWidth: rendered.wPx * scaleToMeters,
      cardHeight: rendered.hPx * scaleToMeters,
      doubleSidedReadable: true,
      color: t.color,
      fillColor: t.color,
      depth: 0.04,
      bevel: false,
      x: to3DX(rendered.cx),
      y: to3DY(rendered.cy, 0.16),
      z: 0.44 + idx * 0.035,
      scale: 1,
      rotYDeg: 0,
    });
  });

  return { shapes, characters };
}
