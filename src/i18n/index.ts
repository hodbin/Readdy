import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import tr from './tr.json';

// To add a language: add its JSON file here. Turkish is the fallback.
const resources = {
  tr: { translation: tr },
};

const deviceLanguage = getLocales()[0]?.languageCode ?? 'tr';

const i18n = createInstance();

// Initialisation is synchronous because the resources are bundled.
i18n.use(initReactI18next).init({
  resources,
  lng: deviceLanguage in resources ? deviceLanguage : 'tr',
  fallbackLng: 'tr',
  interpolation: { escapeValue: false },
});

export default i18n;
