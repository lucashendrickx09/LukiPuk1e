import { create } from 'zustand';
import {
  codeMatches,
  DEFAULT_AFTER,
  FREE_TRIES,
  loadLock,
  SavedLock,
  saveLock,
  sealCode,
  waitAfter,
} from '@/lib/passcode';

// The lock screen's state. Nothing here says "unlocked" on disk: every time
// the app starts it reads the saved passcode and begins locked.

/**
 * boot    — the saved lock hasn't been read yet; the page stays covered.
 * open    — in the app.
 * locked  — asking for the passcode.
 * setup   — choosing one, on first use or from Settings.
 * change  — asking for the current one, then choosing another.
 * disable — asking for the current one, then turning the lock off.
 */
export type LockPhase = 'boot' | 'open' | 'locked' | 'setup' | 'change' | 'disable';

export type TryResult = { ok: true } | { ok: false; until: number; left: number };

interface LockState {
  phase: LockPhase;
  /** Setting up for the first time: there is no app to go back to yet. */
  firstRun: boolean;
  enabled: boolean;
  /** Minutes away before the passcode is asked for again. */
  after: number;
  /** When the pad opens again after too many wrong tries (0 = it is open). */
  until: number;

  boot: () => Promise<void>;
  lock: () => void;
  /** Open one of the flows that start from Settings. */
  start: (flow: 'setup' | 'change' | 'disable') => void;
  tryCode: (code: string) => Promise<TryResult>;
  setCode: (code: string) => Promise<void>;
  turnOff: () => Promise<void>;
  setAfter: (minutes: number) => Promise<void>;
  /** The lock screen has finished leaving. */
  release: () => void;
}

const blank = (): SavedLock => ({ v: 1, on: false, after: DEFAULT_AFTER, fails: 0, until: 0 });

export const useLock = create<LockState>()((set, get) => ({
  phase: 'boot',
  firstRun: false,
  enabled: false,
  after: DEFAULT_AFTER,
  until: 0,

  boot: async () => {
    if (get().phase !== 'boot') return;
    const saved = await loadLock();
    if (!saved) {
      set({ phase: 'setup', firstRun: true });
      return;
    }
    set({ phase: saved.on ? 'locked' : 'open', enabled: saved.on, after: saved.after, until: saved.until });
  },

  lock: () => {
    const { enabled, phase } = get();
    // Mid-change counts as open: someone else could be finishing it.
    if (enabled && (phase === 'open' || phase === 'change' || phase === 'disable')) set({ phase: 'locked' });
  },

  start: (flow) => set({ phase: flow, firstRun: false }),

  tryCode: async (code) => {
    // Read afresh: another tab may have changed the code or used up tries.
    const saved = await loadLock();
    if (!saved?.on) return { ok: true };
    if (saved.until > Date.now()) {
      set({ until: saved.until });
      return { ok: false, until: saved.until, left: 0 };
    }
    if (await codeMatches(saved, code)) {
      if (saved.fails || saved.until) await saveLock({ ...saved, fails: 0, until: 0 });
      set({ until: 0 });
      return { ok: true };
    }
    const fails = saved.fails + 1;
    const wait = waitAfter(fails);
    const until = wait ? Date.now() + wait : 0;
    await saveLock({ ...saved, fails, until });
    set({ until });
    return { ok: false, until, left: Math.max(0, FREE_TRIES - fails) };
  },

  setCode: async (code) => {
    const saved = (await loadLock()) ?? blank();
    await saveLock({ v: 1, on: true, ...(await sealCode(code)), after: saved.after, fails: 0, until: 0 });
    set({ enabled: true, after: saved.after, until: 0 });
  },

  turnOff: async () => {
    await saveLock({ ...blank(), after: get().after });
    set({ enabled: false, until: 0 });
  },

  setAfter: async (minutes) => {
    set({ after: minutes });
    const saved = await loadLock();
    if (saved) await saveLock({ ...saved, after: minutes });
  },

  release: () => set({ phase: 'open', firstRun: false }),
}));
