import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Brush,
  Check,
  ChevronDown,
  Circle,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal2,
  Grid,
  Hand,
  Home,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  MessageCircle,
  Minus,
  MousePointer,
  Newspaper,
  PaintBucket,
  Palette,
  PenTool,
  Pipette,
  RotateCcw,
  RotateCw,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  SunMedium,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Redo2,
  Unlock,
  UserCheck,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { uploadImageToCloudinary } from '../services/cloudinaryService';
import {
  clearUserStudioDraftCloud,
  loadUserStudioDraftCloud,
  saveUserStudioDraftCloud,
} from '../services/forumService';
import { PrimaryBoard, TopicCategory } from '../types';
import {
  AnatomyJointKey,
  AnatomyRig,
  CartoonTemplateId,
  analyzeAndCorrectHandDrawnStrokes,
  anatomyRigToSvgFragment,
  buildNonHumanTemplateStrokes,
  cloneAnatomyRig,
  createDefaultAnatomyRig,
  hitTestRigJoint,
  renderAnatomyRig,
  solveJointDragWithConstraints,
} from '../utils/cartoonAnatomyEngine';
import {
  encodeCanvasesToAnimatedGif,
  exportCanvasesToVideoBlob,
} from '../utils/cartoonExportEncoders';
import {
  CartoonBackgroundConfig,
  CartoonVectorStroke,
  GradientFillSpec,
  StrokePoint,
  VectorBrushType,
  buildEllipsePoints,
  buildRectPoints,
  buildStarPoints,
  buildTrianglePoints,
  computePointsBounds,
  exportCartoonToSvgString,
  hitTestVectorStroke,
  refineHandDrawnStroke,
  renderCartoonBackground,
  renderVectorStroke,
  scanlineFloodFillWithBoundary,
  smoothFreehandStroke,
  transformStrokeFlipHorizontal,
  transformStrokeRotate,
  transformStrokeScale,
  transformStrokeTranslate,
} from '../utils/cartoonStrokeEngine';
import { parseTagsInput } from '../utils/formatters';
import {
  blobToImageElement,
  clearStudioDraft,
  drawBlobOntoCanvas,
  loadStudioDraft,
  saveStudioDraft,
} from '../utils/studioDraftStorage';
import {
  buildStudioMakalaBody,
  resolveStudioAccountScope,
  saveStudioMakalaSnapshot,
  setPendingStudioMakalaImportId,
} from '../utils/studioMakalaBridge';
import {
  Primitive3DKind,
  Scene3DCharacterItem,
  Scene3DShapeItem,
  Video3DTextConfig,
  convert2DStrokesTo3DItems,
} from '../utils/cartoon3DConverter';
import {
  FurnitureKind,
  HousePlanState,
  HouseWall,
  canvasPtToHouseMeters,
  createHousePlanPreset,
  houseMetersToCanvasPt,
  renderHousePlan2D,
} from '../utils/housePlanEngine';
import {
  AnimationTimelineBar,
  CartoonAnatomyAnd3DPanel,
  CartoonColoringStudioPanel,
} from './CartoonStudioPanels';
import {
  House2DToolId,
  HousePlanBuilderPanel,
  createHouseOpening,
} from './HousePlanBuilderPanel';
import { SafeRangeSlider, ScrollGuardBanner, StudioAccordion } from './StudioUiPrimitives';
import { ThreeDCartoonAndHouseStudio } from './ThreeDCartoonAndHouseStudio';

interface EditorialCartoonStudioProps {
  userUid?: string | null;
  onPublishToPlatform: (input: {
    title: string;
    body: string;
    category: TopicCategory;
    tags: string[];
    coverImage: string;
  }) => Promise<string | void>;
  onOpenPublishedTopic?: (topicId: string) => void;
  onNavigateBoard?: (board: PrimaryBoard) => void;
  onToast: (message: string) => void;
  defaultSignature?: string;
}

type CartoonAspect = '4:3' | '1:1' | '16:9' | '3:4';
type LayerId = 'color' | 'sketch' | 'ink';
type DrawingToolId =
  | 'select'
  | 'pan'
  | 'ink'
  | 'pencil'
  | 'marker'
  | 'dots'
  | 'crosshatch'
  | 'chalk'
  | 'shadow_soft'
  | 'highlight_glow'
  | 'airbrush'
  | 'calligraphy'
  | 'eraser'
  | 'bucket'
  | 'line'
  | 'circle'
  | 'rect'
  | 'triangle'
  | 'star'
  | 'eyedropper';

type CartoonStudioMode = '2d_cartoon' | 'house_plan_2d' | '3d_cartoon' | '3d_house';
type SymmetryMode = 'none' | 'horizontal' | 'vertical';
type GuideGridMode = 'none' | 'thirds' | 'face_head' | 'perspective' | 'ruled';
type ComicPanelLayout = 'single' | 'two_cols' | 'three_strip' | 'four_grid';
type BubbleKind = 'speech' | 'thought' | 'shout' | 'banner' | 'free_text';

interface CartoonBubble {
  id: string;
  kind: BubbleKind;
  text: string;
  xPct: number;
  yPct: number;
  widthPct: number;
  fontSize: number;
  tailSide: 'left' | 'right';
  textColor?: string;
  bgColor?: string;
}

interface CartoonFrameState {
  id: string;
  strokes: CartoonVectorStroke[];
  bubbles: CartoonBubble[];
  rig: AnatomyRig | null;
}

interface LayerConfig {
  id: LayerId;
  visible: boolean;
  locked: boolean;
  opacity: number;
}

interface HistorySnapshot {
  strokes: CartoonVectorStroke[];
  bubbles: CartoonBubble[];
  rig: AnatomyRig | null;
  paintImages: Record<LayerId, ImageData | null>;
}

interface CartoonStudioDraftV5 {
  v: 5;
  aspect: CartoonAspect;
  activeLayer: LayerId;
  layerConfigs: Record<LayerId, LayerConfig>;
  hideSketchOnExport: boolean;
  background: CartoonBackgroundConfig;
  shapeGradient: GradientFillSpec | null;
  panelLayout: ComicPanelLayout;
  guideGrid: GuideGridMode;
  symmetry: SymmetryMode;
  autoSmooth: boolean;
  smoothLevel: number;
  autoSnapShapes: boolean;
  fps: number;
  onionSkin: boolean;
  activeFrameIndex: number;
  frames: {
    id: string;
    strokes: CartoonVectorStroke[];
    bubbles: CartoonBubble[];
    rig: AnatomyRig | null;
    paintBlobs: Record<LayerId, Blob | null>;
  }[];
  refPhotoBlob: Blob | null;
  refPhotoOpacity: number;
  showRefPhoto: boolean;
  showSignature: boolean;
  signatureText: string;
  showCornerBadge: boolean;
  cornerBadgeText: string;
  publishBoard: PrimaryBoard;
  postTitle: string;
  postCaption: string;
  postTagsRaw: string;
  hasCustomTitle: boolean;
  hasCustomCaption: boolean;
  studioMode?: CartoonStudioMode;
  speedLinesAura?: boolean;
  shapes3D?: Scene3DShapeItem[];
  characters3D?: Scene3DCharacterItem[];
  videoText?: Video3DTextConfig;
  housePlan?: HousePlanState;
  savedAt: number;
}

const CARTOON_DRAFT_KEY_V5_PREFIX = 'cartoon_pro_studio_v5';
const CARTOON_DRAFT_KEY_V4_PREFIX = 'cartoon_handdraw_studio_v4';
const MAX_HISTORY_STEPS = 25;

const ASPECT_DIMENSIONS: Record<CartoonAspect, { width: number; height: number; label: string }> = {
  '4:3': { width: 1200, height: 900, label: '4:3' },
  '1:1': { width: 1080, height: 1080, label: '1:1' },
  '16:9': { width: 1360, height: 765, label: '16:9' },
  '3:4': { width: 900, height: 1200, label: '3:4' },
};

const QUICK_PALETTE: string[] = [
  '#0F172A',
  '#334155',
  '#B80000',
  '#DC2626',
  '#EA580C',
  '#D97706',
  '#EAB308',
  '#16A34A',
  '#0D9488',
  '#0284C7',
  '#1D4E89',
  '#7C3AED',
  '#9A5B32',
  '#D99B66',
  '#64748B',
  '#FFFFFF',
];

const DEFAULT_LAYER_CONFIGS: Record<LayerId, LayerConfig> = {
  color: { id: 'color', visible: true, locked: false, opacity: 100 },
  sketch: { id: 'sketch', visible: true, locked: false, opacity: 45 },
  ink: { id: 'ink', visible: true, locked: false, opacity: 100 },
};

function createOffscreenCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function createEmptyPaintSet(w: number, h: number): Record<LayerId, HTMLCanvasElement> {
  return {
    color: createOffscreenCanvas(w, h),
    sketch: createOffscreenCanvas(w, h),
    ink: createOffscreenCanvas(w, h),
  };
}

function clonePaintSet(src: Record<LayerId, HTMLCanvasElement>): Record<LayerId, HTMLCanvasElement> {
  const out = createEmptyPaintSet(src.ink.width, src.ink.height);
  (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
    const ctx = out[lid].getContext('2d');
    if (ctx) ctx.drawImage(src[lid], 0, 0);
  });
  return out;
}

function drawWrappedBubbleText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  lineHeight: number
) {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  const totalHeight = lines.length * lineHeight;
  let y = cy - totalHeight / 2 + lineHeight * 0.72;
  for (const line of lines) {
    ctx.fillText(line, cx, y);
    y += lineHeight;
  }
}

const VECTOR_BRUSH_SET = new Set<DrawingToolId>([
  'ink',
  'pencil',
  'marker',
  'dots',
  'crosshatch',
  'chalk',
  'shadow_soft',
  'highlight_glow',
  'airbrush',
  'calligraphy',
]);

export const EditorialCartoonStudio: React.FC<EditorialCartoonStudioProps> = ({
  userUid,
  onPublishToPlatform,
  onOpenPublishedTopic,
  onNavigateBoard,
  onToast,
  defaultSignature = 'Mchoraji',
}) => {
  const { tr } = useLanguage();
  const accountScope = useMemo(() => resolveStudioAccountScope(userUid), [userUid]);
  const draftStorageKeyV5 = useMemo(
    () => `${CARTOON_DRAFT_KEY_V5_PREFIX}__${accountScope}`,
    [accountScope]
  );
  const draftStorageKeyV4 = useMemo(
    () => `${CARTOON_DRAFT_KEY_V4_PREFIX}__${accountScope}`,
    [accountScope]
  );

  const [aspect, setAspect] = useState<CartoonAspect>('4:3');
  const dims = ASPECT_DIMENSIONS[aspect];

  // Active tools & drawing controls
  const [tool, setTool] = useState<DrawingToolId>('ink');
  const [brushSize, setBrushSize] = useState<number>(6);
  const [brushColor, setBrushColor] = useState<string>('#0F172A');
  const [brushOpacity, setBrushOpacity] = useState<number>(100);
  const [shapeFillColor, setShapeFillColor] = useState<string>('transparent');
  const [shapeGradient, setShapeGradient] = useState<GradientFillSpec | null>(null);
  const [autoSmooth, setAutoSmooth] = useState<boolean>(true);
  const [smoothLevel, setSmoothLevel] = useState<number>(6);
  const [autoSnapShapes, setAutoSnapShapes] = useState<boolean>(true);
  const [symmetry, setSymmetry] = useState<SymmetryMode>('none');
  const [guideGrid, setGuideGrid] = useState<GuideGridMode>('none');
  const [panelLayout, setPanelLayout] = useState<ComicPanelLayout>('single');

  // Layers & Background
  const [activeLayer, setActiveLayer] = useState<LayerId>('ink');
  const [layerConfigs, setLayerConfigs] = useState<Record<LayerId, LayerConfig>>(() => ({
    ...DEFAULT_LAYER_CONFIGS,
  }));
  const [hideSketchOnExport, setHideSketchOnExport] = useState<boolean>(true);
  const [background, setBackground] = useState<CartoonBackgroundConfig>({
    mode: 'solid',
    color: '#FFFFFF',
    gradientTo: '#DBEAFE',
    gradientAngle: 135,
    scenicId: 'sky_clouds',
  });
  const [canvasZoom, setCanvasZoom] = useState<number>(1);
  const [previewClean, setPreviewClean] = useState<boolean>(false);

  // Reference Photo (includes 3D Mannequin captures or user photos)
  const [refPhotoBlob, setRefPhotoBlob] = useState<Blob | null>(null);
  const [refPhotoUrl, setRefPhotoUrl] = useState<string>('');
  const [refPhotoImg, setRefPhotoImg] = useState<HTMLImageElement | null>(null);
  const [refPhotoOpacity, setRefPhotoOpacity] = useState<number>(35);
  const [showRefPhoto, setShowRefPhoto] = useState<boolean>(true);

  // Multi-frame Animation State
  const initialFrameId = 'frame_1';
  const [frames, setFrames] = useState<CartoonFrameState[]>([
    { id: initialFrameId, strokes: [], bubbles: [], rig: null },
  ]);
  const [activeFrameIndex, setActiveFrameIndex] = useState<number>(0);
  const [fps, setFps] = useState<number>(8);
  const [onionSkin, setOnionSkin] = useState<boolean>(true);
  const [isPlayingAnim, setIsPlayingAnim] = useState<boolean>(false);

  // Selection state for active frame
  const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(null);
  const [selectedBubbleId, setSelectedBubbleId] = useState<string | null>(null);
  const [activeJointKey, setActiveJointKey] = useState<AnatomyJointKey | null>(null);

  // Signature & Emblem
  const [showCornerBadge, setShowCornerBadge] = useState<boolean>(false);
  const [cornerBadgeText, setCornerBadgeText] = useState<string>('KATUNI');
  const [showSignature, setShowSignature] = useState<boolean>(true);
  const [signatureText, setSignatureText] = useState<string>(defaultSignature.slice(0, 26));

  // Publishing & Export State
  const [publishBoard, setPublishBoard] = useState<PrimaryBoard>('Kijiweni');
  const [postTitle, setPostTitle] = useState<string>('');
  const [postCaption, setPostCaption] = useState<string>('');
  const [postTagsRaw, setPostTagsRaw] = useState<string>('katuni, mchoro, sanaa');
  const [hasCustomTitle, setHasCustomTitle] = useState<boolean>(false);
  const [hasCustomCaption, setHasCustomCaption] = useState<boolean>(false);
  const [publishing, setPublishing] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [sendingToMakala, setSendingToMakala] = useState<boolean>(false);
  const [publishedTopicId, setPublishedTopicId] = useState<string | null>(null);
  const [canvasRevision, setCanvasRevision] = useState<number>(0);

  // Inspector tabs (Desktop + Mobile)
  const [mobilePanelTab, setMobilePanelTab] = useState<
    'brush' | 'anatomy' | 'color' | 'bubbles' | 'layers' | 'publish'
  >('brush');
  const [anatomySubMode, setAnatomySubMode] = useState<'anatomy' | 'templates' | '3d'>('anatomy');

  // 2D / 3D / House Plan Mode & Scroll Guard (matches Poster Studio protection)
  const [studioMode, setStudioMode] = useState<CartoonStudioMode>('2d_cartoon');
  const [scrollGuardLocked, setScrollGuardLocked] = useState<boolean>(true);
  const [speedLinesAura, setSpeedLinesAura] = useState<boolean>(false);
  const [shapes3D, setShapes3D] = useState<Scene3DShapeItem[]>([]);
  const [characters3D, setCharacters3D] = useState<Scene3DCharacterItem[]>([]);
  const [videoText, setVideoText] = useState<Video3DTextConfig>({
    title: 'Katuni Yangu 3D',
    message: 'Imetengenezwa Malosha Studio',
    footerTag: defaultSignature.slice(0, 22) || 'Mchoraji',
    showTextOverlay: true,
    textColor: '#FFFFFF',
    bannerColor: '#0E2640',
  });
  const [housePlan, setHousePlan] = useState<HousePlanState>(() =>
    createHousePlanPreset('two_bed_bungalow')
  );
  const [activeHouseTool, setActiveHouseTool] = useState<House2DToolId | null>('house_wall');
  const [activeFurnitureKind, setActiveFurnitureKind] = useState<FurnitureKind>('sofa');
  const [pendingRoomLabel, setPendingRoomLabel] = useState<string>('Sebule');
  const houseDraftWallRef = useRef<{
    x1M: number;
    z1M: number;
    x2M: number;
    z2M: number;
  } | null>(null);

  // Refs for canvases, per-frame raster paint bitmaps, and Undo/Redo history
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const framePaintMapRef = useRef<Map<string, Record<LayerId, HTMLCanvasElement>>>(
    new Map([
      [
        initialFrameId,
        createEmptyPaintSet(ASPECT_DIMENSIONS['4:3'].width, ASPECT_DIMENSIONS['4:3'].height),
      ],
    ])
  );
  const historyRef = useRef<HistorySnapshot[]>([]);
  const historyIdxRef = useRef<number>(-1);
  const [historyMeta, setHistoryMeta] = useState<{ idx: number; len: number }>({ idx: -1, len: 0 });
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const draftHydratedRef = useRef<boolean>(false);
  const lastCloudDraftSigRef = useRef<string>('');

  const safeFrameIndex = Math.min(Math.max(0, activeFrameIndex), Math.max(0, frames.length - 1));
  const currentFrame = frames[safeFrameIndex] || frames[0];
  const strokes = currentFrame.strokes;
  const bubbles = currentFrame.bubbles;
  const rig = currentFrame.rig;

  const ensurePaintSetForFrame = useCallback(
    (frameId: string): Record<LayerId, HTMLCanvasElement> => {
      let set = framePaintMapRef.current.get(frameId);
      if (!set) {
        set = createEmptyPaintSet(dims.width, dims.height);
        framePaintMapRef.current.set(frameId, set);
      } else if (set.ink.width !== dims.width || set.ink.height !== dims.height) {
        const resized = createEmptyPaintSet(dims.width, dims.height);
        (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
          const rctx = resized[lid].getContext('2d');
          if (rctx) rctx.drawImage(set![lid], 0, 0, dims.width, dims.height);
        });
        framePaintMapRef.current.set(frameId, resized);
        set = resized;
      }
      return set;
    },
    [dims.width, dims.height]
  );

  // Sync offscreen paint sets when canvas aspect changes
  useEffect(() => {
    frames.forEach((f) => ensurePaintSetForFrame(f.id));
    setCanvasRevision((r) => r + 1);
  }, [frames, ensurePaintSetForFrame]);

  const mutateCurrentFrame = useCallback(
    (updater: (f: CartoonFrameState) => CartoonFrameState) => {
      setFrames((prev) =>
        prev.map((f, idx) => (idx === safeFrameIndex ? updater(f) : f))
      );
    },
    [safeFrameIndex]
  );

  // Pointer gesture state
  const pointerStateRef = useRef<{
    active: boolean;
    pointerId: number;
    mode:
      | 'draw'
      | 'shape'
      | 'erase'
      | 'pan'
      | 'drag_joint'
      | 'drag_stroke'
      | 'resize_stroke'
      | 'drag_bubble'
      | 'house_wall';
    startPt: StrokePoint;
    lastPt: StrokePoint;
    panStartClientX?: number;
    panStartClientY?: number;
    panStartScrollLeft?: number;
    panStartScrollTop?: number;
    points: StrokePoint[];
    targetId: string | null;
    jointKey?: AnatomyJointKey | null;
    resizeHandleIndex?: number;
    dragMoved?: boolean;
  }>({
    active: false,
    pointerId: -1,
    mode: 'draw',
    startPt: { x: 0, y: 0 },
    lastPt: { x: 0, y: 0 },
    points: [],
    targetId: null,
  });

  const capturePaintSnapshots = useCallback(
    (frameId: string): Record<LayerId, ImageData | null> => {
      const set = ensurePaintSetForFrame(frameId);
      const out: Record<LayerId, ImageData | null> = { color: null, sketch: null, ink: null };
      (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
        const c = set[lid];
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (ctx) out[lid] = ctx.getImageData(0, 0, c.width, c.height);
      });
      return out;
    },
    [ensurePaintSetForFrame]
  );

  const pushHistory = useCallback(
    (
      nextStrokes: CartoonVectorStroke[],
      nextBubbles: CartoonBubble[],
      nextRig: AnatomyRig | null,
      explicitFrameId?: string
    ) => {
      const fid = explicitFrameId || currentFrame.id;
      const snap: HistorySnapshot = {
        strokes: nextStrokes.map((s) => ({
          ...s,
          points: s.points.map((p) => ({ ...p })),
          rawPoints: s.rawPoints?.map((p) => ({ ...p })),
        })),
        bubbles: nextBubbles.map((b) => ({ ...b })),
        rig: nextRig ? cloneAnatomyRig(nextRig) : null,
        paintImages: capturePaintSnapshots(fid),
      };
      const nextStack = historyRef.current.slice(0, historyIdxRef.current + 1);
      nextStack.push(snap);
      if (nextStack.length > MAX_HISTORY_STEPS) nextStack.shift();
      historyRef.current = nextStack;
      historyIdxRef.current = nextStack.length - 1;
      setHistoryMeta({ idx: historyIdxRef.current, len: nextStack.length });
    },
    [capturePaintSnapshots, currentFrame.id]
  );

  const applyHistorySnapshot = useCallback(
    (snap: HistorySnapshot) => {
      const set = ensurePaintSetForFrame(currentFrame.id);
      (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
        const c = set[lid];
        const ctx = c.getContext('2d');
        const img = snap.paintImages[lid];
        if (ctx) {
          ctx.clearRect(0, 0, c.width, c.height);
          if (img && img.width === c.width && img.height === c.height) {
            ctx.putImageData(img, 0, 0);
          }
        }
      });
      mutateCurrentFrame((f) => ({
        ...f,
        strokes: snap.strokes,
        bubbles: snap.bubbles,
        rig: snap.rig,
      }));
      setSelectedStrokeId(null);
      setSelectedBubbleId(null);
      setCanvasRevision((r) => r + 1);
    },
    [currentFrame.id, ensurePaintSetForFrame, mutateCurrentFrame]
  );

  const handleUndo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    const snap = historyRef.current[historyIdxRef.current];
    if (snap) applyHistorySnapshot(snap);
    setHistoryMeta({ idx: historyIdxRef.current, len: historyRef.current.length });
  }, [applyHistorySnapshot]);

  const handleRedo = useCallback(() => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    const snap = historyRef.current[historyIdxRef.current];
    if (snap) applyHistorySnapshot(snap);
    setHistoryMeta({ idx: historyIdxRef.current, len: historyRef.current.length });
  }, [applyHistorySnapshot]);

  // Composite any specific frame cleanly onto target canvas (supports export, transparent BG, onion skin, and live preview)
  const compositeFrameToCanvas = useCallback(
    (
      frame: CartoonFrameState,
      forExport: boolean,
      explicitCanvas?: HTMLCanvasElement,
      opts?: { forceWhiteBg?: boolean; isOnionGhost?: boolean }
    ) => {
      const target = explicitCanvas || displayCanvasRef.current;
      if (!target) return;
      const ctx = target.getContext('2d');
      if (!ctx) return;

      const w = target.width;
      const h = target.height;
      if (!opts?.isOnionGhost) {
        ctx.clearRect(0, 0, w, h);

        // 1. Background
        if (opts?.forceWhiteBg && background.mode === 'transparent') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
        } else {
          renderCartoonBackground(ctx, w, h, background, forExport || previewClean);
        }

        // 1b. Optional Comic Speed Lines Aura (for punchy action scenes)
        if (speedLinesAura && studioMode === '2d_cartoon') {
          ctx.save();
          const cx = w * 0.5;
          const cy = h * 0.5;
          const rOuter = Math.hypot(w, h) * 0.56;
          const rInner = Math.min(w, h) * 0.34;
          ctx.strokeStyle =
            background.mode === 'solid' && background.color === '#1E293B'
              ? 'rgba(248, 250, 252, 0.25)'
              : 'rgba(15, 23, 42, 0.16)';
          for (let i = 0; i < 48; i += 1) {
            const ang = (i / 48) * Math.PI * 2;
            const innerOffset = rInner + ((i * 37) % 45);
            ctx.lineWidth = i % 3 === 0 ? 4.2 : 2.1;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * innerOffset, cy + Math.sin(ang) * innerOffset);
            ctx.lineTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 1c. Architectural House Blueprint when in House Plan 2D mode
        if (studioMode === 'house_plan_2d') {
          renderHousePlan2D(ctx, w, h, housePlan, forExport || previewClean);
        }

        // 2. Reference trace image (3D pose capture or uploaded photo — never exported)
        if (!forExport && !previewClean && showRefPhoto && refPhotoImg) {
          ctx.save();
          ctx.globalAlpha = Math.max(0.05, Math.min(0.95, refPhotoOpacity / 100));
          const imgRatio = refPhotoImg.naturalWidth / Math.max(1, refPhotoImg.naturalHeight);
          const boxRatio = w / h;
          let dw = w;
          let dh = h;
          if (imgRatio > boxRatio) dh = w / imgRatio;
          else dw = h * imgRatio;
          ctx.drawImage(refPhotoImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
          ctx.restore();
        }

        // 2b. Onion Skin of previous frame during live drawing
        if (
          !forExport &&
          !previewClean &&
          !isPlayingAnim &&
          onionSkin &&
          safeFrameIndex > 0 &&
          frames[safeFrameIndex - 1]
        ) {
          const ghostCanvas = createOffscreenCanvas(w, h);
          compositeFrameToCanvas(frames[safeFrameIndex - 1], true, ghostCanvas, {
            isOnionGhost: true,
          });
          ctx.save();
          ctx.globalAlpha = 0.22;
          ctx.drawImage(ghostCanvas, 0, 0, w, h);
          ctx.restore();
        }
      }

      // 3. Layers: color -> sketch -> ink (with Smart Anatomy Rig nicely layered below Ink!)
      const paintSet = ensurePaintSetForFrame(frame.id);
      const layerOrder: LayerId[] = ['color', 'sketch', 'ink'];
      for (const lid of layerOrder) {
        const cfg = layerConfigs[lid];
        if (!cfg.visible) continue;
        if ((forExport || previewClean) && lid === 'sketch' && hideSketchOnExport) continue;

        if (studioMode !== 'house_plan_2d' && lid === 'ink' && frame.rig && frame.rig.visible) {
          renderAnatomyRig(ctx, frame.rig, {
            forExport: forExport || previewClean || isPlayingAnim || Boolean(opts?.isOnionGhost),
            activeJoint: activeJointKey,
          });
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0.05, Math.min(1, cfg.opacity / 100));
        const paintCanvas = paintSet[lid];
        if (paintCanvas && studioMode !== 'house_plan_2d') ctx.drawImage(paintCanvas, 0, 0, w, h);

        for (const s of frame.strokes) {
          if (s.layerId !== lid) continue;
          const isHouseStroke = s.id.startsWith('hw_');
          if (studioMode === 'house_plan_2d' && !isHouseStroke) continue;
          if (studioMode !== 'house_plan_2d' && isHouseStroke) continue;
          const isSel =
            !forExport && !previewClean && !opts?.isOnionGhost && s.id === selectedStrokeId;
          renderVectorStroke(ctx, s, isSel);
        }
        ctx.restore();
      }

      // Live Architectural Wall Drag Preview in House Plan 2D
      if (studioMode === 'house_plan_2d' && !forExport && houseDraftWallRef.current) {
        const dw = houseDraftWallRef.current;
        const p1 = houseMetersToCanvasPt(dw.x1M, dw.z1M, w, h, housePlan);
        const p2 = houseMetersToCanvasPt(dw.x2M, dw.z2M, w, h, housePlan);
        const lenM = Math.hypot(dw.x2M - dw.x1M, dw.z2M - dw.z1M);
        ctx.save();
        ctx.strokeStyle = '#B80000';
        ctx.lineWidth = Math.max(5, p1.pxPerMeter * 0.22);
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#0E2640';
        ctx.font = '800 16px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`${lenM.toFixed(2)} m`, (p1.x + p2.x) / 2 + 8, (p1.y + p2.y) / 2 - 8);
        ctx.restore();
      }

      if (opts?.isOnionGhost) return;

      // 4. Live in-progress stroke preview
      const pState = pointerStateRef.current;
      if (
        !forExport &&
        frame.id === currentFrame.id &&
        pState.active &&
        (pState.mode === 'draw' || pState.mode === 'shape')
      ) {
        const previewBrush: VectorBrushType = VECTOR_BRUSH_SET.has(tool)
          ? (tool as VectorBrushType)
          : 'ink';
        const makePreviewStroke = (pts: StrokePoint[], idSuffix: string): CartoonVectorStroke => {
          if (pState.mode === 'shape') {
            const p0 = pState.startPt;
            const p1 = pState.lastPt;
            if (tool === 'line') {
              return {
                id: `prev-${idSuffix}`,
                layerId: activeLayer,
                brush: previewBrush,
                geometry: 'line',
                points: [p0, p1],
                color: brushColor,
                size: brushSize,
                opacity: brushOpacity / 100,
              };
            }
            if (tool === 'circle') {
              const cx = (p0.x + p1.x) / 2;
              const cy = (p0.y + p1.y) / 2;
              return {
                id: `prev-${idSuffix}`,
                layerId: activeLayer,
                brush: previewBrush,
                geometry: 'ellipse',
                points: buildEllipsePoints(
                  cx,
                  cy,
                  Math.max(4, Math.abs(p1.x - p0.x) / 2),
                  Math.max(4, Math.abs(p1.y - p0.y) / 2)
                ),
                color: brushColor,
                fillColor: shapeFillColor,
                gradientFill: shapeGradient,
                size: brushSize,
                opacity: brushOpacity / 100,
                closed: true,
              };
            }
            if (tool === 'triangle') {
              return {
                id: `prev-${idSuffix}`,
                layerId: activeLayer,
                brush: previewBrush,
                geometry: 'triangle',
                points: buildTrianglePoints(p0.x, p0.y, p1.x, p1.y),
                color: brushColor,
                fillColor: shapeFillColor,
                gradientFill: shapeGradient,
                size: brushSize,
                opacity: brushOpacity / 100,
                closed: true,
              };
            }
            if (tool === 'star') {
              const cx = (p0.x + p1.x) / 2;
              const cy = (p0.y + p1.y) / 2;
              const r = Math.max(12, Math.hypot(p1.x - p0.x, p1.y - p0.y) / 2);
              return {
                id: `prev-${idSuffix}`,
                layerId: activeLayer,
                brush: previewBrush,
                geometry: 'star',
                points: buildStarPoints(cx, cy, r),
                color: brushColor,
                fillColor: shapeFillColor,
                gradientFill: shapeGradient,
                size: brushSize,
                opacity: brushOpacity / 100,
                closed: true,
              };
            }
            return {
              id: `prev-${idSuffix}`,
              layerId: activeLayer,
              brush: previewBrush,
              geometry: 'rect',
              points: buildRectPoints(p0.x, p0.y, p1.x, p1.y),
              color: brushColor,
              fillColor: shapeFillColor,
              gradientFill: shapeGradient,
              size: brushSize,
              opacity: brushOpacity / 100,
              closed: true,
            };
          }
          return {
            id: `prev-${idSuffix}`,
            layerId: activeLayer,
            brush: previewBrush,
            geometry: 'freehand',
            points: pts,
            color: brushColor,
            size: brushSize,
            opacity: brushOpacity / 100,
          };
        };

        if (pState.points.length > 0) {
          renderVectorStroke(ctx, makePreviewStroke(pState.points, 'main'), false);
          if (symmetry === 'horizontal') {
            const mirroredPts = pState.points.map((pt) => ({ ...pt, x: w - pt.x }));
            renderVectorStroke(ctx, makePreviewStroke(mirroredPts, 'sym'), false);
          } else if (symmetry === 'vertical') {
            const mirroredPts = pState.points.map((pt) => ({ ...pt, y: h - pt.y }));
            renderVectorStroke(ctx, makePreviewStroke(mirroredPts, 'symv'), false);
          }
        }
      }

      // 5. Comic Panel Frames
      if (panelLayout !== 'single') {
        ctx.save();
        const borderW = Math.max(5, Math.round(w * 0.005));
        const margin = Math.round(w * 0.028);
        const gutter = Math.round(w * 0.022);
        ctx.strokeStyle = background.color === '#1E293B' ? '#F8FAFC' : '#0F172A';
        ctx.lineWidth = borderW;
        if (panelLayout === 'two_cols') {
          const pw = (w - margin * 2 - gutter) / 2;
          const ph = h - margin * 2;
          ctx.strokeRect(margin, margin, pw, ph);
          ctx.strokeRect(margin + pw + gutter, margin, pw, ph);
        } else if (panelLayout === 'three_strip') {
          const pw = (w - margin * 2 - gutter * 2) / 3;
          const ph = h - margin * 2;
          for (let i = 0; i < 3; i += 1) {
            ctx.strokeRect(margin + i * (pw + gutter), margin, pw, ph);
          }
        } else if (panelLayout === 'four_grid') {
          const pw = (w - margin * 2 - gutter) / 2;
          const ph = (h - margin * 2 - gutter) / 2;
          for (let r = 0; r < 2; r += 1) {
            for (let c = 0; c < 2; c += 1) {
              ctx.strokeRect(margin + c * (pw + gutter), margin + r * (ph + gutter), pw, ph);
            }
          }
        }
        ctx.restore();
      }

      // 6. Guides
      if (!forExport && !previewClean && !isPlayingAnim && (guideGrid !== 'none' || symmetry !== 'none')) {
        ctx.save();
        ctx.strokeStyle = 'rgba(2, 132, 199, 0.34)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 6]);
        if (guideGrid === 'thirds') {
          for (const f of [1 / 3, 2 / 3]) {
            ctx.beginPath();
            ctx.moveTo(w * f, 0);
            ctx.lineTo(w * f, h);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, h * f);
            ctx.lineTo(w, h * f);
            ctx.stroke();
          }
        } else if (guideGrid === 'face_head') {
          const cx = w * 0.5;
          const cy = h * 0.48;
          const rx = Math.min(w, h) * 0.24;
          const ry = Math.min(w, h) * 0.3;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx, cy - ry - 40);
          ctx.lineTo(cx, cy + ry + 40);
          ctx.moveTo(cx - rx - 40, cy);
          ctx.lineTo(cx + rx + 40, cy);
          ctx.stroke();
        } else if (guideGrid === 'perspective') {
          const vx = w * 0.5;
          const vy = h * 0.44;
          ctx.beginPath();
          ctx.moveTo(0, vy);
          ctx.lineTo(w, vy);
          for (const [ex, ey] of [
            [0, 0], [w * 0.25, 0], [w * 0.75, 0], [w, 0],
            [w, h], [w * 0.75, h], [w * 0.25, h], [0, h],
          ]) {
            ctx.moveTo(vx, vy);
            ctx.lineTo(ex, ey);
          }
          ctx.stroke();
        } else if (guideGrid === 'ruled') {
          const step = Math.round(Math.min(w, h) / 12);
          for (let gx = step; gx < w; gx += step) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, h);
            ctx.stroke();
          }
          for (let gy = step; gy < h; gy += step) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(w, gy);
            ctx.stroke();
          }
        }
        if (symmetry === 'horizontal') {
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(w / 2, 0);
          ctx.lineTo(w / 2, h);
          ctx.stroke();
        } else if (symmetry === 'vertical') {
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 7. Speech Bubbles & Comic Text
      for (const b of frame.bubbles) {
        ctx.save();
        const bx = (b.xPct / 100) * w;
        const by = (b.yPct / 100) * h;
        const bw = Math.max(140, (b.widthPct / 100) * w);
        const fontPx = Math.max(18, Math.round(b.fontSize * (w / 1100)));
        const lineH = fontPx * 1.24;
        ctx.font = `800 ${fontPx}px "Plus Jakarta Sans", "Outfit", sans-serif`;

        const words = (b.text || ' ').split(/\s+/).filter(Boolean);
        const estLines = Math.max(
          1,
          Math.ceil((words.join(' ').length * fontPx * 0.56) / Math.max(80, bw - 34))
        );
        const bh = Math.max(fontPx * 2.2, estLines * lineH + 34);
        const left = bx - bw / 2;
        const top = by - bh / 2;
        const bg = b.bgColor || '#FFFFFF';
        const fg = b.textColor || '#0F172A';

        if (b.kind === 'speech') {
          ctx.fillStyle = bg;
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.roundRect(left, top, bw, bh, 22);
          ctx.fill();
          ctx.stroke();

          const tx = b.tailSide === 'left' ? left + bw * 0.25 : left + bw * 0.75;
          const tipX = b.tailSide === 'left' ? tx - 22 : tx + 22;
          ctx.beginPath();
          ctx.moveTo(tx - 12, top + bh - 2);
          ctx.lineTo(tipX, top + bh + 28);
          ctx.lineTo(tx + 14, top + bh - 2);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(tx - 12, top + bh);
          ctx.lineTo(tipX, top + bh + 28);
          ctx.lineTo(tx + 14, top + bh);
          ctx.stroke();
        } else if (b.kind === 'thought') {
          ctx.fillStyle = bg;
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(bx, by, bw / 2, bh / 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          const dotX = b.tailSide === 'left' ? bx - bw * 0.24 : bx + bw * 0.24;
          ctx.beginPath();
          ctx.arc(dotX, by + bh / 2 + 13, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(dotX + (b.tailSide === 'left' ? -10 : 10), by + bh / 2 + 28, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (b.kind === 'shout') {
          ctx.fillStyle = b.bgColor || '#FEF08A';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 3.5;
          const spikes = 14;
          ctx.beginPath();
          for (let i = 0; i < spikes * 2; i += 1) {
            const ang = (i / (spikes * 2)) * Math.PI * 2;
            const rScale = i % 2 === 0 ? 1.12 : 0.86;
            const px = bx + Math.cos(ang) * (bw / 2) * rScale;
            const py = by + Math.sin(ang) * (bh / 2) * rScale;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (b.kind === 'banner') {
          ctx.fillStyle = b.bgColor || '#0E2640';
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(left, top, bw, bh, 10);
          ctx.fill();
          ctx.stroke();
        }

        ctx.fillStyle = b.kind === 'banner' && !b.textColor ? '#FFFFFF' : fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawWrappedBubbleText(ctx, b.text, bx, by, bw - 26, lineH);

        if (!forExport && !previewClean && !isPlayingAnim && b.id === selectedBubbleId) {
          ctx.setLineDash([6, 4]);
          ctx.strokeStyle = '#0284C7';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(left - 6, top - 6, bw + 12, bh + 12);
        }
        ctx.restore();
      }

      // 8. Corner Badge & Signature
      if (showCornerBadge && cornerBadgeText.trim()) {
        ctx.save();
        ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
        const label = cornerBadgeText.trim().toUpperCase();
        const tw = ctx.measureText(label).width + 24;
        ctx.fillStyle = '#0E2640';
        ctx.beginPath();
        ctx.roundRect(22, 22, tw, 34, 8);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 22 + tw / 2, 39);
        ctx.restore();
      }

      if (showSignature && signatureText.trim()) {
        ctx.save();
        ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle =
          background.mode === 'solid' && background.color === '#1E293B'
            ? 'rgba(241,245,249,0.75)'
            : 'rgba(15,23,42,0.68)';
        ctx.fillText(`© ${signatureText.trim()}`, w - 22, h - 18);
        ctx.restore();
      }
    },
    [
      background,
      previewClean,
      showRefPhoto,
      refPhotoImg,
      refPhotoOpacity,
      isPlayingAnim,
      onionSkin,
      safeFrameIndex,
      frames,
      ensurePaintSetForFrame,
      layerConfigs,
      hideSketchOnExport,
      activeJointKey,
      selectedStrokeId,
      currentFrame.id,
      tool,
      brushColor,
      activeLayer,
      brushSize,
      brushOpacity,
      shapeFillColor,
      shapeGradient,
      symmetry,
      panelLayout,
      guideGrid,
      selectedBubbleId,
      showCornerBadge,
      cornerBadgeText,
      showSignature,
      signatureText,
      speedLinesAura,
      studioMode,
      housePlan,
    ]
  );

  const compositeCanvas = useCallback(
    (forExport: boolean, explicitCanvas?: HTMLCanvasElement, opts?: { forceWhiteBg?: boolean }) => {
      compositeFrameToCanvas(currentFrame, forExport, explicitCanvas, opts);
    },
    [compositeFrameToCanvas, currentFrame]
  );

  useEffect(() => {
    compositeCanvas(false);
  }, [compositeCanvas, canvasRevision]);

  // Animation playback interval
  useEffect(() => {
    if (!isPlayingAnim) return;
    if (frames.length <= 1) {
      setIsPlayingAnim(false);
      return;
    }
    const interval = window.setInterval(() => {
      setActiveFrameIndex((i) => (i + 1) % frames.length);
    }, Math.max(42, Math.round(1000 / Math.max(2, fps))));
    return () => window.clearInterval(interval);
  }, [isPlayingAnim, frames.length, fps]);

  // Hydrate persistent local + cloud draft per account (supports V5 & upgrades V4 automatically)
  useEffect(() => {
    let cancelled = false;
    draftHydratedRef.current = false;

    void (async () => {
      try {
        const localV5 = await loadStudioDraft<CartoonStudioDraftV5>(draftStorageKeyV5);
        if (cancelled) return;

        if (localV5 && localV5.v === 5 && Array.isArray(localV5.frames) && localV5.frames.length > 0) {
          const targetAspect = ASPECT_DIMENSIONS[localV5.aspect] ? localV5.aspect : '4:3';
          const targetDims = ASPECT_DIMENSIONS[targetAspect];
          setAspect(targetAspect);
          setActiveLayer(localV5.activeLayer || 'ink');
          if (localV5.layerConfigs) setLayerConfigs(localV5.layerConfigs);
          setHideSketchOnExport(localV5.hideSketchOnExport !== false);
          if (localV5.background) setBackground(localV5.background);
          if (localV5.shapeGradient !== undefined) setShapeGradient(localV5.shapeGradient);
          if (localV5.panelLayout) setPanelLayout(localV5.panelLayout);
          if (localV5.guideGrid) setGuideGrid(localV5.guideGrid);
          if (localV5.symmetry) setSymmetry(localV5.symmetry);
          setAutoSmooth(localV5.autoSmooth !== false);
          if (typeof localV5.smoothLevel === 'number') setSmoothLevel(localV5.smoothLevel);
          setAutoSnapShapes(localV5.autoSnapShapes !== false);
          if (typeof localV5.fps === 'number') setFps(localV5.fps);
          if (typeof localV5.onionSkin === 'boolean') setOnionSkin(localV5.onionSkin);

          const hydratedFrames: CartoonFrameState[] = [];
          framePaintMapRef.current.clear();
          for (const fr of localV5.frames) {
            const pSet = createEmptyPaintSet(targetDims.width, targetDims.height);
            await Promise.all(
              (['color', 'sketch', 'ink'] as LayerId[]).map(async (lid) => {
                const b = fr.paintBlobs?.[lid];
                if (b && b.size > 0) await drawBlobOntoCanvas(b, pSet[lid]);
              })
            );
            framePaintMapRef.current.set(fr.id, pSet);
            hydratedFrames.push({
              id: fr.id,
              strokes: fr.strokes || [],
              bubbles: fr.bubbles || [],
              rig: fr.rig || null,
            });
          }

          if (!cancelled) {
            setFrames(hydratedFrames);
            const idx = Math.min(
              Math.max(0, localV5.activeFrameIndex || 0),
              hydratedFrames.length - 1
            );
            setActiveFrameIndex(idx);
            const cur = hydratedFrames[idx];
            if (localV5.refPhotoBlob && localV5.refPhotoBlob.size > 0) {
              const loaded = await blobToImageElement(localV5.refPhotoBlob);
              if (loaded && !cancelled) {
                setRefPhotoBlob(localV5.refPhotoBlob);
                setRefPhotoUrl(loaded.objectUrl);
                setRefPhotoImg(loaded.img);
              }
            }
            if (typeof localV5.refPhotoOpacity === 'number') setRefPhotoOpacity(localV5.refPhotoOpacity);
            if (typeof localV5.showRefPhoto === 'boolean') setShowRefPhoto(localV5.showRefPhoto);
            if (typeof localV5.showSignature === 'boolean') setShowSignature(localV5.showSignature);
            if (typeof localV5.signatureText === 'string') setSignatureText(localV5.signatureText);
            if (typeof localV5.showCornerBadge === 'boolean') setShowCornerBadge(localV5.showCornerBadge);
            if (typeof localV5.cornerBadgeText === 'string') setCornerBadgeText(localV5.cornerBadgeText);
            if (localV5.publishBoard) setPublishBoard(localV5.publishBoard);
            if (typeof localV5.postTitle === 'string') setPostTitle(localV5.postTitle);
            if (typeof localV5.postCaption === 'string') setPostCaption(localV5.postCaption);
            if (typeof localV5.postTagsRaw === 'string') setPostTagsRaw(localV5.postTagsRaw);
            setHasCustomTitle(Boolean(localV5.hasCustomTitle));
            setHasCustomCaption(Boolean(localV5.hasCustomCaption));
            if (localV5.studioMode) setStudioMode(localV5.studioMode);
            if (typeof localV5.speedLinesAura === 'boolean') setSpeedLinesAura(localV5.speedLinesAura);
            if (Array.isArray(localV5.shapes3D)) setShapes3D(localV5.shapes3D);
            if (Array.isArray(localV5.characters3D)) setCharacters3D(localV5.characters3D);
            if (localV5.videoText) setVideoText(localV5.videoText);
            if (localV5.housePlan) setHousePlan(localV5.housePlan);
            pushHistory(cur.strokes, cur.bubbles, cur.rig, cur.id);
            setCanvasRevision((r) => r + 1);
          }
          return;
        }

        // Legacy V4 migration fallback if present
        const localV4 = await loadStudioDraft<{
          aspect?: CartoonAspect;
          strokes?: CartoonVectorStroke[];
          bubbles?: CartoonBubble[];
          paperTint?: string;
          panelLayout?: ComicPanelLayout;
          paintBlobs?: Record<LayerId, Blob | null>;
        }>(draftStorageKeyV4);
        if (localV4 && !cancelled) {
          const targetAspect = localV4.aspect && ASPECT_DIMENSIONS[localV4.aspect] ? localV4.aspect : '4:3';
          const td = ASPECT_DIMENSIONS[targetAspect];
          setAspect(targetAspect);
          if (localV4.paperTint) {
            setBackground((prev) => ({ ...prev, mode: 'solid', color: localV4.paperTint! }));
          }
          if (localV4.panelLayout) setPanelLayout(localV4.panelLayout);
          const fid = 'frame_1';
          const pSet = createEmptyPaintSet(td.width, td.height);
          if (localV4.paintBlobs) {
            await Promise.all(
              (['color', 'sketch', 'ink'] as LayerId[]).map(async (lid) => {
                const b = localV4.paintBlobs?.[lid];
                if (b && b.size > 0) await drawBlobOntoCanvas(b, pSet[lid]);
              })
            );
          }
          framePaintMapRef.current.set(fid, pSet);
          const migrated: CartoonFrameState = {
            id: fid,
            strokes: localV4.strokes || [],
            bubbles: localV4.bubbles || [],
            rig: null,
          };
          setFrames([migrated]);
          pushHistory(migrated.strokes, migrated.bubbles, null, fid);
          setCanvasRevision((r) => r + 1);
          return;
        }

        // Cloud draft fallback
        if (userUid) {
          const cloudRes = await loadUserStudioDraftCloud<{
            v?: number;
            aspect?: CartoonAspect;
            background?: CartoonBackgroundConfig;
            panelLayout?: ComicPanelLayout;
            strokes?: CartoonVectorStroke[];
            bubbles?: CartoonBubble[];
            frames?: { id: string; strokes: CartoonVectorStroke[]; bubbles: CartoonBubble[]; rig: AnatomyRig | null }[];
          }>(userUid, 'cartoon');
          const c = cloudRes?.payload;
          if (c && !cancelled) {
            if (c.aspect && ASPECT_DIMENSIONS[c.aspect]) setAspect(c.aspect);
            if (c.background) setBackground(c.background);
            if (c.panelLayout) setPanelLayout(c.panelLayout);
            if (Array.isArray(c.frames) && c.frames.length > 0) {
              const cloudFrames: CartoonFrameState[] = c.frames.map((fr) => ({
                id: fr.id,
                strokes: fr.strokes || [],
                bubbles: fr.bubbles || [],
                rig: fr.rig || null,
              }));
              setFrames(cloudFrames);
              pushHistory(cloudFrames[0].strokes, cloudFrames[0].bubbles, cloudFrames[0].rig, cloudFrames[0].id);
            } else if (Array.isArray(c.strokes) || Array.isArray(c.bubbles)) {
              const fid = 'frame_1';
              setFrames([{ id: fid, strokes: c.strokes || [], bubbles: c.bubbles || [], rig: null }]);
              pushHistory(c.strokes || [], c.bubbles || [], null, fid);
            }
            setCanvasRevision((r) => r + 1);
            return;
          }
        }

        pushHistory([], [], null, initialFrameId);
      } finally {
        if (!cancelled) draftHydratedRef.current = true;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [draftStorageKeyV5, draftStorageKeyV4, userUid, pushHistory]);

  const persistStudioDraftNow = useCallback(async () => {
    if (!draftHydratedRef.current) return;

    const savedFrames = await Promise.all(
      frames.map(async (fr) => {
        const set = ensurePaintSetForFrame(fr.id);
        const paintBlobs: Record<LayerId, Blob | null> = { color: null, sketch: null, ink: null };
        await Promise.all(
          (['color', 'sketch', 'ink'] as LayerId[]).map(async (lid) => {
            paintBlobs[lid] = await new Promise<Blob | null>((res) =>
              set[lid].toBlob(res, 'image/png', 1)
            );
          })
        );
        return {
          id: fr.id,
          strokes: fr.strokes,
          bubbles: fr.bubbles,
          rig: fr.rig,
          paintBlobs,
        };
      })
    );

    const payload: CartoonStudioDraftV5 = {
      v: 5,
      aspect,
      activeLayer,
      layerConfigs,
      hideSketchOnExport,
      background,
      shapeGradient,
      panelLayout,
      guideGrid,
      symmetry,
      autoSmooth,
      smoothLevel,
      autoSnapShapes,
      fps,
      onionSkin,
      activeFrameIndex: safeFrameIndex,
      frames: savedFrames,
      refPhotoBlob,
      refPhotoOpacity,
      showRefPhoto,
      showSignature,
      signatureText,
      showCornerBadge,
      cornerBadgeText,
      publishBoard,
      postTitle,
      postCaption,
      postTagsRaw,
      hasCustomTitle,
      hasCustomCaption,
      studioMode,
      speedLinesAura,
      shapes3D,
      characters3D,
      videoText,
      housePlan,
      savedAt: Date.now(),
    };

    await saveStudioDraft(draftStorageKeyV5, payload);

    if (userUid) {
      const cloudLite = {
        v: 5,
        aspect,
        background,
        panelLayout,
        frames: frames.slice(0, 12).map((fr) => ({
          id: fr.id,
          strokes: fr.strokes.slice(-90),
          bubbles: fr.bubbles,
          rig: fr.rig,
        })),
        signatureText,
      };
      const sig = JSON.stringify(cloudLite);
      if (sig !== lastCloudDraftSigRef.current && sig.length < 220_000) {
        lastCloudDraftSigRef.current = sig;
        void saveUserStudioDraftCloud(userUid, 'cartoon', cloudLite, payload.savedAt);
      }
    }
  }, [
    frames,
    ensurePaintSetForFrame,
    aspect,
    activeLayer,
    layerConfigs,
    hideSketchOnExport,
    background,
    shapeGradient,
    panelLayout,
    guideGrid,
    symmetry,
    autoSmooth,
    smoothLevel,
    autoSnapShapes,
    fps,
    onionSkin,
    safeFrameIndex,
    refPhotoBlob,
    refPhotoOpacity,
    showRefPhoto,
    showSignature,
    signatureText,
    showCornerBadge,
    cornerBadgeText,
    publishBoard,
    postTitle,
    postCaption,
    postTagsRaw,
    hasCustomTitle,
    hasCustomCaption,
    studioMode,
    speedLinesAura,
    shapes3D,
    characters3D,
    videoText,
    housePlan,
    draftStorageKeyV5,
    userUid,
  ]);

  useEffect(() => {
    if (!draftHydratedRef.current) return;
    const t = window.setTimeout(() => void persistStudioDraftNow(), 700);
    return () => window.clearTimeout(t);
  }, [persistStudioDraftNow, canvasRevision]);

  const latestPersistRef = useRef(persistStudioDraftNow);
  useEffect(() => {
    latestPersistRef.current = persistStudioDraftNow;
  }, [persistStudioDraftNow]);

  useEffect(() => {
    const flushNow = () => {
      if (draftHydratedRef.current) void latestPersistRef.current();
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flushNow);
      flushNow();
    };
  }, []);

  const toCanvasCoords = (clientX: number, clientY: number): StrokePoint => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      t: Date.now(),
    };
  };

  // Flood-fill helper
  const executeBucketFill = (pt: StrokePoint) => {
    const cfg = layerConfigs[activeLayer];
    if (cfg.locked) {
      onToast(tr('Safu hii imefungwa — ifungue kwanza.', 'This layer is locked — unlock it first.'));
      return;
    }

    for (let i = strokes.length - 1; i >= 0; i -= 1) {
      const s = strokes[i];
      if (s.layerId !== activeLayer || !s.closed) continue;
      if (hitTestVectorStroke(s, pt.x, pt.y, 6)) {
        const nextStrokes = strokes.map((st) =>
          st.id === s.id ? { ...st, fillColor: brushColor, gradientFill: shapeGradient } : st
        );
        mutateCurrentFrame((f) => ({ ...f, strokes: nextStrokes }));
        pushHistory(nextStrokes, bubbles, rig);
        setCanvasRevision((r) => r + 1);
        return;
      }
    }

    const boundaryCanvas = createOffscreenCanvas(dims.width, dims.height);
    const bctx = boundaryCanvas.getContext('2d', { willReadFrequently: true });
    if (!bctx) return;

    const paintSet = ensurePaintSetForFrame(currentFrame.id);
    bctx.fillStyle = '#FFFFFF';
    bctx.fillRect(0, 0, dims.width, dims.height);
    (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
      if (!layerConfigs[lid].visible) return;
      bctx.drawImage(paintSet[lid], 0, 0);
      for (const s of strokes) {
        if (s.layerId === lid) renderVectorStroke(bctx, s, false);
      }
    });

    const bData = bctx.getImageData(0, 0, dims.width, dims.height).data;
    const paintCtx = paintSet[activeLayer].getContext('2d', { willReadFrequently: true });
    if (!paintCtx) return;

    const ok = scanlineFloodFillWithBoundary(
      paintCtx,
      bData,
      dims.width,
      dims.height,
      pt.x,
      pt.y,
      brushColor,
      44
    );
    if (ok) {
      pushHistory(strokes, bubbles, rig);
      setCanvasRevision((r) => r + 1);
    } else {
      onToast(tr('Eneo hilo tayari lina rangi hiyo.', 'Area already matches that fill color.'));
    }
  };

  const executeEyedropper = (pt: StrokePoint) => {
    const sampleCanvas = createOffscreenCanvas(dims.width, dims.height);
    compositeCanvas(true, sampleCanvas, { forceWhiteBg: true });
    const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sctx) return;
    const sx = Math.max(0, Math.min(dims.width - 1, Math.round(pt.x)));
    const sy = Math.max(0, Math.min(dims.height - 1, Math.round(pt.y)));
    const pixel = sctx.getImageData(sx, sy, 1, 1).data;
    const hex = `#${[pixel[0], pixel[1], pixel[2]]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')}`.toUpperCase();
    setBrushColor(hex);
    setTool('ink');
    onToast(tr(`Rangi imechukuliwa: ${hex}`, `Picked color: ${hex}`));
  };

  const eraseAtPoint = (pt: StrokePoint, lastPt: StrokePoint): boolean => {
    let changed = false;
    const paintSet = ensurePaintSetForFrame(currentFrame.id);
    const paintCtx = paintSet[activeLayer].getContext('2d');
    if (paintCtx) {
      paintCtx.save();
      paintCtx.globalCompositeOperation = 'destination-out';
      paintCtx.lineCap = 'round';
      paintCtx.lineJoin = 'round';
      paintCtx.lineWidth = Math.max(10, brushSize * 2.2);
      paintCtx.beginPath();
      paintCtx.moveTo(lastPt.x, lastPt.y);
      paintCtx.lineTo(pt.x, pt.y);
      paintCtx.stroke();
      paintCtx.restore();
      changed = true;
    }

    const eraseRadius = Math.max(10, brushSize * 1.35);
    let removedStroke = false;
    mutateCurrentFrame((f) => {
      const next = f.strokes.filter((s) => {
        if (s.layerId !== activeLayer) return true;
        const hit = hitTestVectorStroke(s, pt.x, pt.y, eraseRadius);
        if (hit) removedStroke = true;
        return !hit;
      });
      return removedStroke ? { ...f, strokes: next } : f;
    });
    return changed || removedStroke;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Scroll Guard: let native touch scrolling glide safely without drawing or capturing pointer
    if (scrollGuardLocked) return;
    e.preventDefault();
    const canvas = displayCanvasRef.current;
    if (canvas) canvas.setPointerCapture(e.pointerId);

    if (tool === 'pan') {
      const sc = scrollContainerRef.current;
      pointerStateRef.current = {
        active: true,
        pointerId: e.pointerId,
        mode: 'pan',
        startPt: { x: e.clientX, y: e.clientY },
        lastPt: { x: e.clientX, y: e.clientY },
        panStartClientX: e.clientX,
        panStartClientY: e.clientY,
        panStartScrollLeft: sc?.scrollLeft || 0,
        panStartScrollTop: sc?.scrollTop || 0,
        points: [],
        targetId: null,
      };
      return;
    }

    const pt = toCanvasCoords(e.clientX, e.clientY);

    // Architectural House Plan 2D interactive placement tools
    if (studioMode === 'house_plan_2d' && activeHouseTool) {
      const mPt = canvasPtToHouseMeters(pt.x, pt.y, dims.width, dims.height, housePlan);
      if (activeHouseTool === 'house_wall') {
        houseDraftWallRef.current = {
          x1M: mPt.xM,
          z1M: mPt.zM,
          x2M: mPt.xM,
          z2M: mPt.zM,
        };
        pointerStateRef.current = {
          active: true,
          pointerId: e.pointerId,
          mode: 'house_wall',
          startPt: pt,
          lastPt: pt,
          points: [],
          targetId: null,
        };
        compositeCanvas(false);
        return;
      }

      if (
        activeHouseTool === 'house_door_main' ||
        activeHouseTool === 'house_door_inner' ||
        activeHouseTool === 'house_window'
      ) {
        const opKind =
          activeHouseTool === 'house_door_main'
            ? 'main_door'
            : activeHouseTool === 'house_door_inner'
              ? 'inner_door'
              : 'window';

        // Find nearest wall to snap angle (0 vs 90 deg) cleanly
        let bestAngle = 0;
        let snapX = mPt.xM;
        let snapZ = mPt.zM;
        let bestDist = 0.75;
        for (const w of housePlan.walls) {
          const isVert = Math.abs(w.z2M - w.z1M) > Math.abs(w.x2M - w.x1M);
          const minX = Math.min(w.x1M, w.x2M);
          const maxX = Math.max(w.x1M, w.x2M);
          const minZ = Math.min(w.z1M, w.z2M);
          const maxZ = Math.max(w.z1M, w.z2M);
          const cx = Math.max(minX, Math.min(maxX, mPt.xM));
          const cz = Math.max(minZ, Math.min(maxZ, mPt.zM));
          const d = Math.hypot(mPt.xM - cx, mPt.zM - cz);
          if (d < bestDist) {
            bestDist = d;
            bestAngle = isVert ? 90 : 0;
            snapX = cx;
            snapZ = cz;
          }
        }
        const nextOpening = createHouseOpening(opKind, snapX, snapZ, bestAngle);
        const nextStage =
          housePlan.stage === 'foundation' || housePlan.stage === 'walls'
            ? 'openings'
            : housePlan.stage;
        setHousePlan((prev) => ({
          ...prev,
          stage: nextStage,
          openings: [...prev.openings, nextOpening],
        }));
        setCanvasRevision((r) => r + 1);
        return;
      }

      if (activeHouseTool === 'house_furniture') {
        const nextStage =
          housePlan.stage === 'foundation' ||
          housePlan.stage === 'walls' ||
          housePlan.stage === 'openings'
            ? 'interior'
            : housePlan.stage;
        setHousePlan((prev) => ({
          ...prev,
          stage: nextStage,
          furniture: [
            ...prev.furniture,
            {
              id: `furn_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              kind: activeFurnitureKind,
              xM: mPt.xM,
              zM: mPt.zM,
              rotYDeg: 0,
            },
          ],
        }));
        setCanvasRevision((r) => r + 1);
        return;
      }

      if (activeHouseTool === 'house_room_label') {
        setHousePlan((prev) => ({
          ...prev,
          rooms: [
            ...prev.rooms,
            {
              id: `rm_${Date.now()}`,
              name: pendingRoomLabel.trim() || 'Chumba',
              xM: mPt.xM,
              zM: mPt.zM,
            },
          ],
        }));
        setCanvasRevision((r) => r + 1);
        return;
      }
    }

    if (tool === 'eyedropper') {
      executeEyedropper(pt);
      return;
    }

    if (tool === 'bucket') {
      executeBucketFill(pt);
      return;
    }

    if (tool === 'select') {
      // 0. Check Smart Anatomy Rig joints first
      if (rig && rig.visible) {
        const hitJ = hitTestRigJoint(rig, pt.x, pt.y, 28);
        if (hitJ) {
          setActiveJointKey(hitJ);
          setSelectedStrokeId(null);
          setSelectedBubbleId(null);
          setMobilePanelTab('anatomy');
          pointerStateRef.current = {
            active: true,
            pointerId: e.pointerId,
            mode: 'drag_joint',
            startPt: pt,
            lastPt: pt,
            points: [],
            targetId: rig.id,
            jointKey: hitJ,
            dragMoved: false,
          };
          return;
        }
      }

      // 1. Selected stroke resize corner handle
      if (selectedStrokeId) {
        const sel = strokes.find((s) => s.id === selectedStrokeId);
        if (sel) {
          const b = computePointsBounds(sel.points);
          const pad = Math.max(8, sel.size * 0.8);
          const handles = [
            { x: b.minX - pad, y: b.minY - pad },
            { x: b.maxX + pad, y: b.minY - pad },
            { x: b.maxX + pad, y: b.maxY + pad },
            { x: b.minX - pad, y: b.maxY + pad },
          ];
          const hitH = handles.findIndex((hp) => Math.hypot(pt.x - hp.x, pt.y - hp.y) <= 22);
          if (hitH >= 0) {
            pointerStateRef.current = {
              active: true,
              pointerId: e.pointerId,
              mode: 'resize_stroke',
              startPt: pt,
              lastPt: pt,
              points: [],
              targetId: sel.id,
              resizeHandleIndex: hitH,
              dragMoved: false,
            };
            return;
          }
        }
      }

      // 2. Speech bubbles
      for (let i = bubbles.length - 1; i >= 0; i -= 1) {
        const b = bubbles[i];
        const bx = (b.xPct / 100) * dims.width;
        const by = (b.yPct / 100) * dims.height;
        const bw = Math.max(140, (b.widthPct / 100) * dims.width);
        if (Math.abs(pt.x - bx) <= bw * 0.55 && Math.abs(pt.y - by) <= 75) {
          setSelectedBubbleId(b.id);
          setSelectedStrokeId(null);
          setMobilePanelTab('bubbles');
          pointerStateRef.current = {
            active: true,
            pointerId: e.pointerId,
            mode: 'drag_bubble',
            startPt: pt,
            lastPt: pt,
            points: [],
            targetId: b.id,
            dragMoved: false,
          };
          return;
        }
      }

      // 3. Vector strokes
      for (let i = strokes.length - 1; i >= 0; i -= 1) {
        const s = strokes[i];
        const lcfg = layerConfigs[s.layerId as LayerId];
        if (!lcfg?.visible || lcfg.locked) continue;
        if (hitTestVectorStroke(s, pt.x, pt.y, 18)) {
          setSelectedStrokeId(s.id);
          setSelectedBubbleId(null);
          pointerStateRef.current = {
            active: true,
            pointerId: e.pointerId,
            mode: 'drag_stroke',
            startPt: pt,
            lastPt: pt,
            points: [],
            targetId: s.id,
            dragMoved: false,
          };
          return;
        }
      }

      setSelectedStrokeId(null);
      setSelectedBubbleId(null);
      setActiveJointKey(null);
      return;
    }

    const activeCfg = layerConfigs[activeLayer];
    if (activeCfg.locked) {
      onToast(tr('Safu hii imefungwa — ifungue kwenye "Safu" kwanza.', 'Active layer is locked — unlock it first.'));
      return;
    }
    if (!activeCfg.visible) {
      setLayerConfigs((prev) => ({ ...prev, [activeLayer]: { ...prev[activeLayer], visible: true } }));
    }

    if (tool === 'eraser') {
      pointerStateRef.current = {
        active: true,
        pointerId: e.pointerId,
        mode: 'erase',
        startPt: pt,
        lastPt: pt,
        points: [pt],
        targetId: null,
        dragMoved: false,
      };
      eraseAtPoint(pt, pt);
      compositeCanvas(false);
      return;
    }

    const isShapeTool =
      tool === 'line' ||
      tool === 'circle' ||
      tool === 'rect' ||
      tool === 'triangle' ||
      tool === 'star';

    pointerStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      mode: isShapeTool ? 'shape' : 'draw',
      startPt: pt,
      lastPt: pt,
      points: [pt],
      targetId: null,
    };
    compositeCanvas(false);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pState = pointerStateRef.current;
    if (!pState.active || pState.pointerId !== e.pointerId) return;
    e.preventDefault();

    if (pState.mode === 'pan') {
      const sc = scrollContainerRef.current;
      if (sc && pState.panStartClientX !== undefined && pState.panStartClientY !== undefined) {
        const dx = e.clientX - pState.panStartClientX;
        const dy = e.clientY - pState.panStartClientY;
        sc.scrollLeft = (pState.panStartScrollLeft || 0) - dx;
        sc.scrollTop = (pState.panStartScrollTop || 0) - dy;
      }
      return;
    }

    const pt = toCanvasCoords(e.clientX, e.clientY);

    if (pState.mode === 'house_wall') {
      const mPt = canvasPtToHouseMeters(pt.x, pt.y, dims.width, dims.height, housePlan);
      if (houseDraftWallRef.current) {
        houseDraftWallRef.current.x2M = mPt.xM;
        houseDraftWallRef.current.z2M = mPt.zM;
      }
      pState.lastPt = pt;
      compositeCanvas(false);
      return;
    }

    if (pState.mode === 'drag_joint' && pState.jointKey && rig) {
      const solved = solveJointDragWithConstraints(rig, pState.jointKey, pt.x, pt.y);
      pState.dragMoved = true;
      pState.lastPt = pt;
      mutateCurrentFrame((f) => ({ ...f, rig: solved }));
      return;
    }

    if (pState.mode === 'drag_bubble' && pState.targetId) {
      const dxPct = ((pt.x - pState.lastPt.x) / dims.width) * 100;
      const dyPct = ((pt.y - pState.lastPt.y) / dims.height) * 100;
      pState.lastPt = pt;
      pState.dragMoved = true;
      mutateCurrentFrame((f) => ({
        ...f,
        bubbles: f.bubbles.map((b) =>
          b.id === pState.targetId
            ? {
                ...b,
                xPct: Math.max(8, Math.min(92, b.xPct + dxPct)),
                yPct: Math.max(8, Math.min(92, b.yPct + dyPct)),
              }
            : b
        ),
      }));
      return;
    }

    if (pState.mode === 'drag_stroke' && pState.targetId) {
      const dx = pt.x - pState.lastPt.x;
      const dy = pt.y - pState.lastPt.y;
      pState.lastPt = pt;
      pState.dragMoved = true;
      mutateCurrentFrame((f) => ({
        ...f,
        strokes: f.strokes.map((s) =>
          s.id === pState.targetId ? transformStrokeTranslate(s, dx, dy) : s
        ),
      }));
      return;
    }

    if (pState.mode === 'resize_stroke' && pState.targetId) {
      const sel = strokes.find((s) => s.id === pState.targetId);
      if (sel) {
        const b = computePointsBounds(sel.points);
        const oldDist = Math.max(12, Math.hypot(pState.lastPt.x - b.cx, pState.lastPt.y - b.cy));
        const newDist = Math.max(12, Math.hypot(pt.x - b.cx, pt.y - b.cy));
        const factor = Math.max(0.7, Math.min(1.45, newDist / oldDist));
        pState.lastPt = pt;
        pState.dragMoved = true;
        mutateCurrentFrame((f) => ({
          ...f,
          strokes: f.strokes.map((s) =>
            s.id === pState.targetId ? transformStrokeScale(s, factor, factor) : s
          ),
        }));
      }
      return;
    }

    if (pState.mode === 'erase') {
      if (eraseAtPoint(pt, pState.lastPt)) pState.dragMoved = true;
      pState.lastPt = pt;
      compositeCanvas(false);
      return;
    }

    if (pState.mode === 'shape') {
      pState.lastPt = pt;
      pState.points = [pState.startPt, pt];
      compositeCanvas(false);
      return;
    }

    if (Math.hypot(pt.x - pState.lastPt.x, pt.y - pState.lastPt.y) >= 1.8) {
      pState.points.push(pt);
      pState.lastPt = pt;
      compositeCanvas(false);
    }
  };

  const finalizeCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pState = pointerStateRef.current;
    if (!pState.active || pState.pointerId !== e.pointerId) return;
    pState.active = false;

    const canvas = displayCanvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    if (pState.mode === 'pan') return;

    if (pState.mode === 'house_wall') {
      const dw = houseDraftWallRef.current;
      houseDraftWallRef.current = null;
      if (dw && Math.hypot(dw.x2M - dw.x1M, dw.z2M - dw.z1M) >= 0.4) {
        const newWall: HouseWall = {
          id: `wall_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          x1M: dw.x1M,
          z1M: dw.z1M,
          x2M: dw.x2M,
          z2M: dw.z2M,
          thicknessM: 0.18,
          heightM: 3.0,
        };
        setHousePlan((prev) => ({
          ...prev,
          stage: prev.stage === 'foundation' ? 'walls' : prev.stage,
          walls: [...prev.walls, newWall],
        }));
      }
      setCanvasRevision((r) => r + 1);
      return;
    }

    if (
      pState.mode === 'drag_joint' ||
      pState.mode === 'drag_bubble' ||
      pState.mode === 'drag_stroke' ||
      pState.mode === 'resize_stroke'
    ) {
      setActiveJointKey(null);
      if (pState.dragMoved) {
        pushHistory(strokes, bubbles, rig);
        setCanvasRevision((r) => r + 1);
      }
      return;
    }

    if (pState.mode === 'erase') {
      if (pState.dragMoved) {
        pushHistory(strokes, bubbles, rig);
        setCanvasRevision((r) => r + 1);
      }
      return;
    }

    const rawPts = pState.points;
    if (rawPts.length === 0) return;

    const brushKind: VectorBrushType = VECTOR_BRUSH_SET.has(tool)
      ? (tool as VectorBrushType)
      : 'ink';

    const buildFinalStrokes = (): CartoonVectorStroke[] => {
      const makeId = (suffix: string) =>
        `${studioMode === 'house_plan_2d' ? 'hw_' : 'st_'}${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${suffix}`;

      const createFromPts = (pts: StrokePoint[], suffix: string): CartoonVectorStroke => {
        if (pState.mode === 'shape') {
          const p0 = pts[0];
          const p1 = pts[pts.length - 1];
          if (tool === 'line') {
            return {
              id: makeId(suffix),
              layerId: activeLayer,
              brush: brushKind,
              geometry: 'line',
              points: [p0, p1],
              color: brushColor,
              size: brushSize,
              opacity: brushOpacity / 100,
              closed: false,
            };
          }
          if (tool === 'circle') {
            const cx = (p0.x + p1.x) / 2;
            const cy = (p0.y + p1.y) / 2;
            return {
              id: makeId(suffix),
              layerId: activeLayer,
              brush: brushKind,
              geometry: 'ellipse',
              points: buildEllipsePoints(
                cx,
                cy,
                Math.max(8, Math.abs(p1.x - p0.x) / 2),
                Math.max(8, Math.abs(p1.y - p0.y) / 2)
              ),
              color: brushColor,
              fillColor: shapeFillColor,
              gradientFill: shapeGradient,
              size: brushSize,
              opacity: brushOpacity / 100,
              closed: true,
            };
          }
          if (tool === 'triangle') {
            return {
              id: makeId(suffix),
              layerId: activeLayer,
              brush: brushKind,
              geometry: 'triangle',
              points: buildTrianglePoints(p0.x, p0.y, p1.x, p1.y),
              color: brushColor,
              fillColor: shapeFillColor,
              gradientFill: shapeGradient,
              size: brushSize,
              opacity: brushOpacity / 100,
              closed: true,
            };
          }
          if (tool === 'star') {
            const cx = (p0.x + p1.x) / 2;
            const cy = (p0.y + p1.y) / 2;
            const r = Math.max(12, Math.hypot(p1.x - p0.x, p1.y - p0.y) / 2);
            return {
              id: makeId(suffix),
              layerId: activeLayer,
              brush: brushKind,
              geometry: 'star',
              points: buildStarPoints(cx, cy, r),
              color: brushColor,
              fillColor: shapeFillColor,
              gradientFill: shapeGradient,
              size: brushSize,
              opacity: brushOpacity / 100,
              closed: true,
            };
          }
          return {
            id: makeId(suffix),
            layerId: activeLayer,
            brush: brushKind,
            geometry: 'rect',
            points: buildRectPoints(p0.x, p0.y, p1.x, p1.y),
            color: brushColor,
            fillColor: shapeFillColor,
            gradientFill: shapeGradient,
            size: brushSize,
            opacity: brushOpacity / 100,
            closed: true,
          };
        }

        const refined = autoSmooth
          ? refineHandDrawnStroke(pts, {
              smoothLevel,
              snapShapes: autoSnapShapes && brushKind !== 'dots' && brushKind !== 'crosshatch',
            })
          : { geometry: 'freehand' as const, points: pts, closed: false };

        return {
          id: makeId(suffix),
          layerId: activeLayer,
          brush: brushKind,
          geometry: refined.geometry,
          points: refined.points,
          rawPoints: pts.map((p) => ({ ...p })),
          color: brushColor,
          size: brushSize,
          opacity: brushOpacity / 100,
          closed: refined.closed,
        };
      };

      const mainStroke = createFromPts(rawPts, 'm');
      const created = [mainStroke];
      if (symmetry === 'horizontal') {
        created.push(createFromPts(rawPts.map((pt) => ({ ...pt, x: dims.width - pt.x })), 'symh'));
      } else if (symmetry === 'vertical') {
        created.push(createFromPts(rawPts.map((pt) => ({ ...pt, y: dims.height - pt.y })), 'symv'));
      }
      return created;
    };

    const created = buildFinalStrokes();
    if (created.length > 0) {
      const nextStrokes = [...strokes, ...created];
      mutateCurrentFrame((f) => ({ ...f, strokes: nextStrokes }));
      pushHistory(nextStrokes, bubbles, rig);
      setCanvasRevision((r) => r + 1);
    } else {
      compositeCanvas(false);
    }
  };

  // Refine / Transform selected stroke
  const selectedStroke = useMemo(
    () => strokes.find((s) => s.id === selectedStrokeId) || null,
    [strokes, selectedStrokeId]
  );

  const selectedBubble = useMemo(
    () => bubbles.find((b) => b.id === selectedBubbleId) || null,
    [bubbles, selectedBubbleId]
  );

  const applyStrokeAction = (
    action:
      | 'smooth_more'
      | 'straight_line'
      | 'fit_circle'
      | 'fit_ellipse'
      | 'fit_rect'
      | 'restore_raw'
      | 'rotate_left'
      | 'rotate_right'
      | 'flip_h'
      | 'scale_up'
      | 'scale_down'
      | 'bring_front'
      | 'send_back'
      | 'duplicate'
      | 'delete'
  ) => {
    if (!selectedStroke) return;

    if (action === 'delete') {
      const next = strokes.filter((s) => s.id !== selectedStroke.id);
      mutateCurrentFrame((f) => ({ ...f, strokes: next }));
      setSelectedStrokeId(null);
      pushHistory(next, bubbles, rig);
      setCanvasRevision((r) => r + 1);
      return;
    }

    if (action === 'duplicate') {
      const copy: CartoonVectorStroke = {
        ...transformStrokeTranslate(selectedStroke, 28, 28),
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      const next = [...strokes, copy];
      mutateCurrentFrame((f) => ({ ...f, strokes: next }));
      setSelectedStrokeId(copy.id);
      pushHistory(next, bubbles, rig);
      setCanvasRevision((r) => r + 1);
      return;
    }

    if (action === 'bring_front' || action === 'send_back') {
      const idx = strokes.findIndex((s) => s.id === selectedStroke.id);
      if (idx < 0) return;
      const next = [...strokes];
      const [picked] = next.splice(idx, 1);
      if (action === 'bring_front') next.push(picked);
      else next.unshift(picked);
      mutateCurrentFrame((f) => ({ ...f, strokes: next }));
      pushHistory(next, bubbles, rig);
      setCanvasRevision((r) => r + 1);
      return;
    }

    let updated: CartoonVectorStroke = selectedStroke;
    const basePts = selectedStroke.rawPoints?.length
      ? selectedStroke.rawPoints
      : selectedStroke.points;
    const bounds = computePointsBounds(selectedStroke.points);

    if (action === 'smooth_more') {
      updated = {
        ...selectedStroke,
        geometry: 'freehand',
        closed: false,
        points: smoothFreehandStroke(selectedStroke.points, 9),
      };
    } else if (action === 'straight_line') {
      updated = {
        ...selectedStroke,
        geometry: 'line',
        closed: false,
        points: [basePts[0], basePts[basePts.length - 1]],
      };
    } else if (action === 'fit_circle') {
      const r = Math.max(12, (bounds.width + bounds.height) / 4);
      updated = {
        ...selectedStroke,
        geometry: 'circle',
        closed: true,
        points: buildEllipsePoints(bounds.cx, bounds.cy, r, r),
      };
    } else if (action === 'fit_ellipse') {
      updated = {
        ...selectedStroke,
        geometry: 'ellipse',
        closed: true,
        points: buildEllipsePoints(
          bounds.cx,
          bounds.cy,
          Math.max(12, bounds.width / 2),
          Math.max(12, bounds.height / 2)
        ),
      };
    } else if (action === 'fit_rect') {
      updated = {
        ...selectedStroke,
        geometry: 'rect',
        closed: true,
        points: buildRectPoints(
          bounds.minX,
          bounds.minY,
          bounds.maxX || bounds.minX + 30,
          bounds.maxY || bounds.minY + 30
        ),
      };
    } else if (action === 'restore_raw' && selectedStroke.rawPoints?.length) {
      updated = {
        ...selectedStroke,
        geometry: 'freehand',
        closed: false,
        points: selectedStroke.rawPoints.map((p) => ({ ...p })),
      };
    } else if (action === 'rotate_left') {
      updated = transformStrokeRotate(selectedStroke, -15);
    } else if (action === 'rotate_right') {
      updated = transformStrokeRotate(selectedStroke, 15);
    } else if (action === 'flip_h') {
      updated = transformStrokeFlipHorizontal(selectedStroke);
    } else if (action === 'scale_up') {
      updated = transformStrokeScale(selectedStroke, 1.12, 1.12);
    } else if (action === 'scale_down') {
      updated = transformStrokeScale(selectedStroke, 0.88, 0.88);
    }

    const next = strokes.map((s) => (s.id === selectedStroke.id ? updated : s));
    mutateCurrentFrame((f) => ({ ...f, strokes: next }));
    pushHistory(next, bubbles, rig);
    setCanvasRevision((r) => r + 1);
  };

  const patchSelectedStrokeStyle = (patch: Partial<CartoonVectorStroke>) => {
    if (!selectedStroke) return;
    const next = strokes.map((s) => (s.id === selectedStroke.id ? { ...s, ...patch } : s));
    mutateCurrentFrame((f) => ({ ...f, strokes: next }));
    pushHistory(next, bubbles, rig);
    setCanvasRevision((r) => r + 1);
  };

  // Smart Anatomy Templates & Actions
  const handleCreateTemplateOrRig = (templateId: CartoonTemplateId) => {
    if (templateId === 'animal' || templateId === 'car' || templateId === 'building') {
      const tplStrokes = buildNonHumanTemplateStrokes(templateId, dims.width, dims.height, 'ink');
      const nextStrokes = [...strokes, ...tplStrokes];
      mutateCurrentFrame((f) => ({ ...f, strokes: nextStrokes }));
      setTool('select');
      pushHistory(nextStrokes, bubbles, rig);
      setCanvasRevision((r) => r + 1);
      onToast(tr('Kiolezo kimewekwa! Tumia "Rekebisha" kusogeza au kupaka rangi.', 'Template added! Use "Edit" or Fill to customize.'));
      return;
    }

    const newRig = createDefaultAnatomyRig(dims.width, dims.height, templateId);
    mutateCurrentFrame((f) => ({ ...f, rig: newRig }));
    setTool('select');
    setAnatomySubMode('anatomy');
    pushHistory(strokes, bubbles, newRig);
    setCanvasRevision((r) => r + 1);
    onToast(tr('Mhusika ameongezwa! Vuta vitone vya viungo au badili uwiano.', 'Character added! Drag blue joints to pose by hand.'));
  };

  const handleUpdateRig = (nextRig: AnatomyRig, commitHistory = true) => {
    mutateCurrentFrame((f) => ({ ...f, rig: nextRig }));
    if (commitHistory) {
      pushHistory(strokes, bubbles, nextRig);
    }
    setCanvasRevision((r) => r + 1);
  };

  const handleAutoCorrectHandStrokes = () => {
    if (strokes.length === 0) {
      onToast(tr('Chora mistari au duara kwanza ili kusawazisha.', 'Draw some strokes or circles first to auto-level.'));
      return;
    }
    const { strokes: corrected, correctedCount } = analyzeAndCorrectHandDrawnStrokes(
      strokes,
      dims.width
    );
    mutateCurrentFrame((f) => ({ ...f, strokes: corrected }));
    pushHistory(corrected, bubbles, rig);
    setCanvasRevision((r) => r + 1);
    onToast(
      correctedCount > 0
        ? tr(`Mistari na maumbo ${correctedCount} yamesawazishwa kijiometria.`, `Geometrically aligned ${correctedCount} drawn shapes.`)
        : tr('Michoro yako tayari iko sawa na laini.', 'Your drawn strokes are already cleanly balanced.')
    );
  };

  const handleAddBubble = (kind: BubbleKind) => {
    const id = `bubble_${Date.now()}`;
    const defaults: Record<BubbleKind, { text: string; width: number; font: number }> = {
      speech: { text: tr('SEMA HAPA...', 'SPEECH...'), width: 28, font: 30 },
      thought: { text: tr('NAWAZA...', 'THINKING...'), width: 26, font: 28 },
      shout: { text: tr('OYEEE!', 'BOOM!'), width: 26, font: 34 },
      banner: { text: tr('KICHWA CHA KATUNI', 'CARTOON HEADLINE'), width: 46, font: 30 },
      free_text: { text: tr('ANDIKA HAPA', 'TEXT HERE'), width: 32, font: 30 },
    };
    const cfg = defaults[kind];
    const nextBubble: CartoonBubble = {
      id,
      kind,
      text: cfg.text,
      xPct: 50,
      yPct: kind === 'banner' ? 12 : 24,
      widthPct: cfg.width,
      fontSize: cfg.font,
      tailSide: 'left',
      textColor: kind === 'banner' ? '#FFFFFF' : '#0F172A',
    };
    const nextBubbles = [...bubbles, nextBubble];
    mutateCurrentFrame((f) => ({ ...f, bubbles: nextBubbles }));
    setSelectedBubbleId(id);
    setSelectedStrokeId(null);
    setTool('select');
    setMobilePanelTab('bubbles');
    pushHistory(strokes, nextBubbles, rig);
    setCanvasRevision((r) => r + 1);
  };

  // Convert Hand-Drawn 2D Strokes & Rig -> 3D Cartoon Scene (Zero AI)
  const handleConvert2DTo3D = useCallback(() => {
    const cartoonStrokes = strokes.filter((s) => !s.id.startsWith('hw_'));
    const convertedShapes = convert2DStrokesTo3DItems(cartoonStrokes, dims.width, dims.height, 0.28);

    setShapes3D((prev) => {
      const manualItems = prev.filter((item) => item.kind === 'primitive' || item.kind === 'tube_3d');
      return [...manualItems, ...convertedShapes];
    });

    if (rig && rig.visible) {
      const mappedChar: Scene3DCharacterItem = {
        id: 'char_from_2d_rig',
        name: tr('Mhusika Wako (2D→3D)', '2D Rig Character'),
        x: 0,
        y: 0,
        z: 0.45,
        scale: 1,
        rotYDeg: 0,
        skinColor: rig.skinColor || '#9A5B32',
        hairColor: rig.hairColor || '#1E293B',
        shirtColor: rig.shirtColor || '#0284C7',
        pantsColor: rig.pantsColor || '#1E293B',
        anim: 'wave',
        talkBubble: bubbles[0]?.text?.trim() || '',
      };
      setCharacters3D((prev) => {
        const others = prev.filter((c) => c.id !== 'char_from_2d_rig');
        return [mappedChar, ...others];
      });
    } else if (convertedShapes.length === 0 && characters3D.length === 0) {
      setCharacters3D([
        {
          id: `char3d_${Date.now()}`,
          name: tr('Katuni 3D #1', '3D Character #1'),
          x: 0,
          y: 0,
          z: 0,
          scale: 1,
          rotYDeg: 0,
          skinColor: '#9A5B32',
          hairColor: '#0F172A',
          shirtColor: '#0284C7',
          pantsColor: '#1E293B',
          anim: 'wave',
          talkBubble: bubbles[0]?.text?.trim() || 'Hujambo 3D!',
        },
      ]);
    }

    if (postTitle.trim() && videoText.title === 'Katuni Yangu 3D') {
      setVideoText((prev) => ({
        ...prev,
        title: postTitle.trim().slice(0, 60),
        message: (postCaption.trim() || prev.message).slice(0, 90),
      }));
    }

    setStudioMode('3d_cartoon');
    onToast(
      convertedShapes.length > 0 || rig?.visible
        ? tr(
            `Michoro ${convertedShapes.length} na mhusika wamegeuzwa kwenda 3D!`,
            `Converted ${convertedShapes.length} 2D drawings into 3D!`
          )
        : tr(
            'Studio ya Katuni 3D imefunguliwa! Ongeza mhusika au chora moja kwa moja 3D.',
            '3D Cartoon Studio ready! Add a character or draw with the 3D Pen.'
          )
    );
  }, [strokes, dims.width, dims.height, rig, bubbles, characters3D.length, postTitle, postCaption, videoText.title, tr, onToast]);

  const handleAddComicSfxStamp = (word: string) => {
    const id = `sfx_${Date.now()}`;
    const nextBubble: CartoonBubble = {
      id,
      kind: 'shout',
      text: word,
      xPct: 50,
      yPct: 26,
      widthPct: 25,
      fontSize: 38,
      tailSide: 'left',
      textColor: '#B80000',
      bgColor: '#FEF08A',
    };
    const nextBubbles = [...bubbles, nextBubble];
    mutateCurrentFrame((f) => ({ ...f, bubbles: nextBubbles }));
    setSelectedBubbleId(id);
    setTool('select');
    pushHistory(strokes, nextBubbles, rig);
    setCanvasRevision((r) => r + 1);
  };

  // Multi-frame Timeline Controls
  const handleSelectFrame = (idx: number) => {
    if (idx < 0 || idx >= frames.length) return;
    setIsPlayingAnim(false);
    setSelectedStrokeId(null);
    setSelectedBubbleId(null);
    setActiveFrameIndex(idx);
    const fr = frames[idx];
    historyRef.current = [];
    historyIdxRef.current = -1;
    pushHistory(fr.strokes, fr.bubbles, fr.rig, fr.id);
    setCanvasRevision((r) => r + 1);
  };

  const handleAddBlankFrame = () => {
    setIsPlayingAnim(false);
    const newId = `frame_${Date.now()}`;
    framePaintMapRef.current.set(newId, createEmptyPaintSet(dims.width, dims.height));
    const newFrame: CartoonFrameState = {
      id: newId,
      strokes: [],
      bubbles: [],
      rig: rig ? cloneAnatomyRig(rig) : null,
    };
    const nextFrames = [...frames, newFrame];
    setFrames(nextFrames);
    setActiveFrameIndex(nextFrames.length - 1);
    setCanvasRevision((r) => r + 1);
  };

  const handleDuplicateFrame = (transformNext?: (fr: CartoonFrameState) => CartoonFrameState) => {
    setIsPlayingAnim(false);
    const newId = `frame_${Date.now()}`;
    const srcPaint = ensurePaintSetForFrame(currentFrame.id);
    framePaintMapRef.current.set(newId, clonePaintSet(srcPaint));
    const baseCopy: CartoonFrameState = {
      id: newId,
      strokes: currentFrame.strokes.map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p })),
        rawPoints: s.rawPoints?.map((p) => ({ ...p })),
      })),
      bubbles: currentFrame.bubbles.map((b) => ({ ...b })),
      rig: currentFrame.rig ? cloneAnatomyRig(currentFrame.rig) : null,
    };
    const finalCopy = transformNext ? transformNext(baseCopy) : baseCopy;
    const nextFrames = [...frames];
    nextFrames.splice(safeFrameIndex + 1, 0, finalCopy);
    setFrames(nextFrames);
    setActiveFrameIndex(safeFrameIndex + 1);
    setCanvasRevision((r) => r + 1);
  };

  const handleDeleteFrame = () => {
    if (frames.length <= 1) return;
    setIsPlayingAnim(false);
    framePaintMapRef.current.delete(currentFrame.id);
    const nextFrames = frames.filter((_, idx) => idx !== safeFrameIndex);
    setFrames(nextFrames);
    setActiveFrameIndex(Math.max(0, safeFrameIndex - 1));
    setCanvasRevision((r) => r + 1);
  };

  const handleQuickStepRigMotion = (kind: 'walk_step' | 'blink_eye' | 'talk_mouth') => {
    handleDuplicateFrame((copy) => {
      if (kind === 'blink_eye' && copy.rig) {
        copy.rig.blinkState = copy.rig.blinkState === 'open' ? 'closed' : 'open';
        return copy;
      }
      if (kind === 'talk_mouth' && copy.rig) {
        const order: ('smile' | 'open_talk' | 'o_shape' | 'neutral')[] = [
          'smile',
          'open_talk',
          'o_shape',
          'neutral',
        ];
        const nextIdx = (order.indexOf(copy.rig.mouthExpr as typeof order[number]) + 1) % order.length;
        copy.rig.mouthExpr = order[nextIdx];
        return copy;
      }
      if (kind === 'walk_step') {
        if (copy.rig) {
          copy.rig = solveJointDragWithConstraints(
            copy.rig,
            'pelvis',
            copy.rig.pelvis.x + 22,
            copy.rig.pelvis.y
          );
          // Swing right arm slightly up/down for walking/waving motion
          const swingDir = safeFrameIndex % 2 === 0 ? -36 : 36;
          copy.rig = solveJointDragWithConstraints(
            copy.rig,
            'rWrist',
            copy.rig.rWrist.x + 12,
            copy.rig.rWrist.y + swingDir
          );
        } else {
          copy.strokes = copy.strokes.map((s) => transformStrokeTranslate(s, 22, 0));
        }
      }
      return copy;
    });
    onToast(tr('Frame mpya ya mwendo imeongezwa!', 'Motion keyframe added!'));
  };

  const handleClearLayer = (lid: LayerId) => {
    const pSet = ensurePaintSetForFrame(currentFrame.id);
    const ctx = pSet[lid].getContext('2d');
    if (ctx) ctx.clearRect(0, 0, pSet[lid].width, pSet[lid].height);
    const nextStrokes = strokes.filter((s) => s.layerId !== lid);
    mutateCurrentFrame((f) => ({ ...f, strokes: nextStrokes }));
    setSelectedStrokeId(null);
    pushHistory(nextStrokes, bubbles, rig);
    setCanvasRevision((r) => r + 1);
    onToast(tr('Safu imesafishwa.', 'Layer cleared.'));
  };

  const handleResetWholeCanvas = () => {
    framePaintMapRef.current.clear();
    const fid = 'frame_1';
    framePaintMapRef.current.set(fid, createEmptyPaintSet(dims.width, dims.height));
    setFrames([{ id: fid, strokes: [], bubbles: [], rig: null }]);
    setActiveFrameIndex(0);
    setSelectedStrokeId(null);
    setSelectedBubbleId(null);
    if (refPhotoUrl) URL.revokeObjectURL(refPhotoUrl);
    setRefPhotoBlob(null);
    setRefPhotoUrl('');
    setRefPhotoImg(null);
    setPublishedTopicId(null);
    historyRef.current = [];
    historyIdxRef.current = -1;
    pushHistory([], [], null, fid);
    setCanvasRevision((r) => r + 1);
    void clearStudioDraft(draftStorageKeyV5);
    if (userUid) void clearUserStudioDraftCloud(userUid, 'cartoon');
    onToast(tr('Karatasi mpya safi imeandaliwa!', 'Fresh blank canvas ready!'));
  };

  const applyTraceBlob = async (blob: Blob, toastMsgSw: string, toastMsgEn: string) => {
    const loaded = await blobToImageElement(blob);
    if (!loaded) {
      onToast(tr('Imeshindwa kupakia picha ya kurejelea.', 'Failed to load reference photo.'));
      return;
    }
    if (refPhotoUrl) URL.revokeObjectURL(refPhotoUrl);
    setRefPhotoBlob(blob);
    setRefPhotoUrl(loaded.objectUrl);
    setRefPhotoImg(loaded.img);
    setShowRefPhoto(true);
    setCanvasRevision((r) => r + 1);
    onToast(tr(toastMsgSw, toastMsgEn));
  };

  const autoCartoonTexts = useMemo(() => {
    const cleanTexts = bubbles
      .map((b) => ({ kind: b.kind, text: b.text.trim() }))
      .filter((b) => b.text.length > 0 && b.text !== 'ANDIKA HAPA' && b.text !== 'TEXT HERE');
    const banner = cleanTexts.find((b) => b.kind === 'banner');
    const first = cleanTexts[0];
    const autoTitle = (
      banner?.text ||
      first?.text ||
      tr('Katuni Iliyochorwa kwa Mkono · Malosha Forums', 'Hand-Drawn Cartoon · Malosha Forums')
    ).slice(0, 140);
    const bubbleLines = cleanTexts.map((b) => b.text);
    const normAutoTitle = autoTitle.replace(/\s+/g, ' ').trim().toLowerCase();
    let skippedTitleOnce = false;
    const secondaryBubbleLines = bubbleLines.filter((line) => {
      if (!skippedTitleOnce && line.replace(/\s+/g, ' ').trim().toLowerCase() === normAutoTitle) {
        skippedTitleOnce = true;
        return false;
      }
      return true;
    });
    const autoCaption =
      secondaryBubbleLines.join('\n\n') ||
      (bubbleLines.length > 0
        ? ''
        : tr(
            'Mchoro halisi wa katuni uliotengenezwa kwa mkono ndani ya Studio ya Malosha.',
            'Original hand-drawn cartoon created in Malosha Cartoon Studio.'
          ));
    return { autoTitle, autoCaption, bubbleLines };
  }, [bubbles, tr]);

  useEffect(() => {
    if (!hasCustomTitle) setPostTitle(autoCartoonTexts.autoTitle);
  }, [hasCustomTitle, autoCartoonTexts.autoTitle]);

  useEffect(() => {
    if (!hasCustomCaption) setPostCaption(autoCartoonTexts.autoCaption);
  }, [hasCustomCaption, autoCartoonTexts.autoCaption]);

  const exportCleanPngBlob = useCallback(
    async (scaleMultiplier = 1, format: 'image/png' | 'image/jpeg' = 'image/png'): Promise<Blob> => {
      const offscreen = createOffscreenCanvas(
        Math.round(dims.width * scaleMultiplier),
        Math.round(dims.height * scaleMultiplier)
      );
      const octx = offscreen.getContext('2d');
      if (octx && scaleMultiplier !== 1) {
        const tmp = createOffscreenCanvas(dims.width, dims.height);
        compositeCanvas(true, tmp, { forceWhiteBg: format === 'image/jpeg' });
        octx.drawImage(tmp, 0, 0, offscreen.width, offscreen.height);
      } else {
        compositeCanvas(true, offscreen, { forceWhiteBg: format === 'image/jpeg' });
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        offscreen.toBlob(resolve, format, format === 'image/jpeg' ? 0.94 : 1)
      );
      if (!blob) throw new Error('Failed to generate export image.');
      return blob;
    },
    [dims.width, dims.height, compositeCanvas]
  );

  const syncCartoonToMakalaBridge = useCallback(
    async (options?: { saveHistory?: boolean; uploadedImageUrl?: string; existingBlob?: Blob }) => {
      try {
        const blob = options?.existingBlob || (await exportCleanPngBlob(1, 'image/png'));
        const cleanTitle = (postTitle.trim() || autoCartoonTexts.autoTitle).slice(0, 140);
        const bodyDraft = buildStudioMakalaBody({
          headline: cleanTitle,
          subheadline:
            hasCustomCaption && postCaption.trim()
              ? postCaption.trim()
              : autoCartoonTexts.autoCaption,
          bubbles: autoCartoonTexts.bubbleLines,
        });
        await saveStudioMakalaSnapshot(
          {
            id: 'latest_cartoon',
            ownerUid: accountScope,
            source: 'cartoon',
            title: cleanTitle,
            subheadline: postCaption.trim() || autoCartoonTexts.autoCaption,
            bodyDraft,
            tags: parseTagsInput(postTagsRaw),
            imageBlob: blob,
            ...(options?.uploadedImageUrl ? { uploadedImageUrl: options.uploadedImageUrl } : {}),
            updatedAt: Date.now(),
          },
          options?.saveHistory ? { saveHistory: true } : undefined
        );
      } catch {
        // Non-fatal
      }
    },
    [accountScope, exportCleanPngBlob, postTitle, postCaption, hasCustomCaption, autoCartoonTexts, postTagsRaw]
  );

  const triggerDownloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const handleDownloadFormat = async (kind: 'png' | 'png_hd' | 'jpg' | 'svg' | 'gif' | 'video') => {
    setExportMenuOpen(false);
    setExporting(true);
    try {
      if (kind === 'png' || kind === 'png_hd') {
        const blob = await exportCleanPngBlob(kind === 'png_hd' ? 2 : 1, 'image/png');
        triggerDownloadBlob(blob, `malosha-katuni-${kind === 'png_hd' ? 'HD-' : ''}${Date.now()}.png`);
        await syncCartoonToMakalaBridge({ saveHistory: true, existingBlob: blob });
        onToast(tr('Katuni (PNG) imepakuliwa!', 'Cartoon PNG downloaded!'));
      } else if (kind === 'jpg') {
        const blob = await exportCleanPngBlob(1, 'image/jpeg');
        triggerDownloadBlob(blob, `malosha-katuni-${Date.now()}.jpg`);
        onToast(tr('Katuni (JPG) imepakuliwa!', 'Cartoon JPG downloaded!'));
      } else if (kind === 'svg') {
        const svgStr = exportCartoonToSvgString({
          width: dims.width,
          height: dims.height,
          background,
          strokes,
          rigSvgFragment: rig && rig.visible ? anatomyRigToSvgFragment(rig) : undefined,
          bubbles,
          showCornerBadge,
          cornerBadgeText,
          showSignature,
          signatureText,
        });
        const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        triggerDownloadBlob(svgBlob, `malosha-katuni-${Date.now()}.svg`);
        onToast(tr('Katuni ya Vector (SVG) imepakuliwa!', 'Vector SVG downloaded!'));
      } else if (kind === 'gif' || kind === 'video') {
        const renderedFrames = frames.map((fr) => {
          const fc = createOffscreenCanvas(dims.width, dims.height);
          compositeFrameToCanvas(fr, true, fc, {
            forceWhiteBg: kind === 'video' && background.mode === 'transparent',
          });
          return fc;
        });
        if (kind === 'gif') {
          const gifBlob = encodeCanvasesToAnimatedGif(renderedFrames, fps);
          triggerDownloadBlob(gifBlob, `malosha-katuni-anim-${Date.now()}.gif`);
          onToast(tr('Animation (GIF) imepakuliwa!', 'Animated GIF downloaded!'));
        } else {
          const vid = await exportCanvasesToVideoBlob(renderedFrames, fps, frames.length <= 2 ? 4 : 2);
          triggerDownloadBlob(vid.blob, `malosha-katuni-anim-${Date.now()}.${vid.ext}`);
          onToast(tr(`Video (.${vid.ext}) imepakuliwa!`, `Animation video (.${vid.ext}) downloaded!`));
        }
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Imeshindwa kupakua faili.', 'Export failed.'));
    } finally {
      setExporting(false);
    }
  };

  const handleShareCartoonAnywhere = async () => {
    setExporting(true);
    try {
      const blob = await exportCleanPngBlob(1, 'image/png');
      await syncCartoonToMakalaBridge({ saveHistory: true, existingBlob: blob });
      const file = new File([blob], `malosha-katuni-${Date.now()}.png`, { type: 'image/png' });
      const chosenTitle = postTitle.trim() || autoCartoonTexts.autoTitle;
      const rawCaption = postCaption.trim() || autoCartoonTexts.autoCaption;
      const normTitle = chosenTitle.replace(/\s+/g, ' ').trim().toLowerCase();
      const normCap = rawCaption.replace(/\s+/g, ' ').trim().toLowerCase();
      const dedupedCaption =
        !normCap || normCap === normTitle
          ? ''
          : rawCaption.toLowerCase().startsWith(chosenTitle.toLowerCase())
            ? rawCaption
                .slice(chosenTitle.length)
                .replace(/^[\s:;\-–—.|•]+/, '')
                .trim()
            : rawCaption;
      const shareText = [chosenTitle, dedupedCaption, 'https://maloshaforums.web.app']
        .filter(Boolean)
        .join('\n\n');

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        await navigator.share({ files: [file], text: shareText });
        onToast(tr('Katuni imeshirikiwa kikamilifu!', 'Cartoon shared successfully!'));
        return;
      }

      triggerDownloadBlob(blob, file.name);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText).catch(() => {});
      }
      onToast(tr('Katuni imepakuliwa na maelezo yamenakiliwa.', 'Cartoon downloaded and caption copied.'));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      onToast(tr('Imeshindwa kushiriki katuni.', 'Failed to share cartoon.'));
    } finally {
      setExporting(false);
    }
  };

  const handleSendCartoonToMakala = async () => {
    if (sendingToMakala) return;
    setSendingToMakala(true);
    try {
      const blob = await exportCleanPngBlob(1, 'image/png');
      await syncCartoonToMakalaBridge({ saveHistory: true, existingBlob: blob });
      setPendingStudioMakalaImportId('latest_cartoon', accountScope);
      onToast(tr('Inafungua Makala — mchoro wako na maelezo yatajijaza!', 'Opening Makala — drawing & notes auto-filled!'));
      onNavigateBoard?.('Makala');
    } catch {
      onToast(tr('Imeshindwa kutuma katuni kwenda Makala.', 'Failed to send cartoon to Makala.'));
    } finally {
      setSendingToMakala(false);
    }
  };

  const handlePublishCartoon = async () => {
    if (publishing) return;
    setPublishing(true);
    try {
      const blob = await exportCleanPngBlob(1, 'image/png');
      const file = new File([blob], `malosha-katuni-${Date.now()}.png`, { type: 'image/png' });
      const coverUrl = await uploadImageToCloudinary(file);
      const tags = parseTagsInput(postTagsRaw);
      const chosenTitle = postTitle.trim() || autoCartoonTexts.autoTitle;
      const rawBody = postCaption.trim() || autoCartoonTexts.autoCaption;
      const normTitle = chosenTitle.replace(/\s+/g, ' ').trim().toLowerCase();
      const normBody = rawBody.replace(/\s+/g, ' ').trim().toLowerCase();
      let chosenBody = rawBody;
      if (publishBoard === 'Kijiweni') {
        if (normBody === normTitle) {
          chosenBody = '';
        } else if (rawBody.toLowerCase().startsWith(chosenTitle.toLowerCase())) {
          chosenBody = rawBody
            .slice(chosenTitle.length)
            .replace(/^[\s:;\-–—.|•]+/, '')
            .trim();
        }
      } else if (!chosenBody) {
        chosenBody = chosenTitle;
      }
      const createdId = await onPublishToPlatform({
        title: chosenTitle,
        body: chosenBody,
        category: publishBoard,
        tags,
        coverImage: coverUrl,
      });
      await syncCartoonToMakalaBridge({
        saveHistory: true,
        existingBlob: blob,
        uploadedImageUrl: coverUrl,
      });
      if (typeof createdId === 'string' && createdId.trim()) setPublishedTopicId(createdId);
      onToast(tr(`Mchoro wako umechapishwa kwenye ${publishBoard}!`, `Your cartoon is live in ${publishBoard}!`));
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Imeshindwa kuchapisha.', 'Publish failed.'));
    } finally {
      setPublishing(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedStrokeId) {
          e.preventDefault();
          applyStrokeAction('delete');
        } else if (selectedBubbleId) {
          e.preventDefault();
          const next = bubbles.filter((b) => b.id !== selectedBubbleId);
          mutateCurrentFrame((f) => ({ ...f, bubbles: next }));
          setSelectedBubbleId(null);
          pushHistory(strokes, next, rig);
          setCanvasRevision((r) => r + 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const TOOL_ITEMS: { id: DrawingToolId; labelSw: string; labelEn: string; icon: React.ReactNode }[] = [
    { id: 'ink', labelSw: 'Wino', labelEn: 'Ink', icon: <PenTool className="h-4 w-4" /> },
    { id: 'pencil', labelSw: 'Penseli', labelEn: 'Pencil', icon: <Brush className="h-4 w-4" /> },
    { id: 'marker', labelSw: 'Kalamu', labelEn: 'Marker', icon: <PenTool className="h-4 w-4 stroke-[2.6]" /> },
    { id: 'dots', labelSw: 'Dots', labelEn: 'Dots', icon: <Grid className="h-4 w-4" /> },
    { id: 'crosshatch', labelSw: 'Hatch', labelEn: 'Hatch', icon: <Sparkles className="h-4 w-4" /> },
    { id: 'chalk', labelSw: 'Chaki', labelEn: 'Chalk', icon: <Brush className="h-4 w-4" /> },
    { id: 'shadow_soft', labelSw: 'Kivuli', labelEn: 'Shade', icon: <SunMedium className="h-4 w-4 opacity-70" /> },
    { id: 'highlight_glow', labelSw: 'Mwanga', labelEn: 'Light', icon: <SunMedium className="h-4 w-4" /> },
    { id: 'calligraphy', labelSw: 'Bapa', labelEn: 'Nib', icon: <Brush className="h-4 w-4 stroke-[2.6]" /> },
    { id: 'eraser', labelSw: 'Futa', labelEn: 'Erase', icon: <Eraser className="h-4 w-4" /> },
    { id: 'bucket', labelSw: 'Jaza', labelEn: 'Fill', icon: <PaintBucket className="h-4 w-4" /> },
    { id: 'select', labelSw: 'Rekebisha', labelEn: 'Edit', icon: <MousePointer className="h-4 w-4" /> },
    { id: 'pan', labelSw: 'Sogeza', labelEn: 'Pan', icon: <Hand className="h-4 w-4" /> },
    { id: 'line', labelSw: 'Mstari', labelEn: 'Line', icon: <Minus className="h-4 w-4" /> },
    { id: 'circle', labelSw: 'Duara', labelEn: 'Circle', icon: <Circle className="h-4 w-4" /> },
    { id: 'rect', labelSw: 'Mraba', labelEn: 'Box', icon: <Square className="h-4 w-4" /> },
    { id: 'triangle', labelSw: 'Pembe 3', labelEn: 'Tri', icon: <Triangle className="h-4 w-4" /> },
    { id: 'star', labelSw: 'Nyota', labelEn: 'Star', icon: <Star className="h-4 w-4" /> },
    { id: 'eyedropper', labelSw: 'Chota', labelEn: 'Pick', icon: <Pipette className="h-4 w-4" /> },
  ];

  const layerLabels: Record<LayerId, string> = {
    ink: tr('Wino (Mistari)', 'Ink (Lines)'),
    sketch: tr('Penseli (Mwongozo)', 'Pencil (Sketch)'),
    color: tr('Rangi (Ndani)', 'Color (Paint)'),
  };

  const houseHandStrokes = useMemo(
    () => strokes.filter((s) => s.id.startsWith('hw_')),
    [strokes]
  );

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 text-slate-900 sm:p-4">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h2 className="font-display text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
            {tr('Studio ya Katuni 2D/3D, Video & Ramani za Nyumba', 'Pro 2D/3D Cartoon, Video & House Plan Studio')}
          </h2>
          <p className="text-xs text-slate-600">
            {tr(
              'Chora 2D, badili kwenda katuni za 3D, rekodi video za MB chache na andika title/ujumbe, au chora ramani ya nyumba hadi 3D (Bila AI).',
              'Draw 2D cartoons, convert to 3D, export compact 3D videos with titles, or design 2D→3D architectural house plans (Zero AI).'
            )}
          </p>
        </div>

        {/* Workspace Mode Switcher: 2D Cartoon | House Plan 2D | 3D Cartoon & Video | 3D House */}
        <div className="flex w-full flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 sm:w-auto">
          {(
            [
              { id: '2d_cartoon', label: tr('2D Katuni', '2D Cartoon'), icon: <PenTool className="h-3.5 w-3.5" /> },
              { id: 'house_plan_2d', label: tr('Ramani Nyumba', 'House Plan'), icon: <Home className="h-3.5 w-3.5" /> },
              { id: '3d_cartoon', label: tr('3D Katuni & Video', '3D Cartoon'), icon: <Box className="h-3.5 w-3.5" /> },
              { id: '3d_house', label: tr('Nyumba ya 3D', '3D House'), icon: <Home className="h-3.5 w-3.5 text-amber-500" /> },
            ] as { id: CartoonStudioMode; label: string; icon: React.ReactNode }[]
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setStudioMode(m.id)}
              className={`inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-extrabold whitespace-nowrap transition-colors sm:flex-none ${
                studioMode === m.id
                  ? 'bg-[#0E2640] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              {m.icon}
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        {(studioMode === '2d_cartoon' || studioMode === 'house_plan_2d') && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={historyMeta.idx <= 0}
              onClick={handleUndo}
              title={tr('Rudi Nyuma (Undo)', 'Undo')}
              aria-label={tr('Rudi Nyuma', 'Undo')}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={historyMeta.idx >= historyMeta.len - 1}
              onClick={handleRedo}
              title={tr('Songa Mbele (Redo)', 'Redo')}
              aria-label={tr('Songa Mbele', 'Redo')}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setCanvasZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                aria-label={tr('Punguza Zoom', 'Zoom Out')}
                className="flex min-h-[40px] min-w-[36px] items-center justify-center text-slate-700 hover:bg-slate-100"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCanvasZoom(1)}
                title={tr('Rudisha 100%', 'Reset Zoom')}
                className="px-1.5 text-xs font-bold tabular-nums text-slate-700"
              >
                {Math.round(canvasZoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setCanvasZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                aria-label={tr('Ongeza Zoom', 'Zoom In')}
                className="flex min-h-[40px] min-w-[36px] items-center justify-center text-slate-700 hover:bg-slate-100"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPreviewClean((p) => !p)}
              className={`inline-flex min-h-[40px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap ${
                previewClean
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {previewClean ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              <span className="hidden sm:inline">{previewClean ? tr('Hariri', 'Edit') : tr('Hakiki', 'Preview')}</span>
            </button>

            <button
              type="button"
              onClick={handleResetWholeCanvas}
              title={tr('Karatasi Mpya', 'New Blank Sheet')}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{tr('Mpya', 'New')}</span>
            </button>

            {/* Multi-Format Export Dropdown */}
            <div className="relative">
              <button
                type="button"
                disabled={exporting}
                onClick={() => setExportMenuOpen((o) => !o)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 text-xs font-bold text-white hover:bg-[#163A5F] disabled:opacity-60 whitespace-nowrap"
              >
                {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                <span>{tr('Pakua', 'Export')}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {exportMenuOpen && (
                <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => void handleDownloadFormat('png')}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <span>PNG (Kawaida / Alpha)</span>
                    <span className="text-[10px] text-slate-500">1x</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadFormat('png_hd')}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <span>PNG High-Res HD</span>
                    <span className="text-[10px] text-emerald-700">2x HD</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadFormat('jpg')}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <span>JPG Picha</span>
                    <span className="text-[10px] text-slate-500">.jpg</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadFormat('svg')}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <span>SVG Vector Halisi</span>
                    <span className="text-[10px] text-sky-700">.svg</span>
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => void handleDownloadFormat('gif')}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                  >
                    <span>Animated GIF</span>
                    <span className="text-[10px]">.gif</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadFormat('video')}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                  >
                    <span>Video Animation</span>
                    <span className="text-[10px]">MP4/WebM</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Interactive 3D Cartoon / 3D Video / 3D House Stage */}
      {(studioMode === '3d_cartoon' || studioMode === '3d_house') ? (
        <ThreeDCartoonAndHouseStudio
          activeMode={studioMode}
          scrollGuardLocked={scrollGuardLocked}
          onToggleScrollGuard={() => setScrollGuardLocked((v) => !v)}
          shapes3D={shapes3D}
          characters3D={characters3D}
          housePlan={housePlan}
          handStrokesInHousePlan={houseHandStrokes}
          canvasWidth={dims.width}
          canvasHeight={dims.height}
          videoText={videoText}
          onChangeVideoText={setVideoText}
          onAddPrimitive3D={(kind: Primitive3DKind) => {
            setShapes3D((prev) => [
              ...prev,
              {
                id: `prim_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                kind: 'primitive',
                label: `${kind.toUpperCase()} #${prev.length + 1}`,
                primitive: kind,
                color: brushColor,
                fillColor: brushColor === '#0F172A' ? '#0284C7' : brushColor,
                depth: 0.4,
                bevel: true,
                x: (prev.length % 4) * 1.1 - 1.5,
                y: 0.55,
                z: Math.floor(prev.length / 4) * -0.8,
                scale: 1,
                rotYDeg: 0,
              },
            ]);
          }}
          onAddCharacter3D={() => {
            setCharacters3D((prev) => [
              ...prev,
              {
                id: `char3d_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                name: tr(`Mhusika 3D #${prev.length + 1}`, `3D Character #${prev.length + 1}`),
                x: (prev.length % 3) * 1.2 - 1.0,
                y: 0,
                z: 0.2,
                scale: 1,
                rotYDeg: 0,
                skinColor: rig?.skinColor || '#9A5B32',
                hairColor: rig?.hairColor || '#0F172A',
                shirtColor: brushColor === '#FFFFFF' ? '#0284C7' : brushColor,
                pantsColor: '#1E293B',
                anim: 'wave',
                talkBubble: '',
              },
            ]);
          }}
          onUpdateCharacter3D={(id, patch) => {
            setCharacters3D((prev) =>
              prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
            );
          }}
          onUpdateShape3D={(id, patch) => {
            setShapes3D((prev) =>
              prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
            );
          }}
          onAddTube3D={(pts3D) => {
            setShapes3D((prev) => [
              ...prev,
              {
                id: `tube3d_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                kind: 'tube_3d',
                label: tr(`Mchoro 3D #${prev.length + 1}`, `3D Stroke #${prev.length + 1}`),
                points3D: pts3D,
                color: brushColor,
                depth: 0.1,
                bevel: false,
                x: 0,
                y: 0,
                z: 0,
                scale: 1,
                rotYDeg: 0,
              },
            ]);
          }}
          onDeleteItem3D={(id) => {
            setShapes3D((prev) => prev.filter((s) => s.id !== id));
            setCharacters3D((prev) => prev.filter((c) => c.id !== id));
          }}
          onConvert2DTo3D={handleConvert2DTo3D}
          onUpdateHousePlan={setHousePlan}
          onToast={onToast}
        />
      ) : (
      /* Main 3-Zone 2D Studio Grid (Cartoon 2D & House Plan 2D) */
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[80px_minmax(0,1fr)_355px]">
        {/* Left Tool Rail (19 Complete Tools) */}
        <div className="order-2 flex gap-1.5 overflow-x-auto pb-1 lg:order-1 lg:max-h-[780px] lg:flex-col lg:overflow-y-auto lg:pb-0">
          {TOOL_ITEMS.map((item) => {
            const active = tool === item.id && !(studioMode === 'house_plan_2d' && activeHouseTool);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveHouseTool(null);
                  setTool(item.id);
                  if (item.id !== 'select') setSelectedStrokeId(null);
                }}
                title={tr(item.labelSw, item.labelEn)}
                className={`flex min-h-[46px] min-w-[54px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1 text-[10px] font-bold transition-colors lg:w-full ${
                  active
                    ? 'border-[#0E2640] bg-[#0E2640] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item.icon}
                <span className="truncate max-w-full">{tr(item.labelSw, item.labelEn)}</span>
              </button>
            );
          })}
        </div>

        {/* Center Stage: Quick Bar + Canvas + Animation Timeline */}
        <div className="order-1 space-y-2.5 lg:order-2">
          {/* Quick Color & Geometry Assists */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <label
                title={tr('Chagua Rangi', 'Custom Color')}
                className="relative flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-slate-300 shadow-xs"
                style={{ backgroundColor: brushColor }}
              >
                <input
                  type="color"
                  value={brushColor}
                  onChange={(e) => setBrushColor(e.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
              {QUICK_PALETTE.slice(0, 9).map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setBrushColor(hex)}
                  aria-label={`Rangi ${hex}`}
                  className={`h-7 w-7 rounded-md border transition-transform ${
                    brushColor.toLowerCase() === hex.toLowerCase()
                      ? 'scale-110 border-[#0E2640] ring-2 ring-amber-400'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoSmooth((v) => !v)}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 text-xs font-semibold whitespace-nowrap ${
                  autoSmooth ? 'border-sky-600 bg-sky-50 text-sky-900' : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{tr('Stabilizer', 'Stabilizer')}</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoSnapShapes((v) => !v)}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 text-xs font-semibold whitespace-nowrap ${
                  autoSnapShapes
                    ? 'border-amber-500 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Circle className="h-3.5 w-3.5" />
                <span>{tr('Maumbo', 'Snap')}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setSymmetry((s) =>
                    s === 'none' ? 'horizontal' : s === 'horizontal' ? 'vertical' : 'none'
                  )
                }
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 text-xs font-semibold whitespace-nowrap ${
                  symmetry !== 'none'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                <span>
                  {symmetry === 'none' ? tr('Kioo', 'Mirror') : symmetry === 'horizontal' ? 'L/R' : 'T/B'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSpeedLinesAura((v) => !v)}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 text-xs font-semibold whitespace-nowrap ${
                  speedLinesAura
                    ? 'border-purple-600 bg-purple-50 text-purple-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{tr('Mistari Kasi', 'Speed Lines')}</span>
              </button>

              <button
                type="button"
                onClick={handleConvert2DTo3D}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0E2640] px-2.5 text-xs font-extrabold text-white hover:bg-[#163A5F] whitespace-nowrap"
              >
                <Box className="h-3.5 w-3.5 text-amber-300" />
                <span>{tr('Badili → 3D', '2D → 3D')}</span>
              </button>
            </div>
          </div>

          {/* House Plan Architectural Builder Bar (when in House Plan 2D mode) */}
          {studioMode === 'house_plan_2d' && (
            <HousePlanBuilderPanel
              housePlan={housePlan}
              activeHouseTool={activeHouseTool}
              activeFurnitureKind={activeFurnitureKind}
              pendingRoomLabel={pendingRoomLabel}
              onChangeHousePlan={(next) => {
                setHousePlan(next);
                setCanvasRevision((r) => r + 1);
              }}
              onSelectHouseTool={(t) => {
                setActiveHouseTool(t);
                if (scrollGuardLocked) setScrollGuardLocked(false);
              }}
              onChangeFurnitureKind={setActiveFurnitureKind}
              onChangePendingRoomLabel={setPendingRoomLabel}
              onOpenHouseIn3D={() => setStudioMode('3d_house')}
            />
          )}

          {/* Scroll Guard Banner right above Canvas (identical protection to Poster Studio) */}
          <ScrollGuardBanner
            locked={scrollGuardLocked}
            onToggle={() => setScrollGuardLocked((v) => !v)}
            compact
          />

          {/* Drawing Viewport Stage */}
          <div
            ref={scrollContainerRef}
            className="relative max-h-[62vh] overflow-auto rounded-xl border border-slate-300 bg-slate-200/80 p-2 sm:p-4"
          >
            <div
              className="mx-auto flex items-center justify-center transition-transform duration-150"
              style={{
                width: `${Math.round(canvasZoom * 100)}%`,
                minWidth: '100%',
              }}
            >
              <canvas
                ref={displayCanvasRef}
                width={dims.width}
                height={dims.height}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={finalizeCanvasPointer}
                onPointerCancel={finalizeCanvasPointer}
                className={`w-full max-w-[780px] rounded-lg border border-slate-300 bg-white shadow-sm ${
                  scrollGuardLocked
                    ? 'touch-pan-y cursor-grab'
                    : `touch-none ${
                        tool === 'pan'
                          ? 'cursor-grab active:cursor-grabbing'
                          : tool === 'select'
                            ? 'cursor-default'
                            : 'cursor-crosshair'
                      }`
                }`}
                style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
              />
            </div>
          </div>

          {/* Selected Vector Stroke Refinement Bar */}
          {selectedStroke && (
            <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/75 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900">
                  {tr('Rekebisha Mchoro Uliochaguliwa', 'Refine Selected Stroke')}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyStrokeAction('duplicate')}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{tr('Nakili', 'Copy')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyStrokeAction('delete')}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 text-xs font-semibold text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{tr('Futa', 'Del')}</span>
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyStrokeAction('smooth_more')}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#0E2640] px-2.5 text-xs font-bold text-white"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>{tr('Lainisha', 'Smooth')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('straight_line')}
                  className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold"
                >
                  {tr('Mstari', 'Line')}
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('fit_circle')}
                  className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold"
                >
                  {tr('Duara', 'Circle')}
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('fit_rect')}
                  className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold"
                >
                  {tr('Mraba', 'Box')}
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('rotate_left')}
                  className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold"
                >
                  <RotateCcw className="inline h-3.5 w-3.5" /> -15°
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('rotate_right')}
                  className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold"
                >
                  <RotateCw className="inline h-3.5 w-3.5" /> +15°
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('flip_h')}
                  className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold"
                >
                  {tr('Geuza', 'Flip')}
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('bring_front')}
                  className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('send_back')}
                  className="min-h-[32px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <input
                  type="color"
                  value={selectedStroke.color}
                  onChange={(e) => patchSelectedStrokeStyle({ color: e.target.value })}
                  className="h-7 w-7 cursor-pointer rounded border border-slate-300"
                />
                {selectedStroke.closed && (
                  <input
                    type="color"
                    value={
                      selectedStroke.fillColor && selectedStroke.fillColor !== 'transparent'
                        ? selectedStroke.fillColor
                        : '#FFFFFF'
                    }
                    onChange={(e) => patchSelectedStrokeStyle({ fillColor: e.target.value })}
                    className="h-7 w-7 cursor-pointer rounded border border-slate-300"
                  />
                )}
              </div>
            </div>
          )}

          {/* Frame-by-Frame Animation Timeline Bar */}
          <AnimationTimelineBar
            frameCount={frames.length}
            activeFrameIndex={safeFrameIndex}
            fps={fps}
            onionSkin={onionSkin}
            isPlaying={isPlayingAnim}
            exportingAnim={exporting}
            onSelectFrame={handleSelectFrame}
            onAddBlankFrame={handleAddBlankFrame}
            onDuplicateFrame={() => handleDuplicateFrame()}
            onDeleteFrame={handleDeleteFrame}
            onTogglePlay={() => setIsPlayingAnim((p) => !p)}
            onChangeFps={setFps}
            onToggleOnionSkin={() => setOnionSkin((o) => !o)}
            onQuickStepRigMotion={handleQuickStepRigMotion}
            onExportGif={() => void handleDownloadFormat('gif')}
            onExportVideo={() => void handleDownloadFormat('video')}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              {tr('Safu:', 'Layer:')} <strong className="text-slate-900">{layerLabels[activeLayer]}</strong> ·{' '}
              {tr(`Michoro: ${strokes.length}`, `Strokes: ${strokes.length}`)} ·{' '}
              {rig?.visible ? tr('Mhusika Yupo', 'Rig Active') : tr('Bila Mhusika', 'Free Canvas')}
            </span>
            <span>{tr('Tumia "Sogeza" au Zoom kukuza na kuhamisha karatasi.', 'Use "Pan" or Zoom to navigate closely.')}</span>
          </div>
        </div>

        {/* Right Inspector Rail (Accordion + Mobile Switcher) */}
        <div className="order-3 space-y-2.5">
          {/* Mobile Quick Switcher */}
          <div className="grid grid-cols-6 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 lg:hidden">
            {(
              [
                { id: 'brush', label: tr('Kalamu', 'Brush') },
                { id: 'anatomy', label: tr('Mwili/3D', 'Body/3D') },
                { id: 'color', label: tr('Rangi', 'Color') },
                { id: 'bubbles', label: tr('Maneno', 'Text') },
                { id: 'layers', label: tr('Safu', 'Layers') },
                { id: 'publish', label: tr('Post', 'Post') },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMobilePanelTab(t.id)}
                className={`min-h-[38px] rounded-md px-1 text-[10px] font-bold transition-colors ${
                  mobilePanelTab === t.id ? 'bg-white text-[#0E2640] shadow-xs' : 'text-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* 1. Smart Anatomy, Templates & 3D Guide */}
          <div className={mobilePanelTab === 'anatomy' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('1. Smart Anatomy, Violezo (8) & 3D Guide', '1. Smart Anatomy, Templates & 3D')}
              subtitle={anatomySubMode === '3d' ? '3D Three.js' : rig?.visible ? tr('Viungo Hai', 'Rig Active') : tr('Violezo', 'Templates')}
              icon={<UserCheck className="h-3.5 w-3.5 text-[#0E2640]" />}
              defaultOpen={true}
            >
              <CartoonAnatomyAnd3DPanel
                rig={rig}
                scrollGuardLocked={scrollGuardLocked}
                onToggleScrollGuard={() => setScrollGuardLocked((v) => !v)}
                onCreateOrResetRig={handleCreateTemplateOrRig}
                onUpdateRig={handleUpdateRig}
                onToggleRigVisible={() => {
                  if (!rig) return;
                  handleUpdateRig({ ...rig, visible: !rig.visible }, true);
                }}
                onAutoCorrectHandStrokes={handleAutoCorrectHandStrokes}
                onCapture3DPoseBlob={(blob) => {
                  void applyTraceBlob(
                    blob,
                    'Mkao wa 3D umewekwa chini ya karatasi — chora juu yake kwa mkono!',
                    '3D pose placed below canvas — trace it by hand!'
                  );
                }}
                onToast={onToast}
                activeSubMode={anatomySubMode}
                onChangeSubMode={setAnatomySubMode}
              />
            </StudioAccordion>
          </div>

          {/* 2. Kalamu, Unene & Stabilizer */}
          <div className={mobilePanelTab === 'brush' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('2. Kalamu, Unene & Line Stabilizer', '2. Brush, Size & Line Stabilizer')}
              subtitle={`${brushSize}px · ${brushOpacity}%`}
              icon={<SlidersHorizontal className="h-3.5 w-3.5 text-[#0E2640]" />}
              defaultOpen={false}
            >
              <div className="space-y-2.5">
                <SafeRangeSlider
                  label={tr('Unene wa Kalamu', 'Brush Size')}
                  valueText={`${brushSize} px`}
                  value={brushSize}
                  min={1}
                  max={44}
                  locked={scrollGuardLocked}
                  onRequestUnlock={() => setScrollGuardLocked(false)}
                  onChange={setBrushSize}
                />
                <SafeRangeSlider
                  label={tr('Uwazi wa Wino', 'Stroke Opacity')}
                  valueText={`${brushOpacity}%`}
                  value={brushOpacity}
                  min={10}
                  max={100}
                  locked={scrollGuardLocked}
                  onRequestUnlock={() => setScrollGuardLocked(false)}
                  onChange={setBrushOpacity}
                />
                <SafeRangeSlider
                  label={tr('Line Stabilizer (Kulainisha)', 'Line Stabilizer Level')}
                  valueText={`${smoothLevel}/10`}
                  value={smoothLevel}
                  min={0}
                  max={10}
                  locked={scrollGuardLocked}
                  onRequestUnlock={() => setScrollGuardLocked(false)}
                  onChange={setSmoothLevel}
                />
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                  <span className="font-semibold text-slate-700">{tr('Ndani ya Umbo:', 'Shape Fill:')}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShapeFillColor('transparent')}
                      className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
                        shapeFillColor === 'transparent'
                          ? 'border-[#0E2640] bg-[#0E2640] text-white'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {tr('Wazi', 'None')}
                    </button>
                    <input
                      type="color"
                      value={shapeFillColor === 'transparent' ? '#FEF08A' : shapeFillColor}
                      onChange={(e) => setShapeFillColor(e.target.value)}
                      className="h-7 w-9 cursor-pointer rounded border border-slate-300"
                    />
                  </div>
                </div>
              </div>
            </StudioAccordion>
          </div>

          {/* 3. Cartoon Coloring & Background Studio */}
          <div className={mobilePanelTab === 'color' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('3. Coloring Studio, Ngozi & Mandhari', '3. Coloring, Skin, Hair & Background')}
              subtitle={background.mode}
              icon={<Palette className="h-3.5 w-3.5 text-[#0E2640]" />}
              defaultOpen={false}
            >
              <CartoonColoringStudioPanel
                rig={rig}
                scrollGuardLocked={scrollGuardLocked}
                onToggleScrollGuard={() => setScrollGuardLocked((v) => !v)}
                onUpdateRig={handleUpdateRig}
                shapeGradient={shapeGradient}
                onChangeShapeGradient={setShapeGradient}
                background={background}
                onChangeBackground={(bg) => {
                  setBackground(bg);
                  setCanvasRevision((r) => r + 1);
                }}
                onSelectBrushColor={setBrushColor}
              />
            </StudioAccordion>
          </div>

          {/* 4. Safu (Layers), Vipande & Kufuatizia */}
          <div className={mobilePanelTab === 'layers' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('4. Safu (Layers), Vipande & Rejea', '4. Layers, Panels & Guides')}
              subtitle={`${layerLabels[activeLayer]} · ${aspect}`}
              icon={<Layers className="h-3.5 w-3.5 text-[#0E2640]" />}
              defaultOpen={false}
            >
              <div className="space-y-2.5">
                {(['ink', 'sketch', 'color'] as LayerId[]).map((lid) => {
                  const cfg = layerConfigs[lid];
                  const isCurrent = activeLayer === lid;
                  return (
                    <div
                      key={lid}
                      className={`rounded-lg border p-2 ${
                        isCurrent ? 'border-[#0E2640] bg-sky-50/60' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveLayer(lid)}
                          className="flex-1 text-left text-xs font-bold text-slate-900"
                        >
                          {layerLabels[lid]}
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setLayerConfigs((prev) => ({
                                ...prev,
                                [lid]: { ...prev[lid], visible: !prev[lid].visible },
                              }))
                            }
                            className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white"
                          >
                            {cfg.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-rose-500" />}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setLayerConfigs((prev) => ({
                                ...prev,
                                [lid]: { ...prev[lid], locked: !prev[lid].locked },
                              }))
                            }
                            className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white"
                          >
                            {cfg.locked ? <Lock className="h-3.5 w-3.5 text-amber-600" /> : <Unlock className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleClearLayer(lid)}
                            className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={hideSketchOnExport}
                    onChange={(e) => setHideSketchOnExport(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0E2640]"
                  />
                  <span>{tr('Ficha safu ya Penseli ukipakua', 'Hide Sketch layer on export')}</span>
                </label>

                <div className="grid grid-cols-4 gap-1 pt-1">
                  {(Object.keys(ASPECT_DIMENSIONS) as CartoonAspect[]).map((asp) => (
                    <button
                      key={asp}
                      type="button"
                      onClick={() => setAspect(asp)}
                      className={`min-h-[32px] rounded text-xs font-bold ${
                        aspect === asp ? 'bg-[#0E2640] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {asp}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'single', label: '1' },
                      { id: 'two_cols', label: '2' },
                      { id: 'three_strip', label: '3' },
                      { id: 'four_grid', label: '2×2' },
                    ] as const
                  ).map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => setPanelLayout(pl.id)}
                      className={`min-h-[32px] rounded text-xs font-bold ${
                        panelLayout === pl.id ? 'bg-[#0E2640] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {tr(`Panel ${pl.label}`, `Panel ${pl.label}`)}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'none', label: tr('Guide: Off', 'Off') },
                      { id: 'thirds', label: '3×3' },
                      { id: 'face_head', label: tr('Kichwa', 'Head') },
                      { id: 'perspective', label: 'Persp' },
                      { id: 'ruled', label: 'Grid' },
                    ] as const
                  ).map((gg) => (
                    <button
                      key={gg.id}
                      type="button"
                      onClick={() => setGuideGrid(gg.id)}
                      className={`min-h-[30px] rounded px-2 text-[11px] font-bold ${
                        guideGrid === gg.id ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {gg.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 border-t border-slate-100 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => refInputRef.current?.click()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>{tr('Weka Picha ya Kufuatizia', 'Trace Reference Image')}</span>
                    </button>
                    <input
                      ref={refInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          void applyTraceBlob(
                            f,
                            'Picha ya kurejelea imewekwa chini — chora juu yake!',
                            'Reference image placed below canvas!'
                          );
                        }
                        e.target.value = '';
                      }}
                    />
                    {refPhotoImg && (
                      <button
                        type="button"
                        onClick={() => setShowRefPhoto((p) => !p)}
                        className="text-xs font-bold text-[#0E2640] underline"
                      >
                        {showRefPhoto ? tr('Ficha', 'Hide') : tr('Onyesha', 'Show')}
                      </button>
                    )}
                  </div>
                  {refPhotoImg && (
                    <SafeRangeSlider
                      label={tr('Uwazi wa Rejea', 'Trace Opacity')}
                      valueText={`${refPhotoOpacity}%`}
                      value={refPhotoOpacity}
                      min={10}
                      max={90}
                      locked={scrollGuardLocked}
                      onRequestUnlock={() => setScrollGuardLocked(false)}
                      onChange={setRefPhotoOpacity}
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2">
                  <label className="text-[11px] font-bold text-slate-700">
                    <div className="flex justify-between">
                      <span>{tr('Nembo', 'Badge')}</span>
                      <button type="button" onClick={() => setShowCornerBadge((p) => !p)} className="text-[#0E2640] underline">
                        {showCornerBadge ? tr('Ficha', 'Hide') : tr('Onyesha', 'Show')}
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={8}
                      value={cornerBadgeText}
                      onChange={(e) => setCornerBadgeText(e.target.value)}
                      className="mt-1 h-8 w-full rounded border border-slate-300 px-2 text-xs font-bold"
                    />
                  </label>
                  <label className="text-[11px] font-bold text-slate-700">
                    <div className="flex justify-between">
                      <span>{tr('Saini', 'Signature')}</span>
                      <button type="button" onClick={() => setShowSignature((p) => !p)} className="text-[#0E2640] underline">
                        {showSignature ? tr('Ficha', 'Hide') : tr('Onyesha', 'Show')}
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={26}
                      value={signatureText}
                      onChange={(e) => setSignatureText(e.target.value)}
                      className="mt-1 h-8 w-full rounded border border-slate-300 px-2 text-xs font-bold"
                    />
                  </label>
                </div>
              </div>
            </StudioAccordion>
          </div>

          {/* 5. Mapovu ya Maneno */}
          <div className={mobilePanelTab === 'bubbles' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('5. Mapovu ya Maneno & Maandishi', '5. Speech Bubbles & Comic Text')}
              subtitle={tr(`${bubbles.length} vimeongezwa`, `${bubbles.length} added`)}
              icon={<MessageCircle className="h-3.5 w-3.5 text-[#0E2640]" />}
              defaultOpen={false}
            >
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  <button type="button" onClick={() => handleAddBubble('speech')} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold">+ {tr('Mazungumzo', 'Speech')}</button>
                  <button type="button" onClick={() => handleAddBubble('thought')} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold">+ {tr('Wazo', 'Thought')}</button>
                  <button type="button" onClick={() => handleAddBubble('shout')} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold">+ {tr('Mlipuko', 'Shout')}</button>
                  <button type="button" onClick={() => handleAddBubble('banner')} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold">+ {tr('Kibao', 'Banner')}</button>
                  <button type="button" onClick={() => handleAddBubble('free_text')} className="col-span-2 min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold">
                    <Type className="mr-1 inline h-3.5 w-3.5" />
                    {tr('Maandishi Huru', 'Free Text')}
                  </button>
                </div>

                {/* One-Tap Comic Action SFX Stamps */}
                <div className="flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase mr-1">SFX:</span>
                  {['POW!', 'BOOM!', 'HAHA!', 'ZAP!', 'WOOW!'].map((sfx) => (
                    <button
                      key={sfx}
                      type="button"
                      onClick={() => handleAddComicSfxStamp(sfx)}
                      className="min-h-[28px] rounded border border-amber-400 bg-amber-100 px-2 text-[11px] font-black text-red-700 hover:bg-amber-200"
                    >
                      {sfx}
                    </button>
                  ))}
                </div>

                {selectedBubble && (
                  <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50/70 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-900">{tr('Hariri Povu', 'Edit Bubble')}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = bubbles.filter((b) => b.id !== selectedBubble.id);
                          mutateCurrentFrame((f) => ({ ...f, bubbles: next }));
                          setSelectedBubbleId(null);
                          pushHistory(strokes, next, rig);
                        }}
                        className="text-xs font-bold text-rose-600 hover:underline"
                      >
                        {tr('Futa', 'Remove')}
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={selectedBubble.text}
                      onChange={(e) =>
                        mutateCurrentFrame((f) => ({
                          ...f,
                          bubbles: f.bubbles.map((b) =>
                            b.id === selectedBubble.id ? { ...b, text: e.target.value } : b
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-semibold">
                      <label>
                        {tr('Herufi', 'Font')}
                        <input
                          type="range"
                          min={18}
                          max={64}
                          value={selectedBubble.fontSize}
                          onChange={(e) =>
                            mutateCurrentFrame((f) => ({
                              ...f,
                              bubbles: f.bubbles.map((b) =>
                                b.id === selectedBubble.id ? { ...b, fontSize: Number(e.target.value) } : b
                              ),
                            }))
                          }
                          className="mt-1 w-full accent-[#0E2640]"
                        />
                      </label>
                      <label>
                        {tr('Upana', 'Width')}
                        <input
                          type="range"
                          min={16}
                          max={80}
                          value={selectedBubble.widthPct}
                          onChange={(e) =>
                            mutateCurrentFrame((f) => ({
                              ...f,
                              bubbles: f.bubbles.map((b) =>
                                b.id === selectedBubble.id ? { ...b, widthPct: Number(e.target.value) } : b
                              ),
                            }))
                          }
                          className="mt-1 w-full accent-[#0E2640]"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </StudioAccordion>
          </div>

          {/* 6. Chapisha & Makala */}
          <div className={mobilePanelTab === 'publish' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('6. Chapisha, Shiriki & Makala', '6. Publish, Share & Makala')}
              subtitle={publishBoard}
              icon={<Send className="h-3.5 w-3.5 text-emerald-700" />}
              defaultOpen={false}
            >
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Kijiweni', 'Fursa', 'Makala'] as PrimaryBoard[]).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setPublishBoard(b)}
                      className={`min-h-[34px] rounded-lg text-xs font-bold ${
                        publishBoard === b ? 'bg-[#0E2640] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={postTitle}
                  maxLength={140}
                  onChange={(e) => {
                    setPostTitle(e.target.value);
                    setHasCustomTitle(e.target.value.trim().length > 0 && e.target.value.trim() !== autoCartoonTexts.autoTitle);
                  }}
                  placeholder={tr('Kichwa cha katuni yako...', 'Cartoon headline...')}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs"
                />
                <textarea
                  rows={2}
                  value={postCaption}
                  maxLength={publishBoard === 'Makala' ? undefined : 8000}
                  onChange={(e) => {
                    setPostCaption(e.target.value);
                    setHasCustomCaption(e.target.value.trim().length > 0 && e.target.value.trim() !== autoCartoonTexts.autoCaption);
                  }}
                  placeholder={tr('Maelezo ya katuni kwa jamii...', 'Caption...')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={postTagsRaw}
                  onChange={(e) => setPostTagsRaw(e.target.value)}
                  placeholder="katuni, mchoro, sanaa"
                  className="h-8 w-full rounded-lg border border-slate-300 px-3 text-xs"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={() => void handlePublishCartoon()}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span>{publishing ? tr('Inachapisha...', 'Publishing...') : tr(`Chapisha (${publishBoard})`, `Publish`)}</span>
                  </button>
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={() => void handleShareCartoonAnywhere()}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#0E2640] px-3 text-xs font-bold text-white"
                  >
                    <Share2 className="h-4 w-4 text-amber-300" />
                    <span>Share</span>
                  </button>
                </div>

                {publishedTopicId && onOpenPublishedTopic && (
                  <button
                    type="button"
                    onClick={() => onOpenPublishedTopic(publishedTopicId)}
                    className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-800"
                  >
                    <Check className="h-4 w-4" />
                    <span>{tr('Fungua Chapisho Lililowekwa', 'Open Published Post')}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={sendingToMakala}
                  onClick={() => void handleSendCartoonToMakala()}
                  className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#B80000] bg-red-50 px-3 text-xs font-bold text-[#B80000] hover:bg-red-100 disabled:opacity-60"
                >
                  {sendingToMakala ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Newspaper className="h-3.5 w-3.5" />}
                  <span>{tr('Andika Makala na Katuni Hii', 'Use in Makala Article')}</span>
                </button>
              </div>
            </StudioAccordion>
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
