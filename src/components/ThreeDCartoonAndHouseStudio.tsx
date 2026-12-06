import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  Download,
  Film,
  Home,
  Loader2,
  Pause,
  PenTool,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Type,
  Wand2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  Camera3DAnimPreset,
  Character3DAnim,
  Primitive3DKind,
  Scene3DCharacterItem,
  Scene3DShapeItem,
  Video3DTextConfig,
} from '../utils/cartoon3DConverter';
import { CartoonVectorStroke } from '../utils/cartoonStrokeEngine';
import {
  HouseBuildStage,
  HousePlanState,
  RoofStyleKind,
  canvasPtToHouseMeters,
} from '../utils/housePlanEngine';
import { SafeRangeSlider, ScrollGuardBanner } from './StudioUiPrimitives';

interface ThreeDCartoonAndHouseStudioProps {
  activeMode: '3d_cartoon' | '3d_house';
  scrollGuardLocked: boolean;
  onToggleScrollGuard: () => void;
  shapes3D: Scene3DShapeItem[];
  characters3D: Scene3DCharacterItem[];
  housePlan: HousePlanState;
  handStrokesInHousePlan: CartoonVectorStroke[];
  canvasWidth: number;
  canvasHeight: number;
  videoText: Video3DTextConfig;
  onChangeVideoText: (next: Video3DTextConfig) => void;
  onAddPrimitive3D: (kind: Primitive3DKind) => void;
  onAddCharacter3D: () => void;
  onUpdateCharacter3D: (id: string, patch: Partial<Scene3DCharacterItem>) => void;
  onUpdateShape3D: (id: string, patch: Partial<Scene3DShapeItem>) => void;
  onAddTube3D: (pts3D: { x: number; y: number; z: number }[]) => void;
  onDeleteItem3D: (id: string) => void;
  onConvert2DTo3D: () => void;
  onUpdateHousePlan: (next: HousePlanState) => void;
  onToast: (msg: string) => void;
}

interface CharacterAnimRigRefs {
  root: THREE.Group;
  head: THREE.Group;
  lArm: THREE.Group;
  rArm: THREE.Group;
  lLeg: THREE.Group;
  rLeg: THREE.Group;
  baseY: number;
  baseRotY: number;
  anim: Character3DAnim;
}

function disposeObject3DTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        if ((m as THREE.MeshStandardMaterial).map) {
          (m as THREE.MeshStandardMaterial).map?.dispose();
        }
        m.dispose();
      });
    } else if (mat) {
      if ((mat as THREE.MeshStandardMaterial).map) {
        (mat as THREE.MeshStandardMaterial).map?.dispose();
      }
      mat.dispose();
    }
  });
}

function makeSpeechBubbleTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(14, 14, 484, 140, 32);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 26), 256, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPrimitiveGroup(kind: Primitive3DKind, colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.42,
    metalness: 0.08,
  });

  if (kind === 'cube') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), mainMat));
  } else if (kind === 'sphere') {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), mainMat));
  } else if (kind === 'cylinder') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 24), mainMat));
  } else if (kind === 'cone') {
    g.add(new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.95, 22), mainMat));
  } else if (kind === 'torus') {
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.16, 16, 32), mainMat));
  } else if (kind === 'tree') {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: colorHex || '#16A34A', roughness: 0.6 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.9, 12), trunkMat);
    trunk.position.y = 0.45;
    const crown1 = new THREE.Mesh(new THREE.SphereGeometry(0.48, 18, 14), leafMat);
    crown1.position.y = 1.05;
    const crown2 = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), leafMat);
    crown2.position.set(0.24, 0.9, 0.14);
    g.add(trunk, crown1, crown2);
  } else if (kind === 'car') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.78), mainMat);
    body.position.y = 0.34;
    const glassMat = new THREE.MeshStandardMaterial({ color: '#BAE6FD', roughness: 0.25 });
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.36, 0.68), glassMat);
    cabin.position.set(-0.06, 0.72, 0);
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.7 });
    const wheelGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.14, 16);
    wheelGeo.rotateX(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.46, 0.38],
      [0.46, 0.38],
      [-0.46, -0.38],
      [0.46, -0.38],
    ]) {
      const w = new THREE.Mesh(wheelGeo.clone(), wheelMat);
      w.position.set(wx, 0.19, wz);
      g.add(w);
    }
    g.add(body, cabin);
  } else if (kind === 'cloud') {
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.65 });
    for (const [cx, cy, r] of [
      [0, 0.15, 0.38],
      [-0.35, 0.05, 0.28],
      [0.35, 0.05, 0.28],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), cloudMat);
      puff.position.set(cx, cy, 0);
      g.add(puff);
    }
  } else {
    // star_3d
    const shape = new THREE.Shape();
    for (let i = 0; i <= 10; i += 1) {
      const ang = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      const rad = i % 2 === 0 ? 0.55 : 0.24;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    geo.center();
    g.add(new THREE.Mesh(geo, mainMat));
  }

  return g;
}

function build3DCharacter(
  item: Scene3DCharacterItem,
  castShadow: boolean
): CharacterAnimRigRefs {
  const root = new THREE.Group();
  root.position.set(item.x, item.y, item.z);
  root.scale.setScalar(item.scale);
  root.rotation.y = (item.rotYDeg * Math.PI) / 180;

  const skinMat = new THREE.MeshStandardMaterial({ color: item.skinColor, roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({ color: item.hairColor, roughness: 0.7 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: item.shirtColor, roughness: 0.45 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: item.pantsColor, roughness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.4 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 });

  const markShadow = <T extends THREE.Mesh>(m: T): T => {
    m.castShadow = castShadow;
    return m;
  };

  // Legs
  const buildLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.14, 0.72, 0);
    const leg = markShadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.46, 6, 12), pantsMat));
    leg.position.y = -0.32;
    const shoe = markShadow(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.26), darkMat));
    shoe.position.set(0, -0.66, 0.05);
    legPivot.add(leg, shoe);
    root.add(legPivot);
    return legPivot;
  };
  const lLeg = buildLeg(-1);
  const rLeg = buildLeg(1);

  // Torso
  const torso = markShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.58, 16), shirtMat));
  torso.position.y = 1.02;
  root.add(torso);

  // Arms
  const buildArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.27, 1.24, 0);
    const sleeve = markShadow(new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.34, 6, 10), shirtMat));
    sleeve.position.y = -0.22;
    const hand = markShadow(new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), skinMat));
    hand.position.y = -0.46;
    armPivot.add(sleeve, hand);
    root.add(armPivot);
    return armPivot;
  };
  const lArm = buildArm(-1);
  const rArm = buildArm(1);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.54, 0);
  const cranium = markShadow(new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), skinMat));
  cranium.scale.set(0.96, 1.05, 0.96);
  const hairCap = markShadow(
    new THREE.Mesh(new THREE.SphereGeometry(0.248, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat)
  );
  hairCap.position.y = 0.04;
  hairCap.rotation.x = -0.22;

  for (const s of [-1, 1]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), whiteMat);
    eyeW.position.set(s * 0.085, 0.03, 0.2);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), darkMat);
    pupil.position.set(s * 0.085, 0.03, 0.235);
    head.add(eyeW, pupil);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.03), darkMat);
  mouth.position.set(0, -0.09, 0.22);
  head.add(cranium, hairCap, mouth);
  root.add(head);

  if (item.talkBubble?.trim()) {
    const spriteMat = new THREE.SpriteMaterial({
      map: makeSpeechBubbleTexture(item.talkBubble.trim()),
      transparent: true,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.position.set(0, 2.15, 0);
    sprite.scale.set(1.35, 0.52, 1);
    root.add(sprite);
  }

  return {
    root,
    head,
    lArm,
    rArm,
    lLeg,
    rLeg,
    baseY: item.y,
    baseRotY: (item.rotYDeg * Math.PI) / 180,
    anim: item.anim,
  };
}

function buildHouse3DGroup(
  plan: HousePlanState,
  handStrokes: CartoonVectorStroke[],
  canvasW: number,
  canvasH: number,
  castShadow: boolean
): THREE.Group {
  const group = new THREE.Group();

  // 1. Foundation Concrete Plinth (always visible from Stage 1!)
  const foundMat = new THREE.MeshStandardMaterial({ color: plan.foundationColor, roughness: 0.9 });
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(plan.plotWidthM + 0.6, 0.22, plan.plotDepthM + 0.6),
    foundMat
  );
  slab.position.y = 0.11;
  slab.receiveShadow = true;
  group.add(slab);

  if (plan.stage === 'foundation') {
    const beamMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
    for (const wall of plan.walls) {
      const len = Math.hypot(wall.x2M - wall.x1M, wall.z2M - wall.z1M);
      if (len < 0.2) continue;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.28, wall.thicknessM + 0.12), beamMat);
      beam.position.set((wall.x1M + wall.x2M) / 2, 0.26, (wall.z1M + wall.z2M) / 2);
      beam.rotation.y = -Math.atan2(wall.z2M - wall.z1M, wall.x2M - wall.x1M);
      group.add(beam);
    }
    return group;
  }

  // Floor finish inside house
  const floorMat = new THREE.MeshStandardMaterial({ color: plan.floorColor, roughness: 0.68 });
  const innerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(plan.plotWidthM - 0.1, 0.04, plan.plotDepthM - 0.1),
    floorMat
  );
  innerFloor.position.y = 0.23;
  innerFloor.receiveShadow = true;
  group.add(innerFloor);

  // 2. Walls (architectural walls + hand-drawn lines from canvas extruded automatically!)
  const wallMat = new THREE.MeshStandardMaterial({ color: plan.wallColor, roughness: 0.65 });
  const addWallSegment3D = (x1: number, z1: number, x2: number, z2: number, thick: number, h: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.2) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len + thick * 0.5, h, thick), wallMat);
    mesh.position.set((x1 + x2) / 2, 0.22 + h / 2, (z1 + z2) / 2);
    mesh.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  for (const w of plan.walls) {
    addWallSegment3D(w.x1M, w.z1M, w.x2M, w.z2M, w.thicknessM, w.heightM);
  }

  // Convert any hand-drawn lines/boxes on the House Plan layer straight into 3D walls!
  for (const s of handStrokes) {
    if (s.points.length < 2) continue;
    for (let i = 0; i < s.points.length - 1; i += 1) {
      const a = canvasPtToHouseMeters(s.points[i].x, s.points[i].y, canvasW, canvasH, plan);
      const b = canvasPtToHouseMeters(s.points[i + 1].x, s.points[i + 1].y, canvasW, canvasH, plan);
      addWallSegment3D(a.xM, a.zM, b.xM, b.zM, 0.18, 2.95);
    }
  }

  if (plan.stage === 'walls') return group;

  // 3. Doors & Windows
  const doorMat = new THREE.MeshStandardMaterial({ color: '#9A3412', roughness: 0.45 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#7DD3FC',
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
  });

  for (const op of plan.openings) {
    const og = new THREE.Group();
    og.position.set(op.xM, 0.22, op.zM);
    og.rotation.y = -(op.angleDeg * Math.PI) / 180;
    if (op.kind === 'window') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(op.widthM, 1.2, 0.28), frameMat);
      frame.position.y = 1.65;
      const pane = new THREE.Mesh(new THREE.BoxGeometry(op.widthM - 0.12, 1.05, 0.3), glassMat);
      pane.position.y = 1.65;
      og.add(frame, pane);
    } else {
      const door = new THREE.Mesh(new THREE.BoxGeometry(op.widthM, 2.2, 0.28), doorMat);
      door.position.y = 1.1;
      og.add(door);
    }
    group.add(og);
  }

  if (plan.stage === 'openings') return group;

  // 4. Interior Furniture
  const sofaMat = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.65 });
  const bedMat = new THREE.MeshStandardMaterial({ color: '#3B82F6', roughness: 0.7 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.6 });
  const whiteCeramicMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.25 });

  for (const item of plan.furniture) {
    const fg = new THREE.Group();
    fg.position.set(item.xM, 0.24, item.zM);
    fg.rotation.y = (item.rotYDeg * Math.PI) / 180;

    if (item.kind === 'sofa') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.9), sofaMat);
      base.position.y = 0.21;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 0.22), sofaMat);
      back.position.set(0, 0.52, -0.34);
      fg.add(base, back);
    } else if (item.kind === 'bed') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.38, 2.0), woodMat);
      frame.position.y = 0.19;
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.16, 1.85), bedMat);
      sheet.position.y = 0.44;
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 0.35), whiteCeramicMat);
      pillow.position.set(0, 0.56, -0.7);
      fg.add(frame, sheet, pillow);
    } else if (item.kind === 'dining_table') {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 20), woodMat);
      top.position.y = 0.75;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.72, 12), woodMat);
      leg.position.y = 0.36;
      fg.add(top, leg);
    } else if (item.kind === 'kitchen_counter') {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.68), whiteCeramicMat);
      counter.position.y = 0.45;
      fg.add(counter);
    } else if (item.kind === 'toilet_bath') {
      const tub = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.8), whiteCeramicMat);
      tub.position.y = 0.25;
      fg.add(tub);
    } else {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.42), woodMat);
      stand.position.y = 0.22;
      const tv = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.68, 0.06),
        new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.2 })
      );
      tv.position.y = 0.82;
      fg.add(stand, tv);
    }
    group.add(fg);
  }

  if (plan.stage === 'interior' || !plan.showRoofIn3D) return group;

  // 5. Finished Roof (Gable / Hip / Modern Flat with optional Cutaway)
  const wallTopY = 3.22;
  const roofMat = new THREE.MeshStandardMaterial({
    color: plan.roofColor,
    roughness: 0.5,
    metalness: 0.22,
    transparent: plan.cutawayRoof3D,
    opacity: plan.cutawayRoof3D ? 0.34 : 1,
    side: THREE.DoubleSide,
  });

  if (plan.roofStyle === 'modern_flat') {
    const slabRoof = new THREE.Mesh(
      new THREE.BoxGeometry(plan.plotWidthM + 0.5, 0.26, plan.plotDepthM + 0.5),
      roofMat
    );
    slabRoof.position.y = wallTopY + 0.13;
    group.add(slabRoof);
  } else if (plan.roofStyle === 'hip') {
    const rad = Math.max(plan.plotWidthM, plan.plotDepthM) * 0.64;
    const pyramid = new THREE.Mesh(new THREE.ConeGeometry(rad, 2.3, 4), roofMat);
    pyramid.rotation.y = Math.PI / 4;
    pyramid.scale.set(
      (plan.plotWidthM + 0.8) / Math.max(1, rad * 1.42),
      1,
      (plan.plotDepthM + 0.8) / Math.max(1, rad * 1.42)
    );
    pyramid.position.y = wallTopY + 1.15;
    group.add(pyramid);
  } else {
    // Gable Roof
    const halfD = plan.plotDepthM * 0.5 + 0.35;
    const ridgeH = 2.1;
    const shape = new THREE.Shape();
    shape.moveTo(-halfD, 0);
    shape.lineTo(halfD, 0);
    shape.lineTo(0, ridgeH);
    shape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(shape, {
      depth: plan.plotWidthM + 0.5,
      bevelEnabled: false,
    });
    gableGeo.rotateY(Math.PI / 2);
    gableGeo.center();
    const roofMesh = new THREE.Mesh(gableGeo, roofMat);
    roofMesh.position.y = wallTopY + ridgeH * 0.5;
    group.add(roofMesh);
  }

  return group;
}

export const ThreeDCartoonAndHouseStudio: React.FC<ThreeDCartoonAndHouseStudioProps> = ({
  activeMode,
  scrollGuardLocked,
  onToggleScrollGuard,
  shapes3D,
  characters3D,
  housePlan,
  handStrokesInHousePlan,
  canvasWidth,
  canvasHeight,
  videoText,
  onChangeVideoText,
  onAddPrimitive3D,
  onAddCharacter3D,
  onUpdateCharacter3D,
  onUpdateShape3D,
  onAddTube3D,
  onDeleteItem3D,
  onConvert2DTo3D,
  onUpdateHousePlan,
  onToast,
}) => {
  const { tr } = useLanguage();
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [draw3DTubeMode, setDraw3DTubeMode] = useState<boolean>(false);
  const [draw3DColor, setDraw3DColor] = useState<string>('#0E2640');
  const [selectedId3D, setSelectedId3D] = useState<string | null>(null);
  const [cameraPreset, setCameraPreset] = useState<Camera3DAnimPreset>('orbit_slow');
  const [isPlayingAnim, setIsPlayingAnim] = useState<boolean>(false);
  const [videoDurationSec, setVideoDurationSec] = useState<number>(6);
  const [videoQuality, setVideoQuality] = useState<'compact' | 'standard'>('compact');
  const [recordingVideo, setRecordingVideo] = useState<boolean>(false);
  const [recordProgress, setRecordProgress] = useState<number>(0);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string>('');
  const [recordedVideoExt, setRecordedVideoExt] = useState<'mp4' | 'webm'>('webm');
  const [recordedVideoMb, setRecordedVideoMb] = useState<string>('');

  const liveTubePtsRef = useRef<THREE.Vector3[]>([]);
  const liveTubeDrawingRef = useRef<boolean>(false);

  const sceneRefs = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    contentGroup: THREE.Group;
    liveLineGroup: THREE.Group;
    charRigs: CharacterAnimRigRefs[];
    bounceMeshes: { mesh: THREE.Object3D; baseY: number }[];
    requestRender: () => void;
    isSoftwareGl: boolean;
  } | null>(null);

  const animClockRef = useRef<{ startMs: number; running: boolean }>({ startMs: 0, running: false });
  const cameraBaseRadiusRef = useRef<number>(6.2);

  // Initialize Three.js WebGL Stage cleanly
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(280, container.clientWidth || 540);
    const height = Math.max(300, container.clientHeight || 390);

    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    const dbg = probeGl ? probeGl.getExtension('WEBGL_debug_renderer_info') : null;
    const glName = probeGl && dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software Rasterizer/i.test(glName);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#DCE8F5');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.65;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(5.2, 4.2, 6.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.1, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.0;
    controls.maxDistance = 26;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    // Lighting
    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x94a3b8, 0.72));
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.6);
    keyLight.position.set(6, 10, 7);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -10;
      keyLight.shadow.camera.right = 10;
      keyLight.shadow.camera.top = 10;
      keyLight.shadow.camera.bottom = -10;
    }
    scene.add(keyLight);

    // Stage floor + architectural grid
    const floorMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.94 });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.05, 48), floorMat);
    floor.position.y = -0.025;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(20, 20, 0x94a3b8, 0xcbd5e1);
    grid.position.y = 0.005;
    scene.add(grid);

    const contentGroup = new THREE.Group();
    const liveLineGroup = new THREE.Group();
    scene.add(contentGroup, liveLineGroup);

    let raf = 0;
    let disposed = false;
    const renderOnce = () => {
      raf = 0;
      if (disposed) return;
      if (controls.enableDamping) controls.update();
      renderer.render(scene, camera);
    };
    const requestRender = () => {
      if (disposed || raf) return;
      raf = requestAnimationFrame(renderOnce);
    };

    controls.addEventListener('change', requestRender);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(260, Math.round(entry.contentRect.width));
        const h = Math.max(260, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      }
    });
    ro.observe(container);

    sceneRefs.current = {
      renderer,
      scene,
      camera,
      controls,
      contentGroup,
      liveLineGroup,
      charRigs: [],
      bounceMeshes: [],
      requestRender,
      isSoftwareGl,
    };

    requestRender();

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      disposeObject3DTree(contentGroup);
      disposeObject3DTree(liveLineGroup);
      floorMat.dispose();
      floor.geometry.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      container.innerHTML = '';
      sceneRefs.current = null;
    };
  }, []);

  // Update OrbitControls lock/unlock whenever Scroll Guard or 3D Brush changes
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    refs.controls.enabled = !scrollGuardLocked && !draw3DTubeMode;
  }, [scrollGuardLocked, draw3DTubeMode]);

  // Adjust default framing when switching between 3D Cartoon vs 3D House
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    if (activeMode === '3d_house') {
      refs.camera.position.set(10.5, 9.8, 12.2);
      refs.controls.target.set(0, 1.4, 0);
      cameraBaseRadiusRef.current = 15.8;
    } else {
      refs.camera.position.set(4.5, 3.2, 5.6);
      refs.controls.target.set(0, 1.15, 0);
      cameraBaseRadiusRef.current = 6.2;
    }
    refs.controls.update();
    refs.requestRender();
  }, [activeMode]);

  // Rebuild 3D Scene Geometry when shapes3D, characters3D, housePlan, or mode changes
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { contentGroup, isSoftwareGl, requestRender } = refs;
    disposeObject3DTree(contentGroup);
    contentGroup.clear();
    refs.charRigs = [];
    refs.bounceMeshes = [];

    if (activeMode === '3d_house') {
      const houseObj = buildHouse3DGroup(
        housePlan,
        handStrokesInHousePlan,
        canvasWidth,
        canvasHeight,
        !isSoftwareGl
      );
      contentGroup.add(houseObj);
      requestRender();
      return;
    }

    // Build 3D Shapes & Extruded 2D Drawings
    for (const s of shapes3D) {
      const holder = new THREE.Group();
      holder.position.set(s.x, s.y, s.z);
      holder.scale.setScalar(s.scale);
      holder.rotation.y = (s.rotYDeg * Math.PI) / 180;

      if (s.kind === 'primitive' && s.primitive) {
        holder.add(buildPrimitiveGroup(s.primitive, s.fillColor || s.color));
      } else if (s.kind === 'extrude_2d' && s.points2D && s.points2D.length >= 3) {
        const shape = new THREE.Shape();
        shape.moveTo(s.points2D[0].x, s.points2D[0].y);
        for (let i = 1; i < s.points2D.length; i += 1) {
          shape.lineTo(s.points2D[i].x, s.points2D[i].y);
        }
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: s.depth,
          bevelEnabled: s.bevel,
          bevelThickness: 0.028,
          bevelSize: 0.022,
          bevelSegments: 2,
        });
        geo.center();
        const mat = new THREE.MeshStandardMaterial({
          color: s.fillColor || s.color,
          roughness: 0.42,
          metalness: 0.08,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = !isSoftwareGl;
        holder.add(mesh);
      } else if ((s.kind === 'tube_2d' && s.points2D?.length) || (s.kind === 'tube_3d' && s.points3D?.length)) {
        const pts3 = s.points3D
          ? s.points3D.map((p) => new THREE.Vector3(p.x, p.y, p.z))
          : s.points2D!.map((p) => new THREE.Vector3(p.x, p.y, 0));
        if (pts3.length >= 2) {
          const curve = new THREE.CatmullRomCurve3(pts3);
          const geo = new THREE.TubeGeometry(curve, Math.max(16, pts3.length * 2), 0.045, 10, false);
          const mat = new THREE.MeshStandardMaterial({
            color: s.color,
            roughness: 0.45,
          });
          const tubeMesh = new THREE.Mesh(geo, mat);
          tubeMesh.castShadow = !isSoftwareGl;
          holder.add(tubeMesh);
        }
      }

      contentGroup.add(holder);
      if (s.bounceAnim) {
        refs.bounceMeshes.push({ mesh: holder, baseY: s.y });
      }
    }

    // Build 3D Characters
    for (const ch of characters3D) {
      const rigRef = build3DCharacter(ch, !isSoftwareGl);
      contentGroup.add(rigRef.root);
      refs.charRigs.push(rigRef);
    }

    requestRender();
  }, [activeMode, shapes3D, characters3D, housePlan, handStrokesInHousePlan, canvasWidth, canvasHeight]);

  // Step 3D animation at time `tSec`
  const apply3DAnimationAtTime = (tSec: number, durSec: number, camMode: Camera3DAnimPreset) => {
    const refs = sceneRefs.current;
    if (!refs) return;

    // 1. Animate 3D characters
    for (const cr of refs.charRigs) {
      const a = cr.anim;
      cr.lArm.rotation.set(0, 0, 0);
      cr.rArm.rotation.set(0, 0, 0);
      cr.lLeg.rotation.set(0, 0, 0);
      cr.rLeg.rotation.set(0, 0, 0);
      cr.head.rotation.set(0, 0, 0);
      cr.root.position.y = cr.baseY;
      cr.root.rotation.y = cr.baseRotY;

      if (a === 'walk') {
        cr.lArm.rotation.x = Math.sin(tSec * 6) * 0.55;
        cr.rArm.rotation.x = -Math.sin(tSec * 6) * 0.55;
        cr.lLeg.rotation.x = -Math.sin(tSec * 6) * 0.55;
        cr.rLeg.rotation.x = Math.sin(tSec * 6) * 0.55;
        cr.root.position.y = cr.baseY + Math.abs(Math.sin(tSec * 6)) * 0.08;
      } else if (a === 'wave') {
        cr.rArm.rotation.z = 2.4 + Math.sin(tSec * 7) * 0.35;
        cr.head.rotation.z = Math.sin(tSec * 3) * 0.08;
      } else if (a === 'jump') {
        cr.root.position.y = cr.baseY + Math.abs(Math.sin(tSec * 4.5)) * 0.65;
        cr.lArm.rotation.z = -1.9;
        cr.rArm.rotation.z = 1.9;
      } else if (a === 'dance') {
        cr.root.position.y = cr.baseY + Math.abs(Math.sin(tSec * 7)) * 0.14;
        cr.lArm.rotation.z = -0.8 + Math.sin(tSec * 7) * 0.6;
        cr.rArm.rotation.z = 0.8 + Math.cos(tSec * 7) * 0.6;
        cr.head.rotation.y = Math.sin(tSec * 3.5) * 0.35;
      } else if (a === 'spin') {
        cr.root.rotation.y = cr.baseRotY + tSec * 2.8;
      } else if (a === 'talk') {
        cr.head.rotation.x = Math.sin(tSec * 8) * 0.12;
        cr.rArm.rotation.x = -0.4 + Math.sin(tSec * 5) * 0.25;
      }
    }

    for (const bm of refs.bounceMeshes) {
      bm.mesh.position.y = bm.baseY + Math.sin(tSec * 3.2) * 0.16;
    }

    // 2. Camera motion
    const r = cameraBaseRadiusRef.current;
    const norm = (tSec % Math.max(1, durSec)) / Math.max(1, durSec);
    if (camMode === 'orbit_slow') {
      const ang = -0.5 + Math.sin(norm * Math.PI * 2) * 0.65;
      refs.camera.position.set(Math.sin(ang) * r, activeMode === '3d_house' ? 7.8 : 2.9, Math.cos(ang) * r);
      refs.camera.lookAt(refs.controls.target);
    } else if (camMode === 'orbit_360') {
      const ang = norm * Math.PI * 2;
      refs.camera.position.set(Math.sin(ang) * r, activeMode === '3d_house' ? 8.2 : 3.1, Math.cos(ang) * r);
      refs.camera.lookAt(refs.controls.target);
    } else if (camMode === 'zoom_in') {
      const dist = r * (1.2 - norm * 0.45);
      refs.camera.position.set(dist * 0.55, activeMode === '3d_house' ? dist * 0.6 : 2.3, dist);
      refs.camera.lookAt(refs.controls.target);
    } else if (camMode === 'pan_sweep') {
      refs.camera.position.set(-3.2 + norm * 6.4, activeMode === '3d_house' ? 6.8 : 2.6, r * 0.92);
      refs.camera.lookAt(refs.controls.target);
    }
  };

  // Live Play/Pause 3D Animation Loop
  useEffect(() => {
    if (!isPlayingAnim) {
      animClockRef.current.running = false;
      return;
    }
    animClockRef.current = { startMs: performance.now(), running: true };
    let rafId = 0;
    const tick = (now: number) => {
      if (!animClockRef.current.running || !sceneRefs.current) return;
      const elapsed = (now - animClockRef.current.startMs) / 1000;
      apply3DAnimationAtTime(elapsed, videoDurationSec, cameraPreset);
      sceneRefs.current.renderer.render(sceneRefs.current.scene, sceneRefs.current.camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      animClockRef.current.running = false;
      cancelAnimationFrame(rafId);
    };
  }, [isPlayingAnim, videoDurationSec, cameraPreset, activeMode]);

  // 3D Freehand Tube Drawing Handlers (when draw3DTubeMode is ON & ScrollGuard is OFF)
  const handle3DPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scrollGuardLocked || !draw3DTubeMode || !sceneRefs.current) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore on unsupported devices
    }
    const rect = sceneRefs.current.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, sceneRefs.current.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hit = new THREE.Vector3();
    if (ray.ray.intersectPlane(plane, hit)) {
      hit.y = Math.max(0.15, hit.y);
      liveTubeDrawingRef.current = true;
      liveTubePtsRef.current = [hit];
    }
  };

  const handle3DPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!liveTubeDrawingRef.current || !sceneRefs.current) return;
    const rect = sceneRefs.current.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, sceneRefs.current.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hit = new THREE.Vector3();
    if (ray.ray.intersectPlane(plane, hit)) {
      hit.y = Math.max(0.15, hit.y);
      const prev = liveTubePtsRef.current[liveTubePtsRef.current.length - 1];
      if (!prev || prev.distanceTo(hit) > 0.08) {
        liveTubePtsRef.current.push(hit);
        const { liveLineGroup, requestRender } = sceneRefs.current;
        disposeObject3DTree(liveLineGroup);
        liveLineGroup.clear();
        if (liveTubePtsRef.current.length >= 2) {
          const curve = new THREE.CatmullRomCurve3(liveTubePtsRef.current);
          const geo = new THREE.TubeGeometry(curve, liveTubePtsRef.current.length * 2, 0.045, 8, false);
          const mat = new THREE.MeshStandardMaterial({ color: draw3DColor, roughness: 0.45 });
          liveLineGroup.add(new THREE.Mesh(geo, mat));
          requestRender();
        }
      }
    }
  };

  const handle3DPointerUp = () => {
    if (!liveTubeDrawingRef.current || !sceneRefs.current) return;
    liveTubeDrawingRef.current = false;
    const { liveLineGroup, requestRender } = sceneRefs.current;
    disposeObject3DTree(liveLineGroup);
    liveLineGroup.clear();
    requestRender();

    if (liveTubePtsRef.current.length >= 2) {
      onAddTube3D(liveTubePtsRef.current.map((p) => ({ x: p.x, y: p.y, z: p.z })));
    }
    liveTubePtsRef.current = [];
  };

  useEffect(() => {
    return () => {
      if (recordedVideoUrl) URL.revokeObjectURL(recordedVideoUrl);
    };
  }, [recordedVideoUrl]);

  // Compact Low-MB 3D Video Recorder (MP4/WebM with Title + Ujumbe Banner burned cleanly on frame!)
  const handleRecordCompact3DVideo = async () => {
    const refs = sceneRefs.current;
    if (!refs || recordingVideo) return;
    if (typeof MediaRecorder === 'undefined') {
      onToast(tr('Kivinjari hiki hakiruhusu kurekodi video.', 'MediaRecorder unavailable in this browser.'));
      return;
    }

    setIsPlayingAnim(false);
    setRecordingVideo(true);
    setRecordProgress(2);

    const outW = videoQuality === 'compact' ? 640 : 960;
    const outH = videoQuality === 'compact' ? 480 : 540;
    const targetFps = videoQuality === 'compact' ? 20 : 24;
    const targetBitrate = videoQuality === 'compact' ? 680_000 : 1_350_000;

    const recCanvas = document.createElement('canvas');
    recCanvas.width = outW;
    recCanvas.height = outH;
    const rctx = recCanvas.getContext('2d')!;

    const candidates: { mime: string; ext: 'mp4' | 'webm' }[] = [
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' },
    ];
    const chosen =
      candidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) || {
        mime: 'video/webm',
        ext: 'webm' as const,
      };

    const stampOverlayFrame = () => {
      refs.renderer.render(refs.scene, refs.camera);
      rctx.clearRect(0, 0, outW, outH);
      rctx.drawImage(refs.renderer.domElement, 0, 0, outW, outH);

      if (videoText.showTextOverlay) {
        if (videoText.title.trim()) {
          rctx.fillStyle = videoText.bannerColor || '#0E2640';
          rctx.fillRect(0, 0, outW, 44);
          rctx.fillStyle = videoText.textColor || '#FFFFFF';
          rctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
          rctx.textAlign = 'center';
          rctx.textBaseline = 'middle';
          rctx.fillText(videoText.title.trim().slice(0, 56), outW / 2, 22);
        }
        if (videoText.message.trim()) {
          rctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          rctx.fillRect(16, outH - 58, outW - 32, 44);
          rctx.fillStyle = '#FFFFFF';
          rctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
          rctx.textAlign = 'center';
          rctx.textBaseline = 'middle';
          rctx.fillText(videoText.message.trim().slice(0, 82), outW / 2, outH - 36);
        }
        if (videoText.footerTag.trim()) {
          rctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
          rctx.font = '700 11px sans-serif';
          rctx.textAlign = 'right';
          rctx.fillText(videoText.footerTag.trim(), outW - 14, outH - 66);
        }
      }
    };

    try {
      stampOverlayFrame();
      const stream = recCanvas.captureStream(targetFps);
      const recorder = new MediaRecorder(stream, {
        mimeType: chosen.mime,
        videoBitsPerSecond: targetBitrate,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error('Imeshindwa kurekodi video ya 3D.'));
        recorder.onstop = () => resolve(new Blob(chunks, { type: chosen.mime }));
      });

      recorder.start(250);
      const totalMs = videoDurationSec * 1000;
      const t0 = performance.now();

      await new Promise<void>((resolveLoop) => {
        const step = () => {
          const elapsedMs = performance.now() - t0;
          const pct = Math.min(99, Math.max(2, Math.round((elapsedMs / totalMs) * 100)));
          setRecordProgress(pct);
          apply3DAnimationAtTime(elapsedMs / 1000, videoDurationSec, cameraPreset);
          stampOverlayFrame();
          if (elapsedMs < totalMs) {
            window.setTimeout(() => requestAnimationFrame(step), Math.round(1000 / targetFps));
          } else {
            resolveLoop();
          }
        };
        requestAnimationFrame(step);
      });

      recorder.stop();
      const blob = await donePromise;
      if (recordedVideoUrl) URL.revokeObjectURL(recordedVideoUrl);
      const url = URL.createObjectURL(blob);
      const mb = (blob.size / (1024 * 1024)).toFixed(2);
      setRecordedVideoUrl(url);
      setRecordedVideoExt(chosen.ext);
      setRecordedVideoMb(mb);
      setRecordProgress(100);
      onToast(
        tr(
          `Video ya 3D iko tayari (${mb} MB)! Icheze au pakua chini.`,
          `3D Video ready (${mb} MB)! Play or download below.`
        )
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Hitilafu kurekodi video.', 'Video error.'));
    } finally {
      setRecordingVideo(false);
    }
  };

  const selectedShape = useMemo(
    () => shapes3D.find((s) => s.id === selectedId3D) || null,
    [shapes3D, selectedId3D]
  );
  const selectedChar = useMemo(
    () => characters3D.find((c) => c.id === selectedId3D) || null,
    [characters3D, selectedId3D]
  );

  return (
    <div className="space-y-3">
      {/* Scroll Guard Lock Banner */}
      <ScrollGuardBanner locked={scrollGuardLocked} onToggle={onToggleScrollGuard} compact />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_350px]">
        {/* Left/Center 3D Viewport + Video Player */}
        <div className="space-y-2.5">
          {/* Quick 3D Stage Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeMode === '3d_cartoon' && (
                <>
                  <button
                    type="button"
                    onClick={onConvert2DTo3D}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 text-xs font-extrabold text-white hover:bg-[#163A5F]"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-amber-300" />
                    <span>{tr('Badili Mchoro wa 2D → 3D', 'Convert 2D → 3D')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (scrollGuardLocked) onToggleScrollGuard();
                      setDraw3DTubeMode((d) => !d);
                    }}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold ${
                      draw3DTubeMode
                        ? 'border-amber-500 bg-amber-50 text-amber-950'
                        : 'border-slate-300 bg-white text-slate-800'
                    }`}
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    <span>{draw3DTubeMode ? tr('Chora 3D: HAI', '3D Pen: ON') : tr('Chora Katika 3D', '3D Pen')}</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setIsPlayingAnim((p) => !p)}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-3 text-xs font-extrabold ${
                  isPlayingAnim ? 'bg-rose-600 text-white' : 'bg-emerald-700 text-white hover:bg-emerald-800'
                }`}
              >
                {isPlayingAnim ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlayingAnim ? tr('Simama 3D', 'Stop 3D') : tr('Cheza Video ya 3D', 'Play 3D Animation')}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={recordingVideo}
              onClick={() => void handleRecordCompact3DVideo()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#B80000] px-3 text-xs font-extrabold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {recordingVideo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
              <span>
                {recordingVideo
                  ? tr(`Inarekodi ${recordProgress}%`, `Recording ${recordProgress}%`)
                  : tr('Tengeneza Video (MB Chache)', 'Export Low-MB Video')}
              </span>
            </button>
          </div>

          {/* Interactive Three.js 3D Viewport (Zero backdrop-blur over WebGL!) */}
          <div className="relative">
            <div
              ref={mountRef}
              onPointerDown={handle3DPointerDown}
              onPointerMove={handle3DPointerMove}
              onPointerUp={handle3DPointerUp}
              onPointerCancel={handle3DPointerUp}
              className={`h-[390px] w-full overflow-hidden rounded-xl border border-slate-300 bg-slate-200 ${
                scrollGuardLocked ? 'touch-pan-y' : 'touch-none'
              }`}
            />

            {/* Optional live Title & Message Preview Bar */}
            {videoText.showTextOverlay && videoText.title.trim() && (
              <div
                className="pointer-events-none mt-2 rounded-lg px-3 py-1.5 text-center text-xs font-extrabold"
                style={{
                  backgroundColor: videoText.bannerColor || '#0E2640',
                  color: videoText.textColor || '#FFFFFF',
                }}
              >
                {videoText.title}
                {videoText.message.trim() ? ` — ${videoText.message}` : ''}
              </div>
            )}
          </div>

          {/* Recorded Video Playback & Low-MB Download Box */}
          {recordedVideoUrl && (
            <div className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50/75 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-950">
                  {tr(`Video ya 3D Tayari (${recordedVideoMb} MB · .${recordedVideoExt})`, `3D Video Ready (${recordedVideoMb} MB)`)}
                </span>
                <a
                  href={recordedVideoUrl}
                  download={`malosha-3d-${Date.now()}.${recordedVideoExt}`}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 text-xs font-extrabold text-white hover:bg-[#163A5F]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{tr(`Pakua Video (${recordedVideoMb} MB)`, `Download (${recordedVideoMb} MB)`)}</span>
                </a>
              </div>
              <video
                src={recordedVideoUrl}
                controls
                playsInline
                className="max-h-[260px] w-full rounded-lg border border-emerald-200 bg-black"
              />
            </div>
          )}
        </div>

        {/* Right Controls Rail */}
        <div className="space-y-2.5">
          {activeMode === '3d_house' ? (
            /* 3D House Plan Controls */
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-1.5">
                <Home className="h-4 w-4 text-[#0E2640]" />
                <h3 className="text-xs font-extrabold text-slate-900">
                  {tr('Hatua za Ujenzi wa Nyumba (3D)', '3D Construction Stage')}
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {(
                  [
                    { id: 'foundation', label: tr('1. Msingi Tu (Foundation)', '1. Foundation') },
                    { id: 'walls', label: tr('2. Msingi + Kuta (Walls)', '2. Walls') },
                    { id: 'openings', label: tr('3. Milango & Madirisha', '3. Doors & Windows') },
                    { id: 'interior', label: tr('4. Mpangilio wa Ndani & Samani', '4. Interior Layout') },
                    { id: 'finished_roof', label: tr('5. Nyumba Kamili + Paa', '5. Finished House & Roof') },
                  ] as { id: HouseBuildStage; label: string }[]
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onUpdateHousePlan({ ...housePlan, stage: st.id })}
                    className={`min-h-[36px] rounded-lg px-3 text-left text-xs font-bold ${
                      housePlan.stage === st.id
                        ? 'bg-[#0E2640] text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-2">
                <p className="text-[11px] font-extrabold text-slate-800">
                  {tr('Aina ya Paa & Rangi', 'Roof Style & Colors')}
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'hip', label: tr('Pembe 4', 'Hip') },
                      { id: 'gable', label: tr('Mgongo', 'Gable') },
                      { id: 'modern_flat', label: tr('Kisasa', 'Flat') },
                    ] as { id: RoofStyleKind; label: string }[]
                  ).map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => onUpdateHousePlan({ ...housePlan, roofStyle: rf.id })}
                      className={`min-h-[32px] rounded text-[11px] font-bold ${
                        housePlan.roofStyle === rf.id
                          ? 'bg-sky-700 text-white'
                          : 'border border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {rf.label}
                    </button>
                  ))}
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={housePlan.cutawayRoof3D}
                    onChange={(e) =>
                      onUpdateHousePlan({ ...housePlan, cutawayRoof3D: e.target.checked })
                    }
                    className="h-4 w-4 rounded accent-[#0E2640]"
                  />
                  <span>{tr('Ona Ndani Kupitia Paa (Cutaway)', 'See-Through Roof (Interior View)')}</span>
                </label>

                <div className="grid grid-cols-3 gap-2 text-[11px] font-bold text-slate-700">
                  <label className="flex items-center justify-between rounded border border-slate-200 px-2 py-1">
                    <span>{tr('Paa', 'Roof')}</span>
                    <input
                      type="color"
                      value={housePlan.roofColor}
                      onChange={(e) => onUpdateHousePlan({ ...housePlan, roofColor: e.target.value })}
                      className="h-5 w-6"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded border border-slate-200 px-2 py-1">
                    <span>{tr('Kuta', 'Wall')}</span>
                    <input
                      type="color"
                      value={housePlan.wallColor}
                      onChange={(e) => onUpdateHousePlan({ ...housePlan, wallColor: e.target.value })}
                      className="h-5 w-6"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded border border-slate-200 px-2 py-1">
                    <span>{tr('Sakafu', 'Floor')}</span>
                    <input
                      type="color"
                      value={housePlan.floorColor}
                      onChange={(e) => onUpdateHousePlan({ ...housePlan, floorColor: e.target.value })}
                      className="h-5 w-6"
                    />
                  </label>
                </div>
              </div>
            </div>
          ) : (
            /* 3D Cartoon Creator & Spawner Controls */
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900">
                  {tr('Ongeza Vitu & Wahusika wa 3D', 'Add 3D Objects & Characters')}
                </span>
                <input
                  type="color"
                  value={draw3DColor}
                  onChange={(e) => setDraw3DColor(e.target.value)}
                  className="h-7 w-7 cursor-pointer rounded border border-slate-300"
                />
              </div>

              <button
                type="button"
                onClick={onAddCharacter3D}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#0E2640] px-3 text-xs font-bold text-white hover:bg-[#163A5F]"
              >
                <Plus className="h-4 w-4" />
                <span>{tr('+ Ongeza Mhusika wa Katuni 3D', '+ Add 3D Cartoon Character')}</span>
              </button>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'cube', label: tr('Bokisi', 'Cube') },
                    { id: 'sphere', label: tr('Mpira', 'Sphere') },
                    { id: 'cone', label: tr('Koni', 'Cone') },
                    { id: 'tree', label: tr('Mti 3D', 'Tree') },
                    { id: 'car', label: tr('Gari 3D', 'Car') },
                    { id: 'star_3d', label: tr('Nyota 3D', 'Star') },
                  ] as { id: Primitive3DKind; label: string }[]
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onAddPrimitive3D(p.id)}
                    className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
                  >
                    + {p.label}
                  </button>
                ))}
              </div>

              {/* Scene Items Selector */}
              {(characters3D.length > 0 || shapes3D.length > 0) && (
                <div className="space-y-1.5 border-t border-slate-100 pt-2">
                  <p className="text-[11px] font-bold text-slate-700">
                    {tr('Chagua Kitu Kurekebisha (Sogeza / Mwendo):', 'Select 3D Item to Edit:')}
                  </p>
                  <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
                    {characters3D.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedId3D(c.id)}
                        className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                          selectedId3D === c.id
                            ? 'bg-[#0E2640] text-white'
                            : 'border border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        {c.name}
                      </button>
                    ))}
                    {shapes3D.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedId3D(s.id)}
                        className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                          selectedId3D === s.id
                            ? 'bg-sky-700 text-white'
                            : 'border border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selectedChar && (
                <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50/70 p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-slate-900">{selectedChar.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteItem3D(selectedChar.id);
                        setSelectedId3D(null);
                      }}
                      className="text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <select
                    value={selectedChar.anim}
                    onChange={(e) =>
                      onUpdateCharacter3D(selectedChar.id, { anim: e.target.value as Character3DAnim })
                    }
                    className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs font-bold"
                  >
                    <option value="idle">{tr('Mwendo: Simama', 'Anim: Idle')}</option>
                    <option value="walk">{tr('Mwendo: Tembea', 'Anim: Walk')}</option>
                    <option value="wave">{tr('Mwendo: Punga Mkono', 'Anim: Wave')}</option>
                    <option value="jump">{tr('Mwendo: Ruka', 'Anim: Jump')}</option>
                    <option value="dance">{tr('Mwendo: Cheza', 'Anim: Dance')}</option>
                    <option value="spin">{tr('Mwendo: Zunguka', 'Anim: Spin')}</option>
                    <option value="talk">{tr('Mwendo: Ongea', 'Anim: Talk')}</option>
                  </select>
                  <input
                    type="text"
                    value={selectedChar.talkBubble || ''}
                    onChange={(e) => onUpdateCharacter3D(selectedChar.id, { talkBubble: e.target.value })}
                    placeholder={tr('Neno juu ya kichwa (Speech bubble)...', '3D Speech bubble...')}
                    className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <SafeRangeSlider
                      label="X"
                      valueText={selectedChar.x.toFixed(1)}
                      value={selectedChar.x}
                      min={-4}
                      max={4}
                      step={0.2}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateCharacter3D(selectedChar.id, { x: v })}
                    />
                    <SafeRangeSlider
                      label="Z"
                      valueText={selectedChar.z.toFixed(1)}
                      value={selectedChar.z}
                      min={-4}
                      max={4}
                      step={0.2}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateCharacter3D(selectedChar.id, { z: v })}
                    />
                  </div>
                </div>
              )}

              {selectedShape && (
                <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50/70 p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-slate-900">{selectedShape.label}</span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteItem3D(selectedShape.id);
                        setSelectedId3D(null);
                      }}
                      className="text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <SafeRangeSlider
                      label={tr('Unene (Depth)', 'Depth')}
                      valueText={selectedShape.depth.toFixed(2)}
                      value={selectedShape.depth}
                      min={0.08}
                      max={1.2}
                      step={0.04}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateShape3D(selectedShape.id, { depth: v })}
                    />
                    <SafeRangeSlider
                      label={tr('Ukubwa', 'Scale')}
                      valueText={selectedShape.scale.toFixed(1)}
                      value={selectedShape.scale}
                      min={0.4}
                      max={2.4}
                      step={0.1}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateShape3D(selectedShape.id, { scale: v })}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Title, Message (Ujumbe) & Compact Video Export Settings */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Type className="h-4 w-4 text-[#0E2640]" />
                <h4 className="text-xs font-extrabold text-slate-900">
                  {tr('Maneno, Title & Video ya MB Chache', 'Title, Message & Video Settings')}
                </h4>
              </div>
              <input
                type="checkbox"
                checked={videoText.showTextOverlay}
                onChange={(e) =>
                  onChangeVideoText({ ...videoText, showTextOverlay: e.target.checked })
                }
                className="h-4 w-4 rounded accent-[#0E2640]"
              />
            </div>

            <input
              type="text"
              value={videoText.title}
              onChange={(e) => onChangeVideoText({ ...videoText, title: e.target.value })}
              placeholder={tr('Andika Kichwa (Title) cha Video...', 'Video Title...')}
              className="h-8 w-full rounded-lg border border-slate-300 px-2.5 text-xs font-bold"
            />
            <textarea
              rows={2}
              value={videoText.message}
              onChange={(e) => onChangeVideoText({ ...videoText, message: e.target.value })}
              placeholder={tr('Andika Ujumbe (Message) unaoonekana chini ya video...', 'Message overlay...')}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />

            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
              <label>
                {tr('Mwendo wa Kamera', 'Camera Motion')}
                <select
                  value={cameraPreset}
                  onChange={(e) => setCameraPreset(e.target.value as Camera3DAnimPreset)}
                  className="mt-0.5 h-8 w-full rounded border border-slate-300 bg-white px-1.5 font-bold"
                >
                  <option value="orbit_slow">{tr('Zungusha Polepole', 'Slow Orbit')}</option>
                  <option value="orbit_360">{tr('Zunguka 360°', '360° Orbit')}</option>
                  <option value="zoom_in">{tr('Sogea Karibu', 'Zoom In')}</option>
                  <option value="pan_sweep">{tr('Pitisha Pembeni', 'Pan Sweep')}</option>
                  <option value="static">{tr('Simama', 'Static')}</option>
                </select>
              </label>
              <label>
                {tr('Ubora & Ukubwa (MB)', 'Size & Quality')}
                <select
                  value={videoQuality}
                  onChange={(e) => setVideoQuality(e.target.value as 'compact' | 'standard')}
                  className="mt-0.5 h-8 w-full rounded border border-slate-300 bg-white px-1.5 font-bold"
                >
                  <option value="compact">{tr('MB Chache Sana (~1 MB)', 'Ultra Light (~1 MB)')}</option>
                  <option value="standard">{tr('HD Wastani (~2.5 MB)', 'HD (~2.5 MB)')}</option>
                </select>
              </label>
            </div>

            <SafeRangeSlider
              label={tr('Muda wa Video (Sekunde)', 'Video Duration')}
              valueText={`${videoDurationSec}s`}
              value={videoDurationSec}
              min={4}
              max={12}
              locked={scrollGuardLocked}
              onRequestUnlock={onToggleScrollGuard}
              onChange={setVideoDurationSec}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
