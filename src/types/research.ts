export type ResearchLanguage = 'sw' | 'en' | 'bilingual';

export type ResearchStatus = 'scheduled' | 'running' | 'completed' | 'stopped' | 'error';

export type ResearchAgentRole =
  | 'literature_review'
  | 'global_news'
  | 'quantitative_data'
  | 'east_africa_context'
  | 'policy_risk'
  | 'synthesis_editor';

export type ResearchChartType =
  | 'bar'
  | 'horizontal_bar'
  | 'grouped_bar'
  | 'stacked_bar'
  | 'line'
  | 'area'
  | 'donut'
  | 'pie'
  | 'radar'
  | 'scatter'
  | 'matrix'
  | 'timeline';

export type ResearchPhaseKey =
  | 'plan_and_gather'
  | 'draft_chapters_a'
  | 'draft_chapters_b'
  | 'synthesize_charts_and_refs';

export interface ResearchAgentDefinition {
  id: ResearchAgentRole;
  labelSw: string;
  labelEn: string;
  descriptionSw: string;
  color: string;
}

export const RESEARCH_AGENTS: ResearchAgentDefinition[] = [
  {
    id: 'literature_review',
    labelSw: 'Wakala wa Mapitio ya Tafiti',
    labelEn: 'Literature Review Agent',
    descriptionSw: 'Huchambua nadharia, machapisho ya kisomi na historia ya mada.',
    color: '#0f766e',
  },
  {
    id: 'global_news',
    labelSw: 'Wakala wa Habari za Dunia',
    labelEn: 'Global News Agent',
    descriptionSw: 'Hukusanya matukio ya hivi karibuni kutoka vyanzo vya kuaminika duniani.',
    color: '#1d4ed8',
  },
  {
    id: 'quantitative_data',
    labelSw: 'Wakala wa Uchambuzi wa Takwimu',
    labelEn: 'Quantitative Data Agent',
    descriptionSw: 'Hutengeneza uchambuzi wa namba, mlinganisho na michoro 12+ ya data.',
    color: '#7c3aed',
  },
  {
    id: 'east_africa_context',
    labelSw: 'Wakala wa Tanzania & Afrika Mashariki',
    labelEn: 'East Africa Context Agent',
    descriptionSw: 'Hulinganisha hali ya Tanzania, Afrika Mashariki, Afrika na dunia.',
    color: '#b45309',
  },
  {
    id: 'policy_risk',
    labelSw: 'Wakala wa Sera & Vihatarishi',
    labelEn: 'Policy & Risk Agent',
    descriptionSw: 'Hupima athari za kisheria, kijamii, kiuchumi, maadili na mipaka.',
    color: '#be123c',
  },
  {
    id: 'synthesis_editor',
    labelSw: 'Mhariri Mkuu wa Kisomi',
    labelEn: 'Synthesis & Editing Agent',
    descriptionSw: 'Huunganisha sura zote kuwa ripoti yenye mpangilio safi tayari kwa PDF.',
    color: '#047857',
  },
];

export interface ResearchKpi {
  label: string;
  value: string;
  note: string;
  trend?: 'up' | 'down' | 'neutral';
}

export interface ResearchSection {
  id: string;
  chapterNumber: string;
  title: string;
  contentMarkdown: string;
  agentUsed: ResearchAgentRole;
  keyTakeaways: string[];
  table?: {
    caption: string;
    headers: string[];
    rows: string[][];
  };
}

export interface ResearchChartPoint {
  label: string;
  value: number;
  value2?: number;
  value3?: number;
  stage?: string;
  note?: string;
  x?: number;
  y?: number;
}

export interface ResearchChartSpec {
  id: string;
  figureNumber: number;
  type: ResearchChartType;
  title: string;
  subtitle: string;
  unit: string;
  xLabel?: string;
  yLabel?: string;
  seriesLabels?: string[];
  colors?: string[];
  dataBasis: 'grounded' | 'illustrative_model';
  dataSourceNote: string;
  chapterId?: string;
  data: ResearchChartPoint[];
  takeaway: string;
}

export interface ResearchSource {
  id: string;
  title: string;
  url: string;
  publisher: string;
  year?: string;
  type: 'news' | 'academic' | 'report' | 'web';
}

export interface ResearchSummaryStats {
  wordCount: number;
  chapterCount: number;
  figureCount: number;
  sourceCount: number;
  durationMinutes: number;
  completedAtIso?: string;
  errorMessage?: string;
  completedPhases?: ResearchPhaseKey[];
  researchBrief?: string;
  manualPause?: boolean;
}

export interface ResearchReportRecord {
  id: string;
  title: string;
  subtitle: string;
  topic: string;
  researchQuestions: string;
  language: ResearchLanguage;
  status: ResearchStatus;
  agents: ResearchAgentRole[];
  startAtIso: string;
  endAtIso: string;
  currentPhase: string;
  progressPercent: number;
  isPublic: boolean;
  abstract: string;
  kpis: ResearchKpi[];
  sections: ResearchSection[];
  charts: ResearchChartSpec[];
  sources: ResearchSource[];
  summaryStats: ResearchSummaryStats;
  authorId: string;
  authorName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CreateResearchInput {
  title: string;
  topic: string;
  researchQuestions: string;
  language: ResearchLanguage;
  agents: ResearchAgentRole[];
  startAtIso: string;
  endAtIso: string;
  isPublic: boolean;
}
