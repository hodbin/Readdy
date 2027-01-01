import i18n from './index';

/**
 * Capitals for a label. `textTransform: 'uppercase'` follows the phone's
 * language, so on a phone set to English the Turkish "seviye" came out as
 * "SEVIYE"; this gives "SEVİYE" in the Turkish interface and plain capitals
 * in the English one, whatever the phone is set to.
 */
export function caps(text: string): string {
  if (i18n.language !== 'tr') return text.toUpperCase();
  return text.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
}
