import { useEffect, useState } from 'react';

export type KijiweniCommentThemeId =
  | 'classic'
  | 'mint'
  | 'sky'
  | 'cream'
  | 'midnight'
  | 'charcoal';

export interface KijiweniCommentThemeOption {
  id: KijiweniCommentThemeId;
  labelSw: string;
  labelEn: string;
  swatchHex: string;
  swatchRingHex: string;
  isDark: boolean;
  outerShellClass: string;
  headerTextClass: string;
  sortPillWrapClass: string;
  sortPillActiveClass: string;
  sortPillInactiveClass: string;
  themeBtnClass: string;
  themeStripClass: string;
  viewportClass: string;
  emptyTextClass: string;
  skeletonCircleClass: string;
  skeletonBarClass: string;
  spineBgClass: string;
  elbowColorClass: string;
  rootBubbleClass: string;
  opBubbleClass: string;
  childBubbleClass: string;
  acceptedBubbleClass: string;
  rootNameClass: string;
  opNameClass: string;
  childNameClass: string;
  opBadgeClass: string;
  childBadgeClass: string;
  acceptedBadgeClass: string;
  bodyTextClass: string;
  mentionTextClass: string;
  metaTextClass: string;
  actionTextClass: string;
  replyActionHoverClass: string;
  expandRepliesClass: string;
  editBoxClass: string;
  editTextareaClass: string;
  cancelBtnClass: string;
  nestedBoxClass: string;
  nestedInputClass: string;
  composerBoxClass: string;
  composerInputClass: string;
  submitBtnClass: string;
  scrollTopBtnClass: string;
  lockNoticeClass: string;
  signInBoxClass: string;
  signInTextClass: string;
  typingBannerClass: string;
  typingDotClass: string;
  errorTextClass: string;
}

export const KIJIWENI_COMMENT_THEMES: Record<
  KijiweniCommentThemeId,
  KijiweniCommentThemeOption
> = {
  classic: {
    id: 'classic',
    labelSw: 'Kawaida',
    labelEn: 'Classic',
    swatchHex: '#EFF3F8',
    swatchRingHex: '#1D4E89',
    isDark: false,
    outerShellClass: 'bg-[#EAEFF4] text-slate-900',
    headerTextClass: 'text-slate-700',
    sortPillWrapClass: 'bg-slate-200/80',
    sortPillActiveClass: 'bg-white text-slate-900 shadow-xs',
    sortPillInactiveClass: 'text-slate-600 hover:text-slate-900',
    themeBtnClass:
      'border border-slate-300/90 bg-white/90 text-slate-700 hover:border-[#1D4E89] hover:text-[#1D4E89]',
    themeStripClass: 'border border-slate-200/90 bg-white/90',
    viewportClass: 'border border-slate-200/85 bg-[#F8FAFC]/85',
    emptyTextClass: 'text-slate-500',
    skeletonCircleClass: 'bg-slate-200',
    skeletonBarClass: 'bg-slate-100',
    spineBgClass: 'bg-slate-200',
    elbowColorClass: 'text-slate-300',
    rootBubbleClass: 'border border-slate-200 bg-[#EFF3F8]',
    opBubbleClass: 'border border-[#B8D4F4] bg-[#E3EFFC]',
    childBubbleClass: 'border border-[#EED9AC] bg-[#FDF6E7]',
    acceptedBubbleClass: 'border border-emerald-200 bg-emerald-50/85',
    rootNameClass: 'text-slate-900',
    opNameClass: 'text-[#0F3560]',
    childNameClass: 'text-[#7C4A03]',
    opBadgeClass: 'text-[#1D4E89]',
    childBadgeClass: 'text-[#9A5B04]',
    acceptedBadgeClass: 'text-emerald-700',
    bodyTextClass: 'text-slate-800',
    mentionTextClass: 'text-[#1D4E89]',
    metaTextClass: 'text-slate-500',
    actionTextClass: 'text-slate-600 hover:text-slate-900',
    replyActionHoverClass: 'text-slate-600 hover:text-[#1D4E89]',
    expandRepliesClass: 'text-[#1D4E89]',
    editBoxClass: 'border border-slate-200 bg-white',
    editTextareaClass:
      'border border-slate-200 bg-slate-50 text-slate-900 focus:border-[#1D4E89] focus:bg-white',
    cancelBtnClass: 'text-slate-600 hover:bg-slate-100',
    nestedBoxClass:
      'border border-[#EED9AC] bg-[#FEFBF3] focus-within:border-[#B45309] focus-within:bg-white',
    nestedInputClass: 'text-slate-900 placeholder:text-slate-500',
    composerBoxClass:
      'border border-slate-200 bg-white focus-within:border-[#1D4E89]',
    composerInputClass: 'text-slate-900 placeholder:text-slate-500',
    submitBtnClass:
      'bg-[#1D4E89] text-white hover:bg-[#163A5F] disabled:bg-slate-300 disabled:text-slate-500',
    scrollTopBtnClass:
      'border border-slate-300 bg-white/95 text-[#0E2640] hover:bg-slate-50',
    lockNoticeClass: 'bg-slate-100 text-slate-600',
    signInBoxClass: 'border border-slate-200 bg-[#F8FAFC]',
    signInTextClass: 'text-slate-700',
    typingBannerClass: 'border border-emerald-200/80 bg-emerald-50/90 text-emerald-900',
    typingDotClass: 'bg-emerald-600',
    errorTextClass: 'text-red-600',
  },
  mint: {
    id: 'mint',
    labelSw: 'Bahari',
    labelEn: 'Mint',
    swatchHex: '#10B981',
    swatchRingHex: '#047857',
    isDark: false,
    outerShellClass: 'bg-[#E5F4EC] text-emerald-950',
    headerTextClass: 'text-emerald-900',
    sortPillWrapClass: 'bg-emerald-200/60',
    sortPillActiveClass: 'bg-white text-emerald-950 shadow-xs',
    sortPillInactiveClass: 'text-emerald-800 hover:text-emerald-950',
    themeBtnClass:
      'border border-emerald-300 bg-white/90 text-emerald-900 hover:border-emerald-600',
    themeStripClass: 'border border-emerald-200 bg-white/95',
    viewportClass: 'border border-emerald-200/90 bg-[#F4FBF7]',
    emptyTextClass: 'text-emerald-800/75',
    skeletonCircleClass: 'bg-emerald-200/80',
    skeletonBarClass: 'bg-emerald-100/80',
    spineBgClass: 'bg-emerald-200',
    elbowColorClass: 'text-emerald-300',
    rootBubbleClass: 'border border-emerald-200/90 bg-white',
    opBubbleClass: 'border border-emerald-300 bg-[#D7F3E5]',
    childBubbleClass: 'border border-teal-200 bg-[#ECF9F5]',
    acceptedBubbleClass: 'border border-emerald-400 bg-emerald-100/85',
    rootNameClass: 'text-emerald-950',
    opNameClass: 'text-[#065F46]',
    childNameClass: 'text-teal-900',
    opBadgeClass: 'text-emerald-700',
    childBadgeClass: 'text-teal-700',
    acceptedBadgeClass: 'text-emerald-800',
    bodyTextClass: 'text-slate-800',
    mentionTextClass: 'text-emerald-700',
    metaTextClass: 'text-emerald-800/70',
    actionTextClass: 'text-emerald-900/80 hover:text-emerald-950',
    replyActionHoverClass: 'text-emerald-900/80 hover:text-emerald-700',
    expandRepliesClass: 'text-emerald-700',
    editBoxClass: 'border border-emerald-200 bg-white',
    editTextareaClass:
      'border border-emerald-200 bg-emerald-50/40 text-slate-900 focus:border-emerald-600 focus:bg-white',
    cancelBtnClass: 'text-emerald-800 hover:bg-emerald-100',
    nestedBoxClass:
      'border border-emerald-300 bg-white focus-within:border-emerald-700',
    nestedInputClass: 'text-slate-900 placeholder:text-emerald-700/60',
    composerBoxClass:
      'border border-emerald-300 bg-white focus-within:border-emerald-700',
    composerInputClass: 'text-slate-900 placeholder:text-emerald-700/60',
    submitBtnClass:
      'bg-[#0F766E] text-white hover:bg-[#0B5A54] disabled:bg-emerald-200 disabled:text-emerald-700/60',
    scrollTopBtnClass:
      'border border-emerald-300 bg-white/95 text-emerald-900 hover:bg-emerald-50',
    lockNoticeClass: 'bg-emerald-100/80 text-emerald-900',
    signInBoxClass: 'border border-emerald-200 bg-white',
    signInTextClass: 'text-emerald-900',
    typingBannerClass: 'border border-emerald-300 bg-emerald-100/80 text-emerald-950',
    typingDotClass: 'bg-emerald-600',
    errorTextClass: 'text-red-600',
  },
  sky: {
    id: 'sky',
    labelSw: 'Anga',
    labelEn: 'Sky',
    swatchHex: '#3B82F6',
    swatchRingHex: '#1D4ED8',
    isDark: false,
    outerShellClass: 'bg-[#E6F0FD] text-slate-900',
    headerTextClass: 'text-[#153B73]',
    sortPillWrapClass: 'bg-blue-200/65',
    sortPillActiveClass: 'bg-white text-[#0F2D59] shadow-xs',
    sortPillInactiveClass: 'text-[#234E8C] hover:text-[#0F2D59]',
    themeBtnClass:
      'border border-blue-300 bg-white/90 text-[#153B73] hover:border-blue-600',
    themeStripClass: 'border border-blue-200 bg-white/95',
    viewportClass: 'border border-blue-200/90 bg-[#F4F8FF]',
    emptyTextClass: 'text-blue-900/70',
    skeletonCircleClass: 'bg-blue-200/80',
    skeletonBarClass: 'bg-blue-100/80',
    spineBgClass: 'bg-blue-200',
    elbowColorClass: 'text-blue-300',
    rootBubbleClass: 'border border-blue-200/90 bg-white',
    opBubbleClass: 'border border-blue-300 bg-[#DCEAFE]',
    childBubbleClass: 'border border-sky-200 bg-[#EDF5FF]',
    acceptedBubbleClass: 'border border-emerald-300 bg-emerald-50/90',
    rootNameClass: 'text-slate-900',
    opNameClass: 'text-[#123A78]',
    childNameClass: 'text-[#1B4B91]',
    opBadgeClass: 'text-blue-700',
    childBadgeClass: 'text-sky-700',
    acceptedBadgeClass: 'text-emerald-700',
    bodyTextClass: 'text-slate-800',
    mentionTextClass: 'text-blue-700',
    metaTextClass: 'text-slate-500',
    actionTextClass: 'text-slate-600 hover:text-blue-900',
    replyActionHoverClass: 'text-slate-600 hover:text-blue-700',
    expandRepliesClass: 'text-blue-700',
    editBoxClass: 'border border-blue-200 bg-white',
    editTextareaClass:
      'border border-blue-200 bg-blue-50/30 text-slate-900 focus:border-blue-600 focus:bg-white',
    cancelBtnClass: 'text-slate-600 hover:bg-blue-50',
    nestedBoxClass:
      'border border-blue-300 bg-white focus-within:border-blue-600',
    nestedInputClass: 'text-slate-900 placeholder:text-slate-500',
    composerBoxClass:
      'border border-blue-300 bg-white focus-within:border-blue-600',
    composerInputClass: 'text-slate-900 placeholder:text-slate-500',
    submitBtnClass:
      'bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:bg-blue-200 disabled:text-blue-700/60',
    scrollTopBtnClass:
      'border border-blue-300 bg-white/95 text-[#123A78] hover:bg-blue-50',
    lockNoticeClass: 'bg-blue-100/80 text-blue-900',
    signInBoxClass: 'border border-blue-200 bg-white',
    signInTextClass: 'text-slate-800',
    typingBannerClass: 'border border-sky-300 bg-sky-100/80 text-sky-950',
    typingDotClass: 'bg-sky-600',
    errorTextClass: 'text-red-600',
  },
  cream: {
    id: 'cream',
    labelSw: 'Dhahabu',
    labelEn: 'Cream',
    swatchHex: '#D97706',
    swatchRingHex: '#92400E',
    isDark: false,
    outerShellClass: 'bg-[#F5EDE0] text-[#2B2114]',
    headerTextClass: 'text-[#5C3D18]',
    sortPillWrapClass: 'bg-[#E6D7BF]',
    sortPillActiveClass: 'bg-[#FFFDF8] text-[#2B2114] shadow-xs',
    sortPillInactiveClass: 'text-[#6A4C25] hover:text-[#2B2114]',
    themeBtnClass:
      'border border-[#D9C3A3] bg-[#FFFDF8] text-[#5C3D18] hover:border-[#B45309]',
    themeStripClass: 'border border-[#E3D1B6] bg-[#FFFDF8]',
    viewportClass: 'border border-[#E5D5BC] bg-[#FCF8F0]',
    emptyTextClass: 'text-[#7B6142]',
    skeletonCircleClass: 'bg-[#E8DAC2]',
    skeletonBarClass: 'bg-[#F3E9D8]',
    spineBgClass: 'bg-[#DFCCB0]',
    elbowColorClass: 'text-[#CBB28D]',
    rootBubbleClass: 'border border-[#E8DAC4] bg-white',
    opBubbleClass: 'border border-[#F0CA82] bg-[#FEF3D9]',
    childBubbleClass: 'border border-[#E8D0AA] bg-[#FAF1E2]',
    acceptedBubbleClass: 'border border-emerald-300 bg-emerald-50/90',
    rootNameClass: 'text-[#2B2114]',
    opNameClass: 'text-[#8C4207]',
    childNameClass: 'text-[#7A4A11]',
    opBadgeClass: 'text-[#B45309]',
    childBadgeClass: 'text-[#9A5B04]',
    acceptedBadgeClass: 'text-emerald-700',
    bodyTextClass: 'text-[#33271A]',
    mentionTextClass: 'text-[#B45309]',
    metaTextClass: 'text-[#7B6142]',
    actionTextClass: 'text-[#6E5434] hover:text-[#2B2114]',
    replyActionHoverClass: 'text-[#6E5434] hover:text-[#B45309]',
    expandRepliesClass: 'text-[#B45309]',
    editBoxClass: 'border border-[#E2D0B4] bg-white',
    editTextareaClass:
      'border border-[#E2D0B4] bg-[#FCF8F0] text-[#2B2114] focus:border-[#B45309] focus:bg-white',
    cancelBtnClass: 'text-[#6E5434] hover:bg-[#F3E9D8]',
    nestedBoxClass:
      'border border-[#DEC6A1] bg-white focus-within:border-[#B45309]',
    nestedInputClass: 'text-[#2B2114] placeholder:text-[#8C7152]',
    composerBoxClass:
      'border border-[#DEC6A1] bg-white focus-within:border-[#B45309]',
    composerInputClass: 'text-[#2B2114] placeholder:text-[#8C7152]',
    submitBtnClass:
      'bg-[#B45309] text-white hover:bg-[#92400E] disabled:bg-[#E7D7BE] disabled:text-[#8C7152]',
    scrollTopBtnClass:
      'border border-[#DEC6A1] bg-[#FFFDF8]/95 text-[#5C3D18] hover:bg-[#FAF1E2]',
    lockNoticeClass: 'bg-[#EDE0CC] text-[#5C3D18]',
    signInBoxClass: 'border border-[#E2D0B4] bg-white',
    signInTextClass: 'text-[#4A351C]',
    typingBannerClass: 'border border-amber-300 bg-amber-50 text-amber-950',
    typingDotClass: 'bg-amber-600',
    errorTextClass: 'text-red-600',
  },
  midnight: {
    id: 'midnight',
    labelSw: 'Usiku',
    labelEn: 'Midnight',
    swatchHex: '#1E3A63',
    swatchRingHex: '#60A5FA',
    isDark: true,
    outerShellClass: 'bg-[#0B1526] text-slate-100',
    headerTextClass: 'text-slate-200',
    sortPillWrapClass: 'bg-[#162742]',
    sortPillActiveClass: 'bg-[#26416B] text-white shadow-xs',
    sortPillInactiveClass: 'text-slate-300 hover:text-white',
    themeBtnClass:
      'border border-[#2C4672] bg-[#14233C] text-slate-200 hover:border-sky-400 hover:text-white',
    themeStripClass: 'border border-[#263E66] bg-[#122038]',
    viewportClass: 'border border-[#22385D] bg-[#0F1C31]',
    emptyTextClass: 'text-slate-300',
    skeletonCircleClass: 'bg-[#22385D]',
    skeletonBarClass: 'bg-[#172844]',
    spineBgClass: 'bg-[#2B4673]',
    elbowColorClass: 'text-[#395B91]',
    rootBubbleClass: 'border border-[#2A426B] bg-[#172844]',
    opBubbleClass: 'border border-[#3E6BB0] bg-[#1D3964]',
    childBubbleClass: 'border border-[#344A73] bg-[#162640]',
    acceptedBubbleClass: 'border border-emerald-500/50 bg-emerald-950/60',
    rootNameClass: 'text-white',
    opNameClass: 'text-sky-200',
    childNameClass: 'text-amber-200',
    opBadgeClass: 'text-sky-300',
    childBadgeClass: 'text-amber-300',
    acceptedBadgeClass: 'text-emerald-300',
    bodyTextClass: 'text-slate-100',
    mentionTextClass: 'text-sky-300',
    metaTextClass: 'text-slate-400',
    actionTextClass: 'text-slate-300 hover:text-white',
    replyActionHoverClass: 'text-slate-300 hover:text-sky-300',
    expandRepliesClass: 'text-sky-300',
    editBoxClass: 'border border-[#2D4670] bg-[#14233C]',
    editTextareaClass:
      'border border-[#2D4670] bg-[#0E1A2E] text-white focus:border-sky-400',
    cancelBtnClass: 'text-slate-300 hover:bg-[#1E3357]',
    nestedBoxClass:
      'border border-[#35558A] bg-[#14243D] focus-within:border-sky-400',
    nestedInputClass: 'text-white placeholder:text-slate-400',
    composerBoxClass:
      'border border-[#2C4672] bg-[#14233C] focus-within:border-sky-400',
    composerInputClass: 'text-white placeholder:text-slate-400',
    submitBtnClass:
      'bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:bg-[#1F3557] disabled:text-slate-400',
    scrollTopBtnClass:
      'border border-[#365485] bg-[#162846]/95 text-slate-100 hover:bg-[#1E365C]',
    lockNoticeClass: 'bg-[#172844] text-slate-300',
    signInBoxClass: 'border border-[#2A426B] bg-[#14233C]',
    signInTextClass: 'text-slate-200',
    typingBannerClass: 'border border-emerald-500/40 bg-emerald-950/70 text-emerald-200',
    typingDotClass: 'bg-emerald-400',
    errorTextClass: 'text-rose-400',
  },
  charcoal: {
    id: 'charcoal',
    labelSw: 'Giza',
    labelEn: 'Dark',
    swatchHex: '#181A1F',
    swatchRingHex: '#A1A1AA',
    isDark: true,
    outerShellClass: 'bg-[#121316] text-zinc-100',
    headerTextClass: 'text-zinc-200',
    sortPillWrapClass: 'bg-[#22252C]',
    sortPillActiveClass: 'bg-[#343844] text-white shadow-xs',
    sortPillInactiveClass: 'text-zinc-400 hover:text-zinc-100',
    themeBtnClass:
      'border border-[#343844] bg-[#1D2026] text-zinc-200 hover:border-zinc-400 hover:text-white',
    themeStripClass: 'border border-[#2E323C] bg-[#191B20]',
    viewportClass: 'border border-[#2A2D35] bg-[#17191E]',
    emptyTextClass: 'text-zinc-400',
    skeletonCircleClass: 'bg-[#2B2E36]',
    skeletonBarClass: 'bg-[#22252C]',
    spineBgClass: 'bg-[#343844]',
    elbowColorClass: 'text-[#484E5E]',
    rootBubbleClass: 'border border-[#2F333D] bg-[#21242B]',
    opBubbleClass: 'border border-[#3D5275] bg-[#212E42]',
    childBubbleClass: 'border border-[#433E34] bg-[#25231E]',
    acceptedBubbleClass: 'border border-emerald-500/50 bg-emerald-950/55',
    rootNameClass: 'text-zinc-50',
    opNameClass: 'text-sky-200',
    childNameClass: 'text-amber-200',
    opBadgeClass: 'text-sky-300',
    childBadgeClass: 'text-amber-300',
    acceptedBadgeClass: 'text-emerald-300',
    bodyTextClass: 'text-zinc-100',
    mentionTextClass: 'text-sky-300',
    metaTextClass: 'text-zinc-400',
    actionTextClass: 'text-zinc-300 hover:text-white',
    replyActionHoverClass: 'text-zinc-300 hover:text-sky-300',
    expandRepliesClass: 'text-sky-300',
    editBoxClass: 'border border-[#343844] bg-[#1D2026]',
    editTextareaClass:
      'border border-[#343844] bg-[#15171C] text-zinc-100 focus:border-zinc-400',
    cancelBtnClass: 'text-zinc-300 hover:bg-[#2B2F3A]',
    nestedBoxClass:
      'border border-[#3A3F4B] bg-[#1F2229] focus-within:border-sky-400',
    nestedInputClass: 'text-zinc-100 placeholder:text-zinc-400',
    composerBoxClass:
      'border border-[#323642] bg-[#1E2128] focus-within:border-sky-400',
    composerInputClass: 'text-zinc-100 placeholder:text-zinc-400',
    submitBtnClass:
      'bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:bg-[#2A2D36] disabled:text-zinc-500',
    scrollTopBtnClass:
      'border border-[#3B404E] bg-[#22252C]/95 text-zinc-100 hover:bg-[#2C303A]',
    lockNoticeClass: 'bg-[#21242B] text-zinc-300',
    signInBoxClass: 'border border-[#2F333D] bg-[#1D2026]',
    signInTextClass: 'text-zinc-200',
    typingBannerClass: 'border border-emerald-500/40 bg-emerald-950/60 text-emerald-200',
    typingDotClass: 'bg-emerald-400',
    errorTextClass: 'text-rose-400',
  },
};

export const KIJIWENI_COMMENT_THEME_LIST: KijiweniCommentThemeOption[] = [
  KIJIWENI_COMMENT_THEMES.classic,
  KIJIWENI_COMMENT_THEMES.mint,
  KIJIWENI_COMMENT_THEMES.sky,
  KIJIWENI_COMMENT_THEMES.cream,
  KIJIWENI_COMMENT_THEMES.midnight,
  KIJIWENI_COMMENT_THEMES.charcoal,
];

const GLOBAL_STORAGE_KEY = 'malosha_kijiweni_comment_theme_v1';
const THEME_CHANGED_EVENT = 'malosha:comment-theme-changed';

function isValidThemeId(val: string | null): val is KijiweniCommentThemeId {
  return Boolean(val && val in KIJIWENI_COMMENT_THEMES);
}

export function getKijiweniCommentThemeId(userUid?: string | null): KijiweniCommentThemeId {
  if (typeof window === 'undefined') return 'classic';
  try {
    if (userUid) {
      const userVal = window.localStorage.getItem(`${GLOBAL_STORAGE_KEY}:${userUid}`);
      if (isValidThemeId(userVal)) return userVal;
    }
    const globalVal = window.localStorage.getItem(GLOBAL_STORAGE_KEY);
    if (isValidThemeId(globalVal)) return globalVal;
  } catch {
    // ignore storage restrictions
  }
  return 'classic';
}

export function setKijiweniCommentThemeId(
  themeId: KijiweniCommentThemeId,
  userUid?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GLOBAL_STORAGE_KEY, themeId);
    if (userUid) {
      window.localStorage.setItem(`${GLOBAL_STORAGE_KEY}:${userUid}`, themeId);
    }
    window.dispatchEvent(
      new CustomEvent<KijiweniCommentThemeId>(THEME_CHANGED_EVENT, { detail: themeId })
    );
  } catch {
    // ignore storage restrictions
  }
}

export function useKijiweniCommentTheme(userUid?: string | null) {
  const [themeId, setThemeId] = useState<KijiweniCommentThemeId>(() =>
    getKijiweniCommentThemeId(userUid)
  );

  useEffect(() => {
    setThemeId(getKijiweniCommentThemeId(userUid));
  }, [userUid]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onThemeChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<KijiweniCommentThemeId>).detail;
      if (isValidThemeId(detail)) {
        setThemeId(detail);
      } else {
        setThemeId(getKijiweniCommentThemeId(userUid));
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (
        ev.key === GLOBAL_STORAGE_KEY ||
        (userUid && ev.key === `${GLOBAL_STORAGE_KEY}:${userUid}`)
      ) {
        setThemeId(getKijiweniCommentThemeId(userUid));
      }
    };
    window.addEventListener(THEME_CHANGED_EVENT, onThemeChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(THEME_CHANGED_EVENT, onThemeChanged);
      window.removeEventListener('storage', onStorage);
    };
  }, [userUid]);

  const selectTheme = (nextThemeId: KijiweniCommentThemeId) => {
    setThemeId(nextThemeId);
    setKijiweniCommentThemeId(nextThemeId, userUid);
  };

  return {
    themeId,
    theme: KIJIWENI_COMMENT_THEMES[themeId],
    selectTheme,
  };
}
