import React, { useMemo, useState } from 'react';
import { Check, Code2, Copy, ListTree, Terminal, WrapText } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  deriveCloudinaryVideoThumbnail,
  optimizeCloudinaryPhotoUrl,
  optimizeCloudinaryVideoPlaybackUrl,
} from '../services/cloudinaryService';
import { parseStandaloneMediaToken } from '../utils/editorialFormatter';
import { NoteTitleAlign } from '../types';
import { renderLinkedInline } from './RichText';

interface NoteFormattedRendererProps {
  body: string;
  fontSizeClass: string;
  onCopyCodeSuccess?: (message: string) => void;
  previewMode?: boolean;
  renderSegment?: 'all' | 'first_half' | 'second_half';
  suppressToc?: boolean;
  suppressDropCap?: boolean;
  darkMode?: boolean;
}

export type NoteBlock =
  | { type: 'h2'; id: string; text: string; align?: NoteTitleAlign }
  | { type: 'h3'; id: string; text: string; align?: NoteTitleAlign }
  | { type: 'paragraph'; text: string; align?: NoteTitleAlign }
  | { type: 'bullets'; items: string[] }
  | { type: 'numbered'; items: { num: string; text: string }[] }
  | { type: 'quote'; lines: string[]; align?: NoteTitleAlign }
  | { type: 'code'; language: string; code: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'image'; url: string; caption?: string }
  | { type: 'video'; url: string; caption?: string }
  | { type: 'quiz_checkpoint'; checkpointId: string }
  | { type: 'divider' };

export function extractLineAlignment(raw: string): { align?: NoteTitleAlign; text: string } {
  const m = raw.match(/^\[align=(left|center|right)\]([\s\S]*?)\[\/align\]$/i);
  if (m) {
    return {
      align: m[1].toLowerCase() as NoteTitleAlign,
      text: m[2].trim(),
    };
  }
  const clean = raw
    .replace(/\[align=(?:left|center|right)\]/gi, '')
    .replace(/\[\/align\]/gi, '')
    .trim();
  return { text: clean };
}

export function getAlignClass(align?: NoteTitleAlign): string {
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  return '';
}

function slugifyNoteHeading(text: string, index: number): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 36);
  return `note-sec-${index}-${base || 'part'}`;
}

export function extractAllCodeBlocksFromNote(body: string): string[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const snippets: string[] = [];
  let idx = 0;
  while (idx < lines.length) {
    const trimmed = lines[idx].trim();
    const fenceMatch = trimmed.match(/^(```|~~~)([a-zA-Z0-9_+-]*)\s*$/);
    if (fenceMatch) {
      const delim = fenceMatch[1];
      const codeLines: string[] = [];
      idx++;
      while (idx < lines.length && !lines[idx].trim().startsWith(delim)) {
        codeLines.push(lines[idx]);
        idx++;
      }
      if (idx < lines.length) idx++;
      const joined = codeLines.join('\n').trim();
      if (joined) snippets.push(joined);
      continue;
    }
    idx++;
  }
  return snippets;
}

export function parseNoteBlocks(rawBody: string): NoteBlock[] {
  const lines = rawBody.replace(/\r\n/g, '\n').split('\n');
  const blocks: NoteBlock[] = [];
  let bulletItems: string[] = [];
  let numberedItems: { num: string; text: string }[] = [];
  let quoteLines: string[] = [];
  let headingIdx = 0;

  const flushBullets = () => {
    if (bulletItems.length > 0) {
      blocks.push({ type: 'bullets', items: [...bulletItems] });
      bulletItems = [];
    }
  };

  const flushNumbered = () => {
    if (numberedItems.length > 0) {
      blocks.push({ type: 'numbered', items: [...numberedItems] });
      numberedItems = [];
    }
  };

  const flushQuote = () => {
    if (quoteLines.length > 0) {
      blocks.push({ type: 'quote', lines: [...quoteLines] });
      quoteLines = [];
    }
  };

  const flushAll = () => {
    flushBullets();
    flushNumbered();
    flushQuote();
  };

  let idx = 0;
  while (idx < lines.length) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushAll();
      idx++;
      continue;
    }

    // 1. Fenced Code / Command Block (```lang ... ``` or ~~~)
    const fenceMatch = trimmed.match(/^(```|~~~)([a-zA-Z0-9_+-]*)\s*$/);
    if (fenceMatch) {
      flushAll();
      const delim = fenceMatch[1];
      const language = fenceMatch[2] || 'code';
      const codeLines: string[] = [];
      idx++;
      while (idx < lines.length && !lines[idx].trim().startsWith(delim)) {
        codeLines.push(lines[idx]);
        idx++;
      }
      if (idx < lines.length) idx++;
      blocks.push({
        type: 'code',
        language,
        code: codeLines.join('\n'),
      });
      continue;
    }

    // 2. Embedded Image or Video
    const mediaToken = parseStandaloneMediaToken(trimmed);
    if (mediaToken) {
      flushAll();
      if (mediaToken.type === 'image') {
        blocks.push({
          type: 'image',
          url: mediaToken.url,
          ...(mediaToken.caption ? { caption: mediaToken.caption } : {}),
        });
      } else {
        blocks.push({
          type: 'video',
          url: mediaToken.url,
          ...(mediaToken.caption ? { caption: mediaToken.caption } : {}),
        });
      }
      idx++;
      continue;
    }

    // 2b. Inline Quiz Checkpoint Token [[QUIZ:id]]
    const quizTokenMatch = trimmed.match(/^\[\[QUIZ(?::([a-zA-Z0-9_-]+))?\]\]$/i);
    if (quizTokenMatch) {
      flushAll();
      blocks.push({
        type: 'quiz_checkpoint',
        checkpointId: (quizTokenMatch[1] || 'chk_default').trim(),
      });
      idx++;
      continue;
    }

    // 3. Ornamental Horizontal Divider
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushAll();
      blocks.push({ type: 'divider' });
      idx++;
      continue;
    }

    // Normalize tight or inline multiple bullets outside code blocks & URLs
    let expandedLines = [trimmed];
    if (!/https?:\/\//i.test(trimmed)) {
      const inlineBulletSplit = trimmed.match(/\s+[•▪◦●‣▫]\s*/g);
      if (inlineBulletSplit && inlineBulletSplit.length >= 1) {
        expandedLines = trimmed
          .split(/\s+(?=[•▪◦●‣▫])/)
          .map((p) => p.trim())
          .filter(Boolean);
      } else {
        const colonDashMatch = trimmed.match(/^([^:\n]{3,60}:)\s*(-\s+.+)$/);
        if (colonDashMatch) {
          const restItems = colonDashMatch[2]
            .split(/\s+(?=-\s+\S)/)
            .map((s) => s.trim())
            .filter(Boolean);
          if (restItems.length >= 2) {
            expandedLines = [colonDashMatch[1].trim(), ...restItems];
          }
        }
      }
    }

    let singleLineHandled = false;
    let lastAlignedText = trimmed;
    let lastLineAlign: NoteTitleAlign | undefined;

    for (const partRaw of expandedLines) {
      let part = partRaw;
      if (/^[•▪◦●‣▫✓✔➢➤→·][^\s]/.test(part)) {
        part = `${part[0]} ${part.slice(1).trim()}`;
      } else if (/^-[^\s\-0-9]/.test(part)) {
        part = `- ${part.slice(1).trim()}`;
      } else if (/^\+[^\s+]/.test(part)) {
        part = `+ ${part.slice(1).trim()}`;
      } else if (/^\*[^\s*]/.test(part) && !/^\*[^*]+\*$/.test(part)) {
        part = `* ${part.slice(1).trim()}`;
      }

      const { align: lineAlign, text: alignedText } = extractLineAlignment(part);
      lastAlignedText = alignedText;
      lastLineAlign = lineAlign;

      // 4. Headings (## / ###)
      const hMatch = alignedText.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        flushAll();
        const level = hMatch[1].length;
        const text = hMatch[2].trim();
        if (level <= 2) {
          blocks.push({ type: 'h2', id: slugifyNoteHeading(text, headingIdx++), text, align: lineAlign });
        } else {
          blocks.push({ type: 'h3', id: slugifyNoteHeading(text, headingIdx++), text, align: lineAlign });
        }
        singleLineHandled = true;
        continue;
      }

      // 5. Blockquote (>)
      if (alignedText.startsWith('>')) {
        const qText = alignedText.replace(/^>\s*/, '').trim();
        if (qText) {
          flushBullets();
          flushNumbered();
          quoteLines.push(qText);
          singleLineHandled = true;
          continue;
        }
      }

      // 6. Bullet List Item (-, *, +, •, ▪, ✓, ✔, ➢, ➤, →, ·, –, —)
      const isMarkdownEmphasisOrRule =
        /^(?:\*{2,}|-{2,}|_{2,})/.test(alignedText) || /^\*[^*\s][^*]*\*(?:$|[\s.,;:!?])/.test(alignedText);
      const bulletMatch = !isMarkdownEmphasisOrRule
        ? alignedText.match(/^(?:[-*+•▪‣◦●▫✓✔➢➤→·–—])\s+(.+)$/)
        : null;
      if (bulletMatch) {
        flushNumbered();
        flushQuote();
        bulletItems.push(bulletMatch[1].trim());
        singleLineHandled = true;
        continue;
      }

      // 7. Numbered List Item (1. text, 1) text, (1) text, or tight 1.Text without decimal break)
      const parenNumMatch = alignedText.match(/^\((\d{1,2})\)\s*(.+)$/);
      const numMatch =
        parenNumMatch ||
        alignedText.match(/^(\d{1,2})[.)]\s+(.+)$/) ||
        alignedText.match(/^(\d{1,2})[.)]\s*([^\d\s.].*)$/);
      if (numMatch) {
        flushBullets();
        flushQuote();
        numberedItems.push({ num: numMatch[1], text: numMatch[2].trim() });
        singleLineHandled = true;
        continue;
      }

      // If we expanded multiple inline lines and one is plain prose, push it as paragraph
      if (expandedLines.length > 1) {
        flushAll();
        blocks.push({ type: 'paragraph', text: alignedText, align: lineAlign });
      }
    }

    if (expandedLines.length > 1 || singleLineHandled) {
      idx++;
      continue;
    }

    const alignedText = lastAlignedText;
    const lineAlign = lastLineAlign;

    // 8. Markdown Table Block
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      flushAll();
      const tableLines: string[] = [];
      while (idx < lines.length && lines[idx].trim().startsWith('|')) {
        tableLines.push(lines[idx].trim());
        idx++;
      }
      if (tableLines.length >= 2) {
        const parseRow = (line: string) =>
          line
            .replace(/^\||\|$/g, '')
            .split('|')
            .map((c) => c.trim());
        const headers = parseRow(tableLines[0]);
        const startRowIdx = /^[\|\-\s:]+$/.test(tableLines[1]) ? 2 : 1;
        const rows: string[][] = [];
        for (let r = startRowIdx; r < tableLines.length; r++) {
          if (!/^[\|\-\s:]+$/.test(tableLines[r])) {
            rows.push(parseRow(tableLines[r]));
          }
        }
        blocks.push({ type: 'table', headers, rows });
        continue;
      }
    }

    // 9. Narrative Paragraph
    flushAll();
    blocks.push({ type: 'paragraph', text: alignedText, align: lineAlign });
    idx++;
  }

  flushAll();
  return blocks;
}

function wrapSerializedAlignment(text: string, align?: NoteTitleAlign): string {
  if (!align || align === 'left') return text;
  return `[align=${align}]${text}[/align]`;
}

export function serializeNoteBlocksToMarkdown(blocks: NoteBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'h2': {
          const clean = block.text.replace(/^#{1,4}\s+/, '').trim();
          return clean ? wrapSerializedAlignment(`## ${clean}`, block.align) : '';
        }
        case 'h3': {
          const clean = block.text.replace(/^#{1,4}\s+/, '').trim();
          return clean ? wrapSerializedAlignment(`### ${clean}`, block.align) : '';
        }
        case 'paragraph': {
          const clean = block.text.trim();
          return clean ? wrapSerializedAlignment(clean, block.align) : '';
        }
        case 'bullets': {
          return block.items
            .map((it) => it.trim())
            .filter(Boolean)
            .map((it) => `- ${it}`)
            .join('\n');
        }
        case 'numbered': {
          return block.items
            .filter((it) => it.text.trim().length > 0)
            .map((it, idx) => `${it.num?.trim() || String(idx + 1)}. ${it.text.trim()}`)
            .join('\n');
        }
        case 'quote': {
          return block.lines
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l) => `> ${l}`)
            .join('\n');
        }
        case 'code': {
          const lang = (block.language || 'code').trim() || 'code';
          return `\`\`\`${lang}\n${block.code}\n\`\`\``;
        }
        case 'table': {
          const headers = block.headers.map((h) => h.trim() || ' ');
          if (headers.length === 0) return '';
          const headerLine = `| ${headers.join(' | ')} |`;
          const sepLine = `| ${headers.map(() => '---').join(' | ')} |`;
          const rowLines = block.rows.map((r) => {
            const cells = headers.map((_, ci) => (r[ci] ?? '').trim() || ' ');
            return `| ${cells.join(' | ')} |`;
          });
          return [headerLine, sepLine, ...rowLines].join('\n');
        }
        case 'image': {
          const cap = block.caption?.trim() || 'picha';
          return `![${cap}](${block.url})`;
        }
        case 'video': {
          const cap = block.caption?.trim();
          return cap ? `@[video|${cap}](${block.url})` : `@[video](${block.url})`;
        }
        case 'quiz_checkpoint':
          return `[[QUIZ:${block.checkpointId || 'chk_default'}]]`;
        case 'divider':
          return '---';
      }
    })
    .filter((chunk) => chunk.trim().length > 0)
    .join('\n\n');
}

const InlineCopyCodeChip: React.FC<{
  code: string;
  onCopySuccess?: (msg: string) => void;
}> = ({ code, onCopySuccess }) => {
  const { tr } = useLanguage();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onCopySuccess?.(tr(`Imenakiliwa: ${code}`, `Copied: ${code}`));
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      onCopySuccess?.(tr('Imeshindwa kunakili.', 'Copy failed.'));
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      title={tr('Gusa kunakili amri hii', 'Tap to copy')}
      className="mx-0.5 inline-flex max-w-full items-center gap-1 rounded-md border border-slate-300 bg-slate-900 px-1.5 py-0.5 align-baseline font-mono text-[0.86em] font-semibold text-[#25D366] transition-colors hover:bg-slate-800"
    >
      <span className="truncate">{code}</span>
      {copied ? (
        <Check className="h-3 w-3 shrink-0 text-[#25D366]" aria-hidden="true" />
      ) : (
        <Copy className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
      )}
    </button>
  );
};

export function renderRichNoteInline(
  text: string,
  onCopyCodeSuccess?: (message: string) => void
): React.ReactNode {
  const parts = text.split(/(`[^`\n]+`)/g);
  if (parts.length === 1) {
    return renderLinkedInline(text);
  }
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 3) {
      return (
        <InlineCopyCodeChip
          key={idx}
          code={part.slice(1, -1)}
          onCopySuccess={onCopyCodeSuccess}
        />
      );
    }
    return <React.Fragment key={idx}>{renderLinkedInline(part)}</React.Fragment>;
  });
}

export function renderScholarlyListText(
  raw: string,
  onCopyCodeSuccess?: (message: string) => void,
  darkMode = false
): React.ReactNode {
  const colonIdx = raw.indexOf(':');
  if (colonIdx > 1 && colonIdx <= 54) {
    const prefix = raw.slice(0, colonIdx).trim();
    const rest = raw.slice(colonIdx + 1).trim();
    if (
      prefix.length >= 2 &&
      rest.length >= 2 &&
      !/^https?$/i.test(prefix) &&
      !prefix.includes('http') &&
      !prefix.startsWith('**') &&
      !prefix.startsWith('`') &&
      !prefix.startsWith('[')
    ) {
      return (
        <>
          <strong className={`font-bold ${darkMode ? 'text-amber-200' : 'text-[#0E2640]'}`}>
            {renderLinkedInline(prefix)}:
          </strong>{' '}
          <span>{renderRichNoteInline(rest, onCopyCodeSuccess)}</span>
        </>
      );
    }
  }
  return renderRichNoteInline(raw, onCopyCodeSuccess);
}

const NoteCodeBlock: React.FC<{
  language: string;
  code: string;
  onCopied?: (msg: string) => void;
}> = ({ language, code, onCopied }) => {
  const { tr } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(false);

  const normalizedLang = (language || 'code').toLowerCase();
  const isCommand = ['bash', 'sh', 'shell', 'zsh', 'terminal', 'cmd'].includes(normalizedLang);

  const handleCopyOnlyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onCopied?.(
        isCommand
          ? tr('Amri imenakiliwa tayari kutumia!', 'Command copied!')
          : tr('Code imenakiliwa pekee!', 'Code copied!')
      );
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onCopied?.(tr('Imeshindwa kunakili code.', 'Failed to copy code.'));
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-slate-800 bg-[#0F172A] shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#1E293B] px-3.5 py-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-slate-200">
          {isCommand ? (
            <Terminal className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
          ) : (
            <Code2 className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
          )}
          <span>
            {isCommand
              ? tr(`AMRI / TERMINAL · ${normalizedLang.toUpperCase()}`, `COMMAND · ${normalizedLang.toUpperCase()}`)
              : `CODE · ${normalizedLang.toUpperCase()}`}
          </span>
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWrapLines((w) => !w)}
            title={tr('Kunja mistari mirefu', 'Toggle line wrap')}
            className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
              wrapLines
                ? 'border-emerald-500/50 bg-emerald-950/60 text-[#25D366]'
                : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <WrapText className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{tr('Kunja', 'Wrap')}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyOnlyCode()}
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-slate-700"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                <span className="text-[#25D366]">{tr('Imenakiliwa', 'Copied')}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                <span>
                  {isCommand ? tr('Nakili Amri', 'Copy Command') : tr('Nakili Code', 'Copy Code')}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto p-3.5">
        <pre
          className={`m-0 font-mono text-[13px] leading-relaxed text-slate-100 ${
            wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
          }`}
        >
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
};

export const NoteFormattedRenderer: React.FC<NoteFormattedRendererProps> = ({
  body,
  fontSizeClass,
  onCopyCodeSuccess,
  previewMode = false,
  renderSegment = 'all',
  suppressToc = false,
  suppressDropCap = false,
  darkMode = false,
}) => {
  const { tr } = useLanguage();
  const allBlocks = useMemo(() => parseNoteBlocks(body), [body]);

  const splitIndex = useMemo(() => {
    if (allBlocks.length <= 1) return allBlocks.length;
    return Math.max(1, Math.ceil(allBlocks.length / 2));
  }, [allBlocks.length]);

  const blocks = useMemo(() => {
    if (renderSegment === 'first_half') return allBlocks.slice(0, splitIndex);
    if (renderSegment === 'second_half') return allBlocks.slice(splitIndex);
    return allBlocks;
  }, [allBlocks, renderSegment, splitIndex]);

  const headings = useMemo(
    () =>
      blocks.filter(
        (b): b is Extract<NoteBlock, { type: 'h2' | 'h3' }> =>
          b.type === 'h2' || b.type === 'h3'
      ),
    [blocks]
  );

  const hasStandfirst =
    !suppressDropCap &&
    renderSegment !== 'second_half' &&
    blocks.length >= 2 &&
    blocks[0].type === 'paragraph' &&
    blocks[0].text.length <= 360;

  const dropCapIndex = useMemo(() => {
    if (suppressDropCap || renderSegment === 'second_half') return -1;
    const startIdx = hasStandfirst ? 1 : 0;
    return blocks.findIndex(
      (b, idx) =>
        idx >= startIdx &&
        b.type === 'paragraph' &&
        b.text.length >= 90 &&
        !b.align &&
        !/^\[(?:color|bg)=/i.test(b.text)
    );
  }, [blocks, hasStandfirst, renderSegment, suppressDropCap]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (blocks.length === 0) {
    if (renderSegment === 'second_half') return null;
    return (
      <p className={`py-4 text-sm italic ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
        {tr('Hakuna maudhui bado...', 'No note content yet...')}
      </p>
    );
  }

  return (
    <div className="w-full min-w-0">
      {/* Scholarly Section Outline ("Katika Faili Hili") */}
      {!previewMode && !suppressToc && renderSegment !== 'second_half' && headings.length >= 2 && (
        <nav
          aria-label={tr('Katika faili hili', 'In this file')}
          className={`mb-7 rounded-xl border px-4 py-3.5 sm:px-5 ${
            darkMode
              ? 'border-slate-700 bg-slate-800/50'
              : 'border-emerald-200/85 bg-gradient-to-r from-emerald-50/80 via-teal-50/40 to-amber-50/45'
          }`}
        >
          <div
            className={`mb-2.5 flex items-center gap-2 text-[11px] font-bold tracking-widest uppercase ${
              darkMode ? 'text-amber-300' : 'text-[#075E54]'
            }`}
          >
            <ListTree className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{tr('Katika Faili Hili', 'In This Study File')}</span>
          </div>
          <ol className="grid grid-cols-1 gap-x-8 gap-y-1.5 sm:grid-cols-2">
            {headings.map((h, i) => (
              <li key={h.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => scrollToSection(h.id)}
                  className={`flex min-h-[28px] w-full min-w-0 items-baseline gap-2.5 py-0.5 text-left text-[13px] leading-snug transition-colors ${
                    darkMode
                      ? h.type === 'h2'
                        ? 'font-bold text-slate-100 hover:text-amber-300'
                        : 'pl-3 font-medium text-slate-300 hover:text-amber-300'
                      : h.type === 'h2'
                        ? 'font-bold text-[#0E2640] hover:text-[#075E54]'
                        : 'pl-3 font-medium text-slate-700 hover:text-[#075E54]'
                  }`}
                >
                  <span
                    className={`shrink-0 font-mono text-[11px] font-bold tabular-nums ${
                      darkMode ? 'text-amber-400' : 'text-[#075E54]'
                    }`}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-normal underline-offset-2 hover:underline">
                    {h.text}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {/* Structured Scholarly Note Blocks */}
      <div className="min-w-0 space-y-1">
        {blocks.map((block, idx) => {
          if (block.type === 'code') {
            return (
              <NoteCodeBlock
                key={`code-${idx}`}
                language={block.language}
                code={block.code}
                onCopied={onCopyCodeSuccess}
              />
            );
          }

          if (block.type === 'h2') {
            const effectiveAlign = block.align || 'left';
            const alignCls = getAlignClass(effectiveAlign);
            return (
              <h2
                key={block.id}
                id={block.id}
                className={`scroll-mt-24 mt-8 mb-3 block w-full border-b-2 pb-2 font-display text-[21px] font-bold leading-snug tracking-tight whitespace-normal [word-break:normal] sm:text-[24px] ${
                  darkMode
                    ? 'border-amber-400/35 text-amber-300'
                    : 'border-[#075E54]/25 text-[#0E2640]'
                } ${alignCls}`}
              >
                {renderRichNoteInline(block.text, onCopyCodeSuccess)}
              </h2>
            );
          }

          if (block.type === 'h3') {
            const effectiveAlign = block.align || 'left';
            const alignCls = getAlignClass(effectiveAlign);
            return (
              <h3
                key={block.id}
                id={block.id}
                className={`scroll-mt-24 mt-6 mb-2 block w-full border-b pb-1 font-sans text-[16.5px] font-bold leading-snug whitespace-normal [word-break:normal] sm:text-[18px] ${
                  darkMode
                    ? 'border-slate-700 text-sky-300'
                    : 'border-emerald-100 text-[#075E54]'
                } ${alignCls}`}
              >
                {renderRichNoteInline(block.text, onCopyCodeSuccess)}
              </h3>
            );
          }

          if (block.type === 'bullets') {
            return (
              <ul
                key={`ul-${idx}`}
                className={`my-4 space-y-2.5 pl-1 ${
                  darkMode ? 'text-slate-100' : 'text-slate-800'
                } ${fontSizeClass}`}
              >
                {block.items.map((item, i) => (
                  <li key={i} className="flex min-w-0 items-start gap-3 leading-[1.75]">
                    <span
                      className={`mt-[0.55em] h-2.5 w-2.5 shrink-0 rounded-full ring-[3px] ${
                        darkMode
                          ? 'bg-amber-400 ring-amber-400/20'
                          : 'bg-[#075E54] ring-emerald-100'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 [overflow-wrap:break-word]">
                      {renderScholarlyListText(item, onCopyCodeSuccess, darkMode)}
                    </span>
                  </li>
                ))}
              </ul>
            );
          }

          if (block.type === 'numbered') {
            return (
              <ol
                key={`ol-${idx}`}
                className={`my-4 space-y-2.5 pl-0.5 ${
                  darkMode ? 'text-slate-100' : 'text-slate-800'
                } ${fontSizeClass}`}
              >
                {block.items.map((item, i) => (
                  <li key={i} className="flex min-w-0 items-baseline gap-3 leading-[1.75]">
                    <span
                      className={`inline-flex min-w-[26px] shrink-0 items-center justify-center rounded-md border px-1.5 py-0.5 font-mono text-xs font-extrabold tabular-nums ${
                        darkMode
                          ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                          : 'border-emerald-200 bg-emerald-50 text-[#075E54]'
                      }`}
                    >
                      {item.num.padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1 [overflow-wrap:break-word]">
                      {renderScholarlyListText(item.text, onCopyCodeSuccess, darkMode)}
                    </span>
                  </li>
                ))}
              </ol>
            );
          }

          if (block.type === 'quote') {
            return (
              <blockquote
                key={`quote-${idx}`}
                className={`my-5 rounded-xl border px-5 py-4 sm:px-6 ${
                  darkMode
                    ? 'border-amber-400/30 bg-slate-800/80'
                    : 'border-amber-200/90 bg-gradient-to-br from-amber-50/75 via-emerald-50/35 to-white'
                }`}
              >
                <div
                  className={`space-y-2 font-display text-[15.5px] leading-[1.75] font-medium italic sm:text-[17px] ${
                    darkMode ? 'text-slate-100' : 'text-[#0E2640]'
                  }`}
                >
                  {block.lines.map((line, i) => (
                    <p key={i} className="[overflow-wrap:break-word]">
                      {renderRichNoteInline(line, onCopyCodeSuccess)}
                    </p>
                  ))}
                </div>
              </blockquote>
            );
          }

          if (block.type === 'image') {
            const showCaption = Boolean(
              block.caption && !/^(picha|image|photo)$/i.test(block.caption)
            );
            return (
              <figure
                key={`note-img-${idx}`}
                className="my-5 overflow-hidden rounded-xl border border-emerald-200/70 bg-slate-50"
              >
                <img
                  src={optimizeCloudinaryPhotoUrl(block.url)}
                  alt={block.caption || tr('Picha ya note', 'Note photo')}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="block max-h-[500px] w-full bg-slate-50 object-contain"
                />
                {showCaption && (
                  <figcaption className="border-t border-emerald-100 bg-emerald-50/35 px-4 py-2 text-xs font-medium text-[#0E2640]">
                    {block.caption}
                  </figcaption>
                )}
              </figure>
            );
          }

          if (block.type === 'video') {
            const poster = deriveCloudinaryVideoThumbnail(block.url);
            return (
              <figure
                key={`note-vid-${idx}`}
                className="my-5 overflow-hidden rounded-xl border border-slate-200 bg-black"
              >
                <video
                  src={optimizeCloudinaryVideoPlaybackUrl(block.url)}
                  poster={poster || undefined}
                  controls
                  playsInline
                  preload="metadata"
                  className="block max-h-[500px] w-full bg-black object-contain"
                />
                {block.caption && (
                  <figcaption className="border-t border-slate-200 bg-emerald-50/35 px-4 py-2 text-xs font-medium text-[#0E2640]">
                    {block.caption}
                  </figcaption>
                )}
              </figure>
            );
          }

          if (block.type === 'table') {
            return (
              <div
                key={`table-${idx}`}
                className={`my-5 overflow-x-auto rounded-xl border ${
                  darkMode ? 'border-slate-700 bg-slate-900' : 'border-emerald-200/80 bg-white'
                }`}
              >
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr
                      className={
                        darkMode
                          ? 'border-b-2 border-amber-400 bg-slate-800 text-amber-300'
                          : 'border-b-2 border-[#25D366] bg-[#0E2640] text-white'
                      }
                    >
                      {block.headers.map((h, hi) => (
                        <th key={hi} className="px-4 py-2.5 font-bold tracking-wide">
                          {renderRichNoteInline(h, onCopyCodeSuccess)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${darkMode ? 'divide-slate-700' : 'divide-emerald-100'}`}>
                    {block.rows.map((row, ri) => (
                      <tr
                        key={ri}
                        className={
                          darkMode
                            ? ri % 2 === 0
                              ? 'bg-slate-800/80'
                              : 'bg-slate-900/80'
                            : ri % 2 === 0
                              ? 'bg-white'
                              : 'bg-emerald-50/30'
                        }
                      >
                        {row.map((cell, ci) => (
                          <td
                            key={ci}
                            className={`px-4 py-2.5 leading-relaxed ${
                              darkMode
                                ? 'text-slate-100'
                                : ci === 0
                                  ? 'font-semibold text-[#0E2640]'
                                  : 'text-slate-800'
                            }`}
                          >
                            {renderRichNoteInline(cell, onCopyCodeSuccess)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          if (block.type === 'quiz_checkpoint') {
            if (!previewMode) return null;
            return (
              <div
                key={`quiz-chk-prev-${idx}`}
                className="my-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-[#0E2640]"
              >
                {tr(
                  `Kituo cha Maswali Ndani ya Notes (${block.checkpointId}) — Maudhui yaliyo chini yatafunguliwa baada ya kufaulu.`,
                  `Inline Quiz Checkpoint (${block.checkpointId}) — Content below unlocks after passing.`
                )}
              </div>
            );
          }

          if (block.type === 'divider') {
            return (
              <hr
                key={`div-${idx}`}
                aria-hidden="true"
                className={`my-7 h-px border-0 ${
                  darkMode
                    ? 'bg-gradient-to-r from-amber-400/50 via-slate-600 to-transparent'
                    : 'bg-gradient-to-r from-[#075E54]/45 via-amber-400/55 to-transparent'
                }`}
              />
            );
          }

          if (hasStandfirst && idx === 0) {
            return (
              <p
                key={`lead-${idx}`}
                className={`mb-5 rounded-xl border px-4 py-3.5 text-[16px] font-medium leading-[1.7] [overflow-wrap:break-word] sm:text-[17.5px] ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800/70 text-amber-200'
                    : 'border-emerald-200/80 bg-emerald-50/45 text-[#0E2640]'
                } ${getAlignClass(block.align)}`}
              >
                {renderRichNoteInline(block.text, onCopyCodeSuccess)}
              </p>
            );
          }

          const isDropCap = idx === dropCapIndex;
          return (
            <p
              key={`p-${idx}`}
              className={`my-3.5 leading-[1.82] [overflow-wrap:break-word] ${
                darkMode ? 'text-slate-100' : 'text-slate-800'
              } ${fontSizeClass} ${getAlignClass(block.align)} ${
                isDropCap
                  ? `sm:first-letter:float-left sm:first-letter:mr-3 sm:first-letter:mt-1 sm:first-letter:font-display sm:first-letter:text-[2.75rem] sm:first-letter:font-bold sm:first-letter:leading-[0.84] ${
                      darkMode ? 'sm:first-letter:text-amber-400' : 'sm:first-letter:text-[#075E54]'
                    }`
                  : ''
              }`}
            >
              {renderRichNoteInline(block.text, onCopyCodeSuccess)}
            </p>
          );
        })}
      </div>
    </div>
  );
};

