import type { CategoryId, ExploreCard, SavedTraceItem, SelectionStatus } from '../types/landi.ts';
import { kyotoIdeas } from './kyotoIdeas.ts';
import { photoCredits } from './photoCredits.ts';
import { cityHighlights } from './cityHighlights.ts';
import { travelIdeas } from './travelIdeas.ts';

export const MORE_COUNT = 4;

export const firstSizes = {
  sights: 15, food: 15, sweets: 8, experiences: 10, events: 3, shopping: 8, stays: 6,
};
const categories = Object.keys(firstSizes) as CategoryId[];

export function isKyotoDestination(destination: string) {
  return /^(京都市?|kyoto)(?:\s*[，,·]\s*(日本|京都府|japan|jp))?$/i.test(destination.trim());
}

// These local images illustrate the actual subject of the card. Other legacy
// placeholders (e.g. a pottery class on a restaurant card) must not leak through.
const matchingImages = new Set([
  'sight-moss-temple', 'sight-evening-pond', 'food-morning-deli',
  'sweets-seasonal-wagashi', 'sweets-matcha-room',
  'exp-market', 'exp-moss-walk', 'exp-wagashi', 'exp-pottery', 'exp-tea',
  'exp-indigo', 'exp-evening-garden', 'exp-woodblock', 'event-autumn-illumination',
  'shop-woodblock-paper', 'shop-indigo-linen', 'shop-alt-ceramics',
]);

function prepareKyotoCard(card: ExploreCard): ExploreCard {
  const hasCredit = Object.hasOwn(photoCredits, card.id);
  const isTheme = ['food', 'sweets', 'shopping', 'stays'].includes(card.category);
  return {
    ...card,
    kind: isTheme ? 'experience' : card.kind,
    photo: hasCredit ? `/photos/kyoto/${card.id}.webp` : matchingImages.has(card.id) ? card.photo : null,
    photoPosition: hasCredit ? 'center' : card.photoPosition,
    story: card.story || card.shortDesc,
    ...(card.id === 'shop-vintage-books' && {
      availabilityNote: '照片为古书选物示意，店铺与库存待确认',
    }),
    ...(card.category === 'events' && {
      availabilityNote: '活动日期与名额待确认，请以主办方当期公告为准',
      bookingBadge: '日期待确认',
    }),
  };
}

export function appendCards(current: ExploreCard[], candidates: ExploreCard[]): ExploreCard[] {
  const ids = new Set(current.map((c) => c.id));
  const places = new Set(current.map((c) => c.placeId).filter(Boolean));
  const added = candidates.filter((card) => {
    if (ids.has(card.id) || (card.placeId && places.has(card.placeId))) return false;
    ids.add(card.id);
    if (card.placeId) places.add(card.placeId);
    return true;
  });
  return added.length ? [...current, ...added] : current;
}

interface ExploreState {
  condition: { destination: string; revision: number };
  discovery?: import('./discovery.ts').PlaceDiscovery;
  bookings?: { cardId?: string; status: string }[];
  cards: ExploreCard[];
  selections: Record<string, SelectionStatus>;
  savedTrace: SavedTraceItem[];
  activeCardIndexByCategory: Record<CategoryId, number>;
}

export function createExploreCatalog(seed: ExploreCard[]) {
  const kyoto = [...seed, ...kyotoIdeas].map(prepareKyotoCard);
  const byId = new Map(kyoto.map((card) => [card.id, card]));

  function pool(destination: string) {
    return isKyotoDestination(destination) ? kyoto : [...cityHighlights(destination), ...travelIdeas(destination)];
  }

  function first(destination: string, cards = pool(destination)) {
    const local = isKyotoDestination(destination);
    return categories.flatMap((category) => {
      const items = cards.filter((card) => card.category === category);
      const count = local ? firstSizes[category] : Math.min(firstSizes[category], Math.ceil(items.length * 0.75));
      return items.slice(0, count);
    });
  }

  function remaining(destination: string, category: CategoryId, excludeCardIds: string[]) {
    const excluded = new Set(excludeCardIds);
    return pool(destination).filter((card) => card.category === category && !excluded.has(card.id));
  }

  // Keep historical cards addressable in saved items, even for legacy trips
  // which inherited a different city's entire demo deck.
  function visible(trip: Pick<ExploreState, 'cards' | 'condition' | 'discovery'>, category: CategoryId) {
    const local = isKyotoDestination(trip.condition.destination);
    const live = trip.discovery?.mode === 'places' && trip.discovery.revision === trip.condition.revision &&
      trip.discovery.destination === trip.condition.destination;
    const ids = live && trip.discovery?.cardIds ? new Set(trip.discovery.cardIds) : undefined;
    return trip.cards.filter((c) => c.category === category && (live
      ? (ids?.has(c.id) ?? c.id.startsWith('osm-')) : !c.id.startsWith('osm-') && (local || !byId.has(c.id))));
  }

  function hydrate<T extends ExploreState>(trip: T): T {
    const destination = trip.condition.destination;
    const local = isKyotoDestination(destination);
    const options = pool(destination);
    const catalog = local ? byId : new Map(options.map((card) => [card.id, card]));
    const originals = trip.cards.map((c) => {
      const known = catalog.get(c.id);
      if (!known || c.placeId || c.geo || (c.photo && !c.photo.startsWith('/photos/'))) return c;
      // Older drafts copied the demo lodging receipt, even with no bookings.
      const legacyReceipt = c.id === 'stay-higashiyama-machiya' && c.sourceName === '预订确认函 #KY-1102';
      return { ...known, ...(legacyReceipt ? {} : c), category: known.category, kind: known.kind, photo: known.photo,
        photoPosition: known.photoPosition, story: c.story || known.story,
        availabilityNote: known.availabilityNote,
        bookingBadge: trip.bookings?.some((b) => b.cardId === c.id && b.status === 'booked')
          ? '已预订' : known.bookingBadge };
    });
    // The old "换一批" replaced an entire category. Recover previously selected
    // cards from the catalog without moving the cards still in the user's deck.
    const refs = [...Object.keys(trip.selections), ...trip.savedTrace.map((s) => s.cardId)];
    const restored = refs.map((id) => catalog.get(id)).filter((c): c is ExploreCard => !!c);
    const cards = appendCards(originals, [...first(destination, options), ...restored]);
    const positions = { ...trip.activeCardIndexByCategory };
    for (const cat of categories) {
      const length = visible({ condition: trip.condition, discovery: trip.discovery, cards }, cat).length;
      positions[cat] = Math.max(0, Math.min(positions[cat] || 0, length - 1));
    }
    const cardMap = new Map(cards.map((c) => [c.id, c]));
    const savedTrace = trip.savedTrace.map((item) => {
      const card = cardMap.get(item.cardId);
      return card ? { ...item, photo: card.photo } : item;
    });
    return { ...trip, cards, activeCardIndexByCategory: positions, savedTrace };
  }

  return { first, remaining, visible, hydrate };
}
