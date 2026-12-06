import { CartoonVectorStroke, computePointsBounds } from './cartoonStrokeEngine';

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
  kind: 'extrude_2d' | 'tube_2d' | 'tube_3d' | 'primitive';
  label: string;
  primitive?: Primitive3DKind;
  points2D?: { x: number; y: number }[]; // Normalized centered meters
  points3D?: { x: number; y: number; z: number }[];
  closed?: boolean;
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

export type Camera3DAnimPreset = 'static' | 'orbit_slow' | 'orbit_360' | 'zoom_in' | 'pan_sweep';

/**
 * Pure computational geometry converter: maps 2D hand-drawn CartoonVectorStrokes
 * into centered 3D spatial items (Extruded meshes for closed shapes, 3D Tubes for strokes).
 * Zero AI.
 */
export function convert2DStrokesTo3DItems(
  strokes: CartoonVectorStroke[],
  canvasW: number,
  canvasH: number,
  defaultDepth = 0.28
): Scene3DShapeItem[] {
  if (strokes.length === 0) return [];
  const scaleToMeters = 3.2 / Math.max(1, Math.max(canvasW, canvasH));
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
      const posY = Math.max(0.25, 1.35 - (b.cy - cyAll) * scaleToMeters);
      const posZ = (idx % 5) * 0.03;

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
