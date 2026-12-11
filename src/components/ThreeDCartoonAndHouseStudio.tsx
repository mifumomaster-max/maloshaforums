import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  Download,
  Eraser,
  Film,
  Home,
  Loader2,
  MousePointer,
  Move,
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
  getHouseFootprintBounds,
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
  onClearAll3D: () => void;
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
  const bounds = getHouseFootprintBounds(plan);
  const houseCX = (bounds.minX + bounds.maxX) * 0.5;
  const houseCZ = (bounds.minZ + bounds.maxZ) * 0.5;
  const houseW = bounds.widthM;
  const houseD = bounds.depthM;

  // 0. Plot Boundary Frame (Mpaka wa Kiwanja - lawn compound + perimeter markers)
  if (plan.showPlotBoundary !== false) {
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#DCFCE7', roughness: 0.95 });
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(plan.plotWidthM, 0.04, plan.plotDepthM), lawnMat);
    lawn.position.y = 0.02;
    lawn.receiveShadow = true;
    group.add(lawn);

    const fenceMat = new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.6 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4 });
    const hw = plan.plotWidthM * 0.5;
    const hd = plan.plotDepthM * 0.5;

    const addBorderRail = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.08), fenceMat);
      rail.position.set((x1 + x2) * 0.5, 0.12, (z1 + z2) * 0.5);
      rail.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      group.add(rail);
    };
    addBorderRail(-hw, -hd, hw, -hd);
    addBorderRail(hw, -hd, hw, hd);
    addBorderRail(hw, hd, -hw, hd);
    addBorderRail(-hw, hd, -hw, -hd);

    for (const [cx, cz] of [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.45, 12), postMat);
      post.position.set(cx, 0.225, cz);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), fenceMat);
      cap.position.set(cx, 0.47, cz);
      group.add(post, cap);
    }
  }

  // 1. Foundation Concrete Plinth sized to House Footprint (visible from Stage 1!)
  const foundMat = new THREE.MeshStandardMaterial({ color: plan.foundationColor, roughness: 0.88 });
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(houseW + 0.9, 0.22, houseD + 0.9),
    foundMat
  );
  slab.position.set(houseCX, 0.11, houseCZ);
  slab.receiveShadow = true;
  group.add(slab);

  if (plan.stage === 'foundation') {
    const beamMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.82 });
    for (const wall of plan.walls) {
      const len = Math.hypot(wall.x2M - wall.x1M, wall.z2M - wall.z1M);
      if (len < 0.2) continue;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.28, wall.thicknessM + 0.14), beamMat);
      beam.position.set((wall.x1M + wall.x2M) / 2, 0.26, (wall.z1M + wall.z2M) / 2);
      beam.rotation.y = -Math.atan2(wall.z2M - wall.z1M, wall.x2M - wall.x1M);
      group.add(beam);
    }
    return group;
  }

  // Floor finish inside house
  const floorMat = new THREE.MeshStandardMaterial({ color: plan.floorColor, roughness: 0.68 });
  const innerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(1, houseW - 0.1), 0.04, Math.max(1, houseD - 0.1)),
    floorMat
  );
  innerFloor.position.set(houseCX, 0.23, houseCZ);
  innerFloor.receiveShadow = true;
  group.add(innerFloor);

  // 2. Walls (architectural walls + hand-drawn lines from canvas extruded automatically!)
  const wallMat = new THREE.MeshStandardMaterial({ color: plan.wallColor, roughness: 0.62 });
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
  const wardrobeMat = new THREE.MeshStandardMaterial({ color: '#B45309', roughness: 0.55 });
  const whiteCeramicMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.25 });

  for (const item of plan.furniture) {
    const fg = new THREE.Group();
    fg.position.set(item.xM, 0.24, item.zM);
    fg.rotation.y = (item.rotYDeg * Math.PI) / 180;

    if (item.kind === 'sofa') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.42, 0.85), sofaMat);
      base.position.y = 0.21;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 0.2), sofaMat);
      back.position.set(0, 0.52, -0.32);
      fg.add(base, back);
    } else if (item.kind === 'bed') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.38, 1.9), woodMat);
      frame.position.y = 0.19;
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 1.78), bedMat);
      sheet.position.y = 0.44;
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.34), whiteCeramicMat);
      pillow.position.set(0, 0.56, -0.66);
      fg.add(frame, sheet, pillow);
    } else if (item.kind === 'dining_table') {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 20), woodMat);
      top.position.y = 0.75;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.72, 12), woodMat);
      leg.position.y = 0.36;
      fg.add(top, leg);
    } else if (item.kind === 'kitchen_counter') {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 0.65), whiteCeramicMat);
      counter.position.y = 0.45;
      fg.add(counter);
    } else if (item.kind === 'toilet_bath') {
      const tub = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.48, 0.72), whiteCeramicMat);
      tub.position.y = 0.24;
      fg.add(tub);
    } else if (item.kind === 'wardrobe') {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.0, 0.58), wardrobeMat);
      cab.position.y = 1.0;
      fg.add(cab);
    } else {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 0.4), woodMat);
      stand.position.y = 0.22;
      const tv = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.65, 0.06),
        new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.2 })
      );
      tv.position.y = 0.82;
      fg.add(stand, tv);
    }
    group.add(fg);
  }

  if (plan.stage === 'interior' || !plan.showRoofIn3D) return group;

  // 5. Crisp Solid Finished Roof (No dimming, clean fascia trim, optional cutaway only when toggled)
  const wallTopY = 3.34;
  const isCutaway = Boolean(plan.cutawayRoof3D);
  const roofMat = new THREE.MeshStandardMaterial({
    color: plan.roofColor,
    roughness: 0.36,
    metalness: 0.08,
    flatShading: true,
    transparent: isCutaway,
    opacity: isCutaway ? 0.45 : 1,
    depthWrite: !isCutaway,
    side: isCutaway ? THREE.DoubleSide : THREE.FrontSide,
  });

  const fasciaMat = new THREE.MeshStandardMaterial({
    color: '#F8FAFC',
    roughness: 0.45,
    transparent: isCutaway,
    opacity: isCutaway ? 0.5 : 1,
  });

  const roofOverhang = 0.85;
  const roofW = houseW + roofOverhang;
  const roofD = houseD + roofOverhang;

  // Clean fascia eave ring atop walls so roof never z-fights or dims
  const fasciaBoard = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.14, roofD), fasciaMat);
  fasciaBoard.position.set(houseCX, wallTopY + 0.05, houseCZ);
  fasciaBoard.castShadow = castShadow && !isCutaway;
  group.add(fasciaBoard);

  if (plan.roofStyle === 'modern_flat') {
    const slabRoof = new THREE.Mesh(
      new THREE.BoxGeometry(roofW + 0.15, 0.24, roofD + 0.15),
      roofMat
    );
    slabRoof.position.set(houseCX, wallTopY + 0.22, houseCZ);
    slabRoof.castShadow = castShadow && !isCutaway;
    group.add(slabRoof);
  } else if (plan.roofStyle === 'hip') {
    const ridgeH = Math.max(1.8, Math.min(3.4, Math.min(roofW, roofD) * 0.25));
    const coneGeo = new THREE.ConeGeometry(1, ridgeH, 4, 1, false);
    coneGeo.rotateY(Math.PI / 4);
    const pyramid = new THREE.Mesh(coneGeo, roofMat);
    const baseSpan = Math.SQRT2;
    pyramid.scale.set(roofW / baseSpan, 1, roofD / baseSpan);
    pyramid.position.set(houseCX, wallTopY + 0.12 + ridgeH * 0.5, houseCZ);
    pyramid.castShadow = castShadow && !isCutaway;
    group.add(pyramid);
  } else {
    // Gable Roof (clean triangulated prism with closed gable ends)
    const halfD = roofD * 0.5;
    const ridgeH = Math.max(1.8, Math.min(3.2, roofD * 0.24));
    const shape = new THREE.Shape();
    shape.moveTo(-halfD, 0);
    shape.lineTo(halfD, 0);
    shape.lineTo(0, ridgeH);
    shape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(shape, {
      depth: roofW,
      bevelEnabled: false,
    });
    gableGeo.rotateY(Math.PI / 2);
    gableGeo.center();
    const roofMesh = new THREE.Mesh(gableGeo, roofMat);
    roofMesh.position.set(houseCX, wallTopY + 0.12 + ridgeH * 0.5, houseCZ);
    roofMesh.castShadow = castShadow && !isCutaway;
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
  onClearAll3D,
  onConvert2DTo3D,
  onUpdateHousePlan,
  onToast,
}) => {
  const { tr } = useLanguage();
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [viewportTool, setViewportTool] = useState<'select_move' | 'orbit' | 'draw_3d' | 'erase_3d'>('select_move');
  const [dragVerticalY, setDragVerticalY] = useState<boolean>(false);
  const [draw3DColor, setDraw3DColor] = useState<string>('#0E2640');
  const [selectedId3D, setSelectedId3D] = useState<string | null>(null);
  const [cameraPreset, setCameraPreset] = useState<Camera3DAnimPreset>(
    activeMode === '3d_house' ? 'orbit_all_angles' : 'orbit_360'
  );
  const [isPlayingAnim, setIsPlayingAnim] = useState<boolean>(false);
  const [videoDurationSec, setVideoDurationSec] = useState<number>(8);
  const [videoQuality, setVideoQuality] = useState<'compact' | 'standard'>('compact');
  const [recordingVideo, setRecordingVideo] = useState<boolean>(false);
  const [recordProgress, setRecordProgress] = useState<number>(0);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string>('');
  const [recordedVideoExt, setRecordedVideoExt] = useState<'mp4' | 'webm'>('webm');
  const [recordedVideoMb, setRecordedVideoMb] = useState<string>('');

  const liveTubePtsRef = useRef<THREE.Vector3[]>([]);
  const liveTubeDrawingRef = useRef<boolean>(false);
  const objectMapRef = useRef<Map<string, { obj: THREE.Object3D; kind: 'shape' | 'character' }>>(new Map());
  const textureLoaderRef = useRef<THREE.TextureLoader | null>(null);
  const drag3DRef = useRef<{
    active: boolean;
    itemId: string;
    kind: 'shape' | 'character';
    plane: THREE.Plane;
    offset: THREE.Vector3;
    lastPos: THREE.Vector3;
  } | null>(null);

  const sceneRefs = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    contentGroup: THREE.Group;
    liveLineGroup: THREE.Group;
    selectionBox: THREE.BoxHelper | null;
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
    renderer.outputColorSpace = THREE.SRGBColorSpace;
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

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 180);
    camera.position.set(12, 10, 14);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.4, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.0;
    controls.maxDistance = 75;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.update();

    // Bright Balanced Lighting (ensures roof colors never look dark or dim)
    scene.add(new THREE.HemisphereLight(0xf0f9ff, 0xcbd5e1, 1.05));
    const keyLight = new THREE.DirectionalLight(0xfffbeb, 2.35);
    keyLight.position.set(14, 22, 16);
    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.95);
    fillLight.position.set(-14, 14, -14);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -24;
      keyLight.shadow.camera.right = 24;
      keyLight.shadow.camera.top = 24;
      keyLight.shadow.camera.bottom = -24;
    }
    scene.add(keyLight, fillLight);

    // Large stage floor + architectural grid sized up to 10-bedroom compounds
    const floorMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.94 });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(42, 42, 0.05, 48), floorMat);
    floor.position.y = -0.025;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(64, 64, 0x94a3b8, 0xcbd5e1);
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
      selectionBox: null,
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
      if (sceneRefs.current?.selectionBox) {
        sceneRefs.current.selectionBox.dispose();
        scene.remove(sceneRefs.current.selectionBox);
      }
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

  // Sync OrbitControls enabled state
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    refs.controls.enabled = !scrollGuardLocked && viewportTool !== 'draw_3d' && viewportTool !== 'erase_3d';
  }, [scrollGuardLocked, viewportTool]);

  // Clear orphaned selectedId3D if item was deleted
  useEffect(() => {
    if (!selectedId3D) return;
    const exists = shapes3D.some((s) => s.id === selectedId3D) || characters3D.some((c) => c.id === selectedId3D);
    if (!exists) setSelectedId3D(null);
  }, [shapes3D, characters3D, selectedId3D]);

  // Update visual 3D wireframe box around currently selected 3D object
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    if (refs.selectionBox) {
      refs.scene.remove(refs.selectionBox);
      refs.selectionBox.dispose();
      refs.selectionBox = null;
    }
    if (selectedId3D && activeMode === '3d_cartoon') {
      const target = objectMapRef.current.get(selectedId3D)?.obj;
      if (target) {
        const box = new THREE.BoxHelper(target, '#F59E0B');
        refs.scene.add(box);
        refs.selectionBox = box;
      }
    }
    refs.requestRender();
  }, [selectedId3D, shapes3D, characters3D, activeMode]);

  // Adjust default framing & multi-angle radius whenever switching modes or plot dimensions
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    if (activeMode === '3d_house') {
      const diag = Math.hypot(housePlan.plotWidthM, housePlan.plotDepthM);
      const radius = Math.max(13, diag * 0.96);
      cameraBaseRadiusRef.current = radius;
      refs.camera.position.set(radius * 0.65, Math.max(8, diag * 0.52), radius * 0.76);
      refs.controls.target.set(0, 1.5, 0);
      setCameraPreset('orbit_all_angles');
    } else {
      refs.camera.position.set(4.5, 3.2, 5.6);
      refs.controls.target.set(0, 1.15, 0);
      cameraBaseRadiusRef.current = 6.2;
    }
    refs.controls.update();
    refs.requestRender();
  }, [activeMode, housePlan.plotWidthM, housePlan.plotDepthM]);

  // Rebuild 3D Scene Geometry when shapes3D, characters3D, housePlan, or mode changes
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const { contentGroup, isSoftwareGl, requestRender } = refs;
    if (refs.selectionBox) {
      refs.scene.remove(refs.selectionBox);
      refs.selectionBox.dispose();
      refs.selectionBox = null;
    }
    disposeObject3DTree(contentGroup);
    contentGroup.clear();
    objectMapRef.current.clear();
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

    if (!textureLoaderRef.current) {
      textureLoaderRef.current = new THREE.TextureLoader();
    }

    // Build 3D Shapes, Extruded 2D Drawings, & Double-Sided Readable Textured 2D Cards
    for (const s of shapes3D) {
      const holder = new THREE.Group();
      holder.userData.itemId = s.id;
      holder.userData.itemKind = 'shape';
      holder.position.set(s.x, s.y, s.z);
      holder.scale.setScalar(s.scale);
      holder.rotation.y = (s.rotYDeg * Math.PI) / 180;

      if (s.kind === 'textured_card_2d' && s.imageDataUrl) {
        const cw = s.cardWidth || 2.4;
        const ch = s.cardHeight || 1.8;
        const tex = textureLoaderRef.current.load(s.imageDataUrl, () => {
          tex.needsUpdate = true;
          requestRender();
        });
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = isSoftwareGl ? 1 : 4;
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.05,
          side: THREE.FrontSide,
        });
        const frontMesh = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), mat);
        frontMesh.position.z = 0.012;
        holder.add(frontMesh);

        // Paired 180-degree rotated back face ensures text & faces read left-to-right (NEVER mirrored!)
        if (s.doubleSidedReadable !== false) {
          const backMesh = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), mat.clone());
          backMesh.position.z = -0.012;
          backMesh.rotation.y = Math.PI;
          holder.add(backMesh);
        }
      } else if (s.kind === 'primitive' && s.primitive) {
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
      objectMapRef.current.set(s.id, { obj: holder, kind: 'shape' });
      if (s.bounceAnim) {
        refs.bounceMeshes.push({ mesh: holder, baseY: s.y });
      }
    }

    // Build 3D Characters
    for (const ch of characters3D) {
      const rigRef = build3DCharacter(ch, !isSoftwareGl);
      rigRef.root.userData.itemId = ch.id;
      rigRef.root.userData.itemKind = 'character';
      contentGroup.add(rigRef.root);
      objectMapRef.current.set(ch.id, { obj: rigRef.root, kind: 'character' });
      refs.charRigs.push(rigRef);
    }

    refs.renderer.render(refs.scene, refs.camera);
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

    // 2. Full Multi-Angle Camera Motion (Right, Back, Left, Front, Top & Low angles)
    const r = cameraBaseRadiusRef.current;
    const norm = (tSec % Math.max(1, durSec)) / Math.max(1, durSec);
    if (camMode === 'orbit_all_angles') {
      // Full 360 horizontal revolution + smooth vertical sweep (eye-level -> high top bird's-eye -> opposite side -> low oblique -> back to front)
      const azim = norm * Math.PI * 2;
      const polarWave = Math.sin(norm * Math.PI * 2 - Math.PI / 2); // -1 .. +1 .. -1
      const minElev = activeMode === '3d_house' ? r * 0.16 : 1.1;
      const maxElev = activeMode === '3d_house' ? r * 0.92 : 4.8;
      const elev = minElev + ((polarWave + 1) * 0.5) * (maxElev - minElev);
      const horizR = Math.max(r * 0.52, Math.sqrt(Math.max(4, r * r * 1.18 - elev * elev)));
      refs.camera.position.set(Math.sin(azim) * horizR, elev, Math.cos(azim) * horizR);
      refs.camera.lookAt(refs.controls.target);
    } else if (camMode === 'orbit_360') {
      const ang = norm * Math.PI * 2;
      const elev = activeMode === '3d_house' ? r * 0.48 + Math.sin(norm * Math.PI * 4) * (r * 0.14) : 2.9 + Math.sin(norm * Math.PI * 4) * 0.6;
      refs.camera.position.set(Math.sin(ang) * r, elev, Math.cos(ang) * r);
      refs.camera.lookAt(refs.controls.target);
    } else if (camMode === 'orbit_slow') {
      const ang = norm * Math.PI * 2;
      refs.camera.position.set(Math.sin(ang) * r, activeMode === '3d_house' ? r * 0.45 : 2.8, Math.cos(ang) * r);
      refs.camera.lookAt(refs.controls.target);
    } else if (camMode === 'zoom_in') {
      const dist = r * (1.2 - norm * 0.45);
      refs.camera.position.set(dist * 0.55, activeMode === '3d_house' ? dist * 0.52 : 2.3, dist);
      refs.camera.lookAt(refs.controls.target);
    } else if (camMode === 'pan_sweep') {
      refs.camera.position.set(-r * 0.55 + norm * (r * 1.1), activeMode === '3d_house' ? r * 0.45 : 2.6, r * 0.88);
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

  // Interactive 3D Pointer Handlers: Raycast Click-to-Select, Drag-to-Move in XZ/Y, & Freehand 3D Pen
  const resolveRootItemFromHit = (obj: THREE.Object3D | null): { itemId: string; kind: 'shape' | 'character'; root: THREE.Object3D } | null => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData?.itemId && (cur.userData.itemKind === 'shape' || cur.userData.itemKind === 'character')) {
        return { itemId: String(cur.userData.itemId), kind: cur.userData.itemKind, root: cur };
      }
      cur = cur.parent;
    }
    return null;
  };

  const handle3DPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scrollGuardLocked || !sceneRefs.current) return;
    const refs = sceneRefs.current;
    const rect = refs.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, refs.camera);

    if (viewportTool === 'draw_3d') {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore on unsupported devices
      }
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, hit)) {
        hit.y = Math.max(0.15, hit.y);
        liveTubeDrawingRef.current = true;
        liveTubePtsRef.current = [hit];
      }
      return;
    }

    if (viewportTool === 'erase_3d' && activeMode === '3d_cartoon') {
      e.stopPropagation();
      const hits = ray.intersectObjects(refs.contentGroup.children, true);
      const found = hits.length > 0 ? resolveRootItemFromHit(hits[0].object) : null;
      if (found) {
        setIsPlayingAnim(false);
        setSelectedId3D((cur) => (cur === found.itemId ? null : cur));
        onDeleteItem3D(found.itemId);
        onToast(tr('Kitu cha 3D kimefutwa!', '3D item deleted!'));
      } else {
        onToast(tr('Gusa moja kwa moja kwenye kitu cha 3D ili kukifuta.', 'Tap directly on a 3D item to delete it.'));
      }
      return;
    }

    if (viewportTool === 'select_move' && activeMode === '3d_cartoon') {
      const hits = ray.intersectObjects(refs.contentGroup.children, true);
      const found = hits.length > 0 ? resolveRootItemFromHit(hits[0].object) : null;
      if (found) {
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
        setSelectedId3D(found.itemId);
        setIsPlayingAnim(false);
        refs.controls.enabled = false;

        // Horizontal XZ plane unless vertical Y lift is toggled (or Shift held)
        const useY = dragVerticalY || e.shiftKey;
        const camDir = new THREE.Vector3();
        refs.camera.getWorldDirection(camDir);
        camDir.y = 0;
        if (camDir.lengthSq() < 0.01) camDir.set(0, 0, 1);
        camDir.normalize();

        const planeNormal = useY ? camDir : new THREE.Vector3(0, 1, 0);
        const dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(planeNormal, hits[0].point);
        const planeHit = new THREE.Vector3();
        ray.ray.intersectPlane(dragPlane, planeHit);
        const offset = new THREE.Vector3().subVectors(found.root.position, planeHit);
        drag3DRef.current = {
          active: true,
          itemId: found.itemId,
          kind: found.kind,
          plane: dragPlane,
          offset,
          lastPos: found.root.position.clone(),
        };
      }
    }
  };

  const handle3DPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const rect = refs.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, refs.camera);

    if (drag3DRef.current?.active) {
      const d = drag3DRef.current;
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(d.plane, hit)) {
        const nextPos = hit.add(d.offset);
        nextPos.y = Math.max(0, Math.min(6, nextPos.y));
        nextPos.x = Math.max(-8, Math.min(8, nextPos.x));
        nextPos.z = Math.max(-8, Math.min(8, nextPos.z));
        const entry = objectMapRef.current.get(d.itemId);
        if (entry) {
          entry.obj.position.copy(nextPos);
          d.lastPos.copy(nextPos);
          if (refs.selectionBox) refs.selectionBox.update();
          refs.requestRender();
        }
      }
      return;
    }

    if (!liveTubeDrawingRef.current) return;
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hit = new THREE.Vector3();
    if (ray.ray.intersectPlane(plane, hit)) {
      hit.y = Math.max(0.15, hit.y);
      const prev = liveTubePtsRef.current[liveTubePtsRef.current.length - 1];
      if (!prev || prev.distanceTo(hit) > 0.08) {
        liveTubePtsRef.current.push(hit);
        const { liveLineGroup, requestRender } = refs;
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
    const refs = sceneRefs.current;
    if (drag3DRef.current?.active && refs) {
      const d = drag3DRef.current;
      drag3DRef.current = null;
      refs.controls.enabled = !scrollGuardLocked && viewportTool !== 'draw_3d' && viewportTool !== 'erase_3d';
      const patch = {
        x: Number(d.lastPos.x.toFixed(2)),
        y: Number(d.lastPos.y.toFixed(2)),
        z: Number(d.lastPos.z.toFixed(2)),
      };
      if (d.kind === 'character') {
        onUpdateCharacter3D(d.itemId, patch);
      } else {
        onUpdateShape3D(d.itemId, patch);
      }
      return;
    }

    if (!liveTubeDrawingRef.current || !refs) return;
    liveTubeDrawingRef.current = false;
    const { liveLineGroup, requestRender } = refs;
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
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, {
          mimeType: chosen.mime,
          videoBitsPerSecond: targetBitrate,
        });
      } catch {
        recorder = new MediaRecorder(stream);
      }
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
                    <span>{tr('Badili Mchoro wote 2D → 3D', 'Convert Full 2D → 3D')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (scrollGuardLocked) onToggleScrollGuard();
                      setViewportTool('select_move');
                    }}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-xs font-bold ${
                      viewportTool === 'select_move'
                        ? 'border-sky-600 bg-sky-50 text-sky-950'
                        : 'border-slate-300 bg-white text-slate-800'
                    }`}
                  >
                    <MousePointer className="h-3.5 w-3.5" />
                    <span>{tr('Chagua & Sogeza', 'Select / Drag')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewportTool('orbit')}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-xs font-bold ${
                      viewportTool === 'orbit'
                        ? 'border-sky-600 bg-sky-50 text-sky-950'
                        : 'border-slate-300 bg-white text-slate-800'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{tr('Zungusha', 'Orbit')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (scrollGuardLocked) onToggleScrollGuard();
                      setViewportTool((m) => (m === 'draw_3d' ? 'select_move' : 'draw_3d'));
                    }}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold ${
                      viewportTool === 'draw_3d'
                        ? 'border-amber-500 bg-amber-50 text-amber-950'
                        : 'border-slate-300 bg-white text-slate-800'
                    }`}
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    <span>{viewportTool === 'draw_3d' ? tr('Chora 3D: HAI', '3D Pen: ON') : tr('Chora 3D', '3D Pen')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (scrollGuardLocked) onToggleScrollGuard();
                      setViewportTool((m) => (m === 'erase_3d' ? 'select_move' : 'erase_3d'));
                    }}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-xs font-extrabold ${
                      viewportTool === 'erase_3d'
                        ? 'border-rose-700 bg-rose-600 text-white'
                        : 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                    }`}
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>{viewportTool === 'erase_3d' ? tr('Gusa Kufuta 3D ✓', 'Tap Erase 3D ✓') : tr('Futa kwa Kugusa', 'Tap Erase')}</span>
                  </button>

                  {viewportTool === 'select_move' && (
                    <button
                      type="button"
                      onClick={() => setDragVerticalY((v) => !v)}
                      title={tr('Badili kati ya kusogeza pembeni (XZ) au juu/chini (Y)', 'Switch between horizontal XZ or vertical Y drag')}
                      className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2 text-[11px] font-bold ${
                        dragVerticalY
                          ? 'border-amber-600 bg-amber-100 text-amber-950'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      <Move className="h-3.5 w-3.5" />
                      <span>{dragVerticalY ? tr('Buruta: Juu/Chini (Y)', 'Drag: Up/Down Y') : tr('Buruta: Sakafu (XZ)', 'Drag: Floor XZ')}</span>
                    </button>
                  )}

                  {selectedId3D && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingAnim(false);
                        onDeleteItem3D(selectedId3D);
                        setSelectedId3D(null);
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-extrabold text-white hover:bg-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{tr('Futa Kitu 3D', 'Delete Item')}</span>
                    </button>
                  )}

                  {(shapes3D.length > 0 || characters3D.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingAnim(false);
                        setSelectedId3D(null);
                        onClearAll3D();
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-400 bg-white px-2.5 text-xs font-extrabold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{tr('Futa Vyote 3D', 'Clear 3D')}</span>
                    </button>
                  )}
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

          {/* Quick Camera Angle Buttons for instant Left/Right/Top/Low/Back inspection */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold">
            <span className="mr-1 text-slate-500">{tr('Pembe za 3D:', '3D Angles:')}</span>
            {(
              [
                { id: 'front', sw: 'Mbele', en: 'Front', pos: (r: number) => [0, r * 0.36, r] },
                { id: 'right', sw: 'Kulia', en: 'Right', pos: (r: number) => [r, r * 0.38, 0] },
                { id: 'back', sw: 'Nyuma', en: 'Back', pos: (r: number) => [0, r * 0.38, -r] },
                { id: 'left', sw: 'Kushoto', en: 'Left', pos: (r: number) => [-r, r * 0.38, 0] },
                { id: 'top', sw: 'Juu (Paa)', en: 'Top View', pos: (r: number) => [0.2, r * 1.15, 0.2] },
                { id: 'low', sw: 'Chini / Karibu', en: 'Low Angle', pos: (r: number) => [r * 0.62, Math.max(1.8, r * 0.14), r * 0.62] },
              ] as const
            ).map((ang) => (
              <button
                key={ang.id}
                type="button"
                onClick={() => {
                  const refs = sceneRefs.current;
                  if (!refs) return;
                  setIsPlayingAnim(false);
                  const [px, py, pz] = ang.pos(cameraBaseRadiusRef.current);
                  refs.camera.position.set(px, py, pz);
                  refs.controls.target.set(0, 1.4, 0);
                  refs.controls.update();
                  refs.requestRender();
                }}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-800 hover:bg-sky-50 hover:text-[#0E2640]"
              >
                {tr(ang.sw, ang.en)}
              </button>
            ))}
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
                      className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{tr('Futa', 'Delete')}</span>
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
                      label="X (Kushoto/Kulia)"
                      valueText={selectedChar.x.toFixed(1)}
                      value={selectedChar.x}
                      min={-6}
                      max={6}
                      step={0.1}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateCharacter3D(selectedChar.id, { x: v })}
                    />
                    <SafeRangeSlider
                      label="Y (Juu/Chini)"
                      valueText={selectedChar.y.toFixed(1)}
                      value={selectedChar.y}
                      min={0}
                      max={4}
                      step={0.1}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateCharacter3D(selectedChar.id, { y: v })}
                    />
                    <SafeRangeSlider
                      label="Z (Mbele/Nyuma)"
                      valueText={selectedChar.z.toFixed(1)}
                      value={selectedChar.z}
                      min={-6}
                      max={6}
                      step={0.1}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateCharacter3D(selectedChar.id, { z: v })}
                    />
                    <SafeRangeSlider
                      label={tr('Geuka (Rot)', 'Rotate Y')}
                      valueText={`${Math.round(selectedChar.rotYDeg)}°`}
                      value={selectedChar.rotYDeg}
                      min={-180}
                      max={180}
                      step={5}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateCharacter3D(selectedChar.id, { rotYDeg: v })}
                    />
                  </div>
                </div>
              )}

              {selectedShape && (
                <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50/70 p-2">
                  <div className="flex items-center justify-between">
                    <span className="truncate text-[11px] font-extrabold text-slate-900">{selectedShape.label}</span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteItem3D(selectedShape.id);
                        setSelectedId3D(null);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{tr('Futa', 'Delete')}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <SafeRangeSlider
                      label="X (Kushoto/Kulia)"
                      valueText={selectedShape.x.toFixed(1)}
                      value={selectedShape.x}
                      min={-6}
                      max={6}
                      step={0.1}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateShape3D(selectedShape.id, { x: v })}
                    />
                    <SafeRangeSlider
                      label="Y (Juu/Chini)"
                      valueText={selectedShape.y.toFixed(1)}
                      value={selectedShape.y}
                      min={0}
                      max={5}
                      step={0.1}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateShape3D(selectedShape.id, { y: v })}
                    />
                    <SafeRangeSlider
                      label="Z (Mbele/Nyuma)"
                      valueText={selectedShape.z.toFixed(1)}
                      value={selectedShape.z}
                      min={-6}
                      max={6}
                      step={0.1}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateShape3D(selectedShape.id, { z: v })}
                    />
                    <SafeRangeSlider
                      label={tr('Geuka (Rot)', 'Rotate Y')}
                      valueText={`${Math.round(selectedShape.rotYDeg)}°`}
                      value={selectedShape.rotYDeg}
                      min={-180}
                      max={180}
                      step={5}
                      locked={scrollGuardLocked}
                      onRequestUnlock={onToggleScrollGuard}
                      onChange={(v) => onUpdateShape3D(selectedShape.id, { rotYDeg: v })}
                    />
                    <SafeRangeSlider
                      label={tr('Unene (Depth)', 'Depth')}
                      valueText={selectedShape.depth.toFixed(2)}
                      value={selectedShape.depth}
                      min={0.04}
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
                      min={0.3}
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
                  <option value="orbit_all_angles">{tr('Zunguka Kila Upande (Kulia/Kushoto/Juu/Chini)', 'All Angles (360° + Top & Low)')}</option>
                  <option value="orbit_360">{tr('Zunguka 360° Pembeni', '360° Side Orbit')}</option>
                  <option value="orbit_slow">{tr('Zungusha Polepole 360°', 'Slow 360° Orbit')}</option>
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
