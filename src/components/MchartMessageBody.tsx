import React, { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { LinkedText } from './RichText';

interface MchartMessageBodyProps {
  text: string;
  onCopied?: () => void;
}

type MessageSegment =
  | { kind: 'text'; value: string }
  | { kind: 'code'; label: string; code: string };

function parseMessageSegments(input: string): MessageSegment[] {
  const normalized = input.replace(/\r\n/g, '\n');
  const segments: MessageSegment[] = [];
  // Matches:
  // 1) Multi-line ```lang\ncode\n``` or ~~~lang\ncode\n~~~
  // 2) Single-line ```code```
  // 3) [CODE]code[/CODE] or [CODE=label]code[/CODE]
  const pattern =
    /```([^\n`]*)\n([\s\S]*?)```|~~~([^\n~]*)\n([\s\S]*?)~~~|```([^\n`]+)```|\[CODE(?:=([^\]]+))?\]([\s\S]*?)\[\/CODE\]/gi;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      const before = normalized.slice(lastIndex, match.index).replace(/^\n+|\n+$/g, '');
      if (before) {
        segments.push({ kind: 'text', value: before });
      }
    }

    if (match[2] !== undefined) {
      const rawLabel = (match[1] || '').trim();
      segments.push({
        kind: 'code',
        label: rawLabel || 'CODE',
        code: match[2].replace(/^\n+|\n+$/g, ''),
      });
    } else if (match[4] !== undefined) {
      const rawLabel = (match[3] || '').trim();
      segments.push({
        kind: 'code',
        label: rawLabel || 'CODE',
        code: match[4].replace(/^\n+|\n+$/g, ''),
      });
    } else if (match[5] !== undefined) {
      segments.push({
        kind: 'code',
        label: 'CODE',
        code: match[5].trim(),
      });
    } else if (match[7] !== undefined) {
      segments.push({
        kind: 'code',
        label: (match[6] || '').trim() || 'CODE',
        code: match[7].replace(/^\n+|\n+$/g, ''),
      });
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < normalized.length) {
    const rest = normalized.slice(lastIndex).replace(/^\n+|\n+$/g, '');
    if (rest) {
      segments.push({ kind: 'text', value: rest });
    }
  }

  if (segments.length === 0 && normalized.trim()) {
    segments.push({ kind: 'text', value: normalized });
  }

  return segments;
}

async function copyCodeToClipboard(code: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(code);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.setAttribute('readonly', 'true');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

export const MchartMessageBody: React.FC<MchartMessageBodyProps> = ({ text, onCopied }) => {
  const { tr } = useLanguage();
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const segments = parseMessageSegments(text);

  const handleCopyBlock = async (
    e: React.MouseEvent<HTMLButtonElement>,
    code: string,
    idx: number
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = await copyCodeToClipboard(code);
    if (ok) {
      setCopiedIdx(idx);
      onCopied?.();
      window.setTimeout(() => {
        setCopiedIdx((curr) => (curr === idx ? null : curr));
      }, 2200);
    }
  };

  return (
    <div className="space-y-1.5">
      {segments.map((seg, idx) => {
        if (seg.kind === 'text') {
          return (
            <p
              key={`txt-${idx}`}
              className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-slate-900"
            >
              <LinkedText text={seg.value} />
            </p>
          );
        }

        const isCopied = copiedIdx === idx;
        return (
          <div
            key={`code-${idx}`}
            data-message-menu-trigger="true"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="my-1 overflow-hidden rounded-xl border border-slate-800 bg-[#0A0E17] text-slate-100 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#131926] px-2.5 py-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 shrink-0 text-[#25D366]" aria-hidden="true" />
                <span className="truncate font-mono text-[10px] font-bold tracking-wider text-slate-300 uppercase">
                  {seg.label}
                </span>
              </div>
              <button
                type="button"
                data-message-menu-trigger="true"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => void handleCopyBlock(e, seg.code, idx)}
                aria-label={tr('Nakili code hii', 'Copy this code')}
                className={`inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold transition-colors ${
                  isCopied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white/10 text-emerald-300 hover:bg-white/20 hover:text-white'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Imenakiliwa', 'Copied!')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Copy', 'Copy')}</span>
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-64 overflow-x-auto overflow-y-auto px-3 py-2.5 font-mono text-[12.5px] leading-relaxed text-[#E2FBE8] select-text">
              <code className="whitespace-pre">{seg.code}</code>
            </pre>
          </div>
        );
      })}
    </div>
  );
};
