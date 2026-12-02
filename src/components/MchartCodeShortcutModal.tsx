import React, { useEffect, useRef, useState } from 'react';
import { Code2, CornerDownLeft, Terminal, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export interface SlashTriggerMatch {
  start: number;
  end: number;
  query: string;
}

/**
 * Detects if the cursor is currently inside a `/...` slash shortcut token
 * at the beginning of a message or right after whitespace/newline.
 */
export function detectSlashCommandTrigger(
  text: string,
  cursorPos: number | null | undefined
): SlashTriggerMatch | null {
  const pos = typeof cursorPos === 'number' && cursorPos >= 0 ? cursorPos : text.length;
  const before = text.slice(0, pos);
  const match = before.match(/(?:^|\s)(\/[a-zA-Z0-9_-]{0,16})$/);
  if (!match) return null;
  const token = match[1];
  const query = token.slice(1).toLowerCase();
  if (query && !'code'.startsWith(query) && !'amri'.startsWith(query) && !'cmd'.startsWith(query)) {
    return null;
  }
  const start = pos - token.length;
  return { start, end: pos, query };
}

interface MchartSlashCommandMenuProps {
  visible: boolean;
  onSelectInsertCode: () => void;
  onDismiss: () => void;
}

export const MchartSlashCommandMenu: React.FC<MchartSlashCommandMenuProps> = ({
  visible,
  onSelectInsertCode,
  onDismiss,
}) => {
  const { tr } = useLanguage();
  if (!visible) return null;

  return (
    <div className="mb-2 overflow-hidden rounded-2xl border border-slate-800 bg-[#0D1320] text-white shadow-xl">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-emerald-300 uppercase">
          <Terminal className="h-3 w-3" aria-hidden="true" />
          <span>{tr('Njia ya Mkato (Shortcut /)', 'Slash Shortcut (/)')}</span>
        </span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={tr('Funga', 'Close')}
          className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <button
        type="button"
        onMouseDown={(e) => {
          e.preventDefault();
          onSelectInsertCode();
        }}
        onClick={onSelectInsertCode}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-black text-[#25D366] ring-1 ring-white/15">
            <Code2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white">
              <span className="font-mono text-[#25D366]">/code</span>
              {' · '}
              {tr('Weka Code (Box Jeusi la Kucopy)', 'Insert Copyable Code Box')}
            </p>
            <p className="truncate text-[11px] text-slate-300">
              {tr(
                'Tuma code kwenye kisanduku cheusi ili mpokeaji aweze ku-copy kwa urahisi',
                'Wraps your code in a black box with a quick Copy button'
              )}
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
          <span>Enter</span>
          <CornerDownLeft className="h-2.5 w-2.5" aria-hidden="true" />
        </span>
      </button>
    </div>
  );
};

interface MchartCodeShortcutModalProps {
  open: boolean;
  onClose: () => void;
  onInsert: (formattedFence: string) => void;
}

export const MchartCodeShortcutModal: React.FC<MchartCodeShortcutModalProps> = ({
  open,
  onClose,
  onInsert,
}) => {
  const { tr } = useLanguage();
  const [label, setLabel] = useState('CODE');
  const [codeBody, setCodeBody] = useState('');
  const codeTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setLabel('CODE');
      setCodeBody('');
      window.setTimeout(() => codeTextareaRef.current?.focus(), 60);
    }
  }, [open]);

  if (!open) return null;

  const cleanCode = codeBody.replace(/\r\n/g, '\n').trim();
  const safeLabel = label.replace(/[`\n\r]/g, '').trim() || 'code';

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanCode) return;
    const fence = `\`\`\`${safeLabel}\n${cleanCode}\n\`\`\``;
    onInsert(fence);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0A0E17] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold">
                {tr('Weka Code / Amri (Box Jeusi)', 'Insert Copyable Code Box')}
              </h3>
              <p className="text-[11px] text-slate-300">
                {tr(
                  'Itaonekana kwenye box jeusi yenye kitufe cha Copy kwa urahisi',
                  'Appears inside a sleek black box with a one-tap Copy button'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Funga', 'Close')}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-3 p-4">
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-700">
              {tr('Lebo ya Box (Hiari, mfano CODE, PIN, BASH)', 'Box Label (Optional)')}
            </span>
            <input
              type="text"
              maxLength={24}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="CODE"
              className="min-h-[36px] w-full rounded-xl border border-slate-300 px-3 font-mono text-xs font-bold text-slate-900 focus:border-[#075E54] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-700">
              {tr('Andika au Bandika (Paste) Code Hapa', 'Type or Paste Code Here')}
            </span>
            <textarea
              ref={codeTextareaRef}
              rows={5}
              maxLength={1500}
              value={codeBody}
              onChange={(e) => setCodeBody(e.target.value)}
              placeholder={tr('Mfano: npm install au code ya siri...', 'Paste or type code snippet...')}
              className="w-full rounded-xl border border-slate-700 bg-[#0A0E17] p-3 font-mono text-xs leading-relaxed text-[#E2FBE8] placeholder-slate-500 focus:border-[#25D366] focus:outline-none"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-xl border border-slate-300 px-4 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              {tr('Ghairi', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={!cleanCode}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#075E54] px-4 text-xs font-bold text-white hover:bg-[#064E46] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Code2 className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
              <span>{tr('Ingiza kwenye Ujumbe', 'Insert into Message')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
