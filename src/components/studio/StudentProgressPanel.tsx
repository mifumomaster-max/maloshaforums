import React, { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileCheck2,
  FileText,
  GraduationCap,
  Loader2,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  fetchForumMembersDirectory,
  listAllSlideProgressForOwner,
  listAllUserReadReceiptsForOwner,
  listMyIssuedCertificates,
  listTrainingCertificates,
  listUserSlideProgress,
  setCertificateReleaseStatus,
} from '../../services/forumService';
import {
  MchartCourse,
  MchartNote,
  MchartUserReadSummary,
  MemberDirectoryCandidate,
  SlideProgressSummary,
  TrainingCertificateData,
} from '../../types';
import {
  buildCourseResultsFromProgress,
  computeCaAndFinalSummary,
  formatRemainingCooldown,
  getNoteCurriculumSlotLabel,
  groupProgressByCourse,
  percentageToGradeAndPoints,
  resolveRecordAssessmentRole,
} from '../../utils/noteQuizEngine';
import {
  CertificatePrefillDraft,
  exportTrainingCertificatePdf,
} from '../TrainingCertificateStudio';

interface StudentProgressPanelProps {
  currentUserId: string;
  currentDisplayName: string;
  isAdmin: boolean;
  notes?: MchartNote[];
  courses?: MchartCourse[];
  onClose: () => void;
  onOpenNoteById?: (noteId: string) => void;
  onIssueCertificateForStudent?: (draft: CertificatePrefillDraft) => void;
}

interface AggregatedStudentTranscript {
  userId: string;
  userName: string;
  totalCertifiedMarks: number;
  totalRawMarks: number;
  totalPossibleMarks: number;
  passedCount: number;
  failedCount: number;
  records: SlideProgressSummary[];
}

export const StudentProgressPanel: React.FC<StudentProgressPanelProps> = ({
  currentUserId,
  currentDisplayName,
  isAdmin,
  notes = [],
  courses = [],
  onClose,
  onOpenNoteById,
  onIssueCertificateForStudent,
}) => {
  const { lang, tr } = useLanguage();
  const isSw = lang === 'sw';

  const [tab, setTab] = useState<'my_progress' | 'owner_students'>(
    isAdmin ? 'owner_students' : 'my_progress'
  );
  const [loading, setLoading] = useState(true);
  const [myProgress, setMyProgress] = useState<SlideProgressSummary[]>([]);
  const [myCerts, setMyCerts] = useState<TrainingCertificateData[]>([]);
  const [allProgress, setAllProgress] = useState<SlideProgressSummary[]>([]);
  const [allCerts, setAllCerts] = useState<TrainingCertificateData[]>([]);
  const [allMembers, setAllMembers] = useState<MemberDirectoryCandidate[]>([]);
  const [allReadReceipts, setAllReadReceipts] = useState<MchartUserReadSummary[]>([]);
  const [studentFilterStatus, setStudentFilterStatus] = useState<
    'all' | 'active_readers' | 'unread' | 'passed' | 'carry'
  >('all');
  const [studentFilterCourseId, setStudentFilterCourseId] = useState<string>('all');
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [expandedStudentUid, setExpandedStudentUid] = useState<string | null>(null);
  const [downloadingCertId, setDownloadingCertId] = useState<string | null>(null);
  const [downloadingTranscript, setDownloadingTranscript] = useState(false);
  const [togglingReleaseId, setTogglingReleaseId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      listUserSlideProgress(currentUserId).catch(() => []),
      listMyIssuedCertificates(currentUserId).catch(() => []),
      isAdmin ? listAllSlideProgressForOwner().catch(() => []) : Promise.resolve([]),
      isAdmin ? listTrainingCertificates().catch(() => []) : Promise.resolve([]),
      isAdmin ? fetchForumMembersDirectory().catch(() => []) : Promise.resolve([]),
      isAdmin ? listAllUserReadReceiptsForOwner().catch(() => []) : Promise.resolve([]),
    ])
      .then(([mine, certs, all, adminCerts, members, readReceipts]) => {
        if (cancelled) return;
        setMyProgress(mine);
        setMyCerts(certs);
        setAllProgress(all);
        setAllCerts(adminCerts);
        setAllMembers(members);
        setAllReadReceipts(readReceipts);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUserId, isAdmin]);

  const notesById = useMemo(
    () => new Map(notes.map((n) => [n.id, n])),
    [notes]
  );

  const coursesById = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses]
  );

  const groupedMine = useMemo(
    () => groupProgressByCourse(myProgress, notesById, coursesById),
    [myProgress, notesById, coursesById]
  );

  const myStats = useMemo(() => {
    const totalCertified = myProgress.reduce((s, r) => s + r.certifiedMarks, 0);
    const totalRaw = myProgress.reduce((s, r) => s + r.rawAttemptMarks, 0);
    const totalPossible = myProgress.reduce((s, r) => s + r.totalPossibleMarks, 0);
    const passed = myProgress.filter((r) => r.status === 'passed').length;
    const carries = myProgress.filter((r) => r.carryUntilMs > nowMs).length;
    const pct = totalPossible > 0 ? Math.round((totalCertified / totalPossible) * 100) : 0;
    const academic = buildCourseResultsFromProgress(myProgress, notesById);
    const standing =
      carries > 0
        ? tr('Inasubiri Carry', 'Active Carry')
        : academic.summary.effectivePercent >= 80 && passed > 0
          ? tr('Bora Zaidi (Distinction)', 'Distinction')
          : passed > 0 && academic.summary.effectivePercent >= 50
            ? tr('Amefaulu (Good Standing)', 'Good Standing')
            : myProgress.length > 0
              ? tr('Anaendelea', 'In Progress')
              : tr('Bado Hajaanza', 'Not Started');
    return {
      totalCertified,
      totalRaw,
      totalPossible,
      passed,
      carries,
      pct,
      standing,
      gpaText: academic.gpaText,
      gradeText: academic.gradeText,
      caSummary: academic.summary,
    };
  }, [myProgress, notesById, nowMs, tr]);

  const studentTranscripts = useMemo<AggregatedStudentTranscript[]>(() => {
    const byStudent = new Map<string, AggregatedStudentTranscript>();
    for (const rec of allProgress) {
      const existing = byStudent.get(rec.userId) || {
        userId: rec.userId,
        userName: rec.userName || 'Mwanafunzi',
        totalCertifiedMarks: 0,
        totalRawMarks: 0,
        totalPossibleMarks: 0,
        passedCount: 0,
        failedCount: 0,
        records: [],
      };
      existing.totalCertifiedMarks =
        Math.round((existing.totalCertifiedMarks + rec.certifiedMarks) * 100) / 100;
      existing.totalRawMarks = Math.round((existing.totalRawMarks + rec.rawAttemptMarks) * 100) / 100;
      existing.totalPossibleMarks =
        Math.round((existing.totalPossibleMarks + rec.totalPossibleMarks) * 100) / 100;
      if (rec.status === 'passed') existing.passedCount += 1;
      else existing.failedCount += 1;
      existing.records.push(rec);
      byStudent.set(rec.userId, existing);
    }
    return Array.from(byStudent.values()).sort(
      (a, b) => b.totalCertifiedMarks - a.totalCertifiedMarks
    );
  }, [allProgress]);

  const certsByRecipientUid = useMemo(() => {
    const map = new Map<string, TrainingCertificateData[]>();
    for (const c of allCerts) {
      if (!c.recipientUid) continue;
      const arr = map.get(c.recipientUid) || [];
      arr.push(c);
      map.set(c.recipientUid, arr);
    }
    return map;
  }, [allCerts]);

  const ownerStudentRows = useMemo(() => {
    if (!isAdmin) return [];
    const membersByUid = new Map(allMembers.map((m) => [m.uid, m]));
    const readsByUid = new Map(allReadReceipts.map((r) => [r.userId, r]));
    const transcriptsByUid = new Map(studentTranscripts.map((t) => [t.userId, t]));

    const uidSet = new Set<string>();
    allMembers.forEach((m) => uidSet.add(m.uid));
    allReadReceipts.forEach((r) => uidSet.add(r.userId));
    studentTranscripts.forEach((t) => uidSet.add(t.userId));
    allCerts.forEach((c) => {
      if (c.recipientUid) uidSet.add(c.recipientUid);
    });

    const scopeNotes =
      studentFilterCourseId === 'all'
        ? notes
        : notes.filter((n) => n.courseId === studentFilterCourseId);
    const scopeNoteIds = new Set(scopeNotes.map((n) => n.id));
    const totalScopeNotes = scopeNotes.length;

    const rows = Array.from(uidSet).map((uid) => {
      const member = membersByUid.get(uid);
      const readRec = readsByUid.get(uid) || null;
      const transcript = transcriptsByUid.get(uid) || null;
      const certs = certsByRecipientUid.get(uid) || [];

      const rawRecords = transcript?.records || [];
      const records =
        studentFilterCourseId === 'all'
          ? rawRecords
          : rawRecords.filter((r) => {
              const linked = notesById.get(r.noteId);
              return linked?.courseId === studentFilterCourseId;
            });

      const readSet = new Set<string>();
      (readRec?.readNoteIds || []).forEach((id) => {
        if (studentFilterCourseId === 'all' || scopeNoteIds.has(id)) {
          readSet.add(id);
        }
      });
      records.forEach((r) => readSet.add(r.noteId));
      const readNoteIds = Array.from(readSet);
      const readNotesCount = readNoteIds.length;
      const readPct =
        totalScopeNotes > 0 ? Math.min(100, Math.round((readNotesCount / totalScopeNotes) * 100)) : 0;

      const summary = computeCaAndFinalSummary(records, notesById);
      const grouped = groupProgressByCourse(records, notesById, coursesById);
      const passedCount = records.filter((r) => r.status === 'passed').length;
      const failedCount = records.filter((r) => r.status !== 'passed').length;
      const hasActiveCarry =
        records.some((r) => r.carryUntilMs > nowMs) || summary.isInCaCarryOver;

      const isGraduated =
        (summary.hasFinal && summary.finalOutOf60 >= 30 && summary.caOutOf40 >= 20) ||
        certs.some((c) => c.isReleasedToStudent);

      let statusCategory: 'graduated' | 'carry' | 'active_quiz' | 'reading_only' | 'unread' = 'unread';
      if (isGraduated) statusCategory = 'graduated';
      else if (hasActiveCarry) statusCategory = 'carry';
      else if (records.length > 0) statusCategory = 'active_quiz';
      else if (readNotesCount > 0) statusCategory = 'reading_only';

      let lastLocationText = '';
      if (readRec?.lastNoteTitle && (studentFilterCourseId === 'all' || readRec.lastCourseId === studentFilterCourseId)) {
        const parts: string[] = [];
        if (readRec.lastCourseTitle) parts.push(readRec.lastCourseTitle);
        if (readRec.lastLevelNumber) parts.push(`Level ${readRec.lastLevelNumber}`);
        if (readRec.lastSessionNumber) parts.push(`Kipindi ${readRec.lastSessionNumber}`);
        parts.push(readRec.lastNoteTitle);
        lastLocationText = parts.join(' · ');
      } else if (records.length > 0) {
        const latestRec = [...records].sort((a, b) => {
          const am = a.updatedAt?.toMillis?.() || a.lastAttemptAtMs || 0;
          const bm = b.updatedAt?.toMillis?.() || b.lastAttemptAtMs || 0;
          return bm - am;
        })[0];
        const linked = notesById.get(latestRec.noteId);
        const slot = linked ? getNoteCurriculumSlotLabel(linked, isSw) : '';
        lastLocationText = slot ? `${slot} · ${latestRec.noteTitle}` : latestRec.noteTitle;
      }

      const lastActiveMs = Math.max(
        readRec?.updatedAt?.toMillis?.() || 0,
        ...records.map((r) => Math.max(r.updatedAt?.toMillis?.() || 0, r.lastAttemptAtMs || 0))
      );

      const userName =
        member?.displayName ||
        readRec?.userName ||
        transcript?.userName ||
        certs[0]?.recipientName ||
        'Mwanafunzi';

      return {
        userId: uid,
        userName,
        photoURL: member?.photoURL || '',
        isSelfOwner: uid === currentUserId,
        records,
        readNoteIds,
        readNotesCount,
        totalScopeNotes,
        readPct,
        summary,
        grouped,
        passedCount,
        failedCount,
        hasActiveCarry,
        certs,
        statusCategory,
        lastLocationText,
        lastActiveMs,
      };
    });

    return rows.sort((a, b) => {
      const aActivity = a.records.length * 100 + a.readNotesCount;
      const bActivity = b.records.length * 100 + b.readNotesCount;
      if (bActivity !== aActivity) return bActivity - aActivity;
      if (b.lastActiveMs !== a.lastActiveMs) return b.lastActiveMs - a.lastActiveMs;
      return a.userName.localeCompare(b.userName, 'sw');
    });
  }, [
    isAdmin,
    allMembers,
    allReadReceipts,
    studentTranscripts,
    allCerts,
    certsByRecipientUid,
    studentFilterCourseId,
    notes,
    notesById,
    coursesById,
    nowMs,
    isSw,
    currentUserId,
  ]);

  const ownerOverviewKpis = useMemo(() => {
    const total = ownerStudentRows.length;
    const activeReaders = ownerStudentRows.filter((r) => r.statusCategory !== 'unread').length;
    const unread = ownerStudentRows.filter((r) => r.statusCategory === 'unread').length;
    const carry = ownerStudentRows.filter((r) => r.statusCategory === 'carry').length;
    const graduated = ownerStudentRows.filter((r) => r.statusCategory === 'graduated').length;
    return { total, activeReaders, unread, carry, graduated };
  }, [ownerStudentRows]);

  const filteredOwnerStudentRows = useMemo(() => {
    const q = studentSearchQuery.trim().toLowerCase();
    return ownerStudentRows.filter((row) => {
      if (studentFilterStatus === 'active_readers' && row.statusCategory === 'unread') return false;
      if (studentFilterStatus === 'unread' && row.statusCategory !== 'unread') return false;
      if (studentFilterStatus === 'passed' && row.statusCategory !== 'graduated' && row.passedCount === 0) {
        return false;
      }
      if (studentFilterStatus === 'carry' && row.statusCategory !== 'carry') return false;
      if (q) {
        const matchName = row.userName.toLowerCase().includes(q);
        const matchLoc = row.lastLocationText.toLowerCase().includes(q);
        if (!matchName && !matchLoc) return false;
      }
      return true;
    });
  }, [ownerStudentRows, studentFilterStatus, studentSearchQuery]);

  const handleDownloadCert = async (cert: TrainingCertificateData) => {
    setDownloadingCertId(cert.certId);
    try {
      await exportTrainingCertificatePdf(cert);
    } finally {
      setDownloadingCertId(null);
    }
  };

  const handleDownloadTranscriptPdf = () => {
    setDownloadingTranscript(true);
    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });
      const W = 210;
      const margin = 16;

      // Scholarly Header Band
      pdf.setFillColor(14, 38, 64);
      pdf.rect(0, 0, W, 34, 'F');
      pdf.setFillColor(184, 134, 45);
      pdf.rect(0, 34, W, 1.5, 'F');

      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(14.5);
      pdf.text('MALOSHA FORUMS · OFFICIAL ACADEMIC TRANSCRIPT', margin, 15);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(215, 226, 238);
      pdf.text('SENATE & ACADEMIC REGISTRAR · CONTINUOUS ASSESSMENT (40) + FINAL EXAM (60)', margin, 23);

      // Student Details Box
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(203, 213, 225);
      pdf.roundedRect(margin, 41, W - margin * 2, 26, 2, 2, 'FD');

      pdf.setTextColor(14, 38, 64);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10.5);
      pdf.text(`Mwanafunzi / Student: ${currentDisplayName || 'Mwanafunzi'}`, margin + 4, 49);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(51, 65, 85);
      const todayStr = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      pdf.text(`Tarehe / Date: ${todayStr}`, margin + 4, 56);
      pdf.text(`Hali ya Taaluma / Standing: ${myStats.standing}`, margin + 4, 62);

      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(7, 94, 84);
      pdf.text(
        `GPA: ${myStats.gpaText} · Grade: ${myStats.gradeText}`,
        W - margin - 4,
        49,
        { align: 'right' }
      );
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(51, 65, 85);
      pdf.text(
        `CA: ${myStats.caSummary.caOutOf40}/40 · Final: ${myStats.caSummary.hasFinal ? `${myStats.caSummary.finalOutOf60}/60` : '-/60'} · Jumla: ${myStats.caSummary.totalOutOf100}/100`,
        W - margin - 4,
        56,
        { align: 'right' }
      );
      pdf.text(
        `Alama Ghafi: ${myStats.totalCertified}/${myStats.totalPossible} · Zilizofaulu: ${myStats.passed}`,
        W - margin - 4,
        62,
        { align: 'right' }
      );

      let y = 75;
      const ensureSpace = (needed: number) => {
        if (y + needed > 272) {
          pdf.addPage();
          y = 18;
        }
      };

      const renderTableHeader = () => {
        ensureSpace(10);
        pdf.setFillColor(14, 38, 64);
        pdf.rect(margin, y, W - margin * 2, 7.5, 'F');
        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        pdf.text('#', margin + 2.5, y + 5);
        pdf.text('HATUA / SOMO', margin + 10, y + 5);
        pdf.text('CHETI', margin + 106, y + 5);
        pdf.text('GRADE', margin + 128, y + 5);
        pdf.text('%', margin + 148, y + 5);
        pdf.text('HALI', margin + 163, y + 5);
        y += 7.5;
      };

      const renderRecordRow = (rec: SlideProgressSummary, rowIdx: number, prefix: string) => {
        ensureSpace(8.5);
        if (rowIdx % 2 === 1) {
          pdf.setFillColor(248, 250, 252);
          pdf.rect(margin, y, W - margin * 2, 7.5, 'F');
        }
        pdf.setDrawColor(226, 232, 240);
        pdf.line(margin, y + 7.5, W - margin, y + 7.5);

        const rowPct =
          rec.totalPossibleMarks > 0
            ? Math.round((rec.certifiedMarks / rec.totalPossibleMarks) * 100)
            : 0;
        const rowGrade = percentageToGradeAndPoints(rowPct).grade;
        const isPendingTeacher = Boolean(
          rec.awaitingTeacherKey || (rec.pendingQuestionCount || 0) > 0
        );
        const statusStr =
          rec.status === 'passed'
            ? 'Passed'
            : rec.carryUntilMs > nowMs
              ? 'Carry'
              : isPendingTeacher
                ? 'Awaiting Key'
                : 'In Progress';

        pdf.setTextColor(15, 23, 42);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.text(String(rowIdx + 1), margin + 2.5, y + 5);
        const fullTitle = `${prefix}${rec.noteTitle}`;
        const titleTrim = fullTitle.length > 48 ? `${fullTitle.slice(0, 46)}...` : fullTitle;
        pdf.text(titleTrim, margin + 10, y + 5);
        pdf.text(`${rec.certifiedMarks}/${rec.totalPossibleMarks}`, margin + 106, y + 5);
        pdf.text(rowGrade, margin + 128, y + 5);
        pdf.text(`${rowPct}%`, margin + 148, y + 5);
        pdf.setTextColor(
          rec.status === 'passed' ? 7 : 180,
          rec.status === 'passed' ? 94 : 83,
          rec.status === 'passed' ? 84 : 9
        );
        pdf.text(statusStr, margin + 163, y + 5);
        y += 7.5;
      };

      // Course-grouped sections
      for (const cg of groupedMine.courseGroups) {
        ensureSpace(22);
        pdf.setFillColor(236, 244, 241);
        pdf.setDrawColor(180, 210, 198);
        pdf.roundedRect(margin, y, W - margin * 2, 12, 1.5, 1.5, 'FD');
        pdf.setTextColor(14, 38, 64);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        const headerLabel = cg.courseCode ? `${cg.courseCode} · ${cg.courseTitle}` : cg.courseTitle;
        pdf.text(headerLabel.slice(0, 58), margin + 3, y + 5);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(7, 94, 84);
        pdf.text(
          `CA ${cg.summary.caOutOf40}/40 · Final ${cg.summary.hasFinal ? `${cg.summary.finalOutOf60}/60` : '-/60'} · Total ${cg.summary.totalOutOf100}/100 · GPA ${cg.gpaText}`,
          margin + 3,
          y + 10
        );
        y += 14;

        renderTableHeader();
        let seq = 0;
        for (const lvl of cg.levels) {
          for (const item of lvl.items) {
            renderRecordRow(item.rec, seq++, `[L${lvl.levelNumber}·K${item.sessionNumber || 1}] `);
          }
          if (lvl.levelExam) {
            renderRecordRow(lvl.levelExam.rec, seq++, `[L${lvl.levelNumber} EXAM] `);
          }
        }
        for (const fin of cg.finalExams) {
          renderRecordRow(fin.rec, seq++, '[FINAL 60] ');
        }
        y += 5;
      }

      // Standalone slides outside courses
      if (groupedMine.standaloneRecords.length > 0) {
        ensureSpace(18);
        pdf.setTextColor(14, 38, 64);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.text('MAFAILI MENGINE (NJE YA COURSE)', margin, y + 4);
        y += 7;
        renderTableHeader();
        groupedMine.standaloneRecords.forEach((rec, idx) => {
          const role = resolveRecordAssessmentRole(rec, notesById);
          const roleTag = role === 'final_exam' ? '[FINAL 60] ' : role === 'ca_exercise' ? '[CA 40] ' : '';
          renderRecordRow(rec, idx, roleTag);
        });
      }

      if (myProgress.length === 0) {
        pdf.setTextColor(100, 116, 139);
        pdf.setFontSize(9.5);
        pdf.text('Hakuna matokeo ya mitihani yaliyorekodiwa bado.', margin + 4, y + 10);
      }

      // Footer Note
      pdf.setTextColor(100, 116, 139);
      pdf.setFontSize(8);
      pdf.text(
        'Hati hii ni Transcript rasmi ya kitaaluma; cheti kamili cha chuo cha A4 hutolewa baada ya uhakiki na ruhusa ya mmiliki.',
        margin,
        283
      );

      const slug = (currentDisplayName || 'student')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 24);
      pdf.save(`transcript-${slug || 'malosha'}.pdf`);
    } finally {
      setDownloadingTranscript(false);
    }
  };

  const handleOwnerToggleRelease = async (certItem: TrainingCertificateData) => {
    const nextReleased = !certItem.isReleasedToStudent;
    setTogglingReleaseId(certItem.certId);
    try {
      await setCertificateReleaseStatus(certItem.certId, nextReleased);
      setAllCerts((prev) =>
        prev.map((c) =>
          c.certId === certItem.certId ? { ...c, isReleasedToStudent: nextReleased } : c
        )
      );
      if (certItem.recipientUid === currentUserId) {
        setMyCerts((prev) => {
          if (nextReleased) {
            const exists = prev.some((c) => c.certId === certItem.certId);
            return exists
              ? prev.map((c) =>
                  c.certId === certItem.certId ? { ...c, isReleasedToStudent: true } : c
                )
              : [{ ...certItem, isReleasedToStudent: true }, ...prev];
          }
          return prev.filter((c) => c.certId !== certItem.certId);
        });
      }
    } finally {
      setTogglingReleaseId(null);
    }
  };

  const renderTranscriptTableRows = (recordsList: SlideProgressSummary[]) =>
    recordsList.map((rec) => {
      const isCarried = rec.carryUntilMs > nowMs;
      const isPendingTeacher = Boolean(
        rec.awaitingTeacherKey || (rec.pendingQuestionCount || 0) > 0
      );
      const rowPct =
        rec.totalPossibleMarks > 0
          ? Math.round((rec.certifiedMarks / rec.totalPossibleMarks) * 100)
          : 0;
      const role = resolveRecordAssessmentRole(rec, notesById);
      const linkedNote = notesById.get(rec.noteId);
      const slotBadge = linkedNote ? getNoteCurriculumSlotLabel(linkedNote, isSw) : '';
      return (
        <tr key={rec.progressId} className="hover:bg-slate-50/70">
          <td className="max-w-[280px] px-3.5 py-2.5 font-bold text-[#0E2640]">
            <div className="truncate">{rec.noteTitle}</div>
            <div className="mt-0.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-400">
              {slotBadge ? `${slotBadge} · ` : ''}
              {role === 'final_exam'
                ? tr('Mtihani wa Mwisho (60)', 'Final Exam (60)')
                : role === 'ca_exercise'
                  ? tr('Zoezi la CA (40)', 'CA Pool (40)')
                  : tr('Mazoezi', 'Practice')}
            </div>
          </td>
          <td className="px-3.5 py-2.5 text-right font-mono font-bold text-[#075E54] tabular-nums">
            {rec.certifiedMarks}/{rec.totalPossibleMarks}
          </td>
          <td className="px-3.5 py-2.5 text-right font-mono text-slate-600 tabular-nums">
            {rec.rawAttemptMarks}/{rec.totalPossibleMarks}
          </td>
          <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-slate-700 tabular-nums">
            {rowPct}%
          </td>
          <td className="px-3.5 py-2.5">
            {rec.status === 'passed' ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>{tr('Amefaulu', 'Passed')}</span>
              </span>
            ) : isCarried ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 font-mono text-[11px] font-bold text-red-700 tabular-nums">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>CARRY · {formatRemainingCooldown(rec.carryUntilMs, nowMs, isSw)}</span>
              </span>
            ) : isPendingTeacher ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>{tr('Inasubiri Mwalimu', 'Awaiting Key')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                <span>{tr('Anaendelea', 'In Progress')}</span>
              </span>
            )}
          </td>
          {onOpenNoteById && (
            <td className="px-3.5 py-2.5 text-right">
              <button
                type="button"
                onClick={() => onOpenNoteById(rec.noteId)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0E2640] hover:border-[#075E54]"
              >
                {tr('Fungua', 'Open')}
              </button>
            </td>
          )}
        </tr>
      );
    });

  return (
    <div className="space-y-5 rounded-none border-x-0 border-y border-slate-200 bg-white px-2.5 py-4 shadow-sm sm:rounded-2xl sm:border sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0E2640] text-white">
            <GraduationCap className="h-5 w-5 text-[#25D366]" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#0E2640] sm:text-lg">
              {tr('Transcript ya Kitaaluma & Vyeti (Slide)', 'Academic Transcript & Certificates')}
            </h2>
            <p className="text-xs text-slate-500">
              {currentDisplayName} —{' '}
              {tr(
                'Matokeo rasmi ya Course, Levels, Vipindi na vyeti vilivyoruhusiwa na mmiliki',
                'Official Course, Level & Session transcript plus owner-released A4 certificates'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setTab('owner_students')}
                className={`rounded-lg px-3 py-1.5 transition-colors ${
                  tab === 'owner_students'
                    ? 'bg-[#0E2640] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
                {tr('Wanafunzi Wote', 'All Students')}
              </button>
              <button
                type="button"
                onClick={() => setTab('my_progress')}
                className={`rounded-lg px-3 py-1.5 transition-colors ${
                  tab === 'my_progress'
                    ? 'bg-[#0E2640] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Transcript Yangu', 'My Transcript')}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tr('Funga', 'Close')}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-xs font-semibold text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#075E54]" aria-hidden="true" />
          <span>{tr('Inapakia transcript na vyeti...', 'Loading transcript & certificates...')}</span>
        </div>
      ) : tab === 'owner_students' && isAdmin ? (
        <div className="space-y-4">
          {/* Owner KPI Overview Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <button
              type="button"
              onClick={() => setStudentFilterStatus('all')}
              className={`rounded-xl border p-3 text-left transition-all ${
                studentFilterStatus === 'all'
                  ? 'border-[#0E2640] bg-[#0E2640] text-white shadow-sm'
                  : 'border-slate-200 bg-slate-50 text-[#0E2640] hover:border-slate-300'
              }`}
            >
              <div className="text-[10px] font-bold tracking-wide uppercase opacity-80">
                {tr('Jumla Wanafunzi', 'All Members')}
              </div>
              <div className="mt-1 font-mono text-xl font-black tabular-nums">
                {ownerOverviewKpis.total}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStudentFilterStatus('active_readers')}
              className={`rounded-xl border p-3 text-left transition-all ${
                studentFilterStatus === 'active_readers'
                  ? 'border-[#075E54] bg-[#075E54] text-white shadow-sm'
                  : 'border-emerald-200 bg-emerald-50/70 text-[#075E54] hover:border-emerald-300'
              }`}
            >
              <div className="text-[10px] font-bold tracking-wide uppercase opacity-85">
                {tr('Wamesoma / Wanaendelea', 'Active Readers')}
              </div>
              <div className="mt-1 font-mono text-xl font-black tabular-nums">
                {ownerOverviewKpis.activeReaders}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStudentFilterStatus('unread')}
              className={`rounded-xl border p-3 text-left transition-all ${
                studentFilterStatus === 'unread'
                  ? 'border-slate-700 bg-slate-800 text-white shadow-sm'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
              }`}
            >
              <div className="text-[10px] font-bold tracking-wide uppercase opacity-85">
                {tr('Hawajasoma Bado', 'Not Started')}
              </div>
              <div className="mt-1 font-mono text-xl font-black tabular-nums">
                {ownerOverviewKpis.unread}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStudentFilterStatus('carry')}
              className={`rounded-xl border p-3 text-left transition-all ${
                studentFilterStatus === 'carry'
                  ? 'border-rose-700 bg-rose-700 text-white shadow-sm'
                  : 'border-rose-200 bg-rose-50/70 text-rose-800 hover:border-rose-300'
              }`}
            >
              <div className="text-[10px] font-bold tracking-wide uppercase opacity-85">
                {tr('Carry-Over / Feli', 'Carry-Over')}
              </div>
              <div className="mt-1 font-mono text-xl font-black tabular-nums">
                {ownerOverviewKpis.carry}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStudentFilterStatus('passed')}
              className={`col-span-2 rounded-xl border p-3 text-left transition-all sm:col-span-1 ${
                studentFilterStatus === 'passed'
                  ? 'border-sky-700 bg-sky-700 text-white shadow-sm'
                  : 'border-sky-200 bg-sky-50/70 text-sky-900 hover:border-sky-300'
              }`}
            >
              <div className="text-[10px] font-bold tracking-wide uppercase opacity-85">
                {tr('Waliofaulu / Wahitimu', 'Passed / Graduated')}
              </div>
              <div className="mt-1 font-mono text-xl font-black tabular-nums">
                {ownerOverviewKpis.graduated}
              </div>
            </button>
          </div>

          {/* Search & Course Filter Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <div className="relative min-w-[200px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={studentSearchQuery}
                onChange={(e) => setStudentSearchQuery(e.target.value)}
                placeholder={tr('Tafuta jina la mwanafunzi au alipofikia...', 'Search student name or lesson reached...')}
                className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
              />
            </div>

            {courses.length > 0 && (
              <select
                value={studentFilterCourseId}
                onChange={(e) => setStudentFilterCourseId(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0E2640] focus:border-[#075E54] focus:outline-none"
              >
                <option value="all">{tr('Courses Zote', 'All Courses')}</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code ? `${c.code} · ${c.title}` : c.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {filteredOwnerStudentRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-xs text-slate-500">
              {tr(
                'Hakuna mwanafunzi aliyelingana na chujio hili.',
                'No students match the selected filter.'
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOwnerStudentRows.map((st) => {
                const stSummary = st.summary;
                const stGrouped = st.grouped;
                const passedTitles = st.records
                  .filter((r) => r.status === 'passed')
                  .map((r) => r.noteTitle)
                  .slice(0, 3);
                const studentCerts = st.certs;
                const isExpanded = expandedStudentUid === st.userId;
                const shortUidCode = st.userId
                  .replace(/[^a-zA-Z0-9]/g, '')
                  .toUpperCase()
                  .slice(-6)
                  .padStart(4, '0');

                const statusBadge =
                  st.statusCategory === 'graduated' ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      <span>{tr('Amefaulu / Amehitimu', 'Graduated')}</span>
                    </span>
                  ) : st.statusCategory === 'carry' ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-900">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      <span>{tr('Carry-Over', 'Carry-Over')}</span>
                    </span>
                  ) : st.statusCategory === 'active_quiz' ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-sky-900">
                      <BookOpen className="h-3 w-3" aria-hidden="true" />
                      <span>{tr('Anasoma & Kufanya Mitihani', 'Studying & Quizzing')}</span>
                    </span>
                  ) : st.statusCategory === 'reading_only' ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                      <BookOpen className="h-3 w-3" aria-hidden="true" />
                      <span>{tr('Amesoma Notes Pekee', 'Read Notes Only')}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                      <UserX className="h-3 w-3" aria-hidden="true" />
                      <span>{tr('Hajasoma Bado', 'Not Started')}</span>
                    </span>
                  );

                return (
                  <div
                    key={st.userId}
                    className={`space-y-3 rounded-2xl border p-4 transition-colors ${
                      st.statusCategory === 'unread'
                        ? 'border-slate-200 bg-slate-50/50'
                        : st.statusCategory === 'carry'
                          ? 'border-rose-200 bg-rose-50/30'
                          : 'border-slate-200 bg-white shadow-2xs'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        {st.photoURL ? (
                          <img
                            src={st.photoURL}
                            alt={st.userName}
                            className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0E2640] text-xs font-extrabold text-white">
                            {st.userName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-sm font-bold text-[#0E2640]">
                              {st.userName}
                            </h3>
                            {st.isSelfOwner && (
                              <span className="rounded bg-[#0E2640] px-1.5 py-0.5 text-[9px] font-bold text-[#25D366] uppercase">
                                Owner
                              </span>
                            )}
                            {statusBadge}
                            {st.lastActiveMs > 0 && (
                              <span className="text-[10.5px] text-slate-400">
                                ·{' '}
                                {new Date(st.lastActiveMs).toLocaleDateString(isSw ? 'sw-KE' : 'en-GB', {
                                  day: '2-digit',
                                  month: 'short',
                                })}
                              </span>
                            )}
                          </div>

                          {/* Exact Location Reached */}
                          <p className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#075E54]" aria-hidden="true" />
                            <span>
                              <strong>{tr('Alipofikia:', 'Reached:')}</strong>{' '}
                              {st.lastLocationText
                                ? st.lastLocationText
                                : tr('Hajaanza kufungua somo lolote bado', 'Has not opened any lesson yet')}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {studentCerts.map((c) => (
                          <button
                            key={c.certId}
                            type="button"
                            disabled={togglingReleaseId === c.certId}
                            onClick={() => void handleOwnerToggleRelease(c)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                              c.isReleasedToStudent
                                ? 'border-emerald-300 bg-emerald-50 text-[#075E54] hover:bg-emerald-100'
                                : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            }`}
                          >
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {c.isReleasedToStudent
                                ? tr(`Cheti Wazi (${c.serialNumber}) · Zuia`, `Released (${c.serialNumber}) · Hold`)
                                : tr(`Ruhusu Cheti (${c.serialNumber})`, `Release (${c.serialNumber})`)}
                            </span>
                          </button>
                        ))}

                        {onIssueCertificateForStudent && st.records.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const academic = buildCourseResultsFromProgress(st.records, notesById);
                              onIssueCertificateForStudent({
                                certificateFormat: 'academic_transcript',
                                recipientUid: st.userId,
                                recipientName: st.userName.toUpperCase(),
                                indexNumber: `MLF-${new Date().getFullYear()}-${shortUidCode}`,
                                courseTitle:
                                  stGrouped.courseGroups.length === 1
                                    ? stGrouped.courseGroups[0].courseTitle
                                    : passedTitles.length > 0
                                      ? passedTitles.join(' · ')
                                      : tr('Mafunzo ya Mifumo · Malosha', 'Malosha Academic Program'),
                                gpaText: academic.gpaText,
                                gradeText: academic.gradeText,
                                courseResults: academic.courseResults,
                                hasCarryOverResit: academic.hasCarryOverResit,
                                courseDetails: tr(
                                  `CA: ${academic.summary.caOutOf40}/40 · Mtihani wa Mwisho: ${academic.summary.finalOutOf60}/60 · Jumla: ${academic.summary.totalOutOf100}/100 · GPA ${academic.gpaText}${academic.hasCarryOverResit ? ' · Alirudia Mtihani (Carry-Over / Supplementary).' : '.'}`,
                                  `CA: ${academic.summary.caOutOf40}/40 · Final Exam: ${academic.summary.finalOutOf60}/60 · Total: ${academic.summary.totalOutOf100}/100 · GPA ${academic.gpaText}${academic.hasCarryOverResit ? ' · Carry-Over / Supplementary Resit Recorded.' : '.'}`
                                ),
                              });
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#075E54] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#064c44]"
                          >
                            <Award className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{tr('Toa Cheti (A4)', 'Issue A4')}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedStudentUid((prev) => (prev === st.userId ? null : st.userId))
                          }
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0E2640] hover:bg-slate-100"
                        >
                          <span>{isExpanded ? tr('Ficha Maelezo', 'Hide Details') : tr('Maelezo Yote', 'Full Details')}</span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>

                    {/* Reading Progress & Academic Summary Metrics Row */}
                    <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-xs sm:grid-cols-5">
                      <div className="col-span-2 sm:col-span-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 tabular-nums">
                          <span>{tr('Notes Alizosoma', 'Notes Read')}</span>
                          <span className="text-[#075E54]">
                            {st.readNotesCount}/{st.totalScopeNotes} ({st.readPct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-[#075E54] transition-all duration-300"
                            style={{ width: `${st.readPct}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">CA (/40)</div>
                        <div className="font-mono text-sm font-black text-[#0E2640] tabular-nums">
                          {stSummary.caOutOf40}/40
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">Final (/60)</div>
                        <div className="font-mono text-sm font-black text-rose-700 tabular-nums">
                          {stSummary.hasFinal ? `${stSummary.finalOutOf60}/60` : '—/60'}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">
                          {tr('Jumla (/100)', 'Total (/100)')}
                        </div>
                        <div className="font-mono text-sm font-black text-[#075E54] tabular-nums">
                          {stSummary.totalOutOf100}/100 ({stSummary.combinedGrade.grade})
                        </div>
                      </div>
                    </div>

                    {/* Expandable Full Details: Course Summaries, Read Slides & Individual Quiz Scores */}
                    {isExpanded && (
                      <div className="space-y-3 border-t border-slate-200 pt-3">
                        {stGrouped.courseGroups.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-extrabold tracking-wide text-[#0E2640] uppercase">
                              {tr('Mwenendo wa Courses:', 'Course Progress:')}
                            </p>
                            {stGrouped.courseGroups.map((cg) => (
                              <div
                                key={cg.courseId}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/40 px-3.5 py-2.5"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {cg.courseCode && (
                                      <span className="font-mono text-[10px] font-bold uppercase text-emerald-800">
                                        {cg.courseCode}
                                      </span>
                                    )}
                                    <span className="truncate font-display text-xs font-bold text-[#0E2640]">
                                      {cg.courseTitle}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600 tabular-nums">
                                    <span>
                                      {tr('Levels:', 'Levels:')} {cg.levels.length}/{cg.totalLevels}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-bold text-[#0E2640]">CA {cg.summary.caOutOf40}/40</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-bold text-rose-700">
                                      Final {cg.summary.hasFinal ? `${cg.summary.finalOutOf60}/60` : '—/60'}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-bold text-[#075E54]">
                                      {cg.summary.totalOutOf100}/100 ({cg.gpaText})
                                    </span>
                                  </div>
                                </div>
                                {onIssueCertificateForStudent && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const academic = buildCourseResultsFromProgress(
                                        st.records,
                                        notesById,
                                        cg.courseId
                                      );
                                      onIssueCertificateForStudent({
                                        certificateFormat: 'academic_transcript',
                                        recipientUid: st.userId,
                                        recipientName: st.userName.toUpperCase(),
                                        indexNumber: `MLF-${new Date().getFullYear()}-${shortUidCode}`,
                                        courseTitle: cg.courseTitle,
                                        gpaText: academic.gpaText,
                                        gradeText: academic.gradeText,
                                        courseResults: academic.courseResults,
                                        hasCarryOverResit: academic.hasCarryOverResit,
                                        courseDetails: tr(
                                          `${cg.courseTitle}: CA ${academic.summary.caOutOf40}/40 · Mtihani wa Mwisho ${academic.summary.finalOutOf60}/60 · Jumla ${academic.summary.totalOutOf100}/100 · GPA ${academic.gpaText}${academic.hasCarryOverResit ? ' · Alirudia Mtihani (Carry-Over / Supplementary).' : '.'}`,
                                          `${cg.courseTitle}: CA ${academic.summary.caOutOf40}/40 · Final Exam ${academic.summary.finalOutOf60}/60 · Total ${academic.summary.totalOutOf100}/100 · GPA ${academic.gpaText}${academic.hasCarryOverResit ? ' · Carry-Over / Supplementary Resit Recorded.' : '.'}`
                                        ),
                                      });
                                    }}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-600 bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#075E54] hover:bg-emerald-100"
                                  >
                                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{tr('Toa Cheti (Course)', 'Issue Course A4')}</span>
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {st.readNoteIds.length > 0 && (
                          <div>
                            <p className="mb-1.5 text-[11px] font-extrabold tracking-wide text-[#0E2640] uppercase">
                              {tr(`Slides Alizofungua (${st.readNoteIds.length}):`, `Opened Notes (${st.readNoteIds.length}):`)}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {st.readNoteIds.map((nid) => {
                                const nObj = notesById.get(nid);
                                return (
                                  <span
                                    key={nid}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                                  >
                                    <CheckCircle2 className="h-3 w-3 text-[#075E54]" aria-hidden="true" />
                                    <span className="max-w-[200px] truncate">
                                      {nObj?.title || nid}
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {st.records.length > 0 && (
                          <div>
                            <p className="mb-1.5 text-[11px] font-extrabold tracking-wide text-[#0E2640] uppercase">
                              {tr('Matokeo ya Mitihani & Mazoezi:', 'Quiz & Exam Scores:')}
                            </p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {st.records.map((rec) => {
                                const role = resolveRecordAssessmentRole(rec, notesById);
                                const linked = notesById.get(rec.noteId);
                                const slotLabel = linked ? getNoteCurriculumSlotLabel(linked, isSw) : '';
                                return (
                                  <div
                                    key={rec.progressId}
                                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate font-bold text-slate-800">{rec.noteTitle}</div>
                                      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                        {slotLabel ? `${slotLabel} · ` : ''}
                                        {role === 'final_exam'
                                          ? tr('Mtihani (60)', 'Final Exam (60)')
                                          : role === 'ca_exercise'
                                            ? tr('Zoezi (CA 40)', 'CA Exercise (40)')
                                            : tr('Mazoezi', 'Practice')}
                                      </div>
                                    </div>
                                    <span
                                      className={`shrink-0 font-mono font-bold tabular-nums ${
                                        rec.status === 'passed' ? 'text-emerald-700' : 'text-amber-700'
                                      }`}
                                    >
                                      {rec.certifiedMarks}/{rec.totalPossibleMarks}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Institutional Scholarly Transcript Card */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#FCFBF7]">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0E2640] px-5 py-4 text-white">
              <div>
                <p className="font-mono text-[10px] font-bold tracking-widest text-[#25D366] uppercase">
                  MALOSHA FORUMS · OFFICIAL ACADEMIC RECORD
                </p>
                <h3 className="mt-0.5 font-display text-base font-bold text-white sm:text-lg">
                  {tr('Transcript Rasmi ya Matokeo ya Kitaaluma', 'Official Academic Progress Transcript')}
                </h3>
                <p className="mt-0.5 text-xs text-slate-300">
                  {currentDisplayName} · {tr('Hali:', 'Standing:')}{' '}
                  <strong className="text-white">{myStats.standing}</strong>
                </p>
              </div>

              <button
                type="button"
                disabled={downloadingTranscript}
                onClick={handleDownloadTranscriptPdf}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2 text-xs font-extrabold text-[#0E2640] shadow-xs transition-colors hover:bg-[#1fc05b] disabled:opacity-60"
              >
                {downloadingTranscript ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <FileText className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{tr('Pakua Transcript (PDF)', 'Download Transcript (PDF)')}</span>
              </button>
            </div>

            {/* Summary KPI Strip — Continuous Assessment (40) + Final Exam (60) = Total (100) */}
            <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-white p-4 sm:grid-cols-5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <div className="text-[10px] font-bold tracking-wide text-emerald-800 uppercase">
                  {tr('GPA & Daraja', 'GPA & Grade')}
                </div>
                <div className="mt-1 font-mono text-lg font-black text-emerald-950 tabular-nums">
                  {myStats.gpaText}
                </div>
                <div className="text-[11px] font-bold text-emerald-700">{myStats.gradeText}</div>
              </div>

              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
                <div className="text-[10px] font-bold tracking-wide text-sky-900 uppercase">
                  {tr('Mazoezi (CA / 40)', 'CA Exercises (/40)')}
                </div>
                <div className="mt-1 font-mono text-lg font-black text-[#0E2640] tabular-nums">
                  {myStats.caSummary.caOutOf40}
                  <span className="text-xs font-bold text-slate-500">/40</span>
                </div>
                <div className="text-[11px] font-bold text-sky-800">
                  {tr(`Mazoezi ${myStats.caSummary.caCount}`, `${myStats.caSummary.caCount} Exercises`)}
                </div>
              </div>

              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                <div className="text-[10px] font-bold tracking-wide text-rose-900 uppercase">
                  {tr('Mtihani wa Mwisho (/60)', 'Final Exam (/60)')}
                </div>
                <div className="mt-1 font-mono text-lg font-black text-[#0E2640] tabular-nums">
                  {myStats.caSummary.hasFinal ? myStats.caSummary.finalOutOf60 : '—'}
                  <span className="text-xs font-bold text-slate-500">/60</span>
                </div>
                <div className="text-[11px] font-bold text-rose-800">
                  {myStats.caSummary.hasFinal
                    ? tr('Mtihani wa Course', 'Final Exam')
                    : tr('Bado Hujafanya', 'Not Taken Yet')}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                  {tr('Jumla (/100)', 'Total (/100)')}
                </div>
                <div className="mt-1 font-mono text-lg font-black text-[#0E2640] tabular-nums">
                  {myStats.caSummary.totalOutOf100}
                  <span className="text-xs font-bold text-slate-500">/100</span>
                  <span className="ml-1.5 text-xs font-bold text-[#075E54]">
                    ({myStats.caSummary.effectivePercent}%)
                  </span>
                </div>
              </div>

              <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-1">
                <div className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                  {tr('Carry Zinazosubiri', 'Active Carries')}
                </div>
                <div className="mt-1 font-mono text-lg font-black text-red-700 tabular-nums">
                  {myStats.carries}
                </div>
              </div>
            </div>

            {/* Structured Transcript Breakdown (Grouped by Course -> Level -> Vipindi/Level Exam -> Final Exam) */}
            <div className="space-y-5 p-4">
              <h4 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#0E2640] uppercase">
                <FileCheck2 className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                <span>{tr('Matokeo Kwa Kila Course, Level na Kipindi', 'Results by Course, Level & Session')}</span>
              </h4>

              {myProgress.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white py-8 text-center text-xs text-slate-500">
                  {tr('Bado hujajibu maswali yoyote ya Slide.', 'You have not attempted any Slide quiz yet.')}
                </div>
              ) : (
                <div className="space-y-5">
                  {groupedMine.courseGroups.map((cg) => (
                    <div
                      key={cg.courseId}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                        <div>
                          {cg.courseCode && (
                            <span className="mr-2 font-mono text-[10px] font-extrabold uppercase text-[#075E54]">
                              {cg.courseCode}
                            </span>
                          )}
                          <span className="font-display text-sm font-bold text-[#0E2640]">
                            {cg.courseTitle}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tabular-nums">
                          <span className="text-[#0E2640]">CA {cg.summary.caOutOf40}/40</span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-rose-700">
                            Final {cg.summary.hasFinal ? `${cg.summary.finalOutOf60}/60` : '—/60'}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-[#075E54]">
                            {cg.summary.totalOutOf100}/100 ({cg.gpaText})
                          </span>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-200">
                        {cg.levels.map((lvl) => (
                          <div key={lvl.levelNumber}>
                            <div className="bg-slate-50/70 px-4 py-1.5 text-[11px] font-extrabold tracking-wide text-slate-700 uppercase">
                              Level {lvl.levelNumber}
                            </div>
                            <div className="overflow-x-auto">
                              <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                                <thead className="bg-white text-[10px] font-extrabold tracking-wide text-slate-400 uppercase">
                                  <tr>
                                    <th scope="col" className="px-3.5 py-2">{tr('Kipindi / Mtihani', 'Session / Exam')}</th>
                                    <th scope="col" className="px-3.5 py-2 text-right tabular-nums">{tr('Alama za Cheti', 'Certified')}</th>
                                    <th scope="col" className="px-3.5 py-2 text-right tabular-nums">{tr('Mazoezi', 'Practice')}</th>
                                    <th scope="col" className="px-3.5 py-2 text-right tabular-nums">%</th>
                                    <th scope="col" className="px-3.5 py-2">{tr('Hali', 'Status')}</th>
                                    {onOpenNoteById && (
                                      <th scope="col" className="px-3.5 py-2 text-right">{tr('Hatua', 'Action')}</th>
                                    )}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {renderTranscriptTableRows([
                                    ...lvl.items.map((it) => it.rec),
                                    ...(lvl.levelExam ? [lvl.levelExam.rec] : []),
                                  ])}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        ))}

                        {cg.finalExams.length > 0 && (
                          <div>
                            <div className="bg-rose-50/60 px-4 py-1.5 text-[11px] font-extrabold tracking-wide text-rose-900 uppercase">
                              {tr('Mtihani wa Mwisho wa Course (60 Marks)', 'Final Course Examination (60 Marks)')}
                            </div>
                            <div className="overflow-x-auto">
                              <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                                <tbody className="divide-y divide-slate-100">
                                  {renderTranscriptTableRows(cg.finalExams.map((f) => f.rec))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {groupedMine.standaloneRecords.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                      {groupedMine.courseGroups.length > 0 && (
                        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                          {tr('Mafaili Mengine (Nje ya Course)', 'Standalone Slides')}
                        </div>
                      )}
                      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                        <thead className="bg-slate-50 text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                          <tr>
                            <th scope="col" className="px-3.5 py-2.5">{tr('Slide / Somo', 'Slide / Module')}</th>
                            <th scope="col" className="px-3.5 py-2.5 text-right tabular-nums">{tr('Alama za Cheti', 'Certified')}</th>
                            <th scope="col" className="px-3.5 py-2.5 text-right tabular-nums">{tr('Mazoezi', 'Practice')}</th>
                            <th scope="col" className="px-3.5 py-2.5 text-right tabular-nums">%</th>
                            <th scope="col" className="px-3.5 py-2.5">{tr('Hali', 'Status')}</th>
                            {onOpenNoteById && (
                              <th scope="col" className="px-3.5 py-2.5 text-right">{tr('Hatua', 'Action')}</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {renderTranscriptTableRows(groupedMine.standaloneRecords)}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Official Certificates Section (Strictly Gated Behind Owner Release) */}
          <div className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#0E2640] uppercase">
              <Award className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>{tr('Vyeti Rasmi Vilivyoruhusiwa na Mmiliki', 'Official Owner-Released Certificates')}</span>
            </h3>
            {myCerts.length === 0 ? (
              <div className="flex items-start gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/75 px-4 py-4 text-xs text-slate-600">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <div className="leading-relaxed">
                  <strong className="text-[#0E2640]">
                    {tr('Cheti Rasmi kutoka kwa Mmiliki:', 'Official Certificate Pending Release:')}
                  </strong>{' '}
                  {tr(
                    'Cheti chako cha A4 kitaonekana hapa tayari kupakua punde tu mmiliki atakapokagua transcript yako na kuruhusu cheti kitolewe. Kwa sasa tumia na pakua Transcript yako rasmi hapo juu.',
                    'Your A4 certificate will appear here ready for download once the platform owner reviews your transcript and releases it. Meanwhile, download your official academic transcript above.'
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {myCerts.map((c) => (
                  <div
                    key={c.certId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/60 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-display text-sm font-bold text-[#0E2640]">
                        {c.courseTitle}
                      </div>
                      <div className="mt-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                        {c.gradeText} · <span className="font-mono">#{c.serialNumber}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] font-bold text-[#075E54]">
                        {tr('Kimeruhusiwa na Mmiliki · Tayari Kupakua', 'Released by Owner · Ready to Download')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingCertId === c.certId}
                      onClick={() => void handleDownloadCert(c)}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#0E2640] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#163A5F] disabled:opacity-60"
                    >
                      {downloadingCertId === c.certId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                      )}
                      <span>{tr('Pakua Cheti (A4)', 'Download A4')}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
