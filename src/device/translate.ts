import { EXPLANATION_LANGUAGE } from '@/content';

/**
 * Machine translation of English into the user's language with Google ML Kit,
 * on the device: no key, no server, and the text goes nowhere. The language
 * model (about 30 MB) is fetched once, on first use. It does not know the
 * context the way the prepared explanations do, so the screens label it as
 * automatic and never save it by themselves. Returns null when the module is
 * missing (web, an older APK) or the model could not be fetched. Never throws.
 */
export async function translateFromEnglish(text: string): Promise<string | null> {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  try {
    const { default: TranslateText } = await import('@react-native-ml-kit/translate-text');
    const result: unknown = await TranslateText.translate({
      text: clean,
      // The package's enum values are these plain language tags.
      sourceLanguage: 'en' as never,
      // ML Kit knows Portuguese as one language.
      targetLanguage: EXPLANATION_LANGUAGE.split('-')[0] as never,
      downloadModelIfNeeded: true,
    });
    return typeof result === 'string' && result.trim() ? result.trim() : null;
  } catch {
    return null;
  }
}
