// External JSON is untrusted. Each provider validates its own response shape.
export type GetJson = (url: URL) => Promise<any>;

const hosts = new Set([
  'geocoding-api.open-meteo.com', 'overpass-api.de',
  'www.wikidata.org', 'commons.wikimedia.org',
]);
const cooldown = new Map<string, number>();

export class RateLimited extends Error {
  retryAt: number;
  constructor(retryAt: number) {
    super('Provider rate limited');
    this.retryAt = retryAt;
  }
}

export const getPublicJson: GetJson = async (url) => {
  if (url.protocol !== 'https:' || !hosts.has(url.host) || url.username || url.password) {
    throw new Error('Unsupported discovery provider');
  }
  const browser = typeof window !== 'undefined';
  if (browser && url.pathname === '/w/api.php') url.searchParams.set('origin', '*');
  const next = cooldown.get(url.host);
  if (next && next > Date.now()) throw new RateLimited(next);
  const res = await fetch(url, {
    signal: AbortSignal.timeout(16_000), redirect: 'error',
    referrerPolicy: 'no-referrer', credentials: 'omit',
    headers: browser ? { Accept: 'application/json' } :
      { Accept: 'application/json', 'User-Agent': 'LandiBot/1.0 (personal travel guide; local destination discovery)' },
  });
  if (!res.ok || !res.body) {
    await res.body?.cancel();
    if (res.status === 429 || res.status === 503) {
      const header = res.headers.get('retry-after');
      const wait = Number(header) || (header && (Date.parse(header) - Date.now()) / 1000) || 30;
      const retryAt = Date.now() + Math.min(3600, Math.max(5, wait)) * 1000;
      cooldown.set(url.host, retryAt);
      throw new RateLimited(retryAt);
    }
    throw new Error(`Discovery provider HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let content = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 12 * 1024 * 1024) {
      await reader.cancel();
      throw new Error('Discovery response too large');
    }
    content += decoder.decode(value, { stream: true });
  }
  return JSON.parse(content + decoder.decode());
};
