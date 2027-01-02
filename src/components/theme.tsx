import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Storage } from 'expo-sqlite/kv-store';
import { Platform, useColorScheme } from 'react-native';

import { useDb } from '@/db/DbProvider';
import { getDesign, keepDesign, type Design } from '@/db/designStore';
import { getSetting, setSetting } from '@/db/settings';

/**
 * The look is a quiet book page: cream paper, dark ink, one accent of old gold
 * (`primary`: the main button, the chosen chip, a progress line), boxes of
 * frosted glass with a soft shadow. Other colour appears only where it
 * carries meaning: right and wrong, and the words the user has saved. Every
 * colour the app draws comes from here, once for each look.
 */
const light = {
  background: '#ECECEA',
  surface: '#FFFFFF',
  /** Slightly sunk areas inside a surface: inputs, answer options. */
  inset: '#E4E4E1',
  text: '#111111',
  // Small muted type keeps a contrast of 4.5 on the page, on `inset` and on `selectedCard`.
  muted: '#5C5C5C',
  border: '#DADAD6',
  /** The edge of a sheet that lies over a page of text: plainer to see than a border in the dark looks. */
  sheetEdge: '#DADAD6',
  /** The one accent: the main button, the chosen chip, a progress line, the tab that is open. */
  primary: '#111111',
  onPrimary: '#FFFFFF',
  /** The word being selected in the reader; pressed states. */
  selected: '#DADAD6',
  /** Behind a part of a printed page (a figure of a PDF): white in both themes. */
  printed: '#FFFFFF',
  selectedCard: '#E2E2DF',
  /** Highlight behind a saved word, and its text colour in the reader. */
  saved: '#EFE1B0',
  savedText: '#7A4E12',
  danger: '#8C2F23',
  dangerTint: '#F4E6E1',
  success: '#2E5A3C',
  successTint: '#E6EEE4',
  warning: '#7A4E12',
  badge: '#E4E4E1',
  badgeText: '#4A4A4A',
  backdrop: 'rgba(17, 17, 17, 0.45)',
  // Kept for the page light, which no screen draws now.
  glowA: '#D3DBE2',
  glowB: '#EBD9A6',
  glowC: '#D9CDBA',
  // A box: white on the grey page, without an edge or a shadow.
  glass: '#FFFFFF',
  glassEdge: '#FFFFFF',
  /** The shadow under a box. */
  shade: 'rgba(0, 0, 0, 0)',
  markYellow: '#E2CB86',
  markGreen: '#B4CDA0',
  markPink: '#E0B0BB',
  markBlue: '#A9C3D8',
  /** The page colour, half seen through: a bar of frosted glass over what scrolls under it. */
  glassBar: 'rgba(236, 236, 234, 0.62)',
  /** The darker spine of a cover set in type, over the cover's own colour. */
  spine: 'rgba(0, 0, 0, 0.24)',
  /** The light and the shade that lie across a cover set in type. */
  sheenLight: 'rgba(255, 255, 255, 0.08)',
  sheenDark: 'rgba(0, 0, 0, 0.15)',
};

export type Palette = typeof light;

const dark: Palette = {
  background: '#0E0E0E',
  surface: '#161616',
  inset: '#1A1A1A',
  text: '#CBCAC5',
  muted: '#939290',
  border: '#2B2B29',
  sheetEdge: '#6A6A66',
  primary: '#C9AD72',
  onPrimary: '#0E0E0E',
  selected: '#454542',
  printed: '#FFFFFF',
  selectedCard: '#1E1E1E',
  saved: '#494020',
  savedText: '#D9C278',
  danger: '#D98A7C',
  dangerTint: '#33221F',
  success: '#8FBF9D',
  successTint: '#1F2B23',
  warning: '#D9C278',
  badge: '#242423',
  badgeText: '#A6A5A0',
  backdrop: 'rgba(0, 0, 0, 0.6)',
  glowA: '#1C2228',
  glowB: '#2A2417',
  glowC: '#181818',
  glass: 'rgba(255, 255, 255, 0.06)',
  glassEdge: 'rgba(255, 255, 255, 0.12)',
  shade: 'rgba(0, 0, 0, 0.5)',
  markYellow: 'rgba(240, 205, 70, 0.40)',
  markGreen: 'rgba(120, 200, 110, 0.36)',
  markPink: 'rgba(235, 115, 165, 0.40)',
  markBlue: 'rgba(95, 170, 235, 0.42)',
  glassBar: 'rgba(14, 14, 14, 0.62)',
  spine: 'rgba(0, 0, 0, 0.24)',
  sheenLight: 'rgba(255, 255, 255, 0.08)',
  sheenDark: 'rgba(0, 0, 0, 0.15)',
};

/**
 * A second dark look (asked by the owner 2026-12-25, who was not sure of the
 * first): a warm charcoal page with less contrast, easier on the eyes in a
 * room that is not wholly dark.
 */
const dim: Palette = {
  background: '#44413C',
  surface: '#4C4943',
  inset: '#514D45',
  text: '#D4CEBF',
  muted: '#C8C2B7',
  border: '#635E55',
  sheetEdge: '#938C7F',
  primary: '#D6BC84',
  onPrimary: '#2E2B27',
  selected: '#736D61',
  printed: '#FFFFFF',
  selectedCard: '#534F48',
  saved: '#776836',
  savedText: '#EBD28E',
  danger: '#E39A8D',
  dangerTint: '#5F4841',
  success: '#9CCBA9',
  successTint: '#475347',
  warning: '#EBD28E',
  badge: '#56524A',
  badgeText: '#B3AD9F',
  backdrop: 'rgba(0, 0, 0, 0.55)',
  glowA: '#4B5157',
  glowB: '#5A5040',
  glowC: '#3C3935',
  glass: 'rgba(255, 255, 255, 0.07)',
  glassEdge: 'rgba(255, 255, 255, 0.14)',
  shade: 'rgba(0, 0, 0, 0.5)',
  markYellow: 'rgba(240, 205, 70, 0.40)',
  markGreen: 'rgba(120, 200, 110, 0.36)',
  markPink: 'rgba(235, 115, 165, 0.40)',
  markBlue: 'rgba(95, 170, 235, 0.42)',
  glassBar: 'rgba(68, 65, 60, 0.62)',
  spine: 'rgba(0, 0, 0, 0.24)',
  sheenLight: 'rgba(255, 255, 255, 0.08)',
  sheenDark: 'rgba(0, 0, 0, 0.15)',
};

/**
 * A second light look (the owner, 2027-01-01): brown wrapping paper with dark
 * ink, between yellowed paper and the dim look. The true middle of those two
 * is a grey-brown no ink reads well on, so the page is only as dark as small
 * muted type still allows.
 */
const sepia: Palette = {
  background: '#EBE1C7',
  surface: '#F1E8D0',
  inset: '#E2D6BB',
  text: '#2A201A',
  muted: '#56483C',
  border: '#D2C3A5',
  sheetEdge: '#B3A383',
  primary: '#7A5C2A',
  onPrimary: '#F6ECD6',
  selected: '#CFBF9F',
  printed: '#FFFFFF',
  selectedCard: '#DDD2B1',
  saved: '#EDD798',
  savedText: '#684109',
  danger: '#82271D',
  dangerTint: '#EDD0BB',
  success: '#255133',
  successTint: '#D2DDBA',
  warning: '#6A3F0A',
  badge: '#DBD0AD',
  badgeText: '#4F4536',
  backdrop: 'rgba(42, 33, 24, 0.5)',
  glowA: '#D2D0BA',
  glowB: '#E8CE8C',
  glowC: '#D8C3A0',
  glass: 'rgba(250, 243, 222, 0.5)',
  glassEdge: 'rgba(255, 251, 238, 0.7)',
  shade: 'rgba(0, 0, 0, 0.5)',
  markYellow: '#E2CB86',
  markGreen: '#B4CDA0',
  markPink: '#E0B0BB',
  markBlue: '#A9C3D8',
  glassBar: 'rgba(235, 225, 199, 0.62)',
  spine: 'rgba(0, 0, 0, 0.24)',
  sheenLight: 'rgba(255, 255, 255, 0.08)',
  sheenDark: 'rgba(0, 0, 0, 0.15)',
};

/** A third dark look (the owner, 2027-01-01): the blue of a night sky, cool where the others are warm. */
const night: Palette = {
  background: '#1A1F25',
  surface: '#21272F',
  inset: '#242B34',
  text: '#CDD4DC',
  muted: '#929CA7',
  border: '#303940',
  sheetEdge: '#5E6A76',
  primary: '#CDB278',
  onPrimary: '#1A1F25',
  selected: '#3E4A56',
  printed: '#FFFFFF',
  selectedCard: '#1C2530',
  saved: '#534C26',
  savedText: '#DAC47A',
  danger: '#D98679',
  dangerTint: '#3E2A26',
  success: '#8CBE9A',
  successTint: '#24342D',
  warning: '#E2CB80',
  badge: '#222B36',
  badgeText: '#A3ADB8',
  backdrop: 'rgba(0, 0, 0, 0.6)',
  glowA: '#26384A',
  glowB: '#3A3322',
  glowC: '#151A20',
  glass: 'rgba(255, 255, 255, 0.06)',
  glassEdge: 'rgba(255, 255, 255, 0.13)',
  shade: 'rgba(0, 0, 0, 0.5)',
  markYellow: 'rgba(240, 205, 70, 0.40)',
  markGreen: 'rgba(120, 200, 110, 0.36)',
  markPink: 'rgba(235, 115, 165, 0.40)',
  markBlue: 'rgba(95, 170, 235, 0.42)',
  glassBar: 'rgba(26, 31, 37, 0.62)',
  spine: 'rgba(0, 0, 0, 0.24)',
  sheenLight: 'rgba(255, 255, 255, 0.08)',
  sheenDark: 'rgba(0, 0, 0, 0.15)',
};

/**
 * The light look of the museum design: a gallery's cream wall, brown-black
 * ink and gilt. The other looks stay their own in that design.
 */
const museum: Palette = {
  ...light,
  glassEdge: 'rgba(255, 255, 255, 0.9)',
  shade: 'rgba(60, 45, 25, 0.28)',
  badgeText: '#5A5248',
  backdrop: 'rgba(31, 27, 23, 0.45)',
  background: '#EFE7D8',
  surface: '#F8F3E8',
  inset: '#E6DCC8',
  text: '#2B2722',
  muted: '#62594B',
  border: '#D8CCB6',
  sheetEdge: '#D8CCB6',
  primary: '#8A6B38',
  onPrimary: '#FFFAF0',
  selected: '#D8CCB6',
  selectedCard: '#E9E0CE',
  badge: '#E6DCC8',
  glass: 'rgba(252, 248, 240, 0.86)',
  glassBar: 'rgba(239, 231, 216, 0.62)',
};

/**
 * The light look of the brand design: a beige wall, cream cards and
 * brown-black ink, which is its accent too. No gold.
 */
const brand: Palette = {
  ...light,
  shade: 'rgba(60, 45, 25, 0.28)',
  badgeText: '#5A5248',
  backdrop: 'rgba(31, 27, 23, 0.45)',
  background: '#E4DBCF',
  surface: '#F1ECE4',
  inset: '#D9CEBF',
  text: '#2B2623',
  muted: '#5A5046',
  border: '#CDBFAE',
  sheetEdge: '#CDBFAE',
  primary: '#2B2623',
  onPrimary: '#F1ECE4',
  selected: '#CDBFAE',
  selectedCard: '#DCD2C4',
  badge: '#D9CEBF',
  glass: 'rgba(241, 236, 228, 0.92)',
  glassEdge: 'rgba(250, 247, 242, 0.9)',
  glassBar: 'rgba(228, 219, 207, 0.62)',
};

/**
 * The light look of the nature design: cream paper and a dark forest green
 * as ink and accent. Behind its tabs lies a forest (`forest` of the theme).
 */
const nature: Palette = {
  ...light,
  shade: 'rgba(10, 20, 10, 0.35)',
  badgeText: '#4C5A49',
  backdrop: 'rgba(16, 24, 15, 0.5)',
  background: '#EFE8D6',
  surface: '#F6F1E3',
  inset: '#E2DAC6',
  text: '#1F2A1F',
  muted: '#566052',
  border: '#D5CDB8',
  sheetEdge: '#D5CDB8',
  primary: '#1F2D1F',
  onPrimary: '#F3EDDC',
  selected: '#D5CDB8',
  selectedCard: '#E6DFCC',
  badge: '#E2DAC6',
  glass: 'rgba(243, 237, 220, 0.95)',
  glassEdge: 'rgba(243, 237, 220, 0.95)',
  glassBar: 'rgba(24, 36, 26, 0.45)',
};

/**
 * The light look of the winter design: snow white, steel blue and a dark
 * navy as ink and accent. Behind its tabs lies a mountain (`scene`).
 */
const winter: Palette = {
  ...light,
  shade: 'rgba(11, 24, 36, 0.35)',
  badgeText: '#4F6A7A',
  backdrop: 'rgba(22, 40, 58, 0.5)',
  background: '#F2F5F7',
  surface: '#FFFFFF',
  inset: '#E1E8EC',
  text: '#1F3244',
  muted: '#4F6A7A',
  border: '#D3DDE3',
  sheetEdge: '#D3DDE3',
  primary: '#1F3244',
  onPrimary: '#FFFFFF',
  selected: '#CBD8E0',
  selectedCard: '#E4EBEF',
  badge: '#E1E8EC',
  glass: 'rgba(255, 255, 255, 0.96)',
  glassEdge: 'rgba(255, 255, 255, 0.96)',
  glassBar: 'rgba(31, 50, 68, 0.45)',
};

/** The light looks of the designs that have one of their own. */
const DESIGN_LIGHT: Partial<Record<Design, Palette>> = { museum, brand, nature, winter };

/**
 * A picture behind the tabs (the nature and winter designs, light look):
 * the type over it, the tab bar, the ground where the picture ends, how
 * much of the screen's height the picture takes, and the shades on it.
 */
export interface Scene {
  ink: string;
  bar: string;
  ground: string;
  tall: number;
  veil: string;
  gradient: string;
  /** Titles over the picture in a bold sans face instead of the display serif. */
  plain: boolean;
  corner: number;
}

const winterMountain: Scene = {
  ink: '#FFFFFF',
  bar: '#1F3244',
  ground: '#5F829A',
  tall: 0.64,
  veil: 'rgba(27, 47, 64, 0.45)',
  gradient:
    'linear-gradient(rgba(27, 47, 64, 0.53), rgba(27, 47, 64, 0.2) 30%, rgba(95, 130, 154, 0.4) 46%, #5F829A 64%, #587B93)',
  plain: true,
  corner: 14,
};

/** The nature design's forest: the type over it, its tab bar and the shade that lies on it. */
const natureForest: Scene = {
  ink: '#F3EDDC',
  bar: '#18241A',
  ground: '#18241A',
  tall: 1,
  veil: 'rgba(16, 24, 15, 0.2)',
  gradient:
    'linear-gradient(rgba(16, 24, 15, 0.2), rgba(16, 24, 15, 0) 25%, rgba(16, 24, 15, 0.2) 60%, rgba(18, 28, 18, 0.7))',
  plain: false,
  corner: 24,
};

const SCENES: Partial<Record<Design, Scene>> = { nature: natureForest, winter: winterMountain };

/** The panel beside the photograph in the brand design's book box, with its ink: the same in every look. */
export const brandPanel = { ground: '#C9B8A4', ink: '#2B2623', quiet: '#5D5146' };

/** The type and the shade over the painting at the head of the museum design's home tab. */
export const museumHero = {
  ink: '#F6ECD8',
  gilt: '#E3C98F',
  shade: 'rgba(27, 22, 17, 0.8)',
  shadeLow: 'rgba(27, 22, 17, 0.25)',
};

export const palettes = { light, sepia, dim, dark, night };
type Look = keyof typeof palettes;
const LIGHT_LOOKS: Look[] = ['light', 'sepia'];

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

export const radius = { sm: 6, md: 8, lg: 12, box: 16, pill: 999 };

/** A box: frosted glass with a soft shadow under it. One look on every screen. */
export const boxLook = (colors: Palette) =>
  ({
    borderWidth: 1,
    borderColor: colors.glassEdge,
    // The main design's light look has rounder boxes.
    borderRadius: colors === light || colors === nature ? 24 : colors === winter ? 14 : radius.box,
    backgroundColor: colors.glass,
    boxShadow: `0 8 18 -10 ${colors.shade}`,
  }) as const;

/** Reading text and titles are set in a serif face, like a book; controls are sans-serif. */
export const readingFont = Platform.select({
  android: 'serif',
  ios: 'Georgia',
  default: 'Georgia, "Times New Roman", serif',
});

export type ThemePreference = 'system' | Look;
/** In the order they are offered: the phone's, then from the lightest to the darkest. */
export const THEME_PREFERENCES: ThemePreference[] = [
  'system',
  'light',
  'sepia',
  'dim',
  'dark',
  'night',
];
const THEME_KEY = 'theme';

interface Theme {
  colors: Palette;
  dark: boolean;
  /** The main design in its light look: black and white, with a tab bar of its own. */
  mono: boolean;
  /** A design with a picture behind the tabs, in its light look (the same as `scene !== null`). */
  forest: boolean;
  scene: Scene | null;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  /** The design of the whole app; pictures and shapes go by it. */
  design: Design;
  setDesign: (design: Design) => void;
}

const ThemeContext = createContext<Theme>({
  colors: light,
  dark: false,
  mono: true,
  forest: false,
  scene: null,
  preference: 'system',
  setPreference: () => {},
  design: 'classic',
  setDesign: () => {},
});

const isForced = (value: string | null): value is Look => value !== null && value in palettes;

/**
 * The preference, read without waiting. The database answers a moment after
 * the first frame, which showed the phone's theme first and then the chosen
 * one; this copy can be read while the first frame is being built.
 */
function readQuickPreference(): ThemePreference | null {
  try {
    const value = Storage.getItemSync(THEME_KEY);
    return isForced(value) || value === 'system' ? value : null;
  } catch {
    return null;
  }
}

function writeQuickPreference(preference: ThemePreference) {
  try {
    Storage.setItemSync(THEME_KEY, preference);
  } catch {
    // The database copy still holds it.
  }
}

/** Chooses one of the looks from the saved preference, or from the phone when it says "system". */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const system = useColorScheme();
  const [quick] = useState(readQuickPreference);
  const [preference, setStored] = useState<ThemePreference>(quick ?? 'system');

  // A preference saved before the quick copy existed is only in the database.
  useEffect(() => {
    if (quick) return;
    getSetting(db, THEME_KEY)
      .then((value) => {
        if (!isForced(value)) return;
        setStored(value);
        writeQuickPreference(value);
      })
      .catch(() => {});
  }, [db, quick]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      setStored(next);
      writeQuickPreference(next);
      setSetting(db, THEME_KEY, next).catch(() => {});
    },
    [db],
  );

  const [design, setDesignNow] = useState<Design>(getDesign);
  const setDesign = useCallback((next: Design) => {
    setDesignNow(next);
    keepDesign(next);
  }, []);

  const theme = useMemo(() => {
    const look: Look =
      preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
    return {
      colors: (look === 'light' ? DESIGN_LIGHT[design] : undefined) ?? palettes[look],
      dark: !LIGHT_LOOKS.includes(look),
      mono: design === 'classic' && look === 'light',
      forest: look === 'light' && SCENES[design] !== undefined,
      scene: (look === 'light' ? SCENES[design] : undefined) ?? null,
      preference,
      setPreference,
      design,
      setDesign,
    };
  }, [preference, system, setPreference, design, setDesign]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * The current colours and a component's styles built from them.
 *
 * @param make a module-level function, so the styles are rebuilt only when the theme changes
 */
export function useThemed<T>(make: (colors: Palette) => T): { colors: Palette; styles: T } {
  const { colors } = useTheme();
  const styles = useMemo(() => make(colors), [make, colors]);
  return { colors, styles };
}
