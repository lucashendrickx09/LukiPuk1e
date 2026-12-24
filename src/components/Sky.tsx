import { colors } from '@/theme';

// Phones' own builds slide whole screens over one another, so there each
// screen stays solid and draws its own still sky (see Screen.tsx). The live
// one is Sky.web.tsx.
export const SCENE_BG: string = colors.bg;
export const LIVE_SKY: boolean = false;

export function Sky() {
  return null;
}
