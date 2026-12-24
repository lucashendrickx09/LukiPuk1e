import React, { createContext, useContext } from 'react';
import { RefreshControlProps, StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import Animated, {
  interpolate,
  runOnJS,
  SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { EndMark, TitleRune } from '@/components/Rune';
import { LIVE_SKY, SCENE_BG } from '@/components/Sky';
import { useLayout, useTabBarInset } from '@/lib/layout';
import { colors, glassBlur, spacing } from '@/theme';

const ScrollY = createContext<SharedValue<number> | null>(null);

/** The screen's scroll offset, for parallax and scroll-linked effects. */
export function useScreenScroll(): SharedValue<number> {
  const ctx = useContext(ScrollY);
  const fallback = useSharedValue(0);
  return ctx ?? fallback;
}

const BAR = 46;

/**
 * A tab screen: an iOS-style large title that scrolls away, and a frosted
 * compact bar that fades in once it has. The compact bar can carry a live
 * subtitle (the portfolio value) that slides up once the big number above
 * has scrolled out of sight — the Robinhood pattern.
 *
 * On desktop the tab navigator's own header stays, so this is just the
 * scroll view.
 */
export function Screen({
  title,
  right,
  subtitle,
  subtitleColor,
  subtitleAfter = 150,
  children,
  contentStyle,
  padded = true,
  refreshControl,
  scrollRef,
  scrollEnabled = true,
  onScrollY,
  endMark = true,
}: {
  title: string;
  right?: React.ReactNode;
  /** Shown under the compact title after scrolling `subtitleAfter` px. */
  subtitle?: string;
  subtitleColor?: string;
  subtitleAfter?: number;
  children: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  padded?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  /** For screens that scroll themselves (drag-to-edge auto-scroll). */
  scrollRef?: React.Ref<unknown>;
  scrollEnabled?: boolean;
  /** Plain JS callback with the scroll offset. */
  onScrollY?: (y: number) => void;
  /** The small row of runes that closes the page. Off on empty screens. */
  endMark?: boolean;
}) {
  const layout = useLayout();
  const insets = useSafeAreaInsets();
  const bottom = useTabBarInset();
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.set(e.contentOffset.y);
    if (onScrollY) runOnJS(onScrollY)(e.contentOffset.y);
  });
  const scrollProps = {
    ref: scrollRef as never,
    onScroll,
    scrollEventThrottle: 16,
    scrollEnabled,
    refreshControl,
  };

  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.get(), [24, 56], [0, 1], 'clamp'),
  }));
  const compactTitle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(y.get(), [24, 60], [8, 0], 'clamp') }],
  }));
  const sub = useAnimatedStyle(() => ({
    opacity: interpolate(y.get(), [subtitleAfter - 30, subtitleAfter], [0, 1], 'clamp'),
    transform: [
      { translateY: interpolate(y.get(), [subtitleAfter - 30, subtitleAfter], [6, 0], 'clamp') },
    ],
  }));
  // Pulling down past the top stretches the title a touch, like iOS.
  const largeTitle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(y.get(), [-140, 0], [1.1, 1], 'clamp') }],
    opacity: interpolate(y.get(), [0, 40], [1, 0], 'clamp'),
  }));

  if (layout.desktop) {
    return (
      <ScrollY.Provider value={y}>
        <Animated.ScrollView
          {...scrollProps}
          contentContainerStyle={[padded && { padding: spacing.lg, paddingBottom: 48 }, contentStyle]}>
          {children}
          {endMark ? <EndMark /> : null}
        </Animated.ScrollView>
      </ScrollY.Provider>
    );
  }

  return (
    <ScrollY.Provider value={y}>
      <View style={{ flex: 1, backgroundColor: SCENE_BG }}>
        <Animated.ScrollView
          {...scrollProps}
          contentContainerStyle={[
            {
              paddingTop: insets.top + 6,
              paddingBottom: bottom + spacing.lg,
              paddingHorizontal: padded ? spacing.lg : 0,
            },
            contentStyle,
          ]}>
          {LIVE_SKY ? null : <NightSky />}
          <View style={[styles.largeRow, !padded && { paddingHorizontal: spacing.lg }]}>
            <Animated.View style={[styles.titleRow, largeTitle]}>
              <TitleRune title={title} />
              <Text style={styles.largeTitle} accessibilityRole="header" numberOfLines={1}>
                {title}
              </Text>
            </Animated.View>
            {right}
          </View>
          {children}
          {endMark ? <EndMark /> : null}
        </Animated.ScrollView>

        <Animated.View
          pointerEvents="none"
          style={[styles.bar, glassBlur, { paddingTop: insets.top, height: insets.top + BAR }, barStyle]}>
          <Animated.View style={[styles.barInner, compactTitle]}>
            <Text style={styles.compactTitle} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Animated.Text
                style={[styles.compactSub, { color: subtitleColor ?? colors.muted }, sub]}
                numberOfLines={1}>
                {subtitle}
              </Animated.Text>
            ) : null}
          </Animated.View>
        </Animated.View>
      </View>
    </ScrollY.Provider>
  );
}

/**
 * A tab screen that doesn't scroll as a whole (the Discover card deck): the
 * same large title, then the children fill the rest, clear of the tab bar.
 */
export function StaticScreen({
  title,
  right,
  children,
}: {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  const layout = useLayout();
  const insets = useSafeAreaInsets();
  const bottom = useTabBarInset();
  if (layout.desktop) return <View style={{ flex: 1 }}>{children}</View>;
  return (
    <View style={{ flex: 1, backgroundColor: SCENE_BG, paddingTop: insets.top + 6, paddingBottom: bottom - 8 }}>
      {LIVE_SKY ? null : <NightSky />}
      <View style={[styles.largeRow, { paddingHorizontal: spacing.lg }]}>
        <View style={styles.titleRow}>
          <TitleRune title={title} />
          <Text style={styles.largeTitle} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
        </View>
        {right}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  largeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    marginBottom: spacing.sm,
  },
  largeTitle: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.8,
    flexShrink: 1,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, transformOrigin: 'left center' },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    // More solid than the tab bar: figures scroll right behind the ones on it.
    backgroundColor: 'rgba(14, 19, 27, 0.93)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  barInner: { height: BAR, alignItems: 'center', justifyContent: 'center' },
  compactTitle: { color: colors.text, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  compactSub: { fontSize: 12, fontWeight: '700', marginTop: 1, fontVariant: ['tabular-nums'] },
});

/**
 * A still stand-in for the live sky in the phones' own builds: a hint of green
 * and blue behind a tab's title that fades as you scroll.
 */
function NightSky() {
  const y = useScreenScroll();
  const { width } = useWindowDimensions();
  const height = 300;
  const style = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [0, 220], [1, 0.2], 'clamp') }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', top: 0, left: 0, width, height }, style]}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="sky-green" cx="18%" cy="22%" rx="62%" ry="70%">
            <Stop offset="0" stopColor="#2FA377" stopOpacity={0.2} />
            <Stop offset="0.5" stopColor="#2FA377" stopOpacity={0.07} />
            <Stop offset="1" stopColor="#2FA377" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="sky-blue" cx="82%" cy="6%" rx="60%" ry="72%">
            <Stop offset="0" stopColor="#4A78B8" stopOpacity={0.2} />
            <Stop offset="0.5" stopColor="#4A78B8" stopOpacity={0.07} />
            <Stop offset="1" stopColor="#4A78B8" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#sky-green)" />
        <Rect x={0} y={0} width={width} height={height} fill="url(#sky-blue)" />
      </Svg>
    </Animated.View>
  );
}
