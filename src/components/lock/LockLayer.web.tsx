import React, { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { colors } from '@/theme';

/**
 * Where the lock screen lives on the web: its own layer at the end of <body>,
 * above everything. It can't sit inside the app, because the app's sheets and
 * dialogs are themselves added to <body> and would show on top of it.
 *
 * Until `through`, everything else on the page is inert: it can't be clicked,
 * tabbed to or read out by a screen reader.
 */
export function LockLayer({ through, children }: { through: boolean; children: React.ReactNode }) {
  const [layer] = useState(() => {
    const el = document.createElement('div');
    el.id = 'lock-layer';
    el.tabIndex = -1;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Stockpile is locked');
    Object.assign(el.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483000',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      outline: 'none',
      background: colors.bg,
    });
    return el;
  });

  useLayoutEffect(() => {
    document.body.appendChild(layer);
    (document.activeElement as HTMLElement | null)?.blur?.();
    layer.focus({ preventScroll: true });
    return () => layer.remove();
  }, [layer]);

  useLayoutEffect(() => {
    if (through) {
      layer.style.background = 'transparent';
      layer.style.pointerEvents = 'none';
      return;
    }
    const rest = [...document.body.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== layer && !el.inert,
    );
    rest.forEach((el) => (el.inert = true));
    return () => rest.forEach((el) => (el.inert = false));
  }, [layer, through]);

  return createPortal(children, layer);
}

/**
 * The page is served already covered (see app/+html.tsx), so nothing of the
 * app shows before the saved lock has been read. This takes the cover away.
 */
export function dropBootCover() {
  document.getElementById('boot-cover')?.remove();
}
