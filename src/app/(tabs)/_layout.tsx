import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ColorValue,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertsBell } from '@/components/AlertsBell';
import { BrandMark } from '@/components/BrandMark';
import { Braid, TitleRune } from '@/components/Rune';
import { LIVE_SKY, SCENE_BG } from '@/components/Sky';
import { springs, useMotionOK } from '@/components/motion';
import { SIDEBAR_WIDE, TAB_BAR_HEIGHT, tabBarGap, useLayout } from '@/lib/layout';
import { colors, glassBlur } from '@/theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

function tabIcon(base: string) {
  return ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => (
    <Ionicons
      name={(focused ? base : `${base}-outline`) as IoniconName}
      size={size}
      color={color as string}
    />
  );
}

// Minimal shape of the props React Navigation passes to a custom tab bar.
interface TabBarProps {
  state: { index: number; routes: { key: string; name: string }[] };
  descriptors: Record<
    string,
    {
      options: {
        title?: string;
        tabBarIcon?: (p: { focused: boolean; color: string; size: number }) => React.ReactNode;
      };
    }
  >;
  navigation: {
    emit: (e: { type: 'tabPress'; target: string; canPreventDefault: boolean }) => {
      defaultPrevented: boolean;
    };
    navigate: (name: string) => void;
  };
}

// Custom tab bar: we control the home-indicator clearance ourselves so devices
// with a home indicator (iPhone 14 Pro Max) don't get react-navigation's full
// ~34px inset rendered as an empty bar below the icons.
//
// On a wide screen the same component renders as a left sidebar. A bottom tab
// bar across a 1400px monitor puts six small targets a long way from the
// content they control, which is why desktop finance apps use a rail.
function CustomTabBar({ state, descriptors, navigation }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const layout = useLayout();

  const items = state.routes.map((route, index) => {
    const { options } = descriptors[route.key];
    const focused = state.index === index;
    const onPress = () => {
      const event = navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });
      if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
    };
    return { route, options, focused, onPress };
  });

  if (layout.desktop) {
    const labelled = layout.sidebarWidth === SIDEBAR_WIDE;
    return (
      <View style={[styles.rail, { width: layout.sidebarWidth }]}>
        <View style={[styles.brand, !labelled && { justifyContent: 'center' }]}>
          <BrandMark size={34} />
          {labelled ? <Text style={styles.brandName}>Stockpile</Text> : null}
        </View>
        {items.map(({ route, options, focused, onPress }) => {
          const color = focused ? colors.text : colors.muted;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              accessibilityLabel={options.title ?? route.name}
              onPress={onPress}
              style={(s) => [
                labelled ? styles.railItem : styles.railItemCompact,
                focused && styles.railItemActive,
                !focused && (s as { hovered?: boolean }).hovered && styles.railItemHover,
              ]}>
              {options.tabBarIcon?.({ focused, color: focused ? colors.accent : color, size: 21 })}
              <Text
                style={labelled ? [styles.railLabel, { color }] : [styles.railLabelCompact, { color }]}
                numberOfLines={1}>
                {options.title ?? route.name}
              </Text>
            </Pressable>
          );
        })}
        <View style={styles.railFoot}>
          <Braid length={labelled ? layout.sidebarWidth - 56 : 40} opacity={0.4} />
        </View>
      </View>
    );
  }

  return <PhoneTabBar items={items} bottomInset={insets.bottom} />;
}

type TabItem = {
  route: { key: string; name: string };
  options: TabBarProps['descriptors'][string]['options'];
  focused: boolean;
  onPress: () => void;
};

const BAR_PAD = 5;
/** Holding a tab this long starts a drag even before the finger moves. */
const HOLD_MS = 180;
/** How much the glass grows while held: wider, and taller than the bar itself. */
const LIFT_X = 0.22;
const LIFT_Y = 0.3;
/** How far quick movement stretches the glass sideways, at most. */
const STRETCH_MAX = 0.4;
/** A soft, slightly wobbly spring for the glass growing and settling. */
const JELLY = { damping: 13, stiffness: 260, mass: 0.6 };
/** Quick enough that the stretch keeps up with a flick across the bar. */
const STRETCH_SPRING = { damping: 20, stiffness: 700, mass: 0.4 };

/** A light tick as the finger crosses into another tab, where the phone allows it. */
function tick() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return;
  (navigator as Navigator & { vibrate?: (ms: number) => boolean }).vibrate?.(6);
}

/**
 * The phone tab bar: a frosted pill floating over the content, with a
 * highlight that glides to the tab you pick and an icon that pops when
 * selected.
 *
 * Press and slide along it to drag through the tabs: the highlight follows
 * your finger, a label pops up over the tab under it, the screen previews
 * that tab, and letting go opens it. A plain tap still works as before.
 */
function PhoneTabBar({ items, bottomInset }: { items: TabItem[]; bottomInset: number }) {
  const ok = useMotionOK();
  const [inner, setInner] = useState(0);
  const slot = inner > 0 ? inner / items.length : 0;
  const index = Math.max(0, items.findIndex((i) => i.focused));
  const x = useSharedValue(0);
  // 0 at rest, 1 while held: the glass grows and its sheen shows.
  const lift = useSharedValue(0);
  // 1 when still; more while the finger moves quickly, so the glass stretches after it.
  const stretch = useSharedValue(1);
  const lastMove = useRef<{ x: number; t: number } | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bubbleX = useSharedValue(0);
  const placed = useRef(false);

  // While dragging: the tab under the finger (null when not dragging).
  const [hover, setHover] = useState<number | null>(null);
  const hoverRef = useRef<number | null>(null);
  const granted = useRef(false);
  // An up or down swipe that starts on the bar: claimed so it can't land as a tap, but it does nothing.
  const vertical = useRef(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startX = useRef(0);
  const originX = useRef(0);
  const barRef = useRef<View>(null);
  const release = useRef<(() => void) | null>(null);
  // The gesture callbacks are made once; they read the latest of these.
  const live = useRef({ items, index, slot, inner });
  live.current = { items, index, slot, inner };

  useEffect(() => {
    if (!slot || hoverRef.current !== null) return;
    // First placement jumps; after that it glides.
    x.set(placed.current ? withSpring(index * slot, springs.glide) : index * slot);
    placed.current = true;
  }, [index, slot, x]);
  const pill = useAnimatedStyle(() => {
    const l = lift.get();
    const st = stretch.get();
    // Stretching sideways thins it a little, like a drop of liquid.
    return {
      transform: [
        { translateX: x.get() },
        { scaleX: (1 + LIFT_X * l) * st },
        { scaleY: (1 + LIFT_Y * l) / Math.sqrt(st) },
      ],
    };
  });
  const sheen = useAnimatedStyle(() => ({ opacity: lift.get() }));
  const bubble = useAnimatedStyle(() => ({ transform: [{ translateX: bubbleX.get() }] }));

  const gesture = useMemo(() => {
    const clearHold = () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      holdTimer.current = null;
    };
    const slotAt = (pageX: number) => {
      const { slot: w, items: its } = live.current;
      const i = Math.floor((pageX - originX.current - BAR_PAD) / Math.max(1, w));
      return Math.max(0, Math.min(its.length - 1, i));
    };
    const settle = () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = null;
      lastMove.current = null;
      stretch.set(ok ? withSpring(1, JELLY) : 1);
    };
    // The faster the finger moves, the more the glass stretches after it.
    const stretchWith = (pageX: number) => {
      if (!ok) return;
      const t = Date.now();
      const prev = lastMove.current;
      lastMove.current = { x: pageX, t };
      if (prev && t > prev.t) {
        const speed = Math.abs(pageX - prev.x) / (t - prev.t); // px per ms
        stretch.set(withSpring(1 + Math.min(STRETCH_MAX, speed * 0.16), STRETCH_SPRING));
      }
      // When the finger stops, the glass rounds back up.
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(settle, 90);
    };
    const follow = (pageX: number) => {
      const { slot: w, inner: total } = live.current;
      if (!w) return;
      stretchWith(pageX);
      // The highlight rides under the finger; the label snaps to the tab.
      const local = pageX - originX.current - BAR_PAD;
      x.set(Math.max(0, Math.min(total - w, local - w / 2)));
      const i = slotAt(pageX);
      if (i !== hoverRef.current) {
        const first = hoverRef.current === null;
        hoverRef.current = i;
        setHover(i);
        const to = i * w + w / 2 - BUBBLE_W / 2;
        bubbleX.set(first || !ok ? to : withSpring(to, springs.snappy));
        if (!first) tick();
      }
    };
    const begin = (pageX: number) => {
      if (hoverRef.current !== null) return;
      lastMove.current = null;
      lift.set(ok ? withSpring(1, JELLY) : 1);
      follow(pageX);
    };
    const finish = (commit: boolean) => {
      clearHold();
      release.current?.();
      release.current = null;
      const i = hoverRef.current;
      hoverRef.current = null;
      granted.current = false;
      vertical.current = false;
      if (i === null) return;
      setHover(null);
      const { slot: w, index: current, items: its } = live.current;
      settle();
      lift.set(ok ? withSpring(0, JELLY) : 0);
      const target = commit ? i : current;
      x.set(ok ? withSpring(target * w, springs.glide) : target * w);
      if (commit && target !== current) its[target].onPress();
    };
    // A hold that never moves leaves the touch with the tab button, so the
    // end of it is watched here too.
    const watchRelease = () => {
      if (Platform.OS !== 'web' || typeof window === 'undefined' || release.current) return;
      const end = () => {
        if (!granted.current) finish(true);
      };
      window.addEventListener('touchend', end);
      window.addEventListener('touchcancel', end);
      window.addEventListener('mouseup', end);
      release.current = () => {
        window.removeEventListener('touchend', end);
        window.removeEventListener('touchcancel', end);
        window.removeEventListener('mouseup', end);
      };
    };
    type Moved = { dx: number; dy: number };
    const sideways = (g: Moved) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy);
    // Decided here: by the time the bar is granted the touch, its movement reads as zero.
    const claims = (g: Moved) => {
      const drag = hoverRef.current !== null || sideways(g);
      vertical.current = !drag;
      return drag || Math.abs(g.dy) > 12;
    };
    const responder = PanResponder.create({
      // Taps stay with the tab buttons; the bar takes over once you slide.
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: (e) => {
        startX.current = e.nativeEvent.pageX;
        clearHold();
        watchRelease();
        holdTimer.current = setTimeout(() => begin(startX.current), HOLD_MS);
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_e, g) => claims(g),
      onMoveShouldSetPanResponder: (_e, g) => claims(g),
      onPanResponderGrant: (e) => {
        granted.current = true;
        clearHold();
        if (!vertical.current) begin(e.nativeEvent.pageX);
      },
      onPanResponderMove: (e) => {
        if (!vertical.current) follow(e.nativeEvent.pageX);
      },
      onPanResponderRelease: () => finish(true),
      onPanResponderTerminate: () => finish(false),
      onPanResponderTerminationRequest: () => false,
    });
    return { responder, finish };
  }, [x, lift, bubbleX, ok]);

  // Let go of everything if the bar goes away mid-drag.
  useEffect(() => () => gesture.finish(false), [gesture]);

  const dragging = hover !== null;
  const preview = dragging && hover !== index ? items[hover] : null;

  return (
    <>
      {/* While dragging to another tab, the screen previews it; letting go opens it. */}
      {preview ? (
        <View pointerEvents="none" style={styles.preview} testID="tab-drag-preview">
          {preview.options.tabBarIcon?.({ focused: false, color: colors.faint, size: 46 })}
          <Text style={styles.previewLabel}>{preview.options.title ?? preview.route.name}</Text>
        </View>
      ) : null}
      <View pointerEvents="box-none" style={[styles.barWrap, { bottom: tabBarGap(bottomInset) }]}>
        {dragging && slot > 0 ? (
          <Animated.View pointerEvents="none" style={[styles.bubbleWrap, { left: BAR_PAD }, bubble]}>
            <View style={styles.bubble}>
              <Text style={styles.bubbleTxt} numberOfLines={1} testID="tab-drag-label">
                {items[hover].options.title ?? items[hover].route.name}
              </Text>
            </View>
          </Animated.View>
        ) : null}
        <View
          ref={barRef}
          collapsable={false}
          {...gesture.responder.panHandlers}
          style={[styles.bar, glassBlur, Platform.OS === 'web' ? (NO_BROWSER_GESTURES as object) : null]}
          onLayout={(e) => {
            setInner(e.nativeEvent.layout.width - BAR_PAD * 2);
            barRef.current?.measureInWindow?.((left) => {
              originX.current = left;
            });
          }}
          onTouchEnd={Platform.OS !== 'web' ? () => !granted.current && gesture.finish(true) : undefined}>
          {slot > 0 ? (
            <Animated.View style={[styles.pill, { width: slot }, pill]}>
              {/* The glass: a lighter, shinier layer that shows while you hold the bar. */}
              <Animated.View
                pointerEvents="none"
                testID="tab-glass"
                style={[styles.sheen, Platform.OS === 'web' ? (GLASS_WEB as object) : null, sheen]}
              />
            </Animated.View>
          ) : null}
          {items.map((item, i) => (
            <TabButton
              key={item.route.key}
              item={item}
              active={dragging ? i === hover : item.focused}
              lifted={dragging && i === hover}
            />
          ))}
        </View>
      </View>
    </>
  );
}

function TabButton({ item, active, lifted }: { item: TabItem; active: boolean; lifted: boolean }) {
  const { options, focused, onPress, route } = item;
  const ok = useMotionOK();
  const pop = useSharedValue(1);
  // The icon under your finger grows with the glass.
  const grow = useSharedValue(1);
  useEffect(() => {
    const to = lifted ? 1.16 : 1;
    grow.set(ok ? withSpring(to, JELLY) : to);
  }, [lifted, ok, grow]);
  const was = useRef(active);
  useEffect(() => {
    if (active && !was.current && ok) {
      pop.set(withSequence(withTiming(0.8, { duration: 90 }), withSpring(1, springs.snappy)));
    }
    was.current = active;
  }, [active, ok, pop]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() * grow.get() }] }));
  const color = active ? colors.accent : colors.faint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={focused ? { selected: true } : {}}
      accessibilityLabel={options.title ?? route.name}
      onPress={onPress}
      style={styles.item}>
      <Animated.View style={iconStyle}>
        {options.tabBarIcon?.({ focused: active, color: color as string, size: 22 })}
      </Animated.View>
      <Text style={[styles.label, { color }, active && { fontWeight: '700' }]} numberOfLines={1}>
        {options.title ?? route.name}
      </Text>
    </Pressable>
  );
}

const BUBBLE_W = 120;
// The held glass on the web: a top-lit sheen, an inner rim of light and a soft drop shadow.
const GLASS_WEB = {
  backgroundImage:
    'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 48%, rgba(255,255,255,0.10) 100%)',
  boxShadow:
    'inset 0 1px 0 rgba(255,255,255,0.45), inset 0 -1px 0 rgba(255,255,255,0.12), 0 10px 26px rgba(0,0,0,0.45)',
  backdropFilter: 'blur(6px) saturate(180%) brightness(1.15)',
  WebkitBackdropFilter: 'blur(6px) saturate(180%) brightness(1.15)',
};
// On the web: the bar handles its own drags, and a held finger shouldn't
// select a label or bring up the browser's long-press menu.
const NO_BROWSER_GESTURES = {
  touchAction: 'none',
  userSelect: 'none',
  WebkitUserSelect: 'none',
  WebkitTouchCallout: 'none',
};

/**
 * On the web, tabs you have visited are only stacked behind the current one,
 * not hidden. Pages are see-through there, so without this every one of them
 * shows at once. Made fully transparent rather than taken out of the layout, so
 * each keeps its size and scroll position for when you come back. Not
 * `visibility`: the fade-in effects set that back to visible on their own blocks.
 */
const HIDDEN: ViewStyle | null = LIVE_SKY ? { opacity: 0, pointerEvents: 'none' } : null;

/**
 * Goes by the tab bar's own state, not `isFocused`, which is also false while a
 * page such as a holding is open on top of the tabs.
 */
function inFront(key: string, state: { index: number; routes: readonly { key: string }[] }) {
  return state.routes[state.index]?.key === key;
}

export default function TabsLayout() {
  const layout = useLayout();
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...(props as unknown as TabBarProps)} />}
      screenOptions={({ route, navigation }) => ({
        tabBarPosition: layout.desktop ? 'left' : 'bottom',
        // Phone screens draw their own collapsing large title (Screen).
        headerShown: layout.desktop,
        headerStyle: { backgroundColor: SCENE_BG },
        headerTitle: ({ children }) => (
          <View style={styles.headerTitle}>
            <TitleRune title={children} size={20} />
            <Text style={styles.headerTitleTxt} accessibilityRole="header">
              {children}
            </Text>
          </View>
        ),
        headerShadowVisible: false,
        headerTitleAlign: 'left',
        headerRight: () => <AlertsBell inset={16} />,
        sceneStyle: [{ backgroundColor: SCENE_BG }, !inFront(route.key, navigation.getState()) && HIDDEN],
      })}>
      <Tabs.Screen name="index" options={{ title: 'Portfolio', tabBarIcon: tabIcon('pie-chart') }} />
      <Tabs.Screen name="discover" options={{ title: 'Discover', tabBarIcon: tabIcon('flame') }} />
      <Tabs.Screen name="catalog" options={{ title: 'Catalog', tabBarIcon: tabIcon('bookmark') }} />
      <Tabs.Screen name="charts" options={{ title: 'Charts', tabBarIcon: tabIcon('stats-chart') }} />
      <Tabs.Screen name="research" options={{ title: 'Research', tabBarIcon: tabIcon('flask') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: tabIcon('settings') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitleTxt: { color: colors.text, fontWeight: '700', fontSize: 22 },
  barWrap: { position: 'absolute', left: 12, right: 12 },
  // The tab you are dragging to, shown in place of the screen until you let go.
  preview: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  previewLabel: { color: colors.faint, fontSize: 15, fontWeight: '600' },
  // The label over the tab under your finger.
  bubbleWrap: { position: 'absolute', bottom: TAB_BAR_HEIGHT + 14, width: BUBBLE_W, alignItems: 'center' },
  bubble: {
    height: 30,
    paddingHorizontal: 14,
    borderRadius: 15,
    justifyContent: 'center',
    backgroundColor: colors.text,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  bubbleTxt: { color: colors.bg, fontSize: 13, fontWeight: '700' },
  bar: {
    flexDirection: 'row',
    height: TAB_BAR_HEIGHT,
    padding: BAR_PAD,
    borderRadius: 30,
    backgroundColor: colors.glass,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.highlight,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  pill: {
    position: 'absolute',
    top: BAR_PAD,
    bottom: BAR_PAD,
    left: BAR_PAD,
    borderRadius: 25,
    backgroundColor: 'rgba(255, 201, 92, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 201, 92, 0.28)',
  },
  sheen: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 25,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 10, fontWeight: '600', letterSpacing: 0.1 },
  rail: {
    // Dark glass, so the sky carries on behind it.
    backgroundColor: 'rgba(11, 15, 20, 0.6)',
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.border,
    paddingHorizontal: 12,
    paddingTop: 18,
    gap: 4,
  },
  railFoot: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 22 },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingBottom: 22,
  },
  brandName: { color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: 0.2 },
  railItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  railItemCompact: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 58,
    borderRadius: 10,
  },
  railItemActive: { backgroundColor: colors.surfaceAlt },
  railItemHover: { backgroundColor: colors.surface },
  railLabel: { fontSize: 14, fontWeight: '600' },
  railLabelCompact: { fontSize: 10, fontWeight: '600' },
});
