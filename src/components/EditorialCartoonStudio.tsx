import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Blend,
  Box,
  Brush,
  Circle,
  Copy,
  Crop,
  Download,
  Droplets,
  Eraser,
  Eye,
  EyeOff,
  FolderOpen,
  Hand,
  Home,
  Lasso,
  LayoutGrid,
  Minus,
  Moon,
  MousePointer,
  MoveDiagonal,
  PaintBucket,
  PenTool,
  Pipette,
  Redo2,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  Spline,
  Square,
  Stamp,
  Star,
  Sun,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Upload,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { uploadImageToCloudinary } from '../services/cloudinaryService';
import {
  saveUserStudioDraftCloud,
} from '../services/forumService';
import { PrimaryBoard, TopicCategory } from '../types';
import {
  AnatomyJointKey,
  AnatomyRig,
  CartoonTemplateId,
  analyzeAndCorrectHandDrawnStrokes,
  buildNonHumanTemplateStrokes,
  cloneAnatomyRig,
  createDefaultAnatomyRig,
  hitTestRigBody,
  hitTestRigJoint,
  solveJointDragWithConstraints,
} from '../utils/cartoonAnatomyEngine';
import {
  CartoonBackgroundConfig,
  GradientFillSpec,
  hitTestVectorStroke,
  refineHandDrawnStroke,
  scanlineFloodFillWithBoundary,
  smoothFreehandStroke,
  transformStrokeTranslate,
} from '../utils/cartoonStrokeEngine';
import { parseTagsInput } from '../utils/formatters';
import {
  buildStudioMakalaBody,
  saveStudioMakalaSnapshot,
  setPendingStudioMakalaImportId,
} from '../utils/studioMakalaBridge';
import { buildStudioSocialCaption } from '../utils/studioSocialShare';
import {
  Primitive3DKind,
  buildFull2DSceneTo3D,
} from '../utils/cartoon3DConverter';
import {
  FurnitureKind,
  OpeningKind,
  canvasPtToHouseMeters,
  distPointToSegmentM,
  houseMetersToCanvasPt,
  snapHouseMetersToEndpoints,
} from '../utils/housePlanEngine';
import { AnimationTimelineBar } from './CartoonStudioPanels';
import {
  House2DToolId,
  HousePlanBuilderPanel,
  createHouseOpening,
} from './HousePlanBuilderPanel';
import { ScrollGuardBanner } from './StudioUiPrimitives';
import { ThreeDCartoonAndHouseStudio } from './ThreeDCartoonAndHouseStudio';
import { StudioProjectDashboardModal } from './studio/StudioProjectDashboardModal';
import { CartoonCatalogInlineGallery } from './studio/CartoonCatalogInlineGallery';
import { InspectorTabId, StudioRightInspector } from './studio/StudioRightInspector';
import {
  ActiveSelectionState,
  BrushDynamicsSettings,
  DEFAULT_ADJUSTMENT_PARAMS,
  DiagramShapeKind,
  ExtendedAnimationFrame,
  ExtendedToolId,
  ReferenceTraceConfig,
  StudioDiagramNode,
  StudioImageObject,
  StudioLayer,
  StudioProjectMeta,
  StudioProjectRecord,
  StudioSceneSnapshot,
  StudioTextObject,
  StudioThemeMode,
  StudioVectorObject,
  StudioWorkspacePreset,
  VectorAnchorNode,
} from '../utils/studio/studioTypes';
import {
  CartoonCatalogEntry,
  instantiateCatalogEntryOnCanvas,
} from '../utils/studio/cartoonCatalog1000';
import {
  buildCompactSparkCloudPayload,
  createBlankSnapshot,
  deleteStudioProject,
  duplicateStudioProject,
  ensureInitialOrMigratedProject,
  getSavedStudioTheme,
  listStudioProjects,
  loadStudioProject,
  parseEditableProjectJson,
  saveStudioProject,
  saveStudioTheme,
  serializeProjectToEditableJson,
  setActiveProjectId,
} from '../utils/studio/studioProjectDb';
import { requestPersistentStudioStorage } from '../utils/studioDraftStorage';
import {
  BrushStrokePoint,
  PAINTING_BRUSH_IDS,
  PaintingBrushId,
  applyStabilizerPoint,
  expandSymmetryTransforms,
  stampRasterBrushSegment,
} from '../utils/studio/brushEngine';
import {
  applyBlurBrushSegment,
  applyCloneStampSegment,
  applyInteractiveGradient,
  applySmudgeSegment,
  clearOrFillSelectionOnCanvas,
  computeMagicWandSelection,
  loadHtmlImage,
} from '../utils/studio/pixelTools';
import {
  alignVectorObjects,
  booleanOperateVectorObjects,
  buildVectorShapeNodes,
  hitTestVectorNodeHandle,
  hitTestVectorObject,
  parseSvgToVectorObjects,
  renderVectorObject,
} from '../utils/studio/vectorEngine';
import { formatCanvasMeasurement } from '../utils/studio/diagramEngine';
import { hitTestStudioTextObject, registerCustomStudioFont } from '../utils/studio/typographyEngine';
import { instantiateCartoonProp } from '../utils/studio/cartoonPropsLibrary';
import { buildDesignTemplateSnapshot } from '../utils/studio/designTemplates';
import {
  RenderRuntimeCaches,
  exportSnapshotAnimation,
  exportSnapshotToFullSvg,
  exportSnapshotToPdfBlob,
  exportSnapshotToRasterBlob,
  importPdfFirstPageAsDataUrl,
  renderStudioSnapshotToCanvas,
} from '../utils/studio/studioExportEngine';
import type { CartoonBubble } from '../utils/studio/cartoonOverlays';

export interface EditorialCartoonStudioProps {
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

const DEFAULT_BRUSH_SETTINGS: BrushDynamicsSettings = {
  size: 8,
  opacity: 100,
  flow: 95,
  hardness: 92,
  spacing: 14,
  textureStrength: 45,
  pressureSize: true,
  pressureOpacity: false,
  smoothLevel: 6,
  autoSnapShapes: false,
  symmetry: 'none',
  pixelGridSize: 14,
};

const QUICK_SWATCHES = [
  '#0F172A', '#B80000', '#DC2626', '#EA580C', '#D97706', '#16A34A', '#0284C7', '#7C3AED', '#FFFFFF',
];

const WORKSPACE_LABELS: { id: StudioWorkspacePreset; labelSw: string; labelEn: string }[] = [
  { id: 'all_studio', labelSw: 'Studio Kamili', labelEn: 'Full Pro Studio' },
  { id: 'illustration', labelSw: 'Uchoraji & Ubunifu', labelEn: 'Digital Painting' },
  { id: 'vector_logo', labelSw: 'Vector & Nembo', labelEn: 'Vector & Logo' },
  { id: 'cartoon_comic', labelSw: 'Katuni & Vibonzo', labelEn: 'Cartoons & Comics' },
  { id: 'graphic_design', labelSw: 'Matangazo & Posters', labelEn: 'Graphic Design' },
  { id: 'photo_editor', labelSw: 'Uhariri wa Picha', labelEn: 'Photo Editing' },
  { id: 'diagram_tech', labelSw: 'Michoro & Uhandisi', labelEn: 'Diagrams & Tech' },
  { id: 'architecture_3d', labelSw: 'Ramani Nyumba & 3D', labelEn: 'House Plan & 3D' },
  { id: 'animation', labelSw: 'Animation & Video', labelEn: 'Animation' },
];

export const EditorialCartoonStudio: React.FC<EditorialCartoonStudioProps> = ({
  userUid,
  onPublishToPlatform,
  onOpenPublishedTopic,
  onNavigateBoard,
  onToast,
  defaultSignature = 'Mchoraji',
}) => {
  const { tr, lang } = useLanguage();

  // Studio Theme (Light + Dark scoped inside Studio)
  const [studioTheme, setStudioTheme] = useState<StudioThemeMode>(() => getSavedStudioTheme());
  const toggleStudioTheme = () => {
    const next: StudioThemeMode = studioTheme === 'dark' ? 'light' : 'dark';
    saveStudioTheme(next);
    setStudioTheme(next);
  };

  // Multi-Project State
  const [projects, setProjects] = useState<StudioProjectMeta[]>([]);
  const [activeProject, setActiveProject] = useState<StudioProjectRecord>(() => {
    const now = Date.now();
    const snap = createBlankSnapshot({ signatureText: defaultSignature });
    return {
      id: `proj_boot_${now}`,
      title: 'Mradi Mpya #1',
      folder: 'Miradi Yangu',
      tags: ['studio'],
      workspacePreset: snap.workspacePreset,
      width: snap.artboard.width,
      height: snap.artboard.height,
      createdAtMs: now,
      updatedAtMs: now,
      layerCount: snap.layers.length,
      frameCount: snap.frames.length,
      snapshot: snap,
    };
  });
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);

  // Shorthand reactive scene snapshot & pure-updater helper (never runs side effects inside setState updaters)
  const snap = activeProject.snapshot;
  const latestSnapshotRef = useRef<StudioSceneSnapshot>(snap);
  latestSnapshotRef.current = snap;

  const updateSnapshot = useCallback(
    (updater: (prev: StudioSceneSnapshot) => StudioSceneSnapshot) => {
      const nextSnap = updater(latestSnapshotRef.current);
      latestSnapshotRef.current = nextSnap;
      setActiveProject((prev) => ({
        ...prev,
        workspacePreset: nextSnap.workspacePreset,
        width: nextSnap.artboard.width,
        height: nextSnap.artboard.height,
        layerCount: nextSnap.layers.length,
        frameCount: nextSnap.frames.length,
        updatedAtMs: Date.now(),
        snapshot: nextSnap,
      }));
    },
    []
  );

  // History Stack (Undo / Redo)
  const historyRef = useRef<StudioSceneSnapshot[]>([]);
  const historyIdxRef = useRef<number>(-1);
  const [historyMeta, setHistoryMeta] = useState({ idx: -1, len: 0 });
  const pushHistory = useCallback((nextSnap: StudioSceneSnapshot) => {
    const cloned = JSON.parse(JSON.stringify(nextSnap)) as StudioSceneSnapshot;
    const sliced = historyRef.current.slice(0, historyIdxRef.current + 1);
    sliced.push(cloned);
    if (sliced.length > 25) sliced.shift();
    historyRef.current = sliced;
    historyIdxRef.current = sliced.length - 1;
    setHistoryMeta({ idx: historyIdxRef.current, len: sliced.length });
  }, []);

  // Runtime Caches (Raster layer canvases, masks, loaded images)
  const cachesRef = useRef<RenderRuntimeCaches>({
    rasterCanvases: {},
    maskCanvases: {},
    loadedImages: {},
  });

  // Sync layer rasterDataUrl -> offscreen canvases whenever active project changes
  const hydrateRuntimeCachesFromSnapshot = useCallback(async (s: StudioSceneSnapshot) => {
    const { width: w, height: h } = s.artboard;
    for (const layer of s.layers) {
      if (!cachesRef.current.rasterCanvases[layer.id]) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        cachesRef.current.rasterCanvases[layer.id] = c;
      } else if (
        cachesRef.current.rasterCanvases[layer.id].width !== w ||
        cachesRef.current.rasterCanvases[layer.id].height !== h
      ) {
        cachesRef.current.rasterCanvases[layer.id].width = w;
        cachesRef.current.rasterCanvases[layer.id].height = h;
      }
      const c = cachesRef.current.rasterCanvases[layer.id];
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
        if (layer.rasterDataUrl) {
          const img = await loadHtmlImage(layer.rasterDataUrl);
          if (img) ctx.drawImage(img, 0, 0, w, h);
        }
      }
      if (layer.hasMask || layer.maskDataUrl) {
        let mc = cachesRef.current.maskCanvases[layer.id];
        if (!mc) {
          mc = document.createElement('canvas');
          mc.width = w;
          mc.height = h;
          cachesRef.current.maskCanvases[layer.id] = mc;
        } else if (mc.width !== w || mc.height !== h) {
          mc.width = w;
          mc.height = h;
        }
        const mctx = mc.getContext('2d');
        if (mctx) {
          mctx.clearRect(0, 0, w, h);
          if (layer.maskDataUrl) {
            const mimg = await loadHtmlImage(layer.maskDataUrl);
            if (mimg) mctx.drawImage(mimg, 0, 0, w, h);
          } else {
            mctx.fillStyle = '#FFFFFF';
            mctx.fillRect(0, 0, w, h);
          }
        }
      }
    }
    for (const imgObj of s.imageObjects) {
      if (!cachesRef.current.loadedImages[imgObj.src]) {
        const loaded = await loadHtmlImage(imgObj.src);
        if (loaded) cachesRef.current.loadedImages[imgObj.src] = loaded;
      }
    }
    if (s.referenceTrace?.src && !cachesRef.current.loadedImages[s.referenceTrace.src]) {
      const loadedTrace = await loadHtmlImage(s.referenceTrace.src);
      if (loadedTrace) cachesRef.current.loadedImages[s.referenceTrace.src] = loadedTrace;
    }
    for (const cf of s.customFonts || []) {
      await registerCustomStudioFont(cf.name, cf.dataUrl);
    }
    setCanvasRevision((r) => r + 1);
  }, []);

  // Serialize raster & mask canvases back into snapshot before save/history
  const syncRasterCanvasesToSnapshot = useCallback((s: StudioSceneSnapshot): StudioSceneSnapshot => {
    const nextLayers = s.layers.map((l) => {
      const cvs = cachesRef.current.rasterCanvases[l.id];
      const mcvs = cachesRef.current.maskCanvases[l.id];
      return {
        ...l,
        rasterDataUrl: cvs ? cvs.toDataURL('image/png') : l.rasterDataUrl,
        maskDataUrl: mcvs && l.hasMask ? mcvs.toDataURL('image/png') : l.maskDataUrl,
      };
    });
    return { ...s, layers: nextLayers };
  }, []);

  // Load initial project & migrate V5 drafts automatically on mount
  const hydratedRef = useRef(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const proj = await ensureInitialOrMigratedProject(userUid, defaultSignature);
      const list = await listStudioProjects();
      if (cancelled) return;
      setActiveProject(proj);
      setProjects(list);
      await hydrateRuntimeCachesFromSnapshot(proj.snapshot);
      historyRef.current = [JSON.parse(JSON.stringify(proj.snapshot))];
      historyIdxRef.current = 0;
      setHistoryMeta({ idx: 0, len: 1 });
      hydratedRef.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [userUid, defaultSignature, hydrateRuntimeCachesFromSnapshot]);

  // Tool & Canvas UI State
  const [tool, setTool] = useState<ExtendedToolId>('brush');
  const [brushColor, setBrushColor] = useState('#0F172A');
  const [secondaryColor, setSecondaryColor] = useState('#38BDF8');
  const [brushSettings, setBrushSettings] = useState<BrushDynamicsSettings>(DEFAULT_BRUSH_SETTINGS);
  const [shapeGradient, setShapeGradient] = useState<GradientFillSpec | null>(null);
  const [canvasZoom, setCanvasZoom] = useState(1);
  const [previewClean, setPreviewClean] = useState(false);
  const [scrollGuardLocked, setScrollGuardLocked] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTabId>('brushes');
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [inlineCatalogOpen, setInlineCatalogOpen] = useState(false);
  const [anatomySubMode, setAnatomySubMode] = useState<'anatomy' | 'templates' | '3d'>('templates');
  const [nodeEditMode, setNodeEditMode] = useState(false);

  // Active Selections & Pointer Coordinates
  const [selectedVectorId, setSelectedVectorId] = useState<string | null>(null);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedDiagramId, setSelectedDiagramId] = useState<string | null>(null);
  const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(null);
  const [selectedBubbleId, setSelectedBubbleId] = useState<string | null>(null);
  const [activeSelection, setActiveSelection] = useState<ActiveSelectionState | null>(null);
  const [pointerCoords, setPointerCoords] = useState({ x: 0, y: 0 });
  const [paintOnMask, setPaintOnMask] = useState(false);
  const [cloneSourceOffset, setCloneSourceOffset] = useState<{ dx: number; dy: number } | null>(null);
  const [cloneOrigin, setCloneOrigin] = useState<{ x: number; y: number } | null>(null);
  const [activeRigIdx, setActiveRigIdx] = useState<number>(-1);
  const [rigSelected, setRigSelected] = useState<boolean>(false);
  const [autoFixTracing, setAutoFixTracing] = useState<boolean>(true);
  const draggingRigIdxRef = useRef<number>(-1);
  const paintRawPtsRef = useRef<BrushStrokePoint[]>([]);
  const beforeStrokeImgRef = useRef<ImageData | null>(null);

  // Bézier Pen in-progress nodes
  const bezierDraftRef = useRef<VectorAnchorNode[]>([]);

  // House Plan & Item Tap-Delete State
  const [tapDeleteMode, setTapDeleteMode] = useState(false);
  const [activeHouseTool, setActiveHouseTool] = useState<House2DToolId | null>('house_wall');
  const [activeFurnitureKind, setActiveFurnitureKind] = useState<FurnitureKind>('sofa');
  const [pendingRoomLabel, setPendingRoomLabel] = useState('Sebule');
  const houseDraftWallRef = useRef<{
    x1M: number;
    z1M: number;
    x2M: number;
    z2M: number;
    snappedStart?: boolean;
    snappedEnd?: boolean;
  } | null>(null);

  // Animation & Export State
  const [onionSkin, setOnionSkin] = useState(true);
  const [isPlayingAnim, setIsPlayingAnim] = useState(false);
  const [exportScale, setExportScale] = useState(1);
  const [exportQuality, setExportQuality] = useState(0.92);
  const [exporting, setExporting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [sendingToMakala, setSendingToMakala] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [publishedTopicId, setPublishedTopicId] = useState<string | null>(null);
  const [canvasRevision, setCanvasRevision] = useState(0);

  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveDraftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasStageRef = useRef<HTMLDivElement | null>(null);
  const inspectorContainerRef = useRef<HTMLDivElement | null>(null);
  const quickMediaInputRef = useRef<HTMLInputElement | null>(null);
  const quickTraceInputRef = useRef<HTMLInputElement | null>(null);

  const safeFrameIndex = Math.max(0, Math.min(snap.frames.length - 1, snap.activeFrameIndex));
  const currentFrame: ExtendedAnimationFrame = snap.frames[safeFrameIndex] || snap.frames[0];
  const currentLayer = snap.layers.find((l) => l.id === snap.activeLayerId) || snap.layers[0];

  const latestActiveProjectRef = useRef(activeProject);
  latestActiveProjectRef.current = activeProject;
  const latestSyncRasterRef = useRef(syncRasterCanvasesToSnapshot);
  latestSyncRasterRef.current = syncRasterCanvasesToSnapshot;

  // Request persistent storage on mount so phone OS never evicts saved cartoon/photo edits
  useEffect(() => {
    void requestPersistentStudioStorage();
  }, []);

  const persistCurrentCartoonProject = useCallback(async (updateMetaList = true) => {
    if (!hydratedRef.current) return;
    const syncedSnapshot = latestSyncRasterRef.current(latestSnapshotRef.current);
    latestSnapshotRef.current = syncedSnapshot;
    const baseProj = latestActiveProjectRef.current;
    const thumbCanvas = displayCanvasRef.current;
    let thumbUrl = baseProj.thumbnailDataUrl;
    if (thumbCanvas) {
      const tc = document.createElement('canvas');
      tc.width = 240;
      tc.height = Math.max(
        120,
        Math.round((240 * syncedSnapshot.artboard.height) / Math.max(1, syncedSnapshot.artboard.width))
      );
      const tctx = tc.getContext('2d');
      if (tctx) {
        tctx.drawImage(thumbCanvas, 0, 0, tc.width, tc.height);
        thumbUrl = tc.toDataURL('image/jpeg', 0.65);
      }
    }
    const nextProj: StudioProjectRecord = {
      ...baseProj,
      snapshot: syncedSnapshot,
      updatedAtMs: Date.now(),
      thumbnailDataUrl: thumbUrl,
    };
    await saveStudioProject(nextProj);
    setActiveProjectId(nextProj.id, userUid);
    if (updateMetaList) {
      const metas = await listStudioProjects();
      setProjects(metas);
    }
  }, [userUid]);

  const latestPersistCartoonRef = useRef(persistCurrentCartoonProject);
  latestPersistCartoonRef.current = persistCurrentCartoonProject;

  // Fast auto-save debounced to IndexedDB (Zero Firestore writes, flushes raster layers!)
  useEffect(() => {
    if (!hydratedRef.current) return;
    const timer = window.setTimeout(() => {
      void persistCurrentCartoonProject(true);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [activeProject, canvasRevision, snap, persistCurrentCartoonProject]);

  // Immediate flush on tab switch, phone sleep, pagehide, beforeunload, and unmount
  useEffect(() => {
    const flushNow = () => {
      if (!hydratedRef.current) return;
      void latestPersistCartoonRef.current(false);
    };
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      flushNow();
    };
  }, []);

  // Undo / Redo Handlers
  const handleUndo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    const target = JSON.parse(JSON.stringify(historyRef.current[historyIdxRef.current])) as StudioSceneSnapshot;
    updateSnapshot(() => target);
    void hydrateRuntimeCachesFromSnapshot(target);
    setHistoryMeta({ idx: historyIdxRef.current, len: historyRef.current.length });
  }, [hydrateRuntimeCachesFromSnapshot, updateSnapshot]);

  const handleRedo = useCallback(() => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    const target = JSON.parse(JSON.stringify(historyRef.current[historyIdxRef.current])) as StudioSceneSnapshot;
    updateSnapshot(() => target);
    void hydrateRuntimeCachesFromSnapshot(target);
    setHistoryMeta({ idx: historyIdxRef.current, len: historyRef.current.length });
  }, [hydrateRuntimeCachesFromSnapshot, updateSnapshot]);

  // Keyboard shortcuts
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
        if (selectedVectorId) {
          e.preventDefault();
          const cur = latestSnapshotRef.current;
          const grp = cur.vectorObjects.find((v) => v.id === selectedVectorId)?.groupId;
          const ns: StudioSceneSnapshot = {
            ...cur,
            vectorObjects: cur.vectorObjects.filter((v) => v.id !== selectedVectorId && (!grp || v.groupId !== grp)),
            textObjects: grp ? cur.textObjects.filter((t) => t.groupId !== grp) : cur.textObjects,
          };
          updateSnapshot(() => ns);
          pushHistory(ns);
          setSelectedVectorId(null);
        } else if (selectedTextId) {
          e.preventDefault();
          const cur = latestSnapshotRef.current;
          const grp = cur.textObjects.find((t) => t.id === selectedTextId)?.groupId;
          const ns: StudioSceneSnapshot = {
            ...cur,
            textObjects: cur.textObjects.filter((t) => t.id !== selectedTextId && (!grp || t.groupId !== grp)),
            vectorObjects: grp ? cur.vectorObjects.filter((v) => v.groupId !== grp) : cur.vectorObjects,
          };
          updateSnapshot(() => ns);
          pushHistory(ns);
          setSelectedTextId(null);
        } else if (selectedImageId) {
          e.preventDefault();
          updateSnapshot((s) => {
            const ns = { ...s, imageObjects: s.imageObjects.filter((i) => i.id !== selectedImageId) };
            pushHistory(ns);
            return ns;
          });
          setSelectedImageId(null);
        } else if (selectedDiagramId) {
          e.preventDefault();
          updateSnapshot((s) => {
            const ns = {
              ...s,
              diagramNodes: s.diagramNodes.filter((d) => d.id !== selectedDiagramId),
              diagramConnectors: s.diagramConnectors.filter(
                (c) => c.fromNodeId !== selectedDiagramId && c.toNodeId !== selectedDiagramId
              ),
            };
            pushHistory(ns);
            return ns;
          });
          setSelectedDiagramId(null);
        } else if (selectedBubbleId) {
          e.preventDefault();
          updateSnapshot((s) => {
            const ns = {
              ...s,
              frames: s.frames.map((f, idx) =>
                idx === safeFrameIndex ? { ...f, bubbles: f.bubbles.filter((b) => b.id !== selectedBubbleId) } : f
              ),
            };
            pushHistory(ns);
            return ns;
          });
          setSelectedBubbleId(null);
        } else if (selectedStrokeId) {
          e.preventDefault();
          updateSnapshot((s) => {
            const ns = {
              ...s,
              frames: s.frames.map((f, idx) =>
                idx === safeFrameIndex ? { ...f, strokes: f.strokes.filter((st) => st.id !== selectedStrokeId) } : f
              ),
            };
            pushHistory(ns);
            return ns;
          });
          setSelectedStrokeId(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    handleRedo,
    handleUndo,
    pushHistory,
    safeFrameIndex,
    selectedBubbleId,
    selectedDiagramId,
    selectedImageId,
    selectedStrokeId,
    selectedTextId,
    selectedVectorId,
    updateSnapshot,
  ]);

  // Erase connected drawn raster object at tap point (supports "Futa Kitu" on freehand brush drawings)
  const eraseRasterConnectedRegion = useCallback((cvs: HTMLCanvasElement, tapX: number, tapY: number): boolean => {
    const ctx = cvs.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    const w = cvs.width;
    const h = cvs.height;
    const cx = Math.max(0, Math.min(w - 1, Math.round(tapX)));
    const cy = Math.max(0, Math.min(h - 1, Math.round(tapY)));
    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;

    let seedX = -1;
    let seedY = -1;
    for (let r = 0; r <= 6 && seedX < 0; r += 1) {
      for (let dy = -r; dy <= r && seedX < 0; dy += 1) {
        for (let dx = -r; dx <= r && seedX < 0; dx += 1) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          if (data[(ny * w + nx) * 4 + 3] >= 12) {
            seedX = nx;
            seedY = ny;
          }
        }
      }
    }
    if (seedX < 0) return false;

    const visited = new Uint8Array(w * h);
    const stack: number[] = [seedY * w + seedX];
    visited[seedY * w + seedX] = 1;
    let erased = 0;

    while (stack.length > 0) {
      const idx = stack.pop()!;
      const p4 = idx * 4;
      if (data[p4 + 3] < 8) continue;
      data[p4] = 0;
      data[p4 + 1] = 0;
      data[p4 + 2] = 0;
      data[p4 + 3] = 0;
      erased += 1;

      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0 && !visited[idx - 1] && data[(idx - 1) * 4 + 3] >= 8) {
        visited[idx - 1] = 1;
        stack.push(idx - 1);
      }
      if (x + 1 < w && !visited[idx + 1] && data[(idx + 1) * 4 + 3] >= 8) {
        visited[idx + 1] = 1;
        stack.push(idx + 1);
      }
      if (y > 0 && !visited[idx - w] && data[(idx - w) * 4 + 3] >= 8) {
        visited[idx - w] = 1;
        stack.push(idx - w);
      }
      if (y + 1 < h && !visited[idx + w] && data[(idx + w) * 4 + 3] >= 8) {
        visited[idx + w] = 1;
        stack.push(idx + w);
      }
    }

    if (erased === 0) return false;
    ctx.putImageData(img, 0, 0);
    return true;
  }, []);

  // Delete currently selected item OR toggle Tap-to-Delete mode
  const handleDeleteSelectedOrToggleTapDelete = async () => {
    if (selectedVectorId) {
      const cur = latestSnapshotRef.current;
      const grp = cur.vectorObjects.find((v) => v.id === selectedVectorId)?.groupId;
      const ns: StudioSceneSnapshot = {
        ...cur,
        vectorObjects: cur.vectorObjects.filter((v) => v.id !== selectedVectorId && (!grp || v.groupId !== grp)),
        textObjects: grp ? cur.textObjects.filter((t) => t.groupId !== grp) : cur.textObjects,
      };
      updateSnapshot(() => ns);
      pushHistory(ns);
      setSelectedVectorId(null);
      onToast(tr('Kitu kimefutwa.', 'Item deleted.'));
      return;
    }
    if (selectedTextId) {
      const cur = latestSnapshotRef.current;
      const grp = cur.textObjects.find((t) => t.id === selectedTextId)?.groupId;
      const ns: StudioSceneSnapshot = {
        ...cur,
        textObjects: cur.textObjects.filter((t) => t.id !== selectedTextId && (!grp || t.groupId !== grp)),
        vectorObjects: grp ? cur.vectorObjects.filter((v) => v.groupId !== grp) : cur.vectorObjects,
      };
      updateSnapshot(() => ns);
      pushHistory(ns);
      setSelectedTextId(null);
      onToast(tr('Maandishi yamefutwa.', 'Text deleted.'));
      return;
    }
    if (rigSelected) {
      handleDeleteActiveRig();
      setRigSelected(false);
      return;
    }
    if (selectedImageId) {
      updateSnapshot((s) => {
        const ns = { ...s, imageObjects: s.imageObjects.filter((i) => i.id !== selectedImageId) };
        pushHistory(ns);
        return ns;
      });
      setSelectedImageId(null);
      onToast(tr('Picha imefutwa.', 'Image deleted.'));
      return;
    }
    if (selectedDiagramId) {
      updateSnapshot((s) => {
        const ns = {
          ...s,
          diagramNodes: s.diagramNodes.filter((d) => d.id !== selectedDiagramId),
          diagramConnectors: s.diagramConnectors.filter(
            (c) => c.fromNodeId !== selectedDiagramId && c.toNodeId !== selectedDiagramId
          ),
        };
        pushHistory(ns);
        return ns;
      });
      setSelectedDiagramId(null);
      onToast(tr('Kielelezo kimefutwa.', 'Diagram node deleted.'));
      return;
    }
    if (selectedBubbleId) {
      updateSnapshot((s) => {
        const ns = {
          ...s,
          frames: s.frames.map((f, idx) =>
            idx === safeFrameIndex ? { ...f, bubbles: f.bubbles.filter((b) => b.id !== selectedBubbleId) } : f
          ),
        };
        pushHistory(ns);
        return ns;
      });
      setSelectedBubbleId(null);
      onToast(tr('Mazungumzo yamefutwa.', 'Speech bubble deleted.'));
      return;
    }
    if (selectedStrokeId) {
      updateSnapshot((s) => {
        const ns = {
          ...s,
          frames: s.frames.map((f, idx) =>
            idx === safeFrameIndex ? { ...f, strokes: f.strokes.filter((st) => st.id !== selectedStrokeId) } : f
          ),
        };
        pushHistory(ns);
        return ns;
      });
      setSelectedStrokeId(null);
      onToast(tr('Mchoro umefutwa.', 'Stroke deleted.'));
      return;
    }
    if (activeSelection) {
      const cvs = ensureActiveRasterCanvas();
      const ctx = cvs?.getContext('2d');
      if (ctx) {
        await clearOrFillSelectionOnCanvas(ctx, activeSelection, 'erase', brushColor);
        const synced = syncRasterCanvasesToSnapshot(snap);
        updateSnapshot(() => synced);
        pushHistory(synced);
        setCanvasRevision((r) => r + 1);
      }
      setActiveSelection(null);
      onToast(tr('Eneo lililochaguliwa limefutwa.', 'Selection cleared.'));
      return;
    }

    const next = !tapDeleteMode;
    setTapDeleteMode(next);
    if (next) {
      onToast(tr('Gusa kitu chochote kwenye karatasi ili kukifuta!', 'Tap any drawn item on the canvas to delete it!'));
    }
  };

  // Clear entire canvas / frame (and house plan items if in Floor Plan mode) with full Undo support
  const handleClearEntireCanvas = () => {
    for (const lid of Object.keys(cachesRef.current.rasterCanvases)) {
      const cvs = cachesRef.current.rasterCanvases[lid];
      if (cvs) cvs.getContext('2d')?.clearRect(0, 0, cvs.width, cvs.height);
    }
    for (const lid of Object.keys(cachesRef.current.maskCanvases)) {
      const mc = cachesRef.current.maskCanvases[lid];
      const mctx = mc?.getContext('2d');
      if (mc && mctx) {
        mctx.fillStyle = '#FFFFFF';
        mctx.fillRect(0, 0, mc.width, mc.height);
      }
    }
    bezierDraftRef.current = [];
    setSelectedVectorId(null);
    setSelectedTextId(null);
    setSelectedImageId(null);
    setSelectedDiagramId(null);
    setSelectedBubbleId(null);
    setSelectedStrokeId(null);
    setActiveSelection(null);
    setTapDeleteMode(false);

    updateSnapshot((s) => {
      const clearedLayers = s.layers.map((l) => ({
        ...l,
        rasterDataUrl: undefined,
        maskDataUrl: undefined,
      }));
      const ns: StudioSceneSnapshot = {
        ...s,
        layers: clearedLayers,
        vectorObjects: [],
        textObjects: [],
        imageObjects: [],
        diagramNodes: [],
        diagramConnectors: [],
        speedLinesAura: false,
        frames: s.frames.map((f, idx) =>
          idx === safeFrameIndex ? { ...f, strokes: [], bubbles: [], rig: null, extraRigs: [] } : f
        ),
        housePlan:
          s.studioMode === 'house_plan_2d'
            ? { ...s.housePlan, walls: [], openings: [], rooms: [], furniture: [] }
            : s.housePlan,
      };
      pushHistory(ns);
      return ns;
    });
    setActiveRigIdx(-1);
    setRigSelected(false);
    setCanvasRevision((r) => r + 1);
    onToast(tr('Vitu vyote vimefutwa! (Unaweza kubonyeza Undo kurudisha)', 'Canvas cleared! (Use Undo to restore)'));
  };

  // Tracing Reference Photo + Auto-Fix Handlers
  const handleUploadReferenceTrace = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const src = String(reader.result || '');
      if (!src) return;
      const img = await loadHtmlImage(src);
      if (img) cachesRef.current.loadedImages[src] = img;
      const nextTrace: ReferenceTraceConfig = {
        src,
        opacity: 40,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        edgeBoost: false,
        visible: true,
        locked: true,
      };
      const ns: StudioSceneSnapshot = { ...latestSnapshotRef.current, referenceTrace: nextTrace };
      updateSnapshot(() => ns);
      pushHistory(ns);
      setCanvasRevision((r) => r + 1);
      onToast(
        tr(
          'Picha ya mfano imewekwa nyuma ya karatasi! Chora juu yake na Auto-Fix italainisha mistari.',
          'Tracing reference loaded behind canvas! Draw over it with Auto-Fix.'
        )
      );
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveReferenceTrace = () => {
    const ns: StudioSceneSnapshot = { ...latestSnapshotRef.current, referenceTrace: null };
    updateSnapshot(() => ns);
    pushHistory(ns);
    setCanvasRevision((r) => r + 1);
    onToast(tr('Picha ya mfano imeondolewa kwa usalama.', 'Tracing reference removed.'));
  };

  const handleConvertFull2DTo3D = () => {
    const synced = syncRasterCanvasesToSnapshot(latestSnapshotRef.current);
    const res = buildFull2DSceneTo3D(synced, cachesRef.current);
    const ns: StudioSceneSnapshot = {
      ...synced,
      studioMode: '3d_cartoon',
      shapes3D: res.shapes,
      characters3D: res.characters,
    };
    updateSnapshot(() => ns);
    pushHistory(ns);
    onToast(
      tr(
        'Mchoro wote wa 2D (picha, wahusika na maneno) umehamishiwa kwenye 3D!',
        'Full 2D artwork, characters & readable text transferred to 3D!'
      )
    );
  };

  const handleDeleteActiveRig = () => {
    const cur = latestSnapshotRef.current;
    const frame = cur.frames[safeFrameIndex];
    if (!frame) return;
    const extras = frame.extraRigs || [];
    let nextRig = frame.rig;
    let nextExtras = extras;
    if (activeRigIdx >= 0 && extras[activeRigIdx]) {
      nextExtras = extras.filter((_, idx) => idx !== activeRigIdx);
    } else if (extras.length > 0) {
      nextRig = extras[0];
      nextExtras = extras.slice(1);
    } else {
      nextRig = null;
      nextExtras = [];
    }
    const ns: StudioSceneSnapshot = {
      ...cur,
      frames: cur.frames.map((f, idx) =>
        idx === safeFrameIndex ? { ...f, rig: nextRig, extraRigs: nextExtras } : f
      ),
    };
    updateSnapshot(() => ns);
    pushHistory(ns);
    setActiveRigIdx(-1);
    setCanvasRevision((r) => r + 1);
    onToast(tr('Mhusika amefutwa.', 'Character deleted.'));
  };

  const handleInsertCatalogEntry = (entry: CartoonCatalogEntry, addAsExtra: boolean) => {
    const cur = latestSnapshotRef.current;
    const frame = cur.frames[safeFrameIndex] || cur.frames[0];
    const existingCount = (frame.rig ? 1 : 0) + (frame.extraRigs?.length || 0);
    const shouldAddExtra = Boolean(addAsExtra && frame.rig);
    const offsetSlot = shouldAddExtra ? existingCount : 0;
    const built = instantiateCatalogEntryOnCanvas(entry, cur.artboard.width, cur.artboard.height, offsetSlot);
    const nextExtraRigs = shouldAddExtra
      ? [...(frame.extraRigs || []), built.rig]
      : frame.extraRigs || [];
    const nextPrimaryRig = shouldAddExtra ? frame.rig : built.rig;
    const newActiveIdx = shouldAddExtra ? nextExtraRigs.length - 1 : -1;

    const ns: StudioSceneSnapshot = {
      ...cur,
      vectorObjects: [...cur.vectorObjects, ...built.vectors],
      textObjects: [...cur.textObjects, ...built.texts],
      frames: cur.frames.map((f, idx) =>
        idx === safeFrameIndex
          ? {
              ...f,
              rig: nextPrimaryRig,
              extraRigs: nextExtraRigs,
              bubbles: [...f.bubbles, built.bubble],
            }
          : f
      ),
    };
    updateSnapshot(() => ns);
    pushHistory(ns);
    setActiveRigIdx(newActiveIdx);
    setRigSelected(true);
    setSelectedBubbleId(built.bubble.id);
    setTool('select');
    setMobileInspectorOpen(false);
    setInlineCatalogOpen(false);
    setProjectsModalOpen(false);
    setCanvasRevision((r) => r + 1);
    window.requestAnimationFrame(() => {
      canvasStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    onToast(
      tr(
        `Katuni "${entry.titleSw}" imewekwa! Buruta mwili, viungo au hariri maneno.`,
        `Cartoon "${entry.titleEn}" placed! Drag limbs/body or edit text.`
      )
    );
  };

  // Animation playback loop
  useEffect(() => {
    if (!isPlayingAnim || snap.frames.length <= 1) return;
    const id = window.setInterval(() => {
      updateSnapshot((s) => ({
        ...s,
        activeFrameIndex: (s.activeFrameIndex + 1) % s.frames.length,
      }));
    }, Math.max(40, Math.round(1000 / Math.max(1, snap.fps || 8))));
    return () => window.clearInterval(id);
  }, [isPlayingAnim, snap.fps, snap.frames.length, updateSnapshot]);

  // Main Canvas Render Effect
  useEffect(() => {
    if (snap.studioMode !== '2d_cartoon' && snap.studioMode !== 'house_plan_2d') return;
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderStudioSnapshotToCanvas(ctx, snap, cachesRef.current, {
      forExport: previewClean || isPlayingAnim,
      selectedVectorId,
      selectedTextId,
      selectedImageId,
      selectedDiagramId,
      selectedStrokeId,
      selectedBubbleId,
      activeSelection,
      nodeEditMode,
      onionSkin: onionSkin && !isPlayingAnim,
      symmetry: brushSettings.symmetry,
      liveDraftCanvas: liveDraftCanvasRef.current,
    });

    // Draw live Bézier draft path if placing nodes
    if (bezierDraftRef.current.length > 0 && !previewClean) {
      ctx.save();
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const pts = bezierDraftRef.current;
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) {
        const a = pts[i - 1];
        const b = pts[i];
        ctx.bezierCurveTo(a.outX ?? a.x, a.outY ?? a.y, b.inX ?? b.x, b.inY ?? b.y, b.x, b.y);
      }
      ctx.stroke();
      for (const n of pts) {
        ctx.fillStyle = '#0284C7';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(n.x, n.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw live interactive drag previews (shapes, gradients, connectors, measure tape)
    const activePtr = ptrRef.current;
    if (activePtr.active && !previewClean) {
      if (activePtr.mode === 'shape') {
        const built = buildVectorShapeNodes(
          tool as any,
          activePtr.startPt.x,
          activePtr.startPt.y,
          activePtr.lastPt.x,
          activePtr.lastPt.y
        );
        ctx.save();
        ctx.globalAlpha = 0.72;
        renderVectorObject(
          ctx,
          {
            id: 'live_shape_preview',
            layerId: currentLayer?.id || 'ink',
            name: 'Preview',
            closed: built.closed,
            nodes: built.nodes,
            strokeColor: brushColor,
            strokeWidth: Math.max(2, brushSettings.size),
            strokeOpacity: brushSettings.opacity / 100,
            fillType: !built.closed ? 'none' : shapeGradient ? shapeGradient.type : 'solid',
            fillColor: built.closed ? secondaryColor : 'transparent',
            fillGradient: shapeGradient ? { from: shapeGradient.from, to: shapeGradient.to, angleDeg: shapeGradient.angleDeg } : undefined,
            opacity: 1,
            rotationDeg: 0,
          },
          false,
          false
        );
        ctx.restore();
      } else if (activePtr.mode === 'gradient') {
        ctx.save();
        ctx.strokeStyle = '#0E2640';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(activePtr.startPt.x, activePtr.startPt.y);
        ctx.lineTo(activePtr.lastPt.x, activePtr.lastPt.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = brushColor;
        ctx.beginPath();
        ctx.arc(activePtr.startPt.x, activePtr.startPt.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = secondaryColor;
        ctx.beginPath();
        ctx.arc(activePtr.lastPt.x, activePtr.lastPt.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (activePtr.mode === 'connector') {
        ctx.save();
        ctx.strokeStyle = tool === 'measure_tape' ? '#B45309' : '#0284C7';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(activePtr.startPt.x, activePtr.startPt.y);
        ctx.lineTo(activePtr.lastPt.x, activePtr.lastPt.y);
        ctx.stroke();
        if (tool === 'measure_tape') {
          const distPx = Math.hypot(activePtr.lastPt.x - activePtr.startPt.x, activePtr.lastPt.y - activePtr.startPt.y);
          const lbl = formatCanvasMeasurement(distPx, snap.artboard.dpi, snap.artboard.unit);
          const mx = (activePtr.startPt.x + activePtr.lastPt.x) * 0.5;
          const my = (activePtr.startPt.y + activePtr.lastPt.y) * 0.5 - 14;
          ctx.setLineDash([]);
          ctx.fillStyle = '#0F172A';
          ctx.font = '800 13px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(lbl, mx, my);
        }
        ctx.restore();
      }
    }

    // Draw House Plan active draft wall line + green corner snap rings
    if (snap.studioMode === 'house_plan_2d' && houseDraftWallRef.current) {
      const dw = houseDraftWallRef.current;
      const p1 = houseMetersToCanvasPt(dw.x1M, dw.z1M, snap.artboard.width, snap.artboard.height, snap.housePlan);
      const p2 = houseMetersToCanvasPt(dw.x2M, dw.z2M, snap.artboard.width, snap.artboard.height, snap.housePlan);
      const lenM = Math.hypot(dw.x2M - dw.x1M, dw.z2M - dw.z1M);
      ctx.save();
      ctx.strokeStyle = dw.snappedEnd ? '#15803D' : '#DC2626';
      ctx.lineWidth = 5;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
      if (dw.snappedStart) {
        ctx.strokeStyle = '#16A34A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, 9, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (dw.snappedEnd) {
        ctx.fillStyle = 'rgba(22, 163, 74, 0.25)';
        ctx.strokeStyle = '#16A34A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = dw.snappedEnd ? '#15803D' : '#B91C1C';
      ctx.font = '800 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `${lenM.toFixed(2)}m${dw.snappedEnd ? ' ✓' : ''}`,
        (p1.x + p2.x) * 0.5,
        (p1.y + p2.y) * 0.5 - 10
      );
      ctx.restore();
    }
  }, [
    snap,
    canvasRevision,
    previewClean,
    isPlayingAnim,
    selectedVectorId,
    selectedTextId,
    selectedImageId,
    selectedDiagramId,
    selectedStrokeId,
    selectedBubbleId,
    activeSelection,
    nodeEditMode,
    onionSkin,
    brushSettings.symmetry,
    brushSettings.size,
    brushSettings.opacity,
    brushColor,
    secondaryColor,
    shapeGradient,
    tool,
    currentLayer?.id,
  ]);

  // Coordinate Conversion Helper
  const clientToCanvasPt = useCallback(
    (clientX: number, clientY: number, pressure = 0.5): BrushStrokePoint => {
      const canvas = displayCanvasRef.current;
      if (!canvas) return { x: 0, y: 0, p: pressure };
      const rect = canvas.getBoundingClientRect();
      let x = ((clientX - rect.left) / Math.max(1, rect.width)) * snap.artboard.width;
      let y = ((clientY - rect.top) / Math.max(1, rect.height)) * snap.artboard.height;
      if (snap.artboard.snapToGrid) {
        const g = Math.max(8, snap.artboard.gridSizePx || 24);
        x = Math.round(x / g) * g;
        y = Math.round(y / g) * g;
      }
      return {
        x: Math.max(0, Math.min(snap.artboard.width, x)),
        y: Math.max(0, Math.min(snap.artboard.height, y)),
        p: pressure,
      };
    },
    [snap.artboard.gridSizePx, snap.artboard.height, snap.artboard.snapToGrid, snap.artboard.width]
  );

  const ensureActiveRasterCanvas = useCallback((): HTMLCanvasElement | null => {
    const lid = currentLayer?.id || 'layer_raster_paint';
    const w = snap.artboard.width;
    const h = snap.artboard.height;
    if (paintOnMask && currentLayer?.hasMask) {
      let mc = cachesRef.current.maskCanvases[lid];
      if (!mc) {
        mc = document.createElement('canvas');
        mc.width = w;
        mc.height = h;
        const mctx = mc.getContext('2d');
        if (mctx) {
          mctx.fillStyle = '#FFFFFF';
          mctx.fillRect(0, 0, w, h);
        }
        cachesRef.current.maskCanvases[lid] = mc;
      }
      return mc;
    }
    let cvs = cachesRef.current.rasterCanvases[lid];
    if (!cvs) {
      cvs = document.createElement('canvas');
      cvs.width = w;
      cvs.height = h;
      cachesRef.current.rasterCanvases[lid] = cvs;
    }
    return cvs;
  }, [currentLayer?.hasMask, currentLayer?.id, paintOnMask, snap.artboard.height, snap.artboard.width]);

  // Pointer Session State
  const ptrRef = useRef<{
    active: boolean;
    pointerId: number;
    mode:
      | 'paint'
      | 'smudge'
      | 'blur'
      | 'clone'
      | 'shape'
      | 'gradient'
      | 'lasso'
      | 'rect_sel'
      | 'drag_joint'
      | 'drag_vector'
      | 'drag_node'
      | 'drag_text'
      | 'drag_image'
      | 'drag_diagram'
      | 'drag_bubble'
      | 'drag_stroke'
      | 'bezier_handle'
      | 'connector'
      | 'pan'
      | 'house_wall';
    startPt: BrushStrokePoint;
    lastPt: BrushStrokePoint;
    stabilizedPt: BrushStrokePoint | null;
    lassoPts: { x: number; y: number }[];
    targetId: string | null;
    jointKey: AnatomyJointKey | null;
    nodeEditInfo: { nodeIdx: number; handle: 'anchor' | 'in' | 'out' } | null;
    panScroll?: { cx: number; cy: number; sl: number; st: number };
    seed: number;
  }>({
    active: false,
    pointerId: -1,
    mode: 'paint',
    startPt: { x: 0, y: 0 },
    lastPt: { x: 0, y: 0 },
    stabilizedPt: null,
    lassoPts: [],
    targetId: null,
    jointKey: null,
    nodeEditInfo: null,
    seed: 1,
  });

  // Pointer Down
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (scrollGuardLocked) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const rawPt = clientToCanvasPt(e.clientX, e.clientY, e.pressure || 0.5);
    setPointerCoords({ x: Math.round(rawPt.x), y: Math.round(rawPt.y) });

    // House Plan 2D Mode Tools
    if (snap.studioMode === 'house_plan_2d' && activeHouseTool) {
      const m = canvasPtToHouseMeters(rawPt.x, rawPt.y, snap.artboard.width, snap.artboard.height, snap.housePlan);
      if (activeHouseTool === 'house_wall') {
        const sStart = snapHouseMetersToEndpoints(m.rawXM, m.rawZM, snap.housePlan.walls);
        houseDraftWallRef.current = {
          x1M: sStart.xM,
          z1M: sStart.zM,
          x2M: sStart.xM,
          z2M: sStart.zM,
          snappedStart: sStart.snappedToNode,
        };
        ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'house_wall', startPt: rawPt, lastPt: rawPt };
        setCanvasRevision((r) => r + 1);
        return;
      }
      if (activeHouseTool === 'house_erase') {
        const hitOpening = [...snap.housePlan.openings].reverse().find(
          (o) => Math.hypot(o.xM - m.rawXM, o.zM - m.rawZM) <= 0.85
        );
        if (hitOpening) {
          updateSnapshot((s) => {
            const ns = {
              ...s,
              housePlan: { ...s.housePlan, openings: s.housePlan.openings.filter((o) => o.id !== hitOpening.id) },
            };
            pushHistory(ns);
            return ns;
          });
          onToast(tr('Mlango/Dirisha limefutwa.', 'Door/Window removed.'));
          return;
        }
        const hitFurn = [...snap.housePlan.furniture].reverse().find(
          (f) => Math.hypot(f.xM - m.rawXM, f.zM - m.rawZM) <= 0.95
        );
        if (hitFurn) {
          updateSnapshot((s) => {
            const ns = {
              ...s,
              housePlan: { ...s.housePlan, furniture: s.housePlan.furniture.filter((f) => f.id !== hitFurn.id) },
            };
            pushHistory(ns);
            return ns;
          });
          onToast(tr('Samani imefutwa.', 'Furniture removed.'));
          return;
        }
        const hitRoom = [...snap.housePlan.rooms].reverse().find(
          (rm) => Math.hypot(rm.xM - m.rawXM, rm.zM - m.rawZM) <= 1.15
        );
        if (hitRoom) {
          updateSnapshot((s) => {
            const ns = {
              ...s,
              housePlan: { ...s.housePlan, rooms: s.housePlan.rooms.filter((r) => r.id !== hitRoom.id) },
            };
            pushHistory(ns);
            return ns;
          });
          onToast(tr('Jina la chumba limefutwa.', 'Room label removed.'));
          return;
        }
        const hitWall = [...snap.housePlan.walls].reverse().find(
          (w) => distPointToSegmentM(m.rawXM, m.rawZM, w.x1M, w.z1M, w.x2M, w.z2M) <= 0.48
        );
        if (hitWall) {
          updateSnapshot((s) => {
            const ns = {
              ...s,
              housePlan: { ...s.housePlan, walls: s.housePlan.walls.filter((w) => w.id !== hitWall.id) },
            };
            pushHistory(ns);
            return ns;
          });
          onToast(tr('Ukuta umefutwa.', 'Wall removed.'));
          return;
        }
        onToast(tr('Gusa moja kwa moja kwenye ukuta, mlango, dirisha, au samani kufuta.', 'Tap directly on a wall, opening, room label, or furniture to erase.'));
        return;
      }
      if (activeHouseTool === 'house_door_main' || activeHouseTool === 'house_door_inner' || activeHouseTool === 'house_window') {
        const openingKind: OpeningKind =
          activeHouseTool === 'house_door_main'
            ? 'main_door'
            : activeHouseTool === 'house_door_inner'
              ? 'inner_door'
              : 'window';
        const opening = createHouseOpening(openingKind, m.xM, m.zM);
        updateSnapshot((s) => {
          const ns = { ...s, housePlan: { ...s.housePlan, openings: [...s.housePlan.openings, opening] } };
          pushHistory(ns);
          return ns;
        });
        return;
      }
      if (activeHouseTool === 'house_furniture') {
        updateSnapshot((s) => {
          const ns = {
            ...s,
            housePlan: {
              ...s.housePlan,
              furniture: [
                ...s.housePlan.furniture,
                { id: `furn_${Date.now()}`, kind: activeFurnitureKind, xM: m.xM, zM: m.zM, rotYDeg: 0 },
              ],
            },
          };
          pushHistory(ns);
          return ns;
        });
        return;
      }
      if (activeHouseTool === 'house_room_label') {
        updateSnapshot((s) => {
          const ns = {
            ...s,
            housePlan: {
              ...s.housePlan,
              rooms: [
                ...s.housePlan.rooms,
                { id: `rm_${Date.now()}`, name: pendingRoomLabel || 'Chumba', xM: m.xM, zM: m.zM },
              ],
            },
          };
          pushHistory(ns);
          return ns;
        });
        return;
      }
    }

    // Tap-to-Delete Single Item Mode ("Futa Kitu")
    if (tapDeleteMode) {
      // Check extra characters first, then main rig
      const extras = currentFrame.extraRigs || [];
      for (let i = extras.length - 1; i >= 0; i -= 1) {
        const er = extras[i];
        if (er.visible && (hitTestRigJoint(er, rawPt.x, rawPt.y, 28) || hitTestRigBody(er, rawPt.x, rawPt.y))) {
          const ns: StudioSceneSnapshot = {
            ...latestSnapshotRef.current,
            frames: latestSnapshotRef.current.frames.map((f, idx) =>
              idx === safeFrameIndex ? { ...f, extraRigs: (f.extraRigs || []).filter((_, j) => j !== i) } : f
            ),
          };
          updateSnapshot(() => ns);
          pushHistory(ns);
          setActiveRigIdx(-1);
          setCanvasRevision((r) => r + 1);
          onToast(tr('Mhusika wa katuni amefutwa.', 'Cartoon character deleted.'));
          return;
        }
      }
      if (
        currentFrame.rig?.visible &&
        (hitTestRigJoint(currentFrame.rig, rawPt.x, rawPt.y, 28) || hitTestRigBody(currentFrame.rig, rawPt.x, rawPt.y))
      ) {
        const remaining = currentFrame.extraRigs || [];
        const ns: StudioSceneSnapshot = {
          ...latestSnapshotRef.current,
          frames: latestSnapshotRef.current.frames.map((f, idx) =>
            idx === safeFrameIndex
              ? {
                  ...f,
                  rig: remaining.length > 0 ? remaining[0] : null,
                  extraRigs: remaining.slice(1),
                }
              : f
          ),
        };
        updateSnapshot(() => ns);
        pushHistory(ns);
        setActiveRigIdx(-1);
        setCanvasRevision((r) => r + 1);
        onToast(tr('Mhusika wa katuni amefutwa.', 'Cartoon character deleted.'));
        return;
      }

      for (let i = currentFrame.bubbles.length - 1; i >= 0; i -= 1) {
        const b = currentFrame.bubbles[i];
        const bx = (b.xPct / 100) * snap.artboard.width;
        const by = (b.yPct / 100) * snap.artboard.height;
        const bw = (b.widthPct / 100) * snap.artboard.width;
        if (Math.abs(rawPt.x - bx) <= bw * 0.58 && Math.abs(rawPt.y - by) <= 78) {
          updateSnapshot((s) => {
            const ns = {
              ...s,
              frames: s.frames.map((f, idx) =>
                idx === safeFrameIndex ? { ...f, bubbles: f.bubbles.filter((x) => x.id !== b.id) } : f
              ),
            };
            pushHistory(ns);
            return ns;
          });
          setSelectedBubbleId(null);
          onToast(tr('Mazungumzo yamefutwa.', 'Bubble deleted.'));
          return;
        }
      }

      const ctxHit = canvas.getContext('2d');
      if (ctxHit) {
        for (let i = snap.textObjects.length - 1; i >= 0; i -= 1) {
          if (hitTestStudioTextObject(ctxHit, snap.textObjects[i], rawPt.x, rawPt.y)) {
            const tid = snap.textObjects[i].id;
            const grp = snap.textObjects[i].groupId;
            const cur = latestSnapshotRef.current;
            const ns: StudioSceneSnapshot = {
              ...cur,
              textObjects: cur.textObjects.filter((t) => t.id !== tid && (!grp || t.groupId !== grp)),
              vectorObjects: grp ? cur.vectorObjects.filter((v) => v.groupId !== grp) : cur.vectorObjects,
            };
            updateSnapshot(() => ns);
            pushHistory(ns);
            setSelectedTextId(null);
            onToast(tr(grp ? 'Bango/kundi limefutwa.' : 'Maandishi yamefutwa.', grp ? 'Grouped label deleted.' : 'Text deleted.'));
            return;
          }
        }
      }

      for (let i = snap.diagramNodes.length - 1; i >= 0; i -= 1) {
        const dn = snap.diagramNodes[i];
        if (rawPt.x >= dn.x && rawPt.x <= dn.x + dn.width && rawPt.y >= dn.y && rawPt.y <= dn.y + dn.height) {
          updateSnapshot((s) => {
            const ns = {
              ...s,
              diagramNodes: s.diagramNodes.filter((d) => d.id !== dn.id),
              diagramConnectors: s.diagramConnectors.filter(
                (c) => c.fromNodeId !== dn.id && c.toNodeId !== dn.id
              ),
            };
            pushHistory(ns);
            return ns;
          });
          setSelectedDiagramId(null);
          onToast(tr('Kielelezo kimefutwa.', 'Diagram node deleted.'));
          return;
        }
      }

      for (let i = snap.diagramConnectors.length - 1; i >= 0; i -= 1) {
        const dc = snap.diagramConnectors[i];
        if (distPointToSegmentM(rawPt.x, rawPt.y, dc.x1, dc.y1, dc.x2, dc.y2) <= 18) {
          updateSnapshot((s) => {
            const ns = { ...s, diagramConnectors: s.diagramConnectors.filter((c) => c.id !== dc.id) };
            pushHistory(ns);
            return ns;
          });
          onToast(tr('Mstari wa kipimo/kiunganishi umefutwa.', 'Connector deleted.'));
          return;
        }
      }

      for (let i = snap.vectorObjects.length - 1; i >= 0; i -= 1) {
        if (hitTestVectorObject(snap.vectorObjects[i], rawPt.x, rawPt.y)) {
          const vid = snap.vectorObjects[i].id;
          const grp = snap.vectorObjects[i].groupId;
          const cur = latestSnapshotRef.current;
          const ns: StudioSceneSnapshot = {
            ...cur,
            vectorObjects: cur.vectorObjects.filter((v) => v.id !== vid && (!grp || v.groupId !== grp)),
            textObjects: grp ? cur.textObjects.filter((t) => t.groupId !== grp) : cur.textObjects,
          };
          updateSnapshot(() => ns);
          pushHistory(ns);
          setSelectedVectorId(null);
          onToast(tr(grp ? 'Bango/kundi limefutwa.' : 'Umbo limefutwa.', grp ? 'Grouped shape deleted.' : 'Vector shape deleted.'));
          return;
        }
      }

      for (let i = snap.imageObjects.length - 1; i >= 0; i -= 1) {
        const im = snap.imageObjects[i];
        if (rawPt.x >= im.x && rawPt.x <= im.x + im.width && rawPt.y >= im.y && rawPt.y <= im.y + im.height) {
          updateSnapshot((s) => {
            const ns = { ...s, imageObjects: s.imageObjects.filter((x) => x.id !== im.id) };
            pushHistory(ns);
            return ns;
          });
          setSelectedImageId(null);
          onToast(tr('Picha imefutwa.', 'Image deleted.'));
          return;
        }
      }

      for (let i = currentFrame.strokes.length - 1; i >= 0; i -= 1) {
        const st = currentFrame.strokes[i];
        if (hitTestVectorStroke(st, rawPt.x, rawPt.y, 18)) {
          updateSnapshot((s) => {
            const ns = {
              ...s,
              frames: s.frames.map((f, idx) =>
                idx === safeFrameIndex ? { ...f, strokes: f.strokes.filter((x) => x.id !== st.id) } : f
              ),
            };
            pushHistory(ns);
            return ns;
          });
          setSelectedStrokeId(null);
          onToast(tr('Mchoro umefutwa.', 'Stroke deleted.'));
          return;
        }
      }

      const activeCvs = ensureActiveRasterCanvas();
      if (activeCvs && eraseRasterConnectedRegion(activeCvs, rawPt.x, rawPt.y)) {
        const synced = syncRasterCanvasesToSnapshot(snap);
        updateSnapshot(() => synced);
        pushHistory(synced);
        setCanvasRevision((r) => r + 1);
        onToast(tr('Kitu ulichochora kimefutwa!', 'Drawn item deleted!'));
        return;
      }

      onToast(tr('Gusa moja kwa moja kwenye mchoro, maandishi, au umbo ili kufuta.', 'Tap directly on a drawn stroke, shape, or text to delete.'));
      return;
    }

    if (tool === 'pan') {
      const sc = scrollContainerRef.current;
      ptrRef.current = {
        ...ptrRef.current,
        active: true,
        pointerId: e.pointerId,
        mode: 'pan',
        startPt: rawPt,
        lastPt: rawPt,
        panScroll: sc ? { cx: e.clientX, cy: e.clientY, sl: sc.scrollLeft, st: sc.scrollTop } : undefined,
      };
      return;
    }

    if (tool === 'eyedropper') {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const px = ctx.getImageData(Math.floor(rawPt.x), Math.floor(rawPt.y), 1, 1).data;
        const hex = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
        setBrushColor(hex);
        onToast(tr(`Rangi imechukuliwa: ${hex}`, `Picked color: ${hex}`));
      }
      return;
    }

    if (tool === 'guide_h' || tool === 'guide_v') {
      updateSnapshot((s) => ({
        ...s,
        artboard: {
          ...s.artboard,
          guides: [
            ...s.artboard.guides,
            {
              id: `g_${Date.now()}`,
              axis: tool === 'guide_h' ? 'h' : 'v',
              posPx: tool === 'guide_h' ? rawPt.y : rawPt.x,
            },
          ],
        },
      }));
      return;
    }

    if (tool === 'text' || tool === 'curved_text') {
      const newTxt: StudioTextObject = {
        id: `txt_${Date.now()}`,
        layerId: 'layer_text_fx',
        text: tr('Gusa Sifa kubadilisha maandishi', 'Double-edit in Inspector'),
        x: rawPt.x,
        y: rawPt.y,
        width: 320,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 42,
        fontWeight: 800,
        italic: false,
        letterSpacing: 0,
        lineHeight: 1.2,
        align: 'center',
        color: brushColor,
        strokeColor: '#FFFFFF',
        strokeWidth: 0,
        shadowColor: 'rgba(15,23,42,0.28)',
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        rotationDeg: 0,
        opacity: 1,
        pathMode: tool === 'curved_text' ? 'arc_up' : 'straight',
        curveStrength: tool === 'curved_text' ? 45 : 0,
        extrudeDepth: 0,
        extrudeColor: '#0F172A',
      };
      updateSnapshot((s) => {
        const ns = { ...s, textObjects: [...s.textObjects, newTxt] };
        pushHistory(ns);
        return ns;
      });
      setSelectedTextId(newTxt.id);
      setInspectorTab('properties');
      setTool('select');
      return;
    }

    // Clone Stamp source pick on Alt-click
    if (tool === 'clone_stamp' && (e.altKey || !cloneOrigin)) {
      setCloneOrigin({ x: rawPt.x, y: rawPt.y });
      setCloneSourceOffset(null);
      onToast(tr('Chanzo cha Clone Stamp kimewekwa! Sasa chora kuhamisha nakala.', 'Clone source set! Paint where you want to clone.'));
      return;
    }

    if (tool === 'magic_wand') {
      const targetCvs = ensureActiveRasterCanvas() || canvas;
      const sel = computeMagicWandSelection(targetCvs, rawPt.x, rawPt.y, 40);
      setActiveSelection(sel);
      setInspectorTab('properties');
      onToast(tr('Eneo la rangi limechaguliwa! Bonyeza "Futa BG" katika tab ya Sifa.', 'Region selected! Click Erase/Remove BG in Edit tab.'));
      return;
    }

    if (tool === 'bucket') {
      if (currentLayer?.locked) {
        onToast(tr('Safu hii imefungwa (Locked).', 'Active layer is locked.'));
        return;
      }
      const cvs = ensureActiveRasterCanvas();
      const paintCtx = cvs?.getContext('2d', { willReadFrequently: true });
      const dispCtx = canvas.getContext('2d', { willReadFrequently: true });
      if (cvs && paintCtx && dispCtx) {
        const boundaryImg = dispCtx.getImageData(0, 0, canvas.width, canvas.height);
        scanlineFloodFillWithBoundary(
          paintCtx,
          boundaryImg.data,
          canvas.width,
          canvas.height,
          Math.floor(rawPt.x),
          Math.floor(rawPt.y),
          brushColor,
          42
        );
        const synced = syncRasterCanvasesToSnapshot(snap);
        updateSnapshot(() => synced);
        pushHistory(synced);
        setCanvasRevision((r) => r + 1);
      }
      return;
    }

    if (tool === 'bezier_pen') {
      const pts = bezierDraftRef.current;
      // Close loop if clicking near first node
      if (pts.length >= 3 && Math.hypot(rawPt.x - pts[0].x, rawPt.y - pts[0].y) < 18) {
        const vec: StudioVectorObject = {
          id: `bez_${Date.now()}`,
          layerId: currentLayer?.id || 'ink',
          name: 'Bézier Path',
          closed: true,
          nodes: [...pts],
          strokeColor: brushColor,
          strokeWidth: Math.max(2, brushSettings.size),
          strokeOpacity: brushSettings.opacity / 100,
          fillType: shapeGradient ? 'linear' : 'solid',
          fillColor: secondaryColor,
          fillGradient: shapeGradient ? { from: shapeGradient.from, to: shapeGradient.to, angleDeg: shapeGradient.angleDeg } : undefined,
          opacity: 1,
          rotationDeg: 0,
        };
        bezierDraftRef.current = [];
        updateSnapshot((s) => {
          const ns = { ...s, vectorObjects: [...s.vectorObjects, vec] };
          pushHistory(ns);
          return ns;
        });
        setSelectedVectorId(vec.id);
        setTool('node_edit');
        setNodeEditMode(true);
        return;
      }
      pts.push({ x: rawPt.x, y: rawPt.y });
      ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'bezier_handle', startPt: rawPt, lastPt: rawPt };
      setCanvasRevision((r) => r + 1);
      return;
    }

    // Node Edit Tool
    if (tool === 'node_edit') {
      for (let i = snap.vectorObjects.length - 1; i >= 0; i -= 1) {
        const vo = snap.vectorObjects[i];
        const hit = hitTestVectorNodeHandle(vo, rawPt.x, rawPt.y, 16);
        if (hit) {
          setSelectedVectorId(vo.id);
          setNodeEditMode(true);
          ptrRef.current = {
            ...ptrRef.current,
            active: true,
            pointerId: e.pointerId,
            mode: 'drag_node',
            startPt: rawPt,
            lastPt: rawPt,
            targetId: vo.id,
            nodeEditInfo: hit,
          };
          return;
        }
      }
    }

    // Select & Transform Tool (checks Rigs/Joints -> Rig Bodies -> Bubbles -> Text -> Vector -> Diagram -> Image)
    if (tool === 'select') {
      const extras = currentFrame.extraRigs || [];
      for (let i = extras.length - 1; i >= 0; i -= 1) {
        const er = extras[i];
        if (!er.visible) continue;
        const jk = hitTestRigJoint(er, rawPt.x, rawPt.y, 28);
        if (jk) {
          draggingRigIdxRef.current = i;
          setActiveRigIdx(i);
          setRigSelected(true);
          setSelectedVectorId(null);
          setSelectedTextId(null);
          setSelectedImageId(null);
          setSelectedDiagramId(null);
          setSelectedBubbleId(null);
          setSelectedStrokeId(null);
          setInspectorTab('cartoon');
          ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'drag_joint', startPt: rawPt, lastPt: rawPt, jointKey: jk };
          return;
        }
      }
      if (currentFrame.rig?.visible) {
        const jk = hitTestRigJoint(currentFrame.rig, rawPt.x, rawPt.y, 28);
        if (jk) {
          draggingRigIdxRef.current = -1;
          setActiveRigIdx(-1);
          setRigSelected(true);
          setSelectedVectorId(null);
          setSelectedTextId(null);
          setSelectedImageId(null);
          setSelectedDiagramId(null);
          setSelectedBubbleId(null);
          setSelectedStrokeId(null);
          setInspectorTab('cartoon');
          ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'drag_joint', startPt: rawPt, lastPt: rawPt, jointKey: jk };
          return;
        }
      }
      // Click anywhere on character body/head to drag whole character freely
      for (let i = extras.length - 1; i >= 0; i -= 1) {
        const er = extras[i];
        if (er.visible && hitTestRigBody(er, rawPt.x, rawPt.y)) {
          draggingRigIdxRef.current = i;
          setActiveRigIdx(i);
          setRigSelected(true);
          setSelectedVectorId(null);
          setSelectedTextId(null);
          setSelectedImageId(null);
          setSelectedDiagramId(null);
          setSelectedBubbleId(null);
          setSelectedStrokeId(null);
          setInspectorTab('cartoon');
          ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'drag_joint', startPt: rawPt, lastPt: rawPt, jointKey: 'pelvis' };
          return;
        }
      }
      if (currentFrame.rig?.visible && hitTestRigBody(currentFrame.rig, rawPt.x, rawPt.y)) {
        draggingRigIdxRef.current = -1;
        setActiveRigIdx(-1);
        setRigSelected(true);
        setSelectedVectorId(null);
        setSelectedTextId(null);
        setSelectedImageId(null);
        setSelectedDiagramId(null);
        setSelectedBubbleId(null);
        setSelectedStrokeId(null);
        setInspectorTab('cartoon');
        ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'drag_joint', startPt: rawPt, lastPt: rawPt, jointKey: 'pelvis' };
        return;
      }

      const ctx = canvas.getContext('2d');
      for (let i = currentFrame.bubbles.length - 1; i >= 0; i -= 1) {
        const b = currentFrame.bubbles[i];
        const bx = (b.xPct / 100) * snap.artboard.width;
        const by = (b.yPct / 100) * snap.artboard.height;
        const bw = (b.widthPct / 100) * snap.artboard.width;
        if (Math.abs(rawPt.x - bx) <= bw * 0.55 && Math.abs(rawPt.y - by) <= 75) {
          setRigSelected(false);
          setSelectedBubbleId(b.id);
          ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'drag_bubble', startPt: rawPt, lastPt: rawPt, targetId: b.id };
          return;
        }
      }

      if (ctx) {
        for (let i = snap.textObjects.length - 1; i >= 0; i -= 1) {
          if (hitTestStudioTextObject(ctx, snap.textObjects[i], rawPt.x, rawPt.y)) {
            const tid = snap.textObjects[i].id;
            setRigSelected(false);
            setSelectedTextId(tid);
            setSelectedVectorId(null);
            setSelectedImageId(null);
            setSelectedDiagramId(null);
            setInspectorTab('properties');
            ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'drag_text', startPt: rawPt, lastPt: rawPt, targetId: tid };
            return;
          }
        }
      }

      for (let i = snap.diagramNodes.length - 1; i >= 0; i -= 1) {
        const dn = snap.diagramNodes[i];
        if (rawPt.x >= dn.x && rawPt.x <= dn.x + dn.width && rawPt.y >= dn.y && rawPt.y <= dn.y + dn.height) {
          setRigSelected(false);
          setSelectedDiagramId(dn.id);
          setSelectedVectorId(null);
          setSelectedTextId(null);
          setSelectedImageId(null);
          setInspectorTab('diagrams');
          ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'drag_diagram', startPt: rawPt, lastPt: rawPt, targetId: dn.id };
          return;
        }
      }

      for (let i = snap.vectorObjects.length - 1; i >= 0; i -= 1) {
        if (hitTestVectorObject(snap.vectorObjects[i], rawPt.x, rawPt.y)) {
          const vid = snap.vectorObjects[i].id;
          setRigSelected(false);
          setSelectedVectorId(vid);
          setSelectedTextId(null);
          setSelectedImageId(null);
          setSelectedDiagramId(null);
          setInspectorTab('properties');
          ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'drag_vector', startPt: rawPt, lastPt: rawPt, targetId: vid };
          return;
        }
      }

      for (let i = snap.imageObjects.length - 1; i >= 0; i -= 1) {
        const im = snap.imageObjects[i];
        if (rawPt.x >= im.x && rawPt.x <= im.x + im.width && rawPt.y >= im.y && rawPt.y <= im.y + im.height) {
          setRigSelected(false);
          setSelectedImageId(im.id);
          setSelectedVectorId(null);
          setSelectedTextId(null);
          setSelectedDiagramId(null);
          setSelectedStrokeId(null);
          setInspectorTab('properties');
          ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'drag_image', startPt: rawPt, lastPt: rawPt, targetId: im.id };
          return;
        }
      }

      for (let i = currentFrame.strokes.length - 1; i >= 0; i -= 1) {
        const st = currentFrame.strokes[i];
        if (hitTestVectorStroke(st, rawPt.x, rawPt.y, 14)) {
          setRigSelected(false);
          setSelectedStrokeId(st.id);
          setSelectedVectorId(null);
          setSelectedTextId(null);
          setSelectedImageId(null);
          setSelectedDiagramId(null);
          setSelectedBubbleId(null);
          ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'drag_stroke', startPt: rawPt, lastPt: rawPt, targetId: st.id };
          return;
        }
      }

      setRigSelected(false);
      setSelectedVectorId(null);
      setSelectedTextId(null);
      setSelectedImageId(null);
      setSelectedDiagramId(null);
      setSelectedBubbleId(null);
      setSelectedStrokeId(null);
      return;
    }

    if (currentLayer?.locked) {
      onToast(tr('Safu hii imefungwa (Locked). Fungua kufuli au chagua safu nyingine.', 'Active layer is locked.'));
      return;
    }

    if (tool === 'gradient') {
      ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'gradient', startPt: rawPt, lastPt: rawPt };
      return;
    }

    if (tool === 'rect_select' || tool === 'crop' || tool === 'lasso_select') {
      ptrRef.current = {
        ...ptrRef.current,
        active: true,
        pointerId: e.pointerId,
        mode: tool === 'lasso_select' ? 'lasso' : 'rect_sel',
        startPt: rawPt,
        lastPt: rawPt,
        lassoPts: [{ x: rawPt.x, y: rawPt.y }],
      };
      return;
    }

    if (tool === 'connector' || tool === 'measure_tape') {
      ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'connector', startPt: rawPt, lastPt: rawPt };
      return;
    }

    if (
      tool === 'line' || tool === 'curve' || tool === 'arrow_line' || tool === 'rect' ||
      tool === 'rounded_rect' || tool === 'circle' || tool === 'ellipse' || tool === 'triangle' ||
      tool === 'polygon' || tool === 'star' || tool === 'spiral'
    ) {
      ptrRef.current = { ...ptrRef.current, active: true, pointerId: e.pointerId, mode: 'shape', startPt: rawPt, lastPt: rawPt };
      return;
    }

    if (tool === 'smudge' || tool === 'blur_brush' || tool === 'clone_stamp') {
      ensureActiveRasterCanvas();
      if (tool === 'clone_stamp' && cloneOrigin && !cloneSourceOffset) {
        setCloneSourceOffset({ dx: cloneOrigin.x - rawPt.x, dy: cloneOrigin.y - rawPt.y });
      }
      ptrRef.current = {
        ...ptrRef.current,
        active: true,
        pointerId: e.pointerId,
        mode: tool === 'smudge' ? 'smudge' : tool === 'blur_brush' ? 'blur' : 'clone',
        startPt: rawPt,
        lastPt: rawPt,
      };
      return;
    }

    // Default: All 19 Raster Painting / Drawing Brushes!
    const cvs = ensureActiveRasterCanvas();
    if (cvs && PAINTING_BRUSH_IDS.has(tool)) {
      const ctx = cvs.getContext('2d', { willReadFrequently: true });
      if (ctx && autoFixTracing && tool !== 'eraser' && tool !== 'spray') {
        beforeStrokeImgRef.current = ctx.getImageData(0, 0, cvs.width, cvs.height);
        paintRawPtsRef.current = [rawPt];
      } else {
        beforeStrokeImgRef.current = null;
        paintRawPtsRef.current = [];
      }
      const symFns = expandSymmetryTransforms(brushSettings.symmetry, snap.artboard.width, snap.artboard.height);
      const seed = Date.now() % 9973;
      if (ctx) {
        for (const fn of symFns) {
          const sp = fn(rawPt);
          stampRasterBrushSegment(ctx, sp, sp, tool as PaintingBrushId, brushColor, brushSettings, seed);
        }
      }
      ptrRef.current = {
        ...ptrRef.current,
        active: true,
        pointerId: e.pointerId,
        mode: 'paint',
        startPt: rawPt,
        lastPt: rawPt,
        stabilizedPt: rawPt,
        seed,
      };
      setCanvasRevision((r) => r + 1);
    }
  };

  // Pointer Move
  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rawPt = clientToCanvasPt(e.clientX, e.clientY, e.pressure || 0.5);
    setPointerCoords({ x: Math.round(rawPt.x), y: Math.round(rawPt.y) });

    const p = ptrRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;

    if (p.mode === 'pan' && p.panScroll && scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft = p.panScroll.sl - (e.clientX - p.panScroll.cx);
      scrollContainerRef.current.scrollTop = p.panScroll.st - (e.clientY - p.panScroll.cy);
      return;
    }

    if (p.mode === 'house_wall' && houseDraftWallRef.current) {
      const m = canvasPtToHouseMeters(rawPt.x, rawPt.y, snap.artboard.width, snap.artboard.height, snap.housePlan);
      const sEnd = snapHouseMetersToEndpoints(m.rawXM, m.rawZM, snap.housePlan.walls);
      houseDraftWallRef.current.x2M = sEnd.xM;
      houseDraftWallRef.current.z2M = sEnd.zM;
      houseDraftWallRef.current.snappedEnd = sEnd.snappedToNode;
      setCanvasRevision((r) => r + 1);
      return;
    }

    if (p.mode === 'bezier_handle' && bezierDraftRef.current.length > 0) {
      const last = bezierDraftRef.current[bezierDraftRef.current.length - 1];
      const dx = rawPt.x - last.x;
      const dy = rawPt.y - last.y;
      last.outX = last.x + dx;
      last.outY = last.y + dy;
      last.inX = last.x - dx;
      last.inY = last.y - dy;
      last.smooth = true;
      setCanvasRevision((r) => r + 1);
      return;
    }

    if (p.mode === 'drag_node' && p.targetId && p.nodeEditInfo) {
      const { nodeIdx, handle } = p.nodeEditInfo;
      updateSnapshot((s) => ({
        ...s,
        vectorObjects: s.vectorObjects.map((vo) => {
          if (vo.id !== p.targetId) return vo;
          const nodes = vo.nodes.map((n, idx) => {
            if (idx !== nodeIdx) return n;
            if (handle === 'anchor') {
              const dx = rawPt.x - n.x;
              const dy = rawPt.y - n.y;
              return {
                ...n,
                x: rawPt.x,
                y: rawPt.y,
                inX: n.inX !== undefined ? n.inX + dx : undefined,
                inY: n.inY !== undefined ? n.inY + dy : undefined,
                outX: n.outX !== undefined ? n.outX + dx : undefined,
                outY: n.outY !== undefined ? n.outY + dy : undefined,
              };
            }
            if (handle === 'in') return { ...n, inX: rawPt.x, inY: rawPt.y };
            return { ...n, outX: rawPt.x, outY: rawPt.y };
          });
          return { ...vo, nodes };
        }),
      }));
      return;
    }

    if (p.mode === 'drag_joint' && p.jointKey) {
      const dIdx = draggingRigIdxRef.current;
      const targetRig = dIdx === -1 ? currentFrame.rig : currentFrame.extraRigs?.[dIdx] || null;
      if (targetRig) {
        const nextRig = solveJointDragWithConstraints(targetRig, p.jointKey, rawPt.x, rawPt.y);
        updateSnapshot((s) => ({
          ...s,
          frames: s.frames.map((f, idx) => {
            if (idx !== safeFrameIndex) return f;
            if (dIdx === -1) return { ...f, rig: nextRig };
            return {
              ...f,
              extraRigs: (f.extraRigs || []).map((er, eIdx) => (eIdx === dIdx ? nextRig : er)),
            };
          }),
        }));
      }
      return;
    }

    const dx = rawPt.x - p.lastPt.x;
    const dy = rawPt.y - p.lastPt.y;

    if (p.mode === 'drag_vector' && p.targetId) {
      updateSnapshot((s) => {
        const grp = s.vectorObjects.find((v) => v.id === p.targetId)?.groupId;
        return {
          ...s,
          vectorObjects: s.vectorObjects.map((vo) =>
            vo.id === p.targetId || (grp && vo.groupId === grp)
              ? {
                  ...vo,
                  nodes: vo.nodes.map((n) => ({
                    ...n,
                    x: n.x + dx,
                    y: n.y + dy,
                    inX: n.inX !== undefined ? n.inX + dx : undefined,
                    inY: n.inY !== undefined ? n.inY + dy : undefined,
                    outX: n.outX !== undefined ? n.outX + dx : undefined,
                    outY: n.outY !== undefined ? n.outY + dy : undefined,
                  })),
                }
              : vo
          ),
          textObjects: grp
            ? s.textObjects.map((t) => (t.groupId === grp ? { ...t, x: t.x + dx, y: t.y + dy } : t))
            : s.textObjects,
        };
      });
      p.lastPt = rawPt;
      return;
    }

    if (p.mode === 'drag_text' && p.targetId) {
      updateSnapshot((s) => {
        const grp = s.textObjects.find((t) => t.id === p.targetId)?.groupId;
        return {
          ...s,
          textObjects: s.textObjects.map((t) =>
            t.id === p.targetId || (grp && t.groupId === grp) ? { ...t, x: t.x + dx, y: t.y + dy } : t
          ),
          vectorObjects: grp
            ? s.vectorObjects.map((vo) =>
                vo.groupId === grp
                  ? {
                      ...vo,
                      nodes: vo.nodes.map((n) => ({
                        ...n,
                        x: n.x + dx,
                        y: n.y + dy,
                        inX: n.inX !== undefined ? n.inX + dx : undefined,
                        inY: n.inY !== undefined ? n.inY + dy : undefined,
                        outX: n.outX !== undefined ? n.outX + dx : undefined,
                        outY: n.outY !== undefined ? n.outY + dy : undefined,
                      })),
                    }
                  : vo
              )
            : s.vectorObjects,
        };
      });
      p.lastPt = rawPt;
      return;
    }

    if (p.mode === 'drag_image' && p.targetId) {
      updateSnapshot((s) => ({
        ...s,
        imageObjects: s.imageObjects.map((im) => (im.id === p.targetId ? { ...im, x: im.x + dx, y: im.y + dy } : im)),
      }));
      p.lastPt = rawPt;
      return;
    }

    if (p.mode === 'drag_diagram' && p.targetId) {
      updateSnapshot((s) => ({
        ...s,
        diagramNodes: s.diagramNodes.map((dn) => (dn.id === p.targetId ? { ...dn, x: dn.x + dx, y: dn.y + dy } : dn)),
      }));
      p.lastPt = rawPt;
      return;
    }

    if (p.mode === 'drag_bubble' && p.targetId) {
      updateSnapshot((s) => ({
        ...s,
        frames: s.frames.map((f, idx) =>
          idx !== safeFrameIndex
            ? f
            : {
                ...f,
                bubbles: f.bubbles.map((b) =>
                  b.id === p.targetId
                    ? {
                        ...b,
                        xPct: Math.max(5, Math.min(95, (rawPt.x / snap.artboard.width) * 100)),
                        yPct: Math.max(5, Math.min(95, (rawPt.y / snap.artboard.height) * 100)),
                      }
                    : b
                ),
              }
        ),
      }));
      p.lastPt = rawPt;
      return;
    }

    if (p.mode === 'drag_stroke' && p.targetId) {
      updateSnapshot((s) => ({
        ...s,
        frames: s.frames.map((f, idx) =>
          idx !== safeFrameIndex
            ? f
            : {
                ...f,
                strokes: f.strokes.map((st) =>
                  st.id === p.targetId ? transformStrokeTranslate(st, dx, dy) : st
                ),
              }
        ),
      }));
      p.lastPt = rawPt;
      return;
    }

    if (p.mode === 'lasso') {
      p.lassoPts.push({ x: rawPt.x, y: rawPt.y });
      const xs = p.lassoPts.map((pt) => pt.x);
      const ys = p.lassoPts.map((pt) => pt.y);
      setActiveSelection({
        kind: 'lasso',
        polygon: [...p.lassoPts],
        bounds: {
          x: Math.min(...xs),
          y: Math.min(...ys),
          w: Math.max(4, Math.max(...xs) - Math.min(...xs)),
          h: Math.max(4, Math.max(...ys) - Math.min(...ys)),
        },
      });
      return;
    }

    if (p.mode === 'rect_sel') {
      setActiveSelection({
        kind: 'rect',
        bounds: {
          x: Math.min(p.startPt.x, rawPt.x),
          y: Math.min(p.startPt.y, rawPt.y),
          w: Math.max(4, Math.abs(rawPt.x - p.startPt.x)),
          h: Math.max(4, Math.abs(rawPt.y - p.startPt.y)),
        },
      });
      return;
    }

    if (p.mode === 'smudge') {
      const cvs = ensureActiveRasterCanvas();
      const ctx = cvs?.getContext('2d');
      if (ctx) applySmudgeSegment(ctx, p.lastPt, rawPt, brushSettings.size * 0.65, 0.72);
      p.lastPt = rawPt;
      setCanvasRevision((r) => r + 1);
      return;
    }

    if (p.mode === 'blur') {
      const cvs = ensureActiveRasterCanvas();
      const ctx = cvs?.getContext('2d');
      if (ctx) applyBlurBrushSegment(ctx, p.lastPt, rawPt, brushSettings.size * 0.65);
      p.lastPt = rawPt;
      setCanvasRevision((r) => r + 1);
      return;
    }

    if (p.mode === 'clone') {
      const cvs = ensureActiveRasterCanvas();
      const ctx = cvs?.getContext('2d');
      if (ctx && cvs) {
        const off = cloneSourceOffset || { dx: -80, dy: 0 };
        applyCloneStampSegment(ctx, cvs, p.lastPt, rawPt, off.dx, off.dy, brushSettings.size * 0.65, brushSettings.opacity / 100);
      }
      p.lastPt = rawPt;
      setCanvasRevision((r) => r + 1);
      return;
    }

    if (p.mode === 'paint') {
      const cvs = ensureActiveRasterCanvas();
      const ctx = cvs?.getContext('2d');
      if (ctx) {
        if (paintRawPtsRef.current.length > 0) {
          paintRawPtsRef.current.push(rawPt);
        }
        const nextStab = applyStabilizerPoint(p.stabilizedPt, rawPt, brushSettings.smoothLevel);
        const symFns = expandSymmetryTransforms(brushSettings.symmetry, snap.artboard.width, snap.artboard.height);
        for (const fn of symFns) {
          stampRasterBrushSegment(
            ctx,
            fn(p.stabilizedPt || p.lastPt),
            fn(nextStab),
            tool as PaintingBrushId,
            brushColor,
            brushSettings,
            p.seed
          );
        }
        p.stabilizedPt = nextStab;
        p.lastPt = rawPt;
        setCanvasRevision((r) => r + 1);
      }
      return;
    }

    p.lastPt = rawPt;
    if (p.mode === 'shape' || p.mode === 'gradient' || p.mode === 'connector') {
      setCanvasRevision((r) => r + 1);
    }
  };

  // Pointer Up / Commit
  const finalizeCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = ptrRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;
    p.active = false;
    const endPt = clientToCanvasPt(e.clientX, e.clientY, e.pressure || 0.5);

    if (p.mode === 'house_wall' && houseDraftWallRef.current) {
      const dw = houseDraftWallRef.current;
      houseDraftWallRef.current = null;
      if (Math.hypot(dw.x2M - dw.x1M, dw.z2M - dw.z1M) >= 0.35) {
        updateSnapshot((s) => {
          const ns = {
            ...s,
            housePlan: {
              ...s.housePlan,
              walls: [
                ...s.housePlan.walls,
                { id: `wl_${Date.now()}`, x1M: dw.x1M, z1M: dw.z1M, x2M: dw.x2M, z2M: dw.z2M, thicknessM: 0.2, heightM: 3.0 },
              ],
            },
          };
          pushHistory(ns);
          return ns;
        });
      }
      return;
    }

    if (p.mode === 'gradient') {
      const cvs = ensureActiveRasterCanvas();
      const ctx = cvs?.getContext('2d');
      if (ctx) {
        applyInteractiveGradient(ctx, p.startPt.x, p.startPt.y, endPt.x, endPt.y, brushColor, secondaryColor, shapeGradient?.type || 'linear', brushSettings.opacity / 100);
        const synced = syncRasterCanvasesToSnapshot(snap);
        updateSnapshot(() => synced);
        pushHistory(synced);
        setCanvasRevision((r) => r + 1);
      }
      return;
    }

    if (p.mode === 'shape') {
      const x1 = p.startPt.x;
      const y1 = p.startPt.y;
      const x2 = Math.abs(endPt.x - x1) < 12 ? x1 + 140 : endPt.x;
      const y2 = Math.abs(endPt.y - y1) < 12 ? y1 + 110 : endPt.y;
      const built = buildVectorShapeNodes(tool as any, x1, y1, x2, y2);
      const vec: StudioVectorObject = {
        id: `vec_${tool}_${Date.now()}`,
        layerId: currentLayer?.id || 'ink',
        name: `${tool.toUpperCase()} Shape`,
        closed: built.closed,
        nodes: built.nodes,
        strokeColor: brushColor,
        strokeWidth: Math.max(2, brushSettings.size),
        strokeOpacity: brushSettings.opacity / 100,
        fillType: !built.closed ? 'none' : shapeGradient ? shapeGradient.type : 'solid',
        fillColor: built.closed ? secondaryColor : 'transparent',
        fillGradient: shapeGradient ? { from: shapeGradient.from, to: shapeGradient.to, angleDeg: shapeGradient.angleDeg } : undefined,
        opacity: 1,
        rotationDeg: 0,
      };
      updateSnapshot((s) => {
        const ns = { ...s, vectorObjects: [...s.vectorObjects, vec] };
        pushHistory(ns);
        return ns;
      });
      setSelectedVectorId(vec.id);
      return;
    }

    if (p.mode === 'connector') {
      const isDim = tool === 'measure_tape';
      const findNodeAt = (pt: BrushStrokePoint) =>
        snap.diagramNodes.find((n) => pt.x >= n.x - 16 && pt.x <= n.x + n.width + 16 && pt.y >= n.y - 16 && pt.y <= n.y + n.height + 16);
      const n1 = isDim ? undefined : findNodeAt(p.startPt);
      const n2 = isDim ? undefined : findNodeAt(endPt);
      updateSnapshot((s) => {
        const ns: StudioSceneSnapshot = {
          ...s,
          diagramConnectors: [
            ...s.diagramConnectors,
            {
              id: `conn_${Date.now()}`,
              layerId: currentLayer?.id || 'ink',
              fromNodeId: n1?.id,
              toNodeId: n2?.id,
              x1: p.startPt.x,
              y1: p.startPt.y,
              x2: endPt.x,
              y2: endPt.y,
              routing: isDim ? ('straight' as const) : ('elbow' as const),
              endCap: isDim ? ('none' as const) : ('arrow' as const),
              strokeColor: isDim ? '#B45309' : brushColor,
              strokeWidth: 3,
              isDimensionLine: isDim,
            },
          ],
        };
        pushHistory(ns);
        return ns;
      });
      return;
    }

    if (p.mode === 'rect_sel' && tool === 'crop' && activeSelection) {
      // Crop Image or Artboard cleanly
      if (selectedImageId) {
        const im = snap.imageObjects.find((i) => i.id === selectedImageId);
        if (im) {
          updateSnapshot((s) => {
            const ns = {
              ...s,
              imageObjects: s.imageObjects.map((x) =>
                x.id === im.id
                  ? {
                      ...x,
                      x: activeSelection.bounds.x,
                      y: activeSelection.bounds.y,
                      width: Math.max(24, activeSelection.bounds.w),
                      height: Math.max(24, activeSelection.bounds.h),
                    }
                  : x
              ),
            };
            pushHistory(ns);
            return ns;
          });
          setActiveSelection(null);
          onToast(tr('Picha imekatwa (Cropped)!', 'Image cropped!'));
          return;
        }
      }
      setInspectorTab('properties');
      return;
    }

    if (p.mode === 'paint' || p.mode === 'smudge' || p.mode === 'blur' || p.mode === 'clone') {
      if (
        p.mode === 'paint' &&
        autoFixTracing &&
        beforeStrokeImgRef.current &&
        paintRawPtsRef.current.length >= 4 &&
        tool !== 'eraser' &&
        tool !== 'spray'
      ) {
        const cvs = ensureActiveRasterCanvas();
        const ctx = cvs?.getContext('2d');
        if (cvs && ctx) {
          ctx.putImageData(beforeStrokeImgRef.current, 0, 0);
          const rawPts = paintRawPtsRef.current;
          const fixedPts: BrushStrokePoint[] = brushSettings.autoSnapShapes
            ? refineHandDrawnStroke(rawPts, {
                smoothLevel: Math.max(7, brushSettings.smoothLevel),
                snapShapes: true,
              }).points.map((pt, i, arr) => ({
                x: pt.x,
                y: pt.y,
                p: rawPts[Math.min(rawPts.length - 1, Math.round((i / Math.max(1, arr.length - 1)) * (rawPts.length - 1)))]?.p ?? 0.5,
              }))
            : smoothFreehandStroke(rawPts, Math.max(7, brushSettings.smoothLevel)).map((pt, i, arr) => ({
                x: pt.x,
                y: pt.y,
                p: rawPts[Math.min(rawPts.length - 1, Math.round((i / Math.max(1, arr.length - 1)) * (rawPts.length - 1)))]?.p ?? 0.5,
              }));
          const symFns = expandSymmetryTransforms(brushSettings.symmetry, snap.artboard.width, snap.artboard.height);
          for (const fn of symFns) {
            for (let i = 1; i < fixedPts.length; i += 1) {
              stampRasterBrushSegment(
                ctx,
                fn(fixedPts[i - 1]),
                fn(fixedPts[i]),
                tool as PaintingBrushId,
                brushColor,
                brushSettings,
                p.seed
              );
            }
          }
        }
        beforeStrokeImgRef.current = null;
        paintRawPtsRef.current = [];
        setCanvasRevision((r) => r + 1);
      } else {
        beforeStrokeImgRef.current = null;
        paintRawPtsRef.current = [];
      }
      const synced = syncRasterCanvasesToSnapshot(snap);
      updateSnapshot(() => synced);
      pushHistory(synced);
      return;
    }

    if (
      p.mode === 'drag_joint' || p.mode === 'drag_vector' || p.mode === 'drag_node' ||
      p.mode === 'drag_text' || p.mode === 'drag_image' || p.mode === 'drag_diagram' ||
      p.mode === 'drag_bubble' || p.mode === 'drag_stroke'
    ) {
      pushHistory(snap);
    }
  };

  // Media Import Handler (PNG/JPEG/WebP, SVG Vector, PDF Page)
  const handleImportMediaFile = async (file: File) => {
    try {
      const nameLower = file.name.toLowerCase();
      if (nameLower.endsWith('.svg')) {
        const txt = await file.text();
        const vecs = parseSvgToVectorObjects(txt, currentLayer?.id || 'ink', snap.artboard.width, snap.artboard.height);
        if (vecs.length === 0) {
          onToast(tr('Hakuna vipengele vya SVG vilivyosomeka.', 'No valid SVG paths found.'));
          return;
        }
        updateSnapshot((s) => {
          const ns = { ...s, vectorObjects: [...s.vectorObjects, ...vecs] };
          pushHistory(ns);
          return ns;
        });
        setSelectedVectorId(vecs[vecs.length - 1].id);
        onToast(tr(`Faili la SVG limeingizwa (${vecs.length} maumbo editable)!`, `Imported ${vecs.length} editable SVG vectors!`));
        return;
      }

      let dataUrl = '';
      let iw = 640;
      let ih = 480;

      if (nameLower.endsWith('.pdf') || file.type === 'application/pdf') {
        const pdfRes = await importPdfFirstPageAsDataUrl(file);
        dataUrl = pdfRes.dataUrl;
        iw = pdfRes.width;
        ih = pdfRes.height;
      } else {
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed reading image'));
          reader.readAsDataURL(file);
        });
      }

      const loaded = await loadHtmlImage(dataUrl);
      if (loaded) {
        cachesRef.current.loadedImages[dataUrl] = loaded;
        const maxFitW = snap.artboard.width * 0.78;
        const maxFitH = snap.artboard.height * 0.78;
        const scale = Math.min(maxFitW / Math.max(1, loaded.naturalWidth), maxFitH / Math.max(1, loaded.naturalHeight), 1);
        iw = Math.round(loaded.naturalWidth * scale);
        ih = Math.round(loaded.naturalHeight * scale);
      }

      const imgObj: StudioImageObject = {
        id: `img_${Date.now()}`,
        layerId: 'layer_raster_paint',
        name: file.name.slice(0, 28),
        src: dataUrl,
        x: Math.round((snap.artboard.width - iw) * 0.5),
        y: Math.round((snap.artboard.height - ih) * 0.5),
        width: iw,
        height: ih,
        rotationDeg: 0,
        opacity: 1,
        adjustments: { ...DEFAULT_ADJUSTMENT_PARAMS },
        filterPreset: 'none',
      };
      updateSnapshot((s) => {
        const ns = { ...s, imageObjects: [...s.imageObjects, imgObj] };
        pushHistory(ns);
        return ns;
      });
      setSelectedImageId(imgObj.id);
      setInspectorTab('properties');
      setTool('select');
      onToast(tr('Faili imeletwa kwenye studio!', 'Media imported onto canvas!'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Imeshindwa kuleta faili.', 'Failed importing file.'));
    }
  };

  // Multi-format Export Execution
  const triggerDownloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleExportFormat = async (
    fmt: 'png' | 'png_transparent' | 'jpeg' | 'webp' | 'svg' | 'pdf' | 'gif' | 'video' | 'project_json'
  ) => {
    setExporting(true);
    try {
      const slug = (snap.postTitle || activeProject.title || 'malosha-studio').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'artwork';
      if (fmt === 'project_json') {
        const syncedProj: StudioProjectRecord = { ...activeProject, snapshot: syncRasterCanvasesToSnapshot(snap) };
        const blob = new Blob([serializeProjectToEditableJson(syncedProj)], { type: 'application/json' });
        triggerDownloadBlob(blob, `${slug}.malosha-studio.json`);
        onToast(tr('Faili la mradi (.malosha-studio.json) limepakuliwa!', 'Editable project saved!'));
        return;
      }
      if (fmt === 'svg') {
        const svgStr = exportSnapshotToFullSvg(snap);
        triggerDownloadBlob(new Blob([svgStr], { type: 'image/svg+xml' }), `${slug}.svg`);
        onToast(tr('Vector SVG imepakuliwa!', 'SVG downloaded!'));
        return;
      }
      if (fmt === 'pdf') {
        const pdfBlob = await exportSnapshotToPdfBlob(snap, cachesRef.current);
        triggerDownloadBlob(pdfBlob, `${slug}.pdf`);
        onToast(tr('PDF ya kitaalamu imepakuliwa!', 'PDF downloaded!'));
        return;
      }
      if (fmt === 'gif' || fmt === 'video') {
        if (snap.frames.length < 2) {
          onToast(tr('Ongeza angalau Frame 2 kwenye Timeline kutoa GIF/Video.', 'Add at least 2 animation frames first.'));
          return;
        }
        const res = await exportSnapshotAnimation(snap, cachesRef.current, fmt);
        triggerDownloadBlob(res.blob, `${slug}.${res.ext}`);
        onToast(tr(`${fmt.toUpperCase()} imepakuliwa!`, `${fmt.toUpperCase()} exported!`));
        return;
      }
      const rasterBlob = await exportSnapshotToRasterBlob(snap, cachesRef.current, {
        format: fmt,
        scale: exportScale,
        quality: exportQuality,
      });
      const ext = fmt === 'png_transparent' ? 'png' : fmt === 'jpeg' ? 'jpg' : fmt;
      triggerDownloadBlob(rasterBlob, `${slug}.${ext}`);
      onToast(tr(`Picha ya ${ext.toUpperCase()} imepakuliwa!`, `${ext.toUpperCase()} exported!`));
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Hitilafu wakati wa kupakua.', 'Export failed.'));
    } finally {
      setExporting(false);
    }
  };

  // Publish & Makala Bridges (100% Preserved!)
  const handlePublishToPlatform = async () => {
    if (publishing) return;
    setPublishing(true);
    try {
      const blob = await exportSnapshotToRasterBlob(snap, cachesRef.current, { format: 'png', scale: 1.5, quality: 0.92 });
      const file = new File([blob], `studio-${Date.now()}.png`, { type: 'image/png' });
      const coverUrl = await uploadImageToCloudinary(file);
      const chosenTitle = snap.postTitle.trim() || activeProject.title || tr('Sanaa Kutoka Malosha Studio', 'Created with Malosha Studio');
      const chosenBody = snap.postCaption.trim() || tr('Imetengenezwa na Studio ya Ubunifu Malosha.', 'Designed in Malosha Creative Studio.');
      const tags = parseTagsInput(snap.postTagsRaw);
      const createdId = await onPublishToPlatform({
        title: chosenTitle,
        body: chosenBody,
        category: snap.publishBoard,
        tags,
        coverImage: coverUrl,
      });
      if (typeof createdId === 'string' && createdId.trim()) setPublishedTopicId(createdId);
      onToast(tr(`Kazi yako imechapishwa kwenye ${snap.publishBoard}!`, `Published live to ${snap.publishBoard}!`));
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Imeshindwa kuchapisha.', 'Publish failed.'));
    } finally {
      setPublishing(false);
    }
  };

  const handleShareAnywhere = async () => {
    try {
      const blob = await exportSnapshotToRasterBlob(snap, cachesRef.current, { format: 'png', scale: 1, quality: 0.9 });
      const file = new File([blob], `malosha-art-${Date.now()}.png`, { type: 'image/png' });
      const bubbleQuote = currentFrame.bubbles
        .map((b) => b.text.trim())
        .filter(Boolean)
        .join(' / ');
      const shareUrl = publishedTopicId
        ? snap.publishBoard === 'Makala'
          ? `https://maloshaforums.web.app/m/${publishedTopicId}`
          : `https://maloshaforums.web.app/?mada=${publishedTopicId}`
        : 'https://maloshaforums.web.app';
      const editorialCaption = buildStudioSocialCaption({
        title: snap.postTitle.trim() || activeProject.title || tr('Sanaa Kutoka Malosha Studio', 'Created with Malosha Studio'),
        body: snap.postCaption.trim() || bubbleQuote,
        rawTags: snap.postTagsRaw,
        categoryOrBoard: snap.publishBoard || 'Sanaa',
        shareUrl,
        lang: lang === 'en' ? 'en' : 'sw',
        length: 'long',
      });
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(editorialCaption).catch(() => {});
      }
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: snap.postTitle || activeProject.title,
          text: editorialCaption,
          files: [file],
        });
      } else {
        triggerDownloadBlob(blob, 'malosha-studio-art.png');
        onToast(
          tr(
            'Picha imepakuliwa na ujumbe wenye link + hashtags umenakiliwa!',
            'Artwork downloaded and editorial caption + link + hashtags copied!'
          )
        );
      }
    } catch {
      onToast(tr('Imeshindwa kushiriki.', 'Share cancelled.'));
    }
  };

  const handleSendToMakala = async () => {
    if (sendingToMakala) return;
    setSendingToMakala(true);
    try {
      const blob = await exportSnapshotToRasterBlob(snap, cachesRef.current, { format: 'png', scale: 1.5, quality: 0.92 });
      const title = snap.postTitle.trim() || activeProject.title;
      const body = buildStudioMakalaBody({
        headline: title,
        subheadline: snap.postCaption,
        bubbles: currentFrame.bubbles.map((b) => b.text),
      });
      const makalaId = `cartoon_${Date.now()}`;
      await saveStudioMakalaSnapshot(
        {
          id: makalaId,
          ownerUid: userUid || undefined,
          source: 'cartoon',
          title,
          subheadline: snap.postCaption.slice(0, 140),
          bodyDraft: body,
          tags: parseTagsInput(snap.postTagsRaw),
          imageBlob: blob,
          updatedAt: Date.now(),
        },
        { saveHistory: true }
      );
      setPendingStudioMakalaImportId(makalaId, userUid);
      onToast(tr('Picha imetumwa kwenye Makala Composer!', 'Sent to Makala Article Composer!'));
      if (onNavigateBoard) onNavigateBoard('Makala');
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Imeshindwa kutuma Makala.', 'Failed sending to Makala.'));
    } finally {
      setSendingToMakala(false);
    }
  };

  const handleSyncCloudDraft = async () => {
    if (!userUid || syncingCloud) return;
    setSyncingCloud(true);
    try {
      const payload = buildCompactSparkCloudPayload(activeProject);
      await saveUserStudioDraftCloud(userUid, 'cartoon', payload, Date.now());
      onToast(tr('Nakala nyepesi ya mradi imehifadhiwa Cloud (Spark Safe).', 'Compact project backup synced to cloud!'));
    } catch {
      onToast(tr('Imeshindwa kuhifadhi Cloud sasa.', 'Cloud backup unavailable offline.'));
    } finally {
      setSyncingCloud(false);
    }
  };

  // Left Vertical Tool Groups
  const TOOL_BUTTONS: { id: ExtendedToolId; sw: string; en: string; icon: React.ReactNode }[] = [
    { id: 'select', sw: 'Chagua', en: 'Select', icon: <MousePointer className="h-4 w-4" /> },
    { id: 'node_edit', sw: 'Nodi', en: 'Node', icon: <Spline className="h-4 w-4" /> },
    { id: 'pan', sw: 'Sogeza', en: 'Pan', icon: <Hand className="h-4 w-4" /> },
    { id: 'brush', sw: 'Brashi', en: 'Brush', icon: <Brush className="h-4 w-4" /> },
    { id: 'ink', sw: 'Wino', en: 'Ink', icon: <PenTool className="h-4 w-4" /> },
    { id: 'watercolor', sw: 'Maji', en: 'Water', icon: <Droplets className="h-4 w-4" /> },
    { id: 'eraser', sw: 'Futa', en: 'Erase', icon: <Eraser className="h-4 w-4" /> },
    { id: 'smudge', sw: 'Sugua', en: 'Smudge', icon: <MoveDiagonal className="h-4 w-4" /> },
    { id: 'blur_brush', sw: 'Blur', en: 'Blur', icon: <Blend className="h-4 w-4" /> },
    { id: 'clone_stamp', sw: 'Clone', en: 'Clone', icon: <Stamp className="h-4 w-4" /> },
    { id: 'bucket', sw: 'Jaza', en: 'Fill', icon: <PaintBucket className="h-4 w-4" /> },
    { id: 'gradient', sw: 'Grad', en: 'Grad', icon: <Sparkles className="h-4 w-4" /> },
    { id: 'magic_wand', sw: 'Wand', en: 'Wand', icon: <Wand2 className="h-4 w-4" /> },
    { id: 'lasso_select', sw: 'Lasso', en: 'Lasso', icon: <Lasso className="h-4 w-4" /> },
    { id: 'crop', sw: 'Kata', en: 'Crop', icon: <Crop className="h-4 w-4" /> },
    { id: 'bezier_pen', sw: 'Bézier', en: 'Bézier', icon: <PenTool className="h-4 w-4 text-sky-500" /> },
    { id: 'rect', sw: 'Mraba', en: 'Rect', icon: <Square className="h-4 w-4" /> },
    { id: 'circle', sw: 'Duara', en: 'Circle', icon: <Circle className="h-4 w-4" /> },
    { id: 'triangle', sw: 'Pembe3', en: 'Tri', icon: <Triangle className="h-4 w-4" /> },
    { id: 'star', sw: 'Nyota', en: 'Star', icon: <Star className="h-4 w-4" /> },
    { id: 'arrow_line', sw: 'Mshale', en: 'Arrow', icon: <ArrowUpRight className="h-4 w-4" /> },
    { id: 'line', sw: 'Mstari', en: 'Line', icon: <Minus className="h-4 w-4" /> },
    { id: 'text', sw: 'Maandishi', en: 'Text', icon: <Type className="h-4 w-4" /> },
    { id: 'measure_tape', sw: 'Kipimo', en: 'Measure', icon: <Ruler className="h-4 w-4" /> },
    { id: 'eyedropper', sw: 'Chota', en: 'Pick', icon: <Pipette className="h-4 w-4" /> },
  ];

  return (
    <div className={studioTheme === 'dark' ? 'dark' : ''}>
      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-2.5 text-slate-900 shadow-xs transition-colors dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 sm:p-3">
        {/* TOP STUDIO COMMAND BAR */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setProjectsModalOpen((v) => !v);
                setInlineCatalogOpen(false);
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-colors ${
                projectsModalOpen
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#0E2640] text-white hover:bg-[#163A5F]'
              }`}
            >
              <FolderOpen className={`h-4 w-4 ${projectsModalOpen ? 'text-slate-950' : 'text-amber-300'}`} />
              <span className="max-w-[140px] truncate">{activeProject.title}</span>
            </button>

            <select
              aria-label={tr('Eneo la Kazi', 'Workspace Preset')}
              value={snap.workspacePreset}
              onChange={(e) => {
                const wp = e.target.value as StudioWorkspacePreset;
                setProjectsModalOpen(false);
                setInlineCatalogOpen(false);
                updateSnapshot((s) => ({
                  ...s,
                  workspacePreset: wp,
                  studioMode: wp === 'architecture_3d' ? 'house_plan_2d' : s.studioMode === 'house_plan_2d' ? '2d_cartoon' : s.studioMode,
                }));
              }}
              className="h-9 rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs font-extrabold dark:border-slate-700 dark:bg-slate-900"
            >
              {WORKSPACE_LABELS.map((w) => (
                <option key={w.id} value={w.id}>
                  {tr(w.labelSw, w.labelEn)}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  { id: '2d_cartoon', label: tr('2D Studio', '2D Studio'), icon: <PenTool className="h-3.5 w-3.5" /> },
                  { id: 'house_plan_2d', label: tr('Ramani', 'Floor Plan'), icon: <Home className="h-3.5 w-3.5" /> },
                  { id: '3d_cartoon', label: tr('3D & Video', '3D & Video'), icon: <Box className="h-3.5 w-3.5" /> },
                  { id: '3d_house', label: tr('Nyumba 3D', '3D House'), icon: <Home className="h-3.5 w-3.5 text-amber-500" /> },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setProjectsModalOpen(false);
                    setInlineCatalogOpen(false);
                    updateSnapshot((s) => ({ ...s, studioMode: m.id }));
                  }}
                  className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-[11px] font-extrabold whitespace-nowrap transition-colors ${
                    !projectsModalOpen && !inlineCatalogOpen && snap.studioMode === m.id
                      ? 'bg-[#0E2640] text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {m.icon}
                  <span>{m.label}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setInlineCatalogOpen((v) => !v);
                  setProjectsModalOpen(false);
                  if (snap.studioMode !== '2d_cartoon') {
                    updateSnapshot((s) => ({ ...s, studioMode: '2d_cartoon' }));
                  }
                }}
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-extrabold whitespace-nowrap transition-colors ${
                  inlineCatalogOpen
                    ? 'bg-[#0E2640] text-amber-300 dark:bg-amber-500 dark:text-slate-950'
                    : 'text-slate-800 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>{tr('Katuni 1,080+', '1,080+ Cartoons')}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={historyMeta.idx <= 0}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={historyMeta.idx >= historyMeta.len - 1}
              onClick={handleRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setCanvasZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
                aria-label="Zoom Out"
                className="flex h-9 w-8 items-center justify-center"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCanvasZoom(1)}
                className="px-1.5 text-xs font-extrabold tabular-nums"
              >
                {Math.round(canvasZoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setCanvasZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))))}
                aria-label="Zoom In"
                className="flex h-9 w-8 items-center justify-center"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => quickMediaInputRef.current?.click()}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900"
            >
              <Upload className="h-3.5 w-3.5 text-sky-600" />
              <span className="hidden md:inline">{tr('Leta Faili', 'Import')}</span>
            </button>
            <input
              ref={quickMediaInputRef}
              type="file"
              accept="image/*,.svg,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportMediaFile(f);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => setPreviewClean((v) => !v)}
              title={tr('Hakiki bila Mistari', 'Clean Preview')}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-xs font-bold ${
                previewClean
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900'
              }`}
            >
              {previewClean ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={toggleStudioTheme}
              title={studioTheme === 'dark' ? tr('Mwanga (Light)', 'Light Mode') : tr('Giza (Dark)', 'Dark Mode')}
              aria-label="Toggle Studio Theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900"
            >
              {studioTheme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setProjectsModalOpen(false);
                setInlineCatalogOpen(false);
                setInspectorTab('publish');
                setMobileInspectorOpen(true);
                window.requestAnimationFrame(() => {
                  inspectorContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                });
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-extrabold text-white hover:bg-emerald-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{tr('Pakua / Post', 'Export')}</span>
            </button>
          </div>
        </div>

        {/* INLINE VIEW SWITCHER INSIDE PAGE (ZERO POPUPS): 1) PROJECTS/TEMPLATES, 2) FULL 1,080 CATALOG, 3) 3D STAGE, 4) 2D CANVAS + ALWAYS-VISIBLE SECTOR GALLERY */}
        {projectsModalOpen ? (
          <StudioProjectDashboardModal
            open={true}
            inline={true}
            projects={projects}
            activeProjectId={activeProject.id}
            onClose={() => setProjectsModalOpen(false)}
            onOpenProject={async (id) => {
              const loaded = await loadStudioProject(id);
              if (loaded) {
                setActiveProject(loaded);
                setActiveProjectId(loaded.id, userUid);
                await hydrateRuntimeCachesFromSnapshot(loaded.snapshot);
                historyRef.current = [JSON.parse(JSON.stringify(loaded.snapshot))];
                historyIdxRef.current = 0;
                setHistoryMeta({ idx: 0, len: 1 });
              }
            }}
            onCreateBlankProject={async (opts) => {
              const now = Date.now();
              const newSnap = createBlankSnapshot({
                width: opts.width,
                height: opts.height,
                dpi: opts.dpi,
                aspect: opts.aspect,
                transparentBg: opts.transparentBg,
                signatureText: defaultSignature,
              });
              newSnap.artboard.unit = opts.unit;
              const rec: StudioProjectRecord = {
                id: `proj_${now}_${Math.random().toString(36).slice(2, 5)}`,
                title: opts.title,
                folder: opts.folder,
                tags: ['studio'],
                workspacePreset: newSnap.workspacePreset,
                width: opts.width,
                height: opts.height,
                createdAtMs: now,
                updatedAtMs: now,
                layerCount: newSnap.layers.length,
                frameCount: 1,
                snapshot: newSnap,
              };
              await saveStudioProject(rec);
              setActiveProject(rec);
              setActiveProjectId(rec.id, userUid);
              await hydrateRuntimeCachesFromSnapshot(rec.snapshot);
              setProjects(await listStudioProjects());
            }}
            onCreateFromTemplate={async (tplId) => {
              const now = Date.now();
              const newSnap = buildDesignTemplateSnapshot(tplId, defaultSignature);
              const rec: StudioProjectRecord = {
                id: `proj_tpl_${now}`,
                title: `Kiolezo: ${tplId}`,
                folder: 'Violezo',
                tags: ['template'],
                workspacePreset: newSnap.workspacePreset,
                width: newSnap.artboard.width,
                height: newSnap.artboard.height,
                createdAtMs: now,
                updatedAtMs: now,
                layerCount: newSnap.layers.length,
                frameCount: newSnap.frames.length,
                snapshot: newSnap,
              };
              await saveStudioProject(rec);
              setActiveProject(rec);
              setActiveProjectId(rec.id, userUid);
              await hydrateRuntimeCachesFromSnapshot(rec.snapshot);
              setProjects(await listStudioProjects());
              onToast(tr('Kiolezo kimefunguliwa tayari kuhaririwa!', 'Editable template loaded!'));
            }}
            onDuplicateProject={async (id) => {
              const dup = await duplicateStudioProject(id);
              if (dup) {
                setProjects(await listStudioProjects());
                onToast(tr('Nakala ya mradi imeundwa!', 'Project duplicated!'));
              }
            }}
            onDeleteProject={async (id) => {
              if (projects.length <= 1) return;
              await deleteStudioProject(id);
              const remaining = await listStudioProjects();
              setProjects(remaining);
              if (id === activeProject.id && remaining.length > 0) {
                const first = await loadStudioProject(remaining[0].id);
                if (first) {
                  setActiveProject(first);
                  await hydrateRuntimeCachesFromSnapshot(first.snapshot);
                }
              }
            }}
            onRenameProject={async (id, title, folder) => {
              const loaded = await loadStudioProject(id);
              if (loaded) {
                const updated = { ...loaded, title, folder, updatedAtMs: Date.now() };
                await saveStudioProject(updated);
                if (id === activeProject.id) setActiveProject(updated);
                setProjects(await listStudioProjects());
              }
            }}
            onImportEditableJson={async (file) => {
              const txt = await file.text();
              const imp = parseEditableProjectJson(txt);
              if (!imp) {
                onToast(tr('Faili la JSON halikulingana na muundo wa Studio.', 'Invalid studio project file.'));
                return;
              }
              await saveStudioProject(imp);
              setActiveProject(imp);
              setActiveProjectId(imp.id, userUid);
              await hydrateRuntimeCachesFromSnapshot(imp.snapshot);
              setProjects(await listStudioProjects());
              setProjectsModalOpen(false);
              onToast(tr('Mradi umerejeshwa kwa mafanikio!', 'Project restored!'));
            }}
            onImportMediaFile={(file) => void handleImportMediaFile(file)}
          />
        ) : inlineCatalogOpen ? (
          <CartoonCatalogInlineGallery
            mode="full"
            onSelectEntry={handleInsertCatalogEntry}
            onBackToCanvas={() => setInlineCatalogOpen(false)}
          />
        ) : (snap.studioMode === '3d_cartoon' || snap.studioMode === '3d_house') ? (
          <ThreeDCartoonAndHouseStudio
            activeMode={snap.studioMode}
            scrollGuardLocked={scrollGuardLocked}
            onToggleScrollGuard={() => setScrollGuardLocked((v) => !v)}
            shapes3D={snap.shapes3D}
            characters3D={snap.characters3D}
            housePlan={snap.housePlan}
            handStrokesInHousePlan={currentFrame.strokes.filter((s) => s.id.startsWith('hw_'))}
            canvasWidth={snap.artboard.width}
            canvasHeight={snap.artboard.height}
            videoText={snap.videoText}
            onChangeVideoText={(vt) => updateSnapshot((s) => ({ ...s, videoText: vt }))}
            onAddPrimitive3D={(kind: Primitive3DKind) => {
              updateSnapshot((s) => ({
                ...s,
                shapes3D: [
                  ...s.shapes3D,
                  {
                    id: `prim_${Date.now()}`,
                    kind: 'primitive',
                    label: `${kind.toUpperCase()} #${s.shapes3D.length + 1}`,
                    primitive: kind,
                    color: brushColor,
                    fillColor: brushColor === '#0F172A' ? '#0284C7' : brushColor,
                    depth: 0.4,
                    bevel: true,
                    x: (s.shapes3D.length % 4) * 1.1 - 1.5,
                    y: 0.55,
                    z: 0,
                    scale: 1,
                    rotYDeg: 0,
                  },
                ],
              }));
            }}
            onAddCharacter3D={() => {
              updateSnapshot((s) => ({
                ...s,
                characters3D: [
                  ...s.characters3D,
                  {
                    id: `char3d_${Date.now()}`,
                    name: `Mhusika 3D #${s.characters3D.length + 1}`,
                    x: (s.characters3D.length % 3) * 1.1 - 1.0,
                    y: 0,
                    z: 0.2,
                    scale: 1,
                    rotYDeg: 0,
                    skinColor: currentFrame.rig?.skinColor || '#9A5B32',
                    hairColor: currentFrame.rig?.hairColor || '#0F172A',
                    shirtColor: brushColor,
                    pantsColor: '#1E293B',
                    anim: 'wave',
                    talkBubble: '',
                  },
                ],
              }));
            }}
            onUpdateCharacter3D={(id, patch) => {
              updateSnapshot((s) => ({
                ...s,
                characters3D: s.characters3D.map((c) => (c.id === id ? { ...c, ...patch } : c)),
              }));
            }}
            onUpdateShape3D={(id, patch) => {
              updateSnapshot((s) => ({
                ...s,
                shapes3D: s.shapes3D.map((sh) => (sh.id === id ? { ...sh, ...patch } : sh)),
              }));
            }}
            onAddTube3D={(pts3D) => {
              updateSnapshot((s) => ({
                ...s,
                shapes3D: [
                  ...s.shapes3D,
                  {
                    id: `tube_${Date.now()}`,
                    kind: 'tube_3d',
                    label: `Mchoro 3D #${s.shapes3D.length + 1}`,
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
                ],
              }));
            }}
            onDeleteItem3D={(id) => {
              const cur = latestSnapshotRef.current;
              const ns: StudioSceneSnapshot = {
                ...cur,
                shapes3D: cur.shapes3D.filter((sh) => sh.id !== id),
                characters3D: cur.characters3D.filter((c) => c.id !== id),
              };
              updateSnapshot(() => ns);
              pushHistory(ns);
            }}
            onClearAll3D={() => {
              const cur = latestSnapshotRef.current;
              const ns: StudioSceneSnapshot = {
                ...cur,
                shapes3D: [],
                characters3D: [],
              };
              updateSnapshot(() => ns);
              pushHistory(ns);
              onToast(tr('Vitu vyote vya 3D vimefutwa.', 'All 3D items cleared.'));
            }}
            onConvert2DTo3D={handleConvertFull2DTo3D}
            onUpdateHousePlan={(hp) => updateSnapshot((s) => ({ ...s, housePlan: hp }))}
            onToast={onToast}
          />
        ) : (
          <>
          {/* MAIN 4-ZONE PRO WORKSPACE (DESKTOP + MOBILE RESPONSIVE) */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[74px_minmax(0,1fr)_350px]">
            {/* LEFT VERTICAL TOOL RAIL (Desktop vertical, Mobile scrollable pill-free strip) */}
            <div className="order-2 flex gap-1 overflow-x-auto pb-1 lg:order-1 lg:max-h-[760px] lg:flex-col lg:overflow-y-auto lg:pb-0">
              {TOOL_BUTTONS.map((tb) => {
                const active = tool === tb.id;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => {
                      setTool(tb.id);
                      setTapDeleteMode(false);
                      setActiveHouseTool(null);
                      if (tb.id === 'node_edit') setNodeEditMode(true);
                      else if (tb.id !== 'select') setNodeEditMode(false);
                    }}
                    title={tr(tb.sw, tb.en)}
                    className={`flex min-h-[44px] min-w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 text-[10px] font-bold transition-colors lg:w-full ${
                      active
                        ? 'border-[#0E2640] bg-[#0E2640] text-white dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {tb.icon}
                    <span className="max-w-full truncate">{tr(tb.sw, tb.en)}</span>
                  </button>
                );
              })}
            </div>

            {/* CENTRAL CANVAS STAGE */}
            <div ref={canvasStageRef} className="order-1 space-y-2 lg:order-2">
              {/* Quick Swatches + Size + Symmetry + Mobile Drawer Button */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="color"
                    aria-label={tr('Chagua Rangi', 'Pick Color')}
                    value={brushColor}
                    onChange={(e) => setBrushColor(e.target.value)}
                    className="h-8 w-8 cursor-pointer rounded-lg border border-slate-300"
                  />
                  {QUICK_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setBrushColor(hex)}
                      className={`h-6 w-6 rounded-md border ${
                        brushColor.toUpperCase() === hex ? 'ring-2 ring-amber-400 scale-110' : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-extrabold tabular-nums dark:border-slate-700 dark:bg-slate-800">
                    {brushSettings.size}px · {brushSettings.opacity}%
                  </span>
                  {currentLayer?.hasMask && (
                    <button
                      type="button"
                      onClick={() => setPaintOnMask((v) => !v)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                        paintOnMask ? 'border-amber-600 bg-amber-100 text-amber-950' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                      }`}
                    >
                      {paintOnMask ? tr('Chora Mask ✓', 'Paint Mask ✓') : tr('Mask Off', 'Paint Layer')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDeleteSelectedOrToggleTapDelete()}
                    title={tr('Futa kitu ulichochagua au gusa kitu kwenye karatasi kufuta', 'Delete selected item or tap canvas item to erase')}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-extrabold transition-colors ${
                      tapDeleteMode
                        ? 'border-rose-700 bg-rose-600 text-white shadow-xs'
                        : 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                    }`}
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>
                      {tapDeleteMode
                        ? tr('Gusa Kufuta ✓', 'Tap Item ✓')
                        : tr('Futa Kitu', 'Delete Item')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearEntireCanvas}
                    title={tr('Futa vitu vyote kwenye karatasi kwa wakati mmoja', 'Clear entire canvas at once')}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-400 bg-white px-2 py-1 text-[11px] font-extrabold text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:bg-slate-800 dark:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{tr('Futa Vyote', 'Clear All')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSnapshot((s) => ({ ...s, speedLinesAura: !s.speedLinesAura }))}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                      snap.speedLinesAura ? 'border-purple-600 bg-purple-50 text-purple-900' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                    }`}
                  >
                    Speed Lines
                  </button>
                  <button
                    type="button"
                    onClick={() => quickTraceInputRef.current?.click()}
                    title={tr('Pakia picha ya mfano nyuma ya karatasi ili kuingilizia', 'Load photo behind canvas for tracing')}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-extrabold ${
                      snap.referenceTrace?.src
                        ? 'border-sky-600 bg-sky-100 text-sky-950'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {snap.referenceTrace?.src ? tr('Badili Mfano', 'Change Ref') : tr('+ Picha ya Mfano', '+ Trace Photo')}
                  </button>
                  <input
                    ref={quickTraceInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadReferenceTrace(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setAutoFixTracing((v) => !v)}
                    title={tr('Auto-Fix inanyoosha mistari unayochora kwa mkono', 'Auto-Fix smooths freehand strokes')}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-extrabold ${
                      autoFixTracing
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {autoFixTracing ? 'Auto-Fix ✓' : 'Auto-Fix'}
                  </button>
                  {snap.referenceTrace?.src && (
                    <button
                      type="button"
                      onClick={handleRemoveReferenceTrace}
                      className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100"
                    >
                      {tr('Ondoa Mfano', 'Remove Ref')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleConvertFull2DTo3D}
                    className="rounded-lg bg-[#0E2640] px-2.5 py-1 text-[11px] font-extrabold text-amber-300"
                  >
                    2D → 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileInspectorOpen((v) => !v)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#0E2640] bg-white px-2.5 text-xs font-extrabold text-[#0E2640] lg:hidden dark:border-amber-400 dark:bg-slate-800 dark:text-amber-300"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>{mobileInspectorOpen ? tr('Ficha Paneli', 'Canvas') : tr('Paneli / Safu', 'Inspector')}</span>
                  </button>
                </div>
              </div>

              {snap.studioMode === 'house_plan_2d' && (
                <HousePlanBuilderPanel
                  housePlan={snap.housePlan}
                  activeHouseTool={activeHouseTool}
                  activeFurnitureKind={activeFurnitureKind}
                  pendingRoomLabel={pendingRoomLabel}
                  onChangeHousePlan={(hp) => updateSnapshot((s) => ({ ...s, housePlan: hp }))}
                  onSelectHouseTool={(t) => {
                    setActiveHouseTool(t);
                    setTapDeleteMode(false);
                    setScrollGuardLocked(false);
                  }}
                  onChangeFurnitureKind={setActiveFurnitureKind}
                  onChangePendingRoomLabel={setPendingRoomLabel}
                  onOpenHouseIn3D={() => updateSnapshot((s) => ({ ...s, studioMode: '3d_house' }))}
                />
              )}

              <ScrollGuardBanner
                locked={scrollGuardLocked}
                onToggle={() => setScrollGuardLocked((v) => !v)}
                compact
              />

              {/* Touch-Friendly Selected Object Quick Actions Bar */}
              {(rigSelected || selectedVectorId || selectedTextId || selectedImageId || selectedDiagramId || selectedStrokeId || selectedBubbleId) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs dark:border-sky-800 dark:bg-sky-950/60">
                  <span className="font-extrabold text-sky-900 dark:text-sky-200">
                    {rigSelected
                      ? tr('Mhusika wa Katuni Amechaguliwa (Buruta viungo/mwili)', 'Cartoon Character Selected (Drag limbs/body)')
                      : selectedVectorId
                        ? tr('Umbo / Bango Limechaguliwa', 'Vector / Label Selected')
                        : selectedTextId
                          ? tr('Maandishi Yamechaguliwa', 'Text Layer Selected')
                          : selectedImageId
                            ? tr('Picha Imechaguliwa', 'Photo Object Selected')
                            : selectedDiagramId
                              ? tr('Kielelezo Kimechaguliwa', 'Diagram Node Selected')
                              : selectedStrokeId
                                ? tr('Mchoro wa Awali Umechaguliwa', 'Legacy Stroke Selected')
                                : tr('Balloons / Mazungumzo Yamechaguliwa', 'Speech Bubble Selected')}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedVectorId && (
                      <button
                        type="button"
                        onClick={() => {
                          const src = snap.vectorObjects.find((v) => v.id === selectedVectorId);
                          if (!src) return;
                          const copy: StudioVectorObject = {
                            ...src,
                            id: `vec_copy_${Date.now()}`,
                            groupId: undefined,
                            name: `${src.name} Copy`,
                            nodes: src.nodes.map((n) => ({
                              ...n,
                              x: n.x + 24,
                              y: n.y + 24,
                              inX: n.inX !== undefined ? n.inX + 24 : undefined,
                              inY: n.inY !== undefined ? n.inY + 24 : undefined,
                              outX: n.outX !== undefined ? n.outX + 24 : undefined,
                              outY: n.outY !== undefined ? n.outY + 24 : undefined,
                            })),
                          };
                          updateSnapshot((s) => {
                            const ns = { ...s, vectorObjects: [...s.vectorObjects, copy] };
                            pushHistory(ns);
                            return ns;
                          });
                          setSelectedVectorId(copy.id);
                        }}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-sky-300 bg-white px-2 text-[11px] font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <Copy className="h-3 w-3" />
                        <span>{tr('Nakili', 'Duplicate')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setInspectorTab(selectedDiagramId ? 'diagrams' : rigSelected || selectedBubbleId ? 'cartoon' : 'properties');
                        setMobileInspectorOpen(true);
                      }}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-sky-300 bg-white px-2 text-[11px] font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      <span>{tr('Hariri Sifa', 'Edit')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (rigSelected) {
                          handleDeleteActiveRig();
                          setRigSelected(false);
                        } else if (selectedVectorId) {
                          const cur = latestSnapshotRef.current;
                          const grp = cur.vectorObjects.find((v) => v.id === selectedVectorId)?.groupId;
                          const ns: StudioSceneSnapshot = {
                            ...cur,
                            vectorObjects: cur.vectorObjects.filter((v) => v.id !== selectedVectorId && (!grp || v.groupId !== grp)),
                            textObjects: grp ? cur.textObjects.filter((t) => t.groupId !== grp) : cur.textObjects,
                          };
                          updateSnapshot(() => ns);
                          pushHistory(ns);
                          setSelectedVectorId(null);
                        } else if (selectedTextId) {
                          const cur = latestSnapshotRef.current;
                          const grp = cur.textObjects.find((t) => t.id === selectedTextId)?.groupId;
                          const ns: StudioSceneSnapshot = {
                            ...cur,
                            textObjects: cur.textObjects.filter((t) => t.id !== selectedTextId && (!grp || t.groupId !== grp)),
                            vectorObjects: grp ? cur.vectorObjects.filter((v) => v.groupId !== grp) : cur.vectorObjects,
                          };
                          updateSnapshot(() => ns);
                          pushHistory(ns);
                          setSelectedTextId(null);
                        } else if (selectedImageId) {
                          updateSnapshot((s) => {
                            const ns = { ...s, imageObjects: s.imageObjects.filter((i) => i.id !== selectedImageId) };
                            pushHistory(ns);
                            return ns;
                          });
                          setSelectedImageId(null);
                        } else if (selectedDiagramId) {
                          updateSnapshot((s) => {
                            const ns = {
                              ...s,
                              diagramNodes: s.diagramNodes.filter((d) => d.id !== selectedDiagramId),
                              diagramConnectors: s.diagramConnectors.filter((c) => c.fromNodeId !== selectedDiagramId && c.toNodeId !== selectedDiagramId),
                            };
                            pushHistory(ns);
                            return ns;
                          });
                          setSelectedDiagramId(null);
                        } else if (selectedBubbleId) {
                          updateSnapshot((s) => {
                            const ns = {
                              ...s,
                              frames: s.frames.map((f, idx) =>
                                idx === safeFrameIndex ? { ...f, bubbles: f.bubbles.filter((b) => b.id !== selectedBubbleId) } : f
                              ),
                            };
                            pushHistory(ns);
                            return ns;
                          });
                          setSelectedBubbleId(null);
                        } else if (selectedStrokeId) {
                          updateSnapshot((s) => {
                            const ns = {
                              ...s,
                              frames: s.frames.map((f, idx) =>
                                idx === safeFrameIndex ? { ...f, strokes: f.strokes.filter((st) => st.id !== selectedStrokeId) } : f
                              ),
                            };
                            pushHistory(ns);
                            return ns;
                          });
                          setSelectedStrokeId(null);
                        }
                      }}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-rose-600 px-2 text-[11px] font-bold text-white hover:bg-rose-700"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{tr('Futa', 'Delete')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Viewport Stage with Optional Rulers & Rotation */}
              <div
                ref={scrollContainerRef}
                className="relative max-h-[64vh] overflow-auto rounded-xl border border-slate-300 bg-slate-200/85 p-2 dark:border-slate-800 dark:bg-slate-900 sm:p-4"
              >
                {snap.artboard.showRulers && (
                  <div className="mb-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    <span>0 {snap.artboard.unit}</span>
                    <span>{snap.artboard.width}×{snap.artboard.height} px · {snap.artboard.dpi} DPI</span>
                  </div>
                )}

                <div
                  className="mx-auto flex items-center justify-center transition-transform duration-150"
                  style={{
                    width: `${Math.round(canvasZoom * 100)}%`,
                    minWidth: '100%',
                    transform: snap.artboard.viewRotationDeg ? `rotate(${snap.artboard.viewRotationDeg}deg)` : undefined,
                  }}
                >
                  <canvas
                    ref={displayCanvasRef}
                    width={snap.artboard.width}
                    height={snap.artboard.height}
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={finalizeCanvasPointer}
                    onPointerCancel={finalizeCanvasPointer}
                    className={`w-full max-w-[820px] rounded-lg border border-slate-300 bg-white shadow-md dark:border-slate-700 ${
                      scrollGuardLocked
                        ? 'touch-pan-y cursor-grab'
                        : tapDeleteMode || (snap.studioMode === 'house_plan_2d' && activeHouseTool === 'house_erase')
                          ? 'touch-none cursor-pointer'
                          : tool === 'pan'
                            ? 'touch-none cursor-grab active:cursor-grabbing'
                            : tool === 'select' && !activeHouseTool
                              ? 'touch-none cursor-default'
                              : 'touch-none cursor-crosshair'
                    }`}
                    style={{ aspectRatio: `${snap.artboard.width} / ${snap.artboard.height}` }}
                  />
                </div>
              </div>

              {/* Animation Timeline Bar */}
              <AnimationTimelineBar
                frameCount={snap.frames.length}
                activeFrameIndex={safeFrameIndex}
                fps={snap.fps}
                onionSkin={onionSkin}
                isPlaying={isPlayingAnim}
                exportingAnim={exporting}
                onSelectFrame={(idx) => updateSnapshot((s) => ({ ...s, activeFrameIndex: idx }))}
                onAddBlankFrame={() => {
                  updateSnapshot((s) => {
                    const nextF: ExtendedAnimationFrame = { id: `frame_${Date.now()}`, name: `Frame ${s.frames.length + 1}`, strokes: [], bubbles: [], rig: null };
                    const ns = { ...s, frames: [...s.frames, nextF], activeFrameIndex: s.frames.length };
                    pushHistory(ns);
                    return ns;
                  });
                }}
                onDuplicateFrame={() => {
                  updateSnapshot((s) => {
                    const copy: ExtendedAnimationFrame = JSON.parse(JSON.stringify(currentFrame));
                    copy.id = `frame_${Date.now()}`;
                    const nextFrames = [...s.frames];
                    nextFrames.splice(safeFrameIndex + 1, 0, copy);
                    const ns = { ...s, frames: nextFrames, activeFrameIndex: safeFrameIndex + 1 };
                    pushHistory(ns);
                    return ns;
                  });
                }}
                onDeleteFrame={() => {
                  if (snap.frames.length <= 1) return;
                  updateSnapshot((s) => {
                    const nextFrames = s.frames.filter((_, i) => i !== safeFrameIndex);
                    const ns = { ...s, frames: nextFrames, activeFrameIndex: Math.max(0, safeFrameIndex - 1) };
                    pushHistory(ns);
                    return ns;
                  });
                }}
                onTogglePlay={() => setIsPlayingAnim((v) => !v)}
                onChangeFps={(fps) => updateSnapshot((s) => ({ ...s, fps }))}
                onToggleOnionSkin={() => setOnionSkin((o) => !o)}
                onQuickStepRigMotion={(kind) => {
                  if (!currentFrame.rig) {
                    onToast(tr('Weka kwanza mhusika (Rig) kwenye tab ya Katuni.', 'Add a Character Rig first in Cartoon tab.'));
                    return;
                  }
                  const nr = cloneAnatomyRig(currentFrame.rig);
                  if (kind === 'blink_eye') nr.blinkState = nr.blinkState === 'open' ? 'closed' : 'open';
                  else if (kind === 'talk_mouth') nr.mouthExpr = nr.mouthExpr === 'open_talk' ? 'smile' : 'open_talk';
                  else {
                    nr.rWrist.y -= 18;
                    nr.lAnkle.x += 12;
                  }
                  const nextF: ExtendedAnimationFrame = {
                    ...JSON.parse(JSON.stringify(currentFrame)),
                    id: `frame_rig_${Date.now()}`,
                    rig: nr,
                  };
                  updateSnapshot((s) => {
                    const ns = { ...s, frames: [...s.frames, nextF], activeFrameIndex: s.frames.length };
                    pushHistory(ns);
                    return ns;
                  });
                }}
                onExportGif={() => void handleExportFormat('gif')}
                onExportVideo={() => void handleExportFormat('video')}
              />

              {/* Clean Status Footer Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="tabular-nums">
                  X: <strong>{pointerCoords.x}</strong> · Y: <strong>{pointerCoords.y}</strong> · {tr('Safu:', 'Layer:')} <strong>{currentLayer?.name}</strong>
                </span>
                <span>
                  {snap.layers.length} {tr('Safu', 'Layers')} · {snap.vectorObjects.length} {tr('Maumbo', 'Vectors')} · {snap.textObjects.length} {tr('Maandishi', 'Texts')}
                </span>
              </div>
            </div>

            {/* RIGHT DOCKED INSPECTOR (Desktop static, Mobile inline panel) */}
            <div ref={inspectorContainerRef} className={`order-3 lg:block ${mobileInspectorOpen ? 'block' : 'hidden'}`}>
              <StudioRightInspector
                activeTab={inspectorTab}
                onChangeTab={setInspectorTab}
                scrollGuardLocked={scrollGuardLocked}
                onToggleScrollGuard={() => setScrollGuardLocked((v) => !v)}
                tool={tool}
                onSelectTool={(t) => {
                  setTool(t);
                  setTapDeleteMode(false);
                  setActiveHouseTool(null);
                  if (t === 'node_edit') setNodeEditMode(true);
                }}
                brushColor={brushColor}
                secondaryColor={secondaryColor}
                onChangeBrushColor={setBrushColor}
                onChangeSecondaryColor={setSecondaryColor}
                brushSettings={brushSettings}
                onChangeBrushSettings={(patch) => setBrushSettings((b) => ({ ...b, ...patch }))}
                shapeGradient={shapeGradient}
                onChangeShapeGradient={setShapeGradient}
                artboard={snap.artboard}
                onChangeArtboard={(patch) => updateSnapshot((s) => ({ ...s, artboard: { ...s.artboard, ...patch } }))}
                onChangeBackground={(bg: CartoonBackgroundConfig) =>
                  updateSnapshot((s) => ({ ...s, artboard: { ...s.artboard, background: bg } }))
                }
                layers={snap.layers}
                activeLayerId={snap.activeLayerId}
                onSelectLayer={(id) => updateSnapshot((s) => ({ ...s, activeLayerId: id }))}
                onAddLayer={(kind) => {
                  const newLayer: StudioLayer = {
                    id: `layer_${Date.now()}`,
                    name: `${kind === 'adjustment' ? 'Marekebisho' : kind === 'group' ? 'Folda' : kind === 'vector' ? 'Vector' : 'Rangi'} #${snap.layers.length + 1}`,
                    kind,
                    visible: true,
                    locked: false,
                    opacity: 1,
                    blendMode: 'source-over',
                    adjustment: kind === 'adjustment' ? { ...DEFAULT_ADJUSTMENT_PARAMS } : undefined,
                  };
                  const c = document.createElement('canvas');
                  c.width = snap.artboard.width;
                  c.height = snap.artboard.height;
                  cachesRef.current.rasterCanvases[newLayer.id] = c;
                  updateSnapshot((s) => {
                    const ns = { ...s, layers: [...s.layers, newLayer], activeLayerId: newLayer.id };
                    pushHistory(ns);
                    return ns;
                  });
                }}
                onUpdateLayer={(id, patch) => {
                  if (patch.hasMask && !cachesRef.current.maskCanvases[id]) {
                    const mc = document.createElement('canvas');
                    mc.width = snap.artboard.width;
                    mc.height = snap.artboard.height;
                    const mctx = mc.getContext('2d');
                    if (mctx) {
                      mctx.fillStyle = '#FFFFFF';
                      mctx.fillRect(0, 0, mc.width, mc.height);
                    }
                    cachesRef.current.maskCanvases[id] = mc;
                  }
                  if (patch.hasMask === false) setPaintOnMask(false);
                  updateSnapshot((s) => ({
                    ...s,
                    layers: s.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
                  }));
                }}
                onDuplicateLayer={(id) => {
                  const orig = snap.layers.find((l) => l.id === id);
                  if (!orig) return;
                  const dup: StudioLayer = { ...orig, id: `layer_dup_${Date.now()}`, name: `${orig.name} (Nakala)` };
                  const srcCvs = cachesRef.current.rasterCanvases[id];
                  if (srcCvs) {
                    const c = document.createElement('canvas');
                    c.width = srcCvs.width;
                    c.height = srcCvs.height;
                    c.getContext('2d')?.drawImage(srcCvs, 0, 0);
                    cachesRef.current.rasterCanvases[dup.id] = c;
                  }
                  const srcMask = cachesRef.current.maskCanvases[id];
                  if (srcMask) {
                    const mc = document.createElement('canvas');
                    mc.width = srcMask.width;
                    mc.height = srcMask.height;
                    mc.getContext('2d')?.drawImage(srcMask, 0, 0);
                    cachesRef.current.maskCanvases[dup.id] = mc;
                  }
                  updateSnapshot((s) => {
                    const ns = { ...s, layers: [...s.layers, dup], activeLayerId: dup.id };
                    pushHistory(ns);
                    return ns;
                  });
                }}
                onDeleteLayer={(id) => {
                  if (snap.layers.length <= 1) return;
                  delete cachesRef.current.rasterCanvases[id];
                  delete cachesRef.current.maskCanvases[id];
                  updateSnapshot((s) => {
                    const remaining = s.layers.filter((l) => l.id !== id);
                    const ns = {
                      ...s,
                      layers: remaining,
                      vectorObjects: s.vectorObjects.filter((v) => v.layerId !== id),
                      imageObjects: s.imageObjects.filter((im) => im.layerId !== id),
                      diagramNodes: s.diagramNodes.filter((dn) => dn.layerId !== id),
                      activeLayerId: s.activeLayerId === id ? remaining[0].id : s.activeLayerId,
                    };
                    pushHistory(ns);
                    return ns;
                  });
                }}
                onMoveLayer={(id, dir) => {
                  updateSnapshot((s) => {
                    const idx = s.layers.findIndex((l) => l.id === id);
                    const swap = idx + dir;
                    if (idx < 0 || swap < 0 || swap >= s.layers.length) return s;
                    const arr = [...s.layers];
                    [arr[idx], arr[swap]] = [arr[swap], arr[idx]];
                    return { ...s, layers: arr };
                  });
                }}
                onClearLayer={(id) => {
                  const cvs = cachesRef.current.rasterCanvases[id];
                  if (cvs) cvs.getContext('2d')?.clearRect(0, 0, cvs.width, cvs.height);
                  updateSnapshot((s) => {
                    const ns = {
                      ...s,
                      layers: s.layers.map((l) => (l.id === id ? { ...l, rasterDataUrl: undefined } : l)),
                      vectorObjects: s.vectorObjects.filter((v) => v.layerId !== id),
                    };
                    pushHistory(ns);
                    return ns;
                  });
                  setCanvasRevision((r) => r + 1);
                }}
                selectedVector={snap.vectorObjects.find((v) => v.id === selectedVectorId) || null}
                vectorCount={snap.vectorObjects.length}
                nodeEditMode={nodeEditMode}
                onToggleNodeEdit={() => setNodeEditMode((v) => !v)}
                onUpdateVector={(id, patch) => {
                  updateSnapshot((s) => ({
                    ...s,
                    vectorObjects: s.vectorObjects.map((v) => (v.id === id ? { ...v, ...patch } : v)),
                  }));
                }}
                onDeleteVector={(id) => {
                  updateSnapshot((s) => {
                    const ns = { ...s, vectorObjects: s.vectorObjects.filter((v) => v.id !== id) };
                    pushHistory(ns);
                    return ns;
                  });
                  setSelectedVectorId(null);
                }}
                onBooleanOp={(op) => {
                  const idx = snap.vectorObjects.findIndex((v) => v.id === selectedVectorId);
                  if (idx <= 0 && snap.vectorObjects.length < 2) return;
                  const a = idx > 0 ? snap.vectorObjects[idx - 1] : snap.vectorObjects[0];
                  const b = idx > 0 ? snap.vectorObjects[idx] : snap.vectorObjects[1];
                  const result = booleanOperateVectorObjects(a, b, op);
                  if (!result) {
                    onToast(tr('Maumbo hayakugusana kwa Boolean.', 'Shapes do not overlap cleanly for boolean op.'));
                    return;
                  }
                  updateSnapshot((s) => {
                    const ns = {
                      ...s,
                      vectorObjects: [...s.vectorObjects.filter((v) => v.id !== a.id && v.id !== b.id), result],
                    };
                    pushHistory(ns);
                    return ns;
                  });
                  setSelectedVectorId(result.id);
                }}
                onAlignVector={(align) => {
                  if (!selectedVectorId) return;
                  updateSnapshot((s) => {
                    const ns = {
                      ...s,
                      vectorObjects: alignVectorObjects(s.vectorObjects, [selectedVectorId], align, s.artboard.width, s.artboard.height),
                    };
                    pushHistory(ns);
                    return ns;
                  });
                }}
                selectedText={snap.textObjects.find((t) => t.id === selectedTextId) || null}
                customFonts={snap.customFonts || []}
                onAddText={(curved) => {
                  const newTxt: StudioTextObject = {
                    id: `txt_${Date.now()}`,
                    layerId: 'layer_text_fx',
                    text: curved ? 'MAANDISHI YA MVUBIKO' : 'Kichwa Kipya',
                    x: snap.artboard.width * 0.5,
                    y: snap.artboard.height * 0.45,
                    width: 420,
                    fontFamily: 'Anton',
                    fontSize: 48,
                    fontWeight: 800,
                    italic: false,
                    letterSpacing: 1,
                    lineHeight: 1.2,
                    align: 'center',
                    color: brushColor,
                    strokeColor: '#FFFFFF',
                    strokeWidth: 2,
                    shadowColor: 'rgba(15,23,42,0.28)',
                    shadowBlur: 0,
                    shadowOffsetX: 0,
                    shadowOffsetY: 0,
                    rotationDeg: 0,
                    opacity: 1,
                    pathMode: curved ? 'arc_up' : 'straight',
                    curveStrength: curved ? 48 : 0,
                    extrudeDepth: 0,
                    extrudeColor: '#0F172A',
                  };
                  updateSnapshot((s) => {
                    const ns = { ...s, textObjects: [...s.textObjects, newTxt] };
                    pushHistory(ns);
                    return ns;
                  });
                  setSelectedTextId(newTxt.id);
                  setTool('select');
                }}
                onUpdateText={(id, patch) => {
                  updateSnapshot((s) => ({
                    ...s,
                    textObjects: s.textObjects.map((t) => (t.id === id ? { ...t, ...patch } : t)),
                  }));
                }}
                onDeleteText={(id) => {
                  updateSnapshot((s) => {
                    const ns = { ...s, textObjects: s.textObjects.filter((t) => t.id !== id) };
                    pushHistory(ns);
                    return ns;
                  });
                  setSelectedTextId(null);
                }}
                onUploadCustomFont={async (file) => {
                  const cleanName = file.name.replace(/\.(ttf|otf|woff2?|TTF|OTF|WOFF2?)$/, '').slice(0, 28) || `Font_${Date.now()}`;
                  const reader = new FileReader();
                  reader.onload = async () => {
                    const url = String(reader.result || '');
                    const ok = await registerCustomStudioFont(cleanName, url);
                    if (ok) {
                      updateSnapshot((s) => ({
                        ...s,
                        customFonts: [...(s.customFonts || []), { name: cleanName, dataUrl: url }],
                      }));
                      onToast(tr(`Font "${cleanName}" imepakiwa!`, `Font "${cleanName}" loaded!`));
                    } else {
                      onToast(tr('Font haikuweza kusomeka.', 'Unsupported font file.'));
                    }
                  };
                  reader.readAsDataURL(file);
                }}
                selectedImage={snap.imageObjects.find((i) => i.id === selectedImageId) || null}
                onUpdateImage={(id, patch) => {
                  updateSnapshot((s) => ({
                    ...s,
                    imageObjects: s.imageObjects.map((im) => (im.id === id ? { ...im, ...patch } : im)),
                  }));
                }}
                onDeleteImage={(id) => {
                  updateSnapshot((s) => {
                    const ns = { ...s, imageObjects: s.imageObjects.filter((im) => im.id !== id) };
                    pushHistory(ns);
                    return ns;
                  });
                  setSelectedImageId(null);
                }}
                onApplyImagePreset={(id, preset) => {
                  const base = { ...DEFAULT_ADJUSTMENT_PARAMS };
                  if (preset === 'vivid') { base.saturation = 45; base.contrast = 18; }
                  else if (preset === 'mono') { base.grayscale = 100; }
                  else if (preset === 'noir') { base.grayscale = 100; base.contrast = 42; base.vignette = 55; }
                  else if (preset === 'vintage') { base.sepia = 65; base.temperature = 25; base.vignette = 35; }
                  else if (preset === 'warm') { base.temperature = 45; base.saturation = 15; }
                  else if (preset === 'cool') { base.temperature = -45; base.saturation = 12; }
                  else if (preset === 'comic') { base.contrast = 38; base.saturation = 32; base.posterizeLevels = 6; }
                  updateSnapshot((s) => ({
                    ...s,
                    imageObjects: s.imageObjects.map((im) => (im.id === id ? { ...im, filterPreset: preset, adjustments: base } : im)),
                  }));
                }}
                onClearActiveSelection={async (mode) => {
                  if (!activeSelection) return;
                  const cvs = ensureActiveRasterCanvas();
                  const ctx = cvs?.getContext('2d');
                  if (ctx) {
                    await clearOrFillSelectionOnCanvas(ctx, activeSelection, mode, brushColor);
                    const synced = syncRasterCanvasesToSnapshot(snap);
                    updateSnapshot(() => synced);
                    pushHistory(synced);
                    setCanvasRevision((r) => r + 1);
                  }
                  setActiveSelection(null);
                }}
                hasActiveSelection={Boolean(activeSelection)}
                rig={
                  activeRigIdx === -1
                    ? currentFrame.rig
                    : currentFrame.extraRigs?.[activeRigIdx] || currentFrame.rig
                }
                allRigsCount={(currentFrame.rig ? 1 : 0) + (currentFrame.extraRigs?.length || 0)}
                activeRigIdx={activeRigIdx}
                onSelectActiveRigIdx={(idx) => setActiveRigIdx(idx)}
                onDeleteActiveRig={handleDeleteActiveRig}
                anatomySubMode={anatomySubMode}
                onChangeAnatomySubMode={setAnatomySubMode}
                onCreateOrResetRig={(tid: CartoonTemplateId) => {
                  if (tid === 'animal' || tid === 'car' || tid === 'building') {
                    const tplStrokes = buildNonHumanTemplateStrokes(tid, snap.artboard.width, snap.artboard.height, 'ink');
                    updateSnapshot((s) => {
                      const ns = {
                        ...s,
                        frames: s.frames.map((f, idx) =>
                          idx === safeFrameIndex ? { ...f, strokes: [...f.strokes, ...tplStrokes] } : f
                        ),
                      };
                      pushHistory(ns);
                      return ns;
                    });
                  } else {
                    const nextRig = createDefaultAnatomyRig(snap.artboard.width, snap.artboard.height, tid);
                    updateSnapshot((s) => {
                      const ns = {
                        ...s,
                        frames: s.frames.map((f, idx) => (idx === safeFrameIndex ? { ...f, rig: nextRig } : f)),
                      };
                      pushHistory(ns);
                      return ns;
                    });
                    setActiveRigIdx(-1);
                  }
                  setTool('select');
                }}
                onUpdateRig={(nextRig, commit) => {
                  const cur = latestSnapshotRef.current;
                  const ns: StudioSceneSnapshot = {
                    ...cur,
                    frames: cur.frames.map((f, idx) => {
                      if (idx !== safeFrameIndex) return f;
                      if (activeRigIdx === -1 || !f.extraRigs?.[activeRigIdx]) {
                        return { ...f, rig: nextRig };
                      }
                      return {
                        ...f,
                        extraRigs: f.extraRigs.map((er, eIdx) => (eIdx === activeRigIdx ? nextRig : er)),
                      };
                    }),
                  };
                  updateSnapshot(() => ns);
                  if (commit) pushHistory(ns);
                }}
                onInsertCatalogEntry={handleInsertCatalogEntry}
                onAutoCorrectHandStrokes={() => {
                  const res = analyzeAndCorrectHandDrawnStrokes(currentFrame.strokes, snap.artboard.width);
                  updateSnapshot((s) => {
                    const ns = {
                      ...s,
                      frames: s.frames.map((f, idx) => (idx === safeFrameIndex ? { ...f, strokes: res.strokes } : f)),
                    };
                    pushHistory(ns);
                    return ns;
                  });
                  onToast(tr(`Mistari ${res.correctedCount} imelainishwa!`, `${res.correctedCount} strokes aligned!`));
                }}
                onCapture3DPoseBlob={async (blob) => {
                  const dataUrl = await new Promise<string>((res) => {
                    const r = new FileReader();
                    r.onload = () => res(String(r.result || ''));
                    r.readAsDataURL(blob);
                  });
                  const img = await loadHtmlImage(dataUrl);
                  if (img) cachesRef.current.loadedImages[dataUrl] = img;
                  const imgObj: StudioImageObject = {
                    id: `pose3d_${Date.now()}`,
                    layerId: 'sketch',
                    name: '3D Reference Pose',
                    src: dataUrl,
                    x: Math.round(snap.artboard.width * 0.2),
                    y: Math.round(snap.artboard.height * 0.15),
                    width: Math.round(snap.artboard.width * 0.6),
                    height: Math.round(snap.artboard.height * 0.7),
                    rotationDeg: 0,
                    opacity: 0.45,
                    adjustments: { ...DEFAULT_ADJUSTMENT_PARAMS },
                  };
                  updateSnapshot((s) => ({ ...s, imageObjects: [...s.imageObjects, imgObj] }));
                  onToast(tr('Mkao wa 3D umewekwa kwenye safu ya Penseli!', '3D pose placed on Sketch layer!'));
                }}
                onInsertCartoonProp={(propId, labelText) => {
                  const built = instantiateCartoonProp(
                    propId,
                    currentLayer?.id || 'ink',
                    'layer_text_fx',
                    snap.artboard.width * 0.5,
                    snap.artboard.height * 0.5,
                    labelText
                  );
                  updateSnapshot((s) => {
                    const ns = {
                      ...s,
                      vectorObjects: [...s.vectorObjects, ...built.vectors],
                      textObjects: [...s.textObjects, ...built.texts],
                    };
                    pushHistory(ns);
                    return ns;
                  });
                  if (built.vectors.length > 0) setSelectedVectorId(built.vectors[0].id);
                  setTool('select');
                }}
                onAddBubble={(kind) => {
                  const nb: CartoonBubble = {
                    id: `bbl_${Date.now()}`,
                    kind,
                    text: kind === 'thought' ? 'Nawaza hapa...' : kind === 'shout' ? 'TAZAMA!' : 'Mazungumzo mapya...',
                    xPct: 50,
                    yPct: 26,
                    widthPct: 34,
                    fontSize: 28,
                    tailSide: 'left',
                    bgColor: kind === 'banner' ? '#0E2640' : kind === 'shout' ? '#FEF08A' : '#FFFFFF',
                    textColor: kind === 'banner' ? '#FFFFFF' : '#0F172A',
                  };
                  updateSnapshot((s) => {
                    const ns = {
                      ...s,
                      frames: s.frames.map((f, idx) => (idx === safeFrameIndex ? { ...f, bubbles: [...f.bubbles, nb] } : f)),
                    };
                    pushHistory(ns);
                    return ns;
                  });
                  setSelectedBubbleId(nb.id);
                  setTool('select');
                }}
                selectedBubble={currentFrame.bubbles.find((b) => b.id === selectedBubbleId) || null}
                onUpdateBubble={(id, patch) => {
                  updateSnapshot((s) => ({
                    ...s,
                    frames: s.frames.map((f, idx) =>
                      idx === safeFrameIndex
                        ? { ...f, bubbles: f.bubbles.map((b) => (b.id === id ? { ...b, ...patch } : b)) }
                        : f
                    ),
                  }));
                }}
                onDeleteBubble={(id) => {
                  updateSnapshot((s) => {
                    const ns = {
                      ...s,
                      frames: s.frames.map((f, idx) =>
                        idx === safeFrameIndex ? { ...f, bubbles: f.bubbles.filter((b) => b.id !== id) } : f
                      ),
                    };
                    pushHistory(ns);
                    return ns;
                  });
                  setSelectedBubbleId(null);
                }}
                referenceTrace={snap.referenceTrace || null}
                onUploadReferenceTrace={handleUploadReferenceTrace}
                onUpdateReferenceTrace={(patch) => {
                  updateSnapshot((s) =>
                    s.referenceTrace ? { ...s, referenceTrace: { ...s.referenceTrace, ...patch } } : s
                  );
                }}
                onRemoveReferenceTrace={handleRemoveReferenceTrace}
                autoFixTracing={autoFixTracing}
                onToggleAutoFixTracing={() => setAutoFixTracing((v) => !v)}
                onAddSfxStamp={(sfx) => {
                  const nb: CartoonBubble = {
                    id: `sfx_${Date.now()}`,
                    kind: 'shout',
                    text: sfx,
                    xPct: 48,
                    yPct: 34,
                    widthPct: 24,
                    fontSize: 42,
                    tailSide: 'left',
                    bgColor: '#FEF08A',
                    textColor: '#DC2626',
                  };
                  updateSnapshot((s) => {
                    const ns = {
                      ...s,
                      frames: s.frames.map((f, idx) => (idx === safeFrameIndex ? { ...f, bubbles: [...f.bubbles, nb] } : f)),
                    };
                    pushHistory(ns);
                    return ns;
                  });
                }}
                selectedDiagramNode={snap.diagramNodes.find((d) => d.id === selectedDiagramId) || null}
                onInsertDiagramNode={(kind: DiagramShapeKind) => {
                  const offset = (snap.diagramNodes.length % 5) * 28;
                  const node: StudioDiagramNode = {
                    id: `diag_${Date.now()}`,
                    layerId: currentLayer?.id || 'ink',
                    kind,
                    x: Math.round(snap.artboard.width * 0.35 + offset),
                    y: Math.round(snap.artboard.height * 0.3 + offset),
                    width: 170,
                    height: 82,
                    title: kind.replace('_', ' ').toUpperCase(),
                    fillColor: '#FFFFFF',
                    strokeColor: '#0E2640',
                    textColor: '#0F172A',
                    strokeWidth: 2.5,
                    rotationDeg: 0,
                  };
                  updateSnapshot((s) => {
                    const ns = { ...s, diagramNodes: [...s.diagramNodes, node] };
                    pushHistory(ns);
                    return ns;
                  });
                  setSelectedDiagramId(node.id);
                  setTool('select');
                }}
                onUpdateDiagramNode={(id, patch) => {
                  updateSnapshot((s) => ({
                    ...s,
                    diagramNodes: s.diagramNodes.map((d) => (d.id === id ? { ...d, ...patch } : d)),
                  }));
                }}
                onDeleteDiagramNode={(id) => {
                  updateSnapshot((s) => {
                    const ns = {
                      ...s,
                      diagramNodes: s.diagramNodes.filter((d) => d.id !== id),
                      diagramConnectors: s.diagramConnectors.filter((c) => c.fromNodeId !== id && c.toNodeId !== id),
                    };
                    pushHistory(ns);
                    return ns;
                  });
                  setSelectedDiagramId(null);
                }}
                onAddDiagramConnector={(dim) => {
                  setTool(dim ? 'measure_tape' : 'connector');
                  onToast(
                    dim
                      ? tr('Buruta kwenye karatasi kupima umbali halisi.', 'Drag across canvas to place a Dimension Line.')
                      : tr('Buruta kutoka umbo moja kwenda jingine kuunganisha.', 'Drag between shapes to connect them.')
                  );
                }}
                onInsertIsometricCube={() => {
                  const cx = snap.artboard.width * 0.5;
                  const cy = snap.artboard.height * 0.5;
                  const sz = 90;
                  const dx = sz * 0.866;
                  const dy = sz * 0.5;
                  const mkFace = (name: string, fill: string, pts: { x: number; y: number }[]): StudioVectorObject => ({
                    id: `iso_${name}_${Date.now()}_${Math.random().toString(36).slice(2, 4)}`,
                    layerId: currentLayer?.id || 'ink',
                    name,
                    closed: true,
                    nodes: pts,
                    strokeColor: '#0F172A',
                    strokeWidth: 2.5,
                    strokeOpacity: 1,
                    fillType: 'solid',
                    fillColor: fill,
                    opacity: 1,
                    rotationDeg: 0,
                  });
                  const top = mkFace('Iso Top', '#93C5FD', [{ x: cx, y: cy - sz }, { x: cx + dx, y: cy - dy }, { x: cx, y: cy }, { x: cx - dx, y: cy - dy }]);
                  const left = mkFace('Iso Left', '#3B82F6', [{ x: cx - dx, y: cy - dy }, { x: cx, y: cy }, { x: cx, y: cy + sz }, { x: cx - dx, y: cy + dy }]);
                  const right = mkFace('Iso Right', '#1D4ED8', [{ x: cx, y: cy }, { x: cx + dx, y: cy - dy }, { x: cx + dx, y: cy + dy }, { x: cx, y: cy + sz }]);
                  updateSnapshot((s) => {
                    const ns = { ...s, vectorObjects: [...s.vectorObjects, top, left, right] };
                    pushHistory(ns);
                    return ns;
                  });
                  setTool('select');
                }}
                diagramConnectors={snap.diagramConnectors}
                panelLayout={snap.panelLayout}
                onChangePanelLayout={(pl) => updateSnapshot((s) => ({ ...s, panelLayout: pl }))}
                hideSketchOnExport={snap.hideSketchOnExport}
                onToggleHideSketch={(v) => updateSnapshot((s) => ({ ...s, hideSketchOnExport: v }))}
                exportScale={exportScale}
                onChangeExportScale={setExportScale}
                exportQuality={exportQuality}
                onChangeExportQuality={setExportQuality}
                exporting={exporting}
                onExportFormat={(fmt) => void handleExportFormat(fmt)}
                publishBoard={snap.publishBoard}
                onChangePublishBoard={(b) => updateSnapshot((s) => ({ ...s, publishBoard: b }))}
                postTitle={snap.postTitle}
                onChangePostTitle={(v) => updateSnapshot((s) => ({ ...s, postTitle: v }))}
                postCaption={snap.postCaption}
                onChangePostCaption={(v) => updateSnapshot((s) => ({ ...s, postCaption: v }))}
                postTagsRaw={snap.postTagsRaw}
                onChangePostTagsRaw={(v) => updateSnapshot((s) => ({ ...s, postTagsRaw: v }))}
                publishing={publishing}
                publishedTopicId={publishedTopicId}
                sendingToMakala={sendingToMakala}
                onPublishToPlatform={() => void handlePublishToPlatform()}
                onShareAnywhere={() => void handleShareAnywhere()}
                onSendToMakala={() => void handleSendToMakala()}
                onOpenPublishedTopic={onOpenPublishedTopic}
                onSyncCloudDraft={userUid ? () => void handleSyncCloudDraft() : undefined}
                syncingCloud={syncingCloud}
                userSignedIn={Boolean(userUid)}
                onToast={onToast}
              />
            </div>
          </div>

          {/* ALWAYS-VISIBLE INLINE 1,080+ SECTOR CARTOON GALLERY DIRECTLY INSIDE THE PAGE */}
          {snap.studioMode === '2d_cartoon' && (
            <CartoonCatalogInlineGallery
              mode="compact"
              onSelectEntry={handleInsertCatalogEntry}
              onExpandFull={() => setInlineCatalogOpen(true)}
            />
          )}
          </>
        )}
      </div>
    </div>
  );
};
