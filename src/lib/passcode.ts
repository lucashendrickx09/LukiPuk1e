// Storing and checking the lock screen's passcode.
//
// What this protects against: someone picking up your unlocked phone or
// sitting down at your computer. What it does not: it is a lock on the app's
// front door, not encryption. Holdings and keys saved on this device are
// stored the same way they were before, and four symbols (10,000
// combinations) could be guessed quickly by anyone able to read the browser's
// storage directly. The hash is there so the passcode itself, which people
// reuse for phones and cards, is never written down.

import { getSecret, KEYS, setSecret } from '@/lib/secure';

const ITERATIONS = 210_000;

export interface SavedLock {
  v: 1;
  on: boolean;
  /** PBKDF2-SHA256 of the code, where the platform has WebCrypto (every browser). */
  salt?: string;
  hash?: string;
  iter?: number;
  /** The code itself. Only on native, where this lives in the device keychain. */
  code?: string;
  /** Minutes away from the app before it asks again. */
  after: number;
  /** Wrong tries in a row, and when the pad opens again after too many. */
  fails: number;
  until: number;
}

export const DEFAULT_AFTER = 5;
export const FREE_TRIES = 5;
const WAITS = [30, 60, 5 * 60, 15 * 60];

/** How long the pad stays closed after this many wrong tries in a row, in ms. */
export function waitAfter(fails: number): number {
  if (fails < FREE_TRIES) return 0;
  return WAITS[Math.min(fails - FREE_TRIES, WAITS.length - 1)] * 1000;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((h) => parseInt(h, 16)));

function webCrypto(): Crypto | null {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  return c?.subtle ? c : null;
}

async function derive(c: Crypto, code: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await c.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await c.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    256,
  );
  return hex(new Uint8Array(bits));
}

/** The part of a SavedLock that identifies the code. */
export async function sealCode(code: string): Promise<Pick<SavedLock, 'salt' | 'hash' | 'iter' | 'code'>> {
  const c = webCrypto();
  if (!c) return { code };
  const salt = c.getRandomValues(new Uint8Array(16));
  return { salt: hex(salt), hash: await derive(c, code, salt, ITERATIONS), iter: ITERATIONS };
}

export async function codeMatches(saved: SavedLock, code: string): Promise<boolean> {
  if (saved.hash && saved.salt && saved.iter) {
    const c = webCrypto();
    return !!c && (await derive(c, code, unhex(saved.salt), saved.iter)) === saved.hash;
  }
  return saved.code !== undefined && saved.code === code;
}

export async function loadLock(): Promise<SavedLock | null> {
  const raw = await getSecret(KEYS.lock);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as SavedLock;
    if (s?.v !== 1) return null;
    if (s.on && !s.hash && s.code === undefined) return null;
    return s;
  } catch {
    return null;
  }
}

export const saveLock = (saved: SavedLock) => setSecret(KEYS.lock, JSON.stringify(saved));
