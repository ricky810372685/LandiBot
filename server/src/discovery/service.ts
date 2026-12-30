import { normalizeLocale, type Locale } from './locale.ts';
import { firstSizes, MORE_COUNT } from '../../../web/src/data/exploreCatalog.ts';
import type { CategoryId, ExploreCard } from '../types.ts';
import { resolveCity, findPlaces, type PlaceCandidate } from './places.ts';
import { enrichPhotos } from './photos.ts';
import type { GetJson } from './transport.ts';

export interface DiscoveryQuery {
  locale?: Locale;
  category?: CategoryId;
  excludeCardIds?: string[];
  photoIds?: string[];
}

interface Pool {
  places: PlaceCandidate[];
  resolved: Map<string, ExploreCard>;
  pending: Map<string, Promise<ExploreCard[]>>;
}

const categories = Object.keys(firstSizes) as CategoryId[];
const ttl = 6 * 60 * 60 * 1000;

// Only public place data is shared between trips. Cursors, favorites, order,
// dates and bookings remain inside their own trip.
export class DiscoveryService {
  private readonly cache = new Map<string, { expires: number; pool: Promise<Pool> }>();
  private readonly get: GetJson;

  constructor(get: GetJson) { this.get = get; }

  private pool(destination: string, locale: Locale): Promise<Pool> {
    const key = JSON.stringify([destination.normalize('NFKC').trim().toLowerCase(), locale]);
    const cached = this.cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.pool;
    if (this.cache.size >= 16) this.cache.delete(this.cache.keys().next().value!);
    const pool = resolveCity(destination, this.get, locale).then((city) => findPlaces(city, this.get, locale))
      .then((places) => {
        if (!places.length) throw new Error('No local places');
        return { places, resolved: new Map<string, ExploreCard>(), pending: new Map<string, Promise<ExploreCard[]>>() };
      });
    this.cache.set(key, { expires: Date.now() + ttl, pool });
    void pool.catch(() => { if (this.cache.get(key)?.pool === pool) this.cache.delete(key); });
    return pool;
  }

  private async photos(pool: Pool, ids: string[], locale: Locale) {
    const wanted = new Set(ids);
    const candidates = pool.places.filter((p) => wanted.has(p.card.id) && !pool.resolved.has(p.card.id));
    if (candidates.length) {
      const key = candidates.map((p) => p.card.id).join(',');
      let job = pool.pending.get(key);
      if (!job) {
        job = enrichPhotos(candidates, this.get, locale);
        pool.pending.set(key, job);
      }
      try {
        for (const card of await job) pool.resolved.set(card.id, { ...card, photoPending: false });
      } finally {
        pool.pending.delete(key);
      }
    }
    // Missing entities (e.g. after upstream data changed) stop waiting too.
    return ids.flatMap((id) => pool.resolved.get(id) ?? []);
  }

  async query(destination: string, request: DiscoveryQuery) {
    const locale = normalizeLocale(request.locale);
    const pool = await this.pool(destination, locale);
    const remaining: Partial<Record<CategoryId, number>> = {};
    if (request.photoIds) return { cards: await this.photos(pool, request.photoIds, locale), remaining, locale };

    const excluded = new Set(request.excludeCardIds);
    const cards: ExploreCard[] = [];
    for (const category of request.category ? [request.category] : categories) {
      const candidates = pool.places.filter((p) => p.card.category === category && !excluded.has(p.card.id));
      const count = request.category ? MORE_COUNT : firstSizes[category];
      remaining[category] = Math.max(0, candidates.length - count);
      for (const p of candidates.slice(0, count)) {
        cards.push(pool.resolved.get(p.card.id) ?? { ...p.card, photoPending: !!(p.wikidata || p.image) });
      }
    }
    return { cards, remaining, locale };
  }
}
