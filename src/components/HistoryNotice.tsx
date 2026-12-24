import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTwelveDataStatus } from '@/api/twelvedata';
import { PressableScale } from '@/components/motion';
import { useSettings } from '@/store/settings';
import { colors, radius, spacing } from '@/theme';

/**
 * Says why a chart has no history and what fixes it — usually one free key in
 * Settings — in place of a blank chart.
 */
export function HistoryNotice({ what = 'Charts', style }: { what?: string; style?: object }) {
  const hasKey = useSettings((s) => s.hasTwelveDataKey);
  const { state } = useTwelveDataStatus();

  let icon: keyof typeof Ionicons.glyphMap = 'analytics-outline';
  let tint = colors.frost;
  let title: string;
  let body: string;
  let action: string | null = null;

  if (!hasKey) {
    title = `${what} need price history`;
    body =
      'Add a free Twelve Data key in Settings and this device loads the last two years of daily prices itself.';
    action = 'Add a key';
  } else if (state === 'bad-key') {
    icon = 'key-outline';
    tint = colors.red;
    title = 'Twelve Data turned down the key';
    body = 'Check the key in Settings — it may have a typo, or have been replaced.';
    action = 'Open Settings';
  } else if (state === 'day-limit') {
    icon = 'time-outline';
    tint = colors.warn;
    title = 'Today’s free allowance is used up';
    body = 'Twelve Data’s free plan allows 800 requests a day. Price history loads again tomorrow.';
  } else {
    title = 'No price history for this yet';
    body = 'Twelve Data had nothing for it. It may be too new, or not on the free plan.';
  }

  return (
    <View style={[styles.box, { borderColor: tint + '40' }, style]}>
      <View style={[styles.badge, { backgroundColor: tint + '1F' }]}>
        <Ionicons name={icon} size={18} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
        {action ? (
          <PressableScale
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel={action}
            style={styles.action}>
            <Text style={[styles.actionTxt, { color: tint }]}>{action} →</Text>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    backgroundColor: colors.surface,
    marginTop: spacing.md,
  },
  badge: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 3 },
  action: { alignSelf: 'flex-start', marginTop: spacing.sm, paddingVertical: 4 },
  actionTxt: { fontSize: 14, fontWeight: '700' },
});
