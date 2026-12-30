import test from 'node:test';
import assert from 'node:assert/strict';
import { createLandiServer } from '../index.ts';
import { DiscoveryService } from './service.ts';
import { RateLimited, type GetJson } from './transport.ts';
import { createInitialTrips, exploreCatalog } from '../../../web/src/data/mockTrips.ts';
import { currentDiscovery, switchDeck, withPlacePhotos, withPlaces } from '../../../web/src/data/discovery.ts';

const localPlaces = (count = 25) => ({
  elements: Array.from({ length: count }, (_, i) => ({
    type: 'node', id: i + 1, lat: 44.2 + i * .0002, lon: 2.1,
    tags: { name: `Gallery ${i}`, tourism: 'gallery', wikidata: `Q${i + 1}` },
  })),
});
const locate = { results: [{ name: 'Exampleville', country_code: 'FR', country: 'France', latitude: 44.2, longitude: 2.1 }] };

test('coalesces same-city queries and paginates the provider without counting preference cards', async () => {
  const calls: string[] = [];
  const service = new DiscoveryService(async (url) => {
    calls.push(url.host);
    return url.host === 'overpass-api.de' ? localPlaces() : locate;
  });
  const [first, parallel] = await Promise.all([service.query('Exampleville', {}), service.query('Exampleville', {})]);
  assert.deepEqual(first, parallel);
  assert.equal(first.cards.length, 15);
  assert.equal(first.remaining.sights, 10);
  assert.ok(first.cards.every((c) => c.photoPending && !c.photo));
  assert.equal(first.remaining.food, 0);
  const seen = new Set(first.cards.map((card) => card.id));
  for (const expected of [4, 4, 2, 0]) {
    const next = await service.query('Exampleville', { category: 'sights', excludeCardIds: [...seen] });
    assert.equal(next.cards.length, expected);
    next.cards.forEach((card) => { assert.ok(!seen.has(card.id)); seen.add(card.id); });
    assert.equal(next.remaining.sights, 25 - seen.size);
  }
  assert.equal(calls.length, 2);
  assert.equal(seen.size, 25);
});

test('a failed lookup and failed image batch can be retried independently', async () => {
  let locations = 0, images = 0;
  const service = new DiscoveryService(async (url) => {
    if (url.host === 'geocoding-api.open-meteo.com') {
      if (!locations++) throw new Error('offline');
      return locate;
    }
    if (url.host === 'overpass-api.de') return localPlaces();
    if (!images++) throw new Error('throttled');
    return { entities: {} };
  });
  await assert.rejects(service.query('Exampleville', {}), /offline/);
  const first = await service.query('Exampleville', {});
  const photoIds = [first.cards[0].id];
  await assert.rejects(service.query('Exampleville', { photoIds }), /throttled/);
  const { cards } = await service.query('Exampleville', { photoIds });
  assert.equal(cards[0].photoPending, false);
  assert.equal(cards[0].photo, null);
  await service.query('Exampleville', { photoIds });
  assert.equal(images, 2);
  assert.equal(locations, 2);
});

test('photos, saved choices and positions survive switching decks and SQLite rehydration', async (t) => {
  const { db } = createLandiServer({ dbPath: ':memory:', mahProjectRoot: '' });
  t.after(() => db.close());
  const service = new DiscoveryService(async (url) => url.host === 'overpass-api.de' ? localPlaces() : locate);
  const initial = createInitialTrips()[0];
  const trip = withPlaces(initial, await service.query('Exampleville', {}), true);
  const places = exploreCatalog.visible(trip, 'sights');
  assert.equal(places.length, 15);
  assert.ok(places.every((c) => c.placeId && c.geo));
  const card = places[12];
  trip.selections[card.id] = 'liked';
  trip.savedTrace.push({ cardId: card.id, title: card.title, category: 'sights', status: 'alternative', photo: null });
  trip.activeCardIndexByCategory.sights = 12;
  const back = switchDeck(trip);
  assert.equal(back.activeCardIndexByCategory.sights, initial.activeCardIndexByCategory.sights);
  assert.ok(!exploreCatalog.visible(back, 'sights').some((c) => c.id === card.id));
  const patched = withPlacePhotos(back, [card.id], [{ ...card, title: '地点名称', photo: 'https://example.org/pic.jpg' }]);
  db.saveTrip(switchDeck(patched));
  const saved = db.getTrip(trip.id)!;
  assert.equal(saved.activeCardIndexByCategory.sights, 12);
  assert.equal(saved.selections[card.id], 'liked');
  assert.equal(saved.savedTrace.find((entry) => entry.cardId === card.id)?.photo, 'https://example.org/pic.jpg');
  assert.equal(exploreCatalog.visible(saved, 'sights')[12].title, '地点名称');
  trip.condition = { ...trip.condition, revision: trip.condition.revision + 1 };
  assert.equal(currentDiscovery(trip), undefined);
  assert.ok(!exploreCatalog.visible(trip, 'sights').some((c) => c.id === card.id));
  const newCity = withPlaces(trip, { cards: [{ ...card, id: 'osm-node-777', placeId: 'osm:node:777' }], remaining: {} }, true);
  assert.deepEqual(exploreCatalog.visible(newCity, 'sights').map((c) => c.id), ['osm-node-777']);
  assert.ok(newCity.cards.some((c) => c.id === card.id), 'previously saved cards retain their detail');
});

test('HTTP discovery uses only the stored destination and refuses stale responses', async (t) => {
  let release!: () => void, ready!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const started = new Promise<void>((resolve) => { ready = resolve; });
  const calls: URL[] = [];
  const discoveryGet: GetJson = async (url) => {
    calls.push(url);
    if (url.host === 'overpass-api.de') { ready(); await gate; return localPlaces(); }
    if (url.host === 'www.wikidata.org') throw new RateLimited(Date.now() + 20_000);
    return locate;
  };
  const { server, db } = createLandiServer({ dbPath: ':memory:', mahProjectRoot: '', discoveryGet });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { release(); server.close(); db.close(); });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const trip = db.getTrip('kyoto-2026')!;
  trip.condition.destination = 'Exampleville';
  db.saveTrip(trip);
  const post = (body: object) => fetch(`http://127.0.0.1:${address.port}/api/v1/trips/${trip.id}/cards/discover`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ revision: 1, destination: 'Not this one', ...body }),
  });
  assert.equal((await post({ category: 'invalid' })).status, 400);
  assert.equal((await post({ photoIds: Array(21).fill('x') })).status, 400);
  assert.equal((await post({ revision: 2 })).status, 409);
  assert.equal(calls.length, 0);
  const pending = post({});
  await started;
  trip.condition.revision = 2;
  db.saveTrip(trip);
  release();
  assert.equal((await pending).status, 409);
  assert.equal(calls[0].searchParams.get('name'), 'Exampleville');
  assert.ok(!calls[0].href.includes('Not+this'));
  const response = await post({ revision: 2 });
  assert.equal(response.status, 200);
  const result = await response.json() as { cards: unknown[] };
  assert.equal(result.cards.length, 15);
  const limited = await post({ revision: 2, photoIds: ['osm-node-1'] });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('Retry-After')) > 0);
});

test('locale-specific first fetch and enrichment caches cannot leak Chinese text into English requests', async () => {
  const calls: URL[] = [];
  const service = new DiscoveryService(async url => {
    calls.push(url);
    if (url.host === 'geocoding-api.open-meteo.com') return locate;
    if (url.host === 'overpass-api.de') return { elements: [{ type: 'node', id: 1, lat: 44.2, lon: 2.1,
      tags: { name: '原名', 'name:en': 'English Gallery', 'name:zh': '中文画廊', tourism: 'gallery', wikidata: 'Q123' } }] };
    return { entities: { Q123: { labels: { en: { value: 'Enriched English Gallery' }, zh: { value: '中文丰富标题' } },
      descriptions: { en: { value: 'An English description' }, zh: { value: '中文描述' } } } } };
  });
  const [chinese, english] = await Promise.all([
    service.query('Exampleville', { locale: 'zh-CN' }), service.query('Exampleville', { locale: 'en' }),
  ]);
  assert.equal(chinese.cards[0].title, '中文画廊');
  assert.equal(english.cards[0].title, 'English Gallery');
  const photoIds = [english.cards[0].id];
  const zhPhotos = await service.query('Exampleville', { locale: 'zh-CN', photoIds });
  assert.equal(zhPhotos.cards[0].title, '中文丰富标题');
  const enPhotos = await service.query('Exampleville', { locale: 'en', photoIds });
  assert.equal(enPhotos.cards[0].title, 'Enriched English Gallery');
  assert.doesNotMatch(enPhotos.cards[0].subtitle + enPhotos.cards[0].story, /[一-龥]/);
  assert.equal(calls.filter(url => url.host === 'overpass-api.de').length, 2);
  assert.deepEqual(calls.filter(url => url.host === 'www.wikidata.org').map(url => url.searchParams.get('languages')), ['zh-hans|zh-cn|zh|en', 'en']);
  const before = calls.length;
  assert.deepEqual(await service.query('Exampleville', { photoIds }), enPhotos);
  assert.equal(calls.length, before);
});
