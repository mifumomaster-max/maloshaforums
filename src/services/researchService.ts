import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';
import type {
  CreateResearchInput,
  ResearchAgentRole,
  ResearchChartSpec,
  ResearchKpi,
  ResearchLanguage,
  ResearchPhaseKey,
  ResearchReportRecord,
  ResearchSection,
  ResearchSource,
  ResearchStatus,
  ResearchSummaryStats,
} from '../types/research';

const COLLECTION_NAME = 'research_reports';
const LOCAL_CHECKPOINTS_KEY = 'malosha_research_checkpoints_v1';
const MAX_JSON_SECTIONS = 440000;
const MAX_JSON_CHARTS = 210000;
const MAX_JSON_SOURCES = 75000;
const MAX_JSON_KPIS = 18000;
const MAX_JSON_STATS = 9500;

export const RESEARCH_PHASE_ORDER: ResearchPhaseKey[] = [
  'plan_and_gather',
  'draft_chapters_a',
  'draft_chapters_b',
  'synthesize_charts_and_refs',
];

export function normalizeResearchKey(title: string, topic: string): string {
  return `${(title || '').trim()}|${(topic || '').trim()}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}| ]+/gu, '')
    .trim();
}

export function getCompletedPhases(report: ResearchReportRecord): Set<ResearchPhaseKey> {
  const done = new Set<ResearchPhaseKey>(report.summaryStats?.completedPhases || []);
  // Infer from already-saved report content so legacy/interrupted reports NEVER restart from step 1
  if (report.abstract && report.abstract.trim().length > 40) {
    done.add('plan_and_gather');
  }
  const secNums = new Set(
    report.sections.map((s) => Number(s.chapterNumber)).filter((n) => Number.isFinite(n))
  );
  if (
    (secNums.has(1) && secNums.has(2) && secNums.has(3)) ||
    report.sections.length >= 4
  ) {
    done.add('draft_chapters_a');
  }
  if (
    (secNums.has(5) && secNums.has(6) && secNums.has(7)) ||
    report.sections.length >= 8
  ) {
    done.add('draft_chapters_b');
  }
  if (report.charts.length >= 13 && report.status === 'completed') {
    done.add('synthesize_charts_and_refs');
  }
  return done;
}

export function getNextIncompletePhase(report: ResearchReportRecord): ResearchPhaseKey | null {
  const done = getCompletedPhases(report);
  for (const phase of RESEARCH_PHASE_ORDER) {
    if (!done.has(phase)) return phase;
  }
  if (report.charts.length < 13) return 'synthesize_charts_and_refs';
  return null;
}

export function mergeResearchReports(
  a: ResearchReportRecord,
  b: ResearchReportRecord
): ResearchReportRecord {
  // Keep the one with more completed content/words as the canonical ID
  const score = (r: ResearchReportRecord) =>
    r.sections.length * 1000 + r.charts.length * 500 + (r.summaryStats?.wordCount || 0) + (r.status === 'completed' ? 50000 : 0);
  const primary = score(a) >= score(b) ? a : b;
  const secondary = primary === a ? b : a;

  const sectionMap = new Map<string, ResearchSection>();
  for (const sec of [...secondary.sections, ...primary.sections]) {
    const key = sec.chapterNumber ? `ch_${sec.chapterNumber}` : sec.id;
    const prev = sectionMap.get(key);
    if (!prev || (sec.contentMarkdown || '').length >= (prev.contentMarkdown || '').length) {
      sectionMap.set(key, sec);
    }
  }
  const mergedSections = Array.from(sectionMap.values()).sort(
    (x, y) => Number(x.chapterNumber || 0) - Number(y.chapterNumber || 0)
  );

  const mergedCharts =
    primary.charts.length >= secondary.charts.length ? primary.charts : secondary.charts;
  const mergedSources = mergeUniqueSources(primary.sources, secondary.sources);
  const mergedAbstract =
    primary.abstract.length >= secondary.abstract.length ? primary.abstract : secondary.abstract;
  const mergedSubtitle = primary.subtitle || secondary.subtitle;
  const mergedKpis = primary.kpis.length >= secondary.kpis.length ? primary.kpis : secondary.kpis;
  const completedSet = new Set<ResearchPhaseKey>([
    ...getCompletedPhases(primary),
    ...getCompletedPhases(secondary),
  ]);

  const mergedBase: ResearchReportRecord = {
    ...primary,
    subtitle: mergedSubtitle,
    abstract: mergedAbstract,
    kpis: mergedKpis,
    sections: mergedSections,
    charts: mergedCharts,
    sources: mergedSources,
    isPublic: primary.isPublic || secondary.isPublic,
    updatedAtMs: Math.max(primary.updatedAtMs, secondary.updatedAtMs, Date.now()),
  };
  const nextPhase = getNextIncompletePhase({
    ...mergedBase,
    summaryStats: { ...primary.summaryStats, completedPhases: Array.from(completedSet) },
  });
  const isDone = nextPhase === null;
  const progressMap: Record<ResearchPhaseKey, number> = {
    plan_and_gather: 12,
    draft_chapters_a: 32,
    draft_chapters_b: 58,
    synthesize_charts_and_refs: 80,
  };

  return {
    ...mergedBase,
    status: isDone ? 'completed' : primary.status === 'error' ? 'stopped' : primary.status,
    progressPercent: isDone ? 100 : progressMap[nextPhase],
    currentPhase: isDone
      ? 'Imekamilika — Ripoti tayari kwa PDF & Kushare'
      : 'Imeunganishwa — Tayari kuendelea kutoka hatua iliyobaki',
    summaryStats: {
      ...primary.summaryStats,
      wordCount: countReportWords(mergedBase),
      chapterCount: mergedSections.length,
      figureCount: mergedCharts.length,
      sourceCount: mergedSources.length,
      completedPhases: Array.from(completedSet),
      researchBrief: primary.summaryStats?.researchBrief || secondary.summaryStats?.researchBrief || '',
      manualPause: false,
      errorMessage: undefined,
    },
  };
}

export function loadLocalResearchCheckpoints(): Record<string, ResearchReportRecord> {
  try {
    const raw = window.localStorage.getItem(LOCAL_CHECKPOINTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ResearchReportRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalResearchCheckpoint(report: ResearchReportRecord): void {
  try {
    const current = loadLocalResearchCheckpoints();
    current[report.id] = report;
    // Keep at most 8 most-recent checkpoints in localStorage
    const sortedEntries = Object.entries(current)
      .sort((a, b) => (b[1].updatedAtMs || 0) - (a[1].updatedAtMs || 0))
      .slice(0, 8);
    window.localStorage.setItem(
      LOCAL_CHECKPOINTS_KEY,
      JSON.stringify(Object.fromEntries(sortedEntries))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function removeLocalResearchCheckpoint(reportId: string): void {
  try {
    const current = loadLocalResearchCheckpoints();
    if (reportId in current) {
      delete current[reportId];
      window.localStorage.setItem(LOCAL_CHECKPOINTS_KEY, JSON.stringify(current));
    }
  } catch {
    // ignore
  }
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

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function makeResearchReportId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `res_${Date.now().toString(36)}_${rand}`.slice(0, 64);
}

export function buildResearchShareUrl(reportId: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://malosha-forums.web.app';
  return `${origin}/?research=${encodeURIComponent(reportId)}`;
}

export function sanitizePublicUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function countReportWords(report: { abstract: string; sections: ResearchSection[] }): number {
  const combined = [
    report.abstract || '',
    ...report.sections.map((s) => `${s.title} ${s.contentMarkdown} ${(s.keyTakeaways || []).join(' ')}`),
  ]
    .join(' ')
    .trim();
  if (!combined) return 0;
  return combined.split(/\s+/).filter(Boolean).length;
}

export function mergeUniqueSources(
  existing: ResearchSource[],
  incoming: ResearchSource[]
): ResearchSource[] {
  const seen = new Set<string>();
  const out: ResearchSource[] = [];
  for (const src of [...existing, ...incoming]) {
    const clean = sanitizePublicUrl(src.url);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push({
      ...src,
      id: `src_${out.length + 1}`,
      url: clean,
    });
    if (out.length >= 40) break;
  }
  return out;
}

function mapDocToReport(id: string, data: Record<string, unknown>): ResearchReportRecord {
  const validStatuses = new Set<ResearchStatus>([
    'scheduled',
    'running',
    'completed',
    'stopped',
    'error',
  ]);
  const validLangs = new Set<ResearchLanguage>(['sw', 'en', 'bilingual']);
  const rawStatus = String(data.status || 'completed') as ResearchStatus;
  const rawLang = String(data.language || 'sw') as ResearchLanguage;
  const rawAgents = Array.isArray(data.agents)
    ? (data.agents.map((a) => String(a)) as ResearchAgentRole[])
    : (['synthesis_editor'] as ResearchAgentRole[]);

  const sections = safeJsonParse<ResearchSection[]>(data.sectionsJson, []);
  const charts = safeJsonParse<ResearchChartSpec[]>(data.chartsJson, []);
  const sources = safeJsonParse<ResearchSource[]>(data.sourcesJson, []).filter((s) =>
    Boolean(sanitizePublicUrl(s.url))
  );
  const kpis = safeJsonParse<ResearchKpi[]>(data.kpisJson, []);
  const summaryStats = safeJsonParse<ResearchSummaryStats>(data.summaryStatsJson, {
    wordCount: 0,
    chapterCount: sections.length,
    figureCount: charts.length,
    sourceCount: sources.length,
    durationMinutes: 0,
  });

  return {
    id,
    title: String(data.title || 'Ripoti ya Utafiti').slice(0, 240),
    subtitle: String(data.subtitle || '').slice(0, 360),
    topic: String(data.topic || '').slice(0, 600),
    researchQuestions: String(data.researchQuestions || '').slice(0, 3000),
    language: validLangs.has(rawLang) ? rawLang : 'sw',
    status: validStatuses.has(rawStatus) ? rawStatus : 'completed',
    agents: rawAgents.length > 0 ? rawAgents : ['synthesis_editor'],
    startAtIso: String(data.startAtIso || ''),
    endAtIso: String(data.endAtIso || ''),
    currentPhase: String(data.currentPhase || ''),
    progressPercent: Math.min(100, Math.max(0, Math.round(Number(data.progressPercent) || 0))),
    isPublic: Boolean(data.isPublic),
    abstract: String(data.abstract || ''),
    kpis: Array.isArray(kpis) ? kpis : [],
    sections: Array.isArray(sections) ? sections : [],
    charts: Array.isArray(charts) ? charts : [],
    sources,
    summaryStats,
    authorId: String(data.authorId || ''),
    authorName: String(data.authorName || 'Mtafiti'),
    createdAtMs: safeTimestampMs(data.createdAt),
    updatedAtMs: safeTimestampMs(data.updatedAt),
  };
}

function serializeBounded<T>(value: T, maxLen: number): string {
  const str = JSON.stringify(value);
  if (str.length <= maxLen) return str;
  if (Array.isArray(value)) {
    const copy = [...value];
    while (copy.length > 1) {
      copy.pop();
      const shrunk = JSON.stringify(copy);
      if (shrunk.length <= maxLen) return shrunk;
    }
  }
  return str.slice(0, maxLen);
}

function buildFirestorePayload(report: ResearchReportRecord) {
  const sectionsJson = serializeBounded(report.sections, MAX_JSON_SECTIONS);
  const chartsJson = serializeBounded(report.charts, MAX_JSON_CHARTS);
  const sourcesJson = serializeBounded(report.sources, MAX_JSON_SOURCES);
  const kpisJson = serializeBounded(report.kpis, MAX_JSON_KPIS);
  const summaryStatsJson = serializeBounded(report.summaryStats, MAX_JSON_STATS);

  return {
    id: report.id.slice(0, 128),
    title: report.title.trim().slice(0, 240) || 'Ripoti ya Utafiti',
    subtitle: report.subtitle.trim().slice(0, 360),
    topic: report.topic.trim().slice(0, 600) || report.title.trim().slice(0, 600),
    researchQuestions: report.researchQuestions.trim().slice(0, 3000),
    language: report.language,
    status: report.status,
    agents: report.agents.slice(0, 10),
    startAtIso: (report.startAtIso || '').slice(0, 60),
    endAtIso: (report.endAtIso || '').slice(0, 60),
    currentPhase: (report.currentPhase || '').slice(0, 160),
    progressPercent: Math.min(100, Math.max(0, Math.round(report.progressPercent || 0))),
    isPublic: Boolean(report.isPublic),
    abstract: (report.abstract || '').slice(0, 6000),
    kpisJson,
    sectionsJson,
    chartsJson,
    sourcesJson,
    summaryStatsJson,
    authorId: report.authorId,
    authorName: (report.authorName || 'Mtafiti').trim().slice(0, 100) || 'Mtafiti',
  };
}

export function createInitialResearchReport(
  input: CreateResearchInput,
  author: { uid: string; displayName: string }
): ResearchReportRecord {
  const id = makeResearchReportId();
  const now = Date.now();
  const startMs = Date.parse(input.startAtIso);
  const endMs = Date.parse(input.endAtIso);
  const isFuture = Number.isFinite(startMs) && startMs > now + 15000;
  const durationMinutes =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs
      ? Math.max(1, Math.round((endMs - startMs) / 60000))
      : 2;

  return {
    id,
    title: input.title.trim() || input.topic.trim().slice(0, 120),
    subtitle: '',
    topic: input.topic.trim(),
    researchQuestions: input.researchQuestions.trim(),
    language: input.language,
    status: isFuture ? 'scheduled' : 'running',
    agents: input.agents.length > 0 ? input.agents : ['literature_review', 'global_news', 'quantitative_data', 'east_africa_context', 'policy_risk', 'synthesis_editor'],
    startAtIso: input.startAtIso,
    endAtIso: input.endAtIso,
    currentPhase: isFuture ? 'Imepangwa — Inasubiri muda wa kuanza' : 'Awamu ya 1: Kukusanya vyanzo vya dunia',
    progressPercent: isFuture ? 0 : 8,
    isPublic: input.isPublic,
    abstract: '',
    kpis: [],
    sections: [],
    charts: [],
    sources: [],
    summaryStats: {
      wordCount: 0,
      chapterCount: 0,
      figureCount: 0,
      sourceCount: 0,
      durationMinutes,
    },
    authorId: author.uid,
    authorName: author.displayName || 'Msimamizi',
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function saveResearchReport(
  report: ResearchReportRecord,
  isNew: boolean
): Promise<void> {
  // Always mirror checkpoint locally so offline / phone shutdown NEVER loses progress
  saveLocalResearchCheckpoint(report);
  const ref = doc(db, COLLECTION_NAME, report.id);
  const payload = buildFirestorePayload(report);
  if (isNew) {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  }
  if (report.status === 'completed') {
    removeLocalResearchCheckpoint(report.id);
  }
}

export async function listResearchReports(): Promise<ResearchReportRecord[]> {
  const q = query(collection(db, COLLECTION_NAME), orderBy('updatedAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapDocToReport(d.id, d.data() as Record<string, unknown>));
}

export async function getResearchReportById(
  reportId: string
): Promise<ResearchReportRecord | null> {
  const cleanId = reportId.trim();
  if (!cleanId || cleanId.length > 128) return null;
  const snap = await getDoc(doc(db, COLLECTION_NAME, cleanId));
  if (!snap.exists()) return null;
  return mapDocToReport(snap.id, snap.data() as Record<string, unknown>);
}

export async function toggleResearchReportPublic(
  report: ResearchReportRecord,
  isPublic: boolean
): Promise<void> {
  const updated: ResearchReportRecord = { ...report, isPublic, updatedAtMs: Date.now() };
  await saveResearchReport(updated, false);
}

export async function deleteResearchReport(reportId: string): Promise<void> {
  removeLocalResearchCheckpoint(reportId);
  await deleteDoc(doc(db, COLLECTION_NAME, reportId));
}

export interface ResearchPhaseResponse {
  phase: ResearchPhaseKey;
  subtitle?: string;
  abstract?: string;
  kpis?: ResearchKpi[];
  researchBrief?: string;
  sections?: ResearchSection[];
  charts?: ResearchChartSpec[];
  closingSection?: ResearchSection | null;
  sources?: ResearchSource[];
}

export async function runResearchPhase(params: {
  user: User;
  phase: ResearchPhaseKey;
  title: string;
  topic: string;
  researchQuestions: string;
  language: ResearchLanguage;
  agents: ResearchAgentRole[];
  priorSummary: string;
  signal?: AbortSignal;
}): Promise<ResearchPhaseResponse> {
  const idToken = await params.user.getIdToken();
  const resp = await fetch('/api/malosha-research', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      userUid: params.user.uid,
      phase: params.phase,
      title: params.title,
      topic: params.topic,
      researchQuestions: params.researchQuestions,
      language: params.language,
      agents: params.agents,
      priorSummary: params.priorSummary,
    }),
    signal: params.signal,
  });

  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    throw new Error(
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Hitilafu ya seva (${resp.status}) kwenye awamu ya ${params.phase}.`
    );
  }
  return data as unknown as ResearchPhaseResponse;
}
