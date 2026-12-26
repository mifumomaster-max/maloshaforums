import {
  HeaderAccentStyle,
  HeaderAnimationEffect,
  HeaderAnimationSpeed,
  HeaderFontStyle,
  HeaderLayoutStyle,
  HeaderLetterDecor,
  HeaderOccasionCategory,
  HeaderPeopleScene,
  HeaderStickerItem,
  HeaderStickerKind,
  HeaderStickerMotion,
  HeaderSurfaceStyle,
  HeaderThemeSettings,
  HeaderWordmarkAnimation,
  HeaderWordmarkDoodleStyle,
} from '../types';

export const DOODLE_LETTER_PALETTES: {
  id: string;
  nameSw: string;
  nameEn: string;
  colors: string[];
}[] = [
  {
    id: 'google_festive',
    nameSw: 'Rangi Za Doodle (Google Style)',
    nameEn: 'Vibrant Doodle Mix',
    colors: ['#60A5FA', '#FB7185', '#FACC15', '#60A5FA', '#34D399', '#FB7185', '#FBBF24'],
  },
  {
    id: 'champagne_gold',
    nameSw: 'Dhahabu & Almasi',
    nameEn: 'Champagne Gold & Pearl',
    colors: ['#FDE68A', '#FBBF24', '#FFFFFF', '#F59E0B', '#FDE68A', '#FFFFFF', '#FBBF24'],
  },
  {
    id: 'christmas_cheer',
    nameSw: 'Krismasi (Nyekundu & Kijani)',
    nameEn: 'Christmas Red & Pine',
    colors: ['#F87171', '#FFFFFF', '#4ADE80', '#FACC15', '#F87171', '#FFFFFF', '#4ADE80'],
  },
  {
    id: 'tanzania_pride',
    nameSw: 'Taifa (Kijani, Dhahabu, Bluu)',
    nameEn: 'National Pride Colors',
    colors: ['#22C55E', '#FACC15', '#38BDF8', '#FFFFFF', '#22C55E', '#FACC15', '#38BDF8'],
  },
  {
    id: 'eid_emerald',
    nameSw: 'Zumaridi & Nuru ya Eid',
    nameEn: 'Emerald & Crescent Gold',
    colors: ['#34D399', '#FDE047', '#FFFFFF', '#6EE7B7', '#FBBF24', '#FFFFFF', '#34D399'],
  },
  {
    id: 'royal_easter',
    nameSw: 'Zambarau & Shukrani',
    nameEn: 'Regal Violet & Gold',
    colors: ['#DDD6FE', '#FDE68A', '#FFFFFF', '#C4B5FD', '#FBBF24', '#FFFFFF', '#DDD6FE'],
  },
];

export const DEFAULT_HEADER_THEME_SETTINGS: HeaderThemeSettings = {
  enabled: false,
  presetId: 'default',
  occasion: 'default',
  occasionBadgeText: '',
  topKickerText: 'Welcome to Malosha Forums',
  welcomePrefixSw: 'Karibu,',
  welcomePrefixEn: 'Welcome,',
  taglineText: '',
  layoutStyle: 'classic',
  surfaceStyle: 'gradient',
  fontStyle: 'sans',
  accentStyle: 'default',
  topStripBgFrom: '#061322',
  topStripBgVia: '#0B2239',
  topStripBgTo: '#061322',
  mainBgFrom: '#0A1E33',
  mainBgVia: '#0E2640',
  mainBgTo: '#123050',
  bottomStripBg: '#081A2E',
  kickerColor: '#FCD34D',
  textColor: '#FFFFFF',
  accentColor: '#F59E0B',
  borderColor: '#FFFFFF',
  backgroundImageUrl: '',
  backgroundImageOpacity: 45,
  backgroundScrimOpacity: 55,
  backgroundImageBlur: 0,
  backgroundImagePosition: 'center',
  animationEffect: 'none',
  animationSpeed: 'normal',
  animationIntensity: 2,
  peopleScene: 'handshake',
  showDateStrip: true,
  brandMarkGlow: false,
  wordmarkDoodleStyle: 'classic',
  wordmarkCustomText: 'Malosha Forums',
  wordmarkAnimation: 'none',
  letterColors: ['#60A5FA', '#FB7185', '#FACC15', '#60A5FA', '#34D399', '#FB7185', '#FBBF24'],
  letterDecor: 'none',
  customDoodleLogoUrl: '',
  doodleStoryTitle: '',
  doodleStoryBody: '',
  marqueeEnabled: false,
  marqueeText: '',
  stickers: [],
  updatedBy: '',
  updatedAt: null,
};

export interface HeaderPresetItem {
  id: string;
  category: HeaderOccasionCategory;
  nameSw: string;
  nameEn: string;
  descSw: string;
  descEn: string;
  theme: Omit<HeaderThemeSettings, 'updatedBy' | 'updatedAt'>;
}

export const HEADER_OCCASION_PRESETS: HeaderPresetItem[] = [
  {
    id: 'default',
    category: 'default',
    nameSw: 'Malosha Kawaida',
    nameEn: 'Malosha Classic',
    descSw: 'Muonekano halisi wa buluu ya kina ya Malosha na vijana wakishikana mikono.',
    descEn: 'Signature deep-navy Malosha look with youth handshake animation.',
    theme: { ...DEFAULT_HEADER_THEME_SETTINGS },
  },
  {
    id: 'new_year_gala',
    category: 'new_year',
    nameSw: 'Mwaka Mpya Doodle Gala',
    nameEn: 'New Year Gold Doodle',
    descSw: 'Herufi za Malosha zilizopambwa kama Google Doodle kwa kofia za sherehe, fashifashi, na puto.',
    descEn: 'Illustrated Malosha wordmark with party hats, fireworks, and celebration stickers.',
    theme: {
      ...DEFAULT_HEADER_THEME_SETTINGS,
      enabled: true,
      presetId: 'new_year_gala',
      occasion: 'new_year',
      occasionBadgeText: 'HERI YA MWAKA MPYA',
      topKickerText: 'Heri ya Mwaka Mpya · Malosha Forums',
      welcomePrefixSw: 'Heri ya Mwaka Mpya,',
      welcomePrefixEn: 'Happy New Year,',
      taglineText: 'Mwaka wa Maono Mapya, Umoja na Mafanikio Pamoja!',
      layoutStyle: 'festive_ribbon',
      surfaceStyle: 'gradient',
      fontStyle: 'display',
      accentStyle: 'gold',
      topStripBgFrom: '#0B0F29',
      topStripBgVia: '#1B1F4B',
      topStripBgTo: '#0B0F29',
      mainBgFrom: '#101538',
      mainBgVia: '#1B2152',
      mainBgTo: '#2A1D4A',
      bottomStripBg: '#090D24',
      kickerColor: '#FDE68A',
      textColor: '#FFFFFF',
      accentColor: '#FBBF24',
      borderColor: '#FDE68A',
      animationEffect: 'fireworks',
      animationSpeed: 'normal',
      animationIntensity: 3,
      peopleScene: 'celebrating',
      showDateStrip: true,
      brandMarkGlow: true,
      wordmarkDoodleStyle: 'festive_hats',
      wordmarkCustomText: 'Malosha 2027',
      wordmarkAnimation: 'bounce',
      letterColors: DOODLE_LETTER_PALETTES[1].colors,
      letterDecor: 'party_hat',
      doodleStoryTitle: 'Heri ya Mwaka Mpya 2027!',
      doodleStoryBody:
        'Asante kwa kuwa sehemu ya familia ya Malosha Forums. Tunakutakia mwaka wenye afya, mafanikio, na amani tele!',
      marqueeEnabled: true,
      marqueeText:
        'Heri ya Mwaka Mpya 2027 kwa wanachama wote wa Malosha Forums · Tuendelee kushirikiana kwa upendo na maendeleo!',
      stickers: [
        { id: 'ny-fw1', kind: 'firework', xPct: 7, yPct: 30, scalePct: 105, rotationDeg: -8, motion: 'pulse' },
        { id: 'ny-bl1', kind: 'balloon_cluster', xPct: 92, yPct: 42, scalePct: 100, rotationDeg: 8, motion: 'float' },
      ],
    },
  },
  {
    id: 'christmas_warmth',
    category: 'christmas',
    nameSw: 'Krismasi Doodle (Theluji & Mti)',
    nameEn: 'Christmas Pine & Santa Doodle',
    descSw: 'Kofia ya Krismasi juu ya herufi za Malosha, theluji inayoanguka, mti wa Krismasi na zawadi.',
    descEn: 'Santa cap perched on the wordmark, falling snow, pine tree & holiday gift stickers.',
    theme: {
      ...DEFAULT_HEADER_THEME_SETTINGS,
      enabled: true,
      presetId: 'christmas_warmth',
      occasion: 'christmas',
      occasionBadgeText: 'KRISMASI NJEMA',
      topKickerText: 'Krismasi Njema & Amani · Malosha Forums',
      welcomePrefixSw: 'Krismasi Njema,',
      welcomePrefixEn: 'Merry Christmas,',
      taglineText: 'Furaha, Upendo na Baraka za Msimu huu ziwe nawe!',
      layoutStyle: 'festive_ribbon',
      surfaceStyle: 'gradient',
      fontStyle: 'serif',
      accentStyle: 'holiday',
      topStripBgFrom: '#072219',
      topStripBgVia: '#144432',
      topStripBgTo: '#4B1217',
      mainBgFrom: '#0A2E22',
      mainBgVia: '#124030',
      mainBgTo: '#5E161C',
      bottomStripBg: '#061D15',
      kickerColor: '#FDE68A',
      textColor: '#FFFFFF',
      accentColor: '#F59E0B',
      borderColor: '#FCA5A5',
      animationEffect: 'snow',
      animationSpeed: 'calm',
      animationIntensity: 3,
      peopleScene: 'greeting_pair',
      showDateStrip: true,
      brandMarkGlow: true,
      wordmarkDoodleStyle: 'festive_hats',
      wordmarkCustomText: 'Malosha Forums',
      wordmarkAnimation: 'wave',
      letterColors: DOODLE_LETTER_PALETTES[2].colors,
      letterDecor: 'santa_hat',
      doodleStoryTitle: 'Krismasi Njema Kutoka Malosha!',
      doodleStoryBody:
        'Msimu wa upendo, furaha na kushirikiana na familia na marafiki. Furahia mijadala bora ya sikukuu!',
      marqueeEnabled: false,
      marqueeText: '',
      stickers: [
        { id: 'xm-tr1', kind: 'christmas_tree', xPct: 6, yPct: 58, scalePct: 110, rotationDeg: 0, motion: 'sway' },
        { id: 'xm-gf1', kind: 'santa_gift', xPct: 92, yPct: 64, scalePct: 95, rotationDeg: -6, motion: 'float' },
      ],
    },
  },
  {
    id: 'religious_eid',
    category: 'religious',
    nameSw: 'Eid Mubarak Doodle (Taa & Mwezi)',
    nameEn: 'Eid Mubarak Crescent Doodle',
    descSw: 'Taa za dhahabu zinazoning’inia kwenye herufi za Malosha, mwezi mwandamo na nyota.',
    descEn: 'Hanging golden lanterns on Malosha letters, crescent moon sticker, and emerald glow.',
    theme: {
      ...DEFAULT_HEADER_THEME_SETTINGS,
      enabled: true,
      presetId: 'religious_eid',
      occasion: 'religious',
      occasionBadgeText: 'EID MUBARAK',
      topKickerText: 'Eid Mubarak · Familia ya Malosha Forums',
      welcomePrefixSw: 'Eid Mubarak,',
      welcomePrefixEn: 'Eid Mubarak,',
      taglineText: 'Amani, Rehema na Furaha Tele Katika Siku Hii Tukufu!',
      layoutStyle: 'editorial_luxe',
      surfaceStyle: 'gradient',
      fontStyle: 'display',
      accentStyle: 'emerald',
      topStripBgFrom: '#04231C',
      topStripBgVia: '#094336',
      topStripBgTo: '#04231C',
      mainBgFrom: '#062C23',
      mainBgVia: '#0B4739',
      mainBgTo: '#115E4B',
      bottomStripBg: '#041C16',
      kickerColor: '#FDE047',
      textColor: '#FFFFFF',
      accentColor: '#FBBF24',
      borderColor: '#6EE7B7',
      animationEffect: 'stars',
      animationSpeed: 'calm',
      animationIntensity: 2,
      peopleScene: 'lanterns_people',
      showDateStrip: true,
      brandMarkGlow: true,
      wordmarkDoodleStyle: 'lantern_lit',
      wordmarkCustomText: 'Malosha Eid',
      wordmarkAnimation: 'shimmer',
      letterColors: DOODLE_LETTER_PALETTES[4].colors,
      letterDecor: 'lantern_hang',
      doodleStoryTitle: 'Eid Mubarak Kutoka Malosha Forums',
      doodleStoryBody:
        'Tunawatakia sikukuu njema ya Eid yenye amani, baraka, furaha na umoja katika familia zenu.',
      marqueeEnabled: false,
      marqueeText: '',
      stickers: [
        { id: 'eid-ln1', kind: 'crescent_lantern', xPct: 8, yPct: 36, scalePct: 105, rotationDeg: 0, motion: 'sway' },
        { id: 'eid-st1', kind: 'star_burst', xPct: 91, yPct: 32, scalePct: 95, rotationDeg: 0, motion: 'pulse' },
      ],
    },
  },
  {
    id: 'religious_easter',
    category: 'religious',
    nameSw: 'Pasaka & Shukrani Doodle',
    nameEn: 'Easter & Peace Doodle',
    descSw: 'Zambarau ya heshima, herufi za dhahabu zenye mng’ao, njiwa wa amani na cheche za nuru.',
    descEn: 'Regal violet dusk, luminous gold letters, peace dove sticker, and gentle sparkles.',
    theme: {
      ...DEFAULT_HEADER_THEME_SETTINGS,
      enabled: true,
      presetId: 'religious_easter',
      occasion: 'religious',
      occasionBadgeText: 'PASAKA NJEMA',
      topKickerText: 'Heri ya Pasaka · Amani na Matumaini',
      welcomePrefixSw: 'Pasaka Njema,',
      welcomePrefixEn: 'Happy Easter,',
      taglineText: 'Nuru, Upendo na Upole Visimame Daima Ndani Yetu!',
      layoutStyle: 'festive_ribbon',
      surfaceStyle: 'gradient',
      fontStyle: 'serif',
      accentStyle: 'gold',
      topStripBgFrom: '#1E1038',
      topStripBgVia: '#381E66',
      topStripBgTo: '#1E1038',
      mainBgFrom: '#241442',
      mainBgVia: '#3A1F69',
      mainBgTo: '#4A287A',
      bottomStripBg: '#170B2D',
      kickerColor: '#FDE68A',
      textColor: '#FFFFFF',
      accentColor: '#F59E0B',
      borderColor: '#DDD6FE',
      animationEffect: 'sparkles',
      animationSpeed: 'calm',
      animationIntensity: 2,
      peopleScene: 'greeting_pair',
      showDateStrip: true,
      brandMarkGlow: true,
      wordmarkDoodleStyle: 'neon_gold',
      wordmarkCustomText: 'Malosha Forums',
      wordmarkAnimation: 'shimmer',
      letterColors: DOODLE_LETTER_PALETTES[5].colors,
      letterDecor: 'spark_halo',
      doodleStoryTitle: 'Heri ya Sikukuu ya Pasaka!',
      doodleStoryBody:
        'Amani, upendo, matumaini mapya na baraka kwa wanajumuiya wote wa Malosha Forums.',
      marqueeEnabled: false,
      marqueeText: '',
      stickers: [
        { id: 'eas-dv1', kind: 'dove_peace', xPct: 8, yPct: 38, scalePct: 105, rotationDeg: -6, motion: 'float' },
        { id: 'eas-hr1', kind: 'heart_spark', xPct: 91, yPct: 40, scalePct: 95, rotationDeg: 6, motion: 'pulse' },
      ],
    },
  },
  {
    id: 'gov_uhuru',
    category: 'government',
    nameSw: 'Siku ya Taifa Doodle (Bendera)',
    nameEn: 'National Day Flag Doodle',
    descSw: 'Herufi za Malosha katika rangi za taifa, bendera ndogo juu ya herufi, na gwaride la umoja.',
    descEn: 'National flag letter colors, mini waving flag topper, flag shimmer & unity parade.',
    theme: {
      ...DEFAULT_HEADER_THEME_SETTINGS,
      enabled: true,
      presetId: 'gov_uhuru',
      occasion: 'government',
      occasionBadgeText: 'SIKU YA TAIFA',
      topKickerText: 'Tunasherehekea Umoja & Amani ya Taifa Letu',
      welcomePrefixSw: 'Heri ya Siku ya Taifa,',
      welcomePrefixEn: 'Happy National Day,',
      taglineText: 'Uhuru, Amani, Mshikamano na Maendeleo ya Jamii Yetu!',
      layoutStyle: 'editorial_luxe',
      surfaceStyle: 'gradient',
      fontStyle: 'sans',
      accentStyle: 'tz_flag',
      topStripBgFrom: '#04271B',
      topStripBgVia: '#09344E',
      topStripBgTo: '#0A192F',
      mainBgFrom: '#052E20',
      mainBgVia: '#0A3C5C',
      mainBgTo: '#0E243C',
      bottomStripBg: '#041B29',
      kickerColor: '#FACC15',
      textColor: '#FFFFFF',
      accentColor: '#FACC15',
      borderColor: '#38BDF8',
      animationEffect: 'flag_wave',
      animationSpeed: 'normal',
      animationIntensity: 2,
      peopleScene: 'national_parade',
      showDateStrip: true,
      brandMarkGlow: true,
      wordmarkDoodleStyle: 'national_colors',
      wordmarkCustomText: 'Malosha Taifa',
      wordmarkAnimation: 'wave',
      letterColors: DOODLE_LETTER_PALETTES[3].colors,
      letterDecor: 'mini_flag',
      doodleStoryTitle: 'Maadhimisho ya Siku ya Taifa',
      doodleStoryBody:
        'Tunajivunia amani, umoja na mshikamano wa jamii yetu. Heri ya maadhimisho kwa wote!',
      marqueeEnabled: true,
      marqueeText:
        'Heri ya Siku ya Taifa! Amani, Umoja na Maendeleo kwa Watanzania na Wanajumuiya Wote wa Malosha Forums.',
      stickers: [
        { id: 'tz-fl1', kind: 'tz_flag', xPct: 7, yPct: 36, scalePct: 105, rotationDeg: -4, motion: 'sway' },
        { id: 'tz-tr1', kind: 'trophy', xPct: 92, yPct: 50, scalePct: 90, rotationDeg: 0, motion: 'pulse' },
      ],
    },
  },
  {
    id: 'gov_workers',
    category: 'government',
    nameSw: 'Mei Mosi Doodle (Wafanyakazi)',
    nameEn: 'Workers Day Celebration Doodle',
    descSw: 'Herufi za rangi mchanganyiko zenye taji, karatasi za sherehe na pongezi za kazi.',
    descEn: 'Multicolor Google-style wordmark with star crown, confetti, and achievement trophy.',
    theme: {
      ...DEFAULT_HEADER_THEME_SETTINGS,
      enabled: true,
      presetId: 'gov_workers',
      occasion: 'government',
      occasionBadgeText: 'MEI MOSI NJEMA',
      topKickerText: 'Hongera Wafanyakazi & Wajasiriamali Wote!',
      welcomePrefixSw: 'Hongera kwa Juhudi,',
      welcomePrefixEn: 'Happy Workers Day,',
      taglineText: 'Kazi Yetu ndiyo Nguzo ya Maendeleo Yetu!',
      layoutStyle: 'festive_ribbon',
      surfaceStyle: 'gradient',
      fontStyle: 'sans',
      accentStyle: 'gold',
      topStripBgFrom: '#0E2439',
      topStripBgVia: '#1A3F63',
      topStripBgTo: '#0E2439',
      mainBgFrom: '#122E4A',
      mainBgVia: '#1C446B',
      mainBgTo: '#163657',
      bottomStripBg: '#0B1D30',
      kickerColor: '#FDE047',
      textColor: '#FFFFFF',
      accentColor: '#F59E0B',
      borderColor: '#93C5FD',
      animationEffect: 'confetti',
      animationSpeed: 'normal',
      animationIntensity: 2,
      peopleScene: 'celebrating',
      showDateStrip: true,
      brandMarkGlow: false,
      wordmarkDoodleStyle: 'multicolor',
      wordmarkCustomText: 'Malosha Forums',
      wordmarkAnimation: 'bounce',
      letterColors: DOODLE_LETTER_PALETTES[0].colors,
      letterDecor: 'star_crown',
      doodleStoryTitle: 'Hongera Wafanyakazi Wote!',
      doodleStoryBody:
        'Tunathamini bidii, ubunifu na mchango wako katika kujenga jamii bora kupitia kazi.',
      marqueeEnabled: false,
      marqueeText: '',
      stickers: [
        { id: 'wk-cp1', kind: 'confetti_popper', xPct: 8, yPct: 50, scalePct: 95, rotationDeg: 10, motion: 'pulse' },
        { id: 'wk-cr1', kind: 'crown', xPct: 92, yPct: 36, scalePct: 90, rotationDeg: 8, motion: 'float' },
      ],
    },
  },
  {
    id: 'gov_teachers',
    category: 'government',
    nameSw: 'Siku ya Walimu & Elimu Doodle',
    nameEn: 'Teachers Day & Education Doodle',
    descSw: 'Kofia ya kuhitimu, nyota za pongezi na heshima kwa walimu na wadau wa elimu.',
    descEn: 'Graduation cap & star tribute celebrating teachers and educators.',
    theme: {
      ...DEFAULT_HEADER_THEME_SETTINGS,
      enabled: true,
      presetId: 'gov_teachers',
      occasion: 'government',
      occasionBadgeText: 'SIKU YA WALIMU',
      topKickerText: 'Asante Walimu Wetu · Nguzo ya Elimu & Maendeleo',
      welcomePrefixSw: 'Hongera Mwalimu,',
      welcomePrefixEn: 'Happy Teachers Day,',
      taglineText: 'Elimu Bora Hujengwa na Walimu Wenye Wito, Maarifa na Upendo!',
      layoutStyle: 'editorial_luxe',
      surfaceStyle: 'gradient',
      fontStyle: 'serif',
      accentStyle: 'tz_flag',
      topStripBgFrom: '#072433',
      topStripBgVia: '#0E3F52',
      topStripBgTo: '#072433',
      mainBgFrom: '#0A2E3F',
      mainBgVia: '#114B5F',
      mainBgTo: '#0D3B4D',
      bottomStripBg: '#061D29',
      kickerColor: '#FDE047',
      textColor: '#FFFFFF',
      accentColor: '#FBBF24',
      borderColor: '#5EEAD4',
      animationEffect: 'sparkles',
      animationSpeed: 'calm',
      animationIntensity: 2,
      peopleScene: 'celebrating',
      showDateStrip: true,
      brandMarkGlow: true,
      wordmarkDoodleStyle: 'multicolor',
      wordmarkCustomText: 'Malosha Elimu',
      wordmarkAnimation: 'wave',
      letterColors: DOODLE_LETTER_PALETTES[3].colors,
      letterDecor: 'star_crown',
      doodleStoryTitle: 'Heri ya Siku ya Walimu!',
      doodleStoryBody:
        'Tunawatambua na kuwashukuru walimu wote kwa mchango wao mkubwa katika kulea vipaji na kujenga taifa lenye maarifa.',
      marqueeEnabled: false,
      marqueeText: '',
      stickers: [
        { id: 'tch-gr1', kind: 'graduation', xPct: 7, yPct: 38, scalePct: 108, rotationDeg: -6, motion: 'float' },
        { id: 'tch-tr1', kind: 'trophy', xPct: 92, yPct: 48, scalePct: 92, rotationDeg: 6, motion: 'pulse' },
      ],
    },
  },
  {
    id: 'system_special',
    category: 'system',
    nameSw: 'Google-Style Malosha Doodle Gala',
    nameEn: 'Malosha System Doodle Gala',
    descSw: 'Herufi za Malosha zilizopakwa rangi za kipekee zinazodunda kama Google Doodle, aurora & taji.',
    descEn: 'Signature Google-Doodle multicolor animated wordmark, aurora glow & celebratory props.',
    theme: {
      ...DEFAULT_HEADER_THEME_SETTINGS,
      enabled: true,
      presetId: 'system_special',
      occasion: 'system',
      occasionBadgeText: 'MALOSHA DOODLE',
      topKickerText: 'Malosha Forums · Jukwaa la Kisasa la Jamii',
      welcomePrefixSw: 'Karibu Kwenye Tukio,',
      welcomePrefixEn: 'Welcome to Special Event,',
      taglineText: 'Tunajenga Jumuiya Imara, Salama na Yenye Ubora Zaidi!',
      layoutStyle: 'editorial_luxe',
      surfaceStyle: 'glass',
      fontStyle: 'display',
      accentStyle: 'default',
      topStripBgFrom: '#061529',
      topStripBgVia: '#0C3559',
      topStripBgTo: '#1B1A4A',
      mainBgFrom: '#091E36',
      mainBgVia: '#0F3B63',
      mainBgTo: '#25215C',
      bottomStripBg: '#051120',
      kickerColor: '#7DD3FC',
      textColor: '#FFFFFF',
      accentColor: '#38BDF8',
      borderColor: '#38BDF8',
      animationEffect: 'aurora',
      animationSpeed: 'normal',
      animationIntensity: 3,
      peopleScene: 'handshake',
      showDateStrip: true,
      brandMarkGlow: true,
      wordmarkDoodleStyle: 'multicolor',
      wordmarkCustomText: 'Malosha Forums',
      wordmarkAnimation: 'wave',
      letterColors: DOODLE_LETTER_PALETTES[0].colors,
      letterDecor: 'star_crown',
      doodleStoryTitle: 'Sherehe ya Malosha Doodle!',
      doodleStoryBody:
        'Asante kwa kutembelea Malosha Forums leo! Furahia habari, mijadala ya Kijiweni, Mchat na kura za Mpoll.',
      marqueeEnabled: false,
      marqueeText: '',
      stickers: [
        { id: 'sys-st1', kind: 'star_burst', xPct: 7, yPct: 35, scalePct: 95, rotationDeg: 0, motion: 'pulse' },
        { id: 'sys-pp1', kind: 'people_cheer', xPct: 91, yPct: 58, scalePct: 100, rotationDeg: 0, motion: 'float' },
      ],
    },
  },
];

export const HEADER_COPY_INSPIRATIONS: {
  occasion: HeaderOccasionCategory;
  badgeSw: string;
  kickerSw: string;
  taglineSw: string;
}[] = [
  {
    occasion: 'new_year',
    badgeSw: 'MWAKA MPYA 2027',
    kickerSw: 'Heri ya Mwaka Mpya · Malosha Forums',
    taglineSw: 'Mwaka Mpya, Nguvu Mpya, Mafanikio Mapya kwa Kila Mwanachama!',
  },
  {
    occasion: 'christmas',
    badgeSw: 'KRISMASI NJEMA',
    kickerSw: 'Malosha Inakutakia Krismasi Njema',
    taglineSw: 'Amani, Upendo na Furaha Ya Kweli Vitawale Nyumbani Kwako!',
  },
  {
    occasion: 'religious',
    badgeSw: 'SIKUKUU NJEMA',
    kickerSw: 'Tunawatakia Sikukuu Njema Yenye Baraka',
    taglineSw: 'Umoja, Rehema, Msamaha na Heri Tele kwa Jamii Yote!',
  },
  {
    occasion: 'government',
    badgeSw: 'SIKU YA TAIFA',
    kickerSw: 'Tunajivunia Amani na Umoja wa Taifa Letu',
    taglineSw: 'Mshikamano, Uadilifu na Kazi Kwa Ajili ya Kizazi Kijacho!',
  },
  {
    occasion: 'system',
    badgeSw: 'MALOSHA DAY',
    kickerSw: 'Tunaadhimisha Ukuaji wa Malosha Forums',
    taglineSw: 'Asante Kwa Kuwa Sehemu ya Familia Yetu Kila Siku!',
  },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function cleanHex(value: unknown, fallback: string): string {
  if (typeof value === 'string' && HEX_COLOR_RE.test(value.trim())) {
    return value.trim().toUpperCase();
  }
  return fallback;
}

function cleanStr(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

const VALID_OCCASIONS = new Set<HeaderOccasionCategory>([
  'default',
  'new_year',
  'christmas',
  'religious',
  'government',
  'system',
  'custom',
]);
const VALID_LAYOUTS = new Set<HeaderLayoutStyle>([
  'classic',
  'festive_ribbon',
  'editorial_luxe',
  'compact',
]);
const VALID_SURFACES = new Set<HeaderSurfaceStyle>(['gradient', 'glass', 'solid', 'image_scrim']);
const VALID_EFFECTS = new Set<HeaderAnimationEffect>([
  'none',
  'snow',
  'fireworks',
  'confetti',
  'sparkles',
  'stars',
  'flag_wave',
  'aurora',
]);
const VALID_SPEEDS = new Set<HeaderAnimationSpeed>(['calm', 'normal', 'lively']);
const VALID_PEOPLE = new Set<HeaderPeopleScene>([
  'handshake',
  'celebrating',
  'greeting_pair',
  'national_parade',
  'lanterns_people',
  'none',
]);
const VALID_FONTS = new Set<HeaderFontStyle>(['sans', 'display', 'serif', 'mono']);
const VALID_ACCENTS = new Set<HeaderAccentStyle>([
  'default',
  'gold',
  'holiday',
  'tz_flag',
  'emerald',
  'crimson',
  'none',
]);
const VALID_WORDMARK_STYLES = new Set<HeaderWordmarkDoodleStyle>([
  'classic',
  'multicolor',
  'festive_hats',
  'neon_gold',
  'national_colors',
  'lantern_lit',
  'custom_image',
]);
const VALID_WORDMARK_ANIMS = new Set<HeaderWordmarkAnimation>([
  'none',
  'wave',
  'bounce',
  'shimmer',
  'swing',
]);
const VALID_LETTER_DECORS = new Set<HeaderLetterDecor>([
  'none',
  'santa_hat',
  'party_hat',
  'star_crown',
  'lantern_hang',
  'mini_flag',
  'spark_halo',
]);
const VALID_STICKER_KINDS = new Set<HeaderStickerKind>([
  'firework',
  'christmas_tree',
  'santa_gift',
  'crescent_lantern',
  'tz_flag',
  'balloon_cluster',
  'confetti_popper',
  'crown',
  'dove_peace',
  'star_burst',
  'trophy',
  'heart_spark',
  'people_cheer',
  'graduation',
]);
const VALID_STICKER_MOTIONS = new Set<HeaderStickerMotion>(['static', 'float', 'sway', 'pulse']);

function sanitizeLetterColors(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [...DEFAULT_HEADER_THEME_SETTINGS.letterColors];
  }
  const out: string[] = [];
  for (let i = 0; i < Math.min(16, raw.length); i++) {
    out.push(cleanHex(raw[i], DEFAULT_HEADER_THEME_SETTINGS.letterColors[i % 7]));
  }
  return out;
}

function sanitizeStickers(raw: unknown): HeaderStickerItem[] {
  if (!Array.isArray(raw)) return [];
  const out: HeaderStickerItem[] = [];
  for (let i = 0; i < Math.min(8, raw.length); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const kind = VALID_STICKER_KINDS.has(s.kind as HeaderStickerKind)
      ? (s.kind as HeaderStickerKind)
      : 'star_burst';
    const motion = VALID_STICKER_MOTIONS.has(s.motion as HeaderStickerMotion)
      ? (s.motion as HeaderStickerMotion)
      : 'float';
    out.push({
      id: cleanStr(s.id, `stk-${i}`, 40) || `stk-${i}`,
      kind,
      xPct: clampNum(s.xPct, 2, 98, 50),
      yPct: clampNum(s.yPct, 8, 92, 50),
      scalePct: clampNum(s.scalePct, 50, 180, 100),
      rotationDeg: clampNum(s.rotationDeg, -45, 45, 0),
      motion,
    });
  }
  return out;
}

export function sanitizeHeaderThemeSettings(raw: unknown): HeaderThemeSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_HEADER_THEME_SETTINGS };
  }
  const r = raw as Record<string, unknown>;
  const rawImg = typeof r.backgroundImageUrl === 'string' ? r.backgroundImageUrl.trim() : '';
  const validImg = rawImg.startsWith('https://') ? rawImg.slice(0, 600) : '';
  const rawDoodleImg = typeof r.customDoodleLogoUrl === 'string' ? r.customDoodleLogoUrl.trim() : '';
  const validDoodleImg = rawDoodleImg.startsWith('https://') ? rawDoodleImg.slice(0, 600) : '';
  const pos = r.backgroundImagePosition;

  return {
    enabled: Boolean(r.enabled),
    presetId: cleanStr(r.presetId, DEFAULT_HEADER_THEME_SETTINGS.presetId, 60) || 'default',
    occasion: VALID_OCCASIONS.has(r.occasion as HeaderOccasionCategory)
      ? (r.occasion as HeaderOccasionCategory)
      : 'default',
    occasionBadgeText: cleanStr(r.occasionBadgeText, '', 48),
    topKickerText:
      cleanStr(r.topKickerText, DEFAULT_HEADER_THEME_SETTINGS.topKickerText, 100) ||
      DEFAULT_HEADER_THEME_SETTINGS.topKickerText,
    welcomePrefixSw:
      cleanStr(r.welcomePrefixSw, DEFAULT_HEADER_THEME_SETTINGS.welcomePrefixSw, 48) ||
      DEFAULT_HEADER_THEME_SETTINGS.welcomePrefixSw,
    welcomePrefixEn:
      cleanStr(r.welcomePrefixEn, DEFAULT_HEADER_THEME_SETTINGS.welcomePrefixEn, 48) ||
      DEFAULT_HEADER_THEME_SETTINGS.welcomePrefixEn,
    taglineText: cleanStr(r.taglineText, '', 140),
    layoutStyle: VALID_LAYOUTS.has(r.layoutStyle as HeaderLayoutStyle)
      ? (r.layoutStyle as HeaderLayoutStyle)
      : 'classic',
    surfaceStyle: VALID_SURFACES.has(r.surfaceStyle as HeaderSurfaceStyle)
      ? (r.surfaceStyle as HeaderSurfaceStyle)
      : 'gradient',
    fontStyle: VALID_FONTS.has(r.fontStyle as HeaderFontStyle)
      ? (r.fontStyle as HeaderFontStyle)
      : 'sans',
    accentStyle: VALID_ACCENTS.has(r.accentStyle as HeaderAccentStyle)
      ? (r.accentStyle as HeaderAccentStyle)
      : 'default',
    topStripBgFrom: cleanHex(r.topStripBgFrom, DEFAULT_HEADER_THEME_SETTINGS.topStripBgFrom),
    topStripBgVia: cleanHex(r.topStripBgVia, DEFAULT_HEADER_THEME_SETTINGS.topStripBgVia),
    topStripBgTo: cleanHex(r.topStripBgTo, DEFAULT_HEADER_THEME_SETTINGS.topStripBgTo),
    mainBgFrom: cleanHex(r.mainBgFrom, DEFAULT_HEADER_THEME_SETTINGS.mainBgFrom),
    mainBgVia: cleanHex(r.mainBgVia, DEFAULT_HEADER_THEME_SETTINGS.mainBgVia),
    mainBgTo: cleanHex(r.mainBgTo, DEFAULT_HEADER_THEME_SETTINGS.mainBgTo),
    bottomStripBg: cleanHex(r.bottomStripBg, DEFAULT_HEADER_THEME_SETTINGS.bottomStripBg),
    kickerColor: cleanHex(r.kickerColor, DEFAULT_HEADER_THEME_SETTINGS.kickerColor),
    textColor: cleanHex(r.textColor, DEFAULT_HEADER_THEME_SETTINGS.textColor),
    accentColor: cleanHex(r.accentColor, DEFAULT_HEADER_THEME_SETTINGS.accentColor),
    borderColor: cleanHex(r.borderColor, DEFAULT_HEADER_THEME_SETTINGS.borderColor),
    backgroundImageUrl: validImg,
    backgroundImageOpacity: clampNum(r.backgroundImageOpacity, 10, 100, 45),
    backgroundScrimOpacity: clampNum(r.backgroundScrimOpacity, 0, 90, 55),
    backgroundImageBlur: clampNum(r.backgroundImageBlur, 0, 12, 0),
    backgroundImagePosition: pos === 'top' || pos === 'bottom' ? pos : 'center',
    animationEffect: VALID_EFFECTS.has(r.animationEffect as HeaderAnimationEffect)
      ? (r.animationEffect as HeaderAnimationEffect)
      : 'none',
    animationSpeed: VALID_SPEEDS.has(r.animationSpeed as HeaderAnimationSpeed)
      ? (r.animationSpeed as HeaderAnimationSpeed)
      : 'normal',
    animationIntensity: clampNum(r.animationIntensity, 1, 3, 2),
    peopleScene: VALID_PEOPLE.has(r.peopleScene as HeaderPeopleScene)
      ? (r.peopleScene as HeaderPeopleScene)
      : 'handshake',
    showDateStrip: r.showDateStrip === undefined ? true : Boolean(r.showDateStrip),
    brandMarkGlow: Boolean(r.brandMarkGlow),
    wordmarkDoodleStyle: VALID_WORDMARK_STYLES.has(r.wordmarkDoodleStyle as HeaderWordmarkDoodleStyle)
      ? (r.wordmarkDoodleStyle as HeaderWordmarkDoodleStyle)
      : 'classic',
    wordmarkCustomText:
      cleanStr(r.wordmarkCustomText, 'Malosha Forums', 36) || 'Malosha Forums',
    wordmarkAnimation: VALID_WORDMARK_ANIMS.has(r.wordmarkAnimation as HeaderWordmarkAnimation)
      ? (r.wordmarkAnimation as HeaderWordmarkAnimation)
      : 'none',
    letterColors: sanitizeLetterColors(r.letterColors),
    letterDecor: VALID_LETTER_DECORS.has(r.letterDecor as HeaderLetterDecor)
      ? (r.letterDecor as HeaderLetterDecor)
      : 'none',
    customDoodleLogoUrl: validDoodleImg,
    doodleStoryTitle: cleanStr(r.doodleStoryTitle, '', 80),
    doodleStoryBody: cleanStr(r.doodleStoryBody, '', 260),
    marqueeEnabled: Boolean(r.marqueeEnabled),
    marqueeText: cleanStr(r.marqueeText, '', 200),
    stickers: sanitizeStickers(r.stickers),
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy.slice(0, 128) : '',
    updatedAt: (r.updatedAt as HeaderThemeSettings['updatedAt']) ?? null,
  };
}

export function resolveHeaderFontClass(fontStyle: HeaderFontStyle): string {
  switch (fontStyle) {
    case 'display':
      return 'font-display';
    case 'serif':
      return 'font-serif';
    case 'mono':
      return 'font-mono';
    default:
      return 'font-sans';
  }
}

export function resolveHeaderAccentBackground(accentStyle: HeaderAccentStyle, accentColor: string): string {
  switch (accentStyle) {
    case 'gold':
      return 'linear-gradient(90deg, #B45309 0%, #FBBF24 50%, #FDE68A 100%)';
    case 'holiday':
      return 'linear-gradient(90deg, #DC2626 0%, #F59E0B 35%, #16A34A 70%, #FDE047 100%)';
    case 'tz_flag':
      return 'linear-gradient(90deg, #1EB53A 0%, #1EB53A 32%, #FCD116 36%, #000000 50%, #FCD116 64%, #00A3DD 68%, #00A3DD 100%)';
    case 'emerald':
      return 'linear-gradient(90deg, #059669 0%, #34D399 50%, #FBBF24 100%)';
    case 'crimson':
      return 'linear-gradient(90deg, #991B1B 0%, #E11D48 50%, #FBBF24 100%)';
    case 'none':
      return 'transparent';
    default:
      return `linear-gradient(90deg, #D97706 0%, ${accentColor || '#F59E0B'} 50%, #38BDF8 100%)`;
  }
}

function getEatCalendarParts(nowMs: number): { year: number; month: number; day: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Dar_es_Salaam',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(nowMs));
    const y = Number(parts.find((p) => p.type === 'year')?.value || 0);
    const m = Number(parts.find((p) => p.type === 'month')?.value || 0);
    const d = Number(parts.find((p) => p.type === 'day')?.value || 0);
    if (y > 0 && m > 0 && d > 0) return { year: y, month: m, day: d };
  } catch {
    // Fallback to UTC+3 offset
  }
  const eat = new Date(nowMs + 3 * 60 * 60 * 1000);
  return {
    year: eat.getUTCFullYear(),
    month: eat.getUTCMonth() + 1,
    day: eat.getUTCDate(),
  };
}

function getGregorianEasterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

function getIslamicCalendarParts(nowMs: number): { month: number; day: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      timeZone: 'Africa/Dar_es_Salaam',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(new Date(nowMs));
    const m = Number(parts.find((p) => p.type === 'month')?.value || 0);
    const d = Number(parts.find((p) => p.type === 'day')?.value || 0);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 30) {
      return { month: m, day: d };
    }
  } catch {
    // Islamic calendar formatting unavailable in environment
  }
  return null;
}

function buildPresetOverride(
  presetId: string,
  overrides: Partial<Omit<HeaderThemeSettings, 'updatedBy' | 'updatedAt'>>
): HeaderThemeSettings {
  const base =
    HEADER_OCCASION_PRESETS.find((p) => p.id === presetId)?.theme ||
    DEFAULT_HEADER_THEME_SETTINGS;
  return {
    ...base,
    ...overrides,
    enabled: true,
    updatedBy: 'malosha_ai_events',
    updatedAt: null,
  };
}

/**
 * Automatically selects festive, respectful header decorations based on live
 * Tanzanian and global calendar occasions (Christmas, New Year, Teachers' Day,
 * National Days, Women's Day, Easter, Eid al-Fitr, Eid al-Adha, Maulid).
 * Manual Admin Header Studio themes always take precedence when enabled.
 */
export function resolveAutoEventHeaderTheme(nowMs = Date.now()): HeaderThemeSettings | null {
  const { year, month, day } = getEatCalendarParts(nowMs);

  // 1. New Year Eve & New Year Celebration (Dec 31 – Jan 3)
  if ((month === 12 && day === 31) || (month === 1 && day <= 3)) {
    const displayYear = month === 12 ? year + 1 : year;
    return buildPresetOverride('new_year_gala', {
      occasionBadgeText: `MWAKA MPYA ${displayYear}`,
      topKickerText: `Heri ya Mwaka Mpya ${displayYear} · Malosha Forums`,
      wordmarkCustomText: `Malosha ${displayYear}`,
      doodleStoryTitle: `Heri ya Mwaka Mpya ${displayYear}!`,
      marqueeText: `Heri ya Mwaka Mpya ${displayYear} kwa wanachama wote wa Malosha Forums · Tuendelee kushirikiana kwa upendo na maendeleo!`,
    });
  }

  // 2. Christmas Eve, Christmas & Boxing Day (Dec 24 – Dec 27)
  if (month === 12 && day >= 24 && day <= 27) {
    const isBoxing = day === 26;
    return buildPresetOverride('christmas_warmth', {
      occasionBadgeText: isBoxing ? 'KRISMASI & BOXING DAY' : 'KRISMASI NJEMA',
      topKickerText: isBoxing
        ? 'Msimu wa Krismasi & Boxing Day · Upendo na Ukarimu'
        : 'Krismasi Njema & Amani · Malosha Forums',
      taglineText: isBoxing
        ? 'Siku ya Kutoa Zawadi, Upendo na Furaha kwa Familia & Jamii!'
        : 'Furaha, Upendo na Baraka za Msimu huu ziwe nawe!',
    });
  }

  // 3. Teachers' Day & Education Occasions (World Teachers' Day Oct 4–6, World Education Day Jan 24, Day of African Child Jun 16)
  if (month === 10 && day >= 4 && day <= 6) {
    return buildPresetOverride('gov_teachers', {
      occasionBadgeText: 'SIKU YA WALIMU DUNIANI',
      topKickerText: 'Hongera Walimu Wetu · Siku ya Walimu Duniani (Oct 5)',
    });
  }
  if (month === 1 && day === 24) {
    return buildPresetOverride('gov_teachers', {
      occasionBadgeText: 'SIKU YA ELIMU DUNIANI',
      topKickerText: 'Siku ya Kimataifa ya Elimu · Maarifa kwa Maendeleo',
    });
  }
  if (month === 6 && day === 16) {
    return buildPresetOverride('gov_teachers', {
      occasionBadgeText: 'SIKU YA MTOTO WA AFRIKA',
      topKickerText: 'Tunalinda Haki & Elimu ya Mtoto wa Afrika',
      welcomePrefixSw: 'Heri ya Siku ya Mtoto,',
      welcomePrefixEn: 'Day of the African Child,',
    });
  }

  // 4. Tanzanian National & Civic Holidays
  if (month === 1 && day === 12) {
    return buildPresetOverride('gov_uhuru', {
      occasionBadgeText: 'MAPINDUZI DAY · ZANZIBAR',
      topKickerText: 'Maadhimisho ya Siku ya Mapinduzi Matukufu · Januari 12',
      wordmarkCustomText: 'Malosha TZ',
    });
  }
  if (month === 4 && day === 7) {
    return buildPresetOverride('gov_uhuru', {
      occasionBadgeText: 'KARUME DAY · TANZANIA',
      topKickerText: 'Tunamkumbuka Mzee Abeid Amani Karume · Aprili 7',
      wordmarkCustomText: 'Malosha TZ',
      marqueeEnabled: false,
    });
  }
  if (month === 4 && day === 26) {
    return buildPresetOverride('gov_uhuru', {
      occasionBadgeText: 'MUUNGANO DAY · TANZANIA',
      topKickerText: 'Heri ya Siku ya Muungano wa Tanganyika na Zanzibar',
      wordmarkCustomText: 'Malosha Muungano',
    });
  }
  if (month === 5 && day === 1) {
    return buildPresetOverride('gov_workers', {
      occasionBadgeText: 'MEI MOSI · WAFANYAKAZI',
      topKickerText: 'Hongera Wafanyakazi & Wajasiriamali Wote Duniani!',
    });
  }
  if (month === 7 && day === 7) {
    return buildPresetOverride('gov_workers', {
      occasionBadgeText: 'SABA SABA · BIASHARA TZ',
      topKickerText: 'Heri ya Maadhimisho ya Saba Saba & Biashara Tanzania',
      welcomePrefixSw: 'Heri ya Saba Saba,',
      welcomePrefixEn: 'Happy Saba Saba,',
    });
  }
  if (month === 8 && day === 8) {
    return buildPresetOverride('gov_workers', {
      occasionBadgeText: 'NANE NANE · KILIMO TZ',
      topKickerText: 'Hongera Wakulima, Wafugaji & Wavuvi · Siku ya Nane Nane',
      welcomePrefixSw: 'Heri ya Nane Nane,',
      welcomePrefixEn: 'Happy Farmers Day,',
    });
  }
  if (month === 10 && day === 14) {
    return buildPresetOverride('gov_uhuru', {
      occasionBadgeText: 'NYERERE DAY · TANZANIA',
      topKickerText: 'Tunamkumbuka Baba wa Taifa Mwalimu Julius K. Nyerere',
      wordmarkCustomText: 'Malosha Taifa',
      marqueeEnabled: false,
    });
  }
  if (month === 12 && day === 9) {
    return buildPresetOverride('gov_uhuru', {
      occasionBadgeText: 'UHURU DAY · TANZANIA',
      topKickerText: 'Heri ya Siku ya Uhuru wa Tanzania · Desemba 9',
      wordmarkCustomText: 'Malosha Uhuru',
    });
  }

  // 5. Global Awareness & Cultural Celebrations (Women's Day Mar 8, Friendship/Love Feb 14)
  if (month === 3 && day === 8) {
    return buildPresetOverride('system_special', {
      occasionBadgeText: 'SIKU YA WANAWAKE',
      topKickerText: 'Heri ya Siku ya Wanawake Duniani · Heshima & Nguvu',
      welcomePrefixSw: 'Heri ya Siku ya Wanawake,',
      welcomePrefixEn: "Happy Women's Day,",
      taglineText: 'Wanawake ni Nguzo ya Familia, Elimu, Uchumi na Uongozi!',
      topStripBgVia: '#4C1D95',
      mainBgVia: '#5B21B6',
      mainBgTo: '#831843',
      accentColor: '#F472B6',
      borderColor: '#F9A8D4',
      animationEffect: 'sparkles',
    });
  }
  if (month === 2 && day === 14) {
    return buildPresetOverride('system_special', {
      occasionBadgeText: 'UPENDO & URAFIKI',
      topKickerText: 'Siku ya Upendo, Urafiki na Kushirikiana · Malosha',
      welcomePrefixSw: 'Siku Njema ya Upendo,',
      welcomePrefixEn: 'Happy Friendship Day,',
      topStripBgVia: '#7F1D1D',
      mainBgVia: '#9F1239',
      mainBgTo: '#701A75',
      accentColor: '#FB7185',
      borderColor: '#FDA4AF',
      animationEffect: 'sparkles',
      stickers: [
        { id: 'val-hr1', kind: 'heart_spark', xPct: 8, yPct: 38, scalePct: 100, rotationDeg: -8, motion: 'pulse' },
        { id: 'val-hr2', kind: 'heart_spark', xPct: 92, yPct: 48, scalePct: 95, rotationDeg: 8, motion: 'float' },
      ],
    });
  }

  // 6. Western Easter Window (Good Friday through Easter Monday)
  const easterSun = getGregorianEasterSunday(year);
  const todayUtc = Date.UTC(year, month - 1, day);
  const easterUtc = Date.UTC(year, easterSun.month - 1, easterSun.day);
  const diffDays = Math.round((todayUtc - easterUtc) / (24 * 60 * 60 * 1000));
  if (diffDays >= -2 && diffDays <= 1) {
    return buildPresetOverride('religious_easter', {
      occasionBadgeText: diffDays < 0 ? 'IJUMAA KUU & PASAKA' : 'PASAKA NJEMA',
    });
  }

  // 7. Islamic Calendar Holidays (Eid al-Fitr, Eid al-Adha, Maulid al-Nabi)
  const hijri = getIslamicCalendarParts(nowMs);
  if (hijri) {
    if (hijri.month === 10 && hijri.day >= 1 && hijri.day <= 3) {
      return buildPresetOverride('religious_eid', {
        occasionBadgeText: 'EID AL-FITR MUBARAK',
        topKickerText: 'Eid al-Fitr Mubarak · Amani, Msamaha na Baraka',
      });
    }
    if (hijri.month === 12 && hijri.day >= 10 && hijri.day <= 13) {
      return buildPresetOverride('religious_eid', {
        occasionBadgeText: 'EID AL-ADHA MUBARAK',
        topKickerText: 'Eid al-Adha Mubarak · Imani, Ukarimu na Umoja',
      });
    }
    if (hijri.month === 3 && hijri.day === 12) {
      return buildPresetOverride('religious_eid', {
        occasionBadgeText: 'MAULID AL-NABI',
        topKickerText: 'Maulid Mubarak · Nuru, Amani na Upendo kwa Jamii',
        wordmarkCustomText: 'Malosha Maulid',
      });
    }
  }

  return null;
}
