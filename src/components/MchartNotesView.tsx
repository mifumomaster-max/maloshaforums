import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Code2,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileCode2,
  FileDown,
  FileText,
  FileUp,
  FolderArchive,
  FolderOpen,
  FolderPlus,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  LockOpen,
  MoreVertical,
  Pin,
  Plus,
  Presentation,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useLanguage } from '../context/LanguageContext';
import {
  NotePdfUploadResult,
  uploadNotePdfToCloudinary,
} from '../services/cloudinaryService';
import {
  createMchartCourse,
  createMchartNote,
  deleteMchartCourse,
  deleteMchartNote,
  deleteMchartNotesBatch,
  fetchNoteQuizAttempt,
  fetchProtectedNoteContent,
  fetchUserNoteAccess,
  formatRawTextAsStructuredNote,
  listUserSlideProgress,
  reorderMchartNotesBatch,
  submitNotePaymentRequest,
  subscribeMchartCourses,
  updateMchartCourse,
  updateMchartNote,
} from '../services/forumService';
import {
  CourseFolderColor,
  MchartCourse,
  MchartNote,
  MchartNoteAccess,
  MchartNoteContent,
  NoteLessonSlotKind,
  NoteLockTargetMode,
  NotePresentationMode,
  NotePptxThemeId,
  NoteQuizAttemptRecord,
  NoteQuizCheckpoint,
  NoteQuizConfig,
  NoteTitleAlign,
  normalizeVerificationBadge,
  SlideProgressSummary,
  UserProfile,
} from '../types';
import {
  applyInsertSymbolAtCursor,
  applyMakalaFormatAction,
  captureTextareaScrollSnapshot,
  MakalaFormatAction,
  restoreTextareaSelectionAndScroll,
  TextareaScrollSnapshot,
} from '../utils/makalaSelectionFormatter';
import {
  loadSlideExportHeaderConfig,
  saveSlideExportHeaderConfig,
  SlideExportHeaderConfig,
} from '../utils/exportHeaderSettings';
import {
  downloadNoteAsPdf,
  downloadNoteAsTextFile,
  downloadUploadedPdfFile,
} from '../utils/notePdfGenerator';
import {
  checkpointToSubQuizConfig,
  computeCaAndFinalSummary,
  CourseCaGateContext,
  evaluateNoteCurriculumAccess,
  getCourseNotesOrdered,
  getNoteCurriculumSlotLabel,
  getQuizCheckpoints,
  isCheckpointPassed,
  sanitizeNoteTitleAlign,
  sortMchartNotesList,
  splitNoteBodyByQuizCheckpoints,
} from '../utils/noteQuizEngine';
import { PPTX_THEMES, sanitizeNotePptxTheme } from '../utils/pptxThemes';
import { ExportHeaderEditorModal } from './ExportHeaderEditorModal';
import {
  InlineMediaInsertModal,
  InsertedInlineMedia,
  computeTextAfterInlineMediaInsert,
} from './InlineMediaInsertModal';
import { MakalaFormatToolbar } from './MakalaFormatToolbar';
import { extractPlainTextFromPdfFile, MobilePdfNoteReader } from './MobilePdfNoteReader';
import {
  extractAllCodeBlocksFromNote,
  NoteFormattedRenderer,
} from './NoteFormattedRenderer';
import { NoteLockManageModal } from './NoteLockManageModal';
import { MchartTableBuilderModal } from './MchartTableBuilderModal';
import {
  CertificatePrefillDraft,
  TrainingCertificateStudio,
} from './TrainingCertificateStudio';
import { LiveReadingNoteEditor } from './studio/LiveReadingNoteEditor';
import { createEmptyCheckpoint, NoteQuizBuilderPanel } from './studio/NoteQuizBuilderPanel';
import { NoteQuizRunnerPanel } from './studio/NoteQuizRunnerPanel';
import { PptxSlideDeckViewer } from './studio/PptxSlideDeckViewer';
import {
  FloatingSelectionAnchor,
  SelectionFloatingFormatToolbar,
  computeTextareaSelectionAnchor,
} from './studio/SelectionFloatingFormatToolbar';
import { StudentProgressPanel } from './studio/StudentProgressPanel';

type NoteFileFilter = 'all' | 'pinned' | 'private' | 'code' | 'pdf' | 'archived';

const NOTE_DRAFT_STORAGE_KEY = 'malosha_mchart_note_draft_v1';
const HIGHLIGHT_TOOLBAR_STORAGE_KEY = 'malosha_slide_highlight_toolbar_on';

const COURSE_FOLDER_COLORS: CourseFolderColor[] = [
  'emerald',
  'navy',
  'amber',
  'crimson',
  'teal',
  'plum',
];

const COURSE_FOLDER_PALETTES: Record<
  CourseFolderColor,
  {
    tabBg: string;
    cardBorder: string;
    headerTint: string;
    barFill: string;
    accentText: string;
    swatchHex: string;
    labelSw: string;
    labelEn: string;
  }
> = {
  emerald: {
    tabBg: 'bg-[#075E54] text-white',
    cardBorder: 'border-emerald-200 hover:border-[#075E54]',
    headerTint: 'bg-emerald-50/65',
    barFill: 'bg-[#075E54]',
    accentText: 'text-[#075E54]',
    swatchHex: '#075E54',
    labelSw: 'Kijani',
    labelEn: 'Emerald',
  },
  navy: {
    tabBg: 'bg-[#0E2640] text-white',
    cardBorder: 'border-slate-300 hover:border-[#0E2640]',
    headerTint: 'bg-slate-100/80',
    barFill: 'bg-[#0E2640]',
    accentText: 'text-[#0E2640]',
    swatchHex: '#0E2640',
    labelSw: 'Bluu Kuu',
    labelEn: 'Navy',
  },
  amber: {
    tabBg: 'bg-amber-700 text-white',
    cardBorder: 'border-amber-200 hover:border-amber-700',
    headerTint: 'bg-amber-50/75',
    barFill: 'bg-amber-700',
    accentText: 'text-amber-800',
    swatchHex: '#B45309',
    labelSw: 'Dhahabu',
    labelEn: 'Amber',
  },
  crimson: {
    tabBg: 'bg-rose-800 text-white',
    cardBorder: 'border-rose-200 hover:border-rose-800',
    headerTint: 'bg-rose-50/75',
    barFill: 'bg-rose-800',
    accentText: 'text-rose-800',
    swatchHex: '#9F1239',
    labelSw: 'Damu',
    labelEn: 'Crimson',
  },
  teal: {
    tabBg: 'bg-teal-700 text-white',
    cardBorder: 'border-teal-200 hover:border-teal-700',
    headerTint: 'bg-teal-50/75',
    barFill: 'bg-teal-700',
    accentText: 'text-teal-800',
    swatchHex: '#0F766E',
    labelSw: 'Bahari',
    labelEn: 'Teal',
  },
  plum: {
    tabBg: 'bg-violet-800 text-white',
    cardBorder: 'border-violet-200 hover:border-violet-800',
    headerTint: 'bg-violet-50/75',
    barFill: 'bg-violet-800',
    accentText: 'text-violet-800',
    swatchHex: '#6D28D9',
    labelSw: 'Zambarau',
    labelEn: 'Plum',
  },
};

function stripInlineQuizMarker(text: string, checkpointId: string): string {
  const escaped = checkpointId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text
    .replace(new RegExp(`\\n{0,2}\\[\\[QUIZ:${escaped}\\]\\]\\n{0,2}`, 'gi'), '\n\n')
    .trim();
}

interface MchartNotesViewProps {
  notes: MchartNote[];
  loading: boolean;
  user: User | null;
  userDisplayName: string;
  isAdmin: boolean;
  isSuspended?: boolean;
  readNoteIds?: Set<string>;
  onMarkNoteRead?: (noteId: string) => void;
  onReturnFromSlide?: () => void;
  onSignIn?: () => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
  onRequestConfirm?: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    action: () => Promise<void>;
  }) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatPriceLabel(price?: number, currency = 'TZS'): string {
  const safe = Number(price || 0);
  if (safe <= 0) return '';
  return `${currency} ${safe.toLocaleString()}`;
}

function noteHasCodeBlock(note: MchartNote): boolean {
  return /```|~~~/.test(note.body || '');
}

function noteHasInlineImage(note: MchartNote): boolean {
  return /!\[[^\]]*\]\(https:\/\/[^\s)]+\)/i.test(note.body || '');
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export const MchartNotesView: React.FC<MchartNotesViewProps> = ({
  notes,
  loading,
  user,
  userDisplayName,
  isAdmin,
  isSuspended = false,
  readNoteIds,
  onMarkNoteRead,
  onReturnFromSlide,
  onSignIn,
  onToast,
}) => {
  const { tr, formatTime } = useLanguage();
  const canAuthorNotes = Boolean(user && !isSuspended);
  const draftStorageKey = user?.uid
    ? `${NOTE_DRAFT_STORAGE_KEY}_${user.uid}`
    : NOTE_DRAFT_STORAGE_KEY;

  const canManageNote = (note: MchartNote): boolean =>
    Boolean(user && (isAdmin || (!isSuspended && note.authorId === user.uid && !note.isLocked)));

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [loadingEditNoteId, setLoadingEditNoteId] = useState<string | null>(null);
  const [rawText, setRawText] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [titleAlignInput, setTitleAlignInput] = useState<NoteTitleAlign>('left');
  const [subtitleInput, setSubtitleInput] = useState('');
  const [presentationModeInput, setPresentationModeInput] = useState<NotePresentationMode>('standard');
  const [pptxThemeInput, setPptxThemeInput] = useState<NotePptxThemeId>('office_cobalt');
  const [prerequisiteNoteIdInput, setPrerequisiteNoteIdInput] = useState('');
  const [quizConfigInput, setQuizConfigInput] = useState<NoteQuizConfig | null>(null);
  const [composerActiveCheckpointId, setComposerActiveCheckpointId] = useState<string | null>(null);
  const composerQuizPanelRef = useRef<HTMLDivElement>(null);
  const [composerVisibility, setComposerVisibility] = useState<'public' | 'private'>('public');
  const [pinNote, setPinNote] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [pendingPdf, setPendingPdf] = useState<NotePdfUploadResult | null>(null);
  const [selectedWordCount, setSelectedWordCount] = useState(0);

  // Composer lock/payment options (Owner-only)
  const [composerLockEnabled, setComposerLockEnabled] = useState(false);
  const [composerLockMode, setComposerLockMode] = useState<NoteLockTargetMode>('all');
  const [composerLockPrice, setComposerLockPrice] = useState('5000');
  const [composerLockCurrency, setComposerLockCurrency] = useState('TZS');
  const [composerPayInstructions, setComposerPayInstructions] = useState('');
  const [composerMembers, setComposerMembers] = useState<UserProfile[]>([]);
  const [selectedLockedUids, setSelectedLockedUids] = useState<Set<string>>(new Set());

  const [selectedNote, setSelectedNote] = useState<MchartNote | null>(null);
  const [lockModalNote, setLockModalNote] = useState<MchartNote | null>(null);
  const [pendingDeleteNote, setPendingDeleteNote] = useState<MchartNote | null>(null);
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
  const [bulkDeleteMode, setBulkDeleteMode] = useState<'public' | 'all' | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [fontStep, setFontStep] = useState<'sm' | 'md' | 'lg'>('md');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [readerMoreMenuOpen, setReaderMoreMenuOpen] = useState(false);
  const readerMoreMenuRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<NoteFileFilter>('all');
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const noteBodyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const editorScrollSnapshotRef = useRef<TextareaScrollSnapshot | null>(null);
  const [highlightToolbarEnabled, setHighlightToolbarEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(HIGHLIGHT_TOOLBAR_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const toggleHighlightToolbar = (next: boolean) => {
    setHighlightToolbarEnabled(next);
    if (!next) {
      setComposerFloatingAnchor(null);
    }
    try {
      window.localStorage.setItem(HIGHLIGHT_TOOLBAR_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage error
    }
  };
  const [composerFloatingAnchor, setComposerFloatingAnchor] =
    useState<FloatingSelectionAnchor | null>(null);
  const composerLastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const composerSuppressFloatingUntilRef = useRef<number>(0);
  const [inlineMediaPicker, setInlineMediaPicker] = useState<{
    target: 'composer' | 'live';
    atIndex: number;
    replaceAt: boolean;
  } | null>(null);
  const [tableBuilderState, setTableBuilderState] = useState<{
    target: 'composer' | 'live';
    isOpen: boolean;
    selectedText: string;
    replaceRange: { start: number; end: number };
  } | null>(null);
  const [slideHeaderConfig, setSlideHeaderConfig] = useState<SlideExportHeaderConfig>(() =>
    loadSlideExportHeaderConfig()
  );
  const [headerEditorOpen, setHeaderEditorOpen] = useState(false);
  const [pendingHeaderDownload, setPendingHeaderDownload] = useState<{
    type: 'pdf' | 'md';
    note: MchartNote;
    effectiveBody?: string;
  } | null>(null);

  // Live Reading-Mode Editing & Auto-Save State
  const [liveEditMode, setLiveEditMode] = useState(false);
  const [liveEditTitle, setLiveEditTitle] = useState('');
  const [liveEditTitleAlign, setLiveEditTitleAlign] = useState<NoteTitleAlign>('left');
  const [liveEditSubtitle, setLiveEditSubtitle] = useState('');
  const [liveEditBody, setLiveEditBody] = useState('');
  const [liveEditPresentationMode, setLiveEditPresentationMode] = useState<NotePresentationMode>('standard');
  const [liveEditPptxTheme, setLiveEditPptxTheme] = useState<NotePptxThemeId>('office_cobalt');
  const [liveEditPrereqId, setLiveEditPrereqId] = useState('');
  const [liveEditQuiz, setLiveEditQuiz] = useState<NoteQuizConfig | null>(null);
  const [liveSaveStatus, setLiveSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const liveDirtyRef = useRef(false);
  const liveLastSavedPayloadRef = useRef('');
  const liveEditingNoteIdRef = useRef<string | null>(null);

  // Quiz attempts, Student Progress & Certificate Issuance
  const [activeNoteAttempt, setActiveNoteAttempt] = useState<NoteQuizAttemptRecord | null>(null);
  const [loadingNoteAttempt, setLoadingNoteAttempt] = useState(false);
  const [mySlideProgress, setMySlideProgress] = useState<SlideProgressSummary[]>([]);
  const [progressPanelOpen, setProgressPanelOpen] = useState(false);
  const [certStudioOpen, setCertStudioOpen] = useState(false);
  const [certPrefillDraft, setCertPrefillDraft] = useState<CertificatePrefillDraft | null>(null);
  const [reorderingNoteId, setReorderingNoteId] = useState<string | null>(null);

  // Courses & Structured Curriculum State (up to 30 Levels · 5 Vipindi/Level · Final 60 Marks)
  const [courses, setCourses] = useState<MchartCourse[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [selectedCourseLevel, setSelectedCourseLevel] = useState<number>(1);
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseTitleInput, setCourseTitleInput] = useState('');
  const [courseCodeInput, setCourseCodeInput] = useState('');
  const [courseDescInput, setCourseDescInput] = useState('');
  const [courseTotalLevelsInput, setCourseTotalLevelsInput] = useState<number>(5);
  const [courseVisibilityInput, setCourseVisibilityInput] = useState<'public' | 'private'>('public');
  const [courseColorInput, setCourseColorInput] = useState<CourseFolderColor>('emerald');
  const [savingCourse, setSavingCourse] = useState(false);
  const [pendingDeleteCourse, setPendingDeleteCourse] = useState<MchartCourse | null>(null);
  const [deletingCourseId, setDeletingCourseId] = useState<string | null>(null);

  // Composer Course Slot Assignment State
  const [composerCourseId, setComposerCourseId] = useState('');
  const [composerLevelNumber, setComposerLevelNumber] = useState<number>(1);
  const [composerSessionNumber, setComposerSessionNumber] = useState<number>(1);
  const [composerSlotKind, setComposerSlotKind] = useState<NoteLessonSlotKind>('session');

  // Access & Protected Content State
  const [myAccessByNoteId, setMyAccessByNoteId] = useState<Record<string, MchartNoteAccess | null>>({});
  const [protectedContentMap, setProtectedContentMap] = useState<Record<string, MchartNoteContent>>({});
  const [loadingProtectedContent, setLoadingProtectedContent] = useState(false);
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [submittingPaymentReq, setSubmittingPaymentReq] = useState(false);

  // Real-time subscription to Courses (mchart_courses)
  useEffect(() => {
    const unsub = subscribeMchartCourses(user?.uid, isAdmin, (rows) => {
      setCourses(rows);
    });
    return () => unsub();
  }, [user?.uid, isAdmin]);

  // Restore draft for new note when signed-in user opens composer
  useEffect(() => {
    if (!canAuthorNotes || editingNoteId) return;
    try {
      const saved = window.localStorage.getItem(draftStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          title?: string;
          titleAlign?: NoteTitleAlign;
          subtitle?: string;
          rawText?: string;
          visibility?: 'public' | 'private';
          presentationMode?: NotePresentationMode;
          pptxTheme?: NotePptxThemeId;
        };
        if (!rawText && parsed.rawText) setRawText(parsed.rawText);
        if (!titleInput && parsed.title) setTitleInput(parsed.title);
        if (parsed.titleAlign) setTitleAlignInput(sanitizeNoteTitleAlign(parsed.titleAlign));
        if (!subtitleInput && parsed.subtitle) setSubtitleInput(parsed.subtitle);
        if (parsed.visibility === 'private' || parsed.visibility === 'public') {
          setComposerVisibility(parsed.visibility);
        }
        if (parsed.presentationMode === 'pptx' || parsed.presentationMode === 'standard') {
          setPresentationModeInput(parsed.presentationMode);
        }
        if (parsed.pptxTheme) {
          setPptxThemeInput(sanitizeNotePptxTheme(parsed.pptxTheme));
        }
      }
    } catch {
      // Ignore draft restore errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAuthorNotes, draftStorageKey]);

  // Autosave draft for new notes
  useEffect(() => {
    if (!canAuthorNotes || editingNoteId) return;
    try {
      if (!rawText.trim() && !titleInput.trim() && !subtitleInput.trim()) {
        window.localStorage.removeItem(draftStorageKey);
      } else {
        window.localStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            title: titleInput,
            titleAlign: titleAlignInput,
            subtitle: subtitleInput,
            rawText,
            visibility: composerVisibility,
            presentationMode: presentationModeInput,
            pptxTheme: pptxThemeInput,
          })
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [canAuthorNotes, draftStorageKey, editingNoteId, titleInput, titleAlignInput, subtitleInput, rawText, composerVisibility, presentationModeInput, pptxThemeInput]);

  // Keep selectedNote & lockModalNote synced with live Firestore updates
  const liveSelectedNote = useMemo(() => {
    if (!selectedNote) return null;
    return notes.find((n) => n.id === selectedNote.id) || selectedNote;
  }, [notes, selectedNote]);

  useEffect(() => {
    setReaderMoreMenuOpen(false);
  }, [selectedNote?.id]);

  useEffect(() => {
    if (!readerMoreMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (readerMoreMenuRef.current && !readerMoreMenuRef.current.contains(e.target as Node)) {
        setReaderMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [readerMoreMenuOpen]);

  const liveLockModalNote = useMemo(() => {
    if (!lockModalNote) return null;
    return notes.find((n) => n.id === lockModalNote.id) || lockModalNote;
  }, [notes, lockModalNote]);

  // Load member list when owner selects "Specific Users" lock mode during creation
  useEffect(() => {
    if (!isAdmin || !composerOpen || !composerLockEnabled || composerLockMode !== 'selected') {
      return;
    }
    const unsub = onSnapshot(collection(db, 'users'), (snap) => {
      const list: UserProfile[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            displayName: String(data.displayName || 'Mwanachama'),
            photoURL: String(data.photoURL || ''),
            bio: String(data.bio || ''),
            role: (data.role === 'moderator' ? 'moderator' : 'member') as 'member' | 'moderator',
            verificationBadge: normalizeVerificationBadge(data.verificationBadge),
            topicsCount: Number(data.topicsCount || 0),
            repliesCount: Number(data.repliesCount || 0),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        })
        .filter((u) => u.verificationBadge !== 'owner')
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      setComposerMembers(list);
    });
    return () => unsub();
  }, [isAdmin, composerOpen, composerLockEnabled, composerLockMode]);

  // Fetch current user's access status for all locked notes
  useEffect(() => {
    if (!user) {
      setMyAccessByNoteId({});
      return;
    }
    const lockedIds = notes.filter((n) => n.isLocked).map((n) => n.id);
    if (lockedIds.length === 0) return;

    let cancelled = false;
    Promise.all(
      lockedIds.map(async (noteId) => {
        const rec = await fetchUserNoteAccess(noteId, user.uid);
        return { noteId, rec };
      })
    ).then((results) => {
      if (cancelled) return;
      setMyAccessByNoteId((prev) => {
        const next = { ...prev };
        results.forEach(({ noteId, rec }) => {
          next[noteId] = rec;
        });
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [user, notes]);

  // Real-time access listener on actively viewed locked note (auto-unlocks live!)
  useEffect(() => {
    if (!user || !liveSelectedNote || !liveSelectedNote.isLocked || isAdmin) return;
    const accessRef = doc(db, 'mchart_notes', liveSelectedNote.id, 'access', user.uid);
    const unsub = onSnapshot(
      accessRef,
      (snap) => {
        if (!snap.exists()) {
          setMyAccessByNoteId((prev) => ({ ...prev, [liveSelectedNote.id]: null }));
          return;
        }
        const d = snap.data();
        const st =
          d.status === 'unlocked' || d.status === 'locked' || d.status === 'pending'
            ? d.status
            : 'pending';
        setMyAccessByNoteId((prev) => ({
          ...prev,
          [liveSelectedNote.id]: {
            noteId: liveSelectedNote.id,
            userId: user.uid,
            userName: String(d.userName || userDisplayName),
            status: st,
            paymentReference: String(d.paymentReference || ''),
            createdAt: d.createdAt || null,
            updatedAt: d.updatedAt || null,
          },
        }));
      },
      () => {
        // Ignore read error when doc does not exist yet
      }
    );
    return () => unsub();
  }, [user, liveSelectedNote, isAdmin, userDisplayName]);

  const isNoteLockedForViewer = (note: MchartNote): boolean => {
    if (isAdmin) return false;
    if (!note.isLocked) return false;
    if (!user) return true;
    const access = myAccessByNoteId[note.id];
    if (access?.status === 'unlocked') return false;
    if (note.lockedTargetMode === 'selected') {
      return access?.status === 'locked' || access?.status === 'pending';
    }
    return true;
  };

  // Load protected body & PDF URL automatically when owner or unlocked user opens a locked note
  useEffect(() => {
    if (!liveSelectedNote || !liveSelectedNote.isLocked) return;
    let lockedOut = false;
    if (!isAdmin) {
      if (!user) {
        lockedOut = true;
      } else {
        const access = myAccessByNoteId[liveSelectedNote.id];
        if (access?.status === 'unlocked') {
          lockedOut = false;
        } else if (liveSelectedNote.lockedTargetMode === 'selected') {
          lockedOut = access?.status === 'locked' || access?.status === 'pending';
        } else {
          lockedOut = true;
        }
      }
    }
    if (lockedOut) return;
    if (protectedContentMap[liveSelectedNote.id]) return;

    let cancelled = false;
    setLoadingProtectedContent(true);
    void fetchProtectedNoteContent(liveSelectedNote.id)
      .then((content) => {
        if (cancelled || !content) return;
        setProtectedContentMap((prev) => ({ ...prev, [liveSelectedNote.id]: content }));
      })
      .catch(() => {
        // Handled by fallback or access guard
      })
      .finally(() => {
        if (!cancelled) setLoadingProtectedContent(false);
      });

    return () => {
      cancelled = true;
    };
  }, [liveSelectedNote, isAdmin, user, myAccessByNoteId, protectedContentMap]);

  const openNoteReader = (note: MchartNote) => {
    setActiveNoteAttempt(null);
    setLoadingNoteAttempt(Boolean(user));
    setSelectedNote(note);
    setPaymentRefInput('');
    onMarkNoteRead?.(note.id);
  };

  const resolveNoteWithContent = async (note: MchartNote): Promise<MchartNote> => {
    if (!note.isLocked) return note;
    const cached = protectedContentMap[note.id];
    if (cached) {
      return {
        ...note,
        body: cached.body || note.body,
        pdfUrl: cached.pdfUrl || note.pdfUrl,
        pdfFileName: cached.pdfFileName || note.pdfFileName,
        pdfSize: cached.pdfSize || note.pdfSize,
      };
    }
    const fetched = await fetchProtectedNoteContent(note.id);
    if (fetched) {
      setProtectedContentMap((prev) => ({ ...prev, [note.id]: fetched }));
      return {
        ...note,
        body: fetched.body || note.body,
        pdfUrl: fetched.pdfUrl || note.pdfUrl,
        pdfFileName: fetched.pdfFileName || note.pdfFileName,
        pdfSize: fetched.pdfSize || note.pdfSize,
      };
    }
    return note;
  };

  // Fetch user's academic progress across Slides (for prerequisite checks & badges)
  useEffect(() => {
    if (!user) {
      setMySlideProgress([]);
      return;
    }
    let cancelled = false;
    listUserSlideProgress(user.uid)
      .then((rows) => {
        if (!cancelled) setMySlideProgress(rows);
      })
      .catch(() => {
        // Ignore progress fetch failure
      });
    return () => {
      cancelled = true;
    };
  }, [user, notes.length]);

  // Fetch quiz attempt for actively viewed note
  useEffect(() => {
    if (!user || !liveSelectedNote) {
      setActiveNoteAttempt(null);
      setLoadingNoteAttempt(false);
      return;
    }
    let cancelled = false;
    setActiveNoteAttempt(null);
    setLoadingNoteAttempt(true);
    fetchNoteQuizAttempt(liveSelectedNote.id, user.uid)
      .then((att) => {
        if (!cancelled) setActiveNoteAttempt(att);
      })
      .catch(() => {
        if (!cancelled) setActiveNoteAttempt(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingNoteAttempt(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, liveSelectedNote?.id]);

  const readerScrollRef = useRef<HTMLDivElement>(null);
  const levelCurriculumCardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!liveSelectedNote?.id) return;
    const key = `malosha_note_scroll_${liveSelectedNote.id}`;
    const saved = window.localStorage.getItem(key);
    if (saved) {
      const pos = Number(saved);
      if (Number.isFinite(pos) && pos > 0) {
        window.setTimeout(() => {
          if (readerScrollRef.current) {
            readerScrollRef.current.scrollTop = pos;
          }
        }, 150);
      }
    }
  }, [liveSelectedNote?.id]);

  // Reset live reading-mode editing when switching selected note
  useEffect(() => {
    setLiveEditMode(false);
    setLiveSaveStatus('idle');
    liveDirtyRef.current = false;
    liveLastSavedPayloadRef.current = '';
    liveEditingNoteIdRef.current = liveSelectedNote?.id || null;
  }, [liveSelectedNote?.id]);

  // Debounced 1.5s automatic database save while editing in Live Reading Mode
  useEffect(() => {
    if (!liveEditMode || !liveEditingNoteIdRef.current || !liveDirtyRef.current) return;
    const hasLiveQuiz = Boolean(liveEditQuiz?.enabled && liveEditQuiz.questions.length > 0);
    if (liveEditBody.trim().length < 5 && !hasLiveQuiz) return;

    const noteId = liveEditingNoteIdRef.current;
    const serialized = JSON.stringify({
      title: liveEditTitle,
      titleAlign: liveEditTitleAlign,
      subtitle: liveEditSubtitle,
      rawText: liveEditBody,
      presentationMode: liveEditPresentationMode,
      pptxTheme: liveEditPptxTheme,
      prerequisiteNoteId: liveEditPrereqId,
      quiz: liveEditQuiz,
    });
    if (serialized === liveLastSavedPayloadRef.current) return;

    setLiveSaveStatus('saving');
    const timer = window.setTimeout(async () => {
      try {
        const { updatedBody } = await updateMchartNote(noteId, {
          title: liveEditTitle,
          titleAlign: liveEditTitleAlign,
          subtitle: liveEditSubtitle,
          rawText: liveEditBody,
          presentationMode: liveEditPresentationMode,
          pptxTheme: liveEditPptxTheme,
          prerequisiteNoteId: liveEditPrereqId,
          quiz: liveEditQuiz,
        });
        liveLastSavedPayloadRef.current = serialized;
        liveDirtyRef.current = false;
        setLiveSaveStatus('saved');
        if (updatedBody) {
          setProtectedContentMap((prev) => {
            if (!prev[noteId]) return prev;
            return {
              ...prev,
              [noteId]: {
                ...prev[noteId],
                body: updatedBody,
              },
            };
          });
        }
      } catch {
        setLiveSaveStatus('error');
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [
    liveEditMode,
    liveEditTitle,
    liveEditTitleAlign,
    liveEditSubtitle,
    liveEditBody,
    liveEditPresentationMode,
    liveEditPptxTheme,
    liveEditPrereqId,
    liveEditQuiz,
  ]);

  const passedIdsSet = useMemo(
    () => new Set(mySlideProgress.filter((p) => p.status === 'passed').map((p) => p.noteId)),
    [mySlideProgress]
  );

  // Merge Firestore courses with any virtual course references present on notes
  const mergedCourses = useMemo<MchartCourse[]>(() => {
    const map = new Map<string, MchartCourse>();
    for (const c of courses) {
      map.set(c.id, c);
    }
    for (const n of notes) {
      if (!n.courseId || map.has(n.courseId)) continue;
      map.set(n.courseId, {
        id: n.courseId,
        title: n.courseTitle || 'Course',
        code: '',
        description: '',
        totalLevels: Math.max(1, Number(n.levelNumber) || 1),
        sessionsPerLevel: 5,
        authorId: n.authorId,
        authorName: n.authorName,
        visibility: n.visibility === 'private' ? 'private' : 'public',
        isArchived: false,
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
      });
    }
    return Array.from(map.values()).filter((c) => !c.isArchived);
  }, [courses, notes]);

  const coursesById = useMemo(
    () => new Map(mergedCourses.map((c) => [c.id, c])),
    [mergedCourses]
  );

  const selectedCourse = useMemo(
    () => (selectedCourseId ? coursesById.get(selectedCourseId) || null : null),
    [selectedCourseId, coursesById]
  );

  const notesById = useMemo(
    () => new Map(notes.map((n) => [n.id, n])),
    [notes]
  );

  const computeCourseMetrics = (courseId: string) => {
    const orderedCourseNotes = getCourseNotesOrdered(notes, courseId);
    const courseProgress = mySlideProgress.filter(
      (r) => r.courseId === courseId || orderedCourseNotes.some((n) => n.id === r.noteId)
    );
    const caSummary = computeCaAndFinalSummary(courseProgress, notesById);
    const readCount = orderedCourseNotes.filter(
      (n) => passedIdsSet.has(n.id) || Boolean(readNoteIds?.has(n.id))
    ).length;
    const readingPct =
      orderedCourseNotes.length > 0
        ? Math.min(100, Math.round((readCount / orderedCourseNotes.length) * 100))
        : 0;
    const caContext: CourseCaGateContext = {
      hasCa: caSummary.hasCa,
      caOutOf40: caSummary.caOutOf40,
      rawCaOutOf40: caSummary.rawCaOutOf40,
      carryResitPassed: caSummary.carryResitPassed,
    };
    return {
      orderedCourseNotes,
      courseProgress,
      caSummary,
      readCount,
      readingPct,
      masteryPct: caSummary.effectivePercent,
      caContext,
    };
  };

  const displayedCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedCourses.filter((c) => {
      if (activeFilter === 'private' && c.visibility !== 'private') return false;
      if (!q) return true;
      const inCourseMeta =
        c.title.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q);
      if (inCourseMeta) return true;
      return notes.some(
        (n) =>
          n.courseId === c.id &&
          (n.title.toLowerCase().includes(q) ||
            (n.subtitle || '').toLowerCase().includes(q) ||
            n.body.toLowerCase().includes(q))
      );
    });
  }, [mergedCourses, activeFilter, searchQuery, notes]);

  const sortedNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = notes.filter((n) => {
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        (n.subtitle || '').toLowerCase().includes(q) ||
        (n.courseTitle || '').toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.fileName.toLowerCase().includes(q) ||
        (n.pdfFileName || '').toLowerCase().includes(q)
      );
    });
    return sortMchartNotesList(filtered);
  }, [notes, searchQuery]);

  const filterCounts = useMemo(() => {
    const nonArchived = sortedNotes.filter((n) => !n.isArchived);
    const archived = sortedNotes.filter((n) => n.isArchived);
    return {
      all: nonArchived.length,
      pinned: nonArchived.filter((n) => n.isPinned).length,
      private: nonArchived.filter((n) => n.visibility === 'private').length,
      code: nonArchived.filter((n) => noteHasCodeBlock(n)).length,
      pdf: nonArchived.filter((n) => Boolean(n.pdfUrl || n.pdfFileName)).length,
      archived: archived.length,
      publicTotal: sortedNotes.filter((n) => n.visibility !== 'private').length,
    };
  }, [sortedNotes]);

  const displayedFiles = useMemo(() => {
    if (activeFilter === 'archived') {
      return sortedNotes.filter((n) => n.isArchived);
    }
    const base = searchQuery.trim()
      ? sortedNotes
      : sortedNotes.filter((n) => !n.isArchived);
    if (activeFilter === 'pinned') return base.filter((n) => n.isPinned);
    if (activeFilter === 'private') return base.filter((n) => n.visibility === 'private');
    if (activeFilter === 'code') return base.filter((n) => noteHasCodeBlock(n));
    if (activeFilter === 'pdf') return base.filter((n) => Boolean(n.pdfUrl || n.pdfFileName));
    return base;
  }, [sortedNotes, activeFilter, searchQuery]);

  const standaloneDisplayedFiles = useMemo(() => {
    if (searchQuery.trim() || activeFilter !== 'all') {
      return displayedFiles;
    }
    return displayedFiles.filter((n) => !n.courseId);
  }, [displayedFiles, searchQuery, activeFilter]);

  const previewFormatted = useMemo(() => {
    if (!rawText.trim()) return null;
    return formatRawTextAsStructuredNote(rawText, titleInput, subtitleInput);
  }, [rawText, titleInput, subtitleInput]);

  const rawWordCount = useMemo(() => countWords(rawText), [rawText]);

  const syncSelectionStats = (el: HTMLTextAreaElement | null) => {
    if (!el) {
      setSelectedWordCount(0);
      setComposerFloatingAnchor(null);
      return;
    }
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end <= start) {
      setSelectedWordCount(0);
      setComposerFloatingAnchor(null);
      return;
    }
    const slice = el.value.slice(start, end).trim();
    if (!slice) {
      setSelectedWordCount(0);
      setComposerFloatingAnchor(null);
      return;
    }
    setSelectedWordCount(slice.split(/\s+/).filter(Boolean).length);
    if (!highlightToolbarEnabled) {
      setComposerFloatingAnchor(null);
      return;
    }
    if (Date.now() < composerSuppressFloatingUntilRef.current) return;
    setComposerFloatingAnchor(
      computeTextareaSelectionAnchor(el, composerLastPointerRef.current)
    );
  };

  const dismissComposerFloatingToolbar = () => {
    composerSuppressFloatingUntilRef.current = Date.now() + 280;
    setComposerFloatingAnchor(null);
  };

  const syncSelectionStatsRef = useRef(syncSelectionStats);
  syncSelectionStatsRef.current = syncSelectionStats;

  useEffect(() => {
    if (!composerOpen || showPreview || typeof document === 'undefined') return;
    const handleSelectionChange = () => {
      const target = noteBodyTextareaRef.current;
      if (target && document.activeElement === target) {
        syncSelectionStatsRef.current(target);
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [composerOpen, showPreview]);

  const handleApplyFormat = (action: MakalaFormatAction, fallbackSample: string) => {
    const el = noteBodyTextareaRef.current;
    const { nextBody, nextSelStart, nextSelEnd, snapshot } = applyMakalaFormatAction(
      rawText,
      el,
      action,
      fallbackSample
    );
    setRawText(nextBody);
    setShowPreview(false);
    restoreTextareaSelectionAndScroll(el, nextSelStart, nextSelEnd, snapshot);
    window.requestAnimationFrame(() => {
      syncSelectionStats(noteBodyTextareaRef.current);
    });
  };

  const handleAutoFormatNote = () => {
    if (!rawText.trim()) return;
    const formatted = formatRawTextAsStructuredNote(rawText, titleInput, subtitleInput);
    if (!titleInput.trim() && formatted.title) {
      setTitleInput(formatted.title);
    }
    if (!subtitleInput.trim() && formatted.subtitle) {
      setSubtitleInput(formatted.subtitle);
    }
    setRawText(formatted.body);
    onToast(
      tr(
        'Slide zimepangwa kisomi na code/amri zimehifadhiwa kwenye kisanduku cha kunakili!',
        'Slides structured cleanly with code & commands isolated!'
      )
    );
  };

  const handleAutoFormatLiveNote = () => {
    if (!liveEditBody.trim()) return;
    const formatted = formatRawTextAsStructuredNote(
      liveEditBody,
      liveEditTitle,
      liveEditSubtitle
    );
    if (!liveEditTitle.trim() && formatted.title) {
      setLiveEditTitle(formatted.title);
    }
    if (!liveEditSubtitle.trim() && formatted.subtitle) {
      setLiveEditSubtitle(formatted.subtitle);
    }
    liveDirtyRef.current = true;
    setLiveEditBody(formatted.body);
    onToast(
      tr(
        'Slide zimepangwa kisomi na zitahifadhiwa moja kwa moja!',
        'Slide formatted and queued for auto-save!'
      )
    );
  };

  const handleInsertSymbol = (symbol: string) => {
    const el = noteBodyTextareaRef.current;
    const { nextBody, nextSelStart, nextSelEnd, snapshot } = applyInsertSymbolAtCursor(
      rawText,
      el,
      symbol
    );
    setRawText(nextBody);
    setShowPreview(false);
    restoreTextareaSelectionAndScroll(el, nextSelStart, nextSelEnd, snapshot);
  };

  const handleInsertQuizHereInComposer = () => {
    const el = noteBodyTextareaRef.current;
    const snap = captureTextareaScrollSnapshot(el);
    const existingCheckpoints = getQuizCheckpoints(quizConfigInput, true);
    const newChk = createEmptyCheckpoint(existingCheckpoints.length + 1, 'middle');
    const nextCheckpoints = [...existingCheckpoints, newChk];
    const flattened = nextCheckpoints.flatMap((c) => c.questions);
    const totalPass = nextCheckpoints.reduce(
      (sum, c) => sum + (c.questions.length > 0 ? c.passMarks : 0),
      0
    );

    const nextQuiz: NoteQuizConfig = {
      enabled: flattened.length > 0,
      title: quizConfigInput?.title || titleInput.trim() || '',
      placement:
        nextCheckpoints.length === 1
          ? nextCheckpoints[0].placement
          : quizConfigInput?.placement || 'middle',
      passMarks: totalPass || newChk.passMarks,
      revealAnswerOnWrong: quizConfigInput?.revealAnswerOnWrong ?? false,
      carryCooldownKey: quizConfigInput?.carryCooldownKey ?? '1h',
      maxAttemptsBeforeCarry: quizConfigInput?.maxAttemptsBeforeCarry ?? 6,
      questions: flattened,
      checkpoints: nextCheckpoints,
    };

    const start = el?.selectionStart ?? rawText.length;
    const end = el?.selectionEnd ?? rawText.length;
    const before = rawText.slice(0, start);
    const after = rawText.slice(end);
    const sepBefore = before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
    const sepAfter = after && !after.startsWith('\n\n') ? (after.startsWith('\n') ? '\n' : '\n\n') : '';
    const token = `[[QUIZ:${newChk.id}]]`;
    const nextBody = `${before}${sepBefore}${token}${sepAfter}${after}`;
    const cursorPos = before.length + sepBefore.length + token.length;

    setRawText(nextBody);
    setQuizConfigInput(nextQuiz);
    setComposerActiveCheckpointId(newChk.id);
    setShowPreview(false);
    restoreTextareaSelectionAndScroll(el, cursorPos, cursorPos, snap);

    window.requestAnimationFrame(() => {
      composerQuizPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    onToast(
      tr(
        'Kituo cha maswali kimewekwa mahali hapo! Tunga au chagua maswali ya kituo hicho hapa chini.',
        'Quiz checkpoint inserted at cursor! Add or edit this checkpoint’s questions below.'
      )
    );
  };

  const handleOpenInlineMediaFor = (target: 'composer' | 'live', explicitOffset?: number) => {
    const el = target === 'composer' ? noteBodyTextareaRef.current : null;
    const currentBody = target === 'live' ? liveEditBody : rawText;
    editorScrollSnapshotRef.current = captureTextareaScrollSnapshot(el);
    if (target === 'composer') setShowPreview(false);
    setInlineMediaPicker({
      target,
      atIndex:
        typeof explicitOffset === 'number'
          ? explicitOffset
          : el?.selectionStart ?? currentBody.length,
      replaceAt: false,
    });
  };

  const handleOpenTableBuilderFor = (
    target: 'composer' | 'live',
    explicitOffset?: number,
    explicitSelectedText?: string
  ) => {
    if (target === 'composer') setShowPreview(false);
    const el = target === 'composer' ? noteBodyTextareaRef.current : null;
    const currentBody = target === 'live' ? liveEditBody : rawText;
    editorScrollSnapshotRef.current = captureTextareaScrollSnapshot(el);
    const start =
      typeof explicitOffset === 'number'
        ? explicitOffset
        : el?.selectionStart ?? currentBody.length;
    const end =
      typeof explicitOffset === 'number'
        ? explicitOffset
        : el?.selectionEnd ?? currentBody.length;
    const sel =
      typeof explicitSelectedText === 'string'
        ? explicitSelectedText
        : currentBody.slice(start, end);
    setTableBuilderState({
      target,
      isOpen: true,
      selectedText: sel,
      replaceRange: { start, end },
    });
  };

  const handleInsertMarkdownTable = (mdTable: string) => {
    const target = tableBuilderState?.target || 'composer';
    const currentBody = target === 'live' ? liveEditBody : rawText;
    const range = tableBuilderState?.replaceRange || {
      start: currentBody.length,
      end: currentBody.length,
    };
    const before = currentBody.slice(0, range.start);
    const after = currentBody.slice(range.end);
    const sepBefore = before && !before.endsWith('\n') ? '\n\n' : '';
    const sepAfter = after && !after.startsWith('\n') ? '\n\n' : '';
    const trimmedTable = mdTable.trim();
    const newFullText = `${before}${sepBefore}${trimmedTable}${sepAfter}${after}`;
    if (target === 'live') {
      liveDirtyRef.current = true;
      setLiveEditBody(newFullText);
    } else {
      setRawText(newFullText);
    }
    setTableBuilderState(null);
    onToast(tr('Jedwali limechomekwa kikamilifu!', 'Table inserted successfully!'), 'success');
    const cursor = before.length + sepBefore.length + trimmedTable.length;
    if (target === 'composer') {
      const el = noteBodyTextareaRef.current;
      const snap = editorScrollSnapshotRef.current || captureTextareaScrollSnapshot(el);
      restoreTextareaSelectionAndScroll(el, cursor, cursor, snap);
    }
  };

  const handleCopyShortLink = async (note: MchartNote) => {
    const url = `${window.location.origin}/n/${note.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareId(note.id);
      window.setTimeout(() => setCopiedShareId((c) => (c === note.id ? null : c)), 2200);
      onToast(
        tr(
          `Link fupi la "${note.title}" limenakiliwa!`,
          `Short share link for "${note.title}" copied!`
        )
      );
    } catch {
      onToast(url);
    }
  };

  const handleToggleLiveEditMode = async (note: MchartNote) => {
    if (!canManageNote(note)) return;
    if (liveEditMode) {
      // Flush unsaved changes immediately when closing live reading edit switch
      const hasLiveQuiz = Boolean(liveEditQuiz?.enabled && liveEditQuiz.questions.length > 0);
      if (liveDirtyRef.current && (liveEditBody.trim().length >= 5 || hasLiveQuiz)) {
        setLiveSaveStatus('saving');
        try {
          const { updatedBody } = await updateMchartNote(note.id, {
            title: liveEditTitle,
            titleAlign: liveEditTitleAlign,
            subtitle: liveEditSubtitle,
            rawText: liveEditBody,
            presentationMode: liveEditPresentationMode,
            pptxTheme: liveEditPptxTheme,
            prerequisiteNoteId: liveEditPrereqId,
            quiz: liveEditQuiz,
          });
          liveDirtyRef.current = false;
          setLiveSaveStatus('saved');
          if (updatedBody) {
            setProtectedContentMap((prev) => {
              if (!prev[note.id]) return prev;
              return { ...prev, [note.id]: { ...prev[note.id], body: updatedBody } };
            });
          }
          onToast(tr('Mabadiliko yamehifadhiwa kikamilifu!', 'Live changes saved!'));
        } catch {
          setLiveSaveStatus('error');
          onToast(tr('Imeshindwa kuhifadhi mabadiliko ya mwisho.', 'Could not save final changes.'), 'error');
        }
      }
      setLiveEditMode(false);
      return;
    }

    try {
      const resolved = await resolveNoteWithContent(note);
      liveEditingNoteIdRef.current = note.id;
      const align = sanitizeNoteTitleAlign(resolved.titleAlign);
      const sub = resolved.subtitle || '';
      const bodyStr = resolved.body || '';
      const pMode: NotePresentationMode =
        resolved.presentationMode === 'pptx' ? 'pptx' : 'standard';
      const pTheme = sanitizeNotePptxTheme(resolved.pptxTheme);
      const prereq = resolved.prerequisiteNoteId || '';
      const quizCfg = resolved.quiz || null;
      setLiveEditTitle(resolved.title);
      setLiveEditTitleAlign(align);
      setLiveEditSubtitle(sub);
      setLiveEditBody(bodyStr);
      setLiveEditPresentationMode(pMode);
      setLiveEditPptxTheme(pTheme);
      setLiveEditPrereqId(prereq);
      setLiveEditQuiz(quizCfg);
      liveLastSavedPayloadRef.current = JSON.stringify({
        title: resolved.title,
        titleAlign: align,
        subtitle: sub,
        rawText: bodyStr,
        presentationMode: pMode,
        pptxTheme: pTheme,
        prerequisiteNoteId: prereq,
        quiz: quizCfg,
      });
      liveDirtyRef.current = false;
      setLiveSaveStatus('idle');
      setLiveEditMode(true);
    } catch {
      onToast(
        tr('Imeshindwa kufungua uhariri wa moja kwa moja.', 'Failed to start live editing.'),
        'error'
      );
    }
  };

  const handleMoveNoteOrder = async (note: MchartNote, direction: 'up' | 'down') => {
    if (!canManageNote(note) || reorderingNoteId) return;
    // Build the reorderable sibling list strictly within what the current user is permitted to update
    const group = isAdmin
      ? displayedFiles.filter((n) => Boolean(n.isPinned) === Boolean(note.isPinned))
      : displayedFiles.filter(
          (n) => Boolean(n.isPinned) === Boolean(note.isPinned) && canManageNote(n)
        );
    const idx = group.findIndex((n) => n.id === note.id);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= group.length) return;

    const reordered = [...group];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    // Assign clean sequential sortOrder slots preserving non-admin safety
    const baseOffset = note.isPinned ? 0 : 10000;
    const payload = reordered.map((item, position) => ({
      noteId: item.id,
      sortOrder: baseOffset + position * 10,
    }));

    setReorderingNoteId(note.id);
    try {
      await reorderMchartNotesBatch(payload);
      onToast(
        tr('Mpangilio wa slide umesasishwa!', 'Slide order updated!')
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kubadili mpangilio.', 'Failed to reorder slides.'),
        'error'
      );
    } finally {
      setReorderingNoteId(null);
    }
  };

  const resetComposer = () => {
    setEditingNoteId(null);
    setRawText('');
    setTitleInput('');
    setTitleAlignInput('left');
    setSubtitleInput('');
    setPresentationModeInput('standard');
    setPptxThemeInput('office_cobalt');
    setPrerequisiteNoteIdInput('');
    setQuizConfigInput(null);
    setComposerActiveCheckpointId(null);
    setComposerCourseId('');
    setComposerLevelNumber(1);
    setComposerSessionNumber(1);
    setComposerSlotKind('session');
    setComposerVisibility('public');
    setPinNote(false);
    setPendingPdf(null);
    setShowPreview(false);
    setSelectedWordCount(0);
    setComposerLockEnabled(false);
    setComposerLockMode('all');
    setSelectedLockedUids(new Set());
    setInlineMediaPicker(null);
    setComposerOpen(false);
  };

  const openCourseModalForCreate = () => {
    setEditingCourseId(null);
    setCourseTitleInput('');
    setCourseCodeInput('');
    setCourseDescInput('');
    setCourseTotalLevelsInput(5);
    setCourseVisibilityInput('public');
    setCourseColorInput(COURSE_FOLDER_COLORS[mergedCourses.length % COURSE_FOLDER_COLORS.length]);
    setCourseModalOpen(true);
  };

  const openCourseModalForEdit = (course: MchartCourse) => {
    setEditingCourseId(course.id);
    setCourseTitleInput(course.title);
    setCourseCodeInput(course.code || '');
    setCourseDescInput(course.description || '');
    setCourseTotalLevelsInput(Math.min(30, Math.max(1, Number(course.totalLevels) || 1)));
    setCourseVisibilityInput(course.visibility === 'private' ? 'private' : 'public');
    setCourseColorInput(course.colorTheme || 'emerald');
    setCourseModalOpen(true);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canAuthorNotes || savingCourse) return;
    if (courseTitleInput.trim().length < 2) {
      onToast(tr('Weka jina la Course kwanza.', 'Please enter a course title.'), 'error');
      return;
    }
    setSavingCourse(true);
    try {
      if (editingCourseId) {
        await updateMchartCourse(editingCourseId, {
          title: courseTitleInput,
          code: courseCodeInput,
          description: courseDescInput,
          totalLevels: courseTotalLevelsInput,
          colorTheme: courseColorInput,
          visibility: courseVisibilityInput,
        });
        onToast(tr('Course imesasishwa!', 'Course updated!'));
      } else {
        const created = await createMchartCourse(user, userDisplayName, {
          title: courseTitleInput,
          code: courseCodeInput,
          description: courseDescInput,
          totalLevels: courseTotalLevelsInput,
          colorTheme: courseColorInput,
          visibility: courseVisibilityInput,
        });
        setSelectedCourseId(created.id);
        setSelectedCourseLevel(1);
        onToast(
          tr(
            `Course "${created.title}" imeundwa yenye Level 1–${created.totalLevels}!`,
            `Course "${created.title}" created with Levels 1–${created.totalLevels}!`
          )
        );
      }
      setCourseModalOpen(false);
      setEditingCourseId(null);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kuhifadhi course.', 'Failed to save course.'),
        'error'
      );
    } finally {
      setSavingCourse(false);
    }
  };

  const executeDeleteCourse = async (course: MchartCourse) => {
    if (!user || deletingCourseId) return;
    setDeletingCourseId(course.id);
    try {
      await deleteMchartCourse(course.id);
      if (selectedCourseId === course.id) setSelectedCourseId(null);
      setPendingDeleteCourse(null);
      onToast(tr('Course imefutwa. Mafaili yake yanasalia kwenye kumbukumbu.', 'Course deleted.'));
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kufuta course.', 'Failed to delete course.'),
        'error'
      );
    } finally {
      setDeletingCourseId(null);
    }
  };

  const openComposerForCourseSlot = (
    course: MchartCourse,
    slotKind: NoteLessonSlotKind,
    levelNum = 1,
    sessionNum = 1
  ) => {
    resetComposer();
    setComposerCourseId(course.id);
    setComposerSlotKind(slotKind);
    setComposerLevelNumber(
      slotKind === 'final_exam' || slotKind === 'carry_exam'
        ? 1
        : Math.min(course.totalLevels, Math.max(1, levelNum))
    );
    setComposerSessionNumber(slotKind === 'session' ? Math.min(5, Math.max(1, sessionNum)) : 1);
    setComposerVisibility(course.visibility === 'private' ? 'private' : 'public');

    if (slotKind === 'final_exam') {
      setTitleInput(`${course.title} — ${tr('Mtihani wa Mwisho (60 Marks)', 'Final Examination (60 Marks)')}`);
      setSubtitleInput(tr('Mtihani wa kuhitimu Course nzima · Alama 60 + CA 40 = 100', 'Final Course Exam · 60 Marks + CA 40 = 100'));
      setQuizConfigInput({
        enabled: true,
        placement: 'start',
        title: `${course.title} · FINAL EXAM`,
        passMarks: 30,
        revealAnswerOnWrong: false,
        carryCooldownKey: '1h',
        maxAttemptsBeforeCarry: 6,
        assessmentRole: 'final_exam',
        examPaperHeader: {
          isNectaStyle: true,
          institutionName: 'THE UNITED REPUBLIC OF TANZANIA · MALOSHA EXAMINATIONS',
          examTitle: `${course.title.toUpperCase()} — FINAL EXAMINATION`,
          subjectCode: course.code || 'FINAL-60',
          timeAllowed: 'MUDA: SAA 2:30',
          instructions: 'Jibu maswali yote kwa umakini. Alama 60 za Mtihani wa Mwisho pamoja na CA 40.',
        },
        questions: [],
      });
    } else if (slotKind === 'carry_exam') {
      setTitleInput(`${course.title} — ${tr('Mtihani Maalum wa Carry-Over (40 Marks)', 'Special Carry-Over Exam (40 Marks)')}`);
      setSubtitleInput(tr('Kwa waliopata chini ya 20/40 kwenye CA · Faulu >= 20/40 ufungue Final Exam', 'For students with CA < 20/40 · Score >= 20/40 to qualify for Final Exam'));
      setQuizConfigInput({
        enabled: true,
        placement: 'start',
        title: `${course.title} · CARRY-OVER EXAM (40)`,
        passMarks: 20,
        revealAnswerOnWrong: false,
        carryCooldownKey: '1h',
        maxAttemptsBeforeCarry: 6,
        assessmentRole: 'ca_resit',
        examPaperHeader: {
          isNectaStyle: true,
          institutionName: 'MALOSHA ACADEMIC INSTITUTE · SPECIAL CARRY-OVER',
          examTitle: `${course.title.toUpperCase()} — SPECIAL CARRY-OVER (40 MARKS)`,
          subjectCode: course.code ? `${course.code}-CARRY` : 'CARRY-40',
          timeAllowed: 'MUDA: SAA 1:30',
          instructions: 'Fikisha angalau alama 20/40 ili kufungua Mtihani wa Mwisho wa alama 60.',
        },
        questions: [],
      });
    } else if (slotKind === 'level_exam') {
      setTitleInput(`${course.title} — ${tr(`Mtihani wa Level ${levelNum}`, `Level ${levelNum} Exam`)}`);
      setSubtitleInput(tr(`Faulu mtihani huu ili kufungua notes za Level ${levelNum + 1}`, `Pass this exam to unlock Level ${levelNum + 1}`));
      setQuizConfigInput({
        enabled: true,
        placement: 'start',
        title: `Level ${levelNum} Exam`,
        passMarks: 5,
        revealAnswerOnWrong: false,
        carryCooldownKey: '1h',
        maxAttemptsBeforeCarry: 6,
        assessmentRole: 'ca_exercise',
        examPaperHeader: {
          isNectaStyle: true,
          institutionName: 'MALOSHA FORUMS · CONTINUOUS ASSESSMENT',
          examTitle: `${course.title.toUpperCase()} — LEVEL ${levelNum} EXAM`,
          subjectCode: course.code ? `${course.code}-L${levelNum}` : `LVL-${levelNum}`,
          timeAllowed: 'MUDA: SAA 1:00',
          instructions: `Jibu maswali yote ya Level ${levelNum} ili ufungue notes za Level ${levelNum + 1}.`,
        },
        questions: [],
      });
    } else {
      setTitleInput(tr(`Level ${levelNum} · Kipindi ${sessionNum}: `, `Level ${levelNum} · Session ${sessionNum}: `));
      setSubtitleInput(`${course.title}`);
      setQuizConfigInput({
        enabled: true,
        placement: 'end',
        title: tr(`Maswali ya Kipindi ${sessionNum} (Level ${levelNum})`, `Level ${levelNum} · Session ${sessionNum} Questions`),
        passMarks: 1,
        revealAnswerOnWrong: false,
        carryCooldownKey: '1h',
        maxAttemptsBeforeCarry: 6,
        assessmentRole: 'ca_exercise',
        questions: [],
      });
    }

    setComposerOpen(true);
  };

  const startEditNote = async (note: MchartNote) => {
    if (!canManageNote(note) || loadingEditNoteId) return;
    setLoadingEditNoteId(note.id);
    try {
      const resolved = await resolveNoteWithContent(note);
      setEditingNoteId(note.id);
      setTitleInput(resolved.title);
      setTitleAlignInput(sanitizeNoteTitleAlign(resolved.titleAlign));
      setSubtitleInput(resolved.subtitle || '');
      setPresentationModeInput(resolved.presentationMode === 'pptx' ? 'pptx' : 'standard');
      setPptxThemeInput(sanitizeNotePptxTheme(resolved.pptxTheme));
      setRawText(resolved.body || '');
      setPrerequisiteNoteIdInput(resolved.prerequisiteNoteId || '');
      setQuizConfigInput(resolved.quiz || null);
      setComposerActiveCheckpointId(null);
      setComposerCourseId(resolved.courseId || '');
      setComposerSlotKind(
        resolved.lessonSlotKind ||
          (resolved.quiz?.assessmentRole === 'final_exam' ? 'final_exam' : 'session')
      );
      setComposerLevelNumber(Math.min(30, Math.max(1, Number(resolved.levelNumber) || 1)));
      setComposerSessionNumber(Math.min(5, Math.max(1, Number(resolved.sessionNumber) || 1)));
      setComposerVisibility(resolved.visibility === 'private' ? 'private' : 'public');
      setPinNote(Boolean(resolved.isPinned));
      setPendingPdf(null);
      setShowPreview(false);
      setComposerLockEnabled(Boolean(resolved.isLocked));
      setSelectedNote(null);
      setComposerOpen(true);
    } catch {
      onToast(tr('Imeshindwa kufungua faili kwa uhariri.', 'Failed to load file for editing.'), 'error');
    } finally {
      setLoadingEditNoteId(null);
    }
  };

  const handlePdfPicked = async (file: File | undefined) => {
    if (!file || !user || !canAuthorNotes) return;
    setUploadingPdf(true);
    try {
      const [uploaded, extractedText] = await Promise.all([
        uploadNotePdfToCloudinary(file),
        extractPlainTextFromPdfFile(file),
      ]);
      setPendingPdf(uploaded);
      if (!titleInput.trim()) {
        const cleanName = uploaded.fileName
          .replace(/\.pdf$/i, '')
          .replace(/[_-]+/g, ' ')
          .trim();
        if (cleanName) setTitleInput(cleanName);
      }
      if (!rawText.trim() && extractedText.trim().length >= 10) {
        setRawText(extractedText);
      }
      onToast(
        tr(
          `PDF "${uploaded.fileName}" imepakiwa tayari kusomwa ndani ya mfumo.`,
          `PDF "${uploaded.fileName}" uploaded and ready for in-app reading.`
        )
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kupakia faili la PDF.', 'Failed to upload PDF file.'),
        'error'
      );
    } finally {
      setUploadingPdf(false);
    }
  };

  const handlePublishNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canAuthorNotes || publishing || uploadingPdf) return;

    let effectiveQuiz = quizConfigInput;
    const effectiveRawText = rawText;

    const hasActiveQuiz = Boolean(effectiveQuiz?.enabled && effectiveQuiz.questions.length > 0);
    if (effectiveRawText.trim().length < 5 && !pendingPdf && !hasActiveQuiz) {
      onToast(
        tr(
          'Bandika maandishi ya notes, pakia PDF, au ongeza angalau swali 1.',
          'Please paste note text, upload a PDF, or add at least 1 quiz question.'
        ),
        'error'
      );
      return;
    }

    const selectedCourseObj = composerCourseId ? coursesById.get(composerCourseId) : undefined;
    const resolvedSlotMeta = composerCourseId
      ? {
          courseId: composerCourseId,
          courseTitle: selectedCourseObj?.title || 'Course',
          levelNumber:
            composerSlotKind === 'final_exam' || composerSlotKind === 'carry_exam'
              ? 0
              : composerLevelNumber,
          sessionNumber: composerSlotKind === 'session' ? composerSessionNumber : 0,
          lessonSlotKind: composerSlotKind,
        }
      : {
          courseId: '',
          courseTitle: '',
          levelNumber: 0,
          sessionNumber: 0,
          lessonSlotKind: undefined,
        };

    if (composerCourseId && effectiveQuiz) {
      effectiveQuiz = {
        ...effectiveQuiz,
        assessmentRole:
          composerSlotKind === 'final_exam'
            ? 'final_exam'
            : composerSlotKind === 'carry_exam'
              ? 'ca_resit'
              : effectiveQuiz.assessmentRole || 'ca_exercise',
      };
    }

    if (editingNoteId) {
      setPublishing(true);
      try {
        const { updatedBody } = await updateMchartNote(editingNoteId, {
          title: titleInput,
          titleAlign: titleAlignInput,
          subtitle: subtitleInput,
          presentationMode: presentationModeInput,
          pptxTheme: pptxThemeInput,
          rawText: effectiveRawText,
          prerequisiteNoteId: prerequisiteNoteIdInput,
          quiz: effectiveQuiz,
          visibility: composerVisibility,
          isPinned: pinNote,
          ...resolvedSlotMeta,
        });
        if (updatedBody) {
          setProtectedContentMap((prev) => {
            if (!prev[editingNoteId]) return prev;
            return {
              ...prev,
              [editingNoteId]: {
                ...prev[editingNoteId],
                body: updatedBody,
              },
            };
          });
        }
        resetComposer();
        onToast(tr('Mabadiliko ya faili la notes yamehifadhiwa!', 'Study file updated!'));
      } catch (err) {
        onToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kuhifadhi mabadiliko.', 'Failed to update note.'),
          'error'
        );
      } finally {
        setPublishing(false);
      }
      return;
    }

    const allowOwnerLock = isAdmin && composerLockEnabled;
    const numericPrice = allowOwnerLock
      ? Math.max(0, Math.floor(Number(composerLockPrice.replace(/[^0-9]/g, '') || 0)))
      : 0;

    if (allowOwnerLock && composerLockMode === 'selected' && selectedLockedUids.size === 0) {
      onToast(
        tr(
          'Chagua angalau mwanachama mmoja wa kufungia note hii.',
          'Select at least one member to lock for this note.'
        ),
        'error'
      );
      return;
    }

    setPublishing(true);
    try {
      const lockedUsers = allowOwnerLock
        ? composerMembers
            .filter((m) => selectedLockedUids.has(m.uid))
            .map((m) => ({ uid: m.uid, displayName: m.displayName }))
        : [];

      await createMchartNote(user, userDisplayName, {
        rawText: effectiveRawText,
        title: titleInput,
        titleAlign: titleAlignInput,
        subtitle: subtitleInput,
        presentationMode: presentationModeInput,
        pptxTheme: pptxThemeInput,
        prerequisiteNoteId: prerequisiteNoteIdInput,
        quiz: effectiveQuiz,
        isPinned: pinNote,
        isArchived: false,
        visibility: composerVisibility,
        ...resolvedSlotMeta,
        ...(pendingPdf
          ? {
              pdfUrl: pendingPdf.url,
              pdfFileName: pendingPdf.fileName,
              pdfSize: pendingPdf.fileSize,
            }
          : {}),
        isLocked: allowOwnerLock,
        lockedTargetMode: allowOwnerLock ? composerLockMode : 'all',
        lockPrice: numericPrice,
        lockCurrency: composerLockCurrency,
        paymentInstructions: allowOwnerLock ? composerPayInstructions : '',
        lockedUsers,
      });

      try {
        window.localStorage.removeItem(draftStorageKey);
      } catch {
        // Ignore storage error
      }
      resetComposer();
      onToast(
        composerVisibility === 'private'
          ? tr(
              'Faili lako la binafsi (Private) limehifadhiwa kwa usalama!',
              'Your private slide has been saved!'
            )
          : tr(
              'Faili la Public limepangwa kisomi na kuhifadhiwa!',
              'Public slide formatted and saved!'
            )
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kuhifadhi note.', 'Failed to publish note.'),
        'error'
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleCopyAllCode = async (bodyText: string) => {
    const snippets = extractAllCodeBlocksFromNote(bodyText);
    if (snippets.length === 0) return;
    try {
      await navigator.clipboard.writeText(snippets.join('\n\n'));
      onToast(
        tr(
          `Code / amri ${snippets.length} zimenakiliwa tayari!`,
          `Copied ${snippets.length} code/command block(s)!`
        )
      );
    } catch {
      onToast(tr('Imeshindwa kunakili code.', 'Failed to copy code.'), 'error');
    }
  };

  const isNoteQuizGatedForViewer = (note: MchartNote): boolean => {
    if (isAdmin || (user && note.authorId === user.uid)) return false;
    const caCtx = note.courseId ? computeCourseMetrics(note.courseId).caContext : undefined;
    const curriculumAccess = evaluateNoteCurriculumAccess(note, notes, passedIdsSet, false, caCtx);
    if (curriculumAccess.locked) return true;
    const checkpoints = getQuizCheckpoints(note.quiz, false);
    if (
      note.quiz?.enabled &&
      checkpoints.length > 0 &&
      checkpoints.some((c) => c.placement === 'start' || c.placement === 'middle') &&
      !passedIdsSet.has(note.id)
    ) {
      return true;
    }
    return false;
  };

  const handleDownloadPdf = async (note: MchartNote, overrideCfg?: SlideExportHeaderConfig) => {
    if (isNoteLockedForViewer(note)) {
      openNoteReader(note);
      onToast(
        tr('Lipia note hii kwanza ili uweze kusoma na kupakua PDF.', 'Pay to unlock this note before downloading.'),
        'error'
      );
      return;
    }
    if (isNoteQuizGatedForViewer(note)) {
      openNoteReader(note);
      onToast(
        tr('Jibu na ufaulu maswali ya Slide hii kwanza kabla ya kupakua PDF.', 'Pass the required quiz gate before downloading this PDF.'),
        'error'
      );
      return;
    }
    if (downloadingId === note.id) return;
    setDownloadingId(note.id);
    try {
      const resolved = await resolveNoteWithContent(note);
      if (resolved.pdfUrl && resolved.noteType === 'pdf') {
        await downloadUploadedPdfFile(resolved.pdfUrl, resolved.pdfFileName || resolved.fileName);
      } else {
        await downloadNoteAsPdf(resolved, overrideCfg ?? slideHeaderConfig);
      }
      onToast(
        tr(
          `PDF "${resolved.title}" imepakuliwa kwenye simu yako.`,
          `PDF "${resolved.title}" downloaded to your device.`
        )
      );
    } catch {
      onToast(tr('Imeshindwa kutengeneza PDF.', 'Could not generate PDF.'), 'error');
    } finally {
      setDownloadingId((curr) => (curr === note.id ? null : curr));
    }
  };

  const handleCopyNote = async (note: MchartNote) => {
    if (isNoteLockedForViewer(note) || isNoteQuizGatedForViewer(note)) {
      onToast(
        tr(
          'Slide hii imefungwa — jibu maswali au fungua ruhusa kwanza.',
          'This slide is gated — pass the required quiz or unlock access first.'
        ),
        'error'
      );
      return;
    }
    try {
      const resolved = await resolveNoteWithContent(note);
      const header = resolved.subtitle
        ? `${resolved.title}\n${resolved.subtitle}`
        : resolved.title;
      await navigator.clipboard.writeText(`${header}\n\n${resolved.body}`);
      setCopiedId(note.id);
      window.setTimeout(() => setCopiedId((c) => (c === note.id ? null : c)), 2000);
      onToast(tr('Maandishi ya slide yamenakiliwa.', 'Slide text copied.'));
    } catch {
      onToast(tr('Imeshindwa kunakili.', 'Could not copy.'), 'error');
    }
  };

  const handleSubmitPaymentRequest = async (e: React.FormEvent, note: MchartNote) => {
    e.preventDefault();
    if (!user) {
      onSignIn?.();
      return;
    }
    if (submittingPaymentReq) return;
    setSubmittingPaymentReq(true);
    try {
      await submitNotePaymentRequest(note.id, user, userDisplayName, paymentRefInput);
      setMyAccessByNoteId((prev) => ({
        ...prev,
        [note.id]: {
          noteId: note.id,
          userId: user.uid,
          userName: userDisplayName,
          status: 'pending',
          paymentReference: paymentRefInput,
          createdAt: null,
          updatedAt: null,
        },
      }));
      setPaymentRefInput('');
      onToast(
        tr(
          'Ombi lako la kufunguliwa limetumwa kwa mmiliki! Slide itafunguka punde tu akithibitisha.',
          'Payment confirmation sent to owner! This slide will unlock automatically once approved.'
        )
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kutuma ombi.', 'Failed sending request.'),
        'error'
      );
    } finally {
      setSubmittingPaymentReq(false);
    }
  };

  const handleToggleArchive = async (note: MchartNote) => {
    if (!canManageNote(note)) return;
    try {
      await updateMchartNote(note.id, { isArchived: !note.isArchived });
      onToast(
        !note.isArchived
          ? tr('Slide imehifadhiwa kwenye Mafaili ya Nyuma.', 'Slide moved to Archive Files.')
          : tr('Slide imerejeshwa kwenye Slide za Sasa.', 'Slide restored to Active Slides.')
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kusasisha.', 'Update failed.'),
        'error'
      );
    }
  };

  const handleTogglePin = async (note: MchartNote) => {
    if (!canManageNote(note)) return;
    try {
      await updateMchartNote(note.id, { isPinned: !note.isPinned });
      onToast(
        !note.isPinned
          ? tr('Slide imebandikwa juu.', 'Slide pinned.')
          : tr('Bandiko limeondolewa.', 'Slide unpinned.')
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kusasisha.', 'Update failed.'),
        'error'
      );
    }
  };

  const handleDeleteNote = (note: MchartNote) => {
    if (!canManageNote(note)) return;
    setPendingDeleteNote(note);
  };

  const executeDeleteNote = async (note: MchartNote) => {
    if (!canManageNote(note) || deletingNoteId) return;
    setDeletingNoteId(note.id);
    try {
      await deleteMchartNote(note.id);
      if (selectedNote?.id === note.id) setSelectedNote(null);
      setPendingDeleteNote(null);
      onToast(tr('Slide imefutwa.', 'Slide deleted.'));
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kufuta slide.', 'Failed to delete slide.'),
        'error'
      );
    } finally {
      setDeletingNoteId(null);
    }
  };

  const executeBulkDelete = async (mode: 'public' | 'all') => {
    if (!isAdmin || bulkDeleting) return;
    const targets =
      mode === 'public'
        ? notes.filter((n) => n.visibility !== 'private')
        : notes;
    if (targets.length === 0) {
      setBulkDeleteMode(null);
      return;
    }
    setBulkDeleting(true);
    try {
      const deletedCount = await deleteMchartNotesBatch(targets.map((n) => n.id));
      if (selectedNote && targets.some((n) => n.id === selectedNote.id)) {
        setSelectedNote(null);
      }
      setBulkDeleteMode(null);
      onToast(
        tr(
          `Slide ${deletedCount} zimefutwa kabisa.`,
          `${deletedCount} slide(s) deleted permanently.`
        )
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kufuta slide zote.', 'Failed to delete slides.'),
        'error'
      );
    } finally {
      setBulkDeleting(false);
    }
  };

  if (liveLockModalNote) {
    return (
      <NoteLockManageModal
        inline
        note={liveLockModalNote}
        onClose={() => setLockModalNote(null)}
        onToast={onToast}
      />
    );
  }

  // Shared overlay modals for inline media & table insertion — keeps <textarea> mounted so scroll & cursor NEVER jump!
  const insertionOverlaysNode = (
    <>
      <InlineMediaInsertModal
        inline={false}
        isOpen={inlineMediaPicker !== null}
        onClose={() => {
          const target = inlineMediaPicker?.target || 'composer';
          setInlineMediaPicker(null);
          if (target === 'composer') {
            const el = noteBodyTextareaRef.current;
            if (el && editorScrollSnapshotRef.current) {
              const pos = el.selectionStart ?? el.value.length;
              restoreTextareaSelectionAndScroll(el, pos, pos, editorScrollSnapshotRef.current);
            }
          }
        }}
        onToast={onToast}
        onInsert={(media: InsertedInlineMedia) => {
          const picker = inlineMediaPicker ?? {
            target: 'composer' as const,
            atIndex: noteBodyTextareaRef.current?.selectionStart ?? rawText.length,
            replaceAt: false,
          };
          const currentBody = picker.target === 'live' ? liveEditBody : rawText;
          const { nextText, nextCursor } = computeTextAfterInlineMediaInsert(
            currentBody,
            picker.atIndex,
            picker.replaceAt,
            media
          );
          if (picker.target === 'live') {
            liveDirtyRef.current = true;
            setLiveEditBody(nextText);
          } else {
            setRawText(nextText);
            setShowPreview(false);
          }
          setInlineMediaPicker(null);
          if (picker.target === 'composer') {
            const el = noteBodyTextareaRef.current;
            const snap =
              editorScrollSnapshotRef.current || captureTextareaScrollSnapshot(el);
            restoreTextareaSelectionAndScroll(el, nextCursor, nextCursor, snap);
          }
        }}
      />

      <MchartTableBuilderModal
        inline={false}
        isOpen={Boolean(tableBuilderState?.isOpen)}
        onClose={() => {
          const target = tableBuilderState?.target || 'composer';
          setTableBuilderState(null);
          if (target === 'composer') {
            const el = noteBodyTextareaRef.current;
            if (el && editorScrollSnapshotRef.current) {
              const pos = el.selectionStart ?? el.value.length;
              restoreTextareaSelectionAndScroll(el, pos, pos, editorScrollSnapshotRef.current);
            }
          }
        }}
        initialSelectedText={tableBuilderState?.selectedText || ''}
        onInsertTable={handleInsertMarkdownTable}
      />
    </>
  );

  if (certStudioOpen && isAdmin && user) {
    return (
      <div className="flex h-full flex-col overflow-hidden bg-[#F5F7FA]">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
          <button
            type="button"
            onClick={() => {
              setCertStudioOpen(false);
              setCertPrefillDraft(null);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0E2640] hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{tr('Rudi Kwenye Maendeleo', 'Back to Progress')}</span>
          </button>
          <span className="text-xs font-extrabold text-[#0E2640]">
            {tr('Studio ya Vyeti Rasmi (A4)', 'Official Certificate Studio (A4)')}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          <TrainingCertificateStudio
            ownerUid={user.uid}
            ownerDisplayName={userDisplayName}
            onToast={onToast}
            prefillDraft={certPrefillDraft}
            onClearPrefill={() => setCertPrefillDraft(null)}
          />
        </div>
      </div>
    );
  }

  if (progressPanelOpen && user) {
    return (
      <div className="flex h-full flex-col overflow-y-auto bg-[#F5F7FA] px-0 py-2 sm:p-5">
        <div className="mx-auto w-full max-w-4xl">
          <StudentProgressPanel
            currentUserId={user.uid}
            currentDisplayName={userDisplayName}
            isAdmin={isAdmin}
            notes={notes}
            courses={mergedCourses}
            onClose={() => setProgressPanelOpen(false)}
            onOpenNoteById={(nid) => {
              const target = notes.find((n) => n.id === nid);
              if (target) {
                setProgressPanelOpen(false);
                openNoteReader(target);
              }
            }}
            onIssueCertificateForStudent={
              isAdmin
                ? (draft) => {
                    setCertPrefillDraft(draft);
                    setCertStudioOpen(true);
                  }
                : undefined
            }
          />
        </div>
      </div>
    );
  }

  if (headerEditorOpen) {
    return (
      <ExportHeaderEditorModal
        inline
        open={headerEditorOpen}
        mode="slide"
        initialConfig={slideHeaderConfig}
        ownerDisplayName={userDisplayName}
        hasPendingDownload={Boolean(pendingHeaderDownload)}
        onClose={() => {
          setHeaderEditorOpen(false);
          setPendingHeaderDownload(null);
        }}
        onSave={(nextCfg) => {
          saveSlideExportHeaderConfig(nextCfg);
          setSlideHeaderConfig(nextCfg);
          setHeaderEditorOpen(false);
          setPendingHeaderDownload(null);
          onToast(tr('Mpangilio wa Header umehifadhiwa!', 'Export header settings saved!'));
        }}
        onSaveAndDownload={(nextCfg) => {
          saveSlideExportHeaderConfig(nextCfg);
          setSlideHeaderConfig(nextCfg);
          const pending = pendingHeaderDownload;
          setHeaderEditorOpen(false);
          setPendingHeaderDownload(null);
          if (pending) {
            if (pending.type === 'md') {
              downloadNoteAsTextFile(
                {
                  ...pending.note,
                  body: pending.effectiveBody ?? pending.note.body,
                },
                nextCfg
              );
              onToast(tr('Faili la .MD lenye header yako limepakuliwa!', 'Markdown downloaded with custom header!'));
            } else {
              void handleDownloadPdf(pending.note, nextCfg);
            }
          }
        }}
      />
    );
  }

  const fontSizeClass =
    fontStep === 'sm'
      ? 'text-[14px]'
      : fontStep === 'lg'
        ? 'text-[17px] sm:text-[18px]'
        : 'text-[15.5px] sm:text-[16px]';

  // Dedicated Mobile-Friendly Note & PDF Reader Pane (or Payment Lock Gate)
  if (liveSelectedNote) {
    const lockedForViewer = isNoteLockedForViewer(liveSelectedNote);
    const protectedData = protectedContentMap[liveSelectedNote.id];
    const effectiveBody =
      liveSelectedNote.isLocked && protectedData ? protectedData.body : liveSelectedNote.body;
    const effectivePdfUrl =
      liveSelectedNote.isLocked && protectedData
        ? protectedData.pdfUrl
        : liveSelectedNote.pdfUrl || '';
    const effectivePdfName =
      (liveSelectedNote.isLocked && protectedData?.pdfFileName) ||
      liveSelectedNote.pdfFileName ||
      liveSelectedNote.fileName;

    const readMins = Math.max(1, Math.ceil(liveSelectedNote.wordCount / 180));
    const hasPdf = Boolean(effectivePdfUrl);
    const isPdfOnly = liveSelectedNote.noteType === 'pdf' && hasPdf;
    const activeQuiz =
      liveSelectedNote.quiz?.enabled && liveSelectedNote.quiz.questions.length > 0
        ? liveSelectedNote.quiz
        : null;
    const isQuizOnly =
      liveSelectedNote.noteType === 'quiz' ||
      (!hasPdf && !effectiveBody.trim() && Boolean(activeQuiz));
    const myAccess = myAccessByNoteId[liveSelectedNote.id];
    const priceLabel = formatPriceLabel(
      liveSelectedNote.lockPrice,
      liveSelectedNote.lockCurrency || 'TZS'
    );
    const canSkipQuizGate = Boolean(
      isAdmin || (user && liveSelectedNote.authorId === user.uid)
    );
    const readerCaContext = liveSelectedNote.courseId
      ? computeCourseMetrics(liveSelectedNote.courseId).caContext
      : undefined;
    const curriculumAccess = evaluateNoteCurriculumAccess(
      liveSelectedNote,
      notes,
      passedIdsSet,
      canSkipQuizGate,
      readerCaContext
    );
    const prereqNoteObj = curriculumAccess.blockerNote;
    const blockedByPrereq = Boolean(
      curriculumAccess.locked && (prereqNoteObj || curriculumAccess.needsCarryOverExam)
    );
    const segmentsList = splitNoteBodyByQuizCheckpoints(effectiveBody, activeQuiz);
    const firstCheckpointSegIdx = segmentsList.findIndex(
      (s, idx) =>
        s.kind === 'checkpoint' &&
        !canSkipQuizGate &&
        (idx < segmentsList.length - 1 || s.checkpoint.placement !== 'end') &&
        (loadingNoteAttempt || !isCheckpointPassed(s.checkpoint, activeNoteAttempt, activeQuiz))
    );
    const hasUnpassedForwardGate = Boolean(!blockedByPrereq && firstCheckpointSegIdx >= 0);
    const blockedAtStart = Boolean(
      !blockedByPrereq &&
        !canSkipQuizGate &&
        segmentsList[0]?.kind === 'checkpoint' &&
        (loadingNoteAttempt ||
          !isCheckpointPassed(segmentsList[0].checkpoint, activeNoteAttempt, activeQuiz))
    );
    const isPptxView = liveSelectedNote.presentationMode === 'pptx';
    const hideNotesBehindGate = Boolean(lockedForViewer || blockedByPrereq || blockedAtStart);
    const activeTitleAlign = sanitizeNoteTitleAlign(
      liveEditMode ? liveEditTitleAlign : liveSelectedNote.titleAlign
    );
    const readerTitleAlignCls =
      activeTitleAlign === 'center'
        ? 'text-center'
        : activeTitleAlign === 'right'
          ? 'text-right'
          : 'text-left';
    const noteCourseObj = liveSelectedNote.courseId ? coursesById.get(liveSelectedNote.courseId) : undefined;
    const noteSlotLabel = getNoteCurriculumSlotLabel(liveSelectedNote, tr('sw', 'en') === 'sw');

    return (
      <div className="flex h-full flex-col overflow-hidden bg-[#FAF9F5]">
        {/* Sticky Mobile Reader Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {onReturnFromSlide && (
              <button
                type="button"
                onClick={onReturnFromSlide}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#075E54] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#064E46]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{tr('Rudi Chat', 'Back to Chat')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (liveSelectedNote.courseId) {
                  setSelectedCourseId(liveSelectedNote.courseId);
                  if (liveSelectedNote.levelNumber && liveSelectedNote.levelNumber >= 1) {
                    setSelectedCourseLevel(liveSelectedNote.levelNumber);
                  }
                }
                setSelectedNote(null);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0E2640] hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>
                {liveSelectedNote.courseId
                  ? tr('Rudi Kwenye Course', 'Back to Course')
                  : tr('Rudi Kwenye Slide', 'Back to Slides')}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {liveEditMode && canManageNote(liveSelectedNote) && !isPdfOnly && (
              <>
                <span
                  className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-[11px] font-bold ${
                    liveSaveStatus === 'saving'
                      ? 'bg-amber-50 text-amber-800'
                      : liveSaveStatus === 'error'
                        ? 'bg-red-50 text-red-700'
                        : 'bg-emerald-50 text-[#075E54]'
                  }`}
                >
                  {liveSaveStatus === 'saving'
                    ? tr('Inahifadhi...', 'Saving...')
                    : liveSaveStatus === 'error'
                      ? tr('Hitilafu ya kuhifadhi', 'Save error')
                      : liveSaveStatus === 'saved'
                        ? tr('Imehifadhiwa moja kwa moja', 'Auto-saved')
                        : tr('Hifadhi Kiotomatiki Tayari', 'Auto-save Ready')}
                </span>
                <button
                  type="button"
                  onClick={() => void handleToggleLiveEditMode(liveSelectedNote)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#075E54] px-3 text-xs font-bold text-white shadow-xs hover:bg-[#064E46]"
                >
                  <Check className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                  <span>{tr('Maliza Kuhariri', 'Done Editing')}</span>
                </button>
              </>
            )}

            <div ref={readerMoreMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setReaderMoreMenuOpen((v) => !v)}
                aria-expanded={readerMoreMenuOpen}
                aria-label={tr('Chaguo na vitendo vya kusoma', 'Reader options and actions')}
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>
              {readerMoreMenuOpen && (
                <div className="absolute right-0 top-11 z-40 w-64 rounded-2xl border border-slate-200 bg-white py-1.5 text-xs shadow-xl">
                  {canManageNote(liveSelectedNote) && !isPdfOnly && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={liveEditMode}
                      onClick={() => {
                        setReaderMoreMenuOpen(false);
                        void handleToggleLiveEditMode(liveSelectedNote);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left font-bold text-[#0E2640] hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-2">
                        <Edit3 className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                        <span>
                          {liveEditMode
                            ? tr('Simamisha Kuhariri', 'Stop Live Edit')
                            : tr('Hariri Ukiwa Unasoma', 'Edit While Reading')}
                        </span>
                      </span>
                      <span
                        className={`inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                          liveEditMode ? 'justify-end bg-[#075E54]' : 'justify-start bg-slate-300'
                        }`}
                      >
                        <span className="h-3 w-3 rounded-full bg-white shadow-xs" />
                      </span>
                    </button>
                  )}

                  {!isPptxView && !hideNotesBehindGate && !isPdfOnly && !isQuizOnly && (
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2">
                      <span className="font-semibold text-slate-600">
                        {tr('Ukubwa wa Herufi', 'Text Size')}
                      </span>
                      <div
                        role="group"
                        aria-label={tr('Ukubwa wa maandishi', 'Text size')}
                        className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                      >
                        {(['sm', 'md', 'lg'] as const).map((sz, i) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setFontStep(sz)}
                            className={`min-h-[28px] rounded-md px-2 text-xs font-bold transition-colors ${
                              fontStep === sz
                                ? 'bg-[#075E54] text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {i === 0 ? 'A-' : i === 1 ? 'A' : 'A+'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {liveSelectedNote.visibility !== 'private' && (
                    <button
                      type="button"
                      onClick={() => {
                        setReaderMoreMenuOpen(false);
                        void handleCopyShortLink(liveSelectedNote);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-bold text-[#0E2640] hover:bg-slate-50"
                    >
                      {copiedShareId === liveSelectedNote.id ? (
                        <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Share2 className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                      )}
                      <span>{tr('Shiriki Link', 'Share Link')}</span>
                    </button>
                  )}

                  {canManageNote(liveSelectedNote) && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setReaderMoreMenuOpen(false);
                          void handleTogglePin(liveSelectedNote);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Pin className="h-4 w-4 text-amber-600" aria-hidden="true" />
                        <span>
                          {liveSelectedNote.isPinned ? tr('Ondoa Pin', 'Unpin') : tr('Bandika Juu (Pin)', 'Pin to Top')}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={loadingEditNoteId === liveSelectedNote.id}
                        onClick={() => {
                          setReaderMoreMenuOpen(false);
                          void startEditNote(liveSelectedNote);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-bold text-[#0E2640] hover:bg-slate-50 disabled:opacity-60"
                      >
                        {loadingEditNoteId === liveSelectedNote.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-[#075E54]" aria-hidden="true" />
                        ) : (
                          <Edit3 className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                        )}
                        <span>{tr('Hariri Kamili', 'Full Editor')}</span>
                      </button>
                    </>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setReaderMoreMenuOpen(false);
                        setLockModalNote(liveSelectedNote);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-bold text-slate-700 hover:bg-slate-50"
                    >
                      {liveSelectedNote.isLocked ? (
                        <Lock className="h-4 w-4 text-amber-700" aria-hidden="true" />
                      ) : (
                        <LockOpen className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                      )}
                      <span>{liveSelectedNote.isLocked ? tr('Simamia Kufuli', 'Manage Lock') : tr('Funga Slide', 'Lock Slide')}</span>
                    </button>
                  )}

                  {!isPptxView &&
                    !hideNotesBehindGate &&
                    !hasUnpassedForwardGate &&
                    !isPdfOnly &&
                    !isQuizOnly &&
                    extractAllCodeBlocksFromNote(effectiveBody).length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setReaderMoreMenuOpen(false);
                          void handleCopyAllCode(effectiveBody);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-bold text-[#075E54] hover:bg-slate-50"
                      >
                        <Code2 className="h-4 w-4" aria-hidden="true" />
                        <span>{tr('Nakili Code Zote', 'Copy All Code')}</span>
                      </button>
                    )}

                  {!hideNotesBehindGate && !hasUnpassedForwardGate && !isPdfOnly && !isQuizOnly && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setReaderMoreMenuOpen(false);
                          void handleCopyNote(liveSelectedNote);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {copiedId === liveSelectedNote.id ? (
                          <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4 text-slate-600" aria-hidden="true" />
                        )}
                        <span>{tr('Nakili Maandishi', 'Copy Text')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReaderMoreMenuOpen(false);
                          setPendingHeaderDownload({
                            type: 'pdf',
                            note: liveSelectedNote,
                            effectiveBody,
                          });
                          setHeaderEditorOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <SlidersHorizontal className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                        <span>{tr('Hariri Header ya PDF', 'Edit PDF Header')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReaderMoreMenuOpen(false);
                          downloadNoteAsTextFile(
                            { ...liveSelectedNote, body: effectiveBody },
                            slideHeaderConfig
                          );
                          onToast(tr('Faili la .MD limepakuliwa.', 'Markdown file downloaded.'));
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <FileDown className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />
                        <span>{tr('Pakua .MD', 'Download .MD')}</span>
                      </button>
                    </>
                  )}

                  {!hideNotesBehindGate && !hasUnpassedForwardGate && !isQuizOnly && (
                    <button
                      type="button"
                      disabled={downloadingId === liveSelectedNote.id}
                      onClick={() => {
                        setReaderMoreMenuOpen(false);
                        void handleDownloadPdf(liveSelectedNote);
                      }}
                      className="flex w-full items-center gap-2.5 border-t border-slate-100 px-3.5 py-2.5 text-left font-bold text-[#075E54] hover:bg-emerald-50 disabled:opacity-60"
                    >
                      {downloadingId === liveSelectedNote.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{tr('Pakua PDF', 'Save PDF')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full-Page Spacious Reading Body OR Payment Gate */}
        <div
          ref={readerScrollRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (liveSelectedNote?.id) {
              try {
                window.localStorage.setItem(`malosha_note_scroll_${liveSelectedNote.id}`, String(el.scrollTop));
              } catch {}
            }
          }}
          className="relative flex-1 overflow-y-auto bg-[#F6F4EC] px-0 pt-3 pb-32 sm:px-6 sm:pt-7 lg:px-10"
        >
          {/* Floating Scroll Up & Down Buttons */}
          <div className="fixed bottom-24 right-4 z-30 flex flex-col gap-2 shadow-2xl">
            <button
              type="button"
              onClick={() => readerScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
              title={tr('Kurudi Juu', 'Scroll to Top')}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-[#075E54] shadow-lg backdrop-blur-md hover:bg-emerald-50 active:scale-95"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => readerScrollRef.current?.scrollTo({ top: readerScrollRef.current.scrollHeight, behavior: 'smooth' })}
              title={tr('Shuka Chini', 'Scroll to Bottom')}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-[#075E54] shadow-lg backdrop-blur-md hover:bg-emerald-50 active:scale-95"
            >
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <article className="mx-auto w-full max-w-5xl rounded-none border-y border-t-4 border-emerald-900/15 border-t-[#075E54] bg-white px-4 py-6 shadow-sm sm:rounded-2xl sm:border sm:border-t-4 sm:border-emerald-900/15 sm:border-t-[#075E54] sm:px-10 sm:py-9">
            <div className="-mx-4 -mt-6 mb-5 rounded-t-none border-b border-emerald-100 bg-gradient-to-b from-emerald-50/75 via-amber-50/25 to-white px-4 pt-5 pb-5 sm:-mx-10 sm:-mt-9 sm:mb-6 sm:rounded-t-xl sm:px-10 sm:pt-7 sm:pb-6">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {liveSelectedNote.isPinned && (
                <>
                  <span className="inline-flex items-center gap-1 font-bold text-[#0E2640]">
                    <Pin className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                    <span>{tr('Faili Lililo-Pin', 'Pinned File')}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              {liveSelectedNote.visibility === 'private' ? (
                <>
                  <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Private (Binafsi)', 'Private')}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1 font-bold text-[#075E54]">
                    <Globe className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Public', 'Public')}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              {liveSelectedNote.isLocked && (
                <>
                  <span className="inline-flex items-center gap-1 font-bold text-amber-800">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{priceLabel || tr('Slide ya Kulipia', 'Paid Slide')}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="font-mono text-[11px] font-semibold text-slate-600">
                {isQuizOnly || blockedByPrereq || blockedAtStart
                  ? tr(
                      `MTIHANI · Maswali ${activeQuiz?.questions.length || 0}`,
                      `EXAM · ${activeQuiz?.questions.length || 0} Questions`
                    )
                  : liveSelectedNote.pdfFileName
                    ? `PDF · ${liveSelectedNote.pdfFileName}`
                    : liveSelectedNote.fileName.replace(/\.txt$/i, '.pdf')}
              </span>
              {!isPdfOnly && !isQuizOnly && !blockedByPrereq && !blockedAtStart && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#075E54]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr(`Dakika ${readMins} za kusoma`, `${readMins} min read`)}</span>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{formatTime(liveSelectedNote.createdAt)}</span>
            </div>

            {liveSelectedNote.courseId && (
              <p className={`mb-1.5 text-[11px] font-extrabold tracking-wide text-[#075E54] uppercase ${readerTitleAlignCls}`}>
                {noteCourseObj?.title || liveSelectedNote.courseTitle || 'Course'}
                {noteSlotLabel ? ` · ${noteSlotLabel}` : ''}
              </p>
            )}

            {!liveEditMode && (!isPptxView || lockedForViewer || blockedByPrereq) && (
              <>
                <h1
                  className={`w-full font-display text-2xl font-bold leading-snug text-[#0E2640] whitespace-normal [word-break:normal] sm:text-[30px] ${readerTitleAlignCls}`}
                >
                  {liveSelectedNote.title}
                </h1>

                {liveSelectedNote.subtitle && !blockedByPrereq && !blockedAtStart && (
                  <p
                    className={`mt-2 text-[15px] font-medium leading-relaxed text-[#2C5270] sm:text-base ${readerTitleAlignCls}`}
                  >
                    {liveSelectedNote.subtitle}
                  </p>
                )}

                <p
                  className={`mt-2.5 text-xs font-medium text-slate-600 ${readerTitleAlignCls}`}
                >
                  {tr('Imeandaliwa na', 'Prepared by')}{' '}
                  <strong className="text-[#0E2640]">{liveSelectedNote.authorName}</strong>
                  {!isPdfOnly &&
                    !isQuizOnly &&
                    !blockedByPrereq &&
                    !blockedAtStart &&
                    ` · ${tr(`Maneno ${liveSelectedNote.wordCount.toLocaleString()}`, `${liveSelectedNote.wordCount.toLocaleString()} words`)}`}
                </p>
              </>
            )}
            </div>

            {/* Locked Note Gate (Strict Admin Lock OR Payment Wall) */}
            {lockedForViewer ? (
              <div className="mt-4 rounded-none border-x-0 border-y border-amber-200 bg-white p-4 shadow-sm sm:mt-6 sm:rounded-2xl sm:border sm:p-7">
                <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
                      <Lock className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#0E2640]">
                        {(liveSelectedNote.lockPrice || 0) > 0
                          ? tr('Slide Hii Imefungwa Kwa Malipo', 'This Slide Is Locked Behind Payment')
                          : tr('Slide Hii Imefungwa na Msimamizi', 'This Slide Is Locked by Admin')}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {(liveSelectedNote.lockPrice || 0) > 0
                          ? tr(
                              'Lipia kiasi kilichowekwa na mmiliki ili kufungua maandishi yote, code, na PDF.',
                              'Pay the required fee set by the owner to unlock full notes, code snippets, and PDF.'
                            )
                          : tr(
                              'Msimamizi amefunga note hii isisomwe. Huwezi kusoma maudhui, code, wala PDF hadi msimamizi akufungulie.',
                              'An admin has locked this note. You cannot read its contents, code, or PDF until unlocked by the admin.'
                            )}
                      </p>
                    </div>
                  </div>

                  {priceLabel && (
                    <div className="rounded-xl bg-[#0E2640] px-4 py-2.5 text-left sm:text-right">
                      <p className="text-[10px] font-bold tracking-wider text-slate-300 uppercase">
                        {tr('Kiasi cha Kulipia', 'Unlock Fee')}
                      </p>
                      <p className="font-display text-xl font-bold text-[#25D366] tabular-nums">
                        {priceLabel}
                      </p>
                    </div>
                  )}
                </div>

                {/* Owner's Message */}
                {(liveSelectedNote.paymentInstructions || (liveSelectedNote.lockPrice || 0) > 0) && (
                  <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-bold text-[#0E2640] uppercase">
                      {(liveSelectedNote.lockPrice || 0) > 0
                        ? tr('Ujumbe & Maelekezo ya Malipo', 'Payment Instructions')
                        : tr('Ujumbe wa Msimamizi', 'Admin Notice')}
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                      {liveSelectedNote.paymentInstructions ||
                        tr(
                          `Tafadhali lipia ${priceLabel || 'ada ya note'} kisha tuma jina au kumbukumbu ya malipo yako hapa chini ili mmiliki akufungulie note hii.`,
                          `Please pay ${priceLabel || 'the required fee'} and submit your transaction reference below so the owner can unlock this note for you.`
                        )}
                    </p>
                  </div>
                )}

                {!user ? (
                  <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-center">
                    <p className="text-xs font-medium text-slate-700">
                      {tr('Ingia au fungua akaunti yako kwanza.', 'Sign in or create an account first.')}
                    </p>
                    <button
                      type="button"
                      onClick={() => onSignIn?.()}
                      className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#075E54] px-5 py-2 text-xs font-bold text-white hover:bg-[#064E46]"
                    >
                      {tr('Ingia / Jisajili', 'Sign In')}
                    </button>
                  </div>
                ) : (liveSelectedNote.lockPrice || 0) <= 0 ? (
                  <div className="mt-5 rounded-xl border border-red-200 bg-red-50/70 p-4 text-center">
                    <p className="text-xs font-semibold text-red-900">
                      {tr(
                        'Ufikiaji wa note hii umezuiwa kabisa na msimamizi kwa akaunti yako.',
                        'Access to this note is strictly blocked by the platform administrator.'
                      )}
                    </p>
                  </div>
                ) : myAccess?.status === 'pending' ? (
                  <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="flex items-start gap-3">
                      <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#075E54]" aria-hidden="true" />
                      <div>
                        <p className="text-sm font-bold text-[#0E2640]">
                          {tr(
                            'Ombi Lako la Malipo Linasubiri Uthibitisho',
                            'Your Payment Request Is Waiting Approval'
                          )}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {tr(
                            'Mmiliki akishathibitisha malipo yako, note hii itafunguka moja kwa moja kwenye skrini hii.',
                            'Once the owner confirms your payment, this note will unlock automatically right here.'
                          )}
                        </p>
                        {myAccess.paymentReference && (
                          <p className="mt-2 text-xs font-semibold text-slate-600">
                            {tr('Kumbukumbu yako:', 'Your reference:')} {myAccess.paymentReference}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => void handleSubmitPaymentRequest(e, liveSelectedNote)}
                    className="mt-5 space-y-3"
                  >
                    <div>
                      <label
                        htmlFor="note-pay-ref-input"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {tr(
                          'Weka Namba Uliolipia au Kumbukumbu ya Muamala (SMS / M-Pesa)',
                          'Enter Your Payment Phone Number or Transaction Reference'
                        )}
                      </label>
                      <input
                        id="note-pay-ref-input"
                        type="text"
                        required
                        maxLength={240}
                        value={paymentRefInput}
                        onChange={(e) => setPaymentRefInput(e.target.value)}
                        placeholder={tr(
                          'Mfano: Nimelipa M-Pesa 0712 345 678 (Ref: ABC123)',
                          'e.g. Paid via M-Pesa 0712 345 678 (Ref: ABC123)'
                        )}
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#075E54] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submittingPaymentReq || !paymentRefInput.trim()}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#075E54] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#064E46] disabled:opacity-55"
                    >
                      {submittingPaymentReq ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                      )}
                      <span>
                        {submittingPaymentReq
                          ? tr('Inatuma Ombi...', 'Submitting...')
                          : tr('Nimelipia — Omba Kufunguliwa', 'I Have Paid — Request Unlock')}
                      </span>
                    </button>
                  </form>
                )}
              </div>
            ) : liveSelectedNote.isLocked && loadingProtectedContent && !protectedData ? (
              <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-12 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-[#075E54]" aria-hidden="true" />
                <p className="mt-2.5 text-xs font-semibold text-slate-600">
                  {tr('Inafungua maudhui kamili ya note...', 'Loading unlocked note content...')}
                </p>
              </div>
            ) : liveEditMode && canManageNote(liveSelectedNote) ? (
              <LiveReadingNoteEditor
                title={liveEditTitle}
                titleAlign={liveEditTitleAlign}
                subtitle={liveEditSubtitle}
                body={liveEditBody}
                authorName={liveSelectedNote.authorName}
                wordCount={countWords(liveEditBody)}
                fontSizeClass={fontSizeClass}
                isPdfOnly={isPdfOnly}
                isQuizOnly={isQuizOnly}
                presentationMode={liveEditPresentationMode}
                pptxTheme={liveEditPptxTheme}
                quiz={liveEditQuiz}
                prerequisiteNoteId={liveEditPrereqId}
                availableNotes={notes}
                currentNoteId={liveSelectedNote.id}
                onChangeTitle={(next) => {
                  liveDirtyRef.current = true;
                  setLiveEditTitle(next);
                }}
                onChangeTitleAlign={(align) => {
                  liveDirtyRef.current = true;
                  setLiveEditTitleAlign(align);
                }}
                onChangeSubtitle={(next) => {
                  liveDirtyRef.current = true;
                  setLiveEditSubtitle(next);
                }}
                onChangeBody={(next) => {
                  liveDirtyRef.current = true;
                  setLiveEditBody(next);
                }}
                onChangePresentationMode={(nextMode) => {
                  liveDirtyRef.current = true;
                  setLiveEditPresentationMode(nextMode);
                }}
                onChangePptxTheme={(nextTheme) => {
                  liveDirtyRef.current = true;
                  setLiveEditPptxTheme(nextTheme);
                }}
                onChangeQuiz={(nextQuiz) => {
                  liveDirtyRef.current = true;
                  setLiveEditQuiz(nextQuiz);
                }}
                onChangePrerequisiteNoteId={(nid) => {
                  liveDirtyRef.current = true;
                  setLiveEditPrereqId(nid);
                }}
                onOpenTableBuilderAtOffset={(offset, sel) =>
                  handleOpenTableBuilderFor('live', offset, sel)
                }
                onOpenInlineMediaAtOffset={(offset) => handleOpenInlineMediaFor('live', offset)}
                onAutoFormat={handleAutoFormatLiveNote}
                highlightToolbarEnabled={highlightToolbarEnabled}
                onToggleHighlightToolbar={toggleHighlightToolbar}
              />
            ) : (
              <div className="mt-5 space-y-5 border-t border-slate-200 pt-5 sm:mt-6 sm:space-y-6 sm:pt-6">
                {/* Prerequisite / Carry-Over Lock Gate */}
                {blockedByPrereq && prereqNoteObj && (
                  <NoteQuizRunnerPanel
                    note={liveSelectedNote}
                    quiz={
                      activeQuiz || {
                        enabled: true,
                        placement: 'start',
                        passMarks: 0,
                        revealAnswerOnWrong: false,
                        carryCooldownKey: '1h',
                        maxAttemptsBeforeCarry: 6,
                        questions: [],
                      }
                    }
                    currentUser={user}
                    currentDisplayName={userDisplayName}
                    attempt={activeNoteAttempt}
                    onAttemptUpdated={setActiveNoteAttempt}
                    onRequestSignIn={() => onSignIn?.()}
                    isGateBlocking
                    prerequisiteNote={prereqNoteObj}
                    prerequisitePassed={false}
                    onOpenPrerequisiteNote={(pid) => {
                      const target = notes.find((n) => n.id === pid);
                      if (target) openNoteReader(target);
                    }}
                  />
                )}

                {blockedByPrereq && !prereqNoteObj && curriculumAccess.needsCarryOverExam && (
                  <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-5 text-xs text-rose-950 shadow-xs">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-200 text-rose-900">
                        <Lock className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="font-display text-base font-extrabold text-[#0E2640]">
                          {tr(
                            'Umeingia Carry-Over — Mtihani wa Mwisho Umefungwa',
                            'Carry-Over Gate — Final Exam Locked'
                          )}
                        </p>
                        <p className="mt-1 leading-relaxed text-rose-900">
                          {tr(curriculumAccess.reasonSw, curriculumAccess.reasonEn)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {!blockedByPrereq && isPptxView && !isPdfOnly ? (
                  <PptxSlideDeckViewer
                    note={liveSelectedNote}
                    effectiveBody={effectiveBody}
                    quiz={activeQuiz}
                    currentUser={user}
                    currentDisplayName={userDisplayName}
                    attempt={activeNoteAttempt}
                    onAttemptUpdated={(nextAtt) => {
                      setActiveNoteAttempt(nextAtt);
                      if (user) {
                        void listUserSlideProgress(user.uid).then(setMySlideProgress);
                      }
                    }}
                    onRequestSignIn={() => onSignIn?.()}
                    canSkipGate={canSkipQuizGate}
                    loadingAttempt={loadingNoteAttempt}
                    onCopyCodeSuccess={(msg) => onToast(msg)}
                    hasPdfAttachment={hasPdf && Boolean(effectivePdfUrl)}
                    pdfFileName={effectivePdfName}
                    onOpenPdf={() => void handleDownloadPdf(liveSelectedNote)}
                    onChangeTheme={
                      canManageNote(liveSelectedNote)
                        ? async (nextTheme) => {
                            try {
                              await updateMchartNote(liveSelectedNote.id, { pptxTheme: nextTheme });
                              onToast(
                                tr('Theme ya PowerPoint imebadilishwa!', 'PowerPoint theme updated!'),
                                'success'
                              );
                            } catch {
                              onToast(
                                tr('Imeshindwa kuhifadhi theme ya PowerPoint.', 'Could not save theme.'),
                                'error'
                              );
                            }
                          }
                        : undefined
                    }
                  />
                ) : !blockedByPrereq ? (
                  <>
                    {(() => {
                      let reachedGateLock = false;
                      return segmentsList.map((seg, segIdx) => {
                        if (reachedGateLock) return null;

                        if (seg.kind === 'text') {
                          if (isPdfOnly || isQuizOnly || !seg.body.trim()) return null;
                          return (
                            <div key={`seg-txt-${seg.segmentIndex}-${segIdx}`}>
                              <NoteFormattedRenderer
                                body={seg.body}
                                fontSizeClass={fontSizeClass}
                                suppressToc={seg.segmentIndex > 0}
                                suppressDropCap={seg.segmentIndex > 0}
                                onCopyCodeSuccess={(msg) => onToast(msg)}
                              />
                            </div>
                          );
                        }

                        const chkPassed = isCheckpointPassed(
                          seg.checkpoint,
                          activeNoteAttempt,
                          activeQuiz
                        );
                        const hasContentBelow = segmentsList
                          .slice(segIdx + 1)
                          .some((s) => s.kind === 'text' || s.kind === 'checkpoint');
                        const blocksForward = Boolean(
                          !canSkipQuizGate &&
                            (hasContentBelow || seg.checkpoint.placement !== 'end') &&
                            (loadingNoteAttempt || !chkPassed)
                        );
                        if (blocksForward) {
                          reachedGateLock = true;
                        }

                        if (loadingNoteAttempt && !canSkipQuizGate && blocksForward) {
                          return (
                            <div
                              key={`seg-load-${seg.checkpoint.id}-${segIdx}`}
                              className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 py-12 text-center"
                            >
                              <Loader2 className="h-6 w-6 animate-spin text-[#075E54]" aria-hidden="true" />
                              <p className="mt-2 text-xs font-semibold text-slate-600">
                                {tr('Inakagua hali ya mtihani wako...', 'Checking your assessment status...')}
                              </p>
                            </div>
                          );
                        }

                        return (
                          <div key={`seg-chk-${seg.checkpoint.id}-${segIdx}`} className="space-y-2.5">
                            <NoteQuizRunnerPanel
                              note={liveSelectedNote}
                              quiz={checkpointToSubQuizConfig(seg.checkpoint, activeQuiz!)}
                              checkpointId={seg.checkpoint.id}
                              fullQuizForScoring={activeQuiz!}
                              currentUser={user}
                              currentDisplayName={userDisplayName}
                              attempt={activeNoteAttempt}
                              onAttemptUpdated={(nextAtt) => {
                                setActiveNoteAttempt(nextAtt);
                                if (user) {
                                  void listUserSlideProgress(user.uid).then(setMySlideProgress);
                                }
                              }}
                              onRequestSignIn={() => onSignIn?.()}
                              isGateBlocking={blocksForward}
                            />
                            {blocksForward && hasContentBelow && (
                              <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs font-bold text-amber-950">
                                <Lock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                                <span>
                                  {tr(
                                    'Maudhui yaliyosalia chini yamefungwa — jibu na ufaulu maswali haya kwanza ndipo uweze kuendelea kusoma.',
                                    'Remaining notes below are locked — pass these questions first to unlock and continue reading.'
                                  )}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      });
                    })()}

                    {hasPdf && effectivePdfUrl && !hasUnpassedForwardGate && (
                      <div
                        className={`${
                          isPdfOnly
                            ? 'mt-4 border-t border-slate-200 pt-3'
                            : 'mt-6 border-t border-slate-200 pt-5'
                        }`}
                      >
                        <MobilePdfNoteReader
                          pdfUrl={effectivePdfUrl}
                          fileName={effectivePdfName}
                          fallbackBody={effectiveBody}
                          onDownload={() => void handleDownloadPdf(liveSelectedNote)}
                        />
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            )}

            {/* Direct Next Lesson / Next Level Reader Card (continue reading at bottom without backing out) */}
            {liveSelectedNote.courseId && (() => {
              const courseOrdered = getCourseNotesOrdered(notes, liveSelectedNote.courseId);
              const curIdx = courseOrdered.findIndex((n) => n.id === liveSelectedNote.id);
              const nextCourseNote = curIdx >= 0 ? courseOrdered[curIdx + 1] || null : null;
              if (!nextCourseNote) return null;
              const isSwLang = tr('sw', 'en') === 'sw';
              const nextAccess = evaluateNoteCurriculumAccess(
                nextCourseNote,
                notes,
                passedIdsSet,
                canSkipQuizGate,
                readerCaContext
              );
              const nextSlotText = getNoteCurriculumSlotLabel(nextCourseNote, isSwLang);
              const crossesToNextLevel =
                (nextCourseNote.levelNumber || 1) > (liveSelectedNote.levelNumber || 1) &&
                nextCourseNote.lessonSlotKind !== 'final_exam' &&
                nextCourseNote.lessonSlotKind !== 'carry_exam';

              return (
                <div
                  className={`mt-7 rounded-2xl border p-4 shadow-2xs sm:p-5 ${
                    nextAccess.locked
                      ? 'border-amber-300 bg-amber-50/75 text-amber-950'
                      : 'border-emerald-300 bg-emerald-50/75 text-[#0E2640]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[10px] font-black tracking-wider text-[#075E54] uppercase">
                        {crossesToNextLevel
                          ? tr(
                              `SOMA LEVEL INAYOFUATA MOJA KWA MOJA · LEVEL ${nextCourseNote.levelNumber || 1}`,
                              `CONTINUE DIRECTLY TO LEVEL ${nextCourseNote.levelNumber || 1}`
                            )
                          : tr('HATUA INAYOFUATA NDANI YA COURSE', 'NEXT LESSON IN COURSE')}
                      </p>
                      <h4 className="mt-0.5 truncate font-display text-sm font-extrabold text-[#0E2640] sm:text-base">
                        {nextSlotText ? `${nextSlotText} · ` : ''}
                        {nextCourseNote.title}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700">
                        {nextAccess.locked
                          ? tr(nextAccess.reasonSw, nextAccess.reasonEn)
                          : tr(
                              'Umefungua hatua hii! Endelea kusoma moja kwa moja chini bila kurudi kuchagua Level.',
                              'Unlocked! Continue reading directly below without returning to the Level selector.'
                            )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!nextAccess.locked ? (
                        <button
                          type="button"
                          onClick={() => {
                            openNoteReader(nextCourseNote);
                            readerScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#075E54] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-transform hover:bg-[#064E46] active:scale-95"
                        >
                          <span>
                            {crossesToNextLevel
                              ? tr(`Soma Level ${nextCourseNote.levelNumber || 1} Sasa`, `Read Level ${nextCourseNote.levelNumber || 1}`)
                              : tr('Endelea Kusoma Inayofuata', 'Read Next Lesson')}
                          </span>
                          <ChevronRight className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                        </button>
                      ) : nextAccess.blockerNote && nextAccess.blockerNote.id !== liveSelectedNote.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            openNoteReader(nextAccess.blockerNote!);
                            readerScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0E2640] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#163A5F]"
                        >
                          <Lock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                          <span>
                            {nextAccess.needsCarryOverExam
                              ? tr('Fanya Mtihani wa Carry-Over (40)', 'Take Carry-Over Exam (40)')
                              : tr('Fungua Mtihani Unaozuia', 'Open Required Quiz')}
                          </span>
                        </button>
                      ) : (
                        <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400 bg-white px-3.5 text-xs font-bold text-amber-900">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tr('Faulu hapa kwanza', 'Pass current quiz first')}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {(isAdmin || canManageNote(liveSelectedNote)) && (
              <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-5">
                {canManageNote(liveSelectedNote) && (
                  <button
                    type="button"
                    onClick={() => void handleTogglePin(liveSelectedNote)}
                    className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                      liveSelectedNote.isPinned
                        ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <Pin className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>
                      {liveSelectedNote.isPinned
                        ? tr('Ondoa Pin', 'Unpin File')
                        : tr('Bandika Juu (Pin)', 'Pin File')}
                    </span>
                  </button>
                )}
                {canManageNote(liveSelectedNote) && (
                  <button
                    type="button"
                    disabled={loadingEditNoteId === liveSelectedNote.id}
                    onClick={() => void startEditNote(liveSelectedNote)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0E2640] hover:bg-slate-50"
                  >
                    <Edit3 className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                    <span>{tr('Hariri Faili Hili', 'Edit File')}</span>
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setLockModalNote(liveSelectedNote)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
                  >
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {liveSelectedNote.visibility === 'private'
                        ? tr('Funga / Dhibiti Slide ya Binafsi', 'Lock Private Slide')
                        : tr('Kufuli, Bei & Wanachama', 'Lock, Price & Members')}
                    </span>
                  </button>
                )}
                {canManageNote(liveSelectedNote) && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleToggleArchive(liveSelectedNote)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                    >
                      {liveSelectedNote.isArchived ? (
                        <>
                          <ArchiveRestore className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                          <span>{tr('Rejesha Mafaili ya Sasa', 'Restore to Active')}</span>
                        </>
                      ) : (
                        <>
                          <Archive className="h-4 w-4 text-amber-600" aria-hidden="true" />
                          <span>{tr('Hifadhi Kwenye Kumbukumbu', 'Archive File')}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(liveSelectedNote)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>{tr('Futa Faili', 'Delete')}</span>
                    </button>
                  </>
                )}
              </div>
            )}

            {pendingDeleteNote?.id === liveSelectedNote.id && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                <span className="font-bold">
                  {tr('Futa faili hili kabisa?', 'Delete this file permanently?')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(deletingNoteId)}
                    onClick={() => setPendingDeleteNote(null)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-bold text-slate-700"
                  >
                    {tr('Ghairi', 'Cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(deletingNoteId)}
                    onClick={() => void executeDeleteNote(liveSelectedNote)}
                    className="rounded-lg bg-red-600 px-3 py-1 font-bold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {deletingNoteId ? '...' : tr('Futa Kabisa', 'Delete')}
                  </button>
                </div>
              </div>
            )}
          </article>
        </div>
        {insertionOverlaysNode}
      </div>
    );
  }

  // Notes Digital File Cabinet Overview
  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#F5F7FA]">
      {/* Search, Filter Tabs & New Slide Action */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-3.5 py-3 sm:px-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 items-center gap-2">
            {onReturnFromSlide && (
              <button
                type="button"
                onClick={onReturnFromSlide}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#075E54] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#064E46]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{tr('Rudi Ulipoishia', 'Resume Chat')}</span>
              </button>
            )}
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr('Tafuta faili la slide, code, au PDF...', 'Search slide files, code, or PDF...')}
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#075E54] focus:bg-white focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => setProgressPanelOpen(true)}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-[#0E2640] transition-colors hover:bg-amber-100"
              >
                <GraduationCap className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <span>{tr('Maendeleo & Vyeti', 'Progress & Certs')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setPendingHeaderDownload(null);
                setHeaderEditorOpen(true);
              }}
              title={tr(
                'Hariri au ondoa maneno na logo ya Header kabla ya kupakua PDF/MD',
                'Customize or clear export PDF/MD header & logo'
              )}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0E2640] transition-colors hover:bg-slate-100"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
              <span>{tr('Header ya PDF', 'Edit Header')}</span>
            </button>

            {canAuthorNotes && (
              <>
                <button
                  type="button"
                  onClick={openCourseModalForCreate}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#0E2640] bg-[#0E2640] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#163A5F]"
                >
                  <FolderPlus className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                  <span>{tr('Unda Course', 'New Course')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (composerOpen) {
                      resetComposer();
                    } else if (selectedCourse) {
                      openComposerForCourseSlot(selectedCourse, 'session', selectedCourseLevel, 1);
                    } else {
                      setEditingNoteId(null);
                      setComposerOpen(true);
                    }
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#075E54] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#064E46]"
                >
                  {composerOpen ? (
                    <>
                      <X className="h-4 w-4" aria-hidden="true" />
                      <span>{tr('Funga Fomu', 'Close Form')}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                      <span>{tr('Weka Slide / Pakia PDF', 'New Slide / PDF')}</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {/* File Folder Filter Strip + Owner Bulk Actions */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'all', label: tr('Mafaili Yote', 'All Files'), count: filterCounts.all },
                { id: 'pinned', label: tr('Yaliyo-Pin', 'Pinned'), count: filterCounts.pinned },
                { id: 'private', label: tr('Binafsi (Private)', 'Private'), count: filterCounts.private },
                { id: 'code', label: tr('Code & Amri', 'Code & Cmd'), count: filterCounts.code },
                { id: 'pdf', label: tr('PDF', 'PDFs'), count: filterCounts.pdf },
                { id: 'archived', label: tr('Kumbukumbu', 'Archive'), count: filterCounts.archived },
              ] as { id: NoteFileFilter; label: string; count: number }[]
            ).map((tab) => {
              const active = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    active
                      ? 'border-[#075E54] bg-[#075E54] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded px-1 text-[10px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {isAdmin && notes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {filterCounts.publicTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkDeleteMode('public')}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('Futa Zote za Public', 'Delete All Public')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setBulkDeleteMode('all')}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-red-300 bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span>{tr('Futa Slide Zote', 'Delete All Slides')}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-Page Scrollable Notes File Cabinet & Composer */}
      <div className="flex-1 overflow-y-auto px-0 pt-2 pb-36 sm:px-6 sm:pt-4 lg:px-10">
        {isAdmin && bulkDeleteMode && (
          <div className="mx-2.5 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-950 sm:mx-0">
            <span className="font-bold">
              {bulkDeleteMode === 'public'
                ? tr(
                    `Una uhakika unataka kufuta slide zote za Public (${filterCounts.publicTotal})?`,
                    `Delete all ${filterCounts.publicTotal} public slides permanently?`
                  )
                : tr(
                    `Una uhakika unataka kufuta kabisa slide ZOTE (${notes.length})?`,
                    `Delete ALL ${notes.length} slides permanently?`
                  )}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => setBulkDeleteMode(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-bold text-slate-700"
              >
                {tr('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => void executeBulkDelete(bulkDeleteMode)}
                className="rounded-lg bg-red-600 px-3 py-1 font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {bulkDeleting ? '...' : tr('Ndio, Futa Zote', 'Yes, Delete All')}
              </button>
            </div>
          </div>
        )}

        {pendingDeleteNote && (
          <div className="mx-2.5 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 sm:mx-0">
            <span className="font-bold">
              {tr(`Futa "${pendingDeleteNote.title}" kabisa?`, `Delete "${pendingDeleteNote.title}" permanently?`)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={Boolean(deletingNoteId)}
                onClick={() => setPendingDeleteNote(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-bold text-slate-700"
              >
                {tr('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingNoteId)}
                onClick={() => void executeDeleteNote(pendingDeleteNote)}
                className="rounded-lg bg-red-600 px-3 py-1 font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deletingNoteId ? '...' : tr('Futa Kabisa', 'Delete')}
              </button>
            </div>
          </div>
        )}

        {/* Scholarly Notes & PDF Publisher / Editor (Owner + Signed-in Members) */}
        {canAuthorNotes && composerOpen && (
          <form
            onSubmit={(e) => void handlePublishNote(e)}
            className="mx-auto mb-6 w-full max-w-6xl rounded-none border-x-0 border-y border-emerald-200 bg-white px-2.5 py-3.5 shadow-sm sm:rounded-2xl sm:border sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0E2640] sm:text-lg">
                  <Sparkles className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                  <span>
                    {editingNoteId
                      ? tr('Hariri Faili la Slide', 'Edit Slide File')
                      : tr('Weka Faili la Slide Kitaalamu au PDF', 'Create Slide File or PDF')}
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  {tr(
                    'Bila kikomo cha maneno · Pamba kisomi (nukuu, angaza, rangi, orodha, herufi kubwa) na funga code/amri ndani ya kisanduku cha kunakili.',
                    'Unlimited words · Full scholarly formatting (quotes, highlights, colors, lists, case) with isolated copyable code/command blocks.'
                  )}
                </p>
              </div>
              {editingNoteId && (
                <button
                  type="button"
                  onClick={resetComposer}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  {tr('Ghairi Uhariri', 'Cancel Edit')}
                </button>
              )}
            </div>

            <div className="mt-3.5 space-y-3">
              {/* Course / Level (1-30) / Kipindi (1-5) Assignment Bar */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/85 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#0E2640]">
                    <Layers className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                    <span>
                      {tr(
                        'Hifadhi Ndani ya Course (Level 1–30 · Vipindi 5/Level · Mtihani 60)',
                        'Store Inside a Course (Levels 1–30 · 5 Sessions/Level · Final 60)'
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={openCourseModalForCreate}
                    className="text-[11px] font-bold text-[#075E54] hover:underline"
                  >
                    + {tr('Unda Course Mpya', 'Create New Course')}
                  </button>
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor="composer-course-select"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      {tr('Chagua Course', 'Select Course')}
                    </label>
                    <select
                      id="composer-course-select"
                      value={composerCourseId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        setComposerCourseId(cid);
                        if (cid) {
                          const cObj = coursesById.get(cid);
                          if (cObj && composerLevelNumber > cObj.totalLevels) {
                            setComposerLevelNumber(cObj.totalLevels);
                          }
                        }
                      }}
                      className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-[#075E54] focus:outline-none"
                    >
                      <option value="">
                        {tr('— Faili Huru (Nje ya Course) —', '— Standalone File (No Course) —')}
                      </option>
                      {mergedCourses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code ? `${c.code} · ` : ''}{c.title} ({c.totalLevels} Lvl)
                        </option>
                      ))}
                    </select>
                  </div>

                  {composerCourseId && (
                    <>
                      <div>
                        <label
                          htmlFor="composer-slot-kind"
                          className="block text-[11px] font-semibold text-slate-700"
                        >
                          {tr('Aina ya Kipindi / Mtihani', 'Slot Type')}
                        </label>
                        <select
                          id="composer-slot-kind"
                          value={composerSlotKind}
                          onChange={(e) => {
                            const nextKind = e.target.value as NoteLessonSlotKind;
                            setComposerSlotKind(nextKind);
                            if (nextKind === 'final_exam') {
                              setQuizConfigInput((prev) => ({
                                enabled: true,
                                placement: prev?.placement || 'start',
                                title: prev?.title || titleInput.trim() || 'MTIHANI WA MWISHO WA COURSE',
                                passMarks: prev?.passMarks ?? 30,
                                revealAnswerOnWrong: prev?.revealAnswerOnWrong ?? false,
                                carryCooldownKey: prev?.carryCooldownKey ?? '1h',
                                maxAttemptsBeforeCarry: prev?.maxAttemptsBeforeCarry ?? 6,
                                assessmentRole: 'final_exam',
                                examPaperHeader: prev?.examPaperHeader || {
                                  isNectaStyle: true,
                                  institutionName: 'THE UNITED REPUBLIC OF TANZANIA · MALOSHA EXAMINATIONS',
                                  examTitle: 'MTIHANI WA MWISHO WA COURSE (FINAL EXAMINATION)',
                                  subjectCode: coursesById.get(composerCourseId)?.code || 'FINAL-60',
                                  timeAllowed: 'MUDA: SAA 2:30',
                                  instructions: 'Jibu maswali yote ya Mtihani wa Mwisho (Alama 60).',
                                },
                                questions: prev?.questions || [],
                                ...(prev?.checkpoints?.length ? { checkpoints: prev.checkpoints } : {}),
                              }));
                            } else if (nextKind === 'carry_exam') {
                              setQuizConfigInput((prev) => ({
                                enabled: true,
                                placement: prev?.placement || 'start',
                                title:
                                  prev?.title ||
                                  titleInput.trim() ||
                                  'MTIHANI MAALUM WA CARRY-OVER (40 MARKS)',
                                passMarks: 20,
                                revealAnswerOnWrong: prev?.revealAnswerOnWrong ?? false,
                                carryCooldownKey: prev?.carryCooldownKey ?? '1h',
                                maxAttemptsBeforeCarry: prev?.maxAttemptsBeforeCarry ?? 6,
                                assessmentRole: 'ca_resit',
                                examPaperHeader: prev?.examPaperHeader || {
                                  isNectaStyle: true,
                                  institutionName: 'MALOSHA ACADEMIC INSTITUTE · SPECIAL CARRY-OVER',
                                  examTitle: 'MTIHANI MAALUM WA CARRY-OVER (40 MARKS)',
                                  subjectCode: coursesById.get(composerCourseId)?.code
                                    ? `${coursesById.get(composerCourseId)?.code}-CARRY`
                                    : 'CARRY-40',
                                  timeAllowed: 'MUDA: SAA 1:30',
                                  instructions:
                                    'Fikisha angalau alama 20/40 ili kufungua Mtihani wa Mwisho wa alama 60.',
                                },
                                questions: prev?.questions || [],
                                ...(prev?.checkpoints?.length ? { checkpoints: prev.checkpoints } : {}),
                              }));
                            } else {
                              setQuizConfigInput((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      assessmentRole: 'ca_exercise',
                                    }
                                  : prev
                              );
                            }
                          }}
                          className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-[#075E54] focus:outline-none"
                        >
                          <option value="session">
                            {tr('Kipindi cha Notes + Maswali (CA 40)', 'Lesson Session + Quiz (CA 40)')}
                          </option>
                          <option value="level_exam">
                            {tr('Mtihani wa Kuvuka Level (CA 40)', 'Level Transition Exam (CA 40)')}
                          </option>
                          <option value="carry_exam">
                            {tr('Mtihani Maalum wa Carry-Over (40 Marks)', 'Special Carry-Over Exam (40 Marks)')}
                          </option>
                          <option value="final_exam">
                            {tr('Mtihani wa Mwisho wa Course (60 Marks)', 'Final Course Exam (60 Marks)')}
                          </option>
                        </select>
                      </div>

                      {composerSlotKind !== 'final_exam' && composerSlotKind !== 'carry_exam' && (
                        <div>
                          <label
                            htmlFor="composer-level-num"
                            className="block text-[11px] font-semibold text-slate-700"
                          >
                            {tr('Level Namba (1–30)', 'Level Number')}
                          </label>
                          <select
                            id="composer-level-num"
                            value={composerLevelNumber}
                            onChange={(e) => setComposerLevelNumber(Number(e.target.value) || 1)}
                            className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 focus:border-[#075E54] focus:outline-none"
                          >
                            {Array.from(
                              {
                                length: Math.min(
                                  30,
                                  Math.max(1, coursesById.get(composerCourseId)?.totalLevels || 30)
                                ),
                              },
                              (_, idx) => idx + 1
                            ).map((lvl) => (
                              <option key={lvl} value={lvl}>
                                Level {lvl}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {composerSlotKind === 'session' && (
                        <div>
                          <label
                            htmlFor="composer-session-num"
                            className="block text-[11px] font-semibold text-slate-700"
                          >
                            {tr('Kipindi (1–5)', 'Session (1–5)')}
                          </label>
                          <select
                            id="composer-session-num"
                            value={composerSessionNumber}
                            onChange={(e) => setComposerSessionNumber(Number(e.target.value) || 1)}
                            className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 focus:border-[#075E54] focus:outline-none"
                          >
                            {[1, 2, 3, 4, 5].map((ses) => (
                              <option key={ses} value={ses}>
                                {tr(`Kipindi ${ses}`, `Session ${ses}`)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="mchart-note-title"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      {tr('Kichwa Kikuu / Jina la Faili (Hiari)', 'Main Title / File Name (Optional)')}
                    </label>
                    <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      {(['left', 'center', 'right'] as NoteTitleAlign[]).map((al) => (
                        <button
                          key={al}
                          type="button"
                          onClick={() => setTitleAlignInput(al)}
                          title={
                            al === 'left'
                              ? tr('Kichwa Kushoto', 'Align Title Left')
                              : al === 'center'
                                ? tr('Kichwa Katikati', 'Align Title Center')
                                : tr('Kichwa Kulia', 'Align Title Right')
                          }
                          className={`rounded p-1 transition-colors ${
                            titleAlignInput === al
                              ? 'bg-[#075E54] text-white'
                              : 'text-slate-600 hover:bg-white'
                          }`}
                        >
                          {al === 'left' ? (
                            <AlignLeft className="h-3.5 w-3.5" />
                          ) : al === 'center' ? (
                            <AlignCenter className="h-3.5 w-3.5" />
                          ) : (
                            <AlignRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    id="mchart-note-title"
                    type="text"
                    maxLength={160}
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder={tr('Mfano: Mwongozo wa React & Server Commands', 'e.g. Modern Web API & CLI Guide')}
                    className={`mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#075E54] focus:outline-none ${
                      titleAlignInput === 'center'
                        ? 'text-center'
                        : titleAlignInput === 'right'
                          ? 'text-right'
                          : 'text-left'
                    }`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="mchart-note-subtitle"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {tr('Kichwa Kidogo / Subtitle (Hiari)', 'Subtitle (Optional)')}
                  </label>
                  <input
                    id="mchart-note-subtitle"
                    type="text"
                    maxLength={220}
                    value={subtitleInput}
                    onChange={(e) => setSubtitleInput(e.target.value)}
                    placeholder={tr(
                      'Mfano: Hatua za msingi, picha, na amri za terminal',
                      'e.g. Step-by-step lessons with images and commands'
                    )}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#075E54] focus:outline-none"
                  />
                </div>
              </div>

              {/* Presentation Mode Choice: Standard Reading Page vs PPTX PowerPoint Slides */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-xs font-bold text-[#0E2640]">
                  {tr('Chagua Muonekano wa Slide Hii', 'Choose Slide Presentation Format')}
                </p>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPresentationModeInput('standard')}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      presentationModeInput === 'standard'
                        ? 'border-[#075E54] bg-white text-[#0E2640] ring-1 ring-[#075E54]'
                        : 'border-slate-200 bg-white/60 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <FileText
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        presentationModeInput === 'standard' ? 'text-[#075E54]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold">
                        {tr('Muonekano wa Kawaida (Kurasa ya Kusoma)', 'Standard Scholarly Page')}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                        {tr(
                          'Mpangilio wa kisomi wenye vichwa, orodha, code na maswali kati ya aya.',
                          'Classic structured study document with headings, lists, code, and inline gates.'
                        )}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPresentationModeInput('pptx')}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      presentationModeInput === 'pptx'
                        ? 'border-[#0E2640] bg-white text-[#0E2640] ring-1 ring-[#0E2640]'
                        : 'border-slate-200 bg-white/60 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <Presentation
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        presentationModeInput === 'pptx' ? 'text-[#0E2640]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold">
                        {tr('Muonekano wa PPTX (PowerPoint Presentation)', 'PPTX (PowerPoint Slide Deck)')}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                        {tr(
                          'Inagawa notes kwenye slaidi za PowerPoint zenye themes rasmi na scroll wima.',
                          'Turns notes into Microsoft PowerPoint-styled slides with themes and vertical scroll.'
                        )}
                      </span>
                    </div>
                  </button>
                </div>

                {presentationModeInput === 'pptx' && (
                  <div className="mt-3 border-t border-slate-200 pt-3">
                    <p className="text-[11px] font-extrabold text-[#0E2640]">
                      {tr('Chagua Theme ya Microsoft PowerPoint:', 'Choose Microsoft PowerPoint Theme:')}
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {PPTX_THEMES.map((th) => {
                        const selected = sanitizeNotePptxTheme(pptxThemeInput) === th.id;
                        return (
                          <button
                            key={th.id}
                            type="button"
                            onClick={() => setPptxThemeInput(th.id)}
                            className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all ${
                              selected
                                ? 'border-[#0E2640] bg-white ring-2 ring-[#0E2640]/20'
                                : 'border-slate-200 bg-white/70 hover:bg-white'
                            }`}
                          >
                            <span
                              className="h-6 w-6 shrink-0 rounded-md border border-black/15 shadow-2xs"
                              style={{
                                background: `linear-gradient(135deg, ${th.swatchPrimary} 55%, ${th.swatchAccent} 55%)`,
                              }}
                            />
                            <div className="min-w-0">
                              <span className="block truncate text-[11px] font-extrabold text-[#0E2640]">
                                {tr(th.labelSw, th.labelEn)}
                              </span>
                              <span className="block truncate text-[10px] text-slate-500">
                                {tr(th.subtitleSw, th.subtitleEn)}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* PDF Upload Box (shown when creating new note) */}
              {!editingNoteId && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3">
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handlePdfPicked(file);
                    }}
                  />
                  {pendingPdf ? (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-700">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {pendingPdf.fileName}
                          </p>
                          <p className="text-[11px] text-emerald-700">
                            {formatBytes(pendingPdf.fileSize)} ·{' '}
                            {tr('PDF tayari kusomwa kwenye simu', 'PDF ready for mobile reader')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingPdf(null)}
                        aria-label={tr('Ondoa PDF', 'Remove PDF')}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800">
                          {tr('Pakia Faili la PDF (Hiari)', 'Upload PDF Document (Optional)')}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {tr(
                            'Hadi MB 15 · Wasomaji watafungua na kusoma kwenye simu',
                            'Up to 15 MB · Opens directly in mobile reader'
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={uploadingPdf}
                        onClick={() => pdfInputRef.current?.click()}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#075E54] bg-white px-3.5 py-1.5 text-xs font-bold text-[#075E54] transition-colors hover:bg-emerald-50 disabled:opacity-50"
                      >
                        {uploadingPdf ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <FileUp className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {uploadingPdf
                            ? tr('Inapakia PDF...', 'Uploading PDF...')
                            : tr('Chagua PDF', 'Select PDF')}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Body Textarea + Full Makala Scholarly Toolbar + Live Preview */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="mchart-note-body"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      {pendingPdf
                        ? tr('Maelezo ya Ziada ya Slide (Hiari ukishaweka PDF)', 'Additional Slide Text (Optional with PDF)')
                        : tr('Andika au Bandika Slide & Code / Amri Hapa', 'Write or Paste Slides & Code / Commands Here')}
                    </label>
                    <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#075E54] tabular-nums">
                      {tr(
                        `Maneno ${rawWordCount.toLocaleString()} · Herufi ${rawText.length.toLocaleString()} · Bila Kikomo`,
                        `${rawWordCount.toLocaleString()} words · ${rawText.length.toLocaleString()} chars · Unlimited`
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={highlightToolbarEnabled}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => toggleHighlightToolbar(!highlightToolbarEnabled)}
                      title={tr(
                        'Washa au zima dirisha la alama za uhariri unapohighlight maandishi',
                        'Turn ON/OFF highlight formatting menu when selecting text'
                      )}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                        highlightToolbarEnabled
                          ? 'border-[#075E54] bg-emerald-50 text-[#075E54]'
                          : 'border-slate-300 bg-slate-100 text-slate-600'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors ${
                          highlightToolbarEnabled ? 'bg-[#075E54]' : 'bg-slate-400'
                        }`}
                      >
                        <span
                          className={`inline-block h-2.5 w-2.5 rounded-full bg-white transition-transform ${
                            highlightToolbarEnabled ? 'translate-x-3' : 'translate-x-0.5'
                          }`}
                        />
                      </span>
                      <span className="whitespace-nowrap">
                        {highlightToolbarEnabled
                          ? tr('Alama za Uhariri: IMEWASHWA', 'Highlight Menu: ON')
                          : tr('Alama za Uhariri: IMEZIMWA', 'Highlight Menu: OFF')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setQuizConfigInput((prev) => ({
                          enabled: true,
                          placement: prev?.placement || 'start',
                          title: prev?.title || titleInput.trim() || tr('Mtihani wa Slide', 'Slide Assessment'),
                          passMarks: prev?.passMarks ?? 1,
                          revealAnswerOnWrong: prev?.revealAnswerOnWrong ?? false,
                          carryCooldownKey: prev?.carryCooldownKey ?? '1h',
                          maxAttemptsBeforeCarry: prev?.maxAttemptsBeforeCarry ?? 6,
                          assessmentRole: prev?.assessmentRole || 'ca_exercise',
                          ...(prev?.examPaperHeader ? { examPaperHeader: prev.examPaperHeader } : {}),
                          questions: prev?.questions || [],
                          ...(prev?.checkpoints?.length ? { checkpoints: prev.checkpoints } : {}),
                        }));
                        onToast(
                          tr(
                            'Hali ya Maswali Tu imeamilishwa! Ongeza maswali yako mengi ya aina zote hapo chini (notes si lazima).',
                            'Quiz-Only mode enabled! Add unlimited mixed questions below (study notes optional).'
                          )
                        );
                      }}
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                        quizConfigInput?.enabled && !rawText.trim()
                          ? 'border-[#075E54] bg-emerald-50 text-[#075E54]'
                          : 'border-slate-200 bg-slate-50 text-[#0E2640] hover:border-[#075E54]'
                      }`}
                    >
                      <ClipboardCheck className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
                      <span>{tr('Maswali Tu (Bila Notes)', 'Quiz Only (No Notes)')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowPreview((p) => !p)}
                      disabled={!rawText.trim()}
                      className="inline-flex min-h-[34px] items-center gap-1 text-xs font-bold text-[#075E54] hover:underline disabled:opacity-40"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {showPreview
                          ? tr('Hariri Maandishi', 'Edit Text')
                          : tr('Hakiki Faili Kisomi', 'Preview Study File')}
                      </span>
                    </button>
                  </div>
                </div>

                {!showPreview && (
                  <MakalaFormatToolbar
                    selectedWordCount={highlightToolbarEnabled ? selectedWordCount : 0}
                    showCodeAction
                    showDividerAction
                    showAlignAction
                    onApplyFormat={handleApplyFormat}
                    onInsertSymbol={handleInsertSymbol}
                    onOpenTableBuilder={() => handleOpenTableBuilderFor('composer')}
                    onOpenInlineMedia={() => handleOpenInlineMediaFor('composer')}
                    onInsertQuizHere={handleInsertQuizHereInComposer}
                    onAutoFormat={handleAutoFormatNote}
                  />
                )}

                {!showPreview && (
                  <SelectionFloatingFormatToolbar
                    anchor={highlightToolbarEnabled ? composerFloatingAnchor : null}
                    positionMode="top"
                    onApplyFormat={handleApplyFormat}
                    onInsertSymbol={handleInsertSymbol}
                    onOpenTableBuilder={() => handleOpenTableBuilderFor('composer')}
                    onOpenInlineMedia={() => handleOpenInlineMediaFor('composer')}
                    onInsertQuizHere={handleInsertQuizHereInComposer}
                    onAutoFormat={handleAutoFormatNote}
                    onClose={dismissComposerFloatingToolbar}
                    showCodeAction
                    showDividerAction
                    showAlignAction
                  />
                )}

                {showPreview && previewFormatted ? (
                  <div className="mt-1.5 max-h-[75vh] overflow-y-auto rounded-xl border border-emerald-200 bg-[#FAF9F5] p-5">
                    <p className="font-mono text-[11px] font-bold text-[#075E54]">
                      {tr('Mwonekano wa Faili Kisomi', 'Scholarly Study File Preview')} ·{' '}
                      {previewFormatted.fileName}
                    </p>
                    <h3
                      className={`mt-1 font-display text-lg font-bold text-[#0E2640] ${
                        titleAlignInput === 'center'
                          ? 'text-center'
                          : titleAlignInput === 'right'
                            ? 'text-right'
                            : 'text-left'
                      }`}
                    >
                      {previewFormatted.title}
                    </h3>
                    {previewFormatted.subtitle && (
                      <p
                        className={`mt-0.5 text-sm font-medium text-slate-600 ${
                          titleAlignInput === 'center'
                            ? 'text-center'
                            : titleAlignInput === 'right'
                              ? 'text-right'
                              : 'text-left'
                        }`}
                      >
                        {previewFormatted.subtitle}
                      </p>
                    )}
                    <div className="mt-3 border-t border-slate-200 pt-3">
                      <NoteFormattedRenderer
                        body={previewFormatted.body}
                        fontSizeClass="text-[15px]"
                        onCopyCodeSuccess={(msg) => onToast(msg)}
                        previewMode
                      />
                    </div>
                  </div>
                ) : (
                  <textarea
                    id="mchart-note-body"
                    ref={noteBodyTextareaRef}
                    rows={14}
                    required={!pendingPdf && !(quizConfigInput?.enabled && quizConfigInput.questions.length > 0)}
                    value={rawText}
                    onPointerDown={() => {
                      composerSuppressFloatingUntilRef.current = 0;
                    }}
                    onSelect={(e) => syncSelectionStats(e.currentTarget)}
                    onKeyUp={(e) => syncSelectionStats(e.currentTarget)}
                    onMouseUp={(e) => {
                      composerLastPointerRef.current = { x: e.clientX, y: e.clientY };
                      syncSelectionStats(e.currentTarget);
                    }}
                    onTouchEnd={(e) => {
                      const touch = e.changedTouches[0];
                      if (touch) {
                        composerLastPointerRef.current = { x: touch.clientX, y: touch.clientY };
                      }
                      const el = e.currentTarget;
                      window.setTimeout(() => syncSelectionStats(el), 40);
                    }}
                    onBlur={() => {
                      setSelectedWordCount(0);
                    }}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      const cursor = e.target.selectionStart ?? nextVal.length;
                      const el = e.currentTarget;

                      // Check for @@ table shortcut
                      const isDoubleAt =
                        nextVal.length > rawText.length &&
                        cursor >= 2 &&
                        nextVal.slice(cursor - 2, cursor) === '@@';

                      if (isDoubleAt) {
                        editorScrollSnapshotRef.current = captureTextareaScrollSnapshot(el);
                        setInlineMediaPicker(null);
                        const before = nextVal.slice(0, cursor - 2);
                        const after = nextVal.slice(cursor);
                        setRawText(before + after);
                        setTableBuilderState({
                          target: 'composer',
                          isOpen: true,
                          selectedText: '',
                          replaceRange: { start: cursor - 2, end: cursor - 2 },
                        });
                        return;
                      }

                      const wasAtTyped =
                        nextVal.length > rawText.length &&
                        nextVal.length - rawText.length <= 2 &&
                        cursor > 0 &&
                        nextVal[cursor - 1] === '@';
                      setRawText(nextVal);
                      if (wasAtTyped) {
                        editorScrollSnapshotRef.current = captureTextareaScrollSnapshot(el);
                        setInlineMediaPicker({
                          target: 'composer',
                          atIndex: cursor - 1,
                          replaceAt: true,
                        });
                      }
                    }}
                    placeholder={tr(
                      'Andika au bandika notes ndefu hapa (au acha wazi kwa Maswali Tu). Tunga maswali kwa kipengele cha maswali hapo chini. Andika @@ kwa jedwali, @ kwa picha.',
                      'Write or paste study notes here (or leave empty for Quiz-Only). Compose questions in the builder below. Type @@ for table, @ for media.'
                    )}
                    className="min-h-[320px] w-full rounded-b-xl border border-slate-300 bg-white p-4 text-sm leading-relaxed text-slate-900 focus:border-[#075E54] focus:outline-none"
                  />
                )}
              </div>

              {/* Interactive Gated Quiz & Prerequisite Builder (Available for ALL accounts) */}
              <div ref={composerQuizPanelRef}>
                <NoteQuizBuilderPanel
                  value={quizConfigInput}
                  onChange={setQuizConfigInput}
                  prerequisiteNoteId={prerequisiteNoteIdInput}
                  onChangePrerequisiteNoteId={setPrerequisiteNoteIdInput}
                  availableNotes={notes}
                  currentNoteId={editingNoteId}
                  noteBody={rawText}
                  activeCheckpointId={composerActiveCheckpointId}
                  onSelectCheckpointId={setComposerActiveCheckpointId}
                  onInsertCheckpointAtCursor={(chkId) => {
                    const el = noteBodyTextareaRef.current;
                    const snap = captureTextareaScrollSnapshot(el);
                    const start = el?.selectionStart ?? rawText.length;
                    const end = el?.selectionEnd ?? rawText.length;
                    const before = rawText.slice(0, start);
                    const after = rawText.slice(end);
                    const sepBefore = before && !before.endsWith('\n\n') ? '\n\n' : '';
                    const sepAfter = after && !after.startsWith('\n\n') ? '\n\n' : '';
                    const token = `[[QUIZ:${chkId}]]`;
                    setRawText(`${before}${sepBefore}${token}${sepAfter}${after}`);
                    setShowPreview(false);
                    const cursorPos = before.length + sepBefore.length + token.length;
                    restoreTextareaSelectionAndScroll(el, cursorPos, cursorPos, snap);
                  }}
                />
              </div>

              {/* Public / Private Visibility Selector */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="text-xs font-bold text-slate-900">
                  {tr('Chagua Aina ya Kuhifadhi Slide Hii', 'Choose Slide Privacy Mode')}
                </p>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setComposerVisibility('public')}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      composerVisibility === 'public'
                        ? 'border-[#075E54] bg-white text-[#0E2640] ring-1 ring-[#075E54]'
                        : 'border-slate-200 bg-white/60 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <Globe
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        composerVisibility === 'public' ? 'text-[#075E54]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold">
                        {tr('Public (Hadharani)', 'Public (Visible to All)')}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                        {isAdmin
                          ? tr('Wanachama wote wataiona kwenye Slide.', 'All signed-in members can see this slide.')
                          : tr(
                              'Wote wataiona. Mmiliki anaweza kuifunga, kuiwekea malipo au kuifuta.',
                              'All members can see it. The owner can lock, monetize, or delete it.'
                            )}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setComposerVisibility('private')}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      composerVisibility === 'private'
                        ? 'border-[#0E2640] bg-white text-[#0E2640] ring-1 ring-[#0E2640]'
                        : 'border-slate-200 bg-white/60 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <EyeOff
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        composerVisibility === 'private' ? 'text-[#0E2640]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold">
                        {tr('Private (Binafsi)', 'Private (You & Owner)')}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                        {isAdmin
                          ? tr('Wewe tu utaona faili hili binafsi.', 'Only you can view this private slide.')
                          : tr(
                              'Wewe na mmiliki pekee mtaiona. Mmiliki anaweza kuifunga muda wowote.',
                              'Only you and the platform owner see it. The owner can lock it anytime.'
                            )}
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Lock / Paid Note Configuration inside Composer (Owner-only, new files) */}
              {isAdmin && !editingNoteId && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Lock className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
                      <div>
                        <span className="block text-xs font-bold text-slate-900">
                          {tr('Funga Slide Hii Kwa Malipo (Paid Lock)', 'Lock This Slide Behind Payment')}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          {tr(
                            'Watumiaji hawataweza kusoma mpaka walipie kiasi utakachoweka',
                            'Users must pay the set fee before reading'
                          )}
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={composerLockEnabled}
                      onChange={(e) => setComposerLockEnabled(e.target.checked)}
                      className="h-5 w-5 rounded border-slate-300 text-[#075E54] focus:ring-[#075E54]"
                    />
                  </label>

                  {composerLockEnabled && (
                    <div className="mt-3.5 space-y-3 border-t border-slate-200 pt-3.5">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setComposerLockMode('all')}
                          className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold ${
                            composerLockMode === 'all'
                              ? 'border-[#0E2640] bg-white text-[#0E2640]'
                              : 'border-slate-200 bg-transparent text-slate-600'
                          }`}
                        >
                          <Lock className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                          <span>{tr('Funga kwa Wote Hadi Walipie', 'Lock for All Until Paid')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setComposerLockMode('selected')}
                          className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold ${
                            composerLockMode === 'selected'
                              ? 'border-[#0E2640] bg-white text-[#0E2640]'
                              : 'border-slate-200 bg-transparent text-slate-600'
                          }`}
                        >
                          <Users className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
                          <span>{tr('Funga Watumiaji Maalumu Tu', 'Lock Specific Users Only')}</span>
                        </button>
                      </div>

                      {composerLockMode === 'selected' && (
                        <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                          <p className="mb-1.5 text-[11px] font-bold text-slate-700">
                            {tr(
                              `Chagua Wanachama wa Kufungia (${selectedLockedUids.size} wamechaguliwa):`,
                              `Select Members to Lock (${selectedLockedUids.size} selected):`
                            )}
                          </p>
                          <div className="max-h-36 space-y-1 overflow-y-auto">
                            {composerMembers.map((m) => {
                              const checked = selectedLockedUids.has(m.uid);
                              return (
                                <label
                                  key={m.uid}
                                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      setSelectedLockedUids((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(m.uid)) next.delete(m.uid);
                                        else next.add(m.uid);
                                        return next;
                                      });
                                    }}
                                    className="h-4 w-4 rounded border-slate-300 text-[#075E54]"
                                  />
                                  <span className="truncate font-medium text-slate-800">
                                    {m.displayName}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2">
                        <div className="col-span-2">
                          <label
                            htmlFor="composer-lock-price"
                            className="block text-[11px] font-semibold text-slate-700"
                          >
                            {tr('Kiasi cha Kulipia (0 = Funga kabisa bila malipo)', 'Price Amount (0 = Strict admin lock)')}
                          </label>
                          <input
                            id="composer-lock-price"
                            type="number"
                            min={0}
                            value={composerLockPrice}
                            onChange={(e) => setComposerLockPrice(e.target.value)}
                            className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 tabular-nums focus:border-[#075E54] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="composer-lock-currency"
                            className="block text-[11px] font-semibold text-slate-700"
                          >
                            {tr('Sarafu', 'Currency')}
                          </label>
                          <select
                            id="composer-lock-currency"
                            value={composerLockCurrency}
                            onChange={(e) => setComposerLockCurrency(e.target.value)}
                            className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2 text-sm font-bold text-slate-900 focus:border-[#075E54] focus:outline-none"
                          >
                            <option value="TZS">TZS</option>
                            <option value="KES">KES</option>
                            <option value="USD">USD</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="composer-pay-msg"
                          className="block text-[11px] font-semibold text-slate-700"
                        >
                          {tr('Ujumbe wa Kulipia (Namba ya Malipo / Maelekezo)', 'Payment Message / Instructions')}
                        </label>
                        <textarea
                          id="composer-pay-msg"
                          rows={2}
                          maxLength={500}
                          value={composerPayInstructions}
                          onChange={(e) => setComposerPayInstructions(e.target.value)}
                          placeholder={tr(
                            'Mfano: Lipia M-Pesa 07XX XXX XXX (Jina: Malosha) kisha tuma muamala hapa chini kufunguliwa.',
                            'e.g. Pay via M-Pesa 07XX XXX XXX and submit reference below to unlock.'
                          )}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={pinNote}
                      onChange={(e) => setPinNote(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#075E54] focus:ring-[#075E54]"
                    />
                    <span>{tr('Bandika juu kabisa (Pin File)', 'Pin file to top')}</span>
                  </label>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {composerVisibility === 'private'
                      ? tr('Itahifadhiwa kama Private (Binafsi)', 'Saved as Private')
                      : tr('Itachapishwa kama Public', 'Published as Public')}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={
                    publishing ||
                    uploadingPdf ||
                    (rawText.trim().length < 5 &&
                      !pendingPdf &&
                      !(quizConfigInput?.enabled && quizConfigInput.questions.length > 0))
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#075E54] px-5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#064E46] disabled:opacity-50"
                >
                  <FileText className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                  <span>
                    {publishing
                      ? tr('Inahifadhi Faili...', 'Saving File...')
                      : editingNoteId
                        ? tr('Hifadhi Mabadiliko ya Faili', 'Save File Changes')
                        : tr('Panga & Hifadhi Faili', 'Format & Save Study File')}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Course Creator / Editor Modal */}
        {courseModalOpen && canAuthorNotes && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <form
              onSubmit={(e) => void handleSaveCourse(e)}
              className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0E2640] text-white">
                    <GraduationCap className="h-5 w-5 text-[#25D366]" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0E2640]">
                      {editingCourseId
                        ? tr('Hariri Course', 'Edit Course')
                        : tr('Unda Course Mpya (Levels 1–30)', 'Create New Course (Levels 1–30)')}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {tr(
                        'Kila Level ina Vipindi 5 + Mtihani wa Level (CA 40), mwisho Mtihani wa Marks 60.',
                        'Each Level has 5 Sessions + Level Exam (CA 40), ending with a 60-Mark Final Exam.'
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCourseModalOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="course-title-input" className="block text-xs font-bold text-slate-700">
                      {tr('Jina la Course *', 'Course Title *')}
                    </label>
                    <input
                      id="course-title-input"
                      type="text"
                      required
                      maxLength={140}
                      value={courseTitleInput}
                      onChange={(e) => setCourseTitleInput(e.target.value)}
                      placeholder={tr('Mfano: Diploma ya Mifumo ya Tehama', 'e.g. Information Systems Engineering')}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="course-code-input" className="block text-xs font-bold text-slate-700">
                      {tr('Code (Hiari)', 'Code (Optional)')}
                    </label>
                    <input
                      id="course-code-input"
                      type="text"
                      maxLength={24}
                      value={courseCodeInput}
                      onChange={(e) => setCourseCodeInput(e.target.value.toUpperCase())}
                      placeholder="ICT-101"
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 font-mono text-sm font-bold text-slate-900 focus:border-[#075E54] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="course-desc-input" className="block text-xs font-bold text-slate-700">
                    {tr('Maelezo Mafupi ya Course', 'Course Description')}
                  </label>
                  <textarea
                    id="course-desc-input"
                    rows={2}
                    maxLength={400}
                    value={courseDescInput}
                    onChange={(e) => setCourseDescInput(e.target.value)}
                    placeholder={tr('Maelezo ya malengo na muhtasari wa mafunzo...', 'Brief overview of curriculum...')}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="course-levels-input" className="block text-xs font-bold text-slate-700">
                      {tr('Idadi ya Levels (1 hadi 30)', 'Number of Levels (1 to 30)')}
                    </label>
                    <input
                      id="course-levels-input"
                      type="number"
                      min={1}
                      max={30}
                      value={courseTotalLevelsInput}
                      onChange={(e) =>
                        setCourseTotalLevelsInput(Math.min(30, Math.max(1, Number(e.target.value) || 1)))
                      }
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm font-bold text-[#0E2640] tabular-nums focus:border-[#075E54] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="course-vis-input" className="block text-xs font-bold text-slate-700">
                      {tr('Uonekano (Visibility)', 'Visibility')}
                    </label>
                    <select
                      id="course-vis-input"
                      value={courseVisibilityInput}
                      onChange={(e) =>
                        setCourseVisibilityInput(e.target.value === 'private' ? 'private' : 'public')
                      }
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 focus:border-[#075E54] focus:outline-none"
                    >
                      <option value="public">{tr('Public (Wote Waone)', 'Public (All Members)')}</option>
                      <option value="private">{tr('Private (Binafsi)', 'Private (You & Owner)')}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-slate-700">
                    {tr('Rangi ya Jalada la Course', 'Course Folder Color')}
                  </span>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {COURSE_FOLDER_COLORS.map((colorKey) => {
                      const pal = COURSE_FOLDER_PALETTES[colorKey];
                      const activeColor = courseColorInput === colorKey;
                      return (
                        <button
                          key={colorKey}
                          type="button"
                          onClick={() => setCourseColorInput(colorKey)}
                          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition-all ${
                            activeColor
                              ? 'border-[#0E2640] bg-slate-100 text-[#0E2640] ring-2 ring-[#0E2640]/20'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="h-3.5 w-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: pal.swatchHex }}
                          />
                          <span>{tr(pal.labelSw, pal.labelEn)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setCourseModalOpen(false)}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  {tr('Ghairi', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingCourse || courseTitleInput.trim().length < 2}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#075E54] px-5 text-xs font-bold text-white hover:bg-[#064E46] disabled:opacity-50"
                >
                  {savingCourse && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {editingCourseId
                      ? tr('Hifadhi Course', 'Save Course')
                      : tr('Unda Course Sasa', 'Create Course')}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Selected Course Folder Interior: Levels 1..30 -> Vipindi 1..5 -> Level Exam -> Final Exam (60) */}
        {!loading && selectedCourse && !searchQuery.trim() ? (
          <section className="mx-auto max-w-6xl space-y-4 px-2.5 sm:px-0">
            {(() => {
              const courseMetrics = computeCourseMetrics(selectedCourse.id);
              const orderedCourseNotes = courseMetrics.orderedCourseNotes;
              const canManageSelectedCourse = Boolean(
                user && (isAdmin || (!isSuspended && selectedCourse.authorId === user.uid))
              );
              const caSummary = courseMetrics.caSummary;
              const courseCaContext = courseMetrics.caContext;
              const totalLevels = Math.min(30, Math.max(1, selectedCourse.totalLevels || 1));
              const activeLevel = Math.min(totalLevels, Math.max(1, selectedCourseLevel));

              // Check whether prior level sessions/exams were passed (for students)
              const priorLevelNotes = orderedCourseNotes.filter(
                (n) =>
                  n.lessonSlotKind !== 'final_exam' &&
                  n.lessonSlotKind !== 'carry_exam' &&
                  (n.levelNumber || 1) < activeLevel
              );
              const unpassedPriorLevelExam = !canManageSelectedCourse
                ? priorLevelNotes.find(
                    (n) =>
                      Boolean(n.quiz?.enabled && n.quiz.questions.length > 0) &&
                      !passedIdsSet.has(n.id)
                  ) || null
                : null;

              const currentLevelNotes = orderedCourseNotes.filter(
                (n) =>
                  n.lessonSlotKind !== 'final_exam' &&
                  n.lessonSlotKind !== 'carry_exam' &&
                  (n.levelNumber || 1) === activeLevel
              );
              const currentLevelUnpassedNote = !canManageSelectedCourse
                ? currentLevelNotes.find(
                    (n) =>
                      Boolean(n.quiz?.enabled && n.quiz.questions.length > 0) &&
                      !passedIdsSet.has(n.id)
                  ) || null
                : null;
              const canAdvanceToNextLevel =
                activeLevel < totalLevels &&
                !unpassedPriorLevelExam &&
                (canManageSelectedCourse || !currentLevelUnpassedNote);
              const levelExamNotes = currentLevelNotes.filter((n) => n.lessonSlotKind === 'level_exam');
              const carryExamNotes = orderedCourseNotes.filter((n) => n.lessonSlotKind === 'carry_exam');
              const finalExamNotes = orderedCourseNotes.filter((n) => n.lessonSlotKind === 'final_exam');
              const nextLevelFirstNote =
                activeLevel < totalLevels
                  ? orderedCourseNotes.find(
                      (n) =>
                        n.lessonSlotKind !== 'final_exam' &&
                        n.lessonSlotKind !== 'carry_exam' &&
                        (n.levelNumber || 1) === activeLevel + 1
                    ) || null
                  : null;
              const passedLevelsCount = Array.from({ length: totalLevels }, (_, idx) => idx + 1).filter(
                (lvl) => {
                  const lQuizNotes = orderedCourseNotes.filter(
                    (n) =>
                      n.lessonSlotKind !== 'final_exam' &&
                      n.lessonSlotKind !== 'carry_exam' &&
                      (n.levelNumber || 1) === lvl &&
                      Boolean(n.quiz?.enabled && n.quiz.questions.length > 0)
                  );
                  return lQuizNotes.length > 0 && lQuizNotes.every((n) => passedIdsSet.has(n.id));
                }
              ).length;

              const trajectorySummaryText =
                caSummary.hasFinal && caSummary.finalOutOf60 >= 30 && caSummary.caOutOf40 >= 20
                  ? tr(
                      `Hongera! Umekidhi vigezo vyote vya kitaaluma (Levels ${passedLevelsCount}/${totalLevels}, CA ${caSummary.caOutOf40}/40, Final ${caSummary.finalOutOf60}/60) na unastahili Cheti Rasmi cha Chuo${caSummary.hasCarryOverResit ? ' (pamoja na kumbukumbu ya Carry-Over)' : ''}.`,
                      `Congratulations! You have met all academic requirements (Levels ${passedLevelsCount}/${totalLevels}, CA ${caSummary.caOutOf40}/40, Final ${caSummary.finalOutOf60}/60) and qualify for graduation.`
                    )
                  : caSummary.isInCaCarryOver
                    ? tr(
                        `Tahadhari ya Carry-Over: CA yako ya mazoezi/levels ni ${caSummary.rawCaOutOf40}/40 (chini ya nusu 20/40). Huwezi kuingia Mtihani wa Mwisho (60 Marks) hadi ufanye na kufaulu Mtihani Maalum wa Carry-Over (40 Marks) kwa >= 20/40.`,
                        `Carry-Over Notice: Your CA score is ${caSummary.rawCaOutOf40}/40 (below half 20/40). You cannot enter the 60-Mark Final Exam until you pass the Special 40-Mark Carry-Over Exam (>= 20/40).`
                      )
                    : caSummary.carryResitPassed
                      ? tr(
                          `Umevuka Carry-Over (${caSummary.caOutOf40}/40)! Sasa endelea kukamilisha Levels zilizobaki (${passedLevelsCount}/${totalLevels}) ili ufanye Mtihani wa Mwisho wa alama 60.`,
                          `Carry-Over cleared (${caSummary.caOutOf40}/40)! Finish remaining levels (${passedLevelsCount}/${totalLevels}) to sit for the 60-Mark Final Exam.`
                        )
                      : caSummary.hasCa && caSummary.caOutOf40 >= 20
                        ? tr(
                            `Mwenendo mzuri! Umekamilisha Levels ${passedLevelsCount}/${totalLevels} (Usomaji ${courseMetrics.readingPct}% · Uelewa ${courseMetrics.masteryPct}%) na CA yako imevuka nusu (${caSummary.caOutOf40}/40) kuelekea Mtihani wa Mwisho (60 Marks).`,
                            `Strong progress! Completed ${passedLevelsCount}/${totalLevels} levels (Reading ${courseMetrics.readingPct}% · Mastery ${courseMetrics.masteryPct}%) with CA ${caSummary.caOutOf40}/40 toward the 60-Mark Final Exam.`
                          )
                        : tr(
                            `Mpango wa Chuo: Soma vipindi vyote na ufaulu maswali ya kila Level (${passedLevelsCount}/${totalLevels}) kukusanya CA >= 20/40 kabla ya kufanya Mtihani wa Mwisho wa alama 60.`,
                            `Academic Track: Read each session and pass every Level quiz (${passedLevelsCount}/${totalLevels}) to reach CA >= 20/40 before taking the 60-Mark Final Exam.`
                          );

              return (
                <>
                  {/* Scholarly Institutional Dark-Blue Course Header */}
                  <div className="overflow-hidden rounded-2xl border-2 border-[#0E2640] bg-white shadow-sm">
                    <div className="bg-gradient-to-br from-[#0B1F35] via-[#0E2640] to-[#133256] px-4 py-4 text-white sm:px-6">
                      {/* Institutional Crest & Portal Masthead */}
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#B8862D]/40 pb-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#B8862D]/60 bg-[#081728] text-amber-300 shadow-xs">
                            <Award className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div>
                            <p className="font-mono text-[10px] font-black tracking-widest text-amber-300 uppercase">
                              {tr(
                                'TAASISI YA TAALUMA · MALOSHA ACADEMIC SENATE',
                                'MALOSHA ACADEMIC INSTITUTE · SENATE CURRICULUM'
                              )}
                            </p>
                            <p className="text-[11px] font-semibold text-slate-300">
                              {tr(
                                'Mfumo Rasmi wa Mafunzo ya Chuo (CA 40% + Mtihani wa Mwisho 60%)',
                                'Official Collegiate Assessment Track (CA 40% + Final 60%)'
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCourseId(null)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-white/20"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{tr('Rudi Orodha ya Courses', 'All Courses')}</span>
                          </button>

                          {canManageSelectedCourse && (
                            <>
                              <button
                                type="button"
                                onClick={() => openCourseModalForEdit(selectedCourse)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 text-[11px] font-bold text-white hover:bg-white/20"
                              >
                                <Edit3 className="h-3 w-3" />
                                <span>{tr('Hariri Course', 'Edit Course')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteCourse(selectedCourse)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-red-500/20 px-2.5 text-[11px] font-bold text-red-200 hover:bg-red-500/35"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>{tr('Futa', 'Delete')}</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {pendingDeleteCourse?.id === selectedCourse.id && (
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-950/70 px-3.5 py-2.5 text-xs">
                          <span className="font-bold text-red-100">
                            {tr('Futa Course hii? Mafaili yake hayafutwi.', 'Delete this Course container? Notes remain safe.')}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPendingDeleteCourse(null)}
                              className="rounded-lg bg-white/15 px-3 py-1 font-bold text-white"
                            >
                              {tr('Ghairi', 'Cancel')}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(deletingCourseId)}
                              onClick={() => void executeDeleteCourse(selectedCourse)}
                              className="rounded-lg bg-red-600 px-3 py-1 font-bold text-white"
                            >
                              {deletingCourseId ? '...' : tr('Ndio, Futa', 'Yes, Delete')}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-[11px] font-bold tracking-wider text-[#25D366] uppercase">
                            {selectedCourse.code || 'COURSE'} · {tr(`Levels 1–${totalLevels}`, `Levels 1–${totalLevels}`)} · {tr('Vipindi 5 / Level', '5 Sessions / Level')}
                          </p>
                          <h2 className="mt-0.5 font-display text-xl font-extrabold text-white sm:text-2xl">
                            {selectedCourse.title}
                          </h2>
                          {selectedCourse.description && (
                            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-300">
                              {selectedCourse.description}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#B8862D]/40 bg-[#081728]/85 px-4 py-2.5 text-xs tabular-nums shadow-inner">
                          <div className="min-w-[66px]">
                            <div className="text-[10px] font-bold text-slate-300 uppercase">
                              {tr('Usomaji', 'Reading')}
                            </div>
                            <div className="font-mono text-sm font-black text-sky-300">
                              {courseMetrics.readingPct}%
                            </div>
                            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/15">
                              <div
                                className="h-full rounded-full bg-sky-400 transition-all duration-300"
                                style={{ width: `${courseMetrics.readingPct}%` }}
                              />
                            </div>
                          </div>
                          <div className="h-8 w-px bg-white/20" />
                          <div className="min-w-[66px]">
                            <div className="text-[10px] font-bold text-slate-300 uppercase">
                              {tr('Uelewa', 'Mastery')}
                            </div>
                            <div className="font-mono text-sm font-black text-emerald-300">
                              {courseMetrics.masteryPct}%
                            </div>
                            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/15">
                              <div
                                className="h-full rounded-full bg-[#25D366] transition-all duration-300"
                                style={{ width: `${courseMetrics.masteryPct}%` }}
                              />
                            </div>
                          </div>
                          <div className="h-8 w-px bg-white/20" />
                          <div>
                            <div className="text-[10px] font-bold text-slate-300 uppercase">CA (/40)</div>
                            <div
                              className={`font-mono text-sm font-black ${
                                caSummary.isInCaCarryOver ? 'text-rose-300' : 'text-[#25D366]'
                              }`}
                            >
                              {caSummary.caOutOf40}/40
                            </div>
                          </div>
                          <div className="h-8 w-px bg-white/20" />
                          <div>
                            <div className="text-[10px] font-bold text-slate-300 uppercase">Final (/60)</div>
                            <div className="font-mono text-sm font-black text-amber-300">
                              {caSummary.hasFinal ? `${caSummary.finalOutOf60}/60` : '—/60'}
                            </div>
                          </div>
                          <div className="h-8 w-px bg-white/20" />
                          <div>
                            <div className="text-[10px] font-bold text-slate-300 uppercase">Jumla (/100)</div>
                            <div className="font-mono text-sm font-black text-white">
                              {caSummary.totalOutOf100}/100 ({caSummary.combinedGrade.grade})
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Concise Academic Trajectory Summary */}
                      <div
                        className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                          caSummary.isInCaCarryOver
                            ? 'border-rose-400/50 bg-rose-950/55 text-rose-100'
                            : 'border-[#B8862D]/40 bg-white/10 text-slate-100'
                        }`}
                      >
                        <span className="mr-1.5 font-mono text-[10px] font-black tracking-wider text-amber-300 uppercase">
                          {tr('Mwenendo wa Course:', 'Course Trajectory:')}
                        </span>
                        <span>{trajectorySummaryText}</span>
                      </div>
                    </div>

                    {/* Levels 1..30 Selector Strip */}
                    <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
                      <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-600">
                        <span>
                          {tr(
                            `Chagua Level (1 hadi ${totalLevels}):`,
                            `Select Level (1 to ${totalLevels}):`
                          )}
                        </span>
                        <span className="tabular-nums">
                          {tr(`Mafaili ${orderedCourseNotes.length} ndani ya Course`, `${orderedCourseNotes.length} file(s) inside Course`)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Array.from({ length: totalLevels }, (_, idx) => idx + 1).map((lvl) => {
                          const lvlNotes = orderedCourseNotes.filter(
                            (n) =>
                              n.lessonSlotKind !== 'final_exam' &&
                              n.lessonSlotKind !== 'carry_exam' &&
                              (n.levelNumber || 1) === lvl
                          );
                          const lvlQuizNotes = lvlNotes.filter(
                            (n) => n.quiz?.enabled && n.quiz.questions.length > 0
                          );
                          const lvlCompleted =
                            lvlQuizNotes.length > 0 && lvlQuizNotes.every((n) => passedIdsSet.has(n.id));
                          const active = activeLevel === lvl;
                          const blockingPriorNote = !canManageSelectedCourse
                            ? orderedCourseNotes.find(
                                (n) =>
                                  n.lessonSlotKind !== 'final_exam' &&
                                  n.lessonSlotKind !== 'carry_exam' &&
                                  (n.levelNumber || 1) < lvl &&
                                  Boolean(n.quiz?.enabled && n.quiz.questions.length > 0) &&
                                  !passedIdsSet.has(n.id)
                              ) || null
                            : null;
                          const prevUnpassed = Boolean(blockingPriorNote);

                          return (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => {
                                if (prevUnpassed && blockingPriorNote) {
                                  const reqLvl = blockingPriorNote.levelNumber || 1;
                                  setSelectedCourseLevel(reqLvl);
                                  onToast(
                                    tr(
                                      `Level ${lvl} imefungwa! Faulu kwanza Level ${reqLvl} ("${blockingPriorNote.title}") ndipo uendelee.`,
                                      `Level ${lvl} is locked! Pass Level ${reqLvl} ("${blockingPriorNote.title}") first to continue.`
                                    ),
                                    'error'
                                  );
                                  return;
                                }
                                setSelectedCourseLevel(lvl);
                              }}
                              aria-disabled={prevUnpassed}
                              className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-3 py-1 text-xs font-bold tabular-nums transition-all duration-200 ${
                                active
                                  ? 'scale-[1.04] border-[#075E54] bg-[#075E54] text-white shadow-md ring-2 ring-[#25D366]/50'
                                  : prevUnpassed
                                    ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-75'
                                    : lvlCompleted
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:-translate-y-0.5 hover:bg-emerald-100 hover:shadow-xs active:scale-95'
                                      : lvlNotes.length > 0
                                        ? 'border-sky-300 bg-white text-[#0E2640] hover:-translate-y-0.5 hover:border-[#075E54] hover:shadow-xs active:scale-95'
                                        : 'border-dashed border-slate-300 bg-white/80 text-slate-500 hover:-translate-y-0.5 hover:border-slate-400 active:scale-95'
                              }`}
                            >
                              {prevUnpassed ? (
                                <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                              ) : lvlCompleted ? (
                                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-700" aria-hidden="true" />
                              ) : active ? (
                                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#25D366]" aria-hidden="true" />
                              ) : null}
                              <span>L{lvl}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Strict Level Lock Gate (cannot view/read locked level until previous level is passed) */}
                  {unpassedPriorLevelExam ? (
                    <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 text-xs text-amber-950 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-200/80 text-amber-900">
                            <Lock className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div>
                            <p className="font-display text-base font-extrabold text-[#0E2640]">
                              {tr(
                                `Level ${activeLevel} Imefungwa — Huwezi Kuendelea Bado`,
                                `Level ${activeLevel} Is Locked — Cannot Proceed Yet`
                              )}
                            </p>
                            <p className="mt-1 leading-relaxed text-amber-900">
                              {tr(
                                `Hujafaulu Level iliyotangulia. Jibu na ufaulu "${unpassedPriorLevelExam.title}" (${getNoteCurriculumSlotLabel(unpassedPriorLevelExam, true)}) kwanza ndipo notes za Level ${activeLevel} zifunguke.`,
                                `You have not passed the previous level yet. Complete and pass "${unpassedPriorLevelExam.title}" first to unlock Level ${activeLevel}.`
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCourseLevel(Math.max(1, unpassedPriorLevelExam.levelNumber || 1))
                            }
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400 bg-white px-3.5 text-xs font-bold text-[#0E2640] hover:bg-amber-100"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>
                              {tr(
                                `Rudi Level ${unpassedPriorLevelExam.levelNumber || 1}`,
                                `Go to Level ${unpassedPriorLevelExam.levelNumber || 1}`
                              )}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openNoteReader(unpassedPriorLevelExam)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0E2640] px-4 text-xs font-bold text-white hover:bg-[#163A5F]"
                          >
                            <span>{tr('Fungua Kipindi/Mtihani Huo', 'Open Required Lesson')}</span>
                            <ChevronRight className="h-3.5 w-3.5 text-[#25D366]" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Level L Curriculum: 5 Vipindi + Level Exam */
                    <div ref={levelCurriculumCardRef} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                      <div>
                        <h3 className="font-display text-base font-extrabold text-[#0E2640]">
                          {tr(`Level ${activeLevel} · Vipindi 5 & Mtihani wa Level`, `Level ${activeLevel} · 5 Sessions & Level Exam`)}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {tr(
                            'Mwanafunzi hujibu maswali ya kila Kipindi ili kufungua Kipindi kinachofuata, kisha Mtihani wa Level kufungua Level inayofuata.',
                            'Pass each Session’s quiz to unlock the next Session, then pass the Level Exam for the next Level.'
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3.5 space-y-2.5">
                      {[1, 2, 3, 4, 5].map((sesNum) => {
                        const slotNotes = currentLevelNotes.filter(
                          (n) => (n.lessonSlotKind || 'session') === 'session' && (n.sessionNumber || 1) === sesNum
                        );

                        return (
                          <div
                            key={sesNum}
                            className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0E2640] font-mono text-xs font-black text-white">
                                  {sesNum}
                                </span>
                                <span className="text-xs font-extrabold text-[#0E2640]">
                                  {tr(`Kipindi ${sesNum}`, `Session ${sesNum}`)}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-500">
                                  · Level {activeLevel}
                                </span>
                              </div>

                              {canManageSelectedCourse && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openComposerForCourseSlot(selectedCourse, 'session', activeLevel, sesNum)
                                  }
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#075E54]/40 bg-white px-2.5 text-[11px] font-bold text-[#075E54] hover:bg-emerald-50"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>
                                    {slotNotes.length > 0
                                      ? tr('Ongeza Faili', 'Add File')
                                      : tr(`Andaa Kipindi ${sesNum}`, `Create Session ${sesNum}`)}
                                  </span>
                                </button>
                              )}
                            </div>

                            {slotNotes.length === 0 ? (
                              <p className="mt-2 text-[11px] text-slate-400 italic">
                                {tr('Bado hakuna notes katika kipindi hiki.', 'No lesson notes added to this session yet.')}
                              </p>
                            ) : (
                              <div className="mt-2.5 space-y-2">
                                {slotNotes.map((fn) => {
                                  const acc = evaluateNoteCurriculumAccess(
                                    fn,
                                    notes,
                                    passedIdsSet,
                                    Boolean(isAdmin || (user && fn.authorId === user.uid)),
                                    courseCaContext
                                  );
                                  const isPassed = passedIdsSet.has(fn.id);
                                  const prog = mySlideProgress.find((p) => p.noteId === fn.id);
                                  const lockedPay = isNoteLockedForViewer(fn);
                                  const isBlocked = acc.locked || lockedPay;

                                  return (
                                    <div
                                      key={fn.id}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => openNoteReader(fn)}
                                        className="min-w-0 flex-1 text-left"
                                      >
                                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                          {isPassed ? (
                                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                                              <CheckCircle2 className="h-3.5 w-3.5" />
                                              <span>{tr('Amefaulu', 'Passed')}</span>
                                            </span>
                                          ) : isBlocked ? (
                                            <span className="inline-flex items-center gap-1 font-bold text-amber-800">
                                              <Lock className="h-3.5 w-3.5" />
                                              <span>{tr('Imefungwa Kwanza', 'Locked')}</span>
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center gap-1 font-bold text-[#075E54]">
                                              <BookOpen className="h-3.5 w-3.5" />
                                              <span>{tr('Wazi Kusoma', 'Open')}</span>
                                            </span>
                                          )}
                                          {fn.quiz?.enabled && fn.quiz.questions.length > 0 && (
                                            <span className="text-slate-500">
                                              · {tr(`Maswali ${fn.quiz.questions.length}`, `${fn.quiz.questions.length} Qs`)}
                                            </span>
                                          )}
                                          {prog && (
                                            <span className="font-mono font-bold text-[#0E2640] tabular-nums">
                                              · {prog.certifiedMarks}/{prog.totalPossibleMarks}
                                            </span>
                                          )}
                                        </div>
                                        <p className="mt-0.5 truncate font-display text-sm font-bold text-[#0E2640]">
                                          {fn.title}
                                        </p>
                                      </button>

                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => openNoteReader(fn)}
                                          className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3 text-xs font-bold text-white ${
                                            isBlocked ? 'bg-[#0E2640]' : 'bg-[#075E54] hover:bg-[#064E46]'
                                          }`}
                                        >
                                          <span>{isBlocked ? tr('Kagua', 'Unlock') : tr('Soma', 'Open')}</span>
                                        </button>
                                        {canManageNote(fn) && (
                                          <button
                                            type="button"
                                            onClick={() => void startEditNote(fn)}
                                            title={tr('Hariri', 'Edit')}
                                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-[#0E2640] hover:bg-slate-50"
                                          >
                                            <Edit3 className="h-3.5 w-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Level Transition Exam Slot */}
                      <div className="rounded-xl border-2 border-amber-300 bg-amber-50/60 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-mono text-[10px] font-black tracking-wider text-amber-900 uppercase">
                              {tr(`LEVEL ${activeLevel} · MTIHANI WA KUVUKA LEVEL (CA 40)`, `LEVEL ${activeLevel} · TRANSITION EXAM (CA 40)`)}
                            </p>
                            <p className="text-xs font-bold text-[#0E2640]">
                              {activeLevel < totalLevels
                                ? tr(
                                    `Mtihani wa kufungua Level ${activeLevel + 1}`,
                                    `Exam required to unlock Level ${activeLevel + 1}`
                                  )
                                : tr(
                                    `Mtihani wa Level ${activeLevel} kabla ya Mtihani wa Mwisho`,
                                    `Level ${activeLevel} Exam before Final Course Exam`
                                  )}
                            </p>
                          </div>

                          {canManageSelectedCourse && (
                            <button
                              type="button"
                              onClick={() =>
                                openComposerForCourseSlot(selectedCourse, 'level_exam', activeLevel, 1)
                              }
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0E2640] px-3 text-[11px] font-bold text-white hover:bg-[#163A5F]"
                            >
                              <Plus className="h-3.5 w-3.5 text-[#25D366]" />
                              <span>{tr('Tunga Mtihani wa Level', 'Create Level Exam')}</span>
                            </button>
                          )}
                        </div>

                        {levelExamNotes.length === 0 ? (
                          <p className="mt-2 text-[11px] text-amber-900/80">
                            {tr(
                              'Mtihani wa Level hii haujatungwa bado.',
                              'No Level Exam has been created for this level yet.'
                            )}
                          </p>
                        ) : (
                          <div className="mt-2.5 space-y-2">
                            {levelExamNotes.map((fn) => {
                              const acc = evaluateNoteCurriculumAccess(
                                fn,
                                notes,
                                passedIdsSet,
                                Boolean(isAdmin || (user && fn.authorId === user.uid)),
                                courseCaContext
                              );
                              const isPassed = passedIdsSet.has(fn.id);
                              const prog = mySlideProgress.find((p) => p.noteId === fn.id);
                              return (
                                <div
                                  key={fn.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2.5"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openNoteReader(fn)}
                                    className="min-w-0 flex-1 text-left"
                                  >
                                    <div className="text-[11px] font-bold">
                                      {isPassed ? (
                                        <span className="text-emerald-700">{tr('✓ Umefaulu', '✓ Passed')}</span>
                                      ) : acc.locked ? (
                                        <span className="text-amber-800">{tr('🔒 Kamilisha Vipindi 1–5 Kwanza', '🔒 Complete Sessions First')}</span>
                                      ) : (
                                        <span className="text-[#0E2640]">{tr('Tayari Kufanya Mtihani', 'Ready for Exam')}</span>
                                      )}
                                      {prog && (
                                        <span className="ml-2 font-mono text-[#0E2640] tabular-nums">
                                          · {prog.certifiedMarks}/{prog.totalPossibleMarks}
                                        </span>
                                      )}
                                    </div>
                                    <p className="truncate font-display text-sm font-bold text-[#0E2640]">
                                      {fn.title}
                                    </p>
                                  </button>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openNoteReader(fn)}
                                      className="inline-flex min-h-[34px] items-center rounded-lg bg-[#0E2640] px-3 text-xs font-bold text-white hover:bg-[#163A5F]"
                                    >
                                      {acc.locked ? tr('Kagua', 'Unlock') : tr('Fanya Mtihani', 'Take Exam')}
                                    </button>
                                    {canManageNote(fn) && (
                                      <button
                                        type="button"
                                        onClick={() => void startEditNote(fn)}
                                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-[#0E2640] hover:bg-slate-50"
                                      >
                                        <Edit3 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Next Level Progression Footer (strictly blocked unless current Level is passed) */}
                    {activeLevel < totalLevels && (
                      <div
                        className={`mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-xs ${
                          canAdvanceToNextLevel
                            ? 'border-emerald-300 bg-emerald-50/70 text-[#0E2640]'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {canAdvanceToNextLevel ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
                          ) : (
                            <Lock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                          )}
                          <span className="font-bold">
                            {canAdvanceToNextLevel
                              ? tr(
                                  `Level ${activeLevel} imekamilika! Endelea kusoma Level ${activeLevel + 1}.`,
                                  `Level ${activeLevel} completed! Continue to Level ${activeLevel + 1}.`
                                )
                              : tr(
                                  `Level ${activeLevel + 1} imefungwa — faulu maswali/mtihani wa Level ${activeLevel} kwanza ndipo uendelee.`,
                                  `Level ${activeLevel + 1} is locked — pass Level ${activeLevel} quizzes/exam first to proceed.`
                                )}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={!canAdvanceToNextLevel}
                            onClick={() => {
                              if (!canAdvanceToNextLevel) return;
                              setSelectedCourseLevel(activeLevel + 1);
                              window.setTimeout(() => {
                                levelCurriculumCardRef.current?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'start',
                                });
                              }, 60);
                            }}
                            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-all ${
                              canAdvanceToNextLevel
                                ? 'bg-[#075E54] text-white hover:bg-[#064E46] active:scale-95'
                                : 'cursor-not-allowed border border-slate-300 bg-slate-200 text-slate-500'
                            }`}
                          >
                            {!canAdvanceToNextLevel && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                            <span>
                              {tr(`Fungua Vipindi vya Level ${activeLevel + 1}`, `Open Level ${activeLevel + 1} Sessions`)}
                            </span>
                            {canAdvanceToNextLevel && <ChevronRight className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />}
                          </button>
                          {canAdvanceToNextLevel && nextLevelFirstNote && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCourseLevel(activeLevel + 1);
                                openNoteReader(nextLevelFirstNote);
                              }}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0E2640] px-4 text-xs font-bold text-white transition-all hover:bg-[#163A5F] active:scale-95"
                            >
                              <BookOpen className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                              <span>
                                {tr(`Soma Moja kwa Moja Level ${activeLevel + 1}`, `Read Level ${activeLevel + 1} Now`)}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  )}

                  {/* Special Carry-Over 40-Mark Exam Card (when CA < 20/40 or Carry-Over exam exists / author enabled) */}
                  {(caSummary.isInCaCarryOver ||
                    caSummary.carryResitPassed ||
                    carryExamNotes.length > 0 ||
                    canManageSelectedCourse) && (
                    <div
                      className={`overflow-hidden rounded-2xl border-2 bg-white shadow-xs ${
                        caSummary.isInCaCarryOver
                          ? 'border-rose-400'
                          : caSummary.carryResitPassed
                            ? 'border-emerald-400'
                            : 'border-amber-300'
                      }`}
                    >
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 ${
                          caSummary.isInCaCarryOver
                            ? 'bg-rose-900 text-white'
                            : caSummary.carryResitPassed
                              ? 'bg-emerald-900 text-white'
                              : 'bg-amber-900 text-white'
                        }`}
                      >
                        <div>
                          <p className="font-mono text-[10px] font-black tracking-widest text-amber-200 uppercase">
                            {tr(
                              'MTIHANI MAALUM WA CARRY-OVER · ALAMA 40 (NUSU NI 20/40)',
                              'SPECIAL CARRY-OVER EXAM · 40 MARKS (PASS MARK 20/40)'
                            )}
                          </p>
                          <h3 className="font-display text-base font-bold text-white">
                            {caSummary.isInCaCarryOver
                              ? tr(
                                  `Umeingia Carry-Over (CA yako ni ${caSummary.rawCaOutOf40}/40 — Chini ya 20/40)`,
                                  `Carry-Over Required (Your CA is ${caSummary.rawCaOutOf40}/40 — Below 20/40)`
                                )
                              : caSummary.carryResitPassed
                                ? tr(
                                    `Carry-Over Imefauliwa (${caSummary.caOutOf40}/40) · Sasa Unaweza Kufanya Final Exam`,
                                    `Carry-Over Cleared (${caSummary.caOutOf40}/40) · Final Exam Unlocked`
                                  )
                                : tr(
                                    'Mtihani Maalum wa Carry-Over (Kwa Wanaoshindwa Kufikisha 20/40)',
                                    'Special Carry-Over Exam (For Students Scoring Below 20/40 CA)'
                                  )}
                          </h3>
                        </div>

                        {canManageSelectedCourse && (
                          <button
                            type="button"
                            onClick={() => openComposerForCourseSlot(selectedCourse, 'carry_exam', 1, 1)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-300 px-3.5 text-xs font-black text-[#0E2640] hover:bg-amber-200"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>
                              {tr(
                                'Tunga Mtihani wa Carry-Over (40 Marks)',
                                'Create Carry-Over Exam (40)'
                              )}
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="p-4">
                        <p className="mb-2.5 text-xs leading-relaxed text-slate-700">
                          {caSummary.isInCaCarryOver
                            ? tr(
                                'Sheria ya Chuo: Lazima upate angalau nusu (20/40) kwenye CA kabla ya kuingia Mtihani wa Mwisho wa Marks 60. Fanya mtihani huu maalum wa alama 40 na upate >= 20/40 ili kufungua Mtihani wa Mwisho (ubora wa cheti utaonyesha ulirudia mtihani).',
                                'Academic Rule: You must achieve at least 20/40 in CA before taking the 60-Mark Final Exam. Pass this Special 40-Mark Exam (>= 20/40) to qualify (certificate standing will note retake).'
                              )
                            : tr(
                                'Mwanafunzi yeyote anayepata chini ya 20/40 kwenye jumla ya CA atapangiwa kufanya mtihani huu wa alama 40 na kufikisha nusu (20/40) kabla ya Mtihani wa Mwisho wa alama 60.',
                                'Any student scoring under 20/40 CA must pass this Special 40-Mark Carry-Over Exam (>= 20/40) before sitting for the 60-Mark Final Exam.'
                              )}
                        </p>

                        {carryExamNotes.length === 0 ? (
                          <p className="text-[11px] text-slate-500 italic">
                            {tr(
                              'Bado msimamizi hajatunga Mtihani Maalum wa Carry-Over (40 Marks) kwa Course hii.',
                              'No Special Carry-Over Exam (40 Marks) has been created for this Course yet.'
                            )}
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {carryExamNotes.map((fn) => {
                              const isPassed = passedIdsSet.has(fn.id);
                              const prog = mySlideProgress.find((p) => p.noteId === fn.id);
                              return (
                                <div
                                  key={fn.id}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 px-3.5 py-2.5"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openNoteReader(fn)}
                                    className="min-w-0 flex-1 text-left"
                                  >
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                      <span className="font-mono text-amber-900">40 MARKS CARRY-OVER</span>
                                      <span aria-hidden="true">·</span>
                                      {isPassed ? (
                                        <span className="text-emerald-700">
                                          {tr('✓ Umefaulu Carry-Over', '✓ Carry-Over Passed')}
                                        </span>
                                      ) : (
                                        <span className="text-[#0E2640]">
                                          {tr('Fikia >= 20/40 Ufungue Final', 'Score >= 20/40 to Unlock Final')}
                                        </span>
                                      )}
                                      {prog && (
                                        <span className="font-mono text-[#0E2640] tabular-nums">
                                          · {prog.certifiedMarks}/{prog.totalPossibleMarks}
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-0.5 truncate font-display text-sm font-bold text-[#0E2640]">
                                      {fn.title}
                                    </p>
                                  </button>

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openNoteReader(fn)}
                                      className="inline-flex min-h-[36px] items-center rounded-xl bg-amber-700 px-3.5 text-xs font-bold text-white hover:bg-amber-800"
                                    >
                                      {tr('Fanya Carry-Over (40)', 'Take Carry-Over (40)')}
                                    </button>
                                    {canManageNote(fn) && (
                                      <button
                                        type="button"
                                        onClick={() => void startEditNote(fn)}
                                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0E2640] hover:bg-slate-50"
                                      >
                                        <Edit3 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Final Course Exam Card (60 Marks · After All Levels) */}
                  <div className="overflow-hidden rounded-2xl border-2 border-[#0E2640] bg-white shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0E2640] px-4 py-3 text-white sm:px-5">
                      <div>
                        <p className="font-mono text-[10px] font-black tracking-widest text-amber-300 uppercase">
                          {tr('MTIHANI WA MWISHO WA COURSE · ALAMA 60 (NECTA)', 'FINAL COURSE EXAMINATION · 60 MARKS (NECTA)')}
                        </p>
                        <h3 className="font-display text-base font-bold text-white">
                          {tr(
                            `Mtihani wa Mwisho (${selectedCourse.title})`,
                            `Final Course Exam (${selectedCourse.title})`
                          )}
                        </h3>
                      </div>

                      {canManageSelectedCourse && (
                        <button
                          type="button"
                          onClick={() => openComposerForCourseSlot(selectedCourse, 'final_exam', 1, 1)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 text-xs font-black text-[#0E2640] hover:bg-[#1fc05b]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{tr('Tunga Mtihani wa Mwisho (60 Marks)', 'Create Final Exam (60)')}</span>
                        </button>
                      )}
                    </div>

                    <div className="p-4">
                      {finalExamNotes.length === 0 ? (
                        <p className="text-xs text-slate-600">
                          {tr(
                            `Mtihani wa mwisho wa alama 60 utapatikana hapa baada ya Levels zote (1–${totalLevels}) kukamilika.`,
                            `The 60-mark Final Examination will appear here once Levels 1–${totalLevels} are completed.`
                          )}
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {finalExamNotes.map((fn) => {
                            const acc = evaluateNoteCurriculumAccess(
                              fn,
                              notes,
                              passedIdsSet,
                              Boolean(isAdmin || (user && fn.authorId === user.uid)),
                              courseCaContext
                            );
                            const isPassed = passedIdsSet.has(fn.id);
                            const prog = mySlideProgress.find((p) => p.noteId === fn.id);
                            return (
                              <div
                                key={fn.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3"
                              >
                                <button
                                  type="button"
                                  onClick={() => openNoteReader(fn)}
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                    <span className="font-mono text-rose-700">60 MARKS FINAL</span>
                                    <span aria-hidden="true">·</span>
                                    {isPassed ? (
                                      <span className="text-emerald-700">{tr('✓ Umefaulu Mtihani wa Mwisho', '✓ Final Exam Passed')}</span>
                                    ) : acc.locked ? (
                                      <span className="text-amber-800">{tr('🔒 Kamilisha Levels Zote Kwanza', '🔒 Finish All Levels First')}</span>
                                    ) : (
                                      <span className="text-[#075E54]">{tr('Wazi Kufanya Mtihani', 'Ready to Take Final Exam')}</span>
                                    )}
                                    {prog && (
                                      <span className="font-mono text-[#0E2640] tabular-nums">
                                        · {prog.certifiedMarks}/{prog.totalPossibleMarks}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 truncate font-display text-sm font-bold text-[#0E2640]">
                                    {fn.title}
                                  </p>
                                </button>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openNoteReader(fn)}
                                    className="inline-flex min-h-[38px] items-center rounded-xl bg-[#0E2640] px-4 text-xs font-bold text-white hover:bg-[#163A5F]"
                                  >
                                    {acc.locked ? tr('Kagua Sharti', 'Check Gate') : tr('Fanya Mtihani (60)', 'Start Final Exam')}
                                  </button>
                                  {canManageNote(fn) && (
                                    <button
                                      type="button"
                                      onClick={() => void startEditNote(fn)}
                                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0E2640] hover:bg-slate-50"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </section>
        ) : loading ? (
          <div className="space-y-3 py-4">
            <div className="h-20 animate-pulse rounded-2xl bg-white" />
            <div className="h-20 animate-pulse rounded-2xl bg-white" />
            <div className="h-20 animate-pulse rounded-2xl bg-white" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Academic Courses Directory (Collapsible Containers with Levels 1-30) */}
            {!searchQuery.trim() && (activeFilter === 'all' || activeFilter === 'private') && (
              <section aria-label={tr('Courses za Mafunzo', 'Academic Courses')}>
                <div className="mb-2.5 flex items-center justify-between px-3 sm:px-0">
                  <h2 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#0E2640] uppercase">
                    <GraduationCap className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                    <span>{tr('Courses za Mafunzo (Levels 1–30)', 'Structured Courses (Levels 1–30)')}</span>
                  </h2>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    {tr(`Courses ${displayedCourses.length}`, `${displayedCourses.length} course(s)`)}
                  </span>
                </div>

                {displayedCourses.length === 0 ? (
                  canAuthorNotes && (
                    <div className="mx-2.5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-4 sm:mx-0">
                      <div>
                        <p className="text-xs font-bold text-[#0E2640]">
                          {tr('Bado hakuna Course iliyoundwa', 'No Courses Created Yet')}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {tr(
                            'Unda Course yenye Level 1–30, Vipindi 5 kwa kila Level (CA 40) na Mtihani wa Mwisho wa Marks 60.',
                            'Create a Course with 1–30 Levels, 5 Sessions per Level (CA 40), and a 60-Mark Final Exam.'
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={openCourseModalForCreate}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0E2640] px-3.5 text-xs font-bold text-white hover:bg-[#163A5F]"
                      >
                        <FolderPlus className="h-4 w-4 text-[#25D366]" />
                        <span>{tr('Unda Course Mpya', 'Create Course')}</span>
                      </button>
                    </div>
                  )
                ) : (
                  <div className="grid grid-cols-1 gap-3.5 px-2.5 sm:grid-cols-2 sm:px-0 lg:grid-cols-3">
                    {displayedCourses.map((course, idx) => {
                      const metrics = computeCourseMetrics(course.id);
                      const cNotes = metrics.orderedCourseNotes;
                      const cSummary = metrics.caSummary;
                      const colorKey =
                        course.colorTheme && COURSE_FOLDER_PALETTES[course.colorTheme]
                          ? course.colorTheme
                          : COURSE_FOLDER_COLORS[idx % COURSE_FOLDER_COLORS.length];
                      const palette = COURSE_FOLDER_PALETTES[colorKey];

                      return (
                        <div key={course.id} className="group flex flex-col pt-1">
                          {/* Distinct Academic Folder Tab */}
                          <div className="flex items-end justify-between px-3">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-t-xl px-3 py-1 font-mono text-[10px] font-black tracking-wider uppercase shadow-2xs ${palette.tabBg}`}
                            >
                              <GraduationCap className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{course.code || 'COURSE'}</span>
                            </span>
                            <span className="pb-1 text-[10.5px] font-bold text-slate-500 tabular-nums">
                              {course.totalLevels} {tr('Levels', 'Levels')} · {cNotes.length}{' '}
                              {tr('mafaili', 'files')}
                            </span>
                          </div>

                          <div
                            className={`flex flex-1 flex-col justify-between overflow-hidden rounded-2xl border-2 bg-white shadow-xs transition-all hover:shadow-md ${palette.cardBorder}`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCourseId(course.id);
                                setSelectedCourseLevel(1);
                              }}
                              className="flex flex-1 flex-col text-left"
                            >
                              <div className={`w-full border-b border-slate-100 px-4 py-3 ${palette.headerTint}`}>
                                <h3 className="font-display text-base font-extrabold leading-snug text-[#0E2640]">
                                  {course.title}
                                </h3>
                                {course.description && (
                                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                                    {course.description}
                                  </p>
                                )}
                              </div>

                              {/* Reading % and Understanding % Bars */}
                              <div className="w-full space-y-2 px-4 pt-3 pb-2">
                                <div>
                                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 tabular-nums">
                                    <span>{tr('Usomaji wa Course', 'Course Reading')}</span>
                                    <span className={palette.accentText}>{metrics.readingPct}%</span>
                                  </div>
                                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ${palette.barFill}`}
                                      style={{ width: `${metrics.readingPct}%` }}
                                    />
                                  </div>
                                </div>
                                <div>
                                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 tabular-nums">
                                    <span>{tr('Uelewa (Mitihani)', 'Understanding (Scores)')}</span>
                                    <span className="text-[#0E2640]">{metrics.masteryPct}%</span>
                                  </div>
                                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className="h-full rounded-full bg-[#0E2640] transition-all duration-300"
                                      style={{ width: `${metrics.masteryPct}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            </button>

                            <div className="mt-1 flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[11px] tabular-nums">
                              <span className="font-semibold text-slate-600">
                                CA: <strong className="text-[#0E2640]">{cSummary.caOutOf40}/40</strong> · Final:{' '}
                                <strong className="text-rose-700">
                                  {cSummary.hasFinal ? `${cSummary.finalOutOf60}/60` : '—/60'}
                                </strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCourseId(course.id);
                                  setSelectedCourseLevel(1);
                                }}
                                className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-3 text-xs font-bold transition-opacity hover:opacity-90 ${palette.tabBg}`}
                              >
                                <span>{tr('Fungua', 'Open')}</span>
                                <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Standalone / Search-Matched Study Files */}
            {standaloneDisplayedFiles.length === 0 ? (
              displayedCourses.length === 0 && (
                <div className="mx-auto my-8 max-w-md rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center">
                  <FolderArchive className="mx-auto h-9 w-9 text-[#075E54]" aria-hidden="true" />
                  <h3 className="mt-3 font-display text-lg font-bold text-slate-900">
                    {searchQuery.trim()
                      ? tr('Hakuna faili lililolingana na utafutaji', 'No matching study files found')
                      : activeFilter === 'archived'
                        ? tr('Hakuna Mafaili Kwenye Kumbukumbu', 'No Archived Files')
                        : activeFilter === 'pinned'
                          ? tr('Hakuna Mafaili Yaliyo-Pin Bado', 'No Pinned Files Yet')
                          : activeFilter === 'private'
                            ? tr('Hakuna Mafaili ya Private Bado', 'No Private Files Yet')
                            : tr('Bado Hakuna Mafaili ya Slide', 'No Slide Files Yet')}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {canAuthorNotes
                      ? tr(
                          'Unda Course au bonyeza "Weka Slide / Pakia PDF" hapo juu ili kuanza.',
                          'Create a Course or click "New Slide / PDF" above to begin.'
                        )
                      : tr(
                          'Mafaili ya slide na courses yataonekana hapa ili uyafungue na kusoma.',
                          'Courses and slide files will appear here ready to open and read.'
                        )}
                  </p>
                </div>
              )
            ) : (
              <section aria-label={tr('Mafaili ya Slide', 'Slide Files Cabinet')}>
                <div className="mb-2.5 flex items-center justify-between px-3 sm:px-0">
                  <h2 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#0E2640] uppercase">
                    <FolderOpen className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                    <span>
                      {activeFilter === 'archived'
                        ? tr('Mafaili ya Kumbukumbu', 'Archived Slide Files')
                        : !searchQuery.trim() && activeFilter === 'all' && mergedCourses.length > 0
                          ? tr('Mafaili Mengine (Nje ya Course)', 'Standalone Slide Files')
                          : tr('Mafaili ya Slide (Mpya Juu)', 'Slide Files (Newest First)')}
                    </span>
                  </h2>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    {tr(`Mafaili ${standaloneDisplayedFiles.length}`, `${standaloneDisplayedFiles.length} file(s)`)}
                  </span>
                </div>

                <div className="divide-y divide-slate-200 overflow-hidden rounded-none border-x-0 border-y border-slate-200 bg-white shadow-xs sm:rounded-2xl sm:border">
                  {standaloneDisplayedFiles.map((fileNote) => {
                const hasPdf = Boolean(fileNote.pdfUrl || fileNote.pdfFileName);
                const hasCode = noteHasCodeBlock(fileNote);
                const hasImg = noteHasInlineImage(fileNote);
                const isQuizOnlyItem = fileNote.noteType === 'quiz';
                const readMins = Math.max(1, Math.ceil((fileNote.wordCount || 1) / 180));
                const isUnreadItem =
                  Boolean(readNoteIds) &&
                  !readNoteIds?.has(fileNote.id) &&
                  fileNote.authorId !== user?.uid;
                const lockedForViewer = isNoteLockedForViewer(fileNote);
                const canSkipCardGate = Boolean(isAdmin || (user && fileNote.authorId === user.uid));
                const cardQuiz =
                  fileNote.quiz?.enabled && fileNote.quiz.questions.length > 0
                    ? fileNote.quiz
                    : null;
                const cardCheckpoints = getQuizCheckpoints(cardQuiz, false);
                const cardHasStartGate = Boolean(
                  !canSkipCardGate &&
                    cardCheckpoints.some((c) => c.placement === 'start' || c.placement === 'middle')
                );
                const cardPrereqPassed = Boolean(
                  !fileNote.prerequisiteNoteId ||
                    canSkipCardGate ||
                    mySlideProgress.some(
                      (r) => r.noteId === fileNote.prerequisiteNoteId && r.status === 'passed'
                    )
                );
                const cardStartPassed = Boolean(
                  !cardHasStartGate ||
                    mySlideProgress.some((r) => r.noteId === fileNote.id && r.status === 'passed')
                );
                const cardStartLocked = Boolean(
                  (!canSkipCardGate && fileNote.prerequisiteNoteId && !cardPrereqPassed) ||
                    (cardHasStartGate && !cardStartPassed)
                );
                const priceLabel = formatPriceLabel(
                  fileNote.lockPrice,
                  fileNote.lockCurrency || 'TZS'
                );
                const displayFileName =
                  isQuizOnlyItem || cardStartLocked
                    ? tr(
                        `MTIHANI · Maswali ${fileNote.quiz?.questions.length || 0}`,
                        `EXAM · ${fileNote.quiz?.questions.length || 0} Qs`
                      )
                    : (fileNote.pdfFileName || fileNote.fileName).replace(/\.txt$/i, '.pdf');

                return (
                  <div
                    key={fileNote.id}
                    className={`flex flex-col justify-between gap-3 p-3 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-center sm:px-4 ${
                      isUnreadItem ? 'bg-emerald-50/35' : ''
                    } ${fileNote.isPinned ? 'bg-amber-50/35 ring-1 ring-inset ring-amber-200/80' : ''}`}
                  >
                    {/* Clickable File Identity & Info */}
                    <button
                      type="button"
                      onClick={() => openNoteReader(fileNote)}
                      className="group flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <div
                        className={`relative flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border ${
                          lockedForViewer || cardStartLocked
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : isQuizOnlyItem
                              ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                              : hasPdf
                                ? 'border-red-200 bg-red-50 text-red-700'
                                : hasCode
                                  ? 'border-slate-700 bg-slate-900 text-[#25D366]'
                                  : 'border-emerald-200 bg-emerald-50 text-[#075E54]'
                        }`}
                      >
                        {lockedForViewer || cardStartLocked ? (
                          <Lock className="h-5 w-5" aria-hidden="true" />
                        ) : isQuizOnlyItem ? (
                          <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
                        ) : hasCode && !hasPdf ? (
                          <FileCode2 className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <FileText className="h-5 w-5" aria-hidden="true" />
                        )}
                        <span className="mt-0.5 text-[8px] font-black tracking-wider uppercase">
                          {lockedForViewer
                            ? 'LOCK'
                            : cardStartLocked
                              ? 'EXAM'
                              : isQuizOnlyItem
                                ? 'QUIZ'
                                : hasPdf
                                  ? 'PDF'
                                  : hasCode
                                    ? 'CODE'
                                    : 'NOTE'}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {isUnreadItem && (
                            <span className="rounded bg-[#075E54] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                              {tr('MPYA', 'NEW')}
                            </span>
                          )}
                          {fileNote.isPinned && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                              <Pin className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>{tr('Ime-Pin', 'Pinned')}</span>
                            </span>
                          )}
                          {fileNote.visibility === 'private' ? (
                            <span className="inline-flex items-center gap-0.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                              <EyeOff className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>{tr('Private', 'Private')}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-[#075E54]">
                              <Globe className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>{tr('Public', 'Public')}</span>
                            </span>
                          )}
                          {fileNote.isLocked && (
                            <span
                              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                lockedForViewer
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-emerald-50 text-[#075E54]'
                              }`}
                            >
                              {lockedForViewer ? (
                                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                              ) : (
                                <LockOpen className="h-2.5 w-2.5" aria-hidden="true" />
                              )}
                              <span>
                                {lockedForViewer
                                  ? priceLabel || tr('Imefungwa', 'Locked')
                                  : tr('Imefunguliwa', 'Unlocked')}
                              </span>
                            </span>
                          )}
                          {cardStartLocked && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>{tr('Mtihani Kwanza', 'Exam Gate')}</span>
                            </span>
                          )}
                          {fileNote.quiz?.enabled && fileNote.quiz.questions.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                              <GraduationCap className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>{tr(`Maswali ${fileNote.quiz.questions.length}`, `${fileNote.quiz.questions.length} Qs`)}</span>
                            </span>
                          )}
                          {fileNote.prerequisiteNoteId && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>{tr('Level 2+', 'Level Gate')}</span>
                            </span>
                          )}
                          <span className="truncate font-mono text-[11px] font-semibold text-slate-500">
                            {displayFileName}
                          </span>
                        </div>

                        <p className="mt-1 truncate font-display text-[15px] font-bold text-[#0E2640] group-hover:text-[#075E54] sm:text-base">
                          {fileNote.title}
                        </p>

                        {cardStartLocked ? (
                          <p className="mt-0.5 truncate text-xs font-medium text-amber-800">
                            {tr(
                              'Mtihani wa kuanzia — jibu maswali na ufaulu ili notes zifunguke',
                              'Entry assessment — pass questions first to unlock notes'
                            )}
                          </p>
                        ) : (
                          fileNote.subtitle && (
                            <p className="mt-0.5 truncate text-xs font-medium text-slate-600">
                              {fileNote.subtitle}
                            </p>
                          )
                        )}

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          {!cardStartLocked && fileNote.noteType !== 'pdf' && !isQuizOnlyItem && (
                            <span className="tabular-nums">
                              {tr(
                                `Maneno ${fileNote.wordCount.toLocaleString()} · Dakika ${readMins}`,
                                `${fileNote.wordCount.toLocaleString()} words · ${readMins} min`
                              )}
                            </span>
                          )}
                          {!cardStartLocked && hasCode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 font-semibold text-slate-700">
                                <Code2 className="h-3 w-3 text-[#075E54]" aria-hidden="true" />
                                <span>{tr('Code/Amri', 'Code/Cmd')}</span>
                              </span>
                            </>
                          )}
                          {!cardStartLocked && hasImg && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 font-semibold text-slate-700">
                                <ImageIcon className="h-3 w-3 text-[#075E54]" aria-hidden="true" />
                                <span>{tr('Picha', 'Photos')}</span>
                              </span>
                            </>
                          )}
                          {!cardStartLocked && hasPdf && fileNote.pdfSize ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-red-700">
                                {formatBytes(fileNote.pdfSize)}
                              </span>
                            </>
                          ) : null}
                          {!cardStartLocked && <span aria-hidden="true">·</span>}
                          <span className="font-semibold text-[#0E2640]">
                            {fileNote.authorName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatTime(fileNote.createdAt)}</span>
                        </div>
                      </div>
                    </button>

                    {/* File Actions */}
                    <div className="flex flex-wrap items-center justify-end gap-1.5 sm:shrink-0">
                      <button
                        type="button"
                        onClick={() => openNoteReader(fileNote)}
                        className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white ${
                          lockedForViewer || cardStartLocked
                            ? 'bg-[#0E2640] hover:bg-[#163A5F]'
                            : 'bg-[#075E54] hover:bg-[#064E46]'
                        }`}
                      >
                        {lockedForViewer || cardStartLocked ? (
                          <Lock className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                        ) : (
                          <FolderOpen className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                        )}
                        <span>
                          {lockedForViewer
                            ? tr(`Fungua (${priceLabel || 'Lipia'})`, 'Unlock')
                            : cardStartLocked
                              ? tr('Anza Mtihani', 'Start Quiz')
                              : tr('Fungua File', 'Open File')}
                        </span>
                      </button>

                      {!lockedForViewer && !cardStartLocked && (
                        <button
                          type="button"
                          disabled={downloadingId === fileNote.id}
                          onClick={() => void handleDownloadPdf(fileNote)}
                          aria-label={tr(
                            `Pakua PDF ${fileNote.title}`,
                            `Download PDF ${fileNote.title}`
                          )}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                        >
                          {downloadingId === fileNote.id ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin text-[#075E54]"
                              aria-hidden="true"
                            />
                          ) : (
                            <Download
                              className="h-3.5 w-3.5 text-[#075E54]"
                              aria-hidden="true"
                            />
                          )}
                          <span>PDF</span>
                        </button>
                      )}

                      {canManageNote(fileNote) && (
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(fileNote)}
                          title={
                            fileNote.isPinned
                              ? tr('Ondoa Pin', 'Unpin file')
                              : tr('Bandika juu (Pin)', 'Pin file to top')
                          }
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                            fileNote.isPinned
                              ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}

                      {canManageNote(fileNote) && (
                        <button
                          type="button"
                          disabled={loadingEditNoteId === fileNote.id}
                          onClick={() => void startEditNote(fileNote)}
                          title={tr('Hariri Faili', 'Edit File')}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-[#0E2640] hover:bg-slate-100"
                        >
                          {loadingEditNoteId === fileNote.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      )}

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setLockModalNote(fileNote)}
                          title={
                            fileNote.visibility === 'private'
                              ? tr('Funga / Dhibiti Slide ya Binafsi', 'Lock Private Slide')
                              : tr('Dhibiti Kufuli / Malipo', 'Manage Lock / Payment')
                          }
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                            fileNote.isLocked
                              ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {fileNote.isLocked ? (
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      )}

                      {fileNote.visibility !== 'private' && (
                        <button
                          type="button"
                          onClick={() => void handleCopyShortLink(fileNote)}
                          title={tr('Nakili link fupi (/n/...) kushiriki slide hii pekee', 'Copy short share link (/n/...)')}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-[#075E54] hover:bg-emerald-50"
                        >
                          {copiedShareId === fileNote.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      )}

                      {canManageNote(fileNote) && activeFilter === 'all' && !searchQuery.trim() && (
                        <>
                          <button
                            type="button"
                            disabled={reorderingNoteId === fileNote.id}
                            onClick={() => void handleMoveNoteOrder(fileNote, 'up')}
                            title={tr('Pandisha juu kwenye mpangilio', 'Move up in order')}
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={reorderingNoteId === fileNote.id}
                            onClick={() => void handleMoveNoteOrder(fileNote, 'down')}
                            title={tr('Shusha chini kwenye mpangilio', 'Move down in order')}
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}

                      {canManageNote(fileNote) && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleToggleArchive(fileNote)}
                            title={
                              fileNote.isArchived
                                ? tr('Rejesha Kwenye Mafaili', 'Restore to Files')
                                : tr('Hifadhi Kwenye Kumbukumbu', 'Archive File')
                            }
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
                          >
                            {fileNote.isArchived ? (
                              <ArchiveRestore className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
                            ) : (
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteNote(fileNote)}
                            title={tr('Futa Faili', 'Delete file')}
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
            )}
          </div>
        )}
      </div>
      {insertionOverlaysNode}
    </div>
  );
};
