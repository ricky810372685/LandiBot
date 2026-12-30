import test from 'node:test';
import assert from 'node:assert/strict';
import { DestinationResolutionError, findPlaces, resolveCity, type City } from './places.ts';

const city: City = { name: 'Example City', country: 'France', countryCode: 'FR', lat: 48.85, lng: 2.35, sourceUrl: 'https://www.geonames.org/1' };
const record = (name: string, country_code: string, population: number, latitude = 48.85) => ({
  name, country_code, country: country_code === 'FR' ? '法国' : '美国', population, latitude,
  longitude: 2.35, id: 1, timezone: 'Europe/Paris', admin1: country_code === 'FR' ? 'Île-de-France' : 'Texas',
});

test('geocoding retains Chinese region qualifiers and rejects a mismatched country', async () => {
  let request!: URL;
  const get = async (url: URL) => {
    request = url;
    return { results: [record('巴黎', 'FR', 2_000_000), record('巴黎', 'US', 25_000, 33.6)] };
  };
  assert.equal((await resolveCity('巴黎，法国', get, 'zh-CN')).countryCode, 'FR');
  assert.equal(request.searchParams.get('name'), '巴黎');
  assert.equal(request.searchParams.get('countryCode'), 'FR');
  assert.equal(request.searchParams.get('language'), 'zh');
  await assert.rejects(resolveCity('Paris, US', async () => ({ results: [record('Paris', 'FR', 2_000_000)] })),
    (error) => error instanceof DestinationResolutionError && ['not_found', 'ambiguous'].includes(error.code));
});

test('unqualified competing cities require disambiguation while a clear large city resolves', async () => {
  const paris = await resolveCity('Paris', async () => ({ results: [record('Paris', 'FR', 2_000_000), record('Paris', 'US', 25_000, 33.6)] }));
  assert.equal(paris.countryCode, 'FR');
  await assert.rejects(resolveCity('Example', async () => ({ results: [record('Example', 'FR', 60_000), record('Example', 'US', 55_000, 33.6)] })),
    (error) => error instanceof DestinationResolutionError && error.code === 'ambiguous' && error.candidates.length === 2);
  await assert.rejects(resolveCity('Unknown', async () => ({ results: [] })),
    (error) => error instanceof DestinationResolutionError && error.code === 'not_found');
});

test('Chinese names fall back to exact catalog aliases with country restrictions intact', async () => {
  const cases = [
    ['东京，日本', 'TOKYO', 'JP', 'Tokyo', 35.68, 139.69],
    ['纽约，美国', 'new york', 'US', 'New York', 40.71, -74],
    ['巴厘岛，印尼', 'BALI', 'ID', 'Bali', -8.33, 115],
  ] as const;
  for (const [input, fallback, code, name, lat, lng] of cases) {
    const requests: URL[] = [];
    const result = await resolveCity(input, async (url) => {
      requests.push(url);
      assert.equal(url.searchParams.get('countryCode'), code);
      return url.searchParams.get('name') === fallback
        ? { results: [{ name, country_code: code, country: code, latitude: lat, longitude: lng, population: 2_000_000 }] }
        : { results: [record(input.split('，')[0], 'CN', 30_000)] };
    });
    assert.equal(result.countryCode, code);
    assert.equal(result.lat, lat);
    assert.equal(requests.length, 2);
    assert.equal(requests[1].searchParams.get('name'), fallback);
  }
});

test('nearby spelling matches cannot replace an exact destination and province hints survive fallback', async () => {
  await assert.rejects(resolveCity('Bali, Indonesia', async () => ({ results: [{ name: 'Balikpapan', country_code: 'ID', latitude: -1.26, longitude: 116.82 }] })),
    (error) => error instanceof DestinationResolutionError && error.code === 'not_found');
  const texas = await resolveCity('Paris, Texas', async (url) => {
    assert.equal(url.searchParams.get('name'), 'Paris, Texas');
    return { results: [record('Paris', 'US', 25_000, 33.66)] };
  });
  assert.equal(texas.admin1, 'Texas');
  await assert.rejects(resolveCity('Paris, California', async () => ({ results: [record('Paris', 'US', 25_000, 33.66)] })),
    (error) => error instanceof DestinationResolutionError && error.code === 'not_found');
});

test('a code shared by a country and state requires an expanded qualifier unless a country is explicit', async () => {
  const california = { ...record('Paris', 'US', 30_000), admin1: 'California' };
  await assert.rejects(resolveCity('Paris, CA', async () => ({ results: [california] })),
    (error) => error instanceof DestinationResolutionError && error.code === 'ambiguous');
  const result = await resolveCity('Paris, CA, US', async (url) => {
    assert.equal(url.searchParams.get('name'), 'Paris, CA');
    assert.equal(url.searchParams.get('countryCode'), 'US');
    return { results: [california] };
  });
  assert.equal(result.admin1, 'California');
});

test('one query yields six real place categories with source identity and no fabricated events', async () => {
  const elements = [
    { type: 'node', id: 1, lat: 48.851, lon: 2.351, tags: { name: 'Museum', tourism: 'museum', wikidata: 'Q123', wikimedia_commons: 'File:Matched.jpg' } },
    { type: 'way', id: 2, center: { lat: 48.85101, lon: 2.35101 }, tags: { name: 'Museum', tourism: 'museum', wikidata: 'Q123' } },
    { type: 'node', id: 3, lat: 48.852, lon: 2.352, tags: { name: 'Restaurant', amenity: 'restaurant', cuisine: 'french', 'addr:street': 'Rue A' } },
    { type: 'node', id: 4, lat: 48.853, lon: 2.353, tags: { name: 'Cafe', amenity: 'cafe', image: 'https://unrelated.example/photo.jpg' } },
    { type: 'node', id: 5, lat: 48.854, lon: 2.354, tags: { name: 'Theatre', amenity: 'theatre' } },
    { type: 'node', id: 6, lat: 48.855, lon: 2.355, tags: { name: 'Books', shop: 'books' } },
    { type: 'node', id: 7, lat: 48.856, lon: 2.356, tags: { name: 'Hotel', tourism: 'hotel', stars: '4' } },
    { type: 'node', id: 8, lat: 18, lon: 2.35, tags: { name: 'Other City', tourism: 'museum' } },
    { type: 'node', id: 9, lat: 48.855, lon: 2.355, tags: { name: 'Private Gallery', tourism: 'gallery', access: 'private' } },
    { type: 'node', id: 10, lat: 48.851, lon: 2.351, tags: { name: 'Festival', event: 'festival' } },
  ];
  let requests = 0;
  const results = await findPlaces(city, async (url) => {
    requests++;
    assert.equal(url.host, 'overpass-api.de');
    assert.match(url.searchParams.get('data')!, /out center/);
    return { elements };
  });
  assert.equal(requests, 1);
  assert.equal(results.length, 6);
  assert.deepEqual(new Set(results.map(({ card }) => card.category)), new Set(['sights', 'food', 'sweets', 'experiences', 'shopping', 'stays']));
  assert.equal(results[0].wikidata, 'Q123');
  assert.equal(results[0].image, 'Matched.jpg');
  for (const { card } of results) {
    assert.ok(card.id.startsWith('osm-'));
    assert.ok(card.geo && card.placeId && card.sourceUrl?.startsWith('https://www.openstreetmap.org/'));
    assert.equal(card.photo, null);
    assert.match(card.scheduleLabel, /confirm|pending/i);
    assert.ok(!card.bookingBadge);
  }
  assert.equal(results.find(({ card }) => card.title === 'Cafe')!.image, undefined);
});

test('category bounds and duplicate entities are enforced and partial upstream errors remain retryable', async () => {
  const elements = Array.from({ length: 80 }, (_, index) => ({ type: 'node', id: index + 1, lat: 48.85 + index / 100_000, lon: 2.35,
    tags: { name: `Store ${index}`, shop: 'books' } }));
  assert.equal((await findPlaces(city, async () => ({ elements }))).length, 45);
  await assert.rejects(findPlaces(city, async () => ({ elements: [], remark: 'runtime error: Query timed out' })), /查询未完成/);
  await assert.rejects(findPlaces(city, async () => ({})), /数据格式无效/);
});

test('same-brand branches at different addresses remain distinct and Commons categories do not hide valid file links', async () => {
  const elements = [
    { type: 'node', id: 1, lat: 48.85, lon: 2.35, tags: { name: 'Branch', amenity: 'cafe', wikidata: 'Q123', 'addr:street': 'Rue A', wikimedia_commons: 'Category:Branches', image: 'File:Exact branch.jpg' } },
    { type: 'node', id: 2, lat: 48.86, lon: 2.36, tags: { name: 'Branch', amenity: 'cafe', wikidata: 'Q123', 'addr:street': 'Rue B' } },
  ];
  const result = await findPlaces(city, async () => ({ elements }));
  assert.equal(result.length, 2);
  assert.equal(result[0].image, 'Exact branch.jpg');
  assert.notEqual(result[0].card.placeId, result[1].card.placeId);
});

test('English first fetch prefers English names and localizes generated text while retaining native addresses', async () => {
  const tags = { name: '京都原名', 'name:en': 'Kyoto Museum', 'name:zh': '京都中文名', tourism: 'museum',
    'addr:street': '河原町', reservation: 'required', wikidata: 'Q123' };
  const get = async () => ({ elements: [{ type: 'node', id: 1, lat: city.lat, lon: city.lng, tags }] });
  const [english] = await findPlaces({ ...city, name: '京都' }, get);
  assert.equal(english.card.title, 'Kyoto Museum');
  assert.equal(english.card.area, 'Kyoto · 河原町');
  assert.match(english.card.story!, /Kyoto.*Museum.*河原町/);
  assert.doesNotMatch(english.card.subtitle + english.card.story, /京都原名|京都中文名|当地名称|博物馆|。/);
  const [chinese] = await findPlaces({ ...city, name: '京都' }, get, 'zh-CN');
  assert.equal(chinese.card.title, '京都中文名');
  assert.match(chinese.card.story!, /京都的博物馆/);
  const [french] = await findPlaces(city, async () => ({ elements: [{ type: 'node', id: 1, lat: city.lat, lon: city.lng,
    tags: { ...tags, 'name:fr': 'Musée de Kyoto' } }] }), 'fr');
  assert.equal(french.card.title, 'Musée de Kyoto');
});
