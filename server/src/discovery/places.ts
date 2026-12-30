import { createI18n } from '../../../web/src/i18n/format.ts';
import { discoveryLanguages, type Locale } from './locale.ts';
import type { CategoryId, ExploreCard } from '../types.ts';
import type { GetJson } from './transport.ts';
import { DESTINATION_CATALOG } from '../../../web/src/utils/destinationEn.ts';

export interface City {
  name: string;
  country: string;
  countryCode: string;
  lat: number;
  lng: number;
  timezone?: string;
  admin1?: string;
  population?: number;
  sourceUrl: string;
}

export interface PlaceCandidate {
  card: ExploreCard;
  wikidata?: string;
  image?: string;
}

export class DestinationResolutionError extends Error {
  code: 'not_found' | 'ambiguous';
  candidates: City[];
  constructor(code: 'not_found' | 'ambiguous', message: string, candidates: City[] = []) {
    super(message);
    this.name = 'DestinationResolutionError';
    this.code = code;
    this.candidates = candidates;
  }
}

type GeoRecord = Record<string, unknown>;
type Tags = Record<string, string>;
interface OsmElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Tags;
}

const normalize = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[\s._'’-]/g, '');
const finiteCoordinates = (lat: unknown, lng: unknown): lat is number =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

function countryNames(code: string, country: string): string[] {
  if (!/^[A-Z]{2}$/.test(code)) return [country];
  return [country, code, ...['zh', 'en', 'fr'].map((language) => new Intl.DisplayNames([language], { type: 'region' }).of(code) ?? '')];
}

/** Resolve only on submission. Search suggestions never call a public geocoder. */
export async function resolveCity(destination: string, get: GetJson, locale: Locale = 'en'): Promise<City> {
  const parts = destination.trim().split(/[，,·]/).map((part) => part.trim()).filter(Boolean);
  if (!parts[0] || parts[0].length > 160) throw new DestinationResolutionError('not_found', '请输入城市或地区名称');
  // The catalog supplies spelling aliases only. It never supplies coordinates or candidates.
  const entry = DESTINATION_CATALOG.find((item) => [item.zh, item.en, ...(item.aliases ?? [])].some((name) => normalize(name) === normalize(parts[0])));
  const english = entry?.aliases?.find((alias) => /^[A-Za-z]+(?: [A-Za-z]+)+$/.test(alias)) ?? entry?.en;
  const countryAliases: Record<string, string> = { '印尼': 'ID', 'USA': 'US', 'UK': 'GB', 'UAE': 'AE' };
  const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
  const validCode = (value: string) => /^[A-Z]{2}$/.test(value) && regionNames.of(value) !== value;
  const codeFor = (hint: string): string | undefined => {
    const alias = countryAliases[hint] ?? countryAliases[hint.toUpperCase()];
    if (alias) return alias;
    const code = hint.toUpperCase();
    if (validCode(code)) return code;
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const candidate = String.fromCharCode(a, b);
      if (validCode(candidate) && countryNames(candidate, '').some((name) => normalize(name) === normalize(hint))) return candidate;
    }
    return undefined;
  };
  const hints = parts.slice(1);
  const implicitCountry = !hints.length && entry ? codeFor(entry.region) : undefined;
  // A first qualifier like CA can mean a state or a country. Preserve the upstream
  // qualifier first, then require expansion if it conflicts with its country-code meaning.
  const firstCode = hints[0] && /^[A-Za-z]{2}$/.test(hints[0]) && validCode(hints[0].toUpperCase()) ? hints[0].toUpperCase() : undefined;
  const ambiguousCode = hints.length === 1 ? firstCode : undefined;
  const explicitCountry = [...hints].reverse().map(codeFor).find((code) => code && code !== ambiguousCode);
  const requiredCountry = explicitCountry ?? implicitCountry;
  const queries = [...new Set([parts[0], english].filter((name): name is string => Boolean(name)))];
  const acceptableNames = new Set([parts[0], entry?.zh, english, entry?.en, ...(entry?.aliases ?? [])].filter((name): name is string => Boolean(name)).map(normalize));
  const checked = new Map<string, City>();
  for (let index = 0; index < queries.length; index++) {
    const query = queries[index];
    const language = locale.startsWith('zh') ? 'zh' : locale;
    // Use a countryCode filter with the bare name when the country is recognized.
    // This works even when the service has no localized comma-qualified alias.
    const qualifier = hints[0] && (!codeFor(hints[0]) || (hints.length > 1 && firstCode !== requiredCountry)) ? hints[0] : ambiguousCode;
    const name = qualifier ? `${query}, ${qualifier}` : query;
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.search = new URLSearchParams({ name, count: '30', language, format: 'json' }).toString();
    if (requiredCountry) url.searchParams.set('countryCode', requiredCountry);
    const data = await get(url);
    const records: GeoRecord[] = Array.isArray(data?.results) ? data.results : [];
    for (const record of records) {
      if (typeof record.name !== 'string' || !finiteCoordinates(record.latitude, record.longitude)) continue;
      // Prefix results such as Balikpapan for Bali are separate destinations.
      if (!acceptableNames.has(normalize(record.name))) continue;
      const countryCode = String(record.country_code ?? '').toUpperCase();
      if (requiredCountry && countryCode !== requiredCountry) continue;
      const city: City = {
        name: String(record.name), country: String(record.country ?? ''), countryCode,
        lat: Number(record.latitude), lng: Number(record.longitude),
        timezone: typeof record.timezone === 'string' ? record.timezone : undefined,
        admin1: typeof record.admin1 === 'string' ? record.admin1 : undefined,
        population: typeof record.population === 'number' ? record.population : undefined,
        sourceUrl: `https://www.geonames.org/${Number(record.id) || ''}`,
      };
      if (ambiguousCode && countryCode !== ambiguousCode) {
        throw new DestinationResolutionError('ambiguous', '地区缩写可能代表国家或州，请填写完整地区名称', [city]);
      }
      const fitsHints = hints.every((hint, hintIndex) => {
        const code = codeFor(hint);
        if (code) return city.countryCode === code || (hintIndex === 0 && hints.length > 1 && qualifier === hint && /^[A-Za-z]{2}$/.test(hint));
        const admins = [record.admin1, record.admin2, record.admin3, record.admin4].filter((value): value is string => typeof value === 'string');
        if (admins.some((value) => normalize(value) === normalize(hint))) return true;
        // A non-country abbreviation is safe only on the request whose admin
        // qualifier the upstream applied, never on an unqualified fallback.
        return hintIndex === 0 && qualifier === hint && /^[A-Za-z]{2}$/.test(hint);
      });
      if (fitsHints) checked.set(`${city.lat}/${city.lng}`, city);
    }
    if (checked.size) break;
  }
  if (!checked.size) throw new DestinationResolutionError('not_found', '没有找到与目的地及地区相符的城市，请补充国家或地区');
  const sorted = [...checked.values()].sort((a, b) => (b.population ?? 0) - (a.population ?? 0));
  const first = sorted[0];
  const second = sorted.find((city) => distance(first.lat, first.lng, city.lat, city.lng) > 40_000);
  if (second && (first.population ?? 0) < Math.max(100_000, (second.population ?? 0) * 2)) {
    throw new DestinationResolutionError('ambiguous', '找到多个同名目的地，请补充国家或地区', sorted.slice(0, 5));
  }
  return first;
}

function distance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const radians = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * radians / 2) ** 2 + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin((lng2 - lng1) * radians / 2) ** 2;
  return 12_742_000 * Math.asin(Math.min(1, Math.sqrt(a)));
}

const descriptions: Partial<Record<string, string>> = {
  museum: '博物馆', gallery: '艺术展馆', attraction: '游览地点', viewpoint: '观景点', theme_park: '主题公园',
  zoo: '动物园', aquarium: '水族馆', park: '公园', garden: '花园', castle: '城堡', monument: '纪念建筑',
  ruins: '历史遗址', archaeological_site: '考古遗址', palace: '宫殿', cathedral: '教堂建筑', tower: '观光建筑', theatre: '剧院', cinema: '电影院', arts_centre: '艺术中心',
  community_centre: '社区文化空间', restaurant: '餐厅', fast_food: '简餐', food_court: '餐饮集中区',
  cafe: '咖啡馆', ice_cream: '冰淇淋店', bakery: '烘焙店', confectionery: '糖果甜品店', pastry: '糕点店', chocolate: '巧克力店', coffee: '咖啡专门店', tea: '茶叶店',
  hotel: '酒店', guest_house: '旅馆', hostel: '青年旅舍', apartment: '公寓式住宿', motel: '汽车旅馆',
  mall: '购物中心', department_store: '百货商店', books: '书店', clothes: '服装店', gift: '礼品店',
  craft: '手作商店', jewellery: '珠宝店', antiques: '古董店', art: '艺术品商店', outdoor: '户外用品店',
};

function classify(tags: Tags): CategoryId | undefined {
  if (['cafe', 'ice_cream'].includes(tags.amenity) || ['bakery', 'confectionery', 'pastry', 'chocolate', 'coffee', 'tea'].includes(tags.shop)) return 'sweets';
  if (['restaurant', 'fast_food', 'food_court'].includes(tags.amenity)) return 'food';
  if (['hotel', 'guest_house', 'hostel', 'apartment', 'motel'].includes(tags.tourism)) return 'stays';
  if (['theatre', 'cinema', 'arts_centre', 'community_centre'].includes(tags.amenity) || tags.leisure === 'dance' || tags.sport === 'climbing') return 'experiences';
  if (tags.shop && !['vacant', 'no', 'yes'].includes(tags.shop)) return 'shopping';
  if (['museum', 'gallery', 'attraction', 'viewpoint', 'theme_park', 'zoo', 'aquarium'].includes(tags.tourism) ||
    ['park', 'garden'].includes(tags.leisure) || ['castle', 'monument', 'ruins', 'archaeological_site', 'palace'].includes(tags.historic) ||
    (Boolean(tags.wikidata) && (['cathedral', 'palace', 'castle'].includes(tags.building) || tags.man_made === 'tower'))) return 'sights';
  return undefined;
}

function commonsFile(raw: string | undefined): string | undefined {
  if (!raw) return;
  let text = raw.trim();
  if (/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/i.test(text)) {
    try { text = decodeURIComponent(new URL(text).pathname.slice('/wiki/File:'.length)); } catch { return; }
  } else if (/^https?:/i.test(text)) return;
  text = text.replace(/^File:/i, '');
  if (text.length <= 240 && /\.(jpe?g|png|webp)$/i.test(text) && !/[<>\n\r]/.test(text)) return text;
}

function clean(value: string | undefined, length = 180): string {
  return (value ?? '').replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, length);
}

// Planning suggestions only. These are independent of admission or opening hours.
const suggestedTime: Record<CategoryId, string> = {
  sights: '建议 45–90 分钟', experiences: '按场次安排', food: '建议 60–90 分钟',
  sweets: '建议 30–45 分钟', shopping: '建议 30–60 分钟', stays: '按实际晚数', events: '按场次安排',
};

/** One bounded query retrieves independent category pools, rather than limiting the combined city to a few landmarks. */
export async function findPlaces(city: City, get: GetJson, locale: Locale = 'en'): Promise<PlaceCandidate[]> {
  if (!finiteCoordinates(city.lat, city.lng)) throw new Error('目的地坐标无效');
  const i18n = createI18n(locale);
  const languages = discoveryLanguages(locale);
  const radius = 6000;
  const around = `(around:${radius},${city.lat},${city.lng})[name][access!="private"]`;
  const groups = [
    [`[tourism~"^(museum|gallery|attraction|viewpoint|theme_park|zoo|aquarium)$"]`, `[leisure~"^(park|garden)$"]`, `[historic~"^(castle|monument|ruins|archaeological_site|palace)$"]`, `[building~"^(cathedral|palace|castle)$"][wikidata]`, `[man_made=tower][wikidata]`],
    [`[amenity~"^(restaurant|fast_food|food_court)$"]`],
    [`[amenity~"^(cafe|ice_cream)$"]`, `[shop~"^(bakery|confectionery|pastry|chocolate|coffee|tea)$"]`],
    [`[amenity~"^(theatre|cinema|arts_centre|community_centre)$"]`, `[leisure=dance]`, `[sport=climbing]`],
    [`[shop][shop!~"^(vacant|no|yes|bakery|confectionery|pastry|chocolate|coffee|tea)$"]`],
    [`[tourism~"^(hotel|guest_house|hostel|apartment|motel)$"]`],
  ];
  const query = '[out:json][timeout:20][maxsize:16777216];' + groups.map((filters, index) =>
    '(' + filters.map((filter) => `nwr${around}${filter};`).join('') + `)->.g${index};` +
    `nwr.g${index}(if:is_tag("wikidata") || is_tag("wikimedia_commons") || is_tag("image"))->.p${index};` +
    `node.p${index};out center 80;way.p${index};out center 80;rel.p${index};out center 40;` +
    `.g${index} out center 160;`).join('');
  const url = new URL('https://overpass-api.de/api/interpreter');
  url.searchParams.set('data', query);
  const data = await get(url);
  if (!Array.isArray(data?.elements)) throw new Error('地点数据格式无效');
  if (typeof data.remark === 'string' && /runtime error|timed out|out of memory/i.test(data.remark)) throw new Error('地点数据源本次查询未完成，请稍后重试');
  const now = new Date().toISOString().slice(0, 10);
  const candidates: Array<PlaceCandidate & { distance: number; score: number }> = [];
  const ids = new Set<string>();
  for (const element of (data.elements as OsmElement[]).slice(0, 2200)) {
    const t = element.tags ?? {};
    if (!['node', 'way', 'relation'].includes(element.type) || !Number.isSafeInteger(element.id) || element.id <= 0) continue;
    const key = `osm:${element.type}:${element.id}`;
    if (ids.has(key) || t.access === 'private' || t.disused === 'yes' || t.abandoned === 'yes') continue;
    const original = clean(t.name, 110);
    const localized = languages.map(language => clean(t[`name:${language}`] ||
      (language === 'zh-hans' ? t['name:zh-Hans'] : language === 'zh-hant' ? t['name:zh-Hant'] : ''), 110))
      .find(Boolean)?.split(/[;；（(]/)[0].trim();
    const name = localized && !/^(著名|知名|著名的)?(咖啡馆|餐厅|酒店|商店|车站快餐)$/.test(localized) ? localized : original;
    const category = classify(t);
    const lat = element.lat ?? element.center?.lat, lng = element.lon ?? element.center?.lon;
    if (!name || !category || !finiteCoordinates(lat, lng)) continue;
    const meters = distance(city.lat, city.lng, lat!, lng!);
    if (meters > radius * 1.05) continue;
    ids.add(key);
    const type = descriptions[t.amenity] || descriptions[t.shop] || descriptions[t.historic] || descriptions[t.building] || descriptions[t.man_made] || descriptions[t.leisure] || descriptions[t.tourism] || (category === 'experiences' ? '文化与休闲场所' : '当地商店');
    const address = clean([t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '));
    const neighborhood = clean(t['addr:suburb'] || t['addr:district'] || t['addr:city'] || city.name, 95);
    const cuisine = clean(t.cuisine?.split(';').slice(0, 3).join(' / ').replaceAll('_', ' '), 100);
    const distanceLabel = meters < 1000 ? `距中心约 ${Math.round(meters / 10) * 10} m` : `距中心约 ${(meters / 1000).toFixed(1)} km`;
    const stars = category === 'stays' && /^[1-5]$/.test(t.stars) ? `地图标注 ${t.stars} 星` : '';
    const localName = locale !== 'en' && original && original !== name ? original : '';
    const subtitle = [type, cuisine || stars, localName].filter(Boolean).join(' · ');
    const area = [i18n.city(city.name), address || (neighborhood !== city.name ? neighborhood : '')].filter(Boolean).join(' · ');
    const durationLabel = ['museum', 'zoo', 'theme_park'].includes(t.tourism) ? '建议 2–3 小时' : suggestedTime[category];
    const details = [
      localName ? `当地名称为 ${localName}。` : '',
      address ? `地址为 ${address}。` : '',
      cuisine ? `菜系标注为 ${cuisine}。` : '',
      t.outdoor_seating === 'yes' ? '地图标注有室外座位。' : '',
      t.architect ? `建筑设计为 ${clean(t.architect)}。` : '',
      t.reservation === 'required' ? '地图标注需提前预约。' : '',
    ].join('');
    const accessibility = t.wheelchair === 'yes' ? '地图标注有轮椅通行条件，具体入口仍需核对。' : '';
    const sourceUrl = `https://www.openstreetmap.org/${element.type}/${element.id}`;
    const wikidata = /^Q[1-9]\d*$/.test(t.wikidata ?? '') ? t.wikidata : undefined;
    const image = commonsFile(t.wikimedia_commons) ?? commonsFile(t.image);
    candidates.push({
      wikidata, image, distance: meters,
      score: (image ? 5 : 0) + (wikidata ? 8 : 0) + (t.wikipedia ? 8 : 0) + (localized ? 12 : 0) +
        (t.heritage ? 4 : 0) + (address ? 2 : 0) + (t.website ? 1 : 0) +
        (['museum', 'attraction'].includes(t.tourism) || ['castle', 'palace'].includes(t.historic) || t.man_made === 'tower' ? 3 : 0) -
        (['highwater_mark', 'boundary_stone'].includes(t.historic) || t.man_made === 'survey_point' ? 35 : 0),
      card: {
        id: `osm-${element.type}-${element.id}`, placeId: key, category, kind: 'place',
        title: name, subtitle, photo: null, geo: { lat: lat!, lng: lng! },
        area, durationLabel, distanceLabel,
        scheduleLabel: t.opening_hours ? `地图记录 ${clean(t.opening_hours, 160)} · 出行前确认` : '开放与预约安排待确认',
        priceLabel: category === 'stays' ? '按日期、人数与房型询价' : category === 'food' || category === 'sweets' ? '菜单与价格待确认' : '费用与入场条件待确认',
        sourceName: 'OpenStreetMap contributors · ODbL', sourceUrl, verifiedAt: now,
        availabilityNote: '公开地图地点资料，实际营业、场次与可用名额待核实',
        shortDesc: subtitle,
        story: `${city.name}的${type}，${distanceLabel}（直线距离）。${details}${accessibility}`,
      },
    });
  }
  candidates.sort((a, b) => b.score - a.score || a.distance - b.distance || a.card.id.localeCompare(b.card.id));
  const chosen: typeof candidates = [];
  const counts = new Map<CategoryId, number>();
  for (const candidate of candidates) {
    if ((counts.get(candidate.card.category) ?? 0) >= 45) continue;
    // A node and its building may describe the same entity. Distinct branches remain separate.
    if (chosen.some((other) => other.card.category === candidate.card.category &&
      (normalize(other.card.title) === normalize(candidate.card.title) || (candidate.wikidata && other.wikidata === candidate.wikidata)) &&
      distance(other.card.geo!.lat, other.card.geo!.lng, candidate.card.geo!.lat, candidate.card.geo!.lng) < 90)) continue;
    chosen.push(candidate);
    counts.set(candidate.card.category, (counts.get(candidate.card.category) ?? 0) + 1);
  }
  return chosen.map(({ card, image, wikidata }) => ({
    card: { ...card, subtitle: i18n.t(card.subtitle), durationLabel: i18n.t(card.durationLabel),
      distanceLabel: i18n.t(card.distanceLabel!), scheduleLabel: i18n.t(card.scheduleLabel),
      priceLabel: i18n.t(card.priceLabel), availabilityNote: i18n.t(card.availabilityNote),
      shortDesc: i18n.t(card.shortDesc), story: i18n.t(card.story!) }, image, wikidata,
  }));
}
