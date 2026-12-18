export interface SecurityValidationResult {
  ok: boolean;
  normalized: string;
  errorSw?: string;
  errorEn?: string;
}

export interface PasswordStrengthReport {
  score: 0 | 1 | 2 | 3 | 4;
  labelSw: string;
  labelEn: string;
  barColor: string;
  okForRegister: boolean;
  checks: {
    minLength: boolean;
    hasLetter: boolean;
    hasNumber: boolean;
    hasUpper: boolean;
    hasSymbol: boolean;
    notCommon: boolean;
    notPersonal: boolean;
  };
  errorSw?: string;
  errorEn?: string;
}

export type AuthGuardScope = 'login' | 'register' | 'forgot';

interface AuthGuardEntry {
  failures: number;
  lockedUntilMs: number;
  lastAttemptMs: number;
}

export interface AuthChallenge {
  a: number;
  b: number;
  answer: number;
  label: string;
}

const GUARD_STORAGE_KEY = 'malosha_auth_guard_v1';

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com',
  '10minutemail.net',
  'guerrillamail.com',
  'guerrillamail.info',
  'guerrillamail.net',
  'mailinator.com',
  'maildrop.cc',
  'sharklasers.com',
  'temp-mail.org',
  'tempmail.com',
  'tempmail.net',
  'throwawaymail.com',
  'trashmail.com',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
]);

const RESERVED_IMPERSONATION_NAMES = new Set([
  'admin',
  'administrator',
  'superadmin',
  'super admin',
  'owner',
  'system',
  'support',
  'helpdesk',
  'moderator',
  'staff',
  'official',
  'malosha',
  'malosha admin',
  'malosha owner',
  'malosha support',
  'malosha official',
  'malosha forums',
  'malosha forums admin',
  'malosha forums official',
]);

const COMMON_WEAK_PASSWORDS = new Set([
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '1234567890',
  '00000000',
  '11111111',
  'password',
  'password1',
  'password123',
  'qwerty12',
  'qwerty123',
  'abc12345',
  'iloveyou',
  'malosha1',
  'malosha123',
  'tanzania1',
  'tanzania123',
  'karibu123',
]);

function stripInvisibleChars(raw: string): string {
  return raw.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '');
}

export function normalizeEmail(raw: string): string {
  return stripInvisibleChars(raw).trim().toLowerCase();
}

export function validateEmailSecurity(raw: string): SecurityValidationResult {
  const normalized = normalizeEmail(raw);
  if (!normalized || normalized.length > 200) {
    return {
      ok: false,
      normalized,
      errorSw: 'Tafadhali weka barua pepe sahihi.',
      errorEn: 'Please enter a valid email address.',
    };
  }
  const emailRegex = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,24}$/;
  if (!emailRegex.test(normalized) || normalized.includes('..')) {
    return {
      ok: false,
      normalized,
      errorSw: 'Muundo wa barua pepe si sahihi. Hakikisha umeandika mfano: jina@gmail.com.',
      errorEn: 'Invalid email format. Please use a valid address like name@gmail.com.',
    };
  }
  const domain = normalized.split('@')[1] || '';
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return {
      ok: false,
      normalized,
      errorSw: 'Barua pepe za muda (disposable email) haziruhusiwi kwa sababu za kiusalama.',
      errorEn: 'Temporary/disposable email addresses are not allowed for security reasons.',
    };
  }
  return { ok: true, normalized };
}

export function normalizePhoneForRegistry(raw: string): string {
  let digits = stripInvisibleChars(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  // Normalize Tanzania local mobile numbers (07xxxxxxxx / 06xxxxxxxx -> 2557xxxxxxxx)
  if (digits.length === 10 && (digits.startsWith('06') || digits.startsWith('07'))) {
    digits = `255${digits.slice(1)}`;
  } else if (digits.length === 9 && (digits.startsWith('6') || digits.startsWith('7'))) {
    digits = `255${digits}`;
  }
  return digits;
}

export function validatePhoneSecurity(
  raw: string,
  required = false
): SecurityValidationResult {
  const trimmed = stripInvisibleChars(raw).trim();
  if (!trimmed) {
    if (required) {
      return {
        ok: false,
        normalized: '',
        errorSw: 'Namba ya simu inahitajika kwa ajili ya usalama wa akaunti.',
        errorEn: 'Phone number is required for account security.',
      };
    }
    return { ok: true, normalized: '' };
  }

  if (trimmed.length > 30 || !/^[+\d\s\-()]+$/.test(trimmed)) {
    return {
      ok: false,
      normalized: '',
      errorSw: 'Namba ya simu iwe na tarakimu pekee (mfano: 0712345678 au +255712345678).',
      errorEn: 'Phone number may only contain digits and phone symbols (e.g. +255712345678).',
    };
  }

  const normalized = normalizePhoneForRegistry(trimmed);
  if (normalized.length < 9 || normalized.length > 15) {
    return {
      ok: false,
      normalized,
      errorSw: 'Weka namba sahihi ya simu (tarakimu 9 hadi 15).',
      errorEn: 'Enter a valid phone number (9 to 15 digits).',
    };
  }

  // Block repeating fake numbers like 0000000000 or 7777777777
  if (/^(\d)\1{6,}$/.test(normalized.slice(-9))) {
    return {
      ok: false,
      normalized,
      errorSw: 'Namba hii ya simu haionekani kuwa sahihi. Tafadhali weka namba halisi.',
      errorEn: 'This phone number looks invalid. Please enter a real number.',
    };
  }

  // Block obvious sequential fake numbers
  const tail = normalized.slice(-9);
  if ('01234567890123456'.includes(tail) || '98765432109876543'.includes(tail)) {
    return {
      ok: false,
      normalized,
      errorSw: 'Tafadhali weka namba yako halisi ya simu.',
      errorEn: 'Please enter your real phone number.',
    };
  }

  return { ok: true, normalized };
}

export function normalizeNameForRegistry(raw: string): string {
  return stripInvisibleChars(raw)
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function validateFullNameSecurity(raw: string): SecurityValidationResult {
  const cleanedDisplay = stripInvisibleChars(raw).normalize('NFKC').trim().replace(/\s+/g, ' ');
  const normalized = normalizeNameForRegistry(cleanedDisplay);

  if (cleanedDisplay.length < 3 || cleanedDisplay.length > 80) {
    return {
      ok: false,
      normalized,
      errorSw: 'Jina kamili lazima liwe na herufi 3 hadi 80.',
      errorEn: 'Full name must be between 3 and 80 characters.',
    };
  }

  if (/https?:\/\/|www\.|<|>|javascript:|@|\$|\\|\//i.test(cleanedDisplay)) {
    return {
      ok: false,
      normalized,
      errorSw: 'Jina haliwezi kuwa na alama hatarishi, barua pepe au viungo (links).',
      errorEn: 'Name cannot contain links, emails, or restricted symbols.',
    };
  }

  const letters = cleanedDisplay.match(/\p{L}/gu) || [];
  if (letters.length < 2) {
    return {
      ok: false,
      normalized,
      errorSw: 'Jina lazima liwe na herufi halisi (sio namba au alama pekee).',
      errorEn: 'Name must contain real letters (not just numbers or symbols).',
    };
  }

  if (!/^[\p{L}\s.'\-]+$/u.test(cleanedDisplay)) {
    return {
      ok: false,
      normalized,
      errorSw: 'Tumia herufi, nafasi, nukta au kistari kwenye jina pekee.',
      errorEn: 'Use only letters, spaces, dots, apostrophes, or hyphens in your name.',
    };
  }

  if (RESERVED_IMPERSONATION_NAMES.has(normalized)) {
    return {
      ok: false,
      normalized,
      errorSw: 'Jina hili limehifadhiwa kwa utawala wa mfumo. Chagua jina lako halisi.',
      errorEn: 'This name is reserved for platform administration. Please use your real name.',
    };
  }

  return { ok: true, normalized };
}

export function evaluatePasswordStrength(
  password: string,
  context?: { email?: string; fullName?: string }
): PasswordStrengthReport {
  const minLength = password.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasSymbol = /[^a-zA-Z0-9\s]/.test(password);
  const lower = password.trim().toLowerCase();
  const notCommon = password.length > 0 && !COMMON_WEAK_PASSWORDS.has(lower);

  const emailLocal = (context?.email || '').trim().toLowerCase().split('@')[0] || '';
  const nameTokens = normalizeNameForRegistry(context?.fullName || '')
    .split(' ')
    .filter((part) => part.length >= 3);
  const containsEmail = emailLocal.length >= 4 && lower.includes(emailLocal);
  const containsName = nameTokens.some((tok) => lower.includes(tok));
  const notPersonal = password.length === 0 || (!containsEmail && !containsName);

  let rawScore = 0;
  if (minLength) rawScore += 1;
  if (hasLetter && hasNumber) rawScore += 1;
  if (hasUpper || password.length >= 11) rawScore += 1;
  if (hasSymbol || password.length >= 14) rawScore += 1;
  if (!notCommon || !notPersonal) {
    rawScore = Math.min(rawScore, 1);
  }
  const score = Math.max(0, Math.min(4, rawScore)) as 0 | 1 | 2 | 3 | 4;

  const okForRegister = minLength && hasLetter && hasNumber && notCommon && notPersonal;

  let errorSw: string | undefined;
  let errorEn: string | undefined;
  if (!minLength) {
    errorSw = 'Kwa usalama zaidi, nenosiri lazima liwe na herufi angalau 8.';
    errorEn = 'For stronger security, password must be at least 8 characters.';
  } else if (!hasLetter || !hasNumber) {
    errorSw = 'Nenosiri lazima lichanganye herufi na namba (mfano: Malosha2026).';
    errorEn = 'Password must combine both letters and numbers.';
  } else if (!notCommon) {
    errorSw = 'Nenosiri hili ni rahisi sana kukisiwa. Chagua nenosiri gumu zaidi.';
    errorEn = 'This password is too common. Please choose a stronger password.';
  } else if (!notPersonal) {
    errorSw = 'Nenosiri lisifanane na jina lako au barua pepe yako.';
    errorEn = 'Password should not contain your name or email address.';
  }

  const labelMap: Record<number, { sw: string; en: string; color: string }> = {
    0: { sw: 'Dhaifu Sana', en: 'Very Weak', color: 'bg-rose-500' },
    1: { sw: 'Dhaifu', en: 'Weak', color: 'bg-rose-500' },
    2: { sw: 'Wastani', en: 'Fair', color: 'bg-amber-500' },
    3: { sw: 'Imara', en: 'Strong', color: 'bg-emerald-500' },
    4: { sw: 'Imara Sana', en: 'Very Strong', color: 'bg-[#075E54]' },
  };
  const meta = labelMap[score];

  return {
    score,
    labelSw: meta.sw,
    labelEn: meta.en,
    barColor: meta.color,
    okForRegister,
    checks: {
      minLength,
      hasLetter,
      hasNumber,
      hasUpper,
      hasSymbol,
      notCommon,
      notPersonal,
    },
    errorSw,
    errorEn,
  };
}

export async function sha256Hex(raw: string): Promise<string> {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    globalThis.crypto.subtle &&
    typeof TextEncoder !== 'undefined'
  ) {
    const bytes = new TextEncoder().encode(raw);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error('Kivinjari hiki hakiauni usimbaji wa kiusalama (SHA-256). Tafadhali tumia kivinjari cha kisasa.');
}

export function generateStrongPassword(): string {
  const uppers = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lowers = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = uppers + lowers + digits + symbols;

  const pick = (pool: string) => pool[randomInt(0, pool.length - 1)];
  const chars = [
    pick(uppers),
    pick(uppers),
    pick(lowers),
    pick(lowers),
    pick(lowers),
    pick(digits),
    pick(digits),
    pick(symbols),
    pick(all),
    pick(all),
    pick(all),
    pick(all),
  ];

  // Fisher-Yates shuffle with CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(0, i);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

function readGuardStore(): Record<string, AuthGuardEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(GUARD_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeGuardStore(store: Record<string, AuthGuardEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUARD_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota restrictions
  }
}

export function getAuthLockoutRemainingSec(scope: AuthGuardScope): number {
  const store = readGuardStore();
  const entry = store[scope];
  if (!entry || !entry.lockedUntilMs) return 0;
  const diff = entry.lockedUntilMs - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

export function recordAuthFailure(scope: AuthGuardScope): {
  failures: number;
  lockSeconds: number;
} {
  const store = readGuardStore();
  const prev = store[scope];
  const now = Date.now();
  const resetWindowMs = 15 * 60 * 1000;
  const baseFailures = prev && now - prev.lastAttemptMs < resetWindowMs ? prev.failures : 0;
  const failures = baseFailures + 1;

  let lockSeconds = 0;
  if (failures >= 9) {
    lockSeconds = 300;
  } else if (failures >= 7) {
    lockSeconds = 60;
  } else if (failures >= 5) {
    lockSeconds = 30;
  }

  store[scope] = {
    failures,
    lastAttemptMs: now,
    lockedUntilMs: lockSeconds > 0 ? now + lockSeconds * 1000 : 0,
  };
  writeGuardStore(store);
  return { failures, lockSeconds };
}

export function clearAuthFailures(scope: AuthGuardScope): void {
  const store = readGuardStore();
  if (scope in store) {
    delete store[scope];
    writeGuardStore(store);
  }
}

function randomInt(min: number, max: number): number {
  const range = max - min + 1;
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return min + (arr[0] % range);
  }
  return min + Math.floor(Math.random() * range);
}

export function generateSecurityChallenge(): AuthChallenge {
  const a = randomInt(2, 9);
  const b = randomInt(1, 9);
  return {
    a,
    b,
    answer: a + b,
    label: `${a} + ${b} = ?`,
  };
}
