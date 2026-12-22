import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  handleSnapshotObserverError,
  OperationType,
} from '../firebase';
import {
  DiaryAttachment,
  DiaryAttachmentType,
  DiaryCategory,
  DiaryChecklistItem,
  DiaryEntry,
  DiaryMood,
} from '../types';
import { formatRawTextAsStructuredNote } from './forumService';

const VALID_CATEGORIES = new Set<DiaryCategory>([
  'diary',
  'meeting',
  'prayer',
  'sermon',
  'notes',
  'goals',
  'study',
]);

const VALID_MOODS = new Set<DiaryMood>([
  'none',
  'grateful',
  'peaceful',
  'focused',
  'joyful',
  'reflective',
  'determined',
  'heavy',
]);

const VALID_ATT_TYPES = new Set<DiaryAttachmentType>([
  'image',
  'video',
  'audio',
  'document',
]);

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampBody(val: unknown, maxLen = 50000): string {
  return String(val ?? '').replace(/\r\n/g, '\n').slice(0, maxLen);
}

export function buildDiaryFileSlug(title: string, entryDate: string): string {
  const stem = (title || 'dayari-binafsi')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  const datePart = (entryDate || new Date().toISOString().slice(0, 10))
    .replace(/[^0-9-]/g, '')
    .slice(0, 12);
  const combined = [stem || 'dayari', datePart].filter(Boolean).join('-');
  return `${combined.slice(0, 130)}.md`;
}

export function countDiaryWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return Math.min(50000, clean.split(/\s+/).filter(Boolean).length);
}

export function sanitizeDiaryCategory(raw: unknown): DiaryCategory {
  const val = String(raw || '').trim() as DiaryCategory;
  return VALID_CATEGORIES.has(val) ? val : 'notes';
}

export function sanitizeDiaryMood(raw: unknown): DiaryMood {
  const val = String(raw || '').trim() as DiaryMood;
  return VALID_MOODS.has(val) ? val : 'none';
}

function sanitizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const unique = new Set<string>();
  for (const item of tags) {
    const clean = clampStr(item, 32).replace(/^#+/, '');
    if (clean) unique.add(clean);
    if (unique.size >= 10) break;
  }
  return Array.from(unique);
}

function sanitizeAttachments(attachments: unknown): DiaryAttachment[] {
  if (!Array.isArray(attachments)) return [];
  const out: DiaryAttachment[] = [];
  for (const raw of attachments) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const url = clampStr(item.url, 500);
    if (!url) continue;
    const rawType = String(item.type || '').trim() as DiaryAttachmentType;
    const type: DiaryAttachmentType = VALID_ATT_TYPES.has(rawType) ? rawType : 'document';
    const att: DiaryAttachment = {
      id: clampStr(item.id, 64) || `att_${out.length}_${Date.now()}`,
      type,
      url,
      name: clampStr(item.name, 140) || 'faili',
      mimeType: clampStr(item.mimeType, 120) || 'application/octet-stream',
      size: Math.max(0, Math.min(120_000_000, Math.round(Number(item.size || 0)))),
    };
    const thumb = clampStr(item.thumbnailUrl, 500);
    if (thumb) att.thumbnailUrl = thumb;
    const dur = Math.round(Number(item.durationSec || 0));
    if (dur > 0) att.durationSec = Math.min(86400, dur);
    out.push(att);
    if (out.length >= 25) break;
  }
  return out;
}

function sanitizeChecklist(checklist: unknown): DiaryChecklistItem[] {
  if (!Array.isArray(checklist)) return [];
  const out: DiaryChecklistItem[] = [];
  for (const raw of checklist) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const text = clampStr(item.text, 240);
    if (!text) continue;
    out.push({
      id: clampStr(item.id, 64) || `chk_${out.length}_${Date.now()}`,
      text,
      done: Boolean(item.done),
    });
    if (out.length >= 40) break;
  }
  return out;
}

export interface DiaryEntryInput {
  title: string;
  subtitle?: string;
  category: DiaryCategory;
  folderName?: string;
  fileName?: string;
  body: string;
  mood?: DiaryMood;
  entryDate?: string;
  location?: string;
  speakerOrChair?: string;
  scriptureOrRef?: string;
  tags?: string[];
  attachments?: DiaryAttachment[];
  checklist?: DiaryChecklistItem[];
  isPinned?: boolean;
  isFavorite?: boolean;
  isArchived?: boolean;
}

export function formatDiaryBodyStructured(
  rawText: string,
  title?: string,
  subtitle?: string
): { title: string; subtitle: string; body: string } {
  const result = formatRawTextAsStructuredNote(rawText, title, subtitle);
  return {
    title: result.title,
    subtitle: result.subtitle,
    body: result.body,
  };
}

export function subscribeMyDiaryEntries(
  uid: string,
  onData: (entries: DiaryEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/diary_entries`;
  const q = query(collection(db, 'users', uid, 'diary_entries'), orderBy('updatedAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const entries: DiaryEntry[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId || uid),
          title: String(data.title || 'Kumbukumbu Binafsi'),
          subtitle: String(data.subtitle || ''),
          category: sanitizeDiaryCategory(data.category),
          folderName: String(data.folderName || 'Jumla'),
          fileName: String(data.fileName || buildDiaryFileSlug(String(data.title || ''), '')),
          body: String(data.body || ''),
          mood: sanitizeDiaryMood(data.mood),
          entryDate: String(data.entryDate || new Date().toISOString().slice(0, 10)),
          location: String(data.location || ''),
          speakerOrChair: String(data.speakerOrChair || ''),
          scriptureOrRef: String(data.scriptureOrRef || ''),
          tags: sanitizeTags(data.tags),
          attachments: sanitizeAttachments(data.attachments),
          checklist: sanitizeChecklist(data.checklist),
          isPinned: Boolean(data.isPinned),
          isFavorite: Boolean(data.isFavorite),
          isArchived: Boolean(data.isArchived),
          wordCount: Number(data.wordCount || countDiaryWords(String(data.body || ''))),
          createdAt: (data.createdAt as Timestamp | null) || null,
          updatedAt: (data.updatedAt as Timestamp | null) || null,
        };
      });
      onData(entries);
    },
    (error) => {
      handleSnapshotObserverError(error, OperationType.LIST, path, (err) => {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      });
    }
  );
}

export async function createDiaryEntry(
  uid: string,
  input: DiaryEntryInput
): Promise<string> {
  const path = `users/${uid}/diary_entries`;
  const entryDate = clampStr(input.entryDate, 20) || new Date().toISOString().slice(0, 10);
  const title = clampStr(input.title, 160) || `Kumbukumbu (${entryDate})`;
  const body = clampBody(input.body, 50000);
  const fileName =
    clampStr(input.fileName, 140) || buildDiaryFileSlug(title, entryDate);

  const payload = {
    ownerId: uid,
    title,
    subtitle: clampStr(input.subtitle, 200),
    category: sanitizeDiaryCategory(input.category),
    folderName: clampStr(input.folderName, 80) || 'Jumla',
    fileName,
    body,
    mood: sanitizeDiaryMood(input.mood),
    entryDate,
    location: clampStr(input.location, 120),
    speakerOrChair: clampStr(input.speakerOrChair, 120),
    scriptureOrRef: clampStr(input.scriptureOrRef, 160),
    tags: sanitizeTags(input.tags),
    attachments: sanitizeAttachments(input.attachments),
    checklist: sanitizeChecklist(input.checklist),
    isPinned: Boolean(input.isPinned),
    isFavorite: Boolean(input.isFavorite),
    isArchived: Boolean(input.isArchived),
    wordCount: countDiaryWords(body),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'diary_entries'), payload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function updateDiaryEntry(
  uid: string,
  entryId: string,
  input: DiaryEntryInput
): Promise<void> {
  const path = `users/${uid}/diary_entries/${entryId}`;
  const entryDate = clampStr(input.entryDate, 20) || new Date().toISOString().slice(0, 10);
  const title = clampStr(input.title, 160) || `Kumbukumbu (${entryDate})`;
  const body = clampBody(input.body, 50000);
  const fileName =
    clampStr(input.fileName, 140) || buildDiaryFileSlug(title, entryDate);

  const payload = {
    title,
    subtitle: clampStr(input.subtitle, 200),
    category: sanitizeDiaryCategory(input.category),
    folderName: clampStr(input.folderName, 80) || 'Jumla',
    fileName,
    body,
    mood: sanitizeDiaryMood(input.mood),
    entryDate,
    location: clampStr(input.location, 120),
    speakerOrChair: clampStr(input.speakerOrChair, 120),
    scriptureOrRef: clampStr(input.scriptureOrRef, 160),
    tags: sanitizeTags(input.tags),
    attachments: sanitizeAttachments(input.attachments),
    checklist: sanitizeChecklist(input.checklist),
    isPinned: Boolean(input.isPinned),
    isFavorite: Boolean(input.isFavorite),
    isArchived: Boolean(input.isArchived),
    wordCount: countDiaryWords(body),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'users', uid, 'diary_entries', entryId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function patchDiaryEntryFlags(
  uid: string,
  entryId: string,
  flags: Partial<Pick<DiaryEntry, 'isPinned' | 'isFavorite' | 'isArchived' | 'checklist'>>
): Promise<void> {
  const path = `users/${uid}/diary_entries/${entryId}`;
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof flags.isPinned === 'boolean') patch.isPinned = flags.isPinned;
  if (typeof flags.isFavorite === 'boolean') patch.isFavorite = flags.isFavorite;
  if (typeof flags.isArchived === 'boolean') patch.isArchived = flags.isArchived;
  if (flags.checklist !== undefined) patch.checklist = sanitizeChecklist(flags.checklist);

  try {
    await updateDoc(doc(db, 'users', uid, 'diary_entries', entryId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteDiaryEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/diary_entries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'diary_entries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function deleteDiaryEntriesBatch(
  uid: string,
  entryIds: string[]
): Promise<void> {
  if (entryIds.length === 0) return;
  const path = `users/${uid}/diary_entries`;
  try {
    for (let i = 0; i < entryIds.length; i += 400) {
      const chunk = entryIds.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((id) => {
        batch.delete(doc(db, 'users', uid, 'diary_entries', id));
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}
