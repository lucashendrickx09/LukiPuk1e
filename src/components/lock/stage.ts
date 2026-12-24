import { View } from 'react-native';

/** Where a pad key's rune is on screen, so the animation can pick it up from there. */
export interface RuneSpot {
  /** Position in RUNES. */
  index: number;
  glyph: View | null;
  key: View | null;
}

export interface StageHandle {
  /** A little flare around a key as it is pressed. */
  spark: (key: View | null) => void;
  /**
   * Play the way in: the runes leave the pad, gather into a turning ring and
   * open a gateway onto the app. `onReveal` runs as the gateway starts to
   * open. Resolves true when it is over, or false straight away where there
   * is no animation to play and the caller should just fade.
   */
  enter: (spots: RuneSpot[], onReveal: () => void) => Promise<boolean>;
}
