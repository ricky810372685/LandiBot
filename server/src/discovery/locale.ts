import { normalizeLocale, type Locale } from '../../../web/src/i18n/locale.ts';

// Ask providers for the selected language, with English as the fallback.
// English requests never fall back to an unrelated translated label.
export function discoveryLanguages(value: unknown = 'en'): string[] {
  const locale = normalizeLocale(value);
  if (locale === 'zh-CN') return ['zh-hans', 'zh-cn', 'zh', 'en'];
  if (locale === 'zh-TW') return ['zh-hant', 'zh-tw', 'zh', 'en'];
  return locale === 'en' ? ['en'] : [locale, 'en'];
}

export { normalizeLocale, type Locale };
