import * as Font from 'expo-font';

import { FONT_FAMILIES, type ReaderFont } from '@/reader/fonts';

const FILES: Record<string, number> = {
  Inter_400Regular: require('../../assets/fonts/Inter_400Regular.ttf'),
  Inter_700Bold: require('../../assets/fonts/Inter_700Bold.ttf'),
  EBGaramond_400Regular: require('../../assets/fonts/EBGaramond_400Regular.ttf'),
  EBGaramond_700Bold: require('../../assets/fonts/EBGaramond_700Bold.ttf'),
  Raleway_400Regular: require('../../assets/fonts/Raleway_400Regular.ttf'),
  Raleway_700Bold: require('../../assets/fonts/Raleway_700Bold.ttf'),
  CourierPrime_400Regular: require('../../assets/fonts/CourierPrime_400Regular.ttf'),
  CourierPrime_700Bold: require('../../assets/fonts/CourierPrime_700Bold.ttf'),
};

/**
 * Makes a typeface of the reader ready to be drawn. True when it is; false
 * when its files could not be loaded (the reader then keeps the phone's
 * serif). Never throws.
 */
export async function loadReaderFont(font: ReaderFont): Promise<boolean> {
  const families = FONT_FAMILIES[font];
  if (!families) return true;
  try {
    const wanted = [families.regular, families.bold].filter((name) => !Font.isLoaded(name));
    if (wanted.length > 0) {
      await Font.loadAsync(Object.fromEntries(wanted.map((name) => [name, FILES[name]])));
    }
    return true;
  } catch {
    return false;
  }
}
