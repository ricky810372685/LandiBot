import type { Locale } from '../i18n/locale.ts';
import type { CategoryId, ExploreCard, Trip } from '../types/landi.ts';
import { appendCards } from './exploreCatalog.ts';

export interface DiscoveryPage {
  locale?: Locale;
  cards: ExploreCard[];
  remaining: Partial<Record<CategoryId, number>>;
}

export interface PlaceDiscovery {
  locale?: Locale;
  destination: string;
  revision: number;
  // Older cards remain addressable by saved choices, outside the active deck.
  cardIds?: string[];
  mode: 'local' | 'places';
  remaining: DiscoveryPage['remaining'];
  otherIndexes: Record<CategoryId, number>;
}

type Scope = Pick<Trip, 'condition' | 'discovery'>;

export function currentDiscovery(trip: Scope) {
  const d = trip.discovery;
  return d && d.destination === trip.condition.destination && d.revision === trip.condition.revision ? d : undefined;
}

export function switchDeck(trip: Trip): Trip {
  const discovery = currentDiscovery(trip);
  if (!discovery) return trip;
  return { ...trip, activeCardIndexByCategory: discovery.otherIndexes,
    discovery: { ...discovery, mode: discovery.mode === 'places' ? 'local' : 'places',
      otherIndexes: trip.activeCardIndexByCategory } };
}

export function withPlaces(trip: Trip, page: DiscoveryPage, show: boolean): Trip {
  const indexes = { ...trip.activeCardIndexByCategory };
  for (const key of Object.keys(indexes) as CategoryId[]) indexes[key] = 0;
  const ids = new Set(page.cards.map((card) => card.id));
  const updated: Trip = {
    ...trip,
    cards: appendCards(trip.cards.filter((c) => !ids.has(c.id)), page.cards),
    discovery: { locale: page.locale, destination: trip.condition.destination, revision: trip.condition.revision,
      cardIds: [...ids],
      mode: 'local', remaining: page.remaining, otherIndexes: indexes },
  };
  if (!show) return updated;
  const activeCategory = page.cards.some((card) => card.category === trip.activeCategory)
    ? trip.activeCategory : page.cards[0]?.category ?? trip.activeCategory;
  return switchDeck({ ...updated, activeCategory });
}

// A photo response may arrive after a selection, a category switch or an
// itinerary edit. Patch just the matching entities, never restore a snapshot.
export function withPlacePhotos(trip: Trip, ids: string[], updates: ExploreCard[]): Trip {
  const requested = new Set(ids);
  const byId = new Map(updates.map((card) => [card.id, card]));
  const cards = trip.cards.map((card) => {
    if (!requested.has(card.id) || !card.photoPending) return card;
    const update = byId.get(card.id);
    if (!update || update.placeId !== card.placeId) return { ...card, photoPending: false };
    return { ...card, title: update.title, subtitle: update.subtitle, story: update.story,
      photo: update.photo, photoCredit: update.photoCredit, photoPending: false };
  });
  const savedTrace = trip.savedTrace.map((entry) => {
    const card = byId.get(entry.cardId);
    return card ? { ...entry, photo: card.photo, title: card.title } : entry;
  });
  const itineraryDays = trip.itineraryDays.map((day) => ({ ...day, stops: day.stops.map((stop) => {
    const card = stop.cardId && byId.get(stop.cardId);
    return card && !stop.photo ? { ...stop, photo: card.photo } : stop;
  }) }));
  return { ...trip, cards, savedTrace, itineraryDays, coverPhoto: trip.coverPhoto ||
    cards.find((card) => card.category === 'sights' && card.photo)?.photo || '' };
}
