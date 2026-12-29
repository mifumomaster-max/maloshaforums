import type { NavTab, UserProfile } from '../types';

export type AppModuleId =
  | 'kijiweni'
  | 'fursa'
  | 'makala'
  | 'chat'
  | 'ai'
  | 'video'
  | 'votes';

export interface SelectableModuleOption {
  id: AppModuleId;
  labelSw: string;
  labelEn: string;
  shortDescSw: string;
  shortDescEn: string;
}

export const ALL_SELECTABLE_MODULES: SelectableModuleOption[] = [
  {
    id: 'kijiweni',
    labelSw: 'Kijiweni',
    labelEn: 'Kijiweni',
    shortDescSw: 'Habari, mijadala na matukio ya papo hapo',
    shortDescEn: 'Live news, community posts & discussions',
  },
  {
    id: 'fursa',
    labelSw: 'Fursa',
    labelEn: 'Opportunities',
    shortDescSw: 'Ajira, tenda, scholarships na nafasi mpya',
    shortDescEn: 'Jobs, tenders, grants & opportunities',
  },
  {
    id: 'makala',
    labelSw: 'Makala',
    labelEn: 'Articles',
    shortDescSw: 'Makala za kina, uchambuzi na elimu',
    shortDescEn: 'In-depth articles, analysis & guides',
  },
  {
    id: 'chat',
    labelSw: 'Mchat',
    labelEn: 'Mchat',
    shortDescSw: 'Chat za kundi, DM, Slide na My Diary',
    shortDescEn: 'Group chat, DMs, Slides & My Diary',
  },
  {
    id: 'ai',
    labelSw: 'M-Ai',
    labelEn: 'M-Ai',
    shortDescSw: 'Msaidizi binafsi wa AI kwa maswali na makala',
    shortDescEn: 'Smart AI assistant for answers & deep writing',
  },
  {
    id: 'video',
    labelSw: 'Video',
    labelEn: 'Videos',
    shortDescSw: 'Video fupi na mafunzo ya jamii',
    shortDescEn: 'Short videos and community clips',
  },
  {
    id: 'votes',
    labelSw: 'Mpoll',
    labelEn: 'Mpoll',
    shortDescSw: 'Kura na maoni ya jamii',
    shortDescEn: 'Community polls and voting',
  },
];

export const DEFAULT_OWNER_ALLOWED_MODULES: AppModuleId[] = ALL_SELECTABLE_MODULES.map(
  (m) => m.id
);

export const VALID_APP_MODULE_IDS = new Set<AppModuleId>(
  ALL_SELECTABLE_MODULES.map((m) => m.id)
);

const USER_MODULES_CACHE_PREFIX = 'malosha_user_modules_v1';

function cacheKeyForUid(uid?: string | null): string {
  return `${USER_MODULES_CACHE_PREFIX}:${uid && uid.trim() ? uid.trim() : 'anon'}`;
}

export function sanitizeEnabledModules(raw: unknown): AppModuleId[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<AppModuleId>();
  const out: AppModuleId[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const normalized = item.trim().toLowerCase() as AppModuleId;
    if (VALID_APP_MODULE_IDS.has(normalized) && !seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
    }
  }
  return out.length > 0 ? out : null;
}

export function getAvailableSelectableModules(opts?: {
  hideVideo?: boolean;
  hideMpoll?: boolean;
  ownerAllowedModules?: AppModuleId[] | null;
}): SelectableModuleOption[] {
  const allowedSet =
    opts?.ownerAllowedModules && opts.ownerAllowedModules.length > 0
      ? new Set(opts.ownerAllowedModules)
      : null;
  return ALL_SELECTABLE_MODULES.filter((m) => {
    if (opts?.hideVideo && m.id === 'video') return false;
    if (opts?.hideMpoll && m.id === 'votes') return false;
    if (allowedSet && !allowedSet.has(m.id)) return false;
    return true;
  });
}

export function getDefaultRegistrationModules(opts?: {
  hideVideo?: boolean;
  hideMpoll?: boolean;
  ownerAllowedModules?: AppModuleId[] | null;
}): AppModuleId[] {
  return getAvailableSelectableModules(opts).map((m) => m.id);
}

export function readCachedUserModules(uid?: string | null): AppModuleId[] | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(cacheKeyForUid(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return sanitizeEnabledModules(parsed);
  } catch {
    return null;
  }
}

export function writeCachedUserModules(
  uid: string | null | undefined,
  modules: AppModuleId[] | null
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const key = cacheKeyForUid(uid);
    if (!modules || modules.length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(modules));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function applyOwnerModuleLock(
  enabledModules: AppModuleId[] | null,
  ownerAllowedModules?: AppModuleId[] | null,
  opts?: { isAdmin?: boolean }
): AppModuleId[] | null {
  if (opts?.isAdmin) return enabledModules;
  if (!ownerAllowedModules || ownerAllowedModules.length === 0) return enabledModules;
  const ownerSet = new Set(ownerAllowedModules);
  if (enabledModules === null) {
    return [...ownerAllowedModules];
  }
  const filtered = enabledModules.filter((id) => ownerSet.has(id));
  return filtered.length > 0 ? filtered : [ownerAllowedModules[0]];
}

export function resolveActiveEnabledModules(
  profile?: Pick<UserProfile, 'enabledModules'> | null,
  uid?: string | null,
  ownerAllowedModules?: AppModuleId[] | null,
  opts?: { isAdmin?: boolean }
): AppModuleId[] | null {
  const fromProfile = sanitizeEnabledModules(profile?.enabledModules);
  const base = fromProfile || readCachedUserModules(uid);
  return applyOwnerModuleLock(base, ownerAllowedModules, opts);
}

export function isModuleEnabled(
  enabledModules: AppModuleId[] | null,
  moduleId: AppModuleId
): boolean {
  if (enabledModules === null) return true;
  return enabledModules.includes(moduleId);
}

export function navTabToModuleId(tab: NavTab): AppModuleId | null {
  switch (tab) {
    case 'all':
    case 'kijiweni':
      return 'kijiweni';
    case 'fursa':
      return 'fursa';
    case 'makala':
      return 'makala';
    case 'chat':
      return 'chat';
    case 'ai':
      return 'ai';
    case 'video':
      return 'video';
    case 'votes':
      return 'votes';
    default:
      return null;
  }
}

export function isNavTabAllowedForModules(
  tab: NavTab,
  enabledModules: AppModuleId[] | null,
  opts?: {
    hideVideo?: boolean;
    hideMpoll?: boolean;
    isSuspended?: boolean;
    ownerAllowedModules?: AppModuleId[] | null;
    isAdmin?: boolean;
  }
): boolean {
  if (opts?.isSuspended) {
    return tab === 'kijiweni' || tab === 'safety' || tab === 'auth';
  }
  if (tab === 'safety' || tab === 'auth') return true;
  if (opts?.hideVideo && tab === 'video') return false;
  if (opts?.hideMpoll && tab === 'votes') return false;
  const modId = navTabToModuleId(tab);
  if (
    modId &&
    !opts?.isAdmin &&
    opts?.ownerAllowedModules &&
    opts.ownerAllowedModules.length > 0 &&
    !opts.ownerAllowedModules.includes(modId)
  ) {
    return false;
  }
  if (enabledModules === null) return true;
  if (!modId) return true;
  return enabledModules.includes(modId);
}

export function resolveFirstEnabledTab(
  enabledModules: AppModuleId[] | null,
  opts?: {
    hideVideo?: boolean;
    hideMpoll?: boolean;
    isSuspended?: boolean;
    ownerAllowedModules?: AppModuleId[] | null;
    isAdmin?: boolean;
  }
): NavTab {
  if (opts?.isSuspended) return 'kijiweni';
  const effective = applyOwnerModuleLock(enabledModules, opts?.ownerAllowedModules, {
    isAdmin: opts?.isAdmin,
  });
  if (effective === null) return 'kijiweni';
  const priority: AppModuleId[] = [
    'kijiweni',
    'chat',
    'ai',
    'fursa',
    'makala',
    'video',
    'votes',
  ];
  for (const id of priority) {
    if (!effective.includes(id)) continue;
    if (opts?.hideVideo && id === 'video') continue;
    if (opts?.hideMpoll && id === 'votes') continue;
    return id;
  }
  return 'safety';
}
