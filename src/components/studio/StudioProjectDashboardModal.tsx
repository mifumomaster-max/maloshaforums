import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  FileImage,
  FileJson,
  FileText,
  FolderPlus,
  LayoutTemplate,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  CANVAS_SIZE_PRESETS,
  CanvasUnit,
  StudioProjectMeta,
} from '../../utils/studio/studioTypes';
import { STUDIO_DESIGN_TEMPLATES } from '../../utils/studio/designTemplates';

interface StudioProjectDashboardModalProps {
  open: boolean;
  inline?: boolean;
  projects: StudioProjectMeta[];
  activeProjectId: string;
  onClose: () => void;
  onOpenProject: (id: string) => void;
  onCreateBlankProject: (opts: {
    title: string;
    folder: string;
    width: number;
    height: number;
    dpi: number;
    unit: CanvasUnit;
    transparentBg: boolean;
    aspect: any;
  }) => void;
  onCreateFromTemplate: (templateId: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onRenameProject: (id: string, title: string, folder: string) => void;
  onImportEditableJson: (file: File) => void;
  onImportMediaFile: (file: File) => void;
}

export const StudioProjectDashboardModal: React.FC<StudioProjectDashboardModalProps> = ({
  open,
  inline = true,
  projects,
  activeProjectId,
  onClose,
  onOpenProject,
  onCreateBlankProject,
  onCreateFromTemplate,
  onDuplicateProject,
  onDeleteProject,
  onRenameProject,
  onImportEditableJson,
  onImportMediaFile,
}) => {
  const { tr } = useLanguage();
  const [tab, setTab] = useState<'projects' | 'templates' | 'new_canvas'>('projects');
  const [folderFilter, setFolderFilter] = useState<string>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editFolder, setEditFolder] = useState('Miradi Yangu');

  // New custom canvas form
  const [newTitle, setNewTitle] = useState('');
  const [newFolder, setNewFolder] = useState('Miradi Yangu');
  const [presetId, setPresetId] = useState('comic_4_5');
  const [customW, setCustomW] = useState(1080);
  const [customH, setCustomH] = useState(1080);
  const [customDpi, setCustomDpi] = useState(300);
  const [customUnit, setCustomUnit] = useState<CanvasUnit>('px');
  const [transparentBg, setTransparentBg] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);

  const folders = useMemo(() => {
    const set = new Set<string>(['Miradi Yangu']);
    projects.forEach((p) => {
      if (p.folder) set.add(p.folder);
    });
    return Array.from(set);
  }, [projects]);

  const filteredProjects = useMemo(() => {
    if (folderFilter === 'ALL') return projects;
    return projects.filter((p) => (p.folder || 'Miradi Yangu') === folderFilter);
  }, [projects, folderFilter]);

  if (!open) return null;

  const panelBody = (
      <div
        className={`flex w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${
          inline ? '' : 'max-h-[92vh] max-w-5xl shadow-2xl'
        }`}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0E2640] text-amber-300">
              <FolderPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold sm:text-base">
                {tr('Miradi, Violezo & Karatasi Mpya', 'Studio Projects, Templates & Canvas')}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {tr(
                  'Hifadhi miradi mingi kwenye kifaa chako bure (Offline-First IndexedDB).',
                  'Manage unlimited local projects offline-first with IndexedDB.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 text-xs font-bold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <FileJson className="h-4 w-4 text-sky-600" />
              <span className="hidden sm:inline">{tr('Pakia .json', 'Import Project')}</span>
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,.malosha-studio.json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportEditableJson(f);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => mediaInputRef.current?.click()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 text-xs font-bold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Upload className="h-4 w-4 text-emerald-600" />
              <span className="hidden sm:inline">{tr('Leta Picha / SVG / PDF', 'Import Media')}</span>
            </button>
            <input
              ref={mediaInputRef}
              type="file"
              accept="image/*,.svg,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  onImportMediaFile(f);
                  onClose();
                }
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={onClose}
              aria-label={tr('Rudi Kwenye Uchoraji', 'Back to Canvas')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-extrabold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
              <span>{tr('Rudi Kwenye Uchoraji', 'Back to Studio')}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1.5 border-b border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-800 dark:bg-slate-950/60">
          {(
            [
              { id: 'projects', label: tr(`Miradi Yangu (${projects.length})`, `Projects (${projects.length})`), icon: <FileImage className="h-4 w-4" /> },
              { id: 'templates', label: tr('Violezo vya Sanaa & Ubunifu', 'Design & Cartoon Templates'), icon: <LayoutTemplate className="h-4 w-4" /> },
              { id: 'new_canvas', label: tr('+ Karatasi Mpya (Custom)', '+ New Custom Canvas'), icon: <Plus className="h-4 w-4" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold transition-colors ${
                tab === t.id
                  ? 'bg-[#0E2640] text-white'
                  : 'text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'projects' && (
            <div className="space-y-3">
              {/* Folder Filter Row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFolderFilter('ALL')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      folderFilter === 'ALL'
                        ? 'bg-[#0E2640] text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {tr('Zote', 'All')} ({projects.length})
                  </button>
                  {folders.map((fld) => (
                    <button
                      key={fld}
                      type="button"
                      onClick={() => setFolderFilter(fld)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                        folderFilter === fld
                          ? 'bg-[#0E2640] text-white'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {fld}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setTab('new_canvas')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-extrabold text-white hover:bg-emerald-800"
                >
                  <Plus className="h-4 w-4" />
                  <span>{tr('Anza Mradi Mpya', 'New Project')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredProjects.map((proj) => {
                  const isActive = proj.id === activeProjectId;
                  const isEditing = editingId === proj.id;
                  return (
                    <div
                      key={proj.id}
                      className={`flex flex-col justify-between rounded-xl border p-3 transition-colors ${
                        isActive
                          ? 'border-[#0E2640] bg-sky-50/50 dark:border-amber-400 dark:bg-slate-800/80'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onOpenProject(proj.id);
                          onClose();
                        }}
                        className="group relative mb-2.5 flex h-36 w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950"
                      >
                        {proj.thumbnailDataUrl ? (
                          <img
                            src={proj.thumbnailDataUrl}
                            alt={proj.title}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <FileText className="h-10 w-10 text-slate-400" />
                        )}
                        {isActive && (
                          <span className="absolute top-1.5 left-1.5 rounded bg-[#0E2640] px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {tr('Unaohariri', 'Active')}
                          </span>
                        )}
                      </button>

                      {isEditing ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="h-8 w-full rounded border border-slate-300 px-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                            placeholder={tr('Jina la mradi', 'Project title')}
                          />
                          <input
                            type="text"
                            value={editFolder}
                            onChange={(e) => setEditFolder(e.target.value)}
                            className="h-8 w-full rounded border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                            placeholder={tr('Folda', 'Folder')}
                          />
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onRenameProject(proj.id, editTitle.trim() || proj.title, editFolder.trim() || 'Miradi Yangu');
                                setEditingId(null);
                              }}
                              className="flex-1 rounded bg-[#0E2640] py-1 text-xs font-bold text-white"
                            >
                              {tr('Hifadhi', 'Save')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded border border-slate-300 px-2 py-1 text-xs font-bold"
                            >
                              {tr('Ghairi', 'Cancel')}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-extrabold">{proj.title}</p>
                              <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                {proj.width}×{proj.height} · {proj.folder} · {proj.layerCount} {tr('Safu', 'Layers')}
                              </p>
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => {
                                onOpenProject(proj.id);
                                onClose();
                              }}
                              className="rounded-md bg-[#0E2640] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#163A5F]"
                            >
                              {tr('Fungua', 'Open')}
                            </button>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                title={tr('Badili Jina/Folda', 'Rename')}
                                onClick={() => {
                                  setEditingId(proj.id);
                                  setEditTitle(proj.title);
                                  setEditFolder(proj.folder || 'Miradi Yangu');
                                }}
                                className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title={tr('Nakili Mradi', 'Duplicate')}
                                onClick={() => onDuplicateProject(proj.id)}
                                className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              {projects.length > 1 && (
                                <button
                                  type="button"
                                  title={tr('Futa Mradi', 'Delete')}
                                  onClick={() => onDeleteProject(proj.id)}
                                  className="flex h-7 w-7 items-center justify-center rounded border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'templates' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {STUDIO_DESIGN_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onCreateFromTemplate(tpl.id);
                    onClose();
                  }}
                  className="flex flex-col items-start justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition-all hover:border-[#0E2640] hover:bg-white dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-amber-400"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="rounded bg-[#0E2640] px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                      {tpl.category}
                    </span>
                    <span className="text-[11px] font-extrabold tabular-nums text-slate-500 dark:text-slate-300">
                      {tpl.badge}
                    </span>
                  </div>
                  <p className="mt-2.5 text-xs font-extrabold">{tr(tpl.titleSw, tpl.titleEn)}</p>
                  <span className="mt-2 text-[11px] font-bold text-sky-700 dark:text-sky-400">
                    {tr('Fungua & Hariri Tabaka Zote →', 'Open Editable Template →')}
                  </span>
                </button>
              ))}
            </div>
          )}

          {tab === 'new_canvas' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase text-slate-500">
                  {tr('Vipimo Vilivyopangwa (Presets)', 'Standard Canvas Presets')}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {CANVAS_SIZE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPresetId(p.id);
                        setCustomW(p.width);
                        setCustomH(p.height);
                        setCustomDpi(p.dpi);
                        setCustomUnit(p.unit);
                      }}
                      className={`rounded-xl border p-2.5 text-left transition-colors ${
                        presetId === p.id
                          ? 'border-[#0E2640] bg-sky-50 dark:border-amber-400 dark:bg-slate-800'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <p className="text-xs font-extrabold">{tr(p.labelSw, p.labelEn)}</p>
                      <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                        {p.width}×{p.height} px · {p.dpi} DPI
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-xs font-extrabold uppercase text-slate-500">
                  {tr('Mipangilio ya Karatasi Mpya', 'Custom Dimensions & Setup')}
                </p>
                <label className="block text-xs font-bold">
                  {tr('Jina la Mradi', 'Project Name')}
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder={tr('Mfano: Nembo ya Kampuni / Katuni #2', 'e.g. Brand Logo / Comic #2')}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-xs font-bold">
                    {tr('Upana (Width px)', 'Width (px)')}
                    <input
                      type="number"
                      min={200}
                      max={3200}
                      value={customW}
                      onChange={(e) => setCustomW(Math.max(200, Math.min(3200, Number(e.target.value) || 960)))}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>
                  <label className="block text-xs font-bold">
                    {tr('Urefu (Height px)', 'Height (px)')}
                    <input
                      type="number"
                      min={200}
                      max={3200}
                      value={customH}
                      onChange={(e) => setCustomH(Math.max(200, Math.min(3200, Number(e.target.value) || 1200)))}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="block text-xs font-bold">
                    DPI
                    <select
                      value={customDpi}
                      onChange={(e) => setCustomDpi(Number(e.target.value))}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value={72}>72 DPI</option>
                      <option value={150}>150 DPI</option>
                      <option value={300}>300 DPI</option>
                    </select>
                  </label>
                  <label className="block text-xs font-bold">
                    {tr('Kipimo', 'Unit')}
                    <select
                      value={customUnit}
                      onChange={(e) => setCustomUnit(e.target.value as CanvasUnit)}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="px">px</option>
                      <option value="mm">mm</option>
                      <option value="cm">cm</option>
                      <option value="m">m</option>
                    </select>
                  </label>
                  <label className="block text-xs font-bold">
                    {tr('Folda', 'Folder')}
                    <input
                      type="text"
                      value={newFolder}
                      onChange={(e) => setNewFolder(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={transparentBg}
                    onChange={(e) => setTransparentBg(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0E2640]"
                  />
                  <span>{tr('Mandhari Wazi (Transparent Background)', 'Transparent Background')}</span>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    const matched = CANVAS_SIZE_PRESETS.find((p) => p.id === presetId);
                    onCreateBlankProject({
                      title: newTitle.trim() || tr('Mradi Mpya', 'New Artwork'),
                      folder: newFolder.trim() || 'Miradi Yangu',
                      width: customW,
                      height: customH,
                      dpi: customDpi,
                      unit: customUnit,
                      transparentBg,
                      aspect: matched?.aspect || 'Custom',
                    });
                    onClose();
                  }}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E2640] px-4 text-xs font-extrabold text-white hover:bg-[#163A5F]"
                >
                  <Plus className="h-4 w-4" />
                  <span>{tr('Unda Karatasi Mpya Sasa', 'Create Canvas Now')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
  );

  if (inline) {
    return panelBody;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tr('Usimamizi wa Miradi ya Studio', 'Studio Project Dashboard')}
    >
      {panelBody}
    </div>
  );
};
