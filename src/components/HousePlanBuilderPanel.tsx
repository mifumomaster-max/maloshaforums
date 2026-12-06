import React, { useState } from 'react';
import {
  Box,
  DoorOpen,
  Grid,
  Home,
  Plus,
  Sofa,
  Square,
  Trash2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  FurnitureKind,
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
  | 'house_room_label';

interface HousePlanBuilderPanelProps {
  housePlan: HousePlanState;
  activeHouseTool: House2DToolId | null;
  activeFurnitureKind: FurnitureKind;
  pendingRoomLabel: string;
  onChangeHousePlan: (next: HousePlanState) => void;
  onSelectHouseTool: (tool: House2DToolId) => void;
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
  const [customWidthM, setCustomWidthM] = useState(housePlan.plotWidthM);
  const [customDepthM, setCustomDepthM] = useState(housePlan.plotDepthM);

  const loadPreset = (preset: HouseTemplatePresetId) => {
    const p = createHousePlanPreset(preset);
    setCustomWidthM(p.plotWidthM);
    setCustomDepthM(p.plotDepthM);
    onChangeHousePlan(p);
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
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

      {/* Starter Blueprint Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => loadPreset('blank_foundation')}
          className="min-h-[34px] rounded-lg border border-slate-300 bg-slate-50 px-2 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
        >
          {tr('Msingi Mtupu', 'Blank Slab')}
        </button>
        <button
          type="button"
          onClick={() => loadPreset('two_bed_bungalow')}
          className="min-h-[34px] rounded-lg border border-sky-300 bg-sky-50 px-2 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
        >
          {tr('Vyumba 2', '2-Bedroom')}
        </button>
        <button
          type="button"
          onClick={() => loadPreset('three_bed_family')}
          className="min-h-[34px] rounded-lg border border-sky-300 bg-sky-50 px-2 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
        >
          {tr('Vyumba 3', '3-Bedroom')}
        </button>
      </div>

      {/* Stage Stepper */}
      <div>
        <p className="mb-1 text-[11px] font-bold text-slate-700">
          {tr('Hatua ya Ujenzi:', 'Construction Stage:')}
        </p>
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
        <p className="mb-1 text-[11px] font-bold text-slate-700">
          {tr('Gusa Zana kisha Chora au Gusa Kwenye Ramani:', 'Pick Architectural Tool & Tap/Drag Canvas:')}
        </p>
        <div className="grid grid-cols-3 gap-1.5">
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
            <span>{tr('Jina la Chumba', 'Room Name')}</span>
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
              { k: 'dining_table', l: tr('Meza', 'Table') },
              { k: 'kitchen_counter', l: tr('Jiko', 'Kitchen') },
              { k: 'toilet_bath', l: tr('Bafu/Choo', 'Bath') },
              { k: 'tv_unit', l: 'TV' },
            ] as { k: FurnitureKind; l: string }[]
          ).map((f) => (
            <button
              key={f.k}
              type="button"
              onClick={() => onChangeFurnitureKind(f.k)}
              className={`rounded px-2 py-1 text-[11px] font-bold ${
                activeFurnitureKind === f.k ? 'bg-[#0E2640] text-white' : 'bg-white text-slate-800 border border-slate-300'
              }`}
            >
              {f.l}
            </button>
          ))}
        </div>
      )}

      {activeHouseTool === 'house_room_label' && (
        <div className="flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 p-2">
          <input
            type="text"
            value={pendingRoomLabel}
            onChange={(e) => onChangePendingRoomLabel(e.target.value)}
            placeholder={tr('Mfano: Sebule, Chumba 1...', 'Room name...')}
            className="h-8 flex-1 rounded border border-slate-300 bg-white px-2 text-xs font-bold"
          />
        </div>
      )}

      {/* Plot Dimensions & Quick Undo Last Wall/Item */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
        <div className="flex items-center gap-1.5 font-bold text-slate-700">
          <span>{tr('Kiwanja (m):', 'Plot (m):')}</span>
          <input
            type="number"
            min={6}
            max={30}
            value={customWidthM}
            onChange={(e) => {
              const v = Math.max(6, Math.min(30, Number(e.target.value) || 12));
              setCustomWidthM(v);
              onChangeHousePlan({ ...housePlan, plotWidthM: v });
            }}
            className="h-7 w-12 rounded border border-slate-300 text-center font-extrabold"
          />
          <span>×</span>
          <input
            type="number"
            min={6}
            max={30}
            value={customDepthM}
            onChange={(e) => {
              const v = Math.max(6, Math.min(30, Number(e.target.value) || 10));
              setCustomDepthM(v);
              onChangeHousePlan({ ...housePlan, plotDepthM: v });
            }}
            className="h-7 w-12 rounded border border-slate-300 text-center font-extrabold"
          />
        </div>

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
          <span>{tr('Ondoa ya Mwisho', 'Undo Last Item')}</span>
        </button>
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
