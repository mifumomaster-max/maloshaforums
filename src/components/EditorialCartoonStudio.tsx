import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Brush,
  Check,
  Circle,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Grid,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  MessageCircle,
  Minus,
  MousePointer,
  Newspaper,
  PaintBucket,
  PenTool,
  Pipette,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Unlock,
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
  CartoonVectorStroke,
  StrokePoint,
  VectorBrushType,
  buildEllipsePoints,
  buildRectPoints,
  computePointsBounds,
  hitTestVectorStroke,
  refineHandDrawnStroke,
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
import { SafeRangeSlider, StudioAccordion } from './StudioUiPrimitives';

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
  | 'ink'
  | 'pencil'
  | 'marker'
  | 'airbrush'
  | 'calligraphy'
  | 'eraser'
  | 'bucket'
  | 'line'
  | 'circle'
  | 'rect'
  | 'eyedropper';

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

interface LayerConfig {
  id: LayerId;
  visible: boolean;
  locked: boolean;
  opacity: number;
}

interface HistorySnapshot {
  strokes: CartoonVectorStroke[];
  bubbles: CartoonBubble[];
  paintImages: Record<LayerId, ImageData | null>;
}

interface CartoonStudioDraftV4 {
  aspect: CartoonAspect;
  activeLayer: LayerId;
  layerConfigs: Record<LayerId, LayerConfig>;
  hideSketchOnExport: boolean;
  paperTint: string;
  panelLayout: ComicPanelLayout;
  guideGrid: GuideGridMode;
  symmetry: SymmetryMode;
  autoSmooth: boolean;
  smoothLevel: number;
  autoSnapShapes: boolean;
  strokes: CartoonVectorStroke[];
  bubbles: CartoonBubble[];
  paintBlobs: Record<LayerId, Blob | null>;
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
  savedAt: number;
}

const CARTOON_DRAFT_KEY_V4_PREFIX = 'cartoon_handdraw_studio_v4';
const MAX_HISTORY_STEPS = 30;

const ASPECT_DIMENSIONS: Record<CartoonAspect, { width: number; height: number; label: string }> = {
  '4:3': { width: 1200, height: 900, label: '4:3' },
  '1:1': { width: 1080, height: 1080, label: '1:1' },
  '16:9': { width: 1360, height: 765, label: '16:9' },
  '3:4': { width: 900, height: 1200, label: '3:4' },
};

const PAPER_TINTS: { hex: string; sw: string; en: string }[] = [
  { hex: '#FFFFFF', sw: 'Karatasi Nyeupe', en: 'Crisp White' },
  { hex: '#FAF6EE', sw: 'Karatasi ya Gazeti', en: 'Newsprint Cream' },
  { hex: '#EFF6FF', sw: 'Anga Laini', en: 'Soft Sky' },
  { hex: '#FEF3C7', sw: 'Joto la Mchanga', en: 'Warm Sand' },
  { hex: '#ECFDF5', sw: 'Kijani Hafifu', en: 'Mint Wash' },
  { hex: '#1E293B', sw: 'Usiku wa Wino', en: 'Dark Slate' },
];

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
  const draftStorageKey = useMemo(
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
  const [autoSmooth, setAutoSmooth] = useState<boolean>(true);
  const [smoothLevel, setSmoothLevel] = useState<number>(6);
  const [autoSnapShapes, setAutoSnapShapes] = useState<boolean>(true);
  const [symmetry, setSymmetry] = useState<SymmetryMode>('none');
  const [guideGrid, setGuideGrid] = useState<GuideGridMode>('none');
  const [panelLayout, setPanelLayout] = useState<ComicPanelLayout>('single');

  // Layers & Paper
  const [activeLayer, setActiveLayer] = useState<LayerId>('ink');
  const [layerConfigs, setLayerConfigs] = useState<Record<LayerId, LayerConfig>>(() => ({
    ...DEFAULT_LAYER_CONFIGS,
  }));
  const [hideSketchOnExport, setHideSketchOnExport] = useState<boolean>(true);
  const [paperTint, setPaperTint] = useState<string>('#FFFFFF');
  const [canvasZoom, setCanvasZoom] = useState<number>(1);
  const [previewClean, setPreviewClean] = useState<boolean>(false);

  // Reference Photo for Tracing by Hand
  const [refPhotoBlob, setRefPhotoBlob] = useState<Blob | null>(null);
  const [refPhotoUrl, setRefPhotoUrl] = useState<string>('');
  const [refPhotoImg, setRefPhotoImg] = useState<HTMLImageElement | null>(null);
  const [refPhotoOpacity, setRefPhotoOpacity] = useState<number>(35);
  const [showRefPhoto, setShowRefPhoto] = useState<boolean>(true);

  // Vector Strokes + Speech Bubbles
  const [strokes, setStrokes] = useState<CartoonVectorStroke[]>([]);
  const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(null);
  const [bubbles, setBubbles] = useState<CartoonBubble[]>([]);
  const [selectedBubbleId, setSelectedBubbleId] = useState<string | null>(null);

  // Signature & Emblem
  const [showCornerBadge, setShowCornerBadge] = useState<boolean>(false);
  const [cornerBadgeText, setCornerBadgeText] = useState<string>('KATUNI');
  const [showSignature, setShowSignature] = useState<boolean>(true);
  const [signatureText, setSignatureText] = useState<string>(defaultSignature.slice(0, 26));

  // Publishing State
  const [publishBoard, setPublishBoard] = useState<PrimaryBoard>('Kijiweni');
  const [postTitle, setPostTitle] = useState<string>('');
  const [postCaption, setPostCaption] = useState<string>('');
  const [postTagsRaw, setPostTagsRaw] = useState<string>('katuni, mchoro, sanaa');
  const [hasCustomTitle, setHasCustomTitle] = useState<boolean>(false);
  const [hasCustomCaption, setHasCustomCaption] = useState<boolean>(false);
  const [publishing, setPublishing] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [sendingToMakala, setSendingToMakala] = useState<boolean>(false);
  const [publishedTopicId, setPublishedTopicId] = useState<string | null>(null);
  const [canvasRevision, setCanvasRevision] = useState<number>(0);

  // Mobile inspector tabs
  const [mobilePanelTab, setMobilePanelTab] = useState<'brush' | 'refine' | 'bubbles' | 'layers' | 'publish'>('brush');

  // Undo/Redo stack
  const historyRef = useRef<HistorySnapshot[]>([]);
  const historyIdxRef = useRef<number>(-1);
  const [historyMeta, setHistoryMeta] = useState<{ idx: number; len: number }>({ idx: -1, len: 0 });

  // Refs for canvases and interactive pointer state
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paintCanvasesRef = useRef<Record<LayerId, HTMLCanvasElement>>({
    color: createOffscreenCanvas(ASPECT_DIMENSIONS['4:3'].width, ASPECT_DIMENSIONS['4:3'].height),
    sketch: createOffscreenCanvas(ASPECT_DIMENSIONS['4:3'].width, ASPECT_DIMENSIONS['4:3'].height),
    ink: createOffscreenCanvas(ASPECT_DIMENSIONS['4:3'].width, ASPECT_DIMENSIONS['4:3'].height),
  });
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const draftHydratedRef = useRef<boolean>(false);
  const lastCloudDraftSigRef = useRef<string>('');

  // Active gesture state
  const pointerStateRef = useRef<{
    active: boolean;
    pointerId: number;
    mode: 'draw' | 'shape' | 'erase' | 'drag_stroke' | 'resize_stroke' | 'drag_bubble';
    startPt: StrokePoint;
    lastPt: StrokePoint;
    points: StrokePoint[];
    targetId: string | null;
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

  // Ensure offscreen raster paint canvases match aspect dimensions cleanly
  useEffect(() => {
    (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
      const existing = paintCanvasesRef.current[lid];
      if (existing.width !== dims.width || existing.height !== dims.height) {
        const resized = createOffscreenCanvas(dims.width, dims.height);
        const rctx = resized.getContext('2d');
        if (rctx) {
          rctx.drawImage(existing, 0, 0, dims.width, dims.height);
        }
        paintCanvasesRef.current[lid] = resized;
      }
    });
    setCanvasRevision((r) => r + 1);
  }, [dims.width, dims.height]);

  const capturePaintSnapshots = useCallback((): Record<LayerId, ImageData | null> => {
    const out: Record<LayerId, ImageData | null> = { color: null, sketch: null, ink: null };
    (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
      const c = paintCanvasesRef.current[lid];
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        out[lid] = ctx.getImageData(0, 0, c.width, c.height);
      }
    });
    return out;
  }, []);

  const pushHistory = useCallback(
    (nextStrokes: CartoonVectorStroke[], nextBubbles: CartoonBubble[]) => {
      const snap: HistorySnapshot = {
        strokes: nextStrokes.map((s) => ({
          ...s,
          points: s.points.map((p) => ({ ...p })),
          rawPoints: s.rawPoints?.map((p) => ({ ...p })),
        })),
        bubbles: nextBubbles.map((b) => ({ ...b })),
        paintImages: capturePaintSnapshots(),
      };
      const nextStack = historyRef.current.slice(0, historyIdxRef.current + 1);
      nextStack.push(snap);
      if (nextStack.length > MAX_HISTORY_STEPS) {
        nextStack.shift();
      }
      historyRef.current = nextStack;
      historyIdxRef.current = nextStack.length - 1;
      setHistoryMeta({ idx: historyIdxRef.current, len: nextStack.length });
    },
    [capturePaintSnapshots]
  );

  const applyHistorySnapshot = useCallback((snap: HistorySnapshot) => {
    (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
      const c = paintCanvasesRef.current[lid];
      const ctx = c.getContext('2d');
      const img = snap.paintImages[lid];
      if (ctx) {
        ctx.clearRect(0, 0, c.width, c.height);
        if (img && img.width === c.width && img.height === c.height) {
          ctx.putImageData(img, 0, 0);
        }
      }
    });
    setStrokes(snap.strokes);
    setBubbles(snap.bubbles);
    setSelectedStrokeId(null);
    setSelectedBubbleId(null);
    setCanvasRevision((r) => r + 1);
  }, []);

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

  // Draw the full layered composition onto display or offscreen export canvas
  const compositeCanvas = useCallback(
    (forExport: boolean, explicitCanvas?: HTMLCanvasElement) => {
      const target = explicitCanvas || displayCanvasRef.current;
      if (!target) return;
      const ctx = target.getContext('2d');
      if (!ctx) return;

      const w = target.width;
      const h = target.height;
      ctx.clearRect(0, 0, w, h);

      // 1. Paper tint
      ctx.fillStyle = paperTint;
      ctx.fillRect(0, 0, w, h);

      // 2. Reference trace photo (never exported)
      if (!forExport && !previewClean && showRefPhoto && refPhotoImg) {
        ctx.save();
        ctx.globalAlpha = Math.max(0.05, Math.min(0.95, refPhotoOpacity / 100));
        const imgRatio = refPhotoImg.naturalWidth / Math.max(1, refPhotoImg.naturalHeight);
        const boxRatio = w / h;
        let dw = w;
        let dh = h;
        if (imgRatio > boxRatio) {
          dh = w / imgRatio;
        } else {
          dw = h * imgRatio;
        }
        ctx.drawImage(refPhotoImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
        ctx.restore();
      }

      // 3. Render layers in bottom-to-top order: color -> sketch -> ink
      const layerOrder: LayerId[] = ['color', 'sketch', 'ink'];
      for (const lid of layerOrder) {
        const cfg = layerConfigs[lid];
        if (!cfg.visible) continue;
        if ((forExport || previewClean) && lid === 'sketch' && hideSketchOnExport) continue;

        ctx.save();
        ctx.globalAlpha = Math.max(0.05, Math.min(1, cfg.opacity / 100));

        // 3a. Raster flood-fill/paint bitmap for this layer
        const paintCanvas = paintCanvasesRef.current[lid];
        if (paintCanvas) {
          ctx.drawImage(paintCanvas, 0, 0, w, h);
        }

        // 3b. Vector strokes belonging to this layer
        for (const s of strokes) {
          if (s.layerId !== lid) continue;
          const isSel = !forExport && !previewClean && s.id === selectedStrokeId;
          renderVectorStroke(ctx, s, isSel);
        }
        ctx.restore();
      }

      // 4. Live in-progress stroke preview when drawing
      const pState = pointerStateRef.current;
      if (!forExport && pState.active && (pState.mode === 'draw' || pState.mode === 'shape')) {
        const previewBrush: VectorBrushType =
          tool === 'pencil' || tool === 'marker' || tool === 'airbrush' || tool === 'calligraphy'
            ? tool
            : 'ink';
        const previewColor = brushColor;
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
                color: previewColor,
                size: brushSize,
                opacity: brushOpacity / 100,
              };
            }
            if (tool === 'circle') {
              const cx = (p0.x + p1.x) / 2;
              const cy = (p0.y + p1.y) / 2;
              const rx = Math.max(4, Math.abs(p1.x - p0.x) / 2);
              const ry = Math.max(4, Math.abs(p1.y - p0.y) / 2);
              return {
                id: `prev-${idSuffix}`,
                layerId: activeLayer,
                brush: previewBrush,
                geometry: 'ellipse',
                points: buildEllipsePoints(cx, cy, rx, ry),
                color: previewColor,
                fillColor: shapeFillColor,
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
              color: previewColor,
              fillColor: shapeFillColor,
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
            color: previewColor,
            size: brushSize,
            opacity: brushOpacity / 100,
          };
        };

        if (pState.points.length > 0) {
          renderVectorStroke(ctx, makePreviewStroke(pState.points, 'main'), false);
          if (symmetry === 'horizontal') {
            const mirroredPts = pState.points.map((pt) => ({ ...pt, x: w - pt.x }));
            if (pState.mode === 'shape') {
              const origStart = { ...pState.startPt };
              const origLast = { ...pState.lastPt };
              pState.startPt = { x: w - origStart.x, y: origStart.y };
              pState.lastPt = { x: w - origLast.x, y: origLast.y };
              renderVectorStroke(ctx, makePreviewStroke(mirroredPts, 'sym'), false);
              pState.startPt = origStart;
              pState.lastPt = origLast;
            } else {
              renderVectorStroke(ctx, makePreviewStroke(mirroredPts, 'sym'), false);
            }
          } else if (symmetry === 'vertical') {
            const mirroredPts = pState.points.map((pt) => ({ ...pt, y: h - pt.y }));
            if (pState.mode === 'shape') {
              const origStart = { ...pState.startPt };
              const origLast = { ...pState.lastPt };
              pState.startPt = { x: origStart.x, y: h - origStart.y };
              pState.lastPt = { x: origLast.x, y: h - origLast.y };
              renderVectorStroke(ctx, makePreviewStroke(mirroredPts, 'symv'), false);
              pState.startPt = origStart;
              pState.lastPt = origLast;
            } else {
              renderVectorStroke(ctx, makePreviewStroke(mirroredPts, 'symv'), false);
            }
          }
        }
      }

      // 5. Comic Panel Frames (Exported with artwork!)
      if (panelLayout !== 'single') {
        ctx.save();
        const borderW = Math.max(5, Math.round(w * 0.005));
        const margin = Math.round(w * 0.028);
        const gutter = Math.round(w * 0.022);
        const strokeCol = paperTint === '#1E293B' ? '#F8FAFC' : '#0F172A';
        ctx.strokeStyle = strokeCol;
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

      // 6. Optional Tracing / Perspective Guides (Never exported)
      if (!forExport && !previewClean && (guideGrid !== 'none' || symmetry !== 'none')) {
        ctx.save();
        ctx.strokeStyle = paperTint === '#1E293B' ? 'rgba(56, 189, 248, 0.35)' : 'rgba(2, 132, 199, 0.32)';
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
          ctx.moveTo(cx - rx * 0.85, cy + ry * 0.38);
          ctx.lineTo(cx + rx * 0.85, cy + ry * 0.38);
          ctx.stroke();
        } else if (guideGrid === 'perspective') {
          const vx = w * 0.5;
          const vy = h * 0.44;
          ctx.beginPath();
          ctx.moveTo(0, vy);
          ctx.lineTo(w, vy);
          const edges = [
            [0, 0], [w * 0.25, 0], [w * 0.75, 0], [w, 0],
            [w, h * 0.5], [w, h], [w * 0.75, h], [w * 0.25, h], [0, h], [0, h * 0.5],
          ];
          for (const [ex, ey] of edges) {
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
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.7)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(w / 2, 0);
          ctx.lineTo(w / 2, h);
          ctx.stroke();
        } else if (symmetry === 'vertical') {
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.7)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 7. Speech Bubbles & Comic Text
      for (const b of bubbles) {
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

          // Tail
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

        if (!forExport && !previewClean && b.id === selectedBubbleId) {
          ctx.setLineDash([6, 4]);
          ctx.strokeStyle = '#0284C7';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(left - 6, top - 6, bw + 12, bh + 12);
        }
        ctx.restore();
      }

      // 8. Corner Badge & Artist Signature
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
        ctx.fillStyle = paperTint === '#1E293B' ? 'rgba(241,245,249,0.75)' : 'rgba(15,23,42,0.68)';
        ctx.fillText(`© ${signatureText.trim()}`, w - 22, h - 18);
        ctx.restore();
      }
    },
    [
      paperTint,
      previewClean,
      showRefPhoto,
      refPhotoImg,
      refPhotoOpacity,
      layerConfigs,
      hideSketchOnExport,
      strokes,
      selectedStrokeId,
      tool,
      brushColor,
      activeLayer,
      brushSize,
      brushOpacity,
      shapeFillColor,
      symmetry,
      panelLayout,
      guideGrid,
      bubbles,
      selectedBubbleId,
      showCornerBadge,
      cornerBadgeText,
      showSignature,
      signatureText,
    ]
  );

  useEffect(() => {
    compositeCanvas(false);
  }, [compositeCanvas, canvasRevision]);

  // Hydrate persistent local + cloud draft per account
  useEffect(() => {
    let cancelled = false;
    draftHydratedRef.current = false;

    void (async () => {
      try {
        const localDraft = await loadStudioDraft<CartoonStudioDraftV4>(draftStorageKey);
        if (cancelled) return;

        if (localDraft) {
          const targetAspect = ASPECT_DIMENSIONS[localDraft.aspect] ? localDraft.aspect : '4:3';
          const targetDims = ASPECT_DIMENSIONS[targetAspect];
          setAspect(targetAspect);
          setActiveLayer(localDraft.activeLayer || 'ink');
          if (localDraft.layerConfigs) setLayerConfigs(localDraft.layerConfigs);
          setHideSketchOnExport(localDraft.hideSketchOnExport !== false);
          if (localDraft.paperTint) setPaperTint(localDraft.paperTint);
          if (localDraft.panelLayout) setPanelLayout(localDraft.panelLayout);
          if (localDraft.guideGrid) setGuideGrid(localDraft.guideGrid);
          if (localDraft.symmetry) setSymmetry(localDraft.symmetry);
          setAutoSmooth(localDraft.autoSmooth !== false);
          if (typeof localDraft.smoothLevel === 'number') setSmoothLevel(localDraft.smoothLevel);
          setAutoSnapShapes(localDraft.autoSnapShapes !== false);
          if (Array.isArray(localDraft.strokes)) setStrokes(localDraft.strokes);
          if (Array.isArray(localDraft.bubbles)) setBubbles(localDraft.bubbles);

          (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
            paintCanvasesRef.current[lid] = createOffscreenCanvas(targetDims.width, targetDims.height);
          });
          if (localDraft.paintBlobs) {
            await Promise.all(
              (['color', 'sketch', 'ink'] as LayerId[]).map(async (lid) => {
                const blob = localDraft.paintBlobs[lid];
                if (blob && blob.size > 0) {
                  await drawBlobOntoCanvas(blob, paintCanvasesRef.current[lid]);
                }
              })
            );
          }

          if (localDraft.refPhotoBlob && localDraft.refPhotoBlob.size > 0) {
            const loaded = await blobToImageElement(localDraft.refPhotoBlob);
            if (loaded && !cancelled) {
              setRefPhotoBlob(localDraft.refPhotoBlob);
              setRefPhotoUrl(loaded.objectUrl);
              setRefPhotoImg(loaded.img);
            }
          }
          if (typeof localDraft.refPhotoOpacity === 'number') {
            setRefPhotoOpacity(localDraft.refPhotoOpacity);
          }
          if (typeof localDraft.showRefPhoto === 'boolean') setShowRefPhoto(localDraft.showRefPhoto);
          if (typeof localDraft.showSignature === 'boolean') setShowSignature(localDraft.showSignature);
          if (typeof localDraft.signatureText === 'string') setSignatureText(localDraft.signatureText);
          if (typeof localDraft.showCornerBadge === 'boolean') setShowCornerBadge(localDraft.showCornerBadge);
          if (typeof localDraft.cornerBadgeText === 'string') setCornerBadgeText(localDraft.cornerBadgeText);
          if (localDraft.publishBoard) setPublishBoard(localDraft.publishBoard);
          if (typeof localDraft.postTitle === 'string') setPostTitle(localDraft.postTitle);
          if (typeof localDraft.postCaption === 'string') setPostCaption(localDraft.postCaption);
          if (typeof localDraft.postTagsRaw === 'string') setPostTagsRaw(localDraft.postTagsRaw);
          setHasCustomTitle(Boolean(localDraft.hasCustomTitle));
          setHasCustomCaption(Boolean(localDraft.hasCustomCaption));

          pushHistory(localDraft.strokes || [], localDraft.bubbles || []);
          setCanvasRevision((r) => r + 1);
        } else {
          // Initialize clean empty history step
          pushHistory([], []);
        }

        // Load cloud vector drawing fallback if signed in & no local draft
        if (!localDraft && userUid) {
          const cloudDraftRes = await loadUserStudioDraftCloud<
            Partial<CartoonStudioDraftV4> & { v?: number }
          >(userUid, 'cartoon');
          const cloudDraft = cloudDraftRes?.payload;
          if (cloudDraft && cloudDraft.v === 4 && !cancelled) {
            if (cloudDraft.aspect && ASPECT_DIMENSIONS[cloudDraft.aspect]) {
              setAspect(cloudDraft.aspect);
            }
            if (cloudDraft.paperTint) setPaperTint(cloudDraft.paperTint);
            if (cloudDraft.panelLayout) setPanelLayout(cloudDraft.panelLayout);
            if (Array.isArray(cloudDraft.strokes)) setStrokes(cloudDraft.strokes);
            if (Array.isArray(cloudDraft.bubbles)) setBubbles(cloudDraft.bubbles);
            pushHistory(cloudDraft.strokes || [], cloudDraft.bubbles || []);
            setCanvasRevision((r) => r + 1);
          }
        }
      } finally {
        if (!cancelled) {
          draftHydratedRef.current = true;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [draftStorageKey, userUid, pushHistory]);

  const persistStudioDraftNow = useCallback(async () => {
    if (!draftHydratedRef.current) return;
    const paintBlobs: Record<LayerId, Blob | null> = { color: null, sketch: null, ink: null };
    await Promise.all(
      (['color', 'sketch', 'ink'] as LayerId[]).map(async (lid) => {
        const c = paintCanvasesRef.current[lid];
        paintBlobs[lid] = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png', 1));
      })
    );

    const payload: CartoonStudioDraftV4 = {
      aspect,
      activeLayer,
      layerConfigs,
      hideSketchOnExport,
      paperTint,
      panelLayout,
      guideGrid,
      symmetry,
      autoSmooth,
      smoothLevel,
      autoSnapShapes,
      strokes,
      bubbles,
      paintBlobs,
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
      savedAt: Date.now(),
    };

    await saveStudioDraft(draftStorageKey, payload);

    if (userUid) {
      const cloudLite = {
        v: 4,
        aspect,
        paperTint,
        panelLayout,
        strokes: strokes.slice(-180),
        bubbles,
        signatureText,
      };
      const sig = JSON.stringify(cloudLite);
      if (sig !== lastCloudDraftSigRef.current && sig.length < 220_000) {
        lastCloudDraftSigRef.current = sig;
        void saveUserStudioDraftCloud(userUid, 'cartoon', cloudLite, payload.savedAt);
      }
    }
  }, [
    draftStorageKey,
    userUid,
    aspect,
    activeLayer,
    layerConfigs,
    hideSketchOnExport,
    paperTint,
    panelLayout,
    guideGrid,
    symmetry,
    autoSmooth,
    smoothLevel,
    autoSnapShapes,
    strokes,
    bubbles,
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
  ]);

  useEffect(() => {
    if (!draftHydratedRef.current) return;
    const t = window.setTimeout(() => {
      void persistStudioDraftNow();
    }, 650);
    return () => window.clearTimeout(t);
  }, [persistStudioDraftNow, canvasRevision]);

  const latestPersistRef = useRef(persistStudioDraftNow);
  useEffect(() => {
    latestPersistRef.current = persistStudioDraftNow;
  }, [persistStudioDraftNow]);

  useEffect(() => {
    const flushNow = () => {
      if (!draftHydratedRef.current) return;
      void latestPersistRef.current();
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

  // Flood-fill helper using visible outlines as walls
  const executeBucketFill = (pt: StrokePoint) => {
    const cfg = layerConfigs[activeLayer];
    if (cfg.locked) {
      onToast(tr('Safu hii imefungwa — ifungue kwanza.', 'This layer is locked — unlock it first.'));
      return;
    }

    // 1. If user clicked directly inside an editable closed vector stroke on the active layer, fill its vector shape cleanly!
    for (let i = strokes.length - 1; i >= 0; i -= 1) {
      const s = strokes[i];
      if (s.layerId !== activeLayer || !s.closed) continue;
      if (hitTestVectorStroke(s, pt.x, pt.y, 6)) {
        const nextStrokes = strokes.map((st) =>
          st.id === s.id ? { ...st, fillColor: brushColor } : st
        );
        setStrokes(nextStrokes);
        pushHistory(nextStrokes, bubbles);
        setCanvasRevision((r) => r + 1);
        return;
      }
    }

    // 2. Otherwise build composite boundary buffer (paper + paint + vector ink strokes) and run scanline flood fill!
    const boundaryCanvas = createOffscreenCanvas(dims.width, dims.height);
    const bctx = boundaryCanvas.getContext('2d', { willReadFrequently: true });
    if (!bctx) return;

    bctx.fillStyle = '#FFFFFF';
    bctx.fillRect(0, 0, dims.width, dims.height);
    (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
      if (!layerConfigs[lid].visible) return;
      bctx.drawImage(paintCanvasesRef.current[lid], 0, 0);
      for (const s of strokes) {
        if (s.layerId === lid) {
          renderVectorStroke(bctx, s, false);
        }
      }
    });

    const bData = bctx.getImageData(0, 0, dims.width, dims.height).data;
    const paintCtx = paintCanvasesRef.current[activeLayer].getContext('2d', {
      willReadFrequently: true,
    });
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
      pushHistory(strokes, bubbles);
      setCanvasRevision((r) => r + 1);
    } else {
      onToast(
        tr(
          'Eneo hilo tayari lina rangi hiyo au hakuna eneo la kujaza.',
          'Area already has that color or cannot be filled.'
        )
      );
    }
  };

  // Sample exact pixel color from canvas
  const executeEyedropper = (pt: StrokePoint) => {
    const sampleCanvas = createOffscreenCanvas(dims.width, dims.height);
    compositeCanvas(true, sampleCanvas);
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
    onToast(tr(`Rangi imechukuliwa: ${hex}`, `Color picked: ${hex}`));
  };

  // Erase raster pixels + split/remove intersecting vector strokes on active layer
  const eraseAtPoint = (pt: StrokePoint, lastPt: StrokePoint): boolean => {
    let changed = false;
    const paintCtx = paintCanvasesRef.current[activeLayer].getContext('2d');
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
    setStrokes((prev) => {
      const next = prev.filter((s) => {
        if (s.layerId !== activeLayer) return true;
        const hit = hitTestVectorStroke(s, pt.x, pt.y, eraseRadius);
        if (hit) removedStroke = true;
        return !hit;
      });
      return removedStroke ? next : prev;
    });
    return changed || removedStroke;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const canvas = displayCanvasRef.current;
    if (canvas) {
      canvas.setPointerCapture(e.pointerId);
    }

    const pt = toCanvasCoords(e.clientX, e.clientY);

    if (tool === 'eyedropper') {
      executeEyedropper(pt);
      return;
    }

    if (tool === 'bucket') {
      executeBucketFill(pt);
      return;
    }

    if (tool === 'select') {
      // 1. Check resize handle of currently selected stroke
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

      // 2. Hit-test speech bubbles top-down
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

      // 3. Hit-test vector strokes top-down (any visible unlocked layer)
      for (let i = strokes.length - 1; i >= 0; i -= 1) {
        const s = strokes[i];
        const lcfg = layerConfigs[s.layerId as LayerId];
        if (!lcfg?.visible || lcfg.locked) continue;
        if (hitTestVectorStroke(s, pt.x, pt.y, 18)) {
          setSelectedStrokeId(s.id);
          setSelectedBubbleId(null);
          setMobilePanelTab('refine');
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
      return;
    }

    if (layerConfigs[activeLayer].locked) {
      onToast(tr('Safu hii imefungwa — ifungue kwanza.', 'This layer is locked — unlock it first.'));
      return;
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
      };
      eraseAtPoint(pt, pt);
      setCanvasRevision((r) => r + 1);
      return;
    }

    const isShapeTool = tool === 'line' || tool === 'circle' || tool === 'rect';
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
    const pt = toCanvasCoords(e.clientX, e.clientY);

    if (pState.mode === 'drag_bubble' && pState.targetId) {
      const dxPct = ((pt.x - pState.lastPt.x) / dims.width) * 100;
      const dyPct = ((pt.y - pState.lastPt.y) / dims.height) * 100;
      pState.lastPt = pt;
      pState.dragMoved = true;
      setBubbles((prev) =>
        prev.map((b) =>
          b.id === pState.targetId
            ? {
                ...b,
                xPct: Math.max(8, Math.min(92, b.xPct + dxPct)),
                yPct: Math.max(8, Math.min(92, b.yPct + dyPct)),
              }
            : b
        )
      );
      return;
    }

    if (pState.mode === 'drag_stroke' && pState.targetId) {
      const dx = pt.x - pState.lastPt.x;
      const dy = pt.y - pState.lastPt.y;
      pState.lastPt = pt;
      pState.dragMoved = true;
      setStrokes((prev) =>
        prev.map((s) => (s.id === pState.targetId ? transformStrokeTranslate(s, dx, dy) : s))
      );
      return;
    }

    if (pState.mode === 'resize_stroke' && pState.targetId) {
      const target = strokes.find((s) => s.id === pState.targetId);
      if (target) {
        const b = computePointsBounds(target.points);
        const oldDist = Math.max(12, Math.hypot(pState.lastPt.x - b.cx, pState.lastPt.y - b.cy));
        const newDist = Math.max(12, Math.hypot(pt.x - b.cx, pt.y - b.cy));
        const factor = Math.max(0.75, Math.min(1.35, newDist / oldDist));
        pState.lastPt = pt;
        pState.dragMoved = true;
        setStrokes((prev) =>
          prev.map((s) => (s.id === pState.targetId ? transformStrokeScale(s, factor, factor) : s))
        );
      }
      return;
    }

    if (pState.mode === 'erase') {
      eraseAtPoint(pt, pState.lastPt);
      pState.lastPt = pt;
      setCanvasRevision((r) => r + 1);
      return;
    }

    pState.lastPt = pt;
    if (pState.mode === 'draw') {
      const prevPt = pState.points[pState.points.length - 1];
      if (!prevPt || Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y) >= 2) {
        pState.points.push(pt);
      }
    }
    compositeCanvas(false);
  };

  const finalizeCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pState = pointerStateRef.current;
    if (!pState.active || pState.pointerId !== e.pointerId) return;
    pState.active = false;
    pState.pointerId = -1;

    try {
      displayCanvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }

    if (pState.mode === 'drag_bubble' || pState.mode === 'drag_stroke' || pState.mode === 'resize_stroke') {
      if (pState.dragMoved) {
        pushHistory(strokes, bubbles);
        setCanvasRevision((r) => r + 1);
      }
      return;
    }

    if (pState.mode === 'erase') {
      pushHistory(strokes, bubbles);
      setCanvasRevision((r) => r + 1);
      return;
    }

    const activeBrush: VectorBrushType =
      tool === 'pencil' || tool === 'marker' || tool === 'airbrush' || tool === 'calligraphy'
        ? tool
        : 'ink';

    const buildFinalStrokes = (): CartoonVectorStroke[] => {
      const newOnes: CartoonVectorStroke[] = [];
      const baseId = `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      const addVariant = (rawPts: StrokePoint[], suffix: string) => {
        if (pState.mode === 'shape') {
          const p0 = rawPts[0];
          const p1 = rawPts[rawPts.length - 1];
          if (Math.hypot(p1.x - p0.x, p1.y - p0.y) < 4) return;
          if (tool === 'line') {
            newOnes.push({
              id: `${baseId}${suffix}`,
              layerId: activeLayer,
              brush: activeBrush,
              geometry: 'line',
              points: [p0, p1],
              color: brushColor,
              size: brushSize,
              opacity: brushOpacity / 100,
              rawPoints: [p0, p1],
            });
          } else if (tool === 'circle') {
            const cx = (p0.x + p1.x) / 2;
            const cy = (p0.y + p1.y) / 2;
            const rx = Math.max(4, Math.abs(p1.x - p0.x) / 2);
            const ry = Math.max(4, Math.abs(p1.y - p0.y) / 2);
            const cPts = buildEllipsePoints(cx, cy, rx, ry);
            newOnes.push({
              id: `${baseId}${suffix}`,
              layerId: activeLayer,
              brush: activeBrush,
              geometry: Math.abs(rx - ry) < 8 ? 'circle' : 'ellipse',
              points: cPts,
              color: brushColor,
              fillColor: shapeFillColor,
              size: brushSize,
              opacity: brushOpacity / 100,
              closed: true,
              rawPoints: cPts,
            });
          } else {
            const rPts = buildRectPoints(p0.x, p0.y, p1.x, p1.y);
            newOnes.push({
              id: `${baseId}${suffix}`,
              layerId: activeLayer,
              brush: activeBrush,
              geometry: 'rect',
              points: rPts,
              color: brushColor,
              fillColor: shapeFillColor,
              size: brushSize,
              opacity: brushOpacity / 100,
              closed: true,
              rawPoints: rPts,
            });
          }
          return;
        }

        const refined = autoSmooth
          ? refineHandDrawnStroke(rawPts, {
              smoothLevel,
              snapShapes: autoSnapShapes && activeBrush !== 'airbrush',
            })
          : { geometry: 'freehand' as const, points: rawPts, closed: false };

        newOnes.push({
          id: `${baseId}${suffix}`,
          layerId: activeLayer,
          brush: activeBrush,
          geometry: refined.geometry,
          points: refined.points,
          color: brushColor,
          size: brushSize,
          opacity: brushOpacity / 100,
          closed: refined.closed,
          rawPoints: rawPts.map((p) => ({ ...p })),
        });
      };

      const mainPts =
        pState.mode === 'shape' ? [pState.startPt, pState.lastPt] : pState.points;
      if (mainPts.length === 0) return [];
      addVariant(mainPts, '');

      if (symmetry === 'horizontal') {
        addVariant(
          mainPts.map((p) => ({ ...p, x: dims.width - p.x })),
          '_symh'
        );
      } else if (symmetry === 'vertical') {
        addVariant(
          mainPts.map((p) => ({ ...p, y: dims.height - p.y })),
          '_symv'
        );
      }

      return newOnes;
    };

    const created = buildFinalStrokes();
    if (created.length > 0) {
      const nextStrokes = [...strokes, ...created];
      setStrokes(nextStrokes);
      pushHistory(nextStrokes, bubbles);
      setCanvasRevision((r) => r + 1);
    } else {
      compositeCanvas(false);
    }
  };

  // Refine / Beautify a selected hand-drawn stroke manually (Pure geometry, ZERO AI)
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
      setStrokes(next);
      setSelectedStrokeId(null);
      pushHistory(next, bubbles);
      setCanvasRevision((r) => r + 1);
      return;
    }

    if (action === 'duplicate') {
      const copy: CartoonVectorStroke = {
        ...transformStrokeTranslate(selectedStroke, 28, 28),
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      const next = [...strokes, copy];
      setStrokes(next);
      setSelectedStrokeId(copy.id);
      pushHistory(next, bubbles);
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
      setStrokes(next);
      pushHistory(next, bubbles);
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
      const first = basePts[0];
      const last = basePts[basePts.length - 1];
      updated = {
        ...selectedStroke,
        geometry: 'line',
        closed: false,
        points: [first, last],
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
    setStrokes(next);
    pushHistory(next, bubbles);
    setCanvasRevision((r) => r + 1);
  };

  const patchSelectedStrokeStyle = (patch: Partial<CartoonVectorStroke>) => {
    if (!selectedStroke) return;
    const next = strokes.map((s) => (s.id === selectedStroke.id ? { ...s, ...patch } : s));
    setStrokes(next);
    pushHistory(next, bubbles);
    setCanvasRevision((r) => r + 1);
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
    setBubbles(nextBubbles);
    setSelectedBubbleId(id);
    setSelectedStrokeId(null);
    setTool('select');
    setMobilePanelTab('bubbles');
    pushHistory(strokes, nextBubbles);
    setCanvasRevision((r) => r + 1);
  };

  const handleClearLayer = (lid: LayerId) => {
    const c = paintCanvasesRef.current[lid];
    const ctx = c.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, c.width, c.height);
    const nextStrokes = strokes.filter((s) => s.layerId !== lid);
    setStrokes(nextStrokes);
    setSelectedStrokeId(null);
    pushHistory(nextStrokes, bubbles);
    setCanvasRevision((r) => r + 1);
    onToast(tr('Safu imesafishwa.', 'Layer cleared.'));
  };

  const handleResetWholeCanvas = () => {
    (['color', 'sketch', 'ink'] as LayerId[]).forEach((lid) => {
      const c = paintCanvasesRef.current[lid];
      const ctx = c.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, c.width, c.height);
    });
    setStrokes([]);
    setBubbles([]);
    setSelectedStrokeId(null);
    setSelectedBubbleId(null);
    if (refPhotoUrl) URL.revokeObjectURL(refPhotoUrl);
    setRefPhotoBlob(null);
    setRefPhotoUrl('');
    setRefPhotoImg(null);
    setPublishedTopicId(null);
    historyRef.current = [];
    historyIdxRef.current = -1;
    pushHistory([], []);
    setCanvasRevision((r) => r + 1);
    void clearStudioDraft(draftStorageKey);
    if (userUid) void clearUserStudioDraftCloud(userUid, 'cartoon');
    onToast(tr('Karatasi mpya safi imeandaliwa!', 'Fresh blank canvas ready!'));
  };

  const handleUploadRefPhoto = (file: File | null) => {
    if (!file) return;
    void (async () => {
      const loaded = await blobToImageElement(file);
      if (!loaded) {
        onToast(tr('Imeshindwa kupakia picha ya kurejelea.', 'Failed to load reference photo.'));
        return;
      }
      if (refPhotoUrl) URL.revokeObjectURL(refPhotoUrl);
      setRefPhotoBlob(file);
      setRefPhotoUrl(loaded.objectUrl);
      setRefPhotoImg(loaded.img);
      setShowRefPhoto(true);
      onToast(
        tr(
          'Picha ya kurejelea imewekwa chini — chora juu yake kwa mkono.',
          'Reference photo placed below — trace and draw over it by hand.'
        )
      );
    })();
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
    const autoCaption =
      bubbleLines.join('\n\n') ||
      tr(
        'Mchoro halisi wa katuni uliotengenezwa kwa mkono ndani ya Studio ya Malosha.',
        'Original hand-drawn cartoon created in Malosha Cartoon Studio.'
      );
    return { autoTitle, autoCaption, bubbleLines };
  }, [bubbles, tr]);

  useEffect(() => {
    if (!hasCustomTitle) setPostTitle(autoCartoonTexts.autoTitle);
  }, [hasCustomTitle, autoCartoonTexts.autoTitle]);

  useEffect(() => {
    if (!hasCustomCaption) setPostCaption(autoCartoonTexts.autoCaption);
  }, [hasCustomCaption, autoCartoonTexts.autoCaption]);

  const exportCleanPngBlob = useCallback(async (): Promise<Blob> => {
    const offscreen = createOffscreenCanvas(dims.width, dims.height);
    compositeCanvas(true, offscreen);
    const blob = await new Promise<Blob | null>((resolve) =>
      offscreen.toBlob(resolve, 'image/png', 1)
    );
    if (!blob) throw new Error('Failed to generate cartoon PNG.');
    return blob;
  }, [dims.width, dims.height, compositeCanvas]);

  const syncCartoonToMakalaBridge = useCallback(
    async (options?: { saveHistory?: boolean; uploadedImageUrl?: string; existingBlob?: Blob }) => {
      try {
        const blob = options?.existingBlob || (await exportCleanPngBlob());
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
        // Non-fatal background sync
      }
    },
    [
      accountScope,
      exportCleanPngBlob,
      postTitle,
      postCaption,
      hasCustomCaption,
      autoCartoonTexts,
      postTagsRaw,
    ]
  );

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const blob = await exportCleanPngBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `malosha-katuni-${Date.now()}.png`;
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      await syncCartoonToMakalaBridge({ saveHistory: true, existingBlob: blob });
      onToast(tr('Katuni yako imepakuliwa (PNG)!', 'Your hand-drawn cartoon PNG is downloaded!'));
    } catch {
      onToast(tr('Imeshindwa kupakua katuni.', 'Failed to download cartoon.'));
    } finally {
      setExporting(false);
    }
  };

  const handleShareCartoonAnywhere = async () => {
    setExporting(true);
    try {
      const blob = await exportCleanPngBlob();
      await syncCartoonToMakalaBridge({ saveHistory: true, existingBlob: blob });
      const file = new File([blob], `malosha-katuni-${Date.now()}.png`, { type: 'image/png' });
      const chosenTitle = postTitle.trim() || autoCartoonTexts.autoTitle;
      const chosenCaption = postCaption.trim() || autoCartoonTexts.autoCaption;
      const shareText = [
        chosenTitle,
        chosenCaption !== chosenTitle ? chosenCaption : '',
        'https://maloshaforums.web.app',
      ]
        .filter(Boolean)
        .join('\n\n');

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        await navigator.share({ files: [file], title: chosenTitle, text: shareText });
        onToast(tr('Katuni imeshirikiwa kikamilifu!', 'Cartoon shared successfully!'));
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText).catch(() => {});
      }
      onToast(
        tr(
          'Katuni imepakuliwa na maelezo yamenakiliwa — tuma popote.',
          'Cartoon downloaded and caption copied.'
        )
      );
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
      const blob = await exportCleanPngBlob();
      await syncCartoonToMakalaBridge({ saveHistory: true, existingBlob: blob });
      setPendingStudioMakalaImportId('latest_cartoon', accountScope);
      onToast(
        tr(
          'Inafungua Makala — mchoro wako na maelezo yatajijaza!',
          'Opening Makala — your drawing & notes will auto-fill!'
        )
      );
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
      const blob = await exportCleanPngBlob();
      const file = new File([blob], `malosha-katuni-${Date.now()}.png`, { type: 'image/png' });
      const coverUrl = await uploadImageToCloudinary(file);
      const tags = parseTagsInput(postTagsRaw);
      const chosenTitle = postTitle.trim() || autoCartoonTexts.autoTitle;
      const chosenBody = postCaption.trim() || autoCartoonTexts.autoCaption;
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
      if (typeof createdId === 'string' && createdId.trim()) {
        setPublishedTopicId(createdId);
      }
      onToast(
        tr(
          `Mchoro wako wa katuni umechapishwa kwenye ${publishBoard}!`,
          `Your hand-drawn cartoon is live in ${publishBoard}!`
        )
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Imeshindwa kuchapisha.', 'Publish failed.'));
    } finally {
      setPublishing(false);
    }
  };

  // Keyboard shortcuts on desktop (Ctrl/Cmd+Z, Ctrl/Cmd+Y, Delete)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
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
          setBubbles(next);
          setSelectedBubbleId(null);
          pushHistory(strokes, next);
          setCanvasRevision((r) => r + 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const TOOL_ITEMS: { id: DrawingToolId; labelSw: string; labelEn: string; icon: React.ReactNode }[] = [
    { id: 'ink', labelSw: 'Wino', labelEn: 'Ink', icon: <PenTool className="h-4.5 w-4.5" /> },
    { id: 'pencil', labelSw: 'Penseli', labelEn: 'Pencil', icon: <Brush className="h-4.5 w-4.5" /> },
    { id: 'marker', labelSw: 'Kalamu', labelEn: 'Marker', icon: <PenTool className="h-4.5 w-4.5 stroke-[2.6]" /> },
    { id: 'airbrush', labelSw: 'Kivuli', labelEn: 'Shade', icon: <Sparkles className="h-4.5 w-4.5" /> },
    { id: 'calligraphy', labelSw: 'Bapa', labelEn: 'Nib', icon: <Brush className="h-4.5 w-4.5 stroke-[2.6]" /> },
    { id: 'eraser', labelSw: 'Futa', labelEn: 'Eraser', icon: <Eraser className="h-4.5 w-4.5" /> },
    { id: 'bucket', labelSw: 'Jaza Rangi', labelEn: 'Fill', icon: <PaintBucket className="h-4.5 w-4.5" /> },
    { id: 'select', labelSw: 'Rekebisha', labelEn: 'Edit', icon: <MousePointer className="h-4.5 w-4.5" /> },
    { id: 'line', labelSw: 'Mstari', labelEn: 'Line', icon: <Minus className="h-4.5 w-4.5" /> },
    { id: 'circle', labelSw: 'Duara', labelEn: 'Circle', icon: <Circle className="h-4.5 w-4.5" /> },
    { id: 'rect', labelSw: 'Mraba', labelEn: 'Box', icon: <Square className="h-4.5 w-4.5" /> },
    { id: 'eyedropper', labelSw: 'Chota', labelEn: 'Pick', icon: <Pipette className="h-4.5 w-4.5" /> },
  ];

  const layerLabels: Record<LayerId, string> = {
    ink: tr('Wino (Mistari)', 'Ink (Lines)'),
    sketch: tr('Penseli (Mwongozo)', 'Pencil (Sketch)'),
    color: tr('Rangi (Ndani)', 'Color (Paint)'),
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 text-slate-900 sm:p-4">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h2 className="font-display text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
            {tr('Studio ya Kuchora Katuni kwa Mkono', 'Hand-Drawn Cartoon Studio')}
          </h2>
          <p className="text-xs text-slate-600">
            {tr(
              'Chora mwenyewe kwa penseli, wino, rangi, maumbo na mapovu ya maneno — lainisha mistari bila AI.',
              'Draw everything by hand with ink, pencil, fill, shapes, and bubbles — pure geometric stroke smoothing.'
            )}
          </p>
        </div>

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
              className="flex min-h-[40px] min-w-[38px] items-center justify-center text-slate-700 hover:bg-slate-100"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="px-1.5 text-xs font-bold tabular-nums text-slate-700">
              {Math.round(canvasZoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setCanvasZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
              aria-label={tr('Ongeza Zoom', 'Zoom In')}
              className="flex min-h-[40px] min-w-[38px] items-center justify-center text-slate-700 hover:bg-slate-100"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPreviewClean((p) => !p)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap ${
              previewClean
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {previewClean ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            <span>{previewClean ? tr('Hariri', 'Edit') : tr('Hakiki', 'Preview')}</span>
          </button>

          <button
            type="button"
            onClick={handleResetWholeCanvas}
            title={tr('Anza Karatasi Mpya', 'New Blank Sheet')}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{tr('Karatasi Mpya', 'New')}</span>
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleDownloadPng()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3.5 text-xs font-bold text-white hover:bg-[#163A5F] disabled:opacity-60 whitespace-nowrap"
          >
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            <span>{tr('Pakua PNG', 'Download')}</span>
          </button>
        </div>
      </div>

      {/* Main 3-Zone Studio Grid (Desktop: Tool Rail + Canvas + Inspector | Mobile: Canvas First) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[74px_minmax(0,1fr)_340px]">
        {/* Left Tool Dock (Horizontal scrollable strip on mobile, Slim vertical rail on desktop) */}
        <div className="order-2 flex gap-1.5 overflow-x-auto pb-1 lg:order-1 lg:flex-col lg:overflow-visible lg:pb-0">
          {TOOL_ITEMS.map((item) => {
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTool(item.id);
                  if (item.id !== 'select') {
                    setSelectedStrokeId(null);
                  }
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

        {/* Center Interactive Drawing Stage */}
        <div className="order-1 space-y-2.5 lg:order-2">
          {/* Quick Color & Smoothness Bar directly above Canvas */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <label
                title={tr('Chagua Rangi Yoyote', 'Custom Color')}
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
              {QUICK_PALETTE.slice(0, 10).map((hex) => (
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoSmooth((v) => !v)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap ${
                  autoSmooth
                    ? 'border-sky-600 bg-sky-50 text-sky-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{tr('Lainisha Mkono', 'Auto-Smooth')}</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoSnapShapes((v) => !v)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap ${
                  autoSnapShapes
                    ? 'border-amber-500 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Circle className="h-3.5 w-3.5" />
                <span>{tr('Nyoosha Maumbo', 'Snap Shapes')}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setSymmetry((s) =>
                    s === 'none' ? 'horizontal' : s === 'horizontal' ? 'vertical' : 'none'
                  )
                }
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap ${
                  symmetry !== 'none'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                <span>
                  {symmetry === 'none'
                    ? tr('Kioo: Zima', 'Mirror: Off')
                    : symmetry === 'horizontal'
                      ? tr('Kioo: Pande 2', 'Mirror: L/R')
                      : tr('Kioo: Juu/Chini', 'Mirror: T/B')}
                </span>
              </button>
            </div>
          </div>

          {/* Drawing Canvas Container */}
          <div className="relative overflow-auto rounded-xl border border-slate-300 bg-slate-200/75 p-2 sm:p-4">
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
                className="w-full max-w-[780px] touch-none rounded-lg border border-slate-300 bg-white shadow-sm cursor-crosshair"
                style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
              />
            </div>
          </div>

          {/* Inline Selected Stroke Beautifier & Transform Bar */}
          {selectedStroke && (
            <div className="space-y-2.5 rounded-xl border border-sky-200 bg-sky-50/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900">
                  {tr('Rekebisha Mchoro Uliochaguliwa', 'Refine Selected Drawing')}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyStrokeAction('duplicate')}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{tr('Nakili', 'Duplicate')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyStrokeAction('delete')}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{tr('Futa', 'Delete')}</span>
                  </button>
                </div>
              </div>

              {/* Pure Geometric Refinement Buttons (Zero AI) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyStrokeAction('smooth_more')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#0E2640] px-3 text-xs font-bold text-white hover:bg-[#163A5F]"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>{tr('Lainisha Zaidi', 'Smooth Ink')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('straight_line')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Minus className="h-3.5 w-3.5" />
                  <span>{tr('Nyoosha Mstari', 'Make Line')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('fit_circle')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Circle className="h-3.5 w-3.5" />
                  <span>{tr('Geuza Duara', 'Make Circle')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('fit_ellipse')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Circle className="h-3.5 w-3.5" />
                  <span>{tr('Oval', 'Make Oval')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('fit_rect')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>{tr('Geuza Mraba', 'Make Box')}</span>
                </button>
                {selectedStroke.rawPoints?.length && (
                  <button
                    type="button"
                    onClick={() => applyStrokeAction('restore_raw')}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{tr('Halisi', 'Raw Hand')}</span>
                  </button>
                )}
              </div>

              {/* Transform & Stroke Appearance Controls */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-sky-200/80 pt-2">
                <button
                  type="button"
                  onClick={() => applyStrokeAction('rotate_left')}
                  title={tr('Zungusha Kushoto', 'Rotate Left')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>-15°</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('rotate_right')}
                  title={tr('Zungusha Kulia', 'Rotate Right')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>+15°</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('flip_h')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                  <span>{tr('Geuza', 'Flip')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('scale_down')}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  - Size
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('scale_up')}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  + Size
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('bring_front')}
                  title={tr('Leta Mbele', 'Bring Forward')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyStrokeAction('send_back')}
                  title={tr('Peleka Nyuma', 'Send Backward')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>

                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700">
                  <span>{tr('Mstari:', 'Stroke:')}</span>
                  <input
                    type="color"
                    value={selectedStroke.color}
                    onChange={(e) => patchSelectedStrokeStyle({ color: e.target.value })}
                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>

                {selectedStroke.closed && (
                  <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700">
                    <span>{tr('Ndani:', 'Fill:')}</span>
                    <input
                      type="color"
                      value={
                        selectedStroke.fillColor && selectedStroke.fillColor !== 'transparent'
                          ? selectedStroke.fillColor
                          : '#FFFFFF'
                      }
                      onChange={(e) => patchSelectedStrokeStyle({ fillColor: e.target.value })}
                      className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                )}

                <label className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700">
                  <span>{tr('Unene:', 'Width:')}</span>
                  <input
                    type="range"
                    min={1}
                    max={36}
                    value={selectedStroke.size}
                    onChange={(e) => patchSelectedStrokeStyle({ size: Number(e.target.value) })}
                    className="w-20 accent-[#0E2640]"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Active Layer Status Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              {tr('Safu Hai:', 'Active Layer:')} <strong className="text-slate-900">{layerLabels[activeLayer]}</strong> ·{' '}
              {tr(`Michoro: ${strokes.length}`, `Strokes: ${strokes.length}`)} ·{' '}
              {tr(`Maneno: ${bubbles.length}`, `Bubbles: ${bubbles.length}`)}
            </span>
            <span>{tr('Bonyeza "Rekebisha" kugusa na kusogeza mstari wowote', 'Use "Edit" tool to tap, move, or beautify any stroke')}</span>
          </div>
        </div>

        {/* Right Inspector Rail (Accordion Sections + Mobile Panel Tabs) */}
        <div className="order-3 space-y-2.5">
          {/* Mobile Quick Switcher */}
          <div className="grid grid-cols-5 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 lg:hidden">
            {(
              [
                { id: 'brush', label: tr('Kalamu', 'Brush') },
                { id: 'refine', label: tr('Maumbo', 'Refine') },
                { id: 'bubbles', label: tr('Maneno', 'Text') },
                { id: 'layers', label: tr('Safu', 'Layers') },
                { id: 'publish', label: tr('Chapisha', 'Post') },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMobilePanelTab(t.id)}
                className={`min-h-[38px] rounded-md px-1 text-[11px] font-bold transition-colors ${
                  mobilePanelTab === t.id
                    ? 'bg-white text-[#0E2640] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* 1. Kalamu, Unene & Ulaini */}
          <div className={mobilePanelTab === 'brush' || mobilePanelTab === 'refine' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('1. Kalamu, Rangi & Ulaini', '1. Brush, Color & Smoothing')}
              subtitle={`${brushSize}px · ${brushOpacity}%`}
              icon={<SlidersHorizontal className="h-3.5 w-3.5 text-[#0E2640]" />}
              defaultOpen={true}
            >
              <div className="space-y-3">
                <SafeRangeSlider
                  label={tr('Unene wa Kalamu', 'Brush Size')}
                  valueText={`${brushSize} px`}
                  value={brushSize}
                  min={1}
                  max={44}
                  locked={false}
                  onRequestUnlock={() => {}}
                  onChange={setBrushSize}
                />
                <SafeRangeSlider
                  label={tr('Uwazi wa Wino / Rangi', 'Stroke Opacity')}
                  valueText={`${brushOpacity}%`}
                  value={brushOpacity}
                  min={10}
                  max={100}
                  locked={false}
                  onRequestUnlock={() => {}}
                  onChange={setBrushOpacity}
                />
                <SafeRangeSlider
                  label={tr('Kiwango cha Kulainisha Mkono', 'Hand Smoothness Level')}
                  valueText={`${smoothLevel}/10`}
                  value={smoothLevel}
                  min={0}
                  max={10}
                  locked={false}
                  onRequestUnlock={() => {}}
                  onChange={setSmoothLevel}
                />

                <div>
                  <p className="mb-1.5 text-[11px] font-bold text-slate-700">
                    {tr('Paleti ya Rangi', 'Color Palette')}
                  </p>
                  <div className="grid grid-cols-8 gap-1.5">
                    {QUICK_PALETTE.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setBrushColor(hex)}
                        className={`h-7 w-full rounded-md border ${
                          brushColor.toLowerCase() === hex.toLowerCase()
                            ? 'border-[#0E2640] ring-2 ring-amber-400'
                            : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                {(tool === 'circle' || tool === 'rect') && (
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                    <span className="font-semibold text-slate-700">
                      {tr('Rangi ya Ndani ya Umbo:', 'Shape Fill:')}
                    </span>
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
                )}
              </div>
            </StudioAccordion>
          </div>

          {/* 2. Safu (Layers) */}
          <div className={mobilePanelTab === 'layers' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('2. Safu za Kuchora (Layers)', '2. Drawing Layers')}
              subtitle={layerLabels[activeLayer]}
              icon={<Layers className="h-3.5 w-3.5 text-[#0E2640]" />}
              defaultOpen={true}
            >
              <div className="space-y-2">
                {(['ink', 'sketch', 'color'] as LayerId[]).map((lid) => {
                  const cfg = layerConfigs[lid];
                  const isCurrent = activeLayer === lid;
                  return (
                    <div
                      key={lid}
                      className={`rounded-lg border p-2 transition-colors ${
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
                            aria-label={tr('Onyesha au Ficha Safu', 'Toggle Visibility')}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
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
                            aria-label={tr('Funga Safu', 'Lock Layer')}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          >
                            {cfg.locked ? <Lock className="h-3.5 w-3.5 text-amber-600" /> : <Unlock className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleClearLayer(lid)}
                            title={tr('Safisha Safu Hii', 'Clear Layer')}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="text-[10px] font-semibold text-slate-500">{cfg.opacity}%</span>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          value={cfg.opacity}
                          onChange={(e) =>
                            setLayerConfigs((prev) => ({
                              ...prev,
                              [lid]: { ...prev[lid], opacity: Number(e.target.value) },
                            }))
                          }
                          className="w-full accent-[#0E2640]"
                        />
                      </div>
                    </div>
                  );
                })}

                <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={hideSketchOnExport}
                    onChange={(e) => setHideSketchOnExport(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0E2640]"
                  />
                  <span>{tr('Ficha safu ya Penseli wakati wa kupakua/kuchapisha', 'Hide Sketch layer on download/publish')}</span>
                </label>
              </div>
            </StudioAccordion>
          </div>

          {/* 3. Mapovu ya Maneno (Speech Bubbles) */}
          <div className={mobilePanelTab === 'bubbles' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('3. Mapovu ya Maneno & Maandishi', '3. Speech Bubbles & Comic Text')}
              subtitle={tr(`${bubbles.length} vimeongezwa`, `${bubbles.length} added`)}
              icon={<MessageCircle className="h-3.5 w-3.5 text-[#0E2640]" />}
              defaultOpen={false}
            >
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddBubble('speech')}
                    className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    + {tr('Mazungumzo', 'Speech')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddBubble('thought')}
                    className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    + {tr('Wazo', 'Thought')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddBubble('shout')}
                    className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    + {tr('Mlipuko', 'Shout')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddBubble('banner')}
                    className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    + {tr('Kibao', 'Banner')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddBubble('free_text')}
                    className="col-span-2 min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <Type className="mr-1 inline h-3.5 w-3.5" />
                    {tr('Maandishi Huru', 'Free Text')}
                  </button>
                </div>

                {selectedBubble && (
                  <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50/70 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-900">
                        {tr('Hariri Povu Lililochaguliwa', 'Edit Selected Bubble')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = bubbles.filter((b) => b.id !== selectedBubble.id);
                          setBubbles(next);
                          setSelectedBubbleId(null);
                          pushHistory(strokes, next);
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
                        setBubbles((prev) =>
                          prev.map((b) =>
                            b.id === selectedBubble.id ? { ...b, text: e.target.value } : b
                          )
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[11px] font-semibold text-slate-700">
                        {tr('Ukubwa wa Herufi', 'Font Size')}
                        <input
                          type="range"
                          min={18}
                          max={64}
                          value={selectedBubble.fontSize}
                          onChange={(e) =>
                            setBubbles((prev) =>
                              prev.map((b) =>
                                b.id === selectedBubble.id
                                  ? { ...b, fontSize: Number(e.target.value) }
                                  : b
                              )
                            )
                          }
                          className="mt-1 w-full accent-[#0E2640]"
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-slate-700">
                        {tr('Upana wa Povu', 'Bubble Width')}
                        <input
                          type="range"
                          min={16}
                          max={80}
                          value={selectedBubble.widthPct}
                          onChange={(e) =>
                            setBubbles((prev) =>
                              prev.map((b) =>
                                b.id === selectedBubble.id
                                  ? { ...b, widthPct: Number(e.target.value) }
                                  : b
                              )
                            )
                          }
                          className="mt-1 w-full accent-[#0E2640]"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setBubbles((prev) =>
                            prev.map((b) =>
                              b.id === selectedBubble.id
                                ? { ...b, tailSide: b.tailSide === 'left' ? 'right' : 'left' }
                                : b
                            )
                          )
                        }
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700"
                      >
                        {tr(
                          `Mkia: ${selectedBubble.tailSide === 'left' ? 'Kushoto' : 'Kulia'}`,
                          `Tail: ${selectedBubble.tailSide}`
                        )}
                      </button>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1 text-[11px] font-semibold">
                          <span>{tr('Maandishi', 'Text')}</span>
                          <input
                            type="color"
                            value={selectedBubble.textColor || '#0F172A'}
                            onChange={(e) =>
                              setBubbles((prev) =>
                                prev.map((b) =>
                                  b.id === selectedBubble.id ? { ...b, textColor: e.target.value } : b
                                )
                              )
                            }
                            className="h-6 w-6 cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center gap-1 text-[11px] font-semibold">
                          <span>{tr('Ndani', 'Bg')}</span>
                          <input
                            type="color"
                            value={selectedBubble.bgColor || '#FFFFFF'}
                            onChange={(e) =>
                              setBubbles((prev) =>
                                prev.map((b) =>
                                  b.id === selectedBubble.id ? { ...b, bgColor: e.target.value } : b
                                )
                              )
                            }
                            className="h-6 w-6 cursor-pointer"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </StudioAccordion>
          </div>

          {/* 4. Karatasi, Vipande vya Katuni, Mistari ya Msaada & Picha ya Kufuatizia */}
          <div className={mobilePanelTab === 'layers' || mobilePanelTab === 'refine' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('4. Karatasi, Vipande, Mistari & Kufuatizia', '4. Paper, Panels, Guides & Trace')}
              subtitle={`${aspect} · ${panelLayout}`}
              icon={<Grid className="h-3.5 w-3.5 text-[#0E2640]" />}
              defaultOpen={false}
            >
              <div className="space-y-3">
                <div>
                  <p className="mb-1 text-[11px] font-bold text-slate-700">
                    {tr('Vipimo vya Karatasi', 'Canvas Ratio')}
                  </p>
                  <div className="grid grid-cols-4 gap-1">
                    {(Object.keys(ASPECT_DIMENSIONS) as CartoonAspect[]).map((asp) => (
                      <button
                        key={asp}
                        type="button"
                        onClick={() => setAspect(asp)}
                        className={`min-h-[34px] rounded-lg text-xs font-bold ${
                          aspect === asp
                            ? 'bg-[#0E2640] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {asp}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1 text-[11px] font-bold text-slate-700">
                    {tr('Vipande vya Katuni (Comic Panels)', 'Comic Panel Frames')}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'single', label: tr('Kipande 1', '1 Panel') },
                        { id: 'two_cols', label: tr('Vipande 2', '2 Panels') },
                        { id: 'three_strip', label: tr('Vipande 3', '3 Strip') },
                        { id: 'four_grid', label: tr('Vipande 4 (2×2)', '4 Grid') },
                      ] as const
                    ).map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => setPanelLayout(pl.id)}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold ${
                          panelLayout === pl.id
                            ? 'bg-[#0E2640] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {pl.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1 text-[11px] font-bold text-slate-700">
                    {tr('Mistari ya Msaada (Haionekani Ukipakua)', 'Drawing Guides (Hidden on Export)')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'none', label: tr('Hakuna', 'Off') },
                        { id: 'thirds', label: tr('3×3', '3×3') },
                        { id: 'face_head', label: tr('Kichwa', 'Head') },
                        { id: 'perspective', label: tr('Perspective', '1-Pt Persp') },
                        { id: 'ruled', label: tr('Grid', 'Grid') },
                      ] as const
                    ).map((gg) => (
                      <button
                        key={gg.id}
                        type="button"
                        onClick={() => setGuideGrid(gg.id)}
                        className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold ${
                          guideGrid === gg.id
                            ? 'bg-sky-700 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {gg.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1 text-[11px] font-bold text-slate-700">
                    {tr('Rangi ya Karatasi', 'Paper Tint')}
                  </p>
                  <div className="flex items-center gap-1.5">
                    {PAPER_TINTS.map((pt) => (
                      <button
                        key={pt.hex}
                        type="button"
                        title={tr(pt.sw, pt.en)}
                        onClick={() => setPaperTint(pt.hex)}
                        className={`h-7 w-7 rounded-md border-2 ${
                          paperTint === pt.hex ? 'border-[#0E2640] ring-2 ring-amber-400' : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: pt.hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* Trace Reference Photo */}
                <div className="space-y-2 border-t border-slate-100 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => refInputRef.current?.click()}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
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
                        handleUploadRefPhoto(e.target.files?.[0] || null);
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
                      label={tr('Uwazi wa Picha ya Chini', 'Reference Opacity')}
                      valueText={`${refPhotoOpacity}%`}
                      value={refPhotoOpacity}
                      min={10}
                      max={90}
                      locked={false}
                      onRequestUnlock={() => {}}
                      onChange={setRefPhotoOpacity}
                    />
                  )}
                </div>

                {/* Signature & Emblem */}
                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span>{tr('Nembo', 'Badge')}</span>
                      <button
                        type="button"
                        onClick={() => setShowCornerBadge((p) => !p)}
                        className="text-[#0E2640] underline"
                      >
                        {showCornerBadge ? tr('Ficha', 'Hide') : tr('Onyesha', 'Show')}
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={8}
                      value={cornerBadgeText}
                      onChange={(e) => setCornerBadgeText(e.target.value)}
                      className="mt-1 h-8 w-full rounded-lg border border-slate-300 px-2 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span>{tr('Saini', 'Signature')}</span>
                      <button
                        type="button"
                        onClick={() => setShowSignature((p) => !p)}
                        className="text-[#0E2640] underline"
                      >
                        {showSignature ? tr('Ficha', 'Hide') : tr('Onyesha', 'Show')}
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={26}
                      value={signatureText}
                      onChange={(e) => setSignatureText(e.target.value)}
                      className="mt-1 h-8 w-full rounded-lg border border-slate-300 px-2 text-xs font-bold text-slate-900"
                    />
                  </div>
                </div>
              </div>
            </StudioAccordion>
          </div>

          {/* 5. Chapisha & Makala */}
          <div className={mobilePanelTab === 'publish' ? 'block' : 'hidden lg:block'}>
            <StudioAccordion
              title={tr('5. Chapisha & Shiriki Katuni', '5. Publish & Share Cartoon')}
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
                      className={`min-h-[36px] rounded-lg text-xs font-bold ${
                        publishBoard === b
                          ? 'bg-[#0E2640] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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
                    setHasCustomTitle(
                      e.target.value.trim().length > 0 &&
                        e.target.value.trim() !== autoCartoonTexts.autoTitle
                    );
                  }}
                  placeholder={tr('Kichwa cha katuni yako...', 'Cartoon headline...')}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#0E2640] focus:outline-none"
                />

                <textarea
                  rows={2}
                  value={postCaption}
                  maxLength={publishBoard === 'Makala' ? 16000 : 8000}
                  onChange={(e) => {
                    setPostCaption(e.target.value);
                    setHasCustomCaption(
                      e.target.value.trim().length > 0 &&
                        e.target.value.trim() !== autoCartoonTexts.autoCaption
                    );
                  }}
                  placeholder={tr('Maelezo ya katuni kwa jamii...', 'Caption for readers...')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#0E2640] focus:outline-none"
                />

                <input
                  type="text"
                  value={postTagsRaw}
                  onChange={(e) => setPostTagsRaw(e.target.value)}
                  placeholder="katuni, mchoro, sanaa"
                  className="h-8 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-700"
                />

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={() => void handlePublishCartoon()}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span>
                      {publishing
                        ? tr('Inachapisha...', 'Publishing...')
                        : tr(`Chapisha (${publishBoard})`, `Publish to ${publishBoard}`)}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={exporting}
                    onClick={() => void handleShareCartoonAnywhere()}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 text-xs font-bold text-white hover:bg-[#163A5F] disabled:opacity-60"
                  >
                    <Share2 className="h-4 w-4 text-amber-300" />
                    <span>{tr('Share', 'Share')}</span>
                  </button>
                </div>

                {publishedTopicId && onOpenPublishedTopic && (
                  <button
                    type="button"
                    onClick={() => onOpenPublishedTopic(publishedTopicId)}
                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    <Check className="h-4 w-4" />
                    <span>{tr('Fungua Chapisho Lililowekwa', 'Open Published Post')}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={sendingToMakala}
                  onClick={() => void handleSendCartoonToMakala()}
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#B80000] bg-red-50 px-3 text-xs font-bold text-[#B80000] hover:bg-red-100 disabled:opacity-60"
                >
                  {sendingToMakala ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Newspaper className="h-3.5 w-3.5" />}
                  <span>{tr('Andika Makala na Katuni Hii', 'Use in Makala Article')}</span>
                </button>
              </div>
            </StudioAccordion>
          </div>
        </div>
      </div>
    </div>
  );
};
