import { normalizeLocale } from '../i18n/locale.ts';
import type { GoogleMapsSettings, UserSettings } from '../types/landi.ts';
import { inferCurrencyFromOrigin } from '../utils/currency.ts';

// A delayed bootstrap must not undo a language change made while it was loading.
export function mergeSettings(current: UserSettings, remote: Partial<UserSettings>, edited: Partial<UserSettings>) {
  const next = { ...current, ...remote, ...edited };
  return {
    ...next,
    locale: normalizeLocale(next.locale),
    onboardingCompleted: Boolean(
      current.onboardingCompleted || remote.onboardingCompleted || edited.onboardingCompleted
    ),
    emailCompanion: { ...current.emailCompanion, ...remote.emailCompanion, ...edited.emailCompanion },
    googleMaps: { ...current.googleMaps, ...remote.googleMaps, ...edited.googleMaps },
  };
}

export function settingsPatch(current: UserSettings, patch: Partial<UserSettings>): Partial<UserSettings> {
  if (patch.currency === undefined && (patch.defaultOrigin !== undefined || patch.currencyAutoSync)
    && (patch.currencyAutoSync ?? current.currencyAutoSync)) {
    const currency = inferCurrencyFromOrigin(patch.defaultOrigin ?? current.defaultOrigin);
    if (currency) return { ...patch, currency };
  }
  return patch;
}

// Live backend credentials stay outside React settings; offline credentials live only in memory.
export function localMapsSettings(current: GoogleMapsSettings, submitted: GoogleMapsSettings, backend: boolean): GoogleMapsSettings {
  const {clearApiKey, ...maps} = submitted;
  return {...maps, apiKey: backend ? '' : clearApiKey ? '' : maps.apiKey || current.apiKey,
    apiKeySet: clearApiKey ? false : Boolean(maps.apiKey.trim() || current.apiKeySet)};
}
