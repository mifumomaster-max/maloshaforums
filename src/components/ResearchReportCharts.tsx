import React from 'react';
import type { ResearchChartSpec } from '../types/research';

const PALETTE = ['#0f766e', '#1d4ed8', '#d97706', '#7c3aed', '#be123c', '#047857', '#0284c7', '#9333ea'];

function formatVal(val: number, unit?: string): string {
  const num = Number.isFinite(val) ? val : 0;
  const rounded = Math.abs(num) >= 100 ? Math.round(num).toString() : num.toFixed(1).replace(/\.0$/, '');
  if (!unit) return rounded;
  if (unit === '%' || unit === '/100') return `${rounded}${unit}`;
  return `${rounded} ${unit}`;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArcSlice(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startAngle: number,
  endAngle: number
): string {
  const safeEnd = endAngle - startAngle >= 359.9 ? startAngle + 359.5 : endAngle;
  const largeArc = safeEnd - startAngle > 180 ? 1 : 0;
  const startOuter = polarToCartesian(cx, cy, rOuter, safeEnd);
  const endOuter = polarToCartesian(cx, cy, rOuter, startAngle);
  if (rInner <= 0) {
    return [
      `M ${cx} ${cy}`,
      `L ${startOuter.x} ${startOuter.y}`,
      `A ${rOuter} ${rOuter} 0 ${largeArc} 0 ${endOuter.x} ${endOuter.y}`,
      'Z',
    ].join(' ');
  }
  const startInner = polarToCartesian(cx, cy, rInner, safeEnd);
  const endInner = polarToCartesian(cx, cy, rInner, startAngle);
  return [
    `M ${startOuter.x} ${startOuter.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 0 ${endOuter.x} ${endOuter.y}`,
    `L ${endInner.x} ${endInner.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 1 ${startInner.x} ${startInner.y}`,
    'Z',
  ].join(' ');
}

function truncLabel(text: string, maxLen = 14): string {
  const s = (text || '').trim();
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

const BarSvg: React.FC<{ chart: ResearchChartSpec }> = ({ chart }) => {
  const data = chart.data;
  const maxVal = Math.max(1, ...data.map((d) => Math.max(0, d.value)));
  const W = 560;
  const H = 250;
  const pad = { top: 28, right: 24, bottom: 52, left: 48 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const step = innerW / Math.max(1, data.length);
  const barW = Math.min(54, step * 0.62);
  const colors = chart.colors?.length ? chart.colors : PALETTE;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={chart.title}>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = pad.top + innerH * (1 - t);
        return (
          <g key={t}>
            <line x1={pad.left} x2={W - pad.right} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
              {Math.round(maxVal * t)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const h = (Math.max(0, d.value) / maxVal) * innerH;
        const x = pad.left + i * step + (step - barW) / 2;
        const y = pad.top + innerH - h;
        return (
          <g key={`${d.label}-${i}`}>
            <rect x={x} y={y} width={barW} height={h} rx="5" fill={colors[i % colors.length]} />
            <text x={x + barW / 2} y={y - 6} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f172a">
              {formatVal(d.value)}
            </text>
            <text x={x + barW / 2} y={H - 22} textAnchor="middle" fontSize="10" fill="#334155">
              {truncLabel(d.label, 12)}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

const HorizontalBarSvg: React.FC<{ chart: ResearchChartSpec }> = ({ chart }) => {
  const data = chart.data;
  const maxVal = Math.max(1, ...data.map((d) => Math.max(0, d.value)));
  const W = 560;
  const rowH = 38;
  const H = Math.max(180, data.length * rowH + 40);
  const labelW = 148;
  const rightPad = 56;
  const barMaxW = W - labelW - rightPad;
  const colors = chart.colors?.length ? chart.colors : PALETTE;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={chart.title}>
      {data.map((d, i) => {
        const y = 20 + i * rowH;
        const bw = (Math.max(0, d.value) / maxVal) * barMaxW;
        return (
          <g key={`${d.label}-${i}`}>
            <text x={labelW - 10} y={y + 18} textAnchor="end" fontSize="11" fontWeight="600" fill="#1e293b">
              {truncLabel(d.label, 20)}
            </text>
            <rect x={labelW} y={y + 4} width={barMaxW} height={20} rx="5" fill="#f1f5f9" />
            <rect x={labelW} y={y + 4} width={bw} height={20} rx="5" fill={colors[i % colors.length]} />
            <text x={labelW + bw + 8} y={y + 18} fontSize="10.5" fontWeight="700" fill="#0f172a">
              {formatVal(d.value, chart.unit)}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

const GroupedBarSvg: React.FC<{ chart: ResearchChartSpec }> = ({ chart }) => {
  const data = chart.data;
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(0, d.value, d.value2 ?? 0))
  );
  const W = 560;
  const H = 250;
  const pad = { top: 30, right: 24, bottom: 52, left: 48 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const step = innerW / Math.max(1, data.length);
  const bw = Math.min(26, step * 0.34);
  const labels = chart.seriesLabels || ['S1', 'S2'];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={chart.title}>
      <g transform={`translate(${pad.left}, 8)`}>
        <rect x="0" y="0" width="10" height="10" rx="2" fill="#0f766e" />
        <text x="15" y="9" fontSize="10" fontWeight="600" fill="#334155">{labels[0] || 'Series 1'}</text>
        <rect x="120" y="0" width="10" height="10" rx="2" fill="#d97706" />
        <text x="135" y="9" fontSize="10" fontWeight="600" fill="#334155">{labels[1] || 'Series 2'}</text>
      </g>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = pad.top + innerH * (1 - t);
        return (
          <g key={t}>
            <line x1={pad.left} x2={W - pad.right} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
              {Math.round(maxVal * t)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const cx = pad.left + i * step + step / 2;
        const v2 = d.value2 ?? Math.max(5, Math.round(d.value * 0.72));
        const h1 = (Math.max(0, d.value) / maxVal) * innerH;
        const h2 = (Math.max(0, v2) / maxVal) * innerH;
        return (
          <g key={`${d.label}-${i}`}>
            <rect x={cx - bw - 2} y={pad.top + innerH - h1} width={bw} height={h1} rx="4" fill="#0f766e" />
            <rect x={cx + 2} y={pad.top + innerH - h2} width={bw} height={h2} rx="4" fill="#d97706" />
            <text x={cx - bw / 2 - 2} y={pad.top + innerH - h1 - 5} textAnchor="middle" fontSize="9" fontWeight="700" fill="#0f766e">
              {Math.round(d.value)}
            </text>
            <text x={cx + bw / 2 + 2} y={pad.top + innerH - h2 - 5} textAnchor="middle" fontSize="9" fontWeight="700" fill="#b45309">
              {Math.round(v2)}
            </text>
            <text x={cx} y={H - 22} textAnchor="middle" fontSize="10" fill="#334155">
              {truncLabel(d.label, 12)}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

const StackedBarSvg: React.FC<{ chart: ResearchChartSpec }> = ({ chart }) => {
  const data = chart.data;
  const normalized = data.map((d) => {
    const v1 = Math.max(0, d.value);
    const v2 = Math.max(0, d.value2 ?? Math.round(v1 * 0.6));
    const v3 = Math.max(0, d.value3 ?? Math.round(v1 * 0.35));
    return { label: d.label, v1, v2, v3, total: Math.max(1, v1 + v2 + v3) };
  });
  const maxTotal = Math.max(1, ...normalized.map((n) => n.total));
  const W = 560;
  const H = 250;
  const pad = { top: 30, right: 24, bottom: 52, left: 48 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const step = innerW / Math.max(1, normalized.length);
  const bw = Math.min(54, step * 0.56);
  const labels = chart.seriesLabels || ['A', 'B', 'C'];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={chart.title}>
      <g transform={`translate(${pad.left}, 8)`}>
        {[0, 1, 2].map((idx) => (
          <g key={idx} transform={`translate(${idx * 110}, 0)`}>
            <rect x="0" y="0" width="10" height="10" rx="2" fill={PALETTE[idx]} />
            <text x="15" y="9" fontSize="10" fontWeight="600" fill="#334155">
              {labels[idx] || `S${idx + 1}`}
            </text>
          </g>
        ))}
      </g>
      {normalized.map((n, i) => {
        const x = pad.left + i * step + (step - bw) / 2;
        const h1 = (n.v1 / maxTotal) * innerH;
        const h2 = (n.v2 / maxTotal) * innerH;
        const h3 = (n.v3 / maxTotal) * innerH;
        const y1 = pad.top + innerH - h1;
        const y2 = y1 - h2;
        const y3 = y2 - h3;
        return (
          <g key={`${n.label}-${i}`}>
            <rect x={x} y={y1} width={bw} height={h1} fill={PALETTE[0]} />
            <rect x={x} y={y2} width={bw} height={h2} fill={PALETTE[1]} />
            <rect x={x} y={y3} width={bw} height={h3} rx="3" fill={PALETTE[2]} />
            <text x={x + bw / 2} y={y3 - 6} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">
              {Math.round(n.total)}
            </text>
            <text x={x + bw / 2} y={H - 22} textAnchor="middle" fontSize="10" fill="#334155">
              {truncLabel(n.label, 12)}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

const LineAreaSvg: React.FC<{ chart: ResearchChartSpec; isArea?: boolean }> = ({
  chart,
  isArea = false,
}) => {
  const data = chart.data;
  const hasSecond = !isArea && data.some((d) => d.value2 !== undefined);
  const allVals = data.flatMap((d) => (hasSecond ? [d.value, d.value2 ?? d.value] : [d.value]));
  const maxVal = Math.max(1, ...allVals) * 1.1;
  const minVal = Math.min(0, ...allVals);
  const range = Math.max(1, maxVal - minVal);
  const W = 560;
  const H = 250;
  const pad = { top: 30, right: 26, bottom: 48, left: 48 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  const px = (i: number) =>
    pad.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const py = (v: number) => pad.top + innerH - ((v - minVal) / range) * innerH;

  const line1 = data.map((d, i) => `${px(i)},${py(d.value)}`).join(' ');
  const line2 = hasSecond
    ? data.map((d, i) => `${px(i)},${py(d.value2 ?? d.value * 0.75)}`).join(' ')
    : '';
  const areaPath = isArea
    ? `M ${px(0)},${pad.top + innerH} L ${data
        .map((d, i) => `${px(i)},${py(d.value)}`)
        .join(' L ')} L ${px(data.length - 1)},${pad.top + innerH} Z`
    : '';
  const labels = chart.seriesLabels || ['Series 1', 'Series 2'];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={chart.title}>
      {hasSecond && (
        <g transform={`translate(${pad.left}, 8)`}>
          <line x1="0" x2="14" y1="5" y2="5" stroke="#0f766e" strokeWidth="3" />
          <text x="19" y="9" fontSize="10" fontWeight="600" fill="#334155">{labels[0]}</text>
          <line x1="120" x2="134" y1="5" y2="5" stroke="#1d4ed8" strokeWidth="3" strokeDasharray="4 2" />
          <text x="139" y="9" fontSize="10" fontWeight="600" fill="#334155">{labels[1] || 'S2'}</text>
        </g>
      )}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = pad.top + innerH * (1 - t);
        return (
          <g key={t}>
            <line x1={pad.left} x2={W - pad.right} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
              {Math.round(minVal + range * t)}
            </text>
          </g>
        );
      })}
      {isArea && <path d={areaPath} fill="#0f766e" fillOpacity="0.18" />}
      <polyline fill="none" stroke="#0f766e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={line1} />
      {hasSecond && (
        <polyline
          fill="none"
          stroke="#1d4ed8"
          strokeWidth="2.5"
          strokeDasharray="6 3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={line2}
        />
      )}
      {data.map((d, i) => (
        <g key={`${d.label}-${i}`}>
          <circle cx={px(i)} cy={py(d.value)} r="4" fill="#0f766e" stroke="#ffffff" strokeWidth="1.5" />
          <text x={px(i)} y={py(d.value) - 9} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">
            {formatVal(d.value)}
          </text>
          {hasSecond && (
            <circle
              cx={px(i)}
              cy={py(d.value2 ?? d.value * 0.75)}
              r="3.5"
              fill="#1d4ed8"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          )}
          <text x={px(i)} y={H - 18} textAnchor="middle" fontSize="10" fill="#334155">
            {truncLabel(d.label, 10)}
          </text>
        </g>
      ))}
    </svg>
  );
};

const PieDonutSvg: React.FC<{ chart: ResearchChartSpec; isDonut?: boolean }> = ({
  chart,
  isDonut = false,
}) => {
  const data = chart.data.filter((d) => d.value > 0);
  const total = Math.max(1, data.reduce((acc, d) => acc + d.value, 0));
  const cx = 135;
  const cy = 120;
  const rOuter = 88;
  const rInner = isDonut ? 50 : 0;
  const colors = chart.colors?.length ? chart.colors : PALETTE;

  let currentAngle = 0;
  const slices = data.map((d, i) => {
    const sweep = (d.value / total) * 360;
    const start = currentAngle;
    const end = currentAngle + sweep;
    currentAngle = end;
    return {
      ...d,
      color: colors[i % colors.length],
      path: describeArcSlice(cx, cy, rOuter, rInner, start, end),
      pct: Math.round((d.value / total) * 100),
    };
  });

  return (
    <svg viewBox="0 0 560 240" className="w-full h-auto" role="img" aria-label={chart.title}>
      {slices.map((s, i) => (
        <path key={`${s.label}-${i}`} d={s.path} fill={s.color} stroke="#ffffff" strokeWidth="2" />
      ))}
      {isDonut && (
        <g>
          <text x={cx} y={cy - 4} textAnchor="middle" fontSize="20" fontWeight="800" fill="#0f172a">
            {data.length}
          </text>
          <text x={cx} y={cy + 14} textAnchor="middle" fontSize="10" fontWeight="600" fill="#64748b">
            VIPENGELE
          </text>
        </g>
      )}
      {slices.map((s, i) => (
        <g key={`leg-${s.label}-${i}`} transform={`translate(260, ${44 + i * 28})`}>
          <rect x="0" y="0" width="12" height="12" rx="3" fill={s.color} />
          <text x="20" y="10" fontSize="11.5" fontWeight="600" fill="#1e293b">
            {truncLabel(s.label, 24)}
          </text>
          <text x="265" y="10" textAnchor="end" fontSize="11.5" fontWeight="700" fill="#0f172a">
            {s.pct}% ({formatVal(s.value)})
          </text>
        </g>
      ))}
    </svg>
  );
};

const RadarSvg: React.FC<{ chart: ResearchChartSpec }> = ({ chart }) => {
  const data = chart.data.slice(0, 8);
  const maxVal = Math.max(100, ...data.map((d) => Math.max(d.value, d.value2 ?? 0)));
  const cx = 215;
  const cy = 132;
  const R = 90;
  const count = Math.max(3, data.length);
  const hasSecond = data.some((d) => d.value2 !== undefined);
  const labels = chart.seriesLabels || ['Hali ya Sasa', 'Lengo'];

  const vertex = (idx: number, val: number) => {
    const angle = (360 / count) * idx;
    const rad = (Math.max(0, val) / maxVal) * R;
    return polarToCartesian(cx, cy, rad, angle);
  };

  const poly1 = data.map((d, i) => {
    const pt = vertex(i, d.value);
    return `${pt.x},${pt.y}`;
  }).join(' ');

  const poly2 = hasSecond
    ? data.map((d, i) => {
        const pt = vertex(i, d.value2 ?? 80);
        return `${pt.x},${pt.y}`;
      }).join(' ')
    : '';

  return (
    <svg viewBox="0 0 560 264" className="w-full h-auto" role="img" aria-label={chart.title}>
      {[0.25, 0.5, 0.75, 1].map((ring) => (
        <polygon
          key={ring}
          points={data
            .map((_, i) => {
              const p = polarToCartesian(cx, cy, R * ring, (360 / count) * i);
              return `${p.x},${p.y}`;
            })
            .join(' ')}
          fill="none"
          stroke="#cbd5e1"
          strokeWidth="1"
        />
      ))}
      {data.map((d, i) => {
        const p = polarToCartesian(cx, cy, R, (360 / count) * i);
        const lp = polarToCartesian(cx, cy, R + 22, (360 / count) * i);
        return (
          <g key={`axis-${d.label}-${i}`}>
            <line x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="#e2e8f0" />
            <text x={lp.x} y={lp.y + 4} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#1e293b">
              {truncLabel(d.label, 14)}
            </text>
          </g>
        );
      })}
      {hasSecond && (
        <polygon points={poly2} fill="#1d4ed8" fillOpacity="0.14" stroke="#1d4ed8" strokeWidth="2" strokeDasharray="5 3" />
      )}
      <polygon points={poly1} fill="#0f766e" fillOpacity="0.28" stroke="#0f766e" strokeWidth="2.5" />
      <g transform="translate(380, 96)">
        <rect x="0" y="0" width="12" height="12" rx="2" fill="#0f766e" />
        <text x="18" y="10" fontSize="11" fontWeight="600" fill="#1e293b">{labels[0]}</text>
        {hasSecond && (
          <g transform="translate(0, 26)">
            <rect x="0" y="0" width="12" height="12" rx="2" fill="#1d4ed8" />
            <text x="18" y="10" fontSize="11" fontWeight="600" fill="#1e293b">{labels[1]}</text>
          </g>
        )}
      </g>
    </svg>
  );
};

const ScatterSvg: React.FC<{ chart: ResearchChartSpec }> = ({ chart }) => {
  const data = chart.data;
  const xs = data.map((d, i) => d.x ?? (i + 1) * 18);
  const ys = data.map((d) => d.y ?? d.value);
  const maxX = Math.max(100, ...xs);
  const maxY = Math.max(100, ...ys);
  const W = 560;
  const H = 250;
  const pad = { top: 24, right: 36, bottom: 48, left: 52 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={chart.title}>
      <rect x={pad.left} y={pad.top} width={innerW} height={innerH} fill="#f8fafc" stroke="#cbd5e1" />
      <line x1={pad.left} x2={pad.left + innerW} y1={pad.top + innerH / 2} y2={pad.top + innerH / 2} stroke="#cbd5e1" strokeDasharray="4 4" />
      <line x1={pad.left + innerW / 2} x2={pad.left + innerW / 2} y1={pad.top} y2={pad.top + innerH} stroke="#cbd5e1" strokeDasharray="4 4" />
      {data.map((d, i) => {
        const cx = pad.left + ((d.x ?? (i + 1) * 18) / maxX) * innerW;
        const cy = pad.top + innerH - ((d.y ?? d.value) / maxY) * innerH;
        const color = PALETTE[i % PALETTE.length];
        return (
          <g key={`${d.label}-${i}`}>
            <circle cx={cx} cy={cy} r="10" fill={color} fillOpacity="0.82" stroke="#ffffff" strokeWidth="2" />
            <text x={cx} y={cy - 14} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">
              {truncLabel(d.label, 14)}
            </text>
          </g>
        );
      })}
      <text x={pad.left + innerW / 2} y={H - 14} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#475569">
        {chart.xLabel || 'Kiwango cha Uwekezaji / Juhudi'}
      </text>
      <text
        x={16}
        y={pad.top + innerH / 2}
        textAnchor="middle"
        fontSize="10.5"
        fontWeight="600"
        fill="#475569"
        transform={`rotate(-90 16 ${pad.top + innerH / 2})`}
      >
        {chart.yLabel || 'Matokeo / Athari'}
      </text>
    </svg>
  );
};

const MatrixGrid: React.FC<{ chart: ResearchChartSpec }> = ({ chart }) => {
  const headers = chart.seriesLabels?.length ? chart.seriesLabels : ['Kipimo 1', 'Kipimo 2', 'Kipimo 3'];
  const heatColor = (v: number) => {
    if (v >= 75) return 'bg-rose-600/90 text-white';
    if (v >= 60) return 'bg-amber-500/90 text-white';
    if (v >= 45) return 'bg-teal-600/85 text-white';
    return 'bg-emerald-100 text-emerald-900';
  };
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="bg-slate-100 text-slate-700">
            <th className="text-left px-3 py-2 border border-slate-200 font-bold">Kigezo</th>
            {headers.slice(0, 3).map((h) => (
              <th key={h} className="text-center px-3 py-2 border border-slate-200 font-bold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chart.data.map((row, idx) => {
            const vals = [row.value, row.value2 ?? Math.max(20, row.value - 12), row.value3 ?? Math.max(20, row.value - 6)];
            return (
              <tr key={`${row.label}-${idx}`}>
                <td className="px-3 py-2 border border-slate-200 font-semibold text-slate-800 bg-white">
                  {row.label}
                </td>
                {headers.slice(0, 3).map((h, ci) => (
                  <td
                    key={h}
                    className={`px-3 py-2 border border-slate-200 text-center font-bold ${heatColor(vals[ci])}`}
                  >
                    {formatVal(vals[ci], chart.unit)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const TimelineDiagram: React.FC<{ chart: ResearchChartSpec }> = ({ chart }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
      {chart.data.slice(0, 6).map((step, idx) => (
        <div
          key={`${step.label}-${idx}`}
          className="relative rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="w-6 h-6 rounded-full text-white text-xs font-extrabold flex items-center justify-center shrink-0"
              style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
            >
              {idx + 1}
            </span>
            <span className="text-[11px] font-bold text-slate-500">
              {step.stage || `Awamu ${idx + 1}`}
            </span>
          </div>
          <h5 className="font-bold text-xs text-slate-900 leading-snug">{step.label}</h5>
          {step.note && <p className="text-[11px] text-slate-600 leading-relaxed">{step.note}</p>}
          <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mt-auto">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, Math.max(12, step.value))}%`,
                backgroundColor: PALETTE[idx % PALETTE.length],
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

export const ResearchFigureCard: React.FC<{ chart: ResearchChartSpec }> = ({ chart }) => {
  const renderBody = () => {
    switch (chart.type) {
      case 'bar':
        return <BarSvg chart={chart} />;
      case 'horizontal_bar':
        return <HorizontalBarSvg chart={chart} />;
      case 'grouped_bar':
        return <GroupedBarSvg chart={chart} />;
      case 'stacked_bar':
        return <StackedBarSvg chart={chart} />;
      case 'line':
        return <LineAreaSvg chart={chart} isArea={false} />;
      case 'area':
        return <LineAreaSvg chart={chart} isArea />;
      case 'donut':
        return <PieDonutSvg chart={chart} isDonut />;
      case 'pie':
        return <PieDonutSvg chart={chart} isDonut={false} />;
      case 'radar':
        return <RadarSvg chart={chart} />;
      case 'scatter':
        return <ScatterSvg chart={chart} />;
      case 'matrix':
        return <MatrixGrid chart={chart} />;
      case 'timeline':
      default:
        return <TimelineDiagram chart={chart} />;
    }
  };

  return (
    <figure className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm break-inside-avoid print:shadow-none print:border-slate-300">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Kielelezo {chart.figureNumber}
          </p>
          <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
            {chart.title}
          </h4>
          {chart.subtitle && (
            <p className="text-xs text-slate-500 mt-0.5">{chart.subtitle}</p>
          )}
        </div>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded border whitespace-nowrap ${
            chart.dataBasis === 'grounded'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          {chart.dataBasis === 'grounded' ? 'Chanzo cha Wavuti' : 'Kielelezo cha Dhana'}
        </span>
      </div>

      <div className="w-full">{renderBody()}</div>

      {chart.takeaway && (
        <figcaption className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-700 leading-relaxed">
          <strong className="text-slate-900">Tafsiri:</strong> {chart.takeaway}
        </figcaption>
      )}
      <p className="text-[10px] text-slate-400 mt-1 italic">{chart.dataSourceNote}</p>
    </figure>
  );
};
