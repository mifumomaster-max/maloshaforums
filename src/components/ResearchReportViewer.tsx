import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Lock,
  Printer,
  ScrollText,
  Share2,
} from 'lucide-react';
import { RESEARCH_AGENTS, type ResearchChartSpec, type ResearchReportRecord } from '../types/research';
import { buildResearchShareUrl, sanitizePublicUrl } from '../services/researchService';
import { ResearchFigureCard } from './ResearchReportCharts';

interface ResearchReportViewerProps {
  report: ResearchReportRecord;
  isStandalone?: boolean;
  onBack?: () => void;
  onTogglePublic?: (nextPublic: boolean) => Promise<void> | void;
}

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

const SafeScholarlyMarkdown: React.FC<{ markdown: string }> = ({ markdown }) => {
  const lines = (markdown || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul
        key={`${keyPrefix}-list`}
        className="list-disc pl-6 space-y-1.5 text-sm text-slate-700 leading-relaxed my-2.5"
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInlineBold(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${idx}`);
      return;
    }
    if (line.startsWith('### ')) {
      flushList(`h3-${idx}`);
      blocks.push(
        <h4 key={`h3-${idx}`} className="text-base font-bold text-teal-900 mt-5 mb-2">
          {line.slice(4)}
        </h4>
      );
      return;
    }
    if (line.startsWith('## ')) {
      flushList(`h2-${idx}`);
      blocks.push(
        <h3 key={`h2-${idx}`} className="text-lg font-extrabold text-slate-900 mt-6 mb-2">
          {line.slice(3)}
        </h3>
      );
      return;
    }
    if (line.startsWith('# ')) {
      flushList(`h1-${idx}`);
      blocks.push(
        <h2 key={`h1-${idx}`} className="text-xl font-extrabold text-slate-900 mt-6 mb-2">
          {line.slice(2)}
        </h2>
      );
      return;
    }
    if (line.startsWith('> ')) {
      flushList(`bq-${idx}`);
      blocks.push(
        <blockquote
          key={`bq-${idx}`}
          className="my-3 border-l-4 border-teal-600 bg-teal-50/70 px-4 py-3 rounded-r-xl text-sm text-teal-950 italic leading-relaxed"
        >
          {renderInlineBold(line.slice(2))}
        </blockquote>
      );
      return;
    }
    if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ''));
      return;
    }
    if (/^\d+\.\s+/.test(line)) {
      listItems.push(line.replace(/^\d+\.\s+/, ''));
      return;
    }
    flushList(`p-${idx}`);
    blocks.push(
      <p key={`p-${idx}`} className="text-sm text-slate-700 leading-7 my-2.5">
        {renderInlineBold(line)}
      </p>
    );
  });
  flushList('end');

  return <div>{blocks}</div>;
};

interface ReaderPageItem {
  id: string;
  label: string;
  kind: 'cover' | 'chapter' | 'charts' | 'references';
  sectionIndex?: number;
  chartChunk?: ResearchChartSpec[];
  chartStartNumber?: number;
  chartEndNumber?: number;
}

export const ResearchReportViewer: React.FC<ResearchReportViewerProps> = ({
  report,
  isStandalone = false,
  onBack,
  onTogglePublic,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [readMode, setReadMode] = useState<'paged' | 'continuous'>('paged');
  const [currentPageIdx, setCurrentPageIdx] = useState(0);

  const shareUrl = buildResearchShareUrl(report.id);
  const formattedDate = new Date(
    report.updatedAtMs || report.createdAtMs || Date.now()
  ).toLocaleDateString('sw-TZ', { year: 'numeric', month: 'long', day: 'numeric' });

  const pages = useMemo<ReaderPageItem[]>(() => {
    const out: ReaderPageItem[] = [
      { id: 'cover', label: 'Jalada & Yaliyomo', kind: 'cover' },
    ];
    report.sections.forEach((sec, idx) => {
      out.push({
        id: `sec_${sec.id}`,
        label: `Sura ${sec.chapterNumber}: ${sec.title}`,
        kind: 'chapter',
        sectionIndex: idx,
      });
    });
    const chunkSize = 3;
    for (let i = 0; i < report.charts.length; i += chunkSize) {
      const chunk = report.charts.slice(i, i + chunkSize);
      const startNum = chunk[0]?.figureNumber ?? i + 1;
      const endNum = chunk[chunk.length - 1]?.figureNumber ?? i + chunk.length;
      out.push({
        id: `charts_${i}`,
        label: `Michoro ${startNum}–${endNum}`,
        kind: 'charts',
        chartChunk: chunk,
        chartStartNumber: startNum,
        chartEndNumber: endNum,
      });
    }
    out.push({
      id: 'references',
      label: `Marejeleo (${report.sources.length})`,
      kind: 'references',
    });
    return out;
  }, [report.sections, report.charts, report.sources.length]);

  const safePageIdx = Math.min(Math.max(0, currentPageIdx), Math.max(0, pages.length - 1));
  const activePage = pages[safePageIdx];

  const goToPage = (idx: number) => {
    const clamped = Math.min(Math.max(0, idx), Math.max(0, pages.length - 1));
    setCurrentPageIdx(clamped);
    const container = document.getElementById('research-paper-top');
    if (container) {
      container.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (readMode !== 'paged') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'ArrowRight') {
        goToPage(safePageIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        goToPage(safePageIdx - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handlePrint = () => {
    window.print();
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // silent
    }
  };

  const jumpToSection = (sectionIdx: number) => {
    if (readMode === 'paged') {
      const targetIdx = pages.findIndex((p) => p.kind === 'chapter' && p.sectionIndex === sectionIdx);
      if (targetIdx >= 0) goToPage(targetIdx);
      return;
    }
    const sec = report.sections[sectionIdx];
    if (sec) {
      const el = document.getElementById(`research-sec-${sec.id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const jumpToCharts = () => {
    if (readMode === 'paged') {
      const targetIdx = pages.findIndex((p) => p.kind === 'charts');
      if (targetIdx >= 0) goToPage(targetIdx);
      return;
    }
    document.getElementById('research-figures-atlas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToReferences = () => {
    if (readMode === 'paged') {
      const targetIdx = pages.findIndex((p) => p.kind === 'references');
      if (targetIdx >= 0) goToPage(targetIdx);
      return;
    }
    document.getElementById('research-references')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderCoverHeader = () => (
    <header className="bg-gradient-to-br from-slate-950 via-teal-950 to-emerald-900 text-white px-6 sm:px-10 py-10 sm:py-14 relative overflow-hidden">
      <div className="relative z-10 space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-300">
          <span>Malosha AI Research Monograph</span>
          <span>•</span>
          <span>
            {report.language === 'en'
              ? 'English Edition'
              : report.language === 'bilingual'
                ? 'Kiswahili / English'
                : 'Toleo la Kiswahili'}
          </span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight max-w-4xl">
          {report.title}
        </h1>
        {report.subtitle && (
          <p className="text-sm sm:text-lg text-emerald-100/90 max-w-3xl leading-relaxed">
            {report.subtitle}
          </p>
        )}
        <div className="pt-4 border-t border-white/15 flex flex-wrap gap-x-6 gap-y-2 text-xs text-emerald-100/80">
          <span>
            <strong className="text-white">Mtafiti / Msimamizi:</strong> {report.authorName}
          </span>
          <span>
            <strong className="text-white">Tarehe:</strong> {formattedDate}
          </span>
          <span>
            <strong className="text-white">Sura:</strong> {report.sections.length}
          </span>
          <span>
            <strong className="text-white">Michoro:</strong> {report.charts.length}
          </span>
          <span>
            <strong className="text-white">Maneno:</strong>{' '}
            {(report.summaryStats?.wordCount || 0).toLocaleString()}
          </span>
        </div>
      </div>
    </header>
  );

  const renderAbstractAndToc = () => (
    <div className="space-y-7">
      {report.abstract && (
        <section className="rounded-2xl bg-slate-50 border border-slate-200 p-6 break-inside-avoid">
          <div className="flex items-center gap-2 mb-2 text-teal-800">
            <FileText className="w-4 h-4" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider">
              Ikisiri (Abstract)
            </h2>
          </div>
          <p className="text-sm text-slate-700 leading-7 whitespace-pre-line">{report.abstract}</p>
        </section>
      )}

      {report.kpis.length > 0 && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 break-inside-avoid">
          {report.kpis.slice(0, 6).map((kpi, idx) => (
            <div
              key={`${kpi.label}-${idx}`}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:shadow-none"
            >
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                {kpi.label}
              </p>
              <p className="text-xl font-extrabold text-teal-800 mt-1">{kpi.value}</p>
              {kpi.note && (
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">{kpi.note}</p>
              )}
            </div>
          ))}
        </section>
      )}

      {!isStandalone && report.isPublic && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
          <div className="flex items-center gap-2 min-w-0 text-emerald-900">
            <Globe className="w-4 h-4 shrink-0" />
            <span className="truncate font-mono">{shareUrl}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="px-2.5 py-1 rounded-md bg-emerald-700 text-white font-semibold inline-flex items-center gap-1"
          >
            {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            {copiedLink ? 'Imenakiliwa' : 'Nakili'}
          </button>
        </div>
      )}

      {(report.sections.length > 0 || report.charts.length > 0) && (
        <nav className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 break-inside-avoid">
          <div className="flex items-center gap-2 mb-3 text-slate-800">
            <BookOpen className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-extrabold uppercase tracking-wider">
              Yaliyomo (Table of Contents)
            </h2>
          </div>
          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm">
            {report.sections.map((sec, idx) => (
              <li key={sec.id}>
                <button
                  type="button"
                  onClick={() => jumpToSection(idx)}
                  className="text-left text-slate-700 hover:text-teal-700 font-medium transition"
                >
                  <span className="font-bold text-teal-700 mr-2">
                    Sura {sec.chapterNumber}:
                  </span>
                  {sec.title}
                </button>
              </li>
            ))}
            {report.charts.length > 0 && (
              <li>
                <button
                  type="button"
                  onClick={jumpToCharts}
                  className="text-left text-slate-700 hover:text-teal-700 font-medium transition"
                >
                  <span className="font-bold text-teal-700 mr-2">Vielelezo:</span>
                  Michoro {report.charts.length} ya Uchambuzi (Pie, Donut, Bar, Line...)
                </button>
              </li>
            )}
            <li>
              <button
                type="button"
                onClick={jumpToReferences}
                className="text-left text-slate-700 hover:text-teal-700 font-medium transition"
              >
                <span className="font-bold text-teal-700 mr-2">Marejeleo:</span>
                Vyanzo ({report.sources.length})
              </button>
            </li>
          </ol>
        </nav>
      )}
    </div>
  );

  const renderSection = (sec: ResearchReportRecord['sections'][number]) => {
    const agentInfo = RESEARCH_AGENTS.find((a) => a.id === sec.agentUsed);
    return (
      <section
        key={sec.id}
        id={`research-sec-${sec.id}`}
        className="scroll-mt-20 pt-2 border-t border-slate-100 first:border-t-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-teal-700">
              Sura ya {sec.chapterNumber}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
              {sec.title}
            </h2>
          </div>
          {agentInfo && (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-600 border border-slate-200">
              {agentInfo.labelSw}
            </span>
          )}
        </div>

        <SafeScholarlyMarkdown markdown={sec.contentMarkdown} />

        {sec.table && sec.table.headers?.length > 0 && sec.table.rows?.length > 0 && (
          <div className="my-5 overflow-x-auto break-inside-avoid">
            {sec.table.caption && (
              <p className="text-xs font-bold text-slate-600 mb-1.5">
                Jedwali: {sec.table.caption}
              </p>
            )}
            <table className="w-full text-xs border-collapse border border-slate-200">
              <thead>
                <tr className="bg-teal-900 text-white">
                  {sec.table.headers.map((h, hi) => (
                    <th key={hi} className="text-left px-3 py-2 font-bold border border-teal-800">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sec.table.rows.map((row, ri) => (
                  <tr key={ri} className={ri % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-2 border border-slate-200 text-slate-700">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {sec.keyTakeaways?.length > 0 && (
          <div className="mt-4 rounded-xl bg-amber-50/70 border border-amber-200 p-4 break-inside-avoid">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900 mb-1.5">
              Hoja Kuu za Sura Hii
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs text-amber-950 leading-relaxed">
              {sec.keyTakeaways.map((kt, i) => (
                <li key={i}>{kt}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    );
  };

  const renderReferences = () => (
    <section
      id="research-references"
      className="scroll-mt-20 pt-4 border-t-2 border-slate-200 space-y-3 break-inside-avoid"
    >
      <h2 className="text-xl font-extrabold text-slate-900">
        Marejeleo & Vyanzo Vilivyothibitishwa ({report.sources.length})
      </h2>
      {report.sources.length === 0 ? (
        <p className="text-xs text-slate-500">
          Hakuna viungo vya nje vya wavuti vilivyorudishwa kwa ripoti hii.
        </p>
      ) : (
        <ol className="space-y-2 text-xs text-slate-700">
          {report.sources.map((src, idx) => {
            const safeHref = sanitizePublicUrl(src.url);
            if (!safeHref) return null;
            return (
              <li
                key={`${src.id}-${idx}`}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
              >
                <div className="min-w-0">
                  <span className="font-bold text-slate-900 mr-1.5">[{idx + 1}]</span>
                  <span className="font-semibold text-slate-800">{src.title}</span>
                  <span className="text-slate-500">
                    {' '}
                    — {src.publisher} ({src.year || '2026'})
                  </span>
                </div>
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-teal-700 hover:underline inline-flex items-center gap-1 shrink-0 font-semibold print:hidden"
                >
                  Fungua <ExternalLink className="w-3 h-3" />
                </a>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );

  return (
    <div id="research-paper-top" className="min-h-screen bg-slate-100 print:bg-white text-slate-900 pb-24 print:pb-0">
      {/* Action Toolbar (Hidden in Print / PDF) */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-3 print:hidden">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onBack && !isStandalone && (
              <button
                type="button"
                onClick={onBack}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Rudi
              </button>
            )}
            <span className="text-xs font-bold text-teal-800 truncate">
              {report.charts.length} Michoro • {pages.length} Kurasa
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Read mode switcher */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setReadMode('paged')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1 transition ${
                  readMode === 'paged' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Kurasa
              </button>
              <button
                type="button"
                onClick={() => setReadMode('continuous')}
                className={`px-2.5 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1 transition ${
                  readMode === 'continuous' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'
                }`}
              >
                <ScrollText className="w-3.5 h-3.5" />
                Yote
              </button>
            </div>

            {onTogglePublic && (
              <button
                type="button"
                onClick={() => void onTogglePublic(!report.isPublic)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
                  report.isPublic
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                {report.isPublic ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {report.isPublic ? 'Link Wazi' : 'Binafsi'}
              </button>
            )}
            {report.isPublic && (
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                {copiedLink ? 'Imenakiliwa!' : 'Share Link'}
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>
      </div>

      {/* ON-SCREEN PAGED BOOK READER (hidden in print) */}
      {readMode === 'paged' && activePage && (
        <article className="max-w-5xl mx-auto mt-6 bg-white shadow-xl rounded-2xl overflow-hidden border border-slate-200 print:hidden">
          {activePage.kind === 'cover' ? (
            <>
              {renderCoverHeader()}
              <div className="px-6 sm:px-10 py-8">{renderAbstractAndToc()}</div>
            </>
          ) : (
            <div className="px-6 sm:px-10 py-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <span className="truncate max-w-[70%]">{report.title}</span>
                <span className="text-teal-700">
                  Ukurasa {safePageIdx + 1} / {pages.length}
                </span>
              </div>

              {activePage.kind === 'chapter' &&
                activePage.sectionIndex !== undefined &&
                report.sections[activePage.sectionIndex] &&
                renderSection(report.sections[activePage.sectionIndex])}

              {activePage.kind === 'charts' && activePage.chartChunk && (
                <section className="space-y-5">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-widest text-teal-700 inline-flex items-center gap-1.5">
                      <BarChart3 className="w-3.5 h-3.5" />
                      Atlasi ya Michoro ({activePage.chartStartNumber}–{activePage.chartEndNumber} kati ya{' '}
                      {report.charts.length})
                    </p>
                    <h2 className="text-2xl font-extrabold text-slate-900">
                      Vielelezo vya Uchambuzi wa Data
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 gap-5">
                    {activePage.chartChunk.map((chart) => (
                      <ResearchFigureCard key={chart.id} chart={chart} />
                    ))}
                  </div>
                </section>
              )}

              {activePage.kind === 'references' && renderReferences()}
            </div>
          )}

          {/* Bottom page turner inside card */}
          <div className="border-t border-slate-200 bg-slate-50 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={safePageIdx <= 0}
              onClick={() => goToPage(safePageIdx - 1)}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              Ukurasa Uliotangulia
            </button>

            <select
              aria-label="Chagua ukurasa"
              value={safePageIdx}
              onChange={(e) => goToPage(Number(e.target.value))}
              className="max-w-[230px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
            >
              {pages.map((p, idx) => (
                <option key={p.id} value={idx}>
                  {idx + 1}/{pages.length} — {p.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={safePageIdx >= pages.length - 1}
              onClick={() => goToPage(safePageIdx + 1)}
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              Ukurasa Unaofuata
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </article>
      )}

      {/* CONTINUOUS VIEW & PRINT PDF (always prints ALL pages cleanly!) */}
      <article
        className={`max-w-5xl mx-auto mt-6 print:mt-0 bg-white shadow-xl print:shadow-none rounded-2xl print:rounded-none overflow-hidden border border-slate-200 print:border-0 ${
          readMode === 'paged' ? 'hidden print:block' : 'block'
        }`}
      >
        {renderCoverHeader()}
        <div className="px-6 sm:px-10 py-8 space-y-10">
          {renderAbstractAndToc()}

          <div className="space-y-10">
            {report.sections.map((sec) => renderSection(sec))}
          </div>

          {report.charts.length > 0 && (
            <section
              id="research-figures-atlas"
              className="scroll-mt-20 pt-6 border-t-2 border-teal-800 space-y-5"
            >
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-teal-700 inline-flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5" />
                  Atlasi ya Michoro ya Utafiti
                </p>
                <h2 className="text-2xl font-extrabold text-slate-900">
                  Vielelezo {report.charts.length} vya Uchambuzi wa Data
                </h2>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Kila mchoro unaonyesha lebo ya uaminifu: <strong>Chanzo cha Wavuti</strong>{' '}
                (namba zilizohusishwa na vyanzo vya wavuti) au <strong>Kielelezo cha Dhana</strong>{' '}
                (makadirio ya uchambuzi kwa ulinganisho wa kitaaluma, si takwimu rasmi ya sensa).
              </p>
              <div className="grid grid-cols-1 gap-5">
                {report.charts.map((chart) => (
                  <ResearchFigureCard key={chart.id} chart={chart} />
                ))}
              </div>
            </section>
          )}

          {renderReferences()}

          <footer className="pt-6 border-t border-slate-200 text-center text-[11px] text-slate-400">
            Imetengenezwa na Malosha AI Research Studio • Mifumo Bora Tanzania (MBT) •{' '}
            {formattedDate}
          </footer>
        </div>
      </article>

      {/* Fixed Bottom Navigation Pill for Quick Mobile Page Turning */}
      {readMode === 'paged' && (
        <div className="fixed bottom-3 inset-x-3 z-30 flex justify-center pointer-events-none print:hidden">
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-slate-900/95 text-white px-3 py-2 shadow-2xl border border-white/10">
            <button
              type="button"
              disabled={safePageIdx <= 0}
              onClick={() => goToPage(safePageIdx - 1)}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-35"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Uliopita</span>
            </button>
            <span className="text-xs font-bold px-2 tabular-nums">
              {safePageIdx + 1} / {pages.length}
            </span>
            <button
              type="button"
              disabled={safePageIdx >= pages.length - 1}
              onClick={() => goToPage(safePageIdx + 1)}
              className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-35"
            >
              <span className="hidden sm:inline">Unaofuata</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
