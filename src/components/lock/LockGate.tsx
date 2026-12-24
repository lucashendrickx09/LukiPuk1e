import React, { useEffect, useLayoutEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { dropBootCover, LockLayer } from '@/components/lock/LockLayer';
import { LockScreen } from '@/components/lock/LockScreen';
import { useMotionOK } from '@/components/motion';
import { useLock } from '@/store/lock';

/**
 * Stands between opening the app and seeing it. Mounted once at the root.
 *
 * The app starts up underneath while you enter the passcode, so prices and
 * charts are ready by the time the way in finishes playing.
 */
export function LockGate() {
  const phase = useLock((s) => s.phase);

  useEffect(() => {
    useLock.getState().boot();
  }, []);

  useAutoLock();

  // Once the lock screen (or the app, with the lock off) is on the page.
  useLayoutEffect(() => {
    if (phase !== 'boot') dropBootCover();
  }, [phase]);

  if (phase === 'boot' || phase === 'open') return null;
  return <Locked key={phase} />;
}

function Locked() {
  const [through, setThrough] = useState(false);
  const ok = useMotionOK();

  // The app settles into place as the gateway opens onto it.
  useEffect(() => {
    if (!through || !ok || Platform.OS !== 'web') return;
    document
      .getElementById('root')
      ?.animate?.([{ transform: 'scale(1.09)' }, { transform: 'scale(1)' }], {
        duration: 950,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      });
  }, [through, ok]);

  return (
    <LockLayer through={through}>
      <LockScreen onThrough={() => setThrough(true)} />
    </LockLayer>
  );
}

/**
 * Ask again after a while away. The timer usually locks it while it is still
 * out of sight; phones pause timers in the background, so coming back checks
 * the clock as well.
 */
function useAutoLock() {
  useEffect(() => {
    let leftAt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const away = () => {
      if (leftAt) return;
      const { after, lock } = useLock.getState();
      leftAt = Date.now();
      if (after === 0) lock();
      else timer = setTimeout(lock, after * 60_000);
    };
    const back = () => {
      clearTimeout(timer);
      const { after, lock } = useLock.getState();
      if (leftAt && Date.now() - leftAt >= after * 60_000) lock();
      leftAt = 0;
    };

    if (Platform.OS !== 'web') {
      const sub = AppState.addEventListener('change', (s) => {
        if (s === 'background') away();
        else if (s === 'active') back();
      });
      return () => sub.remove();
    }
    const onVisibility = () => (document.visibilityState === 'hidden' ? away() : back());
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
}
