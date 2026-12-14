import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Briefcase,
  CheckCircle2,
  FileText,
  Images,
  Loader2,
  MessageCircle,
  MessageSquare,
  Minus,
  RefreshCw,
  Store,
  TrendingDown,
  TrendingUp,
  Users,
  Video,
  Vote,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  OwnerPlatformStatsSnapshot,
  fetchOwnerPlatformStatistics,
} from '../services/forumService';

type TimeframeKey = 'day' | 'week' | 'month' | 'year';

interface PeriodDelta {
  current: number;
  previous: number;
  delta: number;
  pct: number;
  direction: 'up' | 'down' | 'flat';
}

interface BucketBar {
  label: string;
  total: number;
  kijiweni: number;
  mchat: number;
  users: number;
  other: number;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function computeDelta(timestamps: number[], startMs: number, endMs: number): PeriodDelta {
  const duration = endMs - startMs;
  const prevStartMs = startMs - duration;
  let current = 0;
  let previous = 0;
  for (let i = 0; i < timestamps.length; i += 1) {
    const ts = timestamps[i];
    if (ts >= startMs && ts <= endMs) current += 1;
    else if (ts >= prevStartMs && ts < startMs) previous += 1;
  }
  const delta = current - previous;
  let pct = 0;
  if (previous > 0) {
    pct = Math.round(((current - previous) / previous) * 1000) / 10;
  } else if (current > 0) {
    pct = 100;
  }
  const direction: 'up' | 'down' | 'flat' = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  return { current, previous, delta, pct, direction };
}

function computeWeightedDelta(
  entries: { ts: number; photos: number }[],
  startMs: number,
  endMs: number
): PeriodDelta {
  const duration = endMs - startMs;
  const prevStartMs = startMs - duration;
  let current = 0;
  let previous = 0;
  for (let i = 0; i < entries.length; i += 1) {
    const { ts, photos } = entries[i];
    if (ts >= startMs && ts <= endMs) current += photos;
    else if (ts >= prevStartMs && ts < startMs) previous += photos;
  }
  const delta = current - previous;
  let pct = 0;
  if (previous > 0) {
    pct = Math.round(((current - previous) / previous) * 1000) / 10;
  } else if (current > 0) {
    pct = 100;
  }
  const direction: 'up' | 'down' | 'flat' = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  return { current, previous, delta, pct, direction };
}

function formatNum(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '0';
  return value.toLocaleString('en-US');
}

function formatBucketLabel(timeframe: TimeframeKey, bucketStartMs: number): string {
  const d = new Date(bucketStartMs);
  if (timeframe === 'day') {
    return `${String(d.getHours()).padStart(2, '0')}:00`;
  }
  if (timeframe === 'week') {
    const days = ['Jp', 'Jt', 'Jn', 'Jt4', 'Al', 'Ij', 'Jm'];
    return `${days[d.getDay()] || ''} ${d.getDate()}`;
  }
  if (timeframe === 'month') {
    return `${d.getDate()}/${d.getMonth() + 1}`;
  }
  const months = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'];
  return months[d.getMonth()] || '';
}

export const OwnerStatisticsPanel: React.FC = () => {
  const { tr } = useLanguage();
  const [snapshot, setSnapshot] = useState<OwnerPlatformStatsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<TimeframeKey>('week');

  const loadStats = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await fetchOwnerPlatformStatistics();
        setSnapshot(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kupakia takwimu za jukwaa.', 'Failed to load platform statistics.')
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tr]
  );

  useEffect(() => {
    void loadStats(false);
  }, [loadStats]);

  const analytics = useMemo(() => {
    if (!snapshot) return null;
    const endMs = snapshot.fetchedAtMs;
    const durationMs =
      timeframe === 'day'
        ? DAY_MS
        : timeframe === 'week'
          ? 7 * DAY_MS
          : timeframe === 'month'
            ? 30 * DAY_MS
            : 365 * DAY_MS;
    const startMs = endMs - durationMs;

    const users = computeDelta(snapshot.users.createdMs, startMs, endMs);
    const kijiweni = computeDelta(snapshot.topics.kijiweniCreatedMs, startMs, endMs);
    const kijiweniPhotos = computeWeightedDelta(snapshot.topics.kijiweniPhotosByPost, startMs, endMs);
    const fursa = computeDelta(snapshot.topics.fursaCreatedMs, startMs, endMs);
    const makala = computeDelta(snapshot.topics.makalaCreatedMs, startMs, endMs);
    const videos = computeDelta(snapshot.videos.createdMs, startMs, endMs);
    const polls = computeDelta(snapshot.polls.createdMs, startMs, endMs);
    const chat = computeDelta(snapshot.mchart.chatCreatedMs, startMs, endMs);
    const notes = computeDelta(snapshot.mchart.notesCreatedMs, startMs, endMs);
    const statuses = computeDelta(snapshot.mchart.statusesCreatedMs, startMs, endMs);
    const reports = computeDelta(snapshot.reports.createdMs, startMs, endMs);

    const allActivityTimestamps = [
      ...snapshot.users.createdMs,
      ...snapshot.topics.kijiweniCreatedMs,
      ...snapshot.topics.fursaCreatedMs,
      ...snapshot.topics.makalaCreatedMs,
      ...snapshot.videos.createdMs,
      ...snapshot.polls.createdMs,
      ...snapshot.mchart.chatCreatedMs,
      ...snapshot.mchart.notesCreatedMs,
      ...snapshot.mchart.statusesCreatedMs,
    ];
    const overall = computeDelta(allActivityTimestamps, startMs, endMs);

    const bucketCount =
      timeframe === 'day' ? 8 : timeframe === 'week' ? 7 : timeframe === 'month' ? 10 : 12;
    const bucketSpan = durationMs / bucketCount;
    const buckets: BucketBar[] = [];

    for (let i = 0; i < bucketCount; i += 1) {
      const bStart = startMs + i * bucketSpan;
      const bEnd = i === bucketCount - 1 ? endMs + 1 : startMs + (i + 1) * bucketSpan;
      const countInRange = (arr: number[]) => {
        let c = 0;
        for (let k = 0; k < arr.length; k += 1) {
          if (arr[k] >= bStart && arr[k] < bEnd) c += 1;
        }
        return c;
      };
      const kCount = countInRange(snapshot.topics.kijiweniCreatedMs);
      const mCount =
        countInRange(snapshot.mchart.chatCreatedMs) +
        countInRange(snapshot.mchart.notesCreatedMs) +
        countInRange(snapshot.mchart.statusesCreatedMs);
      const uCount = countInRange(snapshot.users.createdMs);
      const oCount =
        countInRange(snapshot.topics.fursaCreatedMs) +
        countInRange(snapshot.topics.makalaCreatedMs) +
        countInRange(snapshot.videos.createdMs) +
        countInRange(snapshot.polls.createdMs);
      buckets.push({
        label: formatBucketLabel(timeframe, bStart),
        total: kCount + mCount + uCount + oCount,
        kijiweni: kCount,
        mchat: mCount,
        users: uCount,
        other: oCount,
      });
    }

    const maxBucket = Math.max(1, ...buckets.map((b) => b.total));

    const mchartCombinedCurrent = chat.current + notes.current + statuses.current;
    const mchartCombinedPrev = chat.previous + notes.previous + statuses.previous;
    const mchartCombinedDelta = mchartCombinedCurrent - mchartCombinedPrev;
    const mchartCombinedPct =
      mchartCombinedPrev > 0
        ? Math.round(((mchartCombinedCurrent - mchartCombinedPrev) / mchartCombinedPrev) * 1000) / 10
        : mchartCombinedCurrent > 0
          ? 100
          : 0;
    const mchartCombined: PeriodDelta = {
      current: mchartCombinedCurrent,
      previous: mchartCombinedPrev,
      delta: mchartCombinedDelta,
      pct: mchartCombinedPct,
      direction: mchartCombinedDelta > 0 ? 'up' : mchartCombinedDelta < 0 ? 'down' : 'flat',
    };

    return {
      users,
      kijiweni,
      kijiweniPhotos,
      fursa,
      makala,
      videos,
      polls,
      chat,
      notes,
      statuses,
      mchartCombined,
      reports,
      overall,
      buckets,
      maxBucket,
    };
  }, [snapshot, timeframe]);

  const renderTrendBadge = (deltaInfo: PeriodDelta) => {
    if (deltaInfo.direction === 'up') {
      return (
        <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10.5px] font-extrabold text-emerald-800 tabular-nums">
          <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>+{Math.abs(deltaInfo.pct)}%</span>
        </span>
      );
    }
    if (deltaInfo.direction === 'down') {
      return (
        <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-100 px-1.5 py-0.5 text-[10.5px] font-extrabold text-rose-800 tabular-nums">
          <ArrowDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>-{Math.abs(deltaInfo.pct)}%</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-bold text-slate-600 tabular-nums">
        <Minus className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>0%</span>
      </span>
    );
  };

  const timeframeLabel =
    timeframe === 'day'
      ? tr('Siku (Saa 24)', 'Day (24h)')
      : timeframe === 'week'
        ? tr('Wiki (Siku 7)', 'Week (7d)')
        : timeframe === 'month'
          ? tr('Mwezi (Siku 30)', 'Month (30d)')
          : tr('Mwaka (Miezi 12)', 'Year (12m)');

  const prevTimeframeLabel =
    timeframe === 'day'
      ? tr('Saa 24 zilizopita', 'Prior 24h')
      : timeframe === 'week'
        ? tr('Wiki iliyopita', 'Prior 7d')
        : timeframe === 'month'
          ? tr('Mwezi uliopita', 'Prior 30d')
          : tr('Mwaka uliopita', 'Prior 12m');

  if (loading && !snapshot) {
    return (
      <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 py-10 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#1D4E89]" aria-hidden="true" />
        <p className="text-xs font-bold text-slate-700">
          {tr(
            'Inakusanya takwimu halisi za jukwaa lote...',
            'Aggregating real-time platform statistics...'
          )}
        </p>
      </div>
    );
  }

  if (error && !snapshot) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
        <p className="font-bold">{error}</p>
        <button
          type="button"
          onClick={() => void loadStats(true)}
          className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tr('Jaribu Tena', 'Retry')}</span>
        </button>
      </div>
    );
  }

  if (!snapshot || !analytics) return null;

  const totalPostsAllBoards =
    snapshot.topics.exactTotal ??
    snapshot.topics.kijiweniPosts + snapshot.topics.fursaPosts + snapshot.topics.makalaPosts;
  const totalVideos = snapshot.videos.exactTotal ?? snapshot.videos.sampledCount;
  const totalChatMessages =
    snapshot.mchart.chatMessagesExactTotal ?? snapshot.mchart.chatMessagesSampled;

  return (
    <div className="space-y-4">
      {/* Top Controls: Timeframe Selector + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/90 p-2.5">
        <div
          role="tablist"
          aria-label={tr('Chagua muda wa takwimu', 'Select statistics period')}
          className="grid w-full grid-cols-4 gap-1 sm:w-auto"
        >
          {(
            [
              { id: 'day', label: tr('Siku', 'Day') },
              { id: 'week', label: tr('Wiki', 'Week') },
              { id: 'month', label: tr('Mwezi', 'Month') },
              { id: 'year', label: tr('Mwaka', 'Year') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={timeframe === tab.id}
              onClick={() => setTimeframe(tab.id)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all whitespace-nowrap ${
                timeframe === tab.id
                  ? 'bg-[#0E2640] text-white shadow-xs'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-sky-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
          <span className="text-[11px] font-medium text-slate-500">
            {tr('Imesasishwa:', 'Updated:')}{' '}
            {new Date(snapshot.fetchedAtMs).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadStats(true)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1 text-xs font-bold text-[#0E2640] hover:bg-sky-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{refreshing ? tr('Inapakia...', 'Refreshing...') : tr('Sasisha', 'Refresh')}</span>
          </button>
        </div>
      </div>

      {snapshot.warnings.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            {tr(
              `Baadhi ya makusanyo hayakupatikana kwa sasa: ${snapshot.warnings.join(', ')}`,
              `Some collections could not be read right now: ${snapshot.warnings.join(', ')}`
            )}
          </span>
        </div>
      )}

      {/* Overall Platform Growth / Decline Hero Summary */}
      <div
        className={`rounded-2xl border p-4 shadow-2xs ${
          analytics.overall.direction === 'up'
            ? 'border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-sky-50'
            : analytics.overall.direction === 'down'
              ? 'border-rose-200 bg-gradient-to-br from-rose-50 via-white to-amber-50/40'
              : 'border-slate-200 bg-gradient-to-br from-slate-50 via-white to-sky-50/40'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
              {tr('Mwenendo wa Jukwaa Zima', 'Overall Platform Momentum')} · {timeframeLabel}
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
              <span className="font-mono text-2xl font-extrabold text-[#0E2640] tabular-nums sm:text-3xl">
                {formatNum(analytics.overall.current)}
              </span>
              <span className="text-xs font-semibold text-slate-600">
                {tr('shughuli mpya', 'new activities')}
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-slate-600 tabular-nums">
              {prevTimeframeLabel}: <strong>{formatNum(analytics.overall.previous)}</strong> ·{' '}
              {tr('Tofauti:', 'Net change:')}{' '}
              <strong
                className={
                  analytics.overall.delta > 0
                    ? 'text-emerald-700'
                    : analytics.overall.delta < 0
                      ? 'text-rose-700'
                      : 'text-slate-700'
                }
              >
                {analytics.overall.delta > 0
                  ? `+${formatNum(analytics.overall.delta)}`
                  : formatNum(analytics.overall.delta)}
              </strong>
            </p>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-extrabold shadow-2xs ${
              analytics.overall.direction === 'up'
                ? 'bg-emerald-600 text-white'
                : analytics.overall.direction === 'down'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-700 text-white'
            }`}
          >
            {analytics.overall.direction === 'up' ? (
              <TrendingUp className="h-5 w-5" aria-hidden="true" />
            ) : analytics.overall.direction === 'down' ? (
              <TrendingDown className="h-5 w-5" aria-hidden="true" />
            ) : (
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            )}
            <span className="tabular-nums">
              {analytics.overall.direction === 'up'
                ? tr(`Unapanda +${Math.abs(analytics.overall.pct)}%`, `Growing +${Math.abs(analytics.overall.pct)}%`)
                : analytics.overall.direction === 'down'
                  ? tr(`Unashuka -${Math.abs(analytics.overall.pct)}%`, `Declining -${Math.abs(analytics.overall.pct)}%`)
                  : tr('Hali Imara 0%', 'Steady 0%')}
            </span>
          </div>
        </div>

        {/* Visual Activity Trend Chart */}
        <div className="mt-4 rounded-xl border border-slate-200/80 bg-white/95 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-[#0E2640]">
              {tr('Mchoro wa Mwenendo wa Shughuli', 'Activity Trend Chart')} ({timeframeLabel})
            </span>
            <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-bold text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#1D4E89]" />
                Kijiweni
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Mchat
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                {tr('Watumiaji', 'Users')}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-violet-500" />
                {tr('Mengineyo', 'Other')}
              </span>
            </div>
          </div>

          <div className="grid h-36 grid-cols-12 items-end gap-1 pt-4 sm:gap-2" style={{ gridTemplateColumns: `repeat(${analytics.buckets.length}, minmax(0, 1fr))` }}>
            {analytics.buckets.map((bucket, idx) => {
              const heightPct = bucket.total > 0 ? Math.max(8, Math.round((bucket.total / analytics.maxBucket) * 100)) : 4;
              const kPct = bucket.total > 0 ? (bucket.kijiweni / bucket.total) * 100 : 0;
              const mPct = bucket.total > 0 ? (bucket.mchat / bucket.total) * 100 : 0;
              const uPct = bucket.total > 0 ? (bucket.users / bucket.total) * 100 : 0;
              const oPct = bucket.total > 0 ? Math.max(0, 100 - kPct - mPct - uPct) : 0;
              return (
                <div
                  key={`${bucket.label}-${idx}`}
                  title={`${bucket.label}: ${bucket.total} (Kijiweni ${bucket.kijiweni}, Mchat ${bucket.mchat}, Watumiaji ${bucket.users})`}
                  className="flex h-full flex-col items-center justify-end gap-1"
                >
                  <span className="text-[9.5px] font-bold text-slate-500 tabular-nums">
                    {bucket.total > 0 ? bucket.total : ''}
                  </span>
                  <div
                    style={{ height: `${heightPct}%` }}
                    className="flex w-full max-w-[26px] flex-col-reverse overflow-hidden rounded-t-md bg-slate-100 ring-1 ring-slate-200/70"
                  >
                    {bucket.total > 0 && (
                      <>
                        {kPct > 0 && <div style={{ height: `${kPct}%` }} className="w-full bg-[#1D4E89]" />}
                        {mPct > 0 && <div style={{ height: `${mPct}%` }} className="w-full bg-emerald-500" />}
                        {uPct > 0 && <div style={{ height: `${uPct}%` }} className="w-full bg-amber-500" />}
                        {oPct > 0 && <div style={{ height: `${oPct}%` }} className="w-full bg-violet-500" />}
                      </>
                    )}
                  </div>
                  <span className="w-full truncate text-center text-[9px] font-semibold text-slate-500">
                    {bucket.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Kijiweni & Picha Zote Dedicated Summary (Moved out of Kijiweni feed) */}
      <div className="rounded-xl border border-sky-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <Images className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
            <h3 className="text-xs font-extrabold text-[#0E2640] uppercase">
              {tr('Takwimu za Kijiweni & Picha Zote', 'Kijiweni & All Photos Overview')}
            </h3>
          </div>
          {renderTrendBadge(analytics.kijiweni)}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
            <p className="text-[10px] font-bold text-slate-500 uppercase">{tr('Zote (Mada Zote)', 'All Posts (All)')}</p>
            <p className="mt-0.5 font-mono text-lg font-extrabold text-[#0E2640] tabular-nums">
              {formatNum(totalPostsAllBoards)}
            </p>
            <p className="text-[10.5px] font-semibold text-slate-600 tabular-nums">
              Kijiweni: {formatNum(snapshot.topics.kijiweniPosts)}
            </p>
          </div>

          <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-2.5">
            <p className="text-[10px] font-bold text-sky-900 uppercase">{tr('Picha Zote', 'All Photos')}</p>
            <p className="mt-0.5 font-mono text-lg font-extrabold text-[#1D4E89] tabular-nums">
              {formatNum(snapshot.topics.kijiweniTotalPhotos)}
            </p>
            <p className="text-[10.5px] font-semibold text-slate-600 tabular-nums">
              {tr('Kipindi hiki:', 'This period:')} +{formatNum(analytics.kijiweniPhotos.current)}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
            <p className="text-[10px] font-bold text-slate-500 uppercase">{tr('Waliotazama (Views)', 'Total Views')}</p>
            <p className="mt-0.5 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
              {formatNum(snapshot.topics.kijiweniViews)}
            </p>
            <p className="text-[10.5px] font-semibold text-slate-600 tabular-nums">
              {tr('Post zenye picha:', 'Photo posts:')} {formatNum(snapshot.topics.kijiweniPhotoPosts)}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
            <p className="text-[10px] font-bold text-slate-500 uppercase">{tr('Mwingiliano (Kijiweni)', 'Engagement')}</p>
            <p className="mt-0.5 font-mono text-lg font-extrabold text-emerald-800 tabular-nums">
              {formatNum(
                snapshot.topics.kijiweniLikes +
                  snapshot.topics.kijiweniComments +
                  snapshot.topics.kijiweniShares
              )}
            </p>
            <p className="text-[10.5px] font-semibold text-slate-600 tabular-nums">
              ♥ {formatNum(snapshot.topics.kijiweniLikes)} · 💬 {formatNum(snapshot.topics.kijiweniComments)}
            </p>
          </div>
        </div>
      </div>

      {/* Detailed Feature-by-Feature Performance Grid */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {/* Users */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0E2640]">
              <Users className="h-4 w-4 text-amber-600" aria-hidden="true" />
              {tr('Watumiaji (Wanachama)', 'Members / Users')}
            </span>
            {renderTrendBadge(analytics.users)}
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatNum(snapshot.users.total)}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-600 tabular-nums">
            {tr('Wapya kipindi hiki:', 'New this period:')}{' '}
            <strong className="text-[#0E2640]">{formatNum(analytics.users.current)}</strong>{' '}
            <span className="text-slate-400">({tr('Kabla:', 'Prev:')} {formatNum(analytics.users.previous)})</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-2 text-[10.5px] font-bold text-slate-600 tabular-nums">
            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-900">
              {tr('Waliothibitishwa:', 'Verified:')} {formatNum(snapshot.users.verified)}
            </span>
            <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-800">
              {tr('Waliofungwa:', 'Restricted:')} {formatNum(snapshot.users.suspended + snapshot.users.banned)}
            </span>
          </div>
        </div>

        {/* Kijiweni Activity */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0E2640]">
              <MessageSquare className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
              {tr('Machapisho ya Kijiweni', 'Kijiweni Posts')}
            </span>
            {renderTrendBadge(analytics.kijiweni)}
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatNum(snapshot.topics.kijiweniPosts)}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-600 tabular-nums">
            {tr('Kipindi hiki:', 'This period:')}{' '}
            <strong className="text-[#0E2640]">{formatNum(analytics.kijiweni.current)}</strong>{' '}
            <span className="text-slate-400">({tr('Kabla:', 'Prev:')} {formatNum(analytics.kijiweni.previous)})</span>
          </p>
          <p className="mt-2 text-[10.5px] font-bold text-slate-600 tabular-nums">
            {tr('Picha zote:', 'Photos:')} {formatNum(snapshot.topics.kijiweniTotalPhotos)} ·{' '}
            {tr('Shiriki:', 'Shares:')} {formatNum(snapshot.topics.kijiweniShares)}
          </p>
        </div>

        {/* Video */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0E2640]">
              <Video className="h-4 w-4 text-rose-600" aria-hidden="true" />
              {tr('Video & Reels', 'Videos & Reels')}
            </span>
            {renderTrendBadge(analytics.videos)}
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatNum(totalVideos)}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-600 tabular-nums">
            {tr('Kipindi hiki:', 'This period:')}{' '}
            <strong className="text-[#0E2640]">{formatNum(analytics.videos.current)}</strong>{' '}
            <span className="text-slate-400">({tr('Kabla:', 'Prev:')} {formatNum(analytics.videos.previous)})</span>
          </p>
          <p className="mt-2 text-[10.5px] font-bold text-slate-600 tabular-nums">
            👁 {formatNum(snapshot.videos.views)} · ♥ {formatNum(snapshot.videos.likes)} · 💬 {formatNum(snapshot.videos.comments)}
          </p>
        </div>

        {/* Mchat */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0E2640]">
              <MessageCircle className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              {tr('Mchat, Slide & Status', 'Mchat, Slides & Statuses')}
            </span>
            {renderTrendBadge(analytics.mchartCombined)}
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatNum(totalChatMessages)}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-600 tabular-nums">
            {tr('Ujumbe + Slide + Status kipindi hiki:', 'Mchat activity this period:')}{' '}
            <strong className="text-[#0E2640]">{formatNum(analytics.mchartCombined.current)}</strong>
          </p>
          <p className="mt-2 text-[10.5px] font-bold text-slate-600 tabular-nums">
            {tr('Slide/Notes:', 'Slides:')} {formatNum(snapshot.mchart.notesTotal)} ({snapshot.mchart.notesPublic} {tr('umma', 'public')}) ·{' '}
            Status: {formatNum(snapshot.mchart.statusesTotal)}
          </p>
        </div>

        {/* Fursa & Makala */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0E2640]">
              <Briefcase className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              {tr('Fursa & Makala', 'Fursa & Articles')}
            </span>
            {renderTrendBadge(
              computeDelta(
                [...snapshot.topics.fursaCreatedMs, ...snapshot.topics.makalaCreatedMs],
                snapshot.fetchedAtMs -
                  (timeframe === 'day'
                    ? DAY_MS
                    : timeframe === 'week'
                      ? 7 * DAY_MS
                      : timeframe === 'month'
                        ? 30 * DAY_MS
                        : 365 * DAY_MS),
                snapshot.fetchedAtMs
              )
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-4 tabular-nums">
            <div>
              <span className="font-mono text-xl font-extrabold text-slate-900">
                {formatNum(snapshot.topics.fursaPosts)}
              </span>{' '}
              <span className="text-[11px] font-bold text-slate-500">Fursa</span>
            </div>
            <div>
              <span className="font-mono text-xl font-extrabold text-slate-900">
                {formatNum(snapshot.topics.makalaPosts)}
              </span>{' '}
              <span className="text-[11px] font-bold text-slate-500">Makala</span>
            </div>
          </div>
          <p className="mt-1 text-[11px] font-semibold text-slate-600 tabular-nums">
            {tr('Kipindi hiki:', 'This period:')} Fursa {formatNum(analytics.fursa.current)} · Makala {formatNum(analytics.makala.current)}
          </p>
          <p className="mt-2 flex items-center gap-1 text-[10.5px] font-bold text-slate-600 tabular-nums">
            <BookOpen className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
            <span>
              👁 {formatNum(snapshot.topics.fursaViews + snapshot.topics.makalaViews)} · 💬{' '}
              {formatNum(snapshot.topics.fursaComments + snapshot.topics.makalaComments)}
            </span>
          </p>
        </div>

        {/* Mpoll & Ripoti & Biashara */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0E2640]">
              <Vote className="h-4 w-4 text-violet-700" aria-hidden="true" />
              {tr('Mpoll, Ripoti & Biashara', 'Polls, Reports & Ads')}
            </span>
            {renderTrendBadge(analytics.polls)}
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatNum(snapshot.polls.total)}{' '}
            <span className="text-xs font-bold text-slate-500">Mpoll</span>
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-600 tabular-nums">
            {tr('Jumla ya Kura:', 'Total Votes:')} <strong>{formatNum(snapshot.polls.totalBallots)}</strong> ·{' '}
            {tr('Wazi:', 'Open:')} {formatNum(snapshot.polls.openCount)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px] font-bold tabular-nums">
            <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-amber-900">
              <FileText className="h-3 w-3" aria-hidden="true" />
              {tr('Ripoti Zinasubiri:', 'Pending Reports:')} {formatNum(snapshot.reports.pending)}
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-900">
              <Store className="h-3 w-3" aria-hidden="true" />
              {tr('Biashara Hai:', 'Active Ads:')} {formatNum(snapshot.businessAds.active)}/{formatNum(snapshot.businessAds.total)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
        <span>
          {tr(
            'Takwimu hizi zinakusanywa moja kwa moja unapofungua jopo hili bila kuathiri kasi au bandwidth ya Kijiweni.',
            'These statistics load on demand inside this Owner panel only, keeping Kijiweni feed zero-overhead.'
          )}
        </span>
      </div>
    </div>
  );
};
