import { createServer, type Server } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MailService, type MailOptions } from './mail/service.ts';
import { LandiDatabase } from './db/database.ts';
import { getSeedState } from './domain/planner.ts';
import { MahAdapter } from './mah/mahAdapter.ts';
import { createApiHandler } from './routes/apiRouter.ts';
import { DiscoveryService } from './discovery/service.ts';
import { getPublicJson, type GetJson } from './discovery/transport.ts';

const ALLOWED_ORIGINS = new Set([
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:48180',
  'http://localhost:48180',
  'http://127.0.0.1:48181',
  'http://localhost:48181',
]);

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
};

export interface LandiServerOptions {
  port?: number;
  dbPath?: string;
  mahProjectRoot?: string;
  staticDir?: string;
  discoveryGet?: GetJson;
  mail?: MailOptions;
  autoMail?: boolean;
}

export function createLandiServer(options: LandiServerOptions = {}): {
  server: Server;
  db: LandiDatabase;
  mah: MahAdapter;
  mail: MailService;
  port: number;
} {
  const port = options.port ?? Number(process.env.LANDIBOT_PORT ?? 48180);
  const db = new LandiDatabase(options.dbPath);
  const seed = getSeedState();
  db.seedIfEmpty(seed.trips, seed.settings);

  const mah = new MahAdapter(options.mahProjectRoot);
  const mail = new MailService(db, options.mail);
  const handleApi = createApiHandler(db, mah, new DiscoveryService(options.discoveryGet ?? getPublicJson), mail);

  const here = fileURLToPath(new URL('.', import.meta.url));
  const staticDir = resolve(options.staticDir ?? join(here, '../../web/dist'));

  const server = createServer(async (req, res) => {
    const origin = req.headers.origin;
    const host = req.headers.host ?? '';
    const trusted = (url: string) => ALLOWED_ORIGINS.has(url) || url === 'http://' + host;
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host) || (origin && !trusted(origin))) {
      res.writeHead(403).end();
      return;
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Landi-Op-Id');
      res.setHeader('Access-Control-Expose-Headers', 'Retry-After');
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.url?.startsWith('/api/v1/maps/sdk.js')) {
      // Only a first-party script request may load the browser-restricted Maps JS key.
      let referringOrigin = '';
      try { referringOrigin = new URL(req.headers.referer ?? '').origin; } catch { /* Missing referrer */ }
      if (req.method !== 'GET' || req.headers['sec-fetch-dest'] !== 'script' || !trusted(referringOrigin)) {
        res.writeHead(403).end();
        return;
      }
      try {
        const key = db.vault.read('mapsKey');
        if (!key) { res.writeHead(404).end(); return; }
        const language = new URL(req.url, 'http://localhost').searchParams.get('language') === 'zh-CN' ? 'zh-CN' : 'en';
        const query = new URLSearchParams({ key, language, v: 'weekly' });
        res.writeHead(302, { Location: 'https://maps.googleapis.com/maps/api/js?' + query }).end();
      } catch { res.writeHead(503).end(); }
      return;
    }
    const handled = await handleApi(req, res);
    if (handled) return;

    // Optional built web/dist static hosting so MAH internal webview can load http://127.0.0.1:48180/ directly
    if (existsSync(staticDir)) {
      const urlPath = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const candidate = resolve(staticDir, rel);
      const stat = candidate.startsWith(staticDir + sep)
        ? statSync(candidate, { throwIfNoEntry: false }) : undefined;
      if (stat?.isFile()) {
        const mime = MIME_BY_EXT[extname(candidate).toLowerCase()] ?? 'application/octet-stream';
        if (mime.startsWith('image/')) {
          const etag = `W/"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
          res.setHeader('Cache-Control', 'public, max-age=3600');
          res.setHeader('ETag', etag);
          if (req.headers['if-none-match'] === etag) {
            res.writeHead(304);
            res.end();
            return;
          }
        }
        res.writeHead(200, { 'Content-Type': mime, 'Content-Length': stat.size });
        if (req.method === 'HEAD') res.end();
        else createReadStream(candidate).on('error', () => res.destroy()).pipe(res);
        return;
      }
      const fallbackIndex = join(staticDir, 'index.html');
      if (!extname(rel) && !rel.startsWith('photos/') && existsSync(fallbackIndex)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(readFileSync(fallbackIndex));
        return;
      }
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ code: 'NOT_FOUND', message: 'Not Found' }));
  });

  if (options.autoMail !== false) server.on('listening', () => mail.start());
  server.on('close', () => { void mail.stop(); });
  return { server, db, mah, mail, port };
}

// Direct CLI execution guard
const isMain =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const { server, db, mail, port } = createLandiServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`[landibot-server] Listening on http://127.0.0.1:${port} (SQLite WAL ready)`);
  });

  const shutdown = () => {
    const drained = mail.stop();
    server.close(async () => {
      await drained;
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
