import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  BookOpen,
  Brain,
  Calculator,
  Camera,
  Check,
  ChevronsDown,
  Clock,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  ImagePlus,
  Loader2,
  Lock,
  LogIn,
  MessageSquarePlus,
  Mic,
  MicOff,
  MoreVertical,
  Newspaper,
  Palette,
  Paperclip,
  Pause,
  Pencil,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Square,
  Table2,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useMaloshaSpeech } from '../hooks/useMaloshaSpeech';
import type { AiAccessRequest } from '../types';
import {
  MaloshaAiAttachmentMeta,
  MaloshaAiConversation,
  MaloshaAiHealth,
  MaloshaAiMessage,
  MaloshaAiResponseMode,
  MaloshaAiUserMemory,
  checkMaloshaAiHealth,
  clearAllAiConversationsInFirestore,
  clearAiUserMemory,
  createAiConversation,
  createAiMessage,
  deleteAiConversationFromFirestore,
  deriveConversationTitle,
  detectSpokenLanguageClient,
  getActiveAiJobConvIds,
  getLiveAiStreamText,
  getShareableMAiUrl,
  isAiConvPending,
  loadAiConversations,
  loadAiUserMemory,
  readStoredAiResponseMode,
  renameAiConversation,
  saveAiConversations,
  sortConversations,
  startBackgroundAiRequest,
  stopBackgroundAiRequest,
  subscribeAiCompletion,
  subscribeAiUpdates,
  syncAiConversationsFromFirestore,
  upsertAiConversationToFirestore,
  writeStoredAiResponseMode,
} from '../services/maloshaAiService';
import {
  PosterSpec,
  buildPosterSpecFromMarkdown,
  detectPosterIntent,
  exportAiResponseToCsv,
  exportAiResponseToExcel,
  exportAiResponseToPdf,
  extractTextFromPdfFile,
  isMarkdownTableSeparator,
  parseMarkdownTables,
  parsePosterSpecFromJson,
  readImageAttachment,
  splitMarkdownTableRow,
} from '../utils/maloshaAiExports';
import {
  MALOSHA_AI_AGENTS,
  MaloshaAiAgentId,
  getMaloshaAiAgent,
  inferAgentFromPrompt,
} from '../utils/maloshaAiAgents';
import { parseMaloshaDocument } from '../utils/maloshaAiDocParser';
import {
  analyzeTabularDataset,
  buildChartFenceMarkdown,
} from '../utils/maloshaAiDataAnalyzer';
import { renderHighlightedCode } from '../utils/codeSyntaxHighlighter';
import { MAiCodePreviewCard } from './MAiCodePreviewCard';
import { MAiDataChartCard } from './MAiDataChartCard';
import { MAiVisualStudioModal, VisualStudioTab } from './MAiVisualStudioModal';
import { MaloshaAiPosterCard } from './MaloshaAiPosterCard';
import {
  MathFormula,
  RichInlineWithMath,
  extractDisplayMathBlocks,
} from './FormulaRenderer';
import {
  MAI_THEMES,
  MAiCustomWallpaper,
  MAiDoodleLevel,
  MchatThemePreset,
  getMAiThemeById,
  readLocalUserMAiDoodleLevel,
  readLocalUserMAiTheme,
  readLocalUserMAiWallpaper,
  writeLocalUserMAiDoodleLevel,
  writeLocalUserMAiTheme,
  writeLocalUserMAiWallpaper,
} from '../utils/mchatThemes';
import { AiKnowledgeTrainerPanel } from './AiKnowledgeTrainerPanel';
import { AiResearchStudioPanel } from './AiResearchStudioPanel';

interface MaloshaAiViewProps {
  user: User | null;
  userDisplayName: string;
  hasAiAccess?: boolean;
  isAiManager?: boolean;
  aiAccessLockedGlobally?: boolean;
  myAiAccessRequest?: AiAccessRequest | null;
  onSubmitAiAccessRequest?: (reason: string) => Promise<void>;
  onOpenAiAccessManager?: () => void;
  onBack: () => void;
  onOpenAccountSettings?: () => void;
  onSignIn: () => void;
  onToast?: (message: string, kind?: 'success' | 'error') => void;
}

const MAiOrbitalLogo: React.FC<{ className?: string }> = ({ className = 'h-8 w-8' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="maiEmblemBg" x1="3" y1="3" x2="37" y2="37" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#008069" />
        <stop offset="55%" stopColor="#0D9488" />
        <stop offset="100%" stopColor="#0284C7" />
      </linearGradient>
      <linearGradient id="maiEmblemHighlight" x1="8" y1="6" x2="32" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="36" height="36" rx="12" fill="url(#maiEmblemBg)" />
    <rect
      x="2.75"
      y="2.75"
      width="34.5"
      height="34.5"
      rx="11.25"
      stroke="url(#maiEmblemHighlight)"
      strokeWidth="1.5"
    />
    {/* Crisp geometric M monogram */}
    <path
      d="M10.5 28V14.8c0-.95 1.15-1.42 1.82-.74L20 21.85l7.68-7.79c.67-.68 1.82-.21 1.82.74V28"
      stroke="#FFFFFF"
      strokeWidth="3.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Subtle AI precision star node */}
    <path
      d="M20 8.3l1.15 2.55 2.55 1.15-2.55 1.15L20 15.7l-1.15-2.55L16.3 12l2.55-1.15L20 8.3Z"
      fill="#FDE68A"
    />
  </svg>
);

const MAiVerifiedBadge: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2l2.1 1.6 2.6-.3 1.1 2.4 2.4 1.1-.3 2.6L21.5 12l-1.6 2.1.3 2.6-2.4 1.1-1.1 2.4-2.6-.3L12 22l-2.1-1.6-2.6.3-1.1-2.4-2.4-1.1.3-2.6L2.5 12l1.6-2.1-.3-2.6 2.4-1.1 1.1-2.4 2.6.3L12 2Z"
      fill="#1D9BF0"
    />
    <path
      d="M8.9 12.2l2 2 4.3-4.4"
      stroke="#FFFFFF"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const NewLockedChatIcon: React.FC<{ className?: string }> = ({ className = 'h-[21px] w-[21px]' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 4a8 8 0 0 0-6.8 12.2L4 20l3.9-1.1A8 8 0 0 0 12 20"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M20 11.8a8 8 0 0 0-8-7.8"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <rect x="14" y="14" width="7.5" height="6.2" rx="1.6" fill="currentColor" />
    <path
      d="M15.8 14v-1.2a2 2 0 1 1 4 0V14"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <path
      d="M17.75 16v2.2M16.65 17.1h2.2"
      stroke="#FFFFFF"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

function buildWhatsAppDoodlePatternUrl(isDark: boolean, opacity?: number): string {
  const safeOpacity =
    typeof opacity === 'number' && Number.isFinite(opacity)
      ? Math.max(0.02, Math.min(0.4, opacity))
      : isDark
        ? 0.06
        : 0.11;
  const stroke = isDark ? '%23FFFFFF' : '%237D7366';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240' viewBox='0 0 240 240' fill='none' stroke='${stroke}' stroke-opacity='${safeOpacity.toFixed(3)}' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'><circle cx='34' cy='34' r='11'/><path d='M34 28v6l4 2'/><rect x='98' y='20' width='24' height='18' rx='4'/><path d='M98 25l12 7 12-7'/><path d='M182 22l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z'/><path d='M28 102h22c0 9-5 15-11 15s-11-6-11-15Z'/><path d='M50 104h4a3 3 0 0 1 0 6h-4'/><circle cx='122' cy='108' r='13'/><path d='M115 104h14M115 112h10'/><path d='M186 92c7 0 12 5 12 12 0 9-12 18-12 18s-12-9-12-18c0-7 5-12 12-12Z'/><path d='M32 180l12-16 8 10-12 16-8-10Z'/><rect x='96' y='168' width='26' height='22' rx='5'/><path d='M103 176h12M103 183h8'/><path d='M180 168l16 6-6 16-16-6 6-16Z'/><circle cx='68' cy='72' r='4'/><circle cx='154' cy='64' r='5'/><path d='M148 142l8-6 4 10-12-4Z'/></svg>`;
  return `url("data:image/svg+xml,${svg}")`;
}

const InlineMarkdown: React.FC<{ text: string; darkMode?: boolean }> = ({
  text,
  darkMode = false,
}) => <RichInlineWithMath text={text} darkMode={darkMode} compactLinkPills />;

interface CodeBlockCardProps {
  language: string;
  code: string;
  onCopied: () => void;
}

const CodeBlockCard: React.FC<CodeBlockCardProps> = ({ language, code, onCopied }) => {
  const { tr } = useLanguage();
  const [copied, setCopied] = useState(false);
  const normLang = (language || '').trim().toLowerCase();
  const isRunnableJs = normLang === 'js' || normLang === 'javascript' || normLang === 'mjs';

  if (isRunnableJs) {
    return (
      <MAiCodePreviewCard
        html=""
        js={code}
        mode="js"
        label={language || 'JavaScript'}
        onCopied={onCopied}
      />
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onCopied();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-slate-800/80 bg-[#0B1726] text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#0F2035] px-3 py-1.5">
        <span className="font-mono text-[11px] font-medium text-teal-200">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              <span>{tr('Imenakiliwa', 'Copied')}</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Nakili', 'Copy')}</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12.5px] leading-relaxed text-slate-100">
        <code>{renderHighlightedCode(code, normLang)}</code>
      </pre>
    </div>
  );
};

interface MessageContentProps {
  content: string;
  onCopied: () => void;
  onToast?: (message: string, kind?: 'success' | 'error') => void;
  isStreaming?: boolean;
  darkMode?: boolean;
}

const WEB_HTML_LANGS = new Set(['html', 'htm', 'xml', 'xhtml', 'svg']);
const WEB_CSS_LANGS = new Set(['css', 'scss']);
const WEB_JS_LANGS = new Set(['js', 'javascript', 'mjs', 'cjs']);

/**
 * Safe Markdown renderer that automatically bundles HTML + CSS + JavaScript
 * code blocks inside a message into ONE combined runnable code card with live preview!
 * Also supports live unclosed code fences and cursor during word-by-word streaming.
 */
const SafeAiMarkdown: React.FC<MessageContentProps> = ({
  content,
  onCopied,
  onToast,
  isStreaming = false,
  darkMode = false,
}) => {
  const { blocks, bundledWeb } = useMemo(() => {
    const out: Array<
      | { kind: 'code'; lang: string; value: string; open?: boolean }
      | { kind: 'bundled_web' }
      | { kind: 'poster'; spec: PosterSpec }
      | { kind: 'chart'; rawJson: string }
      | { kind: 'text'; value: string }
    > = [];
    const fenceRegex = /```([a-zA-Z0-9_+#.-]*)\r?\n?([\s\S]*?)```/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    const rawParts: Array<
      | { kind: 'code'; lang: string; value: string; open?: boolean }
      | { kind: 'poster'; spec: PosterSpec }
      | { kind: 'chart'; rawJson: string }
      | { kind: 'text'; value: string }
    > = [];

    while ((match = fenceRegex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        rawParts.push({ kind: 'text', value: content.slice(lastIndex, match.index) });
      }
      const lang = (match[1] || '').trim().toLowerCase();
      const rawVal = (match[2] || '').replace(/\n$/, '');
      if (lang === 'poster') {
        const spec = parsePosterSpecFromJson(rawVal);
        if (spec) {
          rawParts.push({ kind: 'poster', spec });
        } else {
          rawParts.push({ kind: 'code', lang: 'poster', value: rawVal });
        }
      } else if (lang === 'mai-chart') {
        rawParts.push({ kind: 'chart', rawJson: rawVal });
      } else {
        rawParts.push({ kind: 'code', lang, value: rawVal });
      }
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < content.length) {
      const remainder = content.slice(lastIndex);
      const openFenceMatch = remainder.match(/^([\s\S]*?)```([a-zA-Z0-9_+#.-]*)(?:\r?\n([\s\S]*))?$/);
      if (openFenceMatch) {
        if (openFenceMatch[1]) {
          rawParts.push({ kind: 'text', value: openFenceMatch[1] });
        }
        const openLang = (openFenceMatch[2] || '').trim().toLowerCase();
        const openBody = openFenceMatch[3] || '';
        rawParts.push({ kind: 'code', lang: openLang, value: openBody, open: true });
      } else {
        rawParts.push({ kind: 'text', value: remainder });
      }
    }

    // Collect HTML / CSS / JS blocks across this message so they merge into ONE card
    const htmlSnippets: string[] = [];
    const cssSnippets: string[] = [];
    const jsSnippets: string[] = [];
    let hasWebCode = false;

    rawParts.forEach((p) => {
      if (p.kind !== 'code' || p.open) return;
      const isHtmlContent =
        WEB_HTML_LANGS.has(p.lang) ||
        (!p.lang && /<!doctype\s+html|<html\b|<body\b|<div\b|<form\b/i.test(p.value));
      if (isHtmlContent) {
        htmlSnippets.push(p.value);
        hasWebCode = true;
      } else if (WEB_CSS_LANGS.has(p.lang)) {
        cssSnippets.push(p.value);
      } else if (WEB_JS_LANGS.has(p.lang)) {
        jsSnippets.push(p.value);
      }
    });

    const shouldBundleWeb =
      hasWebCode ||
      (cssSnippets.length > 0 && jsSnippets.length > 0);

    let insertedBundle = false;
    for (const p of rawParts) {
      if (p.kind === 'code' && !p.open && shouldBundleWeb) {
        const isWebLang =
          WEB_HTML_LANGS.has(p.lang) ||
          WEB_CSS_LANGS.has(p.lang) ||
          WEB_JS_LANGS.has(p.lang) ||
          (!p.lang && /<!doctype\s+html|<html\b|<body\b|<div\b|<form\b/i.test(p.value));
        if (isWebLang) {
          if (!insertedBundle) {
            out.push({ kind: 'bundled_web' });
            insertedBundle = true;
          }
          continue;
        }
      }
      out.push(p);
    }

    return {
      blocks: out,
      bundledWeb: shouldBundleWeb
        ? {
            html: htmlSnippets.join('\n\n'),
            css: cssSnippets.join('\n\n'),
            js: jsSnippets.join('\n\n'),
          }
        : null,
    };
  }, [content]);

function splitDenseProseLineForScholarlyReadability(rawLine: string): string[] {
  const trimmed = rawLine.trim();
  if (!trimmed || trimmed.length < 260) return [rawLine];
  // Never break headings, lists, blockquotes, tables, horizontal rules, or URL-heavy single lines
  if (
    /^(#{1,6}|>|[-*•]\s|\d+[.)]\s|\||-{3,})/.test(trimmed) ||
    /https?:\/\/\S{60,}/.test(trimmed)
  ) {
    return [rawLine];
  }
  const sentences = trimmed
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“'‘(])/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length < 3) return [rawLine];

  const grouped: string[] = [];
  let current = '';
  let countInGroup = 0;
  for (const s of sentences) {
    const candidate = current ? `${current} ${s}` : s;
    if (current && (countInGroup >= 2 || candidate.length > 280)) {
      grouped.push(current, '');
      current = s;
      countInGroup = 1;
    } else {
      current = candidate;
      countInGroup += 1;
    }
  }
  if (current) grouped.push(current);
  return grouped;
}

  return (
    <div
      className={`space-y-3 text-[15px] leading-[1.76] break-words ${
        darkMode ? 'text-slate-100' : 'text-slate-800'
      }`}
    >
      {blocks.map((block, bIdx) => {
        if (block.kind === 'bundled_web') {
          if (!bundledWeb) return null;
          return (
            <MAiCodePreviewCard
              key={`web-${bIdx}`}
              html={bundledWeb.html}
              css={bundledWeb.css}
              js={bundledWeb.js}
              onCopied={onCopied}
            />
          );
        }

        if (block.kind === 'poster') {
          return (
            <MaloshaAiPosterCard
              key={`poster-${bIdx}`}
              initialSpec={block.spec}
              onToast={onToast}
            />
          );
        }

        if (block.kind === 'chart') {
          return (
            <MAiDataChartCard
              key={`chart-${bIdx}`}
              rawJson={block.rawJson}
              isDark={darkMode}
            />
          );
        }

        if (block.kind === 'code') {
          return (
            <CodeBlockCard
              key={`code-${bIdx}`}
              language={block.lang}
              code={block.value}
              onCopied={onCopied}
            />
          );
        }

        const displayParts = extractDisplayMathBlocks(block.value);
        return (
          <React.Fragment key={`txt-${bIdx}`}>
            {displayParts.map((part, pIdx) => {
              if (part.kind === 'math') {
                return (
                  <MathFormula
                    key={`math-${bIdx}-${pIdx}`}
                    expr={part.expr}
                    displayMode
                    darkMode={darkMode}
                  />
                );
              }

              const lines = part.value
                .split(/\r?\n/)
                .flatMap((raw) => splitDenseProseLineForScholarlyReadability(raw));
              const nodes: React.ReactNode[] = [];
              let listItems: string[] = [];
              let listOrdered = false;
              let i = 0;

              const flushList = (keyPrefix: string) => {
                if (listItems.length === 0) return;
                if (listOrdered) {
                  nodes.push(
                    <ol
                      key={`${keyPrefix}-ol`}
                      className={`my-2 list-decimal space-y-2 pl-5 leading-[1.72] ${
                        darkMode ? 'text-slate-100' : 'text-slate-800'
                      }`}
                    >
                      {listItems.map((item, idx) => (
                        <li key={idx}>
                          <InlineMarkdown text={item} darkMode={darkMode} />
                        </li>
                      ))}
                    </ol>
                  );
                } else {
                  nodes.push(
                    <ul
                      key={`${keyPrefix}-ul`}
                      className={`my-2 list-disc space-y-2 pl-5 leading-[1.72] ${
                        darkMode ? 'text-slate-100' : 'text-slate-800'
                      }`}
                    >
                      {listItems.map((item, idx) => (
                        <li key={idx}>
                          <InlineMarkdown text={item} darkMode={darkMode} />
                        </li>
                      ))}
                    </ul>
                  );
                }
                listItems = [];
              };

              while (i < lines.length) {
                const line = lines[i].trim();
                const nextLine = lines[i + 1]?.trim() || '';

                if (!line) {
                  flushList(`${bIdx}-${pIdx}-${i}`);
                  i += 1;
                  continue;
                }

                if (line.includes('|') && isMarkdownTableSeparator(nextLine)) {
                  flushList(`${bIdx}-${pIdx}-${i}-tbl`);
                  const headers = splitMarkdownTableRow(line);
                  const rows: string[][] = [];
                  let j = i + 2;
                  while (j < lines.length) {
                    const rLine = lines[j]?.trim() || '';
                    if (!rLine || !rLine.includes('|')) break;
                    const cells = splitMarkdownTableRow(rLine);
                    while (cells.length < headers.length) cells.push('');
                    rows.push(cells.slice(0, headers.length));
                    j += 1;
                  }

                  nodes.push(
                    <div
                      key={`${bIdx}-${pIdx}-table-${i}`}
                      className={`my-2.5 overflow-x-auto rounded-xl border ${
                        darkMode ? 'border-white/15 bg-slate-900' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <table className="min-w-full border-collapse text-left text-[13px] tabular-nums">
                        <thead>
                          <tr className="bg-[#0E2640] text-white">
                            {headers.map((h, cIdx) => (
                              <th
                                key={cIdx}
                                className="border-r border-white/10 px-3 py-2 font-semibold last:border-r-0 whitespace-nowrap"
                              >
                                <InlineMarkdown text={h} darkMode />
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className={
                                darkMode
                                  ? rIdx % 2 === 1
                                    ? 'bg-white/5'
                                    : 'bg-transparent'
                                  : rIdx % 2 === 1
                                    ? 'bg-slate-50/90'
                                    : 'bg-white'
                              }
                            >
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`border-t border-r px-3 py-2 align-top last:border-r-0 ${
                                    darkMode
                                      ? 'border-white/10 text-slate-100'
                                      : 'border-slate-200/80 text-slate-800'
                                  }`}
                                >
                                  <InlineMarkdown text={cell} darkMode={darkMode} />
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

                if (/^-{3,}$/.test(line)) {
                  flushList(`${bIdx}-${pIdx}-${i}-hr`);
                  nodes.push(
                    <hr
                      key={`${bIdx}-${pIdx}-hr-${i}`}
                      className={`my-3 ${darkMode ? 'border-white/15' : 'border-slate-200'}`}
                    />
                  );
                  i += 1;
                  continue;
                }

                const quoteMatch = line.match(/^>\s+(.+)$/);
                if (quoteMatch) {
                  flushList(`${bIdx}-${pIdx}-${i}-q`);
                  nodes.push(
                    <blockquote
                      key={`${bIdx}-${pIdx}-q-${i}`}
                      className={`my-2 rounded-xl border px-4 py-3 text-[14px] leading-[1.68] italic ${
                        darkMode
                          ? 'border-white/15 bg-white/5 text-slate-200'
                          : 'border-emerald-900/15 bg-emerald-50/45 text-slate-700'
                      }`}
                    >
                      <InlineMarkdown text={quoteMatch[1]} darkMode={darkMode} />
                    </blockquote>
                  );
                  i += 1;
                  continue;
                }

                const ulMatch = line.match(/^[-*•]\s+(.+)$/);
                const olMatch = line.match(/^\d+[.)]\s+(.+)$/);

                if (ulMatch) {
                  if (listItems.length > 0 && listOrdered) {
                    flushList(`${bIdx}-${pIdx}-${i}-sw1`);
                  }
                  listOrdered = false;
                  listItems.push(ulMatch[1]);
                  i += 1;
                  continue;
                }

                if (olMatch) {
                  if (listItems.length > 0 && !listOrdered) {
                    flushList(`${bIdx}-${pIdx}-${i}-sw2`);
                  }
                  listOrdered = true;
                  listItems.push(olMatch[1]);
                  i += 1;
                  continue;
                }

                flushList(`${bIdx}-${pIdx}-${i}`);

                const hMatch = line.match(/^(#{1,4})(?:\s+|(?=[A-Za-z0-9]))(.+)$/);
                if (hMatch) {
                  const level = Math.min(3, hMatch[1].length);
                  nodes.push(
                    <p
                      key={`${bIdx}-${pIdx}-h-${i}`}
                      className={
                        level === 1
                          ? `mt-1 border-b pb-2 font-display text-[19px] leading-snug font-bold tracking-tight ${
                              darkMode ? 'border-white/15 text-white' : 'border-slate-200 text-[#0E2640]'
                            }`
                          : level === 2
                            ? `mt-4 border-t pt-3 font-display text-[16.5px] leading-snug font-bold ${
                                darkMode
                                  ? 'border-white/10 text-emerald-300'
                                  : 'border-slate-200/80 text-[#075E54]'
                              }`
                            : `mt-2.5 text-[15px] leading-snug font-bold ${
                                darkMode ? 'text-slate-100' : 'text-[#0E2640]'
                              }`
                      }
                    >
                      <InlineMarkdown text={hMatch[2]} darkMode={darkMode} />
                    </p>
                  );
                  i += 1;
                  continue;
                }

                nodes.push(
                  <p key={`${bIdx}-${pIdx}-p-${i}`}>
                    <InlineMarkdown text={line} darkMode={darkMode} />
                  </p>
                );
                i += 1;
              }

              flushList(`${bIdx}-${pIdx}-end`);
              return <React.Fragment key={`txt-${bIdx}-${pIdx}`}>{nodes}</React.Fragment>;
            })}
          </React.Fragment>
        );
      })}
      {isStreaming && (
        <span
          className={`inline-block h-[1.05em] w-[3px] translate-y-[2px] animate-pulse rounded-xs align-baseline ${
            darkMode ? 'bg-emerald-400' : 'bg-[#075E54]'
          }`}
          aria-hidden="true"
        />
      )}
    </div>
  );
};

function getNextWordBoundary(text: string, fromIndex: number, wordsCount = 1): number {
  const len = text.length;
  if (fromIndex >= len) return len;
  let pos = fromIndex;
  for (let w = 0; w < wordsCount && pos < len; w += 1) {
    while (pos < len && /\s/.test(text[pos])) {
      pos += 1;
    }
    while (pos < len && !/\s/.test(text[pos])) {
      pos += 1;
    }
    while (pos < len && text[pos] === ' ') {
      pos += 1;
    }
  }
  return Math.min(len, pos);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatVoiceDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read audio blob'));
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

function stripMarkdownToPlainText(md: string): string {
  return (md || '')
    .replace(/```[\s\S]*?```/g, (block) =>
      block.replace(/^```[a-zA-Z0-9_+#.-]*\r?\n?/, '').replace(/```$/, '')
    )
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~>]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results?: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const MaloshaAiView: React.FC<MaloshaAiViewProps> = ({
  user,
  userDisplayName,
  hasAiAccess = true,
  isAiManager = false,
  aiAccessLockedGlobally = false,
  myAiAccessRequest = null,
  onSubmitAiAccessRequest,
  onOpenAiAccessManager,
  onBack,
  onOpenAccountSettings,
  onSignIn,
  onToast,
}) => {
  const { tr, lang } = useLanguage();
  const uid = user?.uid || null;
  const [accessReasonDraft, setAccessReasonDraft] = useState('');
  const [submittingAccessReq, setSubmittingAccessReq] = useState(false);
  const [quickTrayOpen, setQuickTrayOpen] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [knowledgeTrainerOpen, setKnowledgeTrainerOpen] = useState(false);
  const [researchStudioOpen, setResearchStudioOpen] = useState(false);

  const [conversations, setConversations] = useState<MaloshaAiConversation[]>(() =>
    loadAiConversations(uid)
  );
  const [activeConvId, setActiveConvId] = useState<string | null>(() => {
    const loaded = loadAiConversations(uid);
    return loaded[0]?.id || null;
  });

  const [draft, setDraft] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<MaloshaAiAttachmentMeta[]>([]);
  const [processingFile, setProcessingFile] = useState(false);
  const [pendingConvIds, setPendingConvIds] = useState<string[]>(() =>
    getActiveAiJobConvIds(uid)
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openMsgMenuId, setOpenMsgMenuId] = useState<string | null>(null);
  const [posterStudioMsgId, setPosterStudioMsgId] = useState<string | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioInitialTab, setStudioInitialTab] = useState<VisualStudioTab>('editor');
  const [studioImageUrl, setStudioImageUrl] = useState<string | null>(null);
  const [health, setHealth] = useState<MaloshaAiHealth | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  // Per-user customizable M-Ai theme, faint doodle level & custom photo wallpaper (100% localStorage)
  const [mAiThemeId, setMAiThemeId] = useState<string>(() => readLocalUserMAiTheme(uid));
  const [doodleLevel, setDoodleLevel] = useState<MAiDoodleLevel>(() =>
    readLocalUserMAiDoodleLevel(uid)
  );
  const [customWallpaper, setCustomWallpaper] = useState<MAiCustomWallpaper | null>(() =>
    readLocalUserMAiWallpaper(uid)
  );
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);
  const wallpaperInputRef = useRef<HTMLInputElement>(null);

  // Depth mode (Standard vs Deep Article Mode) + Cross-chat Memory
  const [responseMode, setResponseMode] = useState<MaloshaAiResponseMode>(() =>
    readStoredAiResponseMode(uid)
  );
  const [userMemory, setUserMemory] = useState<MaloshaAiUserMemory>(() =>
    loadAiUserMemory(uid)
  );
  const [memoryPanelOpen, setMemoryPanelOpen] = useState(false);

  // Word-by-word ChatGPT-style streaming state
  const [streamingState, setStreamingState] = useState<{
    msgId: string;
    shownChars: number;
  } | null>(null);
  const [liveStreamText, setLiveStreamText] = useState<string>(() =>
    getLiveAiStreamText(activeConvId)
  );
  const [historySearch, setHistorySearch] = useState('');
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceRecordSec, setVoiceRecordSec] = useState(0);
  const [selectedAgentId, setSelectedAgentId] = useState<MaloshaAiAgentId>('auto');
  const [renamingConvId, setRenamingConvId] = useState<string | null>(null);
  const [renamingTitle, setRenamingTitle] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');

  const activeAgentDef = useMemo(
    () => getMaloshaAiAgent(selectedAgentId),
    [selectedAgentId]
  );

  const {
    speakingId: speakingMsgId,
    pausedId: pausedMsgId,
    loadingSpeakId: loadingSpeakMsgId,
    toggleSpeak,
    pauseSpeaking,
    resumeSpeaking,
    stopSpeaking: stopSpeechPlayback,
  } = useMaloshaSpeech({
    user,
    defaultLang: lang === 'en' ? 'en' : 'sw',
    onError: (msg) => onToast?.(msg, 'error'),
  });

  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeConvIdRef = useRef<string | null>(activeConvId);
  const speechRecRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceStartMsRef = useRef<number>(0);
  const voiceActionRef = useRef<'attach' | 'send' | 'cancel'>('attach');

  const cleanupVoiceResources = useCallback(() => {
    if (voiceTimerRef.current !== null) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track stop error
        }
      });
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      stopSpeechPlayback();
      voiceActionRef.current = 'cancel';
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupVoiceResources();
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
        speechRecRef.current = null;
      }
    };
  }, [cleanupVoiceResources, stopSpeechPlayback]);

  const activeMAiTheme: MchatThemePreset = useMemo(() => {
    const base = getMAiThemeById(mAiThemeId);
    if (!customWallpaper) return base;
    return {
      ...base,
      isDark: customWallpaper.isDarkBackdrop,
      dateBadgeBg: customWallpaper.isDarkBackdrop
        ? 'rgba(15, 23, 42, 0.84)'
        : 'rgba(255, 255, 255, 0.92)',
      dateBadgeText: customWallpaper.isDarkBackdrop ? '#E2E8F0' : '#334155',
    };
  }, [mAiThemeId, customWallpaper]);

  const handleSelectMAiTheme = (nextThemeId: string) => {
    const resolved = getMAiThemeById(nextThemeId);
    setMAiThemeId(resolved.id);
    writeLocalUserMAiTheme(uid, resolved.id);
    if (customWallpaper) {
      setCustomWallpaper(null);
      writeLocalUserMAiWallpaper(uid, null);
    }
    onToast?.(
      tr(`Mandhari: ${resolved.nameSw}`, `Theme: ${resolved.nameEn}`)
    );
  };

  const handleSelectDoodleLevel = (nextLevel: MAiDoodleLevel) => {
    setDoodleLevel(nextLevel);
    writeLocalUserMAiDoodleLevel(uid, nextLevel);
  };

  const handleUploadCustomWallpaper = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast?.(
        tr('Tafadhali chagua faili la picha (JPG, PNG, WebP).', 'Please select an image file.'),
        'error'
      );
      return;
    }

    try {
      const objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const imageEl = new Image();
        imageEl.onload = () => resolve(imageEl);
        imageEl.onerror = () => reject(new Error('Image load failed'));
        imageEl.src = objectUrl;
      });
      URL.revokeObjectURL(objectUrl);

      const maxDim = 1360;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round((img.width || maxDim) * scale));
      const targetH = Math.max(1, Math.round((img.height || maxDim) * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, targetW, targetH);

      let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      if (dataUrl.length > 900_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.65);
      }

      const nextWallpaper: MAiCustomWallpaper = {
        dataUrl,
        dimOpacity: customWallpaper?.dimOpacity ?? 0.35,
        isDarkBackdrop: customWallpaper?.isDarkBackdrop ?? activeMAiTheme.isDark,
      };
      const saved = writeLocalUserMAiWallpaper(uid, nextWallpaper);
      if (!saved) {
        onToast?.(
          tr('Picha ni kubwa sana kuhifadhiwa. Jaribu picha ndogo zaidi.', 'Image is too large for browser storage. Try a smaller photo.'),
          'error'
        );
        return;
      }
      setCustomWallpaper(nextWallpaper);
      onToast?.(
        tr('Picha yako binafsi imewekwa nyuma ya chat ya M-Ai.', 'Custom background photo applied to M-Ai.')
      );
    } catch {
      onToast?.(
        tr('Imeshindikana kupakia picha hii. Jaribu tena.', 'Could not load this image. Please try again.'),
        'error'
      );
    }
  };

  const handleUpdateWallpaperSettings = (patch: Partial<MAiCustomWallpaper>) => {
    if (!customWallpaper) return;
    const updated: MAiCustomWallpaper = { ...customWallpaper, ...patch };
    setCustomWallpaper(updated);
    writeLocalUserMAiWallpaper(uid, updated);
  };

  const handleClearCustomWallpaper = () => {
    setCustomWallpaper(null);
    writeLocalUserMAiWallpaper(uid, null);
    onToast?.(tr('Picha binafsi imeondolewa.', 'Custom background photo removed.'));
  };

  useEffect(() => {
    setMAiThemeId(readLocalUserMAiTheme(uid));
    setDoodleLevel(readLocalUserMAiDoodleLevel(uid));
    setCustomWallpaper(readLocalUserMAiWallpaper(uid));
    setResponseMode(readStoredAiResponseMode(uid));
    setUserMemory(loadAiUserMemory(uid));
  }, [uid]);

  const handleSelectResponseMode = (nextMode: MaloshaAiResponseMode) => {
    setResponseMode(nextMode);
    writeStoredAiResponseMode(uid, nextMode);
    onToast?.(
      nextMode === 'deep'
        ? tr(
            'Modi ya Kina (Article): M-Ai itatoa maelezo marefu na ya kina bila kufupisha.',
            'Deep Article Mode: M-Ai will write thorough, full-length answers.'
          )
        : tr('Modi ya Kawaida imewashwa.', 'Standard mode enabled.')
    );
  };

  const handleClearMemory = () => {
    clearAiUserMemory(uid);
    setUserMemory({ facts: [], entries: [], updatedAt: 0 });
    onToast?.(tr('Kumbukumbu ya M-Ai imefutwa.', 'M-Ai memory cleared.'));
  };

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
    setLiveStreamText(getLiveAiStreamText(activeConvId));
    setStreamingState(null);
  }, [activeConvId]);

  useEffect(() => {
    const loaded = loadAiConversations(uid);
    setConversations(loaded);
    const activeIds = getActiveAiJobConvIds(uid);
    setPendingConvIds(activeIds);
    setActiveConvId(activeIds[0] || loaded[0]?.id || null);
    setStreamingState(null);

    if (!uid) return;
    let cancelled = false;
    void syncAiConversationsFromFirestore(uid).then((synced) => {
      if (cancelled) return;
      setConversations(synced);
      setActiveConvId((prev) => {
        if (prev && synced.some((c) => c.id === prev)) return prev;
        return activeIds[0] || synced[0]?.id || null;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  // Subscribe to background job updates — NEVER abort running requests on unmount!
  useEffect(() => {
    if (!uid) return;
    const syncFromStore = () => {
      setConversations(loadAiConversations(uid));
      setPendingConvIds(getActiveAiJobConvIds(uid));
      setLiveStreamText(getLiveAiStreamText(activeConvIdRef.current));
    };
    const unsubState = subscribeAiUpdates((updatedUid) => {
      if (updatedUid === uid) syncFromStore();
    });
    const unsubDone = subscribeAiCompletion((event) => {
      if (event.uid !== uid) return;
      const latestConvs = loadAiConversations(uid);
      setConversations(latestConvs);
      setPendingConvIds(getActiveAiJobConvIds(uid));
      setLiveStreamText('');
      if (event.ok) {
        setHealth((prev) => (prev?.online ? prev : { online: true, name: 'M-Ai' }));
        setUserMemory(loadAiUserMemory(uid));
        if (!event.alreadyStreamed && event.convId === activeConvIdRef.current) {
          const conv = latestConvs.find((c) => c.id === event.convId);
          const newMsg = conv?.messages.find((m) => m.id === event.msgId);
          if (newMsg && newMsg.content.trim().length > 0) {
            setStreamingState({
              msgId: newMsg.id,
              shownChars: getNextWordBoundary(newMsg.content, 0, 1),
            });
          }
        }
        if (event.shouldOpenPosterStudio) {
          setPosterStudioMsgId(event.msgId);
        }
      }
    });
    return () => {
      unsubState();
      unsubDone();
    };
  }, [uid]);

  const refreshHealth = useCallback(async () => {
    setCheckingHealth(true);
    const result = await checkMaloshaAiHealth();
    setHealth(result);
    setCheckingHealth(false);
  }, []);

  useEffect(() => {
    if (user) {
      void refreshHealth();
    }
  }, [user, refreshHealth]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (menuRef.current && target && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (target && !target.closest('[data-msg-action-menu]')) {
        setOpenMsgMenuId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setOpenMsgMenuId(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const isSending = isAiConvPending(activeConvId);

  const sortedConversations = useMemo(
    () => sortConversations(conversations),
    [conversations]
  );
  const filteredHistoryConversations = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return sortedConversations;
    return sortedConversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [sortedConversations, historySearch]);
  const pinnedConversations = useMemo(
    () => filteredHistoryConversations.filter((c) => c.pinned),
    [filteredHistoryConversations]
  );
  const regularConversations = useMemo(
    () => filteredHistoryConversations.filter((c) => !c.pinned),
    [filteredHistoryConversations]
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const messages = useMemo(
    () => activeConversation?.messages || [],
    [activeConversation]
  );

  const streamingMsgId = streamingState?.msgId ?? null;
  const streamingShownChars = streamingState?.shownChars ?? 0;

  const streamingTargetMsg = useMemo(
    () => (streamingMsgId ? messages.find((m) => m.id === streamingMsgId) || null : null),
    [messages, streamingMsgId]
  );

  // Fast ChatGPT-style word-by-word reveal timer
  useEffect(() => {
    if (!streamingMsgId || !streamingTargetMsg) return;
    const fullText = streamingTargetMsg.content;
    if (!fullText) {
      setStreamingState(null);
      return;
    }

    const approxWords = fullText.trim().split(/\s+/).length;
    const wordsPerTick =
      approxWords <= 110 ? 1 : approxWords <= 240 ? 2 : approxWords <= 450 ? 3 : 5;
    const intervalMs = approxWords <= 110 ? 24 : approxWords <= 240 ? 20 : 16;

    const timer = window.setInterval(() => {
      setStreamingState((prev) => {
        if (!prev || prev.msgId !== streamingMsgId) return null;
        const nextIdx = getNextWordBoundary(fullText, prev.shownChars, wordsPerTick);
        if (nextIdx >= fullText.length) {
          return null;
        }
        return { msgId: prev.msgId, shownChars: nextIdx };
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [streamingMsgId, streamingTargetMsg]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isSending]);

  useEffect(() => {
    if (streamingShownChars > 0 || liveStreamText) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  }, [streamingShownChars, liveStreamText]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [draft]);

  const handleChatScroll = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distFromBottom > 120);
  };

  const scrollToBottom = () => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };

  const formatDayDividerLabel = (ts: number) => {
    const now = new Date();
    const d = new Date(ts);
    const sameDay =
      now.getFullYear() === d.getFullYear() &&
      now.getMonth() === d.getMonth() &&
      now.getDate() === d.getDate();
    if (sameDay) return tr('Leo', 'Today');
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    if (
      yesterday.getFullYear() === d.getFullYear() &&
      yesterday.getMonth() === d.getMonth() &&
      yesterday.getDate() === d.getDate()
    ) {
      return tr('Jana', 'Yesterday');
    }
    return new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  };

  const formatMsgTime = (ts: number) => {
    try {
      return new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      return '';
    }
  };

  const formatConvDate = (ts: number) => {
    const now = new Date();
    const d = new Date(ts);
    const sameDay =
      now.getFullYear() === d.getFullYear() &&
      now.getMonth() === d.getMonth() &&
      now.getDate() === d.getDate();
    if (sameDay) return formatMsgTime(ts);
    return new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-US', {
      day: 'numeric',
      month: 'short',
    }).format(d);
  };

  const openStudio = (tab: VisualStudioTab, imgUrl: string | null = null) => {
    setStudioInitialTab(tab);
    setStudioImageUrl(imgUrl);
    setStudioOpen(true);
    setMenuOpen(false);
  };

  const quickPrompts = useMemo(
    () => [
      {
        icon: Newspaper,
        title: tr('Habari za Leo (TZ & Dunia)', "Today's Brief (TZ & World)"),
        prompt: tr(
          'Nipe muhtasari wa habari kubwa za Tanzania, Afrika na dunia zinazovuma leo.',
          'Give me a clean brief of major Tanzania, Africa, and world news stories today.'
        ),
      },
      {
        icon: GraduationCap,
        title: tr('Walimu & Elimu TZ', 'Teachers & Education TZ'),
        prompt: tr(
          'Niandalie andalio la somo (Lesson Plan) la kisasa la Kiswahili au Sayansi kwa shule ya sekondari Tanzania.',
          'Prepare a modern secondary school lesson plan aligned with Tanzania curriculum.'
        ),
      },
      {
        icon: Calculator,
        title: tr('Hisabati & Sayansi', 'Math & Science Steps'),
        prompt: tr(
          'Nifafanulie hatua kwa hatua namna ya kutatua mlinganyo wa quadratic ax^2 + bx + c = 0 pamoja na mfano.',
          'Explain step by step how to solve quadratic equations ax^2 + bx + c = 0 with a worked example.'
        ),
      },
      {
        icon: Code2,
        title: tr('Code Moja + Preview', 'Single-File Web Code'),
        prompt: tr(
          'Nitengenezee ukurasa safi wa login wenye HTML, CSS na JavaScript ndani ya faili moja tu.',
          'Build a clean login page combining HTML, CSS, and JavaScript in one single file.'
        ),
      },
      {
        icon: Table2,
        title: tr('Jedwali / Excel / PDF', 'Tables / Excel / PDF'),
        prompt: tr(
          'Nipe jedwali la bajeti ya biashara ndogo ya kidijitali kwa mwezi mmoja tayari kwa Excel.',
          'Give me a monthly small digital business budget table ready for Excel.'
        ),
      },
      {
        icon: ImagePlus,
        title: tr('Poster / Picha / Katuni', 'Poster / Edit / Cartoon'),
        prompt: tr(
          'Nitengenezee poster ya tangazo la mafunzo ya teknolojia katika Malosha Forums.',
          'Design a poster for a technology workshop hosted on Malosha Forums.'
        ),
      },
    ],
    [tr]
  );

  // STRICT ACCOUNT GATE: Completely block M-Ai until user signs in/registers
  if (!user) {
    return (
      <div className="flex min-h-[100dvh] w-full flex-col bg-[#EFEAE2]">
        <header className="flex h-[58px] shrink-0 items-center gap-2 border-b border-slate-200/80 bg-white px-3 text-[#111B21]">
          <button
            type="button"
            onClick={onBack}
            aria-label={tr('Rudi Kijiweni', 'Back to Forum')}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#111B21] transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <MAiOrbitalLogo className="h-8 w-8 shrink-0" />
          <div className="flex items-center gap-1.5">
            <h1 className="truncate font-display text-[17px] font-semibold text-[#111B21]">M-Ai</h1>
            <MAiVerifiedBadge className="h-4 w-4 shrink-0" />
          </div>
        </header>

        <div
          className="flex flex-1 items-center justify-center px-4 py-10"
          style={{
            backgroundColor: '#EFEAE2',
            backgroundImage: buildWhatsAppDoodlePatternUrl(false, 0.11),
            backgroundSize: '240px 240px',
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-7 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#008069]/10 text-[#008069]">
              <Lock className="h-8 w-8" aria-hidden="true" />
            </div>
            <h2
              className="mt-5 font-display text-[21px] font-semibold text-[#111B21]"
              style={{ textWrap: 'balance' }}
            >
              {tr('Ingia au Jisajili Kutumia M-Ai', 'Sign In or Register to Use M-Ai')}
            </h2>
            <p className="mt-2.5 text-[14px] leading-relaxed text-[#54656F]">
              {tr(
                'M-Ai inapatikana kwa wanachama waliosajiliwa pekee. Fungua akaunti au ingia ili kuuliza maswali, kuhariri picha, ku-preview code, na kupata habari za leo.',
                'M-Ai is available only to registered members. Sign in or create an account to chat, edit photos, preview code, and read daily news.'
              )}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#008069] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#016c58]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{tr('Ingia / Jisajili Sasa', 'Sign In / Register')}</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-slate-200 bg-white px-5 text-[13.5px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                {tr('Rudi Kijiweni', 'Back to Forum')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // OWNER / ASSISTANT PERMISSION LOCK SCREEN FOR OTHER MEMBERS
  if (!hasAiAccess && !isAiManager) {
    const isPendingReq = myAiAccessRequest?.status === 'pending';
    const isRejectedReq = myAiAccessRequest?.status === 'rejected';
    return (
      <div className="flex min-h-[100dvh] w-full flex-col bg-[#EFEAE2]">
        <header className="flex h-[58px] shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-3 text-[#111B21]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              aria-label={tr('Rudi Kijiweni', 'Back to Forum')}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#111B21] transition-colors hover:bg-slate-100"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <MAiOrbitalLogo className="h-8 w-8 shrink-0" />
            <div className="flex items-center gap-1.5">
              <h1 className="truncate font-display text-[17px] font-semibold text-[#111B21]">M-Ai</h1>
              <MAiVerifiedBadge className="h-4 w-4 shrink-0" />
            </div>
          </div>
        </header>

        <div
          className="flex flex-1 items-center justify-center px-4 py-8"
          style={{
            backgroundColor: '#EFEAE2',
            backgroundImage: buildWhatsAppDoodlePatternUrl(false, 0.11),
            backgroundSize: '240px 240px',
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-sm sm:p-7">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200">
              <Lock className="h-7 w-7" aria-hidden="true" />
            </div>

            <h2 className="mt-4 font-display text-[20px] font-semibold text-[#111B21]">
              {tr('M-Ai Imefungwa Kwa Muda', 'M-Ai Access Locked')}
            </h2>

            <p className="mt-2 text-[13.5px] leading-relaxed text-[#54656F]">
              {tr(
                'Kipengele cha M-Ai kimefungwa na Mmiliki au Msaidizi kwa wanachama wengine. Omba ruhusa hapa chini ili wakuwashie kwenye jina lako.',
                'M-Ai is currently restricted by the Owner or Official Assistant. Submit a quick request below so they can enable M-Ai for your account.'
              )}
            </p>

            {isPendingReq ? (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-left">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tr('Ombi lako linasubiri idhini', 'Your request is pending review')}</span>
                </div>
                <p className="mt-1.5 text-[12px] text-amber-800">
                  {tr(
                    'Mmiliki au Msaidizi atapokea ombi lako na akiwasha jina lako, M-Ai itafunguka moja kwa moja hapa.',
                    'As soon as the Owner or Assistant turns on M-Ai for your name, this screen unlocks automatically.'
                  )}
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-3 text-left">
                {isRejectedReq && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                    {tr(
                      'Ombi la awali lilikataliwa. Unaweza kuandika maelezo mafupi na kutuma ombi tena.',
                      'Your previous request was declined. You can send another request below.'
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="mai-req-reason" className="block text-xs font-semibold text-[#111B21]">
                    {tr('Sababu au matumizi unayoomba (hiari)', 'Short note / reason (optional)')}
                  </label>
                  <textarea
                    id="mai-req-reason"
                    rows={2}
                    maxLength={220}
                    value={accessReasonDraft}
                    onChange={(e) => setAccessReasonDraft(e.target.value)}
                    placeholder={tr(
                      'Mfano: Naomba kutumia M-Ai kwa masomo na maandalizi ya kazi...',
                      'e.g. Requesting M-Ai for study notes and research...'
                    )}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F7F8FA] px-3 py-2 text-sm text-[#111B21] placeholder:text-slate-400 focus:border-[#008069] focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  disabled={submittingAccessReq}
                  onClick={async () => {
                    if (!onSubmitAiAccessRequest || submittingAccessReq) return;
                    setSubmittingAccessReq(true);
                    try {
                      await onSubmitAiAccessRequest(
                        accessReasonDraft.trim() ||
                          tr('Naomba ruhusa ya kutumia M-Ai.', 'Requesting access to M-Ai.')
                      );
                      setAccessReasonDraft('');
                      onToast?.(
                        tr(
                          'Ombi lako limetumwa kwa Mmiliki na Msaidizi!',
                          'Your request has been sent to the Owner and Assistant!'
                        )
                      );
                    } catch {
                      onToast?.(tr('Imeshindwa kutuma ombi. Jaribu tena.', 'Failed to send request.'), 'error');
                    } finally {
                      setSubmittingAccessReq(false);
                    }
                  }}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#008069] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#016c58] disabled:opacity-60"
                >
                  {submittingAccessReq ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {submittingAccessReq
                      ? tr('Inatuma ombi...', 'Sending request...')
                      : tr('Omba Ruhusa ya Kutumia M-Ai', 'Request M-Ai Access')}
                  </span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onBack}
              className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center rounded-full border border-slate-200 bg-white px-5 text-[13px] font-medium text-[#54656F] hover:bg-slate-50"
            >
              {tr('Rudi Kijiweni', 'Back to Forum')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleShareMAiLink = async () => {
    const shareUrl = getShareableMAiUrl();
    const shareTitle = 'M-Ai · Malosha Forums';
    const shareText = tr(
      'Jaribu M-Ai kwenye Malosha Forums! Jisajili au ingia kuanza kuuliza maswali, ku-preview code, kusoma PDF na kupata habari za leo:',
      'Try M-Ai on Malosha Forums! Sign in or register to ask questions, preview code, analyze PDFs, and get daily news:'
    );
    setMenuOpen(false);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast?.(tr(`Link ya M-Ai imenakiliwa: ${shareUrl}`, `M-Ai link copied: ${shareUrl}`));
    } catch {
      onToast?.(shareUrl);
    }
  };

  const handleStartNewChat = () => {
    // Do NOT abort ongoing background chats — simply switch to a fresh clean chat screen
    stopSpeechPlayback();
    setActiveConvId(null);
    setDraft('');
    setPendingAttachments([]);
    setPosterStudioMsgId(null);
    setDrawerOpen(false);
    setMenuOpen(false);
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
  };

  const handleTogglePin = (convId: string) => {
    setConversations((prev) => {
      const next = sortConversations(
        prev.map((c) => (c.id === convId ? { ...c, pinned: !c.pinned } : c))
      );
      if (uid) {
        saveAiConversations(uid, next);
        const updated = next.find((c) => c.id === convId);
        if (updated) void upsertAiConversationToFirestore(uid, updated);
      }
      return next;
    });
    const target = conversations.find((c) => c.id === convId);
    onToast?.(
      target?.pinned
        ? tr('Mazungumzo yamebanduliwa.', 'Conversation unpinned.')
        : tr('Mazungumzo yamebandikwa juu!', 'Conversation pinned to top!')
    );
    setMenuOpen(false);
  };

  const handleDeleteConversation = (convId: string) => {
    stopBackgroundAiRequest(convId);
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== convId);
      if (uid) {
        saveAiConversations(uid, next);
        void deleteAiConversationFromFirestore(uid, convId);
      }
      if (activeConvId === convId) {
        setActiveConvId(next[0]?.id || null);
      }
      return next;
    });
    setMenuOpen(false);
    onToast?.(tr('Mazungumzo yamefutwa.', 'Conversation deleted.'));
  };

  const handleClearAllConversations = () => {
    pendingConvIds.forEach((id) => stopBackgroundAiRequest(id));
    setConversations([]);
    if (uid) {
      saveAiConversations(uid, []);
      void clearAllAiConversationsInFirestore(uid);
    }
    setActiveConvId(null);
    setPosterStudioMsgId(null);
    setMenuOpen(false);
    setDrawerOpen(false);
    onToast?.(tr('Historia yote ya M-Ai imefutwa.', 'All M-Ai history cleared.'));
  };

  const handleStop = () => {
    if (activeConvId && isSending) {
      stopBackgroundAiRequest(activeConvId);
    }
    if (streamingState) {
      setStreamingState(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setProcessingFile(true);
    const added: MaloshaAiAttachmentMeta[] = [];

    for (const file of files.slice(0, 4)) {
      try {
        if (file.type.startsWith('image/')) {
          const compressed = await readImageAttachment(file, 1024, 0.72);
          added.push({
            kind: 'image',
            name: compressed.name,
            mimeType: compressed.mimeType,
            size: compressed.size,
            previewUrl: compressed.dataUrl,
            base64: compressed.base64,
            ocrText: compressed.ocrText,
            localSummary: compressed.localSummary,
          });
        } else if (file.type.startsWith('audio/')) {
          if (file.size > 4.5 * 1024 * 1024) {
            throw new Error(tr('Faili la sauti lisizidi MB 4.5.', 'Audio file must be under 4.5 MB.'));
          }
          const dataUrl = await readBlobAsDataUrl(file);
          const commaIdx = dataUrl.indexOf(',');
          const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
          added.push({
            kind: 'audio',
            name: file.name,
            mimeType: (file.type || 'audio/mpeg').split(';')[0],
            size: file.size,
            previewUrl: dataUrl,
            base64: b64,
          });
        } else if (
          file.type === 'application/pdf' ||
          file.name.toLowerCase().endsWith('.pdf')
        ) {
          const extracted = await extractTextFromPdfFile(file);
          added.push({
            kind: 'document',
            name: file.name,
            mimeType: 'application/pdf',
            size: file.size,
            extractedText: extracted,
          });
        } else {
          const parsed = await parseMaloshaDocument(file);
          if (parsed.error) {
            throw new Error(parsed.error);
          }
          let extractedText = parsed.text;
          if (parsed.kind === 'spreadsheet' && parsed.table && parsed.table.rows.length > 0) {
            const analysis = analyzeTabularDataset(
              file.name,
              parsed.table.headers,
              parsed.table.rows
            );
            extractedText = [
              analysis.promptSummary,
              '',
              '[SAMPLE ROWS]',
              parsed.text.slice(0, 8000),
              '',
              'Include this verified interactive chart block in your answer so the user can inspect and sort the data:',
              buildChartFenceMarkdown(analysis.chartPayload),
            ].join('\n');
            setSelectedAgentId((curr) => (curr === 'auto' ? 'data_analysis' : curr));
            onToast?.(
              tr(
                `Takwimu za "${file.name}" zimechambuliwa (${analysis.rowCount} mistari, outliers ${analysis.totalOutliers}).`,
                `Profiled "${file.name}" (${analysis.rowCount} rows, ${analysis.totalOutliers} outliers).`
              )
            );
          }
          added.push({
            kind: 'document',
            name: file.name,
            mimeType: file.type || 'text/plain',
            size: file.size,
            extractedText: extractedText.slice(0, 20000),
          });
        }
      } catch (err) {
        onToast?.(
          err instanceof Error
            ? err.message
            : tr(`Imeshindikana kusoma "${file.name}".`, `Failed to read "${file.name}".`),
          'error'
        );
      }
    }

    if (added.length > 0) {
      setPendingAttachments((prev) => [...prev, ...added].slice(0, 4));
      onToast?.(
        tr(`${added.length} faili limeambatanishwa.`, `${added.length} file(s) attached.`)
      );
    }
    setProcessingFile(false);
  };

  const dispatchMessage = async (
    text: string,
    targetConvId: string | null,
    historyBase: MaloshaAiMessage[],
    attachmentsToSend: MaloshaAiAttachmentMeta[] = [],
    appendUserMessage = true
  ) => {
    const clean = text.trim();
    if (!uid || !user || (!clean && attachmentsToSend.length === 0)) return;
    if (targetConvId && isAiConvPending(targetConvId)) return;
    setStreamingState(null);

    let convId = targetConvId;
    let convTitle = '';
    let nextHistory = historyBase;

    const hasOnlyAudio = attachmentsToSend.length > 0 && attachmentsToSend.every((a) => a.kind === 'audio');
    const displayText =
      clean ||
      (hasOnlyAudio
        ? tr(
            `Ujumbe wa sauti (${attachmentsToSend.map((a) => formatVoiceDuration(a.durationSec || 0)).join(', ')})`,
            `Voice Note (${attachmentsToSend.map((a) => formatVoiceDuration(a.durationSec || 0)).join(', ')})`
          )
        : tr(
            `Soma na uchambue picha/faili: ${attachmentsToSend.map((a) => a.name).join(', ')}`,
            `Read and analyze: ${attachmentsToSend.map((a) => a.name).join(', ')}`
          ));

    if (!convId) {
      const fresh = createAiConversation(deriveConversationTitle(displayText));
      convId = fresh.id;
      convTitle = fresh.title;
      const userMsg = createAiMessage('user', displayText, {
        attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
      });
      fresh.messages = [userMsg];
      fresh.updatedAt = userMsg.createdAt;
      nextHistory = [];
      const nextList = sortConversations([fresh, ...loadAiConversations(uid)]);
      saveAiConversations(uid, nextList);
      void upsertAiConversationToFirestore(uid, fresh, true);
      setConversations(nextList);
      setActiveConvId(convId);
    } else if (appendUserMessage) {
      const userMsg = createAiMessage('user', displayText, {
        attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
      });
      const currentList = loadAiConversations(uid);
      const nextList = sortConversations(
        currentList.map((c) => {
          if (c.id !== convId) return c;
          const isFirst = c.messages.length === 0;
          const nextTitle = isFirst ? deriveConversationTitle(displayText) : c.title;
          convTitle = nextTitle;
          return {
            ...c,
            title: nextTitle,
            messages: [...c.messages, userMsg],
            updatedAt: userMsg.createdAt,
          };
        })
      );
      saveAiConversations(uid, nextList);
      const updatedConv = nextList.find((c) => c.id === convId);
      if (updatedConv) void upsertAiConversationToFirestore(uid, updatedConv);
      setConversations(nextList);
    } else {
      convTitle =
        loadAiConversations(uid).find((c) => c.id === convId)?.title ||
        deriveConversationTitle(displayText);
    }

    setDraft('');
    setPendingAttachments([]);

    const hasSpreadsheet = attachmentsToSend.some((a) =>
      /\.(csv|tsv|xlsx)$/i.test(a.name || '')
    );
    const effectiveAgentId: MaloshaAiAgentId =
      selectedAgentId === 'auto'
        ? inferAgentFromPrompt(clean, hasSpreadsheet)
        : selectedAgentId;

    startBackgroundAiRequest({
      uid,
      convId,
      convTitle,
      message: clean,
      history: nextHistory,
      attachments: attachmentsToSend,
      user,
      userDisplayName,
      responseMode,
      agentId: effectiveAgentId,
      isPosterIntent: detectPosterIntent(clean),
    });
  };

  const handleRenameSubmit = (convId: string) => {
    const clean = renamingTitle.trim();
    if (clean) {
      const updated = renameAiConversation(uid, convId, clean);
      setConversations(updated);
      onToast?.(tr('Jina la mazungumzo limebadilishwa.', 'Conversation renamed.'));
    }
    setRenamingConvId(null);
    setRenamingTitle('');
  };

  const handleSaveEditedUserMessage = (msgId: string) => {
    if (!activeConversation || isSending) return;
    const clean = editingMsgText.trim();
    if (!clean) return;
    const msgs = activeConversation.messages;
    const targetIdx = msgs.findIndex((m) => m.id === msgId);
    if (targetIdx < 0) return;
    const target = msgs[targetIdx];
    const priorHistory = msgs.slice(0, targetIdx);
    const updatedUserMsg: MaloshaAiMessage = {
      ...target,
      content: clean,
    };
    const nextMessages = [...priorHistory, updatedUserMsg];
    setConversations((prev) => {
      const next = prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, messages: nextMessages, updatedAt: Date.now() }
          : c
      );
      if (uid) {
        saveAiConversations(uid, next);
        const saved = next.find((c) => c.id === activeConversation.id);
        if (saved) void upsertAiConversationToFirestore(uid, saved);
      }
      return next;
    });
    setEditingMsgId(null);
    setEditingMsgText('');
    void dispatchMessage(
      clean,
      activeConversation.id,
      priorHistory,
      target.attachments || [],
      false
    );
  };

  const handleRegenerateFromAssistant = (assistantMsgId: string) => {
    if (!activeConversation || isSending) return;
    const msgs = activeConversation.messages;
    const aiIdx = msgs.findIndex((m) => m.id === assistantMsgId);
    if (aiIdx < 0) return;
    let userIdx = -1;
    for (let i = aiIdx - 1; i >= 0; i -= 1) {
      if (msgs[i].role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx < 0) return;
    const promptMsg = msgs[userIdx];
    const priorHistory = msgs.slice(0, userIdx);

    setConversations((prev) => {
      const next = prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, messages: msgs.slice(0, userIdx + 1) }
          : c
      );
      if (uid) {
        saveAiConversations(uid, next);
        const trimmed = next.find((c) => c.id === activeConversation.id);
        if (trimmed) void upsertAiConversationToFirestore(uid, trimmed);
      }
      return next;
    });
    void dispatchMessage(
      promptMsg.content,
      activeConversation.id,
      priorHistory,
      promptMsg.attachments || [],
      false
    );
  };

  const handleRegenerateLast = () => {
    if (!activeConversation || isSending) return;
    const msgs = activeConversation.messages;
    let lastUserIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      if (msgs[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx < 0) return;
    const lastUser = msgs[lastUserIdx];
    const priorHistory = msgs.slice(0, lastUserIdx);

    setConversations((prev) => {
      const next = prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, messages: msgs.slice(0, lastUserIdx + 1) }
          : c
      );
      if (uid) {
        saveAiConversations(uid, next);
        const trimmed = next.find((c) => c.id === activeConversation.id);
        if (trimmed) void upsertAiConversationToFirestore(uid, trimmed);
      }
      return next;
    });
    void dispatchMessage(
      lastUser.content,
      activeConversation.id,
      priorHistory,
      lastUser.attachments || [],
      false
    );
  };

  const handleCopyMessage = async (msg: MaloshaAiMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      onToast?.(tr('Jibu limenakiliwa.', 'Response copied.'));
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onToast?.(tr('Imeshindikana kunakili.', 'Copy failed.'), 'error');
    }
  };

  const handleCopyPlainMessage = async (msg: MaloshaAiMessage) => {
    try {
      const plain = stripMarkdownToPlainText(msg.content);
      await navigator.clipboard.writeText(plain || msg.content);
      setCopiedId(msg.id);
      onToast?.(tr('Maandishi safi yamenakiliwa.', 'Plain text copied.'));
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onToast?.(tr('Imeshindikana kunakili.', 'Copy failed.'), 'error');
    }
  };

  const handleToggleSpeakMessage = async (msg: MaloshaAiMessage) => {
    const spokenText = stripMarkdownToPlainText(msg.content)
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 8000);
    if (!spokenText) return;
    const detectedLang = detectSpokenLanguageClient(
      spokenText,
      lang === 'en' ? 'en' : 'sw'
    );
    await toggleSpeak(msg.id, spokenText, detectedLang);
  };

  const stopVoiceNoteRecording = (action: 'attach' | 'send' | 'cancel') => {
    voiceActionRef.current = action;
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        cleanupVoiceResources();
        setIsListeningVoice(false);
        setVoiceRecordSec(0);
      }
    } else {
      cleanupVoiceResources();
      setIsListeningVoice(false);
      setVoiceRecordSec(0);
    }
  };

  const handleToggleVoiceDictation = async () => {
    if (isListeningVoice) {
      stopVoiceNoteRecording('attach');
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      // Fallback to browser SpeechRecognition only when MediaRecorder is unavailable
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      };
      const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!RecCtor) {
        onToast?.(
          tr(
            'Kivinjari hiki hakiruhusu kurekodi sauti moja kwa moja. Tumia aikoni ya kiambatisho kupakia faili la sauti.',
            'Voice recording is unavailable here. Use the attach icon to upload an audio file.'
          ),
          'error'
        );
        return;
      }
      try {
        const rec = new RecCtor();
        rec.lang = lang === 'sw' ? 'sw-KE' : 'en-US';
        rec.continuous = false;
        rec.interimResults = false;
        rec.onresult = (event) => {
          const res = event.results?.[event.resultIndex || 0];
          const transcript = (res?.[0]?.transcript || '').trim();
          if (transcript) {
            setDraft((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
          }
        };
        rec.onerror = () => setIsListeningVoice(false);
        rec.onend = () => {
          setIsListeningVoice(false);
          speechRecRef.current = null;
        };
        speechRecRef.current = rec;
        setIsListeningVoice(true);
        rec.start();
      } catch {
        setIsListeningVoice(false);
        onToast?.(tr('Imeshindikana kuwasha maikrofoni.', 'Could not start microphone.'), 'error');
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ];
      const chosenMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || ''
          : '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      voiceActionRef.current = 'attach';
      voiceStartMsRef.current = Date.now();
      setVoiceRecordSec(0);
      setIsListeningVoice(true);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const action = voiceActionRef.current;
        const durationSec = Math.max(1, Math.round((Date.now() - voiceStartMsRef.current) / 1000));
        const rawChunks = [...audioChunksRef.current];
        const mime = (recorder.mimeType || chosenMime || 'audio/webm').split(';')[0].trim();
        cleanupVoiceResources();
        setIsListeningVoice(false);
        setVoiceRecordSec(0);

        if (action === 'cancel' || rawChunks.length === 0) return;

        const blob = new Blob(rawChunks, { type: mime });
        if (blob.size < 400) {
          onToast?.(
            tr('Voice Note ilikuwa fupi mno. Bonyeza mic kisha zungumza.', 'Voice note was too short.'),
            'error'
          );
          return;
        }
        if (blob.size > 4.5 * 1024 * 1024) {
          onToast?.(tr('Voice Note ni ndefu sana (zaidi ya MB 4.5).', 'Voice note exceeds 4.5 MB.'), 'error');
          return;
        }

        try {
          const dataUrl = await readBlobAsDataUrl(blob);
          const commaIdx = dataUrl.indexOf(',');
          const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
          const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
          const audioMeta: MaloshaAiAttachmentMeta = {
            kind: 'audio',
            name: `Voice Note (${formatVoiceDuration(durationSec)}).${ext}`,
            mimeType: mime,
            size: blob.size,
            previewUrl: dataUrl,
            base64: b64,
            durationSec,
          };

          if (action === 'send') {
            const currentDraft = textareaRef.current?.value ?? '';
            const currentConv = activeConvIdRef.current;
            const currentConvMsgs =
              (currentConv && conversations.find((c) => c.id === currentConv)?.messages) || [];
            void dispatchMessage(currentDraft, currentConv, currentConvMsgs, [audioMeta], true);
          } else {
            setPendingAttachments((prev) => [...prev, audioMeta].slice(0, 4));
            onToast?.(
              tr('Voice Note imeandaliwa! Bonyeza kitufe cha kutuma.', 'Voice note attached! Tap send.')
            );
          }
        } catch {
          onToast?.(tr('Imeshindikana kuhifadhi Voice Note.', 'Failed to process voice note.'), 'error');
        }
      };

      recorder.start(250);
      voiceTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - voiceStartMsRef.current) / 1000);
        setVoiceRecordSec(elapsed);
        if (elapsed >= 180) {
          stopVoiceNoteRecording('attach');
        }
      }, 250);
    } catch (err) {
      cleanupVoiceResources();
      setIsListeningVoice(false);
      setVoiceRecordSec(0);
      const errName = err instanceof Error ? err.name : '';
      onToast?.(
        errName === 'NotAllowedError' || errName === 'SecurityError'
          ? tr(
              'Ruhusa ya maikrofoni imezuiwa kwenye kivinjari. Washa ruhusa ya mic kisha jaribu tena.',
              'Microphone permission was denied. Please allow mic access and try again.'
            )
          : tr(
              'Maikrofoni haikupatikana au imezuiwa. Unaweza pia kupakia faili la sauti kupitia aikoni ya kiambatisho.',
              'Microphone unavailable. You can also attach an audio file via the paperclip button.'
            ),
        'error'
      );
    }
  };

  const handleExportPdf = async (msg: MaloshaAiMessage) => {
    try {
      await exportAiResponseToPdf(msg.content);
      onToast?.(tr('PDF imepakuliwa!', 'PDF downloaded!'));
    } catch {
      onToast?.(tr('Imeshindikana kutengeneza PDF.', 'Failed to export PDF.'), 'error');
    }
  };

  const handleExportExcel = (msg: MaloshaAiMessage) => {
    try {
      exportAiResponseToExcel(msg.content, activeConversation?.title || 'M-Ai Notes');
      onToast?.(tr('Faili la Excel limepakuliwa!', 'Excel file downloaded!'));
    } catch {
      onToast?.(tr('Imeshindikana kutengeneza Excel.', 'Failed to export Excel.'), 'error');
    }
  };

  const handleExportCsv = (msg: MaloshaAiMessage) => {
    try {
      exportAiResponseToCsv(msg.content, activeConversation?.title || 'M-Ai Notes');
      onToast?.(tr('Faili la CSV limepakuliwa!', 'CSV file downloaded!'));
    } catch {
      onToast?.(tr('Imeshindikana kutengeneza CSV.', 'Failed to export CSV.'), 'error');
    }
  };

  const handleSaveReplyToSlideDraft = (msg: MaloshaAiMessage) => {
    if (!uid) return;
    try {
      const storageKey = `malosha_mchart_note_draft_v1_${uid}`;
      const existingRaw = window.localStorage.getItem(storageKey);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
      const titleSuggestion = activeConversation?.title || tr('Slide Kutoka M-Ai', 'Slide From M-Ai');
      const prevBody = typeof existing.rawText === 'string' ? existing.rawText.trim() : '';
      const nextBody = prevBody ? `${prevBody}\n\n${msg.content}` : msg.content;
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          ...existing,
          title: typeof existing.title === 'string' && existing.title.trim() ? existing.title : titleSuggestion,
          rawText: nextBody,
        })
      );
      onToast?.(
        tr(
          'Imewekwa kwenye rasimu ya Slide! Fungua Mchat → Slide kuitumia.',
          'Saved to Slide draft! Open Mchat → Slide to continue editing.'
        )
      );
    } catch {
      onToast?.(tr('Imeshindikana kuhifadhi rasimu.', 'Failed to save draft.'), 'error');
    }
  };

  const handleSaveReplyToDiaryDraft = (msg: MaloshaAiMessage) => {
    if (!uid) return;
    try {
      const storageKey = `malosha_mchart_diary_draft_v1_${uid}`;
      const existingRaw = window.localStorage.getItem(storageKey);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
      const titleSuggestion = activeConversation?.title || tr('Kumbukumbu ya M-Ai', 'M-Ai Note');
      const prevBody =
        typeof existing.body === 'string'
          ? existing.body.trim()
          : typeof existing.rawBody === 'string'
            ? existing.rawBody.trim()
            : '';
      const nextBody = prevBody ? `${prevBody}\n\n${msg.content}` : msg.content;
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          ...existing,
          title: typeof existing.title === 'string' && existing.title.trim() ? existing.title : titleSuggestion,
          body: nextBody,
        })
      );
      onToast?.(
        tr(
          'Imewekwa kwenye rasimu ya Dayari! Fungua Mchat → Dayari kuitumia.',
          'Saved to Diary draft! Open Mchat → Diary to edit or save.'
        )
      );
    } catch {
      onToast?.(tr('Imeshindikana kuhifadhi rasimu.', 'Failed to save draft.'), 'error');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void dispatchMessage(draft, activeConvId, messages, pendingAttachments, true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      const isNarrow = typeof window !== 'undefined' && window.innerWidth < 768;
      if (!isNarrow) {
        e.preventDefault();
        void dispatchMessage(draft, activeConvId, messages, pendingAttachments, true);
      }
    }
  };

  const renderConversationRow = (conv: MaloshaAiConversation) => {
    const selected = conv.id === activeConvId;
    return (
      <li key={conv.id} className="group relative flex items-center">
        <button
          type="button"
          onClick={() => {
            setActiveConvId(conv.id);
            setPosterStudioMsgId(null);
            setDrawerOpen(false);
          }}
          className={`flex min-h-[44px] w-full flex-col items-start rounded-xl px-3 py-2 pr-16 text-left transition-colors ${
            selected
              ? 'bg-[#075E54]/10 text-[#0E2640]'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <span className="flex w-full items-center gap-1.5">
            {conv.pinned && (
              <Pin className="h-3 w-3 shrink-0 fill-[#075E54] text-[#075E54]" aria-hidden="true" />
            )}
            {pendingConvIds.includes(conv.id) && (
              <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#075E54]" aria-hidden="true" />
            )}
            {renamingConvId === conv.id ? (
              <input
                type="text"
                autoFocus
                value={renamingTitle}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setRenamingTitle(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') handleRenameSubmit(conv.id);
                  if (e.key === 'Escape') {
                    setRenamingConvId(null);
                    setRenamingTitle('');
                  }
                }}
                onBlur={() => handleRenameSubmit(conv.id)}
                className="w-full rounded border border-teal-500 bg-white px-1.5 py-0.5 text-[12.5px] font-medium text-slate-900 focus:outline-none"
              />
            ) : (
              <span className="truncate text-[13px] font-medium">{conv.title}</span>
            )}
          </span>
          <span className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {pendingConvIds.includes(conv.id)
              ? tr('Inajibu chinichini…', 'Thinking in background…')
              : `${formatConvDate(conv.updatedAt)} · ${conv.messages.length} ${tr('ujumbe', 'msgs')}`}
          </span>
        </button>

        <div className="absolute right-1 flex items-center gap-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setRenamingConvId(conv.id);
              setRenamingTitle(conv.title);
            }}
            aria-label={tr('Badilisha jina', 'Rename chat')}
            title={tr('Badilisha jina', 'Rename')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 opacity-100 transition-colors hover:bg-slate-200 hover:text-[#075E54] lg:opacity-0 lg:group-hover:opacity-100"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleTogglePin(conv.id)}
            aria-label={conv.pinned ? tr('Bandua mazungumzo', 'Unpin chat') : tr('Bandika juu', 'Pin chat')}
            title={conv.pinned ? tr('Bandua', 'Unpin') : tr('Bandika juu', 'Pin')}
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              conv.pinned
                ? 'text-[#075E54] hover:bg-emerald-50'
                : 'text-slate-400 opacity-100 hover:bg-slate-200 hover:text-[#075E54] lg:opacity-0 lg:group-hover:opacity-100'
            }`}
          >
            {conv.pinned ? (
              <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Pin className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => handleDeleteConversation(conv.id)}
            aria-label={tr('Futa mazungumzo', 'Delete conversation')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 opacity-100 transition-colors hover:bg-red-50 hover:text-red-600 lg:opacity-0 lg:group-hover:opacity-100"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </li>
    );
  };

  const historySidebarContent = (
    <div
      className={`flex h-full flex-col ${
        activeMAiTheme.isDark ? 'bg-[#111B21] text-slate-100' : 'bg-white text-slate-900'
      }`}
    >
      <div
        className={`flex h-[56px] shrink-0 items-center justify-between border-b px-4 ${
          activeMAiTheme.isDark ? 'border-white/10' : 'border-slate-200'
        }`}
      >
        <span
          className={`text-sm font-semibold ${
            activeMAiTheme.isDark ? 'text-slate-100' : 'text-[#0E2640]'
          }`}
        >
          {tr('Historia ya Mazungumzo', 'Conversations')}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleStartNewChat}
            aria-label={tr('Mazungumzo mapya', 'New chat')}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#075E54] transition-colors hover:bg-emerald-50"
          >
            <MessageSquarePlus className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label={tr('Funga', 'Close')}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 lg:hidden"
          >
            <X className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="shrink-0 border-b border-slate-100 px-3 py-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder={tr('Tafuta mazungumzo…', 'Search chats…')}
            aria-label={tr('Tafuta historia ya M-Ai', 'Search M-Ai history')}
            className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-7 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#075E54] focus:bg-white focus:outline-none"
          />
          {historySearch && (
            <button
              type="button"
              onClick={() => setHistorySearch('')}
              aria-label={tr('Futa utafutaji', 'Clear search')}
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2">
        {sortedConversations.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs leading-relaxed text-slate-500">
              {tr('Bado hakuna mazungumzo.', 'No conversations yet.')}
            </p>
          </div>
        ) : filteredHistoryConversations.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs leading-relaxed text-slate-500">
              {tr('Hakuna mazungumzo yanayolingana.', 'No matching conversations.')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pinnedConversations.length > 0 && (
              <div>
                <p className="px-3 pb-1 text-[11px] font-semibold text-[#075E54]">
                  {tr('Zilizobandikwa', 'Pinned')}
                </p>
                <ul className="space-y-1">{pinnedConversations.map(renderConversationRow)}</ul>
              </div>
            )}
            {regularConversations.length > 0 && (
              <div>
                {pinnedConversations.length > 0 && (
                  <p className="px-3 pb-1 text-[11px] font-semibold text-slate-500">
                    {tr('Za Hivi Karibuni', 'Recent')}
                  </p>
                )}
                <ul className="space-y-1">{regularConversations.map(renderConversationRow)}</ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const effectiveDoodleOpacity =
    doodleLevel === 'none'
      ? 0
      : doodleLevel === 'medium'
        ? Math.min(0.22, Math.max(0.16, activeMAiTheme.doodleOpacity * 1.7))
        : activeMAiTheme.doodleOpacity;

  const whatsappWallpaperStyle: React.CSSProperties = customWallpaper?.dataUrl
    ? {
        backgroundColor: customWallpaper.isDarkBackdrop ? '#0B141A' : '#EFEAE2',
        backgroundImage: `linear-gradient(${
          customWallpaper.isDarkBackdrop
            ? `rgba(11, 20, 26, ${customWallpaper.dimOpacity})`
            : `rgba(239, 234, 226, ${customWallpaper.dimOpacity})`
        }, ${
          customWallpaper.isDarkBackdrop
            ? `rgba(11, 20, 26, ${customWallpaper.dimOpacity})`
            : `rgba(239, 234, 226, ${customWallpaper.dimOpacity})`
        }), url("${customWallpaper.dataUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }
    : {
        backgroundColor: activeMAiTheme.isDark ? '#0B141A' : activeMAiTheme.canvasBackground,
        backgroundImage:
          effectiveDoodleOpacity > 0
            ? activeMAiTheme.canvasBackground.includes('gradient')
              ? `${buildWhatsAppDoodlePatternUrl(activeMAiTheme.isDark, effectiveDoodleOpacity)}, ${activeMAiTheme.canvasBackground}`
              : buildWhatsAppDoodlePatternUrl(activeMAiTheme.isDark, effectiveDoodleOpacity)
            : activeMAiTheme.canvasBackground.includes('gradient')
              ? activeMAiTheme.canvasBackground
              : undefined,
        backgroundSize:
          effectiveDoodleOpacity > 0
            ? activeMAiTheme.canvasBackground.includes('gradient')
              ? '240px 240px, cover'
              : '240px 240px'
            : undefined,
      };

  return (
    <div
      className="flex h-[100dvh] w-full overflow-hidden"
      style={{ background: activeMAiTheme.canvasBackground }}
    >
      {/* Desktop sidebar */}
      <aside className="hidden w-[276px] shrink-0 border-r border-slate-200 lg:block">
        {historySidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label={tr('Funga historia', 'Close history')}
            onClick={() => setDrawerOpen(false)}
            className="flex-1 bg-slate-900/45 backdrop-blur-[1px]"
          />
          <div className="absolute inset-y-0 left-0 w-[84vw] max-w-[300px] shadow-2xl">
            {historySidebarContent}
          </div>
        </div>
      )}

      <div className="relative flex min-w-0 flex-1 flex-col" style={whatsappWallpaperStyle}>
        {/* Clean WhatsApp Meta AI Header */}
        <header
          className={`flex h-[58px] shrink-0 items-center justify-between gap-1 border-b px-1.5 sm:gap-2 sm:px-3 ${
            activeMAiTheme.isDark
              ? 'border-white/10 bg-[#111B21] text-white'
              : 'border-slate-200/85 bg-white text-[#111B21]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={onBack}
              aria-label={tr('Rudi Kijiweni', 'Back to Forum')}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                activeMAiTheme.isDark ? 'text-white hover:bg-white/10' : 'text-[#111B21] hover:bg-slate-100'
              }`}
            >
              <ArrowLeft className="h-[21px] w-[21px]" aria-hidden="true" />
            </button>

            <div className="flex min-w-0 items-center gap-2.5">
              <MAiOrbitalLogo className="h-[34px] w-[34px] shrink-0" />
              <div className="flex min-w-0 items-center gap-1.5">
                <h1
                  className={`truncate font-display text-[17px] font-semibold tracking-tight ${
                    activeMAiTheme.isDark ? 'text-white' : 'text-[#111B21]'
                  }`}
                >
                  M-Ai
                </h1>
                <MAiVerifiedBadge className="h-[16px] w-[16px] shrink-0" />
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            {isAiManager && onOpenAiAccessManager && (
              <button
                type="button"
                onClick={onOpenAiAccessManager}
                title={
                  aiAccessLockedGlobally
                    ? tr('M-Ai Imefungwa · Bonyeza Kudhibiti Wanachama', 'M-Ai Locked · Tap to Manage Members')
                    : tr('Dhibiti Ruhusa za M-Ai', 'Manage M-Ai Access')
                }
                aria-label={tr('Dhibiti Ruhusa za M-Ai', 'Manage M-Ai Access')}
                className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition-colors ${
                  aiAccessLockedGlobally
                    ? activeMAiTheme.isDark
                      ? 'bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                      : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100'
                    : activeMAiTheme.isDark
                      ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : 'bg-emerald-50 text-[#008069] ring-1 ring-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {aiAccessLockedGlobally ? tr('Ruhusa', 'Access') : tr('Wazi', 'Open')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMemoryPanelOpen(false);
                setThemeDrawerOpen((v) => !v);
              }}
              aria-label={tr('Badili Mandhari & Picha ya Nyuma', 'Change Theme & Background Photo')}
              title={tr('Mandhari & Picha', 'Themes & Photo')}
              className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                themeDrawerOpen
                  ? 'bg-[#008069]/12 text-[#008069]'
                  : activeMAiTheme.isDark
                    ? 'text-white hover:bg-white/10'
                    : 'text-[#54656F] hover:bg-slate-100'
              }`}
            >
              <Palette className="h-[19px] w-[19px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleStartNewChat}
              aria-label={tr('Mazungumzo mapya', 'New chat')}
              title={tr('Mazungumzo mapya', 'New chat')}
              className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                activeMAiTheme.isDark ? 'text-white hover:bg-white/10' : 'text-[#111B21] hover:bg-slate-100'
              }`}
            >
              <NewLockedChatIcon className="h-[22px] w-[22px]" />
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={tr('Historia ya mazungumzo', 'Conversation history')}
              title={tr('Historia', 'History')}
              className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors lg:hidden ${
                activeMAiTheme.isDark ? 'text-white hover:bg-white/10' : 'text-[#54656F] hover:bg-slate-100'
              }`}
            >
              <History className="h-[19px] w-[19px]" aria-hidden="true" />
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label={tr('Chaguo zaidi', 'More options')}
                aria-expanded={menuOpen}
                className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                  activeMAiTheme.isDark ? 'text-white hover:bg-white/10' : 'text-[#111B21] hover:bg-slate-100'
                }`}
              >
                <MoreVertical className="h-[20px] w-[20px]" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full z-40 mt-1.5 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 text-[#111B21] shadow-xl">
                  {isAiManager && onOpenAiAccessManager && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAiAccessManager();
                      }}
                      className="flex min-h-[42px] w-full items-center gap-2.5 bg-amber-50/60 px-3.5 text-left text-[13px] font-semibold text-amber-900 hover:bg-amber-100/70"
                    >
                      <UserCheck className="h-4 w-4 text-amber-700" aria-hidden="true" />
                      <span>{tr('Dhibiti Ruhusa za M-Ai (Wanachama)', 'Manage M-Ai Member Access')}</span>
                    </button>
                  )}

                  {isAiManager && user && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setKnowledgeTrainerOpen(true);
                        }}
                        className="flex min-h-[42px] w-full items-center gap-2.5 bg-emerald-50/60 px-3.5 text-left text-[13px] font-semibold text-emerald-900 hover:bg-emerald-100/70"
                      >
                        <BookOpen className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                        <span>{tr('Kujifunza AI (Maarifa)', 'Train M-Ai (Knowledge)')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setResearchStudioOpen(true);
                        }}
                        className="flex min-h-[42px] w-full items-center gap-2.5 bg-teal-50/60 px-3.5 text-left text-[13px] font-semibold text-teal-900 hover:bg-teal-100/70"
                      >
                        <FileText className="h-4 w-4 text-teal-700" aria-hidden="true" />
                        <span>{tr('Utafiti wa AI (Ripoti & PDF)', 'AI Research Studio (PDF)')}</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setThemeDrawerOpen(false);
                      setMemoryPanelOpen((v) => !v);
                      setUserMemory(loadAiUserMemory(uid));
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                  >
                    <Brain className="h-4 w-4 text-[#008069]" aria-hidden="true" />
                    <span>{tr('Kumbukumbu ya M-Ai (Memory)', 'M-Ai Memory')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setMemoryPanelOpen(false);
                      setThemeDrawerOpen((v) => !v);
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                  >
                    <Palette className="h-4 w-4 text-[#008069]" aria-hidden="true" />
                    <span>{tr('Badili Mandhari (Themes)', 'Change M-Ai Theme')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareMAiLink()}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                  >
                    <Share2 className="h-4 w-4 text-[#008069]" aria-hidden="true" />
                    <span>{tr('Shiriki / Nakili Link ya M-Ai', 'Share / Copy M-Ai Link')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openStudio('editor')}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-[#008069]" aria-hidden="true" />
                    <span>{tr('M-Ai Studio (Picha/Katuni)', 'M-Ai Visual Studio')}</span>
                  </button>

                  {onOpenAccountSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAccountSettings();
                      }}
                      className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                    >
                      <SlidersHorizontal className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
                      <span>{tr('Vipengele & Akaunti', 'Modules & Account')}</span>
                    </button>
                  )}

                  {activeConversation && (
                    <button
                      type="button"
                      onClick={() => handleTogglePin(activeConversation.id)}
                      className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                    >
                      {activeConversation.pinned ? (
                        <PinOff className="h-4 w-4 text-[#008069]" aria-hidden="true" />
                      ) : (
                        <Pin className="h-4 w-4 text-[#008069]" aria-hidden="true" />
                      )}
                      <span>
                        {activeConversation.pinned
                          ? tr('Bandua mazungumzo haya', 'Unpin this chat')
                          : tr('Bandika juu mazungumzo', 'Pin this chat')}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void refreshHealth();
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                  >
                    {checkingHealth ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#008069]" aria-hidden="true" />
                    ) : health?.online === false ? (
                      <WifiOff className="h-4 w-4 text-rose-600" aria-hidden="true" />
                    ) : (
                      <Wifi className="h-4 w-4 text-[#008069]" aria-hidden="true" />
                    )}
                    <span>{tr('Kagua hali ya mtandao', 'Check connection')}</span>
                  </button>

                  {activeConversation && (
                    <button
                      type="button"
                      onClick={() => handleDeleteConversation(activeConversation.id)}
                      className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Trash2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      <span>{tr('Futa mazungumzo haya', 'Delete this chat')}</span>
                    </button>
                  )}

                  {conversations.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllConversations}
                      className="flex min-h-[42px] w-full items-center gap-2.5 border-t border-slate-100 px-3.5 text-left text-[13px] font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>{tr('Futa historia yote', 'Clear all history')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Inline M-Ai Theme & Personal Wallpaper Strip */}
        {themeDrawerOpen && (
          <div
            className={`shrink-0 border-b px-3 py-2.5 transition-colors sm:px-5 ${
              activeMAiTheme.isDark
                ? 'border-white/10 bg-[#111B21]/95 text-slate-100'
                : 'border-slate-200 bg-white/95 text-slate-800'
            }`}
          >
            <input
              ref={wallpaperInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleUploadCustomWallpaper(e)}
            />
            <div className="flex items-center justify-between gap-2 pb-2">
              <div className="flex min-w-0 items-center gap-2">
                <Palette className="h-4 w-4 shrink-0 text-[#00A884]" aria-hidden="true" />
                <span className="truncate text-xs font-bold">
                  {tr('Mandhari & Picha ya Nyuma ya M-Ai', 'M-Ai Theme & Custom Background')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setThemeDrawerOpen(false)}
                aria-label={tr('Funga mandhari', 'Close theme picker')}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                  activeMAiTheme.isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-500'
                }`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {MAI_THEMES.map((preset) => {
                const selected = !customWallpaper && preset.id === activeMAiTheme.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectMAiTheme(preset.id)}
                    className={`flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all ${
                      selected
                        ? 'border-[#00A884] ring-1 ring-[#00A884] bg-emerald-500/10'
                        : activeMAiTheme.isDark
                          ? 'border-white/15 bg-white/5 hover:border-white/30'
                          : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-black/15 shadow-2xs"
                      style={{ background: preset.canvasBackground }}
                    >
                      {selected && (
                        <Check
                          className={`h-3.5 w-3.5 ${preset.isDark ? 'text-emerald-300' : 'text-[#008069]'}`}
                          strokeWidth={3}
                        />
                      )}
                    </span>
                    <span className="leading-tight whitespace-nowrap">
                      <span className="block text-[11.5px] font-semibold">
                        {tr(preset.nameSw, preset.nameEn)}
                      </span>
                      <span
                        className={`block text-[10px] ${
                          activeMAiTheme.isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {preset.isDark ? tr('Giza', 'Dark') : tr('Nuru', 'Light')}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              className={`flex flex-wrap items-center justify-between gap-2 border-t pt-2 ${
                activeMAiTheme.isDark ? 'border-white/10' : 'border-slate-100'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => wallpaperInputRef.current?.click()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#008069] px-3 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#016b58]"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {customWallpaper
                      ? tr('Badili Picha Binafsi', 'Change Photo')
                      : tr('Weka Picha Binafsi', 'Upload Photo')}
                  </span>
                </button>

                {customWallpaper ? (
                  <>
                    <img
                      src={customWallpaper.dataUrl}
                      alt={tr('Picha ya nyuma', 'Custom wallpaper')}
                      className="h-8 w-8 rounded-md border border-slate-300 object-cover"
                    />
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-medium opacity-75">
                        {tr('Ufifishaji:', 'Fade:')}
                      </span>
                      {[
                        { label: tr('Angavu', 'Clear'), val: 0.14 },
                        { label: tr('Fifivu', 'Soft'), val: 0.35 },
                        { label: tr('Zito', 'Deep'), val: 0.62 },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => handleUpdateWallpaperSettings({ dimOpacity: opt.val })}
                          className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                            Math.abs(customWallpaper.dimOpacity - opt.val) < 0.08
                              ? 'bg-[#008069] text-white'
                              : activeMAiTheme.isDark
                                ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateWallpaperSettings({
                            isDarkBackdrop: !customWallpaper.isDarkBackdrop,
                          })
                        }
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                          activeMAiTheme.isDark
                            ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {customWallpaper.isDarkBackdrop ? tr('Modi: Giza', 'Dark') : tr('Modi: Nuru', 'Light')}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearCustomWallpaper}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tr('Ondoa Picha', 'Remove Photo')}</span>
                    </button>
                  </>
                ) : (
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium opacity-75">
                      {tr('Michoro ya nyuma:', 'Pattern:')}
                    </span>
                    {(
                      [
                        { id: 'faint', label: tr('Fifivu (Mbali)', 'Faint') },
                        { id: 'medium', label: tr('Kawaida', 'Medium') },
                        { id: 'none', label: tr('Zima', 'Off') },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectDoodleLevel(opt.id)}
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                          doodleLevel === opt.id
                            ? 'bg-[#008069] text-white'
                            : activeMAiTheme.isDark
                              ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Inline Cross-Chat Memory Panel */}
        {memoryPanelOpen && (
          <div
            className={`shrink-0 border-b px-3 py-3 transition-colors sm:px-5 ${
              activeMAiTheme.isDark
                ? 'border-white/10 bg-slate-900/95 text-slate-100'
                : 'border-slate-200 bg-white/98 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold">
                <Brain className="h-3.5 w-3.5 text-[#008069]" aria-hidden="true" />
                <span>
                  {tr('Kumbukumbu ya M-Ai', 'M-Ai Memory')} ({userMemory.facts.length + userMemory.entries.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMemoryPanelOpen(false)}
                aria-label={tr('Funga panel', 'Close panel')}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-slate-600">
                  {tr(
                    'M-Ai hukumbuka mada na mazungumzo ya nyuma kwenye kifaa chako (bila kutumia Reads za database) ili muendelezo uwe rahisi.',
                    'M-Ai remembers topics from past chats locally on your device (zero DB reads) for seamless continuity.'
                  )}
                </p>
                {(userMemory.facts.length > 0 || userMemory.entries.length > 0) && (
                  <button
                    type="button"
                    onClick={handleClearMemory}
                    className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                  >
                    {tr('Futa', 'Clear')}
                  </button>
                )}
              </div>
              {userMemory.facts.length === 0 && userMemory.entries.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] text-slate-500">
                  {tr(
                    'Bado hakuna kumbukumbu iliyohifadhiwa. Endelea kuchat na M-Ai itaanza kujifunza mada unazopenda.',
                    'No memory saved yet. Keep chatting and M-Ai will remember your interests and past topics.'
                  )}
                </p>
              ) : (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {userMemory.facts.slice(0, 6).map((fact, idx) => (
                    <div
                      key={`fact-${idx}`}
                      className="rounded-lg border border-emerald-200/70 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] text-emerald-950"
                    >
                      <span className="font-bold">{tr('Kuhusu wewe:', 'About you:')}</span> {fact.text}
                    </div>
                  ))}
                  {userMemory.entries.slice(0, 6).map((entry, idx) => (
                    <div
                      key={`mem-${idx}`}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-800"
                    >
                      <p className="truncate font-bold">{entry.title}</p>
                      <p className="line-clamp-1 text-slate-500">{entry.userPrompt}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* FULL-PAGE Scrollable Chat Stage */}
        <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={chatScrollRef}
          onScroll={handleChatScroll}
          className="flex-1 overflow-y-auto overscroll-contain"
        >
          <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col px-2.5 py-3 sm:px-5 lg:px-7">
            {messages.length === 0 ? (
              <div className="my-auto flex w-full flex-col items-center justify-center py-6">
                <div className="flex w-full max-w-2xl flex-col items-center text-center">
                  <div className="mb-3 rounded-lg px-3 py-1 text-[11.5px] font-medium shadow-2xs" style={{ backgroundColor: activeMAiTheme.dateBadgeBg, color: activeMAiTheme.dateBadgeText }}>
                    {tr('Leo', 'Today')}
                  </div>
                  <div className="w-full rounded-[20px] px-5 py-6 shadow-[0_1px_2px_rgba(11,20,26,0.08)]" style={{ backgroundColor: activeMAiTheme.peerBubbleBg, color: activeMAiTheme.peerBubbleText }}>
                    <div className="mx-auto flex justify-center">
                      <MAiOrbitalLogo className="h-12 w-12" />
                    </div>
                    <h2
                      className={`mt-3 font-display text-[21px] font-semibold leading-tight sm:text-[25px] ${
                        activeMAiTheme.isDark ? 'text-white' : 'text-[#111B21]'
                      }`}
                      style={{ textWrap: 'balance' }}
                    >
                      {(() => {
                        const firstName =
                          userDisplayName && userDisplayName.trim().toLowerCase() !== 'mwanachama'
                            ? userDisplayName.trim().split(/\s+/)[0]
                            : '';
                        return firstName
                          ? tr(
                              `Habari ${firstName}! Nikusaidie nini leo?`,
                              `Hey ${firstName}! How can I help today?`
                            )
                          : tr('Nikusaidie nini leo?', 'How can I help today?');
                      })()}
                    </h2>
                    <p
                      className={`mx-auto mt-1.5 max-w-xl text-[13.5px] leading-relaxed ${
                        activeMAiTheme.isDark ? 'text-slate-300' : 'text-[#54656F]'
                      }`}
                    >
                      {tr(
                        'Uliza chochote, tatua maswali na fomula za Hisabati, Kemia, Fizikia na Biolojia, pakia picha/PDF, andika code zenye live preview, au hamisha PDF na Excel.',
                        'Ask anything, solve Math, Chemistry, Physics, and Biology formulas step by step, upload images/PDFs, write code with live preview, or export PDF and Excel.'
                      )}
                    </p>

                    <div className="mt-5 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                      {quickPrompts.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.title}
                            type="button"
                            onClick={() =>
                              void dispatchMessage(item.prompt, activeConvId, messages, [], true)
                            }
                            className={`flex items-start gap-2.5 rounded-2xl p-3 text-left transition-colors active:scale-[0.99] ${
                              activeMAiTheme.isDark
                                ? 'bg-white/5 hover:bg-white/10'
                                : 'bg-[#F7F8FA] hover:bg-[#EFEAE2]/70'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                                activeMAiTheme.isDark
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-[#008069]/10 text-[#008069]'
                              }`}
                            >
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span
                                className={`block text-[13px] font-semibold ${
                                  activeMAiTheme.isDark ? 'text-white' : 'text-[#111B21]'
                                }`}
                              >
                                {item.title}
                              </span>
                              <span
                                className={`mt-0.5 line-clamp-2 block text-[11.5px] leading-snug ${
                                  activeMAiTheme.isDark ? 'text-slate-300' : 'text-[#54656F]'
                                }`}
                              >
                                {item.prompt}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-full space-y-3">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  const isLastAssistant = !isUser && idx === messages.length - 1;
                  const hasTables = !isUser && parseMarkdownTables(msg.content).length > 0;
                  const prevMsg = idx > 0 ? messages[idx - 1] : null;
                  const prevDay = prevMsg ? formatDayDividerLabel(prevMsg.createdAt) : '';
                  const curDay = formatDayDividerLabel(msg.createdAt);
                  const showDayPill = idx === 0 || curDay !== prevDay;

                  if (isUser) {
                    return (
                      <React.Fragment key={msg.id}>
                        {showDayPill && (
                          <div className="flex justify-center py-1">
                            <span
                              className="rounded-lg px-3 py-1 text-[11.5px] font-medium shadow-2xs"
                              style={{
                                backgroundColor: activeMAiTheme.dateBadgeBg,
                                color: activeMAiTheme.dateBadgeText,
                              }}
                            >
                              {curDay}
                            </span>
                          </div>
                        )}
                        <div className="flex w-full flex-col items-end">
                          <div
                            className="max-w-[84%] rounded-[18px] rounded-tr-[4px] px-3.5 py-2.5 text-[14.5px] leading-relaxed shadow-[0_1px_1.5px_rgba(11,20,26,0.08)] sm:max-w-[70%]"
                            style={{
                              backgroundColor: activeMAiTheme.ownBubbleBg,
                              color: activeMAiTheme.ownBubbleText,
                            }}
                          >
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-1.5">
                              {msg.attachments.map((att, aIdx) =>
                                att.kind === 'image' && att.previewUrl ? (
                                  <div key={aIdx} className="relative overflow-hidden rounded-xl border border-white/20">
                                    <img
                                      src={att.previewUrl}
                                      alt={att.name}
                                      className="max-h-44 object-cover"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => openStudio('editor', att.previewUrl || null)}
                                      className="absolute right-1.5 bottom-1.5 rounded-md bg-black/65 px-2 py-0.5 text-[10.5px] font-semibold text-white hover:bg-black/80"
                                    >
                                      {tr('Hariri', 'Edit')}
                                    </button>
                                  </div>
                                ) : att.kind === 'audio' ? (
                                  <div
                                    key={aIdx}
                                    className="flex w-full min-w-[210px] max-w-[300px] flex-col gap-1 rounded-xl bg-white/15 px-2.5 py-2 text-[11.5px]"
                                  >
                                    <div className="flex items-center justify-between gap-2 font-semibold">
                                      <span className="inline-flex items-center gap-1.5 truncate">
                                        <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{tr('Voice Note', 'Voice Note')}</span>
                                      </span>
                                      {typeof att.durationSec === 'number' && (
                                        <span className="tabular-nums opacity-90">
                                          {formatVoiceDuration(att.durationSec)}
                                        </span>
                                      )}
                                    </div>
                                    {att.previewUrl && (
                                      <audio
                                        controls
                                        preload="metadata"
                                        src={att.previewUrl}
                                        className="h-8 w-full max-w-full"
                                      />
                                    )}
                                  </div>
                                ) : (
                                  <span
                                    key={aIdx}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-[11.5px]"
                                  >
                                    <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span className="max-w-[180px] truncate">{att.name}</span>
                                  </span>
                                )
                              )}
                            </div>
                          )}
                          {editingMsgId === msg.id ? (
                            <div className="space-y-2 min-w-[210px]">
                              <textarea
                                value={editingMsgText}
                                onChange={(e) => setEditingMsgText(e.target.value)}
                                rows={3}
                                autoFocus
                                className="w-full rounded-xl border border-teal-500/50 bg-white p-2 text-[14px] text-slate-900 focus:outline-none"
                              />
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsgId(null);
                                    setEditingMsgText('');
                                  }}
                                  className="rounded-lg bg-black/10 px-2.5 py-1 text-[11.5px] font-semibold hover:bg-black/20"
                                >
                                  {tr('Ghairi', 'Cancel')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditedUserMessage(msg.id)}
                                  className="rounded-lg bg-[#008069] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-[#016c58]"
                                >
                                  {tr('Hifadhi & Tuma', 'Save & Send')}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2 px-1">
                          <span
                            className="text-[11px] tabular-nums"
                            style={{ color: activeMAiTheme.ownMetaText }}
                          >
                            {formatMsgTime(msg.createdAt)}
                          </span>
                          {!isSending && editingMsgId !== msg.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditingMsgText(msg.content);
                              }}
                              aria-label={tr('Hariri swali', 'Edit message')}
                              title={tr('Hariri na utume tena', 'Edit & resend')}
                              className="inline-flex items-center gap-1 text-[11px] opacity-65 transition-opacity hover:opacity-100"
                              style={{ color: activeMAiTheme.ownMetaText }}
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              <span>{tr('Hariri', 'Edit')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                      </React.Fragment>
                    );
                  }

                  const isMsgStreaming = streamingState?.msgId === msg.id;
                  const visibleContent = isMsgStreaming
                    ? msg.content.slice(0, streamingState.shownChars)
                    : msg.content;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDayPill && (
                        <div className="flex justify-center py-1">
                          <span
                            className="rounded-lg px-3 py-1 text-[11.5px] font-medium shadow-2xs"
                            style={{
                              backgroundColor: activeMAiTheme.dateBadgeBg,
                              color: activeMAiTheme.dateBadgeText,
                            }}
                          >
                            {curDay}
                          </span>
                        </div>
                      )}
                    <div className="w-full">
                      <div
                        className={`w-full overflow-hidden rounded-[18px] px-4 py-3.5 shadow-[0_1px_1.5px_rgba(11,20,26,0.08)] sm:px-5 ${
                          msg.error
                            ? 'border border-rose-200 bg-rose-50 text-rose-800'
                            : activeMAiTheme.isDark
                              ? 'border border-white/10'
                              : ''
                        }`}
                        style={
                          msg.error
                            ? undefined
                            : {
                                backgroundColor: activeMAiTheme.peerBubbleBg,
                                color: activeMAiTheme.peerBubbleText,
                              }
                        }
                      >
                        <div className="w-full">
                          {msg.imageUrl && !isMsgStreaming && (
                            <div className="mb-3 max-w-xl overflow-hidden rounded-xl border border-slate-200">
                              <img
                                src={msg.imageUrl}
                                alt={tr('Picha kutoka M-Ai', 'Image from M-Ai')}
                                className="h-auto w-full object-contain"
                                referrerPolicy="no-referrer"
                              />
                              <div className="flex items-center justify-end gap-3 bg-slate-50 px-3 py-1.5">
                                <button
                                  type="button"
                                  onClick={() => openStudio('editor', msg.imageUrl || null)}
                                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0E2640] hover:underline"
                                >
                                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{tr('Hariri', 'Edit')}</span>
                                </button>
                                <a
                                  href={msg.imageUrl}
                                  download="m-ai-image.png"
                                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#075E54] hover:underline"
                                >
                                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{tr('Pakua', 'Download')}</span>
                                </a>
                              </div>
                            </div>
                          )}

                          {msg.error ? (
                            <p className="text-[14px] leading-relaxed">{msg.content}</p>
                          ) : (
                            <SafeAiMarkdown
                              content={visibleContent}
                              isStreaming={isMsgStreaming}
                              darkMode={activeMAiTheme.isDark}
                              onCopied={() =>
                                onToast?.(tr('Code imenakiliwa.', 'Code copied.'))
                              }
                              onToast={onToast}
                            />
                          )}
                        </div>
                      </div>

                      {!isMsgStreaming && posterStudioMsgId === msg.id && (
                        <MaloshaAiPosterCard
                          key={`poster-${msg.id}`}
                          sourceKey={msg.id}
                          initialSpec={buildPosterSpecFromMarkdown(
                            msg.content,
                            activeConversation?.title,
                            {
                              authorName: userDisplayName || 'Malosha AI',
                              createdAt: msg.createdAt,
                              imageUrl: msg.imageUrl,
                            }
                          )}
                          onClose={() => setPosterStudioMsgId(null)}
                          onToast={onToast}
                        />
                      )}

                      {!isMsgStreaming && (() => {
                        const showMenu = !msg.error;
                        const isMenuOpen = openMsgMenuId === msg.id;
                        const menuItemClass = `flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12px] font-medium transition-colors ${
                          activeMAiTheme.isDark
                            ? 'text-slate-100 hover:bg-white/10'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`;
                        const isSpeakingThis = speakingMsgId === msg.id;
                        const isLoadingSpeakThis = loadingSpeakMsgId === msg.id;
                        const inlineActionBtnClass = `inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                          activeMAiTheme.isDark
                            ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                            : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                        }`;
                        return (
                          <div
                            className={`mt-1.5 flex w-full flex-wrap items-center justify-between gap-2 px-1 text-[11px] ${
                              activeMAiTheme.isDark ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                              <span className="tabular-nums mr-1">{formatMsgTime(msg.createdAt)}</span>
                              {!msg.error && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyMessage(msg)}
                                    className={inlineActionBtnClass}
                                  >
                                    {copiedId === msg.id ? (
                                      <Check className="h-3.5 w-3.5 text-[#00A884]" aria-hidden="true" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    <span>
                                      {copiedId === msg.id ? tr('Imenakiliwa', 'Copied') : tr('Nakili', 'Copy')}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleSpeakMessage(msg)}
                                    className={inlineActionBtnClass}
                                  >
                                    {isLoadingSpeakThis ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00A884]" aria-hidden="true" />
                                    ) : isSpeakingThis ? (
                                      <VolumeX className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                                    ) : (
                                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    <span>
                                      {isLoadingSpeakThis
                                        ? tr('Inasoma...', 'Loading...')
                                        : isSpeakingThis
                                          ? tr('Simamisha', 'Stop')
                                          : tr('Sikiliza', 'Listen')}
                                    </span>
                                  </button>
                                  {pausedMsgId === msg.id ? (
                                    <button
                                      type="button"
                                      onClick={() => resumeSpeaking()}
                                      className={inlineActionBtnClass}
                                    >
                                      <Play className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                                      <span>{tr('Endelea', 'Resume')}</span>
                                    </button>
                                  ) : isSpeakingThis ? (
                                    <button
                                      type="button"
                                      onClick={() => pauseSpeaking()}
                                      className={inlineActionBtnClass}
                                    >
                                      <Pause className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                                      <span>{tr('Pumzisha', 'Pause')}</span>
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => void handleExportPdf(msg)}
                                    className={`${inlineActionBtnClass} hidden sm:inline-flex`}
                                  >
                                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>PDF</span>
                                  </button>
                                  {!isSending && (
                                    <button
                                      type="button"
                                      onClick={() => handleRegenerateFromAssistant(msg.id)}
                                      className={inlineActionBtnClass}
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>{tr('Tengeneza Upya', 'Regenerate')}</span>
                                    </button>
                                  )}
                                </>
                              )}
                              {msg.sources && msg.sources.length > 0 && (
                                <div className="mt-1 flex w-full flex-wrap items-center gap-1.5">
                                  {msg.sources
                                    .filter((s) => /^https?:\/\//i.test(s.url))
                                    .slice(0, 6)
                                    .map((s, si) => (
                                      <a
                                        key={`${s.url}-${si}`}
                                        href={s.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`inline-flex max-w-[200px] items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                                          activeMAiTheme.isDark
                                            ? 'border-white/15 bg-white/5 text-teal-200 hover:bg-white/15'
                                            : 'border-slate-200 bg-slate-50 text-[#075E54] hover:bg-emerald-50'
                                        }`}
                                      >
                                        <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{s.label}</span>
                                      </a>
                                    ))}
                                </div>
                              )}
                              {msg.error && isLastAssistant && !isSending && (
                                <button
                                  type="button"
                                  onClick={handleRegenerateLast}
                                  className={`inline-flex min-h-[28px] items-center gap-1 font-medium transition-colors ${
                                    activeMAiTheme.isDark
                                      ? 'text-slate-200 hover:text-emerald-300'
                                      : 'text-slate-600 hover:text-[#075E54]'
                                  }`}
                                >
                                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{tr('Jaribu tena', 'Retry')}</span>
                                </button>
                              )}
                            </div>

                            {showMenu && (
                              <div className="relative" data-msg-action-menu="true">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenMsgMenuId((cur) => (cur === msg.id ? null : msg.id))
                                  }
                                  aria-label={tr('Chaguo zaidi za jibu', 'More message actions')}
                                  aria-expanded={isMenuOpen}
                                  aria-haspopup="menu"
                                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                                    isMenuOpen
                                      ? activeMAiTheme.isDark
                                        ? 'bg-white/15 text-white'
                                        : 'bg-slate-200/80 text-slate-900'
                                      : activeMAiTheme.isDark
                                        ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                                        : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-800'
                                  }`}
                                >
                                  <MoreVertical className="h-4 w-4" aria-hidden="true" />
                                </button>

                                {isMenuOpen && (
                                  <div
                                    role="menu"
                                    className={`absolute bottom-full right-0 z-30 mb-1.5 w-52 origin-bottom-right rounded-xl border p-1.5 shadow-xl ${
                                      activeMAiTheme.isDark
                                        ? 'border-white/15 bg-slate-900/95 text-slate-100 backdrop-blur-md'
                                        : 'border-slate-200 bg-white text-slate-800'
                                    }`}
                                  >
                                    {!msg.error && (
                                      <>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            void handleCopyMessage(msg);
                                            setOpenMsgMenuId(null);
                                          }}
                                          className={menuItemClass}
                                        >
                                          {copiedId === msg.id ? (
                                            <Check className="h-4 w-4 shrink-0 text-[#00A884]" aria-hidden="true" />
                                          ) : (
                                            <Copy className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                                          )}
                                          <span>
                                            {copiedId === msg.id
                                              ? tr('Imenakiliwa', 'Copied')
                                              : tr('Nakili', 'Copy')}
                                          </span>
                                        </button>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            void handleCopyPlainMessage(msg);
                                            setOpenMsgMenuId(null);
                                          }}
                                          className={menuItemClass}
                                        >
                                          <Copy className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                                          <span>{tr('Nakili Maandishi Safi', 'Copy Plain Text')}</span>
                                        </button>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            handleExportPdf(msg);
                                            setOpenMsgMenuId(null);
                                          }}
                                          className={menuItemClass}
                                        >
                                          <FileText className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                                          <span>{tr('Pakua PDF', 'Export PDF')}</span>
                                        </button>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            handleExportExcel(msg);
                                            setOpenMsgMenuId(null);
                                          }}
                                          className={menuItemClass}
                                        >
                                          <FileSpreadsheet className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                                          <span>{tr('Pakua Excel', 'Export Excel')}</span>
                                        </button>
                                        {hasTables && (
                                          <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                              handleExportCsv(msg);
                                              setOpenMsgMenuId(null);
                                            }}
                                            className={menuItemClass}
                                          >
                                            <Table2 className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                                            <span>{tr('Pakua CSV', 'Export CSV')}</span>
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            setPosterStudioMsgId((cur) =>
                                              cur === msg.id ? null : msg.id
                                            );
                                            setOpenMsgMenuId(null);
                                          }}
                                          className={menuItemClass}
                                        >
                                          <ImagePlus className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                                          <span>{tr('Tengeneza Poster', 'Create Poster')}</span>
                                        </button>
                                        <div
                                          className={`my-1 border-t ${
                                            activeMAiTheme.isDark
                                              ? 'border-white/10'
                                              : 'border-slate-100'
                                          }`}
                                        />
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            handleSaveReplyToSlideDraft(msg);
                                            setOpenMsgMenuId(null);
                                          }}
                                          className={menuItemClass}
                                        >
                                          <BookOpen className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                                          <span>{tr('Hifadhi → Slide', 'Save → Slide')}</span>
                                        </button>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            handleSaveReplyToDiaryDraft(msg);
                                            setOpenMsgMenuId(null);
                                          }}
                                          className={menuItemClass}
                                        >
                                          <Sparkles className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                                          <span>{tr('Hifadhi → Dayari', 'Save → Diary')}</span>
                                        </button>
                                      </>
                                    )}
                                    {isLastAssistant && !isSending && (
                                      <>
                                        {!msg.error && (
                                          <div
                                            className={`my-1 border-t ${
                                              activeMAiTheme.isDark
                                                ? 'border-white/10'
                                                : 'border-slate-100'
                                            }`}
                                          />
                                        )}
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            handleRegenerateLast();
                                            setOpenMsgMenuId(null);
                                          }}
                                          className={menuItemClass}
                                        >
                                          {msg.error ? (
                                            <RefreshCw className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                                          ) : (
                                            <RotateCcw className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                                          )}
                                          <span>{tr('Jaribu tena', 'Retry')}</span>
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    </React.Fragment>
                  );
                })}

                {isSending && (
                  liveStreamText ? (
                    <div
                      className={`w-full overflow-hidden rounded-2xl border px-3.5 py-3.5 shadow-xs sm:px-6 ${
                        activeMAiTheme.isDark ? 'border-white/10' : 'border-slate-200/90'
                      }`}
                      style={{
                        backgroundColor: activeMAiTheme.peerBubbleBg,
                        color: activeMAiTheme.peerBubbleText,
                      }}
                    >
                      <SafeAiMarkdown
                        content={liveStreamText}
                        isStreaming
                        darkMode={activeMAiTheme.isDark}
                        onCopied={() =>
                          onToast?.(tr('Code imenakiliwa.', 'Code copied.'))
                        }
                        onToast={onToast}
                      />
                    </div>
                  ) : (
                    <div
                      role="status"
                      aria-label={tr('Inatafuta jibu', 'Thinking')}
                      className={`inline-flex items-center gap-1.5 rounded-2xl border px-4 py-3.5 shadow-xs ${
                        activeMAiTheme.isDark ? 'border-white/10' : 'border-slate-200'
                      }`}
                      style={{ backgroundColor: activeMAiTheme.peerBubbleBg }}
                    >
                      <span
                        className={`h-2 w-2 rounded-full animate-bounce [animation-delay:-0.25s] ${
                          activeMAiTheme.isDark ? 'bg-emerald-400' : 'bg-[#075E54]'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`h-2 w-2 rounded-full animate-bounce [animation-delay:-0.12s] ${
                          activeMAiTheme.isDark ? 'bg-emerald-400' : 'bg-[#075E54]'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`h-2 w-2 rounded-full animate-bounce ${
                          activeMAiTheme.isDark ? 'bg-emerald-400' : 'bg-[#075E54]'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                  )
                )}
              </div>
            )}
            <div ref={scrollEndRef} className="h-2 shrink-0" />
          </div>
        </div>

        {/* Floating WhatsApp Scroll-to-Bottom Button */}
        {showScrollDown && (
          <button
            type="button"
            onClick={scrollToBottom}
            aria-label={tr('Shuka chini', 'Scroll to bottom')}
            className="absolute right-3.5 bottom-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/70 bg-white text-[#54656F] shadow-md transition-transform hover:scale-105 active:scale-95"
          >
            <ChevronsDown className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        )}
        </div>

        {/* WhatsApp-Style Floating Bottom Composer */}
        <div
          className="shrink-0 px-2 pt-1.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] sm:px-5 lg:px-7"
          style={{
            backgroundColor:
              activeMAiTheme.footerBackground && activeMAiTheme.footerBackground !== 'transparent'
                ? activeMAiTheme.footerBackground
                : 'transparent',
          }}
        >
          {quickTrayOpen && (
            <div className="mb-2 rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div
                  className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 text-[11px] font-semibold text-slate-600"
                  role="group"
                  aria-label={tr('Urefu wa majibu', 'Answer depth')}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectResponseMode('standard')}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      responseMode === 'standard'
                        ? 'bg-[#008069] text-white shadow-xs'
                        : 'hover:text-slate-900'
                    }`}
                  >
                    {tr('Kawaida', 'Standard')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectResponseMode('deep')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                      responseMode === 'deep'
                        ? 'bg-[#008069] text-white shadow-xs'
                        : 'hover:text-slate-900'
                    }`}
                  >
                    <BookOpen className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Kina / Article', 'Deep Article')}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQuickTrayOpen(false);
                    openStudio('editor');
                  }}
                  title={tr(
                    'Hariri picha/poster moja kwa moja. Kutengeneza picha mpya kwa AI kunahitaji API key ya malipo ya Gemini Image.',
                    'Edit photos & posters locally. AI image generation requires a billing-enabled Gemini image API key.'
                  )}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#008069] hover:bg-emerald-100"
                >
                  <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('M-Ai Studio (Picha/Poster)', 'M-Ai Studio')}</span>
                </button>
              </div>
              {/* Modular AI Agent Selector */}
              <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1">
                {MALOSHA_AI_AGENTS.map((ag) => {
                  const selected = selectedAgentId === ag.id;
                  return (
                    <button
                      key={ag.id}
                      type="button"
                      onClick={() => setSelectedAgentId(ag.id)}
                      title={lang === 'en' ? ag.descriptionEn : ag.descriptionSw}
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        selected
                          ? 'bg-[#008069] text-white shadow-xs'
                          : activeMAiTheme.isDark
                          ? 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-emerald-50 hover:text-[#008069]'
                      }`}
                    >
                      {lang === 'en' ? ag.shortLabelEn : ag.shortLabelSw}
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {(lang === 'en' ? activeAgentDef.quickPromptsEn : activeAgentDef.quickPromptsSw).map(
                  (promptTxt) => (
                    <button
                      key={promptTxt}
                      type="button"
                      onClick={() => {
                        setQuickTrayOpen(false);
                        void dispatchMessage(promptTxt, activeConvId, messages, [], true);
                      }}
                      className={`shrink-0 rounded-full border px-3 py-1 text-[11.5px] font-medium ${
                        activeMAiTheme.isDark
                          ? 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                          : 'border-slate-200 bg-[#F7F8FA] text-[#111B21] hover:bg-emerald-50 hover:text-[#008069]'
                      }`}
                    >
                      {promptTxt.length > 42 ? `${promptTxt.slice(0, 40)}…` : promptTxt}
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          {/* Docked Voice Playback Bar (Play / Pause / Resume / Stop) */}
          {(speakingMsgId || pausedMsgId) && (
            <div
              className={`mb-2 flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-[12px] shadow-xs ${
                activeMAiTheme.isDark
                  ? 'border-white/15 bg-[#1a2a33] text-slate-100'
                  : 'border-emerald-200 bg-emerald-50 text-[#0E2640]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <Volume2 className="h-4 w-4 shrink-0 text-[#008069]" aria-hidden="true" />
                <span className="truncate font-semibold">
                  {pausedMsgId
                    ? tr('Sauti imesimamishwa kwa muda', 'Audio paused')
                    : tr('Inasoma jibu kwa sauti…', 'Reading reply aloud…')}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {pausedMsgId ? (
                  <button
                    type="button"
                    onClick={() => resumeSpeaking()}
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-[#008069] px-2.5 text-[11px] font-bold text-white hover:bg-[#016c58]"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Endelea', 'Resume')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => pauseSpeaking()}
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-amber-500 px-2.5 text-[11px] font-bold text-white hover:bg-amber-600"
                  >
                    <Pause className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Pumzisha', 'Pause')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => stopSpeechPlayback()}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-rose-600 px-2.5 text-[11px] font-bold text-white hover:bg-rose-700"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>{tr('Simamisha', 'Stop')}</span>
                </button>
              </div>
            </div>
          )}

          {pendingAttachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {pendingAttachments.map((att, idx) => (
                <div
                  key={`${att.name}-${idx}`}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] text-slate-800 shadow-xs"
                >
                  {att.kind === 'image' && att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="h-7 w-7 rounded object-cover"
                    />
                  ) : att.kind === 'audio' ? (
                    <Mic className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  ) : (
                    <FileText className="h-4 w-4 text-[#008069]" aria-hidden="true" />
                  )}
                  <div className="min-w-0 leading-tight">
                    <p className="max-w-[160px] truncate font-medium">{att.name}</p>
                    <p className="text-[10.5px] text-slate-500">
                      {att.kind === 'audio' && typeof att.durationSec === 'number'
                        ? `${formatVoiceDuration(att.durationSec)} · ${formatFileSize(att.size)}`
                        : formatFileSize(att.size)}
                    </p>
                  </div>
                  {att.kind === 'audio' && att.previewUrl && (
                    <audio controls preload="metadata" src={att.previewUrl} className="h-7 max-w-[140px]" />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={tr('Ondoa faili', 'Remove file')}
                    className="rounded-full p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {isListeningVoice && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-900 shadow-xs">
              <div className="flex items-center gap-2 text-[13px] font-semibold">
                <span className="h-2.5 w-2.5 animate-ping rounded-full bg-rose-600" aria-hidden="true" />
                <span>{tr('Inarekodi Voice Note…', 'Recording voice note…')}</span>
                <span className="font-mono text-[12.5px] tabular-nums text-rose-700">
                  {formatVoiceDuration(voiceRecordSec)}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stopVoiceNoteRecording('cancel')}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-2.5 text-[11.5px] font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Futa', 'Discard')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => stopVoiceNoteRecording('attach')}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-2.5 text-[11.5px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Ambatanisha', 'Attach')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => stopVoiceNoteRecording('send')}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-[#008069] px-3 text-[11.5px] font-semibold text-white hover:bg-[#016c58]"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Tuma', 'Send')}</span>
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-4xl items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,audio/*,.pdf,.docx,.xlsx,.csv,.tsv,.txt,.md,.json,.html,.css,.js,.mjs,.ts,.tsx,.py,.php,.sql,.xml,.yaml,.yml,.sh,.java,.go,.rs,.c,.cpp"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />

            {/* Single White Pill Composer Input Matching WhatsApp Meta AI */}
            <div
              className={`flex min-h-[48px] flex-1 items-end gap-1 rounded-[26px] px-2 py-1.5 shadow-[0_1px_2px_rgba(11,20,26,0.12)] ${
                activeMAiTheme.isDark
                  ? 'border border-white/10 bg-[#202C33]'
                  : 'bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() => setQuickTrayOpen((prev) => !prev)}
                aria-label={tr('Msaada wa haraka & mtindo', 'Quick prompts & mode')}
                title={tr('Vidokezo & Mtindo wa Majibu', 'Quick Prompts & Answer Mode')}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                  quickTrayOpen
                    ? 'text-[#008069]'
                    : activeMAiTheme.isDark
                      ? 'text-slate-300 hover:bg-white/10'
                      : 'text-[#54656F] hover:bg-slate-100'
                }`}
              >
                <Smile className="h-[22px] w-[22px]" aria-hidden="true" />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={tr('Ujumbe', 'Message')}
                disabled={isSending}
                className={`max-h-[136px] min-h-[34px] w-full resize-none bg-transparent py-1.5 text-[15.5px] leading-snug focus:outline-none disabled:opacity-60 ${
                  activeMAiTheme.isDark
                    ? 'text-white placeholder:text-slate-400'
                    : 'text-[#111B21] placeholder:text-[#667781]'
                }`}
              />

              <button
                type="button"
                disabled={processingFile || isSending}
                onClick={() => fileInputRef.current?.click()}
                aria-label={tr('Ambatanisha faili au sauti', 'Attach file or audio')}
                title={tr('Pakia picha, sauti au PDF/faili', 'Upload image, audio, or PDF/document')}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
                  activeMAiTheme.isDark
                    ? 'text-slate-300 hover:bg-white/10'
                    : 'text-[#54656F] hover:bg-slate-100'
                }`}
              >
                {processingFile ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#008069]" aria-hidden="true" />
                ) : (
                  <Paperclip className="h-[20px] w-[20px]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                disabled={processingFile || isSending}
                onClick={() => cameraInputRef.current?.click()}
                aria-label={tr('Piga picha au chagua picha', 'Take or attach photo')}
                title={tr('Piga / Pakia Picha', 'Camera / Photo')}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
                  activeMAiTheme.isDark
                    ? 'text-slate-300 hover:bg-white/10'
                    : 'text-[#54656F] hover:bg-slate-100'
                }`}
              >
                <Camera className="h-[20px] w-[20px]" aria-hidden="true" />
              </button>
            </div>

            {/* Right Circular WhatsApp Dark Green Mic / Send / Stop Action Button */}
            {isSending || streamingState ? (
              <button
                type="button"
                onClick={handleStop}
                aria-label={tr('Simamisha', 'Stop')}
                className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full bg-rose-600 text-white shadow-sm transition-transform hover:bg-rose-700 active:scale-[0.96]"
              >
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              </button>
            ) : draft.trim() || pendingAttachments.length > 0 ? (
              <button
                type="submit"
                aria-label={tr('Tuma swali', 'Send message')}
                className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full bg-[#008069] text-white shadow-sm transition-transform hover:bg-[#016c58] active:scale-[0.96]"
              >
                <Send className="h-[20px] w-[20px]" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleToggleVoiceDictation()}
                aria-label={
                  isListeningVoice
                    ? tr('Simamisha Voice Note', 'Stop voice note')
                    : tr('Rekodi Voice Note', 'Record voice note')
                }
                title={
                  isListeningVoice
                    ? tr('Inarekodi… bonyeza kumalizia', 'Recording… tap to finish')
                    : tr('Rekodi Voice Note', 'Record Voice Note')
                }
                className={`flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full shadow-sm transition-transform active:scale-[0.96] ${
                  isListeningVoice
                    ? 'animate-pulse bg-rose-600 text-white'
                    : 'bg-[#008069] text-white hover:bg-[#016c58]'
                }`}
              >
                {isListeningVoice ? (
                  <MicOff className="h-[21px] w-[21px]" aria-hidden="true" />
                ) : (
                  <Mic className="h-[21px] w-[21px]" aria-hidden="true" />
                )}
              </button>
            )}
          </form>
        </div>
      </div>

      {/* M-Ai Visual Studio Modal (Photo Editor, Cartoon Generator, Poster Maker) */}
      <MAiVisualStudioModal
        isOpen={studioOpen}
        initialTab={studioInitialTab}
        initialImageUrl={studioImageUrl}
        onClose={() => setStudioOpen(false)}
        onToast={onToast}
      />

      {/* Owner/Assistant: Kujifunza AI Modal */}
      {isAiManager && user && knowledgeTrainerOpen && (
        <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-6">
          <div className="w-full max-w-4xl my-auto">
            <AiKnowledgeTrainerPanel
              authorUid={user.uid}
              authorName={userDisplayName || user.displayName || 'Msimamizi'}
              onClose={() => setKnowledgeTrainerOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Owner/Assistant: Utafiti wa AI Modal */}
      {isAiManager && user && researchStudioOpen && (
        <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-6">
          <div className="w-full max-w-5xl my-auto">
            <AiResearchStudioPanel
              user={user}
              authorName={userDisplayName || user.displayName || 'Msimamizi'}
              onClose={() => setResearchStudioOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
