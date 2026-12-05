import React from 'react';
import { Check, Palette, ShieldCheck, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { MCHAT_THEMES, MchatThemePreset } from '../utils/mchatThemes';

interface MchatThemePickerModalProps {
  isOpen: boolean;
  currentThemeId: string;
  onSelectTheme: (themeId: string) => void;
  onClose: () => void;
}

export const MchatThemePickerModal: React.FC<MchatThemePickerModalProps> = ({
  isOpen,
  currentThemeId,
  onSelectTheme,
  onClose,
}) => {
  const { tr } = useLanguage();
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-[#075E54] px-4 py-3.5 text-white sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-[#25D366]">
              <Palette className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold sm:text-base">
                {tr('Mandhari ya Mchat (Themes)', 'Mchat Chat Themes')}
              </h2>
              <p className="text-[11px] text-emerald-100">
                {tr(
                  'Mandhari 18 za kuvutia — zinabadilika kwako tu',
                  '18 curated themes — visible strictly on your account'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Funga', 'Close')}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Privacy Notice */}
        <div className="flex shrink-0 items-center gap-2 border-b border-emerald-100 bg-emerald-50/75 px-4 py-2 text-[11px] font-semibold text-[#064E46]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#00A884]" aria-hidden="true" />
          <span>
            {tr(
              'Ukichagua mandhari hapa, inabadilika kwenye akaunti yako pekee bila kuathiri wengine.',
              'Theme changes apply privately to your own account only.'
            )}
          </span>
        </div>

        {/* Grid of 18 Themes */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {MCHAT_THEMES.map((theme: MchatThemePreset) => {
              const selected = theme.id === currentThemeId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => {
                    onSelectTheme(theme.id);
                  }}
                  className={`group relative overflow-hidden rounded-2xl border text-left transition-all ${
                    selected
                      ? 'border-[#00A884] ring-2 ring-[#00A884] shadow-md'
                      : 'border-slate-200 hover:border-emerald-300 hover:shadow-sm'
                  }`}
                >
                  {/* Mini Live Wallpaper + Chat Bubbles Preview */}
                  <div
                    className="relative flex h-24 flex-col justify-center gap-1.5 px-2.5 py-2"
                    style={{ background: theme.canvasBackground }}
                  >
                    <div
                      className="max-w-[78%] self-start rounded-lg rounded-tl-xs px-2 py-1 text-[9.5px] font-medium shadow-2xs"
                      style={{
                        backgroundColor: theme.peerBubbleBg,
                        color: theme.peerBubbleText,
                      }}
                    >
                      {tr('Habari!', 'Hello!')}
                    </div>
                    <div
                      className="max-w-[78%] self-end rounded-lg rounded-tr-xs px-2 py-1 text-[9.5px] font-medium shadow-2xs"
                      style={{
                        backgroundColor: theme.ownBubbleBg,
                        color: theme.ownBubbleText,
                      }}
                    >
                      {tr('Safi sana 👌', 'Looking great 👌')}
                    </div>

                    {selected && (
                      <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#00A884] text-white shadow-sm ring-2 ring-white">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </div>

                  {/* Theme Label */}
                  <div className="flex items-center justify-between gap-1.5 bg-white px-2.5 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {tr(theme.nameSw, theme.nameEn)}
                      </p>
                      <p className="text-[10px] font-medium text-slate-500">
                        {theme.isDark ? tr('Giza (Dark)', 'Dark') : tr('Nuru (Light)', 'Light')}
                      </p>
                    </div>
                    <div className="flex shrink-0 -space-x-1">
                      {theme.previewSwatches.map((hex, i) => (
                        <span
                          key={i}
                          className="h-3 w-3 rounded-full border border-white shadow-2xs"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
