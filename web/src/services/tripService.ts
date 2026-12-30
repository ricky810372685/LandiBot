import { normalizeLocale } from '../i18n/locale.ts';
import { createInitialTrips, exploreCatalog, INITIAL_SETTINGS } from '../data/mockTrips.ts';
import type { ScreenId, Trip, UserSettings } from '../types/landi.ts';
import { inferCurrencyFromOrigin } from '../utils/currency.ts';
import { type DestinationResolution, resolveDestinationSync } from '../utils/destinationEn.ts';

const STORAGE_KEY_TRIPS = 'landibot.v2.trips';
const STORAGE_KEY_SETTINGS = 'landibot.v2.settings';
const STORAGE_KEY_ACTIVE_TRIP = 'landibot.v2.activeTripId';
const STORAGE_KEY_SCREEN = 'landibot.v2.currentScreen';
const STORAGE_KEY_DAY_BY_TRIP = 'landibot.v2.activeDayByTrip';
const STORAGE_KEY_ONBOARDING = 'landibot.v2.onboardingCompleted';

// Browser storage is a convenience cache, never a credential store or an
// authority for verified inboxes, subscription grants or key availability.
function cachedSettings(settings: UserSettings): UserSettings {
  const mail = { ...settings.emailCompanion, smtpPass: '', resendApiKey: '',
    enabled: false, verified: false, paused: false };
  delete mail.smtpPassSet;
  delete mail.resendApiKeySet;
  const maps = { ...settings.googleMaps, apiKey: '' };
  delete maps.apiKeySet;
  delete maps.clearApiKey;
  return { ...settings, emailCompanion: mail, googleMaps: maps };
}

function readCachedSettings(raw: string | null) {
  if (!raw) return {};
  const cached = JSON.parse(raw);
  if (cached?.emailCompanion || cached?.googleMaps) {
    const safe = cachedSettings(cached);
    if (cached.emailCompanion?.smtpPass || cached.emailCompanion?.resendApiKey || cached.googleMaps?.apiKey) {
      // Sanitize before reading trips: even an unrelated corrupt trip must not
      // keep a legacy password in localStorage. Never upload cached passwords.
      try { window.localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(safe)); }
      catch { window.localStorage.removeItem(STORAGE_KEY_SETTINGS); }
    }
    return safe;
  }
  return cached ?? {};
}

export interface PersistedState {
  trips: Trip[];
  activeTripId: string;
  settings: UserSettings;
  currentScreen: ScreenId;
}

const PERSISTABLE_SCREENS = new Set<ScreenId>([
  'new-trip',
  'explore-coverflow',
  'explore-grid',
  'conflict',
  'itinerary',
]);

export function parseHashRoute(): { tripId?: string; screen?: ScreenId } {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return {};
  if (raw === 'new') return { screen: 'new-trip' };
  const m = raw.match(/^trip\/([^/]+)\/(explore|grid|conflict|conflict-booked|itinerary)$/);
  if (!m) return {};
  const screenMap: Record<string, ScreenId> = {
    explore: 'explore-coverflow',
    grid: 'explore-grid',
    conflict: 'conflict',
    'conflict-booked': 'conflict',
    itinerary: 'itinerary',
  };
  return { tripId: decodeURIComponent(m[1]), screen: screenMap[m[2]] };
}

export function buildHashRoute(tripId: string, screen: ScreenId): string | null {
  if (screen === 'new-trip') return '#/new';
  if (screen === 'explore-coverflow') return `#/trip/${encodeURIComponent(tripId)}/explore`;
  if (screen === 'explore-grid') return `#/trip/${encodeURIComponent(tripId)}/grid`;
  if (screen === 'conflict') return `#/trip/${encodeURIComponent(tripId)}/conflict`;
  if (screen === 'itinerary') return `#/trip/${encodeURIComponent(tripId)}/itinerary`;
  return null;
}

export function loadActiveDayIndex(tripId: string, fallback: number, maxLen: number): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_DAY_BY_TRIP);
    if (!raw) return Math.min(fallback, Math.max(0, maxLen - 1));
    const map = JSON.parse(raw) as Record<string, number>;
    const saved = map[tripId];
    if (typeof saved === 'number' && saved >= 0 && saved < maxLen) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return Math.min(fallback, Math.max(0, maxLen - 1));
}

export function saveActiveDayIndex(tripId: string, dayIndex: number): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_DAY_BY_TRIP);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    map[tripId] = dayIndex;
    window.localStorage.setItem(STORAGE_KEY_DAY_BY_TRIP, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

/**
 * Clean service boundary aligned with LandiBot-Implementation-v1.0.md.
 * Currently backed by mock data + localStorage persistence; swap methods
 * to real HTTP / MAH endpoints without touching React screens.
 */
export const tripService = {
  loadState(): PersistedState {
    try {
      const rawTrips = window.localStorage.getItem(STORAGE_KEY_TRIPS);
      const parsedSettings = readCachedSettings(window.localStorage.getItem(STORAGE_KEY_SETTINGS));
      const activeTripId = window.localStorage.getItem(STORAGE_KEY_ACTIVE_TRIP);

      const defaultTrips = createInitialTrips();
      const rawParsedTrips: Trip[] = rawTrips ? JSON.parse(rawTrips) : defaultTrips;
      const defaultKyoto = defaultTrips[0];
      const defaultKyotoDays = defaultKyoto?.itineraryDays ?? [];
      const trips: Trip[] = rawParsedTrips.map((t) => exploreCatalog.hydrate({
        ...t,
        hasGeneratedItinerary:
          t.hasGeneratedItinerary ?? (t.status === 'draft' || t.status === 'confirmed' || t.status === 'past'),
        conflict:
          t.conflict && t.conflict.dayDateLabel === '周六下午' && defaultKyoto?.conflict
            ? {
                ...defaultKyoto.conflict,
                resolvedChoiceId: t.conflict.resolvedChoiceId,
                delegatedOnce: t.conflict.delegatedOnce,
              }
            : t.conflict,
        bookings: t.bookings.map((b) =>
          b.id === 'bk-tea' && b.dateLabel.includes('2026-11-21')
            ? { ...b, dateLabel: '2026-11-19 (周四)' }
            : b
        ),
        itineraryDays: t.itineraryDays.map((day, dIdx) => {
          const defDay = t.id === 'kyoto-2026' ? defaultKyotoDays[dIdx] : undefined;
          if (!defDay) return day;
          return {
            ...day,
            arrivalTransit: day.arrivalTransit ?? defDay.arrivalTransit,
            departureTransit: day.departureTransit ?? defDay.departureTransit,
            stops: day.stops.map((s) => {
              const defStop = defDay.stops.find((ds) => ds.visitId === s.visitId);
              if (
                defStop?.transitToNext &&
                defStop.transitToNext.mode !== 'walk' &&
                (!s.transitToNext || s.transitToNext.mode === 'walk')
              ) {
                return { ...s, transitToNext: defStop.transitToNext };
              }
              return s;
            }),
          };
        }),
      }));
      const onboardingMarker = window.localStorage.getItem(STORAGE_KEY_ONBOARDING) === '1';
      const defaultOrigin = parsedSettings.defaultOrigin ?? INITIAL_SETTINGS.defaultOrigin;
      const currencyAutoSync = parsedSettings.currencyAutoSync ?? true;
      const inferredCurrency = currencyAutoSync
        ? inferCurrencyFromOrigin(defaultOrigin)
        : null;
      const settings: UserSettings = {
        ...INITIAL_SETTINGS,
        ...parsedSettings,
        locale: normalizeLocale(parsedSettings.locale),
        onboardingCompleted: Boolean(parsedSettings.onboardingCompleted || onboardingMarker),
        defaultOrigin,
        currencyAutoSync,
        currency: inferredCurrency ?? parsedSettings.currency ?? INITIAL_SETTINGS.currency,
        emailCompanion: {
          ...INITIAL_SETTINGS.emailCompanion,
          ...(parsedSettings.emailCompanion ?? {}),
        },
        googleMaps: {
          ...INITIAL_SETTINGS.googleMaps,
          ...(parsedSettings.googleMaps ?? {}),
        },
      };

      const hashRoute = parseHashRoute();
      const resolvedActiveId =
        hashRoute.tripId && trips.some((t) => t.id === hashRoute.tripId)
          ? hashRoute.tripId
          : activeTripId && trips.some((t) => t.id === activeTripId)
          ? activeTripId
          : trips[0].id;

      const activeTrip = trips.find((t) => t.id === resolvedActiveId) ?? trips[0];

      // Bare root URL ("/" with no hash, e.g. opening from MAH sidebar) always opens Home ("new-trip").
      // Active routes carry a synchronized URL hash (#/new or #/trip/:id/...), so reload stays on the exact page.
      let resolvedScreen: ScreenId = 'new-trip';
      if (hashRoute.screen && PERSISTABLE_SCREENS.has(hashRoute.screen)) {
        resolvedScreen = hashRoute.screen;
      }

      // Guard: never land on conflict screen if the trip has no unresolved conflict
      if (resolvedScreen === 'conflict' && !activeTrip.conflict) {
        resolvedScreen = activeTrip.hasGeneratedItinerary ? 'itinerary' : 'explore-coverflow';
      }

      return { trips, activeTripId: resolvedActiveId, settings, currentScreen: resolvedScreen };
    } catch {
      const trips = createInitialTrips();
      return {
        trips,
        activeTripId: trips[0].id,
        settings: INITIAL_SETTINGS,
        currentScreen: 'new-trip',
      };
    }
  },

  saveState(state: PersistedState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY_TRIPS, JSON.stringify(state.trips));
      window.localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(cachedSettings(state.settings)));
      window.localStorage.setItem(STORAGE_KEY_ACTIVE_TRIP, state.activeTripId);
      if (state.settings.onboardingCompleted) {
        window.localStorage.setItem(STORAGE_KEY_ONBOARDING, '1');
      }
      if (PERSISTABLE_SCREENS.has(state.currentScreen)) {
        window.localStorage.setItem(STORAGE_KEY_SCREEN, state.currentScreen);
      }
    } catch {
      // Ignore quota errors in private browsing
    }
  },

  resetDemoState(locale: UserSettings['locale'], onboardingCompleted = true): PersistedState {
    const trips = createInitialTrips();
    const fresh: PersistedState = {
      trips,
      activeTripId: trips[0].id,
      settings: { ...INITIAL_SETTINGS, locale, onboardingCompleted },
      currentScreen: 'new-trip',
    };
    try {
      window.localStorage.removeItem(STORAGE_KEY_DAY_BY_TRIP);
    } catch {
      // ignore
    }
    this.saveState(fresh);
    return fresh;
  },

  /**
   * Async destination recognition & normalization handoff point.
   * Swap this implementation directly to the real AI / geocoding API later.
   */
  async resolveDestination(rawInput: string): Promise<DestinationResolution> {
    await new Promise((resolve) => window.setTimeout(resolve, 220));
    return resolveDestinationSync(rawInput);
  },
};
