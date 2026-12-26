/**
 * Capitals for a Turkish label. `textTransform: 'uppercase'` follows the
 * phone's language, so on a phone set to English "seviye" came out as
 * "SEVIYE"; this always gives "SEVİYE".
 */
export function caps(text: string): string {
  return text.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
}
