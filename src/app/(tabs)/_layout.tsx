import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ColorValue, Pressable, StyleSheet, Text, View } from 'react-native';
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
              {options.tabBarIcon?.({ focused, color: focused ? colors.blue : color, size: 21 })}
              <Text
                style={labelled ? [styles.railLabel, { color }] : [styles.railLabelCompact, { color }]}
                numberOfLines={1}>
                {options.title ?? route.name}
              </Text>
            </Pressable>
          );
        })}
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

/**
 * The phone tab bar: a frosted pill floating over the content, with a
 * highlight that glides to the tab you pick and an icon that pops when
 * selected.
 */
function PhoneTabBar({ items, bottomInset }: { items: TabItem[]; bottomInset: number }) {
  const [inner, setInner] = useState(0);
  const slot = inner > 0 ? inner / items.length : 0;
  const index = Math.max(0, items.findIndex((i) => i.focused));
  const x = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    if (!slot) return;
    // First placement jumps; after that it glides.
    x.set(placed.current ? withSpring(index * slot, springs.glide) : index * slot);
    placed.current = true;
  }, [index, slot, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View pointerEvents="box-none" style={[styles.barWrap, { bottom: tabBarGap(bottomInset) }]}>
      <View
        style={[styles.bar, glassBlur]}
        onLayout={(e) => setInner(e.nativeEvent.layout.width - BAR_PAD * 2)}>
        {slot > 0 ? <Animated.View style={[styles.pill, { width: slot }, pill]} /> : null}
        {items.map((item) => (
          <TabButton key={item.route.key} item={item} />
        ))}
      </View>
    </View>
  );
}

function TabButton({ item }: { item: TabItem }) {
  const { options, focused, onPress, route } = item;
  const ok = useMotionOK();
  const pop = useSharedValue(1);
  const was = useRef(focused);
  useEffect(() => {
    if (focused && !was.current && ok) {
      pop.set(withSequence(withTiming(0.8, { duration: 90 }), withSpring(1, springs.snappy)));
    }
    was.current = focused;
  }, [focused, ok, pop]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  const color = focused ? colors.blue : colors.faint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={focused ? { selected: true } : {}}
      accessibilityLabel={options.title ?? route.name}
      onPress={onPress}
      style={styles.item}>
      <Animated.View style={iconStyle}>
        {options.tabBarIcon?.({ focused, color: color as string, size: 22 })}
      </Animated.View>
      <Text style={[styles.label, { color }, focused && { fontWeight: '700' }]} numberOfLines={1}>
        {options.title ?? route.name}
      </Text>
    </Pressable>
  );
}

export default function TabsLayout() {
  const layout = useLayout();
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...(props as unknown as TabBarProps)} />}
      screenOptions={{
        tabBarPosition: layout.desktop ? 'left' : 'bottom',
        // Phone screens draw their own collapsing large title (Screen).
        headerShown: layout.desktop,
        headerStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { color: colors.text, fontWeight: '700', fontSize: 22 },
        headerShadowVisible: false,
        headerTitleAlign: 'left',
        headerRight: () => <AlertsBell inset={16} />,
        sceneStyle: { backgroundColor: colors.bg },
      }}>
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
  barWrap: { position: 'absolute', left: 12, right: 12 },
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
    backgroundColor: 'rgba(90, 169, 255, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(90, 169, 255, 0.28)',
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 10, fontWeight: '600', letterSpacing: 0.1 },
  rail: {
    backgroundColor: colors.bg,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.border,
    paddingHorizontal: 12,
    paddingTop: 18,
    gap: 4,
  },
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
