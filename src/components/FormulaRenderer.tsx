import React, { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import 'katex/contrib/mhchem';

export interface MathFormulaProps {
  expr: string;
  displayMode?: boolean;
  darkMode?: boolean;
  compact?: boolean;
}

function replaceBalancedCommand(
  input: string,
  command: string,
  transformInner: (inner: string) => string
): string {
  let out = '';
  let i = 0;
  while (i < input.length) {
    const idx = input.indexOf(command, i);
    if (idx === -1) {
      out += input.slice(i);
      break;
    }
    out += input.slice(i, idx + command.length);
    let cursor = idx + command.length;
    let depth = 1;
    while (cursor < input.length && depth > 0) {
      if (input[cursor] === '\\') {
        cursor += 2;
        continue;
      }
      if (input[cursor] === '{') depth += 1;
      else if (input[cursor] === '}') depth -= 1;
      cursor += 1;
    }
    if (depth === 0) {
      const inner = input.slice(idx + command.length, cursor - 1);
      out += `${transformInner(inner)}}`;
      i = cursor;
    } else {
      out += input.slice(idx + command.length);
      break;
    }
  }
  return out;
}

function normalizeChemInner(inner: string): string {
  return inner
    .replace(/\u2212/g, '-')
    .replace(/[→⟶⟹]/g, '->')
    .replace(/[⇌⇄]/g, '<=>')
    .replace(/↔/g, '<->')
    .replace(/↑/g, '^')
    .replace(/↓/g, 'v');
}

export function normalizeMathForKatex(rawExpr: string): string {
  let expr = rawExpr.trim();
  if (!expr) return '';

  // Normalize standalone LaTeX display environments that KaTeX wraps differently
  expr = expr
    .replace(/\\begin\{equation\*?\}/g, '')
    .replace(/\\end\{equation\*?\}/g, '')
    .replace(/\\begin\{align\*?\}/g, '\\begin{aligned}')
    .replace(/\\end\{align\*?\}/g, '\\end{aligned}')
    .replace(/\\begin\{gather\*?\}/g, '\\begin{gathered}')
    .replace(/\\end\{gather\*?\}/g, '\\end{gathered}')
    .replace(/\\label\{[^}]*\}/g, '')
    .replace(/\\(?:nonumber|notag)\b/g, '')
    .trim();

  // Normalize Unicode minus globally
  expr = expr.replace(/\u2212/g, '-');

  // Fix arrows inside \ce{...} and \pu{...}
  expr = replaceBalancedCommand(expr, '\\ce{', normalizeChemInner);
  expr = replaceBalancedCommand(expr, '\\pu{', normalizeChemInner);

  // Convert loose Unicode square-root patterns e.g. √(a+b) or √x when not inside \ce
  expr = expr
    .replace(/√\s*\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/√\s*([A-Za-z0-9]+)/g, '\\sqrt{$1}');

  // Normalize common Unicode math symbols outside LaTeX command names
  expr = expr
    .replace(/⇌/g, '\\rightleftharpoons ')
    .replace(/[→⟶]/g, '\\rightarrow ')
    .replace(/⇒/g, '\\Rightarrow ')
    .replace(/⇔/g, '\\Leftrightarrow ')
    .replace(/×/g, '\\times ')
    .replace(/÷/g, '\\div ')
    .replace(/±/g, '\\pm ')
    .replace(/≤/g, '\\le ')
    .replace(/≥/g, '\\ge ')
    .replace(/≠/g, '\\ne ')
    .replace(/≈/g, '\\approx ')
    .replace(/∞/g, '\\infty ')
    .replace(/∝/g, '\\propto ');

  return expr.trim();
}

export const MathFormula: React.FC<MathFormulaProps> = ({
  expr,
  displayMode = false,
  darkMode = false,
  compact = false,
}) => {
  const html = useMemo(() => {
    const normalized = normalizeMathForKatex(expr);
    if (!normalized) return '';
    try {
      return katex.renderToString(normalized, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
        errorColor: darkMode ? '#cbd5e1' : '#475569',
        output: 'htmlAndMathml',
      });
    } catch {
      return '';
    }
  }, [expr, displayMode, darkMode]);

  if (!html) {
    return (
      <code
        className={`rounded px-1.5 py-0.5 font-mono text-[0.88em] ${
          darkMode ? 'bg-white/10 text-slate-100' : 'bg-slate-100 text-slate-900'
        }`}
      >
        {expr}
      </code>
    );
  }

  if (displayMode) {
    return (
      <div
        className={`malosha-math-display w-full overflow-x-auto rounded-xl border ${
          compact ? 'my-1.5 px-2.5 py-1.5' : 'my-2.5 px-3.5 py-2.5'
        } ${
          darkMode
            ? 'border-white/15 bg-white/[0.06] text-slate-100'
            : 'border-slate-200/90 bg-slate-50/90 text-slate-900'
        }`}
      >
        <div
          className="katex-scroll-inner mx-auto w-max min-w-full text-center"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    );
  }

  return (
    <span
      className={`malosha-math-inline inline-block max-w-full align-middle ${
        darkMode ? 'text-slate-100' : 'text-slate-900'
      }`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

export type DisplaySplitPart =
  | { kind: 'text'; value: string }
  | { kind: 'math'; expr: string };

const DISPLAY_BLOCK_ENVS = new Set([
  'equation',
  'equation*',
  'align',
  'align*',
  'aligned',
  'gather',
  'gather*',
  'gathered',
  'cases',
  'pmatrix',
  'bmatrix',
  'vmatrix',
  'matrix',
]);

function hasExplicitLatexSyntax(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 220) return false;
  if (/^#{1,6}\s|^[-*•]\s|^\d+[.)]\s|^>|\|/.test(trimmed)) return false;
  if (
    /\\(?:frac|sqrt|Delta|delta|theta|Theta|sin|cos|tan|cot|sec|csc|log|ln|pi|alpha|beta|gamma|epsilon|lambda|mu|rho|sigma|tau|phi|omega|Omega|Sigma|int|sum|prod|lim|infty|cdot|times|div|pm|le|ge|ne|approx|rightarrow|rightleftharpoons|ce|pu)\b/.test(
      trimmed
    )
  ) {
    return true;
  }
  // Standalone equation line with subscript/superscript notation like "n_1 = n_2" or "P = I^2R"
  if (
    trimmed.includes('=') &&
    trimmed.length <= 120 &&
    /[A-Za-z0-9)](?:\^|_)(?:\{[^}]+\}|[A-Za-z0-9]+)/.test(trimmed) &&
    !/[.!?]\s+[A-Z]/.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function preprocessMathText(rawInput: string): string {
  const lines = rawInput.split(/\r?\n/);
  let insideFenceBlock = false;
  const out: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i];
    const trimmed = line.trim();

    if (trimmed === '$$' || trimmed === '\\[' || trimmed === '\\]') {
      insideFenceBlock = !insideFenceBlock;
      out.push(line);
      continue;
    }

    if (insideFenceBlock) {
      out.push(line);
      continue;
    }

    // Repair single-line mismatched "$$expr$" or "$expr$$"
    if (/^\$\$(?!\$)[^$\n]+\$$/.test(trimmed)) {
      line = `${trimmed}$`;
    } else if (/^\$(?!\$)[^$\n]+\$\$$/.test(trimmed)) {
      line = `$${trimmed}`;
    } else {
      const strippedLead = trimmed.startsWith('$$') ? trimmed.slice(2) : trimmed;
      const strippedBoth = strippedLead.endsWith('$$')
        ? strippedLead.slice(0, -2)
        : strippedLead;
      const hadOrphanDoubleDollar =
        (trimmed.startsWith('$$') && !trimmed.slice(2).includes('$$')) ||
        (trimmed.endsWith('$$') && !trimmed.slice(0, -2).includes('$$'));

      if (hadOrphanDoubleDollar) {
        if (/^(?:#{1,6}\s|[-*•]\s|\d+[.)]\s)/.test(strippedBoth.trim())) {
          // Never let an orphan $$ near a heading/bullet swallow the next formula!
          line = strippedBoth.trim();
        } else if (
          strippedBoth.trim() &&
          (hasExplicitLatexSyntax(strippedBoth) ||
            /[=<>+\-*/^_]/.test(strippedBoth))
        ) {
          line = `$$${strippedBoth.trim()}$$`;
        } else {
          line = strippedBoth;
        }
      } else if (
        !trimmed.includes('$') &&
        !trimmed.includes('\\(') &&
        !trimmed.includes('\\[') &&
        hasExplicitLatexSyntax(trimmed)
      ) {
        line = `$$${trimmed}$$`;
      }
    }

    out.push(line);
  }

  return out.join('\n');
}

function isCorruptedDisplayCandidate(inner: string): boolean {
  if (!inner.trim()) return true;
  // A real display math block never contains blank-line breaks or Markdown headings/lists
  if (/\n\s*\n/.test(inner)) return true;
  if (/(?:^|\n)\s*#{1,6}\s/.test(inner)) return true;
  if (/(?:^|\n)\s*[-*•]\s+[^\n]*\*\*|\*{2,}/.test(inner)) return true;
  if (/(?:^|\n)\s*\d+[.)]\s+[A-Za-z]{3,}/.test(inner)) return true;
  return false;
}

/**
 * Extracts multi-line and single-line display math blocks (`$$...$$`, `\[...\]`,
 * `\begin{equation}...\end{equation}`, etc.) BEFORE line-by-line Markdown splitting.
 * Ignores Markdown table rows containing `|` and never pairs an orphan `$$` across headings/bullets.
 */
export function extractDisplayMathBlocks(rawInput: string): DisplaySplitPart[] {
  const input = preprocessMathText(rawInput);
  const parts: DisplaySplitPart[] = [];
  const blockRegex =
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\begin\{(equation\*?|align\*?|aligned|gather\*?|gathered|cases|pmatrix|bmatrix|vmatrix|matrix)\}([\s\S]*?)\\end\{\3\}/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(input)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const innerCandidate = match[1] ?? match[2] ?? match[0];

    // Guard against inverted `$$` pairing across Markdown headings, bullets, or blank lines
    if (isCorruptedDisplayCandidate(innerCandidate)) {
      blockRegex.lastIndex = start + 2;
      continue;
    }

    // Check line context around the match to avoid tearing apart Markdown table cells
    const lineStart = input.lastIndexOf('\n', start - 1) + 1;
    const nextNewline = input.indexOf('\n', end);
    const lineEnd = nextNewline === -1 ? input.length : nextNewline;
    const beforeOnLine = input.slice(lineStart, start);
    const afterOnLine = input.slice(end, lineEnd);

    const isInsideSingleLine = !match[0].includes('\n');
    const looksLikeTableRow =
      isInsideSingleLine &&
      (beforeOnLine.trimStart().startsWith('|') ||
        (beforeOnLine.includes('|') && afterOnLine.includes('|')));

    if (looksLikeTableRow) {
      continue;
    }

    // If `$$...$$` is inline mid-sentence alongside plain text on the same line,
    // leave it to inline parser unless it sits on its own line (or nearly alone).
    const isStandaloneOnLine = !beforeOnLine.trim() && !afterOnLine.trim();
    if (isInsideSingleLine && !isStandaloneOnLine && match[1] !== undefined) {
      continue;
    }

    if (start > lastIndex) {
      parts.push({ kind: 'text', value: input.slice(lastIndex, start) });
    }

    let expr = '';
    if (match[1] !== undefined) {
      expr = match[1].trim();
    } else if (match[2] !== undefined) {
      expr = match[2].trim();
    } else if (match[3] && DISPLAY_BLOCK_ENVS.has(match[3])) {
      expr = match[0].trim();
    }

    if (expr) {
      parts.push({ kind: 'math', expr });
    } else {
      parts.push({ kind: 'text', value: match[0] });
    }

    lastIndex = end;
  }

  if (lastIndex < input.length) {
    parts.push({ kind: 'text', value: input.slice(lastIndex) });
  }

  return parts;
}

export interface RichInlineSegment {
  type: 'text' | 'bold' | 'italic' | 'code' | 'link' | 'math';
  value: string;
  href?: string;
}

function looksLikeCurrencyOnly(inner: string): boolean {
  const trimmed = inner.trim();
  if (!trimmed) return true;
  // Never treat genuine LaTeX / math expressions as currency
  if (/[\\^_{}=<>*/+\u2212]|\\ce\b/.test(trimmed)) {
    return false;
  }
  // Common currency patterns like "$10-", "$10 to 20", "$50 au $100", "$1,200"
  if (/^\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d*|\s+(?:to|au|or|and|na|usd|tzs|tsh|kes|ugx|per|kwa)\b.*)$/i.test(trimmed)) {
    return true;
  }
  if (/^\d[\d,.\s]*$/.test(trimmed) && /\s/.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Extracts balanced `\ce{...}` or `\pu{...}` spans that were emitted bare outside `$...$`.
 */
function readBalancedChemEnd(input: string, openBraceIdx: number): number {
  let cursor = openBraceIdx + 1;
  let depth = 1;
  while (cursor < input.length && depth > 0) {
    if (input[cursor] === '\\') {
      cursor += 2;
      continue;
    }
    if (input[cursor] === '{') depth += 1;
    else if (input[cursor] === '}') depth -= 1;
    cursor += 1;
  }
  return depth === 0 ? cursor : -1;
}

export function parseInlineSegmentsWithMath(input: string): RichInlineSegment[] {
  const segments: RichInlineSegment[] = [];
  // Note: math delimiters matched BEFORE italic/bold so `*` inside math never turns into italics;
  // triple-asterisk `***...***` handled before `**...**` and `*...*`.
  const tokenPattern =
    /(`[^`\n]+`|\$\$[^\n]+?\$\$|\\\[[^\n]+?\\\]|\\\([^\n]+?\\\)|(?<!\\)\$(?!\s)((?:\\.|[^$\n])+?)(?<!\s)\$|\\(?:ce|pu)\{|\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(input)) !== null) {
    const start = match.index;
    const token = match[0];

    if (token === '\\ce{' || token === '\\pu{') {
      const endIdx = readBalancedChemEnd(input, start + 3);
      if (endIdx !== -1) {
        if (start > lastIndex) {
          segments.push({ type: 'text', value: input.slice(lastIndex, start) });
        }
        segments.push({ type: 'math', value: input.slice(start, endIdx) });
        tokenPattern.lastIndex = endIdx;
        lastIndex = endIdx;
        continue;
      }
    }

    if (start > lastIndex) {
      segments.push({ type: 'text', value: input.slice(lastIndex, start) });
    }

    if (token.startsWith('`') && token.endsWith('`')) {
      segments.push({ type: 'code', value: token.slice(1, -1) });
    } else if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({ type: 'math', value: token.slice(2, -2) });
    } else if (
      (token.startsWith('\\[') && token.endsWith('\\]')) ||
      (token.startsWith('\\(') && token.endsWith('\\)'))
    ) {
      segments.push({ type: 'math', value: token.slice(2, -2) });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      const inner = token.slice(1, -1);
      if (looksLikeCurrencyOnly(inner)) {
        segments.push({ type: 'text', value: token });
      } else {
        segments.push({ type: 'math', value: inner });
      }
    } else if (token.startsWith('***') && token.endsWith('***')) {
      segments.push({ type: 'bold', value: token.slice(3, -3) });
    } else if (token.startsWith('**') && token.endsWith('**')) {
      segments.push({ type: 'bold', value: token.slice(2, -2) });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      segments.push({ type: 'italic', value: token.slice(1, -1) });
    } else if (match[3] && match[4]) {
      segments.push({ type: 'link', value: match[3], href: match[4] });
    } else {
      segments.push({ type: 'text', value: token });
    }

    lastIndex = start + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', value: input.slice(lastIndex) });
  }

  return segments;
}

const KNOWN_CHEM_FORMULAS =
  /\b(?:H2O2?|CO2|CO3\^2-|SO4\^2-|NO3\^-|NH4\^?\+|PO4\^3-|OH\^-|H3O\^?\+|Ca\^2\+|Mg\^2\+|Fe\^2\+|Fe\^3\+|Cu\^2\+|Zn\^2\+|Al\^3\+|Na\^?\+|Cl\^-|H2SO4|HNO3|H3PO4|HClO4|CH3COOH|C2H5OH|C6H12O6|CaCO3|Ca\(OH\)2|Mg\(OH\)2|Al\(OH\)3|Na2CO3|NaHCO3|K2Cr2O7|KMnO4|Fe2O3|Fe3O4|Al2O3|MgCl2|CaCl2|BaSO4|CuSO4|ZnSO4|FeSO4|AgNO3|NH3|CH4|C2H4|C2H2|C3H8|NO2|SO2|SO3|P2O5|N2O|H2S|FADH2|NADH2|O2|N2|H2|Cl2|Br2|I2|F2)\b/g;

function renderFormulaTokenText(formula: string, keyPrefix: string): React.ReactNode {
  // Handle charge superscripts like ^2-, ^3+, ^+, ^-
  const [basePart, chargePart] = formula.split('^');
  const parts: React.ReactNode[] = [];
  const subRegex = /([A-Za-z)])(\d+)/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = subRegex.exec(basePart)) !== null) {
    if (m.index > lastIdx) {
      parts.push(basePart.slice(lastIdx, m.index));
    }
    parts.push(m[1]);
    parts.push(
      <sub key={`${keyPrefix}-sub-${m.index}`} className="text-[0.74em] leading-none">
        {m[2]}
      </sub>
    );
    lastIdx = m.index + m[0].length;
  }

  if (lastIdx < basePart.length) {
    parts.push(basePart.slice(lastIdx));
  }

  if (chargePart) {
    parts.push(
      <sup key={`${keyPrefix}-chg`} className="text-[0.74em] leading-none">
        {chargePart}
      </sup>
    );
  }

  return <span key={keyPrefix}>{parts}</span>;
}

/**
 * Gently formats unwrapped common chemical formulas (H2O, CO2, H2SO4, C6H12O6)
 * and scientific unit exponents (m/s^2, cm^3, 10^-5) when an AI omits `$...$`.
 */
export const SciencePlainText: React.FC<{ text: string; darkMode?: boolean }> = ({
  text,
  darkMode = false,
}) => {
  const nodes = useMemo(() => {
    const trimmed = text.trim();

    // Detect unwrapped full chemical reaction line (e.g. "2H2(g) + O2(g) -> 2H2O(l)")
    if (
      /(?:\s(?:->|<=>|<->|→|⇌)\s)/.test(trimmed) &&
      /[A-Z][a-z]?\d*\(?[slgaq]{0,2}\)?/.test(trimmed) &&
      trimmed.length <= 160 &&
      !/^(?:https?:|www\.)/i.test(trimmed)
    ) {
      const hasChemSignal =
        KNOWN_CHEM_FORMULAS.test(trimmed) ||
        /\b\d*[A-Z][a-z]?\d*(?:\([A-Za-z0-9]+\)\d*)?\((?:s|l|g|aq)\)/.test(trimmed) ||
        /\s\+\s/.test(trimmed);
      KNOWN_CHEM_FORMULAS.lastIndex = 0;
      if (hasChemSignal) {
        return [
          <MathFormula
            key="auto-ce"
            expr={`\\ce{${normalizeChemInner(trimmed)}}`}
            displayMode={false}
            darkMode={darkMode}
          />,
        ];
      }
    }

    const out: React.ReactNode[] = [];
    const combinedPattern = new RegExp(
      `(${KNOWN_CHEM_FORMULAS.source}|\\b(?:[A-Za-z]{1,4}(?:\\/[A-Za-z]+)?|10)\\^(?:\\{[-+]?\\d+\\}|[-+]?\\d+))`,
      'g'
    );

    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = combinedPattern.exec(text)) !== null) {
      if (m.index > last) {
        out.push(text.slice(last, m.index));
      }
      const token = m[0];
      const powerMatch = token.match(/^([A-Za-z0-9/]+)\^\{?([-+]?\d+)\}?$/);
      if (powerMatch && !KNOWN_CHEM_FORMULAS.test(token)) {
        out.push(
          <span key={`pow-${m.index}`}>
            {powerMatch[1]}
            <sup className="text-[0.74em] leading-none">{powerMatch[2]}</sup>
          </span>
        );
      } else {
        out.push(renderFormulaTokenText(token, `chem-${m.index}`));
      }
      KNOWN_CHEM_FORMULAS.lastIndex = 0;
      last = m.index + token.length;
    }

    if (last < text.length) {
      out.push(text.slice(last));
    }

    return out.length > 0 ? out : [text];
  }, [text, darkMode]);

  return <>{nodes}</>;
};

export const RichInlineWithMath: React.FC<{
  text: string;
  darkMode?: boolean;
  compactLinkPills?: boolean;
}> = ({ text, darkMode = false, compactLinkPills = false }) => {
  const segments = useMemo(() => parseInlineSegmentsWithMath(text), [text]);
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.type === 'math') {
          return <MathFormula key={idx} expr={seg.value} displayMode={false} darkMode={darkMode} />;
        }
        if (seg.type === 'code') {
          return (
            <code
              key={idx}
              className={`rounded px-1.5 py-0.5 font-mono text-[0.86em] ${
                darkMode ? 'bg-white/15 text-emerald-200' : 'bg-slate-100 text-[#0E2640]'
              }`}
            >
              {seg.value}
            </code>
          );
        }
        if (seg.type === 'bold') {
          const hasInnerRich = /[$\\^]|\b(?:H2O|CO2|O2|H2SO4|C6H12O6)\b/.test(seg.value);
          return (
            <strong
              key={idx}
              className={`font-semibold ${darkMode ? 'text-white' : 'text-[#111B21]'}`}
            >
              {hasInnerRich ? (
                <RichInlineWithMath
                  text={seg.value}
                  darkMode={darkMode}
                  compactLinkPills={compactLinkPills}
                />
              ) : (
                seg.value
              )}
            </strong>
          );
        }
        if (seg.type === 'italic') {
          const hasInnerRich = /[$\\^]|\b(?:H2O|CO2|O2|H2SO4|C6H12O6)\b/.test(seg.value);
          return (
            <em key={idx} className="italic">
              {hasInnerRich ? (
                <RichInlineWithMath
                  text={seg.value}
                  darkMode={darkMode}
                  compactLinkPills={compactLinkPills}
                />
              ) : (
                seg.value
              )}
            </em>
          );
        }
        if (seg.type === 'link' && seg.href) {
          if (compactLinkPills) {
            return (
              <a
                key={idx}
                href={seg.href}
                target="_blank"
                rel="noopener noreferrer"
                title={seg.value || seg.href}
                aria-label={seg.value || seg.href}
                className={`ml-1 inline-flex h-[19px] w-[19px] translate-y-[3px] items-center justify-center rounded-full transition-colors ${
                  darkMode
                    ? 'bg-white/15 text-slate-200 hover:bg-white/25'
                    : 'bg-[#F0F2F5] text-[#54656F] hover:bg-slate-200'
                }`}
              >
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  className="h-3 w-3"
                  aria-hidden="true"
                >
                  <path
                    d="M6.75 9.25a2.5 2.5 0 0 0 3.536 0l2-2a2.5 2.5 0 0 0-3.536-3.536l-.875.875M9.25 6.75a2.5 2.5 0 0 0-3.536 0l-2 2a2.5 2.5 0 0 0 3.536 3.536l.875-.875"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              </a>
            );
          }
          return (
            <a
              key={idx}
              href={seg.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`font-medium underline underline-offset-2 ${
                darkMode
                  ? 'text-emerald-300 decoration-emerald-300/50 hover:decoration-emerald-300'
                  : 'text-[#008069] decoration-[#008069]/40 hover:decoration-[#008069]'
              }`}
            >
              {seg.value}
            </a>
          );
        }
        return <SciencePlainText key={idx} text={seg.value} darkMode={darkMode} />;
      })}
    </>
  );
};

function isTableDivider(line: string): boolean {
  const cleaned = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  if (!cleaned.includes('-')) return false;
  return cleaned
    .split('|')
    .every((cell) => /^:?-{2,}:?$/.test(cell.trim()));
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

/**
 * Compact Markdown + LaTeX Math/Chemistry renderer for inline M-Ai helpers
 * (Mchat, Slide/Courses, and Diary drawers).
 */
export const CompactScienceMarkdown: React.FC<{
  content: string;
  darkMode?: boolean;
}> = ({ content, darkMode = false }) => {
  const parts = useMemo(() => extractDisplayMathBlocks(content), [content]);

  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      {parts.map((part, pIdx) => {
        if (part.kind === 'math') {
          return (
            <MathFormula
              key={`math-${pIdx}`}
              expr={part.expr}
              displayMode
              darkMode={darkMode}
              compact
            />
          );
        }

        const lines = part.value.split(/\r?\n/);
        const nodes: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const line = lines[i].trim();
          const next = lines[i + 1]?.trim() || '';

          if (!line) {
            i += 1;
            continue;
          }

          if (line.includes('|') && isTableDivider(next)) {
            const headers = splitTableCells(line);
            const rows: string[][] = [];
            let j = i + 2;
            while (j < lines.length) {
              const rLine = lines[j]?.trim() || '';
              if (!rLine || !rLine.includes('|')) break;
              const cells = splitTableCells(rLine);
              while (cells.length < headers.length) cells.push('');
              rows.push(cells.slice(0, headers.length));
              j += 1;
            }
            nodes.push(
              <div
                key={`tbl-${pIdx}-${i}`}
                className="my-1.5 overflow-x-auto rounded-lg border border-slate-200 bg-white"
              >
                <table className="min-w-full border-collapse text-left text-[11.5px]">
                  <thead>
                    <tr className="bg-[#0E2640] text-white">
                      {headers.map((h, hIdx) => (
                        <th key={hIdx} className="px-2 py-1 font-semibold whitespace-nowrap">
                          <RichInlineWithMath text={h} darkMode />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, rIdx) => (
                      <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="border-t border-slate-200/80 px-2 py-1 text-slate-800"
                          >
                            <RichInlineWithMath text={cell} darkMode={false} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
            i = j;
            continue;
          }

          const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
          if (headingMatch) {
            nodes.push(
              <p
                key={`h-${pIdx}-${i}`}
                className={`pt-1 font-bold ${
                  darkMode ? 'text-white' : 'text-[#0E2640]'
                }`}
              >
                <RichInlineWithMath text={headingMatch[2]} darkMode={darkMode} />
              </p>
            );
            i += 1;
            continue;
          }

          nodes.push(
            <p key={`p-${pIdx}-${i}`}>
              <RichInlineWithMath text={line} darkMode={darkMode} />
            </p>
          );
          i += 1;
        }

        return <React.Fragment key={`txt-${pIdx}`}>{nodes}</React.Fragment>;
      })}
    </div>
  );
};
