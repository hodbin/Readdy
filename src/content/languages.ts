/** The languages words can be explained in (the owner, 2027-01-01). */
export const EXPLANATION_LANGUAGES = ['tr', 'es', 'pt-BR'] as const;

export type ExplanationLanguage = (typeof EXPLANATION_LANGUAGES)[number];

/** Each language's own name, as the settings show it. */
export const LANGUAGE_NAMES: Record<ExplanationLanguage, string> = {
  tr: 'Türkçe',
  es: 'Español',
  'pt-BR': 'Português (Brasil)',
};
