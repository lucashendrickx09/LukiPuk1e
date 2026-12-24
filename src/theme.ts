export const colors = {
  bg: '#0B0F14',
  surface: '#121821',
  surfaceAlt: '#1A222E',
  border: '#232D3B',
  text: '#E6EDF3',
  muted: '#8B98A9',
  // Was #5C6878 — 3.4:1 on the page background, below the 4.5:1 AA floor, and
  // it is the colour on the app's *smallest* text (captions, chart axis
  // labels, inactive tab labels). #808D9E clears AA on all three surfaces:
  // 5.69 on bg, 5.28 on surface, 4.74 on surfaceAlt.
  faint: '#808D9E',
  green: '#53D769',
  red: '#FF6B6B',
  /**
   * The gold of the runes. Anything you can tap, and whatever is selected. It
   * never carries a meaning of its own, so warnings have a colour to themselves.
   */
  accent: '#FFC95C',
  /** Text and icons on top of a filled accent. */
  onAccent: '#0B0F14',
  gold: '#FFC95C',
  /** Careful: worth a look, but not an error. Embers rather than gold. */
  warn: '#FF9A5C',
  /** Information and data that is neither good nor bad. */
  frost: '#8FBFEA',
  /** Research. The violet edge of the northern lights. */
  purple: '#B7A2F2',
  /** Frosted surfaces that float over content (tab bar, collapsed header). */
  glass: 'rgba(16, 22, 31, 0.78)',
  /** Card edges: a faint line all round, a brighter one on top like a lit bevel. */
  hairline: 'rgba(255, 255, 255, 0.06)',
  highlight: 'rgba(255, 255, 255, 0.10)',
};

/** Web-only CSS for frosted glass; harmless elsewhere. */
export const glassBlur = {
  backdropFilter: 'blur(22px) saturate(170%)',
  WebkitBackdropFilter: 'blur(22px) saturate(170%)',
} as unknown as Record<string, never>;

/**
 * Direction is semantic, not decorative. Everything that means "up" or "down"
 * reads these rather than green/red directly, so the pair can be swapped for a
 * colour-blind palette in one place.
 */
export const semantic = {
  up: colors.green,
  down: colors.red,
  flat: colors.muted,
};

/**
 * Categories in a chart, always handed out in this order. The first eight were
 * picked and ordered so that neighbours stay apart for colour-blind readers
 * too; the last two only come into play past eight categories. None of them is
 * the up green or the down red.
 */
export const chartPalette = [
  '#C98F2B', // gold
  '#4A90D0', // frost
  '#35B384', // aurora
  '#9579DC', // heather
  '#C85A3C', // ember
  '#2BA3B0', // fjord
  '#7C8A2E', // moss
  '#D977AB', // dawn
  '#A8895E', // driftwood
  '#7E8C9E', // slate
];

/** The same hues, light enough to be read as letters on a dark badge. */
const badgeTints = [
  '#F0C368',
  '#8FBFEA',
  '#6FD3AB',
  '#BBA6F0',
  '#F09A7C',
  '#6CCAD4',
  '#BCC96E',
  '#EFA3C8',
];

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export const radius = { sm: 8, md: 12, lg: 16, card: 20, xl: 24, pill: 999 };

/** A colour for a ticker's monogram, stable per symbol. */
export function symbolTint(symbol: string): string {
  let h = 0;
  for (let i = 0; i < symbol.length; i++) h = (h * 31 + symbol.charCodeAt(i)) >>> 0;
  return badgeTints[h % badgeTints.length];
}

/**
 * One type scale instead of ad-hoc sizes. `hero` is the portfolio total,
 * `title` a screen or card heading, `body` running text, `label` a field
 * label, `caption` the smallest text that is still allowed to carry meaning.
 */
export const type = {
  hero: { fontSize: 34, fontWeight: '800' },
  large: { fontSize: 28, fontWeight: '800' },
  title: { fontSize: 19, fontWeight: '800' },
  heading: { fontSize: 16, fontWeight: '700' },
  subhead: { fontSize: 15, fontWeight: '700' },
  body: { fontSize: 14, fontWeight: '400' },
  bodyStrong: { fontSize: 14, fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '400' },
  caption: { fontSize: 12, fontWeight: '400' },
} as const;

/** Minimum comfortable touch target (Apple HIG / WCAG 2.5.5). */
export const HIT = 44;

/** Applied to any number that changes in place, so digits do not jitter. */
export const tabular = { fontVariant: ['tabular-nums' as const] };

export function plColor(value: number): string {
  if (value > 0) return semantic.up;
  if (value < 0) return semantic.down;
  return semantic.flat;
}
