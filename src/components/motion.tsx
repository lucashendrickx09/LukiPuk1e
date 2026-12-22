import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '@/theme';

/**
 * The app's motion system. Every animation goes through here so timing,
 * easing and the reduced-motion rule stay consistent.
 *
 * Reduced motion: when the phone asks for less motion, entrances, rolls and
 * loops are skipped and things simply appear in their final state.
 */

/** Ease-out with a long tail — fast start, soft landing (iOS-like). */
export const easeOut = Easing.bezier(0.22, 1, 0.36, 1);
export const easeInOut = Easing.bezier(0.65, 0, 0.35, 1);

export const springs = {
  /** Presses and small toggles: quick, barely overshoots. */
  snappy: { damping: 20, stiffness: 320, mass: 0.6 },
  /** Indicators sliding between options. */
  glide: { damping: 22, stiffness: 220, mass: 0.8 },
  /** Digits rolling into place. */
  roll: { damping: 18, stiffness: 170, mass: 0.9 },
} as const;

export const useMotionOK = () => !useReducedMotion();

// ---- Entrances ----------------------------------------------------------

/**
 * Fades and lifts its children in when first mounted. `index` staggers a
 * group: each step waits a little longer than the one before.
 */
export function Enter({
  index = 0,
  delay = 0,
  style,
  children,
}: {
  index?: number;
  delay?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const ok = useMotionOK();
  // Built-in FadeInDown only, tuned with duration/delay/easing. Customising
  // its start values (withInitialValues) makes Reanimated 4.3's web build
  // pin the element with position:absolute when the animation ends, which
  // collapses the layout around it.
  const entering = ok
    ? FadeInDown.delay(delay + Math.min(index, 10) * 55)
        .duration(520)
        .easing(easeOut)
    : undefined;
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}

/** Becomes true the first time the view scrolls into sight (web), or on mount. */
export function useInViewOnce(ref: React.RefObject<View | null>, margin = '-6%'): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen) return;
    const node = ref.current as unknown as Element | null;
    if (Platform.OS !== 'web' || typeof IntersectionObserver === 'undefined' || !node) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: `0px 0px ${margin} 0px`, threshold: 0 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [ref, margin, seen]);
  return seen;
}

interface RevealState {
  seen: boolean;
  progress: SharedValue<number>;
}
const RevealContext = createContext<RevealState | null>(null);

/**
 * Inside a Reveal: whether it has scrolled into view, and its 0→1 progress, so
 * a chart can grow its bars or sweep its ring at the moment it appears.
 * Outside one: already seen, already complete.
 */
export function useReveal(): RevealState {
  const ctx = useContext(RevealContext);
  const done = useSharedValue(1);
  return ctx ?? { seen: true, progress: done };
}

/**
 * Fades and lifts a section in as it scrolls into view — once. Content above
 * the fold animates on load, content below waits until you reach it.
 */
export function Reveal({
  delay = 0,
  distance = 22,
  style,
  children,
}: {
  delay?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const ok = useMotionOK();
  const ref = useRef<View>(null);
  const seen = useInViewOnce(ref);
  const progress = useSharedValue(ok ? 0 : 1);
  useEffect(() => {
    if (!seen) return;
    progress.set(ok ? withDelay(delay, withTiming(1, { duration: 650, easing: easeOut })) : 1);
  }, [seen, ok, delay, progress]);
  const anim = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * distance }, { scale: 0.985 + 0.015 * p }],
    };
  });
  return (
    <RevealContext.Provider value={{ seen, progress }}>
      <View ref={ref} style={style} collapsable={false}>
        <Animated.View style={anim}>{children}</Animated.View>
      </View>
    </RevealContext.Provider>
  );
}

/**
 * A JS-side tween for things that redraw as a whole (an SVG ring sweeping
 * round). Re-renders each frame for `duration` ms, then stops.
 */
export function useTween(target: number, duration = 900, delay = 0): number {
  const ok = useMotionOK();
  const [value, setValue] = useState(ok ? 0 : target);
  const from = useRef(ok ? 0 : target);
  const current = useRef(value);
  useEffect(() => {
    if (!ok) {
      setValue(target);
      current.current = target;
      return;
    }
    from.current = current.current;
    let raf = 0;
    let start = 0;
    const timer = setTimeout(() => {
      const step = (t: number) => {
        if (!start) start = t;
        const k = Math.min(1, (t - start) / duration);
        const eased = 1 - Math.pow(1 - k, 4);
        const v = from.current + (target - from.current) * eased;
        current.current = v;
        setValue(v);
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [target, duration, delay, ok]);
  return value;
}

// ---- Touch --------------------------------------------------------------

/**
 * A pressable that sinks slightly under the finger and springs back. The
 * shrink waits a beat so a finger that is starting a scroll doesn't make
 * every card twitch.
 */
export function PressableScale({
  onPress,
  onLongPress,
  disabled,
  scaleTo = 0.97,
  style,
  accessibilityLabel,
  accessibilityRole = 'button',
  accessibilityState,
  testID,
  children,
}: {
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'link' | 'none';
  accessibilityState?: { selected?: boolean; disabled?: boolean; busy?: boolean };
  testID?: string;
  children: React.ReactNode;
}) {
  const ok = useMotionOK();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const { outer, inner } = splitLayout(style);
  return (
    <Pressable
      style={outer}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityState}
      onPressIn={() => {
        if (ok) scale.set(withDelay(45, withSpring(scaleTo, springs.snappy)));
      }}
      onPressOut={() => scale.set(withSpring(1, springs.snappy))}>
      <Animated.View style={[inner, anim]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Style keys that place a box among its siblings rather than style its inside. */
const OUTER_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf',
  'width', 'minWidth', 'maxWidth',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'left', 'right', 'bottom', 'zIndex',
]);

/**
 * Splits a style so the pressable wrapper takes the placement (flex share,
 * margins, width) and the animated inner view takes the look. Otherwise
 * `flex: 1` on a button sizes the inner view of a wrapper that has no size.
 */
function splitLayout(style: StyleProp<ViewStyle>): { outer: ViewStyle; inner: ViewStyle } {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER_KEYS.has(k) ? outer : inner)[k] = v;
  if (outer.flex !== undefined || outer.flexGrow !== undefined) inner.flexGrow = 1;
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}

// ---- Numbers ------------------------------------------------------------

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

function DigitColumn({
  digit,
  lineHeight,
  textStyle,
  order,
  mountRoll,
}: {
  digit: number;
  lineHeight: number;
  textStyle: StyleProp<TextStyle>;
  order: number;
  mountRoll: boolean;
}) {
  const ok = useMotionOK();
  const y = useSharedValue(ok && mountRoll ? 0 : -digit * lineHeight);
  const first = useRef(true);
  useEffect(() => {
    const to = -digit * lineHeight;
    if (!ok) {
      y.set(to);
    } else if (first.current && mountRoll) {
      // First appearance: roll up from zero, left to right.
      y.set(withDelay(order * 45, withTiming(to, { duration: 900, easing: easeOut })));
    } else {
      y.set(withSpring(to, springs.roll));
    }
    first.current = false;
  }, [digit, lineHeight, ok, order, mountRoll, y]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <View style={{ height: lineHeight, overflow: 'hidden' }}>
      {/* Invisible "0" sizes the column; tabular digits are all one width. */}
      <Text style={[textStyle, { lineHeight, opacity: 0 }]}>0</Text>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0 }, anim]}>
        {DIGITS.map((d) => (
          <Text key={d} style={[textStyle, { lineHeight, height: lineHeight }]}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

/**
 * A number whose digits roll like an odometer when it changes — the
 * Robinhood ticker. Pass the formatted string ("$45,069.60"); non-digits
 * stay put and digits roll. Columns are keyed from the right so the cents
 * stay the cents when the number grows a digit.
 *
 * Screen readers get the plain value once, not ten digits per column.
 */
export function Ticker({
  value,
  style,
  mountRoll = true,
}: {
  value: string;
  style: StyleProp<TextStyle>;
  /** Roll up from zero the first time it appears. */
  mountRoll?: boolean;
}) {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const fontSize = flat.fontSize ?? 16;
  const lineHeight = Math.round(flat.lineHeight ?? fontSize * 1.18);
  // Spacing belongs to the number as a whole. Left on the text style it
  // would be applied to every digit in every column and knock the rolling
  // strips out of line.
  const box: Record<string, unknown> = {};
  const glyph: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (/^(margin|padding)/.test(k) ? box : glyph)[k] = v;
  const textStyle: StyleProp<TextStyle> = [glyph as TextStyle, { fontVariant: ['tabular-nums'] }];
  const chars = value.split('');
  const n = chars.length;
  return (
    <View
      accessible
      accessibilityLabel={value}
      accessibilityRole="text"
      style={[{ flexDirection: 'row', alignItems: 'flex-start' }, box as ViewStyle]}>
      <View
        style={{ flexDirection: 'row' }}
        {...(Platform.OS === 'web' ? { 'aria-hidden': true } : { importantForAccessibility: 'no-hide-descendants' as const })}>
        {chars.map((c, i) => {
          const key = `p${n - i}`;
          if (c >= '0' && c <= '9') {
            return (
              <DigitColumn
                key={key}
                digit={c.charCodeAt(0) - 48}
                lineHeight={lineHeight}
                textStyle={textStyle}
                order={i}
                mountRoll={mountRoll}
              />
            );
          }
          return (
            <Text key={key + c} style={[textStyle, { lineHeight, height: lineHeight }]}>
              {c}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

// ---- Loops ----------------------------------------------------------------

/**
 * Looping animations run as CSS animations on the web (off the JS thread),
 * via Reanimated's CSS animation props.
 */
type CssAnim = Record<string, unknown>;
const loop = (ok: boolean, a: CssAnim): CssAnim => (ok ? a : {});

/** The "live" ring that breathes out from the last point of a chart. */
export function PulseDot({ x, y, color, size = 8 }: { x: number; y: number; color: string; size?: number }) {
  const ok = useMotionOK();
  const ring = size * 3;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x - ring / 2, top: y - ring / 2, width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={[
          { position: 'absolute', width: ring, height: ring, borderRadius: ring / 2, backgroundColor: color, opacity: 0 },
          loop(ok, {
            animationName: { from: { opacity: 0.45, transform: [{ scale: 0.35 }] }, to: { opacity: 0, transform: [{ scale: 1 }] } },
            animationDuration: '1800ms',
            animationIterationCount: 'infinite',
            animationTimingFunction: 'ease-out',
          }) as ViewStyle,
        ]}
      />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, borderWidth: 2, borderColor: colors.bg }} />
    </View>
  );
}

/** A gentle float for empty-state illustrations. */
export function Float({ children, distance = 5 }: { children: React.ReactNode; distance?: number }) {
  const ok = useMotionOK();
  return (
    <Animated.View
      style={
        loop(ok, {
          animationName: {
            '0%': { transform: [{ translateY: 0 }] },
            '50%': { transform: [{ translateY: -distance }] },
            '100%': { transform: [{ translateY: 0 }] },
          },
          animationDuration: '3600ms',
          animationIterationCount: 'infinite',
          animationTimingFunction: 'ease-in-out',
        }) as ViewStyle
      }>
      {children}
    </Animated.View>
  );
}

/**
 * A loading placeholder in the shape of what's coming, with a soft light
 * sweeping across it.
 */
export function Skeleton({
  width,
  height,
  radius = 8,
  style,
}: {
  width: number | `${number}%`;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const ok = useMotionOK();
  return (
    <View style={[{ width, height, borderRadius: radius, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }, style]}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: 0,
            bottom: 0,
            width: '60%',
            backgroundColor: 'rgba(255,255,255,0.05)',
            opacity: ok ? 1 : 0,
          },
          loop(ok, {
            animationName: { from: { transform: [{ translateX: '-120%' }] }, to: { transform: [{ translateX: '220%' }] } },
            animationDuration: '1500ms',
            animationIterationCount: 'infinite',
            animationTimingFunction: 'ease-in-out',
          }) as ViewStyle,
        ]}
      />
    </View>
  );
}
