import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { ColorValue, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertsBell } from '@/components/AlertsBell';
import { SIDEBAR_WIDE, useLayout } from '@/lib/layout';
import { colors } from '@/theme';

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
  const paddingBottom = insets.bottom > 0 ? 12 : 8;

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
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkTxt}>S</Text>
          </View>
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

  return (
    <View style={[styles.bar, { paddingBottom }]}>
      {items.map(({ route, options, focused, onPress }) => {
        const color = focused ? colors.blue : colors.faint;
        return (
          <TouchableOpacity
            key={route.key}
            accessibilityRole="button"
            accessibilityState={focused ? { selected: true } : {}}
            onPress={onPress}
            style={styles.item}
            activeOpacity={0.7}>
            {options.tabBarIcon?.({ focused, color: color as string, size: 23 })}
            <Text style={[styles.label, { color }]} numberOfLines={1}>
              {options.title ?? route.name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const layout = useLayout();
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...(props as unknown as TabBarProps)} />}
      screenOptions={{
        tabBarPosition: layout.desktop ? 'left' : 'bottom',
        headerStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { color: colors.text, fontWeight: '700', fontSize: 22 },
        headerShadowVisible: false,
        headerTitleAlign: 'left',
        headerRight: () => <AlertsBell />,
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Portfolio', tabBarIcon: tabIcon('pie-chart') }} />
      <Tabs.Screen name="discover" options={{ title: 'Discover', tabBarIcon: tabIcon('flame') }} />
      <Tabs.Screen name="catalog" options={{ title: 'Catalog', tabBarIcon: tabIcon('bookmark') }} />
      <Tabs.Screen name="folders" options={{ title: 'Folders', tabBarIcon: tabIcon('folder') }} />
      <Tabs.Screen name="research" options={{ title: 'Research', tabBarIcon: tabIcon('flask') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: tabIcon('settings') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 10,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 2 },
  label: { fontSize: 10, fontWeight: '600' },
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
  brandMark: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkTxt: { color: '#08111E', fontSize: 17, fontWeight: '900' },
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
