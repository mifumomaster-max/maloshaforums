import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { AiAutopilotSettings } from '../types';
import {
  AUTOPUBLISH_STATUS_EVENT,
  AutopublishStatusSnapshot,
  getKijiweniNextScheduledRunMs,
  getLastAutopublishStatus,
  isKijiweniAutoPublishActive,
  resolveKijiweniIntervalSeconds,
} from '../services/aiAutoPublishService';

interface KijiweniScheduleCountdownProps {
  settings: AiAutopilotSettings;
  tr: (sw: string, en: string) => string;
}

function formatCountdown(remainingMs: number, tr: (sw: string, en: string) => string): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  if (totalSec <= 0) return tr('Inaanza sasa...', 'Starting now...');
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return mins > 0
      ? tr(`Saa ${hrs} dak ${mins}`, `${hrs}h ${mins}m`)
      : tr(`Saa ${hrs}`, `${hrs}h`);
  }
  if (mins > 0) {
    return secs > 0
      ? tr(`Dak ${mins} sek ${secs}`, `${mins}m ${secs}s`)
      : tr(`Dakika ${mins}`, `${mins} min`);
  }
  return tr(`Sekunde ${secs}`, `${secs}s`);
}

function formatClockTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export const KijiweniScheduleCountdown: React.FC<KijiweniScheduleCountdownProps> = ({
  settings,
  tr,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [lastStatus, setLastStatus] = useState<AutopublishStatusSnapshot | null>(() =>
    getLastAutopublishStatus()
  );

  const isActive = isKijiweniAutoPublishActive(settings);

  useEffect(() => {
    setNowMs(Date.now());
    const onStatus = (ev: Event) => {
      const detail = (ev as CustomEvent<AutopublishStatusSnapshot>).detail;
      if (detail && typeof detail.at === 'number') {
        setLastStatus(detail);
      } else {
        setLastStatus(getLastAutopublishStatus());
      }
      setNowMs(Date.now());
    };
    window.addEventListener(AUTOPUBLISH_STATUS_EVENT, onStatus);
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.removeEventListener(AUTOPUBLISH_STATUS_EVENT, onStatus);
      window.clearInterval(interval);
    };
  }, [
    settings.enabled,
    settings.kijiweniEnabled,
    settings.alwaysSpinningRefresh,
    settings.intervalSeconds,
    settings.intervalMinutes,
  ]);

  const intervalSec = resolveKijiweniIntervalSeconds(settings);
  const nextAtMs = getKijiweniNextScheduledRunMs(settings);
  const remainingMs = Math.max(0, nextAtMs - nowMs);
  const isRunning = lastStatus?.status === 'running' && nowMs - lastStatus.at < 90_000;

  let lastSummary = '';
  if (lastStatus && lastStatus.status !== 'running') {
    const tStr = formatClockTime(lastStatus.at);
    const ratioLabel =
      typeof lastStatus.targetCount === 'number' && lastStatus.targetCount > 0
        ? `${lastStatus.count}/${lastStatus.targetCount}`
        : `${lastStatus.count}`;
    if (lastStatus.status === 'published') {
      lastSummary = tr(
        `Mzunguko uliopita (${tStr}): post ${ratioLabel} zimechapishwa.`,
        `Last run (${tStr}): ${ratioLabel} posts published.`
      );
    } else if (lastStatus.status === 'error') {
      lastSummary = tr(
        `Mzunguko uliopita (${tStr}): ${lastStatus.reason || 'hitilafu ya mtandao'}.`,
        `Last run (${tStr}): ${lastStatus.reason || 'network error'}.`
      );
    } else if (lastStatus.reason) {
      lastSummary = tr(
        `Mzunguko uliopita (${tStr}): ${lastStatus.reason}`,
        `Last run (${tStr}): ${lastStatus.reason}`
      );
    }
  }

  return (
    <div className="mt-2.5 flex flex-col gap-1 rounded-lg border border-slate-200 bg-slate-50/90 px-2.5 py-2 text-[11px] text-slate-700 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
        <Clock className="h-3.5 w-3.5 shrink-0 text-[#075E54]" aria-hidden="true" />
        <span className="tabular-nums">
          {!isActive
            ? tr('Ratiba imesimamishwa kwa sasa.', 'Schedule is currently paused.')
            : isRunning
              ? lastStatus?.targetCount && lastStatus.count > 0
                ? tr(
                    `Inachapisha habari za Kijiweni (${lastStatus.count}/${lastStatus.targetCount})...`,
                    `Publishing Kijiweni news (${lastStatus.count}/${lastStatus.targetCount})...`
                  )
                : tr('Inachapisha habari za Kijiweni sasa...', 'Publishing Kijiweni news now...')
              : tr(
                  `Mzunguko ujao: ${formatCountdown(remainingMs, tr)} (kila ${
                    intervalSec >= 3600
                      ? `saa ${Math.round(intervalSec / 3600)}`
                      : intervalSec >= 60
                        ? `dak ${Math.round(intervalSec / 60)}`
                        : `sek ${intervalSec}`
                  })`,
                  `Next run: ${formatCountdown(remainingMs, tr)} (every ${
                    intervalSec >= 3600
                      ? `${Math.round(intervalSec / 3600)}h`
                      : intervalSec >= 60
                        ? `${Math.round(intervalSec / 60)}m`
                        : `${intervalSec}s`
                  })`
                )}
        </span>
      </div>
      {lastSummary && (
        <span className="truncate text-[10px] font-medium text-slate-600 tabular-nums">
          {lastSummary}
        </span>
      )}
    </div>
  );
};
