import React, { useMemo, useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Brush,
  Check,
  Cloud,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileText,
  Folder,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  MessageCircle,
  Newspaper,
  Palette,
  Plus,
  RotateCw,
  Scissors,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Unlock,
  Upload,
  Wand2,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { SafeRangeSlider } from '../StudioUiPrimitives';
import { CartoonAnatomyAnd3DPanel, CartoonColoringStudioPanel } from '../CartoonStudioPanels';
import {
  BUILTIN_STUDIO_FONTS,
  BrushDynamicsSettings,
  DEFAULT_ADJUSTMENT_PARAMS,
  DiagramShapeKind,
  ExtendedGuideMode,
  ExtendedToolId,
  ReferenceTraceConfig,
  StudioArtboardConfig,
  StudioBlendMode,
  StudioDiagramConnector,
  StudioDiagramNode,
  StudioImageObject,
  StudioLayer,
  StudioTextObject,
  StudioVectorObject,
  VectorPatternKind,
} from '../../utils/studio/studioTypes';
import { STUDIO_BRUSH_PRESETS } from '../../utils/studio/brushEngine';
import { CARTOON_PROPS_CATALOG } from '../../utils/studio/cartoonPropsLibrary';
import { DIAGRAM_PALETTE_ITEMS } from '../../utils/studio/diagramEngine';
import type { AnatomyRig, CartoonTemplateId } from '../../utils/cartoonAnatomyEngine';
import type { CartoonBackgroundConfig, GradientFillSpec } from '../../utils/cartoonStrokeEngine';
import type { CartoonBubble, ComicPanelLayout } from '../../utils/studio/cartoonOverlays';
import type { CartoonCatalogEntry } from '../../utils/studio/cartoonCatalog1000';
import type { PrimaryBoard } from '../../types';

export type InspectorTabId = 'brushes' | 'layers' | 'properties' | 'cartoon' | 'diagrams' | 'publish';

const BLEND_MODES: { id: StudioBlendMode; label: string }[] = [
  { id: 'source-over', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'screen', label: 'Screen' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'darken', label: 'Darken' },
  { id: 'lighten', label: 'Lighten' },
  { id: 'color-dodge', label: 'Color Dodge' },
  { id: 'color-burn', label: 'Color Burn' },
  { id: 'soft-light', label: 'Soft Light' },
  { id: 'hard-light', label: 'Hard Light' },
  { id: 'difference', label: 'Difference' },
];

function computeHarmonies(hex: string): string[] {
  const clean = hex.replace('#', '').padEnd(6, '0').slice(0, 6);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  const hslToHex = (hue: number, sat: number, lig: number) => {
    const nh = ((hue % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * lig - 1)) * sat;
    const x = c * (1 - Math.abs(((nh / 60) % 2) - 1));
    const m = lig - c / 2;
    let rp = 0; let gp = 0; let bp = 0;
    if (nh < 60) { rp = c; gp = x; }
    else if (nh < 120) { rp = x; gp = c; }
    else if (nh < 180) { gp = c; bp = x; }
    else if (nh < 240) { gp = x; bp = c; }
    else if (nh < 300) { rp = x; bp = c; }
    else { rp = c; bp = x; }
    const toH = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
    return `#${toH(rp)}${toH(gp)}${toH(bp)}`.toUpperCase();
  };
  return [
    hslToHex(h + 180, Math.max(0.35, s), Math.max(0.25, Math.min(0.72, l))),
    hslToHex(h + 30, Math.max(0.35, s), Math.max(0.25, Math.min(0.72, l))),
    hslToHex(h - 30, Math.max(0.35, s), Math.max(0.25, Math.min(0.72, l))),
    hslToHex(h + 120, Math.max(0.35, s), Math.max(0.25, Math.min(0.72, l))),
    hslToHex(h + 240, Math.max(0.35, s), Math.max(0.25, Math.min(0.72, l))),
  ];
}

interface StudioRightInspectorProps {
  activeTab: InspectorTabId;
  onChangeTab: (t: InspectorTabId) => void;
  scrollGuardLocked: boolean;
  onToggleScrollGuard: () => void;
  tool: ExtendedToolId;
  onSelectTool: (t: ExtendedToolId) => void;
  brushColor: string;
  secondaryColor: string;
  onChangeBrushColor: (c: string) => void;
  onChangeSecondaryColor: (c: string) => void;
  brushSettings: BrushDynamicsSettings;
  onChangeBrushSettings: (patch: Partial<BrushDynamicsSettings>) => void;
  shapeGradient: GradientFillSpec | null;
  onChangeShapeGradient: (g: GradientFillSpec | null) => void;
  artboard: StudioArtboardConfig;
  onChangeArtboard: (patch: Partial<StudioArtboardConfig>) => void;
  onChangeBackground: (bg: CartoonBackgroundConfig) => void;
  layers: StudioLayer[];
  activeLayerId: string;
  onSelectLayer: (id: string) => void;
  onAddLayer: (kind: StudioLayer['kind']) => void;
  onUpdateLayer: (id: string, patch: Partial<StudioLayer>) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onMoveLayer: (id: string, dir: -1 | 1) => void;
  onClearLayer: (id: string) => void;
  // Selected Vector
  selectedVector: StudioVectorObject | null;
  vectorCount: number;
  nodeEditMode: boolean;
  onToggleNodeEdit: () => void;
  onUpdateVector: (id: string, patch: Partial<StudioVectorObject>) => void;
  onDeleteVector: (id: string) => void;
  onBooleanOp: (op: 'union' | 'subtract' | 'intersect') => void;
  onAlignVector: (align: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  // Selected Text
  selectedText: StudioTextObject | null;
  customFonts: { name: string; dataUrl: string }[];
  onAddText: (curved?: boolean) => void;
  onUpdateText: (id: string, patch: Partial<StudioTextObject>) => void;
  onDeleteText: (id: string) => void;
  onUploadCustomFont: (file: File) => void;
  // Selected Image
  selectedImage: StudioImageObject | null;
  onUpdateImage: (id: string, patch: Partial<StudioImageObject>) => void;
  onDeleteImage: (id: string) => void;
  onApplyImagePreset: (id: string, preset: NonNullable<StudioImageObject['filterPreset']>) => void;
  onClearActiveSelection: (mode: 'erase' | 'fill') => void;
  hasActiveSelection: boolean;
  // Cartoon & Anatomy
  rig: AnatomyRig | null;
  allRigsCount?: number;
  activeRigIdx?: number;
  onSelectActiveRigIdx?: (idx: number) => void;
  onDeleteActiveRig?: () => void;
  anatomySubMode: 'anatomy' | 'templates' | '3d';
  onChangeAnatomySubMode: (m: 'anatomy' | 'templates' | '3d') => void;
  onCreateOrResetRig: (id: CartoonTemplateId) => void;
  onUpdateRig: (rig: AnatomyRig, pushHist?: boolean) => void;
  onInsertCatalogEntry?: (entry: CartoonCatalogEntry, addAsExtra: boolean) => void;
  onAutoCorrectHandStrokes: () => void;
  onCapture3DPoseBlob: (blob: Blob) => void;
  onInsertCartoonProp: (propId: string, labelText?: string) => void;
  onAddBubble: (kind: 'speech' | 'thought' | 'shout' | 'banner' | 'free_text') => void;
  selectedBubble?: CartoonBubble | null;
  onUpdateBubble?: (id: string, patch: Partial<CartoonBubble>) => void;
  onDeleteBubble?: (id: string) => void;
  onAddSfxStamp: (sfx: string) => void;
  // Tracing Reference Photo + Auto-Fix
  referenceTrace?: ReferenceTraceConfig | null;
  onUploadReferenceTrace?: (file: File) => void;
  onUpdateReferenceTrace?: (patch: Partial<ReferenceTraceConfig>) => void;
  onRemoveReferenceTrace?: () => void;
  autoFixTracing?: boolean;
  onToggleAutoFixTracing?: () => void;
  // Diagrams & 3D Extrude
  selectedDiagramNode: StudioDiagramNode | null;
  onInsertDiagramNode: (kind: DiagramShapeKind) => void;
  onUpdateDiagramNode: (id: string, patch: Partial<StudioDiagramNode>) => void;
  onDeleteDiagramNode: (id: string) => void;
  onAddDiagramConnector: (dim?: boolean) => void;
  onInsertIsometricCube: () => void;
  diagramConnectors: StudioDiagramConnector[];
  // Panel layout, Sketch, Export, Publish
  panelLayout: ComicPanelLayout;
  onChangePanelLayout: (p: ComicPanelLayout) => void;
  hideSketchOnExport: boolean;
  onToggleHideSketch: (v: boolean) => void;
  exportScale: number;
  onChangeExportScale: (s: number) => void;
  exportQuality: number;
  onChangeExportQuality: (q: number) => void;
  exporting: boolean;
  onExportFormat: (fmt: 'png' | 'png_transparent' | 'jpeg' | 'webp' | 'svg' | 'pdf' | 'gif' | 'video' | 'project_json') => void;
  publishBoard: PrimaryBoard;
  onChangePublishBoard: (b: PrimaryBoard) => void;
  postTitle: string;
  onChangePostTitle: (v: string) => void;
  postCaption: string;
  onChangePostCaption: (v: string) => void;
  postTagsRaw: string;
  onChangePostTagsRaw: (v: string) => void;
  publishing: boolean;
  publishedTopicId: string | null;
  sendingToMakala: boolean;
  onPublishToPlatform: () => void;
  onShareAnywhere: () => void;
  onSendToMakala: () => void;
  onOpenPublishedTopic?: (id: string) => void;
  onSyncCloudDraft?: () => void;
  syncingCloud?: boolean;
  userSignedIn: boolean;
  onToast: (msg: string) => void;
}

export const StudioRightInspector: React.FC<StudioRightInspectorProps> = (props) => {
  const { tr } = useLanguage();
  const fontInputRef = useRef<HTMLInputElement>(null);
  const traceInputRef = useRef<HTMLInputElement>(null);
  const [propLabelText, setPropLabelText] = React.useState('MKOSOAJI');

  const activeLayer = props.layers.find((l) => l.id === props.activeLayerId) || props.layers[0];
  const harmonies = useMemo(() => computeHarmonies(props.brushColor), [props.brushColor]);

  const TABS: { id: InspectorTabId; labelSw: string; labelEn: string; icon: React.ReactNode }[] = [
    { id: 'brushes', labelSw: 'Brashi', labelEn: 'Brush', icon: <Brush className="h-3.5 w-3.5" /> },
    { id: 'layers', labelSw: 'Safu', labelEn: 'Layers', icon: <Layers className="h-3.5 w-3.5" /> },
    { id: 'properties', labelSw: 'Sifa', labelEn: 'Edit', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
    { id: 'cartoon', labelSw: 'Katuni', labelEn: 'Cartoon', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'diagrams', labelSw: 'Mchoro', labelEn: 'Diagrams', icon: <Box className="h-3.5 w-3.5" /> },
    { id: 'publish', labelSw: 'Pakua', labelEn: 'Export', icon: <Download className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
      {/* Tab Bar */}
      <div className="grid grid-cols-6 gap-1 border-b border-slate-200 bg-slate-50 p-1.5 dark:border-slate-800 dark:bg-slate-950/60">
        {TABS.map((t) => {
          const active = props.activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => props.onChangeTab(t.id)}
              className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[10px] font-extrabold transition-colors ${
                active
                  ? 'bg-[#0E2640] text-white shadow-xs dark:bg-amber-500 dark:text-slate-950'
                  : 'text-slate-600 hover:bg-white dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              {t.icon}
              <span className="truncate max-w-full">{tr(t.labelSw, t.labelEn)}</span>
            </button>
          );
        })}
      </div>

      {/* Inspector Scroll Area */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {/* 1. BRUSHES & COLOR STUDIO */}
        {props.activeTab === 'brushes' && (
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-[11px] font-extrabold uppercase text-slate-500 dark:text-slate-400">
                {tr('Aina 19 za Brashi & Kalamu', '19 Brushes & Media Tools')}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {STUDIO_BRUSH_PRESETS.map((b) => {
                  const isAct = props.tool === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        props.onSelectTool(b.id);
                        props.onChangeBrushSettings({
                          size: b.defaultSize,
                          hardness: b.defaultHardness,
                          opacity: b.defaultOpacity,
                          spacing: b.defaultSpacing,
                        });
                      }}
                      className={`min-h-[34px] rounded-lg border px-1.5 py-1 text-left text-[11px] font-bold transition-colors ${
                        isAct
                          ? 'border-[#0E2640] bg-[#0E2640] text-white dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span className="block truncate">{tr(b.labelSw, b.labelEn)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dual Color & Harmony Wheel */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold">
                    <span className="block">{tr('Rangi Kuu', 'Primary')}</span>
                    <input
                      type="color"
                      value={props.brushColor}
                      onChange={(e) => props.onChangeBrushColor(e.target.value)}
                      className="mt-0.5 h-8 w-12 cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                  <label className="text-[11px] font-bold">
                    <span className="block">{tr('Rangi 2', 'Secondary')}</span>
                    <input
                      type="color"
                      value={props.secondaryColor}
                      onChange={(e) => props.onChangeSecondaryColor(e.target.value)}
                      className="mt-0.5 h-8 w-12 cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                </div>
                <span className="font-mono text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                  {props.brushColor}
                </span>
              </div>

              <div>
                <p className="mb-1 text-[10px] font-bold uppercase text-slate-500">
                  {tr('Mlingano wa Rangi (Color Harmonies)', 'Color Harmonies')}
                </p>
                <div className="flex gap-1.5">
                  {harmonies.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => props.onChangeBrushColor(hex)}
                      title={hex}
                      className="h-6 flex-1 rounded-md border border-slate-300 transition-transform hover:scale-105"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Brush Dynamics Sliders */}
            <div className="space-y-2">
              <SafeRangeSlider
                label={tr('Ukubwa (Size)', 'Size')}
                valueText={`${props.brushSettings.size} px`}
                value={props.brushSettings.size}
                min={1}
                max={140}
                locked={props.scrollGuardLocked}
                onRequestUnlock={props.onToggleScrollGuard}
                onChange={(v) => props.onChangeBrushSettings({ size: v })}
              />
              <SafeRangeSlider
                label={tr('Uwazi (Opacity)', 'Opacity')}
                valueText={`${props.brushSettings.opacity}%`}
                value={props.brushSettings.opacity}
                min={5}
                max={100}
                locked={props.scrollGuardLocked}
                onRequestUnlock={props.onToggleScrollGuard}
                onChange={(v) => props.onChangeBrushSettings({ opacity: v })}
              />
              <SafeRangeSlider
                label={tr('Mtiririko (Flow)', 'Flow')}
                valueText={`${props.brushSettings.flow}%`}
                value={props.brushSettings.flow}
                min={10}
                max={100}
                locked={props.scrollGuardLocked}
                onRequestUnlock={props.onToggleScrollGuard}
                onChange={(v) => props.onChangeBrushSettings({ flow: v })}
              />
              <SafeRangeSlider
                label={tr('Ugumu (Hardness)', 'Hardness')}
                valueText={`${props.brushSettings.hardness}%`}
                value={props.brushSettings.hardness}
                min={0}
                max={100}
                locked={props.scrollGuardLocked}
                onRequestUnlock={props.onToggleScrollGuard}
                onChange={(v) => props.onChangeBrushSettings({ hardness: v })}
              />
              <SafeRangeSlider
                label={tr('Nafasi ya Dabs (Spacing)', 'Spacing')}
                valueText={`${props.brushSettings.spacing}%`}
                value={props.brushSettings.spacing}
                min={5}
                max={120}
                locked={props.scrollGuardLocked}
                onRequestUnlock={props.onToggleScrollGuard}
                onChange={(v) => props.onChangeBrushSettings({ spacing: v })}
              />
              <SafeRangeSlider
                label={tr('Line Stabilizer', 'Stabilization')}
                valueText={`${props.brushSettings.smoothLevel}/10`}
                value={props.brushSettings.smoothLevel}
                min={0}
                max={10}
                locked={props.scrollGuardLocked}
                onRequestUnlock={props.onToggleScrollGuard}
                onChange={(v) => props.onChangeBrushSettings({ smoothLevel: v })}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={props.brushSettings.pressureSize}
                  onChange={(e) => props.onChangeBrushSettings({ pressureSize: e.target.checked })}
                  className="h-4 w-4 accent-[#0E2640]"
                />
                <span>{tr('Mgandamizo → Size', 'Pressure Size')}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={props.brushSettings.pressureOpacity}
                  onChange={(e) => props.onChangeBrushSettings({ pressureOpacity: e.target.checked })}
                  className="h-4 w-4 accent-[#0E2640]"
                />
                <span>{tr('Mgandamizo → Opacity', 'Pressure Opacity')}</span>
              </label>
            </div>

            <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
              <p className="mb-1 text-[11px] font-bold">{tr('Kioo & Ulinganifu (Symmetry)', 'Mirror & Radial Symmetry')}</p>
              <select
                value={props.brushSettings.symmetry}
                onChange={(e) => props.onChangeBrushSettings({ symmetry: e.target.value as any })}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="none">{tr('Zima (None)', 'Off')}</option>
                <option value="horizontal">{tr('Kushoto / Kulia (Mirror H)', 'Vertical Axis (L/R)')}</option>
                <option value="vertical">{tr('Juu / Chini (Mirror V)', 'Horizontal Axis (T/B)')}</option>
                <option value="quad">{tr('Pande 4 (Quad)', 'Quad 4-Way')}</option>
                <option value="radial_6">{tr('Mandala 6-Fold', 'Radial 6-Fold')}</option>
                <option value="radial_8">{tr('Mandala 8-Fold', 'Radial 8-Fold')}</option>
              </select>
            </div>

            <CartoonColoringStudioPanel
              rig={props.rig}
              scrollGuardLocked={props.scrollGuardLocked}
              onToggleScrollGuard={props.onToggleScrollGuard}
              onUpdateRig={props.onUpdateRig}
              shapeGradient={props.shapeGradient}
              onChangeShapeGradient={props.onChangeShapeGradient}
              background={props.artboard.background}
              onChangeBackground={props.onChangeBackground}
              onSelectBrushColor={props.onChangeBrushColor}
            />
          </div>
        )}

        {/* 2. PROFESSIONAL LAYER SYSTEM */}
        {props.activeTab === 'layers' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => props.onAddLayer('raster')}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0E2640] px-2.5 text-[11px] font-extrabold text-white hover:bg-[#163A5F]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr('Safu ya Rangi (Raster)', '+ Paint Layer')}</span>
              </button>
              <button
                type="button"
                onClick={() => props.onAddLayer('vector')}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr('Vector', '+ Vector')}</span>
              </button>
              <button
                type="button"
                onClick={() => props.onAddLayer('adjustment')}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-950"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{tr('Marekebisho (FX)', '+ Adjustment')}</span>
              </button>
              <button
                type="button"
                onClick={() => props.onAddLayer('group')}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800"
              >
                <Folder className="h-3.5 w-3.5" />
                <span>{tr('Folda', '+ Group')}</span>
              </button>
            </div>

            {/* Layer List (topmost drawn last -> listed first for pro layer UX!) */}
            <div className="space-y-1.5">
              {[...props.layers].reverse().map((layer) => {
                const isAct = layer.id === props.activeLayerId;
                return (
                  <div
                    key={layer.id}
                    className={`rounded-xl border p-2 transition-colors ${
                      isAct
                        ? 'border-[#0E2640] bg-sky-50/75 dark:border-amber-400 dark:bg-slate-800'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => props.onSelectLayer(layer.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-extrabold">{layer.name}</p>
                        <p className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                          {layer.kind} · {layer.blendMode} · {Math.round(layer.opacity * 100)}%
                          {layer.hasMask ? ' · Mask' : ''}
                          {layer.clippedToBelow ? ' · Clip' : ''}
                        </p>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => props.onMoveLayer(layer.id, 1)}
                          title={tr('Pandisha Juu', 'Move Up')}
                          className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 dark:border-slate-700"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onMoveLayer(layer.id, -1)}
                          title={tr('Shusha Chini', 'Move Down')}
                          className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 dark:border-slate-700"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onUpdateLayer(layer.id, { visible: !layer.visible })}
                          className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 dark:border-slate-700"
                        >
                          {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-rose-500" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onUpdateLayer(layer.id, { locked: !layer.locked })}
                          className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 dark:border-slate-700"
                        >
                          {layer.locked ? <Lock className="h-3.5 w-3.5 text-amber-500" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Layer Controls */}
            {activeLayer && (
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={activeLayer.name}
                    onChange={(e) => props.onUpdateLayer(activeLayer.id, { name: e.target.value })}
                    className="h-8 flex-1 rounded border border-slate-300 bg-white px-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => props.onDuplicateLayer(activeLayer.id)}
                    title={tr('Nakili Safu', 'Duplicate Layer')}
                    className="flex h-8 w-8 items-center justify-center rounded border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onClearLayer(activeLayer.id)}
                    title={tr('Safisha Safu', 'Clear Layer')}
                    className="flex h-8 w-8 items-center justify-center rounded border border-slate-300 bg-white text-amber-700 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                  </button>
                  {props.layers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => props.onDeleteLayer(activeLayer.id)}
                      title={tr('Futa Safu', 'Delete Layer')}
                      className="flex h-8 w-8 items-center justify-center rounded border border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-bold">
                    {tr('Blend Mode', 'Blend Mode')}
                    <select
                      value={activeLayer.blendMode}
                      onChange={(e) => props.onUpdateLayer(activeLayer.id, { blendMode: e.target.value as StudioBlendMode })}
                      className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                    >
                      {BLEND_MODES.map((bm) => (
                        <option key={bm.id} value={bm.id}>{bm.label}</option>
                      ))}
                    </select>
                  </label>
                  <div className="flex flex-col justify-end gap-1">
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold">
                      <input
                        type="checkbox"
                        checked={Boolean(activeLayer.hasMask)}
                        onChange={(e) => props.onUpdateLayer(activeLayer.id, { hasMask: e.target.checked, maskEnabled: e.target.checked })}
                        className="h-3.5 w-3.5 accent-[#0E2640]"
                      />
                      <span>{tr('Layer Mask', 'Layer Mask')}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold">
                      <input
                        type="checkbox"
                        checked={Boolean(activeLayer.clippedToBelow)}
                        onChange={(e) => props.onUpdateLayer(activeLayer.id, { clippedToBelow: e.target.checked })}
                        className="h-3.5 w-3.5 accent-[#0E2640]"
                      />
                      <span>{tr('Clipping Mask', 'Clipping Mask')}</span>
                    </label>
                  </div>
                </div>

                <SafeRangeSlider
                  label={tr('Uwazi wa Safu (Layer Opacity)', 'Layer Opacity')}
                  valueText={`${Math.round(activeLayer.opacity * 100)}%`}
                  value={Math.round(activeLayer.opacity * 100)}
                  min={0}
                  max={100}
                  locked={props.scrollGuardLocked}
                  onRequestUnlock={props.onToggleScrollGuard}
                  onChange={(v) => props.onUpdateLayer(activeLayer.id, { opacity: v / 100 })}
                />

                {activeLayer.kind === 'adjustment' && (
                  <div className="space-y-2 border-t border-slate-200 pt-2 dark:border-slate-800">
                    <p className="text-[11px] font-extrabold text-amber-700 dark:text-amber-400">
                      {tr('Marekebisho ya Rangi (Non-Destructive)', 'Non-Destructive Adjustments')}
                    </p>
                    {(() => {
                      const adj = activeLayer.adjustment || DEFAULT_ADJUSTMENT_PARAMS;
                      const upd = (p: Partial<typeof adj>) =>
                        props.onUpdateLayer(activeLayer.id, { adjustment: { ...adj, ...p } });
                      return (
                        <>
                          <SafeRangeSlider label="Brightness" valueText={`${adj.brightness}`} value={adj.brightness} min={-80} max={80} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => upd({ brightness: v })} />
                          <SafeRangeSlider label="Contrast" valueText={`${adj.contrast}`} value={adj.contrast} min={-80} max={80} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => upd({ contrast: v })} />
                          <SafeRangeSlider label="Saturation" valueText={`${adj.saturation}`} value={adj.saturation} min={-100} max={100} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => upd({ saturation: v })} />
                          <SafeRangeSlider label="Temperature" valueText={`${adj.temperature}`} value={adj.temperature} min={-100} max={100} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => upd({ temperature: v })} />
                          <SafeRangeSlider label="Vignette" valueText={`${adj.vignette}%`} value={adj.vignette} min={0} max={100} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => upd({ vignette: v })} />
                          <SafeRangeSlider label="Grayscale" valueText={`${adj.grayscale}%`} value={adj.grayscale} min={0} max={100} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => upd({ grayscale: v })} />
                          <div className="flex gap-2">
                            <button type="button" onClick={() => upd({ invert: !adj.invert })} className={`rounded px-2 py-1 text-[11px] font-bold ${adj.invert ? 'bg-[#0E2640] text-white' : 'border border-slate-300'}`}>
                              Invert
                            </button>
                            <button type="button" onClick={() => upd({ posterizeLevels: adj.posterizeLevels > 0 ? 0 : 5 })} className={`rounded px-2 py-1 text-[11px] font-bold ${adj.posterizeLevels > 0 ? 'bg-[#0E2640] text-white' : 'border border-slate-300'}`}>
                              Posterize ({adj.posterizeLevels || 'Off'})
                            </button>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. CONTEXTUAL OBJECT INSPECTOR (VECTOR / TEXT / PHOTO / SELECTION) */}
        {props.activeTab === 'properties' && (
          <div className="space-y-3">
            {/* Quick Insert Text / Selection Bar */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => props.onAddText(false)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0E2640] px-2.5 text-xs font-extrabold text-white"
              >
                <Type className="h-3.5 w-3.5" />
                <span>{tr('+ Maandishi', '+ Add Text')}</span>
              </button>
              <button
                type="button"
                onClick={() => props.onAddText(true)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                <span>{tr('+ Mviringo (Curved)', '+ Curved Text')}</span>
              </button>
              <button
                type="button"
                onClick={() => fontInputRef.current?.click()}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{tr('Font', '+ Font')}</span>
              </button>
              <input
                ref={fontInputRef}
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) props.onUploadCustomFont(f);
                  e.target.value = '';
                }}
              />
            </div>

            {props.hasActiveSelection && (
              <div className="space-y-2 rounded-xl border border-sky-300 bg-sky-50 p-2.5 dark:border-sky-800 dark:bg-sky-950/40">
                <p className="text-xs font-extrabold text-sky-900 dark:text-sky-200">
                  {tr('Eneo Lililochaguliwa (Selection Actions)', 'Active Selection Actions')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => props.onClearActiveSelection('erase')}
                    className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white"
                  >
                    {tr('Futa Background / Eneo', 'Erase / Remove BG')}
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onClearActiveSelection('fill')}
                    className="rounded-lg bg-[#0E2640] px-2.5 py-1.5 text-xs font-bold text-white"
                  >
                    {tr('Jaza Rangi Eneo', 'Fill Selection')}
                  </button>
                </div>
              </div>
            )}

            {/* Selected Vector Inspector */}
            {props.selectedVector && (
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold">{props.selectedVector.name}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={props.onToggleNodeEdit}
                      className={`rounded px-2 py-1 text-[11px] font-bold ${
                        props.nodeEditMode ? 'bg-[#0E2640] text-white' : 'border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800'
                      }`}
                    >
                      {tr('Hariri Nodi', 'Nodes')}
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onDeleteVector(props.selectedVector!.id)}
                      className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-bold">
                    {tr('Aina ya Ndani (Fill)', 'Fill Type')}
                    <select
                      value={props.selectedVector.fillType}
                      onChange={(e) => {
                        const ft = e.target.value as StudioVectorObject['fillType'];
                        props.onUpdateVector(props.selectedVector!.id, {
                          fillType: ft,
                          fillGradient: props.selectedVector!.fillGradient || { from: props.brushColor, to: props.secondaryColor, angleDeg: 45 },
                        });
                      }}
                      className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="none">None</option>
                      <option value="solid">Solid Color</option>
                      <option value="linear">Linear Gradient</option>
                      <option value="radial">Radial Gradient</option>
                      <option value="pattern">Pattern (Dots/Stripes)</option>
                    </select>
                  </label>
                  <label className="text-[11px] font-bold">
                    {tr('Rangi ya Ndani', 'Fill Color')}
                    <input
                      type="color"
                      value={props.selectedVector.fillColor === 'transparent' ? '#38BDF8' : props.selectedVector.fillColor}
                      onChange={(e) => props.onUpdateVector(props.selectedVector!.id, { fillColor: e.target.value })}
                      className="mt-1 block h-8 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                </div>

                {props.selectedVector.fillType === 'pattern' && (
                  <label className="block text-[11px] font-bold">
                    Pattern Style
                    <select
                      value={props.selectedVector.patternKind || 'dots'}
                      onChange={(e) => props.onUpdateVector(props.selectedVector!.id, { patternKind: e.target.value as VectorPatternKind })}
                      className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="dots">Dots / Halftone</option>
                      <option value="stripes">Diagonal Stripes</option>
                      <option value="crosshatch">Crosshatch</option>
                      <option value="checker">Checkerboard</option>
                    </select>
                  </label>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-bold">
                    {tr('Rangi ya Mstari', 'Stroke Color')}
                    <input
                      type="color"
                      value={props.selectedVector.strokeColor === 'transparent' ? '#0F172A' : props.selectedVector.strokeColor}
                      onChange={(e) => props.onUpdateVector(props.selectedVector!.id, { strokeColor: e.target.value })}
                      className="mt-1 block h-8 w-full cursor-pointer rounded border border-slate-300"
                    />
                  </label>
                  <label className="text-[11px] font-bold">
                    {tr('Unene wa Mstari', 'Stroke Width')}
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={props.selectedVector.strokeWidth}
                      onChange={(e) => props.onUpdateVector(props.selectedVector!.id, { strokeWidth: Number(e.target.value) })}
                      className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>
                </div>

                <SafeRangeSlider
                  label={tr('Mzunguko (Rotation)', 'Rotation')}
                  valueText={`${Math.round(props.selectedVector.rotationDeg)}°`}
                  value={props.selectedVector.rotationDeg}
                  min={-180}
                  max={180}
                  locked={props.scrollGuardLocked}
                  onRequestUnlock={props.onToggleScrollGuard}
                  onChange={(v) => props.onUpdateVector(props.selectedVector!.id, { rotationDeg: v })}
                />

                {/* 3D Extrude for Vector Shape */}
                <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-800">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={Boolean(props.selectedVector.extrude3D?.enabled)}
                      onChange={(e) =>
                        props.onUpdateVector(props.selectedVector!.id, {
                          extrude3D: {
                            enabled: e.target.checked,
                            depthPx: props.selectedVector!.extrude3D?.depthPx ?? 14,
                            angleDeg: props.selectedVector!.extrude3D?.angleDeg ?? 45,
                            sideColor: props.selectedVector!.extrude3D?.sideColor ?? '#1E293B',
                            shadowBlur: 12,
                            shadowOpacity: 0.35,
                          },
                        })
                      }
                      className="h-4 w-4 accent-[#0E2640]"
                    />
                    <span>{tr('3D Extrude & Kivuli', '3D Extrude Depth & Shadow')}</span>
                  </label>
                  {props.selectedVector.extrude3D?.enabled && (
                    <SafeRangeSlider
                      label={tr('Urefu wa 3D (Depth)', '3D Depth')}
                      valueText={`${props.selectedVector.extrude3D.depthPx} px`}
                      value={props.selectedVector.extrude3D.depthPx}
                      min={2}
                      max={40}
                      locked={props.scrollGuardLocked}
                      onRequestUnlock={props.onToggleScrollGuard}
                      onChange={(v) =>
                        props.onUpdateVector(props.selectedVector!.id, {
                          extrude3D: { ...props.selectedVector!.extrude3D!, depthPx: v },
                        })
                      }
                    />
                  )}
                </div>

                {/* Align & Boolean Ops */}
                <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-500">{tr('Pangilia (Align Canvas)', 'Align to Canvas')}</p>
                  <div className="grid grid-cols-6 gap-1">
                    {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((al) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => props.onAlignVector(al)}
                        className="rounded border border-slate-300 bg-white py-1 text-[10px] font-bold uppercase dark:border-slate-700 dark:bg-slate-800"
                      >
                        {al[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {props.vectorCount >= 2 && (
                  <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-800">
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      {tr('Boolean Shapes (Na Umbo la Nyuma)', 'Boolean Ops (vs Prev Shape)')}
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button type="button" onClick={() => props.onBooleanOp('union')} className="rounded bg-[#0E2640] py-1 text-[11px] font-bold text-white">Union</button>
                      <button type="button" onClick={() => props.onBooleanOp('subtract')} className="rounded bg-amber-600 py-1 text-[11px] font-bold text-white">Subtract</button>
                      <button type="button" onClick={() => props.onBooleanOp('intersect')} className="rounded bg-sky-700 py-1 text-[11px] font-bold text-white">Intersect</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Selected Typography Inspector */}
            {props.selectedText && (
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold">{tr('Mhariri wa Maandishi', 'Typography Studio')}</span>
                  <button
                    type="button"
                    onClick={() => props.onDeleteText(props.selectedText!.id)}
                    className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={props.selectedText.text}
                  onChange={(e) => props.onUpdateText(props.selectedText!.id, { text: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-bold">
                    Font
                    <select
                      value={props.selectedText.fontFamily}
                      onChange={(e) => props.onUpdateText(props.selectedText!.id, { fontFamily: e.target.value })}
                      className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      {props.customFonts.map((cf) => (
                        <option key={cf.name} value={cf.name}>★ {cf.name}</option>
                      ))}
                      {BUILTIN_STUDIO_FONTS.map((f) => (
                        <option key={f.name} value={f.name}>{f.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] font-bold">
                    {tr('Mkondo (Path)', 'Text Path')}
                    <select
                      value={props.selectedText.pathMode}
                      onChange={(e) => props.onUpdateText(props.selectedText!.id, { pathMode: e.target.value as any })}
                      className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="straight">Straight</option>
                      <option value="arc_up">Arc Up ⌒</option>
                      <option value="arc_down">Arc Down ⌣</option>
                      <option value="wave">Wave ~</option>
                      <option value="circle">Circle ○</option>
                    </select>
                  </label>
                </div>

                <SafeRangeSlider label={tr('Ukubwa (Font Size)', 'Font Size')} valueText={`${props.selectedText.fontSize}px`} value={props.selectedText.fontSize} min={12} max={140} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => props.onUpdateText(props.selectedText!.id, { fontSize: v })} />
                <SafeRangeSlider label={tr('Nafasi ya Herufi', 'Letter Spacing')} valueText={`${props.selectedText.letterSpacing}px`} value={props.selectedText.letterSpacing} min={-4} max={24} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => props.onUpdateText(props.selectedText!.id, { letterSpacing: v })} />
                <SafeRangeSlider label={tr('3D Text Extrude', '3D Depth')} valueText={`${props.selectedText.extrudeDepth}px`} value={props.selectedText.extrudeDepth} min={0} max={24} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => props.onUpdateText(props.selectedText!.id, { extrudeDepth: v })} />

                <div className="grid grid-cols-3 gap-2">
                  <label className="text-[11px] font-bold">
                    Color
                    <input type="color" value={props.selectedText.color} onChange={(e) => props.onUpdateText(props.selectedText!.id, { color: e.target.value })} className="mt-1 block h-7 w-full rounded border border-slate-300" />
                  </label>
                  <label className="text-[11px] font-bold">
                    Outline
                    <input type="color" value={props.selectedText.strokeColor} onChange={(e) => props.onUpdateText(props.selectedText!.id, { strokeColor: e.target.value })} className="mt-1 block h-7 w-full rounded border border-slate-300" />
                  </label>
                  <label className="text-[11px] font-bold">
                    Stroke W
                    <input type="number" min={0} max={16} value={props.selectedText.strokeWidth} onChange={(e) => props.onUpdateText(props.selectedText!.id, { strokeWidth: Number(e.target.value) })} className="mt-1 h-7 w-full rounded border border-slate-300 px-1.5 text-xs dark:border-slate-700 dark:bg-slate-900" />
                  </label>
                </div>
              </div>
            )}

            {/* Selected Photo / Image Inspector */}
            {props.selectedImage && (
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-xs font-extrabold">
                    <ImageIcon className="h-3.5 w-3.5" />
                    {props.selectedImage.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => props.onDeleteImage(props.selectedImage!.id)}
                    className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {(['none', 'vivid', 'mono', 'noir', 'vintage', 'warm', 'cool', 'comic'] as const).map((pr) => (
                    <button
                      key={pr}
                      type="button"
                      onClick={() => props.onApplyImagePreset(props.selectedImage!.id, pr)}
                      className={`rounded py-1 text-[10px] font-bold uppercase ${
                        props.selectedImage!.filterPreset === pr
                          ? 'bg-[#0E2640] text-white'
                          : 'border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800'
                      }`}
                    >
                      {pr}
                    </button>
                  ))}
                </div>

                <SafeRangeSlider label="Brightness" valueText={`${props.selectedImage.adjustments.brightness}`} value={props.selectedImage.adjustments.brightness} min={-70} max={70} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => props.onUpdateImage(props.selectedImage!.id, { adjustments: { ...props.selectedImage!.adjustments, brightness: v } })} />
                <SafeRangeSlider label="Contrast" valueText={`${props.selectedImage.adjustments.contrast}`} value={props.selectedImage.adjustments.contrast} min={-70} max={70} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => props.onUpdateImage(props.selectedImage!.id, { adjustments: { ...props.selectedImage!.adjustments, contrast: v } })} />
                <SafeRangeSlider label="Saturation" valueText={`${props.selectedImage.adjustments.saturation}`} value={props.selectedImage.adjustments.saturation} min={-100} max={100} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => props.onUpdateImage(props.selectedImage!.id, { adjustments: { ...props.selectedImage!.adjustments, saturation: v } })} />
                <SafeRangeSlider label="Blur" valueText={`${props.selectedImage.adjustments.blurPx}px`} value={props.selectedImage.adjustments.blurPx} min={0} max={18} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => props.onUpdateImage(props.selectedImage!.id, { adjustments: { ...props.selectedImage!.adjustments, blurPx: v } })} />
                <SafeRangeSlider label="Rotation" valueText={`${Math.round(props.selectedImage.rotationDeg)}°`} value={props.selectedImage.rotationDeg} min={-180} max={180} locked={props.scrollGuardLocked} onRequestUnlock={props.onToggleScrollGuard} onChange={(v) => props.onUpdateImage(props.selectedImage!.id, { rotationDeg: v })} />

                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => props.onUpdateImage(props.selectedImage!.id, { flipX: !props.selectedImage!.flipX })} className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800">Flip H</button>
                  <button type="button" onClick={() => props.onUpdateImage(props.selectedImage!.id, { flipY: !props.selectedImage!.flipY })} className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800">Flip V</button>
                  <button type="button" onClick={() => props.onSelectTool('magic_wand')} className="rounded bg-sky-700 px-2 py-1 text-[11px] font-bold text-white">
                    {tr('Ondoa BG (Wand)', 'Remove BG Wand')}
                  </button>
                </div>
              </div>
            )}

            {!props.selectedVector && !props.selectedText && !props.selectedImage && !props.hasActiveSelection && (
              <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {tr(
                  'Chagua kitu chochote (Umbo la Vector, Maandishi, au Picha) ukitumia kifaa cha "Chagua" ili kuhariri sifa zake hapa.',
                  'Select any Vector Shape, Text, or Image with the Select tool to customize its properties here.'
                )}
              </p>
            )}
          </div>
        )}

        {/* 4. CARTOON STUDIO, 1080+ CATALOG, TRACING PHOTO & PROPS */}
        {props.activeTab === 'cartoon' && (
          <div className="space-y-3">
            {/* Reference Photo Tracing + Auto-Fix Panel */}
            <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50/75 p-2.5 dark:border-amber-700 dark:bg-amber-950/40">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-950 dark:text-amber-200">
                  {tr('Picha ya Mfano (Kuigilizia) + Auto-Fix', 'Tracing Reference + Auto-Fix')}
                </span>
                <input
                  ref={traceInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f && props.onUploadReferenceTrace) props.onUploadReferenceTrace(f);
                    e.target.value = '';
                  }}
                />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => traceInputRef.current?.click()}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-[#0E2640] px-2.5 text-[11px] font-bold text-white"
                  >
                    <Upload className="h-3 w-3" />
                    <span>{props.referenceTrace ? tr('Badili Picha', 'Replace') : tr('Pakia Picha', 'Load Photo')}</span>
                  </button>
                  {props.referenceTrace && props.onRemoveReferenceTrace && (
                    <button
                      type="button"
                      onClick={props.onRemoveReferenceTrace}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-rose-600 px-2 text-[11px] font-bold text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{tr('Ondoa Picha', 'Remove')}</span>
                    </button>
                  )}
                </div>
              </div>

              {props.onToggleAutoFixTracing && (
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                  <span>{tr('Auto-Fix: Lainisha Mistari Unapochora', 'Auto-Fix Hand Tracing Jitter')}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(props.autoFixTracing)}
                    onChange={props.onToggleAutoFixTracing}
                    className="h-4 w-4 rounded accent-[#0E2640]"
                  />
                </label>
              )}

              {props.referenceTrace && props.onUpdateReferenceTrace && (
                <div className="space-y-1.5 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <SafeRangeSlider
                      label={tr('Uwazi (Opacity)', 'Opacity')}
                      valueText={`${props.referenceTrace.opacity}%`}
                      value={props.referenceTrace.opacity}
                      min={10}
                      max={90}
                      locked={props.scrollGuardLocked}
                      onRequestUnlock={props.onToggleScrollGuard}
                      onChange={(v) => props.onUpdateReferenceTrace?.({ opacity: v })}
                    />
                    <SafeRangeSlider
                      label={tr('Ukubwa (Scale)', 'Scale')}
                      valueText={`${Math.round(props.referenceTrace.scale * 100)}%`}
                      value={Math.round(props.referenceTrace.scale * 100)}
                      min={40}
                      max={160}
                      locked={props.scrollGuardLocked}
                      onRequestUnlock={props.onToggleScrollGuard}
                      onChange={(v) => props.onUpdateReferenceTrace?.({ scale: v / 100 })}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={props.referenceTrace.edgeBoost}
                        onChange={(e) => props.onUpdateReferenceTrace?.({ edgeBoost: e.target.checked })}
                        className="h-3.5 w-3.5 accent-[#0E2640]"
                      />
                      <span>{tr('Onesha Mistari Tu (Trace Mode)', 'Sketch Edge Boost')}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={props.referenceTrace.visible}
                        onChange={(e) => props.onUpdateReferenceTrace?.({ visible: e.target.checked })}
                        className="h-3.5 w-3.5 accent-[#0E2640]"
                      />
                      <span>{tr('Onyesha', 'Visible')}</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Active Multi-Character Switcher & Delete */}
            {(props.allRigsCount ?? 0) > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
                    {tr('Mhusika:', 'Character:')}
                  </span>
                  {Array.from({ length: props.allRigsCount || 1 }, (_, i) => i - 1).map((rIdx) => (
                    <button
                      key={rIdx}
                      type="button"
                      onClick={() => props.onSelectActiveRigIdx?.(rIdx)}
                      className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                        (props.activeRigIdx ?? -1) === rIdx
                          ? 'bg-[#0E2640] text-white'
                          : 'border border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      #{rIdx + 2}
                    </button>
                  ))}
                </div>
                {props.onDeleteActiveRig && (
                  <button
                    type="button"
                    onClick={props.onDeleteActiveRig}
                    className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-1 text-[10px] font-bold text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{tr('Futa Mhusika', 'Delete Rig')}</span>
                  </button>
                )}
              </div>
            )}

            {/* Selected Speech Bubble Text Editor */}
            {props.selectedBubble && props.onUpdateBubble && (
              <div className="space-y-1.5 rounded-xl border border-sky-300 bg-sky-50 p-2.5 dark:border-sky-800 dark:bg-sky-950/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-sky-950 dark:text-sky-200">
                    {tr('Hariri Maneno ya Povu', 'Edit Speech Bubble Text')}
                  </span>
                  {props.onDeleteBubble && (
                    <button
                      type="button"
                      onClick={() => props.onDeleteBubble?.(props.selectedBubble!.id)}
                      className="text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={props.selectedBubble.text}
                  onChange={(e) => props.onUpdateBubble?.(props.selectedBubble!.id, { text: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
                  <select
                    value={props.selectedBubble.kind}
                    onChange={(e) => props.onUpdateBubble?.(props.selectedBubble!.id, { kind: e.target.value as any })}
                    className="h-7 rounded border border-slate-300 bg-white px-1 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="speech">Speech</option>
                    <option value="thought">Thought</option>
                    <option value="shout">Shout!</option>
                    <option value="banner">Banner</option>
                    <option value="free_text">Plain Text</option>
                  </select>
                  <select
                    value={props.selectedBubble.tailSide}
                    onChange={(e) => props.onUpdateBubble?.(props.selectedBubble!.id, { tailSide: e.target.value as any })}
                    className="h-7 rounded border border-slate-300 bg-white px-1 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="left">Mkia Kushoto</option>
                    <option value="right">Mkia Kulia</option>
                  </select>
                  <input
                    type="number"
                    min={14}
                    max={64}
                    value={props.selectedBubble.fontSize}
                    onChange={(e) => props.onUpdateBubble?.(props.selectedBubble!.id, { fontSize: Number(e.target.value) })}
                    className="h-7 rounded border border-slate-300 bg-white px-1.5 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>
            )}

            <CartoonAnatomyAnd3DPanel
              rig={props.rig}
              scrollGuardLocked={props.scrollGuardLocked}
              onToggleScrollGuard={props.onToggleScrollGuard}
              onCreateOrResetRig={props.onCreateOrResetRig}
              onUpdateRig={props.onUpdateRig}
              onToggleRigVisible={() => {
                if (props.rig) props.onUpdateRig({ ...props.rig, visible: !props.rig.visible }, true);
              }}
              onAutoCorrectHandStrokes={props.onAutoCorrectHandStrokes}
              onCapture3DPoseBlob={props.onCapture3DPoseBlob}
              onInsertCatalogEntry={props.onInsertCatalogEntry}
              onToast={props.onToast}
              activeSubMode={props.anatomySubMode}
              onChangeSubMode={props.onChangeAnatomySubMode}
            />

            {/* Props Library */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-xs font-extrabold">{tr('Vifaa vya Katuni (Satire & Comic Props)', 'Cartoon Props & Accessories')}</p>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={propLabelText}
                  onChange={(e) => setPropLabelText(e.target.value)}
                  placeholder="MKOSOAJI / CHAWA"
                  className="h-8 flex-1 rounded border border-slate-300 bg-white px-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => props.onInsertCartoonProp('satire_banner_label', propLabelText)}
                  className="rounded-lg bg-red-600 px-2.5 text-xs font-extrabold text-white"
                >
                  + Kibao
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CARTOON_PROPS_CATALOG.filter((p) => p.id !== 'satire_banner_label').map((prop) => (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => props.onInsertCartoonProp(prop.id)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left text-[11px] font-bold hover:border-[#0E2640] dark:border-slate-700 dark:bg-slate-800"
                  >
                    + {tr(prop.labelSw, prop.labelEn)}
                  </button>
                ))}
              </div>
            </div>

            {/* Speech Bubbles & Comic Panels */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="flex items-center gap-1.5 text-xs font-extrabold">
                <MessageCircle className="h-3.5 w-3.5 text-sky-600" />
                {tr('Mapovu ya Maneno & Paneli', 'Speech Bubbles & Comic Panels')}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                <button type="button" onClick={() => props.onAddBubble('speech')} className="rounded border border-slate-300 bg-white py-1.5 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800">+ Mazungumzo</button>
                <button type="button" onClick={() => props.onAddBubble('thought')} className="rounded border border-slate-300 bg-white py-1.5 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800">+ Wazo</button>
                <button type="button" onClick={() => props.onAddBubble('shout')} className="rounded border border-slate-300 bg-white py-1.5 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800">+ Mlipuko</button>
              </div>
              <div className="flex flex-wrap gap-1">
                {['POW!', 'BOOM!', 'HAHA!', 'ZAP!', 'EUREKA!'].map((sfx) => (
                  <button key={sfx} type="button" onClick={() => props.onAddSfxStamp(sfx)} className="rounded border border-amber-400 bg-amber-100 px-2 py-0.5 text-[10px] font-black text-red-700">
                    {sfx}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1 pt-1">
                {(['single', 'two_cols', 'three_strip', 'four_grid'] as const).map((pl) => (
                  <button
                    key={pl}
                    type="button"
                    onClick={() => props.onChangePanelLayout(pl)}
                    className={`rounded py-1 text-[10px] font-bold ${
                      props.panelLayout === pl ? 'bg-[#0E2640] text-white' : 'bg-white border border-slate-200 dark:border-slate-700 dark:bg-slate-800'
                    }`}
                  >
                    {pl === 'single' ? '1-Panel' : pl === 'two_cols' ? '2-Cols' : pl === 'three_strip' ? '3-Strip' : '2×2 Grid'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 5. DIAGRAMS, TECHNICAL DRAWING & 3D GUIDES */}
        {props.activeTab === 'diagrams' && (
          <div className="space-y-3">
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-xs font-extrabold">{tr('Vipengele vya Mchoro & Uhandisi', 'Diagrams, Circuits & Tech Shapes')}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {DIAGRAM_PALETTE_ITEMS.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => props.onInsertDiagramNode(item.kind)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left text-[11px] font-bold hover:border-[#0E2640] dark:border-slate-700 dark:bg-slate-800"
                  >
                    + {tr(item.labelSw, item.labelEn)}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 border-t border-slate-200 pt-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => props.onAddDiagramConnector(false)}
                  className="rounded-lg bg-[#0E2640] px-2.5 py-1.5 text-[11px] font-bold text-white"
                >
                  + {tr('Kiunganishi (Connector)', 'Smart Connector')}
                </button>
                <button
                  type="button"
                  onClick={() => props.onAddDiagramConnector(true)}
                  className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white"
                >
                  + {tr('Mstari wa Kipimo', 'Dimension Line')}
                </button>
                <button
                  type="button"
                  onClick={props.onInsertIsometricCube}
                  className="rounded-lg border border-sky-600 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-900"
                >
                  + {tr('Mchemraba 3D (Iso Cube)', 'Isometric Cube')}
                </button>
              </div>
            </div>

            {props.selectedDiagramNode && (
              <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/70 p-2.5 dark:border-sky-800 dark:bg-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold">{tr('Hariri Kipengele cha Mchoro', 'Edit Diagram Node')}</span>
                  <button
                    type="button"
                    onClick={() => props.onDeleteDiagramNode(props.selectedDiagramNode!.id)}
                    className="text-xs font-bold text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={props.selectedDiagramNode.title}
                  onChange={(e) => props.onUpdateDiagramNode(props.selectedDiagramNode!.id, { title: e.target.value })}
                  className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  type="text"
                  value={props.selectedDiagramNode.subtitle || ''}
                  placeholder={tr('Maelezo madogo...', 'Subtitle...')}
                  onChange={(e) => props.onUpdateDiagramNode(props.selectedDiagramNode!.id, { subtitle: e.target.value })}
                  className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            )}

            {/* Perspective, Isometric & Precision Grids */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-xs font-extrabold">{tr('Miongozo, Perspective & Isometric Grids', 'Perspective, Isometric & Snapping')}</p>
              <select
                value={props.artboard.guideGrid}
                onChange={(e) => props.onChangeArtboard({ guideGrid: e.target.value as ExtendedGuideMode })}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="none">Guide: Off</option>
                <option value="ruled">Precision Grid</option>
                <option value="iso_grid">Isometric 30° Grid</option>
                <option value="persp_1pt">1-Point Perspective</option>
                <option value="persp_2pt">2-Point Perspective</option>
                <option value="thirds">Rule of Thirds (3×3)</option>
                <option value="golden_ratio">Golden Ratio (φ)</option>
                <option value="face_head">Cartoon Head Guide</option>
              </select>

              <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={props.artboard.snapToGrid}
                    onChange={(e) => props.onChangeArtboard({ snapToGrid: e.target.checked })}
                    className="h-4 w-4 accent-[#0E2640]"
                  />
                  <span>Snap to Grid</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={props.artboard.showRulers}
                    onChange={(e) => props.onChangeArtboard({ showRulers: e.target.checked })}
                    className="h-4 w-4 accent-[#0E2640]"
                  />
                  <span>{tr('Rula (Rulers)', 'Show Rulers')}</span>
                </label>
              </div>

              <SafeRangeSlider
                label={tr('Mzunguko wa Karatasi', 'Canvas View Rotate')}
                valueText={`${props.artboard.viewRotationDeg}°`}
                value={props.artboard.viewRotationDeg}
                min={-45}
                max={45}
                locked={props.scrollGuardLocked}
                onRequestUnlock={props.onToggleScrollGuard}
                onChange={(v) => props.onChangeArtboard({ viewRotationDeg: v })}
              />
              <button
                type="button"
                onClick={() => props.onChangeArtboard({ viewRotationDeg: 0 })}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 dark:text-sky-400"
              >
                <RotateCw className="h-3 w-3" />
                <span>Reset Rotation (0°)</span>
              </button>
            </div>
          </div>
        )}

        {/* 6. EXPORT & PUBLISH */}
        {props.activeTab === 'publish' && (
          <div className="space-y-3">
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-xs font-extrabold">{tr('Pakua Faili za Kitaalamu (Export)', 'Professional Multi-Format Export')}</p>

              <div className="grid grid-cols-2 gap-2 text-[11px] font-bold">
                <label>
                  {tr('Kiwango (Scale)', 'Scale')}
                  <select
                    value={props.exportScale}
                    onChange={(e) => props.onChangeExportScale(Number(e.target.value))}
                    className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value={1}>1x ({props.artboard.width}×{props.artboard.height})</option>
                    <option value={2}>2x HD ({props.artboard.width * 2}×{props.artboard.height * 2})</option>
                    <option value={3}>3x Print</option>
                  </select>
                </label>
                <label>
                  {tr('Ubora (Quality)', 'Quality')}
                  <select
                    value={props.exportQuality}
                    onChange={(e) => props.onChangeExportQuality(Number(e.target.value))}
                    className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value={1}>100% Max</option>
                    <option value={0.92}>92% High</option>
                    <option value={0.8}>80% Compact</option>
                  </select>
                </label>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={props.hideSketchOnExport}
                  onChange={(e) => props.onToggleHideSketch(e.target.checked)}
                  className="h-4 w-4 accent-[#0E2640]"
                />
                <span>{tr('Ficha safu ya Penseli ukipakua', 'Hide Sketch Layer on Export')}</span>
              </label>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button type="button" disabled={props.exporting} onClick={() => props.onExportFormat('png')} className="min-h-[34px] rounded-lg bg-[#0E2640] px-2 text-xs font-bold text-white">PNG</button>
                <button type="button" disabled={props.exporting} onClick={() => props.onExportFormat('png_transparent')} className="min-h-[34px] rounded-lg bg-sky-700 px-2 text-xs font-bold text-white">PNG Alpha</button>
                <button type="button" disabled={props.exporting} onClick={() => props.onExportFormat('jpeg')} className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">JPEG</button>
                <button type="button" disabled={props.exporting} onClick={() => props.onExportFormat('webp')} className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">WebP</button>
                <button type="button" disabled={props.exporting} onClick={() => props.onExportFormat('svg')} className="min-h-[34px] rounded-lg border border-sky-300 bg-sky-50 px-2 text-xs font-bold text-sky-900">SVG Vector</button>
                <button type="button" disabled={props.exporting} onClick={() => props.onExportFormat('pdf')} className="flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2 text-xs font-bold text-rose-800">
                  <FileText className="h-3.5 w-3.5" /> PDF
                </button>
                <button type="button" disabled={props.exporting} onClick={() => props.onExportFormat('gif')} className="min-h-[34px] rounded-lg border border-emerald-500 bg-emerald-50 px-2 text-xs font-bold text-emerald-900">Animated GIF</button>
                <button type="button" disabled={props.exporting} onClick={() => props.onExportFormat('video')} className="min-h-[34px] rounded-lg bg-emerald-700 px-2 text-xs font-bold text-white">Video MP4/WebM</button>
              </div>

              <button
                type="button"
                onClick={() => props.onExportFormat('project_json')}
                className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
              >
                <FileJson className="h-3.5 w-3.5 text-amber-600" />
                <span>{tr('Pakua Faili ya Mradi (.malosha-studio.json)', 'Save Editable Project (.json)')}</span>
              </button>

              {props.userSignedIn && props.onSyncCloudDraft && (
                <button
                  type="button"
                  disabled={props.syncingCloud}
                  onClick={props.onSyncCloudDraft}
                  className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-bold text-sky-900 disabled:opacity-60"
                >
                  {props.syncingCloud ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
                  <span>{tr('Hifadhi Nakala Cloud (Spark Safe)', 'Backup Summary to Cloud')}</span>
                </button>
              )}
            </div>

            {/* Publish Direct to Malosha Forums */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-extrabold">{tr('Chapisha Moja kwa Moja Jukwaani', 'Publish Directly to Community')}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['Kijiweni', 'Fursa', 'Makala'] as PrimaryBoard[]).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => props.onChangePublishBoard(b)}
                    className={`min-h-[32px] rounded-lg text-xs font-bold ${
                      props.publishBoard === b ? 'bg-[#0E2640] text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={props.postTitle}
                maxLength={140}
                onChange={(e) => props.onChangePostTitle(e.target.value)}
                placeholder={tr('Kichwa cha chapisho...', 'Headline...')}
                className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <textarea
                rows={2}
                value={props.postCaption}
                onChange={(e) => props.onChangePostCaption(e.target.value)}
                placeholder={tr('Maelezo kwa wasomaji...', 'Caption...')}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="text"
                value={props.postTagsRaw}
                onChange={(e) => props.onChangePostTagsRaw(e.target.value)}
                placeholder="sanaa, ubunifu, katuni"
                className="h-8 w-full rounded-lg border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={props.publishing}
                  onClick={props.onPublishToPlatform}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {props.publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  <span>{props.publishing ? tr('Inachapisha...', 'Publishing...') : tr(`Chapisha (${props.publishBoard})`, `Publish`)}</span>
                </button>
                <button
                  type="button"
                  disabled={props.exporting}
                  onClick={props.onShareAnywhere}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#0E2640] px-3 text-xs font-bold text-white"
                >
                  <Share2 className="h-4 w-4 text-amber-300" />
                  <span>Share</span>
                </button>
              </div>
              {props.publishedTopicId && props.onOpenPublishedTopic && (
                <button
                  type="button"
                  onClick={() => props.onOpenPublishedTopic?.(props.publishedTopicId!)}
                  className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-400 bg-emerald-50 px-3 text-xs font-bold text-emerald-800"
                >
                  <Check className="h-4 w-4" />
                  <span>{tr('Fungua Chapisho Lililowekwa', 'Open Published Post')}</span>
                </button>
              )}
              <button
                type="button"
                disabled={props.sendingToMakala}
                onClick={props.onSendToMakala}
                className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#B80000] bg-red-50 px-3 text-xs font-bold text-[#B80000] hover:bg-red-100 disabled:opacity-60"
              >
                {props.sendingToMakala ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Newspaper className="h-3.5 w-3.5" />}
                <span>{tr('Andika Makala na Mchoro Huu', 'Use in Makala Article')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
