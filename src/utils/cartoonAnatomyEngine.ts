import {
  CartoonVectorStroke,
  StrokePoint,
  buildEllipsePoints,
  buildRectPoints,
  buildTrianglePoints,
  computePointsBounds,
  refineHandDrawnStroke,
} from './cartoonStrokeEngine';

export type HeadBodyRatioMode = 'chibi_1_4' | 'cartoon_1_6' | 'comic_1_75';
export type EyeBlinkState = 'open' | 'half' | 'closed';
export type MouthExpression = 'neutral' | 'smile' | 'open_talk' | 'o_shape' | 'frown';
export type HairStylePreset = 'short' | 'afro' | 'bob' | 'bald_sides' | 'cap' | 'spiky';

export type AnatomyJointKey =
  | 'head'
  | 'neck'
  | 'pelvis'
  | 'lShoulder'
  | 'lElbow'
  | 'lWrist'
  | 'rShoulder'
  | 'rElbow'
  | 'rWrist'
  | 'lHip'
  | 'lKnee'
  | 'lAnkle'
  | 'rHip'
  | 'rKnee'
  | 'rAnkle';

export type HatStylePreset =
  | 'none'
  | 'crown'
  | 'cap'
  | 'hard_hat'
  | 'grad_cap'
  | 'kofia'
  | 'doctor_mirror'
  | 'headscarf'
  | 'chef_hat'
  | 'helmet';

export type FacialExtraPreset =
  | 'none'
  | 'beard'
  | 'mustache'
  | 'monocle'
  | 'shades'
  | 'grin_teeth'
  | 'sweat_drop';

export interface AnatomyRig {
  id: string;
  visible: boolean;
  ratioMode: HeadBodyRatioMode;
  headCx: number;
  headCy: number;
  headRx: number;
  headRy: number;
  headTiltDeg: number;
  eyeScale: number;
  eyeYOffset: number;
  eyeSpacing: number;
  blinkState: EyeBlinkState;
  noseOffset: number;
  noseSize: number;
  mouthWidth: number;
  mouthOffset: number;
  mouthExpr: MouthExpression;
  hairStyle: HairStylePreset;
  hatStyle?: HatStylePreset;
  facialExtra?: FacialExtraPreset;
  outfitStyle?: 'casual' | 'suit_tie' | 'coat' | 'apron' | 'vest' | 'robe';
  noseStyle?: 'round' | 'hook' | 'wide' | 'button';
  browMood?: 'normal' | 'angry' | 'surprised' | 'worried';
  handDrawnWobble?: number;
  nameLabel?: string;
  glasses?: boolean;

  shoulderWidth: number;
  waistWidth: number;
  torsoLen: number;
  armUpperLen: number;
  armLowerLen: number;
  legUpperLen: number;
  legLowerLen: number;

  lFingerSpread: number;
  rFingerSpread: number;
  lFingerCurl: number;
  rFingerCurl: number;

  neck: StrokePoint;
  pelvis: StrokePoint;
  lShoulder: StrokePoint;
  lElbow: StrokePoint;
  lWrist: StrokePoint;
  rShoulder: StrokePoint;
  rElbow: StrokePoint;
  rWrist: StrokePoint;
  lHip: StrokePoint;
  lKnee: StrokePoint;
  lAnkle: StrokePoint;
  rHip: StrokePoint;
  rKnee: StrokePoint;
  rAnkle: StrokePoint;

  skinColor: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  shoeColor: string;
  outlineColor: string;
  outlineWidth: number;
  showJointHandles: boolean;
}

export const SKIN_TONE_PRESETS: { hex: string; name: string }[] = [
  { hex: '#FDE2C8', name: 'Nyeupe Laini' },
  { hex: '#F3C69F', name: 'Ngozi ya Mchanga' },
  { hex: '#D99B66', name: 'Kahawia Nuru' },
  { hex: '#B47244', name: 'Kahawia Wastani' },
  { hex: '#844D2B', name: 'Kahawia Nyeusi' },
  { hex: '#58301B', name: 'Ngozi Nyeusi' },
];

export const HAIR_COLOR_PRESETS: { hex: string; name: string }[] = [
  { hex: '#0F172A', name: 'Mweusi' },
  { hex: '#3F2718', name: 'Kahawia' },
  { hex: '#9A3412', name: 'Shaba' },
  { hex: '#D97706', name: 'Dhahabu' },
  { hex: '#CBD5E1', name: 'Mvi / Mzee' },
  { hex: '#1D4ED8', name: 'Bluu ya Katuni' },
];

export type CartoonTemplateId =
  | 'male'
  | 'female'
  | 'child'
  | 'elder'
  | 'animal'
  | 'car'
  | 'building'
  | 'funny';

export interface CartoonTemplateMeta {
  id: CartoonTemplateId;
  labelSw: string;
  labelEn: string;
  kind: 'rig' | 'strokes';
}

export const CARTOON_TEMPLATE_LIST: CartoonTemplateMeta[] = [
  { id: 'male', labelSw: 'Mwanaume', labelEn: 'Male', kind: 'rig' },
  { id: 'female', labelSw: 'Mwanamke', labelEn: 'Female', kind: 'rig' },
  { id: 'child', labelSw: 'Mtoto', labelEn: 'Child', kind: 'rig' },
  { id: 'elder', labelSw: 'Mzee', labelEn: 'Elder', kind: 'rig' },
  { id: 'funny', labelSw: 'Kibonzo', labelEn: 'Funny Chibi', kind: 'rig' },
  { id: 'animal', labelSw: 'Mnyama', labelEn: 'Animal', kind: 'strokes' },
  { id: 'car', labelSw: 'Gari', labelEn: 'Vehicle', kind: 'strokes' },
  { id: 'building', labelSw: 'Jengo', labelEn: 'Building', kind: 'strokes' },
];

function clonePt(p: StrokePoint): StrokePoint {
  return { x: p.x, y: p.y };
}

export function cloneAnatomyRig(rig: AnatomyRig): AnatomyRig {
  return {
    ...rig,
    neck: clonePt(rig.neck),
    pelvis: clonePt(rig.pelvis),
    lShoulder: clonePt(rig.lShoulder),
    lElbow: clonePt(rig.lElbow),
    lWrist: clonePt(rig.lWrist),
    rShoulder: clonePt(rig.rShoulder),
    rElbow: clonePt(rig.rElbow),
    rWrist: clonePt(rig.rWrist),
    lHip: clonePt(rig.lHip),
    lKnee: clonePt(rig.lKnee),
    lAnkle: clonePt(rig.lAnkle),
    rHip: clonePt(rig.rHip),
    rKnee: clonePt(rig.rKnee),
    rAnkle: clonePt(rig.rAnkle),
  };
}

/** Build a clean articulated 2D character rig proportional to canvas size */
export function createDefaultAnatomyRig(
  canvasW: number,
  canvasH: number,
  style: 'male' | 'female' | 'child' | 'elder' | 'funny' = 'male'
): AnatomyRig {
  const cx = canvasW * 0.5;
  const scale = Math.min(canvasW, canvasH) / 900;

  let ratioMode: HeadBodyRatioMode = 'cartoon_1_6';
  let headRx = 56 * scale;
  let headRy = 64 * scale;
  let shoulderHalf = 74 * scale;
  let waistHalf = 54 * scale;
  let torsoLen = 178 * scale;
  let armUpperLen = 104 * scale;
  let armLowerLen = 96 * scale;
  let legUpperLen = 128 * scale;
  let legLowerLen = 122 * scale;
  let skinColor = '#B47244';
  let hairColor = '#0F172A';
  let shirtColor = '#0284C7';
  let pantsColor = '#1E293B';
  let hairStyle: HairStylePreset = 'short';
  let mouthExpr: MouthExpression = 'smile';
  let glasses = false;

  if (style === 'female') {
    headRx = 52 * scale;
    headRy = 62 * scale;
    shoulderHalf = 60 * scale;
    waistHalf = 46 * scale;
    hairStyle = 'bob';
    shirtColor = '#DB2777';
    pantsColor = '#312E81';
  } else if (style === 'child') {
    ratioMode = 'chibi_1_4';
    headRx = 62 * scale;
    headRy = 66 * scale;
    shoulderHalf = 52 * scale;
    waistHalf = 44 * scale;
    torsoLen = 120 * scale;
    armUpperLen = 72 * scale;
    armLowerLen = 68 * scale;
    legUpperLen = 84 * scale;
    legLowerLen = 80 * scale;
    hairStyle = 'afro';
    shirtColor = '#F59E0B';
    pantsColor = '#0369A1';
  } else if (style === 'elder') {
    hairColor = '#CBD5E1';
    hairStyle = 'bald_sides';
    shirtColor = '#78350F';
    pantsColor = '#334155';
    mouthExpr = 'neutral';
    glasses = true;
  } else if (style === 'funny') {
    ratioMode = 'chibi_1_4';
    headRx = 78 * scale;
    headRy = 74 * scale;
    shoulderHalf = 56 * scale;
    waistHalf = 58 * scale;
    torsoLen = 124 * scale;
    armUpperLen = 78 * scale;
    armLowerLen = 74 * scale;
    legUpperLen = 82 * scale;
    legLowerLen = 78 * scale;
    hairStyle = 'spiky';
    shirtColor = '#16A34A';
    pantsColor = '#7C3AED';
    mouthExpr = 'open_talk';
  }

  const headCy = canvasH * (style === 'child' || style === 'funny' ? 0.34 : 0.24);
  const neckY = headCy + headRy + 16 * scale;
  const pelvisY = neckY + torsoLen;

  const lShoulder = { x: cx - shoulderHalf, y: neckY + 12 * scale };
  const rShoulder = { x: cx + shoulderHalf, y: neckY + 12 * scale };
  const lElbow = { x: lShoulder.x - 24 * scale, y: lShoulder.y + armUpperLen * 0.96 };
  const rElbow = { x: rShoulder.x + 24 * scale, y: rShoulder.y + armUpperLen * 0.96 };
  const lWrist = { x: lElbow.x - 14 * scale, y: lElbow.y + armLowerLen * 0.95 };
  const rWrist = { x: rElbow.x + 28 * scale, y: rElbow.y + armLowerLen * 0.85 };

  const hipHalf = waistHalf * 0.72;
  const lHip = { x: cx - hipHalf, y: pelvisY };
  const rHip = { x: cx + hipHalf, y: pelvisY };
  const lKnee = { x: lHip.x - 8 * scale, y: lHip.y + legUpperLen };
  const rKnee = { x: rHip.x + 8 * scale, y: rHip.y + legUpperLen };
  const lAnkle = { x: lKnee.x - 4 * scale, y: lKnee.y + legLowerLen };
  const rAnkle = { x: rKnee.x + 4 * scale, y: rKnee.y + legLowerLen };

  return {
    id: `rig_${Date.now()}`,
    visible: true,
    ratioMode,
    headCx: cx,
    headCy,
    headRx,
    headRy,
    headTiltDeg: 0,
    eyeScale: 1,
    eyeYOffset: 0,
    eyeSpacing: 0.36,
    blinkState: 'open',
    noseOffset: 0.14,
    noseSize: 1,
    mouthWidth: 0.42,
    mouthOffset: 0.38,
    mouthExpr,
    hairStyle,
    glasses,
    shoulderWidth: shoulderHalf * 2,
    waistWidth: waistHalf * 2,
    torsoLen,
    armUpperLen,
    armLowerLen,
    legUpperLen,
    legLowerLen,
    lFingerSpread: 0.85,
    rFingerSpread: 0.85,
    lFingerCurl: 0.15,
    rFingerCurl: 0.15,
    neck: { x: cx, y: neckY },
    pelvis: { x: cx, y: pelvisY },
    lShoulder,
    lElbow,
    lWrist,
    rShoulder,
    rElbow,
    rWrist,
    lHip,
    lKnee,
    lAnkle,
    rHip,
    rKnee,
    rAnkle,
    skinColor,
    hairColor,
    shirtColor,
    pantsColor,
    shoeColor: '#0F172A',
    outlineColor: '#0F172A',
    outlineWidth: 5,
    showJointHandles: true,
  };
}

/** 2-bone analytical Inverse Kinematics (Law of Cosines) so limbs bend smoothly when dragging hands/feet */
function solveTwoBoneIK(
  root: StrokePoint,
  target: StrokePoint,
  len1: number,
  len2: number,
  bendSign: 1 | -1
): { mid: StrokePoint; end: StrokePoint } {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const rawDist = Math.hypot(dx, dy);
  const minDist = Math.max(12, Math.abs(len1 - len2) + 4);
  const maxDist = Math.max(minDist + 4, len1 + len2 - 2);
  const dist = Math.max(minDist, Math.min(maxDist, rawDist));

  const baseAngle = Math.atan2(dy, dx);
  const cosAngle = Math.max(
    -1,
    Math.min(1, (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist))
  );
  const angle1 = baseAngle + bendSign * Math.acos(cosAngle);

  const mid: StrokePoint = {
    x: root.x + Math.cos(angle1) * len1,
    y: root.y + Math.sin(angle1) * len1,
  };
  const endAngle = Math.atan2(target.y - mid.y, target.x - mid.x);
  const end: StrokePoint = {
    x: mid.x + Math.cos(endAngle) * len2,
    y: mid.y + Math.sin(endAngle) * len2,
  };
  return { mid, end };
}

/** Move any joint interactively with pure anatomical bone-length constraints */
export function solveJointDragWithConstraints(
  rig: AnatomyRig,
  jointKey: AnatomyJointKey,
  tx: number,
  ty: number
): AnatomyRig {
  const next = cloneAnatomyRig(rig);

  if (jointKey === 'head') {
    const dx = tx - next.headCx;
    const dy = ty - next.headCy;
    next.headCx = tx;
    next.headCy = ty;
    next.neck.x += dx * 0.45;
    next.neck.y += dy * 0.45;
    return next;
  }

  if (jointKey === 'neck') {
    const dx = tx - next.neck.x;
    const dy = ty - next.neck.y;
    next.neck.x = tx;
    next.neck.y = dy > -9999 ? ty : next.neck.y;
    next.headCx += dx;
    next.headCy += dy;
    next.lShoulder.x += dx;
    next.lShoulder.y += dy;
    next.rShoulder.x += dx;
    next.rShoulder.y += dy;
    return next;
  }

  if (jointKey === 'pelvis') {
    const dx = tx - next.pelvis.x;
    const dy = ty - next.pelvis.y;
    const translate = (p: StrokePoint) => ({ x: p.x + dx, y: p.y + dy });
    next.headCx += dx;
    next.headCy += dy;
    next.neck = translate(next.neck);
    next.pelvis = translate(next.pelvis);
    next.lShoulder = translate(next.lShoulder);
    next.lElbow = translate(next.lElbow);
    next.lWrist = translate(next.lWrist);
    next.rShoulder = translate(next.rShoulder);
    next.rElbow = translate(next.rElbow);
    next.rWrist = translate(next.rWrist);
    next.lHip = translate(next.lHip);
    next.lKnee = translate(next.lKnee);
    next.lAnkle = translate(next.lAnkle);
    next.rHip = translate(next.rHip);
    next.rKnee = translate(next.rKnee);
    next.rAnkle = translate(next.rAnkle);
    return next;
  }

  if (jointKey === 'lShoulder' || jointKey === 'rShoulder') {
    const dx = tx - next[jointKey].x;
    const dy = ty - next[jointKey].y;
    next[jointKey] = { x: tx, y: ty };
    if (jointKey === 'lShoulder') {
      next.lElbow.x += dx;
      next.lElbow.y += dy;
      next.lWrist.x += dx;
      next.lWrist.y += dy;
    } else {
      next.rElbow.x += dx;
      next.rElbow.y += dy;
      next.rWrist.x += dx;
      next.rWrist.y += dy;
    }
    next.shoulderWidth = Math.max(40, Math.abs(next.rShoulder.x - next.lShoulder.x));
    return next;
  }

  if (jointKey === 'lElbow') {
    const ang = Math.atan2(ty - next.lShoulder.y, tx - next.lShoulder.x);
    const oldForeAng = Math.atan2(
      next.lWrist.y - next.lElbow.y,
      next.lWrist.x - next.lElbow.x
    );
    next.lElbow = {
      x: next.lShoulder.x + Math.cos(ang) * next.armUpperLen,
      y: next.lShoulder.y + Math.sin(ang) * next.armUpperLen,
    };
    next.lWrist = {
      x: next.lElbow.x + Math.cos(oldForeAng) * next.armLowerLen,
      y: next.lElbow.y + Math.sin(oldForeAng) * next.armLowerLen,
    };
    return next;
  }

  if (jointKey === 'rElbow') {
    const ang = Math.atan2(ty - next.rShoulder.y, tx - next.rShoulder.x);
    const oldForeAng = Math.atan2(
      next.rWrist.y - next.rElbow.y,
      next.rWrist.x - next.rElbow.x
    );
    next.rElbow = {
      x: next.rShoulder.x + Math.cos(ang) * next.armUpperLen,
      y: next.rShoulder.y + Math.sin(ang) * next.armUpperLen,
    };
    next.rWrist = {
      x: next.rElbow.x + Math.cos(oldForeAng) * next.armLowerLen,
      y: next.rElbow.y + Math.sin(oldForeAng) * next.armLowerLen,
    };
    return next;
  }

  if (jointKey === 'lWrist') {
    const solved = solveTwoBoneIK(
      next.lShoulder,
      { x: tx, y: ty },
      next.armUpperLen,
      next.armLowerLen,
      1
    );
    next.lElbow = solved.mid;
    next.lWrist = solved.end;
    return next;
  }

  if (jointKey === 'rWrist') {
    const solved = solveTwoBoneIK(
      next.rShoulder,
      { x: tx, y: ty },
      next.armUpperLen,
      next.armLowerLen,
      -1
    );
    next.rElbow = solved.mid;
    next.rWrist = solved.end;
    return next;
  }

  if (jointKey === 'lKnee') {
    const ang = Math.atan2(ty - next.lHip.y, tx - next.lHip.x);
    const shinAng = Math.atan2(next.lAnkle.y - next.lKnee.y, next.lAnkle.x - next.lKnee.x);
    next.lKnee = {
      x: next.lHip.x + Math.cos(ang) * next.legUpperLen,
      y: next.lHip.y + Math.sin(ang) * next.legUpperLen,
    };
    next.lAnkle = {
      x: next.lKnee.x + Math.cos(shinAng) * next.legLowerLen,
      y: next.lKnee.y + Math.sin(shinAng) * next.legLowerLen,
    };
    return next;
  }

  if (jointKey === 'rKnee') {
    const ang = Math.atan2(ty - next.rHip.y, tx - next.rHip.x);
    const shinAng = Math.atan2(next.rAnkle.y - next.rKnee.y, next.rAnkle.x - next.rKnee.x);
    next.rKnee = {
      x: next.rHip.x + Math.cos(ang) * next.legUpperLen,
      y: next.rHip.y + Math.sin(ang) * next.legUpperLen,
    };
    next.rAnkle = {
      x: next.rKnee.x + Math.cos(shinAng) * next.legLowerLen,
      y: next.rKnee.y + Math.sin(shinAng) * next.legLowerLen,
    };
    return next;
  }

  if (jointKey === 'lAnkle') {
    const solved = solveTwoBoneIK(
      next.lHip,
      { x: tx, y: ty },
      next.legUpperLen,
      next.legLowerLen,
      -1
    );
    next.lKnee = solved.mid;
    next.lAnkle = solved.end;
    return next;
  }

  if (jointKey === 'rAnkle') {
    const solved = solveTwoBoneIK(
      next.rHip,
      { x: tx, y: ty },
      next.legUpperLen,
      next.legLowerLen,
      1
    );
    next.rKnee = solved.mid;
    next.rAnkle = solved.end;
    return next;
  }

  return next;
}

/** Smart Anatomy Correction (Pure Geometry & Proportions — Zero AI) */
export function applySmartAnatomyCorrection(
  rig: AnatomyRig,
  action:
    | 'level_head'
    | 'balance_face'
    | 'apply_ratio_chibi'
    | 'apply_ratio_cartoon'
    | 'apply_ratio_comic'
    | 'auto_balance_body'
    | 'fix_arms_and_hands'
    | 'fix_legs_stance'
): AnatomyRig {
  const next = cloneAnatomyRig(rig);
  const cx = next.pelvis.x;

  if (action === 'level_head') {
    next.headTiltDeg = 0;
    next.headCx = next.neck.x;
    next.headCy = next.neck.y - next.headRy - 14;
    return next;
  }

  if (action === 'balance_face') {
    next.headTiltDeg = 0;
    next.eyeScale = 1;
    next.eyeYOffset = 0;
    next.eyeSpacing = 0.36;
    next.noseOffset = 0.14;
    next.noseSize = 1;
    next.mouthWidth = 0.42;
    next.mouthOffset = 0.38;
    return next;
  }

  if (
    action === 'apply_ratio_chibi' ||
    action === 'apply_ratio_cartoon' ||
    action === 'apply_ratio_comic'
  ) {
    const headH = next.headRy * 2;
    const ratioMap: Record<HeadBodyRatioMode, number> = {
      chibi_1_4: 3.1,
      cartoon_1_6: 4.8,
      comic_1_75: 6.2,
    };
    const mode: HeadBodyRatioMode =
      action === 'apply_ratio_chibi'
        ? 'chibi_1_4'
        : action === 'apply_ratio_comic'
          ? 'comic_1_75'
          : 'cartoon_1_6';
    next.ratioMode = mode;
    const bodySpan = headH * ratioMap[mode];
    next.torsoLen = Math.round(bodySpan * 0.44);
    next.armUpperLen = Math.round(next.torsoLen * 0.56);
    next.armLowerLen = Math.round(next.torsoLen * 0.52);
    next.legUpperLen = Math.round(bodySpan * 0.28);
    next.legLowerLen = Math.round(bodySpan * 0.27);
    return rebuildAlignedLimbsFromProportions(next);
  }

  if (action === 'auto_balance_body') {
    next.headTiltDeg = 0;
    next.neck = { x: cx, y: next.headCy + next.headRy + 16 };
    next.pelvis = { x: cx, y: next.neck.y + next.torsoLen };
    return rebuildAlignedLimbsFromProportions(next);
  }

  if (action === 'fix_arms_and_hands') {
    const shY = next.neck.y + 12;
    const halfSh = next.shoulderWidth / 2;
    next.lShoulder = { x: next.neck.x - halfSh, y: shY };
    next.rShoulder = { x: next.neck.x + halfSh, y: shY };
    next.lElbow = { x: next.lShoulder.x - 18, y: shY + next.armUpperLen * 0.96 };
    next.rElbow = { x: next.rShoulder.x + 18, y: shY + next.armUpperLen * 0.96 };
    next.lWrist = { x: next.lElbow.x - 10, y: next.lElbow.y + next.armLowerLen * 0.96 };
    next.rWrist = { x: next.rElbow.x + 10, y: next.rElbow.y + next.armLowerLen * 0.96 };
    next.lFingerSpread = 0.85;
    next.rFingerSpread = 0.85;
    next.lFingerCurl = 0.15;
    next.rFingerCurl = 0.15;
    return next;
  }

  if (action === 'fix_legs_stance') {
    const halfHip = next.waistWidth * 0.36;
    next.lHip = { x: next.pelvis.x - halfHip, y: next.pelvis.y };
    next.rHip = { x: next.pelvis.x + halfHip, y: next.pelvis.y };
    next.lKnee = { x: next.lHip.x - 8, y: next.lHip.y + next.legUpperLen };
    next.rKnee = { x: next.rHip.x + 8, y: next.rHip.y + next.legUpperLen };
    next.lAnkle = { x: next.lKnee.x - 4, y: next.lKnee.y + next.legLowerLen };
    next.rAnkle = { x: next.rKnee.x + 4, y: next.rKnee.y + next.legLowerLen };
    return next;
  }

  return next;
}

export function rebuildAlignedLimbsFromProportions(rig: AnatomyRig): AnatomyRig {
  const next = cloneAnatomyRig(rig);
  const cx = next.neck.x;
  next.headCx = cx;
  next.pelvis = { x: cx, y: next.neck.y + next.torsoLen };
  const halfSh = next.shoulderWidth / 2;
  const shY = next.neck.y + 12;
  next.lShoulder = { x: cx - halfSh, y: shY };
  next.rShoulder = { x: cx + halfSh, y: shY };
  next.lElbow = { x: next.lShoulder.x - 18, y: shY + next.armUpperLen * 0.96 };
  next.rElbow = { x: next.rShoulder.x + 18, y: shY + next.armUpperLen * 0.96 };
  next.lWrist = { x: next.lElbow.x - 10, y: next.lElbow.y + next.armLowerLen * 0.96 };
  next.rWrist = { x: next.rElbow.x + 10, y: next.rElbow.y + next.armLowerLen * 0.96 };

  const halfHip = next.waistWidth * 0.36;
  next.lHip = { x: cx - halfHip, y: next.pelvis.y };
  next.rHip = { x: cx + halfHip, y: next.pelvis.y };
  next.lKnee = { x: next.lHip.x - 6, y: next.lHip.y + next.legUpperLen };
  next.rKnee = { x: next.rHip.x + 6, y: next.rHip.y + next.legUpperLen };
  next.lAnkle = { x: next.lKnee.x - 4, y: next.lKnee.y + next.legLowerLen };
  next.rAnkle = { x: next.rKnee.x + 4, y: next.rKnee.y + next.legLowerLen };
  return next;
}

/** Pure geometric correction of hand-drawn vector strokes (Head oval leveling + smooth shapes) */
export function analyzeAndCorrectHandDrawnStrokes(
  strokes: CartoonVectorStroke[],
  canvasW: number
): { strokes: CartoonVectorStroke[]; correctedCount: number } {
  let correctedCount = 0;
  const cx = canvasW * 0.5;
  const next = strokes.map((s) => {
    const refined = refineHandDrawnStroke(s.rawPoints || s.points, {
      smoothLevel: 8,
      snapShapes: true,
    });
    const bounds = computePointsBounds(refined.points);

    // If closed large oval/circle in upper-middle head zone -> level and center cleanly
    if (
      (refined.geometry === 'circle' || refined.geometry === 'ellipse') &&
      bounds.width > 45 &&
      Math.abs(bounds.cx - cx) < canvasW * 0.14
    ) {
      correctedCount += 1;
      return {
        ...s,
        geometry: refined.geometry,
        closed: true,
        points: buildEllipsePoints(
          cx,
          bounds.cy,
          Math.max(18, bounds.width / 2),
          Math.max(18, bounds.height / 2)
        ),
      };
    }

    if (refined.geometry !== s.geometry || refined.points.length !== s.points.length) {
      correctedCount += 1;
      return {
        ...s,
        geometry: refined.geometry,
        closed: refined.closed,
        points: refined.points,
      };
    }
    return s;
  });
  return { strokes: next, correctedCount };
}

function drawCapsuleBone(
  ctx: CanvasRenderingContext2D,
  a: StrokePoint,
  b: StrokePoint,
  width: number,
  fill: string,
  outline: string,
  outlineW: number
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Comic ink outer contour
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = outline;
  ctx.lineWidth = width + outlineW * 2;
  ctx.stroke();

  // Base fill
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = fill;
  ctx.lineWidth = width;
  ctx.stroke();

  // Subtle hand-drawn highlight crease along one side for 3D comic volume
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.beginPath();
  ctx.moveTo(a.x + nx * (width * 0.22), a.y + ny * (width * 0.22));
  ctx.lineTo(b.x + nx * (width * 0.22), b.y + ny * (width * 0.22));
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = Math.max(2, width * 0.22);
  ctx.stroke();
  ctx.restore();
}

function drawCartoonHandWithFingers(
  ctx: CanvasRenderingContext2D,
  elbow: StrokePoint,
  wrist: StrokePoint,
  palmRadius: number,
  spread: number,
  curl: number,
  skinColor: string,
  outlineColor: string,
  outlineW: number
) {
  const dir = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x);
  const palmCenter = {
    x: wrist.x + Math.cos(dir) * (palmRadius * 0.55),
    y: wrist.y + Math.sin(dir) * (palmRadius * 0.55),
  };

  ctx.save();
  // Fingers (4 fingers + thumb) fanned cleanly with spread & curl controls
  const fingerAngles = [-0.85, -0.35, 0.0, 0.35, 0.72];
  const fingerLengths = [0.85, 1.0, 1.15, 1.02, 0.88];
  const fingerScale = (1 - curl * 0.42) * palmRadius * 1.15;

  for (let i = 0; i < fingerAngles.length; i += 1) {
    const ang = dir + fingerAngles[i] * spread;
    const tip = {
      x: palmCenter.x + Math.cos(ang) * fingerLengths[i] * fingerScale,
      y: palmCenter.y + Math.sin(ang) * fingerLengths[i] * fingerScale,
    };
    drawCapsuleBone(ctx, palmCenter, tip, Math.max(4, palmRadius * 0.36), skinColor, outlineColor, outlineW * 0.7);
  }

  // Palm circle
  ctx.fillStyle = skinColor;
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineW;
  ctx.beginPath();
  ctx.arc(palmCenter.x, palmCenter.y, palmRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function getRigJointMap(rig: AnatomyRig): Record<AnatomyJointKey, StrokePoint> {
  return {
    head: { x: rig.headCx, y: rig.headCy },
    neck: rig.neck,
    pelvis: rig.pelvis,
    lShoulder: rig.lShoulder,
    lElbow: rig.lElbow,
    lWrist: rig.lWrist,
    rShoulder: rig.rShoulder,
    rElbow: rig.rElbow,
    rWrist: rig.rWrist,
    lHip: rig.lHip,
    lKnee: rig.lKnee,
    lAnkle: rig.lAnkle,
    rHip: rig.rHip,
    rKnee: rig.rKnee,
    rAnkle: rig.rAnkle,
  };
}

export function hitTestRigJoint(
  rig: AnatomyRig,
  x: number,
  y: number,
  radius = 28
): AnatomyJointKey | null {
  if (!rig.visible || !rig.showJointHandles) return null;
  const map = getRigJointMap(rig);
  const order: AnatomyJointKey[] = [
    'lWrist',
    'rWrist',
    'lElbow',
    'rElbow',
    'lAnkle',
    'rAnkle',
    'lKnee',
    'rKnee',
    'lShoulder',
    'rShoulder',
    'head',
    'neck',
    'pelvis',
  ];
  for (const key of order) {
    const pt = map[key];
    if (Math.hypot(x - pt.x, y - pt.y) <= radius) {
      return key;
    }
  }
  return null;
}

function pointToSegDist(px: number, py: number, a: StrokePoint, b: StrokePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 <= 0.001) return Math.hypot(px - a.x, py - a.y);
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

/** Hit-test anywhere on head, torso, or limbs so user can freely drag or delete any character */
export function hitTestRigBody(rig: AnatomyRig, x: number, y: number): boolean {
  if (!rig.visible) return false;
  const headDist = Math.hypot((x - rig.headCx) / Math.max(18, rig.headRx * 1.15), (y - rig.headCy) / Math.max(18, rig.headRy * 1.2));
  if (headDist <= 1.0) return true;

  const torsoTop = Math.min(rig.lShoulder.y, rig.rShoulder.y) - 12;
  const torsoBot = rig.pelvis.y + 18;
  const halfW = Math.max(rig.shoulderWidth, rig.waistWidth) * 0.56;
  const torsoCx = (rig.neck.x + rig.pelvis.x) * 0.5;
  if (x >= torsoCx - halfW && x <= torsoCx + halfW && y >= torsoTop && y <= torsoBot) {
    return true;
  }

  const limbPairs: [StrokePoint, StrokePoint][] = [
    [rig.lShoulder, rig.lElbow],
    [rig.lElbow, rig.lWrist],
    [rig.rShoulder, rig.rElbow],
    [rig.rElbow, rig.rWrist],
    [rig.lHip, rig.lKnee],
    [rig.lKnee, rig.lAnkle],
    [rig.rHip, rig.rKnee],
    [rig.rKnee, rig.rAnkle],
  ];
  const hitR = Math.max(22, rig.headRx * 0.42);
  for (const [a, b] of limbPairs) {
    if (pointToSegDist(x, y, a, b) <= hitR) return true;
  }
  return false;
}

/** Render the editable Smart Anatomy Cartoon Character onto Canvas */
export function renderAnatomyRig(
  ctx: CanvasRenderingContext2D,
  rig: AnatomyRig,
  options: { forExport: boolean; activeJoint?: AnatomyJointKey | null }
) {
  if (!rig.visible) return;
  const ow = rig.outlineWidth;
  const limbW = Math.max(14, rig.headRx * 0.34);
  const legW = Math.max(18, rig.headRx * 0.42);
  const palmR = Math.max(8, limbW * 0.48);

  ctx.save();

  // 1. Back/Lower Legs + Shoes
  drawCapsuleBone(ctx, rig.lHip, rig.lKnee, legW, rig.pantsColor, rig.outlineColor, ow);
  drawCapsuleBone(ctx, rig.rHip, rig.rKnee, legW, rig.pantsColor, rig.outlineColor, ow);
  drawCapsuleBone(ctx, rig.lKnee, rig.lAnkle, legW * 0.88, rig.pantsColor, rig.outlineColor, ow);
  drawCapsuleBone(ctx, rig.rKnee, rig.rAnkle, legW * 0.88, rig.pantsColor, rig.outlineColor, ow);

  // Comic Shoes with soles & highlights
  for (const [ank, dir] of [
    [rig.lAnkle, -1],
    [rig.rAnkle, 1],
  ] as const) {
    const sx = ank.x + dir * (legW * 0.38);
    const sy = ank.y + legW * 0.34;
    ctx.fillStyle = rig.shoeColor;
    ctx.strokeStyle = rig.outlineColor;
    ctx.lineWidth = ow;
    ctx.beginPath();
    ctx.ellipse(sx, sy, legW * 0.85, legW * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Sole line
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(sx, sy + legW * 0.32, legW * 0.82, legW * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    // Shoe toe shine
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.ellipse(sx + dir * legW * 0.32, sy - legW * 0.12, legW * 0.24, legW * 0.1, dir * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Torso Shirt / Suit Polygon (ShoulderWidth -> WaistWidth with Hand-Drawn Tailoring!)
  const shHalf = Math.hypot(rig.rShoulder.x - rig.lShoulder.x, rig.rShoulder.y - rig.lShoulder.y) * 0.54;
  const waHalf = rig.waistWidth * 0.5;
  const shMidX = (rig.lShoulder.x + rig.rShoulder.x) * 0.5;
  const shMidY = (rig.lShoulder.y + rig.rShoulder.y) * 0.5;
  const outfit = rig.outfitStyle || (rig.hatStyle === 'crown' ? 'suit_tie' : 'casual');

  ctx.fillStyle = rig.shirtColor;
  ctx.strokeStyle = rig.outlineColor;
  ctx.lineWidth = ow;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(rig.lShoulder.x - 5, rig.lShoulder.y - 6);
  ctx.quadraticCurveTo(shMidX, shMidY - 10, rig.rShoulder.x + 5, rig.rShoulder.y - 6);
  ctx.quadraticCurveTo(rig.rShoulder.x + 6, (rig.rShoulder.y + rig.pelvis.y) * 0.5, rig.pelvis.x + waHalf, rig.pelvis.y + 10);
  ctx.quadraticCurveTo(rig.pelvis.x, rig.pelvis.y + 14, rig.pelvis.x - waHalf, rig.pelvis.y + 10);
  ctx.quadraticCurveTo(rig.lShoulder.x - 6, (rig.lShoulder.y + rig.pelvis.y) * 0.5, rig.lShoulder.x - 5, rig.lShoulder.y - 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Outfit Tailoring Details (Suit + Tie, Lab/Judge Coat, Apron, Vest, Belt)
  if (outfit === 'suit_tie' || outfit === 'coat') {
    // Crisp white inner shirt V + lapel lines
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(shMidX - shHalf * 0.28, shMidY - 5);
    ctx.lineTo(shMidX + shHalf * 0.28, shMidY - 5);
    ctx.lineTo(shMidX, shMidY + rig.torsoLen * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rig.outlineColor;
    ctx.lineWidth = Math.max(2, ow * 0.65);
    ctx.stroke();

    if (outfit === 'suit_tie') {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(shMidX - 6, shMidY + 2);
      ctx.lineTo(shMidX + 6, shMidY + 2);
      ctx.lineTo(shMidX + 9, rig.pelvis.y - 16);
      ctx.lineTo(shMidX, rig.pelvis.y - 2);
      ctx.lineTo(shMidX - 9, rig.pelvis.y - 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Pocket & coat buttons
    ctx.fillStyle = '#0F172A';
    for (let b = 0; b < 2; b += 1) {
      ctx.beginPath();
      ctx.arc(shMidX + 10, shMidY + rig.torsoLen * (0.52 + b * 0.16), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (outfit === 'apron') {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = rig.outlineColor;
    ctx.lineWidth = Math.max(2, ow * 0.65);
    ctx.beginPath();
    ctx.roundRect(rig.pelvis.x - waHalf * 0.72, shMidY + rig.torsoLen * 0.16, waHalf * 1.44, rig.torsoLen * 0.75, 8);
    ctx.fill();
    ctx.stroke();
  } else if (outfit === 'vest') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.fillRect(rig.pelvis.x - waHalf * 0.8, shMidY + 8, waHalf * 1.6, rig.torsoLen * 0.65);
  } else {
    // Classic comic collar & shirt pocket
    ctx.strokeStyle = rig.outlineColor;
    ctx.lineWidth = Math.max(2, ow * 0.65);
    ctx.beginPath();
    ctx.arc(shMidX, shMidY - 2, Math.max(12, shHalf * 0.24), 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  }

  // Belt strip with brass buckle
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(rig.pelvis.x - waHalf * 0.96, rig.pelvis.y - 2, waHalf * 1.92, 9);
  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.6;
  ctx.fillRect(rig.pelvis.x - 8, rig.pelvis.y - 3, 16, 11);
  ctx.strokeRect(rig.pelvis.x - 8, rig.pelvis.y - 3, 16, 11);

  // Subtle side ink crosshatching on torso for hand-drawn editorial character feel
  if ((rig.handDrawnWobble ?? 1) > 0) {
    ctx.strokeStyle = 'rgba(15,23,42,0.28)';
    ctx.lineWidth = 1.6;
    for (let h = 0; h < 6; h += 1) {
      const hy = shMidY + 18 + h * (rig.torsoLen * 0.11);
      ctx.beginPath();
      ctx.moveTo(rig.pelvis.x - waHalf * 0.85, hy);
      ctx.lineTo(rig.pelvis.x - waHalf * 0.48, hy - 7);
      ctx.stroke();
    }
  }

  // Collar + Neck
  drawCapsuleBone(
    ctx,
    { x: rig.headCx, y: rig.headCy + rig.headRy * 0.68 },
    rig.neck,
    Math.max(12, shHalf * 0.3),
    rig.skinColor,
    rig.outlineColor,
    ow * 0.85
  );

  // 3. Arms + Articulated Hands/Fingers
  drawCapsuleBone(ctx, rig.lShoulder, rig.lElbow, limbW, rig.shirtColor, rig.outlineColor, ow);
  drawCapsuleBone(ctx, rig.rShoulder, rig.rElbow, limbW, rig.shirtColor, rig.outlineColor, ow);
  drawCapsuleBone(ctx, rig.lElbow, rig.lWrist, limbW * 0.86, rig.skinColor, rig.outlineColor, ow);
  drawCapsuleBone(ctx, rig.rElbow, rig.rWrist, limbW * 0.86, rig.skinColor, rig.outlineColor, ow);

  drawCartoonHandWithFingers(
    ctx,
    rig.lElbow,
    rig.lWrist,
    palmR,
    rig.lFingerSpread,
    rig.lFingerCurl,
    rig.skinColor,
    rig.outlineColor,
    ow
  );
  drawCartoonHandWithFingers(
    ctx,
    rig.rElbow,
    rig.rWrist,
    palmR,
    rig.rFingerSpread,
    rig.rFingerCurl,
    rig.skinColor,
    rig.outlineColor,
    ow
  );

  // 4. Head + Ears + Hair + Smart Facial Proportions (rotated by headTiltDeg)
  ctx.save();
  ctx.translate(rig.headCx, rig.headCy);
  ctx.rotate((rig.headTiltDeg * Math.PI) / 180);

  // Ears with inner hand-drawn curve
  ctx.fillStyle = rig.skinColor;
  ctx.strokeStyle = rig.outlineColor;
  ctx.lineWidth = ow;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * (rig.headRx * 0.98), 4, rig.headRx * 0.19, rig.headRy * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * (rig.headRx * 0.96), 4, rig.headRx * 0.08, 0, Math.PI);
    ctx.stroke();
  }

  // Head Oval + subtle jaw shading
  ctx.fillStyle = rig.skinColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, rig.headRx, rig.headRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm comic cheek blush/contour lines
  ctx.fillStyle = 'rgba(220, 38, 38, 0.12)';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * rig.headRx * 0.56, rig.headRy * 0.22, rig.headRx * 0.16, rig.headRy * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hair Preset
  ctx.fillStyle = rig.hairColor;
  ctx.strokeStyle = rig.outlineColor;
  ctx.lineWidth = ow;
  if (rig.hairStyle === 'short') {
    ctx.beginPath();
    ctx.ellipse(0, -rig.headRy * 0.56, rig.headRx * 1.02, rig.headRy * 0.52, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (rig.hairStyle === 'afro') {
    ctx.beginPath();
    ctx.arc(0, -rig.headRy * 0.42, rig.headRx * 1.24, Math.PI * 0.95, Math.PI * 2.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (rig.hairStyle === 'bob') {
    ctx.beginPath();
    ctx.ellipse(0, -rig.headRy * 0.22, rig.headRx * 1.18, rig.headRy * 0.96, 0, Math.PI * 0.88, Math.PI * 2.12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rig.skinColor;
    ctx.beginPath();
    ctx.ellipse(0, rig.headRy * 0.08, rig.headRx * 0.96, rig.headRy * 0.88, 0, 0, Math.PI);
    ctx.fill();
  } else if (rig.hairStyle === 'spiky') {
    ctx.beginPath();
    ctx.moveTo(-rig.headRx * 0.92, -rig.headRy * 0.35);
    ctx.lineTo(-rig.headRx * 0.55, -rig.headRy * 1.32);
    ctx.lineTo(-rig.headRx * 0.15, -rig.headRy * 0.88);
    ctx.lineTo(rig.headRx * 0.12, -rig.headRy * 1.42);
    ctx.lineTo(rig.headRx * 0.52, -rig.headRy * 0.9);
    ctx.lineTo(rig.headRx * 0.92, -rig.headRy * 1.24);
    ctx.lineTo(rig.headRx * 0.92, -rig.headRy * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (rig.hairStyle === 'bald_sides') {
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * rig.headRx * 0.94, -rig.headRy * 0.2, rig.headRx * 0.18, rig.headRy * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (rig.hairStyle === 'cap') {
    ctx.fillStyle = '#0E2640';
    ctx.beginPath();
    ctx.ellipse(0, -rig.headRy * 0.5, rig.headRx * 1.06, rig.headRy * 0.55, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(rig.headRx * 0.32, -rig.headRy * 0.45, rig.headRx * 0.88, rig.headRy * 0.18, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Facial Feature Coordinates based on Head Proportions
  const eyeY = rig.headRy * rig.eyeYOffset;
  const eyeX = rig.headRx * rig.eyeSpacing;
  const eyeR = Math.max(5, rig.headRx * 0.175 * rig.eyeScale);
  const browMood =
    rig.browMood ||
    (rig.mouthExpr === 'frown' ? 'angry' : rig.mouthExpr === 'o_shape' ? 'surprised' : 'normal');

  // Expressive Eyebrows (varied tilt by mood)
  ctx.strokeStyle = rig.hairColor === '#CBD5E1' ? '#475569' : '#0F172A';
  ctx.lineWidth = Math.max(3.2, ow * 0.88);
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    const innerDip = browMood === 'angry' ? 7 : browMood === 'surprised' ? -8 : browMood === 'worried' ? -5 : 0;
    const outerLift = browMood === 'angry' ? -5 : browMood === 'worried' ? 5 : 0;
    ctx.beginPath();
    ctx.moveTo(s * (eyeX - eyeR * 0.95), eyeY - eyeR * 1.38 + (s === -1 ? outerLift : innerDip));
    ctx.quadraticCurveTo(
      s * eyeX,
      eyeY - eyeR * (browMood === 'surprised' ? 2.05 : 1.72),
      s * (eyeX + eyeR * 0.95),
      eyeY - eyeR * 1.38 + (s === -1 ? innerDip : outerLift)
    );
    ctx.stroke();
  }

  // Eyes (Supports Open / Half-Blink / Closed-Blink for Animation!)
  for (const s of [-1, 1]) {
    const ex = s * eyeX;
    if (rig.blinkState === 'closed') {
      ctx.strokeStyle = rig.outlineColor;
      ctx.lineWidth = Math.max(2.5, ow * 0.75);
      ctx.beginPath();
      ctx.arc(ex, eyeY, eyeR * 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (rig.blinkState === 'half') {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = rig.outlineColor;
      ctx.lineWidth = Math.max(2, ow * 0.65);
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, eyeR, eyeR * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex, eyeY, eyeR * 0.38, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = rig.outlineColor;
      ctx.lineWidth = Math.max(2.2, ow * 0.7);
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, eyeR, eyeR * 1.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex, eyeY + 1, eyeR * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - eyeR * 0.16, eyeY - eyeR * 0.22, eyeR * 0.17, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Beard
  if (rig.facialExtra === 'beard') {
    ctx.fillStyle = rig.hairColor;
    ctx.strokeStyle = rig.outlineColor;
    ctx.lineWidth = Math.max(2, ow * 0.7);
    ctx.beginPath();
    ctx.ellipse(0, rig.headRy * 0.52, rig.headRx * 0.86, rig.headRy * 0.46, 0, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
  }

  // Elder Glasses / Shades / Monocle
  if (rig.glasses || rig.facialExtra === 'shades') {
    const darkShades = rig.facialExtra === 'shades';
    ctx.fillStyle = darkShades ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255,255,255,0.12)';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.8;
    ctx.fillRect(-eyeX - eyeR * 1.28, eyeY - eyeR * 1.05, eyeR * 2.55, eyeR * 2.1);
    ctx.strokeRect(-eyeX - eyeR * 1.28, eyeY - eyeR * 1.05, eyeR * 2.55, eyeR * 2.1);
    ctx.fillRect(eyeX - eyeR * 1.28, eyeY - eyeR * 1.05, eyeR * 2.55, eyeR * 2.1);
    ctx.strokeRect(eyeX - eyeR * 1.28, eyeY - eyeR * 1.05, eyeR * 2.55, eyeR * 2.1);
    ctx.beginPath();
    ctx.moveTo(-eyeX + eyeR * 1.25, eyeY);
    ctx.lineTo(eyeX - eyeR * 1.25, eyeY);
    ctx.stroke();
  } else if (rig.facialExtra === 'monocle') {
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeR * 1.38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(eyeX + eyeR * 1.35, eyeY + 4);
    ctx.lineTo(eyeX + eyeR * 1.55, rig.headRy * 0.82);
    ctx.stroke();
  }

  // Expressive Varied Comic Noses
  const noseY = rig.headRy * rig.noseOffset;
  const noseW = Math.max(7, rig.headRx * 0.14 * rig.noseSize);
  const noseStyle = rig.noseStyle || 'round';
  ctx.fillStyle = rig.skinColor;
  ctx.strokeStyle = rig.outlineColor;
  ctx.lineWidth = Math.max(2.4, ow * 0.68);
  ctx.beginPath();
  if (noseStyle === 'hook') {
    ctx.moveTo(0, noseY - noseW * 0.8);
    ctx.quadraticCurveTo(noseW * 1.35, noseY + noseW * 0.25, -noseW * 0.2, noseY + noseW * 0.65);
    ctx.stroke();
  } else if (noseStyle === 'wide') {
    ctx.ellipse(0, noseY + 2, noseW * 1.2, noseW * 0.72, 0, -0.2 * Math.PI, 1.2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  } else if (noseStyle === 'button') {
    ctx.arc(0, noseY, noseW * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.arc(0, noseY, noseW * 0.82, -0.1 * Math.PI, 1.1 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }

  if (rig.facialExtra === 'mustache') {
    ctx.fillStyle = rig.hairColor;
    ctx.strokeStyle = rig.outlineColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-rig.headRx * 0.22, noseY + rig.headRy * 0.14, rig.headRx * 0.24, rig.headRy * 0.08, -0.15, 0, Math.PI * 2);
    ctx.ellipse(rig.headRx * 0.22, noseY + rig.headRy * 0.14, rig.headRx * 0.24, rig.headRy * 0.08, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Mouth (5 expressions + Grin Teeth for Political/Editorial Cartooning!)
  const mouthY = rig.headRy * rig.mouthOffset;
  const mouthHalf = rig.headRx * rig.mouthWidth;
  ctx.strokeStyle = rig.outlineColor;
  ctx.lineWidth = Math.max(2.5, ow * 0.75);
  if (rig.facialExtra === 'grin_teeth') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 2, mouthHalf * 1.12, rig.headRy * 0.17, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (let t = -2; t <= 2; t += 1) {
      ctx.beginPath();
      ctx.moveTo((t * mouthHalf) / 3, mouthY + 2);
      ctx.lineTo((t * mouthHalf) / 3, mouthY + rig.headRy * 0.18);
      ctx.stroke();
    }
  } else if (rig.mouthExpr === 'smile') {
    ctx.beginPath();
    ctx.moveTo(-mouthHalf, mouthY);
    ctx.quadraticCurveTo(0, mouthY + rig.headRy * 0.24, mouthHalf, mouthY);
    ctx.stroke();
  } else if (rig.mouthExpr === 'frown') {
    ctx.beginPath();
    ctx.moveTo(-mouthHalf, mouthY + 6);
    ctx.quadraticCurveTo(0, mouthY - rig.headRy * 0.18, mouthHalf, mouthY + 6);
    ctx.stroke();
  } else if (rig.mouthExpr === 'open_talk') {
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 4, mouthHalf * 0.88, rig.headRy * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Upper white teeth strip & pink tongue inside open mouth
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-mouthHalf * 0.55, mouthY - rig.headRy * 0.08, mouthHalf * 1.1, rig.headRy * 0.08);
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + rig.headRy * 0.12, mouthHalf * 0.42, rig.headRy * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (rig.mouthExpr === 'o_shape') {
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    ctx.arc(0, mouthY + 5, Math.max(6, mouthHalf * 0.44), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-mouthHalf * 0.8, mouthY + 3);
    ctx.lineTo(mouthHalf * 0.8, mouthY + 3);
    ctx.stroke();
  }

  if (rig.facialExtra === 'sweat_drop') {
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#0369A1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rig.headRx * 0.85, -rig.headRy * 0.45);
    ctx.quadraticCurveTo(rig.headRx * 1.04, -rig.headRy * 0.15, rig.headRx * 0.85, -rig.headRy * 0.08);
    ctx.quadraticCurveTo(rig.headRx * 0.66, -rig.headRy * 0.15, rig.headRx * 0.85, -rig.headRy * 0.45);
    ctx.fill();
    ctx.stroke();
  }

  // Hand-Drawn Ink Crosshatch Accent & Hats/Headwear
  if ((rig.handDrawnWobble ?? 1) > 0) {
    ctx.strokeStyle = rig.outlineColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.6;
    for (let h = -2; h <= 2; h += 1) {
      ctx.beginPath();
      ctx.moveTo(rig.headRx * 0.56, rig.headRy * (0.28 + h * 0.08));
      ctx.lineTo(rig.headRx * 0.86, rig.headRy * (0.18 + h * 0.08));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const hat = rig.hatStyle || 'none';
  if (hat !== 'none') {
    ctx.strokeStyle = rig.outlineColor;
    ctx.lineWidth = Math.max(2.5, ow * 0.85);
    if (hat === 'crown') {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(-rig.headRx * 0.68, -rig.headRy * 0.8);
      ctx.lineTo(-rig.headRx * 0.78, -rig.headRy * 1.48);
      ctx.lineTo(-rig.headRx * 0.32, -rig.headRy * 1.05);
      ctx.lineTo(0, -rig.headRy * 1.62);
      ctx.lineTo(rig.headRx * 0.32, -rig.headRy * 1.05);
      ctx.lineTo(rig.headRx * 0.78, -rig.headRy * 1.48);
      ctx.lineTo(rig.headRx * 0.68, -rig.headRy * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'hard_hat') {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.ellipse(0, -rig.headRy * 0.55, rig.headRx * 1.12, rig.headRy * 0.65, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -rig.headRy * 0.5, rig.headRx * 1.24, rig.headRy * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'grad_cap') {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.moveTo(0, -rig.headRy * 1.48);
      ctx.lineTo(rig.headRx * 1.25, -rig.headRy * 1.05);
      ctx.lineTo(0, -rig.headRy * 0.7);
      ctx.lineTo(-rig.headRx * 1.25, -rig.headRy * 1.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(rig.headRx * 0.95, -rig.headRy * 1.02);
      ctx.lineTo(rig.headRx * 0.98, -rig.headRy * 0.35);
      ctx.stroke();
    } else if (hat === 'kofia') {
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.roundRect(-rig.headRx * 0.76, -rig.headRy * 1.26, rig.headRx * 1.52, rig.headRy * 0.58, 10);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'doctor_mirror') {
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(0, -rig.headRy * 0.72, rig.headRx * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'chef_hat') {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(-rig.headRx * 0.72, -rig.headRy * 1.25, rig.headRx * 1.44, rig.headRy * 0.62, 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-rig.headRx * 0.42, -rig.headRy * 1.4, rig.headRx * 0.38, 0, Math.PI * 2);
      ctx.arc(0, -rig.headRy * 1.52, rig.headRx * 0.44, 0, Math.PI * 2);
      ctx.arc(rig.headRx * 0.42, -rig.headRy * 1.4, rig.headRx * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'headscarf') {
      ctx.fillStyle = rig.shirtColor || '#0E7490';
      ctx.beginPath();
      ctx.ellipse(0, -rig.headRy * 0.15, rig.headRx * 1.2, rig.headRy * 1.08, 0, Math.PI * 0.85, Math.PI * 2.15);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'helmet' || hat === 'cap') {
      ctx.fillStyle = hat === 'helmet' ? '#1D4ED8' : '#0E2640';
      ctx.beginPath();
      ctx.ellipse(0, -rig.headRy * 0.5, rig.headRx * 1.08, rig.headRy * 0.6, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();

  // 5. Interactive Joint Handles & Skeleton Guide (Hidden when Exporting!)
  if (!options.forExport && rig.showJointHandles) {
    ctx.save();
    ctx.strokeStyle = 'rgba(2, 132, 199, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    const bonePairs: [StrokePoint, StrokePoint][] = [
      [{ x: rig.headCx, y: rig.headCy }, rig.neck],
      [rig.neck, rig.pelvis],
      [rig.lShoulder, rig.rShoulder],
      [rig.lShoulder, rig.lElbow],
      [rig.lElbow, rig.lWrist],
      [rig.rShoulder, rig.rElbow],
      [rig.rElbow, rig.rWrist],
      [rig.lHip, rig.lKnee],
      [rig.lKnee, rig.lAnkle],
      [rig.rHip, rig.rKnee],
      [rig.rKnee, rig.rAnkle],
    ];
    for (const [a, b] of bonePairs) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    const joints = getRigJointMap(rig);
    (Object.keys(joints) as AnatomyJointKey[]).forEach((jk) => {
      const pt = joints[jk];
      const isAct = options.activeJoint === jk;
      ctx.fillStyle = isAct ? '#F59E0B' : '#0284C7';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isAct ? 9 : 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
  }

  ctx.restore();
}

export function anatomyRigToSvgFragment(rig: AnatomyRig): string {
  if (!rig.visible) return '';
  const ow = rig.outlineWidth;
  const limbW = Math.max(14, rig.headRx * 0.34);
  const legW = Math.max(18, rig.headRx * 0.42);
  const lines: string[] = [];

  const svgLine = (a: StrokePoint, b: StrokePoint, w: number, col: string) => {
    lines.push(
      `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${rig.outlineColor}" stroke-width="${w + ow * 2}" stroke-linecap="round"/>`
    );
    lines.push(
      `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`
    );
  };

  svgLine(rig.lHip, rig.lKnee, legW, rig.pantsColor);
  svgLine(rig.rHip, rig.rKnee, legW, rig.pantsColor);
  svgLine(rig.lKnee, rig.lAnkle, legW * 0.88, rig.pantsColor);
  svgLine(rig.rKnee, rig.rAnkle, legW * 0.88, rig.pantsColor);

  const waHalf = rig.waistWidth * 0.5;
  lines.push(
    `<polygon points="${(rig.lShoulder.x - 4).toFixed(1)},${(rig.lShoulder.y - 6).toFixed(1)} ${(rig.rShoulder.x + 4).toFixed(1)},${(rig.rShoulder.y - 6).toFixed(1)} ${(rig.pelvis.x + waHalf).toFixed(1)},${(rig.pelvis.y + 8).toFixed(1)} ${(rig.pelvis.x - waHalf).toFixed(1)},${(rig.pelvis.y + 8).toFixed(1)}" fill="${rig.shirtColor}" stroke="${rig.outlineColor}" stroke-width="${ow}" stroke-linejoin="round"/>`
  );

  svgLine(rig.lShoulder, rig.lElbow, limbW, rig.shirtColor);
  svgLine(rig.rShoulder, rig.rElbow, limbW, rig.shirtColor);
  svgLine(rig.lElbow, rig.lWrist, limbW * 0.86, rig.skinColor);
  svgLine(rig.rElbow, rig.rWrist, limbW * 0.86, rig.skinColor);

  lines.push(
    `<ellipse cx="${rig.headCx.toFixed(1)}" cy="${rig.headCy.toFixed(1)}" rx="${rig.headRx.toFixed(1)}" ry="${rig.headRy.toFixed(1)}" transform="rotate(${rig.headTiltDeg.toFixed(1)} ${rig.headCx.toFixed(1)} ${rig.headCy.toFixed(1)})" fill="${rig.skinColor}" stroke="${rig.outlineColor}" stroke-width="${ow}"/>`
  );

  return `<g id="anatomy_rig">\n${lines.join('\n')}\n</g>`;
}

/** Generate Editable Vector Strokes for Non-Human Cartoon Templates (Animal, Car, Building) */
export function buildNonHumanTemplateStrokes(
  templateId: 'animal' | 'car' | 'building',
  canvasW: number,
  canvasH: number,
  layerId = 'ink'
): CartoonVectorStroke[] {
  const cx = canvasW * 0.5;
  const cy = canvasH * 0.56;
  const makeId = (suffix: string) =>
    `tpl_${templateId}_${suffix}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

  if (templateId === 'car') {
    const bw = canvasW * 0.52;
    const bh = canvasH * 0.16;
    const wheelR = Math.min(canvasW, canvasH) * 0.065;
    return [
      {
        id: makeId('cabin'),
        layerId,
        brush: 'ink',
        geometry: 'rect',
        points: buildRectPoints(cx - bw * 0.32, cy - bh * 1.15, cx + bw * 0.24, cy - bh * 0.3),
        color: '#0F172A',
        fillColor: '#BAE6FD',
        size: 6,
        opacity: 1,
        closed: true,
      },
      {
        id: makeId('body'),
        layerId,
        brush: 'ink',
        geometry: 'rect',
        points: buildRectPoints(cx - bw * 0.5, cy - bh * 0.35, cx + bw * 0.5, cy + bh * 0.6),
        color: '#0F172A',
        fillColor: '#EF4444',
        size: 6,
        opacity: 1,
        closed: true,
      },
      {
        id: makeId('wheel_l'),
        layerId,
        brush: 'ink',
        geometry: 'circle',
        points: buildEllipsePoints(cx - bw * 0.3, cy + bh * 0.62, wheelR, wheelR),
        color: '#0F172A',
        fillColor: '#1E293B',
        size: 6,
        opacity: 1,
        closed: true,
      },
      {
        id: makeId('wheel_r'),
        layerId,
        brush: 'ink',
        geometry: 'circle',
        points: buildEllipsePoints(cx + bw * 0.3, cy + bh * 0.62, wheelR, wheelR),
        color: '#0F172A',
        fillColor: '#1E293B',
        size: 6,
        opacity: 1,
        closed: true,
      },
    ];
  }

  if (templateId === 'building') {
    const bw = canvasW * 0.42;
    const bh = canvasH * 0.44;
    const left = cx - bw / 2;
    const right = cx + bw / 2;
    const top = cy - bh * 0.42;
    const bot = cy + bh * 0.58;
    return [
      {
        id: makeId('roof'),
        layerId,
        brush: 'ink',
        geometry: 'triangle',
        points: buildTrianglePoints(left - 24, top - bh * 0.38, right + 24, top),
        color: '#0F172A',
        fillColor: '#B80000',
        size: 6,
        opacity: 1,
        closed: true,
      },
      {
        id: makeId('wall'),
        layerId,
        brush: 'ink',
        geometry: 'rect',
        points: buildRectPoints(left, top, right, bot),
        color: '#0F172A',
        fillColor: '#FEF3C7',
        size: 6,
        opacity: 1,
        closed: true,
      },
      {
        id: makeId('door'),
        layerId,
        brush: 'ink',
        geometry: 'rect',
        points: buildRectPoints(cx - bw * 0.14, bot - bh * 0.36, cx + bw * 0.14, bot),
        color: '#0F172A',
        fillColor: '#9A5B32',
        size: 5,
        opacity: 1,
        closed: true,
      },
      {
        id: makeId('win_l'),
        layerId,
        brush: 'ink',
        geometry: 'rect',
        points: buildRectPoints(left + bw * 0.12, top + bh * 0.18, left + bw * 0.34, top + bh * 0.4),
        color: '#0F172A',
        fillColor: '#7DD3FC',
        size: 5,
        opacity: 1,
        closed: true,
      },
      {
        id: makeId('win_r'),
        layerId,
        brush: 'ink',
        geometry: 'rect',
        points: buildRectPoints(right - bw * 0.34, top + bh * 0.18, right - bw * 0.12, top + bh * 0.4),
        color: '#0F172A',
        fillColor: '#7DD3FC',
        size: 5,
        opacity: 1,
        closed: true,
      },
    ];
  }

  // animal (Editable cartoon lion/cat character)
  const r = Math.min(canvasW, canvasH) * 0.14;
  return [
    {
      id: makeId('body'),
      layerId,
      brush: 'ink',
      geometry: 'ellipse',
      points: buildEllipsePoints(cx, cy + r * 1.15, r * 0.85, r * 1.05),
      color: '#0F172A',
      fillColor: '#F59E0B',
      size: 6,
      opacity: 1,
      closed: true,
    },
    {
      id: makeId('ear_l'),
      layerId,
      brush: 'ink',
      geometry: 'circle',
      points: buildEllipsePoints(cx - r * 0.72, cy - r * 0.82, r * 0.34, r * 0.34),
      color: '#0F172A',
      fillColor: '#D97706',
      size: 6,
      opacity: 1,
      closed: true,
    },
    {
      id: makeId('ear_r'),
      layerId,
      brush: 'ink',
      geometry: 'circle',
      points: buildEllipsePoints(cx + r * 0.72, cy - r * 0.82, r * 0.34, r * 0.34),
      color: '#0F172A',
      fillColor: '#D97706',
      size: 6,
      opacity: 1,
      closed: true,
    },
    {
      id: makeId('head'),
      layerId,
      brush: 'ink',
      geometry: 'circle',
      points: buildEllipsePoints(cx, cy - r * 0.2, r, r * 0.92),
      color: '#0F172A',
      fillColor: '#FBBF24',
      size: 6,
      opacity: 1,
      closed: true,
    },
    {
      id: makeId('eye_l'),
      layerId,
      brush: 'ink',
      geometry: 'circle',
      points: buildEllipsePoints(cx - r * 0.34, cy - r * 0.32, r * 0.14, r * 0.18),
      color: '#0F172A',
      fillColor: '#FFFFFF',
      size: 4,
      opacity: 1,
      closed: true,
    },
    {
      id: makeId('eye_r'),
      layerId,
      brush: 'ink',
      geometry: 'circle',
      points: buildEllipsePoints(cx + r * 0.34, cy - r * 0.32, r * 0.14, r * 0.18),
      color: '#0F172A',
      fillColor: '#FFFFFF',
      size: 4,
      opacity: 1,
      closed: true,
    },
    {
      id: makeId('nose'),
      layerId,
      brush: 'ink',
      geometry: 'triangle',
      points: buildTrianglePoints(cx - r * 0.15, cy - r * 0.12, cx + r * 0.15, cy + r * 0.08),
      color: '#0F172A',
      fillColor: '#7C2D12',
      size: 4,
      opacity: 1,
      closed: true,
    },
  ];
}

/**
 * Render an AnatomyRig onto its own tightly-cropped transparent PNG canvas
 * so 2D -> 3D preserves the exact hand-drawn cartoon look, outfit, hat & face!
 */
export function renderAnatomyRigStandaloneCanvas(rig: AnatomyRig): {
  dataUrl: string;
  minX: number;
  minY: number;
  w: number;
  h: number;
} {
  const pts = [
    { x: rig.headCx - rig.headRx * 1.5, y: rig.headCy - rig.headRy * 1.8 },
    { x: rig.headCx + rig.headRx * 1.5, y: rig.headCy + rig.headRy * 1.2 },
    rig.lShoulder,
    rig.rShoulder,
    rig.lElbow,
    rig.rElbow,
    rig.lWrist,
    rig.rWrist,
    rig.pelvis,
    rig.lKnee,
    rig.rKnee,
    rig.lAnkle,
    rig.rAnkle,
  ];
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
  const pad = 42;
  minX = Math.floor(minX - pad);
  minY = Math.floor(minY - pad);
  const w = Math.max(120, Math.ceil(maxX + pad - minX));
  const h = Math.max(180, Math.ceil(maxY + pad - minY));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.translate(-minX, -minY);
    renderAnatomyRig(ctx, rig, { forExport: true });
  }
  return { dataUrl: c.toDataURL('image/png'), minX, minY, w, h };
}

