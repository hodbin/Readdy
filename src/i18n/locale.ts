import i18n from './index';

/** The locale dates and times are written in: that of the interface. */
export function dateLocale(): string {
  return i18n.language === 'en' ? 'en-GB' : 'tr-TR';
}
