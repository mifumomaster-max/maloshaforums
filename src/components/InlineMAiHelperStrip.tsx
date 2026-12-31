import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bot,
  Check,
  Clock,
  Copy,
  ListChecks,
  Lock,
  Plus,
  Replace,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  submitAiAccessRequest,
  subscribeAiAccessSettings,
  subscribeMyAiAccessRequest,
} from '../services/forumService';
import { sendMaloshaAiMessage } from '../services/maloshaAiService';
import {
  AiAccessRequest,
  AiAccessSettings,
  DEFAULT_AI_ACCESS_SETTINGS,
  hasUserMaloshaAiAccess,
} from '../types';
import { CompactScienceMarkdown } from './FormulaRenderer';

export type InlineMAiMode = 'mchat' | 'slide' | 'diary';

interface InlineMAiHelperStripProps {
  isOpen: boolean;
  mode: InlineMAiMode;
  user: User | null;
  userDisplayName: string;
  currentTitle?: string;
  currentText: string;
  contextSnippet?: string;
  categoryHint?: string;
  onInsertReplace: (text: string, suggestedTitle?: string) => void;
  onAppend?: (text: string) => void;
  onAddChecklistItems?: (items: string[]) => void;
  onSignIn?: () => void;
  onClose: () => void;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

interface QuickChip {
  id: string;
  labelSw: string;
  labelEn: string;
  needsDraft?: boolean;
  needsContextOrTitle?: boolean;
}

const MODE_CHIPS: Record<InlineMAiMode, QuickChip[]> = {
  mchat: [
    { id: 'reply', labelSw: 'Pendekeza Jibu', labelEn: 'Suggest Reply', needsContextOrTitle: true },
    { id: 'polish', labelSw: 'Boresha Ujumbe', labelEn: 'Polish Draft', needsDraft: true },
    { id: 'shorten', labelSw: 'Fupisha', labelEn: 'Shorten', needsDraft: true },
    { id: 'translate', labelSw: 'Tafsiri SW↔EN', labelEn: 'Translate SW↔EN', needsDraft: true },
  ],
  slide: [
    { id: 'outline', labelSw: 'Andaa Notes / Slide', labelEn: 'Draft Slide Notes' },
    { id: 'polish', labelSw: 'Panga Kisomi', labelEn: 'Format Scholarly', needsDraft: true },
    { id: 'quiz', labelSw: 'Maswali 5 ya Quiz', labelEn: '5 Quiz Questions' },
    { id: 'summary', labelSw: 'Muhtasari (Summary)', labelEn: 'Summary', needsDraft: true },
    { id: 'translate', labelSw: 'Tafsiri SW↔EN', labelEn: 'Translate SW↔EN', needsDraft: true },
  ],
  diary: [
    { id: 'draft', labelSw: 'Andaa Rasimu', labelEn: 'Draft Entry' },
    { id: 'polish', labelSw: 'Boresha Mpangilio', labelEn: 'Refine & Structure', needsDraft: true },
    { id: 'checklist', labelSw: 'Toa Checklist', labelEn: 'Extract Checklist' },
    { id: 'translate', labelSw: 'Tafsiri SW↔EN', labelEn: 'Translate SW↔EN', needsDraft: true },
  ],
};

function parseSuggestedTitleAndBody(raw: string): { suggestedTitle: string; body: string } {
  const clean = raw.trim();
  const lines = clean.split(/\r?\n/);
  if (lines.length === 0) return { suggestedTitle: '', body: '' };
  const first = lines[0].trim();
  const headingMatch = first.match(/^#{1,3}\s+(.+)$/);
  if (headingMatch && headingMatch[1]) {
    const rest = lines.slice(1).join('\n').trim();
    if (rest.length > 0) {
      return {
        suggestedTitle: headingMatch[1].replace(/\*\*/g, '').trim(),
        body: rest,
      };
    }
  }
  return { suggestedTitle: '', body: clean };
}

function parseChecklistLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^([-*•+]|\d+[.)]|\[\s?[xX]?\s?\])\s+/, '')
        .replace(/^\*\*|\*\*$/g, '')
        .trim()
    )
    .filter((item) => item.length >= 2 && item.length <= 180)
    .slice(0, 20);
}

export const InlineMAiHelperStrip: React.FC<InlineMAiHelperStripProps> = ({
  isOpen,
  mode,
  user,
  userDisplayName,
  currentTitle = '',
  currentText,
  contextSnippet = '',
  categoryHint = '',
  onInsertReplace,
  onAppend,
  onAddChecklistItems,
  onSignIn,
  onClose,
  onToast,
}) => {
  const { tr } = useLanguage();
  const [promptInput, setPromptInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isWaitingReply, setIsWaitingReply] = useState(false);
  const [resultText, setResultText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [lastActionId, setLastActionId] = useState<string>('');
  const [aiAccessSettings, setAiAccessSettings] = useState<AiAccessSettings>(DEFAULT_AI_ACCESS_SETTINGS);
  const [myAiRequest, setMyAiRequest] = useState<AiAccessRequest | null>(null);
  const [requestBusy, setRequestBusy] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  const hasAiAccess = hasUserMaloshaAiAccess(user?.email, user?.uid, aiAccessSettings);

  useEffect(() => {
    if (!isOpen) return;
    return subscribeAiAccessSettings((next) => setAiAccessSettings(next));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !user?.uid || hasAiAccess) {
      setMyAiRequest(null);
      return;
    }
    return subscribeMyAiAccessRequest(user.uid, (req) => setMyAiRequest(req));
  }, [isOpen, user?.uid, hasAiAccess]);

  const stopRevealAnimation = () => {
    if (revealTimerRef.current !== null) {
      window.clearInterval(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopRevealAnimation();
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopRevealAnimation();
      abortRef.current?.abort();
      setIsGenerating(false);
      setIsWaitingReply(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  if (user && !hasAiAccess) {
    const isPending = myAiRequest?.status === 'pending';
    return (
      <section
        aria-label={tr('M-Ai Imefungwa', 'M-Ai Locked')}
        className="mb-2.5 overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/70 p-3 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-600 text-white">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <p className="truncate text-xs font-bold text-slate-900">
              {tr('M-Ai imefungwa na Mmiliki/Msaidizi kwa sasa.', 'M-Ai is currently locked by Owner/Assistant.')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-white"
            aria-label={tr('Funga', 'Close')}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {isPending ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('Ombi lako linasubiri idhini ya Mmiliki au Msaidizi.', 'Your request is pending approval.')}
            </span>
          ) : (
            <button
              type="button"
              disabled={requestBusy}
              onClick={async () => {
                if (!user || requestBusy) return;
                setRequestBusy(true);
                try {
                  await submitAiAccessRequest(
                    user,
                    userDisplayName,
                    user.photoURL || '',
                    tr('Naomba ruhusa ya kutumia M-Ai.', 'Requesting permission to use M-Ai.')
                  );
                  onToast(
                    tr(
                      'Ombi lako la kutumia M-Ai limetumwa kwa Mmiliki na Msaidizi.',
                      'Your M-Ai access request has been sent to Owner and Assistant.'
                    )
                  );
                } catch {
                  onToast(tr('Imeshindwa kutuma ombi. Jaribu tena.', 'Failed to send request.'), 'error');
                } finally {
                  setRequestBusy(false);
                }
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-[#008069] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#016c58] disabled:opacity-60"
            >
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Omba Ruhusa ya M-Ai', 'Request M-Ai Access')}</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  const stopGeneration = () => {
    stopRevealAnimation();
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
    setIsWaitingReply(false);
  };

  const buildInstructionForChip = (chipId: string, customPrompt: string): string => {
    const cleanTitle = currentTitle.trim();
    const cleanDraft = currentText.trim();
    const cleanContext = contextSnippet.trim();
    const cleanCat = categoryHint.trim();

    if (customPrompt.trim()) {
      const parts: string[] = [];
      if (mode === 'mchat') {
        parts.push(
          'Nisaidie kuandika jibu/ujumbe mfupi, mzuri na wa heshima kwa mazungumzo ya Mchat.'
        );
        if (cleanContext) parts.push(`Ujumbe wa karibuni:\n${cleanContext.slice(0, 1200)}`);
        if (cleanDraft) parts.push(`Rasimu niliyoanza kuandika:\n${cleanDraft.slice(0, 1500)}`);
      } else if (mode === 'slide') {
        parts.push(
          'Nisaidie kuandaa au kuboresha maudhui ya Slide ya kufundishia/kusomea kwa mpangilio nadhifu (tumia # kwa kichwa na - kwa vipengele).'
        );
        if (cleanTitle) parts.push(`Kichwa cha Slide: ${cleanTitle}`);
        if (cleanDraft) parts.push(`Maudhui yaliyopo kwenye Slide:\n${cleanDraft.slice(0, 2600)}`);
      } else {
        parts.push(
          'Nisaidie kuandika au kupanga maudhui ya Dayari binafsi kwa ufasaha na mpangilio safi.'
        );
        if (cleanCat) parts.push(`Kategoria ya Dayari: ${cleanCat}`);
        if (cleanTitle) parts.push(`Kichwa cha Dayari: ${cleanTitle}`);
        if (cleanDraft) parts.push(`Maandishi yaliyopo:\n${cleanDraft.slice(0, 2600)}`);
      }
      parts.push(`Ombi langu: ${customPrompt.trim()}`);
      parts.push('Andika jibu la moja kwa moja tayari kutumika bila utangulizi mrefu.');
      return parts.join('\n\n');
    }

    if (mode === 'mchat') {
      if (chipId === 'reply') {
        return `Soma mazungumzo haya ya karibuni ya Mchat kisha nipendekezee jibu zuri, fupi na la kirafiki tayari kutuma (bila utangulizi wala alama za nukuu):\n\n${
          cleanContext || cleanDraft || 'Salamu na kuanzisha mazungumzo mazuri ya ushirikiano.'
        }`;
      }
      if (chipId === 'polish') {
        return `Boresha ujumbe huu uwe na lugha safi, ueleweke vizuri na uwe tayari kutumwa kwenye Mchat (rudisha ujumbe ulioboreshwa pekee):\n\n${cleanDraft}`;
      }
      if (chipId === 'shorten') {
        return `Fupisha ujumbe huu ubaki mfupi, wazi na wenye hoja kuu tu (rudisha ujumbe mfupi pekee):\n\n${cleanDraft}`;
      }
      return `Tafsiri ujumbe huu (kama ni Kiswahili weka Kiingereza, kama ni Kiingereza weka Kiswahili; rudisha tafsiri pekee):\n\n${
        cleanDraft || cleanContext
      }`;
    }

    if (mode === 'slide') {
      if (chipId === 'outline') {
        return `Niandalie maudhui ya Slide ya somo${cleanTitle ? ` kuhusu "${cleanTitle}"` : ''}. Tumia vichwa vikuu (# Kichwa, ## Sehemu) na vipengele vifupi vinavyoeleweka haraka.${
          cleanDraft ? `\n\nTumia mawazo haya ya awali:\n${cleanDraft.slice(0, 2200)}` : ''
        }`;
      }
      if (chipId === 'polish') {
        return `Panga na boresha maandishi haya ya Slide kwa mtindo wa kisomi (# Vichwa, vinyota, mpangilio safi bila kupoteza taarifa muhimu):\n\n${cleanDraft.slice(
          0,
          3200
        )}`;
      }
      if (chipId === 'quiz') {
        return `Kutokana na maudhui haya${cleanTitle ? ` (${cleanTitle})` : ''}, nitengenezee maswali 5 ya mazoezi yenye majibu sahihi chini yake:\n\n${
          cleanDraft ? cleanDraft.slice(0, 3000) : cleanTitle || 'Mada ya jumla ya somo'
        }`;
      }
      if (chipId === 'summary') {
        return `Tengeneza muhtasari mfupi na wenye hoja muhimu za Slide hii:\n\n${cleanDraft.slice(
          0,
          3200
        )}`;
      }
      return `Tafsiri maudhui haya ya Slide kwa ufasaha (SW↔EN), ukihifadhi mpangilio wake:\n\n${cleanDraft.slice(
        0,
        3200
      )}`;
    }

    // Diary mode
    if (chipId === 'draft') {
      return `Niandalie rasimu safi ya kumbukumbu za Dayari${cleanCat ? ` (${cleanCat})` : ''}${
        cleanTitle ? ` yenye kichwa "${cleanTitle}"` : ''
      }.${cleanDraft ? `\n\nMawazo niliyoandika:\n${cleanDraft.slice(0, 2400)}` : ''}`;
    }
    if (chipId === 'polish') {
      return `Boresha maandishi haya ya Dayari yawe na mpangilio mzuri na lugha fasaha bila kubadilisha maana halisi:\n\n${cleanDraft.slice(
        0,
        3200
      )}`;
    }
    if (chipId === 'checklist') {
      return `Kutokana na maelezo haya ya Dayari${cleanTitle ? ` (${cleanTitle})` : ''}, orodhesha hatua/vipengele vya utekelezaji (Checklist) mstari kwa mstari bila maelezo mengi ya ziada:\n\n${
        cleanDraft || cleanTitle || 'Mipango na malengo ya siku'
      }`;
    }
    return `Tafsiri maandishi haya ya Dayari (SW↔EN) kwa ufasaha:\n\n${cleanDraft.slice(0, 3200)}`;
  };

  const runAiRequest = async (chipId: string, customPrompt = '') => {
    if (!user) {
      onSignIn?.();
      onToast(tr('Ingia kwanza ili kutumia M-Ai.', 'Sign in first to use M-Ai.'), 'error');
      return;
    }

    const chip = MODE_CHIPS[mode].find((c) => c.id === chipId);
    if (!customPrompt.trim() && chip?.needsDraft && !currentText.trim()) {
      onToast(
        tr(
          'Andika maandishi kidogo kwanza au andika ombi lako kwa M-Ai.',
          'Type a brief draft first or enter a custom instruction for M-Ai.'
        ),
        'error'
      );
      return;
    }
    if (
      !customPrompt.trim() &&
      chip?.needsContextOrTitle &&
      !contextSnippet.trim() &&
      !currentText.trim() &&
      !currentTitle.trim()
    ) {
      onToast(
        tr(
          'Hakuna ujumbe wa karibuni bado — andika swali au ombi lako hapa chini.',
          'No recent messages yet — type your prompt below.'
        ),
        'error'
      );
      return;
    }

    stopGeneration();
    const controller = new AbortController();
    abortRef.current = controller;

    setLastActionId(chipId);
    setErrorMsg('');
    setResultText('');
    setIsGenerating(true);
    setIsWaitingReply(true);

    let receivedStream = false;

    try {
      const instruction = buildInstructionForChip(chipId, customPrompt);
      const reply = await sendMaloshaAiMessage({
        message: instruction,
        history: [],
        user,
        userDisplayName,
        signal: controller.signal,
        onStreamText: (partial) => {
          if (!isMountedRef.current || controller.signal.aborted) return;
          if (!receivedStream) {
            receivedStream = true;
            setIsWaitingReply(false);
          }
          setResultText(partial);
        },
      });

      if (!isMountedRef.current || controller.signal.aborted) return;
      const finalText = (reply.text || '').trim();
      setIsWaitingReply(false);

      if (!finalText) {
        setIsGenerating(false);
        setErrorMsg(tr('M-Ai haijarudisha jibu. Jaribu tena.', 'M-Ai returned an empty response.'));
        return;
      }

      if (receivedStream) {
        setResultText(finalText);
        setIsGenerating(false);
        return;
      }

      // Fast word-by-word reveal for non-SSE responses
      const tokens = finalText.split(/(\s+)/);
      let idx = 0;
      const step = Math.max(2, Math.ceil(tokens.length / 32));
      stopRevealAnimation();
      revealTimerRef.current = window.setInterval(() => {
        if (!isMountedRef.current || controller.signal.aborted) {
          stopRevealAnimation();
          return;
        }
        idx = Math.min(tokens.length, idx + step);
        setResultText(tokens.slice(0, idx).join(''));
        if (idx >= tokens.length) {
          stopRevealAnimation();
          setIsGenerating(false);
        }
      }, 18);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError' || controller.signal.aborted) {
        setIsGenerating(false);
        setIsWaitingReply(false);
        return;
      }
      setIsGenerating(false);
      setIsWaitingReply(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kuwasiliana na M-Ai.', 'Failed to reach M-Ai.')
      );
    }
  };

  const handleSubmitPrompt = () => {
    const clean = promptInput.trim();
    if (!clean || isGenerating) return;
    void runAiRequest('custom', clean);
  };

  const modeTitle =
    mode === 'mchat'
      ? tr('Msaidizi wa M-Ai · Mchat', 'M-Ai Assistant · Mchat')
      : mode === 'slide'
        ? tr('Msaidizi wa M-Ai · Slide', 'M-Ai Assistant · Slide')
        : tr('Msaidizi wa M-Ai · Dayari', 'M-Ai Assistant · Diary');

  const checklistCandidates =
    mode === 'diary' && onAddChecklistItems && resultText.trim()
      ? parseChecklistLines(resultText)
      : [];

  return (
    <section
      aria-label={modeTitle}
      className="mb-2.5 overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-xs"
    >
      {/* Inline Header */}
      <div className="flex items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50/70 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#075E54] text-white">
            <Bot className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-[#0E2640]">{modeTitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isGenerating && (
            <button
              type="button"
              onClick={stopGeneration}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>{tr('Simamisha', 'Stop')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Funga M-Ai', 'Close M-Ai')}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white hover:text-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="space-y-2.5 p-3">
        {!user ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-xs font-medium text-slate-700">
              {tr('Ingia kwenye akaunti yako kutumia M-Ai hapa.', 'Sign in to use M-Ai here.')}
            </p>
            {onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[36px] rounded-xl bg-[#075E54] px-3 text-xs font-bold text-white hover:bg-[#064E46]"
              >
                {tr('Ingia Sasa', 'Sign In')}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Quick Action Buttons */}
            <div className="flex flex-wrap gap-1.5">
              {MODE_CHIPS[mode].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => void runAiRequest(chip.id)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-[#0E2640] transition-colors hover:border-[#075E54] hover:bg-emerald-50 hover:text-[#075E54] disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-[#075E54]" aria-hidden="true" />
                  <span>{tr(chip.labelSw, chip.labelEn)}</span>
                </button>
              ))}
            </div>

            {/* Custom Prompt Input (uses div instead of form so it never nests inside Slide/Diary forms) */}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSubmitPrompt();
                  }
                }}
                placeholder={
                  mode === 'mchat'
                    ? tr('Mwambie M-Ai akuandikie ujumbe...', 'Ask M-Ai to write a message...')
                    : mode === 'slide'
                      ? tr('Mwambie M-Ai kuhusu Slide hii...', 'Ask M-Ai about this Slide...')
                      : tr('Mwambie M-Ai kuhusu Dayari hii...', 'Ask M-Ai about this Diary entry...')
                }
                className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#075E54] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSubmitPrompt}
                disabled={isGenerating || !promptInput.trim()}
                aria-label={tr('Tuma kwa M-Ai', 'Send to M-Ai')}
                className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-xl bg-[#075E54] px-3 text-white transition-colors hover:bg-[#064E46] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Pure 3-Dots Thinking Indicator (No Words!) */}
            {isWaitingReply && (
              <div
                role="status"
                aria-label={tr('Inatafuta jibu', 'Thinking')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3.5 py-2.5"
              >
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#075E54] [animation-delay:-0.3s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#075E54] [animation-delay:-0.15s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#075E54]" />
              </div>
            )}

            {/* Error State */}
            {errorMsg && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {errorMsg}
              </p>
            )}

            {/* AI Output + Direct Insert Actions */}
            {resultText && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5">
                <div className="max-h-56 overflow-y-auto text-xs leading-relaxed text-slate-800">
                  <CompactScienceMarkdown content={resultText} />
                </div>
                {!isGenerating && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const parsed =
                          mode === 'mchat'
                            ? { suggestedTitle: '', body: resultText.trim() }
                            : parseSuggestedTitleAndBody(resultText);
                        onInsertReplace(parsed.body, parsed.suggestedTitle || undefined);
                        onToast(
                          mode === 'mchat'
                            ? tr('Ujumbe umewekwa kwenye kisanduku cha kuandikia.', 'Inserted into message box.')
                            : mode === 'slide'
                              ? tr('Maudhui yamewekwa kwenye Slide.', 'Inserted into Slide.')
                              : tr('Maudhui yamewekwa kwenye Dayari.', 'Inserted into Diary.')
                        );
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#075E54] px-2.5 text-[11px] font-bold text-white transition-colors hover:bg-[#064E46]"
                    >
                      <Replace className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {mode === 'mchat'
                          ? tr('Weka Kwenye Ujumbe', 'Use Message')
                          : tr('Weka (Badilisha)', 'Insert (Replace)')}
                      </span>
                    </button>

                    {onAppend && (
                      <button
                        type="button"
                        onClick={() => {
                          onAppend(resultText.trim());
                          onToast(tr('Imeongezwa chini ya maandishi yako.', 'Appended to your draft.'));
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-emerald-200 bg-white px-2.5 text-[11px] font-bold text-[#075E54] transition-colors hover:bg-emerald-50"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tr('Ongeza Chini', 'Append')}</span>
                      </button>
                    )}

                    {mode === 'diary' &&
                      onAddChecklistItems &&
                      checklistCandidates.length > 0 &&
                      (lastActionId === 'checklist' || checklistCandidates.length >= 2) && (
                        <button
                          type="button"
                          onClick={() => {
                            onAddChecklistItems(checklistCandidates);
                            onToast(
                              tr(
                                `Vipengele ${checklistCandidates.length} vimeongezwa kwenye Checklist.`,
                                `${checklistCandidates.length} items added to Checklist.`
                              )
                            );
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-sky-200 bg-white px-2.5 text-[11px] font-bold text-[#1D4E89] transition-colors hover:bg-sky-50"
                        >
                          <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tr('+ Checklist', '+ Checklist')}</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard
                          ?.writeText(resultText.trim())
                          .then(() => {
                            setCopied(true);
                            window.setTimeout(() => setCopied(false), 1800);
                          })
                          .catch(() => {});
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copied ? tr('Imenakiliwa', 'Copied') : tr('Nakili', 'Copy')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
