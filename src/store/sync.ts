import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { mergePositions, positionsFrom, samePositions } from '@/lib/merge';
import { getSecret, KEYS, setSecret } from '@/lib/secure';
import {
  codeLooksValid,
  newSyncCode,
  normalizeCode,
  pullDoc,
  pushDoc,
  RemoteDoc,
  rowIdFor,
  syncConfigured,
  SyncError,
} from '@/lib/syncApi';
import { usePortfolio } from '@/store/portfolio';
import { Position } from '@/types';

// Keeps the portfolio the same on every device that has the sync code.
//
// The rules, in order of importance:
//   1. Never upload before this device's portfolio has loaded from storage —
//      an upload of the empty pre-load state would wipe every other device.
//   2. Never overwrite a change silently. Writes carry the version they were
//      based on; if another device got there first, its changes are merged
//      with ours (see lib/merge.ts) and the result is written instead.
//   3. A change made offline is remembered (`dirty`) and goes up next time.

const PUSH_DEBOUNCE_MS = 1200;
const POLL_MS = 30_000;
const RETRY_MS = 15_000;
const SCHEMA = 1;

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'error';

export type JoinOutcome =
  | { kind: 'joined'; holdings: number }
  | { kind: 'not-found' }
  | { kind: 'conflict'; device: number; cloud: number };

interface SyncState {
  // ---- persisted
  enabled: boolean;
  /** Server version this device last agreed with; 0 = never synced. */
  version: number;
  /** The positions as of that version — the common ancestor for merges. */
  base: Position[] | null;
  /** Local changes not yet uploaded. */
  dirty: boolean;
  lastSyncedAt: number | null;

  // ---- runtime
  status: SyncStatus;
  error: string | null;

  /** Start listening for changes. Idempotent; called once from the root layout. */
  start: () => void;
  /** Turn sync on with this device's portfolio. Returns the new code. */
  create: () => Promise<string>;
  /** Join an existing sync. `choice` settles a both-sides-have-data conflict. */
  join: (code: string, choice?: 'cloud' | 'device') => Promise<JoinOutcome>;
  syncNow: () => Promise<void>;
  /** Stop syncing on this device. Its holdings stay; so does the cloud copy. */
  turnOff: () => Promise<void>;
  getCode: () => Promise<string | null>;
}

// ------------------------------------------------------------ module state

let started = false;
/** True while we write downloaded positions into the portfolio store. */
let applying = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let running: Promise<void> | null = null;
let rerun = false;
let cachedId: { code: string; id: string } | null = null;

async function currentId(): Promise<string | null> {
  const code = await getSecret(KEYS.syncCode);
  if (!code) return null;
  if (cachedId?.code !== code) cachedId = { code, id: await rowIdFor(code) };
  return cachedId.id;
}

function localPositions(): Position[] {
  return usePortfolio.getState().positions;
}

/** Replace this device's positions with synced ones without counting it as a local edit. */
function applyLocal(positions: Position[]) {
  if (samePositions(positions, localPositions())) return;
  applying = true;
  try {
    usePortfolio.setState({ positions });
  } finally {
    applying = false;
  }
}

function docFor(positions: Position[]): Record<string, unknown> {
  return { schema: SCHEMA, positions, savedAt: new Date().toISOString() };
}

function whenHydrated(store: { persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void } }) {
  if (store.persist.hasHydrated()) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const unsub = store.persist.onFinishHydration(() => {
      unsub();
      resolve();
    });
  });
}

function visible(): boolean {
  if (Platform.OS === 'web' && typeof document !== 'undefined') return document.visibilityState !== 'hidden';
  return AppState.currentState === 'active';
}

export const useSync = create<SyncState>()(
  persist(
    (set, get) => {
      /** Record agreement with the server at `version` on `positions`. */
      const settle = (version: number, positions: Position[]) => {
        // If the person edited while the request was in flight, the store
        // holds a newer array than the one we synced: stay dirty and go again.
        const changedMeanwhile = localPositions() !== positions && !samePositions(localPositions(), positions);
        set({
          version,
          base: positions,
          dirty: changedMeanwhile,
          lastSyncedAt: Date.now(),
          status: 'idle',
          error: null,
        });
        if (changedMeanwhile) schedule(PUSH_DEBOUNCE_MS);
      };

      /** One full round: upload ours, or fold in theirs, until both sides agree. */
      const reconcile = async () => {
        const id = await currentId();
        if (!id || !get().enabled) return;
        set({ status: 'syncing' });

        for (let attempt = 0; attempt < 5; attempt++) {
          const { version, base, dirty } = get();
          const local = localPositions();

          if (!dirty) {
            const remote = await pullDoc(id);
            if (!remote) {
              // The cloud copy is gone (deleted by hand?). Put ours back.
              set({ version: 0, dirty: true });
              continue;
            }
            if (remote.version === version) return settle(version, local);
            const theirs = positionsFrom(remote.data);
            const merged = mergePositions(base ?? theirs, local, theirs);
            applyLocal(merged);
            if (samePositions(merged, theirs)) return settle(remote.version, localPositions());
            set({ version: remote.version, base: theirs, dirty: true });
            continue;
          }

          const res = await pushDoc(id, docFor(local), version);
          if (res.ok) return settle(res.doc.version, local);
          // Another device wrote first. Fold its changes in and try again.
          const theirs = positionsFrom(res.doc.data);
          const merged = mergePositions(base ?? theirs, local, theirs);
          applyLocal(merged);
          set({ version: res.doc.version, base: theirs, dirty: true });
        }
        throw new SyncError('Sync kept colliding with another device. It will try again shortly.');
      };

      /** Run reconcile, never two at once; a request mid-run queues one more. */
      const run = (): Promise<void> => {
        if (running) {
          rerun = true;
          return running;
        }
        running = (async () => {
          try {
            do {
              rerun = false;
              await reconcile();
            } while (rerun);
          } catch (e) {
            set({
              status: 'error',
              error: e instanceof SyncError ? e.message : 'Sync failed. It will try again shortly.',
            });
            schedule(RETRY_MS);
          } finally {
            running = null;
          }
        })();
        return running;
      };

      const schedule = (delay: number) => {
        if (!get().enabled) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          run();
        }, delay);
      };

      return {
        enabled: false,
        version: 0,
        base: null,
        dirty: false,
        lastSyncedAt: null,
        status: 'off',
        error: null,

        start: () => {
          if (started || !syncConfigured()) return;
          started = true;
          (async () => {
            // Rule 1: nothing happens until both stores have loaded.
            await Promise.all([whenHydrated(usePortfolio), whenHydrated(useSync)]);
            set({ status: get().enabled ? 'idle' : 'off' });

            usePortfolio.subscribe((s, prev) => {
              if (applying || s.positions === prev.positions || !get().enabled) return;
              set({ dirty: true });
              schedule(PUSH_DEBOUNCE_MS);
            });

            const onVisible = () => {
              if (visible()) schedule(0);
            };
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              document.addEventListener('visibilitychange', onVisible);
              window.addEventListener('focus', onVisible);
              window.addEventListener('online', onVisible);
            } else {
              AppState.addEventListener('change', onVisible);
            }
            setInterval(() => {
              if (visible()) schedule(0);
            }, POLL_MS);

            if (get().enabled) schedule(0);
          })();
        },

        create: async () => {
          await whenHydrated(usePortfolio);
          for (let i = 0; i < 3; i++) {
            const code = newSyncCode();
            const id = await rowIdFor(code);
            const local = localPositions();
            const res = await pushDoc(id, docFor(local), 0);
            if (!res.ok) continue; // a collision on a fresh 79-bit code: just draw again
            await setSecret(KEYS.syncCode, code);
            cachedId = { code, id };
            set({ enabled: true });
            settle(res.doc.version, local);
            return code;
          }
          throw new SyncError('Could not create a sync code. Try again.');
        },

        join: async (input, choice) => {
          await whenHydrated(usePortfolio);
          const code = normalizeCode(input);
          if (!codeLooksValid(code)) {
            throw new SyncError('That doesn’t look like a sync code. It is 16 letters and numbers, like ABCD-EFGH-JKMN-PQRS.');
          }
          const id = await rowIdFor(code);
          const remote: RemoteDoc | null = await pullDoc(id);
          // A typo would otherwise silently start a new, empty sync.
          if (!remote) return { kind: 'not-found' };

          const theirs = positionsFrom(remote.data);
          const local = localPositions();
          const finish = async (version: number, positions: Position[]) => {
            await setSecret(KEYS.syncCode, code);
            cachedId = { code, id };
            set({ enabled: true });
            settle(version, positions);
          };

          // Nothing here, or the same holdings: just take the cloud's.
          if (local.length === 0 || samePositions(local, theirs) || choice === 'cloud') {
            applyLocal(theirs);
            await finish(remote.version, localPositions());
            return { kind: 'joined', holdings: new Set(theirs.map((p) => p.symbol)).size };
          }
          if (choice !== 'device') {
            return {
              kind: 'conflict',
              device: new Set(local.map((p) => p.symbol)).size,
              cloud: new Set(theirs.map((p) => p.symbol)).size,
            };
          }
          // Keep this device's: overwrite the cloud at the version we just read.
          const res = await pushDoc(id, docFor(local), remote.version);
          if (!res.ok) throw new SyncError('Another device changed the holdings just now. Try again.');
          await finish(res.doc.version, local);
          return { kind: 'joined', holdings: new Set(local.map((p) => p.symbol)).size };
        },

        syncNow: () => run(),

        turnOff: async () => {
          if (timer) clearTimeout(timer);
          await setSecret(KEYS.syncCode, '');
          cachedId = null;
          set({ enabled: false, version: 0, base: null, dirty: false, status: 'off', error: null });
        },

        getCode: () => getSecret(KEYS.syncCode),
      };
    },
    {
      name: 'stockpile.sync',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) =>
        ({
          enabled: s.enabled,
          version: s.version,
          base: s.base,
          dirty: s.dirty,
          lastSyncedAt: s.lastSyncedAt,
        }) as SyncState,
    },
  ),
);

/** A few words for a status line: "synced 4:31 PM", or null when sync is off. */
export function useSyncLabel(): string | null {
  const enabled = useSync((s) => s.enabled);
  const status = useSync((s) => s.status);
  const dirty = useSync((s) => s.dirty);
  const at = useSync((s) => s.lastSyncedAt);
  if (!enabled) return null;
  if (status === 'syncing') return 'syncing…';
  if (status === 'error') return 'sync paused — see Settings';
  if (dirty) return 'changes waiting to sync';
  if (!at) return 'synced';
  const d = new Date(at);
  return `synced ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}
