import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase';

export type AiKnowledgeCategory =
  | 'general'
  | 'tanzania'
  | 'brand'
  | 'policy'
  | 'faq'
  | 'tech'
  | 'education'
  | 'business'
  | 'news';

export interface AiKnowledgeEntry {
  id: string;
  title: string;
  questionTrigger: string;
  content: string;
  category: AiKnowledgeCategory;
  priority: number; // 1..5 (5 = always include as core knowledge)
  isActive: boolean;
  authorId: string;
  authorName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AiKnowledgeDraft {
  id?: string;
  title: string;
  questionTrigger: string;
  content: string;
  category: AiKnowledgeCategory;
  priority: number;
  isActive: boolean;
}

export const AI_KNOWLEDGE_CATEGORIES: Array<{
  id: AiKnowledgeCategory;
  labelSw: string;
  labelEn: string;
}> = [
  { id: 'general', labelSw: 'Jumla', labelEn: 'General' },
  { id: 'tanzania', labelSw: 'Tanzania', labelEn: 'Tanzania' },
  { id: 'brand', labelSw: 'Malosha / MBT', labelEn: 'Brand' },
  { id: 'faq', labelSw: 'Maswali (FAQ)', labelEn: 'FAQ' },
  { id: 'policy', labelSw: 'Sheria & Sera', labelEn: 'Policy' },
  { id: 'news', labelSw: 'Habari', labelEn: 'News' },
  { id: 'tech', labelSw: 'Teknolojia', labelEn: 'Tech' },
  { id: 'education', labelSw: 'Elimu', labelEn: 'Education' },
  { id: 'business', labelSw: 'Biashara', labelEn: 'Business' },
];

const CACHE_KEY = 'malosha_ai_knowledge_cache_v1';
const CACHE_TTL_MS = 5 * 60 * 1000;
const COLLECTION_NAME = 'ai_knowledge';

interface CachedKnowledge {
  savedAtMs: number;
  entries: AiKnowledgeEntry[];
}

function safeTimestampMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    try {
      return Number((val as Timestamp).toMillis()) || Date.now();
    } catch {
      return Date.now();
    }
  }
  return Date.now();
}

function makeKnowledgeId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `k_${Date.now().toString(36)}_${rand}`.slice(0, 64);
}

function readCache(): CachedKnowledge | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedKnowledge;
    if (!parsed || !Array.isArray(parsed.entries) || typeof parsed.savedAtMs !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(entries: AiKnowledgeEntry[]): void {
  try {
    const payload: CachedKnowledge = {
      savedAtMs: Date.now(),
      entries: entries.slice(0, 300),
    };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function clearAiKnowledgeCache(): void {
  try {
    window.localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}

function mapDoc(id: string, data: Record<string, unknown>): AiKnowledgeEntry {
  const validCategories = new Set<AiKnowledgeCategory>([
    'general',
    'tanzania',
    'brand',
    'policy',
    'faq',
    'tech',
    'education',
    'business',
    'news',
  ]);
  const rawCat = String(data.category || 'general') as AiKnowledgeCategory;
  const rawPriority = Number(data.priority);
  const priority = Number.isFinite(rawPriority)
    ? Math.min(5, Math.max(1, Math.round(rawPriority)))
    : 3;

  return {
    id,
    title: String(data.title || '').slice(0, 180),
    questionTrigger: String(data.questionTrigger || '').slice(0, 400),
    content: String(data.content || '').slice(0, 12000),
    category: validCategories.has(rawCat) ? rawCat : 'general',
    priority,
    isActive: data.isActive !== false,
    authorId: String(data.authorId || ''),
    authorName: String(data.authorName || 'Msimamizi'),
    createdAtMs: safeTimestampMs(data.createdAt),
    updatedAtMs: safeTimestampMs(data.updatedAt),
  };
}

export async function listAiKnowledgeEntries(forceRefresh = false): Promise<AiKnowledgeEntry[]> {
  if (!forceRefresh) {
    const cached = readCache();
    if (cached && Date.now() - cached.savedAtMs < CACHE_TTL_MS) {
      return cached.entries;
    }
  }
  const q = query(collection(db, COLLECTION_NAME), orderBy('updatedAt', 'desc'));
  const snap = await getDocs(q);
  const entries = snap.docs
    .map((d) => mapDoc(d.id, d.data() as Record<string, unknown>))
    .filter((e) => Boolean(e.title && e.content));
  writeCache(entries);
  return entries;
}

export async function listActiveAiKnowledgeEntries(
  forceRefresh = false
): Promise<AiKnowledgeEntry[]> {
  if (!forceRefresh) {
    const cached = readCache();
    if (cached && Date.now() - cached.savedAtMs < CACHE_TTL_MS) {
      return cached.entries.filter((e) => e.isActive);
    }
  }
  const q = query(collection(db, COLLECTION_NAME), where('isActive', '==', true));
  const snap = await getDocs(q);
  const entries = snap.docs
    .map((d) => mapDoc(d.id, d.data() as Record<string, unknown>))
    .filter((e) => Boolean(e.title && e.content))
    .sort((a, b) => b.priority - a.priority || b.updatedAtMs - a.updatedAtMs);
  writeCache(entries);
  return entries;
}

export async function saveAiKnowledgeEntry(
  draft: AiKnowledgeDraft,
  author: { uid: string; displayName: string },
  existingEntry?: AiKnowledgeEntry | null
): Promise<AiKnowledgeEntry> {
  const cleanTitle = draft.title.trim().slice(0, 180);
  const cleanTrigger = draft.questionTrigger.trim().slice(0, 400);
  const cleanContent = draft.content.trim().slice(0, 12000);
  if (!cleanTitle || !cleanContent) {
    throw new Error('Kichwa na maudhui ya maarifa lazima vijazwe.');
  }
  const priority = Math.min(5, Math.max(1, Math.round(Number(draft.priority) || 3)));
  const entryId = existingEntry?.id || draft.id || makeKnowledgeId();
  const ref = doc(db, COLLECTION_NAME, entryId);
  const safeAuthorName = (author.displayName || 'Msimamizi').trim().slice(0, 100) || 'Msimamizi';

  if (existingEntry) {
    await updateDoc(ref, {
      id: entryId,
      title: cleanTitle,
      questionTrigger: cleanTrigger,
      content: cleanContent,
      category: draft.category,
      priority,
      isActive: Boolean(draft.isActive),
      authorId: existingEntry.authorId,
      authorName: existingEntry.authorName || safeAuthorName,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      id: entryId,
      title: cleanTitle,
      questionTrigger: cleanTrigger,
      content: cleanContent,
      category: draft.category,
      priority,
      isActive: Boolean(draft.isActive),
      authorId: author.uid,
      authorName: safeAuthorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  clearAiKnowledgeCache();
  const now = Date.now();
  return {
    id: entryId,
    title: cleanTitle,
    questionTrigger: cleanTrigger,
    content: cleanContent,
    category: draft.category,
    priority,
    isActive: Boolean(draft.isActive),
    authorId: existingEntry?.authorId || author.uid,
    authorName: existingEntry?.authorName || safeAuthorName,
    createdAtMs: existingEntry?.createdAtMs || now,
    updatedAtMs: now,
  };
}

export async function toggleAiKnowledgeEntry(
  entry: AiKnowledgeEntry,
  isActive: boolean
): Promise<void> {
  const ref = doc(db, COLLECTION_NAME, entry.id);
  await updateDoc(ref, {
    id: entry.id,
    title: entry.title,
    questionTrigger: entry.questionTrigger,
    content: entry.content,
    category: entry.category,
    priority: entry.priority,
    isActive: Boolean(isActive),
    authorId: entry.authorId,
    authorName: entry.authorName,
    updatedAt: serverTimestamp(),
  });
  clearAiKnowledgeCache();
}

export async function deleteAiKnowledgeEntry(entryId: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION_NAME, entryId));
  clearAiKnowledgeCache();
}

export interface ParsedBulkKnowledgeItem {
  title: string;
  questionTrigger: string;
  content: string;
}

export function parseBulkKnowledgeText(rawText: string): ParsedBulkKnowledgeItem[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const items: ParsedBulkKnowledgeItem[] = [];
  const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
  const hasPipeRows = lines.some((l) => l.includes('|'));

  if (hasPipeRows) {
    for (const line of lines) {
      if (!line.includes('|')) continue;
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length < 2) continue;
      const trigger = parts[0].slice(0, 400);
      const answer = parts.slice(1).join(' | ').trim().slice(0, 12000);
      if (!trigger || !answer) continue;
      items.push({
        title: trigger.slice(0, 120),
        questionTrigger: trigger,
        content: answer,
      });
    }
    return items.slice(0, 40);
  }

  // Fallback: paragraph blocks separated by blank lines
  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length >= 12);

  for (const block of blocks) {
    const colonIdx = block.indexOf(':');
    const firstLine = block.split('\n')[0].trim();
    if (colonIdx > 3 && colonIdx < 110 && block.length > colonIdx + 5) {
      const title = block.slice(0, colonIdx).trim().slice(0, 120);
      const content = block.slice(colonIdx + 1).trim().slice(0, 12000);
      items.push({ title, questionTrigger: title, content });
    } else {
      items.push({
        title: firstLine.slice(0, 100),
        questionTrigger: '',
        content: block.slice(0, 12000),
      });
    }
  }
  return items.slice(0, 40);
}

export async function bulkImportAiKnowledge(
  rawText: string,
  category: AiKnowledgeCategory,
  priority: number,
  author: { uid: string; displayName: string }
): Promise<number> {
  const items = parseBulkKnowledgeText(rawText);
  if (items.length === 0) {
    throw new Error('Hakuna maarifa sahihi yaliyopatikana. Tumia muundo: Swali | Jibu');
  }
  let imported = 0;
  for (const item of items) {
    await saveAiKnowledgeEntry(
      {
        title: item.title,
        questionTrigger: item.questionTrigger,
        content: item.content,
        category,
        priority,
        isActive: true,
      },
      author
    );
    imported += 1;
  }
  return imported;
}

const STOP_WORDS = new Set([
  'ni', 'na', 'ya', 'wa', 'za', 'la', 'kwa', 'katika', 'au', 'pia', 'ila', 'kama',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'what', 'how',
  'who', 'why', 'when', 'where', 'nani', 'nini', 'vipi', 'lini', 'wapi', 'je',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

export async function buildActiveKnowledgeContext(
  userQuery: string,
  maxChars = 4200
): Promise<string> {
  let entries: AiKnowledgeEntry[] = [];
  try {
    entries = await listActiveAiKnowledgeEntries(false);
  } catch {
    const cached = readCache();
    entries = cached ? cached.entries.filter((e) => e.isActive) : [];
  }
  if (!entries.length) return '';

  const queryTokens = new Set(tokenize(userQuery));
  const queryLower = userQuery.toLowerCase().trim();

  const scored = entries.map((entry) => {
    let score = entry.priority * 1.5;
    if (entry.priority >= 5) {
      score += 20; // Always include core trained facts/rules
    }
    const haystack = `${entry.title} ${entry.questionTrigger} ${entry.category} ${entry.content}`.toLowerCase();
    if (entry.questionTrigger && queryLower.length >= 4) {
      const trigLower = entry.questionTrigger.toLowerCase();
      if (queryLower.includes(trigLower) || trigLower.includes(queryLower)) {
        score += 18;
      }
    }
    for (const token of queryTokens) {
      if (haystack.includes(token)) {
        score += entry.title.toLowerCase().includes(token) || entry.questionTrigger.toLowerCase().includes(token)
          ? 5
          : 2;
      }
    }
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score || b.entry.updatedAtMs - a.entry.updatedAtMs);

  const lines: string[] = [];
  let used = 0;
  for (const { entry, score } of scored) {
    if (score < 4 && lines.length >= 4) break;
    const block = [
      `• [${entry.category.toUpperCase()} | P${entry.priority}] ${entry.title}`,
      entry.questionTrigger ? `  Vichocheo/Swali: ${entry.questionTrigger}` : '',
      `  Maarifa Rasmi: ${entry.content.slice(0, 1200)}`,
    ]
      .filter(Boolean)
      .join('\n');
    if (used + block.length + 2 > maxChars) continue;
    lines.push(block);
    used += block.length + 2;
    if (lines.length >= 16) break;
  }

  return lines.join('\n\n');
}
