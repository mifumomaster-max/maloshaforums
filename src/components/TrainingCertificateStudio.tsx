import React, { useEffect, useMemo, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Award,
  Camera,
  Check,
  Download,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { uploadImageToCloudinary } from '../services/cloudinaryService';
import {
  deleteTrainingCertificate,
  fetchForumMembersDirectory,
  listTrainingCertificates,
  saveTrainingCertificate,
  setCertificateReleaseStatus,
} from '../services/forumService';
import {
  CertificateCourseResult,
  CertificateFormat,
  CertificateOrientation,
  CertificateTheme,
  MemberDirectoryCandidate,
  TrainingCertificateData,
} from '../types';
import { computeGpaAndOverallGrade } from '../utils/noteQuizEngine';
import { SignaturePadInput } from './SignaturePadInput';

export interface CertificatePrefillDraft {
  certificateFormat?: CertificateFormat;
  recipientUid?: string;
  recipientName?: string;
  recipientPhotoUrl?: string;
  indexNumber?: string;
  courseTitle?: string;
  gpaText?: string;
  gradeText?: string;
  courseResults?: CertificateCourseResult[];
  courseDetails?: string;
  hasCarryOverResit?: boolean;
}

interface TrainingCertificateStudioProps {
  ownerUid: string;
  ownerDisplayName?: string;
  onToast: (message: string, kind?: 'success' | 'error') => void;
  prefillDraft?: CertificatePrefillDraft | null;
  onClearPrefill?: () => void;
}

type CertificateFormState = Omit<
  TrainingCertificateData,
  'issuerUid' | 'createdAt' | 'updatedAt'
>;

interface WatermarkOptions {
  showScenic: boolean;
  showGuilloche: boolean;
  showRosette: boolean;
  showCodes: boolean;
  showLogo: boolean;
  strength: 'soft' | 'balanced' | 'bold';
}

interface ThemePalette {
  labelSw: string;
  labelEn: string;
  borderDeep: string;
  borderMid: string;
  borderLight: string;
  primary: string;
  primaryMid: string;
  primaryDark: string;
  secondaryAccent: string;
  gold: string;
  goldLight: string;
  goldDark: string;
  paperCenter: string;
  paperEdge: string;
  cardFill: string;
  watermarkColor: string;
  watermarkSecondary: string;
}

const THEME_PALETTES: Record<CertificateTheme, ThemePalette> = {
  bronze_gold: {
    labelSw: 'Shaba ya Kiofisi & Dhahabu',
    labelEn: 'Heritage Bronze & Archival Cream',
    borderDeep: '#5C3426',
    borderMid: '#8A5742',
    borderLight: '#DFC2B0',
    primary: '#162447',
    primaryMid: '#23396B',
    primaryDark: '#0D1730',
    secondaryAccent: '#8C1D35',
    gold: '#C4922A',
    goldLight: '#F3D88B',
    goldDark: '#7C5610',
    paperCenter: '#FFFDF7',
    paperEdge: '#F5EDE0',
    cardFill: 'rgba(196, 146, 42, 0.055)',
    watermarkColor: 'rgba(22, 36, 71, 1)',
    watermarkSecondary: 'rgba(138, 87, 66, 1)',
  },
  navy_gold: {
    labelSw: 'Samawati Kiofisi & Dhahabu',
    labelEn: 'Diplomatic Navy & Champagne Gold',
    borderDeep: '#0B1F3A',
    borderMid: '#1B3B6F',
    borderLight: '#B4C6E0',
    primary: '#0B1F3A',
    primaryMid: '#1B3B6F',
    primaryDark: '#071426',
    secondaryAccent: '#8C1D35',
    gold: '#B8862D',
    goldLight: '#E8CC82',
    goldDark: '#785513',
    paperCenter: '#FFFDF9',
    paperEdge: '#F4F1EA',
    cardFill: 'rgba(11, 31, 58, 0.035)',
    watermarkColor: 'rgba(11, 31, 58, 1)',
    watermarkSecondary: 'rgba(184, 134, 45, 1)',
  },
  emerald_gold: {
    labelSw: 'Zamaradi Rasmi & Dhahabu',
    labelEn: 'Institutional Emerald & Gold',
    borderDeep: '#06402B',
    borderMid: '#0D6B4A',
    borderLight: '#B2DEC9',
    primary: '#06402B',
    primaryMid: '#0D6B4A',
    primaryDark: '#03291B',
    secondaryAccent: '#0B5563',
    gold: '#B8862D',
    goldLight: '#E8CC82',
    goldDark: '#785513',
    paperCenter: '#FFFDF9',
    paperEdge: '#EFF5F1',
    cardFill: 'rgba(6, 64, 43, 0.035)',
    watermarkColor: 'rgba(6, 64, 43, 1)',
    watermarkSecondary: 'rgba(184, 134, 45, 1)',
  },
  burgundy_gold: {
    labelSw: 'Kansela Burgundy & Dhahabu',
    labelEn: 'Chancellor Burgundy & Platinum Gold',
    borderDeep: '#580F22',
    borderMid: '#831B36',
    borderLight: '#E0B6C0',
    primary: '#580F22',
    primaryMid: '#831B36',
    primaryDark: '#380714',
    secondaryAccent: '#1B365D',
    gold: '#B8862D',
    goldLight: '#E8CC82',
    goldDark: '#785513',
    paperCenter: '#FFFDF9',
    paperEdge: '#F7F0F1',
    cardFill: 'rgba(88, 15, 34, 0.035)',
    watermarkColor: 'rgba(88, 15, 34, 1)',
    watermarkSecondary: 'rgba(184, 134, 45, 1)',
  },
};

function generateSerialNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const c1 = chars[Math.floor(Math.random() * chars.length)];
  const c2 = chars[Math.floor(Math.random() * chars.length)];
  return `CERT-MLF-${year}-${rand}${c1}${c2}`;
}

function getTodayFormatted(): string {
  const now = new Date();
  const months = [
    'Januari',
    'Februari',
    'Machi',
    'Aprili',
    'Mei',
    'Juni',
    'Julai',
    'Agosti',
    'Septemba',
    'Oktoba',
    'Novemba',
    'Desemba',
  ];
  return `${String(now.getDate()).padStart(2, '0')} ${months[now.getMonth()]} ${now.getFullYear()}`;
}

function createDefaultCourseResults(): CertificateCourseResult[] {
  return [
    { id: 'c1', courseName: 'SYSTEM ARCHITECTURE & DESIGN', grade: 'A', remark: 'DISTINCTION' },
    { id: 'c2', courseName: 'DATABASE ENGINEERING & SECURITY', grade: 'A', remark: 'DISTINCTION' },
    { id: 'c3', courseName: 'FRONTEND ENGINEERING (REACT & TS)', grade: 'B+', remark: 'VERY GOOD' },
    { id: 'c4', courseName: 'BACKEND API & CLOUD HOSTING', grade: 'A', remark: 'DISTINCTION' },
    { id: 'c5', courseName: 'UI/UX DESIGN & ACCESSIBILITY', grade: 'B+', remark: 'VERY GOOD' },
    { id: 'c6', courseName: 'CAPSTONE SYSTEM DEPLOYMENT', grade: 'A', remark: 'DISTINCTION' },
  ];
}

function createInitialCertificate(ownerDisplayName = 'Mmiliki wa Malosha'): CertificateFormState {
  const serial = generateSerialNumber();
  const defaultCourses = createDefaultCourseResults();
  const computed = computeGpaAndOverallGrade(defaultCourses);
  return {
    certId: serial,
    serialNumber: serial,
    certificateFormat: 'academic_transcript',
    orientation: 'portrait',
    theme: 'emerald_gold',
    institutionName: 'MALOSHA FORUMS · SYSTEM ACADEMY',
    institutionSubtitle: 'OFFICE OF THE ACADEMIC REGISTRAR · SENATE AUTHORITY · TANZANIA',
    institutionLogoUrl: '',
    kickerText: 'THE UNITED REPUBLIC OF TANZANIA',
    certificateTitle: 'Official Academic Certificate & Transcript',
    certificateSubtitle: 'CONFERRED BY AUTHORITY OF THE ACADEMIC BOARD AND SENATE',
    introLine: 'By the authority of the Academic Senate, this is to certify that',
    recipientUid: '',
    recipientName: 'NEEMA SAMWEL MASAWE',
    recipientPhotoUrl: '',
    indexNumber: `MLF-${new Date().getFullYear()}-0018`,
    completionLine: 'having fulfilled all coursework, level assessments, and final examination requirements at',
    courseTitle: 'DIPLOMA IN FULL-STACK SYSTEM DEVELOPMENT',
    courseDetails:
      'Amekamilisha mafunzo kamili ya vitendo katika kubuni, kutengeneza, na kusimamia mifumo ya kidijitali, hifadhidata na usalama wa mifumo ndani ya saa zote zilizopangwa chini ya Malosha Forums.',
    durationText: 'Saa 120 · Wiki 8',
    gpaText: computed.gpaText,
    gradeText: computed.gradeText,
    courseResults: defaultCourses,
    issueDateText: getTodayFormatted(),
    issueLocation: 'Dar es Salaam, Tanzania',
    signatory1Name: ownerDisplayName || 'Mifumo Master',
    signatory1Title: 'Rector / Principal',
    signatory1SigText: 'Mifumo Master',
    signatory1SigPath:
      'M16 58 C34 16, 68 14, 52 54 C74 40, 108 20, 146 42 C170 56, 206 24, 248 38 M24 68 Q138 54 270 60',
    showSignatory2: true,
    signatory2Name: 'Dk. Amina J. Mwinyi',
    signatory2Title: 'Academic Registrar',
    signatory2SigText: 'A. J. Mwinyi',
    signatory2SigPath: 'M18 52 C42 22, 76 62, 104 34 C132 14, 158 58, 198 32 C226 18, 250 48, 272 34',
    sealText: 'MALOSHA FORUMS · SENATE',
    watermarkText: 'MALOSHA FORUMS · OFFICIAL ACADEMIC RECORD',
    hasCarryOverResit: false,
    isReleasedToStudent: false,
  };
}

function computeCertificateChecksum(cert: CertificateFormState): string {
  const seed = `${cert.serialNumber}|${cert.recipientName}|${cert.courseTitle}|${cert.issueDateText}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i * 7), 0x85ebca6b) >>> 0;
  }
  const p1 = (h1 >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
  const p2 = (h2 >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
  return `VER-${p1}-${p2}`;
}

function buildVerificationMatrix(seed: string, size = 9): boolean[][] {
  let acc = 2166136261;
  const grid: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      const isCornerAnchor =
        (r < 2 && c < 2) ||
        (r < 2 && c >= size - 2) ||
        (r >= size - 2 && c < 2);
      if (isCornerAnchor) {
        row.push(true);
        continue;
      }
      const ch = seed.charCodeAt((r * size + c) % Math.max(1, seed.length));
      acc ^= ch + r * 17 + c * 31;
      acc = Math.imul(acc, 16777619) >>> 0;
      row.push((acc & 1) === 1 || acc % 3 === 0);
    }
    grid.push(row);
  }
  return grid;
}

function loadCorsImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 6500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStarShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points = 5
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = (i * Math.PI) / points - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(rad) * r;
    const y = cy + Math.sin(rad) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function measureTrackedTextWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  trackingPx: number
): number {
  if (!text) return 0;
  if (trackingPx === 0) return ctx.measureText(text).width;
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    total += ctx.measureText(text[i]).width;
    if (i < text.length - 1) total += trackingPx;
  }
  return total;
}

function fillTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  trackingPx: number,
  align: CanvasTextAlign = 'center'
) {
  if (!text) return;
  if (trackingPx === 0) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    return;
  }
  const totalWidth = measureTrackedTextWidth(ctx, text, trackingPx);
  let cursorX =
    align === 'center' ? x - totalWidth / 2 : align === 'right' ? x - totalWidth : x;
  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.fillText(ch, cursorX, y);
    cursorX += ctx.measureText(ch).width + trackingPx;
  }
  ctx.restore();
}

function fitTrackedFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: string,
  family: string,
  startSize: number,
  minSize: number,
  maxWidth: number,
  trackingPx = 0
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (measureTrackedTextWidth(ctx, text, trackingPx) <= maxWidth) {
      return size;
    }
    size -= 2;
  }
  return minSize;
}

/**
 * Executive Security Watermark 1: Fine Banknote Guilloche Mesh + Concentric Spirograph Rosette
 */
function drawGuillocheSecurityMesh(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  primaryStroke: string,
  goldStroke: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();

  // Interlaced horizontal micro-wave guilloche bands
  const rows = 54;
  for (let i = 0; i < rows; i++) {
    const baseY = y0 + (i * h) / (rows - 1);
    ctx.beginPath();
    ctx.strokeStyle = i % 4 === 0 ? goldStroke : primaryStroke;
    ctx.lineWidth = i % 4 === 0 ? 1.05 : 0.85;
    for (let x = x0; x <= x0 + w; x += 20) {
      const wave =
        Math.sin(x * 0.0062 + i * 0.42) * 11 +
        Math.cos(x * 0.0155 - i * 0.28) * 4.5;
      if (x === x0) ctx.moveTo(x, baseY + wave);
      else ctx.lineTo(x, baseY + wave);
    }
    ctx.stroke();
  }

  // Subtle vertical diamond lattice curves in flanks
  for (let c = 0; c < 18; c++) {
    const baseX = x0 + (c * w) / 17;
    ctx.beginPath();
    ctx.strokeStyle = primaryStroke;
    ctx.lineWidth = 0.7;
    for (let y = y0; y <= y0 + h; y += 28) {
      const drift = Math.sin(y * 0.005 + c * 0.6) * 14;
      if (y === y0) ctx.moveTo(baseX + drift, y);
      else ctx.lineTo(baseX + drift, y);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawExecutiveGuillocheRosette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  primaryStroke: string,
  goldStroke: string
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer multi-lobe harmonic guilloche rings (official diploma / banknote style)
  const rings = [
    { r: radius, amp: radius * 0.06, petals: 24, color: goldStroke, lw: 1.8 },
    { r: radius * 0.91, amp: radius * 0.055, petals: 24, color: primaryStroke, lw: 1.4 },
    { r: radius * 0.82, amp: radius * 0.048, petals: 16, color: goldStroke, lw: 1.3 },
    { r: radius * 0.72, amp: radius * 0.04, petals: 32, color: primaryStroke, lw: 1.1 },
  ];

  rings.forEach((ring, rIdx) => {
    ctx.beginPath();
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.lw;
    const steps = 360;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const mod =
        Math.sin(t * ring.petals + rIdx * 0.4) * ring.amp +
        Math.cos(t * (ring.petals / 2)) * (ring.amp * 0.35);
      const rr = ring.r + mod;
      const px = Math.cos(t) * rr;
      const py = Math.sin(t) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  });

  // Radial security sunburst rays
  ctx.strokeStyle = primaryStroke;
  ctx.lineWidth = 0.95;
  for (let s = 0; s < 48; s++) {
    const ang = (s * Math.PI) / 24;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * radius * 0.44, Math.sin(ang) * radius * 0.44);
    ctx.lineTo(Math.cos(ang) * radius * 0.68, Math.sin(ang) * radius * 0.68);
    ctx.stroke();
  }

  // Precision concentric laurel arcs flanking the central rosette
  ctx.fillStyle = goldStroke;
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 13; i++) {
      const ang = Math.PI * 0.66 - i * 0.125;
      const lx = side * Math.sin(ang) * (radius * 1.08);
      const ly = Math.cos(ang) * (radius * 1.08);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(side * (-ang + 0.58));
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 0.058, radius * 0.022, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });

  ctx.restore();
}

/**
 * Ornate Interlocking Circular Rosette Guilloché Diploma Border
 */
function drawSingleRosetteMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  deep: string,
  mid: string,
  light: string
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Scalloped outer rosette body
  ctx.fillStyle = mid;
  ctx.beginPath();
  const lobes = 16;
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const rr = r * (0.91 + 0.09 * Math.cos(a * lobes));
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = deep;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Cream/ivory fine guilloché spirograph loops
  ctx.strokeStyle = light;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const rr = r * (0.64 + 0.16 * Math.sin(a * 8));
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  // Inner dark petal wheel
  ctx.fillStyle = deep;
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const rr = r * (0.36 + 0.12 * Math.cos(a * 8));
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Crisp inner ring & ivory jewel center
  ctx.strokeStyle = 'rgba(255, 250, 240, 0.78)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FFFDF7';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.11, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawOrnateRosetteBorder(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  pal: ThemePalette,
  goldGrad: CanvasGradient
) {
  const outerPad = 24;
  const bandThick = 84;
  const bandMidOffset = outerPad + bandThick / 2;
  const innerFrameEdge = outerPad + bandThick;

  // Base border frame band
  ctx.save();
  ctx.strokeStyle = pal.borderDeep;
  ctx.lineWidth = bandThick;
  ctx.strokeRect(bandMidOffset, bandMidOffset, W - bandMidOffset * 2, H - bandMidOffset * 2);

  // Subtle lighter inner band sheen
  ctx.strokeStyle = pal.borderMid;
  ctx.lineWidth = bandThick - 18;
  ctx.strokeRect(bandMidOffset, bandMidOffset, W - bandMidOffset * 2, H - bandMidOffset * 2);
  ctx.restore();

  // Clip rosette medallions strictly inside the border band
  ctx.save();
  ctx.beginPath();
  ctx.rect(outerPad, outerPad, W - outerPad * 2, H - outerPad * 2);
  ctx.rect(innerFrameEdge, innerFrameEdge, W - innerFrameEdge * 2, H - innerFrameEdge * 2);
  ctx.clip('evenodd');

  const medR = 40;
  const leftCx = bandMidOffset;
  const rightCx = W - bandMidOffset;
  const topCy = bandMidOffset;
  const bottomCy = H - bandMidOffset;

  const hSpan = rightCx - leftCx;
  const hCount = Math.max(12, Math.round(hSpan / 68));
  for (let i = 1; i < hCount; i++) {
    const x = leftCx + (i * hSpan) / hCount;
    drawSingleRosetteMedallion(ctx, x, topCy, medR, pal.borderDeep, pal.borderMid, pal.borderLight);
    drawSingleRosetteMedallion(ctx, x, bottomCy, medR, pal.borderDeep, pal.borderMid, pal.borderLight);
  }

  const vSpan = bottomCy - topCy;
  const vCount = Math.max(12, Math.round(vSpan / 68));
  for (let i = 1; i < vCount; i++) {
    const y = topCy + (i * vSpan) / vCount;
    drawSingleRosetteMedallion(ctx, leftCx, y, medR, pal.borderDeep, pal.borderMid, pal.borderLight);
    drawSingleRosetteMedallion(ctx, rightCx, y, medR, pal.borderDeep, pal.borderMid, pal.borderLight);
  }

  // 4 Corner anchor medallions
  [
    [leftCx, topCy],
    [rightCx, topCy],
    [leftCx, bottomCy],
    [rightCx, bottomCy],
  ].forEach(([cx, cy]) => {
    drawSingleRosetteMedallion(ctx, cx, cy, medR + 6, pal.borderDeep, pal.borderMid, '#FFFDF7');
  });

  ctx.restore();

  // Outer & Inner crisp structural border rules
  ctx.strokeStyle = pal.borderDeep;
  ctx.lineWidth = 3;
  ctx.strokeRect(outerPad, outerPad, W - outerPad * 2, H - outerPad * 2);

  ctx.strokeStyle = pal.borderDeep;
  ctx.lineWidth = 3.2;
  ctx.strokeRect(innerFrameEdge, innerFrameEdge, W - innerFrameEdge * 2, H - innerFrameEdge * 2);

  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 2;
  ctx.strokeRect(innerFrameEdge + 8, innerFrameEdge + 8, W - (innerFrameEdge + 8) * 2, H - (innerFrameEdge + 8) * 2);

  ctx.strokeStyle = 'rgba(22, 36, 71, 0.24)';
  ctx.lineWidth = 1;
  ctx.strokeRect(innerFrameEdge + 15, innerFrameEdge + 15, W - (innerFrameEdge + 15) * 2, H - (innerFrameEdge + 15) * 2);
}

/**
 * Official National Flag of Tanzania (Bendera ya Taifa)
 */
function drawTanzaniaNationalFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  goldGrad: CanvasGradient
) {
  ctx.save();
  // Subtle drop shadow
  ctx.shadowColor = 'rgba(13, 23, 48, 0.16)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRectPath(ctx, x - 3, y - 3, w + 6, h + 6, 4);
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, 2);
  ctx.clip();

  // Official green upper-left field & cobalt-blue lower-right field
  ctx.fillStyle = '#1EB53A';
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = '#00A3DD';
  ctx.beginPath();
  ctx.moveTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();

  // Golden-yellow fimbriation diagonal stripe (bottom-left to top-right)
  const diagSpan = Math.hypot(w, h);
  ctx.strokeStyle = '#FCD116';
  ctx.lineWidth = h * 0.37;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.08, y + h + h * 0.08);
  ctx.lineTo(x + w + w * 0.08, y - h * 0.08);
  ctx.stroke();

  // Black central diagonal band
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = Math.max(8, diagSpan * 0.145);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.08, y + h + h * 0.08);
  ctx.lineTo(x + w + w * 0.08, y - h * 0.08);
  ctx.stroke();

  // Subtle fabric satin sheen
  const sheen = ctx.createLinearGradient(x, y, x + w, y + h * 0.65);
  sheen.addColorStop(0, 'rgba(255,255,255,0.18)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);

  ctx.restore();

  // Crisp gold bezel frame
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 2.6;
  drawRoundedRectPath(ctx, x, y, w, h, 2);
  ctx.stroke();
}

/**
 * Engraved Mount Kilimanjaro, Highland Forests (Misitu) & Platform Text Watermark
 */
function drawKilimanjaroForestWatermark(
  ctx: CanvasRenderingContext2D,
  innerX: number,
  innerY: number,
  innerW: number,
  innerH: number,
  platformText: string,
  pal: ThemePalette,
  wmScale: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(innerX, innerY, innerW, innerH);
  ctx.clip();

  const cx = innerX + innerW / 2;
  const baseLineY = innerY + innerH * 0.72;
  const peakH = innerH * 0.255;
  const mtnW = innerW * 0.92;
  const mtnLeft = cx - mtnW / 2;

  const alphaScale = (a: number) => Math.min(0.24, a * wmScale);

  // Subtle mountain horizon aura
  const skyAura = ctx.createRadialGradient(cx, baseLineY - peakH * 0.55, 40, cx, baseLineY - peakH * 0.2, mtnW * 0.56);
  skyAura.addColorStop(0, `rgba(180, 155, 105, ${alphaScale(0.08).toFixed(3)})`);
  skyAura.addColorStop(1, 'rgba(255, 253, 247, 0)');
  ctx.fillStyle = skyAura;
  ctx.fillRect(innerX, baseLineY - peakH * 1.4, innerW, peakH * 1.8);

  // Distant Shira & Mawenzi silhouette layer
  ctx.fillStyle = pal.watermarkColor.replace(/,\s*1\)$/, `, ${alphaScale(0.055).toFixed(3)})`);
  ctx.beginPath();
  ctx.moveTo(mtnLeft, baseLineY);
  ctx.lineTo(mtnLeft + mtnW * 0.16, baseLineY - peakH * 0.38);
  ctx.lineTo(mtnLeft + mtnW * 0.27, baseLineY - peakH * 0.44);
  ctx.lineTo(mtnLeft + mtnW * 0.42, baseLineY - peakH * 0.85);
  ctx.lineTo(mtnLeft + mtnW * 0.56, baseLineY - peakH * 0.82);
  ctx.lineTo(mtnLeft + mtnW * 0.66, baseLineY - peakH * 0.54);
  // Jagged Mawenzi peak on right
  ctx.lineTo(mtnLeft + mtnW * 0.73, baseLineY - peakH * 0.76);
  ctx.lineTo(mtnLeft + mtnW * 0.77, baseLineY - peakH * 0.66);
  ctx.lineTo(mtnLeft + mtnW * 0.81, baseLineY - peakH * 0.72);
  ctx.lineTo(mtnLeft + mtnW * 0.91, baseLineY - peakH * 0.34);
  ctx.lineTo(mtnLeft + mtnW, baseLineY);
  ctx.closePath();
  ctx.fill();

  // Main Kibo Cone (Uhuru Peak plateau) with subtle engraved ridge shading
  const kiboGrad = ctx.createLinearGradient(cx, baseLineY - peakH, cx, baseLineY);
  kiboGrad.addColorStop(0, pal.watermarkColor.replace(/,\s*1\)$/, `, ${alphaScale(0.115).toFixed(3)})`));
  kiboGrad.addColorStop(0.65, pal.watermarkColor.replace(/,\s*1\)$/, `, ${alphaScale(0.075).toFixed(3)})`));
  kiboGrad.addColorStop(1, pal.watermarkColor.replace(/,\s*1\)$/, `, ${alphaScale(0.025).toFixed(3)})`));

  ctx.fillStyle = kiboGrad;
  ctx.beginPath();
  ctx.moveTo(mtnLeft + mtnW * 0.08, baseLineY);
  ctx.lineTo(mtnLeft + mtnW * 0.24, baseLineY - peakH * 0.32);
  ctx.lineTo(mtnLeft + mtnW * 0.38, baseLineY - peakH * 0.78);
  // Iconic flat-topped volcanic summit of Kibo
  ctx.lineTo(mtnLeft + mtnW * 0.43, baseLineY - peakH * 0.99);
  ctx.lineTo(mtnLeft + mtnW * 0.49, baseLineY - peakH * 1.0);
  ctx.lineTo(mtnLeft + mtnW * 0.55, baseLineY - peakH * 0.96);
  ctx.lineTo(mtnLeft + mtnW * 0.64, baseLineY - peakH * 0.65);
  ctx.lineTo(mtnLeft + mtnW * 0.78, baseLineY - peakH * 0.32);
  ctx.lineTo(mtnLeft + mtnW * 0.92, baseLineY);
  ctx.closePath();
  ctx.fill();

  // Engraved mountain ridge contour lines
  ctx.strokeStyle = pal.watermarkColor.replace(/,\s*1\)$/, `, ${alphaScale(0.09).toFixed(3)})`);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(mtnLeft + mtnW * 0.43, baseLineY - peakH * 0.99);
  ctx.quadraticCurveTo(mtnLeft + mtnW * 0.39, baseLineY - peakH * 0.55, mtnLeft + mtnW * 0.27, baseLineY - peakH * 0.14);
  ctx.moveTo(mtnLeft + mtnW * 0.49, baseLineY - peakH * 1.0);
  ctx.quadraticCurveTo(mtnLeft + mtnW * 0.52, baseLineY - peakH * 0.58, mtnLeft + mtnW * 0.58, baseLineY - peakH * 0.12);
  ctx.moveTo(mtnLeft + mtnW * 0.73, baseLineY - peakH * 0.76);
  ctx.lineTo(mtnLeft + mtnW * 0.74, baseLineY - peakH * 0.38);
  ctx.stroke();

  // Iconic Snow & Glacier Cap on Kibo
  ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.88, 0.65 * wmScale).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(mtnLeft + mtnW * 0.43, baseLineY - peakH * 0.99);
  ctx.lineTo(mtnLeft + mtnW * 0.49, baseLineY - peakH * 1.0);
  ctx.lineTo(mtnLeft + mtnW * 0.55, baseLineY - peakH * 0.96);
  ctx.lineTo(mtnLeft + mtnW * 0.59, baseLineY - peakH * 0.8);
  ctx.lineTo(mtnLeft + mtnW * 0.55, baseLineY - peakH * 0.85);
  ctx.lineTo(mtnLeft + mtnW * 0.51, baseLineY - peakH * 0.76);
  ctx.lineTo(mtnLeft + mtnW * 0.47, baseLineY - peakH * 0.84);
  ctx.lineTo(mtnLeft + mtnW * 0.43, baseLineY - peakH * 0.75);
  ctx.lineTo(mtnLeft + mtnW * 0.39, baseLineY - peakH * 0.84);
  ctx.lineTo(mtnLeft + mtnW * 0.37, baseLineY - peakH * 0.79);
  ctx.closePath();
  ctx.fill();

  // Glacier blue shadow facets
  ctx.strokeStyle = `rgba(120, 165, 208, ${alphaScale(0.24).toFixed(3)})`;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Foothill Forests (Misitu) — Two layered rows of East African conifers & acacia canopies
  const drawConiferTree = (tx: number, ty: number, th: number, fillStr: string) => {
    const tw = th * 0.46;
    ctx.fillStyle = fillStr;
    ctx.beginPath();
    ctx.moveTo(tx, ty - th);
    ctx.lineTo(tx + tw * 0.5, ty - th * 0.52);
    ctx.lineTo(tx + tw * 0.22, ty - th * 0.54);
    ctx.lineTo(tx + tw * 0.68, ty - th * 0.22);
    ctx.lineTo(tx + tw * 0.28, ty - th * 0.24);
    ctx.lineTo(tx + tw * 0.82, ty);
    ctx.lineTo(tx - tw * 0.82, ty);
    ctx.lineTo(tx - tw * 0.28, ty - th * 0.24);
    ctx.lineTo(tx - tw * 0.68, ty - th * 0.22);
    ctx.lineTo(tx - tw * 0.22, ty - th * 0.54);
    ctx.lineTo(tx - tw * 0.5, ty - th * 0.52);
    ctx.closePath();
    ctx.fill();
  };

  const drawSavannaAcacia = (tx: number, ty: number, th: number, fillStr: string) => {
    ctx.fillStyle = fillStr;
    ctx.fillRect(tx - th * 0.04, ty - th * 0.62, th * 0.08, th * 0.62);
    ctx.beginPath();
    ctx.ellipse(tx, ty - th * 0.68, th * 0.62, th * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(tx - th * 0.24, ty - th * 0.58, th * 0.32, th * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  // Back misty treeline
  const backForestFill = `rgba(14, 82, 58, ${alphaScale(0.085).toFixed(3)})`;
  const treeCountBack = 38;
  for (let i = 0; i <= treeCountBack; i++) {
    const tx = innerX + (i * innerW) / treeCountBack;
    const hVar = 46 + ((i * 29) % 34);
    drawConiferTree(tx, baseLineY + 18, hVar, backForestFill);
  }

  // Front lush forest belt + acacia accents
  const frontForestFill = `rgba(10, 68, 46, ${alphaScale(0.115).toFixed(3)})`;
  const treeCountFront = 30;
  for (let i = 0; i <= treeCountFront; i++) {
    const tx = innerX + 18 + (i * (innerW - 36)) / treeCountFront;
    const hVar = 54 + ((i * 37) % 40);
    if (i % 5 === 2) {
      drawSavannaAcacia(tx, baseLineY + 42, hVar * 0.92, frontForestFill);
    } else {
      drawConiferTree(tx, baseLineY + 44, hVar, frontForestFill);
    }
  }

  // Soft valley ground mist under the trees
  const mistGrad = ctx.createLinearGradient(0, baseLineY + 12, 0, baseLineY + 76);
  mistGrad.addColorStop(0, `rgba(10, 68, 46, ${alphaScale(0.075).toFixed(3)})`);
  mistGrad.addColorStop(1, 'rgba(255, 253, 247, 0)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(innerX, baseLineY + 12, innerW, 66);

  // Platform Watermark Text ("Maneno ya Jukwaa") directly above Kibo horizon
  const cleanPlatformWm = (platformText || 'MALOSHA FORUMS · JUKWAA LA MIFUMO').toUpperCase();
  ctx.fillStyle = pal.watermarkColor.replace(/,\s*1\)$/, `, ${alphaScale(0.095).toFixed(3)})`);
  ctx.font = '800 32px "Cinzel", "Playfair Display", Georgia, serif';
  fillTrackedText(ctx, 'MALOSHA FORUMS', cx, baseLineY - peakH * 1.18, 6, 'center');

  ctx.fillStyle = pal.watermarkSecondary.replace(/,\s*1\)$/, `, ${alphaScale(0.095).toFixed(3)})`);
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  fillTrackedText(ctx, cleanPlatformWm, cx, baseLineY - peakH * 1.07, 4, 'center');

  ctx.restore();
}

/**
 * Classic Ornamental Double-Wave Divider (Matching Diploma Title Dividers)
 */
function drawDoubleWaveDivider(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  halfWidth: number,
  strokePrimary: string,
  strokeGold: string
) {
  ctx.save();
  const drawWaveLine = (offsetY: number, lw: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    const steps = 80;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = cx - halfWidth + t * halfWidth * 2;
      const distCenter = Math.abs(t - 0.5) * 2;
      const env = Math.max(0, 1 - distCenter * 1.25);
      const arch = Math.cos((t - 0.5) * Math.PI * 10) * 5.5 * env;
      const centerDip = Math.exp(-Math.pow((t - 0.5) * 8, 2)) * -7;
      const py = y + offsetY + arch + centerDip;
      if (i === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();
  };

  drawWaveLine(-4, 1.8, strokePrimary);
  drawWaveLine(4, 1.2, strokeGold);

  // Tiny center diamond ornament
  ctx.fillStyle = strokeGold;
  ctx.beginPath();
  ctx.moveTo(cx, y - 5);
  ctx.lineTo(cx + 6, y);
  ctx.lineTo(cx, y + 5);
  ctx.lineTo(cx - 6, y);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawInstitutionalCrestCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  primary: string,
  gold: string,
  goldLight: string
) {
  ctx.save();
  ctx.translate(cx, cy);

  const goldGrad = ctx.createLinearGradient(-radius, -radius, radius, radius);
  goldGrad.addColorStop(0, goldLight);
  goldGrad.addColorStop(0.5, gold);
  goldGrad.addColorStop(1, '#785513');

  // Subtle flanking executive laurel sprigs
  ctx.fillStyle = gold;
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 6; i++) {
      const ang = Math.PI * 0.56 - i * 0.22;
      const lx = side * Math.sin(ang) * (radius * 1.18);
      const ly = Math.cos(ang) * (radius * 1.18);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(side * (-ang + 0.55));
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 0.11, radius * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });

  // Outer gold ring + hairline dark ring
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = radius * 0.065;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = primary;
  ctx.lineWidth = radius * 0.035;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.89, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.8, 0, Math.PI * 2);
  ctx.fill();

  // Refined heraldic shield silhouette
  ctx.fillStyle = goldGrad;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.34, -radius * 0.34);
  ctx.lineTo(radius * 0.34, -radius * 0.34);
  ctx.lineTo(radius * 0.31, radius * 0.08);
  ctx.quadraticCurveTo(0, radius * 0.44, 0, radius * 0.44);
  ctx.quadraticCurveTo(0, radius * 0.44, -radius * 0.31, radius * 0.08);
  ctx.closePath();
  ctx.fill();

  // Inner crimson academic shield highlight + open book motif
  ctx.fillStyle = '#9E1B32';
  ctx.beginPath();
  ctx.arc(0, -radius * 0.03, radius * 0.21, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFDF5';
  ctx.beginPath();
  ctx.moveTo(-radius * 0.13, -radius * 0.1);
  ctx.lineTo(0, -radius * 0.07);
  ctx.lineTo(radius * 0.13, -radius * 0.1);
  ctx.lineTo(radius * 0.13, radius * 0.05);
  ctx.lineTo(0, radius * 0.08);
  ctx.lineTo(-radius * 0.13, radius * 0.05);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  drawStarShape(ctx, 0, -radius * 0.53, radius * 0.075, radius * 0.032);
  ctx.fill();

  ctx.restore();
}

function drawGoldFoilSealCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  sealText: string,
  yearText: string,
  primary: string,
  accent: string,
  gold: string,
  goldLight: string
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Flowing Horizontal Twin Ceremonial Ribbons (Classic Accredited Diploma Style)
  [-1, 1].forEach((side) => {
    ctx.save();
    ctx.scale(side, 1);

    // Back ribbon fold (darker depth)
    ctx.fillStyle = '#4A3628';
    ctx.beginPath();
    ctx.moveTo(r * 0.72, -r * 0.12);
    ctx.quadraticCurveTo(r * 1.45, -r * 0.34, r * 2.02, -r * 0.08);
    ctx.lineTo(r * 2.05, r * 0.24);
    ctx.quadraticCurveTo(r * 1.42, -r * 0.02, r * 0.76, r * 0.2);
    ctx.closePath();
    ctx.fill();

    // Front flowing satin tail
    const ribGrad = ctx.createLinearGradient(r * 0.65, 0, r * 2.55, r * 0.75);
    ribGrad.addColorStop(0, '#F6EFE2');
    ribGrad.addColorStop(0.55, '#E2D4BF');
    ribGrad.addColorStop(1, '#9E856B');
    ctx.fillStyle = ribGrad;

    ctx.beginPath();
    ctx.moveTo(r * 0.68, r * 0.05);
    ctx.bezierCurveTo(r * 1.35, -r * 0.28, r * 1.98, r * 0.62, r * 2.52, r * 0.42);
    ctx.lineTo(r * 2.28, r * 0.66);
    ctx.lineTo(r * 2.48, r * 0.88);
    ctx.bezierCurveTo(r * 1.85, r * 0.98, r * 1.38, r * 0.22, r * 0.66, r * 0.42);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#6E523D';
    ctx.lineWidth = r * 0.022;
    ctx.stroke();

    // Fine inner ribbon stripe
    ctx.strokeStyle = gold;
    ctx.lineWidth = r * 0.015;
    ctx.beginPath();
    ctx.moveTo(r * 0.85, r * 0.14);
    ctx.bezierCurveTo(r * 1.45, -r * 0.12, r * 1.88, r * 0.62, r * 2.34, r * 0.56);
    ctx.stroke();

    ctx.restore();
  });

  // Drop shadow under embossed gold medallion
  ctx.save();
  ctx.shadowColor = 'rgba(13, 23, 48, 0.26)';
  ctx.shadowBlur = r * 0.18;
  ctx.shadowOffsetY = r * 0.06;

  const teeth = 40;
  const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.08, 0, 0, r);
  grad.addColorStop(0, '#FFFDF0');
  grad.addColorStop(0.35, goldLight);
  grad.addColorStop(0.76, gold);
  grad.addColorStop(1, '#704E10');

  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const rad = (i * Math.PI) / teeth;
    const radLen = i % 2 === 0 ? r : r * 0.92;
    const x = Math.cos(rad) * radLen;
    const y = Math.sin(rad) * radLen;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Concentric embossed rings
  ctx.strokeStyle = '#63430B';
  ctx.lineWidth = r * 0.025;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.72)';
  ctx.lineWidth = r * 0.018;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle embossed open-book center mark
  ctx.fillStyle = 'rgba(255, 253, 240, 0.55)';
  ctx.beginPath();
  ctx.moveTo(-r * 0.26, -r * 0.14);
  ctx.lineTo(0, -r * 0.08);
  ctx.lineTo(r * 0.26, -r * 0.14);
  ctx.lineTo(r * 0.26, r * 0.16);
  ctx.lineTo(0, r * 0.22);
  ctx.lineTo(-r * 0.26, r * 0.16);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#362305';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(r * 0.125)}px "Plus Jakarta Sans", sans-serif`;
  const parts = (sealText || 'MALOSHA FORUMS').toUpperCase().split('·');
  ctx.fillText((parts[0] || 'MALOSHA FORUMS').trim().slice(0, 18), 0, -r * 0.34);
  ctx.font = `700 ${Math.round(r * 0.22)}px "Playfair Display", Georgia, serif`;
  ctx.fillText(yearText, 0, r * 0.04);
  ctx.font = `700 ${Math.round(r * 0.11)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText((parts[1] || 'TANZANIA').trim().slice(0, 18), 0, r * 0.38);

  // Keep reference to primary/accent cleanly
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(-r * 0.52, 0, r * 0.025, 0, Math.PI * 2);
  ctx.arc(r * 0.52, 0, r * 0.025, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(0, -r * 0.54, r * 0.022, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Prestigious University / College A4 Academic Certificate & Official Transcript Renderer.
 * Architectural border framing, upright Cinzel academic typography, Senate citation,
 * Academic Metric Strip (GPA, Grade, Date, Assessment Scheme), structured Transcript table,
 * Dual Signatories flanking an embossed gold medallion seal with satin ribbons, and QR verification.
 */
function drawAcademicTranscriptCertificateScene(
  ctx: CanvasRenderingContext2D,
  targetCert: CertificateFormState,
  customLogoImg: HTMLImageElement | null,
  recipientPhotoImg: HTMLImageElement | null,
  wmOptions: WatermarkOptions
) {
  const isLand = targetCert.orientation === 'landscape';
  const W = isLand ? 2480 : 1754;
  const H = isLand ? 1754 : 2480;
  const pal = THEME_PALETTES[targetCert.theme] || THEME_PALETTES.emerald_gold;
  const targetChecksum = computeCertificateChecksum(targetCert);
  const targetMatrix = buildVerificationMatrix(
    `${targetCert.serialNumber}:${targetChecksum}:${targetCert.recipientName}`,
    9
  );
  const wmScale = wmOptions.strength === 'bold' ? 1.38 : wmOptions.strength === 'soft' ? 0.65 : 1.0;
  const rgbaFrom = (baseRgbPrefix: string, alpha: number) =>
    baseRgbPrefix.replace(/,\s*1\)$/, `, ${Math.min(0.22, alpha * wmScale).toFixed(3)})`);

  // 1. Archival Vellum Security-Paper Base
  const paperGrad = ctx.createRadialGradient(W / 2, H * 0.45, W * 0.1, W / 2, H / 2, H * 0.8);
  paperGrad.addColorStop(0, pal.paperCenter);
  paperGrad.addColorStop(0.68, pal.paperCenter);
  paperGrad.addColorStop(1, pal.paperEdge);
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle Royal Header Wash inside inner frame
  const outerMargin = 34;
  const innerPad = 62;
  const headerTop = innerPad;
  const headerBandH = isLand ? 290 : 374;

  const goldGrad = ctx.createLinearGradient(0, 0, W, H);
  goldGrad.addColorStop(0, pal.goldDark);
  goldGrad.addColorStop(0.32, pal.goldLight);
  goldGrad.addColorStop(0.68, pal.gold);
  goldGrad.addColorStop(1, pal.goldDark);

  // 2. Fine Security Watermarks (clipped to inner frame)
  ctx.save();
  ctx.beginPath();
  ctx.rect(innerPad, innerPad, W - innerPad * 2, H - innerPad * 2);
  ctx.clip();

  if (wmOptions.showGuilloche) {
    drawGuillocheSecurityMesh(
      ctx,
      innerPad,
      innerPad,
      W - innerPad * 2,
      H - innerPad * 2,
      rgbaFrom(pal.watermarkColor, 0.022),
      rgbaFrom(pal.watermarkSecondary, 0.032)
    );
  }

  if (wmOptions.showScenic) {
    drawKilimanjaroForestWatermark(
      ctx,
      innerPad,
      headerTop + headerBandH,
      W - innerPad * 2,
      H - headerTop - headerBandH - innerPad,
      targetCert.watermarkText,
      pal,
      wmScale * 0.72
    );
  }

  if (wmOptions.showCodes) {
    ctx.save();
    ctx.fillStyle = rgbaFrom(pal.watermarkColor, 0.035);
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.rotate((-24 * Math.PI) / 180);
    const wmCodeLine = `${(targetCert.watermarkText || 'MALOSHA FORUMS').toUpperCase()} · ${targetCert.serialNumber} · ${targetChecksum}`;
    for (let y = -H; y < H * 2; y += 200) {
      for (let x = -W; x < W * 2; x += 1120) {
        ctx.fillText(wmCodeLine, x, y);
      }
    }
    ctx.restore();
  }

  const centerStageY = isLand ? H * 0.56 : H * 0.5;
  if (wmOptions.showRosette) {
    drawExecutiveGuillocheRosette(
      ctx,
      W / 2,
      centerStageY,
      Math.min(W, H) * 0.27,
      rgbaFrom(pal.watermarkColor, 0.045),
      rgbaFrom(pal.watermarkSecondary, 0.06)
    );
  }

  if (wmOptions.showLogo && customLogoImg) {
    ctx.save();
    ctx.translate(W / 2, centerStageY);
    const wmSize = Math.min(W, H) * 0.24;
    ctx.globalAlpha = Math.min(0.11, 0.062 * wmScale);
    ctx.beginPath();
    ctx.arc(0, 0, wmSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(customLogoImg, -wmSize / 2, -wmSize / 2, wmSize, wmSize);
    ctx.restore();
  }
  ctx.restore();

  // 3. ARCHITECTURAL COLLEGIATE FRAME (Deep outer border + woven trim + gold inner rule + corner filigree)
  ctx.strokeStyle = pal.borderDeep;
  ctx.lineWidth = 10;
  ctx.strokeRect(outerMargin, outerMargin, W - outerMargin * 2, H - outerMargin * 2);

  // Subtle woven hairline band between outer and inner rules
  ctx.strokeStyle = pal.borderLight;
  ctx.lineWidth = 2;
  ctx.strokeRect(outerMargin + 13, outerMargin + 13, W - (outerMargin + 13) * 2, H - (outerMargin + 13) * 2);

  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 3.2;
  ctx.strokeRect(innerPad - 4, innerPad - 4, W - (innerPad - 4) * 2, H - (innerPad - 4) * 2);

  ctx.strokeStyle = pal.borderMid;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(innerPad + 3, innerPad + 3, W - (innerPad + 3) * 2, H - (innerPad + 3) * 2);

  // Corner Filigree L-Brackets + Gold Diamond Finials
  const cornerArm = 46;
  const corners: Array<[number, number, number, number]> = [
    [innerPad - 4, innerPad - 4, 1, 1],
    [W - innerPad + 4, innerPad - 4, -1, 1],
    [innerPad - 4, H - innerPad + 4, 1, -1],
    [W - innerPad + 4, H - innerPad + 4, -1, -1],
  ];
  corners.forEach(([cx, cy, sx, sy]) => {
    ctx.save();
    ctx.strokeStyle = pal.borderDeep;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx + sx * cornerArm, cy + sy * 14);
    ctx.lineTo(cx + sx * 14, cy + sy * 14);
    ctx.lineTo(cx + sx * 14, cy + sy * cornerArm);
    ctx.stroke();

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(cx + sx * 14, cy + sy * 4);
    ctx.lineTo(cx + sx * 24, cy + sy * 14);
    ctx.lineTo(cx + sx * 14, cy + sy * 24);
    ctx.lineTo(cx + sx * 4, cy + sy * 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // Top Royal Parchment Tint Band inside Frame
  const topTintGrad = ctx.createLinearGradient(0, innerPad + 4, 0, headerTop + headerBandH);
  topTintGrad.addColorStop(0, pal.cardFill.replace('0.035', '0.09').replace('0.055', '0.10'));
  topTintGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = topTintGrad;
  ctx.fillRect(innerPad + 4, innerPad + 4, W - (innerPad + 4) * 2, headerBandH - 4);

  // Double gold-and-navy divider below header band
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(innerPad + 24, headerTop + headerBandH);
  ctx.lineTo(W - innerPad - 24, headerTop + headerBandH);
  ctx.stroke();

  // 4. UNIVERSITY SENATE HEADER (Left Flag + Centered Crest/Title + Right Passport Photo)
  const contentMarginX = isLand ? 128 : 118;
  const centerX = W / 2;
  const maxContentW = W - contentMarginX * 2;
  ctx.textBaseline = 'middle';

  // Top-Left: Flag + Accreditation Kicker
  const flagW = isLand ? 114 : 122;
  const flagH = Math.round(flagW * 0.64);
  const flagX = contentMarginX;
  const flagY = headerTop + (isLand ? 48 : 66);
  drawTanzaniaNationalFlag(ctx, flagX, flagY, flagW, flagH, goldGrad);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = pal.primaryDark;
  ctx.font = '800 11.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    (targetCert.kickerText || 'THE UNITED REPUBLIC OF TANZANIA').toUpperCase().slice(0, 32),
    flagX,
    flagY + flagH + 22
  );
  ctx.fillStyle = '#475569';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText(`REF: ${targetCert.serialNumber}`, flagX, flagY + flagH + 40);
  ctx.restore();

  // Top-Right: Gold-Matted Student Passport Photo (or Senate Registry Crest Card when absent)
  const photoW = isLand ? 186 : 210;
  const photoH = isLand ? 222 : 254;
  const photoX = W - contentMarginX - photoW;
  const photoY = headerTop + (isLand ? 34 : 52);

  if (recipientPhotoImg) {
    ctx.save();
    ctx.shadowColor = 'rgba(13, 23, 48, 0.18)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(photoX - 8, photoY - 8, photoW + 16, photoH + 16);
    ctx.restore();

    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 3;
    ctx.strokeRect(photoX - 8, photoY - 8, photoW + 16, photoH + 16);
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(photoX - 2, photoY - 2, photoW + 4, photoH + 4);

    ctx.save();
    ctx.beginPath();
    ctx.rect(photoX, photoY, photoW, photoH);
    ctx.clip();
    const scale = Math.max(photoW / recipientPhotoImg.width, photoH / recipientPhotoImg.height);
    const drawW = recipientPhotoImg.width * scale;
    const drawH = recipientPhotoImg.height * scale;
    const drawX = photoX + (photoW - drawW) / 2;
    const drawY = photoY + (photoH - drawH) * 0.22;
    ctx.drawImage(recipientPhotoImg, drawX, drawY, drawW, drawH);
    ctx.restore();
  } else {
    // Symmetric Academic Senate Verification Stamp Card in Top-Right when no passport photo provided
    ctx.save();
    drawRoundedRectPath(ctx, photoX + 18, photoY + 12, photoW - 22, 118, 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    const stampCx = photoX + 18 + (photoW - 22) / 2;
    ctx.fillStyle = pal.primary;
    ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SENATE REGISTRY', stampCx, photoY + 40);
    ctx.fillStyle = pal.goldDark;
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(targetChecksum, stampCx, photoY + 68);
    ctx.fillStyle = '#475569';
    ctx.font = '700 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('VERIFIED TRANSCRIPT', stampCx, photoY + 96);
    ctx.restore();
  }

  // Centered Emblem + Upright Collegiate Institution Name (strictly fitted between flanks)
  const flankReserve = Math.max(flagW, photoW) + 54;
  const centerAvailW = Math.max(460, maxContentW - flankReserve * 2);

  const emblemY = headerTop + (isLand ? 92 : 114);
  const emblemR = isLand ? 58 : 74;
  if (customLogoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, emblemY, emblemR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      customLogoImg,
      centerX - emblemR,
      emblemY - emblemR,
      emblemR * 2,
      emblemR * 2
    );
    ctx.restore();
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(centerX, emblemY, emblemR + 2, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawInstitutionalCrestCanvas(
      ctx,
      centerX,
      emblemY,
      emblemR,
      pal.primary,
      pal.gold,
      pal.goldLight
    );
  }

  const instUpper = (targetCert.institutionName || 'MALOSHA FORUMS · SYSTEM ACADEMY').toUpperCase();
  const instFontSize = fitTrackedFontSize(
    ctx,
    instUpper,
    '800',
    '"Cinzel", "Playfair Display", Georgia, serif',
    isLand ? 38 : 40,
    20,
    centerAvailW + 120,
    1.8
  );
  const instY = emblemY + emblemR + (isLand ? 40 : 48);
  ctx.fillStyle = pal.primaryDark;
  ctx.font = `800 ${instFontSize}px "Cinzel", "Playfair Display", Georgia, serif`;
  fillTrackedText(ctx, instUpper, centerX, instY, 1.8, 'center');

  const subUpper = (
    targetCert.institutionSubtitle.trim() ||
    'OFFICE OF THE ACADEMIC REGISTRAR · SENATE AUTHORITY · TANZANIA'
  ).toUpperCase();
  const subSize = fitTrackedFontSize(
    ctx,
    subUpper,
    '700',
    '"Plus Jakarta Sans", sans-serif',
    13.5,
    9.5,
    centerAvailW + 140,
    1.8
  );
  ctx.fillStyle = pal.secondaryAccent;
  ctx.font = `700 ${subSize}px "Plus Jakarta Sans", sans-serif`;
  fillTrackedText(ctx, subUpper, centerX, instY + (isLand ? 32 : 38), 1.8, 'center');

  // 5. DOCUMENT BANNER HEADING + ORNAMENTAL DOUBLE WAVE DIVIDER
  let cursorY = headerTop + headerBandH + (isLand ? 48 : 66);
  const docTitle = (
    targetCert.certificateTitle || 'Official Academic Certificate & Transcript'
  ).toUpperCase();
  const docTitleSize = fitTrackedFontSize(
    ctx,
    docTitle,
    '800',
    '"Cinzel", "Playfair Display", Georgia, serif',
    isLand ? 36 : 40,
    22,
    maxContentW - 40,
    2.2
  );
  ctx.fillStyle = pal.primaryDark;
  ctx.font = `800 ${docTitleSize}px "Cinzel", "Playfair Display", Georgia, serif`;
  fillTrackedText(ctx, docTitle, centerX, cursorY, 2.2, 'center');

  cursorY += isLand ? 30 : 36;
  drawDoubleWaveDivider(ctx, centerX, cursorY, isLand ? 360 : 320, pal.primary, pal.gold);

  // 6. ACADEMIC SENATE CITATION BLOCK
  cursorY += isLand ? 40 : 50;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  ctx.fillStyle = '#475569';
  ctx.font = `700 ${isLand ? 14 : 15}px "Plus Jakarta Sans", sans-serif`;
  const introUpper = (
    targetCert.introLine || 'BY THE AUTHORITY OF THE ACADEMIC SENATE, THIS IS TO CERTIFY THAT'
  ).toUpperCase();
  fillTrackedText(ctx, introUpper, centerX, cursorY, 1.5, 'center');

  // Candidate Full Name in Regal Cinzel
  cursorY += isLand ? 46 : 58;
  const upperRecipient = (targetCert.recipientName || 'MWANACHAMA WA MALOSHA').toUpperCase();
  const nameSize = fitTrackedFontSize(
    ctx,
    upperRecipient,
    '800',
    '"Cinzel", "Playfair Display", Georgia, serif',
    isLand ? 48 : 54,
    28,
    maxContentW - 60,
    2.4
  );
  ctx.fillStyle = pal.primaryDark;
  ctx.font = `800 ${nameSize}px "Cinzel", "Playfair Display", Georgia, serif`;
  fillTrackedText(ctx, upperRecipient, centerX, cursorY, 2.4, 'center');

  // Engraved Gold Underline Rule under Candidate Name
  const nameLineW = Math.min(maxContentW - 140, Math.max(460, measureTrackedTextWidth(ctx, upperRecipient, 2.4) + 90));
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX - nameLineW / 2, cursorY + (isLand ? 28 : 34));
  ctx.lineTo(centerX + nameLineW / 2, cursorY + (isLand ? 28 : 34));
  ctx.stroke();

  // Registration / Index Number
  cursorY += isLand ? 48 : 58;
  const idxCode = (targetCert.indexNumber || targetCert.serialNumber || 'MLF-0001').toUpperCase();
  ctx.fillStyle = pal.primary;
  ctx.font = `700 ${isLand ? 17 : 19}px "JetBrains Mono", monospace`;
  fillTrackedText(ctx, `INDEX / REGISTRATION NO:  ${idxCode}`, centerX, cursorY, 1.0, 'center');

  // Academic Conferral Prose
  cursorY += isLand ? 38 : 48;
  ctx.fillStyle = '#1E293B';
  ctx.font = `500 ${isLand ? 19 : 21}px "Lora", Georgia, serif`;
  const compProse = `${(targetCert.completionLine || 'having fulfilled all coursework, level assessments, and final examination requirements').trim()} · qualified for the conferral of`;
  const compLines = wrapCanvasText(ctx, compProse, maxContentW - 80).slice(0, 2);
  compLines.forEach((ln, idx) => {
    ctx.fillText(ln, centerX, cursorY + idx * (isLand ? 26 : 30));
  });
  cursorY += compLines.length * (isLand ? 26 : 30);

  // Framed Award / Program Title Banner
  cursorY += isLand ? 28 : 36;
  const awardUpper = (targetCert.courseTitle || 'ACADEMIC TRAINING PROGRAM').toUpperCase();
  const awardBoxH = isLand ? 60 : 72;
  const awardBoxW = Math.min(maxContentW, isLand ? 1480 : 1280);
  const awardBoxX = centerX - awardBoxW / 2;
  const awardBoxY = cursorY - awardBoxH / 2;

  ctx.save();
  drawRoundedRectPath(ctx, awardBoxX, awardBoxY, awardBoxW, awardBoxH, 10);
  ctx.fillStyle = pal.primary;
  ctx.fill();
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();

  const awardSize = fitTrackedFontSize(
    ctx,
    awardUpper,
    '800',
    '"Cinzel", "Playfair Display", Georgia, serif',
    isLand ? 27 : 30,
    16,
    awardBoxW - 60,
    1.5
  );
  ctx.fillStyle = '#FFFDF5';
  ctx.font = `800 ${awardSize}px "Cinzel", "Playfair Display", Georgia, serif`;
  fillTrackedText(ctx, awardUpper, centerX, cursorY + 1, 1.5, 'center');

  // 7. INSTITUTIONAL ACADEMIC METRIC STRIP (4 Equal Framed Boxes: GPA | GRADE | DATE | SCHEME)
  cursorY += awardBoxH / 2 + (isLand ? 26 : 34);
  const courses = Array.isArray(targetCert.courseResults) ? targetCert.courseResults : [];
  const autoComputed = computeGpaAndOverallGrade(courses);
  const gpaDisplay = (targetCert.gpaText || autoComputed.gpaText || '3.75 / 4.0').toUpperCase();
  const gradeDisplay = (targetCert.gradeText || autoComputed.gradeText || 'A (DISTINCTION)').toUpperCase();
  const dateDisplay = (targetCert.issueDateText || getTodayFormatted()).toUpperCase();

  const stripH = isLand ? 78 : 88;
  const stripCols = [
    { label: 'CUMULATIVE GPA', value: gpaDisplay, accent: pal.primary },
    { label: 'OVERALL STANDING', value: gradeDisplay, accent: pal.secondaryAccent },
    { label: 'DATE OF AWARD', value: dateDisplay, accent: pal.primaryDark },
    { label: 'ASSESSMENT SCHEME', value: 'CA 40% + FINAL 60%', accent: pal.primaryDark },
  ];

  ctx.save();
  drawRoundedRectPath(ctx, contentMarginX, cursorY, maxContentW, stripH, 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fill();
  ctx.strokeStyle = pal.borderMid;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const colW = maxContentW / stripCols.length;
  stripCols.forEach((col, i) => {
    const cx = contentMarginX + colW * i + colW / 2;
    if (i > 0) {
      ctx.strokeStyle = pal.borderLight;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(contentMarginX + colW * i, cursorY + 10);
      ctx.lineTo(contentMarginX + colW * i, cursorY + stripH - 10);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748B';
    ctx.font = '800 11.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(col.label, cx, cursorY + (isLand ? 24 : 26));

    const valSize = fitTrackedFontSize(
      ctx,
      col.value,
      '800',
      '"JetBrains Mono", monospace',
      isLand ? 19 : 21,
      12,
      colW - 24,
      0.3
    );
    ctx.fillStyle = col.accent;
    ctx.font = `800 ${valSize}px "JetBrains Mono", monospace`;
    ctx.fillText(col.value, cx, cursorY + (isLand ? 54 : 59));
  });
  ctx.restore();

  // Optional Carry-Over / Supplementary Resit Quality Endorsement Banner
  const hasCarryFlag = Boolean(targetCert.hasCarryOverResit);
  if (hasCarryFlag) {
    const carryY = cursorY + stripH + (isLand ? 12 : 14);
    const carryH = isLand ? 30 : 34;
    ctx.save();
    drawRoundedRectPath(ctx, contentMarginX, carryY, maxContentW, carryH, 6);
    ctx.fillStyle = 'rgba(180, 83, 9, 0.10)';
    ctx.fill();
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#92400E';
    ctx.font = `800 ${isLand ? 12 : 13}px "Plus Jakarta Sans", sans-serif`;
    fillTrackedText(
      ctx,
      'QUALITY ENDORSEMENT: SUPPLEMENTARY / CARRY-OVER EXAM RECORDED · RETAKE PASS STANDING',
      centerX,
      carryY + carryH / 2 + 0.5,
      0.8,
      'center'
    );
    ctx.restore();
  }

  // 8. SCHOLARLY TRANSCRIPT PERFORMANCE TABLE
  const tableTop = cursorY + stripH + (hasCarryFlag ? (isLand ? 54 : 62) : (isLand ? 24 : 32));
  const footerReserveTop = H - (isLand ? 336 : 418);
  const tableHeaderH = isLand ? 48 : 54;

  // Royal Header Bar
  ctx.save();
  drawRoundedRectPath(ctx, contentMarginX, tableTop, maxContentW, tableHeaderH, 6);
  ctx.fillStyle = pal.primary;
  ctx.fill();
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentMarginX, tableTop + tableHeaderH);
  ctx.lineTo(contentMarginX + maxContentW, tableTop + tableHeaderH);
  ctx.stroke();
  ctx.restore();

  const gradeColX = W - contentMarginX - 310;
  const remarkColX = W - contentMarginX - 210;

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFDF5';
  ctx.font = `800 ${isLand ? 15 : 16.5}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('LEVEL / MODULE & ASSESSMENT RECORD', contentMarginX + 24, tableTop + tableHeaderH / 2);
  ctx.fillText('GRADE', gradeColX, tableTop + tableHeaderH / 2);
  ctx.fillText('STANDING', remarkColX, tableTop + tableHeaderH / 2);

  // Rows
  const effectiveCourses: CertificateCourseResult[] =
    courses.length > 0
      ? courses
      : [
          {
            id: 'fallback_1',
            courseName: awardUpper,
            grade: gradeDisplay.split(' ')[0] || 'A',
            remark: 'DISTINCTION',
          },
        ];

  const availableRowsH = Math.max(120, footerReserveTop - (tableTop + tableHeaderH + 46));
  const maxVisibleRows = Math.min(effectiveCourses.length, isLand ? 11 : 15);
  const rowStep = Math.min(
    isLand ? 38 : 44,
    Math.max(25, Math.floor(availableRowsH / Math.max(1, maxVisibleRows)))
  );
  const rowFontSize = rowStep >= 40 ? 18.5 : rowStep >= 32 ? 16 : 14;
  const nameMaxW = Math.max(260, gradeColX - (contentMarginX + 42));

  let rowY = tableTop + tableHeaderH + rowStep * 0.56;
  for (let i = 0; i < maxVisibleRows; i++) {
    const item = effectiveCourses[i];
    const courseUpper = item.courseName.trim().toUpperCase();
    const gradeUpper = (item.grade || 'C').trim().toUpperCase();
    const remarkUpper = (item.remark || 'PASS').trim().toUpperCase().replace(/[()]/g, '');

    ctx.fillStyle = i % 2 === 1 ? 'rgba(15, 23, 42, 0.032)' : 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(contentMarginX, rowY - rowStep / 2, maxContentW, rowStep);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(contentMarginX, rowY + rowStep / 2);
    ctx.lineTo(contentMarginX + maxContentW, rowY + rowStep / 2);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${rowFontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';

    let trimmedName = courseUpper;
    while (trimmedName.length > 10 && ctx.measureText(trimmedName).width > nameMaxW) {
      trimmedName = `${trimmedName.slice(0, -4)}...`;
    }
    ctx.fillText(trimmedName, contentMarginX + 24, rowY);

    ctx.fillStyle = pal.primaryDark;
    ctx.font = `800 ${rowFontSize}px "JetBrains Mono", monospace`;
    ctx.fillText(gradeUpper, gradeColX, rowY);

    ctx.fillStyle = pal.secondaryAccent;
    ctx.font = `700 ${Math.max(12, rowFontSize - 1.5)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(remarkUpper.slice(0, 22), remarkColX, rowY);

    rowY += rowStep;
  }

  // Dignified Double-Rule Transcript Closing Indicator
  const endRuleY = rowY + 8;
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(contentMarginX + 40, endRuleY);
  ctx.lineTo(centerX - 230, endRuleY);
  ctx.moveTo(centerX + 230, endRuleY);
  ctx.lineTo(contentMarginX + maxContentW - 40, endRuleY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = pal.primary;
  ctx.font = '800 12.5px "Plus Jakarta Sans", sans-serif';
  fillTrackedText(
    ctx,
    '— END OF OFFICIAL ACADEMIC TRANSCRIPT —',
    centerX,
    endRuleY + 1,
    1.8,
    'center'
  );

  // 9. FOOTER AUTHORITY BAND: Dual Signatories Flanking Embossed Gold Foil Medallion Seal + Satin Ribbons
  const sigY = H - (isLand ? 228 : 276);
  const drawTranscriptSignatory = (
    sx: number,
    sy: number,
    name: string,
    title: string,
    sigText: string,
    sigPath: string
  ) => {
    if (sigPath.trim()) {
      ctx.save();
      ctx.translate(sx - 130, sy - 92);
      ctx.scale(260 / 300, 74 / 90);
      ctx.strokeStyle = pal.primaryDark;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      try {
        ctx.stroke(new Path2D(sigPath));
      } catch {
        // ignore invalid svg path
      }
      ctx.restore();
    } else if (sigText.trim()) {
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.primaryDark;
      ctx.font = '50px "Great Vibes", cursive';
      ctx.fillText(sigText, sx, sy - 34);
    }

    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sx - 165, sy);
    ctx.lineTo(sx + 165, sy);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = pal.primaryDark;
    ctx.font = '800 16px "Cinzel", "Lora", Georgia, serif';
    ctx.fillText((title || name).toUpperCase(), sx, sy + 24);
    if (name.trim() && title.trim()) {
      ctx.fillStyle = '#475569';
      ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(name.toUpperCase(), sx, sy + 46);
    }
  };

  drawTranscriptSignatory(
    contentMarginX + 190,
    sigY,
    targetCert.signatory1Name,
    targetCert.signatory1Title || 'Rector / Principal',
    targetCert.signatory1SigText,
    targetCert.signatory1SigPath
  );

  // Embossed Gold Medallion Seal with Flowing Ribbons Centered Between Signatories
  const sealYear = new Date().getFullYear().toString();
  drawGoldFoilSealCanvas(
    ctx,
    centerX,
    sigY - 12,
    isLand ? 78 : 88,
    targetCert.sealText || 'MALOSHA FORUMS · SENATE',
    sealYear,
    pal.primary,
    pal.secondaryAccent,
    pal.gold,
    pal.goldLight
  );

  if (targetCert.showSignatory2 && targetCert.signatory2Name.trim()) {
    drawTranscriptSignatory(
      W - contentMarginX - 190,
      sigY,
      targetCert.signatory2Name,
      targetCert.signatory2Title || 'Academic Registrar',
      targetCert.signatory2SigText,
      targetCert.signatory2SigPath
    );
  } else {
    drawTranscriptSignatory(
      W - contentMarginX - 190,
      sigY,
      'ACADEMIC SENATE',
      'ACADEMIC REGISTRAR',
      '',
      ''
    );
  }

  // Bottom Verification & Security Strip inside Inner Frame
  const bottomStripY = H - (isLand ? 132 : 148);
  ctx.strokeStyle = pal.borderLight;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(contentMarginX, bottomStripY - 18);
  ctx.lineTo(W - contentMarginX, bottomStripY - 18);
  ctx.stroke();

  // Bottom-Left: Verification QR Matrix + Checksum + Location
  const qrCell = 4.6;
  const qrTop = bottomStripY - 4;
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(contentMarginX - 4, qrTop - 4, qrCell * 9 + 8, qrCell * 9 + 8);
  ctx.strokeStyle = pal.borderMid;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(contentMarginX - 4, qrTop - 4, qrCell * 9 + 8, qrCell * 9 + 8);
  ctx.fillStyle = pal.primary;
  targetMatrix.forEach((row, r) => {
    row.forEach((on, c) => {
      if (on) ctx.fillRect(contentMarginX + c * qrCell, qrTop + r * qrCell, qrCell - 0.5, qrCell - 0.5);
    });
  });
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = pal.primaryDark;
  ctx.font = '800 12px "JetBrains Mono", monospace';
  ctx.fillText(targetChecksum, contentMarginX + qrCell * 9 + 14, qrTop + 14);
  ctx.fillStyle = '#475569';
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText((targetCert.issueLocation || 'DAR ES SALAAM, TZ').toUpperCase(), contentMarginX + qrCell * 9 + 14, qrTop + 34);

  // Bottom-Center: Official Security Notice
  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.font = '600 12px "Lora", Georgia, serif';
  ctx.fillText(
    'Issued by authority of the Senate on archival security paper. Any unauthorized alteration invalidates this record.',
    centerX,
    qrTop + 14
  );
  ctx.fillStyle = '#64748B';
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'Verify institutional seal, cryptographic checksum & serial registry via Malosha Forums.',
    centerX,
    qrTop + 34
  );

  // Bottom-Right: Official Serial Badge
  ctx.textAlign = 'right';
  ctx.fillStyle = pal.primary;
  ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('OFFICIAL REGISTRY SERIAL', W - contentMarginX, qrTop + 12);
  ctx.fillStyle = pal.primaryDark;
  ctx.font = '800 19px "JetBrains Mono", monospace';
  ctx.fillText(targetCert.serialNumber, W - contentMarginX, qrTop + 34);
}

/**
 * Unified canonical A4 renderer shared 1:1 by:
 * - Live interactive preview canvas (defaulting to Executive Portrait A4: 210x297mm)
 * - Full-res 300 DPI A4 PDF generator (jsPDF)
 * - Full-res 300 DPI PNG image download
 */
function drawCertificateScene(
  ctx: CanvasRenderingContext2D,
  targetCert: CertificateFormState,
  customLogoImg: HTMLImageElement | null,
  wmOptions: WatermarkOptions,
  recipientPhotoImg: HTMLImageElement | null = null
) {
  const format: CertificateFormat =
    targetCert.certificateFormat === 'academic_transcript' ||
    (!targetCert.certificateFormat && Array.isArray(targetCert.courseResults) && targetCert.courseResults.length > 0)
      ? 'academic_transcript'
      : 'executive_diploma';

  if (format === 'academic_transcript') {
    drawAcademicTranscriptCertificateScene(
      ctx,
      targetCert,
      customLogoImg,
      recipientPhotoImg,
      wmOptions
    );
    return;
  }
  const isLand = targetCert.orientation === 'landscape';
  const W = isLand ? 2480 : 1754;
  const H = isLand ? 1754 : 2480;
  const pal = THEME_PALETTES[targetCert.theme] || THEME_PALETTES.bronze_gold;
  const targetChecksum = computeCertificateChecksum(targetCert);
  const targetMatrix = buildVerificationMatrix(
    `${targetCert.serialNumber}:${targetChecksum}:${targetCert.recipientName}`,
    9
  );
  const wmScale = wmOptions.strength === 'bold' ? 1.38 : wmOptions.strength === 'soft' ? 0.65 : 1.0;

  const rgbaFrom = (baseRgbPrefix: string, alpha: number) =>
    baseRgbPrefix.replace(/,\s*1\)$/, `, ${Math.min(0.2, alpha * wmScale).toFixed(3)})`);

  // 1. Warm Archival Parchment Surface
  const paperGrad = ctx.createRadialGradient(W / 2, H * 0.44, W * 0.08, W / 2, H / 2, H * 0.72);
  paperGrad.addColorStop(0, pal.paperCenter);
  paperGrad.addColorStop(0.68, pal.paperCenter);
  paperGrad.addColorStop(1, pal.paperEdge);
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, W, H);

  const innerPad = 126;
  const innerX = innerPad;
  const innerY = innerPad;
  const innerW = W - innerPad * 2;
  const innerH = H - innerPad * 2;

  // 2. SECURITY & SCENIC WATERMARK LAYERS (Mount Kilimanjaro, Misitu, Platform Words, Guilloché, Rosette)
  ctx.save();
  ctx.beginPath();
  ctx.rect(innerX, innerY, innerW, innerH);
  ctx.clip();

  if (wmOptions.showGuilloche) {
    drawGuillocheSecurityMesh(
      ctx,
      innerX,
      innerY,
      innerW,
      innerH,
      rgbaFrom(pal.watermarkColor, 0.024),
      rgbaFrom(pal.watermarkSecondary, 0.036)
    );
  }

  if (wmOptions.showScenic) {
    drawKilimanjaroForestWatermark(
      ctx,
      innerX,
      innerY,
      innerW,
      innerH,
      targetCert.watermarkText,
      pal,
      wmScale
    );
  }

  if (wmOptions.showCodes) {
    ctx.save();
    ctx.fillStyle = rgbaFrom(pal.watermarkColor, 0.044);
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.rotate((-26 * Math.PI) / 180);
    const wmCodeLine = `${(targetCert.watermarkText || 'MALOSHA FORUMS · JUKWAA LA MIFUMO').toUpperCase()}  ·  ${targetCert.serialNumber}  ·  ${targetChecksum}`;
    for (let y = -H; y < H * 2; y += 190) {
      for (let x = -W; x < W * 2; x += 1080) {
        ctx.fillText(wmCodeLine, x, y);
      }
    }
    ctx.restore();
  }

  const centerStageY = isLand ? H * 0.52 : H * 0.49;
  if (wmOptions.showRosette) {
    drawExecutiveGuillocheRosette(
      ctx,
      W / 2,
      centerStageY,
      Math.min(W, H) * 0.24,
      rgbaFrom(pal.watermarkColor, 0.048),
      rgbaFrom(pal.watermarkSecondary, 0.062)
    );
  }

  if (wmOptions.showLogo && customLogoImg) {
    ctx.save();
    ctx.translate(W / 2, centerStageY);
    const wmSize = Math.min(W, H) * 0.22;
    ctx.globalAlpha = Math.min(0.14, 0.075 * wmScale);
    ctx.beginPath();
    ctx.arc(0, 0, wmSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(customLogoImg, -wmSize / 2, -wmSize / 2, wmSize, wmSize);
    ctx.restore();
  }

  ctx.restore(); // end watermark clip

  // 3. ORNATE ROSETTE GUILLOCHÉ DIPLOMA BORDER
  const goldGrad = ctx.createLinearGradient(0, 0, W, H);
  goldGrad.addColorStop(0, pal.goldDark);
  goldGrad.addColorStop(0.28, pal.goldLight);
  goldGrad.addColorStop(0.5, pal.gold);
  goldGrad.addColorStop(0.72, pal.goldLight);
  goldGrad.addColorStop(1, pal.goldDark);

  drawOrnateRosetteBorder(ctx, W, H, pal, goldGrad);

  // 4. FRONT TOP CONTACTS + TANZANIAN NATIONAL FLAGS & CREST HEADER
  const centerX = W / 2;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.primary;
  ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('info@maloshaforums.com', innerX + 34, innerY + 38);
  ctx.textAlign = 'right';
  ctx.fillText('www.maloshaforums.com', W - innerX - 34, innerY + 38);

  let headY = isLand ? 228 : 262;
  const crestRadius = isLand ? 58 : 70;
  const flagW = isLand ? 132 : 148;
  const flagH = Math.round(flagW * 0.66);
  const flagOffset = crestRadius + (isLand ? 128 : 138);

  // Left & Right Tanzanian National Flags (Bendera ya Taifa) on Front Header
  drawTanzaniaNationalFlag(
    ctx,
    centerX - flagOffset - flagW / 2,
    headY - flagH / 2,
    flagW,
    flagH,
    goldGrad
  );
  drawTanzaniaNationalFlag(
    ctx,
    centerX + flagOffset - flagW / 2,
    headY - flagH / 2,
    flagW,
    flagH,
    goldGrad
  );

  // Subtle gold connecting hairlines between Flags and Center Crest
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX - flagOffset + flagW / 2 + 12, headY);
  ctx.lineTo(centerX - crestRadius - 14, headY);
  ctx.moveTo(centerX + crestRadius + 14, headY);
  ctx.lineTo(centerX + flagOffset - flagW / 2 - 12, headY);
  ctx.stroke();

  if (customLogoImg) {
    const logoSize = crestRadius * 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, headY, logoSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      customLogoImg,
      centerX - logoSize / 2,
      headY - logoSize / 2,
      logoSize,
      logoSize
    );
    ctx.restore();
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(centerX, headY, logoSize / 2 + 4, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawInstitutionalCrestCanvas(
      ctx,
      centerX,
      headY,
      crestRadius,
      pal.primary,
      pal.gold,
      pal.goldLight
    );
  }

  // Prominent Front National Text: "THE UNITED REPUBLIC OF TANZANIA"
  headY += isLand ? 84 : 102;
  const nationUpper = (targetCert.kickerText || 'THE UNITED REPUBLIC OF TANZANIA').toUpperCase();
  const nationSize = fitTrackedFontSize(
    ctx,
    nationUpper,
    '800',
    '"Cinzel", "Playfair Display", Georgia, serif',
    isLand ? 24 : 26,
    15,
    W - 360,
    3.6
  );
  ctx.fillStyle = pal.goldDark;
  ctx.font = `800 ${nationSize}px "Cinzel", "Playfair Display", Georgia, serif`;
  fillTrackedText(ctx, nationUpper, centerX, headY, 3.6, 'center');

  // Issuing Institution Name
  headY += isLand ? 46 : 56;
  ctx.fillStyle = pal.primaryDark;
  const instText = targetCert.institutionName || 'MALOSHA FORUMS · SYSTEM ACADEMY';
  const instSize = fitTrackedFontSize(
    ctx,
    instText,
    '700',
    '"Playfair Display", Georgia, serif',
    isLand ? 42 : 44,
    24,
    W - 320,
    1.2
  );
  ctx.font = `700 ${instSize}px "Playfair Display", Georgia, serif`;
  fillTrackedText(ctx, instText, centerX, headY, 1.2, 'center');

  // Institution Subtitle
  headY += isLand ? 34 : 42;
  ctx.fillStyle = '#334155';
  const subInstText = targetCert.institutionSubtitle;
  const subInstSize = fitTrackedFontSize(
    ctx,
    subInstText,
    '700',
    '"Plus Jakarta Sans", sans-serif',
    isLand ? 16 : 16,
    12,
    W - 320,
    1.4
  );
  ctx.font = `700 ${subInstSize}px "Plus Jakarta Sans", sans-serif`;
  fillTrackedText(ctx, subInstText, centerX, headY, 1.4, 'center');

  // Double-Wave Ornamental Divider + Certificate Heading (Classic Diploma Frame)
  headY += isLand ? 40 : 50;
  const waveHalfW = Math.min(isLand ? 520 : 420, W * 0.28);
  drawDoubleWaveDivider(ctx, centerX, headY, waveHalfW, pal.primary, pal.gold);

  headY += isLand ? 48 : 60;
  ctx.fillStyle = pal.primaryDark;
  const mainTitleText = targetCert.certificateTitle || 'Cheti cha Kuhitimu';
  const mainTitleSize = fitTrackedFontSize(
    ctx,
    mainTitleText,
    '700',
    '"Playfair Display", Georgia, serif',
    isLand ? 62 : 62,
    36,
    W - 320,
    0.8
  );
  ctx.font = `700 ${mainTitleSize}px "Playfair Display", Georgia, serif`;
  fillTrackedText(ctx, mainTitleText, centerX, headY, 0.8, 'center');

  if (targetCert.certificateSubtitle.trim()) {
    headY += isLand ? 40 : 46;
    ctx.fillStyle = pal.goldDark;
    const certSubUpper = targetCert.certificateSubtitle.toUpperCase();
    const certSubSize = fitTrackedFontSize(
      ctx,
      certSubUpper,
      '700',
      '"Cormorant Garamond", Georgia, serif',
      isLand ? 22 : 22,
      14,
      W - 320,
      3.2
    );
    ctx.font = `700 ${certSubSize}px "Cormorant Garamond", Georgia, serif`;
    fillTrackedText(ctx, certSubUpper, centerX, headY, 3.2, 'center');
  }

  headY += isLand ? 34 : 42;
  drawDoubleWaveDivider(ctx, centerX, headY, waveHalfW, pal.primary, pal.gold);

  const headerBottomY = headY + 18;
  const hasTwoSigs = Boolean(targetCert.showSignatory2 && targetCert.signatory2Name.trim());
  const footerReserve = isLand
    ? hasTwoSigs
      ? 380
      : 325
    : hasTwoSigs
      ? 520
      : 420;
  const bodyBottomLimit = H - footerReserve;

  // 5. MIDDLE CITATION, COURSE YA KUJIFUNZA KUTENGENEZA MFUMO & HOURS DETAILS
  const recName = (targetCert.recipientName || 'MWANACHAMA WA MALOSHA').toUpperCase();
  const recFontSize = fitTrackedFontSize(
    ctx,
    recName,
    '700',
    '"Playfair Display", Georgia, serif',
    isLand ? 58 : 58,
    34,
    W - 340,
    1.2
  );

  ctx.font = `700 ${isLand ? 34 : 36}px "Cinzel", "Playfair Display", Georgia, serif`;
  const courseLines = wrapCanvasText(ctx, targetCert.courseTitle, W - 400).slice(0, 3);

  ctx.font = `500 ${isLand ? 22 : 24}px "Lora", Georgia, serif`;
  const detailLines = targetCert.courseDetails.trim()
    ? wrapCanvasText(ctx, targetCert.courseDetails, W - 430).slice(0, 5)
    : [];

  const introH = 34;
  const gap1 = isLand ? 42 : 70;
  const nameH = recFontSize + 20;
  const gap2 = isLand ? 44 : 70;
  const compH = 32;
  const gap3 = isLand ? 24 : 36;
  const courseLineH = isLand ? 44 : 48;
  const coursePad = isLand ? 18 : 24;
  const courseBoxH = courseLines.length * courseLineH + coursePad * 2;
  const gap4 = detailLines.length > 0 ? (isLand ? 26 : 42) : 0;
  const detailLineH = isLand ? 32 : 38;
  const detailsH = detailLines.length > 0 ? detailLines.length * detailLineH : 0;
  const metaLineGap = isLand ? 28 : 42;
  const metaLineH = 34;

  const totalMidH =
    introH +
    gap1 +
    nameH +
    gap2 +
    compH +
    gap3 +
    courseBoxH +
    gap4 +
    detailsH +
    metaLineGap +
    metaLineH;
  const midStart = headerBottomY + Math.max(18, (bodyBottomLimit - headerBottomY - totalMidH) / 2);

  let cy = midStart + introH / 2;
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.font = `600 ${isLand ? 26 : 28}px "Lora", Georgia, serif`;
  ctx.fillText(targetCert.introLine, centerX, cy);

  // Recipient Name + Clean Gold Hairline Rule
  cy += gap1 + recFontSize * 0.34;
  ctx.fillStyle = pal.primaryDark;
  ctx.font = `700 ${recFontSize}px "Playfair Display", Georgia, serif`;
  fillTrackedText(ctx, recName, centerX, cy, 1.2, 'center');

  const nameLineY = cy + recFontSize * 0.56;
  ctx.font = `700 ${recFontSize}px "Playfair Display", Georgia, serif`;
  const recMeasured = measureTrackedTextWidth(ctx, recName, 1.2);
  const nameW = Math.min(W - 360, Math.max(540, recMeasured + 110));

  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(centerX - nameW / 2, nameLineY);
  ctx.lineTo(centerX + nameW / 2, nameLineY);
  ctx.stroke();

  // Completion Line
  cy = nameLineY + gap2;
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.font = `italic 600 ${isLand ? 28 : 30}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText(targetCert.completionLine, centerX, cy);

  // Highlighted Course Title Banner (Subtle Archival Frame)
  const courseBoxTop = cy + gap3;
  const courseBoxW = Math.min(W - 340, isLand ? 1600 : 1220);
  ctx.save();
  ctx.fillStyle = 'rgba(255, 253, 247, 0.72)';
  drawRoundedRectPath(ctx, centerX - courseBoxW / 2, courseBoxTop, courseBoxW, courseBoxH, 8);
  ctx.fill();
  ctx.fillStyle = pal.cardFill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(184, 134, 45, 0.52)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = pal.primary;
  ctx.font = `700 ${isLand ? 34 : 36}px "Cinzel", "Playfair Display", Georgia, serif`;
  courseLines.forEach((line, idx) => {
    ctx.fillText(line, centerX, courseBoxTop + coursePad + courseLineH / 2 + idx * courseLineH);
  });

  // Course Details & Hours Prose
  let afterDetailsY = courseBoxTop + courseBoxH;
  if (detailLines.length > 0) {
    const dy = courseBoxTop + courseBoxH + gap4 + 8;
    ctx.fillStyle = '#1E293B';
    ctx.font = `500 ${isLand ? 22 : 24}px "Lora", Georgia, serif`;
    detailLines.forEach((line, idx) => {
      ctx.fillText(line, centerX, dy + idx * detailLineH);
    });
    afterDetailsY = dy + (detailLines.length - 1) * detailLineH + 14;
  }

  // Clean Unboxed Typographic Metadata Strip (Duration / Hours, Grade, Location)
  const metaParts = [
    targetCert.durationText.trim() ? `Muda wa Kufuzu: ${targetCert.durationText.trim()}` : '',
    targetCert.gradeText.trim() ? `Daraja: ${targetCert.gradeText.trim()}` : '',
    targetCert.hasCarryOverResit ? 'Hali: Alirudia Mtihani (Carry-Over / Resit)' : '',
    targetCert.issueLocation.trim() ? `Mahali: ${targetCert.issueLocation.trim()}` : '',
  ].filter(Boolean);

  if (metaParts.length > 0) {
    const metaStripY = afterDetailsY + metaLineGap;
    ctx.fillStyle = pal.primaryMid;
    ctx.font = `700 ${isLand ? 19 : 20}px "Plus Jakarta Sans", sans-serif`;
    const metaText = metaParts.join('   ·   ');
    const fittedMetaSize = fitTrackedFontSize(
      ctx,
      metaText,
      '700',
      '"Plus Jakarta Sans", sans-serif',
      isLand ? 19 : 20,
      13,
      W - 340,
      0.5
    );
    ctx.font = `700 ${fittedMetaSize}px "Plus Jakarta Sans", sans-serif`;
    fillTrackedText(ctx, metaText, centerX, metaStripY, 0.5, 'center');
  }

  // 6. BOTTOM CEREMONIAL FOOTER (Matching Reference Diploma: Date/Serial Left, Flowing Ribbon Seal Center, Authorized Signature Right)
  const yearMatch = targetCert.issueDateText.match(/\b(20\d{2})\b/);
  const sealYear = yearMatch ? yearMatch[1] : String(new Date().getFullYear());

  const drawSignatoryAt = (
    sx: number,
    sy: number,
    name: string,
    title: string,
    sigText: string,
    sigPath: string
  ) => {
    if (sigPath.trim()) {
      ctx.save();
      ctx.translate(sx - 140, sy - 92);
      ctx.scale(280 / 300, 78 / 90);
      ctx.strokeStyle = pal.primaryDark;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      try {
        ctx.stroke(new Path2D(sigPath));
      } catch {
        // ignore invalid svg path
      }
      ctx.restore();
    } else if (sigText.trim()) {
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.primaryDark;
      ctx.font = '58px "Great Vibes", cursive';
      ctx.fillText(sigText, sx, sy - 34);
    }

    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - 175, sy);
    ctx.lineTo(sx + 175, sy);
    ctx.stroke();

    ctx.fillStyle = pal.primaryDark;
    const upperSigName = name.toUpperCase();
    const sigNameSize = fitTrackedFontSize(
      ctx,
      upperSigName,
      '800',
      '"Plus Jakarta Sans", sans-serif',
      18,
      13,
      360,
      0.8
    );
    ctx.font = `800 ${sigNameSize}px "Plus Jakarta Sans", sans-serif`;
    fillTrackedText(ctx, upperSigName, sx, sy + 28, 0.8, 'center');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#475569';
    ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(title, sx, sy + 54);
  };

  const drawQrBlock = (qx: number, qy: number, cell: number) => {
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(qx - 4, qy - 4, cell * 9 + 8, cell * 9 + 8);
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(qx - 4, qy - 4, cell * 9 + 8, cell * 9 + 8);
    ctx.fillStyle = pal.primary;
    targetMatrix.forEach((row, r) => {
      row.forEach((on, c) => {
        if (on) {
          ctx.fillRect(qx + c * cell, qy + r * cell, cell - 0.6, cell - 0.6);
        }
      });
    });
    ctx.restore();
  };

  const baseBottomY = isLand ? H - 220 : H - 265;
  const leftMetaX = innerX + 66;
  const rightColCenterX = W - innerX - (isLand ? 310 : 250);

  if (hasTwoSigs) {
    // Two signatories row comfortably above the center ribbon seal + left metadata + right QR
    const sigRowY = isLand ? H - 318 : H - 415;
    drawSignatoryAt(
      isLand ? 500 : 395,
      sigRowY,
      targetCert.signatory1Name,
      targetCert.signatory1Title,
      targetCert.signatory1SigText,
      targetCert.signatory1SigPath
    );
    drawSignatoryAt(
      isLand ? W - 500 : W - 395,
      sigRowY,
      targetCert.signatory2Name,
      targetCert.signatory2Title,
      targetCert.signatory2SigText,
      targetCert.signatory2SigPath
    );

    // Bottom-Left: Date, Hours, Serial
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.primaryDark;
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Tarehe: ${targetCert.issueDateText}`, leftMetaX, baseBottomY - 34);
    ctx.fillText(`Muda: ${targetCert.durationText}`, leftMetaX, baseBottomY);
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText(`No: ${targetCert.serialNumber}`, leftMetaX, baseBottomY + 34);

    // Bottom-Center: Gold Ribbon Seal
    drawGoldFoilSealCanvas(
      ctx,
      centerX,
      baseBottomY - 4,
      isLand ? 84 : 84,
      targetCert.sealText,
      sealYear,
      pal.primary,
      pal.secondaryAccent,
      pal.gold,
      pal.goldLight
    );

    // Bottom-Right: QR Matrix & Verification Code
    const qrCell = 5.4;
    const qrTop = baseBottomY - 40;
    const qrLeft = W - innerX - 110;
    drawQrBlock(qrLeft, qrTop, qrCell);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(targetChecksum, qrLeft - 14, baseBottomY - 8);
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('VERIFIED A4', qrLeft - 14, baseBottomY + 14);
  } else {
    // Classic 3-column diploma base matching reference layout
    const leftBlockY = isLand ? H - 236 : H - 285;
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.primaryDark;
    ctx.font = '700 19px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Tarehe: ${targetCert.issueDateText}`, leftMetaX, leftBlockY - 38);
    ctx.fillText(`Muda: ${targetCert.durationText}`, leftMetaX, leftBlockY);
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText(`No: ${targetCert.serialNumber}`, leftMetaX, leftBlockY + 38);

    // Compact QR Verification tucked beneath left metadata
    drawQrBlock(leftMetaX, leftBlockY + 64, 4.8);
    ctx.fillStyle = '#475569';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(`CODE: ${targetChecksum}`, leftMetaX + 56, leftBlockY + 84);
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ANTI-FORGERY A4', leftMetaX + 56, leftBlockY + 104);

    // Bottom-Center: Embossed Gold Medallion Seal + Flowing Twin Horizontal Ribbons
    drawGoldFoilSealCanvas(
      ctx,
      centerX,
      isLand ? H - 216 : H - 252,
      isLand ? 86 : 86,
      targetCert.sealText,
      sealYear,
      pal.primary,
      pal.secondaryAccent,
      pal.gold,
      pal.goldLight
    );

    // Bottom-Right: Authorized Principal Signature
    drawSignatoryAt(
      rightColCenterX,
      isLand ? H - 224 : H - 256,
      targetCert.signatory1Name,
      targetCert.signatory1Title,
      targetCert.signatory1SigText,
      targetCert.signatory1SigPath
    );
  }
}

export const TrainingCertificateStudio: React.FC<TrainingCertificateStudioProps> = ({
  ownerUid,
  ownerDisplayName,
  onToast,
  prefillDraft,
  onClearPrefill,
}) => {
  const { tr } = useLanguage();
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const [cert, setCert] = useState<CertificateFormState>(() =>
    createInitialCertificate(ownerDisplayName)
  );
  const [wmOptions, setWmOptions] = useState<WatermarkOptions>({
    showScenic: true,
    showGuilloche: true,
    showRosette: true,
    showCodes: true,
    showLogo: true,
    strength: 'balanced',
  });
  const [archive, setArchive] = useState<TrainingCertificateData[]>([]);
  const [members, setMembers] = useState<MemberDirectoryCandidate[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [showMemberPicker, setShowMemberPicker] = useState(false);

  const [fontsReadyTick, setFontsReadyTick] = useState(0);
  const [logoReadyTick, setLogoReadyTick] = useState(0);
  const [loadingArchive, setLoadingArchive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingImg, setExportingImg] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editorSection, setEditorSection] = useState<
    'trainee' | 'institution' | 'signatories' | 'security'
  >('trainee');

  useEffect(() => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        setFontsReadyTick((t) => t + 1);
      });
    }
  }, []);

  useEffect(() => {
    const urls = [cert.institutionLogoUrl.trim(), (cert.recipientPhotoUrl || '').trim()].filter(Boolean);
    if (urls.length === 0) return;
    let cancelled = false;
    urls.forEach((url) => {
      if (logoCacheRef.current.has(url)) return;
      void loadCorsImage(url).then((img) => {
        if (cancelled || !img) return;
        logoCacheRef.current.set(url, img);
        setLogoReadyTick((t) => t + 1);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [cert.institutionLogoUrl, cert.recipientPhotoUrl]);

  useEffect(() => {
    let cancelled = false;
    setLoadingArchive(true);
    Promise.all([
      listTrainingCertificates().catch(() => []),
      fetchForumMembersDirectory().catch(() => []),
    ])
      .then(([certs, dirMembers]) => {
        if (cancelled) return;
        setArchive(certs);
        setMembers(dirMembers);
      })
      .finally(() => {
        if (!cancelled) setLoadingArchive(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!prefillDraft) return;
    const newSerial = generateSerialNumber();
    const matchedMember = prefillDraft.recipientUid
      ? members.find((m) => m.uid === prefillDraft.recipientUid)
      : undefined;
    setCert((prev) => ({
      ...prev,
      certId: newSerial,
      serialNumber: newSerial,
      certificateFormat: prefillDraft.certificateFormat ?? 'academic_transcript',
      recipientUid: prefillDraft.recipientUid ?? prev.recipientUid,
      recipientName: prefillDraft.recipientName ?? prev.recipientName,
      recipientPhotoUrl: prefillDraft.recipientPhotoUrl || matchedMember?.photoURL || prev.recipientPhotoUrl,
      indexNumber: prefillDraft.indexNumber ?? prev.indexNumber,
      courseTitle: prefillDraft.courseTitle ?? prev.courseTitle,
      gpaText: prefillDraft.gpaText ?? prev.gpaText,
      gradeText: prefillDraft.gradeText ?? prev.gradeText,
      courseResults:
        prefillDraft.courseResults && prefillDraft.courseResults.length > 0
          ? prefillDraft.courseResults
          : prev.courseResults,
      courseDetails: prefillDraft.courseDetails ?? prev.courseDetails,
      hasCarryOverResit: Boolean(prefillDraft.hasCarryOverResit),
      issueDateText: getTodayFormatted(),
    }));
    setSavedToast(false);
    onClearPrefill?.();
  }, [prefillDraft, members, onClearPrefill]);

  // 1:1 WYSIWYG Live Canvas Preview Draw Effect
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const isLand = cert.orientation === 'landscape';
    const baseW = isLand ? 2480 : 1754;
    const baseH = isLand ? 1754 : 2480;
    const previewScale = 0.6;
    const targetW = Math.round(baseW * previewScale);
    const targetH = Math.round(baseH * previewScale);

    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cachedImg = cert.institutionLogoUrl.trim()
      ? logoCacheRef.current.get(cert.institutionLogoUrl.trim()) || null
      : null;
    const cachedPhoto = (cert.recipientPhotoUrl || '').trim()
      ? logoCacheRef.current.get((cert.recipientPhotoUrl || '').trim()) || null
      : null;

    const rafId = window.requestAnimationFrame(() => {
      ctx.save();
      ctx.setTransform(previewScale, 0, 0, previewScale, 0, 0);
      drawCertificateScene(ctx, cert, cachedImg, wmOptions, cachedPhoto);
      ctx.restore();
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [cert, wmOptions, fontsReadyTick, logoReadyTick]);

  const checksum = useMemo(() => computeCertificateChecksum(cert), [cert]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members.slice(0, 25);
    return members.filter((m) => m.displayName.toLowerCase().includes(q)).slice(0, 25);
  }, [members, memberSearch]);

  const updateField = <K extends keyof CertificateFormState>(
    key: K,
    value: CertificateFormState[K]
  ) => {
    setSavedToast(false);
    setCert((prev) => ({ ...prev, [key]: value }));
  };

  const handleRegenerateSerial = () => {
    const newSerial = generateSerialNumber();
    setCert((prev) => ({
      ...prev,
      certId: newSerial,
      serialNumber: newSerial,
    }));
    setSavedToast(false);
  };

  const handleNewBlankCertificate = () => {
    const newSerial = generateSerialNumber();
    setCert((prev) => ({
      ...prev,
      certId: newSerial,
      serialNumber: newSerial,
      recipientUid: '',
      recipientName: '',
      recipientPhotoUrl: '',
      indexNumber: `MLF-${new Date().getFullYear()}-0001`,
      issueDateText: getTodayFormatted(),
    }));
    setSavedToast(false);
    onToast(tr('Tayari kwa cheti kipya cha mhitimu!', 'Ready for a new trainee certificate!'), 'success');
  };

  const handleUploadLogo = async (file: File) => {
    setUploadingLogo(true);
    try {
      const url = await uploadImageToCloudinary(file);
      updateField('institutionLogoUrl', url);
      onToast(tr('Nembo ya taasisi imepakiwa!', 'Institution crest uploaded!'), 'success');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kupakia nembo.', 'Failed to upload logo.'),
        'error'
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUploadRecipientPhoto = async (file: File) => {
    setUploadingPhoto(true);
    try {
      const url = await uploadImageToCloudinary(file);
      updateField('recipientPhotoUrl', url);
      onToast(tr('Picha ya mwanafunzi imepakiwa!', 'Student passport photo uploaded!'), 'success');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kupakia picha.', 'Failed to upload photo.'),
        'error'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleAddCourseRow = () => {
    setSavedToast(false);
    setCert((prev) => {
      const list = Array.isArray(prev.courseResults) ? prev.courseResults : [];
      if (list.length >= 20) return prev;
      const nextList: CertificateCourseResult[] = [
        ...list,
        {
          id: `c_${Date.now()}`,
          courseName: 'NEW TRAINING MODULE',
          grade: 'A',
          remark: 'PASS',
        },
      ];
      const computed = computeGpaAndOverallGrade(nextList);
      return {
        ...prev,
        courseResults: nextList,
        gpaText: computed.gpaText,
        gradeText: computed.gradeText,
      };
    });
  };

  const handleUpdateCourseRow = (
    id: string,
    patch: Partial<Pick<CertificateCourseResult, 'courseName' | 'grade' | 'remark'>>
  ) => {
    setSavedToast(false);
    setCert((prev) => {
      const list = Array.isArray(prev.courseResults) ? prev.courseResults : [];
      const nextList = list.map((row) => (row.id === id ? { ...row, ...patch } : row));
      if (patch.grade !== undefined) {
        const computed = computeGpaAndOverallGrade(nextList);
        return {
          ...prev,
          courseResults: nextList,
          gpaText: computed.gpaText,
          gradeText: computed.gradeText,
        };
      }
      return { ...prev, courseResults: nextList };
    });
  };

  const handleRemoveCourseRow = (id: string) => {
    setSavedToast(false);
    setCert((prev) => {
      const list = Array.isArray(prev.courseResults) ? prev.courseResults : [];
      const nextList = list.filter((row) => row.id !== id);
      const computed = computeGpaAndOverallGrade(nextList);
      return {
        ...prev,
        courseResults: nextList,
        gpaText: nextList.length > 0 ? computed.gpaText : prev.gpaText,
        gradeText: nextList.length > 0 ? computed.gradeText : prev.gradeText,
      };
    });
  };

  const handleAutoComputeGpa = () => {
    const list = Array.isArray(cert.courseResults) ? cert.courseResults : [];
    const computed = computeGpaAndOverallGrade(list);
    setSavedToast(false);
    setCert((prev) => ({
      ...prev,
      gpaText: computed.gpaText,
      gradeText: computed.gradeText,
    }));
    onToast(
      tr(`GPA imekokotolewa: ${computed.gpaText} · ${computed.gradeText}`, `GPA calculated: ${computed.gpaText}`),
      'success'
    );
  };

  const handleSaveCertificate = async () => {
    if (!cert.recipientName.trim() || !cert.courseTitle.trim()) {
      onToast(
        tr('Tafadhali jaza jina la mhitimu na jina la mafunzo.', 'Please enter trainee name and course title.'),
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      const saved = await saveTrainingCertificate(ownerUid, cert);
      setArchive((prev) => {
        const rest = prev.filter((item) => item.certId !== saved.certId);
        return [saved, ...rest];
      });
      setSavedToast(true);
      onToast(tr('Cheti kimehifadhiwa kwenye kumbukumbu!', 'Certificate saved to archive!'), 'success');
      window.setTimeout(() => setSavedToast(false), 2600);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kuhifadhi cheti.', 'Failed to save certificate.'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteArchive = async (certId: string) => {
    try {
      await deleteTrainingCertificate(certId);
      setArchive((prev) => prev.filter((item) => item.certId !== certId));
      onToast(tr('Cheti kimeondolewa kwenye kumbukumbu.', 'Certificate removed from archive.'), 'success');
    } catch {
      onToast(tr('Imeshindwa kufuta cheti.', 'Failed to delete certificate.'), 'error');
    }
  };

  const handleLoadFromArchive = (item: TrainingCertificateData) => {
    setCert({
      certId: item.certId,
      serialNumber: item.serialNumber,
      certificateFormat: item.certificateFormat ?? 'academic_transcript',
      orientation: item.orientation,
      theme: item.theme,
      institutionName: item.institutionName,
      institutionSubtitle: item.institutionSubtitle,
      institutionLogoUrl: item.institutionLogoUrl,
      kickerText: item.kickerText,
      certificateTitle: item.certificateTitle,
      certificateSubtitle: item.certificateSubtitle,
      introLine: item.introLine,
      recipientUid: item.recipientUid,
      recipientName: item.recipientName,
      recipientPhotoUrl: item.recipientPhotoUrl || '',
      indexNumber: item.indexNumber || item.serialNumber,
      completionLine: item.completionLine,
      courseTitle: item.courseTitle,
      courseDetails: item.courseDetails,
      durationText: item.durationText,
      gpaText: item.gpaText || '',
      gradeText: item.gradeText,
      courseResults: item.courseResults || [],
      issueDateText: item.issueDateText,
      issueLocation: item.issueLocation,
      signatory1Name: item.signatory1Name,
      signatory1Title: item.signatory1Title,
      signatory1SigText: item.signatory1SigText,
      signatory1SigPath: item.signatory1SigPath,
      showSignatory2: item.showSignatory2,
      signatory2Name: item.signatory2Name,
      signatory2Title: item.signatory2Title,
      signatory2SigText: item.signatory2SigText,
      signatory2SigPath: item.signatory2SigPath,
      sealText: item.sealText,
      watermarkText: item.watermarkText,
      isReleasedToStudent: Boolean(item.isReleasedToStudent),
    });
    onToast(
      tr(`Cheti cha ${item.recipientName} kimepakiwa kwenye studio.`, `Loaded ${item.recipientName}'s certificate.`),
      'success'
    );
  };

  const handleToggleArchiveRelease = async (item: TrainingCertificateData) => {
    const nextReleased = !item.isReleasedToStudent;
    try {
      await setCertificateReleaseStatus(item.certId, nextReleased);
      setArchive((prev) =>
        prev.map((row) =>
          row.certId === item.certId ? { ...row, isReleasedToStudent: nextReleased } : row
        )
      );
      if (cert.certId === item.certId) {
        setCert((prev) => ({ ...prev, isReleasedToStudent: nextReleased }));
      }
      onToast(
        nextReleased
          ? tr(
              `Cheti cha ${item.recipientName} sasa kimeachiwa — mwanafunzi anaweza kukiona na kupakua!`,
              `Certificate released — ${item.recipientName} can now view & download it!`
            )
          : tr(
              `Cheti cha ${item.recipientName} kimezuiwa kwa muda (hakionekani kwa mwanafunzi).`,
              `Certificate hidden from ${item.recipientName}'s view.`
            ),
        'success'
      );
    } catch {
      onToast(
        tr('Imeshindwa kubadili ruhusa ya cheti.', 'Failed to update certificate release status.'),
        'error'
      );
    }
  };

  const renderExportCertificateCanvas = async (
    targetCert: CertificateFormState = cert
  ): Promise<HTMLCanvasElement> => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }
    const isLand = targetCert.orientation === 'landscape';
    const W = isLand ? 2480 : 1754;
    const H = isLand ? 1754 : 2480;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    const logoUrl = targetCert.institutionLogoUrl.trim();
    const photoUrl = (targetCert.recipientPhotoUrl || '').trim();
    const [logoImg, photoImg] = await Promise.all([
      logoUrl
        ? logoCacheRef.current.get(logoUrl) ||
          loadCorsImage(logoUrl).then((img) => {
            if (img) logoCacheRef.current.set(logoUrl, img);
            return img;
          })
        : Promise.resolve(null),
      photoUrl
        ? logoCacheRef.current.get(photoUrl) ||
          loadCorsImage(photoUrl).then((img) => {
            if (img) logoCacheRef.current.set(photoUrl, img);
            return img;
          })
        : Promise.resolve(null),
    ]);

    drawCertificateScene(ctx, targetCert, logoImg, wmOptions, photoImg);
    return canvas;
  };

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    try {
      const canvas = await renderExportCertificateCanvas(cert);
      const imgData = canvas.toDataURL('image/jpeg', 0.96);
      const isLand = cert.orientation === 'landscape';
      const pdf = new jsPDF({
        orientation: isLand ? 'landscape' : 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });
      const pdfW = isLand ? 297 : 210;
      const pdfH = isLand ? 210 : 297;
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH, undefined, 'FAST');

      const slug = (cert.recipientName || 'mhitimu')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 28);
      pdf.save(`cheti-a4-${slug || 'malosha'}.pdf`);
      onToast(tr('Cheti cha A4 kimepakuliwa kama PDF!', 'A4 Certificate downloaded as PDF!'), 'success');
    } catch (err) {
      console.error('PDF export error:', err);
      onToast(tr('Imeshindwa kutengeneza PDF ya cheti.', 'Failed to generate A4 PDF.'), 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadImage = async () => {
    setExportingImg(true);
    try {
      const canvas = await renderExportCertificateCanvas(cert);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png', 1)
      );
      if (!blob) throw new Error('Image failed');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = (cert.recipientName || 'mhitimu')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 28);
      a.href = url;
      a.download = `cheti-a4-${slug || 'malosha'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      onToast(
        tr('Cheti cha A4 kimehifadhiwa kama picha (PNG)!', 'A4 Certificate saved as PNG image!'),
        'success'
      );
    } catch {
      onToast(tr('Imeshindwa kuhifadhi picha ya cheti.', 'Failed to export PNG.'), 'error');
    } finally {
      setExportingImg(false);
    }
  };

  const isLandscape = cert.orientation === 'landscape';

  return (
    <div className="space-y-5">
      {/* Top Action & Quick Theme Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 text-xs text-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <Award className="h-4 w-4 shrink-0 text-[#B8862D]" aria-hidden="true" />
          <span className="font-bold text-[#0E2640]">
            {tr('Muundo:', 'Format:')}
          </span>
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => updateField('certificateFormat', 'academic_transcript')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                (cert.certificateFormat ?? 'academic_transcript') === 'academic_transcript'
                  ? 'bg-[#075E54] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {tr('Matokeo (GPA & Kozi)', 'Academic (GPA & Courses)')}
            </button>
            <button
              type="button"
              onClick={() => updateField('certificateFormat', 'executive_diploma')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                cert.certificateFormat === 'executive_diploma'
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {tr('Diploma ya Sherehe', 'Classic Diploma')}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['emerald_gold', 'navy_gold', 'bronze_gold', 'burgundy_gold'] as CertificateTheme[]).map((themeKey) => (
            <button
              key={themeKey}
              type="button"
              onClick={() => updateField('theme', themeKey)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                cert.theme === themeKey
                  ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/60"
                style={{ backgroundColor: THEME_PALETTES[themeKey].borderDeep }}
              />
              <span>
                {themeKey === 'bronze_gold'
                  ? tr('Shaba', 'Bronze')
                  : themeKey === 'navy_gold'
                    ? tr('Samawati', 'Navy')
                    : themeKey === 'emerald_gold'
                      ? tr('Zamaradi', 'Emerald')
                      : tr('Burgundy', 'Burgundy')}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={handleNewBlankCertificate}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-900 hover:bg-slate-100"
          >
            <Plus className="h-3.5 w-3.5 text-[#0B1F3A]" aria-hidden="true" />
            <span>{tr('Cheti Kipya', 'New Certificate')}</span>
          </button>
        </div>
      </div>

      {/* 1:1 WYSIWYG Live A4 Canvas Preview */}
      <div className="rounded-2xl border border-slate-200 bg-slate-100/90 p-3 sm:p-5">
        <div
          className={`mx-auto w-full overflow-hidden rounded-sm bg-white shadow-[0_22px_50px_rgba(11,31,58,0.18)] ring-1 ring-slate-300/80 ${
            isLandscape ? 'max-w-[820px]' : 'max-w-[590px]'
          }`}
          style={{ aspectRatio: isLandscape ? '297 / 210' : '210 / 297' }}
        >
          <canvas
            ref={previewCanvasRef}
            aria-label={tr('Hakikisho la Cheti cha A4', 'Live A4 Certificate Preview')}
            className="block h-full w-full"
          />
        </div>
        <p className="mt-2.5 text-center text-[11px] font-medium text-slate-600">
          {tr(
            isLandscape
              ? 'Muonekano halisi wa A4 Mlalo (297×210mm · 1:1 na PDF/PNG utakayopakua).'
              : 'Muonekano halisi wa A4 Wima (210×297mm · 1:1 na PDF/PNG utakayopakua) · Muundo wa Kitaaluma.',
            isLandscape
              ? 'Exact 1:1 Landscape A4 (297×210mm) preview matching exported PDF and PNG.'
              : 'Exact 1:1 Portrait A4 (210×297mm) academic preview matching exported PDF and PNG.'
          )}
        </p>
      </div>

      {/* Export & Save Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={exportingPdf}
          onClick={() => void handleDownloadPdf()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#991B1B] disabled:opacity-60"
        >
          {exportingPdf ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <FileText className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {exportingPdf
              ? tr('Inatengeneza PDF A4...', 'Generating A4 PDF...')
              : tr('Pakua Cheti (A4 PDF)', 'Download A4 PDF')}
          </span>
        </button>

        <button
          type="button"
          disabled={exportingImg}
          onClick={() => void handleDownloadImage()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0E2640] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#163A5F] disabled:opacity-60"
        >
          {exportingImg ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <ImageIcon className="h-4 w-4 text-amber-400" aria-hidden="true" />
          )}
          <span>
            {exportingImg
              ? tr('Inahifadhi Picha...', 'Exporting PNG...')
              : tr('Hifadhi kama Picha (PNG)', 'Save as Image (PNG)')}
          </span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveCertificate()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : savedToast ? (
            <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
          )}
          <span>
            {saving
              ? tr('Inahifadhi...', 'Saving...')
              : savedToast
                ? tr('Kimehifadhiwa!', 'Saved!')
                : tr('Hifadhi Kwenye Kumbukumbu', 'Save to Archive')}
          </span>
        </button>

        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-[#0E2640] hover:bg-slate-100">
          <input
            type="checkbox"
            checked={Boolean(cert.isReleasedToStudent)}
            onChange={(e) =>
              setCert((prev) => ({ ...prev, isReleasedToStudent: e.target.checked }))
            }
            className="h-4 w-4 rounded border-slate-300 text-[#075E54] focus:ring-[#075E54]"
          />
          <span>
            {cert.isReleasedToStudent
              ? tr('Ruhusa ya Mwanafunzi: WAZI (Anaona & Kupakua)', 'Student Access: RELEASED')
              : tr('Ruhusu Mwanafunzi Aone & Apakue Cheti', 'Release to Student Account')}
          </span>
        </label>
      </div>

      {/* Editor Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'trainee', label: tr('1. Mhitimu, Picha & Kozi', '1. Trainee, Photo & Courses') },
                { id: 'institution', label: tr('2. Taasisi & Muundo A4', '2. Institution & A4') },
                { id: 'signatories', label: tr('3. Saini za Viongozi', '3. Signatories') },
                { id: 'security', label: tr('4. Watermark & Muhuri', '4. Security & Seal') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEditorSection(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  editorSection === tab.id
                    ? 'bg-[#0E2640] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {editorSection === 'trainee' && (
          <div className="mt-3.5 space-y-3.5">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void handleUploadRecipientPhoto(f);
              }}
            />

            {/* Quick Member Directory Picker + Student Passport Photo */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <UserCheck className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
                    <span>
                      {tr('Chagua Mwanachama Kutoka Jukwaani (Hiari)', 'Pick Forum Member (Optional)')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMemberPicker((prev) => !prev)}
                    className="rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1D4E89] hover:bg-sky-100/50"
                  >
                    {showMemberPicker
                      ? tr('Funga Orodha', 'Hide List')
                      : tr(`Onyesha Wanachama (${members.length})`, `Browse Members (${members.length})`)}
                  </button>
                </div>

                {showMemberPicker && (
                  <div className="mt-2.5 space-y-2">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder={tr('Tafuta jina la mwanachama...', 'Search member name...')}
                        className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                      />
                    </div>
                    <div className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                      {filteredMembers.length === 0 ? (
                        <p className="p-3 text-center text-xs text-slate-500">
                          {tr('Hakuna mwanachama aliyepatikana.', 'No matching members found.')}
                        </p>
                      ) : (
                        filteredMembers.map((m) => (
                          <button
                            key={m.uid}
                            type="button"
                            onClick={() => {
                              const shortUid = m.uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-6);
                              setCert((prev) => ({
                                ...prev,
                                recipientUid: m.uid,
                                recipientName: m.displayName.toUpperCase(),
                                recipientPhotoUrl: m.photoURL || prev.recipientPhotoUrl,
                                indexNumber: `MLF-${new Date().getFullYear()}-${shortUid || '0018'}`,
                              }));
                              setShowMemberPicker(false);
                            }}
                            className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-sky-50"
                          >
                            <span className="font-semibold text-slate-900">{m.displayName}</span>
                            <span className="text-[11px] font-bold text-[#1D4E89]">
                              {tr('Chagua', 'Select')}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Student Passport Photo Uploader */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  {cert.recipientPhotoUrl ? (
                    <img
                      src={cert.recipientPhotoUrl}
                      alt={cert.recipientName || 'Passport'}
                      className="h-14 w-11 shrink-0 rounded-md border border-slate-300 object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-11 shrink-0 items-center justify-center rounded-md border border-dashed border-slate-300 bg-white text-[9px] font-bold text-slate-400">
                      PHOTO
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800">
                      {tr('Picha ya Mwanafunzi (Passport)', 'Student Passport Photo')}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {tr('Inakaa kulia juu kwenye cheti.', 'Shown top-right on certificate.')}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#163A5F] disabled:opacity-60"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Camera className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                    )}
                    <span>{tr('Pakia Picha', 'Upload Photo')}</span>
                  </button>
                  {cert.recipientPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => updateField('recipientPhotoUrl', '')}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      {tr('Ondoa', 'Remove')}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Jina Kamili la Mhitimu / Mshiriki', 'Recipient Full Name')}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={cert.recipientName}
                  onChange={(e) => updateField('recipientName', e.target.value)}
                  placeholder={tr('Mfano: NEEMA SAMWEL MASAWE', 'e.g. NEEMA SAMWEL MASAWE')}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Namba ya Mtahiniwa (Index No.)', 'Index / Registration No.')}
                </label>
                <input
                  type="text"
                  maxLength={64}
                  value={cert.indexNumber || ''}
                  onChange={(e) => updateField('indexNumber', e.target.value)}
                  placeholder="MLF-2026-0018"
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-semibold text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Jina la Programu / Tuzo Kuu', 'Program / Award Title')}
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={cert.courseTitle}
                  onChange={(e) => updateField('courseTitle', e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              {/* GPA & Grade Only (No Division) */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('GPA ya Jumla (Mfano: 3.75 / 4.0)', 'Overall GPA')}
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoComputeGpa}
                    className="text-[11px] font-bold text-[#075E54] hover:underline"
                  >
                    {tr('Kokotoa kutoka Kozi', 'Auto-calc GPA')}
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={40}
                  value={cert.gpaText || ''}
                  onChange={(e) => updateField('gpaText', e.target.value)}
                  placeholder="3.75 / 4.0"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs font-bold text-[#0E2640] focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Daraja la Jumla (Grade)', 'Overall Grade')}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={cert.gradeText}
                  onChange={(e) => updateField('gradeText', e.target.value)}
                  placeholder="A (DISTINCTION)"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs font-bold text-[#0E2640] focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Tarehe ya Kutolewa', 'Issue Date')}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={cert.issueDateText}
                  onChange={(e) => updateField('issueDateText', e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Mahali Kilipotolewa', 'Issue Location')}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={cert.issueLocation}
                  onChange={(e) => updateField('issueLocation', e.target.value)}
                  placeholder="Dar es Salaam, Tanzania"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50/75 px-3.5 py-2.5 text-xs font-bold text-amber-950">
                  <input
                    type="checkbox"
                    checked={Boolean(cert.hasCarryOverResit)}
                    onChange={(e) => updateField('hasCarryOverResit', e.target.checked)}
                    className="h-4 w-4 accent-amber-700"
                  />
                  <span>
                    {tr(
                      'Ubora wa Cheti: Alirudia Mtihani / Carry-Over (Onyesha utambulisho wa Carry-Over kwenye cheti)',
                      'Certificate Standing: Carry-Over / Supplementary Resit Recorded (Show retake standing on certificate)'
                    )}
                  </span>
                </label>
              </div>
            </div>

            {/* Interactive Course / Subject Grades Table Editor */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                <div>
                  <h4 className="text-xs font-extrabold text-[#0E2640]">
                    {tr('Orodha ya Kozi Alizosoma & Ufaulu Wake (Course & Grade)', 'Courses Studied & Grades Table')}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {tr(
                      'Kila kozi na daraja lake linaonekana kwenye jedwali la cheti; GPA inajikokotoa kiotomatiki.',
                      'Each course and grade renders in the certificate table; GPA recalculates automatically.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddCourseRow}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#075E54] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#064c44]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Ongeza Kozi', 'Add Course')}</span>
                </button>
              </div>

              <div className="space-y-2">
                {(cert.courseResults || []).map((row, idx) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-12 items-center gap-2 rounded-lg border border-slate-200 bg-white p-2"
                  >
                    <span className="col-span-1 text-center font-mono text-[11px] font-bold text-slate-400">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      maxLength={140}
                      value={row.courseName}
                      onChange={(e) =>
                        handleUpdateCourseRow(row.id, { courseName: e.target.value })
                      }
                      placeholder={tr('Jina la Kozi / Somo', 'Course / Subject Name')}
                      className="col-span-6 min-h-[34px] rounded-md border border-slate-200 px-2.5 text-xs font-semibold text-slate-900 focus:border-[#1D4E89] focus:outline-none sm:col-span-6"
                    />
                    <select
                      value={row.grade}
                      onChange={(e) => {
                        const g = e.target.value;
                        const autoRemark =
                          g === 'A'
                            ? 'DISTINCTION'
                            : g === 'B+'
                              ? 'VERY GOOD'
                              : g === 'B'
                                ? 'CREDIT'
                                : g === 'C'
                                  ? 'PASS'
                                  : g === 'D'
                                    ? 'CONDITIONAL PASS'
                                    : 'FAIL';
                        handleUpdateCourseRow(row.id, { grade: g, remark: autoRemark });
                      }}
                      className="col-span-2 min-h-[34px] rounded-md border border-slate-200 bg-slate-50 px-1.5 font-mono text-xs font-bold text-[#0E2640] focus:border-[#1D4E89] focus:outline-none"
                    >
                      <option value="A">A</option>
                      <option value="B+">B+</option>
                      <option value="B">B</option>
                      <option value="C">C</option>
                      <option value="D">D</option>
                      <option value="F">F</option>
                    </select>
                    <input
                      type="text"
                      maxLength={32}
                      value={row.remark || ''}
                      onChange={(e) =>
                        handleUpdateCourseRow(row.id, { remark: e.target.value })
                      }
                      placeholder="PASS"
                      className="col-span-2 min-h-[34px] rounded-md border border-slate-200 px-2 font-mono text-[11px] font-semibold text-slate-700 focus:border-[#1D4E89] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveCourseRow(row.id)}
                      aria-label={tr('Ondoa kozi', 'Remove course')}
                      className="col-span-1 flex h-[34px] items-center justify-center rounded-md text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {cert.certificateFormat === 'executive_diploma' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Maelezo Mafupi ya Mtaala / Umahiri (Hiari)', 'Course Summary / Competencies')}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={cert.courseDetails}
                    onChange={(e) => updateField('courseDetails', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Muda wa Mafunzo / Saa', 'Training Duration / Hours')}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={cert.durationText}
                    onChange={(e) => updateField('durationText', e.target.value)}
                    placeholder="Saa 48 · Wiki 6"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {editorSection === 'institution' && (
          <div className="mt-3.5 space-y-3.5">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void handleUploadLogo(f);
              }}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Mwelekeo wa Karatasi ya A4', 'A4 Orientation')}
                </label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'portrait', label: tr('Wima A4 (210×297mm)', 'Portrait A4') },
                      { id: 'landscape', label: tr('Mlalo A4 (297×210mm)', 'Landscape A4') },
                    ] as { id: CertificateOrientation; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('orientation', opt.id)}
                      className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                        cert.orientation === opt.id
                          ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Rangi ya Kiofisi (Theme)', 'Institutional Color Theme')}
                </label>
                <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {(['emerald_gold', 'navy_gold', 'bronze_gold', 'burgundy_gold'] as CertificateTheme[]).map(
                    (themeKey) => (
                      <button
                        key={themeKey}
                        type="button"
                        onClick={() => updateField('theme', themeKey)}
                        className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-bold ${
                          cert.theme === themeKey
                            ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-white/60"
                          style={{ backgroundColor: THEME_PALETTES[themeKey].borderDeep }}
                        />
                        <span className="truncate">
                          {themeKey === 'bronze_gold'
                            ? tr('Shaba', 'Bronze')
                            : themeKey === 'navy_gold'
                              ? tr('Samawati', 'Navy')
                              : themeKey === 'emerald_gold'
                                ? tr('Zamaradi', 'Emerald')
                                : tr('Burgundy', 'Burgundy')}
                        </span>
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Kichwa cha Kitaifa Juu ya Cheti', 'National Front Header')}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={cert.kickerText}
                  onChange={(e) => updateField('kickerText', e.target.value)}
                  placeholder="THE UNITED REPUBLIC OF TANZANIA"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Jina la Taasisi Inayotoa Cheti', 'Issuing Institution Name')}
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={cert.institutionName}
                  onChange={(e) => updateField('institutionName', e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Idara / Usajili wa Taasisi', 'Department / Registration Subtitle')}
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={cert.institutionSubtitle}
                  onChange={(e) => updateField('institutionSubtitle', e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Kichwa Kikuu cha Cheti', 'Certificate Main Heading')}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={cert.certificateTitle}
                  onChange={(e) => updateField('certificateTitle', e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Kichwa Kidogo (Kiingereza / Maelezo)', 'Certificate Subtitle')}
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={cert.certificateSubtitle}
                  onChange={(e) => updateField('certificateSubtitle', e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Mstari wa Utambulisho ("Hii ni kuthibitisha...")', 'Presentation Intro Line')}
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={cert.introLine}
                  onChange={(e) => updateField('introLine', e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Mstari wa Kufuzu ("amehudhuria na kufuzu...")', 'Completion Citation Line')}
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={cert.completionLine}
                  onChange={(e) => updateField('completionLine', e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {tr('Nembo ya Taasisi (Juu & Kwenye Watermark)', 'Institution Crest / Watermark Logo')}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {tr(
                        'Pakia nembo yako maalum — itaonekana juu na kama watermark katikati ya cheti.',
                        'Upload a custom crest — appears at the top and as the center logo watermark.'
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#163A5F] disabled:opacity-60"
                    >
                      {uploadingLogo ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Camera className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                      )}
                      <span>{tr('Pakia Nembo', 'Upload Logo')}</span>
                    </button>
                    {cert.institutionLogoUrl && (
                      <button
                        type="button"
                        onClick={() => updateField('institutionLogoUrl', '')}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        {tr('Tumia ya Asili', 'Use Default')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {editorSection === 'signatories' && (
          <div className="mt-3.5 space-y-4">
            {/* Signatory 1 */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
              <p className="text-xs font-bold text-[#0E2640]">
                {tr('Msaini Mkuu wa Kwanza (Kushoto)', 'Primary Signatory (Left)')}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Jina la Kiongozi / Mkufunzi', 'Signatory Name')}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={cert.signatory1Name}
                    onChange={(e) => updateField('signatory1Name', e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Cheo Chake', 'Title / Role')}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={cert.signatory1Title}
                    onChange={(e) => updateField('signatory1Title', e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                  />
                </div>
              </div>
              <SignaturePadInput
                label={tr('Saini ya Msaini #1', 'Signature #1')}
                sigText={cert.signatory1SigText}
                sigPath={cert.signatory1SigPath}
                onChangeText={(v) => updateField('signatory1SigText', v)}
                onChangePath={(p) => updateField('signatory1SigPath', p)}
              />
            </div>

            {/* Signatory 2 Toggle + Fields */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0E2640]">
                  {tr('Msaini wa Pili (Kulia)', 'Second Signatory (Right)')}
                </p>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={cert.showSignatory2}
                    onChange={(e) => updateField('showSignatory2', e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#0E2640]"
                  />
                  <span>{tr('Weka Msaini wa Pili', 'Include 2nd Signatory')}</span>
                </label>
              </div>

              {cert.showSignatory2 && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        {tr('Jina la Kiongozi wa Pili', 'Signatory #2 Name')}
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={cert.signatory2Name}
                        onChange={(e) => updateField('signatory2Name', e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        {tr('Cheo Chake', 'Title / Role')}
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={cert.signatory2Title}
                        onChange={(e) => updateField('signatory2Title', e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                      />
                    </div>
                  </div>
                  <SignaturePadInput
                    label={tr('Saini ya Msaini #2', 'Signature #2')}
                    sigText={cert.signatory2SigText}
                    sigPath={cert.signatory2SigPath}
                    onChangeText={(v) => updateField('signatory2SigText', v)}
                    onChangePath={(p) => updateField('signatory2SigPath', p)}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {editorSection === 'security' && (
          <div className="mt-3.5 space-y-4">
            {/* 4 Modern Official Security Watermark Layers Controls */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0B1F3A]">
                  {tr('Tabaka 4 za Watermark ya Kiofisi (Anti-Forgery)', '4 Executive Security Watermark Layers')}
                </p>
                <div className="flex items-center gap-1">
                  {(['soft', 'balanced', 'bold'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setWmOptions((prev) => ({ ...prev, strength: lvl }))}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                        wmOptions.strength === lvl
                          ? 'bg-[#0B1F3A] text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {lvl === 'soft'
                        ? tr('Fifia', 'Subtle')
                        : lvl === 'balanced'
                          ? tr('Wastani', 'Balanced')
                          : tr('Kukolea', 'Bold')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(
                  [
                    { key: 'showScenic', label: tr('Mlima Kilimanjaro & Misitu', 'Kilimanjaro & Forests') },
                    { key: 'showGuilloche', label: tr('Mawimbi ya Guilloche', 'Guilloche Security Mesh') },
                    { key: 'showRosette', label: tr('Rosette & Matawi Rasmi', 'Security Rosette & Laurels') },
                    { key: 'showCodes', label: tr('Maneno ya Jukwaa & Codes', 'Platform Text & Codes') },
                    { key: 'showLogo', label: tr('Nembo ya Taasisi', 'Institution Crest') },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={wmOptions[item.key]}
                      onChange={(e) =>
                        setWmOptions((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[#0B1F3A]"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Namba ya Usajili wa Cheti (Serial Number)', 'Certificate Serial Number')}
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={64}
                    value={cert.serialNumber}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      const cleanId = val.replace(/[^A-Z0-9_-]/g, '') || cert.certId;
                      setCert((prev) => ({
                        ...prev,
                        serialNumber: val,
                        certId: cleanId,
                      }));
                    }}
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleRegenerateSerial}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Mpya', 'New')}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Maandishi ya Muhuri wa Dhahabu', 'Gold Seal Text')}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={cert.sealText}
                  onChange={(e) => updateField('sealText', e.target.value)}
                  placeholder="TAASISI RASMI · MALOSHA"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  {tr('Maandishi ya Watermark ya Usalama (Kuzuia Wizi)', 'Anti-Forgery Watermark Text')}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={cert.watermarkText}
                  onChange={(e) => updateField('watermarkText', e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-emerald-800">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {tr(
                      `Msimbo wa kuzuia kughushi: ${checksum} (umeunganishwa kwenye matrix ya usalama na code watermark).`,
                      `Anti-tamper code: ${checksum} (bound to matrix & micro-code watermark).`
                    )}
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Saved Certificates Archive */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              {tr('Kumbukumbu ya Vyeti Vilivyotolewa', 'Issued Certificates Archive')}
            </h3>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums">
            {archive.length} {tr('vyeti', 'issued')}
          </span>
        </div>

        {loadingArchive ? (
          <div className="flex items-center justify-center py-6 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{tr('Inapakia vyeti vilivyohifadhiwa...', 'Loading saved certificates...')}</span>
          </div>
        ) : archive.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 py-5 text-center text-xs text-slate-500">
            {tr(
              'Bado hujahifadhi cheti kwenye kumbukumbu. Tengeneza cheti hapo juu kisha bonyeza "Hifadhi Kwenye Kumbukumbu".',
              'No archived certificates yet. Design a certificate above and click "Save to Archive".'
            )}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {archive.map((item) => (
              <div
                key={item.certId}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-bold text-slate-900">{item.recipientName}</p>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        item.isReleasedToStudent
                          ? 'bg-emerald-50 text-[#075E54]'
                          : 'bg-amber-50 text-amber-900'
                      }`}
                    >
                      {item.isReleasedToStudent
                        ? tr('Imeachiwa kwa Mwanafunzi', 'Released to Student')
                        : tr('Inasubiri Ruhusa', 'Pending Owner Release')}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-slate-600">
                    {item.courseTitle} · <span className="font-mono">{item.serialNumber}</span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleToggleArchiveRelease(item)}
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      item.isReleasedToStudent
                        ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-emerald-300 bg-[#075E54] text-white hover:bg-[#064E46]'
                    }`}
                  >
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {item.isReleasedToStudent
                        ? tr('Zuia Cheti', 'Hold Back')
                        : tr('Ruhusu Aone', 'Release')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLoadFromArchive(item)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="h-3 w-3 text-[#0E2640]" aria-hidden="true" />
                    <span>{tr('Fungua / Pakua', 'Open / Export')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteArchive(item.certId)}
                    aria-label={tr('Futa cheti', 'Delete certificate')}
                    className="inline-flex min-h-[32px] items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export async function exportTrainingCertificatePdf(
  item: TrainingCertificateData
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const isLand = item.orientation === 'landscape';
  const W = isLand ? 2480 : 1754;
  const H = isLand ? 1754 : 2480;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const logoUrl = item.institutionLogoUrl?.trim();
  const photoUrl = item.recipientPhotoUrl?.trim();
  const [logoImg, photoImg] = await Promise.all([
    logoUrl ? loadCorsImage(logoUrl) : Promise.resolve(null),
    photoUrl ? loadCorsImage(photoUrl) : Promise.resolve(null),
  ]);

  drawCertificateScene(
    ctx,
    item,
    logoImg,
    {
      showScenic: true,
      showGuilloche: true,
      showRosette: true,
      showCodes: true,
      showLogo: true,
      strength: 'balanced',
    },
    photoImg
  );

  const imgData = canvas.toDataURL('image/jpeg', 0.96);
  const pdf = new jsPDF({
    orientation: isLand ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const pdfW = isLand ? 297 : 210;
  const pdfH = isLand ? 210 : 297;
  pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  const slug = (item.recipientName || 'mhitimu')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 28);
  pdf.save(`cheti-a4-${slug || 'malosha'}.pdf`);
}

