import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bell,
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Globe,
  History,
  ImagePlus,
  Landmark,
  Languages,
  Loader2,
  Lock,
  LogIn,
  MapPin,
  MessageSquarePlus,
  MoreVertical,
  Newspaper,
  Palette,
  Paperclip,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  Send,
  Share2,
  SlidersHorizontal,
  Square,
  Table2,
  Trash2,
  Trophy,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  DailyBriefResponse,
  DailyNewsCategory,
  DailyNewsItem,
  MaloshaAiAttachmentMeta,
  MaloshaAiConversation,
  MaloshaAiHealth,
  MaloshaAiMessage,
  checkMaloshaAiHealth,
  createAiConversation,
  createAiMessage,
  deriveConversationTitle,
  fetchDailyBrief,
  fetchNewsArticleDetail,
  getActiveAiJobConvIds,
  getLiveAiStreamText,
  getShareableMAiUrl,
  isAiConvPending,
  isLikelyEnglishNewsItem,
  loadAiConversations,
  saveAiConversations,
  sortConversations,
  startBackgroundAiRequest,
  stopBackgroundAiRequest,
  subscribeAiCompletion,
  subscribeAiUpdates,
  translateNewsItemToSwahili,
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
import { MAiCodePreviewCard } from './MAiCodePreviewCard';
import { MAiVisualStudioModal, VisualStudioTab } from './MAiVisualStudioModal';
import { MaloshaAiPosterCard } from './MaloshaAiPosterCard';
import { NavSectionIcon } from './NavIcons';
import {
  MathFormula,
  RichInlineWithMath,
  extractDisplayMathBlocks,
} from './FormulaRenderer';
import {
  MAI_THEMES,
  MchatThemePreset,
  getMAiThemeById,
  readLocalUserMAiTheme,
  writeLocalUserMAiTheme,
} from '../utils/mchatThemes';

interface MaloshaAiViewProps {
  user: User | null;
  userDisplayName: string;
  onBack: () => void;
  onSignIn: () => void;
  onToast?: (message: string, kind?: 'success' | 'error') => void;
}

const InlineMarkdown: React.FC<{ text: string; darkMode?: boolean }> = ({
  text,
  darkMode = false,
}) => <RichInlineWithMath text={text} darkMode={darkMode} />;

interface CodeBlockCardProps {
  language: string;
  code: string;
  onCopied: () => void;
}

const CodeBlockCard: React.FC<CodeBlockCardProps> = ({ language, code, onCopied }) => {
  const { tr } = useLanguage();
  const [copied, setCopied] = useState(false);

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
        <code>{code}</code>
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
      | { kind: 'text'; value: string }
    > = [];
    const fenceRegex = /```([a-zA-Z0-9_+#.-]*)\r?\n?([\s\S]*?)```/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    const rawParts: Array<
      | { kind: 'code'; lang: string; value: string; open?: boolean }
      | { kind: 'poster'; spec: PosterSpec }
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

  return (
    <div
      className={`space-y-2.5 text-[14.5px] leading-[1.68] break-words ${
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

              const lines = part.value.split(/\r?\n/);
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
                      className={`my-1.5 list-decimal space-y-1.5 pl-5 ${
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
                      className={`my-1.5 list-disc space-y-1.5 pl-5 ${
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
                      className={`rounded-lg border px-3.5 py-2 text-[14px] italic ${
                        darkMode
                          ? 'border-white/15 bg-white/5 text-slate-200'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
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
                          ? `border-b pt-1.5 pb-1 font-display text-[18px] font-bold ${
                              darkMode ? 'border-white/15 text-white' : 'border-slate-100 text-[#0E2640]'
                            }`
                          : level === 2
                            ? `pt-2 text-[15.5px] font-bold ${
                                darkMode ? 'text-emerald-300' : 'text-[#075E54]'
                              }`
                            : `pt-1 text-[14.5px] font-semibold ${
                                darkMode ? 'text-slate-100' : 'text-slate-900'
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

export const MaloshaAiView: React.FC<MaloshaAiViewProps> = ({
  user,
  userDisplayName,
  onBack,
  onSignIn,
  onToast,
}) => {
  const { tr, lang } = useLanguage();
  const uid = user?.uid || null;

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
  const [posterStudioMsgId, setPosterStudioMsgId] = useState<string | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioInitialTab, setStudioInitialTab] = useState<VisualStudioTab>('editor');
  const [studioImageUrl, setStudioImageUrl] = useState<string | null>(null);
  const [health, setHealth] = useState<MaloshaAiHealth | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  // Per-user customizable M-Ai theme (100% localStorage — zero Firestore read/write!)
  const [mAiThemeId, setMAiThemeId] = useState<string>(() => readLocalUserMAiTheme(uid));
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);

  // Word-by-word ChatGPT-style streaming state
  const [streamingState, setStreamingState] = useState<{
    msgId: string;
    shownChars: number;
  } | null>(null);
  const [liveStreamText, setLiveStreamText] = useState<string>(() =>
    getLiveAiStreamText(activeConvId)
  );

  // Daily Multi-Category News Briefing (self-contained inside M-Ai)
  const [showBriefPanel, setShowBriefPanel] = useState(false);
  const [briefTab, setBriefTab] = useState<'all' | DailyNewsCategory>('all');
  const [dailyBrief, setDailyBrief] = useState<DailyBriefResponse | null>(null);
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [activeNewsItem, setActiveNewsItem] = useState<DailyNewsItem | null>(null);
  const [loadingArticleDetail, setLoadingArticleDetail] = useState(false);
  const [articleDetails, setArticleDetails] = useState<
    Record<string, { summary: string; imageUrl?: string }>
  >({});
  const [seenBriefIds, setSeenBriefIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(`malosha_mai_seen_brief_v1:${uid || 'guest'}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [briefBannerDismissed, setBriefBannerDismissed] = useState(false);
  const [failedNewsImgs, setFailedNewsImgs] = useState<Record<string, boolean>>({});
  const [focusedNewsKey, setFocusedNewsKey] = useState<string | null>(null);
  const [sessionNewKeys, setSessionNewKeys] = useState<string[]>([]);
  const [translatingNewsKeys, setTranslatingNewsKeys] = useState<Record<string, boolean>>({});
  const [newsTranslations, setNewsTranslations] = useState<
    Record<string, { title: string; summary: string; showingSw: boolean; translatedAt: number }>
  >(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(
        `malosha_mai_news_translations_v1:${uid || 'guest'}`
      );
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [briefScrollTop, setBriefScrollTop] = useState(0);
  const [savedBriefScrollTop, setSavedBriefScrollTop] = useState(0);

  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const stageScrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeConvIdRef = useRef<string | null>(activeConvId);

  const activeMAiTheme: MchatThemePreset = useMemo(
    () => getMAiThemeById(mAiThemeId),
    [mAiThemeId]
  );

  const handleSelectMAiTheme = (nextThemeId: string) => {
    const resolved = getMAiThemeById(nextThemeId);
    setMAiThemeId(resolved.id);
    writeLocalUserMAiTheme(uid, resolved.id);
    onToast?.(
      tr(`Mandhari: ${resolved.nameSw}`, `Theme: ${resolved.nameEn}`)
    );
  };

  useEffect(() => {
    setMAiThemeId(readLocalUserMAiTheme(uid));
  }, [uid]);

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

  const getNewsKey = (item: DailyNewsItem) => item.link || item.id;

  const getNewsTimestampMs = (iso?: string): number => {
    if (!iso || !iso.trim()) return 0;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms) || ms <= 0) return 0;
    const maxAllowed = Date.now() + 5 * 60 * 1000;
    return ms > maxAllowed ? Date.now() : ms;
  };

  const sortNewsDesc = useCallback(
    (arr: DailyNewsItem[]) =>
      [...arr].sort((a, b) => getNewsTimestampMs(b.publishedAt) - getNewsTimestampMs(a.publishedAt)),
    []
  );

  const allBriefItems = useMemo(() => {
    const combined = [
      ...(dailyBrief?.items || []),
      ...(dailyBrief?.tanzania || []),
      ...(dailyBrief?.sports || []),
      ...(dailyBrief?.politics || []),
      ...(dailyBrief?.tech || []),
      ...(dailyBrief?.science || []),
      ...(dailyBrief?.world || []),
    ];
    const seen = new Set<string>();
    const deduped = combined.filter((item) => {
      const key = item.link || item.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return sortNewsDesc(deduped);
  }, [dailyBrief, sortNewsDesc]);

  const tanzaniaBriefItems = useMemo(
    () => sortNewsDesc(dailyBrief?.tanzania || []),
    [dailyBrief, sortNewsDesc]
  );
  const sportsBriefItems = useMemo(
    () => sortNewsDesc(dailyBrief?.sports || []),
    [dailyBrief, sortNewsDesc]
  );
  const politicsBriefItems = useMemo(
    () => sortNewsDesc(dailyBrief?.politics || []),
    [dailyBrief, sortNewsDesc]
  );
  const techBriefItems = useMemo(
    () => sortNewsDesc(dailyBrief?.tech || []),
    [dailyBrief, sortNewsDesc]
  );
  const scienceBriefItems = useMemo(
    () => sortNewsDesc(dailyBrief?.science || []),
    [dailyBrief, sortNewsDesc]
  );
  const worldBriefItems = useMemo(
    () => sortNewsDesc(dailyBrief?.world || []),
    [dailyBrief, sortNewsDesc]
  );

  const unreadBriefItems = useMemo(() => {
    if (allBriefItems.length === 0) return [];
    const seenSet = new Set(seenBriefIds);
    return allBriefItems.filter((item) => !seenSet.has(item.link || item.id));
  }, [allBriefItems, seenBriefIds]);

  const unreadBriefCount = unreadBriefItems.length;

  const markBriefAsSeen = useCallback(
    (items: DailyNewsItem[]) => {
      if (items.length === 0) return;
      setSeenBriefIds((prev) => {
        const merged = Array.from(
          new Set([...prev, ...items.map((it) => it.link || it.id)])
        ).slice(-160);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              `malosha_mai_seen_brief_v1:${uid || 'guest'}`,
              JSON.stringify(merged)
            );
          } catch {
            // Ignore storage quota error
          }
        }
        return merged;
      });
    },
    [uid]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(`malosha_mai_seen_brief_v1:${uid || 'guest'}`);
      const parsed = raw ? JSON.parse(raw) : [];
      setSeenBriefIds(
        Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
      );
    } catch {
      setSeenBriefIds([]);
    }
    try {
      const rawTr = window.localStorage.getItem(
        `malosha_mai_news_translations_v1:${uid || 'guest'}`
      );
      const parsedTr = rawTr ? JSON.parse(rawTr) : {};
      setNewsTranslations(parsedTr && typeof parsedTr === 'object' ? parsedTr : {});
    } catch {
      setNewsTranslations({});
    }
  }, [uid]);

  const persistTranslations = useCallback(
    (
      next: Record<
        string,
        { title: string; summary: string; showingSw: boolean; translatedAt: number }
      >
    ) => {
      if (typeof window === 'undefined') return;
      try {
        const entries = Object.entries(next)
          .sort((a, b) => (b[1].translatedAt || 0) - (a[1].translatedAt || 0))
          .slice(0, 120);
        window.localStorage.setItem(
          `malosha_mai_news_translations_v1:${uid || 'guest'}`,
          JSON.stringify(Object.fromEntries(entries))
        );
      } catch {
        // Ignore storage quota error
      }
    },
    [uid]
  );

  const handleToggleTranslateNews = useCallback(
    async (item: DailyNewsItem) => {
      const key = getNewsKey(item);
      const existing = newsTranslations[key];

      // Already translated -> toggle between persistent Swahili and original English
      if (existing) {
        setNewsTranslations((prev) => {
          const updated = {
            ...prev,
            [key]: { ...existing, showingSw: !existing.showingSw },
          };
          persistTranslations(updated);
          return updated;
        });
        return;
      }

      if (translatingNewsKeys[key]) return;
      setTranslatingNewsKeys((prev) => ({ ...prev, [key]: true }));
      try {
        const keyForDetail = articleDetails[key];
        const sourceSummary =
          keyForDetail?.summary && keyForDetail.summary.length > item.summary.length
            ? keyForDetail.summary
            : item.summary;
        const translated = await translateNewsItemToSwahili({
          title: item.title,
          summary: sourceSummary,
        });
        setNewsTranslations((prev) => {
          const updated = {
            ...prev,
            [key]: {
              title: translated.title,
              summary: translated.summary,
              showingSw: true,
              translatedAt: Date.now(),
            },
          };
          persistTranslations(updated);
          return updated;
        });
        onToast?.(tr('Habari imetafsiriwa kwenda Kiswahili!', 'Translated to Swahili!'));
      } catch (err) {
        onToast?.(
          err instanceof Error
            ? err.message
            : tr('Imeshindikana kutafsiri kwa sasa.', 'Translation failed.'),
          'error'
        );
      } finally {
        setTranslatingNewsKeys((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    },
    [newsTranslations, translatingNewsKeys, articleDetails, persistTranslations, onToast, tr]
  );

  const openFullArticle = useCallback(
    async (item: DailyNewsItem) => {
      const key = getNewsKey(item);
      setActiveNewsItem(item);
      const existing = articleDetails[key];
      const needsFetch =
        !existing &&
        ((item.summary || '').length < 480 || !item.imageUrl);
      if (!needsFetch) return;
      setLoadingArticleDetail(true);
      const detail = await fetchNewsArticleDetail(item.link);
      if (detail) {
        setArticleDetails((prev) => ({
          ...prev,
          [key]: {
            summary:
              detail.summary && detail.summary.length > (item.summary || '').length
                ? detail.summary
                : item.summary || '',
            imageUrl: detail.imageUrl || item.imageUrl,
          },
        }));
      }
      setLoadingArticleDetail(false);
    },
    [articleDetails]
  );

  const loadBrief = useCallback(async (force = false) => {
    setLoadingBrief(true);
    const data = await fetchDailyBrief(force);
    setDailyBrief(data);
    setLoadingBrief(false);
    if (force) {
      setBriefBannerDismissed(false);
    }
  }, []);

  const openBriefReader = useCallback(
    (targetStoryKey?: string) => {
      const unreadKeysNow = unreadBriefItems.map((it) => it.link || it.id);
      if (unreadKeysNow.length > 0) {
        setSessionNewKeys((prev) => Array.from(new Set([...unreadKeysNow, ...prev])).slice(0, 60));
      }
      const chosenKey = targetStoryKey || unreadKeysNow[0] || null;
      if (targetStoryKey) {
        setBriefTab('all');
      }
      setShowBriefPanel(true);
      setBriefBannerDismissed(true);
      setPosterStudioMsgId(null);
      setDrawerOpen(false);
      setMenuOpen(false);
      if (chosenKey) {
        setFocusedNewsKey(chosenKey);
      }
      if (allBriefItems.length > 0) {
        markBriefAsSeen(allBriefItems);
      }
    },
    [allBriefItems, unreadBriefItems, markBriefAsSeen]
  );

  useEffect(() => {
    if (showBriefPanel && allBriefItems.length > 0) {
      markBriefAsSeen(allBriefItems);
    }
  }, [showBriefPanel, allBriefItems, markBriefAsSeen]);

  // Smoothly scroll straight to the targeted new story when clicking "Soma"
  useEffect(() => {
    if (!showBriefPanel || !focusedNewsKey) return;
    const scrollTimer = window.setTimeout(() => {
      const container = stageScrollRef.current;
      if (!container) return;
      const cards = container.querySelectorAll<HTMLElement>('[data-news-key]');
      const match = Array.from(cards).find((el) => el.dataset.newsKey === focusedNewsKey);
      if (match) {
        match.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        container.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 80);
    const clearTimer = window.setTimeout(() => {
      setFocusedNewsKey(null);
    }, 4000);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [showBriefPanel, focusedNewsKey, briefTab]);

  // Reset scroll tracker when leaving news reader
  useEffect(() => {
    if (!showBriefPanel) {
      setBriefScrollTop(0);
      setSavedBriefScrollTop(0);
    }
  }, [showBriefPanel]);

  const handleStageScroll = useCallback(() => {
    if (!showBriefPanel || !stageScrollRef.current) return;
    const top = stageScrollRef.current.scrollTop;
    setBriefScrollTop(top);
  }, [showBriefPanel]);

  const handleBriefFloatNavClick = useCallback(() => {
    const el = stageScrollRef.current;
    if (!el) return;
    if (briefScrollTop > 180) {
      setSavedBriefScrollTop(briefScrollTop);
      el.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (savedBriefScrollTop > 180) {
      el.scrollTo({ top: savedBriefScrollTop, behavior: 'smooth' });
    }
  }, [briefScrollTop, savedBriefScrollTop]);

  useEffect(() => {
    if (user) {
      void refreshHealth();
      void loadBrief(false);
      const timer = window.setInterval(() => {
        void loadBrief(false);
      }, 15 * 60 * 1000);
      return () => window.clearInterval(timer);
    }
  }, [user, refreshHealth, loadBrief]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const isSending = isAiConvPending(activeConvId);

  const sortedConversations = useMemo(
    () => sortConversations(conversations),
    [conversations]
  );
  const pinnedConversations = useMemo(
    () => sortedConversations.filter((c) => c.pinned),
    [sortedConversations]
  );
  const regularConversations = useMemo(
    () => sortedConversations.filter((c) => !c.pinned),
    [sortedConversations]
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
        icon: BookOpen,
        title: tr('Mwongozo & Notes', 'Study Guide & Notes'),
        prompt: tr(
          'Niandalie notes safi za utangulizi wa Cyber Security zenye vichwa, bullet na jedwali fupi.',
          'Create clean introductory Cyber Security notes with headings, bullets, and a short table.'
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

  const todayDateLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-US', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(dailyBrief?.updatedAt ? new Date(dailyBrief.updatedAt) : new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }, [lang, dailyBrief?.updatedAt]);

  // STRICT ACCOUNT GATE: Completely block M-Ai until user signs in/registers
  if (!user) {
    return (
      <div className="flex min-h-[100dvh] w-full flex-col bg-[#F4F6F9]">
        <header className="flex h-[56px] shrink-0 items-center gap-2 border-b border-white/10 bg-[#075E54] px-3 text-white shadow-sm">
          <button
            type="button"
            onClick={onBack}
            aria-label={tr('Rudi Kijiweni', 'Back to Forum')}
            className="flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <NavSectionIcon section="ai" className="h-8 w-8 shrink-0" />
          <h1 className="truncate font-display text-[16px] font-semibold text-white">M-Ai</h1>
        </header>

        <div className="flex flex-1 items-center justify-center px-4 py-10">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#075E54]/10 text-[#075E54]">
              <Lock className="h-8 w-8" aria-hidden="true" />
            </div>
            <h2
              className="mt-5 font-display text-[22px] font-semibold text-[#0E2640]"
              style={{ textWrap: 'balance' }}
            >
              {tr('Ingia au Jisajili Kutumia M-Ai', 'Sign In or Register to Use M-Ai')}
            </h2>
            <p className="mt-2.5 text-[14px] leading-relaxed text-slate-600">
              {tr(
                'M-Ai inapatikana kwa wanachama waliosajiliwa pekee. Fungua akaunti au ingia ili kuuliza maswali, kuhariri picha, ku-preview code, na kupata habari za leo.',
                'M-Ai is available only to registered members. Sign in or create an account to chat, edit photos, preview code, and read daily news.'
              )}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#075E54] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#064d45]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{tr('Ingia / Jisajili Sasa', 'Sign In / Register')}</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-[13.5px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                {tr('Rudi Kijiweni', 'Back to Forum')}
              </button>
            </div>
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
    setActiveConvId(null);
    setDraft('');
    setPendingAttachments([]);
    setPosterStudioMsgId(null);
    setShowBriefPanel(false);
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
      if (uid) saveAiConversations(uid, next);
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
      if (uid) saveAiConversations(uid, next);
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
    if (uid) saveAiConversations(uid, []);
    setActiveConvId(null);
    setPosterStudioMsgId(null);
    setShowBriefPanel(false);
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
          const text = await file.text();
          added.push({
            kind: 'document',
            name: file.name,
            mimeType: file.type || 'text/plain',
            size: file.size,
            extractedText: text.slice(0, 18000),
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

    setShowBriefPanel(false);
    let convId = targetConvId;
    let convTitle = '';
    let nextHistory = historyBase;

    const displayText =
      clean ||
      tr(
        `Soma na uchambue picha/faili: ${attachmentsToSend.map((a) => a.name).join(', ')}`,
        `Read and analyze: ${attachmentsToSend.map((a) => a.name).join(', ')}`
      );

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
      setConversations(nextList);
    } else {
      convTitle =
        loadAiConversations(uid).find((c) => c.id === convId)?.title ||
        deriveConversationTitle(displayText);
    }

    setDraft('');
    setPendingAttachments([]);

    startBackgroundAiRequest({
      uid,
      convId,
      convTitle,
      message: clean,
      history: nextHistory,
      attachments: attachmentsToSend,
      user,
      userDisplayName,
      isPosterIntent: detectPosterIntent(clean),
    });
  };

  const handleExplainNewsItem = (item: DailyNewsItem) => {
    const key = getNewsKey(item);
    const trSaved = newsTranslations[key];
    const enriched = articleDetails[key];
    const displayTitle = trSaved?.showingSw ? trSaved.title : item.title;
    const baseSummary =
      enriched?.summary && enriched.summary.length > item.summary.length
        ? enriched.summary
        : item.summary;
    const displaySummary = trSaved?.showingSw ? trSaved.summary : baseSummary;
    setActiveNewsItem(null);
    setShowBriefPanel(false);
    const prompt = tr(
      `Nifafanulie kwa Kiswahili kwa kina habari hii na umuhimu wake: "${displayTitle}" (${item.source}). ${displaySummary}`,
      `Explain this news story clearly and why it matters: "${displayTitle}" (${item.source}). ${displaySummary}`
    );
    void dispatchMessage(prompt, activeConvId, messages, [], true);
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
      if (uid) saveAiConversations(uid, next);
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

  const handleExportPdf = (msg: MaloshaAiMessage) => {
    try {
      exportAiResponseToPdf(msg.content);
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
            setShowBriefPanel(false);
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
            <span className="truncate text-[13px] font-medium">{conv.title}</span>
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
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-[56px] shrink-0 items-center justify-between border-b border-slate-200 px-4">
        <span className="text-sm font-semibold text-[#0E2640]">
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

      <div className="flex-1 overflow-y-auto px-2 py-2">
        {sortedConversations.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs leading-relaxed text-slate-500">
              {tr('Bado hakuna mazungumzo.', 'No conversations yet.')}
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

  const briefItems =
    briefTab === 'all'
      ? allBriefItems
      : briefTab === 'tanzania'
        ? tanzaniaBriefItems
        : briefTab === 'sports'
          ? sportsBriefItems
          : briefTab === 'politics'
            ? politicsBriefItems
            : briefTab === 'tech'
              ? techBriefItems
              : briefTab === 'science'
                ? scienceBriefItems
                : worldBriefItems;

  const getCategoryMeta = (cat: DailyNewsCategory) => {
    switch (cat) {
      case 'tanzania':
        return {
          label: tr('Tanzania', 'Tanzania'),
          Icon: MapPin,
          tone: activeMAiTheme.isDark ? 'text-emerald-300' : 'text-[#075E54]',
        };
      case 'sports':
        return {
          label: tr('Michezo', 'Sports'),
          Icon: Trophy,
          tone: activeMAiTheme.isDark ? 'text-amber-300' : 'text-[#B45309]',
        };
      case 'politics':
        return {
          label: tr('Siasa', 'Politics'),
          Icon: Landmark,
          tone: activeMAiTheme.isDark ? 'text-rose-300' : 'text-[#9F1239]',
        };
      case 'tech':
        return {
          label: tr('Teknolojia', 'Tech'),
          Icon: Code2,
          tone: activeMAiTheme.isDark ? 'text-cyan-300' : 'text-[#0E7490]',
        };
      case 'science':
        return {
          label: tr('Ugunduzi', 'Science'),
          Icon: FlaskConical,
          tone: activeMAiTheme.isDark ? 'text-violet-300' : 'text-[#6D28D9]',
        };
      case 'world':
      default:
        return {
          label: tr('Dunia', 'World'),
          Icon: Globe,
          tone: activeMAiTheme.isDark ? 'text-sky-300' : 'text-[#0E2640]',
        };
    }
  };

  const formatNewsDate = (iso?: string) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      const ms = d.getTime();
      if (Number.isNaN(ms) || ms <= 0) return '';
      const diffMin = Math.floor((Date.now() - ms) / 60000);
      if (diffMin >= 0 && diffMin < 60) {
        return diffMin <= 1
          ? tr('Sasa hivi', 'Just now')
          : tr(`Dakika ${diffMin} zilizopita`, `${diffMin}m ago`);
      }
      const nowDate = new Date();
      const isToday = d.toDateString() === nowDate.toDateString();
      const yest = new Date(nowDate);
      yest.setDate(nowDate.getDate() - 1);
      const isYesterday = d.toDateString() === yest.toDateString();
      const hm = new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(d);
      if (isToday) return tr(`Leo · ${hm}`, `Today · ${hm}`);
      if (isYesterday) return tr(`Jana · ${hm}`, `Yesterday · ${hm}`);
      return new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(d);
    } catch {
      return '';
    }
  };

  const renderNewsCard = (item: DailyNewsItem, compact = false) => {
    const key = getNewsKey(item);
    const enriched = articleDetails[key];
    const resolvedImage = enriched?.imageUrl || item.imageUrl;
    const hasValidImage = Boolean(resolvedImage && !failedNewsImgs[item.id]);
    const isUnread = !seenBriefIds.includes(key) || sessionNewKeys.includes(key);
    const isFocused = focusedNewsKey === key;
    const savedTr = newsTranslations[key];
    const showingSw = Boolean(savedTr?.showingSw);
    const isTranslating = Boolean(translatingNewsKeys[key]);
    const canTranslate = Boolean(savedTr) || isLikelyEnglishNewsItem(item);
    const baseSummary =
      enriched?.summary && enriched.summary.length > item.summary.length
        ? enriched.summary
        : item.summary;
    const displayTitle = showingSw && savedTr?.title ? savedTr.title : item.title;
    const displaySummary = showingSw && savedTr?.summary ? savedTr.summary : baseSummary;
    const catMeta = getCategoryMeta(item.category);
    const CatIcon = catMeta.Icon;

    return (
      <article
        key={key}
        data-news-key={key}
        className={`flex flex-col overflow-hidden rounded-2xl border transition-all duration-300 ${
          isFocused
            ? 'border-[#075E54] ring-2 ring-[#075E54]/45 shadow-md'
            : activeMAiTheme.isDark
              ? 'border-white/10 bg-white/[0.04] hover:border-emerald-400/40'
              : 'border-slate-200/90 bg-white hover:border-[#075E54]/40'
        } ${activeMAiTheme.isDark ? 'bg-white/[0.04]' : 'bg-white'}`}
      >
        {hasValidImage && (
          <button
            type="button"
            onClick={() => void openFullArticle(item)}
            className="relative block aspect-[16/9] w-full overflow-hidden bg-slate-200/60 text-left focus:outline-none"
          >
            <img
              src={resolvedImage}
              alt={displayTitle}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedNewsImgs((prev) => ({ ...prev, [item.id]: true }))
              }
              className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
            />
          </button>
        )}

        <div className="flex flex-1 flex-col justify-between gap-3 p-3.5 text-left">
          <div className="min-w-0">
            <div
              className={`flex flex-wrap items-center gap-1.5 text-[11px] ${
                activeMAiTheme.isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              <span className={`inline-flex items-center gap-1 font-semibold ${catMeta.tone}`}>
                <CatIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{catMeta.label}</span>
              </span>
              <span>·</span>
              <span
                className={`font-semibold ${
                  activeMAiTheme.isDark ? 'text-slate-200' : 'text-slate-700'
                }`}
              >
                {item.source}
              </span>
              {formatNewsDate(item.publishedAt) && (
                <span className="tabular-nums">· {formatNewsDate(item.publishedAt)}</span>
              )}
              {isUnread && (
                <span
                  className={`font-bold ${
                    activeMAiTheme.isDark ? 'text-amber-300' : 'text-[#B45309]'
                  }`}
                >
                  · {tr('Mpya', 'New')}
                </span>
              )}
              {showingSw && (
                <span
                  className={`font-semibold ${
                    activeMAiTheme.isDark ? 'text-emerald-300' : 'text-[#075E54]'
                  }`}
                >
                  · {tr('Kiswahili', 'Swahili')}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void openFullArticle(item)}
              className="mt-1.5 block w-full text-left focus:outline-none"
            >
              <h4
                className={`font-display text-[15px] font-semibold leading-snug hover:underline ${
                  compact ? 'line-clamp-2' : ''
                } ${activeMAiTheme.isDark ? 'text-white' : 'text-[#0E2640]'}`}
              >
                {displayTitle}
              </h4>
            </button>

            {displaySummary && (
              <div
                className={`mt-2 space-y-2 text-[13px] leading-relaxed ${
                  compact ? 'line-clamp-3' : ''
                } ${activeMAiTheme.isDark ? 'text-slate-200/90' : 'text-slate-700'}`}
              >
                {displaySummary
                  .split(/\n+/)
                  .filter(Boolean)
                  .map((para, pIdx) => (
                    <p key={pIdx}>{para}</p>
                  ))}
              </div>
            )}
          </div>

          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[12px] ${
              activeMAiTheme.isDark ? 'border-white/10' : 'border-slate-100'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <button
                type="button"
                onClick={() => void openFullArticle(item)}
                className={`inline-flex items-center gap-1 font-semibold hover:underline ${
                  activeMAiTheme.isDark ? 'text-white' : 'text-[#0E2640]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr('Soma Yote', 'Read Full')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleExplainNewsItem(item)}
                className={`font-semibold hover:underline ${
                  activeMAiTheme.isDark ? 'text-emerald-300' : 'text-[#075E54]'
                }`}
              >
                {tr('Fafanua na M-Ai', 'Explain with M-Ai')}
              </button>

              {canTranslate && (
                <button
                  type="button"
                  disabled={isTranslating}
                  onClick={() => void handleToggleTranslateNews(item)}
                  className={`inline-flex items-center gap-1 font-semibold hover:underline disabled:opacity-60 ${
                    showingSw
                      ? activeMAiTheme.isDark
                        ? 'text-amber-300'
                        : 'text-[#B45309]'
                      : activeMAiTheme.isDark
                        ? 'text-sky-300'
                        : 'text-[#1D4E89]'
                  }`}
                >
                  {isTranslating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isTranslating
                      ? tr('Inatafsiri…', 'Translating…')
                      : showingSw
                        ? tr('Asili (EN)', 'Original (EN)')
                        : tr('Tafsiri (SW)', 'Translate (SW)')}
                  </span>
                </button>
              )}
            </div>

            <a
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 font-medium ${
                activeMAiTheme.isDark
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{tr('Chanzo', 'Source')}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </article>
    );
  };

  const briefTabs: Array<{ id: 'all' | DailyNewsCategory; label: string; count: number }> = [
    { id: 'all', label: tr('Zote', 'All'), count: allBriefItems.length },
    { id: 'tanzania', label: tr('Tanzania', 'Tanzania'), count: tanzaniaBriefItems.length },
    { id: 'sports', label: tr('Michezo', 'Sports'), count: sportsBriefItems.length },
    { id: 'tech', label: tr('Teknolojia', 'Tech'), count: techBriefItems.length },
    { id: 'politics', label: tr('Siasa', 'Politics'), count: politicsBriefItems.length },
    { id: 'science', label: tr('Ugunduzi', 'Science'), count: scienceBriefItems.length },
    { id: 'world', label: tr('Dunia', 'World'), count: worldBriefItems.length },
  ];

  const dailyBriefCard = (
    <section
      className={`w-full overflow-hidden rounded-2xl border shadow-xs ${
        activeMAiTheme.isDark
          ? 'border-white/10 bg-slate-900/90 text-slate-100'
          : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      <div
        className={`border-b px-3.5 pt-3 pb-2.5 sm:px-5 ${
          activeMAiTheme.isDark
            ? 'border-white/10 bg-white/[0.03]'
            : 'border-slate-100 bg-slate-50/90'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {showBriefPanel && (
              <button
                type="button"
                onClick={() => setShowBriefPanel(false)}
                aria-label={tr('Rudi kwenye Mazungumzo', 'Back to Chat')}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  activeMAiTheme.isDark
                    ? 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                    : 'border-slate-200 bg-white text-[#0E2640] hover:bg-slate-100'
                }`}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <Newspaper
              className={`h-4 w-4 shrink-0 ${
                activeMAiTheme.isDark ? 'text-emerald-300' : 'text-[#075E54]'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0 leading-tight">
              <h3
                className={`truncate text-[14.5px] font-semibold ${
                  activeMAiTheme.isDark ? 'text-white' : 'text-[#0E2640]'
                }`}
              >
                {tr('Habari za Leo · Tanzania & Dunia', 'Daily Briefing · Tanzania & World')}
              </h3>
              <p
                className={`text-[11px] font-medium tabular-nums ${
                  activeMAiTheme.isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                {todayDateLabel} · {allBriefItems.length} {tr('habari · Mpya juu', 'stories · Newest first')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={loadingBrief}
              onClick={() => void loadBrief(true)}
              aria-label={tr('Sasisha habari', 'Refresh news')}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors disabled:opacity-50 ${
                activeMAiTheme.isDark
                  ? 'text-slate-300 hover:bg-white/10'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingBrief ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
            {!showBriefPanel && (
              <button
                type="button"
                onClick={() => openBriefReader()}
                className="rounded-lg bg-[#075E54] px-2.5 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#064E46]"
              >
                {tr('Soma Zote', 'Open Reader')}
              </button>
            )}
            {showBriefPanel && (
              <button
                type="button"
                onClick={() => setShowBriefPanel(false)}
                aria-label={tr('Funga habari', 'Close briefing')}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  activeMAiTheme.isDark
                    ? 'text-slate-300 hover:bg-white/10'
                    : 'text-slate-500 hover:bg-slate-200/70'
                }`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div
          className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[12px] font-semibold"
          style={{ scrollbarWidth: 'none' }}
        >
          {briefTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBriefTab(tab.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 whitespace-nowrap transition-colors ${
                briefTab === tab.id
                  ? 'bg-[#075E54] text-white shadow-xs'
                  : activeMAiTheme.isDark
                    ? 'bg-white/10 text-slate-300 hover:bg-white/15 hover:text-white'
                    : 'bg-slate-200/75 text-slate-700 hover:bg-slate-300/70 hover:text-slate-900'
              }`}
            >
              {tab.label}
              {tab.count > 0 && (
                <span className={`ml-1 tabular-nums text-[10.5px] ${briefTab === tab.id ? 'text-white/85' : 'opacity-70'}`}>
                  ({tab.count})
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="p-3 sm:p-4">
        {loadingBrief && briefItems.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#075E54]" aria-hidden="true" />
            <span>{tr('Inaleta habari mpya za leo…', 'Fetching today’s updates…')}</span>
          </div>
        ) : briefItems.length === 0 ? (
          <p className="py-5 text-center text-xs text-slate-500">
            {dailyBrief?.error ||
              tr('Hakuna habari zilizoletwa kwa sasa. Bonyeza sasisha.', 'No updates available yet. Tap refresh.')}
          </p>
        ) : (
          <div
            className={`grid grid-cols-1 gap-3.5 ${
              showBriefPanel ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'
            }`}
          >
            {(showBriefPanel ? briefItems : briefItems.slice(0, 4)).map((item) =>
              renderNewsCard(item, !showBriefPanel)
            )}
          </div>
        )}
      </div>
    </section>
  );

  const statusText = 'Malosha AI';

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

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact sticky top bar */}
        <header
          className="flex h-[56px] shrink-0 items-center justify-between gap-1 border-b border-white/10 px-1.5 text-white shadow-sm sm:gap-2 sm:px-4"
          style={{
            backgroundColor: activeMAiTheme.isDark
              ? activeMAiTheme.footerBackground
              : activeMAiTheme.previewSwatches[2] || '#075E54',
          }}
        >
          <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label={tr('Rudi Kijiweni', 'Back to Forum')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 sm:h-10 sm:w-10"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="flex shrink-0 items-center gap-2">
              <NavSectionIcon section="ai" className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
              <div className="shrink-0 leading-tight">
                <h1 className="whitespace-nowrap font-display text-[15px] font-semibold tracking-tight text-white sm:text-[16px]">
                  M-Ai
                </h1>
                <p className="whitespace-nowrap text-[11px] font-medium text-white/85">{statusText}</p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-0 sm:gap-1">
            <button
              type="button"
              onClick={() => setThemeDrawerOpen((v) => !v)}
              aria-label={tr('Badili Mandhari ya M-Ai', 'Change M-Ai Theme')}
              title={tr('Mandhari ya M-Ai (Themes)', 'M-Ai Themes')}
              className={`flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors sm:h-10 sm:w-10 ${
                themeDrawerOpen ? 'bg-white/25' : 'hover:bg-white/15'
              }`}
            >
              <Palette className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void handleShareMAiLink()}
              aria-label={tr('Shiriki link ya M-Ai', 'Share M-Ai link')}
              title={tr('Shiriki link ya M-Ai', 'Share M-Ai link')}
              className="flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 sm:h-10 sm:w-10"
            >
              <Share2 className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (showBriefPanel) {
                  setShowBriefPanel(false);
                } else {
                  openBriefReader(unreadBriefItems[0] ? getNewsKey(unreadBriefItems[0]) : undefined);
                }
              }}
              aria-label={tr('Habari za Leo', 'Daily News')}
              title={tr('Habari za Leo · Tech & Dunia', 'Daily Tech & World News')}
              className={`relative flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors sm:h-10 sm:w-10 ${
                showBriefPanel ? 'bg-white/20' : 'hover:bg-white/15'
              }`}
            >
              <Newspaper className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]" aria-hidden="true" />
              {unreadBriefCount > 0 && !showBriefPanel && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9.5px] font-bold leading-none text-slate-950 shadow-xs tabular-nums">
                  {unreadBriefCount > 9 ? '9+' : unreadBriefCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleStartNewChat}
              aria-label={tr('Mazungumzo mapya', 'New chat')}
              title={tr('Mazungumzo mapya', 'New chat')}
              className="flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 sm:h-10 sm:w-10"
            >
              <MessageSquarePlus className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={tr('Historia ya mazungumzo', 'Conversation history')}
              title={tr('Historia', 'History')}
              className="flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 sm:h-10 sm:w-10 lg:hidden"
            >
              <History className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]" aria-hidden="true" />
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label={tr('Chaguo zaidi', 'More options')}
                aria-expanded={menuOpen}
                className="flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 sm:h-10 sm:w-10"
              >
                <MoreVertical className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full z-40 mt-1.5 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-slate-800 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setThemeDrawerOpen((v) => !v);
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                  >
                    <Palette className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                    <span>{tr('Badili Mandhari (Themes)', 'Change M-Ai Theme')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareMAiLink()}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                  >
                    <Share2 className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                    <span>{tr('Shiriki / Nakili Link ya M-Ai', 'Share / Copy M-Ai Link')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openStudio('editor')}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                    <span>{tr('M-Ai Studio (Picha/Katuni)', 'M-Ai Visual Studio')}</span>
                  </button>

                  {activeConversation && (
                    <button
                      type="button"
                      onClick={() => handleTogglePin(activeConversation.id)}
                      className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-slate-50"
                    >
                      {activeConversation.pinned ? (
                        <PinOff className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                      ) : (
                        <Pin className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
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
                    {health?.online === false ? (
                      <WifiOff className="h-4 w-4 text-rose-600" aria-hidden="true" />
                    ) : (
                      <Wifi className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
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

        {/* Inline M-Ai Theme Strip (NOT a popup!) */}
        {themeDrawerOpen && (
          <div
            className={`shrink-0 border-b px-3 py-2.5 transition-colors sm:px-5 ${
              activeMAiTheme.isDark
                ? 'border-white/10 bg-slate-900/95 text-slate-100'
                : 'border-slate-200 bg-white/95 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2">
              <div className="flex min-w-0 items-center gap-2">
                <Palette className="h-4 w-4 shrink-0 text-[#00A884]" aria-hidden="true" />
                <span className="truncate text-xs font-bold">
                  {tr('Chagua Mandhari ya M-Ai (Yanahifadhiwa kwako tu)', 'Choose M-Ai Theme (Saved locally)')}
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
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {MAI_THEMES.map((preset) => {
                const selected = preset.id === activeMAiTheme.id;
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
                          className={`h-3.5 w-3.5 ${preset.isDark ? 'text-emerald-300' : 'text-[#075E54]'}`}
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
          </div>
        )}

        {/* In-M-Ai New News Alert Strip (strictly inside active chats, never crowding New Chat) */}
        {!showBriefPanel && messages.length > 0 && unreadBriefCount > 0 && !briefBannerDismissed && unreadBriefItems[0] && (
          <div
            className={`flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2 text-xs sm:px-5 ${
              activeMAiTheme.isDark
                ? 'border-white/10 bg-emerald-950/75 text-emerald-100'
                : 'border-emerald-200/80 bg-emerald-50/95 text-[#0E2640]'
            }`}
          >
            <button
              type="button"
              onClick={() => openBriefReader(getNewsKey(unreadBriefItems[0]))}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <Bell
                className={`h-4 w-4 shrink-0 ${
                  activeMAiTheme.isDark ? 'text-amber-300' : 'text-[#075E54]'
                }`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate">
                <strong className="font-semibold">
                  {tr(
                    `Habari mpya ${unreadBriefCount}:`,
                    `${unreadBriefCount} new stories:`
                  )}
                </strong>{' '}
                {newsTranslations[getNewsKey(unreadBriefItems[0])]?.showingSw
                  ? newsTranslations[getNewsKey(unreadBriefItems[0])].title
                  : unreadBriefItems[0].title}
              </span>
            </button>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => openBriefReader(getNewsKey(unreadBriefItems[0]))}
                className="rounded-lg bg-[#075E54] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#064E46]"
              >
                {tr('Soma', 'Read')}
              </button>
              <button
                type="button"
                onClick={() => setBriefBannerDismissed(true)}
                aria-label={tr('Funga taarifa', 'Dismiss alert')}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* FULL-PAGE Scrollable Stage: Dedicated News Reader OR Chat Stage */}
        <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={stageScrollRef}
          onScroll={handleStageScroll}
          className="flex-1 overflow-y-auto overscroll-contain"
        >
          <div className="flex min-h-full w-full flex-col px-1.5 py-3 sm:px-4 lg:px-6">
            {showBriefPanel ? (
              <div className="w-full flex-1 pb-14">{dailyBriefCard}</div>
            ) : messages.length === 0 ? (
              <div className="my-auto flex w-full flex-col items-center justify-center py-6">
                <div className="flex w-full max-w-4xl flex-col items-center text-center">
                  <NavSectionIcon section="ai" className="h-14 w-14 shadow-sm" />
                  <h2
                    className={`mt-3 font-display text-[24px] font-semibold leading-tight sm:text-[28px] ${
                      activeMAiTheme.isDark ? 'text-white' : 'text-[#0E2640]'
                    }`}
                    style={{ textWrap: 'balance' }}
                  >
                    {tr('Nikusaidie nini leo?', 'How can I help today?')}
                  </h2>
                  <p
                    className={`mt-1.5 max-w-2xl text-[14px] leading-relaxed ${
                      activeMAiTheme.isDark ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {tr(
                      'Uliza chochote, tatua maswali na fomula za Hisabati, Kemia, Fizikia na Biolojia, pakia picha/PDF, andika code zenye live preview, au hamisha PDF na Excel.',
                      'Ask anything, solve Math, Chemistry, Physics, and Biology formulas step by step, upload images/PDFs, write code with live preview, or export PDF and Excel.'
                    )}
                  </p>

                  <div className="mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {quickPrompts.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.title}
                          type="button"
                          onClick={() =>
                            void dispatchMessage(item.prompt, activeConvId, messages, [], true)
                          }
                          className={`flex min-h-[72px] items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors active:scale-[0.99] ${
                            activeMAiTheme.isDark
                              ? 'border-white/15 bg-white/5 hover:border-emerald-400/50 hover:bg-white/10'
                              : 'border-slate-200 bg-white hover:border-[#075E54]/40 hover:bg-emerald-50/40'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              activeMAiTheme.isDark
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-[#075E54]/10 text-[#075E54]'
                            }`}
                          >
                            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <span
                              className={`block text-[13.5px] font-semibold ${
                                activeMAiTheme.isDark ? 'text-white' : 'text-[#0E2640]'
                              }`}
                            >
                              {item.title}
                            </span>
                            <span
                              className={`mt-0.5 line-clamp-2 block text-[12px] leading-snug ${
                                activeMAiTheme.isDark ? 'text-slate-300' : 'text-slate-600'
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
            ) : (
              <div className="w-full space-y-4">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  const isLastAssistant = !isUser && idx === messages.length - 1;
                  const hasTables = !isUser && parseMarkdownTables(msg.content).length > 0;

                  if (isUser) {
                    return (
                      <div key={msg.id} className="flex w-full flex-col items-end">
                        <div
                          className="max-w-[82%] rounded-2xl rounded-tr-md px-4 py-2.5 text-[14.5px] leading-relaxed shadow-sm sm:max-w-[66%]"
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
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        </div>
                        <span
                          className="mt-1 px-1 text-[11px] tabular-nums"
                          style={{ color: activeMAiTheme.ownMetaText }}
                        >
                          {formatMsgTime(msg.createdAt)}
                        </span>
                      </div>
                    );
                  }

                  const isMsgStreaming = streamingState?.msgId === msg.id;
                  const visibleContent = isMsgStreaming
                    ? msg.content.slice(0, streamingState.shownChars)
                    : msg.content;

                  return (
                    <div key={msg.id} className="w-full">
                      <div
                        className={`w-full overflow-hidden rounded-2xl border px-3.5 py-3.5 shadow-xs sm:px-6 ${
                          msg.error
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
                            : activeMAiTheme.isDark
                              ? 'border-white/10'
                              : 'border-slate-200/90'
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

                      {!isMsgStreaming && (
                        <div
                          className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] ${
                            activeMAiTheme.isDark ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          <span className="tabular-nums">{formatMsgTime(msg.createdAt)}</span>
                          {!msg.error && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg)}
                                className={`inline-flex min-h-[28px] items-center gap-1 font-medium transition-colors ${
                                  activeMAiTheme.isDark
                                    ? 'text-slate-200 hover:text-emerald-300'
                                    : 'text-slate-600 hover:text-[#075E54]'
                                }`}
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-[#00A884]" aria-hidden="true" />
                                    <span>{tr('Imenakiliwa', 'Copied')}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{tr('Nakili', 'Copy')}</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportPdf(msg)}
                                className={`inline-flex min-h-[28px] items-center gap-1 font-medium transition-colors ${
                                  activeMAiTheme.isDark
                                    ? 'text-slate-200 hover:text-emerald-300'
                                    : 'text-slate-600 hover:text-[#075E54]'
                                }`}
                              >
                                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportExcel(msg)}
                                className={`inline-flex min-h-[28px] items-center gap-1 font-medium transition-colors ${
                                  activeMAiTheme.isDark
                                    ? 'text-slate-200 hover:text-emerald-300'
                                    : 'text-slate-600 hover:text-[#075E54]'
                                }`}
                              >
                                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Excel</span>
                              </button>
                              {hasTables && (
                                <button
                                  type="button"
                                  onClick={() => handleExportCsv(msg)}
                                  className={`inline-flex min-h-[28px] items-center gap-1 font-medium transition-colors ${
                                    activeMAiTheme.isDark
                                      ? 'text-slate-200 hover:text-emerald-300'
                                      : 'text-slate-600 hover:text-[#075E54]'
                                  }`}
                                >
                                  <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>CSV</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setPosterStudioMsgId((cur) => (cur === msg.id ? null : msg.id))
                                }
                                className={`inline-flex min-h-[28px] items-center gap-1 font-medium transition-colors ${
                                  activeMAiTheme.isDark
                                    ? 'text-slate-200 hover:text-emerald-300'
                                    : 'text-slate-600 hover:text-[#075E54]'
                                }`}
                              >
                                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Poster</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveReplyToSlideDraft(msg)}
                                title={tr('Hifadhi kwenye rasimu ya Slide (bila kutumia data ya seva)', 'Save to Slide local draft')}
                                className={`inline-flex min-h-[28px] items-center gap-1 font-medium transition-colors ${
                                  activeMAiTheme.isDark
                                    ? 'text-slate-200 hover:text-emerald-300'
                                    : 'text-slate-600 hover:text-[#075E54]'
                                }`}
                              >
                                <span>→ Slide</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveReplyToDiaryDraft(msg)}
                                title={tr('Hifadhi kwenye rasimu ya Dayari (bila kutumia data ya seva)', 'Save to Diary local draft')}
                                className={`inline-flex min-h-[28px] items-center gap-1 font-medium transition-colors ${
                                  activeMAiTheme.isDark
                                    ? 'text-slate-200 hover:text-emerald-300'
                                    : 'text-slate-600 hover:text-[#075E54]'
                                }`}
                              >
                                <span>→ Dayari</span>
                              </button>
                            </>
                          )}
                          {isLastAssistant && !isSending && (
                            <button
                              type="button"
                              onClick={handleRegenerateLast}
                              className={`inline-flex min-h-[28px] items-center gap-1 font-medium transition-colors ${
                                activeMAiTheme.isDark
                                  ? 'text-slate-200 hover:text-emerald-300'
                                  : 'text-slate-600 hover:text-[#075E54]'
                              }`}
                            >
                              {msg.error ? (
                                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{tr('Jaribu tena', 'Retry')}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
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

        {showBriefPanel && (briefScrollTop > 180 || savedBriefScrollTop > 180) && (
          <button
            type="button"
            onClick={handleBriefFloatNavClick}
            aria-label={
              briefScrollTop > 180
                ? tr('Rudi juu', 'Scroll to top')
                : tr('Rudi nilipokuwa nasoma', 'Return to reading position')
            }
            title={
              briefScrollTop > 180
                ? tr('Rudi juu', 'Scroll to top')
                : tr('Rudi nilipokuwa nasoma', 'Return to reading position')
            }
            className={`absolute right-3.5 bottom-4 z-20 flex h-10 w-10 items-center justify-center rounded-full border shadow-md transition-all active:scale-95 sm:right-5 ${
              activeMAiTheme.isDark
                ? 'border-white/20 bg-slate-800/95 text-emerald-300 hover:bg-slate-700'
                : 'border-slate-200 bg-white/95 text-[#075E54] hover:bg-emerald-50'
            }`}
          >
            {briefScrollTop > 180 ? (
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
        </div>

        {/* FULL-PAGE Sticky mobile-safe composer */}
        <div
          className={`shrink-0 border-t px-2.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:px-5 lg:px-7 ${
            activeMAiTheme.isDark ? 'border-white/10 text-slate-100' : 'border-slate-200'
          }`}
          style={{ backgroundColor: activeMAiTheme.footerBackground }}
        >
          {pendingAttachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {pendingAttachments.map((att, idx) => (
                <div
                  key={`${att.name}-${idx}`}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] text-slate-800"
                >
                  {att.kind === 'image' && att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="h-7 w-7 rounded object-cover"
                    />
                  ) : (
                    <FileText className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                  )}
                  <div className="min-w-0 leading-tight">
                    <p className="max-w-[160px] truncate font-medium">{att.name}</p>
                    <p className="text-[10.5px] text-slate-500">{formatFileSize(att.size)}</p>
                  </div>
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

          <form onSubmit={handleSubmit} className="flex w-full items-end gap-1.5 sm:gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.txt,.md,.csv,.json,.html,.css,.js,.ts,.tsx,.py"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />

            <button
              type="button"
              disabled={processingFile || isSending}
              onClick={() => fileInputRef.current?.click()}
              aria-label={tr('Ambatanisha picha au faili', 'Attach image or document')}
              title={tr('Pakia picha au PDF/faili', 'Upload image or PDF/document')}
              className={`flex h-[46px] w-[42px] shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
                activeMAiTheme.isDark
                  ? 'text-slate-200 hover:bg-white/10 hover:text-emerald-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#075E54]'
              }`}
            >
              {processingFile ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#00A884]" aria-hidden="true" />
              ) : (
                <Paperclip className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => openStudio('editor')}
              aria-label={tr('M-Ai Studio', 'M-Ai Studio')}
              title={tr('Hariri Picha, Katuni & Poster', 'Edit Photos, Cartoons & Posters')}
              className={`flex h-[46px] w-[42px] shrink-0 items-center justify-center rounded-full transition-colors ${
                activeMAiTheme.isDark
                  ? 'text-slate-200 hover:bg-white/10 hover:text-emerald-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#075E54]'
              }`}
            >
              <Palette className="h-5 w-5" aria-hidden="true" />
            </button>

            <div
              className={`flex min-h-[46px] flex-1 items-end rounded-2xl border px-3.5 py-2 transition-colors ${
                activeMAiTheme.isDark
                  ? 'border-white/15 bg-white/10 focus-within:border-emerald-400 focus-within:bg-white/15'
                  : 'border-slate-300 bg-[#F8FAFC] focus-within:border-[#075E54] focus-within:bg-white'
              }`}
            >
              <textarea
                ref={textareaRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={tr('Andika swali lako hapa…', 'Ask M-Ai anything…')}
                disabled={isSending}
                className={`max-h-[136px] min-h-[26px] w-full resize-none bg-transparent text-[15px] leading-snug focus:outline-none disabled:opacity-60 ${
                  activeMAiTheme.isDark
                    ? 'text-white placeholder:text-slate-300'
                    : 'text-slate-900 placeholder:text-slate-500'
                }`}
              />
            </div>

            {isSending || streamingState ? (
              <button
                type="button"
                onClick={handleStop}
                aria-label={tr('Simamisha', 'Stop')}
                className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-rose-600 text-white shadow-sm transition-colors hover:bg-rose-700 active:scale-[0.97]"
              >
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draft.trim() && pendingAttachments.length === 0}
                aria-label={tr('Tuma swali', 'Send message')}
                className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-[#075E54] text-white shadow-sm transition-colors hover:bg-[#064d45] active:scale-[0.97] disabled:bg-slate-300 disabled:text-slate-500"
              >
                <Send className="h-[19px] w-[19px]" aria-hidden="true" />
              </button>
            )}
          </form>
        </div>
      </div>

      {/* In-App Full News Article Reader Modal */}
      {activeNewsItem && (() => {
        const key = getNewsKey(activeNewsItem);
        const enriched = articleDetails[key];
        const savedTr = newsTranslations[key];
        const showingSw = Boolean(savedTr?.showingSw);
        const isTranslating = Boolean(translatingNewsKeys[key]);
        const canTranslate = Boolean(savedTr) || isLikelyEnglishNewsItem(activeNewsItem);
        const heroImg = enriched?.imageUrl || activeNewsItem.imageUrl;
        const baseSummary =
          enriched?.summary && enriched.summary.length > activeNewsItem.summary.length
            ? enriched.summary
            : activeNewsItem.summary;
        const displayTitle = showingSw && savedTr?.title ? savedTr.title : activeNewsItem.title;
        const displaySummary = showingSw && savedTr?.summary ? savedTr.summary : baseSummary;
        const catMeta = getCategoryMeta(activeNewsItem.category);
        const CatIcon = catMeta.Icon;

        return (
          <div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setActiveNewsItem(null)}
          >
            <div
              className={`flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-2xl ${
                activeMAiTheme.isDark
                  ? 'border-white/15 bg-slate-900 text-slate-100'
                  : 'border-slate-200 bg-white text-slate-900'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className={`flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3 ${
                  activeMAiTheme.isDark ? 'border-white/10' : 'border-slate-100'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2 text-[12px]">
                  <span className={`inline-flex shrink-0 items-center gap-1 font-semibold ${catMeta.tone}`}>
                    <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{catMeta.label}</span>
                  </span>
                  <span className="truncate opacity-70">· {activeNewsItem.source}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveNewsItem(null)}
                  aria-label={tr('Funga', 'Close')}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                    activeMAiTheme.isDark
                      ? 'text-slate-300 hover:bg-white/10'
                      : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain">
                {heroImg && !failedNewsImgs[activeNewsItem.id] && (
                  <div className="aspect-[16/9] w-full overflow-hidden bg-slate-200/70">
                    <img
                      src={heroImg}
                      alt={displayTitle}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedNewsImgs((prev) => ({ ...prev, [activeNewsItem.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}

                <div className="p-4 sm:p-6">
                  {formatNewsDate(activeNewsItem.publishedAt) && (
                    <p
                      className={`text-[11.5px] font-medium tabular-nums ${
                        activeMAiTheme.isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      {formatNewsDate(activeNewsItem.publishedAt)}
                      {showingSw ? ` · ${tr('Imetafsiriwa (Kiswahili)', 'Translated (Swahili)')}` : ''}
                    </p>
                  )}

                  <h3
                    className={`mt-1.5 font-display text-[19px] font-bold leading-snug sm:text-[22px] ${
                      activeMAiTheme.isDark ? 'text-white' : 'text-[#0E2640]'
                    }`}
                  >
                    {displayTitle}
                  </h3>

                  {loadingArticleDetail && (
                    <div className="mt-3 inline-flex items-center gap-2 text-[12px] text-[#075E54]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>{tr('Inaleta maelezo kamili…', 'Loading full details…')}</span>
                    </div>
                  )}

                  <div
                    className={`mt-4 space-y-3.5 text-[14.5px] leading-relaxed ${
                      activeMAiTheme.isDark ? 'text-slate-200' : 'text-slate-700'
                    }`}
                  >
                    {displaySummary ? (
                      displaySummary
                        .split(/\n+/)
                        .filter(Boolean)
                        .map((para, idx) => <p key={idx}>{para}</p>)
                    ) : (
                      <p className="italic opacity-75">
                        {tr(
                          'Bonyeza "Fafanua na M-Ai" kupata uchambuzi kamili au fungua chanzo rasmi.',
                          'Tap "Explain with M-Ai" for a detailed briefing or open the source.'
                        )}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${
                  activeMAiTheme.isDark
                    ? 'border-white/10 bg-slate-900/95'
                    : 'border-slate-100 bg-slate-50/95'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExplainNewsItem(activeNewsItem)}
                    className="rounded-xl bg-[#075E54] px-3.5 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#064E46]"
                  >
                    {tr('Fafanua na M-Ai', 'Explain with M-Ai')}
                  </button>

                  {canTranslate && (
                    <button
                      type="button"
                      disabled={isTranslating}
                      onClick={() => void handleToggleTranslateNews(activeNewsItem)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition-colors disabled:opacity-60 ${
                        activeMAiTheme.isDark
                          ? 'border-white/15 bg-white/5 text-sky-300 hover:bg-white/10'
                          : 'border-slate-200 bg-white text-[#1D4E89] hover:bg-slate-100'
                      }`}
                    >
                      {isTranslating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {showingSw ? tr('Asili (EN)', 'Original (EN)') : tr('Tafsiri (SW)', 'Translate (SW)')}
                      </span>
                    </button>
                  )}
                </div>

                <a
                  href={activeNewsItem.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition-colors ${
                    activeMAiTheme.isDark
                      ? 'border-white/15 text-slate-200 hover:bg-white/10'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{tr('Soma Chanzo', 'Read Source')}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        );
      })()}

      {/* M-Ai Visual Studio Modal (Photo Editor, Cartoon Generator, Poster Maker) */}
      <MAiVisualStudioModal
        isOpen={studioOpen}
        initialTab={studioInitialTab}
        initialImageUrl={studioImageUrl}
        onClose={() => setStudioOpen(false)}
        onToast={onToast}
      />
    </div>
  );
};
