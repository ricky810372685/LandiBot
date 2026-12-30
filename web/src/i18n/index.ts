import { useApp } from '../store/useAppStore';

export function useI18n() {
  return useApp().i18n;
}

export { languages, normalizeLocale, type Locale } from './locale';
export type { I18n } from './format';
