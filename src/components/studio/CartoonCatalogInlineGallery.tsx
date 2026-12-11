import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  LayoutGrid,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  CARTOON_SECTORS,
  CartoonCatalogEntry,
  CartoonSectorId,
  renderCatalogEntrySvg,
  searchCartoonCatalog,
} from '../../utils/studio/cartoonCatalog1000';

interface CartoonCatalogInlineGalleryProps {
  mode: 'compact' | 'full';
  onSelectEntry: (entry: CartoonCatalogEntry, addAsExtra: boolean) => void;
  onExpandFull?: () => void;
  onBackToCanvas?: () => void;
}

const SECTOR_SHORT_LABELS: Record<Exclude<CartoonSectorId, 'all'>, { sw: string; en: string }> = {
  siasa: { sw: 'Siasa', en: 'Politics' },
  elimu: { sw: 'Elimu', en: 'Education' },
  afya: { sw: 'Afya', en: 'Health' },
  uchumi: { sw: 'Uchumi', en: 'Economy' },
  kilimo: { sw: 'Kilimo', en: 'Farming' },
  teknolojia: { sw: 'Teknolojia', en: 'Tech' },
  michezo: { sw: 'Michezo', en: 'Sports' },
  jamii: { sw: 'Jamii', en: 'Society' },
  usafiri: { sw: 'Usafiri', en: 'Transport' },
  sheria: { sw: 'Sheria', en: 'Law' },
};

export const CartoonCatalogInlineGallery: React.FC<CartoonCatalogInlineGalleryProps> = ({
  mode,
  onSelectEntry,
  onExpandFull,
  onBackToCanvas,
}) => {
  const { tr } = useLanguage();
  const [sector, setSector] = useState<CartoonSectorId>('elimu');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [addAsExtra, setAddAsExtra] = useState(true);

  const pageSize = mode === 'compact' ? 12 : 24;
  const result = useMemo(
    () => searchCartoonCatalog(query, sector, page, pageSize),
    [query, sector, page, pageSize]
  );

  const activeSectorMeta = useMemo(
    () => CARTOON_SECTORS.find((s) => s.id === sector),
    [sector]
  );

  return (
    <section
      aria-label={tr('Maktaba ya Katuni 1,080 kwa Kila Kitengo', '1,080 Sector Cartoon Library')}
      className="rounded-xl border border-slate-200 bg-white p-3 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:p-4"
    >
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0E2640] text-amber-300">
            <LayoutGrid className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold tracking-tight">
              {tr('Maktaba ya Katuni 1,080+ (Chagua Kitengo)', '1,080+ Cartoon Library by Sector')}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {activeSectorMeta
                ? tr(
                    `Kitengo: ${activeSectorMeta.labelSw} — Bonyeza picha yoyote kuiweka kwenye karatasi, uihamishe au uiweke maneno.`,
                    `Sector: ${activeSectorMeta.labelEn} — Click any cartoon to place on canvas & customize.`
                  )
                : tr(
                    'Vitengo 10 × Katuni 108 tofauti = Katuni 1,080 tayari kwa uhariri wa 2D & 3D.',
                    '10 Sectors × 108 unique characters = 1,080 editable 2D & 3D cartoons.'
                  )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
            <input
              type="checkbox"
              checked={addAsExtra}
              onChange={(e) => setAddAsExtra(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#0E2640]"
            />
            <Layers className="h-3.5 w-3.5 text-[#0E2640] dark:text-amber-300" />
            <span>{tr('Ongeza Kando (Wahusika Wengi)', 'Add Alongside')}</span>
          </label>

          {mode === 'compact' && onExpandFull && (
            <button
              type="button"
              onClick={onExpandFull}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 text-xs font-extrabold text-white hover:bg-[#163A5F]"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>{tr('Fungua Zote (1,080)', 'Browse All (1,080)')}</span>
            </button>
          )}

          {mode === 'full' && onBackToCanvas && (
            <button
              type="button"
              onClick={onBackToCanvas}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-extrabold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
              <span>{tr('Rudi Kwenye Karatasi', 'Back to Canvas')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Sector Category Buttons (Elimu, Afya, Siasa, Uchumi, etc.) */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setSector('all');
            setPage(0);
          }}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-extrabold whitespace-nowrap transition-colors ${
            sector === 'all'
              ? 'border-[#0E2640] bg-[#0E2640] text-white dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
          }`}
        >
          <span>{tr('Zote', 'All')}</span>
          <span className="tabular-nums opacity-80">1,080</span>
        </button>

        {CARTOON_SECTORS.map((sec) => {
          const isSelected = sector === sec.id;
          const short = SECTOR_SHORT_LABELS[sec.id];
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => {
                setSector(sec.id);
                setPage(0);
              }}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-extrabold whitespace-nowrap transition-colors ${
                isSelected
                  ? 'border-[#0E2640] bg-[#0E2640] text-white dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <span>{tr(short.sw, short.en)}</span>
              <span className="tabular-nums opacity-75">108</span>
            </button>
          );
        })}
      </div>

      {/* Search & Pagination Top Row */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder={tr(
              'Tafuta katuni: mwalimu, daktari, mkosoaji, mkulima, jaji, dereva...',
              'Search 1,080+ cartoons by role, action or quote...'
            )}
            className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-3 text-xs font-medium focus:border-[#0E2640] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="tabular-nums text-slate-500 dark:text-slate-400">
            {tr(`${result.total} picha`, `${result.total} items`)}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex h-8 items-center gap-0.5 rounded-lg border border-slate-300 bg-white px-2.5 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>{tr('Nyuma', 'Prev')}</span>
            </button>
            <span className="min-w-[54px] text-center tabular-nums text-slate-700 dark:text-slate-200">
              {page + 1} / {result.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= result.totalPages - 1}
              onClick={() => setPage((p) => Math.min(result.totalPages - 1, p + 1))}
              className="inline-flex h-8 items-center gap-0.5 rounded-lg border border-slate-300 bg-white px-2.5 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800"
            >
              <span>{tr('Mbele', 'Next')}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Cartoon Pictures Grid */}
      {result.items.length === 0 ? (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs font-bold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
          {tr(
            'Hakuna katuni iliyopatikana kwa maneno hayo. Jaribu kubadili kitengo au kufuta utafutaji.',
            'No matching cartoons found. Clear search or pick another sector.'
          )}
        </div>
      ) : (
        <div
          className={`mt-3 grid gap-2.5 ${
            mode === 'compact'
              ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6'
              : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8'
          }`}
        >
          {result.items.map((entry) => {
            const svgUri = `data:image/svg+xml;utf8,${encodeURIComponent(renderCatalogEntrySvg(entry))}`;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => onSelectEntry(entry, addAsExtra)}
                className="group flex flex-col items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-2 text-center transition-colors hover:border-[#0E2640] hover:bg-sky-50/70 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-amber-400 dark:hover:bg-slate-800"
              >
                <div className="flex h-28 w-full items-center justify-center overflow-hidden rounded-lg bg-white p-1 dark:bg-slate-900">
                  <img
                    src={svgUri}
                    alt={tr(entry.titleSw, entry.titleEn)}
                    className="h-full w-auto object-contain transition-transform group-hover:scale-105"
                  />
                </div>
                <div className="mt-1.5 w-full space-y-0.5">
                  <p className="line-clamp-2 text-[11px] font-extrabold leading-tight text-slate-900 dark:text-slate-100">
                    {tr(entry.titleSw, entry.titleEn)}
                  </p>
                  <p className="line-clamp-1 text-[10px] text-slate-500 dark:text-slate-400">
                    “{entry.speechText}”
                  </p>
                  <div className="flex items-center justify-between pt-1 text-[10px] font-bold text-[#0E2640] dark:text-amber-300">
                    <span className="tabular-nums opacity-70">#{entry.index + 1}</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Plus className="h-3 w-3" />
                      {tr('Chagua', 'Use')}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
