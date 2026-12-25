// Keeps progress with the player's claude.ai account when the page is opened there, so it is the same on every device.
// Anywhere else, or if the account may not store anything, this does nothing and the browser's own copy is used.
import { gains } from './save.js';

/** What goes to the account: everything but the settings, which belong to the device. */
const pack = (d) => { const { set, auto, ...rest } = d; void set; void auto; return JSON.parse(JSON.stringify(rest)); };
const FINAL = new Set(['invalid_argument', 'quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error']);

/** o: {save, idle(): true while no flight is running, joined(n): something came in from another device (2: progress, 1: only choices)} */
export async function cloud(C, { save, idle, joined, wait = 1500 }) {
  if (!C?.use) return null; const [db, user] = await Promise.all(['db', 'user'].map((n) => Promise.resolve(C.use(n)).catch(() => null))); let id = null; try { id = db && user ? await user.id() : null; } catch { id = null; } if (!id) return null;
  const doc = db.doc(`data/users/${id}/save`), S = { on: true, sure: false }; let come = null, held = '', touched = false, mixing = false, busy = false, timer = 0, tries = 0;
  const later = (ms = wait) => { if (S.on && S.sure && !timer) timer = setTimeout(push, ms); }, need = () => save.d.at > 0 && (touched || gains(save.d) !== held);
  async function push() {
    timer = 0; if (come) S.take(); if (!S.on || !S.sure || busy || come || !need()) return; // never over something not joined in yet
    busy = true; const d = pack(save.d), g = gains(save.d); touched = false;
    try { await doc.set(d); held = g; tries = 0; save.kept = 'account'; } catch (e) { touched = true; if (FINAL.has(e?.code) || ++tries > 6) { S.on = false; save.kept = 'browser'; } else { busy = false; later(3000 + Math.random() * 5000 * tries); return; } }
    busy = false; if (need()) later();
  }
  /** Joins what arrived, but never in the middle of a flight. */
  S.take = () => { if (!come || !idle()) return; const d = come; come = null; mixing = true; const changed = save.merge(d); mixing = false; if (changed) joined?.(changed); if (need()) later(); };
  S.flush = () => { if (timer) { clearTimeout(timer); push(); } };
  S.stop = doc.onSnapshot((s) => { if (s.exists && !s.metadata?.hasPendingWrites) { come = s.data(); held = gains(come); save.kept = 'account'; if (held === gains(save.d) && save.d.at) come = null; } if (!s.metadata?.fromCache) S.sure = true; S.take(); if (need()) later(); }, () => { S.on = false; save.kept = 'browser'; });
  save.on(() => { if (!mixing) { touched = true; later(); } }); return S;
}
