import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { mergePositions, positionsFrom, samePositions } from '@/lib/merge';
import { getSecret, KEYS, setSecret } from '@/lib/secure';
import { mergeCandles, readCache, writeCache } from '@/api/stooq';
import { ChartBundle, unpackSeries } from '@/lib/chartBundle';
import { decryptJson, fingerprint, normalizePassword, VaultFile, WrongPasswordError } from '@/lib/vault';
import { usePortfolio } from '@/store/portfolio';
import { Candle, Position } from '@/types';

// Your portfolio, published in the repo.
//
// public/data/portfolio.enc.json holds your holdings, encrypted, and GitHub
// Pages serves it beside the app. A device unlocks it once with the password,
// keeps the password, and from then on loads the holdings on every start —
// so the phone and the computer show the same portfolio with no account
// anywhere.
//
// When the file is updated (a new commit), each device folds the change in
// against the copy it last loaded, using the same three-way merge as sync. So
// "TSM went from 12 to 10 shares" in the file lands as an edit, and a holding
// you added on one device in the meantime is kept rather than wiped.

const RECHECK_MS = 15 * 60 * 1000;

export type PortfolioFileStatus = 'checking' | 'none' | 'locked' | 'unlocked' | 'error';

export type UnlockOutcome =
  | { kind: 'unlocked'; holdings: number }
  | { kind: 'conflict'; device: number; file: number };

interface Payload {
  schema: number;
  updated?: string;
  positions: unknown[];
}

interface State {
  // ---- persisted
  /** Fingerprint of the file last applied on this device. */
  appliedPrint: string | null;
  /** The file's positions as last applied — the merge base for the next one. */
  base: Position[] | null;
  /** The file's own "updated" date, for display. */
  updated: string | null;

  // ---- runtime
  status: PortfolioFileStatus;
  error: string | null;
  /**
   * Bumped each time your holdings' price history is loaded from the
   * encrypted bundle, so screens that already gave up on a chart try again.
   */
  chartsVersion: number;

  /** Fetch the file and, if this device has the password, apply it. */
  check: () => Promise<void>;
  unlock: (password: string, replace?: boolean) => Promise<UnlockOutcome>;
  /** Throws unless this is the saved portfolio's password. Changes nothing. */
  checkPassword: (password: string) => Promise<void>;
  /** Forget the password here. Holdings already loaded stay. */
  forget: () => Promise<void>;
}

let latest: VaultFile | null = null;
let lastCheck = 0;
let watching = false;

function fileUrl(name = 'portfolio.enc.json'): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const base = (globalThis as { __STOCKPILE_BASE__?: string }).__STOCKPILE_BASE__ ?? '';
  // Pages caches for ten minutes; a fresh copy matters right after an update.
  return `${base}/data/${name}?t=${Date.now()}`;
}

async function fetchFile(name?: string): Promise<VaultFile | null> {
  const url = fileUrl(name);
  if (!url) return null;
  const res = await fetch(url, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Could not load the saved portfolio (${res.status}).`);
  const text = await res.text();
  // The static host answers unknown paths with the app's HTML page.
  if (!text.trim().startsWith('{')) return null;
  return JSON.parse(text) as VaultFile;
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

const symbolCount = (ps: Position[]) => new Set(ps.map((p) => p.symbol)).size;

/**
 * Your holdings' price history, published by the nightly job encrypted with
 * the same password (a plain chart file per holding would announce which
 * stocks you own). Decrypted here and written into the same per-day cache the
 * charts already read, so nothing downstream needs to know where it came from.
 * Returns how many holdings got a chart.
 */
async function loadChartBundle(password: string): Promise<number> {
  const file = await fetchFile('portfolio-charts.enc.json');
  if (!file) return 0;
  const bundle = await decryptJson<ChartBundle>(file, password);
  let n = 0;
  for (const [symbol, packed] of Object.entries(bundle.charts ?? {})) {
    const candles = unpackSeries(packed);
    if (candles.length < 2) continue;
    n++;
    // The bundle keeps months; a copy fetched on this device may hold five
    // years with volume. Keep the deeper one when it is as recent, and
    // otherwise lay the bundle's newer days over it.
    const have = await readCache(symbol);
    const last = (c: Candle[]) => c[c.length - 1]?.date ?? '';
    if (have?.deep && last(have.candles) >= last(candles)) continue;
    await writeCache(symbol, mergeCandles(have?.candles ?? [], candles));
  }
  return n;
}

export const usePortfolioFile = create<State>()(
  persist(
    (set, get) => {
      /**
       * Bring this device in line with the file. `replace` is only for the
       * first unlock, when this device's own holdings should be dropped.
       */
      const apply = (payload: Payload, print: string, replace: boolean) => {
        const remote = positionsFrom(payload as unknown as Record<string, unknown>);
        const local = usePortfolio.getState().positions;
        const base = get().base;

        let next: Position[];
        if (base === null) {
          next = replace || local.length === 0 || samePositions(local, remote) ? remote : local;
        } else if (get().appliedPrint === print) {
          next = local; // nothing new in the file
        } else {
          next = mergePositions(base, local, remote);
        }
        if (!samePositions(next, local)) usePortfolio.setState({ positions: next });
        set({
          appliedPrint: print,
          base: remote,
          updated: payload.updated ?? null,
          status: 'unlocked',
          error: null,
        });
        return symbolCount(next);
      };

      /** Load the history bundle in the background; a failure only costs charts. */
      const charts = (password: string) => {
        loadChartBundle(password)
          .then((n) => {
            if (n > 0) set({ chartsVersion: get().chartsVersion + 1 });
          })
          .catch(() => {
            // No bundle yet, or offline: the charts fall back as before.
          });
      };

      return {
        appliedPrint: null,
        base: null,
        updated: null,
        status: 'checking',
        error: null,
        chartsVersion: 0,

        check: async () => {
          await Promise.all([whenHydrated(usePortfolio), whenHydrated(usePortfolioFile)]);
          lastCheck = Date.now();
          if (!watching && Platform.OS === 'web' && typeof document !== 'undefined') {
            watching = true;
            document.addEventListener('visibilitychange', () => {
              if (document.visibilityState === 'visible' && Date.now() - lastCheck > RECHECK_MS) {
                get().check();
              }
            });
          }
          try {
            const file = await fetchFile();
            latest = file;
            if (!file) {
              set({ status: 'none', error: null });
              return;
            }
            const password = await getSecret(KEYS.portfolioPassword);
            if (!password) {
              set({ status: 'locked', error: null });
              return;
            }
            try {
              const payload = await decryptJson<Payload>(file, password);
              apply(payload, fingerprint(file), false);
              charts(password);
            } catch (e) {
              if (e instanceof WrongPasswordError) {
                // The file was re-encrypted with a new password.
                await setSecret(KEYS.portfolioPassword, '');
                set({
                  status: 'locked',
                  error: 'The saved password no longer opens your portfolio — it may have been changed. Enter the new one.',
                });
                return;
              }
              throw e;
            }
          } catch (e) {
            // Offline or the host is down: keep what this device already has.
            set({
              status: get().appliedPrint ? 'unlocked' : 'error',
              error: e instanceof Error ? e.message : 'Could not load the saved portfolio.',
            });
          }
        },

        unlock: async (password, replace = false): Promise<UnlockOutcome> => {
          await whenHydrated(usePortfolio);
          const file = latest ?? (await fetchFile());
          if (!file) throw new Error('There is no saved portfolio in the repo yet.');
          latest = file;
          const payload = await decryptJson<Payload>(file, password);
          const remote = positionsFrom(payload as unknown as Record<string, unknown>);
          const local = usePortfolio.getState().positions;
          if (get().base === null && !replace && local.length > 0 && !samePositions(local, remote)) {
            return { kind: 'conflict', device: symbolCount(local), file: symbolCount(remote) };
          }
          const holdings = apply(payload, fingerprint(file), replace);
          await setSecret(KEYS.portfolioPassword, normalizePassword(password));
          charts(password);
          return { kind: 'unlocked', holdings };
        },

        checkPassword: async (password) => {
          const file = latest ?? (await fetchFile());
          if (!file) throw new Error('There is no saved portfolio in the repo to check that against.');
          await decryptJson<Payload>(file, password);
        },

        forget: async () => {
          await setSecret(KEYS.portfolioPassword, '');
          set({ appliedPrint: null, base: null, status: latest ? 'locked' : 'none', error: null });
        },
      };
    },
    {
      name: 'stockpile.portfolioFile',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ appliedPrint: s.appliedPrint, base: s.base, updated: s.updated }) as State,
    },
  ),
);
