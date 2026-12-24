import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { showDialog } from '@/components/Dialog';
import { Button, Card, StatusLine } from '@/components/ui';
import { syncConfigured, SyncError } from '@/lib/syncApi';
import { usePortfolio } from '@/store/portfolio';
import { useSync } from '@/store/sync';
import { colors, radius, spacing, tabular } from '@/theme';
import { fmtClock } from '@/utils/format';

// "Sync across devices" in Settings.
//
// One device turns sync on and gets a code; every other device joins with the
// code (or a link carrying it). From then on any change on one shows up on the
// others within seconds of them being open.

function pairingLink(code: string): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const base = (globalThis as { __STOCKPILE_BASE__?: string }).__STOCKPILE_BASE__ ?? '';
  return `${window.location.origin}${base}/settings?sync=${encodeURIComponent(code)}`;
}

async function copy(text: string): Promise<boolean> {
  try {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  return false;
}

function holdingsCount(): number {
  return new Set(usePortfolio.getState().positions.map((p) => p.symbol)).size;
}

export function SyncSettings({ initialCode }: { initialCode?: string }) {
  const enabled = useSync((s) => s.enabled);
  const status = useSync((s) => s.status);
  const error = useSync((s) => s.error);
  const dirty = useSync((s) => s.dirty);
  const lastSyncedAt = useSync((s) => s.lastSyncedAt);
  const positions = usePortfolio((s) => s.positions);

  const [code, setCode] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [joinInput, setJoinInput] = useState(initialCode ?? '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; tone: 'muted' | 'warn' } | null>(null);

  useEffect(() => {
    if (enabled) useSync.getState().getCode().then(setCode);
    else setCode(null);
  }, [enabled]);

  useEffect(() => {
    if (initialCode) setJoinInput(initialCode);
  }, [initialCode]);

  const holdings = new Set(positions.map((p) => p.symbol)).size;

  if (!syncConfigured()) {
    return (
      <Card>
        <Text style={styles.lead}>Sync isn’t switched on for this build yet.</Text>
        <Text style={styles.body}>
          It needs a free Supabase database. Once it has one, holdings you add on any device show up
          on all the others.
        </Text>
        <Text style={styles.steps}>
          1. Create a free project at supabase.com.{'\n'}
          2. In its SQL Editor, run supabase/stockpile-sync.sql from this repo.{'\n'}
          3. In the GitHub repo, add the project URL and publishable key as the Actions variables
          VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then redeploy.
        </Text>
      </Card>
    );
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await fn();
    } catch (e) {
      setNote({
        text: e instanceof SyncError ? e.message : 'Something went wrong. Try again.',
        tone: 'warn',
      });
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () => {
    const go = () =>
      run(async () => {
        const c = await useSync.getState().create();
        setCode(c);
        setShowCode(true);
      });
    if (holdingsCount() === 0) {
      showDialog(
        'This device has no holdings',
        'Turn sync on from the device that has your holdings, so it becomes the starting point. Start an empty sync here anyway?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Start empty', onPress: go },
        ],
      );
      return;
    }
    go();
  };

  const join = (choice?: 'cloud' | 'device') =>
    run(async () => {
      const out = await useSync.getState().join(joinInput, choice);
      if (out.kind === 'not-found') {
        setNote({
          text: 'No synced portfolio uses that code. Check it for typos — it is the code shown on the device where you turned sync on.',
          tone: 'warn',
        });
        return;
      }
      if (out.kind === 'conflict') {
        showDialog(
          'Both have holdings',
          `This device has ${out.device} holding${out.device === 1 ? '' : 's'} and the synced portfolio has ${out.cloud}. Which should every device use from now on? The other set is replaced.`,
          [
            { text: `Use the synced ${out.cloud}`, onPress: () => join('cloud') },
            {
              text: `Use this device’s ${out.device}`,
              style: 'destructive',
              onPress: () => join('device'),
            },
            { text: 'Cancel', style: 'cancel' },
          ],
        );
        return;
      }
      setJoinInput('');
      setNote({ text: `Connected. ${out.holdings} holdings are now in sync.`, tone: 'muted' });
    });

  const turnOff = () =>
    showDialog(
      'Stop syncing on this device?',
      'Your holdings stay on this device and in the synced copy. Changes here simply stop reaching your other devices until you join again with the code.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Stop syncing', style: 'destructive', onPress: () => useSync.getState().turnOff() },
      ],
    );

  if (enabled) {
    const link = code ? pairingLink(code) : null;
    const statusText =
      status === 'syncing'
        ? 'Syncing…'
        : status === 'error'
          ? error ?? 'Sync failed.'
          : dirty
            ? 'Changes waiting to sync'
            : lastSyncedAt
              ? `In sync · checked ${fmtClock(lastSyncedAt)}`
              : 'In sync';
    return (
      <Card>
        <View style={styles.statusRow}>
          <View style={[styles.dot, { backgroundColor: status === 'error' ? colors.warn : colors.green }]} />
          <Text style={styles.lead}>
            Syncing {holdings} holding{holdings === 1 ? '' : 's'}
          </Text>
        </View>
        <StatusLine
          text={statusText}
          tone={status === 'error' ? 'warn' : 'muted'}
          onRetry={() => useSync.getState().syncNow()}
          retryLabel="Sync now"
        />

        <Text style={[styles.label, { marginTop: spacing.lg }]}>Sync code</Text>
        <Text style={styles.code} selectable>
          {code ? (showCode ? code : '••••-••••-••••-' + code.slice(-4)) : '…'}
        </Text>
        <Text style={styles.body}>
          Enter this on another device under Settings → Sync to give it the same holdings. Anyone
          with the code can see and change them, so keep it to yourself.
        </Text>

        <View style={styles.btnRow}>
          <Button
            label={showCode ? 'Hide code' : 'Show code'}
            variant="secondary"
            size="sm"
            onPress={() => setShowCode((s) => !s)}
            style={{ flexGrow: 1 }}
          />
          {code ? (
            <Button
              label="Copy code"
              variant="secondary"
              size="sm"
              onPress={async () =>
                setNote(
                  (await copy(code))
                    ? { text: 'Code copied.', tone: 'muted' }
                    : { text: 'Copying isn’t available here — select the code above instead.', tone: 'warn' },
                )
              }
              style={{ flexGrow: 1 }}
            />
          ) : null}
          {link ? (
            <Button
              label="Copy link"
              variant="secondary"
              size="sm"
              onPress={async () =>
                setNote(
                  (await copy(link))
                    ? {
                        text: 'Link copied. Open it on your other device. On an iPhone home-screen app, type the code instead — links open in Safari, which keeps separate data.',
                        tone: 'muted',
                      }
                    : { text: 'Copying isn’t available here.', tone: 'warn' },
                )
              }
              style={{ flexGrow: 1 }}
            />
          ) : null}
        </View>
        {note ? <StatusLine text={note.text} tone={note.tone} /> : null}
        <Button
          label="Stop syncing on this device"
          variant="ghost"
          tone={colors.red}
          size="sm"
          onPress={turnOff}
          style={{ marginTop: spacing.sm }}
        />
      </Card>
    );
  }

  return (
    <Card>
      <Text style={styles.lead}>Keep your holdings the same on every device</Text>
      <Text style={styles.body}>
        Holdings are saved in this browser only, so your phone and your computer each have their
        own copy. Sync links them: a change on one shows up on the others.
      </Text>

      <Text style={[styles.label, { marginTop: spacing.lg }]}>First device — the one with your holdings</Text>
      <Button
        label={holdings > 0 ? `Turn on sync with these ${holdings} holdings` : 'Turn on sync'}
        busy={busy}
        onPress={turnOn}
      />

      <Text style={[styles.label, { marginTop: spacing.lg }]}>Another device — already set up elsewhere</Text>
      <View style={styles.joinRow}>
        <TextInput
          value={joinInput}
          onChangeText={setJoinInput}
          placeholder="XXXX-XXXX-XXXX-XXXX"
          placeholderTextColor={colors.faint}
          autoCapitalize="characters"
          autoCorrect={false}
          style={styles.input}
        />
        <Button label="Join" size="sm" busy={busy} disabled={!joinInput.trim()} onPress={() => join()} />
      </View>
      {note ? <StatusLine text={note.text} tone={note.tone} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  lead: { color: colors.text, fontSize: 15, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  steps: { color: colors.text, fontSize: 13, lineHeight: 21, marginTop: spacing.md },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', marginBottom: 8, letterSpacing: 0.3 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  code: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 1.5,
    ...tabular,
    fontFamily: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : undefined,
  },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  joinRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    letterSpacing: 1,
  },
});
