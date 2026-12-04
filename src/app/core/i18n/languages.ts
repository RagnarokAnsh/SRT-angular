export const LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN', locale: 'en-IN' },
  { code: 'hi', label: 'हिंदी', short: 'हिं', locale: 'hi-IN' },
  // nu-latn: the same digits as the rest of the page where a browser would use Assamese ones.
  { code: 'as', label: 'অসমীয়া', short: 'অস', locale: 'as-IN-u-nu-latn' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];
export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

/**
 * The languages people can use: the ones in the language menu, and the only ones a saved
 * choice or the browser's language can start the app in.
 */
const OFFERED: readonly LanguageCode[] = [
  'en',
  // 'hi', // Hindi is switched off for now: uncomment to offer it again.
  'as',
];

export const OFFERED_LANGUAGES: readonly Language[] = LANGUAGES.filter((language) =>
  OFFERED.includes(language.code),
);

/**
 * For dates and numbers, after a language's own locale: a browser that doesn't know that
 * locale (Chrome has no Assamese dates) would otherwise use the device's language.
 */
export const FALLBACK_LOCALE = 'en-IN';

export function isLanguageCode(value: unknown): value is LanguageCode {
  return LANGUAGES.some((language) => language.code === value);
}

export function isOfferedLanguage(value: unknown): value is LanguageCode {
  return OFFERED_LANGUAGES.some((language) => language.code === value);
}

export function languageInfo(code: LanguageCode): Language {
  return LANGUAGES.find((language) => language.code === code) ?? LANGUAGES[0];
}
