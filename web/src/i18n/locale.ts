// Shared with the settings API. Map labels have their own, independent preference.
export const languages = {
  en: 'English',
  ja: '日本語',
  fr: 'Français',
  es: 'Español',
  ko: '한국어',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
} as const;

export const englishLanguageNames: Record<keyof typeof languages, string> = {
  en: 'English', ja: 'Japanese', fr: 'French', es: 'Spanish', ko: 'Korean',
  'zh-CN': 'Chinese (Simplified)', 'zh-TW': 'Chinese (Traditional)',
};

export function languageName(code: keyof typeof languages, displayLocale: keyof typeof languages): string {
  return displayLocale === 'en' ? englishLanguageNames[code] : languages[code];
}

export type Locale = keyof typeof languages;
export const DEFAULT_LOCALE: Locale = 'en';

export function normalizeLocale(value: unknown): Locale {
  return typeof value === 'string' && Object.hasOwn(languages, value) ? value as Locale : DEFAULT_LOCALE;
}
