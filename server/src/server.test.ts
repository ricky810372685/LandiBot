import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CATEGORIES, exploreCatalog } from '../../web/src/data/mockTrips.ts';
import { createTripDraft } from '../../web/src/data/newTrip.ts';
import { photoCredits } from '../../web/src/data/photoCredits.ts';
import { createLandiServer } from './index.ts';
import { computeDynamicMorningTime, replanDayLocalized } from './domain/planner.ts';
import { parseReceiptServer } from './domain/receiptParser.ts';
import type { CategoryId, ExploreCard, ItineraryDay, Trip } from './types.ts';

// Creation and planning tests never dispatch work to a configured MAH project.
process.env.MAH_LIVE_TASKS = '0';

async function startTestServer(staticDir?: string) {
  const ctx = createLandiServer({ port: 0, dbPath: ':memory:', staticDir });
  await new Promise<void>((resolve) => ctx.server.listen(0, '127.0.0.1', resolve));
  const addr = ctx.server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;
  return { ...ctx, baseUrl };
}

test('health & bootstrap return seeded SQLite trips and settings', async (t) => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => {
    server.close();
    db.close();
  });

  const healthRes = await fetch(`${baseUrl}/api/v1/health`);
  assert.equal(healthRes.status, 200);
  const health = (await healthRes.json()) as { ok: boolean; dbReady: boolean; tripCount: number };
  assert.equal(health.ok, true);
  assert.equal(health.dbReady, true);
  assert.ok(health.tripCount >= 4);

  const bootRes = await fetch(`${baseUrl}/api/v1/bootstrap`);
  assert.equal(bootRes.status, 200);
  const boot = (await bootRes.json()) as { trips: Array<{ id: string }>; settings: { currency: string } };
  assert.ok(boot.trips.some((tr) => tr.id === 'kyoto-2026'));
  assert.equal(boot.settings.currency, 'USD');
});

test('UI language is persisted independently of currency and map labels', async (t) => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => { server.close(); db.close(); });
  const read = async () => (await (await fetch(baseUrl + '/api/v1/bootstrap')).json()).settings;
  const patch = async (locale: string) => {
    const response = await fetch(baseUrl + '/api/v1/settings', {
      method: 'PATCH', body: JSON.stringify({ locale }),
    });
    assert.equal(response.status, 200);
  };
  const initial = await read();
  assert.equal(initial.locale, 'en');
  for (const locale of ['ja', 'fr', 'es', 'ko', 'zh-CN', 'zh-TW']) {
    await patch(locale);
    assert.deepEqual(await read(), { ...initial, locale });
  }
  await fetch(baseUrl + '/api/v1/demo/reset', { method: 'POST' });
  assert.equal((await read()).locale, 'zh-TW');
  await patch('invalid');
  assert.equal((await read()).locale, 'en');
});

test('onboarding completion persists in SQLite across bootstrap and demo resets', async (t) => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => {
    server.close();
    db.close();
  });

  const read = async () => (await (await fetch(`${baseUrl}/api/v1/bootstrap`)).json()).settings;
  assert.equal((await read()).onboardingCompleted, false);

  const patchRes = await fetch(`${baseUrl}/api/v1/settings`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      onboardingCompleted: true,
      googleMaps: { apiKey: 'AIzaTestKey123' },
      emailCompanion: { email: 'traveler@example.com' },
    }),
  });
  assert.equal(patchRes.status, 200);

  const saved = await read();
  assert.equal(saved.onboardingCompleted, true);
  assert.equal(saved.googleMaps.apiKey, '');
  assert.equal(saved.googleMaps.apiKeySet, true);
  assert.equal(db.vault.read('mapsKey'), 'AIzaTestKey123');
  assert.equal(saved.emailCompanion.email, 'traveler@example.com');

  await fetch(`${baseUrl}/api/v1/demo/reset`, { method: 'POST' });
  assert.equal((await read()).onboardingCompleted, true);
});

test('POST /api/v1/trips always creates an isolated brand-new trip even for Kyoto', async (t) => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => {
    server.close();
    db.close();
  });

  const res = await fetch(`${baseUrl}/api/v1/trips`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      condition: {
        destination: '京都，日本',
        destinationEn: 'KYOTO',
        origin: '旧金山',
        days: 4,
        startDateIso: '2026-12-01',
        endDateIso: '2026-12-04',
        dateRangeLabel: '12月1日–4日',
        guests: 2,
        constraints: '想看红叶，节奏慢一点',
      },
      pendingBookings: [],
    }),
  });
  assert.equal(res.status, 201);
  const { trip } = (await res.json()) as {
    trip: { id: string; hasGeneratedItinerary: boolean; status: string; itineraryDays: ItineraryDay[] };
  };

  assert.notEqual(trip.id, 'kyoto-2026');
  assert.equal(trip.hasGeneratedItinerary, false);
  assert.equal(trip.status, 'exploring');
  assert.equal(trip.itineraryDays.length, 4);
  assert.equal(trip.itineraryDays[0].dateIso, '2026-12-01');

  // Verify persisted in SQLite & MAH job ledger recorded
  const persisted = db.getTrip(trip.id);
  assert.ok(persisted);
  assert.equal(persisted?.condition.constraints, '想看红叶，节奏慢一点');
  assert.ok(!persisted.cards.some((c) => c.bookingBadge === '已预订' || c.sourceName.includes('确认函')));
  assert.ok(persisted.itineraryDays.every((day) => !day.arrivalTransit && !day.departureTransit &&
    day.baseStay.name === '住宿待定' && day.stops.every((s) => !s.bookingId)));
  assert.equal(persisted.conflict?.dateIso, '2026-12-03');
  assert.ok(persisted.conflict?.options.every((option) => !option.orderCode && !option.bookingId));
  assert.equal(db.getTrip('kyoto-2026')!.cards.find((c) => c.id === 'stay-higashiyama-machiya')?.bookingBadge, '已预订');
  const jobs = db.listMahJobs(trip.id);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].kind, 'research');
});

test('short and extended Kyoto drafts do not copy a missing day or repeat the sample itinerary', () => {
  const condition = { destination: '京都', startDateIso: '2027-02-01' };
  assert.equal(createTripDraft({ ...condition, days: 2 }).conflict, undefined);
  const week = createTripDraft({ ...condition, days: 7 });
  assert.equal(week.itineraryDays.length, 7);
  assert.ok(week.itineraryDays.slice(5).every((day) => day.stops.length === 0));
  const visits = week.itineraryDays.flatMap((day) => day.stops.map((stop) => stop.visitId));
  assert.equal(new Set(visits).size, visits.length);
});

test('receipt parser auto-infers category/timezone and keeps unknown price undefined (never 0)', () => {
  const withPrice = parseReceiptServer({
    rawText: 'Booking #JL-4920\nJapan Airlines JL001 SFO -> KIX\nDate: 2026-11-17 12:35 PST\nTotal: USD 1,840',
    defaultCurrency: 'USD',
  });
  assert.equal(withPrice.parsed.category, 'flight');
  assert.equal(withPrice.parsed.amount, 1840);
  assert.equal(withPrice.parsed.currency, 'USD');

  const withoutPrice = parseReceiptServer({
    rawText: 'Reservation\n祇园怀石晚餐\nDate: 2026-11-19 18:30 JST\nNote: Seasonal menu billed on site',
    defaultCurrency: 'USD',
  });
  assert.equal(withoutPrice.parsed.category, 'activity');
  assert.equal(withoutPrice.parsed.amount, undefined);
  assert.ok(withoutPrice.uncertainFields.includes('amount'));
});

test('single-day localized replan strictly preserves booked anchor time and clears overlap', () => {
  const day: ItineraryDay = {
    dateIso: '2026-11-19',
    dateLabel: '11月19日',
    weekdayLabel: '周四',
    areaSummary: '东山区',
    walkSummary: '',
    baseStay: { name: '东山町家民宿', sub: '', coords: { x: 200, y: 200 } },
    dayConflict: {
      anchorStopTitle: '和菓子茶寮预约',
      anchorTime: '15:45',
      conflictingStopTitle: '清水寺与二年坂',
      conflictingVisitId: 'v-flex',
    },
    stops: [
      {
        visitId: 'v-booked',
        time: '15:45',
        title: '和菓子茶寮预约',
        area: '东山',
        durationLabel: '75 分钟',
        sourceTag: 'liked',
        badge: '已预订',
        description: '',
        photo: null,
        bookingId: 'bk-locked',
        sourceName: 'user',
        verifiedAt: '2026-12-18',
        coords: { x: 290, y: 250 },
      },
      {
        visitId: 'v-flex',
        time: '16:00',
        title: '清水寺与二年坂',
        area: '东山',
        durationLabel: '90 分钟',
        sourceTag: 'liked',
        description: '',
        photo: null,
        sourceName: 'user',
        verifiedAt: '2026-12-18',
        coords: { x: 350, y: 310 },
      },
    ],
  };

  const replanned = replanDayLocalized(day, [
    {
      id: 'bk-locked',
      orderCode: '#BK-1',
      title: '和菓子茶寮预约',
      branchName: '东山',
      dateLabel: '2026-11-19',
      timeSlot: '15:45',
      timezone: 'Asia/Tokyo (JST)',
      guests: 2,
      status: 'booked',
      rawReceiptText: '',
      verified: true,
    },
  ]);

  assert.equal(replanned.dayConflict, undefined);
  const locked = replanned.stops.find((s) => s.visitId === 'v-booked');
  const flex = replanned.stops.find((s) => s.visitId === 'v-flex');
  assert.equal(locked?.time, '15:45'); // Booked anchor MUST NOT move!
  assert.notEqual(flex?.time, '16:00'); // Flexible stop moved cleanly away from overlap!
});

test('dynamic morning briefing time derives from first stop minus 75m (default 08:30)', () => {
  const earlyDay = { stops: [{ time: '08:30' }] } as unknown as ItineraryDay;
  assert.equal(computeDynamicMorningTime(earlyDay), '07:15');

  const lateDay = { stops: [{ time: '14:00' }] } as unknown as ItineraryDay;
  assert.equal(computeDynamicMorningTime(lateDay), '08:30');
});

test('versioned itinerary confirmation persists immutable version snapshots in SQLite', async (t) => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => {
    server.close();
    db.close();
  });

  const c1 = await fetch(`${baseUrl}/api/v1/trips/kyoto-2026/confirm`, { method: 'POST' });
  assert.equal(c1.status, 200);
  const b1 = (await c1.json()) as { itineraryVersion: string; versionNum: number };
  assert.equal(b1.itineraryVersion, 'active');
  assert.equal(b1.versionNum, 1);

  const c2 = await fetch(`${baseUrl}/api/v1/trips/kyoto-2026/confirm`, { method: 'POST' });
  const b2 = (await c2.json()) as { versionNum: number };
  assert.equal(b2.versionNum, 2);

  const versions = db.listItineraryVersions('kyoto-2026');
  assert.equal(versions.length, 2);
});

async function postJson(baseUrl: string, path: string, body: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

test('a slow background research dispatch does not block the initial deck', async (t) => {
  const { server, db, baseUrl, mah } = await startTestServer();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  t.after(() => { release(); server.close(); db.close(); });
  const record = mah.trackOrDispatchReadOnlyJob.bind(mah);
  mah.trackOrDispatchReadOnlyJob = async (...args) => {
    const job = await record(...args);
    await gate;
    return job;
  };
  const condition = db.getTrip('kyoto-2026')!.condition;
  const res = await fetch(baseUrl + '/api/v1/trips', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ condition }), signal: AbortSignal.timeout(3000),
  });
  assert.equal(res.status, 201);
  const { trip } = await res.json() as { trip: Trip };
  assert.equal(trip.cards.length, 65);
  assert.equal(db.listMahJobs(trip.id).length, 1);
});

test('Kyoto offers full categories and appends unique candidates until exhausted', async (t) => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => { server.close(); db.close(); });
  const trip = db.getTrip('kyoto-2026')!;
  const targets: Record<CategoryId, number> = {
    sights: 15, food: 15, sweets: 8, experiences: 10, events: 1, shopping: 8, stays: 6,
  };
  for (const { id } of CATEGORIES) assert.ok(trip.cards.filter((c) => c.category === id).length >= targets[id], id);
  const original = trip.cards.map((c) => c.id);
  const seen = new Set(original);
  let batches = 0;
  for (let attempt = 0; attempt < 20; attempt++) {
    const res = await postJson(baseUrl, `/api/v1/trips/${trip.id}/cards/refresh`, {
      category: 'sights', excludeCardIds: [...seen],
    });
    assert.equal(res.status, 200);
    const { cards } = await res.json() as { cards: ExploreCard[] };
    if (!cards.length) break;
    batches++;
    for (const card of cards) {
      assert.equal(card.category, 'sights');
      assert.ok(!seen.has(card.id), `repeated ${card.id}`);
      seen.add(card.id);
    }
  }
  assert.ok(batches >= 2, 'at least two additional batches');
  const saved = db.getTrip(trip.id)!;
  assert.deepEqual(saved.cards.slice(0, original.length).map((c) => c.id), original);
  assert.equal(new Set(saved.cards.map((c) => c.id)).size, saved.cards.length);
  const exhausted = await postJson(baseUrl, `/api/v1/trips/${trip.id}/cards/refresh`, {
    category: 'sights', excludeCardIds: [...seen],
  });
  assert.deepEqual((await exhausted.json() as { cards: ExploreCard[] }).cards, []);
  for (const body of [{ category: 'unknown' }, { category: 'food', excludeCardIds: ['ok', 1] }]) {
    assert.equal((await postJson(baseUrl, `/api/v1/trips/${trip.id}/cards/refresh`, body)).status, 400);
  }
});

test('liked cards survive additional discovery, bootstrap reload and planning with complete trace', async (t) => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => { server.close(); db.close(); });
  const trip = db.getTrip('kyoto-2026')!;
  const liked = ['sights', 'food', 'stays'].map((category) => trip.cards.find((c) => c.category === category)!);
  trip.selections = Object.fromEntries(liked.map((card) => [card.id, 'liked']));
  trip.savedTrace = [];
  const put = await fetch(`${baseUrl}/api/v1/trips/${trip.id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trip }),
  });
  assert.equal(put.status, 200);
  for (const card of liked) {
    for (let batch = 0; batch < 2; batch++) {
      const current = db.getTrip(trip.id)!;
      const res = await postJson(baseUrl, `/api/v1/trips/${trip.id}/cards/refresh`, {
        category: card.category, excludeCardIds: current.cards.map((c) => c.id),
      });
      assert.equal(res.status, 200);
      assert.ok((await res.json() as { cards: ExploreCard[] }).cards.every((c) => c.category === card.category));
    }
  }
  const boot = await fetch(`${baseUrl}/api/v1/bootstrap`);
  const reloaded = (await boot.json() as { trips: Trip[] }).trips.find((item) => item.id === trip.id)!;
  for (const card of liked) {
    assert.equal(reloaded.selections[card.id], 'liked');
    assert.ok(reloaded.cards.find((c) => c.id === card.id)?.story);
  }
  const plan = await postJson(baseUrl, `/api/v1/trips/${trip.id}/plan`, {});
  assert.equal(plan.status, 200);
  const result = await plan.json() as { savedTrace: Trip['savedTrace'] };
  assert.deepEqual(new Set(result.savedTrace.map((c) => c.cardId)), new Set(liked.map((c) => c.id)));
  assert.ok(result.savedTrace.every((item) => item.status === 'scheduled' || !!item.unscheduledReason));
  assert.deepEqual(db.getTrip(trip.id)!.savedTrace, result.savedTrace);
});

test('creation and additional discovery remain isolated by destination', async (t) => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => { server.close(); db.close(); });
  const kyotoIds = new Set(db.getTrip('kyoto-2026')!.cards.map((c) => c.id));
  for (const destination of ['东京，日本', '上海，中国', '未知测试目的地']) {
    const condition = { destination, origin: '测试出发地', days: 3, guests: 2,
      startDateIso: '2027-04-05', endDateIso: '2027-04-07', dateRangeLabel: '4月5日–7日' };
    const res = await postJson(baseUrl, '/api/v1/trips', { condition, pendingBookings: [] });
    assert.equal(res.status, 201);
    const { trip } = await res.json() as { trip: Trip };
    assert.equal(trip.condition.destination, destination);
    assert.ok(trip.cards.length > 20);
    assert.ok(trip.cards.every((c) => !kyotoIds.has(c.id) && !/京都/.test(c.area)));
    assert.ok(trip.itineraryDays.every((day) => day.stops.length === 0));
    assert.equal(trip.itineraryDays[0].dateIso, '2027-04-05');
    const city = trip.cards.filter((c) => c.id.startsWith('city-'));
    assert.equal(city.length > 0, destination !== '未知测试目的地');
    const refresh = await postJson(baseUrl, `/api/v1/trips/${trip.id}/cards/refresh`, {
      category: 'sights', excludeCardIds: trip.cards.map((c) => c.id),
    });
    assert.equal(refresh.status, 200);
    const { cards } = await refresh.json() as { cards: ExploreCard[] };
    assert.ok(cards.length > 0);
    assert.ok(cards.every((c) => c.category === 'sights' && !kyotoIds.has(c.id)));
    if (!city.length) assert.ok([...trip.cards, ...cards].every((c) => c.kind === 'experience' && c.photo === null));
  }
});

test('legacy replacement restores liked cards and preserves custom cards and order', async (t) => {
  const { server, db } = await startTestServer();
  t.after(() => { server.close(); db.close(); });
  const trip = db.getTrip('kyoto-2026')!;
  const original = trip.cards.find((c) => c.id === 'exp-tea')!;
  const alternate = exploreCatalog.remaining('京都，日本', 'sights', trip.cards.map((c) => c.id))[0];
  const custom: ExploreCard = { ...original, id: 'user-custom-card', title: '用户自定义课程', photo: null };
  trip.cards = [custom, alternate];
  trip.selections = { [original.id]: 'liked' };
  trip.savedTrace = [];
  db.saveTrip(trip);
  const recovered = db.getTrip(trip.id)!;
  assert.deepEqual(recovered.cards.slice(0, 2).map((c) => c.id), [custom.id, alternate.id]);
  assert.equal(recovered.cards.find((c) => c.id === custom.id)?.title, custom.title);
  assert.ok(recovered.cards.some((c) => c.id === original.id));
  for (const { id } of CATEGORIES) assert.ok(recovered.cards.some((c) => c.category === id));
  assert.deepEqual(db.getTrip(trip.id)!.cards.map((c) => c.id), recovered.cards.map((c) => c.id));
});

test('local catalog photos exist and imported photographs retain attribution', () => {
  const kyoto = CATEGORIES.flatMap(({ id }) => exploreCatalog.remaining('京都', id, []));
  assert.ok(kyoto.every((card) => card.photo), 'every Kyoto option has a local photograph');
  assert.equal(new Set(kyoto.map((card) => card.id)).size, kyoto.length);
  const cards = ['京都，日本', '东京，日本', '上海，中国', '巴黎，法国', '北京', '大阪', '杭州', '波特兰', '巴厘岛'].flatMap((destination) =>
    CATEGORIES.flatMap(({ id }) => exploreCatalog.remaining(destination, id, [])));
  for (const card of cards) {
    if (!card.photo) continue;
    assert.ok(card.photo.startsWith('/photos/'), card.id);
    const asset = new URL(`../../web/public${card.photo.split('?')[0]}`, import.meta.url);
    assert.ok(existsSync(asset), `${card.id} image exists`);
    if (!/\/(kyoto|cities)\//.test(card.photo)) {
      const key = card.photo.split('/').pop()!.split('.')[0];
      for (const suffix of ['', '-sm']) {
        assert.ok(existsSync(new URL(`../../web/public/photos/optimized/${key}${suffix}.webp`, import.meta.url)),
          `${key}${suffix} optimized image exists`);
      }
      continue;
    }
    assert.ok(existsSync(new URL(`../../web/public/photos/optimized/${card.id}-sm.webp`, import.meta.url)),
      `${card.id} thumbnail exists`);
    const credit = photoCredits[card.id];
    assert.ok(credit?.author && credit.license, `${card.id} has attribution`);
    assert.ok(credit.source.startsWith('https://commons.wikimedia.org/wiki/File:'));
    assert.ok(credit.licenseUrl.startsWith('https://creativecommons.org/'));
  }
});

test('static hosting caches images, returns real image 404s and keeps the application route fallback', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'Landi 图片 '));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  writeFileSync(join(folder, 'index.html'), '<main>app</main>');
  writeFileSync(join(folder, 'example.webp'), 'webp sample');
  const { server, db, baseUrl } = await startTestServer(folder);
  t.after(() => { server.close(); db.close(); });
  const photo = await fetch(baseUrl + '/example.webp');
  assert.equal(photo.headers.get('content-type'), 'image/webp');
  assert.match(photo.headers.get('cache-control') ?? '', /max-age=[1-9]/);
  assert.equal(await photo.text(), 'webp sample');
  const cached = await fetch(baseUrl + '/example.webp', {
    headers: { 'If-None-Match': photo.headers.get('etag')! },
  });
  assert.equal(cached.status, 304);
  assert.equal((await fetch(baseUrl + '/photos/not-found.webp')).status, 404);
  assert.equal(await (await fetch(baseUrl + '/trips')).text(), '<main>app</main>');
  const bootstrap = await fetch(baseUrl + '/api/v1/bootstrap');
  assert.equal(bootstrap.headers.get('cache-control'), 'no-store');
});

test('API feedback follows the saved UI locale without modifying trip data', async t => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => { server.close(); db.close(); });
  const initial = db.getTrip('kyoto-2026');
  const missing = () => fetch(baseUrl + '/api/v1/trips/missing/discovery?category=sights');
  const invalid = () => fetch(baseUrl + '/api/v1/settings', { method: 'PATCH', body: '{' });
  assert.equal((await (await invalid()).json()).message, 'Invalid request format.');
  assert.equal((await (await missing()).json()).message, 'Trip not found.');
  await fetch(baseUrl + '/api/v1/settings', { method: 'PATCH', body: JSON.stringify({ locale: 'zh-CN' }) });
  assert.equal((await (await invalid()).json()).message, '请求格式错误');
  assert.equal((await (await missing()).json()).message, '未找到对应旅行计划');
  assert.deepEqual(db.getTrip('kyoto-2026'), initial);
});
