import test from 'node:test';
import assert from 'node:assert/strict';
import { enrichPhotos } from './photos.ts';
import type { ExploreCard } from '../types.ts';
import type { PlaceCandidate } from './places.ts';

const base: ExploreCard = {
  id: 'osm-way-42', placeId: 'osm:way/42', category: 'sights', kind: 'place',
  title: 'Museum original name', subtitle: '真实地点', photo: null, area: '测试城市 · 原始地址',
  durationLabel: '时长待确认', scheduleLabel: '营业安排待确认', priceLabel: '价格待确认',
  sourceName: 'OpenStreetMap', verifiedAt: '2027-01-01', availabilityNote: '出行信息待核实',
  shortDesc: '博物馆', story: '原有地点信息', geo: { lat: 48.8, lng: 2.3 },
};
const metadata = {
  Artist: { value: '<a href="https://example.org">Alice &amp; Bob</a>' },
  LicenseShortName: { value: 'CC BY-SA 4.0' },
  LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0/' },
};
function image(title: string, overrides: Record<string, unknown> = {}) {
  return { title: `File:${title}`, imageinfo: [{
    thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${encodeURIComponent(title)}/640px-${encodeURIComponent(title)}`,
    descriptionurl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title)}`,
    mime: 'image/jpeg', width: 1600, height: 900, extmetadata: metadata, ...overrides,
  }] };
}
const entity = {
  labels: { 'zh-hans': { value: '测试博物馆' } }, descriptions: { zh: { value: '城市里的博物馆' } },
  claims: { P18: [{ rank: 'normal', mainsnak: { datavalue: { value: 'Museum.jpg' } } }] },
};

test('resolves a bound entity in two batch requests and retains original identity and address', async () => {
  const requests: URL[] = [];
  const cards = await enrichPhotos([{ card: base, wikidata: 'Q123' }], async (url) => {
    requests.push(url);
    if (url.hostname === 'www.wikidata.org') return { entities: { Q123: entity } };
    return { query: { pages: [image('Museum.jpg')] } };
  }, 'zh-CN');
  assert.equal(requests.length, 2);
  assert.equal(requests[0].searchParams.get('ids'), 'Q123');
  assert.equal(requests[1].searchParams.get('iiurlwidth'), '640');
  assert.equal(cards[0].id, base.id);
  assert.equal(cards[0].placeId, base.placeId);
  assert.equal(cards[0].area, base.area);
  assert.deepEqual(cards[0].geo, base.geo);
  assert.equal(cards[0].title, '测试博物馆');
  assert.ok(cards[0].subtitle.includes(base.title));
  assert.ok(cards[0].story!.includes(base.story!));
  assert.ok(cards[0].photo?.startsWith('https://upload.wikimedia.org/wikipedia/commons/thumb/'));
  assert.equal(cards[0].photoCredit?.author, 'Alice & Bob');
  assert.equal(base.photo, null);
});

test('missing, unlicensed, non-photographic, too-small and external files stay text cards', async () => {
  const names = ['Valid.jpg', 'Unlicensed.jpg', 'Foreign.jpg', 'Tiny.jpg', 'Missing.jpg', 'Town map.jpg', 'Logo.svg'];
  const candidates = names.map((name, index) => ({ card: { ...base, id: `place-${index}` }, image: name }));
  const result = await enrichPhotos(candidates, async (url) => {
    assert.equal(url.hostname, 'commons.wikimedia.org');
    assert.ok(!url.searchParams.get('titles')?.includes('Town map'));
    assert.ok(!url.searchParams.get('titles')?.includes('Logo.svg'));
    return { query: { pages: [
      image('Valid.jpg'), image('Unlicensed.jpg', { extmetadata: {} }),
      image('Foreign.jpg', { thumburl: 'https://example.org/photo.jpg' }),
      image('Tiny.jpg', { width: 120 }), { title: 'File:Missing.jpg', missing: true },
    ] } };
  });
  assert.equal(result.length, names.length);
  assert.ok(result[0].photo);
  assert.ok(result.slice(1).every((card) => card.photo === null));
});

test('public domain has explicit credit, and file redirects resolve without name search', async () => {
  const result = await enrichPhotos([{ card: base, image: 'Old name.jpg' }], async () => ({ query: {
    redirects: [{ from: 'File:Old_name.jpg', to: 'File:New name.jpg' }],
    pages: [image('New name.jpg', { extmetadata: {
      Artist: { value: 'Unknown photographer' }, LicenseShortName: { value: 'Public domain' },
    } })],
  } }));
  assert.ok(result[0].photo);
  assert.equal(result[0].photoCredit?.license, 'Public domain');
  assert.ok(result[0].photoCredit?.licenseUrl.includes('Copyright_tags'));
});

test('batches at twenty and does not duplicate entity or file lookups', async () => {
  const candidates: PlaceCandidate[] = Array.from({ length: 41 }, (_, index) => ({
    card: { ...base, id: `place-${index}` }, wikidata: 'Q123', image: 'Museum.jpg',
  }));
  const requests: URL[] = [];
  const result = await enrichPhotos(candidates, async (url) => {
    requests.push(url);
    return url.hostname === 'www.wikidata.org' ? { entities: { Q123: entity } } : { query: { pages: [image('Museum.jpg')] } };
  });
  assert.equal(result.length, 41);
  assert.deepEqual(result.map((card) => card.id), candidates.map((candidate) => candidate.card.id));
  assert.equal(requests.length, 6);
  assert.ok(requests.every((url) => (url.searchParams.get('ids') ?? url.searchParams.get('titles') ?? '').split('|').length === 1));
});

test('API failures propagate for a retry, and candidates with no identity cause no request', async () => {
  await assert.rejects(enrichPhotos([{ card: base, wikidata: 'Q123' }], async () => ({ error: { code: 'maxlag' } })), /WIKIDATA_API_ERROR/);
  await assert.rejects(enrichPhotos([{ card: base, image: 'Museum.jpg' }], async () => ({ error: { code: 'ratelimited' } })), /COMMONS_API_ERROR/);
  const result = await enrichPhotos([{ card: base }, { card: { ...base, id: 'other' }, wikidata: 'invalid' }], async () => { throw new Error('should not request'); });
  assert.deepEqual(result, [base, { ...base, id: 'other' }]);
});

test('merged Wikidata entities keep requested identity and repeated enrichment does not duplicate descriptions', async () => {
  const candidate = { card: base, wikidata: 'Q123' };
  const get = async (url: URL) => url.hostname === 'www.wikidata.org'
    ? { redirects: [{ from: 'Q123', to: 'Q124' }], entities: { Q124: entity } }
    : { query: { pages: [image('Museum.jpg')] } };
  const [first] = await enrichPhotos([candidate], get);
  const [second] = await enrichPhotos([{ ...candidate, card: first }], get);
  assert.ok(first.photo);
  assert.deepEqual(first, second);
});

test('a distant entity or a company without a place cannot replace the branch photo or translated identity', async () => {
  const statement = (value: unknown) => ({ rank: 'normal', mainsnak: { datavalue: { value } } });
  const entities = {
    Q101: { ...entity, claims: { ...entity.claims, P625: [statement({ latitude: 40.71, longitude: -74 })] } },
    Q102: { ...entity, claims: { ...entity.claims, P31: [statement({ id: 'Q4830453' })] } },
    Q103: { ...entity, claims: { ...entity.claims, P31: [statement({ id: 'Q43229' })] } },
  };
  const requests: URL[] = [];
  const result = await enrichPhotos([
    { card: base, wikidata: 'Q101' },
    { card: { ...base, id: 'cafe-branch', category: 'sweets' }, wikidata: 'Q102' },
    { card: { ...base, id: 'branch-without-coordinates', geo: undefined }, wikidata: 'Q103' },
  ], async (url) => {
    requests.push(url);
    assert.equal(url.hostname, 'www.wikidata.org');
    return { entities };
  });
  assert.equal(requests.length, 1);
  for (const card of result) {
    assert.equal(card.photo, null);
    assert.equal(card.title, base.title);
    assert.equal(card.story, base.story);
    assert.equal(card.photoCredit, undefined);
  }
});

test('news meetings, delegations and press photographs are excluded before requesting Commons metadata', async () => {
  const names = [
    'Minister arrives to meet officials.jpg', 'Mayor meets with ambassador.jpg',
    'Museum press conference.jpg', 'Official visit to Paris.jpg', 'Delegation at the gallery.jpg',
  ];
  let requests = 0;
  const candidates = names.map((_, index) => ({ card: { ...base, id: `news-${index}` }, wikidata: `Q${index + 101}` }));
  const result = await enrichPhotos(candidates, async (url) => {
    requests++;
    assert.equal(url.hostname, 'www.wikidata.org');
    return { entities: Object.fromEntries(names.map((name, index) => [
      `Q${index + 101}`, { ...entity, claims: { P18: [{ rank: 'normal', mainsnak: { datavalue: { value: name } } }] } },
    ])) };
  });
  assert.equal(requests, 1);
  assert.equal(result.length, names.length);
  assert.ok(result.every((card) => card.photo === null && card.photoCredit === undefined));
});

test('small Commons originals are usable while oversized or unknown-size originals remain text cards', async () => {
  const files = ['Small original.jpg', 'Boundary original.jpg', 'Huge original.jpg', 'Unknown original.jpg'];
  const sizes = [240_000, 1_500_000, 1_500_001, undefined];
  const originalUrl = (name: string) => `https://upload.wikimedia.org/wikipedia/commons/a/ab/${encodeURIComponent(name)}`;
  const result = await enrichPhotos(files.map((name, index) => ({ card: { ...base, id: `original-${index}` }, image: name })),
    async (url) => {
      assert.equal(url.hostname, 'commons.wikimedia.org');
      return { query: { pages: files.map((name, index) => image(name, { thumburl: originalUrl(name), size: sizes[index] })) } };
    });
  assert.equal(result[0].photo, originalUrl(files[0]));
  assert.equal(result[1].photo, originalUrl(files[1]));
  assert.equal(result[0].photoCredit?.author, 'Alice & Bob');
  assert.ok(result.slice(2).every((card) => card.photo === null && card.photoCredit === undefined));
});

test('English enrichment requests English text and translates generated story and area before prepending descriptions', async () => {
  const { createI18n } = await import('../../../web/src/i18n/format.ts');
  const card = { ...base, title: 'Kyoto Museum', subtitle: 'Museum', shortDesc: 'Museum',
    area: '京都 · 河原町', story: '京都的博物馆，距中心约 300 m（直线距离）。地址为 河原町。地图标注需提前预约。' };
  const [result] = await enrichPhotos([{ card, wikidata: 'Q123' }], async url => {
    assert.equal(url.searchParams.get('languages'), 'en');
    return { entities: { Q123: { labels: { en: { value: 'Kyoto City Museum' }, 'zh-hans': { value: '京都中文名' } },
      descriptions: { en: { value: 'A museum in Kyoto, Japan' }, zh: { value: '中文描述' } } } } };
  });
  const i18n = createI18n('en');
  assert.equal(result.title, 'Kyoto City Museum');
  assert.equal(i18n.t(result.area), 'Kyoto · 河原町');
  const story = i18n.t(result.story!);
  assert.match(story, /^A museum in Kyoto, Japan\. Kyoto.*Museum.*300 m.*河原町.*Advance booking/);
  assert.doesNotMatch(result.subtitle + story, /京都中文名|中文描述|京都的|博物馆|当地名称|。/);
  assert.equal(card.area, '京都 · 河原町');
  const [missing] = await enrichPhotos([{ card: { ...card, story: 'Original source information.' }, wikidata: 'Q123' }],
    async () => ({ entities: { Q123: entity } }));
  assert.equal(missing.title, card.title);
  assert.equal(missing.story, 'Original source information.');
});
