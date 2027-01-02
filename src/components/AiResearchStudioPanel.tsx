import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Globe,
  Loader2,
  Lock,
  Play,
  Printer,
  RefreshCw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  RESEARCH_AGENTS,
  type ResearchAgentRole,
  type ResearchLanguage,
  type ResearchPhaseKey,
  type ResearchReportRecord,
} from '../types/research';
import {
  buildResearchShareUrl,
  countReportWords,
  createInitialResearchReport,
  deleteResearchReport,
  getCompletedPhases,
  getNextIncompletePhase,
  listResearchReports,
  loadLocalResearchCheckpoints,
  mergeResearchReports,
  mergeUniqueSources,
  normalizeResearchKey,
  removeLocalResearchCheckpoint,
  runResearchPhase,
  saveLocalResearchCheckpoint,
  saveResearchReport,
  toggleResearchReportPublic,
} from '../services/researchService';
import { ResearchReportViewer } from './ResearchReportViewer';

interface AiResearchStudioPanelProps {
  user: User;
  authorName: string;
  onClose?: () => void;
}

const PHASE_STEPS: Array<{ key: ResearchPhaseKey; labelSw: string; pct: number }> = [
  { key: 'plan_and_gather', labelSw: 'Awamu 1: Ukusanyaji wa Vyanzo & Ikisiri', pct: 24 },
  { key: 'draft_chapters_a', labelSw: 'Awamu 2: Uandishi wa Sura 1–4', pct: 52 },
  { key: 'draft_chapters_b', labelSw: 'Awamu 3: Uandishi wa Sura 5–8', pct: 78 },
  { key: 'synthesize_charts_and_refs', labelSw: 'Awamu 4: Michoro 14+ & Marejeleo', pct: 100 },
];

function toLocalDatetimeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function formatCountdown(targetIso: string, nowMs: number): string {
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) return '—';
  const diffSec = Math.max(0, Math.round((targetMs - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs} saa ${mins % 60} dk`;
  }
  return `${mins} dk ${secs} sek`;
}

export const AiResearchStudioPanel: React.FC<AiResearchStudioPanelProps> = ({
  user,
  authorName,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'create' | 'live' | 'library'>('library');
  const [reports, setReports] = useState<ResearchReportRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Selected report viewer
  const [viewingReport, setViewingReport] = useState<ResearchReportRecord | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [researchQuestions, setResearchQuestions] = useState('');
  const [language, setLanguage] = useState<ResearchLanguage>('sw');
  const [selectedAgents, setSelectedAgents] = useState<ResearchAgentRole[]>(
    RESEARCH_AGENTS.map((a) => a.id)
  );
  const [startAtLocal, setStartAtLocal] = useState(() => toLocalDatetimeValue(new Date()));
  const [endAtLocal, setEndAtLocal] = useState(() =>
    toLocalDatetimeValue(new Date(Date.now() + 10 * 60 * 1000))
  );
  const [isPublic, setIsPublic] = useState(true);

  // Live runner state
  const [activeRun, setActiveRun] = useState<ResearchReportRecord | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const abortRef = useRef<AbortController | null>(null);
  const scheduleTimerRef = useRef<number | null>(null);
  const manualStopRef = useRef(false);
  const executingRef = useRef(false);
  const reportsRef = useRef<ResearchReportRecord[]>([]);
  const mountedRef = useRef(true);
  const autoResumedIdsRef = useRef<Set<string>>(new Set());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [mergingDuplicates, setMergingDuplicates] = useState(false);

  useEffect(() => {
    reportsRef.current = reports;
  }, [reports]);

  const showToast = useCallback((msg: string) => {
    if (!mountedRef.current) return;
    setFeedback(msg);
    window.setTimeout(() => {
      if (mountedRef.current) {
        setFeedback((prev) => (prev === msg ? null : prev));
      }
    }, 4000);
  }, []);

  const loadReports = useCallback(async (): Promise<ResearchReportRecord[]> => {
    setLoadingList(true);
    setError(null);
    const localMap = loadLocalResearchCheckpoints();
    try {
      const cloudList = await listResearchReports();
      // Merge with any newer local checkpoint so offline progress is never lost
      const mergedMap = new Map<string, ResearchReportRecord>();
      for (const item of cloudList) {
        const local = localMap[item.id];
        if (local && (local.sections.length > item.sections.length || local.charts.length > item.charts.length)) {
          mergedMap.set(item.id, mergeResearchReports(item, local));
        } else {
          mergedMap.set(item.id, item);
        }
      }
      for (const [id, local] of Object.entries(localMap)) {
        if (!mergedMap.has(id) && local.status !== 'completed') {
          mergedMap.set(id, local);
        }
      }
      const list = Array.from(mergedMap.values()).sort(
        (a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0)
      );
      if (mountedRef.current) {
        setReports(list);
      }
      return list;
    } catch (err) {
      const fallbackList = Object.values(localMap).sort(
        (a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0)
      );
      if (mountedRef.current) {
        if (fallbackList.length > 0) setReports(fallbackList);
        setError(
          err instanceof Error
            ? err.message
            : 'Imeshindwa kupakia maktaba ya tafiti kutoka Firebase.'
        );
      }
      return fallbackList;
    } finally {
      if (mountedRef.current) setLoadingList(false);
    }
  }, []);

  const toggleAgent = (role: ResearchAgentRole) => {
    setSelectedAgents((prev) => {
      if (prev.includes(role)) {
        return prev.length > 1 ? prev.filter((r) => r !== role) : prev;
      }
      return [...prev, role];
    });
  };

  const executeResearchPipeline = useCallback(
    async (
      initialReport: ResearchReportRecord,
      isBrandNew: boolean,
      startImmediately: boolean,
      isAutoResume = false
    ) => {
      if (executingRef.current) return;
      manualStopRef.current = false;
      executingRef.current = true;
      if (mountedRef.current) setError(null);

      let working: ResearchReportRecord = {
        ...initialReport,
        summaryStats: {
          ...initialReport.summaryStats,
          manualPause: false,
          errorMessage: undefined,
        },
      };

      const completedSet = getCompletedPhases(working);
      let briefText = working.summaryStats?.researchBrief || '';

      // Save checkpoint locally first (survives instant offline/phone sleep)
      saveLocalResearchCheckpoint(working);
      if (mountedRef.current) {
        setReports((prev) => [working, ...prev.filter((r) => r.id !== working.id)]);
        setActiveRun(working);
        if (!isAutoResume) setActiveTab('live');
      }

      try {
        await saveResearchReport(working, isBrandNew);
      } catch (err) {
        // Offline while trying to start? Keep checkpoint locally & auto-resume once online
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          executingRef.current = false;
          showToast('Mtandao haupo — utafiti utaendelea kiotomatiki mtandao ukirudi.');
          return;
        }
        if (isBrandNew) {
          executingRef.current = false;
          if (mountedRef.current) {
            setError(
              err instanceof Error ? err.message : 'Imeshindwa kuanzisha utafiti kwenye Firebase.'
            );
          }
          return;
        }
      }

      const startMs = Date.parse(working.startAtIso);
      const waitMs =
        !startImmediately && Number.isFinite(startMs) ? startMs - Date.now() : 0;

      if (waitMs > 10000) {
        executingRef.current = false;
        showToast('Utafiti umepangwa! Utaanza kiotomatiki muda ukifika.');
        scheduleTimerRef.current = window.setTimeout(() => {
          if (!manualStopRef.current && mountedRef.current) {
            void executeResearchPipeline(
              {
                ...working,
                status: 'running',
                currentPhase: PHASE_STEPS[0].labelSw,
                progressPercent: Math.max(8, working.progressPercent),
              },
              false,
              true
            );
          }
        }, Math.min(waitMs, 24 * 60 * 60 * 1000));
        return;
      }

      if (mountedRef.current) setIsExecuting(true);
      const controller = new AbortController();
      abortRef.current = controller;

      const endMs = Date.parse(working.endAtIso);
      const totalWindowMs =
        Number.isFinite(endMs) && endMs > Date.now()
          ? Math.min(endMs - Date.now(), 20 * 60 * 1000)
          : 0;
      const paceGapMs =
        !isAutoResume && totalWindowMs > 120000
          ? Math.min(14000, Math.round(totalWindowMs / 28))
          : 0;

      try {
        for (let stepIdx = 0; stepIdx < PHASE_STEPS.length; stepIdx += 1) {
          const step = PHASE_STEPS[stepIdx];

          // CRITICAL: Skip any phase already saved! Never restart from step 1!
          if (completedSet.has(step.key)) {
            continue;
          }

          if (manualStopRef.current) {
            working = {
              ...working,
              status: 'stopped',
              currentPhase: 'Umesimamishwa kwa muda na msimamizi',
              summaryStats: {
                ...working.summaryStats,
                completedPhases: Array.from(completedSet),
                researchBrief: briefText,
                manualPause: true,
              },
              updatedAtMs: Date.now(),
            };
            await saveResearchReport(working, false).catch(() => {});
            if (mountedRef.current) {
              setActiveRun(working);
              setReports((prev) => [working, ...prev.filter((r) => r.id !== working.id)]);
            }
            showToast('Utafiti umesimamishwa. Hatua zilizokamilika zimehifadhiwa.');
            return;
          }

          // If offline mid-pipeline, preserve checkpoint as 'running' (NOT stopped/error)
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            working = {
              ...working,
              status: 'running',
              currentPhase: `Unasubiri mtandao (${step.labelSw})`,
              summaryStats: {
                ...working.summaryStats,
                completedPhases: Array.from(completedSet),
                researchBrief: briefText,
                manualPause: false,
              },
              updatedAtMs: Date.now(),
            };
            saveLocalResearchCheckpoint(working);
            if (mountedRef.current) {
              setActiveRun(working);
              setReports((prev) => [working, ...prev.filter((r) => r.id !== working.id)]);
            }
            showToast('Mtandao umekatika — utafiti utaendelea automatic ukirudi hewani.');
            return;
          }

          working = {
            ...working,
            status: 'running',
            currentPhase: step.labelSw,
            progressPercent: Math.max(working.progressPercent, Math.round(step.pct * 0.72)),
            summaryStats: {
              ...working.summaryStats,
              completedPhases: Array.from(completedSet),
              researchBrief: briefText,
              manualPause: false,
            },
            updatedAtMs: Date.now(),
          };
          saveLocalResearchCheckpoint(working);
          if (mountedRef.current) {
            setActiveRun(working);
            setReports((prev) => [working, ...prev.filter((r) => r.id !== working.id)]);
          }
          await saveResearchReport(working, false).catch(() => {});

          const priorSummary = [
            briefText,
            working.abstract ? `Abstract: ${working.abstract.slice(0, 700)}` : '',
            working.sections
              .map((s) => `Sura ${s.chapterNumber} (${s.title}): ${s.keyTakeaways.join('; ')}`)
              .join('\n'),
          ]
            .filter(Boolean)
            .join('\n\n')
            .slice(0, 4800);

          const res = await runResearchPhase({
            user,
            phase: step.key,
            title: working.title,
            topic: working.topic,
            researchQuestions: working.researchQuestions,
            language: working.language,
            agents: working.agents,
            priorSummary,
            signal: controller.signal,
          });

          if (step.key === 'plan_and_gather') {
            briefText = res.researchBrief || briefText;
            working = {
              ...working,
              subtitle: res.subtitle || working.subtitle,
              abstract: res.abstract || working.abstract,
              kpis: res.kpis?.length ? res.kpis : working.kpis,
              sources: mergeUniqueSources(working.sources, res.sources || []),
            };
          } else if (step.key === 'draft_chapters_a' || step.key === 'draft_chapters_b') {
            const incomingSections = res.sections || [];
            const existingMap = new Map(
              working.sections.map((s) => [s.chapterNumber ? `ch_${s.chapterNumber}` : s.id, s])
            );
            for (const sec of incomingSections) {
              const key = sec.chapterNumber ? `ch_${sec.chapterNumber}` : sec.id;
              existingMap.set(key, sec);
            }
            const ordered = Array.from(existingMap.values()).sort(
              (a, b) => Number(a.chapterNumber || 0) - Number(b.chapterNumber || 0)
            );
            working = {
              ...working,
              sections: ordered,
              sources: mergeUniqueSources(working.sources, res.sources || []),
            };
          } else {
            const nextSections = [...working.sections];
            if (res.closingSection && !nextSections.some((s) => s.id === 'ch9' || s.chapterNumber === '9')) {
              nextSections.push(res.closingSection);
            }
            working = {
              ...working,
              sections: nextSections,
              charts: res.charts && res.charts.length > 0 ? res.charts : working.charts,
              sources: mergeUniqueSources(working.sources, res.sources || []),
            };
          }

          completedSet.add(step.key);
          const wordCount = countReportWords(working);
          working = {
            ...working,
            progressPercent: Math.max(working.progressPercent, step.pct),
            summaryStats: {
              ...working.summaryStats,
              wordCount,
              chapterCount: working.sections.length,
              figureCount: working.charts.length,
              sourceCount: working.sources.length,
              completedPhases: Array.from(completedSet),
              researchBrief: briefText,
              manualPause: false,
              errorMessage: undefined,
            },
            updatedAtMs: Date.now(),
          };
          saveLocalResearchCheckpoint(working);
          if (mountedRef.current) {
            setActiveRun(working);
            setReports((prev) => [working, ...prev.filter((r) => r.id !== working.id)]);
          }
          await saveResearchReport(working, false).catch(() => {});

          if (paceGapMs > 0 && stepIdx < PHASE_STEPS.length - 1) {
            await new Promise((resolve) => window.setTimeout(resolve, paceGapMs));
          }
        }

        working = {
          ...working,
          status: 'completed',
          currentPhase: 'Imekamilika — Ripoti moja kamili tayari kwa PDF & Kushare',
          progressPercent: 100,
          summaryStats: {
            ...working.summaryStats,
            wordCount: countReportWords(working),
            chapterCount: working.sections.length,
            figureCount: working.charts.length,
            sourceCount: working.sources.length,
            completedPhases: PHASE_STEPS.map((p) => p.key),
            researchBrief: briefText,
            manualPause: false,
            errorMessage: undefined,
            completedAtIso: new Date().toISOString(),
          },
          updatedAtMs: Date.now(),
        };
        await saveResearchReport(working, false).catch(() => {});
        removeLocalResearchCheckpoint(working.id);
        if (mountedRef.current) {
          setActiveRun(working);
          setReports((prev) => [working, ...prev.filter((r) => r.id !== working.id)]);
        }
        showToast(
          `Utafiti umekamilika! Ripoti 1 yenye sura ${working.sections.length} na michoro ${working.charts.length} iko tayari.`
        );
      } catch (err) {
        if (manualStopRef.current) {
          working = {
            ...working,
            status: 'stopped',
            currentPhase: 'Umesimamishwa kwa muda na msimamizi',
            summaryStats: {
              ...working.summaryStats,
              completedPhases: Array.from(completedSet),
              researchBrief: briefText,
              manualPause: true,
            },
            updatedAtMs: Date.now(),
          };
          await saveResearchReport(working, false).catch(() => {});
          if (mountedRef.current) {
            setActiveRun(working);
            setReports((prev) => [working, ...prev.filter((r) => r.id !== working.id)]);
          }
          return;
        }
        // Network disconnect / phone sleep abort: keep status='running' so it AUTO-RESUMES!
        const isNetError =
          (typeof navigator !== 'undefined' && !navigator.onLine) ||
          controller.signal.aborted ||
          (err instanceof TypeError && /fetch|network/i.test(err.message));

        const msg = err instanceof Error ? err.message : 'Hitilafu isiyotarajiwa kwenye utafiti.';
        working = {
          ...working,
          status: isNetError ? 'running' : 'error',
          currentPhase: isNetError
            ? 'Mtandao umekatika — itaendelea automatic ukirudi'
            : `Hitilafu (inaweza kuendelea): ${msg.slice(0, 100)}`,
          summaryStats: {
            ...working.summaryStats,
            completedPhases: Array.from(completedSet),
            researchBrief: briefText,
            manualPause: false,
            errorMessage: isNetError ? undefined : msg,
          },
          updatedAtMs: Date.now(),
        };
        saveLocalResearchCheckpoint(working);
        await saveResearchReport(working, false).catch(() => {});
        if (mountedRef.current) {
          setActiveRun(working);
          setReports((prev) => [working, ...prev.filter((r) => r.id !== working.id)]);
          if (!isNetError) setError(msg);
          else showToast('Mtandao umekatika — maendeleo yamehifadhiwa na utaendelea automatic.');
        }
      } finally {
        executingRef.current = false;
        if (mountedRef.current) setIsExecuting(false);
        abortRef.current = null;
      }
    },
    [user, showToast]
  );

  // Initial load + automatic resume of any unfinished, non-paused report
  useEffect(() => {
    mountedRef.current = true;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);

    void loadReports().then((loaded) => {
      if (!mountedRef.current || executingRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const resumable = loaded.find(
        (r) =>
          r.status !== 'completed' &&
          !r.summaryStats?.manualPause &&
          (r.status === 'running' ||
            r.status === 'error' ||
            (r.status === 'scheduled' && Date.parse(r.startAtIso) <= Date.now())) &&
          getNextIncompletePhase(r) !== null &&
          !autoResumedIdsRef.current.has(r.id)
      );
      if (resumable) {
        autoResumedIdsRef.current.add(resumable.id);
        showToast(`Inaendeleza utafiti "${resumable.title}" kutoka hatua iliyobaki...`);
        void executeResearchPipeline(resumable, false, true, true);
      }
    });

    const handleOnline = () => {
      setIsOnline(true);
      if (executingRef.current) return;
      const candidate = reportsRef.current.find(
        (r) =>
          r.status !== 'completed' &&
          !r.summaryStats?.manualPause &&
          (r.status === 'running' || r.status === 'error' || r.status === 'stopped') &&
          getNextIncompletePhase(r) !== null
      );
      if (candidate) {
        showToast(`Mtandao umerudi! Inaendeleza "${candidate.title}" automatic...`);
        void executeResearchPipeline(candidate, false, true, true);
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      showToast('Mtandao umekatika — maendeleo yamehifadhiwa salama.');
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && !executingRef.current) {
        const candidate = reportsRef.current.find(
          (r) =>
            r.status !== 'completed' &&
            !r.summaryStats?.manualPause &&
            r.status === 'running' &&
            getNextIncompletePhase(r) !== null
        );
        if (candidate) {
          void executeResearchPipeline(candidate, false, true, true);
        }
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      mountedRef.current = false;
      window.clearInterval(id);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (scheduleTimerRef.current) window.clearTimeout(scheduleTimerRef.current);
      // Do NOT mark report as stopped on unmount/screen-lock — abort HTTP only so it resumes automatically!
      abortRef.current?.abort();
    };
  }, [loadReports, executeResearchPipeline, showToast]);

  const handleStartForm = (e: React.FormEvent, forceImmediate: boolean) => {
    e.preventDefault();
    const cleanTopic = topic.trim() || title.trim();
    if (!cleanTopic) {
      setError('Tafadhali andika Mada au Kichwa cha utafiti.');
      return;
    }
    const cleanTitle = title.trim() || cleanTopic.slice(0, 120);
    const key = normalizeResearchKey(cleanTitle, cleanTopic);

    // Prevent creating duplicate files for the exact same unfinished research topic!
    const existingMatch = reports.find(
      (r) => normalizeResearchKey(r.title, r.topic) === key && r.status !== 'completed'
    );
    if (existingMatch) {
      showToast('Tafiti hii tayari ipo! Inaendelea kwenye faili moja bila kurudia.');
      void executeResearchPipeline(existingMatch, false, true);
      return;
    }

    const startIso = forceImmediate
      ? new Date().toISOString()
      : new Date(startAtLocal).toISOString();
    const endDate = new Date(endAtLocal);
    const endIso =
      Number.isFinite(endDate.getTime()) && endDate.getTime() > Date.parse(startIso)
        ? endDate.toISOString()
        : new Date(Date.parse(startIso) + 10 * 60 * 1000).toISOString();

    const record = createInitialResearchReport(
      {
        title: cleanTitle,
        topic: cleanTopic,
        researchQuestions,
        language,
        agents: selectedAgents,
        startAtIso: startIso,
        endAtIso: endIso,
        isPublic,
      },
      { uid: user.uid, displayName: authorName || user.displayName || 'Msimamizi' }
    );
    void executeResearchPipeline(record, true, forceImmediate);
  };

  const handleStop = () => {
    manualStopRef.current = true;
    if (scheduleTimerRef.current) {
      window.clearTimeout(scheduleTimerRef.current);
      scheduleTimerRef.current = null;
    }
    abortRef.current?.abort();
  };

  const duplicateGroups = useMemo(() => {
    const groups = new Map<string, ResearchReportRecord[]>();
    for (const r of reports) {
      const k = normalizeResearchKey(r.title, r.topic);
      if (!k) continue;
      const arr = groups.get(k) || [];
      arr.push(r);
      groups.set(k, arr);
    }
    return Array.from(groups.values()).filter((g) => g.length > 1);
  }, [reports]);

  const handleMergeAllDuplicates = async () => {
    if (duplicateGroups.length === 0 || mergingDuplicates) return;
    setMergingDuplicates(true);
    setError(null);
    try {
      let mergedCount = 0;
      let removedCount = 0;
      for (const group of duplicateGroups) {
        let acc = group[0];
        const toDeleteIds: string[] = [];
        for (let i = 1; i < group.length; i += 1) {
          const prevId = acc.id;
          const next = group[i];
          acc = mergeResearchReports(acc, next);
          const droppedId = acc.id === prevId ? next.id : prevId;
          toDeleteIds.push(droppedId);
        }
        await saveResearchReport(acc, false);
        for (const delId of toDeleteIds) {
          await deleteResearchReport(delId).catch(() => {});
          removedCount += 1;
        }
        mergedCount += 1;
      }
      await loadReports();
      showToast(
        `Nakala ${removedCount} zimeunganishwa kuwa ripoti ${mergedCount} safi!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindwa kuunganisha nakala.');
    } finally {
      setMergingDuplicates(false);
    }
  };

  const handleTogglePublic = async (report: ResearchReportRecord, nextPublic: boolean) => {
    try {
      await toggleResearchReportPublic(report, nextPublic);
      const updated = { ...report, isPublic: nextPublic, updatedAtMs: Date.now() };
      setReports((prev) => prev.map((r) => (r.id === report.id ? updated : r)));
      if (viewingReport?.id === report.id) setViewingReport(updated);
      if (activeRun?.id === report.id) setActiveRun(updated);
      showToast(
        nextPublic
          ? 'Link ya utafiti sasa iko WAZI kwa yeyote anayepokea link hiyo.'
          : 'Tafiti imefungwa kuwa BINAFSI.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindwa kubadili ruhusa ya kushare.');
    }
  };

  const handleCopyShareLink = async (reportId: string) => {
    const url = buildResearchShareUrl(reportId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(reportId);
      showToast('Link ya kusoma tafiti pekee imenakiliwa!');
      window.setTimeout(() => setCopiedId((p) => (p === reportId ? null : p)), 2500);
    } catch {
      // silent
    }
  };

  const handleDelete = async (reportId: string) => {
    try {
      await deleteResearchReport(reportId);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      if (activeRun?.id === reportId) setActiveRun(null);
      if (viewingReport?.id === reportId) setViewingReport(null);
      setConfirmDeleteId(null);
      showToast('Ripoti imefutwa kwenye maktaba.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindwa kufuta ripoti.');
    }
  };

  const completedCount = useMemo(
    () => reports.filter((r) => r.status === 'completed').length,
    [reports]
  );

  // Fullscreen Report Viewer (Print / PDF / Read)
  if (viewingReport) {
    return (
      <div className="fixed inset-0 z-[120] overflow-y-auto bg-slate-100">
        <ResearchReportViewer
          report={viewingReport}
          onBack={() => setViewingReport(null)}
          onTogglePublic={(nextPub) => handleTogglePublic(viewingReport, nextPub)}
        />
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-950 via-teal-950 to-emerald-900 text-white px-5 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5 text-amber-300" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-base leading-tight truncate">
              Utafiti wa AI (Multi-Agent Research Studio)
            </h3>
            <p className="text-xs text-emerald-100/80 mt-0.5 truncate">
              Mawakala 6 • Ripoti za kisomi zenye michoro 12+ • PDF & Share Link ({completedCount}{' '}
              zimekamilika)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadReports()}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
            title="Onyesha upya"
          >
            <RefreshCw className={`w-4 h-4 ${loadingList ? 'animate-spin' : ''}`} />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
              title="Funga"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 px-4 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('create')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition ${
            activeTab === 'create'
              ? 'bg-teal-700 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <CalendarClock className="w-3.5 h-3.5" />
          Tafiti Mpya
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('live')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition ${
            activeTab === 'live'
              ? 'bg-teal-700 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          Mwenendo {isExecuting && '(Inaendelea...)'}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('library')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition ${
            activeTab === 'library'
              ? 'bg-teal-700 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Maktaba ya Tafiti ({reports.length})
        </button>
      </div>

      <div className="p-4 space-y-4">
        {feedback && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* CREATE / SCHEDULE TAB */}
        {activeTab === 'create' && (
          <form onSubmit={(e) => handleStartForm(e, false)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Kichwa cha Ripoti *
                </label>
                <input
                  type="text"
                  required
                  maxLength={220}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Mfano: Mustakabali wa AI katika Elimu Tanzania 2026"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Lugha ya Ripoti
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as ResearchLanguage)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="sw">Kiswahili (Kisomi)</option>
                  <option value="en">English (Academic)</option>
                  <option value="bilingual">Kiswahili + English Terms</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Mada Kuu & Wigo wa Utafiti *
              </label>
              <textarea
                rows={2}
                required
                maxLength={600}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Eleza kwa ufupi unataka mawakala wa AI watafiti nini kutoka Tanzania, Afrika Mashariki na dunia..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Maswali Mahususi ya Utafiti (si lazima)
              </label>
              <textarea
                rows={3}
                maxLength={2400}
                value={researchQuestions}
                onChange={(e) => setResearchQuestions(e.target.value)}
                placeholder="1. Hali halisi ikoje Tanzania?\n2. Nini tunajifunza kutoka Kenya, Afrika na dunia?\n3. Sera zipi zinahitajika?"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>

            {/* Agents */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                Chagua Mawakala wa AI ({selectedAgents.length}/6)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {RESEARCH_AGENTS.map((agent) => {
                  const active = selectedAgents.includes(agent.id);
                  return (
                    <button
                      type="button"
                      key={agent.id}
                      onClick={() => toggleAgent(agent.id)}
                      className={`text-left p-2.5 rounded-xl border transition ${
                        active
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 opacity-75'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: agent.color }}
                        />
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {agent.labelSw}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {agent.descriptionSw}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Schedule start/end */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Muda wa Kuanza Utafiti
                </label>
                <input
                  type="datetime-local"
                  value={startAtLocal}
                  onChange={(e) => setStartAtLocal(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Muda wa Kumaliza Utafiti
                </label>
                <input
                  type="datetime-local"
                  value={endAtLocal}
                  onChange={(e) => setEndAtLocal(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Washa Link ya Kushare (watu waone tafiti hii tu)
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={isExecuting}
                  className="px-4 py-2 rounded-xl border border-teal-700 text-teal-800 dark:text-teal-200 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  Panga Muda
                </button>
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={(e) => handleStartForm(e, true)}
                  className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  Anza Sasa hivi
                </button>
              </div>
            </div>
          </form>
        )}

        {/* LIVE PROGRESS TAB */}
        {activeTab === 'live' && (
          <div className="space-y-4">
            {!activeRun ? (
              <div className="py-10 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50">
                <Activity className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  Hakuna utafiti unaoendelea sasa hivi
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Anzisha utafiti mpya au fungua ripoti kutoka Maktaba ya Tafiti.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                        {activeRun.status === 'completed'
                          ? 'Imekamilika'
                          : activeRun.status === 'scheduled'
                            ? 'Imepangwa'
                            : activeRun.status === 'running'
                              ? 'Inaendelea Sasa'
                              : activeRun.status === 'stopped'
                                ? 'Imesimamishwa'
                                : 'Hitilafu'}
                      </span>
                      <h4 className="font-extrabold text-base text-slate-900">
                        {activeRun.title}
                      </h4>
                      <p className="text-xs text-slate-600 mt-0.5">{activeRun.currentPhase}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {activeRun.status === 'scheduled' && (
                        <button
                          type="button"
                          onClick={() => void executeResearchPipeline(activeRun, false, true)}
                          className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Anza Sasa
                        </button>
                      )}
                      {isExecuting && (
                        <button
                          type="button"
                          onClick={handleStop}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Square className="w-3.5 h-3.5" />
                          Simamisha
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setViewingReport(activeRun)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Soma / Print PDF
                      </button>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div>
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1">
                      <span>Maendeleo: {activeRun.progressPercent}%</span>
                      <span>
                        {activeRun.status === 'scheduled'
                          ? `Inaanza baada ya: ${formatCountdown(activeRun.startAtIso, nowTick)}`
                          : activeRun.status === 'running'
                            ? `Muda uliobaki (ratiba): ${formatCountdown(activeRun.endAtIso, nowTick)}`
                            : `Sura ${activeRun.sections.length} • Michoro ${activeRun.charts.length}`}
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-teal-600 to-emerald-500 transition-all duration-500"
                        style={{ width: `${activeRun.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Stepper */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                    {PHASE_STEPS.map((st) => {
                      const done = activeRun.progressPercent >= st.pct;
                      const active = !done && activeRun.status === 'running' && activeRun.currentPhase === st.labelSw;
                      return (
                        <div
                          key={st.key}
                          className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold flex items-center gap-1.5 ${
                            done
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : active
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-white border-slate-200 text-slate-500'
                          }`}
                        >
                          {done ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : active ? (
                            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0" />
                          )}
                          <span className="truncate">{st.labelSw}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live snapshot stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-[11px] text-slate-500 font-semibold">Sura Tayari</p>
                    <p className="text-xl font-extrabold text-teal-800">{activeRun.sections.length}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-[11px] text-slate-500 font-semibold">Michoro Tayari</p>
                    <p className="text-xl font-extrabold text-teal-800">{activeRun.charts.length}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-[11px] text-slate-500 font-semibold">Vyanzo</p>
                    <p className="text-xl font-extrabold text-teal-800">{activeRun.sources.length}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-[11px] text-slate-500 font-semibold">Maneno</p>
                    <p className="text-xl font-extrabold text-teal-800">
                      {(activeRun.summaryStats?.wordCount || 0).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* LIBRARY TAB */}
        {activeTab === 'library' && (
          <div className="space-y-3">
            {loadingList ? (
              <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Inapakia maktaba ya tafiti...</span>
              </div>
            ) : reports.length === 0 ? (
              <div className="py-10 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50">
                <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  Bado hakuna tafiti zilizohifadhiwa
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Bonyeza &ldquo;Tafiti Mpya&rdquo; kufanya utafiti wa kisomi na mawakala wa AI.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[58vh] overflow-y-auto pr-1">
                {!isOnline && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                    Uko nje ya mtandao (Offline) — maendeleo yako yamehifadhiwa salama na tafiti
                    itaendelea kiotomatiki ukirudi hewani.
                  </div>
                )}
                {duplicateGroups.length > 0 && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-amber-950">
                      <p className="font-bold">
                        Zimegunduliwa nakala {duplicateGroups.length} zinazojirudia!
                      </p>
                      <p className="text-[11px] text-amber-800">
                        Ziunganishe ziwe ripoti MOJA ndefu yenye sura na michoro yote.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={mergingDuplicates}
                      onClick={() => void handleMergeAllDuplicates()}
                      className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-60"
                    >
                      {mergingDuplicates && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Unganisha Kuwa Ripoti 1
                    </button>
                  </div>
                )}
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                              rep.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : rep.status === 'running'
                                  ? 'bg-amber-100 text-amber-800'
                                  : rep.status === 'scheduled'
                                    ? 'bg-sky-100 text-sky-800'
                                    : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {rep.status === 'completed'
                              ? 'Imekamilika'
                              : rep.status === 'running'
                                ? 'Inaendelea'
                                : rep.status === 'scheduled'
                                  ? 'Imepangwa'
                                  : rep.status === 'stopped'
                                    ? 'Imesimamishwa'
                                    : 'Hitilafu'}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            Sura {rep.sections.length} • Michoro {rep.charts.length} •{' '}
                            {(rep.summaryStats?.wordCount || 0).toLocaleString()} maneno
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded inline-flex items-center gap-1 ${
                              rep.isPublic
                                ? 'bg-teal-50 text-teal-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {rep.isPublic ? (
                              <>
                                <Globe className="w-2.5 h-2.5" /> Link Wazi
                              </>
                            ) : (
                              <>
                                <Lock className="w-2.5 h-2.5" /> Binafsi
                              </>
                            )}
                          </span>
                        </div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                          {rep.title}
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{rep.topic}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setViewingReport(rep)}
                        className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Fungua / PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTogglePublic(rep, !rep.isPublic)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 text-xs font-semibold inline-flex items-center gap-1 text-slate-700 dark:text-slate-200"
                      >
                        {rep.isPublic ? (
                          <>
                            <Lock className="w-3.5 h-3.5" /> Funga Link
                          </>
                        ) : (
                          <>
                            <Globe className="w-3.5 h-3.5" /> Ruhusu Share
                          </>
                        )}
                      </button>
                      {rep.isPublic && (
                        <button
                          type="button"
                          onClick={() => void handleCopyShareLink(rep.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          {copiedId === rep.id ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Imenakiliwa
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" /> Share Link
                            </>
                          )}
                        </button>
                      )}
                      {rep.status !== 'completed' && !isExecuting && (
                        <button
                          type="button"
                          onClick={() => void executeResearchPipeline(rep, false, true)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Play className="w-3.5 h-3.5" /> Endeleza
                        </button>
                      )}
                      {confirmDeleteId === rep.id ? (
                        <div className="flex items-center gap-1 ml-auto">
                          <button
                            type="button"
                            onClick={() => void handleDelete(rep.id)}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-bold"
                          >
                            Futa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded bg-slate-200 text-xs"
                          >
                            Hapana
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rep.id)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 ml-auto"
                          title="Futa ripoti"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
