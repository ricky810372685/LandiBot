import { createI18n } from '../../../web/src/i18n/format.ts';
import { MailError, patchSettings } from '../mail/settings.ts';
import { VaultUnavailable } from '../mail/vault.ts';
import type { MailService } from '../mail/service.ts';
import { CATEGORIES, exploreCatalog } from '../../../web/src/data/mockTrips.ts';
import { appendCards, MORE_COUNT } from '../../../web/src/data/exploreCatalog.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LandiDatabase } from '../db/database.ts';
import {
  buildNewTrip,
  computeDynamicMorningTime,
  computeTransitLeg,
  generatePlanForTrip,
  getSeedState,
  parseTimeToMinutes,
  recomputeBudget,
  replanDayLocalized,
} from '../domain/planner.ts';
import { parseReceiptServer } from '../domain/receiptParser.ts';
import type { MahAdapter } from '../mah/mahAdapter.ts';
import type { DiscoveryQuery, DiscoveryService } from '../discovery/service.ts';
import { DestinationResolutionError } from '../discovery/places.ts';
import { RateLimited } from '../discovery/transport.ts';
import type {
  BookingRecord,
  CategoryId,
  ItineraryDay,
  SelectionStatus,
  TransitMode,
  Trip,
  TripCondition,
} from '../types.ts';

const MAX_BODY_BYTES = 8 * 1024 * 1024; // 8MB for uploaded receipt images/PDFs

function sendResponse(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function readRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const raw = await readRawBody(req);
  if (raw.length === 0) return {} as T;
  return JSON.parse(raw.toString('utf8')) as T;
}

/**
 * Lightweight RFC-7578 multipart/form-data field + filename parser (zero dependencies).
 */
function parseMultipart(contentType: string, body: Buffer): {
  fields: Record<string, string>;
  fileName?: string;
} {
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!boundaryMatch) return { fields: {} };
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const raw = body.toString('latin1');
  const parts = raw.split(`--${boundary}`).slice(1, -1);
  const fields: Record<string, string> = {};
  let fileName: string | undefined;

  for (const part of parts) {
    const sepIdx = part.indexOf('\r\n\r\n');
    if (sepIdx < 0) continue;
    const headerBlock = part.slice(0, sepIdx);
    const valueRaw = part.slice(sepIdx + 4).replace(/\r\n$/, '');
    const nameMatch = headerBlock.match(/name="([^"]+)"/i);
    const fileMatch = headerBlock.match(/filename="([^"]+)"/i);
    if (fileMatch) {
      fileName = Buffer.from(fileMatch[1], 'latin1').toString('utf8');
    } else if (nameMatch) {
      fields[nameMatch[1]] = Buffer.from(valueRaw, 'latin1').toString('utf8');
    }
  }

  return { fields, fileName };
}

export function createApiHandler(db: LandiDatabase, mah: MahAdapter, discovery: DiscoveryService, mail: MailService) {
  const { settings: defaultSettings } = getSeedState();
  function sendJson(res: ServerResponse, status: number, payload: unknown): void {
    if (payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string') {
      const { t } = createI18n(db.getSettings(defaultSettings).locale);
      payload = { ...payload, message: t(payload.message) };
    }
    sendResponse(res, status, payload);
  }

  return async function handleApi(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;
    if (!path.startsWith('/api/v1/')) return false;

    const method = (req.method ?? 'GET').toUpperCase();

    try {
      // 1. Health check
      if (method === 'GET' && path === '/api/v1/health') {
        const mahHealth = await mah.checkHealth();
        sendJson(res, 200, {
          ok: true,
          ready: true,
          service: 'landibot-server',
          projectId: process.env.LANDIBOT_PROJECT_ID ?? null,
          projectRoot: process.env.MAH_PROJECT_ROOT ?? mahHealth.projectRoot,
          port: Number(process.env.LANDIBOT_PORT ?? 48180),
          dbReady: true,
          tripCount: db.listTrips().length,
          mah: mahHealth,
        });
        return true;
      }

      // 2. Bootstrap full workspace state from SQLite
      if (method === 'GET' && path === '/api/v1/bootstrap') {
        const trips = db.listTrips();
        const settings = db.getSettings(defaultSettings);
        const mahHealth = await mah.checkHealth();
        sendJson(res, 200, { trips, settings, mah: mahHealth });
        return true;
      }

      // 3. Reset demo data cleanly
      if (method === 'POST' && path === '/api/v1/demo/reset') {
        const seed = getSeedState();
        const currentSettings = db.getSettings(defaultSettings);
        db.resetAll(seed.trips, {
          ...seed.settings,
          locale: currentSettings.locale,
          onboardingCompleted: currentSettings.onboardingCompleted,
        });
        sendJson(res, 200, { trips: db.listTrips(), settings: db.getSettings(seed.settings) });
        return true;
      }

      // 4. MAH job ledger inspection
      if (method === 'GET' && path === '/api/v1/mah/jobs') {
        const tripId = url.searchParams.get('tripId') ?? undefined;
        sendJson(res, 200, { jobs: db.listMahJobs(tripId) });
        return true;
      }

      // 5. Create brand-new isolated trip (Home -> "开始探索")
      if (method === 'POST' && path === '/api/v1/trips') {
        const body = await readJsonBody<{
          condition: Omit<TripCondition, 'revision'>;
          pendingBookings?: BookingRecord[];
        }>(req);

        const trip = buildNewTrip({
          condition: body.condition,
          pendingBookings: body.pendingBookings ?? [],
        });
        db.saveTrip(trip);

        // The local deck is complete. Optional MAH dispatch can take up to 25s
        // and records its own status after the synchronous job ledger write.
        void mah.trackOrDispatchReadOnlyJob(db, {
          tripId: trip.id,
          kind: 'research',
          conditionRevision: trip.condition.revision,
          title: `LandiBot Explore · ${trip.name}`,
          description: `Read-only research for ${trip.condition.destination} (${trip.condition.days} days). Constraints: ${trip.condition.constraints ?? 'none'}`,
        }).catch(() => console.warn('[landibot-server] Could not record research task status'));

        sendJson(res, 201, { trip });
        return true;
      }

      // 6. Receipt AI parse (JSON or multipart/form-data)
      if (method === 'POST' && path === '/api/v1/receipts/parse') {
        const contentType = req.headers['content-type'] ?? '';
        let rawText = '';
        let fileName: string | undefined;
        let defaultCurrency = db.getSettings(defaultSettings).currency;
        let tripDestination: string | undefined;

        if (contentType.includes('multipart/form-data')) {
          const buf = await readRawBody(req);
          const parsedForm = parseMultipart(contentType, buf);
          rawText = parsedForm.fields.rawText ?? '';
          fileName = parsedForm.fileName;
          if (parsedForm.fields.defaultCurrency) defaultCurrency = parsedForm.fields.defaultCurrency;
          tripDestination = parsedForm.fields.tripDestination;
        } else {
          const body = await readJsonBody<{
            rawText?: string;
            fileName?: string;
            defaultCurrency?: string;
            tripDestination?: string;
          }>(req);
          rawText = body.rawText ?? '';
          fileName = body.fileName;
          if (body.defaultCurrency) defaultCurrency = body.defaultCurrency;
          tripDestination = body.tripDestination;
        }

        const result = parseReceiptServer({
          rawText,
          fileName,
          defaultCurrency,
          tripDestination,
        });
        sendJson(res, 200, result);
        return true;
      }

      if (method === 'PATCH' && path === '/api/v1/settings') {
        const settings = patchSettings(db, defaultSettings, await readJsonBody(req));
        sendJson(res, 200, { ok: true, settings });
        return true;
      }

      if (method === 'GET' && path === '/api/v1/mail/preview') {
        sendJson(res, 200, mail.preview(url.searchParams.get('tripId') ?? '', url.searchParams.get('timeZone') ?? ''));
        return true;
      }

      if (method === 'GET' && path === '/api/v1/mail') {
        sendJson(res, 200, mail.status(url.searchParams.get('tripId') ?? ''));
        return true;
      }

      if (method === 'POST' && path.startsWith('/api/v1/mail/')) {
        if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
          sendJson(res, 415, { code: 'JSON_REQUIRED', message: '请提交 JSON 格式的请求' });
          return true;
        }
        const result = await mail.command(path.slice('/api/v1/mail/'.length), await readJsonBody(req));
        sendJson(res, 200, result);
        return true;
      }

      // 8. Trip-scoped routes: /api/v1/trips/:tripId/...
      const tripMatch = path.match(/^\/api\/v1\/trips\/([^/]+)(\/.*)?$/);
      if (tripMatch) {
        const tripId = decodeURIComponent(tripMatch[1]);
        const sub = tripMatch[2] ?? '';

        // PUT /api/v1/trips/:tripId (persist full trip mutations: selections, manual day edits, etc.)
        if (method === 'PUT' && sub === '') {
          const body = await readJsonBody<{ trip: Trip }>(req);
          if (!body.trip || body.trip.id !== tripId) {
            sendJson(res, 400, { code: 'INVALID_TRIP', message: '行程数据不匹配' });
            return true;
          }
          const saved = db.saveTrip(body.trip);
          sendJson(res, 200, { trip: saved });
          return true;
        }

        // DELETE /api/v1/trips/:tripId
        if (method === 'DELETE' && sub === '') {
          db.deleteTrip(tripId);
          if (db.isEmpty()) {
            const seed = getSeedState();
            db.seedIfEmpty(seed.trips, seed.settings);
          }
          sendJson(res, 200, { ok: true, trips: db.listTrips() });
          return true;
        }

        const trip = db.getTrip(tripId);
        if (!trip) {
          sendJson(res, 404, { code: 'TRIP_NOT_FOUND', message: '未找到对应旅行计划' });
          return true;
        }

        // Queries never write a stale selection snapshot. The UI merges the
        // delta into its current trip and persists it via the normal PUT queue.
        if (method === 'POST' && sub === '/cards/discover') {
          const body = await readJsonBody<DiscoveryQuery & { revision: number }>(req);
          const validIds = (ids: unknown, max: number) => ids === undefined ||
            (Array.isArray(ids) && ids.length <= max && ids.every((id) => typeof id === 'string' && id.length <= 200));
          if (!body || !Number.isInteger(body.revision) ||
              (body.category !== undefined && !CATEGORIES.some(({ id }) => id === body.category)) ||
              !validIds(body.excludeCardIds, 1500) || !validIds(body.photoIds, 20)) {
            sendJson(res, 400, { code: 'INVALID_QUERY', message: '请检查地点查询条件' });
            return true;
          }
          const { destination, revision } = trip.condition;
          if (revision !== body.revision) {
            sendJson(res, 409, { code: 'STALE_TRIP', message: '旅行条件已更新，请重新加载' });
            return true;
          }
          try {
            const page = await discovery.query(destination, { ...body, locale: body.locale ?? db.getSettings(defaultSettings).locale });
            const latest = db.getTrip(tripId);
            if (!latest || latest.condition.revision !== revision || latest.condition.destination !== destination) {
              sendJson(res, 409, { code: 'STALE_TRIP', message: '旅行条件已更新，请重新加载' });
            } else sendJson(res, 200, page);
          } catch (error) {
            if (error instanceof DestinationResolutionError) {
              sendJson(res, 422, { code: error.code, message: error.message });
            } else if (error instanceof RateLimited) {
              res.setHeader('Retry-After', Math.max(1, Math.ceil((error.retryAt - Date.now()) / 1000)));
              sendJson(res, 429, { code: 'RATE_LIMITED', message: '资料源请求较多，请稍后重试' });
            } else {
              sendJson(res, 503, { code: 'DISCOVERY_FAILED', message: '当地资料暂时不可用，可稍后重试' });
            }
          }
          return true;
        }

        // POST /api/v1/trips/:tripId/cards/refresh
        if (method === 'POST' && sub === '/cards/refresh') {
          const body = await readJsonBody<{ category: CategoryId; excludeCardIds?: string[] }>(req);
          if (!CATEGORIES.some((c) => c.id === body.category) ||
              (body.excludeCardIds !== undefined && (!Array.isArray(body.excludeCardIds) ||
                body.excludeCardIds.some((id) => typeof id !== 'string')))) {
            sendJson(res, 400, { code: 'INVALID_CATEGORY', message: '请选择有效分类' });
            return true;
          }
          // Re-read after receiving the body so an in-flight click cannot roll back newer choices.
          const current = db.getTrip(tripId);
          if (!current) {
            sendJson(res, 404, { code: 'TRIP_NOT_FOUND', message: '未找到对应旅行计划' });
            return true;
          }
          const excluded = [
            ...(body.excludeCardIds?.length ? body.excludeCardIds : current.cards.map((card) => card.id)),
            ...Object.keys(current.selections),
          ];
          const cards = exploreCatalog.remaining(current.condition.destination, body.category, excluded).slice(0, MORE_COUNT);
          const merged = appendCards(current.cards, cards);
          if (merged !== current.cards) db.saveTrip({ ...current, cards: merged });
          sendJson(res, 200, { cards });
          return true;
        }

        // POST /api/v1/trips/:tripId/plan
        if (method === 'POST' && sub === '/plan') {
          const body = await readJsonBody<{
            selections?: Record<string, SelectionStatus>;
            bookings?: BookingRecord[];
            condition?: TripCondition;
          }>(req);

          const nextSelections = body.selections ?? trip.selections;
          const nextBookings = body.bookings ?? trip.bookings;
          const nextCondition = body.condition ?? trip.condition;

          const plan = generatePlanForTrip(
            { ...trip, selections: nextSelections, bookings: nextBookings, condition: nextCondition },
            nextSelections,
            nextBookings
          );

          await mah.trackOrDispatchReadOnlyJob(db, {
            tripId: trip.id,
            kind: 'plan',
            conditionRevision: nextCondition.revision,
            title: `LandiBot Plan · ${trip.name}`,
            description: `Deterministic & MAH planning check for ${trip.name}`,
          });

          const updated: Trip = {
            ...trip,
            selections: nextSelections,
            bookings: nextBookings,
            condition: nextCondition,
            itineraryDays: plan.itineraryDays,
            conflict: plan.conflict,
            savedTrace: plan.savedTrace,
            hasGeneratedItinerary: plan.status === 'ready' ? true : trip.hasGeneratedItinerary,
            status: plan.status === 'ready' && trip.status === 'exploring' ? 'draft' : trip.status,
            subtitleInMenu:
              plan.status === 'ready' && trip.status === 'exploring'
                ? `规划中 · ${nextCondition.days} 天`
                : trip.subtitleInMenu,
            lastScreen: plan.status === 'conflict' ? 'conflict' : 'itinerary',
          };
          db.saveTrip(updated);
          sendJson(res, 200, {
            status: plan.status,
            conflict: plan.conflict,
            savedTrace: plan.savedTrace,
            itineraryDays: plan.itineraryDays,
          });
          return true;
        }

        // POST /api/v1/trips/:tripId/conflicts/:conflictId/resolve
        const conflictResolveMatch = sub.match(/^\/conflicts\/([^/]+)\/resolve$/);
        if (method === 'POST' && conflictResolveMatch) {
          const body = await readJsonBody<{ choiceId: string; delegatedOnce?: boolean }>(req);
          const keepTea = body.choiceId === 'tea';
          const updatedDays = trip.itineraryDays.map((day, idx) => {
            if (idx !== 2) return day;
            const stops = [...day.stops];
            if (keepTea && stops[0]) {
              stops[0] = {
                ...stops[0],
                cardId: 'exp-tea',
                time: '15:45',
                title: '茶道体验 · 祇园茶室',
                area: '祇园',
                durationLabel: '75 分钟',
                badge: '仅周末',
                description: '在榻榻米茶室观看完整点茶礼仪，品尝宇治浓茶与干菓子。',
                photo: '/photos/tea-ceremony.jpg',
                photoPosition: 'center 76%',
                bookingId: trip.bookings.find((b) => b.cardId === 'exp-tea' && b.status !== 'cancelled')?.id,
                sourceName: '茶室官网',
                coords: { x: 256, y: 318 },
              };
            }
            return { ...day, stops };
          });

          const updated: Trip = {
            ...trip,
            conflict: trip.conflict
              ? {
                  ...trip.conflict,
                  resolvedChoiceId: body.choiceId,
                  delegatedOnce: Boolean(body.delegatedOnce),
                }
              : undefined,
            itineraryDays: updatedDays,
            hasGeneratedItinerary: true,
            status: trip.status === 'exploring' ? 'draft' : trip.status,
            lastScreen: 'itinerary',
          };
          db.saveTrip(updated);
          sendJson(res, 200, { itineraryDays: updatedDays });
          return true;
        }

        // POST /api/v1/trips/:tripId/days/:dateIso/replan
        const replanMatch = sub.match(/^\/days\/([^/]+)\/replan$/);
        if (method === 'POST' && replanMatch) {
          const dateIso = decodeURIComponent(replanMatch[1]);
          const body = await readJsonBody<{ day?: ItineraryDay }>(req);
          const targetDay =
            body.day ?? trip.itineraryDays.find((d) => d.dateIso === dateIso);
          if (!targetDay) {
            sendJson(res, 404, { code: 'DAY_NOT_FOUND', message: '未找到对应日期' });
            return true;
          }
          const replanned = replanDayLocalized(targetDay, trip.bookings);
          const nextDays = trip.itineraryDays.map((d) =>
            d.dateIso === dateIso ? replanned : d
          );
          db.saveTrip({ ...trip, itineraryDays: nextDays });
          sendJson(res, 200, { day: replanned });
          return true;
        }

        // PATCH /api/v1/trips/:tripId/days/:dateIso/stops/:visitId/transit
        const transitMatch = sub.match(/^\/days\/([^/]+)\/stops\/([^/]+)\/transit$/);
        if (method === 'PATCH' && transitMatch) {
          const dateIso = decodeURIComponent(transitMatch[1]);
          const visitId = decodeURIComponent(transitMatch[2]);
          const body = await readJsonBody<{ mode: TransitMode }>(req);
          const day = trip.itineraryDays.find((d) => d.dateIso === dateIso);
          if (!day) {
            sendJson(res, 404, { code: 'DAY_NOT_FOUND', message: '未找到对应日期' });
            return true;
          }
          const stopIdx = day.stops.findIndex((s) => s.visitId === visitId);
          if (stopIdx < 0 || !day.stops[stopIdx + 1]) {
            sendJson(res, 404, { code: 'STOP_NOT_FOUND', message: '未找到对应站点路段' });
            return true;
          }
          const transitLeg = computeTransitLeg(body.mode, day.stops[stopIdx], day.stops[stopIdx + 1]);
          const nextDays = trip.itineraryDays.map((d) =>
            d.dateIso !== dateIso
              ? d
              : {
                  ...d,
                  stops: d.stops.map((s, idx) =>
                    idx === stopIdx ? { ...s, transitToNext: transitLeg } : s
                  ),
                }
          );
          db.saveTrip({ ...trip, itineraryDays: nextDays });
          sendJson(res, 200, { transitLeg });
          return true;
        }

        // POST /api/v1/trips/:tripId/bookings
        if (method === 'POST' && sub === '/bookings') {
          const body = await readJsonBody<{ booking: BookingRecord }>(req);
          const incoming = body.booking;
          const exists = trip.bookings.some((b) => b.id === incoming.id);
          const savedBk: BookingRecord = {
            ...incoming,
            status: 'booked',
            verified: true,
          };
          const nextBookings = exists
            ? trip.bookings.map((b) => (b.id === savedBk.id ? savedBk : b))
            : [savedBk, ...trip.bookings];

          const newStartTime = savedBk.timeSlot.match(/(\d{1,2}:\d{2})/)?.[1] ?? null;
          const newStartMin = newStartTime ? parseTimeToMinutes(newStartTime) : null;

          const nextDays = trip.itineraryDays.map((day) => {
            const targetIdx = day.stops.findIndex((s) => s.bookingId === savedBk.id);
            if (targetIdx < 0) return day;
            const stops = day.stops.map((s, idx) =>
              idx === targetIdx
                ? { ...s, title: savedBk.title || s.title, time: newStartTime ?? s.time }
                : s
            );
            const clash =
              newStartMin !== null
                ? stops.find((o, idx) => {
                    if (idx === targetIdx) return false;
                    const om = parseTimeToMinutes(o.time);
                    return om !== null && Math.abs(om - newStartMin) < 95;
                  })
                : undefined;
            return {
              ...day,
              stops,
              dayConflict: clash
                ? {
                    anchorStopTitle: stops[targetIdx].title,
                    anchorTime: stops[targetIdx].time,
                    conflictingStopTitle: clash.title,
                    conflictingVisitId: clash.visitId,
                  }
                : undefined,
            };
          });

          const conflictResolved =
            (savedBk.id === 'bk-tea' && !savedBk.timeSlot.includes('15:45')) ||
            (savedBk.id === 'bk-pottery' && !savedBk.timeSlot.includes('14:00'));

          const updated: Trip = {
            ...trip,
            bookings: nextBookings,
            itineraryDays: nextDays,
            budget: recomputeBudget(nextBookings, trip.budget),
            conflict:
              conflictResolved && trip.conflict
                ? { ...trip.conflict, resolvedChoiceId: 'pottery' }
                : trip.conflict,
          };
          db.saveTrip(updated);
          sendJson(res, 200, { booking: savedBk });
          return true;
        }

        // DELETE /api/v1/trips/:tripId/bookings/:bookingId
        const bkDelMatch = sub.match(/^\/bookings\/([^/]+)$/);
        if (method === 'DELETE' && bkDelMatch) {
          const bookingId = decodeURIComponent(bkDelMatch[1]);
          const nextBookings = trip.bookings.map((b) =>
            b.id === bookingId
              ? { ...b, status: 'cancelled' as const, verified: false, amountPaidJpy: 0 }
              : b
          );
          const nextDays = trip.itineraryDays.map((day) => {
            const match = day.stops.find((s) => s.bookingId === bookingId);
            if (!match) return day;
            const isImported =
              match.visitId.startsWith('v-imp-') || match.visitId.startsWith('v-bk-');
            const stops = isImported
              ? day.stops.filter((s) => s.bookingId !== bookingId)
              : day.stops.map((s) => (s.bookingId === bookingId ? { ...s, badge: '需预约' } : s));
            return { ...day, stops, dayConflict: undefined };
          });

          const resolvedByCancel = bookingId === 'bk-pottery' || bookingId === 'bk-tea';
          const updated: Trip = {
            ...trip,
            bookings: nextBookings,
            itineraryDays: nextDays,
            budget: recomputeBudget(nextBookings, trip.budget),
            conflict:
              resolvedByCancel && trip.conflict
                ? {
                    ...trip.conflict,
                    resolvedChoiceId: bookingId === 'bk-pottery' ? 'tea' : 'pottery',
                  }
                : trip.conflict,
          };
          db.saveTrip(updated);
          sendJson(res, 200, { ok: true });
          return true;
        }

        // POST /api/v1/trips/:tripId/confirm
        if (method === 'POST' && sub === '/confirm') {
          const confirmed = db.confirmItineraryVersion(trip.id, trip.itineraryDays);
          if (!confirmed) {
            sendJson(res, 404, { code: 'TRIP_NOT_FOUND', message: '未找到对应旅行计划' });
            return true;
          }
          sendJson(res, 200, {
            itineraryVersion: 'active',
            versionNum: confirmed.versionNum,
            activeVersionNum: confirmed.versionNum,
          });
          return true;
        }

        // GET /api/v1/trips/:tripId/morning-schedule (dynamic morning time per day)
        if (method === 'GET' && sub === '/morning-schedule') {
          const schedule = trip.itineraryDays.map((day) => ({
            dateIso: day.dateIso,
            dateLabel: day.dateLabel,
            firstStopTime: day.stops[0]?.time ?? null,
            morningDispatchTime: computeDynamicMorningTime(day),
          }));
          sendJson(res, 200, { schedule });
          return true;
        }
      }

      sendJson(res, 404, { code: 'NOT_FOUND', message: 'Unknown API endpoint.' });
      return true;
    } catch (err) {
      if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { code: 'PAYLOAD_TOO_LARGE', message: '上传文件过大，请控制在 8MB 以内' });
        return true;
      }
      if (err instanceof MailError) {
        sendJson(res, err.status, { code: err.code, message: err.message });
        return true;
      }
      if (err instanceof VaultUnavailable) {
        sendJson(res, 503, { code: 'VAULT_UNAVAILABLE', message: err.message });
        return true;
      }
      // JSON parse errors and remote errors can include fragments of the original request.
      if (err instanceof SyntaxError) {
        sendJson(res, 400, { code: 'INVALID_JSON', message: '请求格式错误' });
        return true;
      }
      console.error('[landibot-server] API request failed');
      sendJson(res, 500, {
        code: 'INTERNAL_ERROR',
        message: '服务处理异常',
      });
      return true;
    }
  };
}
