// Password-based encryption for the portfolio file kept in the public repo.
//
// The repo — and the GitHub Pages site built from it — is public, so the
// holdings file is published encrypted and only devices with the password
// can read it. This module runs unchanged in the browser and in Node (the
// script that writes the file), because both have WebCrypto.
//
//   key   = PBKDF2-SHA256(password, 16-byte random salt, 600,000 rounds)
//   file  = AES-256-GCM(key, 12-byte random IV, JSON payload)
//
// 600,000 rounds is OWASP's current figure for PBKDF2-SHA256: it costs a
// phone well under a second once, and makes every guess against the public
// file just as slow. GCM also authenticates, so a wrong password or a
// tampered file fails loudly instead of decrypting to garbage.

export const VAULT_ITERATIONS = 600_000;

export interface VaultFile {
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string; // base64
  iv: string; // base64
  ct: string; // base64 ciphertext + GCM tag
}

/** Thrown when the password is wrong or the file has been altered. */
export class WrongPasswordError extends Error {
  constructor() {
    super('That password does not unlock this portfolio.');
  }
}

function subtle(): SubtleCrypto {
  const s = (globalThis as { crypto?: Crypto }).crypto?.subtle;
  if (!s) throw new Error('This browser cannot decrypt (it needs HTTPS).');
  return s;
}

function randomBytes(n: number): Uint8Array {
  return (globalThis as { crypto: Crypto }).crypto.getRandomValues(new Uint8Array(n));
}

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/**
 * Generated passwords look like ABCD-EFGH-JKMN-PQRS. Accept one however it is
 * typed — lowercase, spaces, missing dashes — since getting the capitals
 * right on a 16-character code is not a test anyone should have to pass.
 * Anything that is not a 16-character code is used exactly as typed.
 */
export function normalizePassword(password: string): string {
  const raw = password.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return raw.length === 16 ? raw.match(/.{4}/g)!.join('-') : password.trim();
}

function normalize(password: string): string {
  return normalizePassword(password);
}

/**
 * Derived keys, kept in memory for the life of the page. The portfolio file
 * and the price-history bundle share a salt, so a device pays the deliberately
 * slow derivation once per start rather than once per file.
 */
const keyCache = new Map<string, Promise<CryptoKey>>();

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const id = `${iterations}:${toB64(salt)}:${normalize(password)}`;
  const hit = keyCache.get(id);
  if (hit) return hit;
  const pending = (async () => {
    const base = await subtle().importKey(
      'raw',
      new TextEncoder().encode(normalize(password)),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    return subtle().deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  })();
  keyCache.set(id, pending);
  pending.catch(() => keyCache.delete(id));
  return pending;
}

/**
 * Encrypt `value`. Pass `salt` (base64, from another file) to share that
 * file's key; the IV is always fresh, which is what AES-GCM requires.
 */
export async function encryptJson(
  value: unknown,
  password: string,
  opts: { salt?: string } = {},
): Promise<VaultFile> {
  const salt = opts.salt ? fromB64(opts.salt) : randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveKey(password, salt, VAULT_ITERATIONS);
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return {
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iter: VAULT_ITERATIONS,
    salt: toB64(salt),
    iv: toB64(iv),
    ct: toB64(new Uint8Array(ct)),
  };
}

export async function decryptJson<T>(file: VaultFile, password: string): Promise<T> {
  if (file?.v !== 1 || file.kdf !== 'PBKDF2-SHA256') throw new Error('Unrecognised portfolio file.');
  const key = await deriveKey(password, fromB64(file.salt), file.iter);
  let plain: ArrayBuffer;
  try {
    plain = await subtle().decrypt(
      { name: 'AES-GCM', iv: fromB64(file.iv) as BufferSource },
      key,
      fromB64(file.ct) as BufferSource,
    );
  } catch {
    throw new WrongPasswordError();
  }
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

/** A short fingerprint of a file, to tell whether it changed since last time. */
export function fingerprint(file: VaultFile): string {
  return file.iv + ':' + file.ct.length + ':' + file.ct.slice(-16);
}
