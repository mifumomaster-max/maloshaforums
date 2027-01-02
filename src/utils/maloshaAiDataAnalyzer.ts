/**
 * Real statistical profiler & interactive chart payload builder for CSV, TSV, and XLSX uploads.
 */

export interface MaiChartPayload {
  title: string;
  type: 'bar' | 'line' | 'donut';
  xLabel?: string;
  yLabel?: string;
  labels: string[];
  series: { name: string; values: number[] }[];
  insights?: string[];
  summaryStats?: { label: string; value: string }[];
  anomalies?: { rowLabel: string; column: string; value: number; reason: string }[];
  table?: { headers: string[]; rows: (string | number)[][] };
}

export interface ColumnProfile {
  name: string;
  index: number;
  kind: 'numeric' | 'categorical';
  missingCount: number;
  uniqueCount: number;
  count: number;
  sum?: number;
  mean?: number;
  median?: number;
  min?: number;
  max?: number;
  stdDev?: number;
  outliers?: { rowIndex: number; rowLabel: string; value: number; bound: 'low' | 'high' }[];
  topValues?: { label: string; count: number }[];
}

export interface DatasetAnalysisResult {
  fileName: string;
  rowCount: number;
  columnCount: number;
  columns: ColumnProfile[];
  totalMissing: number;
  totalOutliers: number;
  promptSummary: string;
  chartPayload: MaiChartPayload;
}

function parseNumericCell(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '').replace(/^[$€£¥]|TZS|KES|USD/gi, '').trim();
  if (!cleaned) return null;
  const pct = cleaned.endsWith('%');
  const numStr = pct ? cleaned.slice(0, -1).trim() : cleaned;
  if (!/^[-+]?\d*\.?\d+(?:e[-+]?\d+)?$/i.test(numStr)) return null;
  const n = Number(numStr);
  return Number.isFinite(n) ? n : null;
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * p;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function fmtNum(n?: number): string {
  if (n === undefined || !Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 10_000) return n.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function analyzeTabularDataset(
  fileName: string,
  headers: string[],
  rows: string[][]
): DatasetAnalysisResult {
  const colCount = headers.length;
  const rowCount = rows.length;
  const columns: ColumnProfile[] = [];
  let totalMissing = 0;
  let totalOutliers = 0;

  // Choose candidate label column (first non-numeric column or column 0)
  const numericFlags = headers.map((_, ci) => {
    let nonEmpty = 0;
    let numCount = 0;
    for (const r of rows) {
      const v = (r[ci] || '').trim();
      if (!v) continue;
      nonEmpty++;
      if (parseNumericCell(v) !== null) numCount++;
    }
    return nonEmpty > 0 && numCount / nonEmpty >= 0.7;
  });

  const labelColIdx = Math.max(
    0,
    numericFlags.findIndex((isNum) => !isNum)
  );

  for (let ci = 0; ci < colCount; ci++) {
    const name = headers[ci] || `Column ${ci + 1}`;
    const isNum = numericFlags[ci];
    const uniqueSet = new Set<string>();
    let missingCount = 0;

    if (isNum) {
      const values: number[] = [];
      const rowRefs: { rowIndex: number; rowLabel: string; value: number }[] = [];
      for (let ri = 0; ri < rowCount; ri++) {
        const raw = (rows[ri]?.[ci] || '').trim();
        if (!raw) {
          missingCount++;
          continue;
        }
        uniqueSet.add(raw);
        const parsed = parseNumericCell(raw);
        if (parsed !== null) {
          values.push(parsed);
          const lbl = (rows[ri]?.[labelColIdx] || `Row ${ri + 1}`).trim() || `Row ${ri + 1}`;
          rowRefs.push({ rowIndex: ri + 1, rowLabel: lbl, value: parsed });
        }
      }
      totalMissing += missingCount;
      const sorted = [...values].sort((a, b) => a - b);
      const count = values.length;
      const sum = values.reduce((acc, v) => acc + v, 0);
      const mean = count > 0 ? sum / count : 0;
      const median = quantile(sorted, 0.5);
      const min = sorted[0] ?? 0;
      const max = sorted[sorted.length - 1] ?? 0;
      const variance =
        count > 1
          ? values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (count - 1)
          : 0;
      const stdDev = Math.sqrt(variance);

      // IQR outlier detection
      const q1 = quantile(sorted, 0.25);
      const q3 = quantile(sorted, 0.75);
      const iqr = q3 - q1;
      const lowFence = q1 - 1.5 * iqr;
      const highFence = q3 + 1.5 * iqr;
      const outliers =
        iqr > 0
          ? rowRefs
              .filter((item) => item.value < lowFence || item.value > highFence)
              .slice(0, 12)
              .map((item) => ({
                ...item,
                bound: (item.value < lowFence ? 'low' : 'high') as 'low' | 'high',
              }))
          : [];
      totalOutliers += outliers.length;

      columns.push({
        name,
        index: ci,
        kind: 'numeric',
        missingCount,
        uniqueCount: uniqueSet.size,
        count,
        sum,
        mean,
        median,
        min,
        max,
        stdDev,
        outliers,
      });
    } else {
      const freq = new Map<string, number>();
      let count = 0;
      for (const r of rows) {
        const raw = (r?.[ci] || '').trim();
        if (!raw) {
          missingCount++;
          continue;
        }
        count++;
        uniqueSet.add(raw);
        freq.set(raw, (freq.get(raw) || 0) + 1);
      }
      totalMissing += missingCount;
      const topValues = Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([label, c]) => ({ label, count: c }));

      columns.push({
        name,
        index: ci,
        kind: 'categorical',
        missingCount,
        uniqueCount: uniqueSet.size,
        count,
        topValues,
      });
    }
  }

  // Build default interactive chart payload from best numeric columns or top categories
  const numericCols = columns.filter((c) => c.kind === 'numeric');
  const insights: string[] = [];
  const anomalies: { rowLabel: string; column: string; value: number; reason: string }[] = [];

  for (const nc of numericCols) {
    insights.push(
      `${nc.name}: sum ${fmtNum(nc.sum)}, avg ${fmtNum(nc.mean)}, range ${fmtNum(nc.min)}–${fmtNum(nc.max)}`
    );
    for (const o of nc.outliers || []) {
      anomalies.push({
        rowLabel: o.rowLabel,
        column: nc.name,
        value: o.value,
        reason: o.bound === 'high' ? 'Unusually high (above IQR fence)' : 'Unusually low (below IQR fence)',
      });
    }
  }
  if (totalMissing > 0) {
    insights.push(`${totalMissing} missing cell${totalMissing === 1 ? '' : 's'} detected across the sheet.`);
  }

  let chartPayload: MaiChartPayload;
  if (numericCols.length > 0) {
    // Group or cap labels at 14 points so SVG charts stay crisp on mobile & desktop
    const maxBars = 14;
    const primaryLabelIdx = labelColIdx !== numericCols[0].index ? labelColIdx : -1;
    const primarySeriesCols = numericCols.slice(0, 2);

    const agg = new Map<string, number[]>();
    const order: string[] = [];
    for (let ri = 0; ri < Math.min(rowCount, 500); ri++) {
      const lbl =
        primaryLabelIdx >= 0
          ? (rows[ri]?.[primaryLabelIdx] || `Row ${ri + 1}`).trim() || `Row ${ri + 1}`
          : `#${ri + 1}`;
      if (!agg.has(lbl)) {
        agg.set(lbl, primarySeriesCols.map(() => 0));
        order.push(lbl);
      }
      const bucket = agg.get(lbl)!;
      primarySeriesCols.forEach((sc, si) => {
        const val = parseNumericCell(rows[ri]?.[sc.index] || '');
        if (val !== null) bucket[si] += val;
      });
    }

    const labels = order.slice(0, maxBars);
    const series = primarySeriesCols.map((sc, si) => ({
      name: sc.name,
      values: labels.map((l) => Number((agg.get(l)?.[si] || 0).toFixed(2))),
    }));

    const looksLikeTime = labels.some((l) =>
      /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|q[1-4]|20\d{2}|day\s*\d+|week\s*\d+|mwezi|wiki)/i.test(
        l
      )
    );

    chartPayload = {
      title: `${fileName} — ${primarySeriesCols.map((c) => c.name).join(' vs ')}`,
      type: looksLikeTime ? 'line' : 'bar',
      xLabel: primaryLabelIdx >= 0 ? headers[primaryLabelIdx] : 'Row',
      yLabel: primarySeriesCols[0].name,
      labels,
      series,
      insights: insights.slice(0, 5),
      summaryStats: [
        { label: 'Rows', value: rowCount.toLocaleString() },
        { label: 'Columns', value: String(colCount) },
        { label: 'Missing', value: String(totalMissing) },
        { label: 'Outliers', value: String(totalOutliers) },
      ],
      anomalies: anomalies.slice(0, 8),
      table: {
        headers: headers.slice(0, 8),
        rows: rows.slice(0, 40).map((r) => r.slice(0, 8)),
      },
    };
  } else {
    const cat = columns[0];
    const tops = cat?.topValues || [];
    chartPayload = {
      title: `${fileName} — Distribution of ${cat?.name || 'Values'}`,
      type: tops.length > 0 && tops.length <= 6 ? 'donut' : 'bar',
      xLabel: cat?.name || 'Category',
      yLabel: 'Count',
      labels: tops.map((t) => t.label),
      series: [{ name: 'Count', values: tops.map((t) => t.count) }],
      insights: insights.length > 0 ? insights : [`${rowCount} records across ${colCount} text columns.`],
      summaryStats: [
        { label: 'Rows', value: rowCount.toLocaleString() },
        { label: 'Columns', value: String(colCount) },
        { label: 'Unique', value: String(cat?.uniqueCount || 0) },
        { label: 'Missing', value: String(totalMissing) },
      ],
      table: {
        headers: headers.slice(0, 8),
        rows: rows.slice(0, 40).map((r) => r.slice(0, 8)),
      },
    };
  }

  // Compact verified summary for the AI model prompt
  const summaryLines = [
    `[VERIFIED DATASET PROFILE for ${fileName}]`,
    `Rows: ${rowCount} | Columns: ${colCount} | Missing cells: ${totalMissing} | Statistical outliers (IQR): ${totalOutliers}`,
    ...columns.slice(0, 16).map((c) => {
      if (c.kind === 'numeric') {
        return `- ${c.name} (numeric): n=${c.count}, sum=${fmtNum(c.sum)}, mean=${fmtNum(c.mean)}, median=${fmtNum(c.median)}, min=${fmtNum(c.min)}, max=${fmtNum(c.max)}, std=${fmtNum(c.stdDev)}, missing=${c.missingCount}, outliers=${c.outliers?.length || 0}`;
      }
      const top = (c.topValues || []).slice(0, 4).map((t) => `${t.label}(${t.count})`).join(', ');
      return `- ${c.name} (text): n=${c.count}, unique=${c.uniqueCount}, missing=${c.missingCount}, top=[${top}]`;
    }),
  ];
  if (anomalies.length > 0) {
    summaryLines.push(
      `Notable anomalies: ${anomalies
        .slice(0, 6)
        .map((a) => `${a.column}@${a.rowLabel}=${fmtNum(a.value)}`)
        .join('; ')}`
    );
  }

  return {
    fileName,
    rowCount,
    columnCount: colCount,
    columns,
    totalMissing,
    totalOutliers,
    promptSummary: summaryLines.join('\n'),
    chartPayload,
  };
}

export function buildChartFenceMarkdown(payload: MaiChartPayload): string {
  return `\`\`\`mai-chart\n${JSON.stringify(payload)}\n\`\`\``;
}
