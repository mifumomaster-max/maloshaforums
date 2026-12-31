import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Rss,
  Search,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { auth } from '../firebase';
import {
  MNEWS_CATEGORY_OPTIONS,
  MNEWS_CONTINENTS,
  MNEWS_REGION_LABELS,
  type MNewsCategoryKey,
  type MNewsContinent,
  type MNewsCustomSourceInput,
  type MNewsRegion,
  type MNewsSourceHealth,
  type MNewsSourceStatus,
  type MNewsTransport,
  mergeMNewsSources,
} from '../data/mnewsSourcesRegistry';
import type { AiAutopilotSettings } from '../types';

interface MNewsSourcesOverview {
  updatedAt: string;
  continents: MNewsContinent[];
  summary: {
    totalSources: number;
    workingCount: number;
    errorCount: number;
    disabledCount: number;
    totalCollected: number;
    continentCounts: Record<MNewsContinent, number>;
    regionCounts: Record<MNewsRegion, number>;
  };
  sources: MNewsSourceHealth[];
}

interface ProbeResponse {
  ok: boolean;
  reachable: boolean;
  detectedTransport: MNewsTransport;
  status: MNewsSourceStatus;
  httpStatus?: number;
  itemCount: number;
  withPhotoCount: number;
  sampleHeadline?: string;
  message: string;
  error?: string;
}

interface MNewsSourcesDashboardProps {
  aiAutopilotSettings: AiAutopilotSettings;
  onUpdateAiAutopilotSettings: (next: AiAutopilotSettings) => Promise<void>;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

function isStaticHostingEnv(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com') ||
    host === 'malosha-forums.web.app'
  );
}

function buildLocalFallbackOverview(settings: AiAutopilotSettings): MNewsSourcesOverview {
  const merged = mergeMNewsSources(
    settings.disabledMnewsSourceIds,
    settings.customMnewsSources
  );
  let workingCount = 0;
  let errorCount = 0;
  let disabledCount = 0;
  const continentCounts: Record<MNewsContinent, number> = {
    Afrika: 0,
    Asia: 0,
    Ulaya: 0,
    'Amerika Kaskazini': 0,
    'Amerika Kusini': 0,
    'Australia & Oceania': 0,
  };
  const regionCounts: Record<MNewsRegion, number> = {
    tanzania: 0,
    east_africa: 0,
    africa: 0,
    international: 0,
    tech_ai: 0,
  };

  const sources: MNewsSourceHealth[] = merged.map((src) => {
    const status: MNewsSourceStatus = !src.enabled
      ? 'disabled'
      : src.knownUnavailableReason
        ? 'no_public_feed'
        : 'working';
    if (status === 'disabled') disabledCount += 1;
    else if (status === 'working') workingCount += 1;
    else errorCount += 1;
    return {
      ...src,
      status,
      statusMessage:
        status === 'disabled'
          ? 'Kimezimwa na msimamizi.'
          : src.knownUnavailableReason || 'Kimeunganishwa (RSS/API).',
      collectedCount: 0,
      withPhotoCount: 0,
    };
  });

  return {
    updatedAt: new Date().toISOString(),
    continents: MNEWS_CONTINENTS,
    summary: {
      totalSources: sources.length,
      workingCount,
      errorCount,
      disabledCount,
      totalCollected: 0,
      continentCounts,
      regionCounts,
    },
    sources,
  };
}

export const MNewsSourcesDashboard: React.FC<MNewsSourcesDashboardProps> = ({
  aiAutopilotSettings,
  onUpdateAiAutopilotSettings,
  onToast,
}) => {
  const { lang, tr } = useLanguage();
  const [overview, setOverview] = useState<MNewsSourcesOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshingLive, setRefreshingLive] = useState<boolean>(false);
  const [savingSourceId, setSavingSourceId] = useState<string>('');

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'working' | 'errors' | 'disabled'>('all');
  const [regionFilter, setRegionFilter] = useState<'all' | MNewsRegion>('all');
  const [continentFilter, setContinentFilter] = useState<'all' | MNewsContinent>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Add custom source form
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newFeedUrl, setNewFeedUrl] = useState<string>('');
  const [newSiteUrl, setNewSiteUrl] = useState<string>('');
  const [newRegion, setNewRegion] = useState<MNewsRegion>('tanzania');
  const [newContinent, setNewContinent] = useState<MNewsContinent>('Afrika');
  const [newCountry, setNewCountry] = useState<string>('Tanzania');
  const [newCategory, setNewCategory] = useState<MNewsCategoryKey>('politics');
  const [newTransport, setNewTransport] = useState<MNewsTransport>('rss');
  const [newLanguage, setNewLanguage] = useState<'sw' | 'en' | 'fr'>('sw');
  const [probing, setProbing] = useState<boolean>(false);
  const [probeResult, setProbeResult] = useState<ProbeResponse | null>(null);
  const [addingCustom, setAddingCustom] = useState<boolean>(false);

  const loadSourcesTelemetry = useCallback(
    async (forceServerRefresh = false) => {
      if (isStaticHostingEnv()) {
        setOverview(buildLocalFallbackOverview(aiAutopilotSettings));
        setLoading(false);
        return;
      }
      try {
        if (forceServerRefresh) setRefreshingLive(true);
        else setLoading((prev) => prev && !overview);

        let data: MNewsSourcesOverview | null = null;
        if (forceServerRefresh && auth.currentUser) {
          const idToken = await auth.currentUser.getIdToken();
          const resp = await fetch('/api/mnews/sources/refresh', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${idToken}`,
            },
          });
          if (resp.ok) {
            data = (await resp.json()) as MNewsSourcesOverview;
          }
        } else {
          const resp = await fetch('/api/mnews/sources', {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
          if (resp.ok) {
            const ct = resp.headers.get('content-type') || '';
            if (ct.includes('json')) {
              data = (await resp.json()) as MNewsSourcesOverview;
            }
          }
        }
        if (data && Array.isArray(data.sources)) {
          setOverview(data);
        } else {
          setOverview(buildLocalFallbackOverview(aiAutopilotSettings));
        }
      } catch {
        setOverview(buildLocalFallbackOverview(aiAutopilotSettings));
      } finally {
        setLoading(false);
        setRefreshingLive(false);
      }
    },
    [aiAutopilotSettings, overview]
  );

  useEffect(() => {
    void loadSourcesTelemetry(false);
  }, [aiAutopilotSettings.disabledMnewsSourceIds, aiAutopilotSettings.customMnewsSources]);

  const effectiveOverview = useMemo(
    () => overview || buildLocalFallbackOverview(aiAutopilotSettings),
    [overview, aiAutopilotSettings]
  );

  const filteredSources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectiveOverview.sources.filter((src) => {
      if (statusFilter === 'working' && src.status !== 'working') return false;
      if (statusFilter === 'disabled' && src.status !== 'disabled' && src.enabled) return false;
      if (
        statusFilter === 'errors' &&
        (src.status === 'working' || src.status === 'disabled' || !src.enabled)
      ) {
        return false;
      }
      if (regionFilter !== 'all' && src.region !== regionFilter) return false;
      if (continentFilter !== 'all' && src.continent !== continentFilter) return false;
      if (q) {
        const hay = `${src.name} ${src.country} ${src.continent} ${src.feedUrl} ${src.statusMessage}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [effectiveOverview.sources, statusFilter, regionFilter, continentFilter, searchQuery]);

  const handleToggleSource = async (src: MNewsSourceHealth) => {
    if (savingSourceId) return;
    setSavingSourceId(src.id);
    try {
      const currentDisabled = new Set(aiAutopilotSettings.disabledMnewsSourceIds || []);
      let nextCustom = [...(aiAutopilotSettings.customMnewsSources || [])];
      const nextEnabled = !src.enabled;

      if (src.isBuiltIn) {
        if (nextEnabled) currentDisabled.delete(src.id);
        else currentDisabled.add(src.id);
      } else {
        const idx = nextCustom.findIndex((c) => c.id === src.id);
        if (idx >= 0) {
          nextCustom[idx] = { ...nextCustom[idx], enabled: nextEnabled };
        }
        if (nextEnabled) currentDisabled.delete(src.id);
        else currentDisabled.add(src.id);
      }

      await onUpdateAiAutopilotSettings({
        ...aiAutopilotSettings,
        disabledMnewsSourceIds: Array.from(currentDisabled),
        customMnewsSources: nextCustom,
      });
      await loadSourcesTelemetry(false);
    } finally {
      setSavingSourceId('');
    }
  };

  const handleDeleteCustomSource = async (src: MNewsSourceHealth) => {
    if (src.isBuiltIn || savingSourceId) return;
    setSavingSourceId(src.id);
    try {
      const nextCustom = (aiAutopilotSettings.customMnewsSources || []).filter(
        (c) => c.id !== src.id
      );
      const nextDisabled = (aiAutopilotSettings.disabledMnewsSourceIds || []).filter(
        (id) => id !== src.id
      );
      await onUpdateAiAutopilotSettings({
        ...aiAutopilotSettings,
        disabledMnewsSourceIds: nextDisabled,
        customMnewsSources: nextCustom,
      });
      await loadSourcesTelemetry(false);
    } finally {
      setSavingSourceId('');
    }
  };

  const handleProbeFeed = async () => {
    const cleanUrl = newFeedUrl.trim();
    if (!/^https?:\/\/.+/i.test(cleanUrl)) {
      onToast(
        tr('Weka anwani sahihi ya RSS au API inayoanza na https://', 'Enter a valid RSS or API URL starting with https://'),
        'error'
      );
      return;
    }
    if (isStaticHostingEnv() || !auth.currentUser) {
      onToast(
        tr('Jaribio la chanzo linapatikana ukiwa kwenye seva ya moja kwa moja.', 'Live endpoint probing requires server backend.'),
        'error'
      );
      return;
    }
    setProbing(true);
    setProbeResult(null);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const resp = await fetch('/api/mnews/sources/probe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          feedUrl: cleanUrl,
          transport: newTransport,
        }),
      });
      const data = (await resp.json()) as ProbeResponse;
      setProbeResult(data);
      if (data.detectedTransport) {
        setNewTransport(data.detectedTransport);
      }
      if (!data.ok && data.error) {
        onToast(data.error, 'error');
      }
    } catch {
      onToast(
        tr('Imeshindwa kupima chanzo sasa.', 'Failed to test endpoint right now.'),
        'error'
      );
    } finally {
      setProbing(false);
    }
  };

  const handleAddCustomSource = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim().slice(0, 80);
    const cleanFeed = newFeedUrl.trim().slice(0, 500);
    if (!cleanName || !/^https?:\/\/.+/i.test(cleanFeed)) {
      onToast(
        tr('Jaza jina la chombo na kiungo sahihi cha RSS/API.', 'Provide outlet name and valid RSS/API URL.'),
        'error'
      );
      return;
    }
    let derivedSite = newSiteUrl.trim().slice(0, 500);
    if (!/^https?:\/\/.+/i.test(derivedSite)) {
      try {
        derivedSite = new URL(cleanFeed).origin;
      } catch {
        derivedSite = cleanFeed;
      }
    }

    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30);
    const uniqueId = `custom_${slug || 'src'}_${Date.now().toString(36).slice(-5)}`;

    const newEntry: MNewsCustomSourceInput = {
      id: uniqueId,
      name: cleanName,
      siteUrl: derivedSite,
      feedUrl: cleanFeed,
      region: newRegion,
      continent: newContinent,
      country: newCountry.trim().slice(0, 60) || newContinent,
      defaultCategory: newCategory,
      transport: newTransport,
      language: newLanguage,
      enabled: true,
    };

    setAddingCustom(true);
    try {
      const existing = aiAutopilotSettings.customMnewsSources || [];
      await onUpdateAiAutopilotSettings({
        ...aiAutopilotSettings,
        customMnewsSources: [newEntry, ...existing].slice(0, 80),
      });
      setNewName('');
      setNewFeedUrl('');
      setNewSiteUrl('');
      setProbeResult(null);
      setShowAddForm(false);
      await loadSourcesTelemetry(false);
    } finally {
      setAddingCustom(false);
    }
  };

  const { summary } = effectiveOverview;

  return (
    <div className="space-y-4">
      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-[11px] font-semibold text-slate-500">
            {tr('Jumla ya Vyanzo', 'Total Sources')}
          </p>
          <p className="mt-0.5 text-lg font-extrabold text-slate-900 tabular-nums">
            {summary.totalSources}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
          <p className="text-[11px] font-semibold text-emerald-800">
            {tr('Vinafanya Kazi', 'Working')}
          </p>
          <p className="mt-0.5 text-lg font-extrabold text-[#075E54] tabular-nums">
            {summary.workingCount}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <p className="text-[11px] font-semibold text-amber-800">
            {tr('Hitilafu / Havipatikani', 'Errors / No Feed')}
          </p>
          <p className="mt-0.5 text-lg font-extrabold text-amber-900 tabular-nums">
            {summary.errorCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="text-[11px] font-semibold text-slate-500">
            {tr('Vimezimwa', 'Disabled')}
          </p>
          <p className="mt-0.5 text-lg font-extrabold text-slate-700 tabular-nums">
            {summary.disabledCount}
          </p>
        </div>
        <div className="col-span-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3 sm:col-span-1">
          <p className="text-[11px] font-semibold text-[#1D4E89]">
            {tr('Habari Zilizokusanywa', 'Collected Articles')}
          </p>
          <p className="mt-0.5 text-lg font-extrabold text-[#1D4E89] tabular-nums">
            {summary.totalCollected.toLocaleString()}
          </p>
        </div>
      </div>

      {/* All 6 Continents Coverage Bar */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Globe className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
            <span>
              {tr('Mtawanyiko wa Mabara Yote 6 Duniani', 'Global Coverage Across All 6 Continents')}
            </span>
          </div>
          {continentFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setContinentFilter('all')}
              className="text-[11px] font-semibold text-[#1D4E89] hover:underline"
            >
              {tr('Onyesha Mabara Yote', 'Show All Continents')}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {MNEWS_CONTINENTS.map((cont) => {
            const count = summary.continentCounts[cont] || 0;
            const active = continentFilter === cont;
            return (
              <button
                key={cont}
                type="button"
                onClick={() => setContinentFilter(active ? 'all' : cont)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span>{cont}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Bar: Add Source + Live Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#075E54] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#064d45]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showAddForm ? tr('Funga Fomu', 'Close Form') : tr('Ongeza Chanzo Kipya', 'Add New Source')}</span>
          </button>
          <button
            type="button"
            disabled={refreshingLive || loading}
            onClick={() => void loadSourcesTelemetry(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshingLive || loading ? 'animate-spin text-[#075E54]' : ''}`}
              aria-hidden="true"
            />
            <span>
              {refreshingLive
                ? tr('Inakagua vyanzo...', 'Checking feeds...')
                : tr('Kagua & Vuta Sasa', 'Scan & Pull Now')}
            </span>
          </button>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          <span>
            {tr('Picha pekee · Hakuna nakala za moja kwa moja · Rejea halisi', 'Photos required · Brief AI summary · Verified links')}
          </span>
        </span>
      </div>

      {/* Add Custom Source Expandable Form */}
      {showAddForm && (
        <form
          onSubmit={(e) => void handleAddCustomSource(e)}
          className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-900 uppercase">
              {tr('Sajili Chanzo Kipya cha M-NEWS (RSS / Atom / WP-JSON)', 'Register New M-NEWS Source')}
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700">
                {tr('Jina la Chombo cha Habari *', 'Media Outlet Name *')}
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={tr('Mfano: Nipashe Digital', 'e.g. EastAfrican')}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700">
                {tr('Kiungo cha RSS / Atom / WP-JSON *', 'RSS / Atom / WP-JSON Feed URL *')}
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  type="url"
                  required
                  value={newFeedUrl}
                  onChange={(e) => {
                    setNewFeedUrl(e.target.value);
                    setProbeResult(null);
                  }}
                  placeholder="https://example.com/feed/"
                  className="min-h-[38px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={probing || !newFeedUrl.trim()}
                  onClick={() => void handleProbeFeed()}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border border-[#1D4E89] bg-sky-50 px-3 text-xs font-bold text-[#1D4E89] hover:bg-sky-100 disabled:opacity-50"
                >
                  {probing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{tr('Pima', 'Test')}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700">
                {tr('Tovuti Kuu (Si lazima)', 'Website URL (Optional)')}
              </label>
              <input
                type="url"
                value={newSiteUrl}
                onChange={(e) => setNewSiteUrl(e.target.value)}
                placeholder="https://example.com"
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  {tr('Ukanda', 'Region')}
                </label>
                <select
                  value={newRegion}
                  onChange={(e) => setNewRegion(e.target.value as MNewsRegion)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 focus:border-[#075E54] focus:outline-none"
                >
                  {Object.entries(MNEWS_REGION_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lang === 'en' ? lbl.en : lbl.sw}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  {tr('Bara', 'Continent')}
                </label>
                <select
                  value={newContinent}
                  onChange={(e) => setNewContinent(e.target.value as MNewsContinent)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 focus:border-[#075E54] focus:outline-none"
                >
                  {MNEWS_CONTINENTS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:col-span-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  {tr('Nchi', 'Country')}
                </label>
                <input
                  type="text"
                  value={newCountry}
                  onChange={(e) => setNewCountry(e.target.value)}
                  placeholder="Tanzania"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  {tr('Kundi Kuu', 'Default Category')}
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as MNewsCategoryKey)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 focus:border-[#075E54] focus:outline-none"
                >
                  {MNEWS_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {lang === 'en' ? opt.labelEn : opt.labelSw}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    {tr('Mfumo', 'Format')}
                  </label>
                  <select
                    value={newTransport}
                    onChange={(e) => setNewTransport(e.target.value as MNewsTransport)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-1.5 text-xs font-semibold text-slate-800 focus:border-[#075E54] focus:outline-none"
                  >
                    <option value="rss">RSS</option>
                    <option value="atom">Atom</option>
                    <option value="wp_json">WP-JSON</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    {tr('Lugha', 'Lang')}
                  </label>
                  <select
                    value={newLanguage}
                    onChange={(e) => setNewLanguage(e.target.value as 'sw' | 'en' | 'fr')}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-1.5 text-xs font-semibold text-slate-800 focus:border-[#075E54] focus:outline-none"
                  >
                    <option value="sw">Kiswahili</option>
                    <option value="en">English</option>
                    <option value="fr">Français</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {probeResult && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                probeResult.reachable
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              <p className="font-bold">
                {probeResult.message}
                {probeResult.httpStatus ? ` (HTTP ${probeResult.httpStatus} · ${probeResult.detectedTransport.toUpperCase()})` : ''}
              </p>
              {probeResult.sampleHeadline && (
                <p className="mt-0.5 truncate text-[11px] opacity-85">
                  {tr('Mfano:', 'Sample:')} {probeResult.sampleHeadline}
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={addingCustom}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#075E54] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#064d45] disabled:opacity-60"
            >
              {addingCustom ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{tr('Hifadhi Chanzo', 'Save Source')}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: tr(`Vyote (${summary.totalSources})`, `All (${summary.totalSources})`) },
            { id: 'working', label: tr(`Vinafanya Kazi (${summary.workingCount})`, `Working (${summary.workingCount})`) },
            { id: 'errors', label: tr(`Hitilafu / Havipatikani (${summary.errorCount})`, `Errors / No Feed (${summary.errorCount})`) },
            { id: 'disabled', label: tr(`Vimezimwa (${summary.disabledCount})`, `Disabled (${summary.disabledCount})`) },
          ].map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#075E54] bg-[#075E54] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as 'all' | MNewsRegion)}
            className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#075E54] focus:outline-none"
          >
            <option value="all">{tr('Kanda Zote', 'All Regions')}</option>
            {Object.entries(MNEWS_REGION_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lang === 'en' ? lbl.en : lbl.sw}
              </option>
            ))}
          </select>

          <div className="relative flex-1 sm:w-52 sm:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('Tafuta chanzo au nchi...', 'Search outlet or country...')}
              className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Sources Grid */}
      {loading && !overview ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-8 text-xs font-medium text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-[#075E54]" aria-hidden="true" />
          <span>{tr('Inapakia hali ya vyanzo vya habari...', 'Loading M-NEWS source health...')}</span>
        </div>
      ) : filteredSources.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
          {tr('Hakuna chanzo kilicholingana na vichujio ulivyochagua.', 'No sources match your current filter.')}
        </div>
      ) : (
        <div className="grid max-h-[520px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
          {filteredSources.map((src) => {
            const isWorking = src.enabled && src.status === 'working';
            const isDisabled = !src.enabled || src.status === 'disabled';
            const isNoPublicFeed = src.enabled && src.status === 'no_public_feed';
            const regionLbl = MNEWS_REGION_LABELS[src.region];
            const catOpt = MNEWS_CATEGORY_OPTIONS.find((c) => c.key === src.defaultCategory);

            return (
              <div
                key={src.id}
                className={`flex flex-col justify-between gap-2 rounded-xl border p-3 transition-colors ${
                  isDisabled
                    ? 'border-slate-200 bg-slate-50/70 opacity-75'
                    : isWorking
                      ? 'border-emerald-200 bg-white'
                      : 'border-amber-200 bg-amber-50/35'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-900">
                          {src.name}
                        </span>
                        {!src.isBuiltIn && (
                          <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-[#1D4E89]">
                            {tr('Kipya', 'Custom')}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {src.country} · {src.continent} ·{' '}
                        {lang === 'en' ? regionLbl.en : regionLbl.sw}
                      </p>
                    </div>

                    {/* Status Badge */}
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        isDisabled
                          ? 'bg-slate-200 text-slate-700'
                          : isWorking
                            ? 'bg-emerald-100 text-emerald-900'
                            : isNoPublicFeed
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-rose-100 text-rose-900'
                      }`}
                    >
                      {isDisabled ? (
                        <Power className="h-3 w-3" aria-hidden="true" />
                      ) : isWorking ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : isNoPublicFeed ? (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>
                        {isDisabled
                          ? tr('Kimezimwa', 'Disabled')
                          : isWorking
                            ? tr('Kinafanya Kazi', 'Working')
                            : isNoPublicFeed
                              ? tr('Hakina RSS/API', 'No Public Feed')
                              : tr('Hitilafu', 'Error')}
                      </span>
                    </span>
                  </div>

                  {/* Metadata Badges */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 uppercase">
                      <Rss className="h-2.5 w-2.5" aria-hidden="true" />
                      {src.transport.replace('_', '-')}
                    </span>
                    {catOpt && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                        {lang === 'en' ? catOpt.labelEn : catOpt.labelSw}
                      </span>
                    )}
                    {isWorking && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-[#075E54] tabular-nums">
                        {tr(
                          `Habari ${src.collectedCount} (${src.withPhotoCount} picha)`,
                          `${src.collectedCount} posts (${src.withPhotoCount} photos)`
                        )}
                      </span>
                    )}
                    {typeof src.latencyMs === 'number' && src.latencyMs > 0 && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600 tabular-nums">
                        {src.latencyMs}ms
                      </span>
                    )}
                  </div>

                  <p className="line-clamp-2 text-[11px] leading-snug text-slate-600">
                    {src.statusMessage}
                  </p>
                  {src.latestHeadline && isWorking && (
                    <p className="truncate text-[11px] font-medium text-slate-800">
                      “{src.latestHeadline}”
                    </p>
                  )}
                </div>

                {/* Controls Footer */}
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <a
                    href={src.siteUrl || src.feedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 truncate text-[11px] font-semibold text-[#1D4E89] hover:underline"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{src.siteUrl.replace(/^https?:\/\/(www\.)?/, '')}</span>
                  </a>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {!src.isBuiltIn && (
                      <button
                        type="button"
                        disabled={savingSourceId === src.id}
                        onClick={() => void handleDeleteCustomSource(src)}
                        title={tr('Futa chanzo hiki', 'Delete this custom source')}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Futa', 'Delete')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="switch"
                      aria-checked={src.enabled}
                      disabled={savingSourceId === src.id}
                      onClick={() => void handleToggleSource(src)}
                      className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold text-white transition-colors disabled:opacity-50 ${
                        src.enabled
                          ? 'bg-emerald-700 hover:bg-emerald-800'
                          : 'bg-slate-600 hover:bg-slate-700'
                      }`}
                    >
                      {savingSourceId === src.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Power className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{src.enabled ? tr('Waka (Zima)', 'ON (Turn Off)') : tr('Zimezimwa (Washa)', 'OFF (Enable)')}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
