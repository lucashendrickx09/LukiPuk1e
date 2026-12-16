// Talks to the sync database (Supabase), and owns the sync code.
//
// Plain fetch against Supabase's REST endpoint for the two functions in
// supabase/stockpile-sync.sql — no client library, since that is all we call.

const URL = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** False until the build is given a Supabase URL and public key. */
export function syncConfigured(): boolean {
  return !!(URL && KEY);
}

/** Thrown with a message meant for the person, not a stack trace. */
export class SyncError extends Error {}

export interface RemoteDoc {
  version: number;
  data: Record<string, unknown>;
  updatedAt: string;
}

async function rpc<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  if (!syncConfigured()) throw new SyncError('Sync is not set up for this build.');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: KEY,
  };
  // Legacy anon keys are JWTs and also go in Authorization. The newer
  // publishable keys (sb_publishable_…) are not JWTs and must not.
  if (KEY.split('.').length === 3) headers.Authorization = `Bearer ${KEY}`;

  let res: Response;
  try {
    res = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  } catch {
    throw new SyncError('Could not reach the sync server. Changes are kept on this device and sync when you are back online.');
  }
  const text = await res.text();
  if (!res.ok) {
    let code = '';
    let message = text;
    try {
      const j = JSON.parse(text) as { code?: string; message?: string };
      code = j.code ?? '';
      message = j.message ?? text;
    } catch {
      // not JSON
    }
    if (res.status === 404 || code === 'PGRST202') {
      throw new SyncError(
        'The sync database is not set up yet: run supabase/stockpile-sync.sql in your Supabase project.',
      );
    }
    if (res.status === 401 || res.status === 403) {
      throw new SyncError('The sync server rejected this app’s key. Check the Supabase key in the repo settings.');
    }
    throw new SyncError(`Sync failed (${res.status}): ${message.slice(0, 160)}`);
  }
  return JSON.parse(text) as T;
}

interface Row {
  server_version: number;
  server_data: Record<string, unknown>;
  server_updated_at: string;
}

export async function pullDoc(id: string): Promise<RemoteDoc | null> {
  const rows = await rpc<Row[]>('stockpile_pull', { p_id: id });
  const r = rows[0];
  return r ? { version: Number(r.server_version), data: r.server_data, updatedAt: r.server_updated_at } : null;
}

export async function pushDoc(
  id: string,
  data: Record<string, unknown>,
  base: number,
): Promise<{ ok: boolean; doc: RemoteDoc }> {
  const rows = await rpc<(Row & { ok: boolean })[]>('stockpile_push', {
    p_id: id,
    p_data: data,
    p_base: base,
  });
  const r = rows[0];
  if (!r) throw new SyncError('The sync server gave an empty answer.');
  return {
    ok: r.ok,
    doc: { version: Number(r.server_version), data: r.server_data, updatedAt: r.server_updated_at },
  };
}

// ------------------------------------------------------------------- codes

/** No 0/O, 1/I/L: the code gets typed by hand on a second device. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LEN = 16; // 31^16 ≈ 2^79

function secureRandomBytes(n: number): Uint8Array {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c?.getRandomValues) {
    // A guessable code would expose the portfolio, so there is no Math.random
    // fallback. Every browser has this; it is missing only on bare native.
    throw new SyncError('This device cannot create a secure sync code. Create it on the web app instead.');
  }
  return c.getRandomValues(new Uint8Array(n));
}

/** A new random code, shown as XXXX-XXXX-XXXX-XXXX. */
export function newSyncCode(): string {
  let out = '';
  while (out.length < CODE_LEN) {
    for (const b of secureRandomBytes(32)) {
      // Rejection sampling: 248 = 31 × 8, so every character is equally likely.
      if (b < 248 && out.length < CODE_LEN) out += ALPHABET[b % 31];
    }
  }
  return out.match(/.{4}/g)!.join('-');
}

/** Accepts the code however it was typed: spacing, dashes and case ignored. */
export function normalizeCode(input: string): string {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return raw.length === CODE_LEN ? raw.match(/.{4}/g)!.join('-') : raw;
}

export function codeLooksValid(code: string): boolean {
  return /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code);
}

/** The database row id: SHA-256 of the code, so the code never leaves the device. */
export async function rowIdFor(code: string): Promise<string> {
  const subtle = (globalThis as { crypto?: Crypto }).crypto?.subtle;
  if (!subtle) throw new SyncError('This browser cannot hash the sync code (it needs HTTPS).');
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode('stockpile:v1:' + code));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
