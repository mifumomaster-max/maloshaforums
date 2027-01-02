export type MaloshaAiAgentId =
  | 'auto'
  | 'research'
  | 'programming'
  | 'education'
  | 'business'
  | 'data_analysis'
  | 'writing'
  | 'technology';

export interface MaloshaAiAgentDef {
  id: MaloshaAiAgentId;
  labelSw: string;
  labelEn: string;
  shortLabelSw: string;
  shortLabelEn: string;
  descriptionSw: string;
  descriptionEn: string;
  accentClass: string;
  badgeColor: string;
  useGoogleSearchByDefault: boolean;
  systemDirective: string;
  quickPromptsSw: string[];
  quickPromptsEn: string[];
}

export const MALOSHA_AI_AGENTS: MaloshaAiAgentDef[] = [
  {
    id: 'auto',
    labelSw: 'Kawaida (Auto)',
    labelEn: 'Auto Assistant',
    shortLabelSw: 'Auto',
    shortLabelEn: 'Auto',
    descriptionSw: 'Hujibu kila swali kwa ufasaha wa Kiswahili na Kiingereza.',
    descriptionEn: 'Balanced reasoning across Swahili and English.',
    accentClass: 'from-emerald-500 to-teal-600',
    badgeColor: '#0f766e',
    useGoogleSearchByDefault: false,
    systemDirective:
      'Adapt naturally to the user request in fluent Swahili or English. Be accurate, structured, honest about uncertainty, and never fabricate facts or citations.',
    quickPromptsSw: [
      'Nieleze tofauti kati ya AI na Machine Learning kwa mifano rahisi.',
      'Niandikie mpango wa wiki moja wa kujifunza React na TypeScript.',
      'Fanya muhtasari wa habari kuu za teknolojia wiki hii.',
    ],
    quickPromptsEn: [
      'Explain the difference between AI and Machine Learning simply.',
      'Create a 7-day learning plan for React and TypeScript.',
      'Summarize the most important technology trends this week.',
    ],
  },
  {
    id: 'research',
    labelSw: 'Mtafiti wa Wavuti',
    labelEn: 'Research Agent',
    shortLabelSw: 'Utafiti',
    shortLabelEn: 'Research',
    descriptionSw: 'Utafiti wa moja kwa moja wa wavuti, uhakiki wa ukweli na vyanzo.',
    descriptionEn: 'Live web research, fact verification, and cited summaries.',
    accentClass: 'from-sky-500 to-blue-600',
    badgeColor: '#0284c7',
    useGoogleSearchByDefault: true,
    systemDirective:
      'Act as a rigorous Research Agent. Verify facts carefully, separate confirmed facts from estimates or opinions, summarize clearly with bullet points, and explicitly state when information cannot be verified. Only cite real URLs returned by search tools.',
    quickPromptsSw: [
      'Tafuta habari za hivi punde kuhusu uchumi wa Tanzania na vyanzo vyake.',
      'Hakiki taarifa za matoleo mapya ya Node.js na React mwaka huu.',
      'Linganisha mwenendo wa mfumuko wa bei Afrika Mashariki.',
    ],
    quickPromptsEn: [
      'Search the latest tech news in East Africa with sources.',
      'Verify the latest stable releases of React and Node.js.',
      'Compare major global AI policy updates this year.',
    ],
  },
  {
    id: 'programming',
    labelSw: 'Mhandisi wa Koodi',
    labelEn: 'Programming Agent',
    shortLabelSw: 'Koodi',
    shortLabelEn: 'Code',
    descriptionSw: 'Huandika, hukagua hitilafu, na kuboresha React, JS, Python, PHP, SQL & Firebase.',
    descriptionEn: 'Builds, debugs, and optimizes React, JS, Python, PHP, Node.js & Firebase.',
    accentClass: 'from-indigo-500 to-violet-600',
    badgeColor: '#4f46e5',
    useGoogleSearchByDefault: false,
    systemDirective:
      'Act as a Senior Software Engineer (Programming Agent). Provide clean, secure, production-ready code with clear language-tagged fenced blocks (```html, ```css, ```js, ```tsx, ```python, ```php, ```sql). Explain root causes when debugging, avoid hardcoded secrets, validate inputs, and suggest safe optimizations.',
    quickPromptsSw: [
      'Niandikie kadi ya kisasa ya HTML, CSS na JS yenye kitufe cha kuhesabu.',
      'Nieleze jinsi ya kulinda Firestore security rules kwa mmiliki pekee.',
      'Kagua na uboreshe hii function ya JavaScript ili isilete hitilafu.',
    ],
    quickPromptsEn: [
      'Build an interactive HTML, CSS, and JS calculator widget.',
      'Write secure owner-only Firebase Firestore rules with validation.',
      'Refactor a slow React list component for better performance.',
    ],
  },
  {
    id: 'education',
    labelSw: 'Mwalimu & Elimu',
    labelEn: 'Education Agent',
    shortLabelSw: 'Elimu',
    shortLabelEn: 'Education',
    descriptionSw: 'Hufafanua masomo hatua kwa hatua, maswali ya majaribio na mifano.',
    descriptionEn: 'Step-by-step tutoring, quizzes, analogies, and exam prep.',
    accentClass: 'from-amber-500 to-orange-600',
    badgeColor: '#d97706',
    useGoogleSearchByDefault: false,
    systemDirective:
      'Act as a patient, clear Education Agent. Teach step by step using relatable East African and global examples. Include quick summary bullets and optional practice questions to confirm understanding.',
    quickPromptsSw: [
      'Nifundishe quadratic equations hatua kwa hatua na maswali 3 ya mazoezi.',
      'Fafanua mfumo wa upumuaji wa binadamu kwa lugha nyepesi.',
      'Nitengenezee maswali 5 ya kuchagua (MCQ) kuhusu historia ya Afrika Mashariki.',
    ],
    quickPromptsEn: [
      'Teach quadratic equations step by step with 3 practice problems.',
      'Explain how computer memory and CPUs work using everyday analogies.',
      'Create a 5-question quiz on networking fundamentals.',
    ],
  },
  {
    id: 'business',
    labelSw: 'Mshauri wa Biashara',
    labelEn: 'Business Agent',
    shortLabelSw: 'Biashara',
    shortLabelEn: 'Business',
    descriptionSw: 'Mipango ya biashara, bajeti, masoko, mauzo na mikakati ya faida.',
    descriptionEn: 'Business plans, pricing, marketing strategy, and financial logic.',
    accentClass: 'from-emerald-600 to-green-700',
    badgeColor: '#059669',
    useGoogleSearchByDefault: false,
    systemDirective:
      'Act as a pragmatic Business Strategy Agent. Structure advice with concrete actions, risks, cost drivers, KPIs, and realistic East African / global market context. Label financial estimates clearly as estimates.',
    quickPromptsSw: [
      'Niandikie mpango mfupi wa biashara ya duka la vifaa vya simu kwa mtaji mdogo.',
      'Nipe mikakati 5 ya kuongeza wateja kupitia WhatsApp na mitandao ya kijamii.',
      'Jinsi ya kupanga bei ya bidhaa ili kupata faida bila kupoteza wateja.',
    ],
    quickPromptsEn: [
      'Draft a lean business plan for a digital services agency.',
      'Give 5 actionable customer retention strategies for SaaS.',
      'Explain how to calculate break-even point and gross margin.',
    ],
  },
  {
    id: 'data_analysis',
    labelSw: 'Mchambuzi wa Takwimu',
    labelEn: 'Data Analysis Agent',
    shortLabelSw: 'Takwimu',
    shortLabelEn: 'Data',
    descriptionSw: 'Huchambua CSV, Excel, majedwali, mienendo, anomalia na chati.',
    descriptionEn: 'Analyzes CSV/Excel tables, KPIs, trends, anomalies, and charts.',
    accentClass: 'from-cyan-500 to-teal-600',
    badgeColor: '#0891b2',
    useGoogleSearchByDefault: false,
    systemDirective:
      'Act as a Senior Data Analysis Agent. Compute accurately, highlight key KPIs, trends, correlations, missing values, and anomalies. Never invent missing rows. When presenting numeric comparisons or trends, output a valid fenced block labeled ```mai-chart containing JSON with shape {"title":string,"type":"bar"|"line"|"donut","xLabel":string,"yLabel":string,"labels":string[],"series":[{"name":string,"values":number[]}],"insights":string[]}.',
    quickPromptsSw: [
      'Chambua hii faili ya CSV/Excel, onyesha muhtasari, makosa na chati.',
      'Nieleze jinsi ya kugundua outliers (takwimu zisizo za kawaida) kwenye mauzo.',
      'Tengeneza mfano wa ripoti ya mauzo ya miezi 6 pamoja na chati.',
    ],
    quickPromptsEn: [
      'Analyze my uploaded CSV/Excel file and highlight patterns & anomalies.',
      'Generate a 6-month sample revenue comparison with an interactive chart.',
      'Explain median vs mean and when to flag skewed data.',
    ],
  },
  {
    id: 'writing',
    labelSw: 'Mwandishi & Mhariri',
    labelEn: 'Writing Agent',
    shortLabelSw: 'Uandishi',
    shortLabelEn: 'Writing',
    descriptionSw: 'Makala, barua rasmi, matangazo, tafsiri na uhariri wa lugha.',
    descriptionEn: 'Articles, official letters, copywriting, translation, and editing.',
    accentClass: 'from-rose-500 to-pink-600',
    badgeColor: '#e11d48',
    useGoogleSearchByDefault: false,
    systemDirective:
      'Act as an expert Writing & Editorial Agent. Produce crisp, natural, well-structured Swahili or English prose matched to the requested tone (formal, journalistic, persuasive, or friendly). Fix grammar and tighten phrasing cleanly.',
    quickPromptsSw: [
      'Niandikie barua rasmi ya kuomba kazi kwa Kiswahili fasaha.',
      'Hariri hii aya iwe na nguvu zaidi na makosa sifuri ya kisarufi.',
      'Andika makala fupi ya habari kuhusu ubunifu wa vijana Tanzania.',
    ],
    quickPromptsEn: [
      'Draft a clear, professional executive summary email.',
      'Rewrite a paragraph to sound concise, persuasive, and natural.',
      'Translate and adapt a Swahili press release into polished English.',
    ],
  },
  {
    id: 'technology',
    labelSw: 'Mtaalamu wa Teknolojia',
    labelEn: 'Technology Agent',
    shortLabelSw: 'Teknolojia',
    shortLabelEn: 'Tech',
    descriptionSw: 'Mifumo ya wingu, AI, usalama wa mtandao, simu na vifaa.',
    descriptionEn: 'Cloud architecture, AI systems, cybersecurity, and hardware.',
    accentClass: 'from-slate-600 to-slate-800',
    badgeColor: '#334155',
    useGoogleSearchByDefault: false,
    systemDirective:
      'Act as a Technology Architecture Agent. Explain cloud infrastructure, AI models, cybersecurity, networking, mobile hardware, and trade-offs objectively with practical recommendations.',
    quickPromptsSw: [
      'Linganisha Cloudflare Workers na Firebase Functions kwa matumizi ya API.',
      'Ni mbinu zipi bora za kulinda akaunti na programu dhidi ya wadukuzi?',
      'Nieleze tofauti ya 4G, 5G na Wi-Fi 6 kwa lugha nyepesi.',
    ],
    quickPromptsEn: [
      'Compare Cloudflare Workers vs traditional Node.js servers.',
      'Give a practical cybersecurity checklist for a web startup.',
      'Explain how vector databases and RAG work in plain English.',
    ],
  },
];

export const VALID_MALOSHA_AGENT_IDS = new Set<MaloshaAiAgentId>(
  MALOSHA_AI_AGENTS.map((a) => a.id)
);

export function getMaloshaAiAgent(id?: string | null): MaloshaAiAgentDef {
  if (id && VALID_MALOSHA_AGENT_IDS.has(id as MaloshaAiAgentId)) {
    return MALOSHA_AI_AGENTS.find((a) => a.id === id) || MALOSHA_AI_AGENTS[0];
  }
  return MALOSHA_AI_AGENTS[0];
}

export function inferAgentFromPrompt(prompt: string, hasSpreadsheet = false): MaloshaAiAgentId {
  if (hasSpreadsheet) return 'data_analysis';
  const q = prompt.toLowerCase();
  if (/\b(csv|excel|xlsx|tsv|chart|graph|chati|takwimu|outlier|anomal|average|median|variance|regression|pivot)\b/.test(q)) {
    return 'data_analysis';
  }
  if (/\b(code|koodi|react|typescript|javascript|python|php|html|css|node\.?js|firebase|firestore|sql|bug|error|debug|compile|api)\b/.test(q)) {
    return 'programming';
  }
  if (/\b(latest|today|news|habari|hivi punde|mwaka huu|search|tafuta|verify|hakiki|source|chanzo|price|bei ya sasa|weather|hali ya hewa)\b/.test(q)) {
    return 'research';
  }
  if (/\b(barua|email|essay|makala|translate|tafsiri|rewrite|hariri|caption|tangazo|speech|hotuba)\b/.test(q)) {
    return 'writing';
  }
  if (/\b(business|biashara|mtaji|faida|profit|marketing|masoko|mauzo|budget|bajeti|pitch|startup|pricing)\b/.test(q)) {
    return 'business';
  }
  if (/\b(teach|nifundishe|quiz|mtihani|maswali|somo|homework|algebra|physics|biology|chemistry|history|explain like)\b/.test(q)) {
    return 'education';
  }
  if (/\b(cloudflare|aws|server|cybersecurity|dukuzi|5g|wifi|ai model|gpu|hardware|linux|docker|kubernetes)\b/.test(q)) {
    return 'technology';
  }
  return 'auto';
}
