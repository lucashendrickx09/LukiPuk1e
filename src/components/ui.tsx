import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Float, PressableScale, springs } from '@/components/motion';
import { HeadingLine, RuneRing } from '@/components/Rune';
import { colors, HIT, plColor, radius, spacing, symbolTint, tabular } from '@/theme';
import { dirGlyph, fmtPct } from '@/utils/format';

/**
 * A touch target whose tappable area is larger than it looks.
 *
 * `hitSlop` is the usual way to do this, but react-native-web does not
 * implement it — every hitSlop in this app was a no-op in the PWA, which is
 * where it actually runs. Padding plus an equal negative margin grows the hit
 * area on every platform while leaving surrounding layout exactly where it
 * was.
 */
export function Tappable({
  onPress,
  onLongPress,
  expand = 12,
  style,
  disabled,
  children,
}: {
  onPress?: () => void;
  onLongPress?: () => void;
  /** Pixels of invisible target added on every side. */
  expand?: number;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      activeOpacity={0.6}
      style={[{ padding: expand, margin: -expand }, style]}>
      {children}
    </TouchableOpacity>
  );
}

/**
 * The surface everything sits on. Pass `onPress` and it becomes a button that
 * sinks under the finger.
 */
export function Card({
  children,
  style,
  onPress,
  onLongPress,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
}) {
  if (onPress || onLongPress) {
    return (
      <PressableScale
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityLabel={accessibilityLabel}
        scaleTo={0.98}
        style={[styles.card, style]}>
        {children}
      </PressableScale>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {children}
      </Text>
      <HeadingLine />
    </View>
  );
}

/** A section heading with an optional action on the right ("See all"). */
export function SectionHeader({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  /** Custom right-hand content instead of a text action. */
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionHeaderTxt} accessibilityRole="header">
        {title}
      </Text>
      <HeadingLine />
      {children}
      {action && onAction ? (
        <Tappable onPress={onAction} expand={10}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

/** A percentage in a tinted capsule — the right-hand side of a holding row. */
export function ChangePill({ value, size = 13 }: { value: number; size?: number }) {
  const c = plColor(value);
  const g = dirGlyph(value);
  return (
    <View style={[styles.pill, { backgroundColor: c + '1F' }]}>
      <Text style={{ color: c, fontSize: size, fontWeight: '700', ...tabular }}>
        {g ? <Text style={{ fontSize: size * 0.7 }}>{g} </Text> : null}
        {fmtPct(value)}
      </Text>
    </View>
  );
}

export function Chip({ label, color = colors.frost }: { label: string; color?: string }) {
  return (
    <View style={[styles.chip, { borderColor: color + '55', backgroundColor: color + '1A' }]}>
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </View>
  );
}

/**
 * A percentage change.
 *
 * `glyph` adds ▲/▼ so the direction survives for a reader who cannot separate
 * red from green — WCAG 1.4.1 asks for a second channel besides colour.
 */
export function PctText({
  value,
  size = 14,
  glyph = true,
}: {
  value: number;
  size?: number;
  glyph?: boolean;
}) {
  const g = glyph ? dirGlyph(value) : '';
  return (
    <Text
      style={{
        color: plColor(value),
        fontSize: size,
        fontWeight: '600',
        ...tabular,
      }}>
      {g ? <Text style={{ fontSize: size * 0.72 }}>{g} </Text> : null}
      {fmtPct(value)}
    </Text>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

/**
 * The one filled/outlined button.
 *
 * There were ten hand-rolled copies of this across the screens, with radii
 * drifting 8–12, vertical padding 8–15 and three different label weights, so
 * two buttons rarely matched on the same screen. Every one is at least the
 * 44pt minimum target.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled,
  busy,
  tone,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  disabled?: boolean;
  busy?: boolean;
  /** Overrides the accent for secondary/ghost variants (e.g. purple). */
  tone?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const accent = tone ?? (variant === 'destructive' ? colors.red : colors.accent);
  const filled = variant === 'primary' || variant === 'destructive';
  const height = size === 'sm' ? HIT : 50;
  const off = disabled || busy;

  return (
    <PressableScale
      onPress={onPress}
      disabled={off}
      scaleTo={0.96}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={[
        styles.btn,
        {
          minHeight: height,
          backgroundColor: filled ? accent : variant === 'secondary' ? accent + '14' : 'transparent',
          borderColor: variant === 'secondary' ? accent + '66' : 'transparent',
          borderWidth: variant === 'secondary' ? 1 : 0,
          opacity: off ? 0.45 : 1,
        },
        filled && !off && {
          shadowColor: accent,
          shadowOpacity: 0.35,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 4 },
        },
        style,
      ]}>
      {busy ? <ActivityIndicator size="small" color={filled ? colors.onAccent : accent} /> : null}
      <Text
        style={[
          styles.btnLabel,
          { color: filled ? colors.onAccent : accent, fontSize: size === 'sm' ? 14 : 15 },
        ]}>
        {label}
      </Text>
    </PressableScale>
  );
}

/**
 * A row of equal-width options — time ranges, modes, scopes.
 *
 * Apple caps a segmented control at about five segments on a phone, so this
 * stays inline up to five and the caller splits anything longer.
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  format,
  accent = colors.accent,
  style,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  format?: (v: T) => string;
  accent?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [inner, setInner] = useState(0);
  const slot = inner > 0 ? inner / options.length : 0;
  const index = Math.max(0, options.indexOf(value));
  const x = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    if (!slot) return;
    x.set(placed.current ? withSpring(index * slot, springs.glide) : index * slot);
    placed.current = true;
  }, [index, slot, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <View
      style={[styles.segment, style]}
      onLayout={(e) => setInner(e.nativeEvent.layout.width - SEG_PAD * 2)}>
      {slot > 0 ? (
        <Animated.View style={[styles.segmentThumb, { width: slot, backgroundColor: accent }, thumb]} />
      ) : null}
      {options.map((opt) => {
        const active = opt === value;
        return (
          <TouchableOpacity
            key={String(opt)}
            onPress={() => onChange(opt)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityState={active ? { selected: true } : {}}
            style={styles.segmentItem}>
            <Text
              numberOfLines={1}
              style={[styles.segmentTxt, active && { color: colors.onAccent, fontWeight: '700' }]}>
              {format ? format(opt) : String(opt)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const SEG_PAD = 3;

/**
 * A short status line under a value: freshness, staleness, or a failure that
 * still has usable cached numbers above it.
 *
 * Replaces printing a raw `fetch` rejection ("Failed to fetch") in red.
 */
export function StatusLine({
  text,
  tone = 'muted',
  onRetry,
  retryLabel = 'Retry',
}: {
  text: string;
  tone?: 'muted' | 'warn';
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <View style={styles.statusRow}>
      <Text style={[styles.statusTxt, tone === 'warn' && { color: colors.warn }]} numberOfLines={2}>
        {text}
      </Text>
      {onRetry ? (
        <Tappable onPress={onRetry} expand={10}>
          <Text style={styles.statusRetry}>{retryLabel}</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

export function Logo({ uri, symbol, size = 44 }: { uri?: string; symbol: string; size?: number }) {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 4, backgroundColor: '#FFFFFF' }}
      />
    );
  }
  const tint = symbolTint(symbol);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: tint + '1F',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: tint + '40',
      }}>
      <Text style={{ color: tint, fontWeight: '800', fontSize: size * (symbol.length > 3 ? 0.3 : 0.36), letterSpacing: -0.3 }}>
        {symbol.slice(0, 4)}
      </Text>
    </View>
  );
}

export function ScoreBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={{ marginVertical: 3 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }}>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text>
        <Text style={{ color, fontSize: 12, fontWeight: '700' }}>{value}</Text>
      </View>
      <View style={styles.scoreTrack}>
        <View style={[styles.scoreFill, { width: `${value}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * A screen with nothing in it yet: a floating glyph in a soft halo, what's
 * missing, and the one thing to do about it.
 */
const EMPTY_RING = 136;

export function EmptyState({
  title,
  body,
  icon,
  tint = colors.accent,
  action,
  onAction,
}: {
  title: string;
  body: string;
  icon?: IconName;
  tint?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.empty}>
      {icon ? (
        <Float>
          <View style={styles.emptyHalo}>
            <View style={StyleSheet.absoluteFill}>
              <RuneRing size={EMPTY_RING} />
            </View>
            <View style={[styles.emptyCore, { backgroundColor: tint + '22' }]}>
              <Ionicons name={icon} size={30} color={tint} />
            </View>
          </View>
        </Float>
      ) : null}
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
      {action && onAction ? (
        <Button label={action} onPress={onAction} style={{ marginTop: spacing.md, alignSelf: 'stretch' }} />
      ) : null}
    </View>
  );
}

/** A progress bar whose fill glides forward rather than jumping. */
export function ProgressBar({ done, total, message }: { done: number; total: number; message: string }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const w = useSharedValue(0);
  useEffect(() => {
    w.set(withSpring(pct, springs.glide));
  }, [pct, w]);
  const fill = useAnimatedStyle(() => ({ width: `${Math.max(2, w.get())}%` }));
  return (
    <View style={{ width: '100%', paddingHorizontal: spacing.xl }}>
      <View style={styles.scoreTrack}>
        <Animated.View style={[styles.scoreFill, { backgroundColor: colors.accent }, fill]} />
      </View>
      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 8, textAlign: 'center' }}>
        {message} {total > 0 ? `(${done}/${total})` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.panel,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    // A brighter top edge reads as light catching a bevel.
    borderTopColor: colors.highlight,
    padding: spacing.lg,
    marginBottom: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  sectionHeaderTxt: { color: colors.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4, flexShrink: 1 },
  sectionAction: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  pill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, minWidth: 72, alignItems: 'center' },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: 14,
    paddingHorizontal: spacing.lg,
  },
  btnLabel: { fontWeight: '700', letterSpacing: 0.1 },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    padding: SEG_PAD,
  },
  segmentThumb: {
    position: 'absolute',
    top: SEG_PAD,
    bottom: SEG_PAD,
    left: SEG_PAD,
    borderRadius: 9,
  },
  segmentItem: {
    flex: 1,
    minHeight: HIT - 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  segmentTxt: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: 8 },
  statusTxt: { color: colors.muted, fontSize: 12, lineHeight: 17, flex: 1 },
  statusRetry: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  scoreTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceAlt,
    overflow: 'hidden',
  },
  scoreFill: { height: 6, borderRadius: 3 },
  empty: { alignItems: 'center', padding: spacing.xl, gap: spacing.sm, maxWidth: 420, alignSelf: 'center', width: '100%' },
  emptyHalo: {
    width: EMPTY_RING,
    height: EMPTY_RING,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyCore: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center', letterSpacing: -0.3 },
  emptyBody: { color: colors.muted, fontSize: 14, textAlign: 'center', lineHeight: 21 },
});
