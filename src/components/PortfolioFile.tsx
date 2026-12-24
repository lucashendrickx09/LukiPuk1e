import React, { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { showDialog } from '@/components/Dialog';
import { Button, Card, StatusLine } from '@/components/ui';
import { WrongPasswordError } from '@/lib/vault';
import { usePortfolioFile } from '@/store/portfolioFile';
import { colors, radius, spacing } from '@/theme';

// Unlocking the encrypted portfolio published in the repo.

function prettyDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00Z');
  return isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Password field + Unlock, with the replace-or-keep question when needed. */
export function UnlockForm({ compact }: { compact?: boolean }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const storedError = usePortfolioFile((s) => s.error);

  const go = async (replace = false) => {
    setBusy(true);
    setNote(null);
    try {
      const out = await usePortfolioFile.getState().unlock(password, replace);
      if (out.kind === 'conflict') {
        showDialog(
          'Use your saved portfolio here?',
          `This device has ${out.device} holding${out.device === 1 ? '' : 's'} of its own. Your saved portfolio has ${out.file}. Loading it replaces what is on this device.`,
          [
            { text: `Load my ${out.file} holdings`, onPress: () => go(true) },
            { text: 'Cancel', style: 'cancel' },
          ],
        );
        return;
      }
      setPassword('');
    } catch (e) {
      setNote(
        e instanceof WrongPasswordError
          ? 'That password doesn’t open it. Check for typos — it is 16 letters and numbers in four groups.'
          : e instanceof Error
            ? e.message
            : 'Could not unlock. Try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <View style={[styles.row, compact && { marginTop: spacing.sm }]}>
        <TextInput
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => password.trim() && go()}
          placeholder="Portfolio password"
          placeholderTextColor={colors.faint}
          autoCapitalize="characters"
          autoCorrect={false}
          secureTextEntry
          style={styles.input}
          {...(Platform.OS === 'web' ? { autoComplete: 'current-password' } : null)}
        />
        <Button label="Unlock" size="sm" busy={busy} disabled={!password.trim()} onPress={() => go()} />
      </View>
      {note ?? storedError ? <StatusLine text={(note ?? storedError) as string} tone="warn" /> : null}
    </View>
  );
}

/** Shown above the Portfolio when a saved portfolio exists but this device can't read it yet. */
export function UnlockBanner() {
  const status = usePortfolioFile((s) => s.status);
  if (status !== 'locked') return null;
  return (
    <Card style={styles.banner}>
      <Text style={styles.title}>Your portfolio is saved on GitHub</Text>
      <Text style={styles.body}>
        Enter its password once to load your holdings on this device. After that they load
        automatically.
      </Text>
      <UnlockForm compact />
    </Card>
  );
}

/** The Settings card. */
export function PortfolioFileCard() {
  const status = usePortfolioFile((s) => s.status);
  const updated = usePortfolioFile((s) => s.updated);
  const base = usePortfolioFile((s) => s.base);
  const error = usePortfolioFile((s) => s.error);

  if (status === 'none' || status === 'checking') {
    return (
      <Card>
        <Text style={styles.body}>
          {status === 'checking' ? 'Looking for a saved portfolio…' : 'No portfolio is saved in the repo yet.'}
        </Text>
      </Card>
    );
  }

  if (status === 'locked' || status === 'error') {
    return (
      <Card>
        <Text style={styles.title}>Load your saved portfolio</Text>
        <Text style={styles.body}>
          Your holdings are published in the repo, encrypted. Enter the password to load them here.
        </Text>
        {status === 'error' && error ? <StatusLine text={error} tone="warn" /> : null}
        <UnlockForm compact />
      </Card>
    );
  }

  const count = new Set((base ?? []).map((p) => p.symbol)).size;
  return (
    <Card>
      <View style={styles.statusRow}>
        <View style={[styles.dot, { backgroundColor: colors.green }]} />
        <Text style={styles.title}>
          Loaded {count} holding{count === 1 ? '' : 's'} from GitHub
        </Text>
      </View>
      <Text style={styles.body}>
        {updated ? `Saved file dated ${prettyDate(updated)}. ` : ''}Every device you unlock loads the
        same holdings, and picks up a new version of the file when it is published. Holdings you add
        or sell in the app stay on this device and are kept when a new file arrives.
      </Text>
      {error ? <StatusLine text={error} tone="warn" /> : null}
      <Button
        label="Forget the password on this device"
        variant="ghost"
        tone={colors.red}
        size="sm"
        onPress={() =>
          showDialog(
            'Forget the password here?',
            'Your holdings stay on this device, but it stops picking up new versions of the saved file until you enter the password again.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Forget', style: 'destructive', onPress: () => usePortfolioFile.getState().forget() },
            ],
          )
        }
        style={{ marginTop: spacing.sm, alignSelf: 'flex-start' }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  banner: { borderColor: colors.accent + '66' },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginTop: spacing.md },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  input: {
    flex: 1,
    // A web text input has an intrinsic width of about 20 characters and won't
    // shrink below it unless told to, which pushed the Unlock button out past
    // the card's edge on a phone.
    minWidth: 0,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
  },
});
