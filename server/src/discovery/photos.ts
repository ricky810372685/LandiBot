import { createI18n } from '../../../web/src/i18n/format.ts';
import { discoveryLanguages, type Locale } from './locale.ts';
import type { ExploreCard } from '../types.ts';
import type { PlaceCandidate } from './places.ts';
import type { GetJson } from './transport.ts';

type JsonObject = Record<string, unknown>;
type PhotoCredit = { author: string; source: string; license: string; licenseUrl: string };
type Entity = { image?: string; label?: string; description?: string; matches: (card: ExploreCard) => boolean };
const BATCH_SIZE = 20;

function object(value: unknown): JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : {};
}

function text(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, ' ').replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (_, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' } as Record<string, string>)[entity.toLowerCase()] ?? '';
  }).replace(/\s+/g, ' ').trim();
}

function filename(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const name = value.replace(/^File:/i, '').replace(/_/g, ' ').trim();
  if (!name || name.length > 240 || /[|<>\r\n]/.test(name) || /https?:\/\//i.test(name)) return undefined;
  if (!/\.(?:jpe?g|png|webp|tiff?)$/i.test(name)) return undefined;
  // Entity images can be maps, logos or drawings. Leave these as text cards.
  if (/(?:^|[\s_.-])(?:map|logo|flag|icon|diagram|plan|poster|banner|coat of arms|drawing|illustration|portrait|press conference|arrives to meet|meets with|official visit|delegation)(?:[\s_.-]|$)/i.test(name)) return undefined;
  return name;
}

function api(host: string, params: Record<string, string>): URL {
  const url = new URL(`https://${host}/w/api.php`);
  url.search = new URLSearchParams({ format: 'json', formatversion: '2', ...params }).toString();
  return url;
}

function entityValue(entity: JsonObject, property: string): string | undefined {
  const claims = object(entity.claims)[property];
  if (!Array.isArray(claims)) return undefined;
  const statements = claims.map(object).filter((claim) => claim.rank !== 'deprecated');
  statements.sort((a, b) => Number(b.rank === 'preferred') - Number(a.rank === 'preferred'));
  for (const claim of statements) {
    const value = object(object(claim.mainsnak).datavalue).value;
    if (typeof value === 'string') return value;
  }
  return undefined;
}

function localized(entity: JsonObject, property: 'labels' | 'descriptions', locale: Locale): string | undefined {
  const values = object(entity[property]);
  for (const language of discoveryLanguages(locale)) {
    const value = text(object(values[language]).value);
    if (value) return value;
  }
  return undefined;
}

// A shop can point to its parent company, or to the same chain in another city.
// Check the entity's own location before using its photo or translated label.
function matcher(entity: JsonObject) {
  const claims = object(entity.claims);
  const values = (property: string) => {
    const raw = claims[property];
    return Array.isArray(raw) ? raw.map(object).filter((c) => c.rank !== 'deprecated')
      .map((c) => object(object(object(c.mainsnak).datavalue).value)) : [];
  };
  const positions = values('P625').filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
  const organization = values('P31').some((p) => ['Q43229', 'Q4830453', 'Q891723', 'Q163740', 'Q431289'].includes(String(p.id)));
  return (card: ExploreCard) => {
    if (!card.geo || !positions.length) return !organization;
    const { lat, lng } = card.geo;
    const limit = card.category === 'sights' ? 1500 : 300;
    return positions.some((p) => Math.hypot(Number(p.latitude) - lat,
      (Number(p.longitude) - lng) * Math.cos(lat * Math.PI / 180)) * 111_320 <= limit);
  };
}

function mediaUrl(value: unknown, size: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value.startsWith('//') ? `https:${value}` : value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined;
    if (!['thumb.wikimedia.org', 'upload.wikimedia.org'].includes(url.hostname)) return undefined;
    const original = url.hostname === 'upload.wikimedia.org' && Number(size) > 0 && Number(size) <= 1_500_000 &&
      /^\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+\.(?:jpe?g|png|webp)$/i.test(url.pathname);
    if (!original && !url.pathname.startsWith('/wikipedia/commons/thumb/')) return undefined;
    return url.href;
  } catch { return undefined; }
}

function credit(info: JsonObject): PhotoCredit | undefined {
  const metadata = object(info.extmetadata);
  const field = (key: string) => text(object(metadata[key]).value);
  const license = field('LicenseShortName');
  const author = field('Artist');
  if (!author || !/^(?:CC BY(?:-SA)? \d(?:\.\d)?|CC0(?: 1\.0)?|Public domain)$/i.test(license)) return undefined;
  let licenseUrl = field('LicenseUrl');
  if (/^\/\//.test(licenseUrl)) licenseUrl = `https:${licenseUrl}`;
  licenseUrl = licenseUrl.replace(/^http:/, 'https:');
  if (/^Public domain$/i.test(license)) licenseUrl = 'https://commons.wikimedia.org/wiki/Commons:Copyright_tags#Public_domain';
  try {
    const url = new URL(licenseUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !['creativecommons.org', 'commons.wikimedia.org'].includes(url.hostname)) return undefined;
  } catch { return undefined; }
  const source = typeof info.descriptionurl === 'string' ? info.descriptionurl : '';
  if (!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^<>]+$/.test(source)) return undefined;
  return { author, source, license, licenseUrl };
}

async function enrichBatch(candidates: PlaceCandidate[], get: GetJson, locale: Locale): Promise<ExploreCard[]> {
  const ids = [...new Set(candidates.flatMap((candidate) => /^Q[1-9]\d*$/.test(candidate.wikidata ?? '') ? [candidate.wikidata!] : []))];
  const entities = new Map<string, Entity>();
  if (ids.length) {
    const response = object(await get(api('www.wikidata.org', {
      action: 'wbgetentities', ids: ids.join('|'), props: 'claims|labels|descriptions',
      languages: discoveryLanguages(locale).join('|'), redirects: 'yes',
    })));
    if (response.error) throw new Error('WIKIDATA_API_ERROR');
    for (const [id, raw] of Object.entries(object(response.entities))) {
      const entity = object(raw);
      entities.set(id, { image: filename(entityValue(entity, 'P18')), label: localized(entity, 'labels', locale),
        description: localized(entity, 'descriptions', locale), matches: matcher(entity) });
    }
    // Wikidata follows entity merges. Map the requested ID to the canonical item.
    const redirects = response.redirects;
    for (const raw of Array.isArray(redirects) ? redirects : Object.entries(object(redirects)).map(([from, to]) => ({ from, to }))) {
      const { from, to } = object(raw);
      if (typeof from === 'string' && typeof to === 'string' && entities.has(to)) entities.set(from, entities.get(to)!);
    }
  }
  const matched = candidates.map((candidate) => {
    const entity = entities.get(candidate.wikidata ?? '');
    return entity?.matches(candidate.card) ? entity : undefined;
  });
  const files = candidates.map((candidate, i) => filename(candidate.image) ?? matched[i]?.image);
  const titles = [...new Set(files.filter((file): file is string => Boolean(file)))];
  const images = new Map<string, { photo: string; photoCredit: PhotoCredit }>();
  if (titles.length) {
    const response = object(await get(api('commons.wikimedia.org', {
      action: 'query', prop: 'imageinfo', titles: titles.map((title) => `File:${title}`).join('|'), redirects: '1',
      iiprop: 'url|mime|size|extmetadata', iiurlwidth: '640',
      iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
    })));
    if (response.error) throw new Error('COMMONS_API_ERROR');
    const query = object(response.query);
    const pages = query.pages;
    for (const raw of Array.isArray(pages) ? pages : Object.values(object(pages))) {
      const page = object(raw);
      const name = filename(page.title);
      const info = object(Array.isArray(page.imageinfo) ? page.imageinfo[0] : undefined);
      const photo = mediaUrl(info.thumburl, info.size);
      const photoCredit = credit(info);
      if (!name || !photo || !photoCredit || !['image/jpeg', 'image/png', 'image/webp', 'image/tiff'].includes(String(info.mime))) continue;
      if (Number(info.width) < 240 || Number(info.height) < 160) continue;
      images.set(name, { photo, photoCredit });
    }
    for (const raw of Array.isArray(query.redirects) ? query.redirects : []) {
      const redirect = object(raw);
      const from = filename(redirect.from), to = filename(redirect.to);
      if (from && to && images.has(to)) images.set(from, images.get(to)!);
    }
  }
  const i18n = createI18n(locale);
  return candidates.map((candidate, index) => {
    const entity = matched[index];
    const picture = images.get(files[index] ?? '');
    const label = entity?.label;
    const shouldTranslate = label && label !== candidate.card.title;
    const description = entity?.description;
    const story = i18n.t(candidate.card.story ?? candidate.card.shortDesc);
    const area = candidate.card.area.split(' · ');
    area[0] = i18n.city(area[0]);
    return {
      ...candidate.card, area: area.join(' · '), story,
      ...(shouldTranslate ? { title: label, subtitle: locale === 'en' ? i18n.t(candidate.card.subtitle) : `${candidate.card.title} · ${candidate.card.subtitle}` } : {}),
      ...(description && !story.startsWith(description) ? { story: `${description}${locale.startsWith('zh') || locale === 'ja' ? '。' : '. '}${story}` } : {}),
      ...picture,
    };
  });
}

/** Resolve photographs by entity identity, with explicit reuse terms. No name-based image search. */
export async function enrichPhotos(candidates: PlaceCandidate[], get: GetJson, locale: Locale = 'en'): Promise<ExploreCard[]> {
  const result: ExploreCard[] = [];
  for (let index = 0; index < candidates.length; index += BATCH_SIZE) {
    result.push(...await enrichBatch(candidates.slice(index, index + BATCH_SIZE), get, locale));
  }
  return result;
}
