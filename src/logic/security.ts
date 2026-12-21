export type LockAfterMinutes = 1 | 5 | 15 | 0; // 0 = never

export const DEFAULT_LOCK_AFTER_MINUTES: LockAfterMinutes = 5;
export const LOCK_AFTER_OPTIONS: ReadonlyArray<LockAfterMinutes> = [1, 5, 15, 0];
export const LAST_ACTIVE_STORAGE_KEY = 'tutor-tracker:lastActiveAt';

export const PIN_BACKGROUND_LOCK_MS = DEFAULT_LOCK_AFTER_MINUTES * 60_000;
export const PIN_MAX_ATTEMPTS_BEFORE_LOCKOUT = 5;
export const PIN_BASE_LOCKOUT_SECONDS = 30;
export const PIN_MAX_LOCKOUT_SECONDS = 3600;

export interface SecurityQuestionOption {
  id: string;
  am: string;
  en: string;
}

export const SECURITY_QUESTIONS: SecurityQuestionOption[] = [
  {
    id: 'mother_name',
    am: 'የእናትዎ የመጀመሪያ ስም ማን ነው?',
    en: "What is your mother's first name?",
  },
  {
    id: 'first_school',
    am: 'የመጀመሪያ ትምህርት ቤትዎ ስም ማን ነበር?',
    en: 'What was the name of your first school?',
  },
  {
    id: 'favourite_teacher',
    am: 'የሚወዱት መምህር ስም ማን ነበር?',
    en: 'Who was your favourite teacher?',
  },
  {
    id: 'birth_city',
    am: 'የተወለዱበት ከተማ የት ነው?',
    en: 'What city were you born in?',
  },
];

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function normalizeSecurityAnswer(answer: string): string {
  return answer.trim().replace(/\s+/g, ' ').toLowerCase();
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const buffer = new ArrayBuffer(Math.floor(clean.length / 2));
  const out = new Uint8Array(buffer);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function generateSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashSecret(secret: string, saltHex: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

export async function verifySecret(
  secret: string,
  saltHex: string,
  expectedHashHex: string,
): Promise<boolean> {
  if (!saltHex || !expectedHashHex) {
    return false;
  }
  const actual = await hashSecret(secret, saltHex);
  if (actual.length !== expectedHashHex.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual.charCodeAt(i) ^ expectedHashHex.charCodeAt(i);
  }
  return diff === 0;
}

export function getPinLockoutSeconds(failedAttempts: number): number {
  if (failedAttempts < PIN_MAX_ATTEMPTS_BEFORE_LOCKOUT) {
    return 0;
  }
  const exponent = failedAttempts - PIN_MAX_ATTEMPTS_BEFORE_LOCKOUT;
  const seconds = PIN_BASE_LOCKOUT_SECONDS * 2 ** exponent;
  return Math.min(seconds, PIN_MAX_LOCKOUT_SECONDS);
}

export function getRemainingLockoutSeconds(
  pinLockedUntil: string | undefined,
  nowMs: number,
): number {
  if (!pinLockedUntil) {
    return 0;
  }
  const untilMs = Date.parse(pinLockedUntil);
  if (Number.isNaN(untilMs) || untilMs <= nowMs) {
    return 0;
  }
  return Math.ceil((untilMs - nowMs) / 1000);
}

export function shouldLockAfterBackground(
  hiddenAtMs: number | null,
  nowMs: number,
  timeoutMs: number = PIN_BACKGROUND_LOCK_MS,
): boolean {
  if (hiddenAtMs == null) {
    return false;
  }
  return nowMs - hiddenAtMs >= timeoutMs;
}

export function isValidLockAfterMinutes(value: unknown): value is LockAfterMinutes {
  return value === 1 || value === 5 || value === 15 || value === 0;
}

export function parseLastActiveAt(raw: string | null): number | null {
  if (!raw) {
    return null;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export function shouldLockByInactivity(params: {
  hasPin: boolean;
  lockAfterMinutes: LockAfterMinutes;
  lastActiveAtMs: number | null;
  nowMs: number;
}): boolean {
  const { hasPin, lockAfterMinutes, lastActiveAtMs, nowMs } = params;
  if (!hasPin) {
    return false;
  }
  if (lockAfterMinutes === 0) {
    return false;
  }
  if (lastActiveAtMs == null) {
    return true;
  }
  return nowMs - lastActiveAtMs > lockAfterMinutes * 60_000;
}
