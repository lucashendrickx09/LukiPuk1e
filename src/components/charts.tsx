import { useTwelveDataStatus } from '@/api/twelvedata';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  PanResponder,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Polyline,
  Rect,
  Stop,
} from 'react-native-svg';
import { PulseDot, Skeleton, springs, useMotionOK, useReveal, useTween } from '@/components/motion';
import { chartPalette, colors, plColor, radius, spacing, tabular } from '@/theme';
import { fmtDay, fmtMoney, fmtPct, fmtVolume, MINUS } from '@/utils/format';

/** An id safe to use inside url(#…) — React's useId contains colons. */
function useSvgId(prefix: string): string {
  return prefix + useId().replace(/[^a-zA-Z0-9]/g, '');
}

/** Linear resample of a series to `k` points. */
function resample(ys: number[], k: number): number[] {
  if (ys.length === k) return ys;
  if (ys.length === 1) return Array(k).fill(ys[0]);
  const out = new Array<number>(k);
  for (let i = 0; i < k; i++) {
    const f = (i / (k - 1)) * (ys.length - 1);
    const a = Math.floor(f);
    const b = Math.min(ys.length - 1, a + 1);
    out[i] = ys[a] + (ys[b] - ys[a]) * (f - a);
  }
  return out;
}

/**
 * Drives a 0→1 progress with requestAnimationFrame whenever `key` changes.
 * Returns 1 when idle. Skipped entirely under reduced motion.
 */
function useKeyedProgress(key: unknown, duration: number, enabled: boolean): number {
  const [t, setT] = useState(1);
  useEffect(() => {
    if (!enabled) {
      setT(1);
      return;
    }
    let raf = 0;
    let start = 0;
    setT(0);
    const step = (now: number) => {
      if (!start) start = now;
      const k = Math.min(1, (now - start) / duration);
      setT(k);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return t;
}

const easeInOutCubic = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOutQuart = (k: number) => 1 - Math.pow(1 - k, 4);

// Hand-rolled SVG charts — no chart library, so they work identically on
// iOS, Android, and the web preview.

export function Sparkline({
  values,
  width = 72,
  height = 28,
  color,
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
}) {
  if (values.length < 2) return <View style={{ width, height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * (width - 2) + 1;
      const y = height - 2 - ((v - min) / range) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke = color ?? (values[values.length - 1] >= values[0] ? colors.green : colors.red);
  return (
    <Svg width={width} height={height}>
      <Polyline points={pts} fill="none" stroke={stroke} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/**
 * A chart you can press and hold to read.
 *
 * The scrubbed value does NOT get a tooltip: `onScrub` reports the index and
 * the caller swaps its own big header number. A tooltip would sit under the
 * finger; the header is large, fixed, and never covered.
 *
 * Gesture rules, which matter because this lives inside a page that scrolls:
 * a horizontal drag scrubs, a vertical drag scrolls the page, and holding
 * still for a moment also starts a scrub. While scrubbing on the web the
 * page scroll is suppressed with a non-passive touchmove listener, the only
 * thing that stops an in-flight browser scroll.
 */
// ---- Chart detail: price scale, date axis ---------------------------------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Right-hand price scale. */
const GUTTER = 54;
/** Room above the highest point and below the lowest for their labels. */
const PAD_T = 22;
const PAD_B = 18;
const AXIS_H = 18;
const TAG_H = 18;

/** Three to five round numbers spanning [min, max]: 140, 160, 180. */
function niceTicks(min: number, max: number, target = 4): number[] {
  const span = max - min;
  if (!(span > 0) || !Number.isFinite(span)) return [];
  const rough = span / target;
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const r = rough / mag;
  const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(+v.toFixed(8));
  return out;
}

/** `percent` is a gain or a loss, so it carries its sign; `rate` is a plain percentage. */
export type ChartUnit = 'money' | 'percent' | 'rate';

const pctTag = (v: number, digits: number, unit: ChartUnit) =>
  `${v > 0 && unit === 'percent' ? '+' : ''}${v.toFixed(digits)}%`.replace('-', MINUS);

/** Labels for the price scale, with only as many decimals as the step needs. */
function axisFormatter(step: number, top: number, unit: ChartUnit): (v: number) => string {
  if (unit !== 'money') return (v) => pctTag(v, step >= 1 ? 0 : 1, unit);
  if (top >= 10_000) {
    const dec = step >= 1000 ? 0 : step >= 100 ? 1 : 2;
    return (v) => `$${(v / 1000).toFixed(dec)}K`;
  }
  const dec = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  return (v) =>
    '$' + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

/** A precise but short price for a tag on the scale: $186.40, $1,240, $45.1K. */
function tagText(v: number, unit: ChartUnit = 'money'): string {
  if (unit !== 'money') return pctTag(v, Math.abs(v) >= 100 ? 0 : 1, unit);
  if (Math.abs(v) >= 10_000) return `$${(v / 1000).toFixed(1)}K`;
  if (Math.abs(v) >= 1_000) return '$' + Math.round(v).toLocaleString('en-US');
  return '$' + v.toFixed(2);
}

/**
 * Where to print dates under the line: month starts for longer ranges
 * (every 2nd, 3rd or 6th month as space allows, January as the year), the
 * first trading day of each week for a month or less.
 */
function dateTicks(dates: string[], px: (i: number) => number, plotW: number) {
  const n = dates.length;
  const spanDays = (Date.parse(dates[n - 1]) - Date.parse(dates[0])) / 86_400_000;
  const room = Math.max(2, Math.floor(plotW / 62));
  let picks: number[] = [];
  let label: (d: string) => string;
  if (spanDays > 45) {
    const starts: number[] = [];
    for (let i = 1; i < n; i++) if (dates[i].slice(5, 7) !== dates[i - 1].slice(5, 7)) starts.push(i);
    const month = (i: number) => +dates[i].slice(5, 7) - 1;
    const k = [1, 2, 3, 6, 12].find((k) => starts.filter((i) => month(i) % k === 0).length <= room) ?? 12;
    picks = starts.filter((i) => month(i) % k === 0);
    label = (d) => (d.slice(5, 7) === '01' ? d.slice(0, 4) : MONTHS[+d.slice(5, 7) - 1]);
  } else {
    const dow = (d: string) => new Date(d + 'T00:00:00Z').getUTCDay();
    for (let i = 1; i < n; i++) if (dow(dates[i]) < dow(dates[i - 1])) picks.push(i);
    while (picks.length > room) picks = picks.filter((_, j) => j % 2 === 0);
    label = (d) => `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`;
  }
  return picks.filter((i) => px(i) > 18 && px(i) < plotW - 18).map((i) => ({ i, label: label(dates[i]) }));
}

/** A price pinned to the scale: filled for the line, outlined for a reference. */
function ScaleTag({ left, y, maxY, text, color, filled }: { left: number; y: number; maxY: number; text: string; color: string; filled: boolean }) {
  return (
    <View
      style={{
        position: 'absolute',
        left,
        top: Math.max(0, Math.min(maxY - TAG_H, y - TAG_H / 2)),
        height: TAG_H,
        paddingHorizontal: 4,
        borderRadius: 5,
        justifyContent: 'center',
        backgroundColor: filled ? color : colors.bg,
        borderWidth: filled ? 0 : 1,
        borderColor: color,
      }}>
      <Text style={{ color: filled ? colors.bg : color, fontSize: 10, fontWeight: '800', ...tabular }}>{text}</Text>
    </View>
  );
}

export interface ChartRefLine {
  value: number;
  /** Short name printed on the line, e.g. "Avg cost". */
  label: string;
  color: string;
}
export interface ChartMarker {
  index: number;
  color: string;
}

export function InteractiveChart({
  values,
  dates,
  width,
  height = 180,
  loading,
  loadingText,
  emptyText = 'No history available',
  onScrub,
  color,
  baseline,
  showDates = true,
  live = true,
  detailed = false,
  axis = true,
  refLines,
  markers,
  volumes,
  hover = false,
  compare,
  unit = 'money',
}: {
  values: number[];
  /**
   * A second, quieter line on the same scale, e.g. the S&P 500 behind your
   * portfolio. Same length as values.
   */
  compare?: number[] | null;
  /** What the scale and its tags read in. */
  unit?: ChartUnit;
  /** Same length as values; used only by the caller for its own label. */
  dates?: string[];
  /**
   * Simple: "Sep 10 → Today" under the line. Detailed: dates along the
   * bottom. Either way it needs `dates`.
   */
  showDates?: boolean;
  /**
   * The full chart for the Charts tab: price scale, gridlines, dates, high
   * and low, a crosshair with tags, reference lines and markers. Off, it is
   * the clean line the Portfolio tab and stock pages use.
   */
  detailed?: boolean;
  /** With `detailed`: the price scale on the right. */
  axis?: boolean;
  /** Horizontal reference lines, e.g. your average cost. */
  refLines?: ChartRefLine[];
  /** Dots on the line, e.g. the days you bought. */
  markers?: ChartMarker[];
  /**
   * With `detailed`: shares traded each day, same length as values. Drawn as
   * bars along the bottom, green on an up day and red on a down day.
   */
  volumes?: number[];
  /**
   * Web, with a mouse: pointing at the chart reads the day under the pointer,
   * no button needed. Pressing and dragging still works as before.
   */
  hover?: boolean;
  /** Pulse a "live" dot on the last point. */
  live?: boolean;
  width: number;
  height?: number;
  loading?: boolean;
  /** Replaces the generic line under the placeholder, e.g. a count of holdings. */
  loadingText?: string;
  emptyText?: string;
  onScrub?: (index: number | null) => void;
  color?: string;
  /** Value the line is coloured against. Defaults to the first point. */
  baseline?: number;
}) {
  const [scrub, setScrub] = useState<number | null>(null);
  const history = useTwelveDataStatus();
  const originX = useRef(0);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const armed = useRef(false);
  const blocker = useRef<((e: Event) => void) | null>(null);
  const releaseGuard = useRef<(() => void) | null>(null);
  const scrubRef = useRef<number | null>(null);
  const boxRef = useRef<View>(null);
  const ok = useMotionOK();
  const fillId = useSvgId('fill');
  const clipId = useSvgId('clip');

  const n = values.length;
  const hasDates = showDates && !!dates && dates.length === n;
  const withDates = detailed && hasDates; // dates along the bottom
  const simpleDates = !detailed && hasDates; // "Sep 10 → Today"
  const scale = detailed && axis;
  const padT = detailed ? PAD_T : 10;
  const padB = detailed ? PAD_B : 6;
  const plotH = detailed ? height - (withDates ? AXIS_H : 4) : height - 16;
  const plotW = scale ? width - GUTTER : width;
  // Volume takes a band at the bottom; the line keeps the space above it.
  const vols =
    detailed && volumes && volumes.length === n && volumes.some((v) => v > 0) ? volumes : null;
  const volH = vols ? Math.round(Math.min(110, Math.max(34, plotH * 0.17))) : 0;
  const px = useCallback((i: number) => (n < 2 ? 0 : (i / (n - 1)) * (plotW - 8) + 4), [n, plotW]);

  const { min, max } = useMemo(() => {
    if (!n) return { min: 0, max: 1 };
    const all = compare && compare.length === n ? values.concat(compare) : values;
    return { min: Math.min(...all), max: Math.max(...all) };
  }, [values, compare, n]);
  const range = max - min || 1;
  const py = useCallback(
    (v: number) => plotH - padB - volH - ((v - min) / range) * (plotH - padT - padB - volH),
    [plotH, min, range, padB, padT, volH],
  );

  const indexFor = useCallback(
    (pageX: number) => {
      if (n < 2) return 0;
      const local = pageX - originX.current;
      const frac = (local - 4) / Math.max(1, plotW - 8);
      return Math.max(0, Math.min(n - 1, Math.round(frac * (n - 1))));
    },
    [n, plotW],
  );

  // Stop the browser from scrolling the page under a scrub. touch-action is
  // evaluated when the gesture starts, so it cannot help once a scroll is
  // already in flight — only a non-passive preventDefault can.
  const lockPage = useCallback(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || blocker.current) return;
    const block = (e: Event) => e.preventDefault();
    blocker.current = block;
    document.addEventListener('touchmove', block, { passive: false });
  }, []);
  const unlockPage = useCallback(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !blocker.current) return;
    document.removeEventListener('touchmove', blocker.current);
    blocker.current = null;
  }, []);

  /**
   * End a scrub. Safe to call twice.
   *
   * This must not depend on the PanResponder having been granted: a press and
   * hold that never moves arms the scrub from the hold timer alone, and if
   * the finger then lifts, no responder callback fires. Without an
   * independent end the chart stayed scrubbed and the page stayed
   * scroll-locked for good.
   */
  const endScrub = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    if (releaseGuard.current) {
      releaseGuard.current();
      releaseGuard.current = null;
    }
    if (!armed.current && scrubRef.current === null) {
      unlockPage();
      return;
    }
    armed.current = false;
    scrubRef.current = null;
    unlockPage();
    setScrub(null);
    onScrub?.(null);
  }, [onScrub, unlockPage]);

  // Pointing (no button): read the day under the mouse, and let go of it when
  // the mouse leaves. A press-and-drag in progress takes precedence.
  const hoverProps =
    hover && Platform.OS === 'web'
      ? {
          onMouseMove: (e: { nativeEvent: { pageX: number } }) => {
            if (armed.current) return;
            const i = indexFor(e.nativeEvent.pageX);
            if (i === scrubRef.current) return;
            scrubRef.current = i;
            setScrub(i);
            onScrub?.(i);
          },
          onMouseLeave: () => {
            if (armed.current || scrubRef.current === null) return;
            scrubRef.current = null;
            setScrub(null);
            onScrub?.(null);
          },
        }
      : null;

  // The finger can leave the element (or the window) before it lifts, so the
  // end of the gesture is also watched globally while a scrub is live.
  const watchRelease = useCallback(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || releaseGuard.current) return;
    const end = () => endScrub();
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    window.addEventListener('mouseup', end);
    releaseGuard.current = () => {
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
      window.removeEventListener('mouseup', end);
    };
  }, [endScrub]);

  const moveScrub = useCallback(
    (pageX: number) => {
      const i = indexFor(pageX);
      scrubRef.current = i;
      setScrub(i);
      onScrub?.(i);
    },
    [indexFor, onScrub],
  );

  // Release the page lock and the global listeners if the chart unmounts
  // mid-scrub — otherwise the whole page stays unscrollable.
  useEffect(
    () => () => {
      unlockPage();
      releaseGuard.current?.();
      releaseGuard.current = null;
    },
    [unlockPage],
  );

  const responder = useMemo(
    () =>
      PanResponder.create({
        // Never claim the touch outright — a plain tap and a vertical scroll
        // must both still reach the page.
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: (e: GestureResponderEvent) => {
          const { pageX } = e.nativeEvent;
          if (holdTimer.current) clearTimeout(holdTimer.current);
          watchRelease();
          holdTimer.current = setTimeout(() => {
            armed.current = true;
            lockPage();
            moveScrub(pageX);
          }, 180);
          return false;
        },
        onMoveShouldSetPanResponder: (_e, g) => {
          if (armed.current) return true;
          const horizontal = Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy);
          if (!horizontal && holdTimer.current) {
            // Moved vertically first — this is a page scroll, not a read.
            clearTimeout(holdTimer.current);
            holdTimer.current = null;
          }
          return horizontal;
        },
        onPanResponderGrant: (e: GestureResponderEvent) => {
          armed.current = true;
          lockPage();
          watchRelease();
          moveScrub(e.nativeEvent.pageX);
        },
        onPanResponderMove: (e: GestureResponderEvent) => moveScrub(e.nativeEvent.pageX),
        onPanResponderRelease: endScrub,
        onPanResponderTerminate: endScrub,
        onPanResponderTerminationRequest: () => !armed.current,
      }),
    [endScrub, lockPage, moveScrub, watchRelease],
  );

  // ---- Motion: draw the line in the first time, morph it between ranges ----
  const targetYs = useMemo(() => values.map((v) => py(v)), [values, py]);
  const shown = useRef<number[] | null>(null);
  const morphFrom = useRef<number[] | null>(null);
  const [drawKey, setDrawKey] = useState(0);
  const [morphKey, setMorphKey] = useState(0);
  useEffect(() => {
    if (n < 2) return;
    if (!shown.current) {
      setDrawKey((k) => k + 1);
    } else if (shown.current.join() !== targetYs.join()) {
      morphFrom.current = shown.current;
      setMorphKey((k) => k + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetYs]);
  const drawT = useKeyedProgress(drawKey, 1100, ok && drawKey > 0);
  const morphT = useKeyedProgress(morphKey, 520, ok && morphKey > 0);
  const morphing = morphKey > 0 && morphT < 1 && !!morphFrom.current;
  const drawing = drawKey > 0 && drawT < 1;

  // The line as drawn this frame: the real series, or a blend mid-morph.
  const frame = useMemo(() => {
    if (!morphing || !morphFrom.current) return { xs: targetYs.map((_, i) => px(i)), ys: targetYs };
    const k = Math.max(morphFrom.current.length, n);
    const a = resample(morphFrom.current, k);
    const b = resample(targetYs, k);
    const e = easeInOutCubic(morphT);
    const xs = a.map((_, i) => (k < 2 ? 0 : (i / (k - 1)) * (plotW - 8) + 4));
    return { xs, ys: a.map((y, i) => y + (b[i] - y) * e) };
  }, [morphing, morphT, targetYs, n, px, plotW]);
  useEffect(() => {
    shown.current = frame.ys;
  });

  // Volume bars as two paths (up, down) rather than hundreds of shapes, so a
  // scrub does not redraw them. On long ranges a day would be under a pixel,
  // so days are grouped (newest group ending today) to keep each bar about
  // 3px wide with a gap; a group is up or down by its last close against the
  // close before it.
  const volBars = useMemo(() => {
    if (!vols) return null;
    const step = n > 1 ? (plotW - 8) / (n - 1) : plotW;
    const per = Math.max(1, Math.ceil(3.2 / step));
    const groups: { a: number; b: number; sum: number }[] = [];
    for (let end = n - 1; end >= 0; end -= per) {
      const start = Math.max(0, end - per + 1);
      let sum = 0;
      for (let i = start; i <= end; i++) sum += vols[i] || 0;
      groups.unshift({ a: start, b: end, sum });
    }
    const vmax = Math.max(...groups.map((g) => g.sum));
    if (!(vmax > 0)) return null;
    const w = Math.max(1, Math.min(8, step * per * 0.62));
    const heightOf = (sum: number) => Math.max(1, (sum / vmax) * volH);
    const isDown = (g: { a: number; b: number }) => values[g.b] < values[Math.max(0, g.a - 1)];
    let up = '';
    let down = '';
    for (const g of groups) {
      if (!g.sum) continue;
      const x = px((g.a + g.b) / 2) - w / 2;
      const seg = `M${x.toFixed(1)} ${plotH}h${w.toFixed(2)}V${(plotH - heightOf(g.sum)).toFixed(1)}h${(-w).toFixed(2)}Z`;
      if (isDown(g)) down += seg;
      else up += seg;
    }
    const groupAt = (i: number) => groups.find((g) => i >= g.a && i <= g.b) ?? null;
    return { up, down, w, heightOf, groupAt, isDown, per };
  }, [vols, n, plotW, volH, plotH, px, values]);

  if (loading) {
    return (
      <View style={{ width, height, justifyContent: 'center' }}>
        <Skeleton width={width} height={plotH - 8} radius={14} />
        <Text style={{ color: colors.faint, fontSize: 12, textAlign: 'center', marginTop: 8 }}>
          {history.state === 'waiting'
            ? 'Waiting a moment for Twelve Data’s per-minute limit…'
            : (loadingText ??
              (history.state === 'working' && history.pending > 1
                ? `Loading price history · ${history.pending} to go`
                : 'Loading price history…'))}
        </Text>
      </View>
    );
  }

  if (n < 2) {
    return (
      <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.faint, fontSize: 12 }}>{emptyText}</Text>
      </View>
    );
  }

  const base = baseline ?? values[0];
  const up = values[n - 1] >= base;
  const stroke = color ?? (up ? colors.green : colors.red);

  const { xs, ys } = frame;
  const pathFor = (from: number, to: number) => {
    let p = `M ${xs[from]} ${ys[from]}`;
    for (let i = from + 1; i <= to; i++) p += ` L ${xs[i]} ${ys[i]}`;
    return p;
  };
  const last = xs.length - 1;
  // A range change can leave the last scrub index past the end of the new
  // series; treat that as no scrub rather than reading undefined.
  const scrubAt = scrub !== null && values[scrub] !== undefined && !morphing ? scrub : null;
  const sx = scrubAt === null ? null : px(scrubAt);
  const sy = scrubAt === null ? null : py(values[scrubAt]);
  // While scrubbing, the line after your finger dims — the future of that day.
  const litTo = scrubAt ?? last;
  const d = pathFor(0, litTo);
  const dim = scrubAt !== null && scrubAt < last ? pathFor(scrubAt, last) : null;
  const area = `${d} L ${xs[litTo]} ${plotH} L ${xs[0]} ${plotH} Z`;
  const baseY = py(base);
  const drawW = drawing ? easeOutQuart(drawT) * width : width;
  const idle = scrubAt === null && !drawing && !morphing;

  // ---- Detail: price scale, reference lines, extremes, dates ----
  const ticks = scale ? niceTicks(min, max) : [];
  const fmtAxis = axisFormatter(ticks.length > 1 ? ticks[1] - ticks[0] : range, max, unit);
  const other = compare && compare.length === n && !morphing ? compare : null;
  const refs = (detailed ? (refLines ?? []) : []).map((r) => ({
    ...r,
    inside: r.value >= min && r.value <= max,
    y: py(r.value),
  }));
  // Tags on the scale: the line's own (latest or scrubbed) wins its spot, and
  // a reference tag that would overlap it steps to whichever side has room.
  const lineTagY = !scale ? null : sy !== null ? sy : idle ? ys[last] : null;
  const placed: number[] = lineTagY !== null ? [lineTagY] : [];
  const clear = (y: number) => placed.every((p) => Math.abs(y - p) >= TAG_H + 2);
  const inBounds = (y: number) => y >= TAG_H / 2 && y <= plotH - TAG_H / 2;
  const refTagY = refs.map((r) => {
    if (!r.inside) return null;
    let y = r.y;
    if (!clear(y)) {
      const near = placed.find((p) => Math.abs(y - p) < TAG_H + 2) as number;
      const first = y <= near ? near - (TAG_H + 2) : near + (TAG_H + 2);
      const second = y <= near ? near + (TAG_H + 2) : near - (TAG_H + 2);
      y = inBounds(first) && clear(first) ? first : second;
    }
    placed.push(y);
    return y;
  });
  // Scale labels give way to the tags printed over them.
  const taken = placed;
  const tickLabels = ticks.filter((t) => taken.every((y) => Math.abs(py(t) - y) > TAG_H - 2));
  const xTicks = withDates ? dateTicks(dates as string[], px, plotW) : [];
  const hiIdx = values.indexOf(max);
  const loIdx = values.indexOf(min);
  const extreme = (i: number, above: boolean) => {
    const x = px(i);
    const y = py(values[i]);
    const w = 96;
    const align: 'left' | 'right' | 'center' = x < w / 2 ? 'left' : x > plotW - w / 2 ? 'right' : 'center';
    const left = align === 'left' ? Math.max(0, x - 6) : align === 'right' ? Math.min(plotW, x + 6) - w : x - w / 2;
    return (
      <Text
        key={above ? 'hi' : 'lo'}
        style={{
          position: 'absolute',
          left,
          width: w,
          top: above ? y - 18 : y + 5,
          textAlign: align,
          color: colors.muted,
          fontSize: 10,
          fontWeight: '700',
          ...tabular,
        }}>
        {fmtMoney(values[i], values[i] >= 10_000 ? 0 : 2)}
      </Text>
    );
  };
  // The latest point already has its tag on the scale, so it gets no label.
  const showHi = detailed && !compare && idle && hiIdx !== loIdx && hiIdx !== n - 1;
  const showLo = detailed && !compare && idle && hiIdx !== loIdx && loIdx !== n - 1;

  return (
    <View
      ref={boxRef}
      collapsable={false}
      onLayout={() => {
        boxRef.current?.measureInWindow?.((x) => {
          originX.current = x;
        });
      }}
      {...responder.panHandlers}
      {...hoverProps}
      // Tell the browser we may handle horizontal movement ourselves while
      // still allowing a vertical flick to scroll the page.
      {...(Platform.OS === 'web' ? { dataSet: { chart: 'scrub' } } : null)}
      style={{ width, height, ...(Platform.OS === 'web' ? { touchAction: 'pan-y' } : null) }}>
      <Svg width={width} height={plotH}>
        <Defs>
          <LinearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={stroke} stopOpacity={0.3} />
            <Stop offset="0.75" stopColor={stroke} stopOpacity={0.04} />
            <Stop offset="1" stopColor={stroke} stopOpacity={0} />
          </LinearGradient>
          <ClipPath id={clipId}>
            <Rect x={0} y={0} width={drawW} height={plotH} />
          </ClipPath>
        </Defs>
        {/* Grid: round prices across, the dated ticks down. Barely there. */}
        {ticks.map((t) => (
          <Line key={`h${t}`} x1={0} y1={py(t)} x2={plotW} y2={py(t)} stroke={colors.faint} strokeWidth={1} strokeDasharray="2 5" opacity={0.22} />
        ))}
        {xTicks.map((t) => (
          <Line key={`v${t.i}`} x1={px(t.i)} y1={0} x2={px(t.i)} y2={plotH} stroke={colors.faint} strokeWidth={1} strokeDasharray="2 5" opacity={0.12} />
        ))}
        {/* Where the range started: a faint dotted reference line. */}
        <Line x1={0} y1={baseY} x2={plotW} y2={baseY} stroke={colors.faint} strokeWidth={1} strokeDasharray="1.5 5" opacity={0.45} />
        {refs
          .filter((r) => r.inside)
          .map((r) => (
            <Line key={`r${r.label}`} x1={0} y1={r.y} x2={plotW} y2={r.y} stroke={r.color} strokeWidth={1} strokeDasharray="5 4" opacity={0.75} />
          ))}
        <G clipPath={drawing ? `url(#${clipId})` : undefined}>
          {volBars ? (
            <>
              <Path d={volBars.up} fill={colors.green} fillOpacity={scrubAt !== null ? 0.18 : 0.3} />
              <Path d={volBars.down} fill={colors.red} fillOpacity={scrubAt !== null ? 0.18 : 0.3} />
            </>
          ) : null}
          <Path d={area} fill={`url(#${fillId})`} />
          {other ? (
            <Path
              d={other.map((v, i) => `${i ? 'L' : 'M'} ${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join(' ')}
              fill="none"
              stroke={colors.muted}
              strokeWidth={1.6}
              strokeLinejoin="round"
              opacity={scrubAt !== null ? 0.5 : 0.85}
            />
          ) : null}
          {dim ? <Path d={dim} fill="none" stroke={colors.faint} strokeWidth={2} opacity={0.4} strokeLinejoin="round" /> : null}
          <Path d={d} fill="none" stroke={stroke} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
          {detailed && !morphing
            ? (markers ?? [])
                .filter((m) => m.index >= 0 && m.index < n)
                .map((m) => (
                  <Circle key={`m${m.index}`} cx={xs[m.index]} cy={ys[m.index]} r={4} fill={m.color} stroke={colors.bg} strokeWidth={1.5} />
                ))
            : null}
        </G>
        {showHi ? <Circle cx={px(hiIdx)} cy={py(max)} r={2.5} fill={colors.bg} stroke={colors.muted} strokeWidth={1.25} /> : null}
        {showLo ? <Circle cx={px(loIdx)} cy={py(min)} r={2.5} fill={colors.bg} stroke={colors.muted} strokeWidth={1.25} /> : null}
        {volBars && scrubAt !== null && volBars.groupAt(scrubAt)?.sum
          ? (() => {
              // The bar under your finger, lit up.
              const g = volBars.groupAt(scrubAt)!;
              const w = Math.max(2, volBars.w);
              return (
                <Rect
                  x={px((g.a + g.b) / 2) - w / 2}
                  y={plotH - volBars.heightOf(g.sum)}
                  width={w}
                  height={volBars.heightOf(g.sum)}
                  fill={volBars.isDown(g) ? colors.red : colors.green}
                  opacity={0.95}
                />
              );
            })()
          : null}
        {sx !== null && sy !== null ? (
          <>
            {/* A crosshair: the day down, the price across to the scale. */}
            <Line x1={sx} y1={0} x2={sx} y2={plotH} stroke={colors.faint} strokeWidth={1} opacity={0.55} />
            {detailed ? (
              <Line x1={0} y1={sy} x2={plotW} y2={sy} stroke={colors.faint} strokeWidth={1} strokeDasharray="3 4" opacity={0.5} />
            ) : null}
            {other ? <Circle cx={sx} cy={py(other[scrubAt as number])} r={3.5} fill={colors.muted} stroke={colors.bg} strokeWidth={1.5} /> : null}
            <Circle cx={sx} cy={sy} r={9} fill={stroke} opacity={0.18} />
            <Circle cx={sx} cy={sy} r={4.5} fill={stroke} stroke={colors.bg} strokeWidth={2} />
          </>
        ) : null}
      </Svg>

      {/* Labels sit over the chart but never take a touch from it. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
        {scale
          ? tickLabels.map((t) => (
              <Text
                key={`l${t}`}
                style={{ position: 'absolute', left: plotW + 6, top: py(t) - 7, color: colors.faint, fontSize: 10, fontWeight: '600', ...tabular }}>
                {fmtAxis(t)}
              </Text>
            ))
          : null}
        {refs.map((r, ri) =>
          r.inside ? (
            <React.Fragment key={`rt${r.label}`}>
              <Text style={{ position: 'absolute', left: 6, top: r.y - 15, color: r.color, fontSize: 10, fontWeight: '700' }}>
                {r.label}
              </Text>
              {scale ? (
                <ScaleTag left={plotW + 2} y={refTagY[ri] ?? r.y} maxY={plotH} text={tagText(r.value)} color={r.color} filled={false} />
              ) : null}
            </React.Fragment>
          ) : (
            // Off the visible range: say which way, rather than squash the line
            // to fit it. It shares that edge with the high or low label, so it
            // takes the other half.
            <Text
              key={`rt${r.label}`}
              style={{
                position: 'absolute',
                top: r.value > max ? 2 : plotH - volH - 15,
                ...(px(r.value > max ? hiIdx : loIdx) < plotW / 2
                  ? { right: width - plotW + 6, textAlign: 'right' as const }
                  : { left: 6 }),
                color: r.color,
                fontSize: 10,
                fontWeight: '700',
                ...tabular,
              }}>
              {r.label} {tagText(r.value)} {r.value > max ? '↑' : '↓'}
            </Text>
          ),
        )}
        {showHi ? extreme(hiIdx, true) : null}
        {showLo ? extreme(loIdx, false) : null}
        {scale && idle ? <ScaleTag left={plotW + 2} y={ys[last]} maxY={plotH} text={tagText(values[n - 1], unit)} color={stroke} filled /> : null}
        {scale && scrubAt !== null && sy !== null ? (
          <ScaleTag left={plotW + 2} y={sy} maxY={plotH} text={tagText(values[scrubAt], unit)} color={stroke} filled />
        ) : null}

        {/* Volume on the scale: the latest day's, or the day under your finger. */}
        {vols && scale ? (
          <View style={{ position: 'absolute', left: plotW + 2, top: plotH - volH / 2 - 15, width: GUTTER - 2, alignItems: 'flex-start' }}>
            <Text style={{ color: colors.faint, fontSize: 9, fontWeight: '700', letterSpacing: 0.4, marginLeft: 4 }}>VOL</Text>
            {scrubAt !== null ? (
              <View style={{ marginTop: 1, paddingHorizontal: 4, height: TAG_H - 2, borderRadius: 5, backgroundColor: colors.surfaceAlt, justifyContent: 'center' }}>
                <Text style={{ color: colors.text, fontSize: 10, fontWeight: '700', ...tabular }}>
                  {fmtVolume(vols[scrubAt])}
                </Text>
              </View>
            ) : (
              <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700', marginLeft: 4, marginTop: 2, ...tabular }}>
                {fmtVolume(vols[n - 1])}
              </Text>
            )}
          </View>
        ) : null}

        {/* Dates along the bottom; while scrubbing, the day under your finger. */}
        {withDates && scrubAt === null
          ? xTicks.map((t) => (
              <Text
                key={`d${t.i}`}
                style={{
                  position: 'absolute',
                  top: plotH + 3,
                  left: Math.max(0, Math.min(plotW - 56, px(t.i) - 28)),
                  width: 56,
                  textAlign: 'center',
                  color: colors.faint,
                  fontSize: 10,
                  fontWeight: '600',
                }}>
                {t.label}
              </Text>
            ))
          : null}
        {withDates && scrubAt !== null && sx !== null ? (
          <View
            style={{
              position: 'absolute',
              top: plotH + 1,
              left: Math.max(0, Math.min(plotW - 84, sx - 42)),
              width: 84,
              height: 16,
              borderRadius: 5,
              backgroundColor: colors.surfaceAlt,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Text style={{ color: colors.text, fontSize: 10, fontWeight: '700', ...tabular }}>
              {fmtDay((dates as string[])[scrubAt])}
            </Text>
          </View>
        ) : null}
      </View>

      {/* The "live" dot on the last point, once the line has finished moving. */}
      {live && idle ? <PulseDot x={xs[last]} y={ys[last]} color={stroke} /> : null}
      {/* Simple charts: the range start, only when idle. While scrubbing the
          caller's header already carries the date. */}
      {simpleDates && scrubAt === null ? (
        <Text style={{ color: colors.faint, fontSize: 11, textAlign: 'center', marginTop: 2, ...tabular }}>
          {fmtDay((dates as string[])[0])} → Today
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The selected range in four numbers: where it started, its high and low,
 * and the change across it.
 */
export function RangeStats({ values, style }: { values: number[]; style?: object }) {
  if (values.length < 2) return null;
  const start = values[0];
  const end = values[values.length - 1];
  const hi = Math.max(...values);
  const lo = Math.min(...values);
  const chg = start ? ((end - start) / start) * 100 : 0;
  const money = (v: number) => fmtMoney(v, v >= 10_000 ? 0 : 2);
  const cells: [string, string, string?][] = [
    ['Start', money(start)],
    ['High', money(hi)],
    ['Low', money(lo)],
    ['Change', fmtPct(chg), plColor(chg)],
  ];
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.hairline,
          backgroundColor: colors.panel,
          paddingVertical: 10,
          marginTop: spacing.sm,
        },
        style,
      ]}>
      {cells.map(([label, value, tint], i) => (
        <View
          key={label}
          style={{
            flex: 1,
            alignItems: 'center',
            borderLeftWidth: i === 0 ? 0 : 1,
            borderLeftColor: colors.hairline,
          }}>
          <Text style={{ color: colors.faint, fontSize: 11, fontWeight: '600' }}>{label}</Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ color: tint ?? colors.text, fontSize: 14, fontWeight: '700', marginTop: 2, ...tabular }}>
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Time-range picker: a row of labels with a tinted capsule that glides to the
 * one you pick. Tinted with the chart's colour so it belongs to the line.
 */
export function RangePills<T extends string>({
  ranges,
  value,
  onChange,
  accent = colors.accent,
}: {
  ranges: readonly T[];
  value: T;
  onChange: (r: T) => void;
  accent?: string;
}) {
  const [w, setW] = useState(0);
  const slot = w > 0 ? w / ranges.length : 0;
  const index = Math.max(0, ranges.indexOf(value));
  const x = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    if (!slot) return;
    x.set(placed.current ? withSpring(index * slot, springs.glide) : index * slot);
    placed.current = true;
  }, [index, slot, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <View style={{ flexDirection: 'row' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {slot > 0 ? (
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              width: slot,
              borderRadius: radius.pill,
              backgroundColor: accent + '22',
            },
            thumb,
          ]}
        />
      ) : null}
      {ranges.map((r) => {
        const active = r === value;
        return (
          <TouchableOpacity
            key={r}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityState={active ? { selected: true } : {}}
            onPress={() => onChange(r)}
            style={{ flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center' }}>
            <Text
              style={{
                color: active ? accent : colors.muted,
                fontSize: 13,
                fontWeight: active ? '800' : '600',
                letterSpacing: 0.3,
              }}>
              {r}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** The scrubbed value plus its change from the range baseline. */
export function scrubReadout(
  values: number[],
  index: number | null,
): { value: number; changePct: number } | null {
  if (index === null || index < 0 || index >= values.length) return null;
  const base = values[0];
  const v = values[index];
  return { value: v, changePct: base ? ((v - base) / base) * 100 : 0 };
}

export function LineChart({
  values,
  labels,
  width,
  height = 160,
  loading,
}: {
  values: number[];
  labels?: { left: string; right: string };
  width: number;
  height?: number;
  loading?: boolean;
}) {
  if (loading) {
    return (
      <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.faint, fontSize: 12 }}>Loading price history…</Text>
      </View>
    );
  }
  if (values.length < 2) {
    return (
      <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.faint, fontSize: 12 }}>No history available</Text>
      </View>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const up = values[values.length - 1] >= values[0];
  const stroke = up ? colors.green : colors.red;
  const px = (i: number) => (i / (values.length - 1)) * (width - 8) + 4;
  const py = (v: number) => height - 18 - ((v - min) / range) * (height - 30);
  let d = `M ${px(0)} ${py(values[0])}`;
  values.forEach((v, i) => {
    if (i > 0) d += ` L ${px(i)} ${py(v)}`;
  });
  const area = `${d} L ${px(values.length - 1)} ${height - 16} L ${px(0)} ${height - 16} Z`;
  return (
    <View style={{ width }}>
      <Svg width={width} height={height - 14}>
        <Path d={area} fill={stroke + '22'} />
        <Path d={d} fill="none" stroke={stroke} strokeWidth={2} />
        <Circle cx={px(values.length - 1)} cy={py(values[values.length - 1])} r={3} fill={stroke} />
      </Svg>
      {labels ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: colors.faint, fontSize: 11 }}>{labels.left}</Text>
          <Text style={{ color: colors.faint, fontSize: 11 }}>{labels.right}</Text>
        </View>
      ) : null}
    </View>
  );
}

export interface DonutSlice {
  label: string;
  value: number;
}

/**
 * A ring of slices that sweeps round when it scrolls into view. `center`
 * puts a small label in the hole.
 */
export function Donut({
  slices,
  size = 132,
  center,
  centerSub,
}: {
  slices: DonutSlice[];
  size?: number;
  center?: string;
  centerSub?: string;
}) {
  const { seen } = useReveal();
  const t = useTween(seen ? 1 : 0, 1100, 120);
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (total <= 0) return null;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 8;
  const inner = r * 0.64;
  const gap = slices.length > 1 ? 0.02 : 0;
  let angle = -Math.PI / 2;
  const paths = slices.map((slice, i) => {
    const frac = slice.value / total;
    // An arc can't start and end on the same point, so a lone slice stops a
    // hair short of a full circle.
    const sweep = Math.max(0, Math.min(Math.PI * 2 - 0.0001, frac * Math.PI * 2 * t) - gap);
    const a0 = angle;
    const a1 = angle + sweep;
    angle = a1 + gap;
    const large = sweep > Math.PI ? 1 : 0;
    const p = (a: number, rad: number) => `${cx + rad * Math.cos(a)} ${cy + rad * Math.sin(a)}`;
    // Ring segment: outer arc then inner arc back.
    const d = `M ${p(a0, r)} A ${r} ${r} 0 ${large} 1 ${p(a1, r)} L ${p(a1, inner)} A ${inner} ${inner} 0 ${large} 0 ${p(a0, inner)} Z`;
    return <Path key={slice.label + i} d={d} fill={chartPalette[i % chartPalette.length]} />;
  });
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>{paths}</Svg>
      {center ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', ...tabular }}>{center}</Text>
          {centerSub ? <Text style={{ color: colors.faint, fontSize: 10, fontWeight: '600', marginTop: 1 }}>{centerSub}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

export function DonutLegend({ slices }: { slices: DonutSlice[] }) {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <View style={{ flex: 1, gap: 6 }}>
      {slices.map((s, i) => (
        <View key={s.label + i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 3,
              backgroundColor: chartPalette[i % chartPalette.length],
            }}
          />
          <Text style={{ color: colors.muted, fontSize: 12, flex: 1 }} numberOfLines={1}>
            {s.label}
          </Text>
          <Text
            style={{
              color: colors.text,
              fontSize: 12,
              fontWeight: '600',
              fontVariant: ['tabular-nums'],
            }}>
            {((s.value / total) * 100).toFixed(0)}%
          </Text>
        </View>
      ))}
    </View>
  );
}

export function HBar({
  label,
  value,
  maxAbs,
  suffix,
}: {
  label: string;
  value: number;
  maxAbs: number;
  suffix: string;
}) {
  const frac = maxAbs > 0 ? Math.min(1, Math.abs(value) / maxAbs) : 0;
  const color = value >= 0 ? colors.green : colors.red;
  const { progress } = useReveal();
  const pct = Math.max(2, frac * 100);
  const grow = useAnimatedStyle(() => ({ width: `${pct * progress.get()}%` }));
  return (
    <View style={{ marginVertical: 5 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }}>
        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{label}</Text>
        <Text style={{ color, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
          {suffix}
        </Text>
      </View>
      <View style={{ height: 6, backgroundColor: colors.surfaceAlt, borderRadius: 3, overflow: 'hidden' }}>
        <Animated.View style={[{ height: 6, borderRadius: 3, backgroundColor: color }, grow]} />
      </View>
    </View>
  );
}

// ---- Extended analytics visuals ----------------------------------------

/** Vertical bars around a zero baseline — monthly/period returns. */
export function BarChart({
  data,
  width,
  height = 130,
}: {
  data: { label: string; value: number }[];
  width: number;
  height?: number;
}) {
  if (data.length === 0) return null;
  const maxAbs = Math.max(...data.map((d) => Math.abs(d.value)), 0.0001);
  const labelH = 16;
  const plotH = height - labelH;
  const zeroY = plotH / 2;
  const slot = width / data.length;
  const barW = Math.max(3, Math.min(26, slot * 0.6));
  return (
    <View style={{ width }}>
      <Svg width={width} height={plotH}>
        <Polyline
          points={`0,${zeroY} ${width},${zeroY}`}
          stroke={colors.border}
          strokeWidth={1}
        />
        {data.map((d, i) => {
          const h = (Math.abs(d.value) / maxAbs) * (zeroY - 6);
          const x = i * slot + (slot - barW) / 2;
          const y = d.value >= 0 ? zeroY - h : zeroY;
          return (
            <Rect
              key={d.label + i}
              x={x}
              y={y}
              width={barW}
              height={Math.max(1, h)}
              rx={2}
              fill={d.value >= 0 ? colors.green : colors.red}
            />
          );
        })}
      </Svg>
      <View style={{ flexDirection: 'row', width }}>
        {data.map((d, i) => (
          <Text
            key={d.label + i}
            numberOfLines={1}
            style={{
              width: slot,
              textAlign: 'center',
              color: colors.faint,
              fontSize: 9,
              fontVariant: ['tabular-nums'],
            }}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Underwater (drawdown) chart — always <= 0, filled red. */
export function DrawdownChart({
  values,
  width,
  height = 110,
}: {
  values: number[]; // percent, <= 0
  width: number;
  height?: number;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values, -0.0001);
  const px = (i: number) => (i / (values.length - 1)) * (width - 4) + 2;
  const py = (v: number) => 4 + (v / min) * (height - 12);
  let d = `M ${px(0)} ${py(values[0])}`;
  values.forEach((v, i) => {
    if (i > 0) d += ` L ${px(i)} ${py(v)}`;
  });
  const area = `${d} L ${px(values.length - 1)} ${py(0)} L ${px(0)} ${py(0)} Z`;
  return (
    <Svg width={width} height={height}>
      <Path d={area} fill={colors.red + '33'} />
      <Path d={d} fill="none" stroke={colors.red} strokeWidth={1.6} />
    </Svg>
  );
}

/** Correlation matrix as a colour-coded grid. */
export function CorrelationHeatmap({
  symbols,
  valueFor,
  width,
}: {
  symbols: string[];
  valueFor: (a: string, b: string) => number | null;
  width: number;
}) {
  if (symbols.length < 2) return null;
  const labelW = 44;
  const n = symbols.length;
  const cell = Math.max(20, Math.floor((width - labelW) / n));
  const gridW = labelW + cell * n;
  const colorFor = (v: number) => {
    // green (diversified) -> gold -> red (moves together)
    if (v >= 0.8) return colors.red;
    if (v >= 0.6) return colors.warn;
    if (v >= 0.3) return colors.frost;
    return colors.green;
  };
  return (
    <View style={{ width: gridW }}>
      {/* column headers */}
      <View style={{ flexDirection: 'row', marginLeft: labelW }}>
        {symbols.map((s) => (
          <Text
            key={'h' + s}
            numberOfLines={1}
            style={{ width: cell, textAlign: 'center', color: colors.faint, fontSize: 9 }}>
            {s.slice(0, 4)}
          </Text>
        ))}
      </View>
      {symbols.map((rowSym) => (
        <View key={rowSym} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text
            numberOfLines={1}
            style={{ width: labelW, color: colors.muted, fontSize: 10, fontWeight: '600' }}>
            {rowSym.slice(0, 5)}
          </Text>
          <Svg width={cell * n} height={cell}>
            {symbols.map((colSym, j) => {
              const v = rowSym === colSym ? 1 : valueFor(rowSym, colSym);
              return (
                <Rect
                  key={colSym}
                  x={j * cell + 1}
                  y={1}
                  width={cell - 2}
                  height={cell - 2}
                  rx={3}
                  fill={v === null ? colors.surfaceAlt : colorFor(v) + (rowSym === colSym ? '55' : 'CC')}
                />
              );
            })}
          </Svg>
        </View>
      ))}
    </View>
  );
}

/** Semicircular gauge for a bounded metric (Sharpe, Beta, R²...). */
export function Gauge({
  value,
  min,
  max,
  label,
  display,
  color,
  size = 128,
}: {
  value: number;
  min: number;
  max: number;
  label: string;
  display: string;
  color: string;
  size?: number;
}) {
  const r = size / 2 - 10;
  const cx = size / 2;
  const cy = size / 2;
  const frac = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));
  const a0 = Math.PI; // left
  const a1 = Math.PI + frac * Math.PI; // sweep clockwise across the top
  const pt = (a: number) => `${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}`;
  const track = `M ${pt(Math.PI)} A ${r} ${r} 0 0 1 ${pt(2 * Math.PI)}`;
  const fill = `M ${pt(a0)} A ${r} ${r} 0 ${frac > 0.5 ? 1 : 0} 1 ${pt(a1)}`;
  return (
    <View style={{ width: size, alignItems: 'center' }}>
      <Svg width={size} height={size / 2 + 6}>
        <Path d={track} fill="none" stroke={colors.surfaceAlt} strokeWidth={8} strokeLinecap="round" />
        <Path d={fill} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round" />
      </Svg>
      <Text
        style={{ color, fontSize: 20, fontWeight: '800', marginTop: -6, fontVariant: ['tabular-nums'] }}>
        {display}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{label}</Text>
    </View>
  );
}

/** Two-sided comparison bars, e.g. portfolio vs benchmark. */
export function CompareBars({
  rows,
  width,
}: {
  rows: { label: string; a: number; b: number; format: (n: number) => string }[];
  width: number;
}) {
  return (
    <View style={{ width }}>
      {rows.map((r) => {
        const maxAbs = Math.max(Math.abs(r.a), Math.abs(r.b), 0.0001);
        const bar = (v: number, color: string) => (
          <View style={{ height: 8, backgroundColor: colors.surfaceAlt, borderRadius: 4, flex: 1 }}>
            <View
              style={{
                height: 8,
                borderRadius: 4,
                width: `${Math.max(2, (Math.abs(v) / maxAbs) * 100)}%`,
                backgroundColor: color,
              }}
            />
          </View>
        );
        return (
          <View key={r.label} style={{ marginBottom: 12 }}>
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600', marginBottom: 5 }}>
              {r.label}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              {bar(r.a, r.a >= 0 ? colors.frost : colors.red)}
              <Text
                style={{
                  color: colors.frost,
                  fontSize: 11,
                  width: 62,
                  textAlign: 'right',
                  fontVariant: ['tabular-nums'],
                }}>
                {r.format(r.a)}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {bar(r.b, colors.faint)}
              <Text
                style={{
                  color: colors.faint,
                  fontSize: 11,
                  width: 62,
                  textAlign: 'right',
                  fontVariant: ['tabular-nums'],
                }}>
                {r.format(r.b)}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
