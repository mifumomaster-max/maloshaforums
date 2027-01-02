import { loadStudioDraft, requestPersistentStudioStorage } from '../studioDraftStorage';
import { createHousePlanPreset } from '../housePlanEngine';
import type { AnimationFrameData } from './cartoonOverlays';
import {
  LegacyLayerId,
  StudioArtboardConfig,
  StudioAspect,
  StudioLayer,
  StudioProjectMeta,
  StudioProjectRecord,
  StudioSceneSnapshot,
  StudioThemeMode,
  createDefaultStudioLayers,
} from './studioTypes';

const STUDIO_DB_NAME = 'malosha_pro_studio_projects_v1';
const STUDIO_DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const ACTIVE_PROJECT_KEY_PREFIX = 'malosha_studio_active_proj_v6__';
const THEME_KEY = 'malosha_studio_theme_v6';

function openStudioDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  void requestPersistentStudioStorage();
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(STUDIO_DB_NAME, STUDIO_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          const store = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
          store.createIndex('updatedAtMs', 'updatedAtMs', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function getSavedStudioTheme(): StudioThemeMode {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveStudioTheme(theme: StudioThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore storage quota errors
  }
}

export function getActiveProjectId(userUid?: string | null): string | null {
  try {
    return localStorage.getItem(`${ACTIVE_PROJECT_KEY_PREFIX}${userUid || 'guest'}`);
  } catch {
    return null;
  }
}

export function setActiveProjectId(projectId: string, userUid?: string | null): void {
  try {
    localStorage.setItem(`${ACTIVE_PROJECT_KEY_PREFIX}${userUid || 'guest'}`, projectId);
  } catch {
    // ignore
  }
}

export function createBlankArtboard(
  presetAspect: StudioArtboardConfig['aspect'] = '4:5',
  width = 960,
  height = 1200,
  dpi = 300
): StudioArtboardConfig {
  return {
    id: `ab_${Date.now()}`,
    name: 'Ukurasa 1',
    aspect: presetAspect,
    width,
    height,
    dpi,
    unit: 'px',
    transparentBg: false,
    background: {
      mode: 'gradient',
      color: '#7DD3FC',
      gradientTo: '#FEF9C3',
      gradientAngle: 180,
      scenicId: 'sky_clouds',
    },
    guideGrid: 'none',
    snapToGrid: false,
    snapToGuides: true,
    gridSizePx: 24,
    showRulers: true,
    guides: [],
    viewRotationDeg: 0,
  };
}

export function createBlankSnapshot(options?: {
  width?: number;
  height?: number;
  aspect?: StudioArtboardConfig['aspect'];
  dpi?: number;
  transparentBg?: boolean;
  signatureText?: string;
}): StudioSceneSnapshot {
  const width = options?.width ?? 960;
  const height = options?.height ?? 1200;
  const artboard = createBlankArtboard(options?.aspect ?? '4:5', width, height, options?.dpi ?? 300);
  if (options?.transparentBg) {
    artboard.transparentBg = true;
    artboard.background = {
      ...artboard.background,
      mode: 'transparent',
      color: '#FFFFFF',
    };
  }
  return {
    version: 6,
    studioMode: '2d_cartoon',
    workspacePreset: 'all_studio',
    artboard,
    layers: createDefaultStudioLayers(),
    activeLayerId: 'ink',
    vectorObjects: [],
    imageObjects: [],
    textObjects: [],
    diagramNodes: [],
    diagramConnectors: [],
    frames: [
      {
        id: `frame_${Date.now()}`,
        name: 'Frame 1',
        strokes: [],
        bubbles: [],
        rig: null,
      },
    ],
    activeFrameIndex: 0,
    fps: 8,
    panelLayout: 'single',
    hideSketchOnExport: false,
    speedLinesAura: false,
    showCornerBadge: false,
    cornerBadgeText: 'MF',
    showSignature: true,
    signatureText: options?.signatureText || 'Malosha Studio',
    shapes3D: [],
    characters3D: [],
    housePlan: createHousePlanPreset('two_bed_bungalow'),
    videoText: {
      title: '',
      message: '',
      footerTag: 'Malosha Studio',
      showTextOverlay: true,
      textColor: '#FFFFFF',
      bannerColor: '#0E2640',
    },
    customFonts: [],
    postTitle: '',
    postCaption: '',
    postTagsRaw: 'sanaa, ubunifu, katuni',
    publishBoard: 'Kijiweni',
  };
}

function aspectToDims(aspect: StudioAspect): { w: number; h: number } {
  switch (aspect) {
    case '1:1':
      return { w: 1080, h: 1080 };
    case '4:3':
      return { w: 1200, h: 900 };
    case '9:16':
      return { w: 1080, h: 1920 };
    default:
      return { w: 960, h: 1200 };
  }
}

/** Migrate any V5 EditorialCartoonStudio draft cleanly into a full V6 StudioSceneSnapshot */
export function convertLegacyV5DraftToSnapshot(
  raw: Record<string, unknown>,
  fallbackSignature = 'Malosha Studio'
): StudioSceneSnapshot {
  const base = createBlankSnapshot({ signatureText: fallbackSignature });
  const aspect = (raw.aspect as StudioAspect) || '4:5';
  const dims = aspectToDims(aspect);
  const layers: StudioLayer[] = [...base.layers];

  const legCfg = raw.layerConfigs as Record<LegacyLayerId, { visible: boolean; locked: boolean; opacity: number }> | undefined;
  if (legCfg) {
    for (const l of layers) {
      const match = legCfg[l.id as LegacyLayerId];
      if (match) {
        l.visible = Boolean(match.visible);
        l.locked = Boolean(match.locked);
        l.opacity = typeof match.opacity === 'number' ? Math.min(1, match.opacity > 1 ? match.opacity / 100 : match.opacity) : 1;
      }
    }
  }

  let frames: StudioSceneSnapshot['frames'] = base.frames;
  if (Array.isArray(raw.frames) && raw.frames.length > 0) {
    frames = raw.frames.map((f, idx) => {
      const fr = f as AnimationFrameData;
      return {
        id: `migrated_f_${idx}_${Date.now()}`,
        name: `Frame ${idx + 1}`,
        strokes: Array.isArray(fr.strokes) ? fr.strokes : [],
        bubbles: Array.isArray(fr.bubbles) ? fr.bubbles : [],
        rig: fr.rig || null,
      };
    });
  } else if (Array.isArray(raw.strokes)) {
    frames = [
      {
        id: `migrated_f_0_${Date.now()}`,
        name: 'Frame 1',
        strokes: raw.strokes as AnimationFrameData['strokes'],
        bubbles: Array.isArray(raw.bubbles) ? (raw.bubbles as AnimationFrameData['bubbles']) : [],
        rig: (raw.rig as AnimationFrameData['rig']) || null,
      },
    ];
  }

  return {
    ...base,
    studioMode:
      raw.studioMode === 'house_plan_2d' || raw.studioMode === '3d_cartoon' || raw.studioMode === '3d_house'
        ? raw.studioMode
        : '2d_cartoon',
    artboard: {
      ...base.artboard,
      aspect,
      width: dims.w,
      height: dims.h,
      background: (raw.background as StudioSceneSnapshot['artboard']['background']) || base.artboard.background,
      guideGrid: (raw.guideGrid as StudioArtboardConfig['guideGrid']) || 'none',
    },
    layers,
    frames,
    activeFrameIndex:
      typeof raw.activeFrameIndex === 'number'
        ? Math.max(0, Math.min(frames.length - 1, raw.activeFrameIndex))
        : 0,
    fps: typeof raw.fps === 'number' ? raw.fps : 8,
    panelLayout: (raw.panelLayout as StudioSceneSnapshot['panelLayout']) || 'single',
    hideSketchOnExport: Boolean(raw.hideSketchOnExport),
    speedLinesAura: Boolean(raw.speedLinesAura),
    showCornerBadge: Boolean(raw.showCornerBadge),
    cornerBadgeText: typeof raw.cornerBadgeText === 'string' ? raw.cornerBadgeText : 'MF',
    showSignature: typeof raw.showSignature === 'boolean' ? raw.showSignature : true,
    signatureText: typeof raw.signatureText === 'string' ? raw.signatureText : fallbackSignature,
    shapes3D: Array.isArray(raw.shapes3D) ? (raw.shapes3D as StudioSceneSnapshot['shapes3D']) : [],
    characters3D: Array.isArray(raw.characters3D) ? (raw.characters3D as StudioSceneSnapshot['characters3D']) : [],
    housePlan: (raw.housePlan as StudioSceneSnapshot['housePlan']) || base.housePlan,
    videoText: (raw.videoText as StudioSceneSnapshot['videoText']) || base.videoText,
    postTitle: typeof raw.postTitle === 'string' ? raw.postTitle : '',
    postCaption: typeof raw.postCaption === 'string' ? raw.postCaption : '',
    postTagsRaw: typeof raw.postTagsRaw === 'string' ? raw.postTagsRaw : base.postTagsRaw,
    publishBoard:
      raw.publishBoard === 'Fursa' || raw.publishBoard === 'Makala' ? raw.publishBoard : 'Kijiweni',
  };
}

export async function listStudioProjects(): Promise<StudioProjectMeta[]> {
  const db = await openStudioDB();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (Array.isArray(req.result) ? req.result : []) as StudioProjectRecord[];
        const metas: StudioProjectMeta[] = rows
          .map(({ snapshot: _snap, ...meta }) => meta)
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        resolve(metas);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function loadStudioProject(projectId: string): Promise<StudioProjectRecord | null> {
  const db = await openStudioDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.get(projectId);
      req.onsuccess = () => resolve((req.result as StudioProjectRecord | undefined) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveStudioProject(record: StudioProjectRecord): Promise<boolean> {
  const db = await openStudioDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function deleteStudioProject(projectId: string): Promise<boolean> {
  const db = await openStudioDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      store.delete(projectId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function duplicateStudioProject(
  projectId: string,
  newTitle?: string
): Promise<StudioProjectRecord | null> {
  const orig = await loadStudioProject(projectId);
  if (!orig) return null;
  const now = Date.now();
  const copy: StudioProjectRecord = {
    ...JSON.parse(JSON.stringify(orig)),
    id: `proj_${now}_${Math.random().toString(36).slice(2, 6)}`,
    title: newTitle || `${orig.title} (Nakala)`,
    createdAtMs: now,
    updatedAtMs: now,
  };
  await saveStudioProject(copy);
  return copy;
}

/** Check legacy V5 IndexedDB key and migrate into a saved V6 project if projects store is empty */
export async function ensureInitialOrMigratedProject(
  userUid?: string | null,
  signatureText = 'Malosha Studio'
): Promise<StudioProjectRecord> {
  const activeId = getActiveProjectId(userUid);
  if (activeId) {
    const existing = await loadStudioProject(activeId);
    if (existing) return existing;
  }

  const allMetas = await listStudioProjects();
  if (allMetas.length > 0) {
    const latest = await loadStudioProject(allMetas[0].id);
    if (latest) {
      setActiveProjectId(latest.id, userUid);
      return latest;
    }
  }

  // Try seamless migration from existing Cartoon Pro V5 draft!
  const v5Key = `cartoon_pro_studio_v5__${userUid || 'guest'}`;
  const legacyV5 = await loadStudioDraft<Record<string, unknown>>(v5Key);
  const now = Date.now();
  const rawPayload = legacyV5 && typeof legacyV5 === 'object' ? ((legacyV5 as Record<string, unknown>).payload as Record<string, unknown> | undefined) || legacyV5 : null;
  const snapshot = rawPayload
    ? convertLegacyV5DraftToSnapshot(rawPayload, signatureText)
    : createBlankSnapshot({ signatureText });

  const project: StudioProjectRecord = {
    id: `proj_${now}_default`,
    title: snapshot.postTitle?.trim() || (rawPayload ? 'Mchoro Wangu (Uliohifadhiwa)' : 'Mradi Mpya #1'),
    folder: 'Miradi Yangu',
    tags: ['studio'],
    workspacePreset: snapshot.workspacePreset,
    width: snapshot.artboard.width,
    height: snapshot.artboard.height,
    createdAtMs: typeof legacyV5?.savedAt === 'number' ? legacyV5.savedAt : now,
    updatedAtMs: typeof legacyV5?.savedAt === 'number' ? legacyV5.savedAt : now,
    layerCount: snapshot.layers.length,
    frameCount: snapshot.frames.length,
    snapshot,
  };

  await saveStudioProject(project);
  setActiveProjectId(project.id, userUid);
  return project;
}

export function serializeProjectToEditableJson(project: StudioProjectRecord): string {
  return JSON.stringify(
    {
      format: 'malosha-studio-project',
      formatVersion: 6,
      exportedAt: new Date().toISOString(),
      project,
    },
    null,
    2
  );
}

export function parseEditableProjectJson(rawText: string): StudioProjectRecord | null {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const candidate = (parsed.format === 'malosha-studio-project' ? parsed.project : parsed) as Record<string, unknown>;
    if (!candidate || typeof candidate !== 'object') return null;
    const snap = candidate.snapshot as StudioSceneSnapshot | undefined;
    if (!snap || typeof snap !== 'object' || !snap.artboard || !Array.isArray(snap.layers)) return null;
    const now = Date.now();
    return {
      id: `proj_imp_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: typeof candidate.title === 'string' && candidate.title.trim() ? candidate.title.trim() : 'Mradi Uliopakiwa',
      folder: typeof candidate.folder === 'string' && candidate.folder.trim() ? candidate.folder.trim() : 'Uliopakiwa',
      tags: Array.isArray(candidate.tags) ? candidate.tags.map(String) : ['imported'],
      workspacePreset: snap.workspacePreset || 'all_studio',
      width: snap.artboard.width || 960,
      height: snap.artboard.height || 1200,
      thumbnailDataUrl: typeof candidate.thumbnailDataUrl === 'string' ? candidate.thumbnailDataUrl : undefined,
      createdAtMs: now,
      updatedAtMs: now,
      layerCount: snap.layers.length,
      frameCount: Array.isArray(snap.frames) ? snap.frames.length : 1,
      snapshot: snap,
    };
  } catch {
    return null;
  }
}

/** Build a compact Spark-safe cloud summary payload (< 250KB) compatible with existing users/{uid}/studio_drafts/cartoon_v5 */
export function buildCompactSparkCloudPayload(project: StudioProjectRecord): Record<string, unknown> {
  const s = project.snapshot;
  const f0 = s.frames[s.activeFrameIndex] || s.frames[0];
  return {
    v6Title: project.title,
    v6UpdatedAtMs: project.updatedAtMs,
    studioMode: s.studioMode,
    aspect: s.artboard.aspect,
    background: s.artboard.background,
    guideGrid: s.artboard.guideGrid,
    panelLayout: s.panelLayout,
    hideSketchOnExport: s.hideSketchOnExport,
    speedLinesAura: s.speedLinesAura,
    showCornerBadge: s.showCornerBadge,
    cornerBadgeText: s.cornerBadgeText,
    showSignature: s.showSignature,
    signatureText: s.signatureText,
    frames: f0
      ? [
          {
            strokes: f0.strokes.slice(-260),
            bubbles: f0.bubbles.slice(-40),
            rig: f0.rig,
          },
        ]
      : [],
    activeFrameIndex: 0,
    fps: s.fps,
    postTitle: s.postTitle,
    postCaption: s.postCaption,
    postTagsRaw: s.postTagsRaw,
    publishBoard: s.publishBoard,
  };
}
