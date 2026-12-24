// The ten symbols on the lock screen's number pad, a few of which also appear
// around the app.
//
// These are Elder Futhark, the oldest runic alphabet. 1 to 8 are its first
// eight letters in their original order (that row spells "futhark-gw"), and
// Jera and Dagaz stand in for 9 and 0. Runes that modern extremist groups
// have taken up (Othala, Sowilo, Algiz, Tiwaz) are left out on purpose.
//
// Drawn as strokes rather than typed as text: not every phone has a runic
// font, and the entry animation needs the shapes. Runes were cut into wood
// and stone, so every line is straight and none is horizontal.

export interface Rune {
  /** The number whose place on the pad it takes. */
  digit: number;
  name: string;
  /** Strokes on a RUNE_W × RUNE_H grid. */
  path: string;
}

export const RUNE_W = 24;
export const RUNE_H = 32;

/** In pad order: 1–9, then 0. A passcode is stored as positions in this list. */
export const RUNES: readonly Rune[] = [
  { digit: 1, name: 'Fehu', path: 'M7 29V3 M7 13L18 4 M7 20.5L18 11.5' },
  { digit: 2, name: 'Uruz', path: 'M6 29V4L18 11V29' },
  { digit: 3, name: 'Thurisaz', path: 'M7 3V29 M7 9L17.5 16L7 23' },
  { digit: 4, name: 'Ansuz', path: 'M7 29V3L17.5 10.5 M7 11.5L17.5 19' },
  { digit: 5, name: 'Raidho', path: 'M7 29V3L17 9.5L7 16L17.5 29' },
  { digit: 6, name: 'Kenaz', path: 'M16.5 4.5L7 16L16.5 27.5' },
  { digit: 7, name: 'Gebo', path: 'M4.5 4L19.5 28 M19.5 4L4.5 28' },
  { digit: 8, name: 'Wunjo', path: 'M7 29V3L17.5 10L7 17' },
  { digit: 9, name: 'Jera', path: 'M11.5 3.5L4.5 11.5L11.5 19.5 M12.5 12.5L19.5 20.5L12.5 28.5' },
  { digit: 0, name: 'Dagaz', path: 'M5 28V4 M19 28V4 M5 5L19 27 M19 5L5 27' },
];

/**
 * The rune in front of each tab's title, as a position in RUNES. Chosen by
 * what they stood for: wealth, a journey, a gift, a year's harvest, a torch
 * and daylight. The app never spells any of this out.
 */
export const TITLE_RUNES: Readonly<Record<string, number | undefined>> = {
  Portfolio: 0,
  Discover: 4,
  Catalog: 6,
  Charts: 8,
  Research: 5,
  Settings: 9,
};

export const CODE_LENGTH = 4;
