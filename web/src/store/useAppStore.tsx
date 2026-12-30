import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  CATEGORIES,
  createInitialTrips,
  exploreCatalog,
} from '../data/mockTrips';
import { appendCards } from '../data/exploreCatalog';
import { currentDiscovery, switchDeck } from '../data/discovery';
import { discoveryRequest, usePlaceDiscovery } from './usePlaceDiscovery';
import { isBackendConnected, landiApi } from '../services/api';
import { buildHashRoute, parseHashRoute, tripService } from '../services/tripService';
import { createI18n, type I18n } from '../i18n/format';
import { createMailClient } from '../services/mail';
import { apiRoot } from '../services/api';
import { localMapsSettings, mergeSettings, settingsPatch } from './settings';
import { resolveDestinationWatermark } from '../utils/destinationEn';
import {
  AsyncJobState,
  BookingRecord,
  CategoryId,
  ScreenId,
  SelectionStatus,
  TransitMode,
  Trip,
  TripCondition,
  UserSettings,
  EmailCompanionSettings,
  GoogleMapsSettings,
} from '../types/landi';

type Toast = string | ((i18n: I18n) => string);

interface AppContextValue extends ReturnType<typeof usePlaceDiscovery> {
  trips: Trip[];
  activeTrip: Trip;
  screen: ScreenId;
  settings: UserSettings;
  i18n: I18n;
  menuOpen: boolean;
  onboardingOpen: boolean;
  detailCardId: string | null;
  verifyingBookingId: string | null;
  pendingBookings: BookingRecord[];
  toastMessage: string | null;
  exploreJob: AsyncJobState;
  planJob: AsyncJobState;

  setScreen: (screen: ScreenId) => void;
  setMenuOpen: (open: boolean) => void;
  openOnboarding: () => void;
  completeOnboarding: (setup?: { mapsKey?: string; inbox?: string }) => void;
  openDetail: (cardId: string | null) => void;
  openOrderVerify: (bookingId: string | null) => void;
  showToast: (msg: Toast) => void;

  // Trip lifecycle
  switchTrip: (tripId: string) => void;
  deleteTrip: (tripId: string) => void;
  startNewTripFlow: () => void;
  submitNewTrip: (condition: Omit<TripCondition, 'revision'>) => void;
  resetDemo: () => void;

  // Exploration
  setActiveCategory: (category: CategoryId) => void;
  setActiveCardIndex: (category: CategoryId, index: number) => void;
  setCardSelection: (cardId: string, status: SelectionStatus, advance?: boolean) => void;
  undoLastSelection: () => void;
  pendingCondition?: Omit<TripCondition, 'revision'>;
  loadingMore: boolean;
  moreError: boolean;
  refreshActiveCategoryBatch: () => void;
  goNextCategory: () => void;

  // Planning & Conflict
  beginPlanning: () => void;
  resolveConflictUnbooked: (choiceId: string, delegatedOnce?: boolean) => void;
  saveDraftAndToast: () => void;
  confirmActiveItinerary: () => void;

  // Itinerary interactions
  replaceStopWithAlternative: (dayIndex: number, visitId: string, cardId: string) => void;
  addStopToDay: (dayIndex: number, cardId: string) => void;
  removeItineraryStop: (dayIndex: number, visitId: string) => void;
  updateStopTime: (dayIndex: number, visitId: string, newTime: string) => void;
  updateStopTransitMode: (dayIndex: number, visitId: string, mode: TransitMode) => void;
  reorderStopInDay: (dayIndex: number, visitId: string, direction: -1 | 1) => void;
  moveStopToDay: (fromDayIndex: number, visitId: string, toDayIndex: number) => void;
  replanSingleDay: (dayIndex: number) => void;
  dismissDayConflict: (dayIndex: number) => void;
  togglePrepItem: (prepId: string) => void;
  saveVerifiedBooking: (booking: BookingRecord) => void;
  cancelTripBooking: (bookingId: string) => void;
  importNewReceipt: (booking: Omit<BookingRecord, 'id'>) => void;
  savePendingBooking: (booking: BookingRecord) => void;
  removePendingBooking: (bookingId: string) => void;

  // Settings
  updateSettings: (patch: Partial<UserSettings>) => void;
  applyMailStatus: (tripId: string, settings: EmailCompanionSettings) => void;
  saveGoogleMapsSettings: (settings: GoogleMapsSettings) => Promise<void>;
}

// Anchor context on globalThis so Vite HMR never splits AppProvider & useApp context identity
const globalStore = globalThis as typeof globalThis & {
  __LANDIBOT_APP_CONTEXT__?: React.Context<AppContextValue | null>;
};
const AppContext =
  globalStore.__LANDIBOT_APP_CONTEXT__ ??
  (globalStore.__LANDIBOT_APP_CONTEXT__ = createContext<AppContextValue | null>(null));

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = useMemo(() => tripService.loadState(), []);
  const [trips, setTrips] = useState<Trip[]>(initial.trips);
  const [booting, setBooting] = useState(isBackendConnected);
  const [activeTripId, setActiveTripId] = useState<string>(initial.activeTripId);
  const [settings, setSettings] = useState<UserSettings>(initial.settings);

  const i18n = useMemo(() => createI18n(settings.locale), [settings.locale]);
  const editedSettings = useRef<Partial<UserSettings>>({});
  const settingsSync = useRef(Promise.resolve());

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === activeTripId) ?? trips[0],
    [trips, activeTripId]
  );

  const currentMailTrip = useRef(activeTripId);
  currentMailTrip.current = activeTripId;
  const applyMailStatus = useCallback((tripId: string, emailCompanion: EmailCompanionSettings) => {
    if (currentMailTrip.current !== tripId) return;
    setSettings(prev => ({...prev, emailCompanion: {...emailCompanion, smtpPass: '', resendApiKey: ''}}));
  }, []);
  useEffect(() => {
    let cancelled = false;
    setSettings(prev => ({...prev, emailCompanion: {...prev.emailCompanion, enabled: false, paused: false}}));
    if (isBackendConnected && !booting) void createMailClient(apiRoot).status(activeTripId)
      .then(next => { if (!cancelled) applyMailStatus(activeTripId, next.emailCompanion); }).catch(() => {});
    return () => {cancelled = true;};
  }, [activeTripId, applyMailStatus, booting]);
  const [screen, setScreenState] = useState<ScreenId>(initial.currentScreen);
  const [menuOpen, setMenuOpen] = useState(false);
  const [onboardingReplay, setOnboardingReplay] = useState(false);
  const [detailCardId, setDetailCardId] = useState<string | null>(null);
  const [verifyingBookingId, setVerifyingBookingId] = useState<string | null>(null);
  const [pendingBookings, setPendingBookings] = useState<BookingRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem('landibot.v2.pendingBookings');
      return raw ? (JSON.parse(raw) as BookingRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [toastMessage, setToastMessage] = useState<Toast | null>(null);
  const [exploreJob, setExploreJob] = useState<AsyncJobState>({ phase: 'idle' });
  const [pendingCondition, setPendingCondition] = useState<Omit<TripCondition, 'revision'>>();
  const creation = useRef(0);
  const dirtyTrips = useRef(new Set<string>());
  const touched = useRef(false);
  const [batches, setBatches] = useState<Record<string, 'loading' | 'error'>>({});
  const inFlight = useRef(new Map<string, symbol>());
  const discoveryLocale = useRef(settings.locale);
  discoveryLocale.current = settings.locale;
  const batchKey = [settings.locale, activeTrip.id, activeTrip.condition.revision, activeTrip.activeCategory,
    currentDiscovery(activeTrip)?.mode ?? 'local'].join('/');
  const [autoSearchId, setAutoSearchId] = useState<string>();
  const [planJob, setPlanJob] = useState<AsyncJobState>({ phase: 'idle' });

  useEffect(() => {
    try {
      window.localStorage.setItem('landibot.v2.pendingBookings', JSON.stringify(pendingBookings));
    } catch {
      // ignore storage quota
    }
  }, [pendingBookings]);

  const showToast = useCallback((msg: Toast) => {
    setToastMessage(() => msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    tripService.saveState({ trips, activeTripId, settings, currentScreen: screen });
  }, [trips, activeTripId, settings, screen]);

  // Persist committed snapshots once, outside React state updaters (which may run twice).
  useEffect(() => {
    for (const trip of trips) {
      if (!dirtyTrips.current.delete(trip.id) || !isBackendConnected) continue;
      void landiApi.saveTripSnapshot(trip).catch(() => showToast('暂时无法同步，已保留本地选择'));
    }
  }, [trips, showToast]);

  // Keep URL hash synchronized for clean reload + browser Back/Forward navigation
  useEffect(() => {
    if (booting) return;
    if (screen === 'conflict' && window.location.hash.endsWith('/conflict-booked')) {
      return;
    }
    const targetHash = buildHashRoute(activeTripId, screen);
    if (targetHash && window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash);
    }
  }, [activeTripId, screen, booting]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      if (parsed.tripId && trips.some((t) => t.id === parsed.tripId)) {
        setActiveTripId(parsed.tripId);
      }
      if (parsed.screen) {
        setScreenState(parsed.screen);
        setDetailCardId(null);
        setVerifyingBookingId(null);
        setMenuOpen(false);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [trips]);

  // Clean up any previously cached jargon copy on already-imported stop
  useEffect(() => {
    setTrips((prev) =>
      prev.map((t) => ({
        ...t,
        itineraryDays: t.itineraryDays.map((day) => ({
          ...day,
          stops: day.stops.map((s) =>
            s.description.includes('固定锚点')
              ? {
                  ...s,
                  description: '东山区二年坂分店 · 2 人 · 订单号 #KY-8821，按此时间固定安排。',
                }
              : s
          ),
        })),
      }))
    );
  }, []);

  // Hydrate canonical trips & settings from local SQLite backend on startup
  useEffect(() => {
    if (!isBackendConnected) return;
    let cancelled = false;
    void landiApi
      .fetchBootstrap()
      .then(({ trips: remoteTrips, settings: remoteSettings }) => {
        if (cancelled || touched.current || !remoteTrips || remoteTrips.length === 0) return;
        setTrips(remoteTrips.map(exploreCatalog.hydrate));
        setSettings((prev) => mergeSettings(prev, remoteSettings, editedSettings.current));
        const parsedHash = parseHashRoute();
        setActiveTripId((cur) => {
          if (parsedHash.tripId && remoteTrips.some((t) => t.id === parsedHash.tripId)) {
            return parsedHash.tripId;
          }
          if (remoteTrips.some((t) => t.id === cur)) return cur;
          return remoteTrips[0].id;
        });
      })
      .catch(() => {
        // Keep local cache if backend is temporarily offline.
      })
      .finally(() => { if (!cancelled) setBooting(false); });
    return () => {
      cancelled = true;
    };
  }, []);

  // Apply reduced-motion class to root
  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
  }, [settings.reducedMotion]);

  const updateActiveTrip = useCallback(
    (updater: (trip: Trip) => Trip) => {
      touched.current = true;
      dirtyTrips.current.add(activeTripId);
      setTrips((prev) => prev.map((t) => t.id === activeTripId ? updater(t) : t));
    },
    [activeTripId]
  );

  const places = usePlaceDiscovery(activeTrip, screen, updateActiveTrip, autoSearchId, settings.locale);

  const setScreen = useCallback(
    (next: ScreenId) => {
      setScreenState(next);
      setDetailCardId(null);

      // Never persist transient loading screens as resumable lastScreen
      const isTransient =
        next === 'new-trip' ||
        next === 'ai-waiting' ||
        next === 'entrance-stack' ||
        next === 'planning-transition';

      if (!isTransient) {
        updateActiveTrip((t) => ({
          ...t,
          lastScreen: next,
          hasGeneratedItinerary: next === 'itinerary' ? true : t.hasGeneratedItinerary,
          status: next === 'itinerary' && t.status === 'exploring' ? 'draft' : t.status,
          subtitleInMenu:
            next === 'itinerary' && t.status === 'exploring'
              ? `规划中 · ${t.condition.days} 天`
              : t.subtitleInMenu,
        }));
      }
    },
    [updateActiveTrip]
  );

  const switchTrip = useCallback(
    (tripId: string) => {
      const target = trips.find((t) => t.id === tripId);
      if (!target) return;

      const switchingSameWhileWorking = tripId === activeTripId && screen !== 'new-trip' && screen !== 'ai-waiting';
      setActiveTripId(tripId);
      setDetailCardId(null);
      setVerifyingBookingId(null);
      setMenuOpen(false);

      if (switchingSameWhileWorking) return;

      // Always land on a real working screen — never trap user on a transient loader
      const safeLast =
        target.lastScreen === 'ai-waiting' ||
        target.lastScreen === 'entrance-stack' ||
        target.lastScreen === 'planning-transition' ||
        target.lastScreen === 'new-trip'
          ? target.hasGeneratedItinerary
            ? 'itinerary'
            : 'explore-coverflow'
          : target.lastScreen;

      const targetScreen: ScreenId =
        target.status === 'past' || target.status === 'confirmed'
          ? 'itinerary'
          : safeLast;
      setScreenState(targetScreen);
    },
    [activeTripId, screen, trips]
  );

  const deleteTrip = useCallback(
    (tripId: string) => {
      const target = trips.find((t) => t.id === tripId);
      if (!target) return;

      touched.current = true;
      const remaining = trips.filter((t) => t.id !== tripId);
      if (isBackendConnected) void landiApi.deleteTrip(tripId).catch(() => {});
      if (remaining.length === 0) {
        const fresh = createInitialTrips();
        setTrips(fresh);
        setActiveTripId(fresh[0].id);
        setScreenState('new-trip');
        setMenuOpen(false);
        showToast(({ t, tripName }) => t('已删除「{name}」', { name: tripName(target) }));
        return;
      }

      setTrips(remaining);
      if (activeTripId === tripId) {
        const nextTrip = remaining[0];
        setActiveTripId(nextTrip.id);
        setDetailCardId(null);
        setVerifyingBookingId(null);
        setScreenState(
          nextTrip.lastScreen === 'new-trip' ? 'new-trip' : nextTrip.lastScreen
        );
      }
      showToast(({ t, tripName }) => t('已删除「{name}」', { name: tripName(target) }));
    },
    [activeTripId, showToast, trips]
  );

  const startNewTripFlow = useCallback(() => {
    setMenuOpen(false);
    setDetailCardId(null);
    setScreenState('new-trip');
  }, []);

  // Until creation succeeds, the waiting screen only needs the form data.
  // A provisional trip would be selectable, persistable and easy to overwrite.
  const waiting = useRef(false);
  useEffect(() => {
    if (screen !== 'ai-waiting') waiting.current = false;
  }, [screen]);
  const submitNewTrip = useCallback(
    (input: Omit<TripCondition, 'revision'>) => {
      const request = ++creation.current;
      touched.current = true;
      const condition = {
        ...input, destinationEn: input.destinationEn || resolveDestinationWatermark(input.destination),
      };
      waiting.current = true;
      setPendingCondition(condition);
      setScreenState('ai-waiting');
      setExploreJob({ phase: 'running', stageMessage: '正在整理旅行候选' });
      void landiApi.createTrip({ condition, pendingBookings }).then(({ trip }) => {
        if (request !== creation.current) return;
        setTrips((prev) => [trip, ...prev.filter((t) => t.id !== trip.id)]);
        setPendingBookings((prev) => prev.filter((booking) => !pendingBookings.includes(booking)));
        if (waiting.current) {
          setActiveTripId(trip.id);
          if (isBackendConnected) setAutoSearchId(trip.id);
        }
        setPendingCondition(undefined);
        setExploreJob({ phase: 'ready', stageMessage: '首批候选已就绪', progress: 100 });
      }).catch(() => {
        if (request !== creation.current) return;
        setExploreJob({ phase: 'error', errorMessage: '暂时无法获取推荐，已保留待导入的预订' });
      });
    },
    [pendingBookings]
  );

  const resetDemo = useCallback(() => {
    touched.current = true;
    creation.current++;
    inFlight.current.clear();
    setBatches({});
    const fresh = tripService.resetDemoState(settings.locale, settings.onboardingCompleted);
    setTrips(fresh.trips);
    setActiveTripId(fresh.activeTripId);
    setSettings(fresh.settings);
    setMenuOpen(false);
    setDetailCardId(null);
    setVerifyingBookingId(null);
    setScreenState('new-trip');
    if (isBackendConnected) {
      void landiApi
        .resetDemo()
        .then(({ trips: remoteTrips, settings: remoteSettings }) => {
          if (remoteTrips.length > 0) {
            setTrips(remoteTrips);
            setActiveTripId(remoteTrips[0].id);
            setSettings((prev) => ({
              ...remoteSettings,
              locale: prev.locale,
              onboardingCompleted: Boolean(prev.onboardingCompleted || remoteSettings.onboardingCompleted),
            }));
          }
        })
        .catch(() => {});
    }
    showToast('已重置演示数据');
  }, [settings.locale, settings.onboardingCompleted, showToast]);

  const setActiveCategory = useCallback(
    (category: CategoryId) => {
      updateActiveTrip((t) => ({ ...t, activeCategory: category }));
    },
    [updateActiveTrip]
  );

  const setActiveCardIndex = useCallback(
    (category: CategoryId, index: number) => {
      updateActiveTrip((t) => ({
        ...t,
        activeCardIndexByCategory: {
          ...t.activeCardIndexByCategory,
          [category]: index,
        },
      }));
    },
    [updateActiveTrip]
  );

  const setCardSelection = useCallback(
    (cardId: string, status: SelectionStatus, advance = false) => {
      updateActiveTrip((t) => {
        const prevStatus: SelectionStatus = t.selections[cardId] ?? 'neutral';
        const card = t.cards.find((c) => c.id === cardId);
        if (!card) return t;
        const cat = t.activeCategory;
        const catCards = exploreCatalog.visible(t, cat);
        const curIdx = t.activeCardIndexByCategory[cat] ?? 0;

        let nextCat = cat;
        const selectedIndex = exploreCatalog.visible(t, card.category).findIndex((c) => c.id === cardId);
        let nextIdx = card.category === cat && selectedIndex >= 0 ? selectedIndex : curIdx;

        if (advance && catCards.length > 0) {
          if (curIdx + 1 < catCards.length) {
            nextIdx = curIdx + 1;
          } else if (currentDiscovery(t)?.mode === 'places'
            ? !t.discovery?.remaining[cat]
            : exploreCatalog.remaining(t.condition.destination, cat, catCards.map((card) => card.id)).length === 0) {
            // Finished this section — automatically advance to the next section in order!
            const catPos = CATEGORIES.findIndex((c) => c.id === cat);
            if (catPos >= 0 && catPos + 1 < CATEGORIES.length) {
              nextCat = CATEGORIES[catPos + 1].id;
              nextIdx = 0;
            }
          }
        }

        const nextSelections: Record<string, SelectionStatus> = {
          ...t.selections,
          [cardId]: status,
        };

        let nextTrace = t.savedTrace;
        if (status === 'liked' && !t.savedTrace.some((s) => s.cardId === cardId)) {
          nextTrace = [
            ...t.savedTrace,
            {
              cardId: card.id,
              title: card.title,
              category: card.category,
              photo: card.photo,
              status: 'alternative',
              unscheduledReason: '新加入收藏，可在行程中随时替换排入',
            },
          ];
        } else if (status !== 'liked') {
          nextTrace = t.savedTrace.filter((s) => s.cardId !== cardId || s.status === 'scheduled');
        }

        const likedCount = Object.values(nextSelections).filter((v) => v === 'liked').length;

        return {
          ...t,
          activeCategory: nextCat,
          selections: nextSelections,
          savedTrace: nextTrace,
          subtitleInMenu:
            t.status === 'exploring'
              ? `探索中 · ♥ ${likedCount}`
              : t.subtitleInMenu,
          activeCardIndexByCategory: {
            ...t.activeCardIndexByCategory,
            [nextCat]: nextIdx,
          },
          undoStack: [
            ...t.undoStack.slice(-19),
            {
              cardId,
              previousStatus: prevStatus,
              category: card.category,
              cardIndex: Math.max(0, selectedIndex),
              previousTrace: t.savedTrace.find((item) => item.cardId === cardId),
            },
          ],
        };
      });
    },
    [showToast, updateActiveTrip]
  );

  const undoLastSelection = useCallback(() => {
    if (activeTrip.undoStack.length === 0) {
      showToast('暂无可撤销的操作');
      return;
    }
    updateActiveTrip((t) => {
      const last = t.undoStack[t.undoStack.length - 1];
      if (!last) return t;
      if (currentDiscovery(t) && (t.discovery?.mode === 'places') !== last.cardId.startsWith('osm-')) t = switchDeck(t);
      const savedTrace = t.savedTrace.filter((item) => item.cardId !== last.cardId);
      if (last.previousTrace) savedTrace.push(last.previousTrace);
      const selections = { ...t.selections, [last.cardId]: last.previousStatus };
      const likedCount = Object.values(selections).filter((v) => v === 'liked').length;
      return {
        ...t, savedTrace, selections,
        subtitleInMenu: t.status === 'exploring' ? `探索中 · ♥ ${likedCount}` : t.subtitleInMenu,
        activeCategory: last.category,
        activeCardIndexByCategory: {
          ...t.activeCardIndexByCategory,
          [last.category]: last.cardIndex,
        },
        undoStack: t.undoStack.slice(0, -1),
      };
    });
    showToast('已撤销上一步');
  }, [activeTrip.undoStack.length, showToast, updateActiveTrip]);

  const refreshActiveCategoryBatch = useCallback(async () => {
    if (inFlight.current.has(batchKey)) return;
    const { activeCategory: category, condition, id } = activeTrip;
    const deck = currentDiscovery(activeTrip);
    const live = deck?.mode === 'places';
    if (live && deck.locale !== settings.locale) return;
    const excludeCardIds = (live && deck.cardIds) || [...activeTrip.cards.map((c) => c.id), ...Object.keys(activeTrip.selections)];
    const request = Symbol();
    inFlight.current.set(batchKey, request);
    setBatches((prev) => ({ ...prev, [batchKey]: 'loading' }));
    touched.current = true;
    try {
      const response = live
        ? await landiApi.discoverPlaces({ ...discoveryRequest(activeTrip, settings.locale), category, excludeCardIds })
        : await landiApi.refreshCategoryBatch({ tripId: id, destination: condition.destination, category, excludeCardIds });
      const left = 'remaining' in response
        ? (response.remaining as Partial<Record<CategoryId, number>>)[category] ?? 0 : undefined;
      if (inFlight.current.get(batchKey) !== request || discoveryLocale.current !== settings.locale) return;
      const additions = response.cards.filter((c) => c.category === category && !excludeCardIds.includes(c.id));
      if (additions.length || live) {
        updateActiveTrip((trip) => {
          if (trip.condition.revision !== condition.revision || trip.condition.destination !== condition.destination ||
              (live && trip.discovery?.locale !== settings.locale)) return trip;
          const previous = live && additions.length
            ? trip.cards.filter((old) => !additions.some((card) => card.id === old.id)) : trip.cards;
          const cards = appendCards(previous, additions);
          const discovery = trip.discovery && left !== undefined
            ? { ...trip.discovery, cardIds: [
                ...(trip.discovery.cardIds ?? trip.cards.map((c) => c.id).filter((id) => id.startsWith('osm-'))),
                ...additions.map((card) => card.id),
              ], remaining: { ...trip.discovery.remaining, [category]: left } }
            : trip.discovery;
          const focus = cards !== trip.cards && trip.activeCategory === category &&
            (currentDiscovery(trip)?.mode === 'places') === live &&
            trip.activeCardIndexByCategory[category] === activeTrip.activeCardIndexByCategory[category];
          return { ...trip, cards, discovery, activeCardIndexByCategory: focus
            ? { ...trip.activeCardIndexByCategory, [category]: exploreCatalog.visible(trip, category).length }
            : trip.activeCardIndexByCategory };
        });
      } else {
        showToast('本分类暂时没有更多候选');
      }
      setBatches((prev) => {
        const next = { ...prev };
        delete next[batchKey];
        return next;
      });
    } catch {
      if (inFlight.current.get(batchKey) === request) {
        setBatches((prev) => ({ ...prev, [batchKey]: 'error' }));
      }
    } finally {
      if (inFlight.current.get(batchKey) === request) inFlight.current.delete(batchKey);
    }
  }, [activeTrip, batchKey, showToast, updateActiveTrip, settings.locale]);

  const goNextCategory = useCallback(() => {
    const idx = CATEGORIES.findIndex((c) => c.id === activeTrip.activeCategory);
    const next = CATEGORIES[(idx + 1) % CATEGORIES.length];
    setActiveCategory(next.id);
  }, [activeTrip.activeCategory, setActiveCategory]);

  const beginPlanning = useCallback(() => {
    // Route directly into Screen 09 (card-free route-weaving transition)
    setScreen('planning-transition');

    if (isBackendConnected) {
      setPlanJob({ phase: 'running', stageMessage: '正在串联每日顺路动线', progress: 25 });
      const tripIdForReq = activeTrip.id;
      void landiApi
        .generatePlan(
          {
            tripId: tripIdForReq,
            selections: activeTrip.selections,
            bookings: activeTrip.bookings,
            condition: activeTrip.condition,
          },
          (job) => {
            if (job.phase !== 'ready') setPlanJob(job);
          }
        )
        .then((res) => {
          setTrips((prev) =>
            prev.map((t) => {
              if (t.id !== tripIdForReq) return t;
              return {
                ...t,
                itineraryDays: res.itineraryDays,
                savedTrace: res.savedTrace ?? t.savedTrace,
                conflict: res.status === 'conflict' ? res.conflict : undefined,
                hasGeneratedItinerary: res.status === 'ready' ? true : t.hasGeneratedItinerary,
              };
            })
          );
          setPlanJob({ phase: 'ready', stageMessage: '行程已编排完成', progress: 100 });
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : '行程编排失败，请重试';
          setPlanJob({ phase: 'error', errorMessage: msg });
        });
    } else {
      setPlanJob({ phase: 'ready', progress: 100 });
    }
  }, [activeTrip.bookings, activeTrip.condition, activeTrip.id, activeTrip.selections, setScreen, updateActiveTrip]);

  const resolveConflictUnbooked = useCallback(
    (choiceId: string, delegatedOnce = false) => {
      updateActiveTrip((t) => {
        if (!t.conflict) return t;
        const keepTea = choiceId === 'tea';
        // Update Day 3 (11月19日) first stop smoothly if user chose tea instead of pottery
        const updatedDays = t.itineraryDays.map((day, idx) => {
          if (idx !== 2) return day;
          const stops = [...day.stops];
          if (keepTea && stops[0]) {
            stops[0] = {
              ...stops[0],
              cardId: 'exp-tea',
              time: '15:45',
              title: '茶道体验 · 祇园茶室',
              area: '祇园',
              durationLabel: '75 分钟',
              badge: '仅周末',
              description: '在榻榻米茶室观看完整点茶礼仪，品尝宇治浓茶与干菓子。',
              photo: '/photos/tea-ceremony.jpg',
              photoPosition: 'center 76%',
              bookingId: t.bookings.find((b) => b.cardId === 'exp-tea' && b.status !== 'cancelled')?.id,
              sourceName: '茶室官网',
              coords: { x: 256, y: 318 },
            };
          } else if (!keepTea && stops[0]) {
            stops[0] = {
              ...stops[0],
              cardId: 'exp-pottery',
              time: '14:00',
              title: '陶艺工坊 · 东山店',
              area: '东山区',
              durationLabel: '90 分钟',
              badge: '需预约',
              description: '清水烧老工坊亲手拉坯成形，作品烧制后可寄送回国。',
              photo: '/photos/pottery.jpg',
              photoPosition: 'center 45%',
              bookingId: t.bookings.find((b) => b.cardId === 'exp-pottery' && b.status !== 'cancelled')?.id,
              sourceName: '清水烧东山工坊官网',
              coords: { x: 326, y: 312 },
            };
          }
          return { ...day, stops };
        });

        return {
          ...t,
          conflict: {
            ...t.conflict,
            resolvedChoiceId: choiceId,
            delegatedOnce,
          },
          itineraryDays: updatedDays,
          lastScreen: 'itinerary',
          hasGeneratedItinerary: true,
          status: t.status === 'exploring' ? 'draft' : t.status,
          subtitleInMenu:
            t.status === 'exploring' ? `规划中 · ${t.condition.days} 天` : t.subtitleInMenu,
        };
      });
      if (isBackendConnected && activeTrip.conflict) {
        const grantId = delegatedOnce ? `grant-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` : undefined;
        void landiApi
          .resolveConflict({
            tripId: activeTrip.id,
            conflictId: activeTrip.conflict.id,
            choiceId,
            delegatedOnce,
            grantId,
          })
          .catch((err) => {
            showToast(err instanceof Error ? err.message : '冲突确认未同步，请重试');
          });
      }
      setScreenState('itinerary');
      showToast(
        delegatedOnce
          ? '已仅限本次采用推荐方案'
          : '已保留选择并将另一项移入备选'
      );
    },
    [activeTrip.conflict, activeTrip.id, showToast, updateActiveTrip]
  );

  const saveDraftAndToast = useCallback(() => {
    const now = new Date().toLocaleTimeString(settings.locale, { hour: '2-digit', minute: '2-digit' });
    updateActiveTrip((t) => ({ ...t, lastSavedAt: now }));
    showToast(({ t }) => t('已保存（{time}）', { time: now }));
  }, [settings.locale, showToast, updateActiveTrip]);

  const confirmActiveItinerary = useCallback(() => {
    if (!isBackendConnected) {
      updateActiveTrip((t) => ({
        ...t,
        itineraryVersion: 'active',
        activeVersionNum: (t.activeVersionNum ?? 0) + 1,
        status: 'confirmed',
        subtitleInMenu: `${t.condition.days} 天 · 已生效`,
      }));
      showToast('行程已确认并设为当前生效版本');
      return;
    }

    const opId = `confirm-${activeTrip.id}-${Date.now()}`;
    void landiApi
      .confirmItinerary(activeTrip.id, {
        expectedActiveVersion: activeTrip.activeVersionNum ?? 0,
        expectedConstraintRevision: activeTrip.constraintRevision ?? 1,
        operationId: opId,
      })
      .then((res) => {
        if (res.trip) {
          setTrips((prev) => prev.map((t) => (t.id === activeTrip.id ? res.trip! : t)));
        } else {
          updateActiveTrip((t) => ({
            ...t,
            itineraryVersion: 'active',
            activeVersionNum: res.activeVersionNum ?? (t.activeVersionNum ?? 0) + 1,
            status: 'confirmed',
            subtitleInMenu: `${t.condition.days} 天 · 已生效`,
          }));
        }
        showToast('行程已确认并设为当前生效版本');
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : '行程确认失败，请先核对最新改动';
        showToast(msg);
        // Re-sync authoritative state from SQLite on 409 conflict
        void landiApi.fetchBootstrap().then(({ trips: remoteTrips }) => {
          if (remoteTrips.length > 0) setTrips(remoteTrips);
        }).catch(() => {});
      });
  }, [activeTrip.activeVersionNum, activeTrip.constraintRevision, activeTrip.id, showToast, updateActiveTrip]);

  const replaceStopWithAlternative = useCallback(
    (dayIndex: number, visitId: string, cardId: string) => {
      updateActiveTrip((t) => {
        const card = t.cards.find((c) => c.id === cardId);
        if (!card) return t;
        const targetDay = t.itineraryDays[dayIndex];
        if (!targetDay) return t;
        const oldStop = targetDay.stops.find((s) => s.visitId === visitId);

        const nextDays = t.itineraryDays.map((d, i) => {
          if (i !== dayIndex) return d;
          return {
            ...d,
            stops: d.stops.map((s) =>
              s.visitId === visitId
                ? {
                    ...s,
                    cardId: card.id,
                    placeId: card.placeId,
                    geo: card.geo,
                    title: card.title,
                    area: card.area.split('·')[0].trim(),
                    durationLabel: card.durationLabel,
                    sourceTag: 'liked' as const,
                    badge: card.bookingBadge,
                    description: card.shortDesc,
                    photo: card.photo,
                    photoPosition: card.photoPosition,
                    sourceName: card.sourceName,
                    verifiedAt: card.verifiedAt,
                    coords: card.mapCoords ?? s.coords,
                  }
                : s
            ),
          };
        });

        const nextTrace = t.savedTrace.map((item) => {
          if (item.cardId === cardId) {
            return {
              ...item,
              status: 'scheduled' as const,
              scheduledDateLabel: `${targetDay.dateLabel} ${oldStop?.time ?? ''}`.trim(),
              unscheduledReason: undefined,
            };
          }
          if (oldStop?.cardId && item.cardId === oldStop.cardId) {
            return {
              ...item,
              status: 'alternative' as const,
              scheduledDateLabel: undefined,
              unscheduledReason: `已由「${card.title}」替换，保留为备选`,
            };
          }
          return item;
        });

        return {
          ...t,
          itineraryVersion: 'draft',
          itineraryDays: nextDays,
          savedTrace: nextTrace,
        };
      });
      showToast('已替换该站并保留原候选在备选中');
    },
    [showToast, updateActiveTrip]
  );

  const addStopToDay = useCallback(
    (dayIndex: number, cardId: string) => {
      const card = activeTrip.cards.find((c) => c.id === cardId);
      const targetDay = activeTrip.itineraryDays[dayIndex];
      if (!card || !targetDay) return;

      const defaultTime =
        targetDay.stops.length === 0
          ? '10:30'
          : targetDay.stops.length === 1
          ? '14:00'
          : '16:30';

      updateActiveTrip((t) => {
        const nextDays = t.itineraryDays.map((d, i) => {
          if (i !== dayIndex) return d;
          const nextStop = {
            visitId: `v-add-${Date.now()}`,
            cardId: card.id,
            placeId: card.placeId,
            geo: card.geo,
            time: defaultTime,
            title: card.title,
            area: card.area.split('·')[0].trim(),
            durationLabel: card.durationLabel,
            sourceTag: 'liked' as const,
            badge: card.bookingBadge,
            description: card.shortDesc,
            photo: card.photo,
            photoPosition: card.photoPosition,
            sourceName: card.sourceName,
            verifiedAt: card.verifiedAt,
            coords: card.mapCoords ?? { x: 280, y: 280 },
          };
          const nextStops = [...d.stops, nextStop];
          return {
            ...d,
            areaSummary: `${nextStop.area} · ${nextStops.length} 站`,
            stops: nextStops,
          };
        });

        const nextTrace = t.savedTrace.some((item) => item.cardId === cardId)
          ? t.savedTrace.map((item) =>
              item.cardId === cardId
                ? {
                    ...item,
                    status: 'scheduled' as const,
                    scheduledDateLabel: `${targetDay.dateLabel} ${defaultTime}`,
                    unscheduledReason: undefined,
                  }
                : item
            )
          : [
              ...t.savedTrace,
              {
                cardId: card.id,
                title: card.title,
                category: card.category,
                photo: card.photo,
                status: 'scheduled' as const,
                scheduledDateLabel: `${targetDay.dateLabel} ${defaultTime}`,
              },
            ];

        return {
          ...t,
          itineraryVersion: 'draft',
          itineraryDays: nextDays,
          savedTrace: nextTrace,
        };
      });

      showToast(({ t, dateLabel }) => t('已将「{name}」加入 {date}', { name: t(card.title), date: dateLabel(targetDay.dateLabel) }));
    },
    [activeTrip.cards, activeTrip.itineraryDays, showToast, updateActiveTrip]
  );

  const removeItineraryStop = useCallback(
    (dayIndex: number, visitId: string) => {
      const targetDay = activeTrip.itineraryDays[dayIndex];
      const removed = targetDay?.stops.find((s) => s.visitId === visitId);
      if (!removed) return;

      updateActiveTrip((t) => {
        const nextDays = t.itineraryDays.map((d, i) => {
          if (i !== dayIndex) return d;
          const nextStops = d.stops.filter((s) => s.visitId !== visitId);
          return {
            ...d,
            stops: nextStops,
            areaSummary:
              nextStops.length > 0
                ? `${nextStops[0].area} · ${nextStops.length} 站`
                : '当日暂无安排',
          };
        });

        const nextTrace = removed.cardId
          ? t.savedTrace.map((item) =>
              item.cardId === removed.cardId
                ? {
                    ...item,
                    status: 'alternative' as const,
                    scheduledDateLabel: undefined,
                    unscheduledReason: '已手动移出日程，保留在备选中',
                  }
                : item
            )
          : t.savedTrace;

        return {
          ...t,
          itineraryVersion: 'draft',
          itineraryDays: nextDays,
          savedTrace: nextTrace,
        };
      });
      showToast(({ t }) => t('已将「{name}」移出日程并保留在备选中', { name: t(removed.title) }));
    },
    [activeTrip.itineraryDays, showToast, updateActiveTrip]
  );

  const togglePrepItem = useCallback(
    (prepId: string) => {
      updateActiveTrip((t) => ({
        ...t,
        prepItems: t.prepItems.map((p) => (p.id === prepId ? { ...p, done: !p.done } : p)),
      }));
    },
    [updateActiveTrip]
  );

  const saveVerifiedBooking = useCallback(
    (updated: BookingRecord) => {
      let conflictFoundDayLabel: string | null = null;

      const parseMinutes = (timeStr: string): number | null => {
        const m = timeStr.match(/(\d{1,2}):(\d{2})/);
        if (!m) return null;
        return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
      };

      const startMatch = updated.timeSlot.match(/(\d{1,2}:\d{2})/);
      const newStartTime = startMatch ? startMatch[1] : null;
      const newStartMin = newStartTime ? parseMinutes(newStartTime) : null;

      updateActiveTrip((t) => {
        const nextBookings = t.bookings.map((b) =>
          b.id === updated.id ? { ...updated, status: 'booked' as const, verified: true } : b
        );
        const paidAmount = nextBookings.reduce(
          (sum, b) => sum + (b.amountPaidJpy ?? (b.verified && b.amountJpy ? b.amountJpy : 0)),
          0
        );
        const pendingCount = nextBookings.filter(
          (b) => b.status === 'to_book' || b.status === 'pending_confirm'
        ).length;

        // Sync locked booking time onto its itinerary stop & check same-day overlap ONLY
        const nextDays = t.itineraryDays.map((day) => {
          const targetIdx = day.stops.findIndex((s) => s.bookingId === updated.id);
          if (targetIdx < 0) return day;

          const updatedStops = day.stops.map((s, idx) =>
            idx === targetIdx
              ? {
                  ...s,
                  title: updated.title || s.title,
                  time: newStartTime ?? s.time,
                }
              : s
          );

          let dayConflict = undefined;
          if (newStartMin !== null) {
            const clash = updatedStops.find((other, idx) => {
              if (idx === targetIdx) return false;
              const otherMin = parseMinutes(other.time);
              if (otherMin === null) return false;
              // Less than 95 minutes gap from a 90-min experience/meal = overlap / impossible transfer
              return Math.abs(otherMin - newStartMin) < 95;
            });

            if (clash) {
              conflictFoundDayLabel = day.dateLabel;
              dayConflict = {
                anchorStopTitle: updatedStops[targetIdx].title,
                anchorTime: updatedStops[targetIdx].time,
                conflictingStopTitle: clash.title,
                conflictingVisitId: clash.visitId,
              };
            }
          }

          return {
            ...day,
            stops: updatedStops,
            dayConflict,
          };
        });

        // If user edited either conflicting booking's time away from overlap in Both-Booked conflict, unlock conflict
        const conflictResolvedByEdit =
          (updated.id === 'bk-tea' && !updated.timeSlot.includes('15:45')) ||
          (updated.id === 'bk-pottery' && !updated.timeSlot.includes('14:00'));

        return {
          ...t,
          bookings: nextBookings,
          itineraryDays: nextDays,
          subtitleInMenu: `${t.condition.days} 天 ${Math.max(1, t.condition.days - 1)} 晚 · ${
            pendingCount > 0 ? `${pendingCount} 项待预订` : '预订已核对'
          }`,
          budget: {
            ...t.budget,
            paidAmount,
            unknownItemsCount: nextBookings.filter((b) => b.amountJpy === undefined).length,
          },
          conflict:
            conflictResolvedByEdit && t.conflict
              ? { ...t.conflict, resolvedChoiceId: 'pottery' }
              : t.conflict,
        };
      });

      setVerifyingBookingId(null);
      if (conflictFoundDayLabel) {
        showToast(({ t, dateLabel }) => t('已锁定预订，{date} 时间有冲突，可重新安排当天行程', { date: dateLabel(conflictFoundDayLabel ?? '') }));
      } else {
        showToast(({ t, bookingText }) => t('已核对并锁定「{name}」', { name: bookingText(updated, 'title') }));
      }
    },
    [showToast, updateActiveTrip]
  );

  const replanSingleDay = useCallback(
    (dayIndex: number) => {
      const targetDay = activeTrip.itineraryDays[dayIndex];
      if (!targetDay) return;

      const parseMinutes = (timeStr: string): number => {
        const m = timeStr.match(/(\d{1,2}):(\d{2})/);
        return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 600;
      };

      const formatMinutes = (mins: number): string => {
        const clamped = Math.max(8 * 60, Math.min(21 * 60 + 30, mins));
        const h = String(Math.floor(clamped / 60)).padStart(2, '0');
        const m = String(clamped % 60).padStart(2, '0');
        return `${h}:${m}`;
      };

      let summaryMsg: Toast = ({ t, dateLabel }) =>
        t('已按已订时间重排 {date}', { date: dateLabel(targetDay.dateLabel) });

      updateActiveTrip((t) => {
        const bookedIds = new Set(
          t.bookings.filter((b) => b.status === 'booked').map((b) => b.id)
        );

        const nextDays = t.itineraryDays.map((day, idx) => {
          if (idx !== dayIndex) return day;

          const conflict = day.dayConflict;
          const anchorMin = conflict ? parseMinutes(conflict.anchorTime) : 14 * 60;

          const adjustedStops = day.stops.map((stop) => {
            const isLocked = Boolean(stop.bookingId && bookedIds.has(stop.bookingId));
            if (isLocked) return stop;

            const stopMin = parseMinutes(stop.time);
            if (Math.abs(stopMin - anchorMin) < 95) {
              // Shift flexible stop cleanly earlier before the locked anchor (or later if anchor is early morning)
              const shiftedMin = anchorMin >= 14 * 60 ? anchorMin - 150 : anchorMin + 120;
              const newTime = formatMinutes(shiftedMin);
              summaryMsg = ({ t }) => t('已保留已订「{anchor}」，将「{name}」顺移至 {time}', {
                anchor: [t(conflict?.anchorStopTitle ?? ''), conflict?.anchorTime].join(' ').trim(),
                name: t(stop.title), time: newTime,
              });
              return {
                ...stop,
                time: newTime,
              };
            }
            return stop;
          });

          // Sort chronologically after localized adjustment
          const sortedStops = [...adjustedStops].sort(
            (a, b) => parseMinutes(a.time) - parseMinutes(b.time)
          );

          return {
            ...day,
            stops: sortedStops,
            dayConflict: undefined,
          };
        });

        return {
          ...t,
          itineraryVersion: 'draft',
          itineraryDays: nextDays,
        };
      });

      showToast(summaryMsg);
    },
    [activeTrip.itineraryDays, showToast, updateActiveTrip]
  );

  const dismissDayConflict = useCallback(
    (dayIndex: number) => {
      updateActiveTrip((t) => ({
        ...t,
        itineraryDays: t.itineraryDays.map((d, i) =>
          i === dayIndex ? { ...d, dayConflict: undefined } : d
        ),
      }));
    },
    [updateActiveTrip]
  );

  const updateStopTime = useCallback(
    (dayIndex: number, visitId: string, newTime: string) => {
      const parseMinutes = (timeStr: string): number => {
        const m = timeStr.match(/(\d{1,2}):(\d{2})/);
        return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 600;
      };

      updateActiveTrip((t) => ({
        ...t,
        itineraryVersion: 'draft',
        itineraryDays: t.itineraryDays.map((day, idx) => {
          if (idx !== dayIndex) return day;
          const nextStops = day.stops
            .map((s) => (s.visitId === visitId ? { ...s, time: newTime } : s))
            .sort((a, b) => parseMinutes(a.time) - parseMinutes(b.time));

          // Re-check whether the previous dayConflict is now resolved
          let nextConflict = day.dayConflict;
          if (nextConflict) {
            const anchorMin = parseMinutes(nextConflict.anchorTime);
            const target = nextStops.find((s) => s.visitId === nextConflict?.conflictingVisitId);
            if (!target || Math.abs(parseMinutes(target.time) - anchorMin) >= 95) {
              nextConflict = undefined;
            }
          }

          return {
            ...day,
            stops: nextStops,
            dayConflict: nextConflict,
          };
        }),
      }));
    },
    [updateActiveTrip]
  );

  const updateStopTransitMode = useCallback(
    (dayIndex: number, visitId: string, mode: TransitMode) => {
      const MODE_LABELS: Record<TransitMode, string> = {
        walk: '步行',
        subway: '地铁',
        bus: '巴士',
        taxi: '出租车',
        train: '火车',
        flight: '飞机',
        drive: '自驾',
        transit: '地铁',
      };

      const targetDay = activeTrip.itineraryDays[dayIndex];
      const targetStopIdx = targetDay?.stops.findIndex((s) => s.visitId === visitId) ?? -1;
      const fromStop = targetStopIdx >= 0 ? targetDay?.stops[targetStopIdx] : undefined;
      const nextStop = targetStopIdx >= 0 ? targetDay?.stops[targetStopIdx + 1] : undefined;

      updateActiveTrip((t) => ({
        ...t,
        itineraryDays: t.itineraryDays.map((day, idx) => {
          if (idx !== dayIndex) return day;
          return {
            ...day,
            stops: day.stops.map((s, sIdx) => {
              if (s.visitId !== visitId) return s;
              const ns = day.stops[sIdx + 1];
              const distPx = ns
                ? Math.hypot(ns.coords.x - s.coords.x, ns.coords.y - s.coords.y)
                : 150;
              const meters = Math.max(300, Math.round(((distPx / 140) * 1000) / 50) * 50);
              const kmStr = meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${meters} m`;
              const toTitle = ns?.title ?? '下一站';

              let summary = '';
              let detail = '';
              if (mode === 'walk') {
                const mins = Math.max(4, Math.round(meters / 75));
                summary = `步行 ${mins} 分钟`;
                detail = `${kmStr} — 步行前往${toTitle}`;
              } else if (mode === 'subway' || mode === 'transit') {
                const mins = Math.max(6, Math.round(meters / 320) + 4);
                summary = `地铁 ${mins} 分钟`;
                detail = `${kmStr} · 市内地铁直达${toTitle}附近`;
              } else if (mode === 'bus') {
                const mins = Math.max(8, Math.round(meters / 220) + 4);
                summary = `巴士 ${mins} 分钟`;
                detail = `${kmStr} · 市内巴士前往${toTitle}`;
              } else if (mode === 'taxi') {
                const mins = Math.max(4, Math.round(meters / 380) + 2);
                summary = `出租车 ${mins} 分钟`;
                detail = `${kmStr} · 门到门直达${toTitle}`;
              } else if (mode === 'drive') {
                const mins = Math.max(4, Math.round(meters / 420) + 2);
                summary = `自驾 ${mins} 分钟`;
                detail = `${kmStr} · 驾车前往${toTitle}`;
              } else if (mode === 'train') {
                summary = `火车 22 分钟`;
                detail = `城际轨道 / 特急前往${toTitle}`;
              } else if (mode === 'flight') {
                summary = `飞机 1 小时 15 分钟`;
                detail = `航段衔接 · 前往${toTitle}`;
              }

              return {
                ...s,
                transitToNext: {
                  mode,
                  summary,
                  detail,
                },
              };
            }),
          };
        }),
      }));

      if (isBackendConnected && targetDay) {
        const tripIdForReq = activeTrip.id;
        void landiApi
          .updateTransitMode({
            tripId: tripIdForReq,
            dateIso: targetDay.dateIso,
            visitId,
            mode,
            fromCoords: fromStop?.geo,
            toCoords: nextStop?.geo,
          })
          .then((res) => {
            if (!res.transitLeg) return;
            setTrips((prev) =>
              prev.map((t) =>
                t.id !== tripIdForReq
                  ? t
                  : {
                      ...t,
                      itineraryDays: t.itineraryDays.map((day) =>
                        day.dateIso !== targetDay.dateIso
                          ? day
                          : {
                              ...day,
                              stops: day.stops.map((s) =>
                                s.visitId === visitId
                                  ? { ...s, transitToNext: res.transitLeg }
                                  : s
                              ),
                            }
                      ),
                    }
              )
            );
            if (res.source === 'google_routes') {
              showToast(({ t }) => t('已按 Google 实时路线更新为「{mode}」', { mode: t(MODE_LABELS[mode]) }));
            }
          })
          .catch(() => {
            // Local estimate already applied cleanly
          });
      }

      showToast(({ t }) => t('已切换为「{mode}」', { mode: t(MODE_LABELS[mode]) }));
    },
    [activeTrip.id, activeTrip.itineraryDays, showToast, updateActiveTrip]
  );

  const reorderStopInDay = useCallback(
    (dayIndex: number, visitId: string, direction: -1 | 1) => {
      updateActiveTrip((t) => ({
        ...t,
        itineraryVersion: 'draft',
        itineraryDays: t.itineraryDays.map((day, idx) => {
          if (idx !== dayIndex) return day;
          const pos = day.stops.findIndex((s) => s.visitId === visitId);
          const swapWith = pos + direction;
          if (pos < 0 || swapWith < 0 || swapWith >= day.stops.length) return day;

          const nextStops = [...day.stops];
          // Swap positions and trade times cleanly if neither is locked, or just swap order
          const a = nextStops[pos];
          const b = nextStops[swapWith];
          nextStops[pos] = b;
          nextStops[swapWith] = a;
          return { ...day, stops: nextStops };
        }),
      }));
    },
    [updateActiveTrip]
  );

  const moveStopToDay = useCallback(
    (fromDayIndex: number, visitId: string, toDayIndex: number) => {
      if (fromDayIndex === toDayIndex) return;
      const fromDay = activeTrip.itineraryDays[fromDayIndex];
      const toDay = activeTrip.itineraryDays[toDayIndex];
      const moving = fromDay?.stops.find((s) => s.visitId === visitId);
      if (!moving || !toDay) return;

      updateActiveTrip((t) => ({
        ...t,
        itineraryVersion: 'draft',
        itineraryDays: t.itineraryDays.map((day, idx) => {
          if (idx === fromDayIndex) {
            const remaining = day.stops.filter((s) => s.visitId !== visitId);
            const clearsConflict = day.dayConflict?.conflictingVisitId === visitId;
            return {
              ...day,
              areaSummary:
                remaining.length > 0
                  ? `${remaining[0].area} · ${remaining.length} 站`
                  : '当日暂无安排',
              stops: remaining,
              dayConflict: clearsConflict ? undefined : day.dayConflict,
            };
          }
          if (idx === toDayIndex) {
            const nextStops = [...day.stops, { ...moving, transitToNext: undefined }];
            return {
              ...day,
              areaSummary: `${day.areaSummary.split('·')[0].trim()} · ${nextStops.length} 站`,
              stops: nextStops,
            };
          }
          return day;
        }),
      }));

      showToast(({ t, dateLabel }) => t('已将「{name}」移至 {date}', { name: t(moving.title), date: dateLabel(toDay.dateLabel) }));
    },
    [activeTrip.itineraryDays, showToast, updateActiveTrip]
  );

  const cancelTripBooking = useCallback(
    (bookingId: string) => {
      const target = activeTrip.bookings.find((b) => b.id === bookingId);
      if (!target) return;

      updateActiveTrip((t) => {
        const nextBookings = t.bookings.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                status: 'cancelled' as const,
                verified: false,
                amountPaidJpy: 0,
              }
            : b
        );
        const paidAmount = nextBookings.reduce(
          (sum, b) => sum + (b.status === 'booked' ? (b.amountPaidJpy ?? b.amountJpy ?? 0) : 0),
          0
        );

        const nextDays = t.itineraryDays.map((day) => {
          const matchingStop = day.stops.find((s) => s.bookingId === bookingId);
          if (!matchingStop) return day;

          const isImportedOnly =
            matchingStop.visitId.startsWith('v-imp-') ||
            matchingStop.visitId.includes('imported');
          const clearsConflict = day.dayConflict?.anchorStopTitle === matchingStop.title;

          const nextStops = isImportedOnly
            ? day.stops.filter((s) => s.bookingId !== bookingId)
            : day.stops.map((s) =>
                s.bookingId === bookingId
                  ? {
                      ...s,
                      badge: '需预约',
                    }
                  : s
              );

          return {
            ...day,
            stops: nextStops,
            dayConflict: clearsConflict ? undefined : day.dayConflict,
          };
        });

        const conflictResolvedByCancel =
          bookingId === 'bk-pottery' || bookingId === 'bk-tea';

        return {
          ...t,
          bookings: nextBookings,
          itineraryDays: nextDays,
          budget: {
            ...t.budget,
            paidAmount,
          },
          conflict:
            conflictResolvedByCancel && t.conflict
              ? {
                  ...t.conflict,
                  resolvedChoiceId: bookingId === 'bk-pottery' ? 'tea' : 'pottery',
                }
              : t.conflict,
        };
      });

      setVerifyingBookingId(null);
      showToast(({ t, bookingText }) => t('已取消「{name}」的预订', { name: bookingText(target, 'title') }));
    },
    [activeTrip.bookings, showToast, updateActiveTrip]
  );

  const savePendingBooking = useCallback(
    (booking: BookingRecord) => {
      setPendingBookings((prev) => {
        const exists = prev.some((b) => b.id === booking.id);
        return exists
          ? prev.map((b) => (b.id === booking.id ? booking : b))
          : [booking, ...prev];
      });
      setVerifyingBookingId('new-list');
      showToast(({ t }) => t('已保存预订「{name}」', { name: booking.title }));
    },
    [showToast]
  );

  const removePendingBooking = useCallback(
    (bookingId: string) => {
      setPendingBookings((prev) => prev.filter((b) => b.id !== bookingId));
      showToast('已移除该预订');
    },
    [showToast]
  );

  const importNewReceipt = useCallback(
    (incoming: Omit<BookingRecord, 'id'>) => {
      if (screen === 'new-trip') {
        const newPending: BookingRecord = {
          ...incoming,
          id: `bk-pre-${Date.now()}`,
          status: 'booked',
          verified: true,
        };
        setPendingBookings((prev) => [newPending, ...prev]);
        setVerifyingBookingId('new-list');
        showToast('已添加预订，创建行程后将自动按此时间固定安排');
        return;
      }

      const parseMinutes = (timeStr: string): number | null => {
        const m = timeStr.match(/(\d{1,2}):(\d{2})/);
        if (!m) return null;
        return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
      };

      const startMatch = incoming.timeSlot.match(/(\d{1,2}:\d{2})/);
      const startTime = startMatch ? startMatch[1] : '15:30';
      const startMin = parseMinutes(startTime);
      let matchedDayLabel = '11月19日';
      let hasClash = false;

      updateActiveTrip((t) => {
        const newRec: BookingRecord = {
          ...incoming,
          id: `bk-${Date.now()}`,
          status: 'booked',
          verified: true,
        };
        const nextBookings = [newRec, ...t.bookings];
        const paidAmount = nextBookings.reduce(
          (sum, b) => sum + (b.amountPaidJpy ?? (b.verified && b.amountJpy ? b.amountJpy : 0)),
          0
        );

        // Match target day by ISO date or Chinese month/day, defaulting to Day 3 (11月19日)
        let targetDayIdx = t.itineraryDays.findIndex(
          (d) =>
            incoming.dateLabel.includes(d.dateIso) ||
            incoming.dateLabel.includes(d.dateLabel) ||
            incoming.dateLabel.includes(d.dateIso.slice(5))
        );
        if (targetDayIdx < 0) {
          targetDayIdx = Math.min(2, Math.max(0, t.itineraryDays.length - 1));
        }

        const nextDays = t.itineraryDays.map((day, idx) => {
          if (idx !== targetDayIdx) return day;
          matchedDayLabel = day.dateLabel;

          const newStop = {
            visitId: `v-imp-${Date.now()}`,
            time: startTime,
            title: newRec.title,
            area: newRec.branchName.split(/[·\s]/)[0] || '东山区',
            durationLabel: '75 分钟',
            sourceTag: 'liked' as const,
            badge: '已预订',
            description: `${newRec.branchName} · ${newRec.guests} 人 · 订单号 ${newRec.orderCode}，按此时间固定安排。`,
            photo: '/photos/wagashi.jpg',
            photoPosition: 'center 48%',
            bookingId: newRec.id,
            sourceName: `订单核对 ${newRec.orderCode}`,
            verifiedAt: '2026-12-17',
            coords: { x: 294, y: 248 },
          };

          const clash =
            startMin !== null
              ? day.stops.find((other) => {
                  const oMin = parseMinutes(other.time);
                  return oMin !== null && Math.abs(oMin - startMin) < 95;
                })
              : undefined;

          if (clash) hasClash = true;

          const mergedStops = [...day.stops, newStop].sort((a, b) => {
            const am = parseMinutes(a.time) ?? 600;
            const bm = parseMinutes(b.time) ?? 600;
            return am - bm;
          });

          return {
            ...day,
            areaSummary: `${day.areaSummary.split('·')[0].trim()} · ${mergedStops.length} 站`,
            stops: mergedStops,
            dayConflict: clash
              ? {
                  anchorStopTitle: newStop.title,
                  anchorTime: newStop.time,
                  conflictingStopTitle: clash.title,
                  conflictingVisitId: clash.visitId,
                }
              : day.dayConflict,
          };
        });

        return {
          ...t,
          bookings: nextBookings,
          itineraryDays: nextDays,
          lastScreen: 'itinerary',
          budget: {
            ...t.budget,
            paidAmount,
            unknownItemsCount: nextBookings.filter((b) => b.amountJpy === undefined).length,
          },
        };
      });

      setVerifyingBookingId(null);
      setScreenState('itinerary');
      if (hasClash) {
        showToast(({ t, dateLabel }) => t('已导入至 {date} 并锁定，时间重叠，可重新安排当天行程', { date: dateLabel(matchedDayLabel) }));
      } else {
        showToast(({ t, dateLabel }) => t('已导入并锁定至 {date} 行程', { date: dateLabel(matchedDayLabel) }));
      }
    },
    [screen, showToast, updateActiveTrip]
  );

  const saveGoogleMapsSettings = useCallback(async (googleMaps: GoogleMapsSettings) => {
    const clean = localMapsSettings(settings.googleMaps, googleMaps, isBackendConnected);
    if (isBackendConnected) {
      const pending = settingsSync.current.then(() => landiApi.syncSettings({googleMaps}));
      settingsSync.current = pending.then(() => {}, () => {});
      await pending;
    }
    setSettings(prev => ({...prev, googleMaps: clean}));
  }, [settings.googleMaps]);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    const changes = settingsPatch(settings, patch);
    const local = {...changes};
    if (local.emailCompanion) local.emailCompanion = {...local.emailCompanion, smtpPass: '', resendApiKey: ''};
    if (local.googleMaps) {
      local.googleMaps = localMapsSettings(settings.googleMaps, local.googleMaps, isBackendConnected);
    }
    if (booting) Object.assign(editedSettings.current, local);
    setSettings((prev) => ({ ...prev, ...local }));
    if (isBackendConnected) {
      // Mail authorization is server-owned; ordinary settings only accept onboarding's inbox.
      const wire = {...changes};
      if (wire.emailCompanion) wire.emailCompanion = {email: wire.emailCompanion.email} as EmailCompanionSettings;
      settingsSync.current = settingsSync.current
        .then(() => landiApi.syncSettings(wire))
        .then(() => {})
        .catch(() => showToast('暂时无法同步，已保留本地选择'));
    }
  }, [settings, booting, showToast]);

  const onboardingOpen = onboardingReplay || (!booting && !settings.onboardingCompleted);

  const openOnboarding = useCallback(() => {
    setMenuOpen(false);
    setOnboardingReplay(true);
  }, []);

  const completeOnboarding = useCallback(
    (setup?: { mapsKey?: string; inbox?: string }) => {
      const patch: Partial<UserSettings> = { onboardingCompleted: true };
      const nextMapsKey = setup?.mapsKey?.trim();
      if (nextMapsKey && nextMapsKey !== settings.googleMaps.apiKey) {
        patch.googleMaps = {
          ...settings.googleMaps,
          apiKey: nextMapsKey,
          connected: false,
        };
      }
      const nextInbox = setup?.inbox?.trim();
      if (nextInbox !== undefined && nextInbox !== settings.emailCompanion.email) {
        patch.emailCompanion = {
          ...settings.emailCompanion,
          email: nextInbox,
          verified: false,
          enabled: false,
        };
      }
      setOnboardingReplay(false);
      updateSettings(patch);
    },
    [settings.googleMaps, settings.emailCompanion, updateSettings]
  );

  const value: AppContextValue = {
    trips,
    activeTrip,
    screen,
    settings,
    menuOpen,
    onboardingOpen,
    detailCardId,
    verifyingBookingId,
    pendingBookings,
    i18n,
    toastMessage: typeof toastMessage === 'function' ? toastMessage(i18n)
      : toastMessage && i18n.t(toastMessage),
    exploreJob,
    ...places,
    planJob,
    setScreen,
    setMenuOpen,
    openOnboarding,
    completeOnboarding,
    openDetail: setDetailCardId,
    openOrderVerify: setVerifyingBookingId,
    showToast,
    switchTrip,
    deleteTrip,
    startNewTripFlow,
    submitNewTrip,
    resetDemo,
    setActiveCategory,
    setActiveCardIndex,
    setCardSelection,
    undoLastSelection,
    pendingCondition,
    loadingMore: batches[batchKey] === 'loading',
    moreError: batches[batchKey] === 'error',
    refreshActiveCategoryBatch,
    goNextCategory,
    beginPlanning,
    resolveConflictUnbooked,
    saveDraftAndToast,
    confirmActiveItinerary,
    replaceStopWithAlternative,
    addStopToDay,
    removeItineraryStop,
    updateStopTime,
    updateStopTransitMode,
    reorderStopInDay,
    moveStopToDay,
    replanSingleDay,
    dismissDayConflict,
    togglePrepItem,
    saveVerifiedBooking,
    cancelTripBooking,
    importNewReceipt,
    savePendingBooking,
    removePendingBooking,
    updateSettings,
    applyMailStatus,
    saveGoogleMapsSettings,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
