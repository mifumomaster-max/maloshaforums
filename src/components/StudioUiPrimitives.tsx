import React, { useState } from 'react';
import { ChevronDown, Lock, Minus, Plus, ShieldCheck, Unlock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export type StudioAccordionTone = 'white' | 'slate' | 'sky' | 'red' | 'amber' | 'navy';

interface StudioAccordionProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  headerRight?: React.ReactNode;
  tone?: StudioAccordionTone;
  children: React.ReactNode;
}

const TONE_CLASSES: Record<StudioAccordionTone, string> = {
  white: 'border-slate-200 bg-white',
  slate: 'border-slate-200 bg-slate-50/90',
  sky: 'border-sky-200 bg-sky-50/45',
  red: 'border-red-200/80 bg-red-50/35',
  amber: 'border-amber-200 bg-amber-50/40',
  navy: 'border-[#082147]/20 bg-[#082147]/[0.04]',
};

export const StudioAccordion: React.FC<StudioAccordionProps> = ({
  title,
  subtitle,
  icon,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  headerRight,
  tone = 'white',
  children,
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onToggle?.(next);
  };

  return (
    <div className={`overflow-hidden rounded-xl border transition-colors ${TONE_CLASSES[tone]}`}>
      <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-3.5">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          className="flex min-h-[38px] min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E2640]"
        >
          {icon && <span className="shrink-0">{icon}</span>}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-extrabold tracking-wide text-slate-800">
              {title}
            </span>
            {subtitle && (
              <span className="block truncate text-[10.5px] font-medium text-slate-500">
                {subtitle}
              </span>
            )}
          </span>
        </button>

        {headerRight && (
          <div className="flex shrink-0 items-center gap-1.5">{headerRight}</div>
        )}

        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          aria-label={title}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white/80 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {isOpen && (
        <div className="border-t border-slate-200/80 bg-white/90 p-3 sm:p-3.5">{children}</div>
      )}
    </div>
  );
};

interface SafeRangeSliderProps {
  label: string;
  valueText: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  locked?: boolean;
  onRequestUnlock?: () => void;
  accentClass?: string;
  onChange: (nextValue: number) => void;
}

export const SafeRangeSlider: React.FC<SafeRangeSliderProps> = ({
  label,
  valueText,
  value,
  min,
  max,
  step = 1,
  locked = false,
  onRequestUnlock,
  accentClass = 'accent-[#0E2640]',
  onChange,
}) => {
  const { tr } = useLanguage();

  const clampStep = (delta: number) => {
    if (locked) {
      onRequestUnlock?.();
      return;
    }
    const raw = value + delta;
    const clamped = Math.max(min, Math.min(max, raw));
    const decimals = String(step).includes('.') ? String(step).split('.')[1].length : 0;
    onChange(Number(clamped.toFixed(decimals)));
  };

  return (
    <div className="space-y-1.5 rounded-lg border border-slate-200/80 bg-white p-2">
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
        <span className="truncate">{label}</span>
        <div className="flex shrink-0 items-center gap-1.5">
          {locked && onRequestUnlock && (
            <button
              type="button"
              onClick={onRequestUnlock}
              title={tr('Imefungwa kulinda scroll — gusa kufungua', 'Locked for safe scrolling — tap to unlock')}
              className="inline-flex items-center gap-0.5 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
              <span>{tr('Fungua', 'Unlock')}</span>
            </button>
          )}
          <span className="font-mono font-bold text-slate-900 tabular-nums">{valueText}</span>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={locked || value <= min}
          onClick={() => clampStep(-step)}
          aria-label={tr(`Punguza ${label}`, `Decrease ${label}`)}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
        >
          <Minus className="h-3 w-3" aria-hidden="true" />
        </button>

        <input
          type="range"
          min={min}
          max={max}
          step={step}
          disabled={locked}
          value={value}
          onChange={(e) => {
            if (!locked) onChange(Number(e.target.value));
          }}
          className={`min-w-0 flex-1 touch-pan-y ${accentClass} ${
            locked ? 'pointer-events-none opacity-55' : 'cursor-pointer'
          }`}
        />

        <button
          type="button"
          disabled={locked || value >= max}
          onClick={() => clampStep(step)}
          aria-label={tr(`Ongeza ${label}`, `Increase ${label}`)}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

interface ScrollGuardBannerProps {
  locked: boolean;
  onToggle: () => void;
  compact?: boolean;
}

export const ScrollGuardBanner: React.FC<ScrollGuardBannerProps> = ({
  locked,
  onToggle,
  compact = false,
}) => {
  const { tr } = useLanguage();
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
        locked
          ? 'border-emerald-200 bg-emerald-50/90 text-emerald-950'
          : 'border-amber-300 bg-amber-50 text-amber-950'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <ShieldCheck
          className={`h-4 w-4 shrink-0 ${locked ? 'text-emerald-700' : 'text-amber-700'}`}
          aria-hidden="true"
        />
        <span className="text-[11px] font-bold leading-snug">
          {locked
            ? tr(
                'Ulinzi wa Scroll UMEWASHWA — huwezi kusogeza vitu kimakosa ukiscroll chini.',
                'Scroll Guard ON — elements & sliders are protected while scrolling.'
              )
            : tr(
                'Ulinzi Umezimwa — unaweza kuburuta na kusogeza vitu kwenye simu.',
                'Scroll Guard OFF — you can freely drag elements & adjust sliders.'
              )}
        </span>
      </div>

      <button
        type="button"
        onClick={onToggle}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 ${
          compact ? 'min-h-[32px] py-1 text-[11px]' : 'min-h-[36px] py-1.5 text-[11px]'
        } font-extrabold transition-colors ${
          locked
            ? 'bg-[#0E2640] text-white hover:bg-[#163A5F]'
            : 'border border-amber-400 bg-white text-amber-900 hover:bg-amber-100'
        }`}
      >
        {locked ? (
          <Unlock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
        ) : (
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>
          {locked
            ? tr('Fungua Kusongeza', 'Unlock Editing')
            : tr('Funga (Linda Scroll)', 'Lock for Scroll')}
        </span>
      </button>
    </div>
  );
};
