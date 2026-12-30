import { useCallback, useEffect, useRef, useState } from 'react';
import { currentDiscovery, switchDeck, withPlacePhotos, withPlaces } from '../data/discovery';
import { landiApi } from '../services/api';
import type { DiscoveryRequest } from '../services/api';
import type { ScreenId, Trip, UserSettings } from '../types/landi';

type Update = (fn: (trip: Trip) => Trip) => void;
type Activity = { loading?: boolean; error?: string; photos?: 'loading' | 'error' | 'cooldown'; retryAt?: number };

export function discoveryRequest(trip: Trip, locale: UserSettings['locale'] = 'en'): DiscoveryRequest {
  return { locale, tripId: trip.id, destination: trip.condition.destination, revision: trip.condition.revision };
}

export function usePlaceDiscovery(trip: Trip, screen: ScreenId, update: Update, autoId?: string, locale: UserSettings['locale'] = 'en') {
  const key = JSON.stringify([trip.id, trip.condition.destination, trip.condition.revision, locale]);
  const activeKey = useRef(key);
  activeKey.current = key;
  const [states, setStates] = useState<Record<string, Activity>>({});
  const status = states[key] ?? {};
  const started = useRef(new Set<string>());
  const running = useRef(new Set<string>());
  const storedDiscovery = currentDiscovery(trip);
  const discovery = storedDiscovery?.locale === locale ? storedDiscovery : undefined;
  const browsing = screen === 'explore-coverflow' || screen === 'explore-grid' || screen === 'entrance-stack';
  const waiting = useRef(false);
  waiting.current = screen === 'ai-waiting' && autoId === trip.id;
  const mark = useCallback((patch: Activity) => {
    setStates((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  }, [key]);

  const loadPlaces = useCallback(async (auto = false) => {
    if (running.current.has(key)) return;
    if (discovery) {
      update(switchDeck);
      return;
    }
    started.current.add(key);
    running.current.add(key);
    mark({ loading: true, error: undefined });
    try {
      const page = await landiApi.discoverPlaces(discoveryRequest(trip, locale));
      if (activeKey.current !== key) return;
      if (!page.cards.length) throw new Error('暂无当地资料');
      // A user who already entered the local deck keeps control of the switch.
      const show = !auto || waiting.current || storedDiscovery?.mode === 'places';
      update((latest) => latest.condition.destination === trip.condition.destination &&
        latest.condition.revision === trip.condition.revision ? withPlaces(latest, page, show) : latest);
      mark({ loading: false });
    } catch (error) {
      if (activeKey.current !== key) return;
      const code = (error as { code?: string })?.code;
      mark({ loading: false, error: code === 'ambiguous' || code === 'not_found'
        ? '地名待确认，请补充国家或地区' : '暂未取得当地资料' });
    } finally {
      running.current.delete(key);
      mark({ loading: false });
    }
  }, [discovery, key, mark, trip, update, locale, storedDiscovery?.mode]);

  const localeRefresh = browsing && storedDiscovery && !discovery;
  const starting = autoId === trip.id && !discovery && !started.current.has(key);
  useEffect(() => { started.current.clear(); }, [key]);
  useEffect(() => {
    if (((autoId === trip.id && !discovery) || localeRefresh) && !started.current.has(key)) void loadPlaces(true);
  }, [key, autoId, trip.id, discovery, localeRefresh, loadPlaces]);

  useEffect(() => {
    if (status.photos !== 'cooldown' || !status.retryAt || !browsing) return;
    const timer = window.setTimeout(() => mark({ photos: undefined }), Math.max(0, status.retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [mark, status.photos, status.retryAt, browsing]);

  // Photos are requested in bounded batches, with the visible category first.
  // No request is keyed by scroll position and no metadata is guessed from titles.
  useEffect(() => {
    if (!discovery || (!browsing && !waiting.current) || status.photos || running.current.has(key)) return;
    const idsInDeck = new Set(discovery.cardIds);
    const pending = trip.cards.filter((card) => card.photoPending &&
      (discovery.cardIds ? idsInDeck.has(card.id) : card.id.startsWith('osm-')));
    if (!pending.length) return;
    const ids = pending.sort((a, b) => Number(b.category === trip.activeCategory) - Number(a.category === trip.activeCategory))
      .slice(0, 20).map((card) => card.id);
    running.current.add(key);
    mark({ photos: 'loading' });
    void landiApi.discoverPlaces({ ...discoveryRequest(trip, locale), photoIds: ids }).then(({ cards }) => {
      if (activeKey.current !== key) { running.current.delete(key); mark({ photos: undefined }); return; }
      update((latest) => latest.condition.revision === trip.condition.revision &&
        latest.condition.destination === trip.condition.destination ? withPlacePhotos(latest, ids, cards) : latest);
      running.current.delete(key);
      mark({ photos: undefined, retryAt: undefined });
    }).catch((error) => {
      running.current.delete(key);
      if (activeKey.current !== key) { mark({ photos: undefined }); return; }
      // Respect provider backoff. Only retry the interrupted batch once.
      const retryAt = Number(error?.retryAt);
      if (retryAt > Date.now() && !status.retryAt) mark({ photos: 'cooldown', retryAt });
      else mark({ photos: 'error' });
    });
  }, [trip, key, browsing, discovery, status.photos, status.retryAt, mark, update, locale]);

  return {
    searchingPlaces: Boolean(status.loading || starting),
    placeError: status.error,
    photoStatus: status.photos,
    retryPlacePhotos: () => mark({ photos: undefined, retryAt: undefined }),
    togglePlaces: () => { if (discovery) update(switchDeck); else void loadPlaces(); },
  };
}
