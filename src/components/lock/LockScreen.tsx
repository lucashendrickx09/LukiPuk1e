import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { RuneKeypad } from '@/components/lock/RuneKeypad';
import { RuneGlyph } from '@/components/Rune';
import { RuneStage } from '@/components/lock/RuneStage';
import { StageHandle } from '@/components/lock/stage';
import { useMotionOK } from '@/components/motion';
import { Button, Tappable } from '@/components/ui';
import { CODE_LENGTH, RUNES } from '@/lib/runes';
import { WrongPasswordError } from '@/lib/vault';
import { useLock } from '@/store/lock';
import { usePortfolioFile } from '@/store/portfolioFile';
import { colors, radius } from '@/theme';

type Step = 'enter' | 'choose' | 'confirm' | 'forgot';

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A short buzz where the phone allows it (Android; iPhone browsers don't). */
function buzz(pattern: number | number[]) {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return;
  (navigator as { vibrate?: (p: number | number[]) => boolean }).vibrate?.(pattern);
}

function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const hasKeyboard = () =>
  Platform.OS === 'web' && typeof matchMedia !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * The passcode screen, in all its uses: getting in, choosing a passcode the
 * first time, and changing it or turning it off from Settings.
 */
export function LockScreen({ onThrough }: { onThrough: () => void }) {
  const flow = useLock((s) => s.phase);
  const firstRun = useLock((s) => s.firstRun);
  const until = useLock((s) => s.until);
  const ok = useMotionOK();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [step, setStep] = useState<Step>(flow === 'setup' ? 'choose' : 'enter');
  const [code, setCode] = useState<number[]>([]);
  const [chosen, setChosen] = useState('');
  const [wrong, setWrong] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [presses, setPresses] = useState<number[]>(() => RUNES.map(() => 0));
  const [leaving, setLeaving] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // What has been typed and whether the pad is taking input, readable by two
  // key presses that land before the screen has redrawn.
  const typed = useRef<number[]>([]);
  const busy = useRef(false);

  const stage = useRef<StageHandle>(null);
  const keyRefs = useRef<(View | null)[]>([]);
  const glyphRefs = useRef<(View | null)[]>([]);

  const shake = useSharedValue(0);
  const veil = useSharedValue(ok ? 0 : 1);
  const head = useSharedValue(1);
  useEffect(() => {
    veil.set(withTiming(1, { duration: 280 }));
  }, [veil]);
  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.get() }));
  const headStyle = useAnimatedStyle(() => ({ opacity: head.get(), transform: [{ translateY: (head.get() - 1) * 14 }] }));
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));

  // Count down while the pad is closed after too many wrong tries.
  const closed = step === 'enter' && until > now;
  useEffect(() => {
    if (step !== 'enter' || until <= Date.now()) return;
    const id = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) {
        clearInterval(id);
        setNote(null);
      }
    }, 250);
    return () => clearInterval(id);
  }, [until, step]);

  const clear = () => {
    typed.current = [];
    setCode([]);
  };

  const reject = async (text: string | null) => {
    setWrong(true);
    setNote(text);
    buzz([30, 50, 30]);
    if (ok) {
      const go = (x: number) => withTiming(x, { duration: 55 });
      shake.set(withSequence(go(-13), go(12), go(-9), go(7), go(-4), withSpring(0)));
    }
    await pause(420);
    setWrong(false);
    clear();
  };

  /** Off this screen and into the app: the full way in, or a quick fade. */
  const leave = async (grand: boolean) => {
    const { release } = useLock.getState();
    if (grand && ok && stage.current) {
      setLeaving(true);
      buzz([12, 40, 18]);
      head.set(withTiming(0, { duration: 240 }));
      const spots = RUNES.map((_, index) => ({
        index,
        glyph: glyphRefs.current[index],
        key: keyRefs.current[index],
      }));
      if (await stage.current.enter(spots, onThrough)) {
        release();
        return;
      }
    }
    onThrough();
    veil.set(withTiming(0, { duration: 240 }));
    await pause(260);
    release();
  };

  const complete = async (full: string) => {
    const store = useLock.getState();
    if (step === 'enter') {
      const res = await store.tryCode(full);
      if (!res.ok) {
        setNow(Date.now());
        await reject(res.until ? null : `Wrong passcode. ${res.left} ${res.left === 1 ? 'try' : 'tries'} left.`);
        return;
      }
      if (flow === 'locked') return leave(true);
      if (flow === 'disable') {
        await store.turnOff();
        return leave(false);
      }
      await pause(160);
      setNote(null);
      clear();
      setStep('choose');
      return;
    }
    if (step === 'choose') {
      setChosen(full);
      setNote(null);
      await pause(420);
      clear();
      setStep('confirm');
      return;
    }
    if (full !== chosen) {
      await reject('Those didn’t match. Choose your four runes again.');
      setStep('choose');
      return;
    }
    await store.setCode(full);
    return leave(firstRun || flow === 'locked');
  };

  const press = (index: number) => {
    if (busy.current || leaving || step === 'forgot' || typed.current.length >= CODE_LENGTH) return;
    if (step === 'enter' && until > Date.now()) return;
    typed.current = [...typed.current, index];
    setCode(typed.current);
    setPresses((p) => p.map((n, i) => (i === index ? n + 1 : n)));
    stage.current?.spark(keyRefs.current[index]);
    buzz(8);
    if (typed.current.length < CODE_LENGTH) {
      if (note) setNote(null);
      return;
    }
    busy.current = true;
    complete(typed.current.join(''))
      .catch(async (e) => {
        await reject(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      })
      .finally(() => {
        busy.current = false;
      });
  };

  const erase = () => {
    if (busy.current || leaving) return;
    typed.current = typed.current.slice(0, -1);
    setCode(typed.current);
  };

  const goTo = (next: Step) => {
    if (busy.current || leaving) return;
    clear();
    setNote(null);
    setStep(next);
  };

  // A computer's number keys work the pad too. Every other key stops here, so
  // shortcuts belonging to whatever is underneath don't fire while it is locked.
  const keys = useRef({ press, erase, step });
  // Before the screen is drawn, so a key pressed the instant it changes counts.
  useLayoutEffect(() => {
    keys.current = { press, erase, step };
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') return;
      if (e.target instanceof HTMLInputElement && e.key !== 'Escape') return;
      e.stopPropagation();
      if (e.type === 'keyup' || k.step === 'forgot') return;
      if (/^[0-9]$/.test(e.key)) {
        if (!e.repeat) k.press(RUNES.findIndex((r) => r.digit === Number(e.key)));
      } else if (e.key === 'Backspace') {
        k.erase();
      }
    };
    window.addEventListener('keydown', onKey, true);
    // Sheets close on Escape being let go, so that has to stop here as well.
    window.addEventListener('keyup', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
    };
  }, []);

  // ---- Layout: everything has to fit, from a small phone on its side to a monitor.
  const room = height - insets.top - insets.bottom;
  const compact = room < 540;
  const size = Math.max(
    44,
    Math.min(78, (width - 48) / 3.64, (room - (compact ? 130 : 250)) / 4.6),
  );

  const title =
    step === 'forgot'
      ? 'Reset your passcode'
      : step === 'confirm'
        ? 'Enter it again'
        : step === 'choose'
          ? firstRun || flow === 'setup'
            ? 'Choose your passcode'
            : 'Choose a new passcode'
          : flow === 'change'
            ? 'Enter your current passcode'
            : flow === 'disable'
              ? 'Enter your passcode to turn it off'
              : 'Enter passcode';
  const hint =
    step === 'choose'
      ? firstRun
        ? 'Pick four runes. You’ll enter them each time you open Stockpile.'
        : 'Pick four runes.'
      : step === 'confirm'
        ? 'The same four runes, in the same order.'
        : hasKeyboard()
          ? 'Your number keys work too.'
          : ' ';
  const message = closed ? `Too many wrong tries. Try again in ${clock(until - now)}.` : note;

  const fromSettings = !firstRun && flow !== 'locked';
  const left = fromSettings ? (
    <Corner label="Cancel" onPress={() => !busy.current && leave(false)} />
  ) : step === 'enter' ? (
    <Corner label="Forgot?" onPress={() => goTo('forgot')} />
  ) : step === 'confirm' ? (
    <Corner label="Back" onPress={() => goTo('choose')} />
  ) : null;

  return (
    <Animated.View style={[styles.fill, veilStyle]}>
      <RuneStage ref={stage} still={!ok} />
      <View style={[styles.column, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Animated.View style={[styles.head, headStyle]}>
          {compact ? null : (
            <View style={{ marginBottom: 18 }}>
              <BrandMark size={52} />
            </View>
          )}
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {step === 'forgot' ? null : (
            <>
              <Text
                accessibilityLiveRegion="polite"
                numberOfLines={2}
                style={[styles.hint, (compact || step === 'enter') && { minHeight: 19 }, message ? styles.warn : null]}>
                {message ?? hint}
              </Text>
              <Animated.View
                testID="lock-slots"
                accessible
                accessibilityLabel={`${code.length} of ${CODE_LENGTH} runes entered`}
                style={[styles.slots, compact ? { marginTop: 2, marginBottom: 12 } : { marginTop: 14, marginBottom: 30 }, shakeStyle]}>
                {Array.from({ length: CODE_LENGTH }, (_, i) => (
                  <Slot
                    key={i}
                    // While choosing, show which runes were picked: they are new
                    // to everyone the first time. After that, only dots.
                    rune={step === 'choose' ? code[i] : undefined}
                    filled={i < code.length}
                    wrong={wrong}
                  />
                ))}
              </Animated.View>
            </>
          )}
        </Animated.View>
        {step === 'forgot' ? (
          <ForgotForm onBack={() => goTo('enter')} onVerified={() => goTo('choose')} />
        ) : (
          <View style={leaving && { opacity: 0 }}>
            <RuneKeypad
              size={size}
              presses={presses}
              disabled={closed}
              onPress={press}
              left={left}
              right={code.length > 0 ? <Corner label="Delete" onPress={erase} /> : null}
              keyRefs={keyRefs}
              glyphRefs={glyphRefs}
            />
          </View>
        )}
      </View>
    </Animated.View>
  );
}

function Corner({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tappable onPress={onPress} expand={12}>
      <Text style={styles.corner}>{label}</Text>
    </Tappable>
  );
}

function Slot({ rune, filled, wrong }: { rune?: number; filled: boolean; wrong: boolean }) {
  return (
    <View style={styles.slot}>
      {rune !== undefined ? (
        <RuneGlyph index={rune} size={26} color={colors.gold} />
      ) : (
        <View style={[styles.dot, filled && styles.dotOn, wrong && styles.dotWrong]} />
      )}
    </View>
  );
}

/** Forgotten passcode: the saved portfolio's password proves it is you. */
function ForgotForm({ onBack, onVerified }: { onBack: () => void; onVerified: () => void }) {
  const [password, setPassword] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    if (!password.trim() || checking) return;
    setChecking(true);
    setError(null);
    try {
      await usePortfolioFile.getState().checkPassword(password);
      onVerified();
    } catch (e) {
      setError(
        e instanceof WrongPasswordError
          ? 'That isn’t your portfolio password. It is 16 letters and numbers in four groups.'
          : e instanceof Error
            ? e.message
            : 'Could not check that. Try again.',
      );
      setChecking(false);
    }
  };

  return (
    <View style={styles.forgot}>
      <Text style={styles.forgotTxt}>
        Enter the password for your saved portfolio, the one you used to load your holdings on this
        device. Then you can choose new runes.
      </Text>
      <TextInput
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={go}
        placeholder="Portfolio password"
        placeholderTextColor={colors.faint}
        accessibilityLabel="Portfolio password"
        autoCapitalize="characters"
        autoCorrect={false}
        autoFocus
        secureTextEntry
        style={styles.input}
        {...(Platform.OS === 'web' ? { autoComplete: 'current-password' } : null)}
      />
      {error ? <Text style={[styles.forgotTxt, styles.warn]}>{error}</Text> : null}
      <Button label="Continue" busy={checking} disabled={!password.trim()} onPress={go} />
      <Button label="Back" variant="ghost" onPress={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  head: { alignItems: 'center', paddingHorizontal: 28 },
  title: { color: colors.text, fontSize: 21, fontWeight: '600', textAlign: 'center' },
  hint: {
    color: '#B4C0CD',
    fontSize: 14,
    lineHeight: 19,
    minHeight: 38,
    maxWidth: 300,
    marginTop: 7,
    textAlign: 'center',
  },
  warn: { color: colors.warn },
  slots: { flexDirection: 'row', gap: 12, height: 28, alignItems: 'center' },
  slot: { width: 24, height: 28, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 13, height: 13, borderRadius: 7, borderWidth: 1.5, borderColor: colors.text },
  dotOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  dotWrong: { backgroundColor: colors.red, borderColor: colors.red },
  corner: { color: colors.text, fontSize: 16, fontWeight: '500' },
  forgot: { width: '100%', maxWidth: 380, paddingHorizontal: 28, gap: 14, marginTop: 14 },
  forgotTxt: { color: '#B4C0CD', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  input: {
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(18, 24, 33, 0.85)',
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 16,
    textAlign: 'center',
  },
});
