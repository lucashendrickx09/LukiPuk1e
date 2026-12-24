import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Card, Segmented } from '@/components/ui';
import { useLock } from '@/store/lock';
import { colors, spacing } from '@/theme';

const AFTER = [0, 1, 5, 15] as const;

/** The Settings card. */
export function PasscodeCard() {
  const enabled = useLock((s) => s.enabled);
  const after = useLock((s) => s.after);
  const { start, lock, setAfter } = useLock.getState();

  if (!enabled) {
    return (
      <Card>
        <Row label="Turn on passcode" color={colors.accent} onPress={() => start('setup')} last />
        <Text style={styles.note}>Four runes, asked for each time you open Stockpile on this device.</Text>
      </Card>
    );
  }
  return (
    <Card>
      <Row label="Change passcode" onPress={() => start('change')} />
      <Row label="Lock now" onPress={lock} />
      <Row label="Turn off passcode" color={colors.red} onPress={() => start('disable')} last />
      <Text style={styles.label}>Ask again after being away for</Text>
      <Segmented
        options={AFTER}
        value={after as (typeof AFTER)[number]}
        onChange={setAfter}
        format={(m) => (m === 0 ? 'No wait' : `${m} min`)}
      />
      <Text style={styles.note}>
        Opening the app always asks. The passcode is for this device only and keeps people who pick it
        up out of the app; it doesn’t encrypt what is saved here.
      </Text>
    </Card>
  );
}

function Row({
  label,
  color = colors.text,
  onPress,
  last,
}: {
  label: string;
  color?: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <TouchableOpacity accessibilityRole="button" style={[styles.row, last && { borderBottomWidth: 0 }]} onPress={onPress}>
      <Text style={[styles.rowTxt, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowTxt: { fontSize: 14, fontWeight: '600' },
  label: { color: colors.muted, fontSize: 13, marginBottom: 6, marginTop: spacing.sm },
  note: { color: colors.faint, fontSize: 12, lineHeight: 17, marginTop: spacing.sm },
});
