import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Code2,
  Copy,
  Eye,
  Maximize2,
  Monitor,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export interface BundledWebCodeProps {
  html: string;
  css?: string;
  js?: string;
  label?: string;
  onCopied?: () => void;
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
  onCopied,
}) => {
  const { tr } = useLanguage();
  const [activeView, setActiveView] = useState<'code' | 'preview'>('code');
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [deviceMode, setDeviceMode] = useState<'full' | 'mobile'>('full');
  const [reloadKey, setReloadKey] = useState(0);

  const unifiedHtml = useMemo(
    () => buildUnifiedHtmlDocument(html, css, js),
    [html, css, js]
  );

  const badgeText = useMemo(() => {
    const parts: string[] = [];
    if (html.trim() || /<html|<body|<div/i.test(unifiedHtml)) parts.push('HTML');
    if (css.trim() || /<style\b/i.test(unifiedHtml)) parts.push('CSS');
    if (js.trim() || /<script\b/i.test(unifiedHtml)) parts.push('JS');
    return label || parts.join(' + ') || 'HTML';
  }, [html, css, js, label, unifiedHtml]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(unifiedHtml);
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may fail on restricted contexts
    }
  };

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
                onClick={() => setActiveView('preview')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors ${
                  activeView === 'preview'
                    ? 'bg-[#075E54] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Preview</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {activeView === 'preview' && (
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                aria-label={tr('Pakia upya', 'Reload preview')}
                className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label={tr('Preview skrini nzima', 'Full screen preview')}
              className="inline-flex h-7 items-center gap-1 rounded-md bg-white/10 px-2 text-[11px] font-medium text-white transition-colors hover:bg-white/20"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{tr('Skrini Nzima', 'Full')}</span>
            </button>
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
            <code>{unifiedHtml}</code>
          </pre>
        ) : (
          <div className="bg-white">
            <iframe
              key={reloadKey}
              title="M-Ai Code Preview"
              srcDoc={unifiedHtml}
              sandbox="allow-scripts allow-forms allow-modals"
              className="block h-[360px] w-full border-0 bg-white"
            />
          </div>
        )}
      </div>

      {/* Portaled Full-Screen Preview Modal (zero overlap on mobile or desktop) */}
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
                  onClick={() => setReloadKey((k) => k + 1)}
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
                key={`fs-${reloadKey}`}
                title="M-Ai Full Screen Live Preview"
                srcDoc={unifiedHtml}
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
