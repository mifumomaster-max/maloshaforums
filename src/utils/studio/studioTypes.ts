import type { CartoonBackgroundConfig } from '../cartoonStrokeEngine';
import type { AnimationFrameData, ComicPanelLayout } from './cartoonOverlays';
import type {
  Scene3DCharacterItem,
  Scene3DShapeItem,
  Video3DTextConfig,
} from '../cartoon3DConverter';
import type { HousePlanState } from '../housePlanEngine';

export type StudioAspect = '4:3' | '1:1' | '16:9' | '3:4' | '4:5' | '9:16' | 'A4' | 'Poster' | 'YouTube' | 'Instagram' | 'Card' | 'Certificate' | 'Custom';
export type LegacyLayerId = 'color' | 'sketch' | 'ink';
export type ExtendedGuideMode =
  | 'none'
  | 'thirds'
  | 'face_head'
  | 'perspective'
  | 'ruled'
  | 'iso_grid'
  | 'persp_1pt'
  | 'persp_2pt'
  | 'golden_ratio';

export interface LegacyLayerConfig {
  id: LegacyLayerId;
  visible: boolean;
  locked: boolean;
  opacity: number;
}

export type StudioThemeMode = 'light' | 'dark';

export type StudioWorkspacePreset =
  | 'all_studio'
  | 'illustration'
  | 'vector_logo'
  | 'cartoon_comic'
  | 'graphic_design'
  | 'photo_editor'
  | 'diagram_tech'
  | 'architecture_3d'
  | 'animation';

export type ExtendedToolId =
  // Selection & Navigation
  | 'select'
  | 'node_edit'
  | 'lasso_select'
  | 'rect_select'
  | 'magic_wand'
  | 'crop'
  | 'pan'
  | 'eyedropper'
  // Universal Drawing & Painting
  | 'pencil'
  | 'pen'
  | 'brush'
  | 'airbrush'
  | 'marker'
  | 'calligraphy'
  | 'ink'
  | 'watercolor'
  | 'oil'
  | 'acrylic'
  | 'charcoal'
  | 'crayon'
  | 'spray'
  | 'pixel'
  | 'dots'
  | 'crosshatch'
  | 'shadow_soft'
  | 'highlight_glow'
  // Pixel / Photo Retouch & Fill
  | 'eraser'
  | 'smudge'
  | 'blur_brush'
  | 'clone_stamp'
  | 'bucket'
  | 'gradient'
  // Vector & Geometric Shapes
  | 'bezier_pen'
  | 'line'
  | 'curve'
  | 'arrow_line'
  | 'rect'
  | 'rounded_rect'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'polygon'
  | 'star'
  | 'spiral'
  // Typography, Diagrams & Guides
  | 'text'
  | 'curved_text'
  | 'connector'
  | 'measure_tape'
  | 'guide_h'
  | 'guide_v';

export type StudioBlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'soft-light'
  | 'hard-light'
  | 'difference';

export type StudioLayerKind =
  | 'raster'
  | 'vector'
  | 'image'
  | 'text'
  | 'diagram'
  | 'adjustment'
  | 'group';

export interface StudioAdjustmentParams {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  hueRotate: number; // -180..180
  exposure: number; // -100..100
  temperature: number; // -100..100
  blurPx: number; // 0..24
  sharpness: number; // 0..100
  grayscale: number; // 0..100
  sepia: number; // 0..100
  invert: boolean;
  posterizeLevels: number; // 0 (off) or 2..16
  vignette: number; // 0..100
}

export const DEFAULT_ADJUSTMENT_PARAMS: StudioAdjustmentParams = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  hueRotate: 0,
  exposure: 0,
  temperature: 0,
  blurPx: 0,
  sharpness: 0,
  grayscale: 0,
  sepia: 0,
  invert: false,
  posterizeLevels: 0,
  vignette: 0,
};

export interface StudioLayer {
  id: string;
  name: string;
  kind: StudioLayerKind;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blendMode: StudioBlendMode;
  parentGroupId?: string | null;
  clippedToBelow?: boolean;
  hasMask?: boolean;
  maskEnabled?: boolean;
  /** Data URL PNG snapshot of raster layer pixels */
  rasterDataUrl?: string;
  /** Data URL PNG alpha mask for Layer Masking */
  maskDataUrl?: string;
  /** Adjustment layer config */
  adjustment?: StudioAdjustmentParams;
  /** Folder expanded state */
  expanded?: boolean;
}

export interface VectorAnchorNode {
  x: number;
  y: number;
  inX?: number;
  inY?: number;
  outX?: number;
  outY?: number;
  smooth?: boolean;
}

export type VectorPatternKind = 'none' | 'dots' | 'stripes' | 'crosshatch' | 'checker';

export interface StudioVectorObject {
  id: string;
  layerId: string;
  groupId?: string | null;
  name: string;
  closed: boolean;
  nodes: VectorAnchorNode[];
  strokeColor: string;
  strokeWidth: number;
  strokeOpacity: number;
  strokeDash?: number[];
  fillType: 'none' | 'solid' | 'linear' | 'radial' | 'pattern';
  fillColor: string;
  fillGradient?: {
    from: string;
    to: string;
    mid?: string;
    angleDeg: number;
  };
  patternKind?: VectorPatternKind;
  patternColor?: string;
  opacity: number;
  rotationDeg: number;
  skewXDeg?: number;
  skewYDeg?: number;
  extrude3D?: {
    enabled: boolean;
    depthPx: number;
    angleDeg: number;
    sideColor: string;
    shadowBlur: number;
    shadowOpacity: number;
  };
}

export interface StudioImageObject {
  id: string;
  layerId: string;
  groupId?: string | null;
  name: string;
  src: string; // Data URL or safe asset URL
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  opacity: number;
  flipX?: boolean;
  flipY?: boolean;
  cropRect?: { sx: number; sy: number; sw: number; sh: number };
  perspectiveQuad?: {
    tlDx: number;
    tlDy: number;
    trDx: number;
    trDy: number;
    brDx: number;
    brDy: number;
    blDx: number;
    blDy: number;
  };
  adjustments: StudioAdjustmentParams;
  filterPreset?: 'none' | 'vivid' | 'mono' | 'noir' | 'vintage' | 'warm' | 'cool' | 'comic';
}

export interface StudioTextObject {
  id: string;
  layerId: string;
  groupId?: string | null;
  text: string;
  x: number;
  y: number;
  width: number;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  letterSpacing: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right';
  color: string;
  fillGradient?: { from: string; to: string; angleDeg: number } | null;
  strokeColor: string;
  strokeWidth: number;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  rotationDeg: number;
  opacity: number;
  pathMode: 'straight' | 'arc_up' | 'arc_down' | 'wave' | 'circle';
  curveStrength: number; // -100..100
  extrudeDepth: number; // 0..32
  extrudeColor: string;
  backgroundBoxColor?: string;
}

export type DiagramShapeKind =
  | 'process_rect'
  | 'decision_diamond'
  | 'terminator_pill'
  | 'database_cyl'
  | 'document'
  | 'org_card'
  | 'network_server'
  | 'network_cloud'
  | 'network_router'
  | 'uml_class'
  | 'mindmap_node'
  | 'elec_resistor'
  | 'elec_capacitor'
  | 'elec_battery'
  | 'elec_ground'
  | 'sci_beaker'
  | 'callout_box'
  | 'arrow_block';

export interface StudioDiagramNode {
  id: string;
  layerId: string;
  kind: DiagramShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  subtitle?: string;
  fillColor: string;
  strokeColor: string;
  textColor: string;
  strokeWidth: number;
  rotationDeg: number;
}

export type ConnectorRoutingKind = 'straight' | 'elbow' | 'curved';
export type ConnectorArrowKind = 'none' | 'arrow' | 'double_arrow' | 'diamond' | 'circle';

export interface StudioDiagramConnector {
  id: string;
  layerId: string;
  fromNodeId?: string;
  toNodeId?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  routing: ConnectorRoutingKind;
  endCap: ConnectorArrowKind;
  startCap?: ConnectorArrowKind;
  strokeColor: string;
  strokeWidth: number;
  dashed?: boolean;
  label?: string;
  isDimensionLine?: boolean;
  unitLabel?: string;
}

export interface CanvasGuideLine {
  id: string;
  axis: 'h' | 'v';
  posPx: number;
}

export interface BrushDynamicsSettings {
  size: number; // 1..160
  opacity: number; // 5..100
  flow: number; // 10..100
  hardness: number; // 0..100
  spacing: number; // 5..150 (% of size)
  textureStrength: number; // 0..100
  pressureSize: boolean;
  pressureOpacity: boolean;
  smoothLevel: number; // 0..10
  autoSnapShapes: boolean;
  symmetry: 'none' | 'horizontal' | 'vertical' | 'quad' | 'radial_6' | 'radial_8';
  pixelGridSize: number; // 4..32 for pixel brush
}

export interface ActiveSelectionState {
  kind: 'rect' | 'lasso' | 'wand';
  bounds: { x: number; y: number; w: number; h: number };
  polygon?: { x: number; y: number }[];
  maskDataUrl?: string; // for magic wand arbitrary selection
}

export type CanvasUnit = 'px' | 'mm' | 'cm' | 'm';

export interface StudioArtboardConfig {
  id: string;
  name: string;
  aspect: StudioAspect;
  width: number;
  height: number;
  dpi: number;
  unit: CanvasUnit;
  transparentBg: boolean;
  background: CartoonBackgroundConfig;
  guideGrid: ExtendedGuideMode;
  snapToGrid: boolean;
  snapToGuides: boolean;
  gridSizePx: number;
  showRulers: boolean;
  guides: CanvasGuideLine[];
  viewRotationDeg: number;
}

export interface StudioLayerTimelineState {
  layerId: string;
  offsetX: number;
  offsetY: number;
  opacity: number;
  scale: number;
  rotationDeg: number;
}

export interface ExtendedAnimationFrame extends AnimationFrameData {
  id: string;
  name?: string;
  durationMs?: number;
  layerKeyframes?: StudioLayerTimelineState[];
}

export interface ReferenceTraceConfig {
  src: string;
  opacity: number; // 10..95
  scale: number; // 0.3..1.8
  offsetX: number;
  offsetY: number;
  edgeBoost: boolean;
  visible: boolean;
  locked: boolean;
}

export interface StudioSceneSnapshot {
  version: 6;
  studioMode: '2d_cartoon' | 'house_plan_2d' | '3d_cartoon' | '3d_house';
  workspacePreset: StudioWorkspacePreset;
  artboard: StudioArtboardConfig;
  layers: StudioLayer[];
  activeLayerId: string;
  vectorObjects: StudioVectorObject[];
  imageObjects: StudioImageObject[];
  textObjects: StudioTextObject[];
  diagramNodes: StudioDiagramNode[];
  diagramConnectors: StudioDiagramConnector[];
  frames: ExtendedAnimationFrame[];
  activeFrameIndex: number;
  fps: number;
  panelLayout: ComicPanelLayout;
  hideSketchOnExport: boolean;
  speedLinesAura: boolean;
  showCornerBadge: boolean;
  cornerBadgeText: string;
  showSignature: boolean;
  signatureText: string;
  legacyLayerConfigs?: Record<LegacyLayerId, LegacyLayerConfig>;
  shapes3D: Scene3DShapeItem[];
  characters3D: Scene3DCharacterItem[];
  housePlan: HousePlanState;
  videoText: Video3DTextConfig;
  customFonts?: { name: string; dataUrl: string }[];
  referenceTrace?: ReferenceTraceConfig | null;
  postTitle: string;
  postCaption: string;
  postTagsRaw: string;
  publishBoard: 'Kijiweni' | 'Fursa' | 'Makala';
}

export interface StudioProjectMeta {
  id: string;
  title: string;
  folder: string;
  tags: string[];
  workspacePreset: StudioWorkspacePreset;
  width: number;
  height: number;
  thumbnailDataUrl?: string;
  createdAtMs: number;
  updatedAtMs: number;
  layerCount: number;
  frameCount: number;
}

export interface StudioProjectRecord extends StudioProjectMeta {
  snapshot: StudioSceneSnapshot;
}

export interface CanvasPresetSpec {
  id: string;
  labelSw: string;
  labelEn: string;
  category: 'social' | 'print' | 'screen' | 'comic';
  width: number;
  height: number;
  dpi: number;
  unit: CanvasUnit;
  aspect: StudioArtboardConfig['aspect'];
}

export const CANVAS_SIZE_PRESETS: CanvasPresetSpec[] = [
  { id: 'sq_1080', labelSw: 'Mraba (1:1)', labelEn: 'Square 1:1', category: 'social', width: 1080, height: 1080, dpi: 150, unit: 'px', aspect: '1:1' },
  { id: 'story_9_16', labelSw: 'Wima (9:16)', labelEn: 'Portrait 9:16', category: 'social', width: 1080, height: 1920, dpi: 150, unit: 'px', aspect: '9:16' },
  { id: 'yt_16_9', labelSw: 'YouTube (16:9)', labelEn: 'YouTube 16:9', category: 'screen', width: 1280, height: 720, dpi: 150, unit: 'px', aspect: 'YouTube' },
  { id: 'comic_4_5', labelSw: 'Katuni / Poster (4:5)', labelEn: 'Editorial 4:5', category: 'comic', width: 960, height: 1200, dpi: 300, unit: 'px', aspect: '4:5' },
  { id: 'landscape_4_3', labelSw: 'Mpana (4:3)', labelEn: 'Wide 4:3', category: 'comic', width: 1200, height: 900, dpi: 300, unit: 'px', aspect: '4:3' },
  { id: 'a4_print', labelSw: 'Karatasi A4 (Print)', labelEn: 'A4 Print', category: 'print', width: 1240, height: 1754, dpi: 300, unit: 'mm', aspect: 'A4' },
  { id: 'biz_card', labelSw: 'Kadi ya Biashara', labelEn: 'Business Card', category: 'print', width: 1050, height: 600, dpi: 300, unit: 'mm', aspect: 'Card' },
  { id: 'cert_a4', labelSw: 'Cheti / Certificate', labelEn: 'Certificate', category: 'print', width: 1600, height: 1130, dpi: 300, unit: 'mm', aspect: 'Certificate' },
  { id: 'poster_hd', labelSw: 'Tangazo / Poster HD', labelEn: 'Poster Flyer', category: 'print', width: 1200, height: 1600, dpi: 300, unit: 'cm', aspect: 'Poster' },
];

export const BUILTIN_STUDIO_FONTS: { name: string; label: string; category: string }[] = [
  { name: 'Plus Jakarta Sans', label: 'Jakarta Sans (Modern)', category: 'Sans' },
  { name: 'Fraunces', label: 'Fraunces (Editorial)', category: 'Serif' },
  { name: 'Bebas Neue', label: 'Bebas Neue (Poster)', category: 'Display' },
  { name: 'Anton', label: 'Anton (Bold Headline)', category: 'Display' },
  { name: 'Oswald', label: 'Oswald (Condensed)', category: 'Display' },
  { name: 'Montserrat', label: 'Montserrat (Geometric)', category: 'Sans' },
  { name: 'Space Grotesk', label: 'Space Grotesk (Tech)', category: 'Sans' },
  { name: 'Merriweather', label: 'Merriweather (News)', category: 'Serif' },
  { name: 'Playfair Display', label: 'Playfair (Luxury)', category: 'Serif' },
  { name: 'Cormorant Garamond', label: 'Cormorant (Classic)', category: 'Serif' },
  { name: 'Cinzel', label: 'Cinzel (Certificate)', category: 'Display' },
  { name: 'Caveat', label: 'Caveat (Handwriting)', category: 'Script' },
  { name: 'Great Vibes', label: 'Great Vibes (Calligraphy)', category: 'Script' },
  { name: 'JetBrains Mono', label: 'JetBrains Mono (Code)', category: 'Mono' },
  { name: 'Comic Sans MS', label: 'Comic Sans (Cartoon)', category: 'Comic' },
];

export function createDefaultStudioLayers(): StudioLayer[] {
  return [
    {
      id: 'layer_raster_paint',
      name: 'Rangi & Picha (Raster)',
      kind: 'raster',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
    },
    {
      id: 'sketch',
      name: 'Penseli (Mwongozo)',
      kind: 'vector',
      visible: true,
      locked: false,
      opacity: 0.72,
      blendMode: 'source-over',
    },
    {
      id: 'color',
      name: 'Rangi ya Katuni',
      kind: 'vector',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'multiply',
    },
    {
      id: 'ink',
      name: 'Wino & Vector',
      kind: 'vector',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
    },
    {
      id: 'layer_text_fx',
      name: 'Maandishi & Mapovu',
      kind: 'text',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
    },
  ];
}
