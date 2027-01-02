import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  LineChart as LineChartIcon,
  PieChart,
  Table2,
  ArrowUpDown,
} from 'lucide-react';
import { MaiChartPayload } from '../utils/maloshaAiDataAnalyzer';

interface MAiDataChartCardProps {
  rawJson: string;
  isDark?: boolean;
  isSwahili?: boolean;
}

const SERIES_COLORS = ['#0f766e', '#2563eb', '#d97706', '#e11d48', '#7c3aed', '#0891b2'];

function parseChartPayload(raw: string): MaiChartPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<MaiChartPayload>;
    if (!parsed || !Array.isArray(parsed.labels) || !Array.isArray(parsed.series) || parsed.series.length === 0) {
      return null;
    }
    const labels = parsed.labels.slice(0, 24).map((l) => String(l));
    const series = parsed.series
      .slice(0, 4)
      .filter((s) => s && Array.isArray(s.values))
      .map((s) => ({
        name: String(s.name || 'Series'),
        values: labels.map((_, idx) => {
          const v = Number(s.values[idx]);
          return Number.isFinite(v) ? v : 0;
        }),
      }));
    if (series.length === 0 || labels.length === 0) return null;
    return {
      title: String(parsed.title || 'Data Chart'),
      type: parsed.type === 'line' || parsed.type === 'donut' ? parsed.type : 'bar',
      xLabel: parsed.xLabel ? String(parsed.xLabel) : undefined,
      yLabel: parsed.yLabel ? String(parsed.yLabel) : undefined,
      labels,
      series,
      insights: Array.isArray(parsed.insights) ? parsed.insights.slice(0, 6).map(String) : [],
      summaryStats: Array.isArray(parsed.summaryStats)
        ? parsed.summaryStats.slice(0, 4).map((st) => ({
            label: String(st?.label || ''),
            value: String(st?.value || ''),
          }))
        : [],
      anomalies: Array.isArray(parsed.anomalies) ? parsed.anomalies.slice(0, 8) : [],
      table:
        parsed.table && Array.isArray(parsed.table.headers) && Array.isArray(parsed.table.rows)
          ? {
              headers: parsed.table.headers.slice(0, 8).map(String),
              rows: parsed.table.rows.slice(0, 40),
            }
          : undefined,
    };
  } catch {
    return null;
  }
}

function compactFormat(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export const MAiDataChartCard: React.FC<MAiDataChartCardProps> = ({
  rawJson,
  isDark = false,
  isSwahili = true,
}) => {
  const payload = useMemo(() => parseChartPayload(rawJson), [rawJson]);
  const [chartType, setChartType] = useState<'bar' | 'line' | 'donut'>(payload?.type || 'bar');
  const [showTable, setShowTable] = useState(false);
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortAsc, setSortAsc] = useState(true);

  if (!payload) {
    return null;
  }

  const maxVal = Math.max(
    1,
    ...payload.series.flatMap((s) => s.values.map((v) => Math.max(0, v)))
  );
  const totalPrimary = payload.series[0].values.reduce((a, b) => a + Math.max(0, b), 0) || 1;

  const sortedRows = (() => {
    if (!payload.table) return [];
    const copy = [...payload.table.rows];
    if (sortCol === null) return copy;
    copy.sort((a, b) => {
      const va = String(a[sortCol] ?? '');
      const vb = String(b[sortCol] ?? '');
      const na = Number(va.replace(/,/g, ''));
      const nb = Number(vb.replace(/,/g, ''));
      const cmp =
        Number.isFinite(na) && Number.isFinite(nb) && va !== '' && vb !== ''
          ? na - nb
          : va.localeCompare(vb);
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  })();

  const handleSort = (ci: number) => {
    if (sortCol === ci) {
      setSortAsc((p) => !p);
    } else {
      setSortCol(ci);
      setSortAsc(true);
    }
  };

  const W = 540;
  const H = 220;
  const PAD_L = 48;
  const PAD_R = 16;
  const PAD_T = 18;
  const PAD_B = 42;
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;
  const gridColor = isDark ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.1)';
  const labelColor = isDark ? '#94a3b8' : '#475569';

  return (
    <div
      className={`my-3 overflow-hidden rounded-2xl border ${
        isDark
          ? 'border-white/10 bg-[#141f27] text-slate-100'
          : 'border-slate-200 bg-white text-slate-900 shadow-xs'
      }`}
    >
      {/* Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 ${
          isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-100 bg-slate-50/80'
        }`}
      >
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold">{payload.title}</p>
          {payload.series.length > 1 && (
            <div className="mt-1 flex flex-wrap gap-2">
              {payload.series.map((s, si) => (
                <span key={s.name} className="inline-flex items-center gap-1 text-[10.5px] opacity-80">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: SERIES_COLORS[si % SERIES_COLORS.length] }}
                  />
                  {s.name}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setChartType('bar')}
            title={isSwahili ? 'Chati ya Nguzo' : 'Bar chart'}
            className={`rounded-lg p-1.5 transition-colors ${
              chartType === 'bar'
                ? 'bg-teal-600 text-white'
                : isDark
                ? 'text-slate-300 hover:bg-white/10'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setChartType('line')}
            title={isSwahili ? 'Chati ya Mstari' : 'Line chart'}
            className={`rounded-lg p-1.5 transition-colors ${
              chartType === 'line'
                ? 'bg-teal-600 text-white'
                : isDark
                ? 'text-slate-300 hover:bg-white/10'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <LineChartIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setChartType('donut')}
            title={isSwahili ? 'Chati ya Duara' : 'Donut chart'}
            className={`rounded-lg p-1.5 transition-colors ${
              chartType === 'donut'
                ? 'bg-teal-600 text-white'
                : isDark
                ? 'text-slate-300 hover:bg-white/10'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <PieChart className="h-3.5 w-3.5" />
          </button>
          {payload.table && payload.table.rows.length > 0 && (
            <button
              type="button"
              onClick={() => setShowTable((p) => !p)}
              className={`ml-1 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                showTable
                  ? 'bg-teal-600 text-white'
                  : isDark
                  ? 'bg-white/10 text-slate-200 hover:bg-white/15'
                  : 'bg-slate-200/70 text-slate-700 hover:bg-slate-300/70'
              }`}
            >
              <Table2 className="h-3 w-3" />
              {isSwahili ? 'Jedwali' : 'Table'}
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      {payload.summaryStats && payload.summaryStats.length > 0 && (
        <div
          className={`grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 border-b ${
            isDark ? 'divide-white/10 border-white/10' : 'divide-slate-100 border-slate-100'
          }`}
        >
          {payload.summaryStats.map((st) => (
            <div key={st.label} className="px-3 py-2 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wide opacity-60">{st.label}</p>
              <p className="text-[14px] font-extrabold">{st.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* SVG Chart Area */}
      <div className="p-3">
        {chartType === 'donut' ? (
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-around">
            <svg viewBox="0 0 180 180" className="h-44 w-44 shrink-0">
              {(() => {
                const R = 64;
                const C = 2 * Math.PI * R;
                let offset = 0;
                return payload.labels.slice(0, 8).map((label, i) => {
                  const val = Math.max(0, payload.series[0].values[i] || 0);
                  const frac = val / totalPrimary;
                  const dash = frac * C;
                  const seg = (
                    <circle
                      key={label + i}
                      cx="90"
                      cy="90"
                      r={R}
                      fill="none"
                      stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
                      strokeWidth="26"
                      strokeDasharray={`${dash} ${C - dash}`}
                      strokeDashoffset={-offset}
                      transform="rotate(-90 90 90)"
                    />
                  );
                  offset += dash;
                  return seg;
                });
              })()}
              <text
                x="90"
                y="88"
                textAnchor="middle"
                fill={isDark ? '#f8fafc' : '#0f172a'}
                fontSize="16"
                fontWeight="800"
              >
                {compactFormat(totalPrimary)}
              </text>
              <text
                x="90"
                y="105"
                textAnchor="middle"
                fill={labelColor}
                fontSize="10"
              >
                {isSwahili ? 'Jumla' : 'Total'}
              </text>
            </svg>
            <div className="grid w-full max-w-[260px] grid-cols-1 gap-1.5 text-[11.5px]">
              {payload.labels.slice(0, 8).map((lbl, i) => {
                const val = Math.max(0, payload.series[0].values[i] || 0);
                const pct = ((val / totalPrimary) * 100).toFixed(1);
                return (
                  <div key={lbl + i} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: SERIES_COLORS[i % SERIES_COLORS.length] }}
                      />
                      <span className="truncate">{lbl}</span>
                    </span>
                    <span className="shrink-0 font-bold opacity-85">
                      {compactFormat(val)} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = PAD_T + innerH * (1 - t);
              return (
                <g key={t}>
                  <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke={gridColor} strokeDasharray="3 3" />
                  <text
                    x={PAD_L - 6}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="9.5"
                    fill={labelColor}
                  >
                    {compactFormat(maxVal * t)}
                  </text>
                </g>
              );
            })}

            {chartType === 'bar' &&
              payload.labels.map((lbl, i) => {
                const groupW = innerW / payload.labels.length;
                const barCount = payload.series.length;
                const barW = Math.max(6, Math.min(28, (groupW * 0.72) / barCount));
                const startX = PAD_L + i * groupW + (groupW - barW * barCount) / 2;
                return (
                  <g key={lbl + i}>
                    {payload.series.map((s, si) => {
                      const v = Math.max(0, s.values[i] || 0);
                      const bh = Math.max(2, (v / maxVal) * innerH);
                      return (
                        <rect
                          key={s.name}
                          x={startX + si * barW}
                          y={PAD_T + innerH - bh}
                          width={barW - 1}
                          height={bh}
                          rx="3"
                          fill={SERIES_COLORS[si % SERIES_COLORS.length]}
                        >
                          <title>{`${lbl} — ${s.name}: ${v}`}</title>
                        </rect>
                      );
                    })}
                    <text
                      x={PAD_L + i * groupW + groupW / 2}
                      y={H - 18}
                      textAnchor="middle"
                      fontSize="9"
                      fill={labelColor}
                    >
                      {lbl.length > 9 ? `${lbl.slice(0, 8)}…` : lbl}
                    </text>
                  </g>
                );
              })}

            {chartType === 'line' &&
              payload.series.map((s, si) => {
                const step = payload.labels.length > 1 ? innerW / (payload.labels.length - 1) : 0;
                const points = payload.labels.map((_, i) => {
                  const v = Math.max(0, s.values[i] || 0);
                  const x = PAD_L + (payload.labels.length > 1 ? i * step : innerW / 2);
                  const y = PAD_T + innerH - (v / maxVal) * innerH;
                  return { x, y, v, lbl: payload.labels[i] };
                });
                const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');
                return (
                  <g key={s.name}>
                    <polyline
                      fill="none"
                      stroke={SERIES_COLORS[si % SERIES_COLORS.length]}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polyline}
                    />
                    {points.map((p, idx) => (
                      <g key={idx}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r="3.5"
                          fill={SERIES_COLORS[si % SERIES_COLORS.length]}
                        >
                          <title>{`${p.lbl} — ${s.name}: ${p.v}`}</title>
                        </circle>
                        {si === 0 && (idx % Math.max(1, Math.ceil(payload.labels.length / 8)) === 0 || idx === payload.labels.length - 1) && (
                          <text x={p.x} y={H - 18} textAnchor="middle" fontSize="9" fill={labelColor}>
                            {p.lbl.length > 8 ? `${p.lbl.slice(0, 7)}…` : p.lbl}
                          </text>
                        )}
                      </g>
                    ))}
                  </g>
                );
              })}
          </svg>
        )}
      </div>

      {/* Insights & Anomaly Badges */}
      {((payload.insights && payload.insights.length > 0) ||
        (payload.anomalies && payload.anomalies.length > 0)) && (
        <div
          className={`space-y-1.5 border-t px-3.5 py-2.5 text-[11.5px] ${
            isDark ? 'border-white/10 bg-white/[0.02]' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          {payload.insights?.map((ins, i) => (
            <p key={i} className="leading-snug opacity-85">
              • {ins}
            </p>
          ))}
          {payload.anomalies && payload.anomalies.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-600 dark:text-amber-300">
                <AlertTriangle className="h-3 w-3" />
                {isSwahili
                  ? `Anomalia ${payload.anomalies.length}`
                  : `${payload.anomalies.length} Outlier${payload.anomalies.length > 1 ? 's' : ''}`}
              </span>
              {payload.anomalies.slice(0, 3).map((a, i) => (
                <span
                  key={i}
                  className={`rounded-md px-2 py-0.5 text-[10.5px] ${
                    isDark ? 'bg-white/10 text-slate-200' : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {a.column} @ {a.rowLabel}: <strong>{compactFormat(a.value)}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sortable Table */}
      {showTable && payload.table && (
        <div className="max-h-60 overflow-auto border-t border-slate-200 dark:border-white/10">
          <table className="w-full text-left text-[11.5px]">
            <thead className={isDark ? 'bg-white/10 text-slate-200' : 'bg-slate-100 text-slate-700'}>
              <tr>
                {payload.table.headers.map((h, ci) => (
                  <th
                    key={h + ci}
                    onClick={() => handleSort(ci)}
                    className="cursor-pointer whitespace-nowrap px-2.5 py-1.5 font-bold hover:text-teal-600"
                  >
                    <span className="inline-flex items-center gap-1">
                      {h}
                      <ArrowUpDown className="h-2.5 w-2.5 opacity-60" />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={isDark ? 'divide-y divide-white/5' : 'divide-y divide-slate-100'}>
              {sortedRows.map((row, ri) => (
                <tr key={ri} className={isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'}>
                  {payload.table!.headers.map((_, ci) => (
                    <td key={ci} className="whitespace-nowrap px-2.5 py-1 opacity-90">
                      {String(row[ci] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
