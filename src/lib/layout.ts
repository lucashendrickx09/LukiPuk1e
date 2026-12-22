import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Breakpoints for the wide (web) layout.
//
// Below DESKTOP_MIN the app is the phone layout it has always been. At and
// above it the bottom tab bar becomes a left sidebar and the Portfolio tab
// becomes a dashboard: sections side by side instead of one long column.

export const DESKTOP_MIN = 900;
/** From here the sidebar has room for labels next to its icons. */
export const SIDEBAR_LABELS_MIN = 1180;
export const SIDEBAR_WIDE = 216;
export const SIDEBAR_COMPACT = 84;

/**
 * Widest a reading screen (a holding, a research brief, settings) is allowed
 * to grow. Cards stretched across a 1400px monitor are hard to read: the eye
 * has too far to travel between a label and its value.
 */
export const READABLE_MAX = 760;

/**
 * Spread into a ScrollView's contentContainerStyle to centre a reading screen
 * at READABLE_MAX on a wide window. A no-op on a phone.
 */
export const readableColumn = {
  width: '100%' as const,
  maxWidth: READABLE_MAX,
  alignSelf: 'center' as const,
};

export interface Layout {
  width: number;
  height: number;
  desktop: boolean;
  sidebarWidth: number;
  /** Width left for the screen after the sidebar. */
  contentWidth: number;
  /** contentWidth, capped at READABLE_MAX. */
  readableWidth: number;
}

export function layoutFor(width: number, height: number, withSidebar = true): Layout {
  const desktop = width >= DESKTOP_MIN;
  const sidebarWidth =
    desktop && withSidebar ? (width >= SIDEBAR_LABELS_MIN ? SIDEBAR_WIDE : SIDEBAR_COMPACT) : 0;
  const contentWidth = width - sidebarWidth;
  return {
    width,
    height,
    desktop,
    sidebarWidth,
    contentWidth,
    readableWidth: Math.min(contentWidth, READABLE_MAX),
  };
}

/**
 * Layout for the current window.
 *
 * `withSidebar` is false for screens pushed over the tabs (a holding, a
 * company), which cover the sidebar rather than sitting next to it.
 */
export function useLayout(withSidebar = true): Layout {
  const { width, height } = useWindowDimensions();
  return layoutFor(width, height, withSidebar);
}

/** Height of the floating phone tab bar. */
export const TAB_BAR_HEIGHT = 64;

/** Gap between the floating tab bar and the bottom edge of the screen. */
export function tabBarGap(bottomInset: number): number {
  // Sits over the home indicator area like iOS's own floating bar, but never
  // closer than 10px to the edge.
  return Math.max(10, bottomInset - 12);
}

/**
 * Bottom padding a tab screen's scroll content needs so its last row can
 * scroll clear of the floating tab bar. Zero on desktop (sidebar instead).
 */
export function useTabBarInset(): number {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  if (width >= DESKTOP_MIN) return 0;
  return tabBarGap(insets.bottom) + TAB_BAR_HEIGHT + 20;
}
