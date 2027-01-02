import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Code2,
  Copy,
  Eye,
  Maximize2,
  Monitor,
  Play,
  RefreshCw,
  Smartphone,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { renderHighlightedCode } from '../utils/codeSyntaxHighlighter';

export interface BundledWebCodeProps {
  html: string;
  css?: string;
  js?: string;
  label?: string;
  mode?: 'web' | 'js';
  onCopied?: () => void;
}

interface ConsoleEntry {
  level: 'log' | 'warn' | 'error';
  text: string;
}

const CONSOLE_BRIDGE_SCRIPT = `<script>
(function(){
  var safeStr = function(v){
    try {
      if (v === undefined) return 'undefined';
      if (v === null) return 'null';
      if (typeof v === 'object') return JSON.stringify(v, null, 2);
      return String(v);
    } catch (e) { return '[object]'; }
  };
  var emit = function(level, args){
    try {
      parent.postMessage({ __maiConsole: true, level: level, text: Array.prototype.slice.call(args).map(safeStr).join(' ') }, '*');
    } catch (e) {}
  };
  ['log','warn','error'].forEach(function(lv){
    var orig = console[lv];
    console[lv] = function(){
      emit(lv, arguments);
      if (orig) try { orig.apply(console, arguments); } catch (e) {}
    };
  });
  window.addEventListener('error', function(ev){
    emit('error', [ev.message || 'Runtime error']);
  });
})();
</script>`;

function injectConsoleBridge(docHtml: string): string {
  if (/<head\b[^>]*>/i.test(docHtml)) {
    return docHtml.replace(/<head\b[^>]*>/i, (m) => `${m}\n${CONSOLE_BRIDGE_SCRIPT}`);
  }
  return `${CONSOLE_BRIDGE_SCRIPT}\n${docHtml}`;
}

/**
 * Combines separate HTML, CSS, and JavaScript snippets into ONE runnable HTML document
 * while stripping stray markdown fences and keeping everything clean on mobile.
 */
export function buildUnifiedHtmlDocument(html: string, css = '', js = ''): string {
  const cleanHtml = html
    .replace(/^```[a-zA-Z0-9_-]*\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const cleanCss = css.trim();
  const cleanJs = js.trim();

  const hasFullDoc = /<!doctype\s+html/i.test(cleanHtml) || /<html\b/i.test(cleanHtml);
  const styleBlock = cleanCss ? `\n<style>\n${cleanCss}\n</style>\n` : '';
  const scriptBlock = cleanJs ? `\n<script>\n${cleanJs}\n</script>\n` : '';

  if (hasFullDoc) {
    let merged = cleanHtml;
    if (cleanCss && !merged.includes(cleanCss.slice(0, 40))) {
      if (/<\/head>/i.test(merged)) {
        merged = merged.replace(/<\/head>/i, `${styleBlock}</head>`);
      } else {
        merged = `${styleBlock}${merged}`;
      }
    }
    if (cleanJs && !merged.includes(cleanJs.slice(0, 40))) {
      if (/<\/body>/i.test(merged)) {
        merged = merged.replace(/<\/body>/i, `${scriptBlock}</body>`);
      } else {
        merged = `${merged}${scriptBlock}`;
      }
    }
    return merged;
  }

  return `<!DOCTYPE html>
<html lang="sw">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>M-Ai Preview</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #ffffff; }
  </style>${styleBlock}
</head>
<body>
${cleanHtml}${scriptBlock}
</body>
</html>`;
}

export const MAiCodePreviewCard: React.FC<BundledWebCodeProps> = ({
  html,
  css = '',
  js = '',
  label,
  mode = 'web',
  onCopied,
}) => {
  const { tr } = useLanguage();
  const isJsOnly = mode === 'js';
  const [activeView, setActiveView] = useState<'code' | 'preview'>('code');
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [deviceMode, setDeviceMode] = useState<'full' | 'mobile'>('full');
  const [reloadKey, setReloadKey] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [showConsole, setShowConsole] = useState(isJsOnly);
  const inlineIframeRef = useRef<HTMLIFrameElement | null>(null);
  const fsIframeRef = useRef<HTMLIFrameElement | null>(null);

  const displayCode = useMemo(
    () => (isJsOnly ? js.trim() : buildUnifiedHtmlDocument(html, css, js)),
    [html, css, js, isJsOnly]
  );

  const runnableSrcDoc = useMemo(() => {
    const base = isJsOnly
      ? buildUnifiedHtmlDocument(
          '<div style="padding:12px;font-family:monospace;font-size:12px;color:#334155;">JS sandbox running… check console below.</div>',
          '',
          js
        )
      : displayCode;
    return injectConsoleBridge(base);
  }, [displayCode, isJsOnly, js]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const fromInline = inlineIframeRef.current?.contentWindow;
      const fromFs = fsIframeRef.current?.contentWindow;
      if (!ev.source || (ev.source !== fromInline && ev.source !== fromFs)) {
        return;
      }
      const data = ev.data as { __maiConsole?: boolean; level?: string; text?: string } | null;
      const msgText = data?.text;
      if (!data || data.__maiConsole !== true || typeof msgText !== 'string') {
        return;
      }
      const level: ConsoleEntry['level'] =
        data.level === 'error' || data.level === 'warn' ? data.level : 'log';
      setConsoleLogs((prev) => [...prev.slice(-49), { level, text: msgText.slice(0, 600) }]);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const badgeText = useMemo(() => {
    if (label) return label;
    if (isJsOnly) return 'JavaScript';
    const parts: string[] = [];
    if (html.trim() || /<html|<body|<div/i.test(displayCode)) parts.push('HTML');
    if (css.trim() || /<style\b/i.test(displayCode)) parts.push('CSS');
    if (js.trim() || /<script\b/i.test(displayCode)) parts.push('JS');
    return parts.join(' + ') || 'HTML';
  }, [html, css, js, label, isJsOnly, displayCode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayCode);
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may fail on restricted contexts
    }
  };

  const handleRunReload = () => {
    setConsoleLogs([]);
    setActiveView('preview');
    if (isJsOnly) setShowConsole(true);
    setReloadKey((k) => k + 1);
  };

  const errorCount = consoleLogs.filter((l) => l.level === 'error').length;

  return (
    <>
      <div className="my-3 overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0B1726] text-slate-100 shadow-sm">
        {/* Unified Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0F2035] px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11.5px] font-semibold text-teal-300">
              {badgeText}
            </span>
            <div className="flex items-center rounded-lg bg-black/30 p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setActiveView('code')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors ${
                  activeView === 'code'
                    ? 'bg-[#075E54] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Code</span>
              </button>
              <button
                type="button"
                onClick={() => handleRunReload()}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors ${
                  activeView === 'preview'
                    ? 'bg-[#075E54] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {isJsOnly ? (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isJsOnly ? tr('Endesha', 'Run') : 'Preview'}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {activeView === 'preview' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowConsole((p) => !p)}
                  aria-label={tr('Fungua Console', 'Toggle console')}
                  className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
                    showConsole || errorCount > 0
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{consoleLogs.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRunReload()}
                  aria-label={tr('Pakia upya', 'Reload preview')}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </>
            )}
            {!isJsOnly && (
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                aria-label={tr('Preview skrini nzima', 'Full screen preview')}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-white/10 px-2 text-[11px] font-medium text-white transition-colors hover:bg-white/20"
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{tr('Skrini Nzima', 'Full')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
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
        </div>

        {/* Inline View */}
        {activeView === 'code' ? (
          <pre className="max-h-[380px] overflow-auto p-3.5 font-mono text-[12.5px] leading-relaxed text-slate-100">
            <code>{renderHighlightedCode(displayCode, isJsOnly ? 'js' : 'html')}</code>
          </pre>
        ) : (
          <div className="bg-white">
            <iframe
              ref={inlineIframeRef}
              key={reloadKey}
              title={isJsOnly ? 'M-Ai JS Sandbox' : 'M-Ai Code Preview'}
              srcDoc={runnableSrcDoc}
              sandbox="allow-scripts allow-forms allow-modals"
              className={`block w-full border-0 bg-white ${isJsOnly ? 'h-[48px]' : 'h-[340px]'}`}
            />
            {(showConsole || isJsOnly) && (
              <div className="border-t border-slate-700 bg-[#07111d] font-mono text-[11.5px] text-slate-200">
                <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[10.5px] text-slate-400">
                  <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wide">
                    <Terminal className="h-3 w-3" />
                    Console Output
                  </span>
                  <button
                    type="button"
                    onClick={() => setConsoleLogs([])}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/10 hover:text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                    {tr('Futa', 'Clear')}
                  </button>
                </div>
                <div className="max-h-40 overflow-auto p-2.5 space-y-1">
                  {consoleLogs.length === 0 ? (
                    <p className="text-slate-500 italic">
                      {tr('Hakuna matokeo ya console bado.', 'No console output yet.')}
                    </p>
                  ) : (
                    consoleLogs.map((entry, idx) => (
                      <div
                        key={idx}
                        className={`whitespace-pre-wrap break-words rounded px-2 py-0.5 ${
                          entry.level === 'error'
                            ? 'bg-rose-500/15 text-rose-300'
                            : entry.level === 'warn'
                            ? 'bg-amber-500/15 text-amber-200'
                            : 'text-emerald-200'
                        }`}
                      >
                        {entry.text}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Portaled Full-Screen Preview Modal */}
      {fullscreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex flex-col bg-[#0A1624]"
            role="dialog"
            aria-modal="true"
            aria-label="M-Ai Full Screen Preview"
          >
            <div className="flex h-[54px] shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#0E2238] px-3 text-white">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate font-mono text-xs font-semibold text-teal-300">
                  {badgeText} · Preview
                </span>
                <div className="hidden items-center gap-0.5 rounded-lg bg-black/30 p-0.5 sm:flex">
                  <button
                    type="button"
                    onClick={() => setDeviceMode('mobile')}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium ${
                      deviceMode === 'mobile' ? 'bg-[#075E54] text-white' : 'text-slate-300'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Simu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeviceMode('full')}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium ${
                      deviceMode === 'full' ? 'bg-[#075E54] text-white' : 'text-slate-300'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Full</span>
                  </button>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleRunReload()}
                  aria-label={tr('Pakia upya', 'Reload')}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-slate-200 hover:bg-white/10"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  aria-label={tr('Nakili code', 'Copy code')}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-slate-200 hover:bg-white/10"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  aria-label={tr('Funga preview', 'Close preview')}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex flex-1 items-stretch justify-center overflow-hidden bg-[#0A1624] p-0 sm:p-3">
              <iframe
                ref={fsIframeRef}
                key={`fs-${reloadKey}`}
                title="M-Ai Full Screen Live Preview"
                srcDoc={runnableSrcDoc}
                sandbox="allow-scripts allow-forms allow-modals"
                className={`block h-full border-0 bg-white ${
                  deviceMode === 'mobile'
                    ? 'w-full max-w-[400px] sm:rounded-2xl sm:shadow-2xl'
                    : 'w-full sm:rounded-xl sm:shadow-2xl'
                }`}
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

