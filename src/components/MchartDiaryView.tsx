import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookMarked,
  BookOpen,
  Bot,
  Calendar,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileCode2,
  FileDown,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Film,
  Folder,
  FolderOpen,
  Heart,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  ListChecks,
  Loader2,
  Lock,
  LockOpen,
  MapPin,
  Mic,
  MoreVertical,
  NotebookPen,
  Paperclip,
  Pin,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Target,
  Trash2,
  Unlock,
  User as UserIcon,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { useLanguage } from '../context/LanguageContext';
import { useMaloshaSpeech } from '../hooks/useMaloshaSpeech';
import {
  detectSpokenLanguageClient,
  prepareSpeechTextClient,
} from '../services/maloshaAiService';
import {
  downloadChatAttachmentFile,
  optimizeCloudinaryPhotoUrl,
  optimizeCloudinaryVideoPlaybackUrl,
  prepareSharedImageFile,
  uploadChatFileToCloudinary,
  uploadImageToCloudinaryWithProgress,
  uploadVideoToCloudinary,
} from '../services/cloudinaryService';
import {
  buildDiaryFileSlug,
  countDiaryWords,
  createDiaryEntry,
  deleteDiaryEntry,
  formatDiaryBodyStructured,
  patchDiaryEntryFlags,
  subscribeMyDiaryEntries,
  updateDiaryEntry,
} from '../services/diaryService';
import {
  DiaryAttachment,
  DiaryCategory,
  DiaryChecklistItem,
  DiaryEntry,
  DiaryMood,
} from '../types';
import {
  downloadDiaryEntryAsMarkdown,
  downloadDiaryEntryAsPdf,
  downloadDiaryEntryAsText,
  downloadDiaryEntryAsWordDoc,
  exportAllDiaryEntriesAsJsonBackup,
  parseImportedTextOrMarkdownFile,
} from '../utils/diaryFileExporter';
import {
  DiaryExportHeaderConfig,
  loadDiaryExportHeaderConfig,
  saveDiaryExportHeaderConfig,
} from '../utils/exportHeaderSettings';
import {
  applyMakalaFormatAction,
  MakalaFormatAction,
  restoreTextareaSelectionAndScroll,
} from '../utils/makalaSelectionFormatter';
import { ExportHeaderEditorModal } from './ExportHeaderEditorModal';
import {
  computeTextAfterInlineMediaInsert,
  InlineMediaInsertModal,
  InsertedInlineMedia,
} from './InlineMediaInsertModal';
import { InlineMAiHelperStrip } from './InlineMAiHelperStrip';
import { MakalaFormatToolbar } from './MakalaFormatToolbar';
import { MchartTableBuilderModal } from './MchartTableBuilderModal';
import { extractPlainTextFromPdfFile, MobilePdfNoteReader } from './MobilePdfNoteReader';
import { extractAllCodeBlocksFromNote, NoteFormattedRenderer } from './NoteFormattedRenderer';
import { VoiceNoteBubble, VoiceRecorderBar } from './VoiceNoteControls';

interface MchartDiaryViewProps {
  user: User | null;
  userDisplayName: string;
  isSuspended?: boolean;
  onSignIn?: () => void;
  onBack?: () => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
  onRequestConfirm?: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    action: () => Promise<void>;
  }) => void;
}

type DiaryFilterKey =
  | 'all'
  | DiaryCategory
  | 'favorites'
  | 'pinned'
  | 'media'
  | 'files'
  | 'archived';

interface CategoryMeta {
  id: DiaryCategory;
  sw: string;
  en: string;
  shortCode: string;
  defaultFolderSw: string;
  coverBgClass: string;
  spineClass: string;
  speakerLabelSw: string;
  speakerLabelEn: string;
  refLabelSw: string;
  refLabelEn: string;
}

const DIARY_CATEGORIES: CategoryMeta[] = [
  {
    id: 'diary',
    sw: 'Dayari ya Siku',
    en: 'Daily Diary',
    shortCode: 'DIARY',
    defaultFolderSw: 'Daily Diary',
    coverBgClass: 'from-[#0B2C27] to-[#074B42]',
    spineClass: 'bg-[#06221E]',
    speakerLabelSw: 'Wahusika / Wenzangu',
    speakerLabelEn: 'People Mentioned',
    refLabelSw: 'Kichwa cha Siku',
    refLabelEn: 'Day Highlight',
  },
  {
    id: 'meeting',
    sw: 'Kumbukumbu za Kikao',
    en: 'Meeting Minutes',
    shortCode: 'MEET',
    defaultFolderSw: 'Meeting Minutes',
    coverBgClass: 'from-[#0E2640] to-[#173A60]',
    spineClass: 'bg-[#091A2D]',
    speakerLabelSw: 'Mwenyekiti / Katibu',
    speakerLabelEn: 'Chair / Secretary',
    refLabelSw: 'Ajenda / Namba ya Kikao',
    refLabelEn: 'Agenda / Meeting Ref',
  },
  {
    id: 'prayer',
    sw: 'Maombi & Ibada',
    en: 'Prayers & Devotion',
    shortCode: 'PRAY',
    defaultFolderSw: 'Prayer Journal',
    coverBgClass: 'from-[#1B3B2B] to-[#0F5132]',
    spineClass: 'bg-[#0D2419]',
    speakerLabelSw: 'Aliyeongoza / Binafsi',
    speakerLabelEn: 'Leader / Personal',
    refLabelSw: 'Andiko la Maombi',
    refLabelEn: 'Prayer Scripture',
  },
  {
    id: 'sermon',
    sw: 'Mahubiri & Masomo',
    en: 'Sermons & Teachings',
    shortCode: 'SERM',
    defaultFolderSw: 'Sermon Notes',
    coverBgClass: 'from-[#422813] to-[#6B421E]',
    spineClass: 'bg-[#2B190A]',
    speakerLabelSw: 'Mhubiri / Mwalimu',
    speakerLabelEn: 'Preacher / Teacher',
    refLabelSw: 'Andiko Kuu la Somo',
    refLabelEn: 'Main Scripture',
  },
  {
    id: 'notes',
    sw: 'Notes Binafsi',
    en: 'Private Notes',
    shortCode: 'NOTE',
    defaultFolderSw: 'Private Notes',
    coverBgClass: 'from-[#1F2937] to-[#334155]',
    spineClass: 'bg-[#111827]',
    speakerLabelSw: 'Chanzo / Mhusika',
    speakerLabelEn: 'Source / Person',
    refLabelSw: 'Rejea / Mada',
    refLabelEn: 'Reference / Topic',
  },
  {
    id: 'goals',
    sw: 'Malengo & Mipango',
    en: 'Goals & Plans',
    shortCode: 'GOAL',
    defaultFolderSw: 'Goals & Plans',
    coverBgClass: 'from-[#3B1E4A] to-[#582B6F]',
    spineClass: 'bg-[#261130]',
    speakerLabelSw: 'Msimamizi / Mshirika',
    speakerLabelEn: 'Owner / Partner',
    refLabelSw: 'Lengo / Bajeti',
    refLabelEn: 'Target / Budget',
  },
  {
    id: 'study',
    sw: 'Masomo & Utafiti',
    en: 'Study & Research',
    shortCode: 'STUDY',
    defaultFolderSw: 'Study & Research',
    coverBgClass: 'from-[#113A44] to-[#195665]',
    spineClass: 'bg-[#09242B]',
    speakerLabelSw: 'Mhadhiri / Mwandishi',
    speakerLabelEn: 'Lecturer / Author',
    refLabelSw: 'Kozi / Kitabu',
    refLabelEn: 'Course / Book',
  },
];

const MOOD_OPTIONS: Array<{ id: DiaryMood; sw: string; en: string; emoji: string }> = [
  { id: 'none', sw: 'Kawaida', en: 'Neutral', emoji: '📝' },
  { id: 'grateful', sw: 'Shukrani', en: 'Grateful', emoji: '🙏' },
  { id: 'peaceful', sw: 'Amani', en: 'Peaceful', emoji: '🕊️' },
  { id: 'focused', sw: 'Makini', en: 'Focused', emoji: '🎯' },
  { id: 'joyful', sw: 'Furaha', en: 'Joyful', emoji: '😊' },
  { id: 'reflective', sw: 'Tafakari', en: 'Reflective', emoji: '💭' },
  { id: 'determined', sw: 'Azma Kuu', en: 'Determined', emoji: '🔥' },
  { id: 'heavy', sw: 'Mzito / Changamoto', en: 'Challenging', emoji: '🌧️' },
];

interface DiaryTemplate {
  id: string;
  category: DiaryCategory;
  nameSw: string;
  nameEn: string;
  titleSw: string;
  subtitleSw: string;
  bodySw: string;
  checklist: string[];
}

const DIARY_TEMPLATES: DiaryTemplate[] = [
  {
    id: 'meeting',
    category: 'meeting',
    nameSw: 'Kumbukumbu za Kikao',
    nameEn: 'Meeting Minutes',
    titleSw: 'Kumbukumbu za Kikao cha ...',
    subtitleSw: 'Muhtasari rasmi wa ajenda, majadiliano na maazimio',
    bodySw: `## 1. Utangulizi & Mahudhurio
- **Mwenyekiti:** 
- **Katibu:** 
- **Waliohudhuria:** 
- **Waliotoa Udhuru:** 

## 2. Ajenda za Kikao
1. Kufungua kikao na sala/utambulisho
2. Kupitia kumbukumbu za kikao kilichopita
3. Mada kuu ya siku
4. Mengineyo (AOB)

## 3. Majadiliano Muhimu
> Andika hoja kuu zilizojadiliwa hapa...

## 4. Jedwali la Maazimio & Utekelezaji
| Kazi / Azimio | Mhusika | Tarehe ya Mwisho | Hali |
| --- | --- | --- | --- |
| Kukamilisha ripoti | ... | ... | Inaendelea |
| Ufuatiliaji wa bajeti | ... | ... | Bado |

## 5. Kufunga Kikao
Kikao kilifungwa saa ... na kikao kijacho kimepangwa tarehe ...`,
    checklist: [
      'Thibitisha mahudhurio na saini ya mwenyekiti',
      'Tuma muhtasari kwa wahusika ndani ya masaa 24',
    ],
  },
  {
    id: 'sermon',
    category: 'sermon',
    nameSw: 'Mpangilio wa Mahubiri',
    nameEn: 'Sermon Notes',
    titleSw: 'Mahubiri: ...',
    subtitleSw: 'Kumbukumbu za neno, ufafanuzi na matumizi maishani',
    bodySw: `## 1. Andiko Kuu & Utangulizi
> Andika mstari mkuu wa Biblia au ujumbe wa msingi hapa...

## 2. Hoja Kuu za Somo
### Hoja ya Kwanza: 
- Maelezo na mifano iliyotolewa...

### Hoja ya Pili: 
- Mafundisho ya msingi...

### Hoja ya Tatu: 
- Uthibitisho wa maandiko...

## 3. Mafunzo Binafsi & Matumizi
- Nini Mungu amenisemesha kupitia somo hili?
- Hatua nitakazochukua wiki hii:`,
    checklist: [
      'Soma tena andiko kuu wiki hii',
      'Fanya maombi juu ya ujumbe wa leo',
    ],
  },
  {
    id: 'prayer',
    category: 'prayer',
    nameSw: 'Jarida la Maombi',
    nameEn: 'Prayer Journal',
    titleSw: 'Maombi Binafsi - ...',
    subtitleSw: 'Shukrani, maombi ya moyoni na majibu ya Mungu',
    bodySw: `## 1. Shukrani za Leo
- Namshukuru Mungu kwa...

## 2. Maombi Yangu Binafsi
- Hekima, ulinzi na mwelekeo katika...

## 3. Maombi kwa Familia & Wengine
- Kumbuka kuwaombea...

## 4. Ahadi / Neno la Kutegemea
> Andika andiko au ahadi unayoshikilia...`,
    checklist: [
      'Shukuru kwa pumzi na neema ya leo',
      'Ombea mipango ya wiki nzima',
    ],
  },
  {
    id: 'diary',
    category: 'diary',
    nameSw: 'Dayari ya Siku',
    nameEn: 'Daily Diary',
    titleSw: 'Yaliyojiri Leo - ...',
    subtitleSw: 'Matukio muhimu, hisia na tafakari ya siku',
    bodySw: `## Yaliyojiri Leo
Andika kwa uhuru mambo yote yaliyotokea leo...

## Nilichojifunza Leo
- 

## Ninachoshukuru
- 

## Mipango ya Kesho
1. 
2.`,
    checklist: ['Kamilisha jambo muhimu la kesho asubuhi'],
  },
];

const DIARY_DRAFT_KEY_PREFIX = 'malosha_mchart_diary_draft_v1_';
const DIARY_PIN_KEY_PREFIX = 'malosha_mchart_diary_pin_v1_';

function hashDiaryPin(uid: string, pin: string): string {
  const input = `${uid}::malosha_diary_pin::${pin}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

function getCategoryMeta(cat: DiaryCategory): CategoryMeta {
  return DIARY_CATEGORIES.find((c) => c.id === cat) || DIARY_CATEGORIES[0];
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function renderCategoryIcon(cat: DiaryCategory, className = 'h-4 w-4') {
  switch (cat) {
    case 'meeting':
      return <Users className={className} aria-hidden="true" />;
    case 'prayer':
      return <Heart className={className} aria-hidden="true" />;
    case 'sermon':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'diary':
      return <NotebookPen className={className} aria-hidden="true" />;
    case 'goals':
      return <Target className={className} aria-hidden="true" />;
    case 'study':
      return <BookMarked className={className} aria-hidden="true" />;
    default:
      return <FileText className={className} aria-hidden="true" />;
  }
}

/** Custom SVG emblem matching the exported PDF & Word document brand crest */
const DiaryBrandCrest: React.FC<{ className?: string }> = ({ className = 'h-9 w-9' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="2" y="2" width="60" height="60" rx="14" fill="#0E2640" stroke="#E5B84B" strokeWidth="2.5" />
    <rect x="13" y="12" width="6" height="40" rx="2" fill="#06221E" />
    <rect x="18" y="12" width="30" height="40" rx="4" fill="#FCF9F2" />
    <rect x="17" y="12" width="4" height="40" fill="#D97706" />
    <path d="M39 52V59L42 56.5L45 59V52H39Z" fill="#E11D48" />
    <rect x="24" y="17" width="20" height="5" rx="1" fill="#0E2640" />
    <line x1="25" y1="27" x2="43" y2="27" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
    <line x1="25" y1="33" x2="43" y2="33" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
    <line x1="25" y1="39" x2="37" y2="39" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
    <circle cx="47" cy="47" r="9" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.8" />
    <circle cx="47" cy="45.5" r="2" fill="#0E2640" />
    <rect x="46" y="47" width="2" height="3.5" rx="0.5" fill="#0E2640" />
  </svg>
);

const NOTEBOOK_RULED_PAPER_STYLE: React.CSSProperties = {
  backgroundColor: '#FCF9F2',
  backgroundImage:
    'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, rgba(148, 163, 184, 0.22) 31px, rgba(148, 163, 184, 0.22) 32px)',
};

export const MchartDiaryView: React.FC<MchartDiaryViewProps> = ({
  user,
  userDisplayName,
  isSuspended = false,
  onSignIn,
  onBack,
  onToast,
}) => {
  const { tr, lang } = useLanguage();
  const uid = user?.uid || '';

  const {
    speakingId: speakingDiaryId,
    loadingSpeakId: loadingSpeakDiaryId,
    toggleSpeak: toggleSpeakDiary,
    stopSpeaking: stopDiarySpeech,
  } = useMaloshaSpeech({
    user,
    defaultLang: lang === 'en' ? 'en' : 'sw',
    onError: (msg) => onToast(msg, 'error'),
  });

  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Privacy PIN Lock State
  const pinStorageKey = uid ? `${DIARY_PIN_KEY_PREFIX}${uid}` : '';
  const [storedPinHash, setStoredPinHash] = useState<string>(() => {
    if (!uid || typeof window === 'undefined') return '';
    return window.localStorage.getItem(`${DIARY_PIN_KEY_PREFIX}${uid}`) || '';
  });
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    if (!uid || typeof window === 'undefined') return true;
    return !window.localStorage.getItem(`${DIARY_PIN_KEY_PREFIX}${uid}`);
  });
  const [pinEntryInput, setPinEntryInput] = useState('');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [showPinEntry, setShowPinEntry] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);

  // Navigation & Filtering State ('files' is the default Slide-like sealed file cabinet!)
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<DiaryFilterKey>('all');
  const [selectedFolder, setSelectedFolder] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'files' | 'covers'>('files');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [fontStep, setFontStep] = useState<'sm' | 'md' | 'lg'>('md');

  // Reader Modals & Actions
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; name: string } | null>(null);
  const [activePdfDoc, setActivePdfDoc] = useState<{ url: string; name: string } | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [saveFileMenuOpen, setSaveFileMenuOpen] = useState(false);
  const [readerMenuOpen, setReaderMenuOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [openEntryMenuId, setOpenEntryMenuId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [diaryHeaderConfig, setDiaryHeaderConfig] = useState<DiaryExportHeaderConfig>(() =>
    loadDiaryExportHeaderConfig()
  );
  const [headerEditorOpen, setHeaderEditorOpen] = useState(false);
  const [pendingDownloadAction, setPendingDownloadAction] = useState<{
    type: 'pdf' | 'word' | 'md' | 'txt';
    entry: DiaryEntry;
  } | null>(null);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<DiaryEntry | null>(null);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);

  // Composer / Editor State
  const [composerOpen, setComposerOpen] = useState(false);
  const [mAiHelperOpen, setMAiHelperOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [selectedWordCount, setSelectedWordCount] = useState(0);

  const [titleInput, setTitleInput] = useState('');
  const [subtitleInput, setSubtitleInput] = useState('');
  const [categoryInput, setCategoryInput] = useState<DiaryCategory>('diary');
  const [folderInput, setFolderInput] = useState('Daily Diary');
  const [fileNameInput, setFileNameInput] = useState('');
  const [entryDateInput, setEntryDateInput] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [moodInput, setMoodInput] = useState<DiaryMood>('none');
  const [locationInput, setLocationInput] = useState('');
  const [speakerInput, setSpeakerInput] = useState('');
  const [refInput, setRefInput] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [rawBody, setRawBody] = useState('');
  const [pinEntryFlag, setPinEntryFlag] = useState(false);
  const [favoriteFlag, setFavoriteFlag] = useState(false);
  const [attachments, setAttachments] = useState<DiaryAttachment[]>([]);
  const [checklist, setChecklist] = useState<DiaryChecklistItem[]>([]);
  const [newChecklistText, setNewChecklistText] = useState('');

  // Upload Progress States
  const [uploadingMediaType, setUploadingMediaType] = useState<
    'image' | 'video' | 'document' | null
  >(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false);

  // Inline Helpers inside Editor
  const [inlineMediaPicker, setInlineMediaPicker] = useState<{
    atIndex: number;
    replaceAt: boolean;
  } | null>(null);
  const [tableBuilderState, setTableBuilderState] = useState<{
    isOpen: boolean;
    selectedText: string;
    replaceRange: { start: number; end: number };
  } | null>(null);

  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const readerScrollRef = useRef<HTMLDivElement>(null);
  const photoUploadRef = useRef<HTMLInputElement>(null);
  const videoUploadRef = useRef<HTMLInputElement>(null);
  const docUploadRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  // Sync PIN lock state when user changes
  useEffect(() => {
    if (!uid || typeof window === 'undefined') {
      setStoredPinHash('');
      setIsUnlocked(true);
      return;
    }
    const existing = window.localStorage.getItem(`${DIARY_PIN_KEY_PREFIX}${uid}`) || '';
    setStoredPinHash(existing);
    setIsUnlocked(!existing);
    setPinEntryInput('');
  }, [uid]);

  useEffect(() => {
    if (!user || (storedPinHash && isUnlocked) || !onBack) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinEntryInput('');
        setNewPinInput('');
        setConfirmPinInput('');
        onBack();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [user, storedPinHash, isUnlocked, onBack]);

  // Subscribe to user's strictly private diary entries
  useEffect(() => {
    if (!uid) {
      setEntries([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribeMyDiaryEntries(
      uid,
      (list) => {
        setEntries(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsub();
  }, [uid]);

  const draftKey = uid ? `${DIARY_DRAFT_KEY_PREFIX}${uid}` : '';

  // Restore draft when creating new
  useEffect(() => {
    if (!uid || !composerOpen || editingEntryId || !draftKey) return;
    try {
      const saved = window.localStorage.getItem(draftKey);
      if (!saved) return;
      const parsed = JSON.parse(saved) as Partial<{
        title: string;
        subtitle: string;
        category: DiaryCategory;
        folderName: string;
        body: string;
        entryDate: string;
        mood: DiaryMood;
        location: string;
        speakerOrChair: string;
        scriptureOrRef: string;
      }>;
      if (!titleInput && !rawBody) {
        if (parsed.title) setTitleInput(parsed.title);
        if (parsed.subtitle) setSubtitleInput(parsed.subtitle);
        if (parsed.category) setCategoryInput(parsed.category);
        if (parsed.folderName) setFolderInput(parsed.folderName);
        if (parsed.body) setRawBody(parsed.body);
        if (parsed.entryDate) setEntryDateInput(parsed.entryDate);
        if (parsed.mood) setMoodInput(parsed.mood);
        if (parsed.location) setLocationInput(parsed.location);
        if (parsed.speakerOrChair) setSpeakerInput(parsed.speakerOrChair);
        if (parsed.scriptureOrRef) setRefInput(parsed.scriptureOrRef);
      }
    } catch {
      // Ignore draft parse errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composerOpen, editingEntryId, uid]);

  // Autosave draft for unsaved new entry
  useEffect(() => {
    if (!uid || !composerOpen || editingEntryId || !draftKey) return;
    try {
      if (!titleInput.trim() && !rawBody.trim() && attachments.length === 0) {
        window.localStorage.removeItem(draftKey);
      } else {
        window.localStorage.setItem(
          draftKey,
          JSON.stringify({
            title: titleInput,
            subtitle: subtitleInput,
            category: categoryInput,
            folderName: folderInput,
            body: rawBody,
            entryDate: entryDateInput,
            mood: moodInput,
            location: locationInput,
            speakerOrChair: speakerInput,
            scriptureOrRef: refInput,
          })
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [
    uid,
    composerOpen,
    editingEntryId,
    draftKey,
    titleInput,
    subtitleInput,
    categoryInput,
    folderInput,
    rawBody,
    entryDateInput,
    moodInput,
    locationInput,
    speakerInput,
    refInput,
    attachments.length,
  ]);

  const liveSelectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) || null,
    [entries, selectedEntryId]
  );

  useEffect(() => {
    stopDiarySpeech();
  }, [liveSelectedEntry?.id, stopDiarySpeech]);

  const uniqueFolders = useMemo(() => {
    const map = new Map<string, number>();
    entries
      .filter((e) => !e.isArchived)
      .forEach((e) => {
        const name = (e.folderName || 'General').trim();
        map.set(name, (map.get(name) || 0) + 1);
      });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [entries]);

  const stats = useMemo(() => {
    const active = entries.filter((e) => !e.isArchived);
    return {
      total: active.length,
      meetings: active.filter((e) => e.category === 'meeting').length,
      prayers: active.filter((e) => e.category === 'prayer').length,
      sermons: active.filter((e) => e.category === 'sermon').length,
      favorites: active.filter((e) => e.isFavorite).length,
      mediaCount: active.filter((e) =>
        e.attachments.some((a) => a.type === 'image' || a.type === 'video' || a.type === 'audio')
      ).length,
      filesCount: active.filter((e) => e.attachments.some((a) => a.type === 'document')).length,
      archivedCount: entries.filter((e) => e.isArchived).length,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (activeFilter === 'archived') {
        if (!e.isArchived) return false;
      } else if (!q && e.isArchived) {
        return false;
      }

      if (selectedFolder !== 'ALL' && (e.folderName || 'General') !== selectedFolder) {
        return false;
      }

      if (activeFilter === 'favorites' && !e.isFavorite) return false;
      if (activeFilter === 'pinned' && !e.isPinned) return false;
      if (
        activeFilter === 'media' &&
        !e.attachments.some((a) => a.type === 'image' || a.type === 'video' || a.type === 'audio')
      ) {
        return false;
      }
      if (activeFilter === 'files' && !e.attachments.some((a) => a.type === 'document')) {
        return false;
      }
      if (
        activeFilter !== 'all' &&
        activeFilter !== 'favorites' &&
        activeFilter !== 'pinned' &&
        activeFilter !== 'media' &&
        activeFilter !== 'files' &&
        activeFilter !== 'archived' &&
        e.category !== activeFilter
      ) {
        return false;
      }

      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        (e.subtitle || '').toLowerCase().includes(q) ||
        e.body.toLowerCase().includes(q) ||
        e.folderName.toLowerCase().includes(q) ||
        e.fileName.toLowerCase().includes(q) ||
        e.entryDate.toLowerCase().includes(q) ||
        (e.location || '').toLowerCase().includes(q) ||
        (e.speakerOrChair || '').toLowerCase().includes(q) ||
        (e.scriptureOrRef || '').toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q)) ||
        e.attachments.some((a) => a.name.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      const dateCmp = (b.entryDate || '').localeCompare(a.entryDate || '');
      if (dateCmp !== 0) return dateCmp;
      const am = a.updatedAt ? a.updatedAt.toMillis() : 0;
      const bm = b.updatedAt ? b.updatedAt.toMillis() : 0;
      return bm - am;
    });
  }, [entries, searchQuery, activeFilter, selectedFolder]);

  const groupedByFolder = useMemo(() => {
    const map = new Map<string, DiaryEntry[]>();
    filteredEntries.forEach((e) => {
      const f = (e.folderName || 'General').trim();
      const arr = map.get(f) || [];
      arr.push(e);
      map.set(f, arr);
    });
    return Array.from(map.entries());
  }, [filteredEntries]);

  const resetComposer = () => {
    setEditingEntryId(null);
    setTitleInput('');
    setSubtitleInput('');
    setCategoryInput('diary');
    setFolderInput('Daily Diary');
    setFileNameInput('');
    setEntryDateInput(new Date().toISOString().slice(0, 10));
    setMoodInput('none');
    setLocationInput('');
    setSpeakerInput('');
    setRefInput('');
    setTagsInput('');
    setRawBody('');
    setPinEntryFlag(false);
    setFavoriteFlag(false);
    setAttachments([]);
    setChecklist([]);
    setNewChecklistText('');
    setShowPreview(false);
    setShowVoiceRecorder(false);
    setInlineMediaPicker(null);
    setTableBuilderState(null);
    setSelectedWordCount(0);
    setComposerOpen(false);
  };

  const openNewComposer = (presetCategory?: DiaryCategory) => {
    const cat = presetCategory || 'diary';
    const meta = getCategoryMeta(cat);
    setEditingEntryId(null);
    setTitleInput('');
    setSubtitleInput('');
    setCategoryInput(cat);
    setFolderInput(meta.defaultFolderSw);
    setFileNameInput('');
    setEntryDateInput(new Date().toISOString().slice(0, 10));
    setMoodInput('none');
    setLocationInput('');
    setSpeakerInput('');
    setRefInput('');
    setTagsInput('');
    setRawBody('');
    setPinEntryFlag(false);
    setFavoriteFlag(false);
    setAttachments([]);
    setChecklist([]);
    setNewChecklistText('');
    setShowPreview(false);
    setSelectedEntryId(null);
    setComposerOpen(true);
  };

  const startEditEntry = (entry: DiaryEntry) => {
    setEditingEntryId(entry.id);
    setTitleInput(entry.title);
    setSubtitleInput(entry.subtitle || '');
    setCategoryInput(entry.category);
    setFolderInput(entry.folderName || getCategoryMeta(entry.category).defaultFolderSw);
    setFileNameInput(entry.fileName || '');
    setEntryDateInput(entry.entryDate || new Date().toISOString().slice(0, 10));
    setMoodInput(entry.mood || 'none');
    setLocationInput(entry.location || '');
    setSpeakerInput(entry.speakerOrChair || '');
    setRefInput(entry.scriptureOrRef || '');
    setTagsInput(entry.tags.join(', '));
    setRawBody(entry.body);
    setPinEntryFlag(entry.isPinned);
    setFavoriteFlag(entry.isFavorite);
    setAttachments(entry.attachments || []);
    setChecklist(entry.checklist || []);
    setNewChecklistText('');
    setShowPreview(false);
    setSelectedEntryId(null);
    setComposerOpen(true);
  };

  const handleDuplicateEntry = (entry: DiaryEntry) => {
    setEditingEntryId(null);
    setTitleInput(`${entry.title} (Copy)`);
    setSubtitleInput(entry.subtitle || '');
    setCategoryInput(entry.category);
    setFolderInput(entry.folderName);
    setFileNameInput('');
    setEntryDateInput(new Date().toISOString().slice(0, 10));
    setMoodInput(entry.mood);
    setLocationInput(entry.location || '');
    setSpeakerInput(entry.speakerOrChair || '');
    setRefInput(entry.scriptureOrRef || '');
    setTagsInput(entry.tags.join(', '));
    setRawBody(entry.body);
    setPinEntryFlag(false);
    setFavoriteFlag(entry.isFavorite);
    setAttachments(entry.attachments || []);
    setChecklist((entry.checklist || []).map((c) => ({ ...c, done: false })));
    setSelectedEntryId(null);
    setComposerOpen(true);
    onToast(tr('Nakala imefunguliwa tayari kuhaririwa.', 'Copy opened for editing.'));
  };

  const applyTemplate = (tpl: DiaryTemplate) => {
    const meta = getCategoryMeta(tpl.category);
    setCategoryInput(tpl.category);
    setFolderInput(meta.defaultFolderSw);
    if (!titleInput.trim()) {
      setTitleInput(tpl.titleSw);
    }
    if (!subtitleInput.trim()) {
      setSubtitleInput(tpl.subtitleSw);
    }
    setRawBody((prev) => (prev.trim() ? `${prev.trim()}\n\n${tpl.bodySw}` : tpl.bodySw));
    if (checklist.length === 0 && tpl.checklist.length > 0) {
      setChecklist(
        tpl.checklist.map((text, idx) => ({
          id: `tpl_${Date.now()}_${idx}`,
          text,
          done: false,
        }))
      );
    }
    setShowPreview(false);
    onToast(tr(`Kiolezo cha "${tpl.nameSw}" kimewekwa!`, `Template "${tpl.nameEn}" applied!`));
  };

  const syncSelectionStats = (el: HTMLTextAreaElement | null) => {
    if (!el) {
      setSelectedWordCount(0);
      return;
    }
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end <= start) {
      setSelectedWordCount(0);
      return;
    }
    const slice = el.value.slice(start, end).trim();
    setSelectedWordCount(slice ? slice.split(/\s+/).filter(Boolean).length : 0);
  };

  const handleApplyFormat = (action: MakalaFormatAction, fallbackSample: string) => {
    const el = bodyTextareaRef.current;
    const { nextBody, nextSelStart, nextSelEnd, snapshot } = applyMakalaFormatAction(
      rawBody,
      el,
      action,
      fallbackSample
    );
    setRawBody(nextBody);
    setShowPreview(false);
    restoreTextareaSelectionAndScroll(el, nextSelStart, nextSelEnd, snapshot);
    window.requestAnimationFrame(() => syncSelectionStats(bodyTextareaRef.current));
  };

  const handleAutoFormat = () => {
    if (!rawBody.trim()) return;
    const formatted = formatDiaryBodyStructured(rawBody, titleInput, subtitleInput);
    if (!titleInput.trim() && formatted.title) setTitleInput(formatted.title);
    if (!subtitleInput.trim() && formatted.subtitle) setSubtitleInput(formatted.subtitle);
    setRawBody(formatted.body);
    onToast(tr('Maandishi yamepangwa kisomi kwa muundo safi!', 'Text auto-formatted cleanly!'));
  };

  const handleOpenTableBuilder = () => {
    setShowPreview(false);
    const el = bodyTextareaRef.current;
    const start = el?.selectionStart ?? rawBody.length;
    const end = el?.selectionEnd ?? rawBody.length;
    setTableBuilderState({
      isOpen: true,
      selectedText: rawBody.slice(start, end),
      replaceRange: { start, end },
    });
  };

  const handleInsertMarkdownTable = (mdTable: string) => {
    const range = tableBuilderState?.replaceRange || {
      start: rawBody.length,
      end: rawBody.length,
    };
    const before = rawBody.slice(0, range.start);
    const after = rawBody.slice(range.end);
    const sepBefore = before && !before.endsWith('\n') ? '\n' : '';
    const sepAfter = after && !after.startsWith('\n') ? '\n' : '';
    setRawBody(`${before}${sepBefore}${mdTable.trim()}${sepAfter}${after}`);
    setTableBuilderState(null);
    onToast(tr('Jedwali limechomekwa!', 'Table inserted!'));
  };

  // Upload Handlers
  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || uploadingMediaType) return;
    const fileArr = Array.from(files).slice(0, 8);
    setUploadingMediaType('image');
    setUploadPercent(10);
    try {
      const uploaded: DiaryAttachment[] = [];
      for (let i = 0; i < fileArr.length; i++) {
        const f = fileArr[i];
        const prepared = await prepareSharedImageFile(f);
        const url = await uploadImageToCloudinaryWithProgress(prepared, (pct) => {
          const overall = Math.round(((i + pct / 100) / fileArr.length) * 100);
          setUploadPercent(overall);
        });
        uploaded.push({
          id: `img_${Date.now()}_${i}`,
          type: 'image',
          url,
          name: (f.name || `photo-${i + 1}.jpg`).slice(0, 140),
          mimeType: prepared.type || 'image/jpeg',
          size: prepared.size || f.size,
        });
      }
      setAttachments((prev) => [...prev, ...uploaded].slice(0, 25));
      onToast(
        tr(
          `Picha ${uploaded.length} zimeambatanishwa!`,
          `${uploaded.length} photo(s) attached!`
        )
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kupakia picha.', 'Failed to upload photo.'),
        'error'
      );
    } finally {
      setUploadingMediaType(null);
      setUploadPercent(0);
    }
  };

  const handleVideoUpload = async (file: File | undefined) => {
    if (!file || uploadingMediaType) return;
    setUploadingMediaType('video');
    setUploadPercent(5);
    try {
      const res = await uploadVideoToCloudinary(file, (pct) => setUploadPercent(pct));
      const newAtt: DiaryAttachment = {
        id: `vid_${Date.now()}`,
        type: 'video',
        url: res.secureUrl,
        thumbnailUrl: res.thumbnailUrl || undefined,
        durationSec: res.durationSec || undefined,
        name: (file.name || 'video.mp4').slice(0, 140),
        mimeType: file.type || 'video/mp4',
        size: file.size,
      };
      setAttachments((prev) => [...prev, newAtt].slice(0, 25));
      onToast(tr('Video imeambatanishwa vizuri!', 'Video attached successfully!'));
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kupakia video.', 'Failed to upload video.'),
        'error'
      );
    } finally {
      setUploadingMediaType(null);
      setUploadPercent(0);
    }
  };

  const handleDocumentUpload = async (file: File | undefined) => {
    if (!file || uploadingMediaType) return;
    setUploadingMediaType('document');
    setUploadPercent(25);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const [uploaded, extractedPdfText] = await Promise.all([
        uploadChatFileToCloudinary(file),
        isPdf ? extractPlainTextFromPdfFile(file) : Promise.resolve(''),
      ]);
      setUploadPercent(100);
      const newAtt: DiaryAttachment = {
        id: `doc_${Date.now()}`,
        type: uploaded.attachmentType === 'image' ? 'image' : 'document',
        url: uploaded.url,
        name: uploaded.fileName,
        mimeType: uploaded.mimeType,
        size: uploaded.fileSize,
      };
      setAttachments((prev) => [...prev, newAtt].slice(0, 25));
      if (!titleInput.trim()) {
        setTitleInput(
          uploaded.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 140)
        );
      }
      if (!rawBody.trim() && extractedPdfText.trim().length >= 15) {
        setRawBody(extractedPdfText);
      }
      onToast(
        tr(
          `Faili "${uploaded.fileName}" limeambatanishwa!`,
          `File "${uploaded.fileName}" attached!`
        )
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kupakia faili.', 'Failed to upload file.'),
        'error'
      );
    } finally {
      setUploadingMediaType(null);
      setUploadPercent(0);
    }
  };

  const handleImportTextFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (ext === 'pdf' || file.type === 'application/pdf') {
        const text = await extractPlainTextFromPdfFile(file);
        openNewComposer('notes');
        setTitleInput(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
        setRawBody(text || '');
        onToast(tr('Maandishi ya PDF yameingizwa tayari kuhaririwa.', 'PDF text imported into draft.'));
        return;
      }
      const imported = await parseImportedTextOrMarkdownFile(file);
      openNewComposer(imported.category);
      setTitleInput(imported.title);
      setFolderInput(imported.folderName);
      setEntryDateInput(imported.entryDate);
      setRawBody(imported.body);
      onToast(tr(`Faili "${file.name}" limeingizwa!`, `File "${file.name}" imported!`));
    } catch {
      onToast(tr('Imeshindwa kusoma faili hilo.', 'Could not read that file.'), 'error');
    }
  };

  const handleInsertAttachmentInline = (att: DiaryAttachment) => {
    if (att.type !== 'image' && att.type !== 'video') return;
    const token =
      att.type === 'video'
        ? `@[video|${att.name}](${att.url})`
        : `![${att.name}](${att.url})`;
    setRawBody((prev) => (prev.trim() ? `${prev.trim()}\n\n${token}\n\n` : `${token}\n\n`));
    setShowPreview(false);
    onToast(tr('Imewekwa ndani ya maandishi!', 'Inserted inline into text!'));
  };

  const handleAddChecklistItem = () => {
    const clean = newChecklistText.trim();
    if (!clean) return;
    if (checklist.length >= 40) {
      onToast(tr('Upeo wa vipengele 40 umefikiwa.', 'Maximum 40 checklist items.'), 'error');
      return;
    }
    setChecklist((prev) => [
      ...prev,
      { id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text: clean, done: false },
    ]);
    setNewChecklistText('');
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSuspended || saving || uploadingMediaType) return;

    const cleanTitle = titleInput.trim();
    if (!cleanTitle) {
      onToast(tr('Tafadhali weka kichwa cha kumbukumbu.', 'Please enter a title.'), 'error');
      return;
    }
    if (!rawBody.trim() && attachments.length === 0 && checklist.length === 0) {
      onToast(
        tr('Andika maudhui, orodha, au ambatanisha faili/media.', 'Add text, checklist, or an attachment.'),
        'error'
      );
      return;
    }

    const parsedTags = tagsInput
      .split(/[,#\s]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    const payload = {
      title: cleanTitle,
      subtitle: subtitleInput.trim(),
      category: categoryInput,
      folderName: folderInput.trim() || getCategoryMeta(categoryInput).defaultFolderSw,
      fileName:
        fileNameInput.trim() || buildDiaryFileSlug(cleanTitle, entryDateInput),
      body: rawBody,
      mood: moodInput,
      entryDate: entryDateInput,
      location: locationInput.trim(),
      speakerOrChair: speakerInput.trim(),
      scriptureOrRef: refInput.trim(),
      tags: parsedTags,
      attachments,
      checklist,
      isPinned: pinEntryFlag,
      isFavorite: favoriteFlag,
      isArchived: false,
    };

    setSaving(true);
    try {
      if (editingEntryId) {
        await updateDiaryEntry(user.uid, editingEntryId, payload);
        onToast(tr('Kumbukumbu yako imesasishwa!', 'Diary entry updated!'));
        setSelectedEntryId(editingEntryId);
        resetComposer();
      } else {
        const createdId = await createDiaryEntry(user.uid, payload);
        if (draftKey) {
          try {
            window.localStorage.removeItem(draftKey);
          } catch {
            // ignore
          }
        }
        onToast(tr('Imehifadhiwa salama kwenye My Private Diary!', 'Saved safely to My Private Diary!'));
        resetComposer();
        setSelectedEntryId(createdId);
      }
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kuhifadhi.', 'Failed to save entry.'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleReaderChecklist = async (entry: DiaryEntry, itemId: string) => {
    if (!user) return;
    const nextList = entry.checklist.map((c) =>
      c.id === itemId ? { ...c, done: !c.done } : c
    );
    try {
      await patchDiaryEntryFlags(user.uid, entry.id, { checklist: nextList });
    } catch {
      onToast(tr('Imeshindwa kusasisha orodha.', 'Failed to update checklist.'), 'error');
    }
  };

  const handleDeleteEntry = (entry: DiaryEntry) => {
    if (!user) return;
    setPendingDeleteEntry(entry);
  };

  const executeDeleteEntry = async (entry: DiaryEntry) => {
    if (!user || deletingEntryId) return;
    setDeletingEntryId(entry.id);
    try {
      await deleteDiaryEntry(user.uid, entry.id);
      if (selectedEntryId === entry.id) setSelectedEntryId(null);
      setPendingDeleteEntry(null);
      onToast(tr('Faili limefutwa kabisa.', 'Entry permanently deleted.'));
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kufuta faili.', 'Failed to delete entry.'),
        'error'
      );
    } finally {
      setDeletingEntryId(null);
    }
  };

  const handleCopyEntryText = async (entry: DiaryEntry) => {
    try {
      const fullText = `${entry.title}\n${entry.subtitle ? `${entry.subtitle}\n` : ''}Date: ${entry.entryDate} · Folder: ${entry.folderName}\n\n${entry.body}`;
      await navigator.clipboard.writeText(fullText);
      setCopiedId(entry.id);
      onToast(tr('Maandishi yamenakiliwa!', 'Copied to clipboard!'));
      window.setTimeout(() => setCopiedId((curr) => (curr === entry.id ? null : curr)), 2000);
    } catch {
      onToast(tr('Imeshindwa kunakili.', 'Failed to copy.'), 'error');
    }
  };

  const handleCopyAllCode = async (body: string) => {
    const blocks = extractAllCodeBlocksFromNote(body);
    if (blocks.length === 0) return;
    try {
      await navigator.clipboard.writeText(blocks.join('\n\n'));
      onToast(tr('Code zote zimenakiliwa!', 'All code blocks copied!'));
    } catch {
      onToast(tr('Imeshindwa kunakili code.', 'Failed to copy code.'), 'error');
    }
  };

  const handleExportPdf = async (entry: DiaryEntry, overrideCfg?: DiaryExportHeaderConfig) => {
    setDownloadingKey(`pdf_${entry.id}`);
    setSaveFileMenuOpen(false);
    try {
      await downloadDiaryEntryAsPdf(entry, userDisplayName, overrideCfg ?? diaryHeaderConfig);
      onToast(tr('PDF imepakuliwa kwenye kifaa chako!', 'PDF saved to device!'));
    } catch {
      onToast(tr('Imeshindwa kutengeneza PDF.', 'Failed to export PDF.'), 'error');
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleUnlockPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !storedPinHash) return;
    const attempt = hashDiaryPin(uid, pinEntryInput.trim());
    if (attempt === storedPinHash) {
      setIsUnlocked(true);
      setPinEntryInput('');
      onToast(tr('My Private Diary imefunguliwa!', 'My Private Diary unlocked!'));
    } else {
      onToast(tr('PIN si sahihi. Jaribu tena.', 'Incorrect PIN. Try again.'), 'error');
    }
  };

  const handleSaveNewPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !pinStorageKey) return;
    const p1 = newPinInput.trim();
    const p2 = confirmPinInput.trim();
    if (!/^\d{4,6}$/.test(p1)) {
      onToast(tr('Weka tarakimu 4 hadi 6 pekee (mfano: 1234).', 'Enter 4 to 6 digits only.'), 'error');
      return;
    }
    if (p1 !== p2) {
      onToast(tr('PIN mbili hazilingani.', 'PINs do not match.'), 'error');
      return;
    }
    const hashed = hashDiaryPin(uid, p1);
    window.localStorage.setItem(pinStorageKey, hashed);
    setStoredPinHash(hashed);
    setNewPinInput('');
    setConfirmPinInput('');
    setPinModalOpen(false);
    onToast(tr('Kufuli ya PIN imewashwa!', 'Diary PIN Lock enabled!'));
  };

  const handleRemovePin = () => {
    if (!pinStorageKey) return;
    window.localStorage.removeItem(pinStorageKey);
    setStoredPinHash('');
    setIsUnlocked(true);
    setPinModalOpen(false);
    onToast(tr('PIN imeondolewa.', 'Diary PIN lock removed.'));
  };

  // 1. Modern Portal Auth Gate (Matches Main Login Experience)
  if (!user) {
    return (
      <div className="bg-login-doodle-portal flex h-full w-full flex-col items-center justify-center overflow-y-auto px-3 py-6 sm:px-6">
        <section className="relative my-auto w-full max-w-[440px] overflow-hidden rounded-xl border border-slate-200/90 bg-white text-slate-900 shadow-[0_14px_38px_rgba(15,23,42,0.14)]">
          {/* Switch-on Volumetric Torch Spotlight Beam IN FRONT */}
          <div
            key="diary-auth-torch"
            aria-hidden="true"
            className="animate-malosha-torch-switch-on pointer-events-none absolute inset-x-0 top-[116px] bottom-0 z-20 overflow-hidden"
          >
            <div
              className="animate-malosha-torch-beam absolute inset-0"
              style={{
                clipPath: 'polygon(41% 0%, 59% 0%, 100% 100%, 0% 100%)',
                background:
                  'linear-gradient(180deg, rgba(251,191,36,0.30) 0%, rgba(56,189,248,0.18) 32%, rgba(251,191,36,0.12) 68%, rgba(56,189,248,0.09) 100%)',
              }}
            />
            <div
              className="animate-malosha-torch-beam absolute inset-0"
              style={{
                clipPath: 'polygon(46% 0%, 54% 0%, 82% 100%, 18% 100%)',
                background:
                  'linear-gradient(180deg, rgba(255,255,255,0.40) 0%, rgba(253,230,138,0.22) 34%, rgba(186,230,253,0.12) 72%, rgba(251,191,36,0.08) 100%)',
              }}
            />
          </div>

          <div className="relative z-10 px-6 pt-7 pb-6 text-center sm:px-8">
            <div className="mx-auto flex flex-col items-center">
              <div className="flex h-[80px] w-full items-center justify-center">
                <div className="animate-malosha-login-logo-morph flex h-[80px] w-[80px] items-center justify-center overflow-hidden bg-gradient-to-br from-[#075E54] via-[#0B3534] to-[#0E2640] p-1.5 shadow-sm ring-2 ring-amber-400/75">
                  <img
                    src="/icon.svg"
                    alt="MALOSHA FORUMS"
                    className="h-full w-full rounded-[inherit] bg-white object-cover"
                  />
                </div>
              </div>

              <div aria-hidden="true" className="relative mt-1.5 flex flex-col items-center">
                <div className="flex h-2.5 w-16 items-center justify-center rounded-full border border-slate-700/80 bg-gradient-to-r from-slate-900 via-slate-700 to-slate-900 px-1.5 shadow-xs">
                  <span className="animate-malosha-torch-led-ignition h-1 w-10 rounded-full bg-gradient-to-r from-amber-300 via-white to-sky-300 shadow-[0_0_12px_3px_rgba(245,158,11,0.85)]" />
                </div>
              </div>

              <h2 className="mt-3 text-[20px] font-black uppercase leading-tight">
                <span className="animate-malosha-brand-motion-colors">MALOSHA FORUMS</span>
              </h2>
              <p className="mt-1 text-xs font-semibold text-slate-600">
                {tr('My Private Diary · Daftari la Siri', 'My Private Diary')}
              </p>
              <p className="mt-2 max-w-[300px] text-xs leading-relaxed text-slate-500">
                {tr(
                  'Hifadhi notes zako binafsi, vikao, picha, video na nyaraka kwa usalama. Ingia kwenye akaunti yako kuanza.',
                  'Securely store your private notes, meetings, media, and documents. Sign in to open.'
                )}
              </p>
            </div>

            <div className="mt-5 space-y-2.5">
              {onSignIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="flex h-[42px] w-full items-center justify-center gap-2 rounded-[4px] bg-[#009CE6] px-4 text-sm font-semibold text-white shadow-xs transition-all hover:brightness-95 active:scale-[0.99]"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>{tr('Ingia / Fungua Diary', 'Sign In to Open Diary')}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex h-[38px] w-full items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0E2640] transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Rudi Nyuma', 'Go Back')}</span>
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }

  const focusPinInputSafe = (el: HTMLInputElement | null) => {
    if (!el) return;
    window.setTimeout(() => {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      } catch {
        // Ignore older browsers
      }
    }, 180);
  };

  // Modern Inline Portal PIN Setup / Unlock Screen (Replaces Heavy Dark Hardcover Popup)
  if (!storedPinHash || !isUnlocked) {
    const isSetupMode = !storedPinHash;
    const handleExitDiaryLock = () => {
      setPinEntryInput('');
      setNewPinInput('');
      setConfirmPinInput('');
      setShowPinEntry(false);
      setShowNewPin(false);
      setShowConfirmPin(false);
      onBack?.();
    };

    return (
      <div className="bg-login-doodle-portal flex h-full w-full flex-col items-center justify-center overflow-y-auto overscroll-y-contain px-3 py-6 sm:px-6">
        <section
          aria-label={
            isSetupMode
              ? tr('Weka Ulinzi wa Dayari', 'Set Diary Security PIN')
              : tr('Fungua Dayari kwa PIN', 'Unlock Diary with PIN')
          }
          className="relative my-auto w-full max-w-[440px] overflow-hidden rounded-xl border border-slate-200/90 bg-white text-slate-900 shadow-[0_14px_38px_rgba(15,23,42,0.14)]"
        >
          {/* Switch-on Volumetric Torch Spotlight Beam IN FRONT */}
          <div
            key={isSetupMode ? 'diary-pin-setup-torch' : 'diary-pin-unlock-torch'}
            aria-hidden="true"
            className="animate-malosha-torch-switch-on pointer-events-none absolute inset-x-0 top-[116px] bottom-0 z-20 overflow-hidden"
          >
            <div
              className="animate-malosha-torch-beam absolute inset-0"
              style={{
                clipPath: 'polygon(41% 0%, 59% 0%, 100% 100%, 0% 100%)',
                background:
                  'linear-gradient(180deg, rgba(251,191,36,0.30) 0%, rgba(56,189,248,0.18) 32%, rgba(251,191,36,0.12) 68%, rgba(56,189,248,0.09) 100%)',
              }}
            />
            <div
              className="animate-malosha-torch-beam absolute inset-0"
              style={{
                clipPath: 'polygon(46% 0%, 54% 0%, 82% 100%, 18% 100%)',
                background:
                  'linear-gradient(180deg, rgba(255,255,255,0.40) 0%, rgba(253,230,138,0.22) 34%, rgba(186,230,253,0.12) 72%, rgba(251,191,36,0.08) 100%)',
              }}
            />
            <div
              className="absolute inset-x-0 bottom-0 h-14"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 100%, rgba(251,191,36,0.20) 0%, rgba(56,189,248,0.10) 45%, transparent 75%)',
              }}
            />
          </div>

          <div className="relative z-10 px-6 pt-6 pb-6 sm:px-8">
            <div className="mx-auto flex flex-col items-center text-center">
              <div className="flex h-[80px] w-full items-center justify-center">
                <div className="animate-malosha-login-logo-morph flex h-[80px] w-[80px] items-center justify-center overflow-hidden bg-gradient-to-br from-[#075E54] via-[#0B3534] to-[#0E2640] p-1.5 shadow-sm ring-2 ring-amber-400/75">
                  <img
                    src="/icon.svg"
                    alt="MALOSHA FORUMS"
                    className="h-full w-full rounded-[inherit] bg-white object-cover"
                  />
                </div>
              </div>

              <div aria-hidden="true" className="relative mt-1.5 flex flex-col items-center">
                <div className="flex h-2.5 w-16 items-center justify-center rounded-full border border-slate-700/80 bg-gradient-to-r from-slate-900 via-slate-700 to-slate-900 px-1.5 shadow-xs">
                  <span className="animate-malosha-torch-led-ignition h-1 w-10 rounded-full bg-gradient-to-r from-amber-300 via-white to-sky-300 shadow-[0_0_12px_3px_rgba(245,158,11,0.85)]" />
                </div>
              </div>

              <h2 className="mt-3 text-[20px] font-black uppercase leading-tight">
                <span className="animate-malosha-brand-motion-colors">
                  {isSetupMode ? tr('ULINZI WA DIARY', 'DIARY SECURITY') : 'MY PRIVATE DIARY'}
                </span>
              </h2>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
                {isSetupMode
                  ? tr(
                      'Weka PIN ya tarakimu 4 hadi 6 kulinda kumbukumbu zako binafsi.',
                      'Set a 4–6 digit PIN to protect your private records.'
                    )
                  : tr(
                      'Ingiza PIN yako ya siri kufungua kurasa zako za faragha.',
                      'Enter your secret PIN to unlock your private diary.'
                    )}
              </p>
            </div>

            {isSetupMode ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const p1 = newPinInput.trim();
                  const p2 = confirmPinInput.trim();
                  if (!/^\d{4,6}$/.test(p1)) {
                    onToast(
                      tr('PIN lazima iwe tarakimu 4 hadi 6 pekee.', 'PIN must be 4 to 6 digits only.'),
                      'error'
                    );
                    return;
                  }
                  if (p1 !== p2) {
                    onToast(
                      tr('PIN ulizoingiza hazilingani. Jaribu tena.', 'PINs do not match. Try again.'),
                      'error'
                    );
                    return;
                  }
                  const hashed = hashDiaryPin(uid, p1);
                  window.localStorage.setItem(pinStorageKey, hashed);
                  setStoredPinHash(hashed);
                  setNewPinInput('');
                  setConfirmPinInput('');
                  setIsUnlocked(true);
                  onToast(tr('Dayari imelindwa kwa mafanikio!', 'Diary secured successfully!'));
                }}
                className="mt-5 space-y-3"
              >
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type={showNewPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="\d{4,6}"
                    maxLength={6}
                    required
                    value={newPinInput}
                    onFocus={(e) => focusPinInputSafe(e.currentTarget)}
                    onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder={tr('Weka PIN Mpya (tarakimu 4–6)', 'New PIN (4–6 digits)')}
                    className="h-[42px] w-full rounded-[4px] border border-slate-300 bg-white pr-10 pl-9 text-sm font-semibold tracking-widest text-slate-800 placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#009CE6] focus:ring-1 focus:ring-[#009CE6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPin((p) => !p)}
                    aria-label={showNewPin ? tr('Ficha PIN', 'Hide PIN') : tr('Onyesha PIN', 'Show PIN')}
                    className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-700"
                  >
                    {showNewPin ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>

                <div className="relative">
                  <ShieldCheck
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type={showConfirmPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="\d{4,6}"
                    maxLength={6}
                    required
                    value={confirmPinInput}
                    onFocus={(e) => focusPinInputSafe(e.currentTarget)}
                    onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder={tr('Thibitisha PIN', 'Confirm PIN')}
                    className="h-[42px] w-full rounded-[4px] border border-slate-300 bg-white pr-10 pl-9 text-sm font-semibold tracking-widest text-slate-800 placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#009CE6] focus:ring-1 focus:ring-[#009CE6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPin((p) => !p)}
                    aria-label={showConfirmPin ? tr('Ficha PIN', 'Hide PIN') : tr('Onyesha PIN', 'Show PIN')}
                    className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-700"
                  >
                    {showConfirmPin ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>

                <button
                  type="submit"
                  className="flex h-[42px] w-full items-center justify-center gap-2 rounded-[4px] bg-[#009CE6] px-4 text-sm font-semibold text-white shadow-xs transition-all hover:brightness-95 active:scale-[0.99]"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>{tr('Weka Ulinzi & Fungua', 'Secure & Open')}</span>
                </button>
                {onBack && (
                  <button
                    type="button"
                    onClick={handleExitDiaryLock}
                    className="inline-flex h-[38px] w-full items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0E2640] transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Sitaki Sasa — Rudi Nyuma', 'Cancel — Go Back')}</span>
                  </button>
                )}
              </form>
            ) : (
              <form onSubmit={handleUnlockPin} className="mt-5 space-y-3">
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type={showPinEntry ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="\d{4,6}"
                    maxLength={6}
                    autoFocus
                    required
                    value={pinEntryInput}
                    onFocus={(e) => focusPinInputSafe(e.currentTarget)}
                    onChange={(e) => setPinEntryInput(e.target.value.replace(/\D/g, ''))}
                    placeholder={tr('Ingiza PIN ya Diary', 'Enter Diary PIN')}
                    className="h-[42px] w-full rounded-[4px] border border-slate-300 bg-white pr-10 pl-9 text-center font-mono text-base font-bold tracking-[0.35em] text-slate-800 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#009CE6] focus:ring-1 focus:ring-[#009CE6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPinEntry((p) => !p)}
                    aria-label={showPinEntry ? tr('Ficha PIN', 'Hide PIN') : tr('Onyesha PIN', 'Show PIN')}
                    className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-700"
                  >
                    {showPinEntry ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>

                <button
                  type="submit"
                  className="flex h-[42px] w-full items-center justify-center gap-2 rounded-[4px] bg-[#009CE6] px-4 text-sm font-semibold text-white shadow-xs transition-all hover:brightness-95 active:scale-[0.99]"
                >
                  <Unlock className="h-4 w-4" aria-hidden="true" />
                  <span>{tr('Fungua Diary', 'Unlock Diary')}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                {onBack && (
                  <button
                    type="button"
                    onClick={handleExitDiaryLock}
                    className="inline-flex h-[38px] w-full items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0E2640] transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Rudi Nyuma', 'Go Back')}</span>
                  </button>
                )}
              </form>
            )}
          </div>
        </section>
      </div>
    );
  }

  const fontSizeClass =
    fontStep === 'sm'
      ? 'text-[14px]'
      : fontStep === 'lg'
        ? 'text-[18px]'
        : 'text-[16px]';

  if (tableBuilderState?.isOpen) {
    return (
      <MchartTableBuilderModal
        inline
        isOpen={tableBuilderState.isOpen}
        onClose={() => setTableBuilderState(null)}
        initialSelectedText={tableBuilderState.selectedText}
        onInsertTable={handleInsertMarkdownTable}
      />
    );
  }

  if (headerEditorOpen) {
    return (
      <ExportHeaderEditorModal
        inline
        open={headerEditorOpen}
        mode="diary"
        initialConfig={diaryHeaderConfig}
        ownerDisplayName={userDisplayName}
        hasPendingDownload={Boolean(pendingDownloadAction)}
        onClose={() => {
          setHeaderEditorOpen(false);
          setPendingDownloadAction(null);
        }}
        onSave={(nextCfg) => {
          saveDiaryExportHeaderConfig(nextCfg);
          setDiaryHeaderConfig(nextCfg);
          setHeaderEditorOpen(false);
          setPendingDownloadAction(null);
          onToast(tr('Mpangilio wa Header ya Dayari umehifadhiwa!', 'Diary export header saved!'));
        }}
        onSaveAndDownload={(nextCfg) => {
          saveDiaryExportHeaderConfig(nextCfg);
          setDiaryHeaderConfig(nextCfg);
          const pending = pendingDownloadAction;
          setHeaderEditorOpen(false);
          setPendingDownloadAction(null);
          if (pending) {
            if (pending.type === 'word') {
              downloadDiaryEntryAsWordDoc(pending.entry, userDisplayName, nextCfg);
              onToast(tr('Word (.doc) yenye header yako imepakuliwa!', 'Word (.doc) saved with custom header!'));
            } else if (pending.type === 'md') {
              downloadDiaryEntryAsMarkdown(pending.entry, nextCfg);
              onToast(tr('Markdown (.md) imepakuliwa!', 'Markdown (.md) saved!'));
            } else if (pending.type === 'txt') {
              downloadDiaryEntryAsText(pending.entry, nextCfg);
              onToast(tr('Text (.txt) imepakuliwa!', 'Text file (.txt) saved!'));
            } else {
              void handleExportPdf(pending.entry, nextCfg);
            }
          }
        }}
      />
    );
  }

  const pinSettingsModalOverlay = pinModalOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('Badilisha PIN ya Dayari', 'Diary PIN Settings')}
      onClick={() => setPinModalOpen(false)}
      className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto overscroll-contain bg-black/65 p-4 pt-6 pb-[max(20rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:items-center sm:pt-4 sm:pb-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative my-auto w-full max-w-sm overflow-hidden rounded-3xl border-2 border-[#D4AF37]/80 bg-gradient-to-br from-[#0B2239] via-[#0B3534] to-[#074E45] p-6 pl-8 text-white shadow-2xl"
      >
        <div
          className="absolute top-0 bottom-0 left-0 w-3.5 border-r border-dashed border-[#D4AF37]/40 bg-[#061624]"
          aria-hidden="true"
        />
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#FBBF24]" aria-hidden="true" />
            <h3 className="font-serif text-lg font-bold text-white">
              {tr('Mipangilio ya PIN ya Dayari', 'Diary PIN Lock')}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setPinModalOpen(false)}
            aria-label={tr('Funga', 'Close')}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-200">
          {tr(
            'Weka au badilisha PIN ya siri (tarakimu 4–6) kulinda kurasa za daftari lako.',
            'Set or update a 4–6 digit PIN to seal My Private Diary.'
          )}
        </p>

        <form onSubmit={handleSaveNewPin} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-amber-200">
              {tr('PIN Mpya (tarakimu 4–6)', 'New PIN (4–6 digits)')}
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPinInput}
              onFocus={(e) => focusPinInputSafe(e.currentTarget)}
              onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="• • • •"
              className="w-full rounded-xl border border-white/30 bg-white/95 px-3 py-2.5 text-center font-mono text-lg font-extrabold tracking-[0.45em] text-slate-900 focus:border-[#FBBF24] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-amber-200">
              {tr('Rudia PIN', 'Confirm PIN')}
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmPinInput}
              onFocus={(e) => focusPinInputSafe(e.currentTarget)}
              onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="• • • •"
              className="w-full rounded-xl border border-white/30 bg-white/95 px-3 py-2.5 text-center font-mono text-lg font-extrabold tracking-[0.45em] text-slate-900 focus:border-[#FBBF24] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {storedPinHash ? (
              <button
                type="button"
                onClick={handleRemovePin}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-rose-300/40 bg-rose-500/20 px-3 text-xs font-bold text-rose-100 hover:bg-rose-500/35"
              >
                <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr('Ondoa PIN', 'Remove PIN')}</span>
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D97706] px-4 text-xs font-extrabold text-white shadow-md hover:bg-[#B45309]"
            >
              <Check className="h-4 w-4 text-white" aria-hidden="true" />
              <span>{tr('Hifadhi PIN', 'Save PIN')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  if (lightboxPhoto) {
    return (
      <div className="flex h-full flex-col overflow-hidden bg-slate-950 text-white">
        <div className="flex shrink-0 items-center justify-between gap-2 bg-[#0E2640] px-3 py-2.5 text-white">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label={tr('Rudi', 'Back')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 text-xs font-bold text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Rudi', 'Back')}</span>
            </button>
            <p className="truncate text-xs font-bold sm:text-sm">{lightboxPhoto.name}</p>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center p-4">
          <img
            src={lightboxPhoto.url}
            alt={lightboxPhoto.name}
            className="max-h-full max-w-full rounded-xl object-contain"
          />
        </div>
      </div>
    );
  }

  if (activePdfDoc) {
    return (
      <div className="flex h-full flex-col overflow-hidden bg-white">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-[#075E54] px-3 py-2.5 text-white sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setActivePdfDoc(null)}
              aria-label={tr('Rudi', 'Back')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 text-xs font-bold text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Rudi', 'Back')}</span>
            </button>
            <span className="truncate text-xs font-bold sm:text-sm">{activePdfDoc.name}</span>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 sm:px-5">
          <MobilePdfNoteReader
            pdfUrl={activePdfDoc.url}
            fileName={activePdfDoc.name}
            onDownload={() =>
              void downloadChatAttachmentFile(
                activePdfDoc.url,
                activePdfDoc.name,
                'application/pdf'
              )
            }
          />
        </div>
      </div>
    );
  }

  // 3. COMPOSER / RULED NOTEBOOK EDITOR VIEW
  if (composerOpen) {
    const activeCatMeta = getCategoryMeta(categoryInput);
    const wordTotal = countDiaryWords(rawBody);
    const readMins = Math.max(1, Math.ceil(wordTotal / 180));

    return (
      <div className="flex h-full flex-col overflow-hidden bg-[#F1ECE1]">
        <input
          ref={photoUploadRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => {
            void handlePhotoUpload(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
        <input
          ref={videoUploadRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/3gpp,video/x-matroska,.mp4,.mov,.m4v,.webm,.3gp"
          onChange={(e) => {
            void handleVideoUpload(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="hidden"
        />
        <input
          ref={docUploadRef}
          type="file"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
          onChange={(e) => {
            void handleDocumentUpload(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="hidden"
        />

        {/* Composer Sticky Top Masthead */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#D4AF37]/60 bg-[#0E2640] px-3.5 py-2.5 text-white sm:px-5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={resetComposer}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span className="whitespace-nowrap">{tr('Rudi', 'Back')}</span>
            </button>
            <div>
              <h2 className="flex items-center gap-1.5 font-serif text-sm font-bold text-white sm:text-base">
                <Lock className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
                <span>
                  {editingEntryId
                    ? tr('Hariri Ukurasa · My Private Diary', 'Edit Page · My Private Diary')
                    : tr('Ukurasa Mpya · My Private Diary', 'New Page · My Private Diary')}
                </span>
              </h2>
              <p className="text-[11px] text-slate-300 tabular-nums">
                {tr(
                  `Maneno ${wordTotal} · Dakika ${readMins} · Faili linafungwa kwako pekee`,
                  `${wordTotal} words · ${readMins} min read · Sealed for you only`
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                showPreview
                  ? 'border-[#FBBF24] bg-[#FBBF24] text-[#0E2640]'
                  : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showPreview ? tr('Endelea Kuandika', 'Edit Page') : tr('Hakiki Ukurasa', 'Preview Slide')}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Ruled Notebook Composer */}
        <form
          onSubmit={(e) => void handleSaveEntry(e)}
          className="flex-1 overflow-y-auto px-3 py-4 sm:px-6"
        >
          <div className="mx-auto max-w-4xl space-y-4 pb-10">
            {/* Quick Notebook Templates */}
            {!editingEntryId && (
              <div className="rounded-xl border border-stone-300 bg-[#FCF9F2] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E2640]">
                    <Sparkles className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                    <span>{tr('Violezo vya Daftari:', 'Notebook Templates:')}</span>
                  </span>
                  {DIARY_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 transition-colors hover:border-[#075E54] hover:bg-[#075E54] hover:text-white"
                    >
                      {renderCategoryIcon(tpl.category, 'h-3.5 w-3.5')}
                      <span>{tr(tpl.nameSw, tpl.nameEn)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Page Metadata Card */}
            <div className="space-y-3 rounded-xl border border-stone-300 bg-white p-4 shadow-2xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-8">
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Kichwa Kikuu cha Ukurasa *', 'Entry Title *')}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder={tr(
                      'Mfano: Kumbukumbu za Kikao / Maombi ya Asubuhi / Somo la Imani',
                      'e.g. Board Meeting Minutes / Morning Prayer / Sunday Sermon'
                    )}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 bg-[#FCF9F2] px-3 py-2 font-serif text-sm font-bold text-[#0E2640] focus:border-[#075E54] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Sehemu ya Dayari (Section)', 'Diary Section')}
                  </label>
                  <select
                    value={categoryInput}
                    onChange={(e) => {
                      const nextCat = e.target.value as DiaryCategory;
                      const prevDefault = getCategoryMeta(categoryInput).defaultFolderSw;
                      setCategoryInput(nextCat);
                      if (!folderInput.trim() || folderInput === prevDefault) {
                        setFolderInput(getCategoryMeta(nextCat).defaultFolderSw);
                      }
                    }}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-stone-300 bg-[#FCF9F2] px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
                  >
                    {DIARY_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {tr(c.sw, c.en)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Kichwa Kidogo / Muhtasari (hiari)', 'Subtitle / Summary (optional)')}
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={subtitleInput}
                    onChange={(e) => setSubtitleInput(e.target.value)}
                    placeholder={tr('Maelezo mafupi ya ukurasa huu...', 'Short summary...')}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-stone-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Tarehe', 'Date')}
                  </label>
                  <input
                    type="date"
                    value={entryDateInput}
                    onChange={(e) => setEntryDateInput(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-stone-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Hisia / Hali (Mood)', 'Mood')}
                  </label>
                  <select
                    value={moodInput}
                    onChange={(e) => setMoodInput(e.target.value as DiaryMood)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-stone-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
                  >
                    {MOOD_OPTIONS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.emoji} {tr(m.sw, m.en)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-stone-200 pt-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Folda / Jalada la Daftari', 'Notebook Folder')}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    list="diary-folder-suggestions"
                    value={folderInput}
                    onChange={(e) => setFolderInput(e.target.value)}
                    placeholder={tr('Mfano: Vikao 2026', 'e.g. Meetings 2026')}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-stone-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
                  />
                  <datalist id="diary-folder-suggestions">
                    {DIARY_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.defaultFolderSw} />
                    ))}
                    {uniqueFolders.map(([name]) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr(activeCatMeta.speakerLabelSw, activeCatMeta.speakerLabelEn)}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={speakerInput}
                    onChange={(e) => setSpeakerInput(e.target.value)}
                    placeholder={tr('Hiari...', 'Optional...')}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-stone-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr(activeCatMeta.refLabelSw, activeCatMeta.refLabelEn)}
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={refInput}
                    onChange={(e) => setRefInput(e.target.value)}
                    placeholder={tr('Mfano: Yohana 3:16 / Kikao #04', 'Optional reference...')}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-stone-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Mahali (hiari)', 'Location (optional)')}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={locationInput}
                    onChange={(e) => setLocationInput(e.target.value)}
                    placeholder={tr('Mfano: Dar es Salaam / Ukumbi A', 'Optional location...')}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-stone-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700">
                    {tr('Lebo / Tags (tenganisha kwa koma)', 'Tags (comma separated)')}
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder={tr('kikao, bajeti, muhimu', 'meeting, prayer, urgent')}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-stone-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPinEntryFlag((p) => !p)}
                    className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                      pinEntryFlag
                        ? 'border-[#075E54] bg-[#075E54] text-white'
                        : 'border-stone-300 bg-slate-50 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Bandika Juu', 'Pin')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFavoriteFlag((f) => !f)}
                    className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                      favoriteFlag
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-stone-300 bg-slate-50 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Kipendwa', 'Starred')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Ruled Notebook Writing Sheet */}
            <div className="rounded-xl border border-stone-300 bg-white p-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                <label
                  htmlFor="diary-body-textarea"
                  className="text-xs font-bold text-[#0E2640]"
                >
                  {tr(
                    'Ukurasa wa Kuandikia (Andika @@ kwa Jedwali, @ kwa Picha/Video)',
                    'Notebook Page (Type @@ for Table, @ for Inline Photo/Video)'
                  )}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMAiHelperOpen((p) => !p)}
                    aria-pressed={mAiHelperOpen}
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                      mAiHelperOpen
                        ? 'border-[#075E54] bg-[#075E54] text-white'
                        : 'border-emerald-200 bg-emerald-50 text-[#075E54] hover:border-[#075E54]'
                    }`}
                  >
                    <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Msaada wa M-Ai', 'M-Ai Assistant')}</span>
                  </button>
                  <span className="font-mono text-[11px] text-slate-500">
                    {fileNameInput || buildDiaryFileSlug(titleInput, entryDateInput)}
                  </span>
                </div>
              </div>

              {!showPreview && !inlineMediaPicker && (
                <InlineMAiHelperStrip
                  isOpen={mAiHelperOpen}
                  mode="diary"
                  user={user}
                  userDisplayName={userDisplayName}
                  currentTitle={titleInput}
                  currentText={rawBody}
                  categoryHint={categoryInput}
                  onInsertReplace={(text, suggestedTitle) => {
                    setRawBody(text);
                    if (suggestedTitle && !titleInput.trim()) {
                      setTitleInput(suggestedTitle);
                    }
                    bodyTextareaRef.current?.focus();
                  }}
                  onAppend={(text) => {
                    setRawBody((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${text}` : text));
                    bodyTextareaRef.current?.focus();
                  }}
                  onAddChecklistItems={(items) => {
                    const base = Date.now();
                    setChecklist((prev) => [
                      ...prev,
                      ...items.map((text, idx) => ({
                        id: `chk_${base}_${idx}`,
                        text,
                        done: false,
                      })),
                    ]);
                  }}
                  onSignIn={onSignIn}
                  onClose={() => setMAiHelperOpen(false)}
                  onToast={onToast}
                />
              )}

              {inlineMediaPicker ? (
                <div className="mt-2 min-h-[260px] overflow-hidden rounded-xl border border-stone-300">
                  <InlineMediaInsertModal
                    isOpen={Boolean(inlineMediaPicker)}
                    inline
                    onClose={() => setInlineMediaPicker(null)}
                    onToast={onToast}
                    onInsert={(media: InsertedInlineMedia) => {
                      if (!inlineMediaPicker) return;
                      const { nextText, nextCursor } = computeTextAfterInlineMediaInsert(
                        rawBody,
                        inlineMediaPicker.atIndex,
                        inlineMediaPicker.replaceAt,
                        media
                      );
                      setRawBody(nextText);
                      setInlineMediaPicker(null);
                      window.setTimeout(() => {
                        const el = bodyTextareaRef.current;
                        if (el) {
                          el.focus();
                          el.setSelectionRange(nextCursor, nextCursor);
                        }
                      }, 50);
                    }}
                  />
                </div>
              ) : showPreview ? (
                <div
                  style={NOTEBOOK_RULED_PAPER_STYLE}
                  className="relative mt-2 min-h-[300px] rounded-xl border border-stone-300 p-5 sm:pl-12"
                >
                  <div className="pointer-events-none absolute top-0 bottom-0 left-9 hidden w-[1px] bg-rose-300/70 sm:block" aria-hidden="true" />
                  <NoteFormattedRenderer
                    body={rawBody}
                    fontSizeClass={fontSizeClass}
                    previewMode
                    onCopyCodeSuccess={(msg) => onToast(msg)}
                  />
                </div>
              ) : (
                <>
                  <MakalaFormatToolbar
                    selectedWordCount={selectedWordCount}
                    onApplyFormat={handleApplyFormat}
                    onOpenInlineMedia={() => {
                      const el = bodyTextareaRef.current;
                      setInlineMediaPicker({
                        atIndex: el?.selectionStart ?? rawBody.length,
                        replaceAt: false,
                      });
                    }}
                    onAutoFormat={handleAutoFormat}
                    showCodeAction
                    showDividerAction
                    onOpenTableBuilder={handleOpenTableBuilder}
                  />
                  <div className="relative">
                    <div className="pointer-events-none absolute top-0 bottom-0 left-8 hidden w-[1px] bg-rose-300/60 sm:block" aria-hidden="true" />
                    <textarea
                      id="diary-body-textarea"
                      ref={bodyTextareaRef}
                      rows={12}
                      value={rawBody}
                      style={NOTEBOOK_RULED_PAPER_STYLE}
                      onSelect={(e) => syncSelectionStats(e.currentTarget)}
                      onKeyUp={(e) => syncSelectionStats(e.currentTarget)}
                      onMouseUp={(e) => syncSelectionStats(e.currentTarget)}
                      onBlur={() => setSelectedWordCount(0)}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        const cursor = e.target.selectionStart ?? nextVal.length;

                        if (
                          nextVal.length > rawBody.length &&
                          cursor >= 2 &&
                          nextVal.slice(cursor - 2, cursor) === '@@'
                        ) {
                          setInlineMediaPicker(null);
                          setRawBody(nextVal.slice(0, cursor - 2) + nextVal.slice(cursor));
                          setTableBuilderState({
                            isOpen: true,
                            selectedText: '',
                            replaceRange: { start: cursor - 2, end: cursor - 2 },
                          });
                          return;
                        }

                        const wasAtTyped =
                          nextVal.length > rawBody.length &&
                          nextVal.length - rawBody.length <= 2 &&
                          cursor > 0 &&
                          nextVal[cursor - 1] === '@';
                        setRawBody(nextVal);
                        if (wasAtTyped) {
                          setInlineMediaPicker({ atIndex: cursor - 1, replaceAt: true });
                        }
                      }}
                      placeholder={tr(
                        'Andika kumbukumbu, maamuzi ya kikao, maombi, au mahubiri kwenye ukurasa huu...\n\n• Andika @@ kuchomeka jedwali\n• Andika @ kuchomeka picha au video katikati ya maandishi\n• Chagua maneno kuyapa rangi, nukuu, orodha, au code.',
                        'Write your private diary entry, meeting minutes, prayers, or sermon notes...\n\n• Type @@ to insert a table\n• Type @ to embed a photo or video inline\n• Highlight text to format quotes, lists, colors, or headings.'
                      )}
                      className="w-full rounded-b-xl border border-stone-300 px-4 py-3 text-sm leading-[32px] text-slate-900 focus:border-[#075E54] focus:outline-none sm:pl-11"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Media & Document Attachments Manager */}
            <div className="space-y-3 rounded-xl border border-stone-300 bg-white p-4 shadow-2xs">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0E2640]">
                  <Paperclip className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                  <span>
                    {tr(
                      `Ambatanisha Video, Picha, Sauti & Mafaili (${attachments.length}/25)`,
                      `Attach Videos, Photos, Voice & Documents (${attachments.length}/25)`
                    )}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {tr(
                    'Zitafungwa pamoja na faili hili kwa kusoma na kupakua wewe pekee.',
                    'Sealed inside this entry for your private viewing and download.'
                  )}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  disabled={Boolean(uploadingMediaType) || attachments.length >= 25}
                  onClick={() => photoUploadRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs font-bold text-[#075E54] whitespace-nowrap transition-colors hover:bg-emerald-100 disabled:opacity-50"
                >
                  <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tr('Pakia Picha', 'Add Photos')}</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(uploadingMediaType) || attachments.length >= 25}
                  onClick={() => videoUploadRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs font-bold text-rose-800 whitespace-nowrap transition-colors hover:bg-rose-100 disabled:opacity-50"
                >
                  <Film className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tr('Pakia Video', 'Add Video')}</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(uploadingMediaType) || attachments.length >= 25}
                  onClick={() => docUploadRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/80 px-3 py-2 text-xs font-bold text-sky-900 whitespace-nowrap transition-colors hover:bg-sky-100 disabled:opacity-50"
                >
                  <FileUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tr('Pakia Faili / PDF', 'Add File / PDF')}</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(uploadingMediaType) || attachments.length >= 25}
                  onClick={() => setShowVoiceRecorder((v) => !v)}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-50 ${
                    showVoiceRecorder
                      ? 'border-[#075E54] bg-[#075E54] text-white'
                      : 'border-amber-200 bg-amber-50/80 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tr('Rekodi Sauti', 'Voice Note')}</span>
                </button>
              </div>

              {showVoiceRecorder && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                  <VoiceRecorderBar
                    disabled={attachments.length >= 25}
                    onError={(msg) => onToast(msg, 'error')}
                    onVoiceReady={(payload) => {
                      const newAudio: DiaryAttachment = {
                        id: `aud_${Date.now()}`,
                        type: 'audio',
                        url: payload.url,
                        name: payload.fileName,
                        mimeType: payload.mimeType,
                        size: payload.fileSize,
                        durationSec: payload.durationSec,
                      };
                      setAttachments((prev) => [...prev, newAudio].slice(0, 25));
                      setShowVoiceRecorder(false);
                      onToast(tr('Rekodi ya sauti imeambatanishwa!', 'Voice recording attached!'));
                    }}
                  />
                  <span className="text-xs font-medium text-slate-600">
                    {tr(
                      'Gusa kipaza sauti kurekodi maombi, wazo, au dondoo.',
                      'Tap the microphone to record prayers, ideas, or memos.'
                    )}
                  </span>
                </div>
              )}

              {uploadingMediaType && (
                <div className="space-y-1.5 rounded-lg border border-stone-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-[#075E54]">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      {uploadingMediaType === 'video'
                        ? tr('Inapakia video...', 'Uploading video...')
                        : uploadingMediaType === 'image'
                          ? tr('Inapakia picha...', 'Uploading photos...')
                          : tr('Inapakia faili...', 'Uploading file...')}
                    </span>
                    <span className="tabular-nums">{uploadPercent}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-[#075E54] transition-all duration-200"
                      style={{ width: `${Math.max(8, uploadPercent)}%` }}
                    />
                  </div>
                </div>
              )}

              {attachments.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex flex-col gap-2 rounded-lg border border-stone-200 bg-slate-50/70 p-2.5"
                    >
                      {att.type === 'image' && (
                        <img
                          src={optimizeCloudinaryPhotoUrl(att.url)}
                          alt={att.name}
                          className="h-40 w-full rounded bg-white object-contain"
                        />
                      )}
                      {att.type === 'video' && (
                        <video
                          src={optimizeCloudinaryVideoPlaybackUrl(att.url)}
                          poster={att.thumbnailUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="h-44 w-full rounded bg-black object-contain"
                        />
                      )}
                      {att.type === 'audio' && (
                        <VoiceNoteBubble url={att.url} durationSec={att.durationSec} isOwn />
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-slate-900">{att.name}</p>
                          <p className="text-[10px] font-semibold text-slate-500 uppercase">
                            {att.type} {att.size ? `· ${formatBytes(att.size)}` : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {(att.type === 'image' || att.type === 'video') && (
                            <button
                              type="button"
                              onClick={() => handleInsertAttachmentInline(att)}
                              className="rounded border border-emerald-200 bg-white px-2 py-1 text-[10px] font-bold text-[#075E54] hover:bg-emerald-50"
                            >
                              {tr('Weka Ndani', 'Inline')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => prev.filter((x) => x.id !== att.id))
                            }
                            aria-label={tr('Ondoa kiambatanisho', 'Remove attachment')}
                            className="flex h-7 w-7 items-center justify-center rounded bg-white text-red-600 ring-1 ring-slate-200 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Interactive Action Checklist */}
            <div className="space-y-3 rounded-xl border border-stone-300 bg-white p-4 shadow-2xs">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0E2640]">
                <ListChecks className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                <span>
                  {tr(
                    `Orodha ya Utekelezaji / Maombi (${checklist.length}/40)`,
                    `Action Items / Prayer Checklist (${checklist.length}/40)`
                  )}
                </span>
              </h3>

              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={240}
                  value={newChecklistText}
                  onChange={(e) => setNewChecklistText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddChecklistItem();
                    }
                  }}
                  placeholder={tr(
                    'Mfano: Kupiga simu / Kukamilisha bajeti / Ombi maalum...',
                    'e.g. Call supplier / Finalize budget / Prayer item...'
                  )}
                  className="min-h-[38px] flex-1 rounded-lg border border-stone-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddChecklistItem}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#0E2640] px-3.5 text-xs font-bold text-white hover:bg-[#163A5F]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Ongeza', 'Add')}</span>
                </button>
              </div>

              {checklist.length > 0 && (
                <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200 bg-slate-50/50">
                  {checklist.map((item) => (
                    <li key={item.id} className="flex items-center gap-2.5 px-3 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          setChecklist((prev) =>
                            prev.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c))
                          )
                        }
                        className="text-[#075E54]"
                      >
                        {item.done ? (
                          <CheckSquare className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Square className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        )}
                      </button>
                      <span
                        className={`flex-1 text-xs ${
                          item.done ? 'text-slate-400 line-through' : 'font-medium text-slate-800'
                        }`}
                      >
                        {item.text}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setChecklist((prev) => prev.filter((c) => c.id !== item.id))
                        }
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Save Button Footer */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={resetComposer}
                className="min-h-[44px] rounded-lg border border-stone-300 bg-white px-5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                {tr('Ghairi', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={saving || Boolean(uploadingMediaType)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#075E54] px-6 text-sm font-bold text-white shadow-sm hover:bg-[#064E46] disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                )}
                <span>
                  {editingEntryId
                    ? tr('Hifadhi & Funga Faili', 'Save & Seal Changes')
                    : tr('Hifadhi & Funga Kwenye Dayari', 'Save & Seal Entry')}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // 4. SLIDE-STYLE NOTEBOOK READER VIEW (Opens closed files cleanly for reading & branded download)
  if (liveSelectedEntry) {
    const catMeta = getCategoryMeta(liveSelectedEntry.category);
    const moodMeta = MOOD_OPTIONS.find((m) => m.id === liveSelectedEntry.mood);
    const photoAtts = liveSelectedEntry.attachments.filter((a) => a.type === 'image');
    const videoAtts = liveSelectedEntry.attachments.filter((a) => a.type === 'video');
    const audioAtts = liveSelectedEntry.attachments.filter((a) => a.type === 'audio');
    const docAtts = liveSelectedEntry.attachments.filter((a) => a.type === 'document');
    const readMins = Math.max(1, Math.ceil((liveSelectedEntry.wordCount || 1) / 180));
    const codeBlocks = extractAllCodeBlocksFromNote(liveSelectedEntry.body || '');

    const currentIdx = filteredEntries.findIndex((e) => e.id === liveSelectedEntry.id);
    const prevEntry = currentIdx > 0 ? filteredEntries[currentIdx - 1] : null;
    const nextEntry =
      currentIdx >= 0 && currentIdx < filteredEntries.length - 1
        ? filteredEntries[currentIdx + 1]
        : null;

    return (
      <div className="flex h-full flex-col overflow-hidden bg-[#ECE6DA]">
        {/* Slide-Style Reader Top Action Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-stone-300 bg-white px-3.5 py-2.5 shadow-2xs sm:px-5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedEntryId(null);
                setSaveFileMenuOpen(false);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-bold text-[#0E2640] whitespace-nowrap hover:bg-stone-100"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Funga & Rudi', 'Close File')}</span>
            </button>

            {/* Flip Between Notebook Pages / Slides */}
            {(prevEntry || nextEntry) && (
              <div className="hidden items-center gap-1 md:inline-flex">
                <button
                  type="button"
                  disabled={!prevEntry}
                  onClick={() => prevEntry && setSelectedEntryId(prevEntry.id)}
                  title={tr('Ukurasa uliopita', 'Previous entry')}
                  className="flex h-9 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-slate-700 hover:bg-stone-50 disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!nextEntry}
                  onClick={() => nextEntry && setSelectedEntryId(nextEntry.id)}
                  title={tr('Ukurasa unaofuata', 'Next entry')}
                  className="flex h-9 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-slate-700 hover:bg-stone-50 disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Typography Size Switcher */}
            <div className="hidden items-center rounded-lg border border-stone-200 bg-stone-50 p-0.5 sm:inline-flex">
              {(['sm', 'md', 'lg'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFontStep(sz)}
                  className={`min-h-[30px] rounded-md px-2 text-xs font-bold transition-colors ${
                    fontStep === sz
                      ? 'bg-[#075E54] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sz === 'sm' ? 'A-' : sz === 'md' ? 'A' : 'A+'}
                </button>
              ))}
            </div>

            {(() => {
              const diaryRawParts = [
                liveSelectedEntry.title,
                liveSelectedEntry.subtitle,
                liveSelectedEntry.body,
                ...liveSelectedEntry.checklist.map((c) => c.text),
              ].filter((s) => typeof s === 'string' && s.trim().length > 0);
              const diarySpeechRaw = diaryRawParts.join('. ');
              if (!diarySpeechRaw.trim()) return null;

              const cleanedBodyForLang = prepareSpeechTextClient(
                liveSelectedEntry.body || '',
                'sw'
              );
              const cleanedFullForLang = prepareSpeechTextClient(diarySpeechRaw, 'sw');
              if (!cleanedFullForLang.trim()) return null;

              const diarySpeechLang = detectSpokenLanguageClient(
                cleanedBodyForLang.length >= 12 ? cleanedBodyForLang : cleanedFullForLang,
                lang === 'en' ? 'en' : 'sw'
              );
              const cleanedDiarySpeechText = prepareSpeechTextClient(
                diarySpeechRaw,
                diarySpeechLang
              );
              const isSpeakingEntry = speakingDiaryId === liveSelectedEntry.id;
              const isLoadingEntry = loadingSpeakDiaryId === liveSelectedEntry.id;
              return (
                <button
                  type="button"
                  onClick={() =>
                    void toggleSpeakDiary(
                      liveSelectedEntry.id,
                      cleanedDiarySpeechText,
                      diarySpeechLang
                    )
                  }
                  aria-label={
                    isSpeakingEntry
                      ? tr('Simamisha kusoma', 'Stop reading aloud')
                      : tr('Sikiliza maelezo', 'Listen to entry')
                  }
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold whitespace-nowrap transition-colors ${
                    isSpeakingEntry
                      ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'border-[#075E54]/30 bg-emerald-50 text-[#075E54] hover:bg-emerald-100'
                  }`}
                >
                  {isLoadingEntry ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#075E54]" aria-hidden="true" />
                  ) : isSpeakingEntry ? (
                    <VolumeX className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
                  )}
                  <span>
                    {isLoadingEntry
                      ? tr('Inasoma...', 'Loading...')
                      : isSpeakingEntry
                        ? tr('Simamisha', 'Stop')
                        : tr('Sikiliza', 'Listen')}
                  </span>
                </button>
              );
            })()}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setReaderMenuOpen((v) => !v)}
              aria-label={tr('Menu ya Chaguzi', 'Options Menu')}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-300 bg-white text-slate-700 shadow-2xs hover:bg-stone-50"
            >
              <MoreVertical className="h-4 w-4" aria-hidden="true" />
            </button>

            {readerMenuOpen && (
              <div className="absolute top-10 right-0 z-50 w-64 rounded-2xl border border-stone-200 bg-white py-2 shadow-2xl">
                <p className="border-b border-stone-100 px-4 py-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  {tr('Chaguzi za Daftari', 'Notebook Options')}
                </p>

                {/* Download File */}
                <button
                  type="button"
                  onClick={() => {
                    setReaderMenuOpen(false);
                    setSaveFileMenuOpen(true);
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-[#075E54] hover:bg-stone-50"
                >
                  <FileDown className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                  <span>{tr('Pakua Faili & Hati', 'Download File & Docs')}</span>
                </button>

                {/* Copy Text */}
                <button
                  type="button"
                  onClick={() => {
                    setReaderMenuOpen(false);
                    void handleCopyEntryText(liveSelectedEntry);
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                >
                  <Copy className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  <span>{tr('Nakili Maandishi', 'Copy Text')}</span>
                </button>

                {codeBlocks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setReaderMenuOpen(false);
                      void handleCopyAllCode(liveSelectedEntry.body);
                    }}
                    className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                  >
                    <Code2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span>{tr('Nakili Code Zote', 'Copy All Code')}</span>
                  </button>
                )}

                {/* Star / Favorite */}
                <button
                  type="button"
                  onClick={() => {
                    setReaderMenuOpen(false);
                    void patchDiaryEntryFlags(user.uid, liveSelectedEntry.id, {
                      isFavorite: !liveSelectedEntry.isFavorite,
                    });
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                >
                  <Star className={`h-4 w-4 ${liveSelectedEntry.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-500'}`} aria-hidden="true" />
                  <span>{liveSelectedEntry.isFavorite ? tr('Ondoa Kipendwa', 'Unstar') : tr('Weka Kipendwa (Star)', 'Star Entry')}</span>
                </button>

                {/* Pin */}
                <button
                  type="button"
                  onClick={() => {
                    setReaderMenuOpen(false);
                    void patchDiaryEntryFlags(user.uid, liveSelectedEntry.id, {
                      isPinned: !liveSelectedEntry.isPinned,
                    });
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                >
                  <Pin className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                  <span>{liveSelectedEntry.isPinned ? tr('Ondoa Pin', 'Unpin') : tr('Bandika Juu (Pin)', 'Pin to Top')}</span>
                </button>

                {/* Edit */}
                <button
                  type="button"
                  onClick={() => {
                    setReaderMenuOpen(false);
                    startEditEntry(liveSelectedEntry);
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                >
                  <Edit3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <span>{tr('Hariri Maandishi', 'Edit Entry')}</span>
                </button>

                {/* Duplicate */}
                <button
                  type="button"
                  onClick={() => {
                    setReaderMenuOpen(false);
                    handleDuplicateEntry(liveSelectedEntry);
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                >
                  <Copy className="h-4 w-4 text-slate-600" aria-hidden="true" />
                  <span>{tr('Nakili kama Mpya', 'Duplicate as New')}</span>
                </button>

                {/* Archive */}
                <button
                  type="button"
                  onClick={() => {
                    setReaderMenuOpen(false);
                    void patchDiaryEntryFlags(user.uid, liveSelectedEntry.id, {
                      isArchived: !liveSelectedEntry.isArchived,
                    }).then(() =>
                      onToast(
                        liveSelectedEntry.isArchived
                          ? tr('Imerejeshwa kwenye mafaili hai.', 'Restored to active diary.')
                          : tr('Imehamishiwa kwenye kumbukumbu.', 'Moved to archive.')
                      )
                    );
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                >
                  {liveSelectedEntry.isArchived ? (
                    <ArchiveRestore className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  ) : (
                    <Archive className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  )}
                  <span>{liveSelectedEntry.isArchived ? tr('Rejesha', 'Restore') : tr('Hifadhi Nyuma (Archive)', 'Archive')}</span>
                </button>

                {/* Delete */}
                <button
                  type="button"
                  onClick={() => {
                    setReaderMenuOpen(false);
                    handleDeleteEntry(liveSelectedEntry);
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 border-t border-stone-100 px-4 text-left text-xs font-bold text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" />
                  <span>{tr('Futa Faili Hili', 'Delete Entry')}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Notebook Folio Page Reading Surface (Identical clarity to Slide + Authentic Ruled Notebook Sheet) */}
        <div
          ref={readerScrollRef}
          className="relative flex-1 overflow-y-auto px-3 py-5 sm:px-8 sm:py-7"
        >
          {/* Floating Scroll Up & Down Buttons */}
          <div className="fixed right-4 bottom-6 z-30 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => readerScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
              title={tr('Kurudi Juu', 'Scroll to Top')}
              aria-label={tr('Kurudi Juu', 'Scroll to Top')}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white/95 text-[#075E54] shadow-lg backdrop-blur-md hover:bg-emerald-50 active:scale-95"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                readerScrollRef.current?.scrollTo({
                  top: readerScrollRef.current.scrollHeight,
                  behavior: 'smooth',
                })
              }
              title={tr('Shuka Chini', 'Scroll to Bottom')}
              aria-label={tr('Shuka Chini', 'Scroll to Bottom')}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white/95 text-[#075E54] shadow-lg backdrop-blur-md hover:bg-emerald-50 active:scale-95"
            >
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <article className="mx-auto max-w-3xl pb-24">
            {/* Bound Notebook Open Sheet */}
            <div className="overflow-hidden rounded-2xl border border-stone-300 bg-[#FCF9F2] shadow-md">
              {/* Branded Notebook Page Masthead */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#D4AF37]/70 bg-gradient-to-r from-[#0E2640] via-[#0C353C] to-[#075E54] px-5 py-3 text-white sm:px-7">
                <div className="flex items-center gap-2.5">
                  <DiaryBrandCrest className="h-8 w-8 shrink-0" />
                  <div>
                    <p className="font-serif text-sm font-bold tracking-tight text-white">
                      My Private Diary
                    </p>
                    <p className="text-[11px] text-emerald-100/90">
                      {tr(catMeta.sw, catMeta.en)} · {liveSelectedEntry.folderName}
                    </p>
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-200 tabular-nums">
                  <p className="font-semibold text-[#FBBF24]">{liveSelectedEntry.entryDate}</p>
                  <p className="font-mono text-[10px] text-slate-300">{liveSelectedEntry.fileName}</p>
                </div>
              </div>

              {/* Notebook Page Body with Subtle Ruled Lines & Left Margin Rule */}
              <div style={NOTEBOOK_RULED_PAPER_STYLE} className="relative px-5 py-6 sm:px-10 sm:py-8 sm:pl-14">
                <div
                  className="pointer-events-none absolute top-0 bottom-0 left-10 hidden w-[1px] bg-rose-300/75 sm:block"
                  aria-hidden="true"
                />

                {/* Clean Unboxed Metadata Row (Zero-Pill Discipline) */}
                <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#075E54]">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Private Only', 'Private Only')}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="h-3 w-3 text-[#0E2640]" aria-hidden="true" />
                    <span>{liveSelectedEntry.entryDate}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {tr(
                      `Maneno ${liveSelectedEntry.wordCount.toLocaleString()} · Dakika ${readMins}`,
                      `${liveSelectedEntry.wordCount.toLocaleString()} words · ${readMins} min read`
                    )}
                  </span>
                  {moodMeta && moodMeta.id !== 'none' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {moodMeta.emoji} {tr(moodMeta.sw, moodMeta.en)}
                      </span>
                    </>
                  )}
                </div>

                <h1 className="w-full font-serif text-2xl font-bold leading-snug text-[#0E2640] whitespace-normal [word-break:normal] sm:text-[28px]">
                  {liveSelectedEntry.title}
                </h1>

                {liveSelectedEntry.subtitle && (
                  <p className="mt-2 text-[15px] font-medium italic leading-relaxed text-slate-600">
                    {liveSelectedEntry.subtitle}
                  </p>
                )}

                {(liveSelectedEntry.location ||
                  liveSelectedEntry.speakerOrChair ||
                  liveSelectedEntry.scriptureOrRef ||
                  liveSelectedEntry.tags.length > 0) && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-stone-300/80 pb-3 text-xs text-slate-600">
                    {liveSelectedEntry.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                        <span>{liveSelectedEntry.location}</span>
                      </span>
                    )}
                    {liveSelectedEntry.speakerOrChair && (
                      <span className="inline-flex items-center gap-1">
                        <UserIcon className="h-3.5 w-3.5 text-[#0E2640]" aria-hidden="true" />
                        <span>{liveSelectedEntry.speakerOrChair}</span>
                      </span>
                    )}
                    {liveSelectedEntry.scriptureOrRef && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#075E54]">
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{liveSelectedEntry.scriptureOrRef}</span>
                      </span>
                    )}
                    {liveSelectedEntry.tags.length > 0 && (
                      <span className="text-slate-500">
                        {liveSelectedEntry.tags.map((t) => `#${t}`).join(' · ')}
                      </span>
                    )}
                  </div>
                )}

                {/* Main Slide-Formatted Body */}
                {liveSelectedEntry.body.trim() && (
                  <div className="mt-5">
                    <NoteFormattedRenderer
                      body={liveSelectedEntry.body}
                      fontSizeClass={fontSizeClass}
                      onCopyCodeSuccess={(msg) => onToast(msg)}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Interactive Checklist Card */}
            {liveSelectedEntry.checklist.length > 0 && (
              <section className="mt-5 rounded-xl border border-stone-300 bg-white p-5 shadow-2xs">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[#0E2640]">
                    <ListChecks className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                    <span>{tr('Orodha ya Utekelezaji / Maombi', 'Action Items / Checklist')}</span>
                  </h2>
                  <span className="text-xs font-bold text-[#075E54] tabular-nums">
                    {liveSelectedEntry.checklist.filter((c) => c.done).length} /{' '}
                    {liveSelectedEntry.checklist.length}
                  </span>
                </div>
                <ul className="divide-y divide-stone-100">
                  {liveSelectedEntry.checklist.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => void handleToggleReaderChecklist(liveSelectedEntry, item.id)}
                        className="flex w-full items-start gap-2.5 py-2.5 text-left transition-colors hover:bg-stone-50"
                      >
                        {item.done ? (
                          <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
                        ) : (
                          <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        )}
                        <span
                          className={`text-sm ${
                            item.done ? 'text-slate-400 line-through' : 'font-medium text-slate-800'
                          }`}
                        >
                          {item.text}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Attached Videos */}
            {videoAtts.length > 0 && (
              <section className="mt-5 space-y-3 rounded-xl border border-stone-300 bg-white p-5 shadow-2xs">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0E2640]">
                  <Film className="h-4 w-4 text-rose-600" aria-hidden="true" />
                  <span>{tr(`Video Zilizoambatanishwa (${videoAtts.length})`, `Attached Videos (${videoAtts.length})`)}</span>
                </h2>
                <div className="grid grid-cols-1 gap-4">
                  {videoAtts.map((vid) => (
                    <div
                      key={vid.id}
                      className="overflow-hidden rounded-xl border border-stone-200 bg-black"
                    >
                      <video
                        src={optimizeCloudinaryVideoPlaybackUrl(vid.url)}
                        poster={vid.thumbnailUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="max-h-[480px] w-full bg-black object-contain"
                      />
                      <div className="flex items-center justify-between gap-2 bg-slate-900 px-3 py-2 text-xs text-white">
                        <span className="truncate font-semibold">{vid.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadChatAttachmentFile(vid.url, vid.name, vid.mimeType)
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded bg-white/15 px-2.5 py-1 text-[11px] font-bold hover:bg-white/25"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tr('Pakua', 'Save')}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Attached Photos */}
            {photoAtts.length > 0 && (
              <section className="mt-5 space-y-3 rounded-xl border border-stone-300 bg-white p-5 shadow-2xs">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0E2640]">
                  <ImageIcon className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                  <span>{tr(`Picha Zilizoambatanishwa (${photoAtts.length})`, `Attached Photos (${photoAtts.length})`)}</span>
                </h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {photoAtts.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setLightboxPhoto({ url: img.url, name: img.name })}
                      className="group overflow-hidden rounded-lg border border-stone-200 bg-stone-50 text-left"
                    >
                      <img
                        src={optimizeCloudinaryPhotoUrl(img.url)}
                        alt={img.name}
                        loading="lazy"
                        className="h-40 w-full bg-white object-contain transition-transform group-hover:scale-[1.02]"
                      />
                      <p className="truncate border-t border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
                        {img.name}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Attached Voice Recordings */}
            {audioAtts.length > 0 && (
              <section className="mt-5 space-y-3 rounded-xl border border-stone-300 bg-white p-5 shadow-2xs">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0E2640]">
                  <Mic className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span>{tr(`Rekodi za Sauti (${audioAtts.length})`, `Voice Recordings (${audioAtts.length})`)}</span>
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {audioAtts.map((aud) => (
                    <div
                      key={aud.id}
                      className="rounded-lg border border-stone-200 bg-stone-50 p-2.5"
                    >
                      <VoiceNoteBubble url={aud.url} durationSec={aud.durationSec} isOwn />
                      <p className="mt-1 truncate text-[11px] font-semibold text-slate-600">
                        {aud.name}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Attached Documents / PDFs (Read inside Slide's MobilePdfNoteReader!) */}
            {docAtts.length > 0 && (
              <section className="mt-5 space-y-3 rounded-xl border border-stone-300 bg-white p-5 shadow-2xs">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0E2640]">
                  <Paperclip className="h-4 w-4 text-sky-700" aria-hidden="true" />
                  <span>{tr(`Nyaraka & Mafaili (${docAtts.length})`, `Documents & Files (${docAtts.length})`)}</span>
                </h2>
                <div className="space-y-2">
                  {docAtts.map((docItem) => {
                    const isPdf =
                      docItem.mimeType.includes('pdf') ||
                      docItem.name.toLowerCase().endsWith('.pdf');
                    return (
                      <div
                        key={docItem.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold text-white ${
                              isPdf ? 'bg-red-600' : 'bg-[#0E2640]'
                            }`}
                          >
                            {isPdf ? 'PDF' : docItem.name.split('.').pop()?.toUpperCase().slice(0, 4) || 'DOC'}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {docItem.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatBytes(docItem.size)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {isPdf && (
                            <button
                              type="button"
                              onClick={() =>
                                setActivePdfDoc({ url: docItem.url, name: docItem.name })
                              }
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#075E54] px-3 text-[11px] font-bold text-white hover:bg-[#064E46]"
                            >
                              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{tr('Soma Kama Slide', 'Read Inside')}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void downloadChatAttachmentFile(
                                docItem.url,
                                docItem.name,
                                docItem.mimeType
                              ).then(() =>
                                onToast(tr('Faili limehifadhiwa kwenye kifaa chako!', 'File downloaded!'))
                              )
                            }
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 text-[11px] font-bold text-slate-800 hover:bg-stone-100"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{tr('Pakua', 'Save')}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Mobile Page Turn Controls at Bottom */}
            {(prevEntry || nextEntry) && (
              <div className="mt-6 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={!prevEntry}
                  onClick={() => prevEntry && setSelectedEntryId(prevEntry.id)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 text-xs font-bold text-[#0E2640] hover:bg-stone-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span className="max-w-[140px] truncate">
                    {prevEntry ? prevEntry.title : tr('Ukurasa wa Kwanza', 'First Entry')}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!nextEntry}
                  onClick={() => nextEntry && setSelectedEntryId(nextEntry.id)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 text-xs font-bold text-[#0E2640] hover:bg-stone-50 disabled:opacity-40"
                >
                  <span className="max-w-[140px] truncate">
                    {nextEntry ? nextEntry.title : tr('Ukurasa wa Mwisho', 'Last Entry')}
                  </span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
            {pendingDeleteEntry?.id === liveSelectedEntry.id && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                <span className="font-bold">
                  {tr(
                    `Una uhakika unataka kufuta "${liveSelectedEntry.title}" kabisa?`,
                    `Delete "${liveSelectedEntry.title}" permanently?`
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(deletingEntryId)}
                    onClick={() => setPendingDeleteEntry(null)}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1 font-bold text-slate-700"
                  >
                    {tr('Ghairi', 'Cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(deletingEntryId)}
                    onClick={() => void executeDeleteEntry(liveSelectedEntry)}
                    className="rounded-lg bg-red-600 px-3 py-1 font-bold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {deletingEntryId ? '...' : tr('Futa Kabisa', 'Delete')}
                  </button>
                </div>
              </div>
            )}
          </article>
        </div>

        {/* Floating Download / Export Format Picker Modal */}
        {saveFileMenuOpen && (typeof document !== 'undefined' ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tr('Pakua Faili la Dayari', 'Export Diary Entry')}
            onClick={() => setSaveFileMenuOpen(false)}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-stone-100 bg-[#0E2640] px-4 py-3 text-white">
                <div className="flex items-center gap-2">
                  <FileDown className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                  <span className="text-xs font-bold uppercase tracking-wide">
                    {tr('Pakua Faili & Hati', 'Download & Export')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSaveFileMenuOpen(false)}
                  aria-label={tr('Funga', 'Close')}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="divide-y divide-stone-100 p-2">
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() => {
                    setSaveFileMenuOpen(false);
                    void handleExportPdf(liveSelectedEntry);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-xs font-bold text-[#0E2640] hover:bg-emerald-50 disabled:opacity-60"
                >
                  <FileDown className="h-4 w-4 text-rose-600" aria-hidden="true" />
                  <span>{tr('Pakua kama PDF (.pdf)', 'Save as PDF (.pdf)')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveFileMenuOpen(false);
                    downloadDiaryEntryAsWordDoc(liveSelectedEntry, userDisplayName, diaryHeaderConfig);
                    onToast(tr('Faili la Word (.doc) limepakuliwa!', 'Word file (.doc) saved!'));
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-xs font-bold text-[#0E2640] hover:bg-sky-50"
                >
                  <FileText className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  <span>{tr('Pakua kama Word (.doc)', 'Save as Word (.doc)')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveFileMenuOpen(false);
                    downloadDiaryEntryAsMarkdown(liveSelectedEntry, diaryHeaderConfig);
                    onToast(tr('Faili la Markdown (.md) limepakuliwa!', 'Markdown file (.md) saved!'));
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-xs font-bold text-[#0E2640] hover:bg-stone-50"
                >
                  <FileCode2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>{tr('Pakua kama Markdown (.md)', 'Save as Markdown (.md)')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveFileMenuOpen(false);
                    downloadDiaryEntryAsText(liveSelectedEntry, diaryHeaderConfig);
                    onToast(tr('Faili la Text (.txt) limepakuliwa!', 'Text file (.txt) saved!'));
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-xs font-bold text-slate-700 hover:bg-stone-50"
                >
                  <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>{tr('Pakua kama Maandishi (.txt)', 'Save as Text (.txt)')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveFileMenuOpen(false);
                    setPendingDownloadAction({ type: 'pdf', entry: liveSelectedEntry });
                    setHeaderEditorOpen(true);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-xs font-bold text-[#075E54] hover:bg-amber-50"
                >
                  <SlidersHorizontal className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span>{tr('Hariri Header & Logo ya Hati', 'Edit Export Header & Logo')}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        ) : null)}
      </div>
    );
  }

  // 5. MAIN SEALED NOTEBOOK CABINET VIEW (Files closed & neatly organized like real diary books + Slide cabinet)
  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#ECE6DA]">
      <input
        ref={importFileRef}
        type="file"
        accept=".txt,.md,.markdown,.pdf"
        onChange={(e) => {
          void handleImportTextFile(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Hardcover Notebook Masthead Header */}
      <div className="shrink-0 border-b-2 border-[#D4AF37]/75 bg-gradient-to-r from-[#0B2239] via-[#0E3140] to-[#074E45] px-3.5 py-3 text-white shadow-sm sm:px-5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <DiaryBrandCrest className="h-10 w-10 shrink-0" />
            <div className="min-w-0">
              <h2 className="truncate font-serif text-base font-bold tracking-tight text-white sm:text-lg">
                My Private Diary
              </h2>
              <p className="truncate text-[11px] text-emerald-100/90 tabular-nums">
                {tr(
                  `Mafaili ${stats.total} Yamefungwa · Vikao ${stats.meetings} · Maombi ${stats.prayers} · Mahubiri ${stats.sermons}`,
                  `${stats.total} Sealed Files · ${stats.meetings} Meetings · ${stats.prayers} Prayers · ${stats.sermons} Sermons`
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => openNewComposer('diary')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D97706] px-3 text-xs font-bold text-white whitespace-nowrap shadow-sm hover:bg-[#B45309] sm:px-3.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Andika Mpya', 'New Entry')}</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setOpenEntryMenuId(null);
                  setHeaderMenuOpen((v) => !v);
                }}
                aria-label={tr('Menu ya Dayari', 'Diary Options Menu')}
                className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-white/25 bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>

              {headerMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setHeaderMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute top-11 right-0 z-50 w-60 rounded-2xl border border-stone-200 bg-white py-1.5 text-slate-800 shadow-2xl">
                    <p className="border-b border-stone-100 px-4 py-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                      {tr('Zana za Dayari', 'Diary Tools')}
                    </p>

                    {storedPinHash && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          setIsUnlocked(false);
                          setSelectedEntryId(null);
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                      >
                        <Lock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                        <span>{tr('Funga Haraka (PIN)', 'Lock Notebook Now')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setPinModalOpen(true);
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                    >
                      <KeyRound
                        className={`h-4 w-4 ${storedPinHash ? 'text-amber-600' : 'text-slate-500'}`}
                        aria-hidden="true"
                      />
                      <span>
                        {storedPinHash
                          ? tr('Mipangilio ya PIN (Imewashwa)', 'PIN Settings (On)')
                          : tr('Weka Kufuli ya PIN', 'Set PIN Lock')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        importFileRef.current?.click();
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                    >
                      <FilePlus2 className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                      <span>{tr('Ingiza Faili (.txt, .md, .pdf)', 'Import File (.txt, .md, .pdf)')}</span>
                    </button>

                    {entries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          exportAllDiaryEntriesAsJsonBackup(entries, userDisplayName);
                          onToast(tr('Backup ya mafaili yote imepakuliwa (.json)!', 'Full diary backup exported (.json)!'));
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                      >
                        <Download className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                        <span>{tr('Pakua Backup Yote (.json)', 'Export Full Backup (.json)')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setPendingDownloadAction(null);
                        setHeaderEditorOpen(true);
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2.5 border-t border-stone-100 px-4 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                    >
                      <SlidersHorizontal className="h-4 w-4 text-amber-600" aria-hidden="true" />
                      <span>{tr('Header ya PDF / Word', 'PDF / Word Export Header')}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Search, Folder Picker, View Switch & Notebook Section Tabs */}
      <div className="shrink-0 border-b border-stone-300 bg-[#FAF7F0] px-3.5 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr(
                'Tafuta kichwa, maandishi, tarehe, kikao, maombi, mahubiri, folda...',
                'Search title, notes, date, meetings, prayers, sermons, folders...'
              )}
              className="min-h-[38px] w-full rounded-lg border border-stone-300 bg-white py-1.5 pr-8 pl-9 text-xs text-slate-900 placeholder-slate-400 focus:border-[#075E54] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={tr('Futa utafutaji', 'Clear search')}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-stone-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {uniqueFolders.length > 0 && (
            <select
              value={selectedFolder}
              onChange={(e) => setSelectedFolder(e.target.value)}
              aria-label={tr('Chagua folda', 'Select folder')}
              className="min-h-[38px] max-w-[180px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-bold text-[#0E2640] focus:border-[#075E54] focus:outline-none"
            >
              <option value="ALL">{tr('Folda Zote', 'All Folders')}</option>
              {uniqueFolders.map(([name, count]) => (
                <option key={name} value={name}>
                  {name} ({count})
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex rounded-lg border border-stone-300 bg-stone-200/70 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('files')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                viewMode === 'files' ? 'bg-white text-[#075E54] shadow-2xs' : 'text-slate-600'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Mafaili (Slide)', 'Files')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('covers')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                viewMode === 'covers' ? 'bg-white text-[#075E54] shadow-2xs' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Madaftari', 'Notebooks')}</span>
            </button>
          </div>
        </div>

        {/* Notebook Tab Dividers */}
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { id: 'all' as DiaryFilterKey, label: tr(`Zote (${stats.total})`, `All (${stats.total})`) },
            { id: 'diary' as DiaryFilterKey, label: tr('Dayari', 'Daily Diary') },
            { id: 'meeting' as DiaryFilterKey, label: tr('Vikao', 'Meetings') },
            { id: 'prayer' as DiaryFilterKey, label: tr('Maombi', 'Prayers') },
            { id: 'sermon' as DiaryFilterKey, label: tr('Mahubiri', 'Sermons') },
            { id: 'notes' as DiaryFilterKey, label: tr('Notes', 'Notes') },
            { id: 'goals' as DiaryFilterKey, label: tr('Malengo', 'Goals') },
            { id: 'study' as DiaryFilterKey, label: tr('Masomo', 'Study') },
            { id: 'favorites' as DiaryFilterKey, label: tr(`Vipendwa (${stats.favorites})`, `Starred (${stats.favorites})`) },
            { id: 'media' as DiaryFilterKey, label: tr(`Media (${stats.mediaCount})`, `Media (${stats.mediaCount})`) },
            { id: 'files' as DiaryFilterKey, label: tr(`Nyaraka (${stats.filesCount})`, `Docs (${stats.filesCount})`) },
            { id: 'archived' as DiaryFilterKey, label: tr(`Kumbukumbu (${stats.archivedCount})`, `Archive (${stats.archivedCount})`) },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                activeFilter === tab.id
                  ? 'border-[#075E54] bg-[#075E54] text-white'
                  : 'border-stone-300 bg-white text-slate-700 hover:bg-stone-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sealed Notebook Shelf / Slide Cabinet */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 sm:px-5">
        {pendingDeleteEntry && (
          <div className="mx-auto mb-3 flex max-w-5xl flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
            <span className="font-bold">
              {tr(
                `Una uhakika unataka kufuta "${pendingDeleteEntry.title}" kabisa?`,
                `Delete "${pendingDeleteEntry.title}" permanently?`
              )}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={Boolean(deletingEntryId)}
                onClick={() => setPendingDeleteEntry(null)}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1 font-bold text-slate-700"
              >
                {tr('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingEntryId)}
                onClick={() => void executeDeleteEntry(pendingDeleteEntry)}
                className="rounded-lg bg-red-600 px-3 py-1 font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deletingEntryId ? '...' : tr('Futa Kabisa', 'Delete')}
              </button>
            </div>
          </div>
        )}
        {loading ? (
          <div className="mx-auto max-w-5xl space-y-2.5 py-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 animate-pulse rounded-xl bg-white/80" />
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="mx-auto my-6 max-w-xl overflow-hidden rounded-2xl border border-stone-300 bg-[#FCF9F2] p-6 text-center shadow-sm">
            <div className="mx-auto flex justify-center">
              <DiaryBrandCrest className="h-12 w-12" />
            </div>
            <h3 className="mt-3 font-serif text-lg font-bold text-[#0E2640]">
              {searchQuery.trim()
                ? tr('Hakuna faili lililolingana na utafutaji.', 'No matching entries found.')
                : 'My Private Diary'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {tr(
                'Mafaili yako yote yanahifadhiwa yakiwa yamefungwa kwa usalama. Gusa chini kuandika ukurasa mpya wa daftari, kikao, maombi au mahubiri.',
                'All your diary entries are stored sealed for privacy. Start a new notebook page for daily diary, meetings, prayers, or sermons.'
              )}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => openNewComposer('diary')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#075E54] px-4 py-2 text-xs font-bold text-white hover:bg-[#064E46]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr('Andika Ukurasa Mpya', 'New Diary Page')}</span>
              </button>
              <button
                type="button"
                onClick={() => openNewComposer('meeting')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-[#0E2640] hover:bg-stone-50"
              >
                <Users className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
                <span>{tr('+ Kikao', '+ Meeting')}</span>
              </button>
              <button
                type="button"
                onClick={() => openNewComposer('prayer')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-[#0E2640] hover:bg-stone-50"
              >
                <Heart className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                <span>{tr('+ Maombi', '+ Prayer')}</span>
              </button>
              <button
                type="button"
                onClick={() => openNewComposer('sermon')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-[#0E2640] hover:bg-stone-50"
              >
                <BookOpen className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                <span>{tr('+ Mahubiri', '+ Sermon')}</span>
              </button>
            </div>
          </div>
        ) : viewMode === 'files' ? (
          /* Sealed Slide-Style File Cabinet (Grouped by Notebook Folder, ZERO exposed body text!) */
          <div className="mx-auto max-w-5xl space-y-5 pb-16">
            {groupedByFolder.map(([folderName, items]) => (
              <section
                key={folderName}
                className="rounded-xl border border-stone-300 bg-white shadow-2xs"
              >
                <div className="flex items-center justify-between rounded-t-xl border-b border-stone-200 bg-[#F7F3EA] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                    <h3 className="font-serif text-sm font-bold text-[#0E2640]">{folderName}</h3>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                    {items.length} {tr(items.length === 1 ? 'faili' : 'mafaili', items.length === 1 ? 'file' : 'files')}
                  </span>
                </div>

                <div className="divide-y divide-stone-200">
                  {items.map((entry, idx) => {
                    const cat = getCategoryMeta(entry.category);
                    const vidCount = entry.attachments.filter((a) => a.type === 'video').length;
                    const imgCount = entry.attachments.filter((a) => a.type === 'image').length;
                    const docCount = entry.attachments.filter((a) => a.type === 'document').length;
                    const audioCount = entry.attachments.filter((a) => a.type === 'audio').length;
                    const readMins = Math.max(1, Math.ceil((entry.wordCount || 1) / 180));
                    const isDownloadingThis = downloadingKey === `pdf_${entry.id}`;
                    const isMenuOpen = openEntryMenuId === entry.id;
                    const isLastRow = idx === items.length - 1;

                    return (
                      <div
                        key={entry.id}
                        className={`relative flex items-center justify-between gap-2 px-4 py-3.5 transition-colors hover:bg-[#FCF9F2] ${
                          isLastRow ? 'rounded-b-xl' : ''
                        }`}
                      >
                        {/* Clickable Sealed File Row (Opens Reader Directly) */}
                        <button
                          type="button"
                          onClick={() => {
                            setOpenEntryMenuId(null);
                            setSelectedEntryId(entry.id);
                          }}
                          className="group flex min-w-0 flex-1 items-start gap-3 text-left"
                        >
                          {/* Hardcover Notebook Spine Emblem (Closed File Icon) */}
                          <div
                            className={`relative flex h-12 w-11 shrink-0 flex-col items-center justify-center overflow-hidden rounded-r-lg rounded-l-sm bg-gradient-to-br ${cat.coverBgClass} text-white shadow-xs`}
                          >
                            <div className={`absolute top-0 bottom-0 left-0 w-1.5 ${cat.spineClass}`} aria-hidden="true" />
                            <Lock className="ml-0.5 h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
                            <span className="ml-0.5 mt-0.5 text-[7.5px] font-extrabold tracking-wider uppercase">
                              {cat.shortCode}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            {/* Quiet Unboxed Status Line (Zero-Pill Metadata) */}
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                              <span className="font-bold text-[#075E54]">
                                {tr('Faili Lililofungwa', 'Sealed File')}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#0E2640]">
                                {tr(cat.sw, cat.en)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{entry.entryDate}</span>
                              {entry.isPinned && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-0.5 font-bold text-amber-700">
                                    <Pin className="h-3 w-3" aria-hidden="true" />
                                    <span>{tr('Pin', 'Pinned')}</span>
                                  </span>
                                </>
                              )}
                              {entry.isFavorite && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <Star className="h-3 w-3 fill-amber-400 text-amber-500" aria-hidden="true" />
                                </>
                              )}
                            </div>

                            {/* Entry Title (No raw body text exposed!) */}
                            <p className="mt-0.5 truncate font-serif text-[15px] font-bold text-[#0E2640] group-hover:text-[#075E54] sm:text-base">
                              {entry.title}
                            </p>

                            {/* Quiet 1-line Subtitle or Attachment Summary */}
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span className="tabular-nums">
                                {tr(
                                  `Maneno ${entry.wordCount.toLocaleString()} · Dakika ${readMins}`,
                                  `${entry.wordCount.toLocaleString()} words · ${readMins} min`
                                )}
                              </span>
                              {imgCount > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{tr(`Picha ${imgCount}`, `${imgCount} photo(s)`)}</span>
                                </>
                              )}
                              {vidCount > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{tr(`Video ${vidCount}`, `${vidCount} video(s)`)}</span>
                                </>
                              )}
                              {audioCount > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{tr(`Sauti ${audioCount}`, `${audioCount} audio`)}</span>
                                </>
                              )}
                              {docCount > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{tr(`Nyaraka ${docCount}`, `${docCount} doc(s)`)}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>

                        {/* Clean Single Three-Dots Menu for All Secondary Actions */}
                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setHeaderMenuOpen(false);
                              setOpenEntryMenuId((prev) => (prev === entry.id ? null : entry.id));
                            }}
                            aria-label={tr('Chaguzi za faili', 'File options')}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-stone-200/70 hover:text-slate-800"
                          >
                            <MoreVertical className="h-4 w-4" aria-hidden="true" />
                          </button>

                          {isMenuOpen && (
                            <>
                              <div
                                className="fixed inset-0 z-40"
                                onClick={() => setOpenEntryMenuId(null)}
                                aria-hidden="true"
                              />
                              <div className="absolute top-10 right-0 z-50 w-56 rounded-2xl border border-stone-200 bg-white py-1.5 shadow-2xl">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenEntryMenuId(null);
                                    setSelectedEntryId(entry.id);
                                  }}
                                  className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-[#075E54] hover:bg-stone-50"
                                >
                                  <BookOpen className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                                  <span>{tr('Fungua Kusoma', 'Open & Read')}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isDownloadingThis}
                                  onClick={() => {
                                    setOpenEntryMenuId(null);
                                    void handleExportPdf(entry);
                                  }}
                                  className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50 disabled:opacity-60"
                                >
                                  {isDownloadingThis ? (
                                    <Loader2 className="h-4 w-4 animate-spin text-[#075E54]" aria-hidden="true" />
                                  ) : (
                                    <FileDown className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                                  )}
                                  <span>{tr('Pakua PDF', 'Download PDF')}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenEntryMenuId(null);
                                    void patchDiaryEntryFlags(user.uid, entry.id, {
                                      isFavorite: !entry.isFavorite,
                                    });
                                  }}
                                  className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                                >
                                  <Star
                                    className={`h-4 w-4 ${
                                      entry.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-500'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span>{entry.isFavorite ? tr('Ondoa Kipendwa', 'Unstar') : tr('Weka Kipendwa', 'Star Entry')}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenEntryMenuId(null);
                                    void patchDiaryEntryFlags(user.uid, entry.id, {
                                      isPinned: !entry.isPinned,
                                    });
                                  }}
                                  className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                                >
                                  <Pin className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                                  <span>{entry.isPinned ? tr('Ondoa Pin', 'Unpin') : tr('Bandika Juu (Pin)', 'Pin to Top')}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenEntryMenuId(null);
                                    startEditEntry(entry);
                                  }}
                                  className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                                >
                                  <Edit3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                                  <span>{tr('Hariri', 'Edit Entry')}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenEntryMenuId(null);
                                    handleDuplicateEntry(entry);
                                  }}
                                  className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                                >
                                  <Copy className="h-4 w-4 text-slate-600" aria-hidden="true" />
                                  <span>{tr('Nakili kama Mpya', 'Duplicate as New')}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenEntryMenuId(null);
                                    void patchDiaryEntryFlags(user.uid, entry.id, {
                                      isArchived: !entry.isArchived,
                                    }).then(() =>
                                      onToast(
                                        entry.isArchived
                                          ? tr('Imerejeshwa kwenye mafaili hai.', 'Restored to active diary.')
                                          : tr('Imehamishiwa kwenye kumbukumbu.', 'Moved to archive.')
                                      )
                                    );
                                  }}
                                  className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                                >
                                  {entry.isArchived ? (
                                    <ArchiveRestore className="h-4 w-4 text-teal-600" aria-hidden="true" />
                                  ) : (
                                    <Archive className="h-4 w-4 text-amber-600" aria-hidden="true" />
                                  )}
                                  <span>{entry.isArchived ? tr('Rejesha', 'Restore') : tr('Hifadhi Nyuma (Archive)', 'Archive')}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenEntryMenuId(null);
                                    handleDeleteEntry(entry);
                                  }}
                                  className="flex min-h-[38px] w-full items-center gap-2.5 border-t border-stone-100 px-3.5 text-left text-xs font-bold text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" />
                                  <span>{tr('Futa Faili', 'Delete Entry')}</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : (
          /* Closed Hardcover Diary Notebooks Shelf Grid (Sealed Physical Journal Covers!) */
          <div className="mx-auto grid max-w-5xl grid-cols-1 gap-4 pb-16 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEntries.map((entry) => {
              const cat = getCategoryMeta(entry.category);
              const isDownloadingThis = downloadingKey === `pdf_${entry.id}`;
              const attachmentTotal = entry.attachments.length;
              const isMenuOpen = openEntryMenuId === entry.id;

              return (
                <article
                  key={entry.id}
                  className="group relative flex flex-col justify-between rounded-r-2xl rounded-l-md border border-stone-400/50 bg-[#FCF9F2] shadow-md transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-lg"
                >
                  {/* Closed Hardcover Front Cover (Tap to Open & Read) */}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenEntryMenuId(null);
                      setSelectedEntryId(entry.id);
                    }}
                    className={`relative flex flex-1 flex-col justify-between overflow-hidden rounded-r-2xl rounded-l-md bg-gradient-to-br ${cat.coverBgClass} p-5 pl-7 text-left text-white`}
                  >
                    {/* Physical Stitched Book Spine */}
                    <div
                      className={`absolute top-0 bottom-0 left-0 w-3.5 border-r border-dashed border-[#D4AF37]/40 ${cat.spineClass}`}
                      aria-hidden="true"
                    />

                    {/* Bookmark Ribbon for Pinned/Starred */}
                    {(entry.isPinned || entry.isFavorite) && (
                      <div
                        className="absolute top-0 right-4 h-7 w-4 rounded-b-sm bg-[#D97706] shadow-xs"
                        aria-hidden="true"
                      />
                    )}

                    {/* Top Seal Info */}
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold tracking-wider text-[#FDE68A] uppercase">
                      <span className="inline-flex items-center gap-1">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>{tr(cat.sw, cat.en)}</span>
                      </span>
                      <span className="tabular-nums text-white/80">{entry.entryDate}</span>
                    </div>

                    {/* Gold-Trimmed Center Cover Plate (Shows Title Only — Body Sealed Inside!) */}
                    <div className="my-5 rounded-lg border border-[#D4AF37]/50 bg-black/20 px-3.5 py-3">
                      <h3 className="line-clamp-2 font-serif text-base font-bold leading-snug text-white">
                        {entry.title}
                      </h3>
                      <p className="mt-1 truncate text-[11px] text-emerald-100/80">
                        {entry.folderName}
                      </p>
                    </div>

                    {/* Bottom Cover Footer */}
                    <div className="flex items-center justify-between pr-10 text-[11px] text-slate-200 tabular-nums">
                      <span>
                        {entry.wordCount} {tr('maneno', 'words')}
                        {attachmentTotal > 0 ? ` · ${attachmentTotal} ${tr('faili', 'att.')}` : ''}
                      </span>
                    </div>
                  </button>

                  {/* Single Clean Three-Dots Menu on Cover Bottom-Right */}
                  <div className="absolute right-2.5 bottom-2.5 z-20">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setHeaderMenuOpen(false);
                        setOpenEntryMenuId((prev) => (prev === entry.id ? null : entry.id));
                      }}
                      aria-label={tr('Chaguzi za daftari', 'Notebook options')}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/25 text-white/90 transition-colors hover:bg-black/45"
                    >
                      <MoreVertical className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {isMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setOpenEntryMenuId(null)}
                          aria-hidden="true"
                        />
                        <div className="absolute right-0 bottom-10 z-50 w-56 rounded-2xl border border-stone-200 bg-white py-1.5 text-slate-800 shadow-2xl">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenEntryMenuId(null);
                              setSelectedEntryId(entry.id);
                            }}
                            className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-[#075E54] hover:bg-stone-50"
                          >
                            <BookOpen className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                            <span>{tr('Fungua Kusoma', 'Open & Read')}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isDownloadingThis}
                            onClick={() => {
                              setOpenEntryMenuId(null);
                              void handleExportPdf(entry);
                            }}
                            className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50 disabled:opacity-60"
                          >
                            {isDownloadingThis ? (
                              <Loader2 className="h-4 w-4 animate-spin text-[#075E54]" aria-hidden="true" />
                            ) : (
                              <FileDown className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                            )}
                            <span>{tr('Pakua PDF', 'Download PDF')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenEntryMenuId(null);
                              void patchDiaryEntryFlags(user.uid, entry.id, {
                                isFavorite: !entry.isFavorite,
                              });
                            }}
                            className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                          >
                            <Star
                              className={`h-4 w-4 ${
                                entry.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-500'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{entry.isFavorite ? tr('Ondoa Kipendwa', 'Unstar') : tr('Weka Kipendwa', 'Star Entry')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenEntryMenuId(null);
                              void patchDiaryEntryFlags(user.uid, entry.id, {
                                isPinned: !entry.isPinned,
                              });
                            }}
                            className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                          >
                            <Pin className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                            <span>{entry.isPinned ? tr('Ondoa Pin', 'Unpin') : tr('Bandika Juu (Pin)', 'Pin to Top')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenEntryMenuId(null);
                              startEditEntry(entry);
                            }}
                            className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                          >
                            <Edit3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                            <span>{tr('Hariri', 'Edit Entry')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenEntryMenuId(null);
                              handleDuplicateEntry(entry);
                            }}
                            className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                          >
                            <Copy className="h-4 w-4 text-slate-600" aria-hidden="true" />
                            <span>{tr('Nakili kama Mpya', 'Duplicate as New')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenEntryMenuId(null);
                              void patchDiaryEntryFlags(user.uid, entry.id, {
                                isArchived: !entry.isArchived,
                              }).then(() =>
                                onToast(
                                  entry.isArchived
                                    ? tr('Imerejeshwa kwenye mafaili hai.', 'Restored to active diary.')
                                    : tr('Imehamishiwa kwenye kumbukumbu.', 'Moved to archive.')
                                )
                              );
                            }}
                            className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
                          >
                            {entry.isArchived ? (
                              <ArchiveRestore className="h-4 w-4 text-teal-600" aria-hidden="true" />
                            ) : (
                              <Archive className="h-4 w-4 text-amber-600" aria-hidden="true" />
                            )}
                            <span>{entry.isArchived ? tr('Rejesha', 'Restore') : tr('Hifadhi Nyuma (Archive)', 'Archive')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenEntryMenuId(null);
                              handleDeleteEntry(entry);
                            }}
                            className="flex min-h-[38px] w-full items-center gap-2.5 border-t border-stone-100 px-3.5 text-left text-xs font-bold text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" />
                            <span>{tr('Futa Faili', 'Delete Entry')}</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      {pinSettingsModalOverlay && (typeof document !== 'undefined'
        ? createPortal(pinSettingsModalOverlay, document.body)
        : pinSettingsModalOverlay)}
    </div>
  );
};
