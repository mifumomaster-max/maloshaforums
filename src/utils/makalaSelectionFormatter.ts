export type MakalaFormatAction =
  | 'h2'
  | 'h3'
  | 'quote'
  | 'bullets'
  | 'numbered'
  | 'align_left'
  | 'align_center'
  | 'align_right'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'upper'
  | 'lower'
  | 'title'
  | 'code'
  | 'divider'
  | { type: 'color'; hex: string }
  | { type: 'bg'; hex: string };

export const MAKALA_TEXT_COLORS = [
  { hex: '#B80000', labelSw: 'Nyekundu (BBC)', labelEn: 'Crimson' },
  { hex: '#0E2640', labelSw: 'Bluu Kuu', labelEn: 'Navy' },
  { hex: '#0F766E', labelSw: 'Kijani Kina', labelEn: 'Teal' },
  { hex: '#B45309', labelSw: 'Kahawia/Dhahabu', labelEn: 'Amber' },
  { hex: '#6D28D9', labelSw: 'Zambarau', labelEn: 'Violet' },
  { hex: '#1E293B', labelSw: 'Nyeusi', labelEn: 'Slate' },
];

export const MAKALA_HIGHLIGHT_COLORS = [
  { hex: '#FEF08A', labelSw: 'Njano Angavu', labelEn: 'Yellow' },
  { hex: '#BBF7D0', labelSw: 'Kijani Laini', labelEn: 'Mint' },
  { hex: '#FECACA', labelSw: 'Waridi/Nyekundu', labelEn: 'Rose' },
  { hex: '#BFDBFE', labelSw: 'Bluu Laini', labelEn: 'Sky' },
  { hex: '#E9D5FF', labelSw: 'Zambarau Laini', labelEn: 'Lavender' },
];

export interface TextareaScrollSnapshot {
  textareaScrollTop: number;
  windowScrollY: number;
  scrollParent: HTMLElement | null;
  parentScrollTop: number;
}

function findNearestScrollParent(el: HTMLElement | null): HTMLElement | null {
  let curr = el?.parentElement || null;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    const style = window.getComputedStyle(curr);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && curr.scrollHeight > curr.clientHeight) {
      return curr;
    }
    curr = curr.parentElement;
  }
  return null;
}

export function captureTextareaScrollSnapshot(el: HTMLTextAreaElement | null): TextareaScrollSnapshot {
  const scrollParent = typeof window !== 'undefined' ? findNearestScrollParent(el) : null;
  return {
    textareaScrollTop: el ? el.scrollTop : 0,
    windowScrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    scrollParent,
    parentScrollTop: scrollParent ? scrollParent.scrollTop : 0,
  };
}

export function restoreTextareaSelectionAndScroll(
  el: HTMLTextAreaElement | null,
  selStart: number,
  selEnd: number,
  snapshot: TextareaScrollSnapshot
): void {
  const applyRestore = () => {
    if (el) {
      try {
        el.focus({ preventScroll: true });
      } catch {
        el.focus();
      }
      try {
        el.setSelectionRange(selStart, selEnd);
      } catch {
        // Ignore invalid range
      }
      el.scrollTop = snapshot.textareaScrollTop;
    }
    if (snapshot.scrollParent) {
      snapshot.scrollParent.scrollTop = snapshot.parentScrollTop;
    }
    if (typeof window !== 'undefined') {
      window.scrollTo(0, snapshot.windowScrollY);
    }
  };

  window.requestAnimationFrame(() => {
    applyRestore();
    window.requestAnimationFrame(() => {
      applyRestore();
    });
  });
}

function toTitleCase(input: string): string {
  return input.replace(/\S+/g, (word) => {
    const first = word.charAt(0).toUpperCase();
    const rest = word.slice(1).toLowerCase();
    return first + rest;
  });
}

function wrapLinesWithTag(selected: string, openTag: string, closeTag: string): string {
  if (!selected.includes('\n')) {
    if (selected.startsWith(openTag) && selected.endsWith(closeTag)) {
      return selected.slice(openTag.length, selected.length - closeTag.length);
    }
    return `${openTag}${selected}${closeTag}`;
  }
  return selected
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      const lead = line.match(/^\s*/)?.[0] || '';
      const trail = line.match(/\s*$/)?.[0] || '';
      if (trimmed.startsWith(openTag) && trimmed.endsWith(closeTag)) {
        return `${lead}${trimmed.slice(openTag.length, trimmed.length - closeTag.length)}${trail}`;
      }
      return `${lead}${openTag}${trimmed}${closeTag}${trail}`;
    })
    .join('\n');
}

function inferQuickCodeFenceLang(sample: string): string {
  if (
    /^\s*(\$|>)?\s*(npm|npx|yarn|pnpm|bun|pip3?|git|docker|kubectl|curl|wget|sudo|cd|ls|mkdir|rm|cp|mv|cat|chmod|chown|ssh|firebase|gcloud|aws|apt|apt-get|brew|systemctl|python3?|node|tsx|export|echo)\b/im.test(
      sample
    )
  ) {
    return 'bash';
  }
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE|ALTER TABLE)\b/im.test(sample)) {
    return 'sql';
  }
  if (/\b(const|let|var|function|import|export|interface|type)\b/.test(sample) || /=>/.test(sample)) {
    return 'typescript';
  }
  if (/^\s*(def |class .*:|from .+ import |print\()/m.test(sample)) {
    return 'python';
  }
  return 'bash';
}

export function applyMakalaFormatAction(
  body: string,
  el: HTMLTextAreaElement | null,
  action: MakalaFormatAction,
  fallbackSample: string
): {
  nextBody: string;
  nextSelStart: number;
  nextSelEnd: number;
  snapshot: TextareaScrollSnapshot;
} {
  const snapshot = captureTextareaScrollSnapshot(el);
  let start = el?.selectionStart ?? body.length;
  let end = el?.selectionEnd ?? body.length;
  let hasSelection = end > start;

  const isBlockAction =
    action === 'h2' ||
    action === 'h3' ||
    action === 'quote' ||
    action === 'bullets' ||
    action === 'numbered' ||
    action === 'align_left' ||
    action === 'align_center' ||
    action === 'align_right';

  // If no text is selected on a block action and the cursor sits inside a non-empty line,
  // expand selection to that full line so mobile users can tap once to format any line cleanly.
  if (!hasSelection && isBlockAction && body.length > 0) {
    const lineStart = body.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const rawLineEnd = body.indexOf('\n', start);
    const lineEnd = rawLineEnd === -1 ? body.length : rawLineEnd;
    const currentLine = body.slice(lineStart, lineEnd);
    if (currentLine.trim().length > 0) {
      start = lineStart;
      end = lineEnd;
      hasSelection = true;
    }
  }

  const rawSelected = body.slice(start, end);
  const workingText = hasSelection ? rawSelected : fallbackSample;

  let transformed = workingText;
  let leadingNewline = '';
  let trailingNewline = '';

  const needsBlockPrefixNewline = (s: number) =>
    s > 0 && body[s - 1] !== '\n' ? '\n' : '';
  const needsBlockSuffixNewline = (e: number) =>
    e < body.length && body[e] !== '\n' ? '\n' : '';

  const wrapSingleOrMultilineTrimmed = (openTag: string, closeTag: string) => {
    if (!workingText.includes('\n')) {
      const lead = workingText.match(/^\s*/)?.[0] || '';
      const trail = workingText.match(/\s*$/)?.[0] || '';
      const core = workingText.trim();
      if (!core) return workingText;
      return `${lead}${wrapLinesWithTag(core, openTag, closeTag)}${trail}`;
    }
    return wrapLinesWithTag(workingText, openTag, closeTag);
  };

  const unwrapAlign = (line: string): { alignPrefix: string; alignSuffix: string; inner: string } => {
    const m = line.match(/^(\s*)\[align=(left|center|right)\]([\s\S]*?)\[\/align\](\s*)$/i);
    if (!m) return { alignPrefix: '', alignSuffix: '', inner: line };
    return {
      alignPrefix: `${m[1]}[align=${m[2].toLowerCase()}]`,
      alignSuffix: `[/align]${m[4]}`,
      inner: m[3],
    };
  };

  if (action === 'h2') {
    leadingNewline = needsBlockPrefixNewline(start);
    transformed = workingText
      .split('\n')
      .map((line) => {
        const { alignPrefix, alignSuffix, inner } = unwrapAlign(line);
        const clean = inner.replace(/^#{1,4}\s+/, '').trim();
        return clean ? `${alignPrefix}## ${clean}${alignSuffix}` : line;
      })
      .join('\n');
  } else if (action === 'h3') {
    leadingNewline = needsBlockPrefixNewline(start);
    transformed = workingText
      .split('\n')
      .map((line) => {
        const { alignPrefix, alignSuffix, inner } = unwrapAlign(line);
        const clean = inner.replace(/^#{1,4}\s+/, '').trim();
        return clean ? `${alignPrefix}### ${clean}${alignSuffix}` : line;
      })
      .join('\n');
  } else if (action === 'align_left' || action === 'align_center' || action === 'align_right') {
    leadingNewline = needsBlockPrefixNewline(start);
    const targetAlign =
      action === 'align_center' ? 'center' : action === 'align_right' ? 'right' : 'left';
    const lines = workingText.split('\n');
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    const allAlreadyTarget =
      targetAlign !== 'left' &&
      nonEmpty.length > 0 &&
      nonEmpty.every((l) =>
        new RegExp(`^\\[align=${targetAlign}\\][\\s\\S]*\\[\\/align\\]$`, 'i').test(l.trim())
      );
    transformed = lines
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        const lead = line.match(/^\s*/)?.[0] || '';
        const trail = line.match(/\s*$/)?.[0] || '';
        const stripped = trimmed
          .replace(/^\[align=(?:left|center|right)\]/i, '')
          .replace(/\[\/align\]$/i, '')
          .trim();
        if (targetAlign === 'left' || allAlreadyTarget) {
          return `${lead}${stripped}${trail}`;
        }
        return `${lead}[align=${targetAlign}]${stripped}[/align]${trail}`;
      })
      .join('\n');
  } else if (action === 'quote') {
    leadingNewline = needsBlockPrefixNewline(start);
    const lines = workingText.split('\n');
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    const allQuoted = nonEmpty.length > 0 && nonEmpty.every((l) => l.trim().startsWith('>'));
    transformed = lines
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (allQuoted) {
          return trimmed.replace(/^>\s*/, '');
        }
        return `> ${trimmed.replace(/^>\s*/, '')}`;
      })
      .join('\n');
  } else if (action === 'bullets') {
    leadingNewline = needsBlockPrefixNewline(start);
    const lines = workingText.split('\n');
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    const allBullets =
      nonEmpty.length > 0 && nonEmpty.every((l) => /^(?:[-*•▪‣]|–(?=\s))\s+/.test(l.trim()));
    transformed = lines
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (allBullets) {
          return trimmed.replace(/^(?:[-*•▪‣]|–(?=\s))\s+/, '');
        }
        const stripped = trimmed
          .replace(/^(?:[-*•▪‣]|–(?=\s))\s+/, '')
          .replace(/^\d{1,2}[.)]\s+/, '');
        return `- ${stripped}`;
      })
      .join('\n');
  } else if (action === 'numbered') {
    leadingNewline = needsBlockPrefixNewline(start);
    const lines = workingText.split('\n');
    const nonEmpty = lines.filter((l) => l.trim().length > 0);
    const allNumbered =
      nonEmpty.length > 0 && nonEmpty.every((l) => /^\d{1,2}[.)]\s+/.test(l.trim()));
    let numIdx = 1;
    transformed = lines
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (allNumbered) {
          return trimmed.replace(/^\d{1,2}[.)]\s+/, '');
        }
        const stripped = trimmed
          .replace(/^(?:[-*•▪‣]|–(?=\s))\s+/, '')
          .replace(/^\d{1,2}[.)]\s+/, '');
        return `${numIdx++}. ${stripped}`;
      })
      .join('\n');
  } else if (action === 'code') {
    const lead = workingText.match(/^\s*/)?.[0] || '';
    const trail = workingText.match(/\s*$/)?.[0] || '';
    const trimmed = workingText.trim();
    const fenceMatch = trimmed.match(/^```[a-zA-Z0-9_+-]*\n([\s\S]*?)\n```$/);
    const inlineMatch = !trimmed.includes('\n') ? trimmed.match(/^`([^`\n]+)`$/) : null;
    if (fenceMatch) {
      transformed = fenceMatch[1];
    } else if (inlineMatch) {
      transformed = `${lead}${inlineMatch[1]}${trail}`;
    } else {
      const lineStart = body.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const rawLineEnd = body.indexOf('\n', end);
      const lineEnd = rawLineEnd === -1 ? body.length : rawLineEnd;
      const beforeOnLine = body.slice(lineStart, start).trim();
      const afterOnLine = body.slice(end, lineEnd).trim();
      const hasSurroundingInlineText = Boolean(beforeOnLine || afterOnLine);

      if (hasSelection && !trimmed.includes('\n') && hasSurroundingInlineText) {
        transformed = `${lead}\`${trimmed}\`${trail}`;
      } else {
        leadingNewline = needsBlockPrefixNewline(start);
        trailingNewline = needsBlockSuffixNewline(end);
        const lang = inferQuickCodeFenceLang(trimmed);
        transformed = `\`\`\`${lang}\n${trimmed}\n\`\`\``;
      }
    }
  } else if (action === 'divider') {
    leadingNewline = start > 0 && !body.slice(0, start).endsWith('\n\n')
      ? body[start - 1] === '\n'
        ? '\n'
        : '\n\n'
      : '';
    trailingNewline = end < body.length && !body.slice(end).startsWith('\n\n')
      ? body[end] === '\n'
        ? '\n'
        : '\n\n'
      : '';
    transformed = '---';
  } else if (action === 'bold') {
    transformed = wrapSingleOrMultilineTrimmed('**', '**');
  } else if (action === 'italic') {
    transformed = wrapSingleOrMultilineTrimmed('*', '*');
  } else if (action === 'underline') {
    transformed = wrapSingleOrMultilineTrimmed('[u]', '[/u]');
  } else if (action === 'upper') {
    transformed = workingText.toUpperCase();
  } else if (action === 'lower') {
    transformed = workingText.toLowerCase();
  } else if (action === 'title') {
    transformed = toTitleCase(workingText);
  } else if (typeof action === 'object' && action.type === 'color') {
    const lead = workingText.match(/^\s*/)?.[0] || '';
    const trail = workingText.match(/\s*$/)?.[0] || '';
    const core = workingText.trim().replace(/^\[color=#[0-9a-fA-F]{3,6}\]([\s\S]*)\[\/color\]$/i, '$1');
    transformed = `${lead}${wrapLinesWithTag(core, `[color=${action.hex}]`, '[/color]')}${trail}`;
  } else if (typeof action === 'object' && action.type === 'bg') {
    const lead = workingText.match(/^\s*/)?.[0] || '';
    const trail = workingText.match(/\s*$/)?.[0] || '';
    const core = workingText.trim().replace(/^\[bg=#[0-9a-fA-F]{3,6}\]([\s\S]*)\[\/bg\]$/i, '$1');
    transformed = `${lead}${wrapLinesWithTag(core, `[bg=${action.hex}]`, '[/bg]')}${trail}`;
  }

  const insertion = `${leadingNewline}${transformed}${trailingNewline}`;
  const nextBody = body.slice(0, start) + insertion + body.slice(end);
  const nextSelStart = hasSelection
    ? start + leadingNewline.length
    : start + leadingNewline.length + transformed.length;
  const nextSelEnd = start + leadingNewline.length + transformed.length;

  return {
    nextBody,
    nextSelStart,
    nextSelEnd,
    snapshot,
  };
}

export function applyInsertSymbolAtCursor(
  body: string,
  el: HTMLTextAreaElement | null,
  symbol: string
): {
  nextBody: string;
  nextSelStart: number;
  nextSelEnd: number;
  snapshot: TextareaScrollSnapshot;
} {
  const snapshot = captureTextareaScrollSnapshot(el);
  const start = el?.selectionStart ?? body.length;
  const end = el?.selectionEnd ?? body.length;
  const selected = body.slice(start, end);

  const pairedWrappers: Record<string, [string, string]> = {
    '«»': ['«', '»'],
    '“”': ['“', '”'],
    '‘’': ['‘', '’'],
    '()': ['(', ')'],
    '[]': ['[', ']'],
    '{}': ['{', '}'],
  };

  const pair = pairedWrappers[symbol];
  let insertion = symbol;
  let nextSelStart = start + symbol.length;
  let nextSelEnd = start + symbol.length;

  const appendMarks = new Set(['.', ',', ';', ':', '?', '!', '…', '—', '–']);

  if (pair) {
    if (selected.length > 0) {
      insertion = `${pair[0]}${selected}${pair[1]}`;
      nextSelStart = start + pair[0].length;
      nextSelEnd = start + pair[0].length + selected.length;
    } else {
      insertion = `${pair[0]}${pair[1]}`;
      nextSelStart = start + pair[0].length;
      nextSelEnd = start + pair[0].length;
    }
  } else if (selected.length > 0 && appendMarks.has(symbol)) {
    insertion = `${selected}${symbol}`;
    nextSelStart = start + insertion.length;
    nextSelEnd = start + insertion.length;
  }

  const nextBody = body.slice(0, start) + insertion + body.slice(end);
  return {
    nextBody,
    nextSelStart,
    nextSelEnd,
    snapshot,
  };
}

