import React from 'react';
import {
  AlertTriangle,
  Award,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react';

export function getInstituteAcronym(name: string): string {
  const parenMatch = name.match(/\(([A-Za-z0-9]{2,6})\)/);
  if (parenMatch) return parenMatch[1].toUpperCase();
  const words = name
    .replace(/[^A-Za-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['of', 'and', 'the', 'ya', 'na', 'la', 'wa'].includes(w.toLowerCase()));
  if (words.length === 0) return 'MDAI';
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words
    .map((w) => w[0])
    .join('')
    .slice(0, 4)
    .toUpperCase();
}

export function parseCourseDateMs(value: string | undefined, endOfDay = false): number | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const dt = new Date(`${trimmed}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }
  const dt = new Date(trimmed);
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

export function isCourseExpiredByDate(endDate: string | undefined, nowMs: number = Date.now()): boolean {
  const endMs = parseCourseDateMs(endDate, true);
  if (endMs === null) return false;
  return nowMs > endMs;
}

const SW_MONTHS_SHORT = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'];
const EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatAcademicDateLabel(value: string | undefined, isSw = true): string {
  const ms = parseCourseDateMs(value, false);
  if (ms === null) return '—';
  const d = new Date(ms);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = (isSw ? SW_MONTHS_SHORT : EN_MONTHS_SHORT)[d.getMonth()] || '';
  const year = d.getFullYear();
  return `${day} ${mon} ${year}`;
}

export interface CourseScheduleStatus {
  hasStartDate: boolean;
  hasEndDate: boolean;
  isNotStarted: boolean;
  isExpired: boolean;
  startLabel: string;
  endLabel: string;
  remainingLabel: string;
  tone: 'active' | 'urgent' | 'expired' | 'open';
}

export function computeCourseScheduleStatus(
  startDate: string | undefined,
  endDate: string | undefined,
  nowMs: number = Date.now(),
  isSw = true
): CourseScheduleStatus {
  const startMs = parseCourseDateMs(startDate, false);
  const endMs = parseCourseDateMs(endDate, true);
  const hasStartDate = startMs !== null;
  const hasEndDate = endMs !== null;
  const startLabel = hasStartDate ? formatAcademicDateLabel(startDate, isSw) : isSw ? 'Haijapangwa' : 'Not set';
  const endLabel = hasEndDate ? formatAcademicDateLabel(endDate, isSw) : isSw ? 'Haina kikomo' : 'No limit';

  if (!hasEndDate) {
    return {
      hasStartDate,
      hasEndDate: false,
      isNotStarted: hasStartDate && nowMs < startMs,
      isExpired: false,
      startLabel,
      endLabel,
      remainingLabel: isSw ? 'Haina kikomo' : 'Open-ended',
      tone: 'open',
    };
  }

  const diffMs = endMs - nowMs;
  if (diffMs <= 0) {
    return {
      hasStartDate,
      hasEndDate: true,
      isNotStarted: false,
      isExpired: true,
      startLabel,
      endLabel,
      remainingLabel: isSw ? 'Muda umeisha' : 'Expired',
      tone: 'expired',
    };
  }

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let remainingLabel: string;
  if (days > 0) {
    remainingLabel = isSw
      ? `Siku ${days}, Saa ${hours}`
      : `${days}d ${hours}h left`;
  } else if (hours > 0) {
    remainingLabel = isSw
      ? `Saa ${hours}, Dak ${minutes}`
      : `${hours}h ${minutes}m left`;
  } else {
    remainingLabel = isSw
      ? `Dakika ${Math.max(1, minutes)}`
      : `${Math.max(1, minutes)}m left`;
  }

  const isNotStarted = hasStartDate && nowMs < startMs;
  if (isNotStarted) {
    const startDiffDays = Math.ceil((startMs - nowMs) / (1000 * 60 * 60 * 24));
    remainingLabel = isSw
      ? `Inaanza baada ya siku ${startDiffDays}`
      : `Starts in ${startDiffDays}d`;
  }

  return {
    hasStartDate,
    hasEndDate: true,
    isNotStarted,
    isExpired: false,
    startLabel,
    endLabel,
    remainingLabel,
    tone: days <= 3 ? 'urgent' : 'active',
  };
}

export const InstituteCrestLogo: React.FC<{
  name?: string;
  size?: number;
  className?: string;
}> = ({ name = 'Malosha Development Academy Institute (MDAI)', size = 44, className = '' }) => {
  const acronym = getInstituteAcronym(name);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label={`${acronym} Crest`}
    >
      {/* Outer academic shield */}
      <path
        d="M32 4L54 11.5V30.5C54 44.5 44.5 54.5 32 60C19.5 54.5 10 44.5 10 30.5V11.5L32 4Z"
        fill="#FFFFFF"
        stroke="#0E2640"
        strokeWidth="2.5"
      />
      {/* Gold inner border */}
      <path
        d="M32 8L50 14.2V30.3C50 42.1 42 50.8 32 55.6C22 50.8 14 42.1 14 30.3V14.2L32 8Z"
        fill="#F8FAF9"
        stroke="#B8862D"
        strokeWidth="1.5"
      />
      {/* Top green academic header band */}
      <path
        d="M15 15.2L32 9.4L49 15.2V23H15V15.2Z"
        fill="#075E54"
      />
      {/* Graduation cap emblem on header */}
      <path d="M32 12.2L40 15.3L32 18.4L24 15.3L32 12.2Z" fill="#FDE68A" />
      <path d="M27.2 16.9V19.6C27.2 19.6 29.2 21.1 32 21.1C34.8 21.1 36.8 19.6 36.8 19.6V16.9" stroke="#FDE68A" strokeWidth="1.3" strokeLinecap="round" />
      <line x1="40" y1="15.3" x2="40" y2="19.5" stroke="#FDE68A" strokeWidth="1.2" strokeLinecap="round" />
      {/* Open book center */}
      <path
        d="M32 30.5C29.4 28.8 25.5 28.2 22 28.7V39.5C25.5 39 29.4 39.6 32 41.3C34.6 39.6 38.5 39 42 39.5V28.7C38.5 28.2 34.6 28.8 32 30.5Z"
        fill="#FFFFFF"
        stroke="#0E2640"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <line x1="32" y1="30.5" x2="32" y2="41.3" stroke="#B8862D" strokeWidth="1.4" />
      <line x1="24.8" y1="32.3" x2="29.6" y2="32.8" stroke="#075E54" strokeWidth="1.1" strokeLinecap="round" />
      <line x1="24.8" y1="35.1" x2="29.6" y2="35.6" stroke="#075E54" strokeWidth="1.1" strokeLinecap="round" />
      <line x1="34.4" y1="32.8" x2="39.2" y2="32.3" stroke="#075E54" strokeWidth="1.1" strokeLinecap="round" />
      <line x1="34.4" y1="35.6" x2="39.2" y2="35.1" stroke="#075E54" strokeWidth="1.1" strokeLinecap="round" />
      {/* Laurel sprigs left & right */}
      <path d="M18.5 30C17.2 34.5 18.8 40.5 23 44.5" stroke="#B8862D" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M45.5 30C46.8 34.5 45.2 40.5 41 44.5" stroke="#B8862D" strokeWidth="1.4" strokeLinecap="round" />
      {/* Acronym ribbon at bottom */}
      <rect x="20.5" y="44.2" width="23" height="7" rx="2" fill="#0E2640" />
      <text
        x="32"
        y="49.3"
        textAnchor="middle"
        fill="#FDE68A"
        fontSize="5.6"
        fontWeight="800"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        letterSpacing="0.5"
      >
        {acronym}
      </text>
    </svg>
  );
};

interface CourseGuideBookPanelProps {
  instituteName: string;
  courseTitle: string;
  courseCode?: string;
  totalLevels: number;
  sessionsPerLevel?: number;
  caOutOf40: number;
  finalOutOf60: number;
  hasFinal: boolean;
  isInCaCarryOver: boolean;
  isSw: boolean;
  onClose: () => void;
}

const GRADING_SCALE = [
  {
    grade: 'A',
    range: '80 – 100',
    swLabel: 'Ufaulu Bora Sana (First Class)',
    enLabel: 'First Class / Distinction',
    swNote: 'Uelewa wa hali ya juu sana na ustadi kamili.',
    enNote: 'Outstanding mastery and excellence.',
    tone: 'text-emerald-800',
  },
  {
    grade: 'B+',
    range: '70 – 79',
    swLabel: 'Ufaulu Mzuri Sana (Upper Second)',
    enLabel: 'Upper Second / Merit',
    swNote: 'Ufaulu thabiti juu ya kiwango cha kawaida.',
    enNote: 'Very strong performance above average.',
    tone: 'text-[#075E54]',
  },
  {
    grade: 'B',
    range: '60 – 69',
    swLabel: 'Ufaulu Mzuri (Lower Second)',
    enLabel: 'Lower Second / Credit',
    swNote: 'Uelewa mzuri wa dhana zote za msingi.',
    enNote: 'Solid grasp of core concepts.',
    tone: 'text-[#0E2640]',
  },
  {
    grade: 'C',
    range: '50 – 59',
    swLabel: 'Ufaulu wa Kawaida (Pass)',
    enLabel: 'Satisfactory Pass',
    swNote: 'Umefaulu na unastahili Cheti cha Chuo.',
    enNote: 'Passed and eligible for certification.',
    tone: 'text-sky-800',
  },
  {
    grade: 'D',
    range: '40 – 49',
    swLabel: 'Ufaulu Hafifu (Marginal Fail)',
    enLabel: 'Marginal Fail / Supplementary',
    swNote: 'Inahitaji marudio au Mtihani wa Nyongeza.',
    enNote: 'Requires revision or supplementary sitting.',
    tone: 'text-amber-800',
  },
  {
    grade: 'F',
    range: '0 – 39',
    swLabel: 'Hajakidhi (Fail)',
    enLabel: 'Fail / Repeat',
    swNote: 'Lazima urudie mafunzo au mtihani husika.',
    enNote: 'Must retake the assessment or course level.',
    tone: 'text-rose-700',
  },
];

export const CourseGuideBookPanel: React.FC<CourseGuideBookPanelProps> = ({
  instituteName,
  courseTitle,
  courseCode,
  totalLevels,
  sessionsPerLevel = 5,
  caOutOf40,
  finalOutOf60,
  hasFinal,
  isInCaCarryOver,
  isSw,
  onClose,
}) => {
  const tr = (sw: string, en: string) => (isSw ? sw : en);

  return (
    <article
      aria-label={tr('Mwongozo na Kanuni za Chuo', 'Academic Guide Book & Regulations')}
      className="border-y border-slate-200 bg-white px-4 py-5 text-slate-800 shadow-xs sm:rounded-2xl sm:border sm:px-7 sm:py-6"
    >
      {/* Editorial Guide Book Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex items-start gap-3">
          <InstituteCrestLogo name={instituteName} size={46} />
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-bold tracking-widest text-[#075E54] uppercase">
              {tr('KITABU CHA MWONGOZO NA KANUNI', 'OFFICIAL ACADEMIC HANDBOOK')}
            </p>
            <h3 className="mt-0.5 font-display text-lg font-extrabold leading-snug text-[#0E2640] sm:text-xl">
              {instituteName}
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              {tr(
                `Mwongozo rasmi wa ${courseCode ? `${courseCode} · ` : ''}${courseTitle} (${totalLevels} Levels)`,
                `Official guide for ${courseCode ? `${courseCode} · ` : ''}${courseTitle} (${totalLevels} Levels)`
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tr('Ficha', 'Close')}</span>
        </button>
      </div>

      {/* Live Student Snapshot Bar (Unboxed editorial strip) */}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-100 pb-4 text-xs tabular-nums">
        <div>
          <span className="text-slate-500">{tr('CA Yako:', 'Your CA:')}{' '}</span>
          <strong className={isInCaCarryOver ? 'text-rose-700' : 'text-[#075E54]'}>
            {caOutOf40}/40
          </strong>
          <span className="ml-1 text-[11px] text-slate-500">
            ({tr('kiwango >= 20/40', 'min 20/40')})
          </span>
        </div>
        <div>
          <span className="text-slate-500">{tr('Mtihani wa Mwisho:', 'Final Exam:')}{' '}</span>
          <strong className="text-[#0E2640]">
            {hasFinal ? `${finalOutOf60}/60` : tr('Bado', 'Pending')}
          </strong>
          <span className="ml-1 text-[11px] text-slate-500">
            ({tr('kiwango >= 30/60', 'min 30/60')})
          </span>
        </div>
        <div>
          <span className="text-slate-500">{tr('Hali:', 'Status:')}{' '}</span>
          <strong
            className={
              isInCaCarryOver
                ? 'text-rose-700'
                : hasFinal && finalOutOf60 >= 30 && caOutOf40 >= 20
                  ? 'text-emerald-700'
                  : 'text-[#0E2640]'
            }
          >
            {isInCaCarryOver
              ? tr('Unahitaji Carry-Over (40)', 'Carry-Over Required')
              : hasFinal && finalOutOf60 >= 30 && caOutOf40 >= 20
                ? tr('Umefuzu Vigezo vya Cheti', 'Eligible for Certificate')
                : caOutOf40 >= 20
                  ? tr('CA Imevuka Nusu — Tayari kwa Final', 'CA Passed — Eligible for Final')
                  : tr('Endelea Kukusanya CA', 'In Progress')}
          </strong>
        </div>
      </div>

      {/* Guide Book Content Sections */}
      <div className="mt-5 space-y-6 text-[13px] leading-relaxed text-slate-700">
        {/* 1. Structure */}
        <section>
          <h4 className="flex items-center gap-2 font-display text-sm font-extrabold text-[#0E2640]">
            <BookOpen className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
            <span>{tr('1. Muundo wa Mafunzo ya Chuo', '1. Academic Program Structure')}</span>
          </h4>
          <p className="mt-1.5">
            {tr(
              `Course hii imepangwa kitaaluma katika ngazi (Levels) ${totalLevels}. Kila Level ina vipindi ${sessionsPerLevel} vya mafunzo pamoja na Mtihani wa Kuvuka Level. Mwanafunzi anatakiwa kusoma mada kwa mpangilio kuanzia Kipindi cha 1 hadi cha ${sessionsPerLevel}, kujibu maswali yote ya uelewa, na kufaulu Mtihani wa Level kabla ya kufunguliwa Level inayofuata.`,
              `This course is structured into ${totalLevels} academic levels. Each level contains ${sessionsPerLevel} core sessions plus a Level Gate Exam. Students must complete sessions sequentially from 1 to ${sessionsPerLevel}, attempt embedded questions, and pass the Level Exam before advancing.`
            )}
          </p>
        </section>

        {/* 2. How Marks Are Collected (100%) */}
        <section className="border-t border-slate-100 pt-5">
          <h4 className="flex items-center gap-2 font-display text-sm font-extrabold text-[#0E2640]">
            <ClipboardCheck className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
            <span>{tr('2. Namna Alama Zinavyokusanywa (Jumla 100%)', '2. How Marks Are Collected (Total 100%)')}</span>
          </h4>
          <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="font-mono text-[11px] font-extrabold text-[#075E54] uppercase">
                {tr('Sehemu A · Alama 40 (CA)', 'Part A · 40 Marks (CA)')}
              </p>
              <h5 className="mt-0.5 font-display text-sm font-bold text-[#0E2640]">
                {tr('Tathmini Endelevu (Continuous Assessment)', 'Continuous Assessment (CA)')}
              </h5>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                <li>
                  {tr(
                    'Hukusanywa moja kwa moja kutokana na majaribio/maswali ya ndani ya vipindi vyote na Mitihani ya kila Level.',
                    'Accumulated automatically from all session quizzes and Level Gate Exams.'
                  )}
                </li>
                <li>
                  {tr(
                    'Alama zote za CA hukokotolewa na kusawazishwa kuwa sehemu ya 40 (Marks /40).',
                    'Raw assessment points are weighted and normalized out of 40 marks.'
                  )}
                </li>
                <li>
                  <strong>{tr('Kiwango cha Kufaulu CA: angalau 20/40 (50%).', 'CA Pass Threshold: at least 20/40 (50%).')}</strong>
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="font-mono text-[11px] font-extrabold text-[#0E2640] uppercase">
                {tr('Sehemu B · Alama 60 (Final)', 'Part B · 60 Marks (Final)')}
              </p>
              <h5 className="mt-0.5 font-display text-sm font-bold text-[#0E2640]">
                {tr('Mtihani wa Mwisho wa Course', 'Final Comprehensive Exam')}
              </h5>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                <li>
                  {tr(
                    'Hufunguliwa pekee baada ya kukamilisha Levels zote za course na kufikisha CA angalau 20/40.',
                    'Unlocks only after completing all levels and attaining at least 20/40 CA.'
                  )}
                </li>
                <li>
                  {tr(
                    'Hupima uelewa wa jumla wa mtaala mzima kuanzia Level 1 hadi Level ya mwisho.',
                    'Assesses comprehensive mastery across the entire curriculum.'
                  )}
                </li>
                <li>
                  <strong>{tr('Kiwango cha Kufaulu Final: angalau 30/60 (50%).', 'Final Pass Threshold: at least 30/60 (50%).')}</strong>
                </li>
              </ul>
            </div>
          </div>
          <p className="mt-2.5 text-xs text-slate-600">
            <strong>{tr('Fomula ya Jumla:', 'Total Formula:')}</strong>{' '}
            {tr(
              'Alama ya Mwisho (/100) = Alama ya CA (/40) + Alama ya Final (/60). Mwanafunzi anahitaji Jumla angalau 50/100 (Daraja C au zaidi) ili kufuzu.',
              'Final Score (/100) = CA Score (/40) + Final Score (/60). Minimum 50/100 (Grade C or higher) is required to graduate.'
            )}
          </p>
        </section>

        {/* 3. Carry-Over Rules */}
        <section className="border-t border-slate-100 pt-5">
          <h4 className="flex items-center gap-2 font-display text-sm font-extrabold text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <span>{tr('3. Sheria za Carry-Over (Alama 40)', '3. Carry-Over Examination Rules (40 Marks)')}</span>
          </h4>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs sm:text-[13px]">
            <li>
              {tr(
                'Ikiwa mwanafunzi atapata CA chini ya 20/40 (chini ya nusu), mfumo wa chuo unamzuia kuingia Mtihani wa Mwisho (60 Marks).',
                'If a student scores below 20/40 in CA, the system automatically locks access to the 60-Mark Final Exam.'
              )}
            </li>
            <li>
              {tr(
                'Mwanafunzi huyo lazima afanye Mtihani Maalum wa Carry-Over wenye uzito wa alama 40 unaopatikana kupitia menyu ya chuo (⋮ → Mitihani Maalum).',
                'The student must sit the Special 40-Mark Carry-Over Exam available from the course menu (⋮ → Special Exams).'
              )}
            </li>
            <li>
              {tr(
                'Akifaulu Carry-Over kwa kupata angalau 20/40, alama hiyo inachukua nafasi ya CA na kumruhusu kufanya Mtihani wa Mwisho wa alama 60.',
                'Scoring at least 20/40 clears the Carry-Over gate and unlocks the 60-Mark Final Exam.'
              )}
            </li>
            <li>
              {tr(
                'Kumbukumbu ya Carry-Over inaendelea kuhifadhiwa kwenye wasifu wa kitaaluma wa mwanafunzi kwa ajili ya uwazi wa chuo.',
                'Carry-Over completion history remains recorded in the academic transcript for institutional transparency.'
              )}
            </li>
          </ul>
        </section>

        {/* 4. Grading Scale Table */}
        <section className="border-t border-slate-100 pt-5">
          <h4 className="flex items-center gap-2 font-display text-sm font-extrabold text-[#0E2640]">
            <Award className="h-4 w-4 text-[#B8862D]" aria-hidden="true" />
            <span>{tr('4. Kipimo cha Madaraja (Grading Scale)', '4. Official Grading Scale')}</span>
          </h4>
          <div className="mt-2.5 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 uppercase">
                  <th className="px-3 py-2">{tr('Daraja', 'Grade')}</th>
                  <th className="px-3 py-2">{tr('Alama (/100)', 'Score (/100)')}</th>
                  <th className="px-3 py-2">{tr('Tafsiri', 'Classification')}</th>
                  <th className="hidden px-3 py-2 sm:table-cell">{tr('Maelezo', 'Remarks')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {GRADING_SCALE.map((row) => (
                  <tr key={row.grade} className="hover:bg-slate-50/70">
                    <td className={`px-3 py-2 font-mono text-sm font-extrabold ${row.tone}`}>
                      {row.grade}
                    </td>
                    <td className="px-3 py-2 font-mono font-semibold text-slate-700 tabular-nums">
                      {row.range}
                    </td>
                    <td className="px-3 py-2 font-semibold text-slate-800">
                      {isSw ? row.swLabel : row.enLabel}
                    </td>
                    <td className="hidden px-3 py-2 text-slate-600 sm:table-cell">
                      {isSw ? row.swNote : row.enNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 5. Step-by-step Roadmap to Graduation */}
        <section className="border-t border-slate-100 pt-5">
          <h4 className="flex items-center gap-2 font-display text-sm font-extrabold text-[#0E2640]">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>{tr('5. Hatua za Kufaulu Hadi Kupata Cheti', '5. Step-by-Step Path to Certification')}</span>
          </h4>
          <ol className="mt-2.5 space-y-2 text-xs sm:text-[13px]">
            {[
              tr(
                'Soma kila kipindi kikamilifu kwa mpangilio (Kipindi 1 hadi 5 katika kila Level).',
                'Read every session in sequence (Sessions 1 through 5 within each level).'
              ),
              tr(
                'Jibu maswali ya kupima uelewa ndani ya kila kipindi na faulu Mtihani wa Level ili kufungua Level inayofuata.',
                'Complete embedded checks and pass each Level Gate Exam to unlock the next level.'
              ),
              tr(
                'Hakikisha CA yako imefika angalau 20/40. Ikipungua, fanya na faulu Mtihani wa Carry-Over (40 Marks).',
                'Ensure your CA reaches at least 20/40. If below, pass the 40-Mark Carry-Over Exam.'
              ),
              tr(
                'Baada ya kukamilisha Levels zote na kuwa na CA >= 20/40, fungua Mitihani Maalum (⋮) na fanya Mtihani wa Mwisho (60 Marks).',
                'After completing all levels with CA >= 20/40, open Special Exams (⋮) and sit the 60-Mark Final Exam.'
              ),
              tr(
                'Pata Jumla angalau 50/100 (Final >= 30/60 + CA >= 20/40) ili kustahili Cheti Rasmi cha Chuo chenye namba ya uthibitisho.',
                'Achieve at least 50/100 total (Final >= 30/60 + CA >= 20/40) to qualify for your Official Certificate.'
              ),
            ].map((step, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#075E54] font-mono text-[10px] font-bold text-white">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* 6. Academic Rules & Conduct */}
        <section className="border-t border-slate-100 pt-5">
          <h4 className="flex items-center gap-2 font-display text-sm font-extrabold text-[#0E2640]">
            <Scale className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />
            <span>{tr('6. Kanuni, Nidhamu na Maadili ya Chuo', '6. Academic Regulations & Code of Conduct')}</span>
          </h4>
          <ul className="mt-2 space-y-2 text-xs sm:text-[13px]">
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
              <span>
                <strong>{tr('Uadilifu wa Mitihani:', 'Examination Integrity:')}</strong>{' '}
                {tr(
                  'Kila mwanafunzi anatakiwa kujibu maswali na mitihani kwa juhudi zake binafsi. Kunakili, kushirikiana majibu au udanganyifu wowote kunaweza kusababisha alama kufutwa.',
                  'Students must complete all assessments independently. Cheating, sharing exam answers, or impersonation may result in invalidated marks.'
                )}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <BookMarked className="mt-0.5 h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
              <span>
                <strong>{tr('Haki Miliki na Faragha:', 'Content Ownership & Privacy:')}</strong>{' '}
                {tr(
                  'Mafaili, slide na mitihani ya chuo ni kwa matumizi ya kielimu ya wanafunzi waliosajiliwa pekee. Hairuhusiwi kusambaza nje ya mfumo mafaili yaliyowekwa Private au kulipiwa.',
                  'Course notes, slides, and exams are strictly for registered learners. Redistributing private or paid-tier materials outside the platform is prohibited.'
                )}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
              <span>
                <strong>{tr('Marekebisho ya Level za Malipo:', 'Paid Level Access Policy:')}</strong>{' '}
                {tr(
                  'Ikiwa Level fulani imefungwa kwa malipo, mwanafunzi anatakiwa kuwasilisha namba sahihi ya kumbukumbu ya malipo na kusubiri uthibitisho rasmi wa uongozi wa chuo.',
                  'When a level requires payment, submit an accurate transaction reference and await official approval from institute administrators.'
                )}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <BookMarked className="mt-0.5 h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
              <span>
                <strong>{tr('Kumbukumbu na Rufaa:', 'Records & Academic Appeals:')}</strong>{' '}
                {tr(
                  'Alama zote na usomaji huhifadhiwa kiotomatiki. Ikiwa kuna changamoto ya alama au mfumo, wasiliana na Mmiliki/Uongozi wa Chuo kupitia sehemu ya Chats.',
                  'All scores and reading progress are logged automatically. If you notice a scoring discrepancy, contact the institute administration via Chats.'
                )}
              </span>
            </li>
          </ul>
        </section>

        <footer className="border-t border-slate-200 pt-3 text-center text-[11px] text-slate-500">
          {tr(
            `© ${instituteName} · Mwongozo Rasmi wa Kitaaluma`,
            `© ${instituteName} · Official Academic Regulations`
          )}
        </footer>
      </div>
    </article>
  );
};

export interface CourseCelebrationPayload {
  id: string;
  kind: 'trophy' | 'crown';
  title: string;
  subtitle?: string;
}

const CROWN_CELEBRATION_PETALS = [
  { glyph: '🌸', left: 8, delay: 0.0, duration: 2.7, size: 'text-xl' },
  { glyph: '🌺', left: 16, delay: 0.15, duration: 2.9, size: 'text-lg' },
  { glyph: '✨', left: 24, delay: 0.05, duration: 2.4, size: 'text-lg' },
  { glyph: '🌼', left: 32, delay: 0.22, duration: 2.8, size: 'text-xl' },
  { glyph: '🌹', left: 40, delay: 0.1, duration: 2.6, size: 'text-lg' },
  { glyph: '🎉', left: 48, delay: 0.02, duration: 2.5, size: 'text-2xl' },
  { glyph: '🌸', left: 56, delay: 0.18, duration: 2.9, size: 'text-lg' },
  { glyph: '💐', left: 64, delay: 0.08, duration: 2.7, size: 'text-xl' },
  { glyph: '✨', left: 72, delay: 0.2, duration: 2.4, size: 'text-lg' },
  { glyph: '🌺', left: 80, delay: 0.12, duration: 2.8, size: 'text-xl' },
  { glyph: '🌼', left: 88, delay: 0.04, duration: 2.6, size: 'text-lg' },
  { glyph: '🎊', left: 93, delay: 0.16, duration: 2.5, size: 'text-xl' },
  { glyph: '🌸', left: 21, delay: 0.35, duration: 2.6, size: 'text-base' },
  { glyph: '✨', left: 53, delay: 0.3, duration: 2.3, size: 'text-base' },
  { glyph: '🌹', left: 76, delay: 0.38, duration: 2.7, size: 'text-base' },
];

export const CourseCelebrationOverlay: React.FC<{
  celebration: CourseCelebrationPayload | null;
}> = ({ celebration }) => {
  if (!celebration) return null;
  const isCrown = celebration.kind === 'crown';

  return (
    <div
      key={celebration.id}
      className="pointer-events-none fixed inset-0 z-[125] flex items-center justify-center overflow-hidden p-4"
      aria-live="polite"
    >
      {/* Falling celebration flowers & sparkles for Crown mode */}
      {isCrown &&
        CROWN_CELEBRATION_PETALS.map((petal, idx) => (
          <span
            key={`${celebration.id}_petal_${idx}`}
            className={`animate-quiz-flower-fall absolute top-0 select-none ${petal.size}`}
            style={{
              left: `${petal.left}%`,
              animationDelay: `${petal.delay}s`,
              animationDuration: `${petal.duration}s`,
            }}
          >
            {petal.glyph}
          </span>
        ))}

      {/* Centered Animated Emblem */}
      <div
        className={`relative flex flex-col items-center text-center ${
          isCrown ? 'animate-malosha-crown-pop' : 'animate-malosha-trophy-pop'
        }`}
      >
        <div className="relative flex h-28 w-28 items-center justify-center">
          <span
            aria-hidden="true"
            className={`animate-malosha-celebration-ring absolute inset-2 rounded-full border-2 ${
              isCrown ? 'border-amber-400/70' : 'border-emerald-400/60'
            }`}
          />
          <div
            className={`flex h-24 w-24 items-center justify-center rounded-full border-2 bg-white/95 shadow-2xl backdrop-blur-sm ${
              isCrown ? 'border-amber-400 ring-4 ring-amber-200/60' : 'border-amber-300 ring-4 ring-emerald-200/50'
            }`}
          >
            {isCrown ? (
              <svg width="58" height="58" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <path
                  d="M10 46L6 20L21 31L32 12L43 31L58 20L54 46H10Z"
                  fill="#FBBF24"
                  stroke="#92400E"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <rect x="10" y="45" width="44" height="7" rx="3" fill="#0E2640" stroke="#B8862D" strokeWidth="1.5" />
                <circle cx="32" cy="11" r="3.5" fill="#10B981" stroke="#065F46" strokeWidth="1.5" />
                <circle cx="6" cy="19" r="2.8" fill="#EF4444" stroke="#991B1B" strokeWidth="1.3" />
                <circle cx="58" cy="19" r="2.8" fill="#EF4444" stroke="#991B1B" strokeWidth="1.3" />
                <circle cx="32" cy="37" r="3.2" fill="#075E54" />
                <circle cx="21" cy="39" r="2.2" fill="#EF4444" />
                <circle cx="43" cy="39" r="2.2" fill="#EF4444" />
                <path d="M18 48.5H46" stroke="#FDE68A" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            ) : (
              <svg width="56" height="56" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <path
                  d="M18 14H46V28C46 35.732 39.732 42 32 42C24.268 42 18 35.732 18 28V14Z"
                  fill="#FBBF24"
                  stroke="#92400E"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M18 18H11C11 26 14 31 19 31"
                  stroke="#B8862D"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  d="M46 18H53C53 26 50 31 45 31"
                  stroke="#B8862D"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <rect x="28.5" y="42" width="7" height="8" fill="#B8862D" stroke="#78350F" strokeWidth="1.5" />
                <path d="M21 50H43L45 56H19L21 50Z" fill="#0E2640" stroke="#B8862D" strokeWidth="1.5" strokeLinejoin="round" />
                <path d="M32 20L34 25H39L35 28L36.5 33L32 30L27.5 33L29 28L25 25H30L32 20Z" fill="#FEF3C7" />
              </svg>
            )}
          </div>
        </div>

        <div className="mt-2.5 max-w-[260px] rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-2 shadow-xl backdrop-blur-sm">
          <p
            className={`font-display text-sm font-extrabold leading-tight ${
              isCrown ? 'text-amber-700' : 'text-[#0E2640]'
            }`}
          >
            {celebration.title}
          </p>
          {celebration.subtitle && (
            <p className="mt-0.5 text-[11px] font-semibold text-slate-600">
              {celebration.subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
