import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { getInterfaceChoice, keepInterfaceChoice, type InterfaceChoice } from '@/db/languageStore';

import en from './en.json';
import tr from './tr.json';

// To add a language: add its JSON file here. Turkish is the fallback.
const resources = {
  tr: { translation: tr },
  en: { translation: en },
};

/** The user's own language. Turkish until the first opening asks for it (M8). */
const NATIVE_LANGUAGE = 'tr';

/**
 * The interface is in the user's own language unless they chose English in
 * the settings (the owner, 2027-01-01). The phone's language does not
 * decide: the app is for learners, and a phone set to English is common.
 */
const languageOf = (choice: InterfaceChoice) => (choice === 'en' ? 'en' : NATIVE_LANGUAGE);

const i18n = createInstance();

// Initialisation is synchronous because the resources are bundled.
i18n.use(initReactI18next).init({
  resources,
  lng: languageOf(getInterfaceChoice()),
  fallbackLng: 'tr',
  interpolation: { escapeValue: false },
});

// English endings after a number: "{{n}} word{{n, s}}", "entr{{n, ies}}".
i18n.services.formatter?.add('s', (value) => (Number(value) === 1 ? '' : 's'));
i18n.services.formatter?.add('ies', (value) => (Number(value) === 1 ? 'y' : 'ies'));

/** Changes the interface's language at once and keeps the choice. */
export async function setInterfaceLanguage(choice: InterfaceChoice): Promise<void> {
  keepInterfaceChoice(choice);
  await i18n.changeLanguage(languageOf(choice));
}

export default i18n;
