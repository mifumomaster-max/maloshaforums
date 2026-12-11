import React, { useEffect, useState } from 'react';
import {
  Box,
  DoorOpen,
  Eraser,
  Eye,
  EyeOff,
  Grid,
  Home,
  Maximize2,
  Plus,
  Ruler,
  Sofa,
  Square,
  Trash2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  FurnitureKind,
  HOUSE_TEMPLATE_PRESETS,
  HouseBuildStage,
  HousePlanState,
  HouseTemplatePresetId,
  OpeningKind,
  createHousePlanPreset,
} from '../utils/housePlanEngine';

export type House2DToolId =
  | 'house_wall'
  | 'house_door_main'
  | 'house_door_inner'
  | 'house_window'
  | 'house_furniture'
  | 'house_room_label'
  | 'house_erase';

interface HousePlanBuilderPanelProps {
  housePlan: HousePlanState;
  activeHouseTool: House2DToolId | null;
  activeFurnitureKind: FurnitureKind;
  pendingRoomLabel: string;
  onChangeHousePlan: (next: HousePlanState) => void;
  onSelectHouseTool: (tool: House2DToolId | null) => void;
  onChangeFurnitureKind: (k: FurnitureKind) => void;
  onChangePendingRoomLabel: (label: string) => void;
  onOpenHouseIn3D: () => void;
}

export const HousePlanBuilderPanel: React.FC<HousePlanBuilderPanelProps> = ({
  housePlan,
  activeHouseTool,
  activeFurnitureKind,
  pendingRoomLabel,
  onChangeHousePlan,
  onSelectHouseTool,
  onChangeFurnitureKind,
  onChangePendingRoomLabel,
  onOpenHouseIn3D,
}) => {
  const { tr } = useLanguage();
  const [selectedPresetId, setSelectedPresetId] = useState<HouseTemplatePresetId>('three_bed_family');
  const [customWidthM, setCustomWidthM] = useState(housePlan.plotWidthM);
  const [customDepthM, setCustomDepthM] = useState(housePlan.plotDepthM);

  useEffect(() => {
    setCustomWidthM(housePlan.plotWidthM);
    setCustomDepthM(housePlan.plotDepthM);
  }, [housePlan.plotWidthM, housePlan.plotDepthM]);

  const loadPreset = (preset: HouseTemplatePresetId) => {
    const p = createHousePlanPreset(preset);
    setSelectedPresetId(preset);
    setCustomWidthM(p.plotWidthM);
    setCustomDepthM(p.plotDepthM);
    onChangeHousePlan(p);
  };

  const showDimensions = housePlan.showDimensions !== false;
  const showPlotBoundary = housePlan.showPlotBoundary !== false;

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Home className="h-4 w-4 text-[#0E2640]" />
          <h3 className="text-xs font-extrabold text-slate-900">
            {tr('Ramani ya Nyumba (Msingi → Ndani → 3D)', 'Architectural House Plan Builder')}
          </h3>
        </div>
        <button
          type="button"
          onClick={onOpenHouseIn3D}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 text-xs font-extrabold text-white hover:bg-[#163A5F]"
        >
          <Box className="h-3.5 w-3.5 text-amber-300" />
          <span>{tr('Tazama Ramani Kwa 3D', 'View House in 3D')}</span>
        </button>
      </div>

      {/* Starter Blueprint Presets (Msingi Mtupu + Chumba 1 hadi Vyumba 10) */}
      <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50/70 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-[11px] font-extrabold text-[#0E2640]">
            {tr('Chagua Mfano wa Ramani (Msingi hadi Vyumba 10) & Hariri:', 'Choose Editable House Template (1–10 Bedrooms):')}
          </label>
          <select
            value={selectedPresetId}
            onChange={(e) => loadPreset(e.target.value as HouseTemplatePresetId)}
            className="h-8 rounded-lg border border-sky-300 bg-white px-2 text-xs font-extrabold text-[#0E2640]"
          >
            {HOUSE_TEMPLATE_PRESETS.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tr(tpl.labelSw, tpl.labelEn)} — {tpl.plotW}×{tpl.plotD}m
              </option>
            ))}
          </select>
        </div>

        {/* Fast Tap Chips: Msingi + 1..10 Vyumba */}
        <div className="flex flex-wrap gap-1">
          {HOUSE_TEMPLATE_PRESETS.map((tpl) => {
            const active = selectedPresetId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => loadPreset(tpl.id)}
                title={tpl.summarySw}
                className={`min-h-[30px] rounded-lg border px-2 text-[11px] font-extrabold transition-colors ${
                  active
                    ? 'border-[#0E2640] bg-[#0E2640] text-white'
                    : 'border-sky-200 bg-white text-slate-800 hover:bg-sky-100'
                }`}
              >
                {tpl.bedrooms === 0 ? tr('Msingi', 'Blank') : tr(`${tpl.bedrooms}Ch`, `${tpl.bedrooms}BR`)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stage Stepper + Vipimo & Kiwanja Toggles */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-bold text-slate-700">
            {tr('Hatua ya Ujenzi:', 'Construction Stage:')}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeHousePlan({ ...housePlan, showDimensions: !showDimensions })}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 text-[11px] font-extrabold ${
                showDimensions
                  ? 'border-sky-600 bg-sky-50 text-sky-900'
                  : 'border-slate-300 bg-slate-100 text-slate-600'
              }`}
            >
              {showDimensions ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <Ruler className="h-3 w-3" />
              <span>{showDimensions ? tr('Vipimo: Wazi', 'Dims: Shown') : tr('Vipimo: Vimefichwa', 'Dims: Hidden')}</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeHousePlan({ ...housePlan, showPlotBoundary: !showPlotBoundary })}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 text-[11px] font-extrabold ${
                showPlotBoundary
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                  : 'border-slate-300 bg-slate-100 text-slate-600'
              }`}
            >
              <Maximize2 className="h-3 w-3" />
              <span>{showPlotBoundary ? tr('Frem ya Kiwanja: Wazi', 'Plot Frame: ON') : tr('Frem: Imezimwa', 'Plot Frame: OFF')}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {(
            [
              { id: 'foundation', label: tr('1.Msingi', '1.Base') },
              { id: 'walls', label: tr('2.Kuta', '2.Walls') },
              { id: 'openings', label: tr('3.Milango', '3.Doors') },
              { id: 'interior', label: tr('4.Ndani', '4.Inside') },
              { id: 'finished_roof', label: tr('5.Paa', '5.Roof') },
            ] as { id: HouseBuildStage; label: string }[]
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onChangeHousePlan({ ...housePlan, stage: st.id })}
              className={`min-h-[32px] rounded text-[10px] font-extrabold ${
                housePlan.stage === st.id
                  ? 'bg-[#0E2640] text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Architectural Placement Tools */}
      <div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
          <p className="text-[11px] font-bold text-slate-700">
            {tr('Chora kwa Mkono & Unganisha Pembe (Snap Otomatiki):', 'Draw Manually & Auto-Snap Corners:')}
          </p>
          {activeHouseTool && (
            <button
              type="button"
              onClick={() => onSelectHouseTool(null)}
              className="text-[10px] font-extrabold text-sky-700 underline"
            >
              {tr('Tumia Brashi/Zana za Kawaida', 'Use Freehand Tools')}
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onSelectHouseTool('house_wall')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border text-[11px] font-bold ${
              activeHouseTool === 'house_wall'
                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                : 'border-slate-300 bg-white text-slate-800'
            }`}
          >
            <Square className="h-3.5 w-3.5" />
            <span>{tr('Chora Ukuta', 'Draw Wall')}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectHouseTool('house_door_main')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border text-[11px] font-bold ${
              activeHouseTool === 'house_door_main'
                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                : 'border-slate-300 bg-white text-slate-800'
            }`}
          >
            <DoorOpen className="h-3.5 w-3.5" />
            <span>{tr('Mlango Mkuu', 'Main Door')}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectHouseTool('house_door_inner')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border text-[11px] font-bold ${
              activeHouseTool === 'house_door_inner'
                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                : 'border-slate-300 bg-white text-slate-800'
            }`}
          >
            <DoorOpen className="h-3.5 w-3.5" />
            <span>{tr('Mlango Ndani', 'Room Door')}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectHouseTool('house_window')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border text-[11px] font-bold ${
              activeHouseTool === 'house_window'
                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                : 'border-slate-300 bg-white text-slate-800'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            <span>{tr('Dirisha', 'Window')}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectHouseTool('house_furniture')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border text-[11px] font-bold ${
              activeHouseTool === 'house_furniture'
                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                : 'border-slate-300 bg-white text-slate-800'
            }`}
          >
            <Sofa className="h-3.5 w-3.5" />
            <span>{tr('Samani', 'Furniture')}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectHouseTool('house_room_label')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border text-[11px] font-bold ${
              activeHouseTool === 'house_room_label'
                ? 'border-[#0E2640] bg-[#0E2640] text-white'
                : 'border-slate-300 bg-white text-slate-800'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tr('Jina Chumba', 'Room Name')}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectHouseTool('house_erase')}
            className={`col-span-3 inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border text-[11px] font-extrabold sm:col-span-2 ${
              activeHouseTool === 'house_erase'
                ? 'border-rose-700 bg-rose-600 text-white'
                : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>{tr('Gusa Kufuta Ukuta / Kitu', 'Tap to Delete Item')}</span>
          </button>
        </div>
      </div>

      {/* Context inputs for Furniture / Room Label */}
      {activeHouseTool === 'house_furniture' && (
        <div className="flex flex-wrap gap-1 rounded-lg border border-sky-200 bg-sky-50 p-2">
          {(
            [
              { k: 'sofa', l: 'Sofa' },
              { k: 'bed', l: tr('Kitanda', 'Bed') },
              { k: 'dining_table', l: tr('Sehemu ya Kulia', 'Dining') },
              { k: 'kitchen_counter', l: tr('Jiko', 'Kitchen') },
              { k: 'toilet_bath', l: tr('Choo & Bafu', 'Toilet/Bath') },
              { k: 'wardrobe', l: tr('Dressing Room', 'Wardrobe') },
              { k: 'tv_unit', l: 'TV' },
            ] as { k: FurnitureKind; l: string }[]
          ).map((f) => (
            <button
              key={f.k}
              type="button"
              onClick={() => onChangeFurnitureKind(f.k)}
              className={`rounded px-2 py-1 text-[11px] font-bold ${
                activeFurnitureKind === f.k ? 'bg-[#0E2640] text-white' : 'border border-slate-300 bg-white text-slate-800'
              }`}
            >
              {f.l}
            </button>
          ))}
        </div>
      )}

      {activeHouseTool === 'house_room_label' && (
        <div className="space-y-1.5 rounded-lg border border-sky-200 bg-sky-50 p-2">
          <div className="flex flex-wrap gap-1">
            {['Sebule', 'Sehemu ya Kulia', 'Jiko', 'Choo & Bafu', 'Dressing Room', 'Chumba'].map((lbl) => (
              <button
                key={lbl}
                type="button"
                onClick={() => onChangePendingRoomLabel(lbl)}
                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                  pendingRoomLabel === lbl ? 'bg-[#0E2640] text-white' : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={pendingRoomLabel}
            onChange={(e) => onChangePendingRoomLabel(e.target.value)}
            placeholder={tr('Mfano: Sebule, Dressing Room, Chumba 1...', 'Room name...')}
            className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs font-bold"
          />
        </div>
      )}

      {/* Plot Dimensions & Quick Delete Last / Clear All */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
        <div className="flex items-center gap-1.5 font-bold text-slate-700">
          <span>{tr('Kiwanja (m):', 'Plot (m):')}</span>
          <input
            type="number"
            min={6}
            max={60}
            value={customWidthM}
            onChange={(e) => {
              const v = Math.max(6, Math.min(60, Number(e.target.value) || 12));
              setCustomWidthM(v);
              onChangeHousePlan({ ...housePlan, plotWidthM: v });
            }}
            className="h-7 w-13 rounded border border-slate-300 text-center font-extrabold"
          />
          <span>×</span>
          <input
            type="number"
            min={6}
            max={60}
            value={customDepthM}
            onChange={(e) => {
              const v = Math.max(6, Math.min(60, Number(e.target.value) || 10));
              setCustomDepthM(v);
              onChangeHousePlan({ ...housePlan, plotDepthM: v });
            }}
            className="h-7 w-13 rounded border border-slate-300 text-center font-extrabold"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (housePlan.furniture.length > 0 && housePlan.stage === 'interior') {
                onChangeHousePlan({
                  ...housePlan,
                  furniture: housePlan.furniture.slice(0, -1),
                });
              } else if (housePlan.openings.length > 0 && housePlan.stage === 'openings') {
                onChangeHousePlan({
                  ...housePlan,
                  openings: housePlan.openings.slice(0, -1),
                });
              } else if (housePlan.walls.length > 0) {
                onChangeHousePlan({
                  ...housePlan,
                  walls: housePlan.walls.slice(0, -1),
                });
              }
            }}
            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700"
          >
            <Trash2 className="h-3 w-3" />
            <span>{tr('Ondoa ya Mwisho', 'Undo Last')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onChangeHousePlan({
                ...housePlan,
                walls: [],
                openings: [],
                rooms: [],
                furniture: [],
              });
            }}
            className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-600 px-2 py-1 text-[11px] font-extrabold text-white hover:bg-rose-700"
          >
            <Trash2 className="h-3 w-3" />
            <span>{tr('Safisha Ramani', 'Clear Plan')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export function createHouseOpening(
  kind: OpeningKind,
  xM: number,
  zM: number,
  angleDeg = 0
) {
  return {
    id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    kind,
    xM,
    zM,
    angleDeg,
    widthM: kind === 'main_door' ? 1.2 : kind === 'inner_door' ? 0.9 : 1.4,
  };
}
