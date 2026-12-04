import { auth } from '../firebase';
import { uploadImageToCloudinary } from '../services/cloudinaryService';

const BRIDGE_DB_NAME = 'malosha_studio_makala_bridge_v1';
const BRIDGE_DB_VERSION = 1;
const BRIDGE_STORE = 'studio_items';
const BRIDGE_INDEX_KEY_PREFIX = 'malosha_studio_makala_index_v2';
const PENDING_IMPORT_KEY_PREFIX = 'malosha_pending_studio_makala_import_v2';
export const STUDIO_MAKALA_EVENT = 'malosha-studio-makala-updated';

export type StudioMakalaSource = 'poster' | 'cartoon';

export function resolveStudioAccountScope(explicitUid?: string | null): string {
  const raw =
    typeof explicitUid === 'string' && explicitUid.trim()
      ? explicitUid.trim()
      : auth.currentUser?.uid?.trim() || 'guest';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'guest';
}

function getScopedIndexKey(scope: string): string {
  return `${BRIDGE_INDEX_KEY_PREFIX}__${scope}`;
}

function getScopedPendingImportKey(scope: string): string {
  return `${PENDING_IMPORT_KEY_PREFIX}__${scope}`;
}

export function makeScopedStudioMakalaId(baseId: string, explicitUid?: string | null): string {
  const scope = resolveStudioAccountScope(explicitUid);
  const cleanBase = baseId.replace(new RegExp(`^${scope}__`), '');
  return `${scope}__${cleanBase}`;
}

export interface StudioMakalaItem {
  id: string;
  ownerUid?: string;
  source: StudioMakalaSource;
  title: string;
  subheadline: string;
  bodyDraft: string;
  ribbonText?: string;
  locationTag?: string;
  tags: string[];
  imageBlob: Blob | null;
  uploadedImageUrl?: string;
  updatedAt: number;
}

interface StudioMakalaMeta {
  id: string;
  ownerUid?: string;
  source: StudioMakalaSource;
  title: string;
  subheadline: string;
  bodyDraft: string;
  ribbonText?: string;
  locationTag?: string;
  tags: string[];
  uploadedImageUrl?: string;
  updatedAt: number;
}

function openBridgeDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(BRIDGE_DB_NAME, BRIDGE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BRIDGE_STORE)) {
        db.createObjectStore(BRIDGE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open bridge DB'));
  });
}

function dispatchBridgeUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STUDIO_MAKALA_EVENT));
  }
}

function readLocalIndex(scope: string): StudioMakalaMeta[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(getScopedIndexKey(scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((m) => m && m.ownerUid === scope)
      : [];
  } catch {
    return [];
  }
}

function writeLocalIndex(scope: string, items: StudioMakalaMeta[]) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getScopedIndexKey(scope), JSON.stringify(items.slice(0, 10)));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function buildStudioMakalaBody(params: {
  headline?: string;
  subheadline?: string;
  xCardEnabled?: boolean;
  xCardBody?: string;
  xCardAuthor?: string;
  ribbonText?: string;
  locationTag?: string;
  bubbles?: string[];
}): string {
  const parts: string[] = [];
  const prefixParts = [params.locationTag?.trim(), params.ribbonText?.trim()].filter(Boolean);
  const lead = params.subheadline?.trim() || '';

  if (lead) {
    parts.push(prefixParts.length > 0 ? `**${prefixParts.join(' · ')}** — ${lead}` : lead);
  }

  if (params.xCardEnabled && params.xCardBody?.trim()) {
    const quoteAuthor = params.xCardAuthor?.trim() ? ` — ${params.xCardAuthor.trim()}` : '';
    parts.push(`> "${params.xCardBody.trim()}"${quoteAuthor}`);
  }

  if (Array.isArray(params.bubbles) && params.bubbles.length > 0) {
    const cleanBubbles = params.bubbles
      .map((b) => b.trim())
      .filter((b) => b && b !== params.headline?.trim());
    if (cleanBubbles.length > 0) {
      parts.push(cleanBubbles.map((b) => `> "${b}"`).join('\n\n'));
    }
  }

  if (parts.length === 0 && params.headline?.trim()) {
    parts.push(params.headline.trim());
  }

  return parts.join('\n\n');
}

export async function saveStudioMakalaSnapshot(
  item: StudioMakalaItem,
  options?: { saveHistory?: boolean }
): Promise<void> {
  const scope = resolveStudioAccountScope(item.ownerUid);
  const scopedRecord: StudioMakalaItem = {
    ...item,
    id: makeScopedStudioMakalaId(item.id, scope),
    ownerUid: scope,
  };

  const saveRecord = async (record: StudioMakalaItem) => {
    try {
      const db = await openBridgeDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(BRIDGE_STORE, 'readwrite');
        tx.objectStore(BRIDGE_STORE).put(record, record.id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Failed to write bridge item'));
      });
      db.close();
    } catch {
      // Fallback handled by local index
    }
  };

  const toMeta = (record: StudioMakalaItem): StudioMakalaMeta => ({
    id: record.id,
    ownerUid: scope,
    source: record.source,
    title: record.title,
    subheadline: record.subheadline,
    bodyDraft: record.bodyDraft,
    ribbonText: record.ribbonText,
    locationTag: record.locationTag,
    tags: record.tags,
    uploadedImageUrl: record.uploadedImageUrl,
    updatedAt: record.updatedAt,
  });

  await saveRecord(scopedRecord);

  let nextMetaList = [
    toMeta(scopedRecord),
    ...readLocalIndex(scope).filter((m) => m.id !== scopedRecord.id),
  ];

  if (options?.saveHistory) {
    const historyRecord: StudioMakalaItem = {
      ...scopedRecord,
      id: `${scope}__history_${scopedRecord.source}_${scopedRecord.updatedAt}`,
      ownerUid: scope,
    };
    await saveRecord(historyRecord);
    const historyPrefix = `${scope}__history_`;
    const historyItems = nextMetaList
      .filter((m) => m.id.startsWith(historyPrefix))
      .slice(0, 5);
    const liveItems = nextMetaList.filter((m) => !m.id.startsWith(historyPrefix));
    nextMetaList = [toMeta(historyRecord), ...liveItems, ...historyItems].filter(
      (m, idx, arr) => arr.findIndex((x) => x.id === m.id) === idx
    );
  }

  nextMetaList.sort((a, b) => b.updatedAt - a.updatedAt);
  writeLocalIndex(scope, nextMetaList);
  dispatchBridgeUpdated();
}

export async function listStudioMakalaItems(explicitUid?: string | null): Promise<StudioMakalaItem[]> {
  const scope = resolveStudioAccountScope(explicitUid);
  try {
    const db = await openBridgeDb();
    const allItems = await new Promise<StudioMakalaItem[]>((resolve, reject) => {
      const tx = db.transaction(BRIDGE_STORE, 'readonly');
      const req = tx.objectStore(BRIDGE_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error || new Error('Failed to list bridge items'));
    });
    db.close();

    const scopedItems = allItems.filter(
      (item) =>
        item &&
        item.ownerUid === scope &&
        (item.title.trim() || item.bodyDraft.trim() || item.imageBlob || item.uploadedImageUrl)
    );
    if (scopedItems.length > 0) {
      return scopedItems
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 8);
    }
  } catch {
    // Fallback to local index
  }

  return readLocalIndex(scope)
    .map((meta) => ({ ...meta, imageBlob: null }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 8);
}

export async function updateStudioMakalaUploadedUrl(
  id: string,
  uploadedImageUrl: string,
  explicitUid?: string | null
): Promise<void> {
  if (!id || !uploadedImageUrl) return;
  const scope = resolveStudioAccountScope(explicitUid);
  const scopedId = makeScopedStudioMakalaId(id, scope);
  try {
    const db = await openBridgeDb();
    const existing = await new Promise<StudioMakalaItem | null>((resolve) => {
      const tx = db.transaction(BRIDGE_STORE, 'readonly');
      const req = tx.objectStore(BRIDGE_STORE).get(scopedId);
      req.onsuccess = () => resolve((req.result as StudioMakalaItem) ?? null);
      req.onerror = () => resolve(null);
    });
    if (existing && existing.ownerUid === scope) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(BRIDGE_STORE, 'readwrite');
        tx.objectStore(BRIDGE_STORE).put({ ...existing, uploadedImageUrl }, scopedId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
    db.close();
  } catch {
    // Ignore DB cache errors
  }

  const nextMeta = readLocalIndex(scope).map((m) =>
    m.id === scopedId ? { ...m, uploadedImageUrl } : m
  );
  writeLocalIndex(scope, nextMeta);
}

export async function ensureStudioItemUploadedUrl(item: StudioMakalaItem): Promise<string> {
  if (item.uploadedImageUrl && item.uploadedImageUrl.startsWith('https://')) {
    return item.uploadedImageUrl;
  }
  if (!item.imageBlob || item.imageBlob.size === 0) {
    throw new Error('Hakuna picha iliyohifadhiwa kwa chapisho hili la Studio.');
  }
  const safeSlug = (item.title || 'studio-art')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const file = new File([item.imageBlob], `malosha-${safeSlug || 'studio'}.png`, {
    type: item.imageBlob.type || 'image/png',
  });
  const url = await uploadImageToCloudinary(file);
  await updateStudioMakalaUploadedUrl(item.id, url, item.ownerUid);
  return url;
}

export function setPendingStudioMakalaImportId(id: string, explicitUid?: string | null): void {
  const scope = resolveStudioAccountScope(explicitUid);
  const scopedId = makeScopedStudioMakalaId(id, scope);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getScopedPendingImportKey(scope), scopedId);
    }
  } catch {
    // Ignore
  }
}

export function hasPendingStudioMakalaImport(explicitUid?: string | null): boolean {
  const scope = resolveStudioAccountScope(explicitUid);
  try {
    if (typeof localStorage !== 'undefined') {
      return Boolean(localStorage.getItem(getScopedPendingImportKey(scope)));
    }
  } catch {
    // Ignore
  }
  return false;
}

export function consumePendingStudioMakalaImportId(explicitUid?: string | null): string | null {
  const scope = resolveStudioAccountScope(explicitUid);
  const key = getScopedPendingImportKey(scope);
  try {
    if (typeof localStorage !== 'undefined') {
      const id = localStorage.getItem(key);
      if (id) {
        localStorage.removeItem(key);
        return id;
      }
    }
  } catch {
    // Ignore
  }
  return null;
}
