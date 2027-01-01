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
import { getSetting, setSetting } from '@/db/settings';

/**
 * The look is an e-reader's: a paper page, ink text, hairlines, no decoration.
 * Ink is also the accent (buttons, links); colour appears only where it
 * carries meaning: right and wrong, and the words the user has saved. Every
 * colour the app draws comes from here, once for light and once for dark.
 */
const light = {
  background: '#F8F4EA',
  surface: '#FCFAF4',
  /** Slightly sunk areas inside a surface: inputs, answer options. */
  inset: '#F2EDE1',
  text: '#1F1E1C',
  // Small muted type keeps a contrast of 4.5 on the page, on `inset` and on `selectedCard`.
  muted: '#6E685F',
  border: '#DDD6C7',
  /** The edge of a sheet that lies over a page of text: plainer to see than a border in the dark looks. */
  sheetEdge: '#DDD6C7',
  primary: '#1F1E1C',
  onPrimary: '#F8F4EA',
  /** The word being selected in the reader; pressed states. */
  selected: '#D9D2C2',
  /** Behind a part of a printed page (a figure of a PDF): white in both themes. */
  printed: '#FFFFFF',
  selectedCard: '#EFEADD',
  /** Highlight behind a saved word, and its text colour in the reader. */
  saved: '#EFE1B0',
  savedText: '#7A4E12',
  danger: '#8C2F23',
  dangerTint: '#F4E6E1',
  success: '#2E5A3C',
  successTint: '#E6EEE4',
  warning: '#7A4E12',
  badge: '#EDE6D6',
  badgeText: '#5F5A51',
  backdrop: 'rgba(31, 30, 28, 0.45)',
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
  primary: '#CBCAC5',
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
};

/**
 * A second dark look (asked by the owner 2026-12-25, who was not sure of the
 * first): a warm charcoal page with less contrast, easier on the eyes in a
 * room that is not wholly dark.
 */
const dim: Palette = {
  background: '#2B2926',
  surface: '#33312D',
  inset: '#38352F',
  text: '#D4CEBF',
  muted: '#A8A297',
  border: '#4A463F',
  sheetEdge: '#7A7469',
  primary: '#D4CEBF',
  onPrimary: '#2B2926',
  selected: '#5A554B',
  printed: '#FFFFFF',
  selectedCard: '#3A3732',
  saved: '#5E5020',
  savedText: '#EBD28E',
  danger: '#E39A8D',
  dangerTint: '#46302B',
  success: '#9CCBA9',
  successTint: '#2E3B31',
  warning: '#EBD28E',
  badge: '#3D3A34',
  badgeText: '#B3AD9F',
  backdrop: 'rgba(0, 0, 0, 0.55)',
};

/**
 * A second light look (the owner, 2027-01-01): brown wrapping paper with dark
 * ink, between yellowed paper and the dim look. The true middle of those two
 * is a grey-brown no ink reads well on, so the page is only as dark as small
 * muted type still allows.
 */
const sepia: Palette = {
  background: '#DACDB3',
  surface: '#E0D4BC',
  inset: '#D1C3A7',
  text: '#2A2118',
  muted: '#4F4435',
  border: '#BFB092',
  sheetEdge: '#A39372',
  primary: '#2A2118',
  onPrimary: '#DACDB3',
  selected: '#BBAA89',
  printed: '#FFFFFF',
  selectedCard: '#CEC0A3',
  saved: '#E0C680',
  savedText: '#6A3F0A',
  danger: '#7E271C',
  dangerTint: '#DDBFAE',
  success: '#24502F',
  successTint: '#C2CBAA',
  warning: '#6A3F0A',
  badge: '#CCBE9F',
  badgeText: '#4F4536',
  backdrop: 'rgba(42, 33, 24, 0.5)',
};

/** A third dark look (the owner, 2027-01-01): the blue of a night sky, cool where the others are warm. */
const night: Palette = {
  background: '#0E131A',
  surface: '#151B24',
  inset: '#19202A',
  text: '#CDD4DC',
  muted: '#8C96A2',
  border: '#273039',
  sheetEdge: '#5A6675',
  primary: '#CDD4DC',
  onPrimary: '#0E131A',
  selected: '#364250',
  printed: '#FFFFFF',
  selectedCard: '#1C2530',
  saved: '#4A431F',
  savedText: '#E2CB80',
  danger: '#DE8C7E',
  dangerTint: '#33211D',
  success: '#93C4A1',
  successTint: '#1B2A24',
  warning: '#E2CB80',
  badge: '#222B36',
  badgeText: '#A3ADB8',
  backdrop: 'rgba(0, 0, 0, 0.6)',
};

export const palettes = { light, sepia, dim, dark, night };
type Look = keyof typeof palettes;
const LIGHT_LOOKS: Look[] = ['light', 'sepia'];

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

export const radius = { sm: 6, md: 8, lg: 12, pill: 999 };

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
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<Theme>({
  colors: light,
  dark: false,
  preference: 'system',
  setPreference: () => {},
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

  const theme = useMemo(() => {
    const look: Look =
      preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
    return { colors: palettes[look], dark: !LIGHT_LOOKS.includes(look), preference, setPreference };
  }, [preference, system, setPreference]);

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
