import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Layers,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  AnatomyRig,
  CARTOON_TEMPLATE_LIST,
  CartoonTemplateId,
  EyeBlinkState,
  HAIR_COLOR_PRESETS,
  HairStylePreset,
  MouthExpression,
  SKIN_TONE_PRESETS,
  applySmartAnatomyCorrection,
} from '../utils/cartoonAnatomyEngine';
import {
  CartoonBackgroundConfig,
  GradientFillSpec,
  ScenicBackgroundId,
} from '../utils/cartoonStrokeEngine';
import { ThreeDAnatomyGuide } from './ThreeDAnatomyGuide';
import { SafeRangeSlider } from './StudioUiPrimitives';
import {
  CARTOON_SECTORS,
  CartoonCatalogEntry,
  CartoonSectorId,
  renderCatalogEntrySvg,
  searchCartoonCatalog,
} from '../utils/studio/cartoonCatalog1000';

interface AnatomyPanelProps {
  rig: AnatomyRig | null;
  scrollGuardLocked?: boolean;
  onToggleScrollGuard?: () => void;
  onCreateOrResetRig: (templateId: CartoonTemplateId) => void;
  onUpdateRig: (next: AnatomyRig, commitHistory?: boolean) => void;
  onToggleRigVisible: () => void;
  onAutoCorrectHandStrokes: () => void;
  onCapture3DPoseBlob: (blob: Blob) => void;
  onInsertCatalogEntry?: (entry: CartoonCatalogEntry, addAsExtra: boolean) => void;
  onToast: (msg: string) => void;
  activeSubMode: 'anatomy' | 'templates' | '3d';
  onChangeSubMode: (m: 'anatomy' | 'templates' | '3d') => void;
}

export const CartoonAnatomyAnd3DPanel: React.FC<AnatomyPanelProps> = ({
  rig,
  scrollGuardLocked = false,
  onToggleScrollGuard = () => {},
  onCreateOrResetRig,
  onUpdateRig,
  onToggleRigVisible,
  onAutoCorrectHandStrokes,
  onCapture3DPoseBlob,
  onInsertCatalogEntry,
  onToast,
  activeSubMode,
  onChangeSubMode,
}) => {
  const { tr } = useLanguage();
  const [catQuery, setCatQuery] = useState('');
  const [catSector, setCatSector] = useState<CartoonSectorId>('all');
  const [catPage, setCatPage] = useState(0);
  const [addAsExtraChar, setAddAsExtraChar] = useState(true);

  const catalogResult = useMemo(
    () => searchCartoonCatalog(catQuery, catSector, catPage, 12),
    [catQuery, catSector, catPage]
  );

  return (
    <div className="space-y-2.5">
      {/* Sub-mode tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
        {(
          [
            { id: 'anatomy', label: tr('Rekebisha Mwili', 'Anatomy') },
            { id: 'templates', label: tr('Katuni (1,080+)', '1,080+ Cartoons') },
            { id: '3d', label: tr('Mwongozo 3D', '3D Guide') },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeSubMode(tab.id)}
            className={`min-h-[34px] rounded-md px-1.5 text-[11px] font-bold transition-colors ${
              activeSubMode === tab.id ? 'bg-white text-[#0E2640] shadow-xs' : 'text-slate-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeSubMode === '3d' && (
        <ThreeDAnatomyGuide onCaptureReferenceBlob={onCapture3DPoseBlob} onToast={onToast} />
      )}

      {activeSubMode === 'templates' && (
        <div className="space-y-2.5">
          {/* Quick 8 Starter Templates */}
          <div className="grid grid-cols-2 gap-1.5">
            {CARTOON_TEMPLATE_LIST.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onCreateOrResetRig(tpl.id)}
                className="flex min-h-[36px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-left text-[11px] font-bold text-slate-800 hover:border-[#0E2640] hover:bg-sky-50"
              >
                <span>{tr(tpl.labelSw, tpl.labelEn)}</span>
                <span className="text-[10px] font-semibold uppercase text-slate-500">
                  {tpl.kind === 'rig' ? 'Rig' : 'Vector'}
                </span>
              </button>
            ))}
          </div>

          {/* 1,080+ Distinct Sector Editorial Cartoon Catalog */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-extrabold text-[#0E2640]">
                {tr(`Katuni Tofauti (${catalogResult.total})`, `Unique Cartoons (${catalogResult.total})`)}
              </span>
              <label className="flex cursor-pointer items-center gap-1 text-[10px] font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={addAsExtraChar}
                  onChange={(e) => setAddAsExtraChar(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#0E2640]"
                />
                <span>{tr('Ongeza Kando (Multi)', 'Add Alongside')}</span>
              </label>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={catQuery}
                onChange={(e) => {
                  setCatQuery(e.target.value);
                  setCatPage(0);
                }}
                placeholder={tr('Tafuta: mkosoaji, chawa, daktari, mkulima...', 'Search 1,080+ cartoons...')}
                className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-7 pr-2 text-xs font-medium"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => {
                  setCatSector('all');
                  setCatPage(0);
                }}
                className={`rounded border px-2 py-1 text-[10px] font-extrabold ${
                  catSector === 'all'
                    ? 'border-[#0E2640] bg-[#0E2640] text-white'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                {tr('Zote (1,080)', 'All (1,080)')}
              </button>
              {CARTOON_SECTORS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    setCatSector(sec.id);
                    setCatPage(0);
                  }}
                  className={`rounded border px-2 py-1 text-[10px] font-extrabold ${
                    catSector === sec.id
                      ? 'border-[#0E2640] bg-[#0E2640] text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {tr(sec.labelSw.split('&')[0].trim(), sec.labelEn.split('&')[0].trim())}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {catalogResult.items.map((entry) => {
                const svgUri = `data:image/svg+xml;utf8,${encodeURIComponent(renderCatalogEntrySvg(entry))}`;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onInsertCatalogEntry?.(entry, addAsExtraChar)}
                    className="flex flex-col items-center rounded-lg border border-slate-200 bg-white p-1.5 text-center transition hover:border-[#0E2640] hover:bg-sky-50"
                  >
                    <img
                      src={svgUri}
                      alt={tr(entry.titleSw, entry.titleEn)}
                      className="h-24 w-20 object-contain"
                      loading="lazy"
                    />
                    <span className="mt-1 line-clamp-2 text-[10px] font-extrabold leading-tight text-slate-900">
                      {tr(entry.titleSw, entry.titleEn)}
                    </span>
                    <span className="mt-0.5 text-[9px] font-semibold text-slate-500">
                      #{entry.index + 1} · {tr(entry.sectorLabelSw, entry.sectorLabelEn)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between pt-1 text-[11px] font-bold">
              <button
                type="button"
                disabled={catPage <= 0}
                onClick={() => setCatPage((p) => Math.max(0, p - 1))}
                className="inline-flex min-h-[30px] items-center gap-0.5 rounded border border-slate-300 bg-white px-2 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>{tr('Nyuma', 'Prev')}</span>
              </button>
              <span className="tabular-nums text-slate-700">
                {catPage + 1} / {catalogResult.totalPages}
              </span>
              <button
                type="button"
                disabled={catPage >= catalogResult.totalPages - 1}
                onClick={() => setCatPage((p) => Math.min(catalogResult.totalPages - 1, p + 1))}
                className="inline-flex min-h-[30px] items-center gap-0.5 rounded border border-slate-300 bg-white px-2 disabled:opacity-40"
              >
                <span>{tr('Mbele', 'Next')}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {activeSubMode === 'anatomy' && (
        <div className="space-y-2.5">
          {/* Hand-drawn Stroke Auto-Corrector (Pure Geometry, Zero AI) */}
          <button
            type="button"
            onClick={onAutoCorrectHandStrokes}
            className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-extrabold text-sky-900 hover:bg-sky-100"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>{tr('Sawazisha Mistari & Duara za Mkono', 'Auto-Level & Smooth Drawn Strokes')}</span>
          </button>

          {!rig || !rig.visible ? (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
              <p className="text-xs font-semibold text-slate-700">
                {tr(
                  'Weka Mhusika wa Viungo (Smart Anatomy Rig) ili urekebishe kichwa, mabega, kiwiko, kiganja na vidole moja kwa moja.',
                  'Insert an articulated Anatomy Rig to adjust head, shoulders, elbows, wrists, and fingers.'
                )}
              </p>
              <button
                type="button"
                onClick={() => (rig ? onToggleRigVisible() : onCreateOrResetRig('male'))}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3.5 text-xs font-bold text-white hover:bg-[#163A5F]"
              >
                <UserCheck className="h-4 w-4" />
                <span>{rig ? tr('Onyesha Mhusika', 'Show Character Rig') : tr('Weka Mhusika wa Katuni', 'Add Cartoon Character')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Toggle Handles / Hide Rig */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={rig.showJointHandles}
                    onChange={(e) =>
                      onUpdateRig({ ...rig, showJointHandles: e.target.checked }, false)
                    }
                    className="h-4 w-4 rounded accent-[#0E2640]"
                  />
                  <span>{tr('Onyesha Vitone vya Viungo', 'Show Joint Handles')}</span>
                </label>
                <button
                  type="button"
                  onClick={onToggleRigVisible}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                >
                  {tr('Ficha Mhusika', 'Hide Rig')}
                </button>
              </div>

              {/* A. Head Correction */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-extrabold text-slate-900">
                    {tr('A. Marekebisho ya Kichwa & Uso', 'A. Head & Face Correction')}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateRig(applySmartAnatomyCorrection(rig, 'level_head'), true)}
                      className="rounded bg-[#0E2640] px-2 py-1 text-[10px] font-bold text-white"
                    >
                      {tr('Nyoosha Kichwa', 'Level Head')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateRig(applySmartAnatomyCorrection(rig, 'balance_face'), true)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-800"
                    >
                      {tr('Sawazisha Uso', 'Balance Face')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <SafeRangeSlider
                    label={tr('Ukubwa wa Kichwa', 'Head Size')}
                    valueText={`${Math.round(rig.headRx)}`}
                    value={Math.round(rig.headRx)}
                    min={32}
                    max={115}
                    locked={scrollGuardLocked}
                    onRequestUnlock={onToggleScrollGuard}
                    onChange={(v) =>
                      onUpdateRig({ ...rig, headRx: v, headRy: Math.round(v * 1.14) }, true)
                    }
                  />
                  <SafeRangeSlider
                    label={tr('Mwinamo (Tilt)', 'Head Tilt')}
                    valueText={`${rig.headTiltDeg}°`}
                    value={rig.headTiltDeg}
                    min={-40}
                    max={40}
                    locked={scrollGuardLocked}
                    onRequestUnlock={onToggleScrollGuard}
                    onChange={(v) => onUpdateRig({ ...rig, headTiltDeg: v }, true)}
                  />
                  <SafeRangeSlider
                    label={tr('Ukubwa wa Macho', 'Eye Size')}
                    valueText={`${Math.round(rig.eyeScale * 100)}%`}
                    value={Math.round(rig.eyeScale * 100)}
                    min={60}
                    max={160}
                    locked={scrollGuardLocked}
                    onRequestUnlock={onToggleScrollGuard}
                    onChange={(v) => onUpdateRig({ ...rig, eyeScale: v / 100 }, true)}
                  />
                  <SafeRangeSlider
                    label={tr('Umbali wa Macho', 'Eye Spacing')}
                    valueText={`${Math.round(rig.eyeSpacing * 100)}%`}
                    value={Math.round(rig.eyeSpacing * 100)}
                    min={22}
                    max={55}
                    locked={scrollGuardLocked}
                    onRequestUnlock={onToggleScrollGuard}
                    onChange={(v) => onUpdateRig({ ...rig, eyeSpacing: v / 100 }, true)}
                  />
                </div>

                {/* Hair, Eyes Blink & Mouth Expression */}
                <div className="grid grid-cols-3 gap-1.5 pt-1 text-[11px]">
                  <label className="font-semibold text-slate-700">
                    {tr('Macho', 'Blink')}
                    <select
                      value={rig.blinkState}
                      onChange={(e) =>
                        onUpdateRig({ ...rig, blinkState: e.target.value as EyeBlinkState }, true)
                      }
                      className="mt-0.5 h-8 w-full rounded border border-slate-300 bg-white px-1 text-[11px] font-bold"
                    >
                      <option value="open">{tr('Wazi', 'Open')}</option>
                      <option value="half">{tr('Nusu', 'Half')}</option>
                      <option value="closed">{tr('Konyeza', 'Closed')}</option>
                    </select>
                  </label>
                  <label className="font-semibold text-slate-700">
                    {tr('Mdomo', 'Mouth')}
                    <select
                      value={rig.mouthExpr}
                      onChange={(e) =>
                        onUpdateRig({ ...rig, mouthExpr: e.target.value as MouthExpression }, true)
                      }
                      className="mt-0.5 h-8 w-full rounded border border-slate-300 bg-white px-1 text-[11px] font-bold"
                    >
                      <option value="smile">{tr('Tabasamu', 'Smile')}</option>
                      <option value="open_talk">{tr('Ongea', 'Talk')}</option>
                      <option value="o_shape">{tr('O-Mshangao', 'O-Shape')}</option>
                      <option value="neutral">{tr('Tulia', 'Neutral')}</option>
                      <option value="frown">{tr('Huzuni', 'Frown')}</option>
                    </select>
                  </label>
                  <label className="font-semibold text-slate-700">
                    {tr('Nywele', 'Hair')}
                    <select
                      value={rig.hairStyle}
                      onChange={(e) =>
                        onUpdateRig({ ...rig, hairStyle: e.target.value as HairStylePreset }, true)
                      }
                      className="mt-0.5 h-8 w-full rounded border border-slate-300 bg-white px-1 text-[11px] font-bold"
                    >
                      <option value="short">{tr('Fupi', 'Short')}</option>
                      <option value="afro">Afro</option>
                      <option value="bob">{tr('Bob/Ndefu', 'Bob')}</option>
                      <option value="spiky">{tr('Spiky', 'Spiky')}</option>
                      <option value="bald_sides">{tr('Mzee', 'Elder')}</option>
                      <option value="cap">{tr('Kofia', 'Cap')}</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* B. Body Proportions & Ratio */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-extrabold text-slate-900">
                    {tr('B. Mwili & Uwiano wa Kichwa', 'B. Body & Head Ratio')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateRig(applySmartAnatomyCorrection(rig, 'auto_balance_body'), true)}
                    className="rounded bg-[#0E2640] px-2 py-1 text-[10px] font-bold text-white"
                  >
                    {tr('Sawazisha Mwili', 'Auto-Balance')}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { mode: 'chibi_1_4', act: 'apply_ratio_chibi', label: '1:4 Chibi' },
                      { mode: 'cartoon_1_6', act: 'apply_ratio_cartoon', label: '1:6 Katuni' },
                      { mode: 'comic_1_75', act: 'apply_ratio_comic', label: '1:7.5 Shujaa' },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.mode}
                      type="button"
                      onClick={() => onUpdateRig(applySmartAnatomyCorrection(rig, r.act), true)}
                      className={`min-h-[32px] rounded text-[11px] font-bold ${
                        rig.ratioMode === r.mode
                          ? 'bg-[#0E2640] text-white'
                          : 'border border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <SafeRangeSlider
                    label={tr('Upana wa Mabega', 'Shoulders')}
                    valueText={`${Math.round(rig.shoulderWidth)}`}
                    value={Math.round(rig.shoulderWidth)}
                    min={70}
                    max={240}
                    locked={scrollGuardLocked}
                    onRequestUnlock={onToggleScrollGuard}
                    onChange={(v) =>
                      onUpdateRig(
                        applySmartAnatomyCorrection({ ...rig, shoulderWidth: v }, 'fix_arms_and_hands'),
                        true
                      )
                    }
                  />
                  <SafeRangeSlider
                    label={tr('Urefu wa Mwili', 'Torso Height')}
                    valueText={`${Math.round(rig.torsoLen)}`}
                    value={Math.round(rig.torsoLen)}
                    min={80}
                    max={260}
                    locked={scrollGuardLocked}
                    onRequestUnlock={onToggleScrollGuard}
                    onChange={(v) =>
                      onUpdateRig(
                        applySmartAnatomyCorrection({ ...rig, torsoLen: v }, 'auto_balance_body'),
                        true
                      )
                    }
                  />
                </div>
              </div>

              {/* C. Joint Correction (Bega, Kiwiko, Kiganja, Vidole) */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[11px] font-extrabold text-slate-900">
                    {tr('C. Viungo, Kiganja & Vidole', 'C. Joints, Wrists & Fingers')}
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateRig(applySmartAnatomyCorrection(rig, 'fix_arms_and_hands'), true)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-800"
                    >
                      {tr('Sawazisha Mikono', 'Fix Arms')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateRig(applySmartAnatomyCorrection(rig, 'fix_legs_stance'), true)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-800"
                    >
                      {tr('Sawazisha Miguu', 'Fix Legs')}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <SafeRangeSlider
                    label={tr('Vidole Kushoto', 'L Fingers Spread')}
                    valueText={`${Math.round(rig.lFingerSpread * 100)}%`}
                    value={Math.round(rig.lFingerSpread * 100)}
                    min={20}
                    max={140}
                    locked={scrollGuardLocked}
                    onRequestUnlock={onToggleScrollGuard}
                    onChange={(v) => onUpdateRig({ ...rig, lFingerSpread: v / 100 }, true)}
                  />
                  <SafeRangeSlider
                    label={tr('Vidole Kulia', 'R Fingers Spread')}
                    valueText={`${Math.round(rig.rFingerSpread * 100)}%`}
                    value={Math.round(rig.rFingerSpread * 100)}
                    min={20}
                    max={140}
                    locked={scrollGuardLocked}
                    onRequestUnlock={onToggleScrollGuard}
                    onChange={(v) => onUpdateRig({ ...rig, rFingerSpread: v / 100 }, true)}
                  />
                  <SafeRangeSlider
                    label={tr('Kiganja Kukunja (L)', 'L Finger Curl')}
                    valueText={`${Math.round(rig.lFingerCurl * 100)}%`}
                    value={Math.round(rig.lFingerCurl * 100)}
                    min={0}
                    max={95}
                    locked={scrollGuardLocked}
                    onRequestUnlock={onToggleScrollGuard}
                    onChange={(v) => onUpdateRig({ ...rig, lFingerCurl: v / 100 }, true)}
                  />
                  <SafeRangeSlider
                    label={tr('Kiganja Kukunja (R)', 'R Finger Curl')}
                    valueText={`${Math.round(rig.rFingerCurl * 100)}%`}
                    value={Math.round(rig.rFingerCurl * 100)}
                    min={0}
                    max={95}
                    locked={scrollGuardLocked}
                    onRequestUnlock={onToggleScrollGuard}
                    onChange={(v) => onUpdateRig({ ...rig, rFingerCurl: v / 100 }, true)}
                  />
                </div>
                <p className="text-[10px] text-slate-500">
                  {tr(
                    'Tumia zana ya "Rekebisha" kisha vuta vitone vya bluu (Bega, Kiwiko, Kiganja, Goti, Mguu) moja kwa moja kwenye picha.',
                    'Select the "Edit" tool and drag any blue joint handle directly on the canvas.'
                  )}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface ColoringStudioProps {
  rig: AnatomyRig | null;
  scrollGuardLocked?: boolean;
  onToggleScrollGuard?: () => void;
  onUpdateRig: (next: AnatomyRig, commitHistory?: boolean) => void;
  shapeGradient: GradientFillSpec | null;
  onChangeShapeGradient: (g: GradientFillSpec | null) => void;
  background: CartoonBackgroundConfig;
  onChangeBackground: (bg: CartoonBackgroundConfig) => void;
  onSelectBrushColor: (hex: string) => void;
}

export const CartoonColoringStudioPanel: React.FC<ColoringStudioProps> = ({
  rig,
  scrollGuardLocked = false,
  onToggleScrollGuard = () => {},
  onUpdateRig,
  shapeGradient,
  onChangeShapeGradient,
  background,
  onChangeBackground,
  onSelectBrushColor,
}) => {
  const { tr } = useLanguage();

  return (
    <div className="space-y-3">
      {/* Skin & Hair Presets */}
      <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        <p className="text-[11px] font-extrabold text-slate-900">
          {tr('Rangi za Ngozi & Nywele', 'Skin & Hair Tone Presets')}
        </p>
        <div>
          <span className="text-[10px] font-bold text-slate-600">{tr('Ngozi:', 'Skin:')}</span>
          <div className="mt-1 grid grid-cols-6 gap-1.5">
            {SKIN_TONE_PRESETS.map((s) => (
              <button
                key={s.hex}
                type="button"
                title={s.name}
                onClick={() => {
                  onSelectBrushColor(s.hex);
                  if (rig) onUpdateRig({ ...rig, skinColor: s.hex }, true);
                }}
                className={`h-7 rounded-md border-2 ${
                  rig?.skinColor.toLowerCase() === s.hex.toLowerCase()
                    ? 'border-[#0E2640] ring-2 ring-amber-400'
                    : 'border-slate-300'
                }`}
                style={{ backgroundColor: s.hex }}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="text-[10px] font-bold text-slate-600">{tr('Nywele:', 'Hair:')}</span>
          <div className="mt-1 grid grid-cols-6 gap-1.5">
            {HAIR_COLOR_PRESETS.map((h) => (
              <button
                key={h.hex}
                type="button"
                title={h.name}
                onClick={() => {
                  onSelectBrushColor(h.hex);
                  if (rig) onUpdateRig({ ...rig, hairColor: h.hex }, true);
                }}
                className={`h-7 rounded-md border-2 ${
                  rig?.hairColor.toLowerCase() === h.hex.toLowerCase()
                    ? 'border-[#0E2640] ring-2 ring-amber-400'
                    : 'border-slate-300'
                }`}
                style={{ backgroundColor: h.hex }}
              />
            ))}
          </div>
        </div>

        {rig && (
          <div className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-2 text-[10px] font-bold text-slate-700">
            <label className="flex items-center justify-between gap-1 rounded bg-white px-2 py-1 border border-slate-200">
              <span>{tr('Shati', 'Shirt')}</span>
              <input
                type="color"
                value={rig.shirtColor}
                onChange={(e) => onUpdateRig({ ...rig, shirtColor: e.target.value }, true)}
                className="h-5 w-6 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-1 rounded bg-white px-2 py-1 border border-slate-200">
              <span>{tr('Suruali', 'Pants')}</span>
              <input
                type="color"
                value={rig.pantsColor}
                onChange={(e) => onUpdateRig({ ...rig, pantsColor: e.target.value }, true)}
                className="h-5 w-6 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-1 rounded bg-white px-2 py-1 border border-slate-200">
              <span>{tr('Mstari', 'Outline')}</span>
              <input
                type="color"
                value={rig.outlineColor}
                onChange={(e) => onUpdateRig({ ...rig, outlineColor: e.target.value }, true)}
                className="h-5 w-6 cursor-pointer"
              />
            </label>
          </div>
        )}

        {rig && (
          <SafeRangeSlider
            label={tr('Unene wa Mstari wa Nje (Outline)', 'Character Outline Width')}
            valueText={`${rig.outlineWidth}px`}
            value={rig.outlineWidth}
            min={1}
            max={12}
            locked={scrollGuardLocked}
            onRequestUnlock={onToggleScrollGuard}
            onChange={(v) => onUpdateRig({ ...rig, outlineWidth: v }, true)}
          />
        )}
      </div>

      {/* Gradient Fill Controls */}
      <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold text-slate-900">
            {tr('Rangi Mchanganyiko (Gradient Shapes)', 'Gradient Shape Fill')}
          </span>
          <button
            type="button"
            onClick={() =>
              onChangeShapeGradient(
                shapeGradient
                  ? null
                  : { type: 'linear', from: '#38BDF8', to: '#1D4ED8', angleDeg: 135 }
              )
            }
            className={`rounded px-2 py-1 text-[10px] font-bold ${
              shapeGradient ? 'bg-[#0E2640] text-white' : 'border border-slate-300 bg-white text-slate-700'
            }`}
          >
            {shapeGradient ? tr('Imewashwa', 'Active') : tr('Washa Gradient', 'Enable')}
          </button>
        </div>

        {shapeGradient && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <select
              value={shapeGradient.type}
              onChange={(e) =>
                onChangeShapeGradient({
                  ...shapeGradient,
                  type: e.target.value as 'linear' | 'radial',
                })
              }
              className="h-7 rounded border border-slate-300 bg-white px-1.5 font-bold"
            >
              <option value="linear">Linear</option>
              <option value="radial">Radial</option>
            </select>
            <input
              type="color"
              value={shapeGradient.from}
              onChange={(e) => onChangeShapeGradient({ ...shapeGradient, from: e.target.value })}
              className="h-7 w-8 cursor-pointer rounded border border-slate-300"
            />
            <span className="font-bold">→</span>
            <input
              type="color"
              value={shapeGradient.to}
              onChange={(e) => onChangeShapeGradient({ ...shapeGradient, to: e.target.value })}
              className="h-7 w-8 cursor-pointer rounded border border-slate-300"
            />
          </div>
        )}
      </div>

      {/* Background Editor */}
      <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
        <p className="text-[11px] font-extrabold text-slate-900">
          {tr('Mandhari ya Nyuma (Background Editor)', 'Background Editor')}
        </p>
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { mode: 'solid', label: tr('Rangi', 'Solid') },
              { mode: 'gradient', label: tr('Gradient', 'Gradient') },
              { mode: 'scenic', label: tr('Mandhari', 'Scenic') },
              { mode: 'transparent', label: tr('Wazi', 'Clear') },
            ] as const
          ).map((m) => (
            <button
              key={m.mode}
              type="button"
              onClick={() =>
                onChangeBackground({
                  ...background,
                  mode: m.mode,
                  gradientTo: background.gradientTo || '#DBEAFE',
                  scenicId: background.scenicId || 'sky_clouds',
                })
              }
              className={`min-h-[32px] rounded text-[11px] font-bold ${
                background.mode === m.mode
                  ? 'bg-[#0E2640] text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {(background.mode === 'solid' || background.mode === 'gradient') && (
          <div className="flex items-center gap-2 pt-1 text-[11px] font-semibold">
            <input
              type="color"
              value={background.color}
              onChange={(e) => onChangeBackground({ ...background, color: e.target.value })}
              className="h-7 w-9 cursor-pointer rounded border border-slate-300"
            />
            {background.mode === 'gradient' && (
              <>
                <span>→</span>
                <input
                  type="color"
                  value={background.gradientTo || '#DBEAFE'}
                  onChange={(e) =>
                    onChangeBackground({ ...background, gradientTo: e.target.value })
                  }
                  className="h-7 w-9 cursor-pointer rounded border border-slate-300"
                />
              </>
            )}
          </div>
        )}

        {background.mode === 'scenic' && (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {(
              [
                { id: 'sky_clouds', label: tr('Anga & Mawingu', 'Sky & Clouds') },
                { id: 'city_horizon', label: tr('Mji & Majengo', 'City Skyline') },
                { id: 'studio_spotlight', label: tr('Taa ya Jukwaa', 'Stage Spotlight') },
                { id: 'park_meadow', label: tr('Uwanja wa Kijani', 'Green Meadow') },
              ] as { id: ScenicBackgroundId; label: string }[]
            ).map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => onChangeBackground({ ...background, scenicId: sc.id })}
                className={`min-h-[32px] rounded px-2 text-[11px] font-bold ${
                  background.scenicId === sc.id
                    ? 'bg-sky-700 text-white'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export interface TimelineBarProps {
  frameCount: number;
  activeFrameIndex: number;
  fps: number;
  onionSkin: boolean;
  isPlaying: boolean;
  exportingAnim: boolean;
  onSelectFrame: (idx: number) => void;
  onAddBlankFrame: () => void;
  onDuplicateFrame: () => void;
  onDeleteFrame: () => void;
  onTogglePlay: () => void;
  onChangeFps: (fps: number) => void;
  onToggleOnionSkin: () => void;
  onQuickStepRigMotion: (kind: 'walk_step' | 'blink_eye' | 'talk_mouth') => void;
  onExportGif: () => void;
  onExportVideo: () => void;
}

export const AnimationTimelineBar: React.FC<TimelineBarProps> = ({
  frameCount,
  activeFrameIndex,
  fps,
  onionSkin,
  isPlaying,
  exportingAnim,
  onSelectFrame,
  onAddBlankFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onTogglePlay,
  onChangeFps,
  onToggleOnionSkin,
  onQuickStepRigMotion,
  onExportGif,
  onExportVideo,
}) => {
  const { tr } = useLanguage();

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Film className="h-4 w-4 text-[#0E2640]" />
          <span className="text-xs font-extrabold text-slate-900">
            {tr('Studio ya Animation (Frame-by-Frame)', 'Animation Timeline')}
          </span>
          <span className="text-[11px] font-bold text-slate-500">
            ({activeFrameIndex + 1}/{frameCount})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold ${
              isPlaying
                ? 'bg-rose-600 text-white'
                : 'bg-[#0E2640] text-white hover:bg-[#163A5F]'
            }`}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? tr('Simama', 'Stop') : tr('Cheza', 'Play')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleOnionSkin}
            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-xs font-bold ${
              onionSkin
                ? 'border-amber-500 bg-amber-50 text-amber-900'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{tr('Onion Skin', 'Onion Skin')}</span>
          </button>

          <label className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-700">
            <span>FPS:</span>
            <input
              type="number"
              min={2}
              max={24}
              value={fps}
              onChange={(e) => onChangeFps(Math.max(2, Math.min(24, Number(e.target.value) || 8)))}
              className="w-10 text-center font-extrabold text-slate-900"
            />
          </label>
        </div>
      </div>

      {/* Frame Strip + Add / Duplicate / Delete */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {Array.from({ length: frameCount }).map((_, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectFrame(idx)}
            className={`min-h-[36px] min-w-[46px] shrink-0 rounded-lg border text-xs font-extrabold transition-colors ${
              idx === activeFrameIndex
                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            F{idx + 1}
          </button>
        ))}

        <button
          type="button"
          onClick={onAddBlankFrame}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-dashed border-slate-400 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{tr('Frame Mpya', 'New')}</span>
        </button>

        <button
          type="button"
          onClick={onDuplicateFrame}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
        >
          <Copy className="h-3.5 w-3.5" />
          <span>{tr('Nakili Frame', 'Duplicate')}</span>
        </button>

        {frameCount > 1 && (
          <button
            type="button"
            onClick={onDeleteFrame}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Motion Shortcuts + GIF / Video Export */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onQuickStepRigMotion('walk_step')}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
          >
            <Sparkles className="h-3 w-3 text-amber-600" />
            <span>{tr('+ Hatua ya Mwendo', '+ Next Motion Frame')}</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickStepRigMotion('blink_eye')}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
          >
            <span>{tr('+ Konyeza Macho', '+ Blink Frame')}</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickStepRigMotion('talk_mouth')}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
          >
            <span>{tr('+ Zungumza Mdomo', '+ Talk Mouth Frame')}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={exportingAnim}
            onClick={onExportGif}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-600 bg-emerald-50 px-2.5 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            <span>GIF</span>
          </button>
          <button
            type="button"
            disabled={exportingAnim}
            onClick={onExportVideo}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-700 px-2.5 text-[11px] font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <Film className="h-3.5 w-3.5" />
            <span>{tr('Video', 'Video')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
