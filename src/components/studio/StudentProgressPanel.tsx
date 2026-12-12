import React, { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  FileText,
  GraduationCap,
  Loader2,
  Lock,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  listAllSlideProgressForOwner,
  listMyIssuedCertificates,
  listTrainingCertificates,
  listUserSlideProgress,
  setCertificateReleaseStatus,
} from '../../services/forumService';
import { SlideProgressSummary, TrainingCertificateData } from '../../types';
import {
  buildCourseResultsFromProgress,
  formatRemainingCooldown,
  percentageToGradeAndPoints,
} from '../../utils/noteQuizEngine';
import {
  CertificatePrefillDraft,
  exportTrainingCertificatePdf,
} from '../TrainingCertificateStudio';

interface StudentProgressPanelProps {
  currentUserId: string;
  currentDisplayName: string;
  isAdmin: boolean;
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
    ])
      .then(([mine, certs, all, adminCerts]) => {
        if (cancelled) return;
        setMyProgress(mine);
        setMyCerts(certs);
        setAllProgress(all);
        setAllCerts(adminCerts);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUserId, isAdmin]);

  const myStats = useMemo(() => {
    const totalCertified = myProgress.reduce((s, r) => s + r.certifiedMarks, 0);
    const totalRaw = myProgress.reduce((s, r) => s + r.rawAttemptMarks, 0);
    const totalPossible = myProgress.reduce((s, r) => s + r.totalPossibleMarks, 0);
    const passed = myProgress.filter((r) => r.status === 'passed').length;
    const carries = myProgress.filter((r) => r.carryUntilMs > nowMs).length;
    const pct = totalPossible > 0 ? Math.round((totalCertified / totalPossible) * 100) : 0;
    const academic = buildCourseResultsFromProgress(myProgress);
    const standing =
      carries > 0
        ? tr('Inasubiri Carry', 'Active Carry')
        : pct >= 80 && passed > 0
          ? tr('Bora Zaidi (Distinction)', 'Distinction')
          : passed > 0 && pct >= 50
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
    };
  }, [myProgress, nowMs, tr]);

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
      pdf.setFillColor(37, 211, 102);
      pdf.rect(0, 34, W, 1.5, 'F');

      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(15);
      pdf.text('MALOSHA FORUMS · ACADEMIC TRANSCRIPT', margin, 15);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(215, 226, 238);
      pdf.text('TRANSCRIPT RASMI YA MATOKEO YA KITAALUMA (SLIDE ASSESSMENTS)', margin, 23);

      // Student Details Box
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(203, 213, 225);
      pdf.roundedRect(margin, 42, W - margin * 2, 26, 2, 2, 'FD');

      pdf.setTextColor(14, 38, 64);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10.5);
      pdf.text(`Mwanafunzi / Student: ${currentDisplayName || 'Mwanafunzi'}`, margin + 4, 50);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(51, 65, 85);
      const todayStr = new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      pdf.text(`Tarehe / Date: ${todayStr}`, margin + 4, 57);
      pdf.text(`Hali ya Taaluma / Standing: ${myStats.standing}`, margin + 4, 63);

      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(7, 94, 84);
      pdf.text(
        `GPA: ${myStats.gpaText} · Grade: ${myStats.gradeText}`,
        W - margin - 4,
        50,
        { align: 'right' }
      );
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(51, 65, 85);
      pdf.text(
        `Alama: ${myStats.totalCertified}/${myStats.totalPossible} (${myStats.pct}%) · Zilizofaulu: ${myStats.passed}`,
        W - margin - 4,
        57,
        { align: 'right' }
      );

      // Table Header
      let y = 78;
      pdf.setFillColor(14, 38, 64);
      pdf.rect(margin, y, W - margin * 2, 8.5, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8.5);
      pdf.text('#', margin + 3, y + 5.7);
      pdf.text('SLIDE / SOMO', margin + 11, y + 5.7);
      pdf.text('CHETI', margin + 104, y + 5.7);
      pdf.text('GRADE', margin + 126, y + 5.7);
      pdf.text('%', margin + 148, y + 5.7);
      pdf.text('HALI', margin + 163, y + 5.7);
      y += 8.5;

      pdf.setFont('helvetica', 'normal');
      myProgress.forEach((rec, index) => {
        if (y > 268) {
          pdf.addPage();
          y = 20;
        }
        if (index % 2 === 1) {
          pdf.setFillColor(248, 250, 252);
          pdf.rect(margin, y, W - margin * 2, 8, 'F');
        }
        pdf.setDrawColor(226, 232, 240);
        pdf.line(margin, y + 8, W - margin, y + 8);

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
        pdf.setFontSize(8.5);
        pdf.text(String(index + 1), margin + 3, y + 5.4);
        const titleTrim =
          rec.noteTitle.length > 46 ? `${rec.noteTitle.slice(0, 44)}...` : rec.noteTitle;
        pdf.text(titleTrim, margin + 11, y + 5.4);
        pdf.text(`${rec.certifiedMarks}/${rec.totalPossibleMarks}`, margin + 104, y + 5.4);
        pdf.text(rowGrade, margin + 126, y + 5.4);
        pdf.text(`${rowPct}%`, margin + 148, y + 5.4);
        pdf.setTextColor(
          rec.status === 'passed' ? 7 : 180,
          rec.status === 'passed' ? 94 : 83,
          rec.status === 'passed' ? 84 : 9
        );
        pdf.text(statusStr, margin + 163, y + 5.4);
        y += 8;
      });

      if (myProgress.length === 0) {
        pdf.setTextColor(100, 116, 139);
        pdf.setFontSize(9.5);
        pdf.text('Hakuna matokeo ya mitihani yaliyorekodiwa bado.', margin + 4, y + 10);
      }

      // Footer Note
      pdf.setTextColor(100, 116, 139);
      pdf.setFontSize(8);
      pdf.text(
        'Hati hii ni Transcript rasmi ya maendeleo; cheti kamili cha A4 hutolewa baada ya uhakiki na ruhusa ya mmiliki.',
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
                'Matokeo rasmi ya kitaaluma, Carry, na vyeti vilivyoruhusiwa na mmiliki',
                'Official scholarly transcript, Carry status & owner-released A4 certificates'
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
        <div className="space-y-3.5">
          {studentTranscripts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-xs text-slate-500">
              {tr('Hakuna mwanafunzi aliyefanya mitihani ya Slide bado.', 'No student Slide quiz attempts recorded yet.')}
            </div>
          ) : (
            studentTranscripts.map((st) => {
              const pct =
                st.totalPossibleMarks > 0
                  ? Math.round((st.totalCertifiedMarks / st.totalPossibleMarks) * 100)
                  : 0;
              const passedTitles = st.records
                .filter((r) => r.status === 'passed')
                .map((r) => r.noteTitle)
                .slice(0, 3);
              const studentCerts = certsByRecipientUid.get(st.userId) || [];

              return (
                <div
                  key={st.userId}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#0E2640]">{st.userName}</h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600 tabular-nums">
                        <span className="font-bold text-[#075E54]">
                          {tr('Cheti:', 'Certified:')} {st.totalCertifiedMarks}/{st.totalPossibleMarks} ({pct}%)
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {tr('Mazoezi:', 'Practice:')} {st.totalRawMarks}/{st.totalPossibleMarks}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {tr(`Amefaulu ${st.passedCount}`, `Passed ${st.passedCount}`)}
                        </span>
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

                      {onIssueCertificateForStudent && (
                        <button
                          type="button"
                          onClick={() => {
                            const academic = buildCourseResultsFromProgress(st.records);
                            const shortUidCode = st.userId
                              .replace(/[^a-zA-Z0-9]/g, '')
                              .toUpperCase()
                              .slice(-6)
                              .padStart(4, '0');
                            onIssueCertificateForStudent({
                              certificateFormat: 'academic_transcript',
                              recipientUid: st.userId,
                              recipientName: st.userName.toUpperCase(),
                              indexNumber: `MLF-${new Date().getFullYear()}-${shortUidCode}`,
                              courseTitle:
                                passedTitles.length > 0
                                  ? passedTitles.join(' · ')
                                  : tr('Mafunzo ya Mifumo · Malosha', 'Malosha Academic Program'),
                              gpaText: academic.gpaText,
                              gradeText: academic.gradeText,
                              courseResults: academic.courseResults,
                              courseDetails: tr(
                                `Amekamilisha kozi ${st.records.length} katika jukwaa la Malosha Forums kwa GPA ya ${academic.gpaText} (${academic.gradeText}).`,
                                `Completed ${st.records.length} courses on Malosha Forums with GPA ${academic.gpaText} (${academic.gradeText}).`
                              ),
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#075E54] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#064c44]"
                        >
                          <Award className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tr('Toa Cheti (A4)', 'Issue A4 Certificate')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {st.records.map((rec) => (
                      <div
                        key={rec.progressId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <span className="truncate font-bold text-slate-800">{rec.noteTitle}</span>
                        <span
                          className={`shrink-0 font-mono font-bold tabular-nums ${
                            rec.status === 'passed' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {rec.certifiedMarks}/{rec.totalPossibleMarks}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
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

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-white p-4 sm:grid-cols-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <div className="text-[10px] font-bold tracking-wide text-emerald-800 uppercase">
                  {tr('GPA & Daraja (Grade)', 'GPA & Grade')}
                </div>
                <div className="mt-1 font-mono text-lg font-black text-emerald-950 tabular-nums">
                  {myStats.gpaText}
                </div>
                <div className="text-[11px] font-bold text-emerald-700">{myStats.gradeText}</div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                  {tr('Alama za Cheti', 'Certified Marks')}
                </div>
                <div className="mt-1 font-mono text-lg font-black text-[#0E2640] tabular-nums">
                  {myStats.totalCertified}
                  <span className="text-xs font-bold text-slate-500">/{myStats.totalPossible}</span>
                  <span className="ml-1.5 text-xs font-bold text-[#075E54]">({myStats.pct}%)</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                  {tr('Kozi Zilizofaulu', 'Passed Courses')}
                </div>
                <div className="mt-1 font-mono text-lg font-black text-[#0E2640] tabular-nums">
                  {myStats.passed}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                  {tr('Carry Zinazosubiri', 'Active Carries')}
                </div>
                <div className="mt-1 font-mono text-lg font-black text-red-700 tabular-nums">
                  {myStats.carries}
                </div>
              </div>
            </div>

            {/* Structured Transcript Table */}
            <div className="p-4">
              <h4 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#0E2640] uppercase">
                <FileCheck2 className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                <span>{tr('Jedwali la Matokeo kwa Kila Somo / Slide', 'Coursework & Assessment Breakdown')}</span>
              </h4>

              {myProgress.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white py-8 text-center text-xs text-slate-500">
                  {tr('Bado hujajibu maswali yoyote ya Slide.', 'You have not attempted any Slide quiz yet.')}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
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
                      {myProgress.map((rec) => {
                        const isCarried = rec.carryUntilMs > nowMs;
                        const isPendingTeacher = Boolean(
                          rec.awaitingTeacherKey || (rec.pendingQuestionCount || 0) > 0
                        );
                        const rowPct =
                          rec.totalPossibleMarks > 0
                            ? Math.round((rec.certifiedMarks / rec.totalPossibleMarks) * 100)
                            : 0;
                        return (
                          <tr key={rec.progressId} className="hover:bg-slate-50/70">
                            <td className="max-w-[260px] px-3.5 py-2.5 font-bold text-[#0E2640]">
                              <div className="truncate">{rec.noteTitle}</div>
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
                      })}
                    </tbody>
                  </table>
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
