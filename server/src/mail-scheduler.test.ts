import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LandiDatabase } from './db/database.ts';
import { MailService } from './mail/service.ts';
import type { MailTransport, MailMessage } from './mail/transport.ts';
import type { Trip, ItineraryStop } from './types.ts';
import { INITIAL_SETTINGS } from '../../web/src/data/mockTrips.ts';

const email = 'traveller@example.com';
const time = (clock: string) => Date.parse(`2028-05-20T${clock}:00Z`);
function visit(id: string, clock: string): ItineraryStop {
  return { visitId: id, cardId: id, time: clock, title: `虚构${id}`, area: '', durationLabel: '', sourceTag: 'liked',
    description: '', photo: null, sourceName: '', verifiedAt: '', coords: { x: 0, y: 0 } };
}
function tripFixture(id = 'trip-a'): Trip {
  return {
    id, name: `虚构旅行${id}`, coverPhoto: '', status: 'draft', subtitleInMenu: '',
    condition: { revision: 1, destination: '虚构城', origin: '虚构起点', days: 1, dateRangeLabel: '', guests: 2 },
    lastScreen: 'itinerary', cards: [], selections: {}, activeCategory: 'food',
    activeCardIndexByCategory: { sights: 0, food: 0, sweets: 0, experiences: 0, events: 0, shopping: 0, stays: 0 },
    undoStack: [], itineraryVersion: 'draft', hasGeneratedItinerary: true,
    itineraryDays: [{ dateIso: '2028-05-20', dateLabel: '', weekdayLabel: '', areaSummary: '', walkSummary: '',
      baseStay: { name: '虚构酒店', sub: '', coords: { x: 0, y: 0 } },
      arrivalTransit: { mode: 'bus', summary: '', detail: '', departTime: '09:00', arriveTime: '09:30' },
      departureTransit: { mode: 'train', summary: '', detail: '', departTime: '17:00', arriveTime: '18:00', toLabel: '虚构车站' },
      stops: [visit('garden', '09:30'), visit('meal', '12:00'), visit('workshop', '15:00'), visit('evening', '16:00')],
    }], bookings: [], prepItems: [], budget: { currency: 'CNY', paidAmount: 0, confirmedDueAmount: 0, estimatedAmount: 0, unknownItemsCount: 0 },
    savedTrace: [{ cardId: 'meal', title: '虚构餐馆', category: 'food', photo: null, status: 'scheduled' }],
  };
}
function saveConfirmed(db: LandiDatabase, trip: Trip) {
  db.saveTrip(trip);
  const saved = db.confirmItineraryVersion(trip.id, trip.itineraryDays);
  assert.ok(saved);
  return saved.trip;
}
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(r => { resolve = r; });
  return { promise, resolve };
}

async function harness(t: TestContext, options: { path?: string; confirmed?: boolean; trip?: Trip } = {}) {
  const db = new LandiDatabase(options.path ?? ':memory:');
  let closed = false;
  const close = () => { if (!closed) { db.close(); closed = true; } };
  t.after(close);
  const clock = { now: time('07:00') };
  const sent: MailMessage[] = [];
  let handler: MailTransport = async () => ({ status: 'accepted', receipt: 'synthetic-receipt' });
  const transport: MailTransport = async (config, message) => {
    sent.push({ ...message });
    return handler(config, message);
  };
  const service = new MailService(db, { transport, now: () => clock.now });
  const trip = options.trip ?? tripFixture();
  if (options.confirmed === false) db.saveTrip(trip);
  else saveConfirmed(db, trip);
  await service.command('config', { tripId: trip.id, emailCompanion: {
    email, provider: 'resend', resendApiKey: 'synthetic-test-key', senderEmail: 'sender@example.com',
    morningBrief: true, transitReminder: true, diningReminder: true, importantAlerts: true,
  } });
  const settings = db.getSettings(INITIAL_SETTINGS);
  settings.locale = 'zh-CN';
  db.saveSettings(settings);
  await service.command('request-code', { tripId: trip.id, email });
  const code = sent.at(-1)!.text.match(/\b\d{6}\b/)?.[0];
  assert.ok(code);
  await service.command('verify', { tripId: trip.id, email, code });
  sent.length = 0;
  const subscribe = (action: 'enable' | 'pause' | 'disable', tripId = trip.id) => service.command('subscription', { tripId, email, action, timeZone: 'UTC' });
  return { db, service, clock, sent, trip, subscribe, transport, close,
    setHandler(next: MailTransport) { handler = next; },
    records: () => db.db.prepare('SELECT * FROM mail_deliveries WHERE trip_id IS NOT NULL ORDER BY at,rowid').all(),
  };
}

test('real confirmed itinerary schedules all four mail types without reading provider or network', async t => {
  const trip = tripFixture();
  trip.itineraryDays[0].dayConflict = { anchorStopTitle: '虚构meal', anchorTime: '12:00', conflictingStopTitle: '虚构workshop', conflictingVisitId: 'workshop' };
  const h = await harness(t, { trip });
  await h.subscribe('enable');
  await h.service.runDue();
  assert.equal(h.sent.length, 1); // The existing unresolved conflict needs action immediately.
  h.clock.now = time('07:45'); await h.service.runDue();
  h.clock.now = time('11:15'); await h.service.runDue();
  h.clock.now = time('16:45'); await h.service.runDue();
  assert.deepEqual(h.records().map(r => r.kind), ['importantAlerts', 'morningBrief', 'diningReminder', 'transitReminder']);
  assert.ok(h.records().every(r => r.status === 'accepted'));
  assert.match(h.sent[1].text, /09:00.*虚构酒店/);
  assert.match(h.sent[2].text, /12:00.*虚构meal/);
  assert.match(h.sent[3].text, /17:00.*虚构车站/);
  assert.equal(h.service.status(trip.id).lastCheckAt, new Date(time('16:45')).toISOString());
});

test('confirmed database versions are required and a later client draft cannot replace their content', async t => {
  const h = await harness(t, { confirmed: false });
  await assert.rejects(h.subscribe('enable'), { code: 'UNCONFIRMED_TRIP' });
  saveConfirmed(h.db, h.trip);
  await h.subscribe('enable');
  const draft = h.db.getTrip(h.trip.id)!;
  draft.status = 'draft'; draft.itineraryVersion = 'draft';
  draft.itineraryDays[0].stops[0].title = 'UNCONFIRMED-EDIT';
  h.db.saveTrip(draft);
  h.clock.now = time('07:45'); await h.service.runDue();
  assert.equal(h.sent.length, 1);
  assert.match(h.sent[0].text, /虚构garden/);
  assert.doesNotMatch(h.sent[0].text, /UNCONFIRMED-EDIT/);
});

test('unchanged visits and merged route coverage are deduplicated across active versions', async t => {
  const trip = tripFixture();
  trip.itineraryDays[0].stops[0].transitToNext = { mode: 'walk', summary: '', detail: '', departTime: '11:30', arriveTime: '12:00' };
  const h = await harness(t, { trip });
  await h.subscribe('enable');
  h.clock.now = time('11:15'); await h.service.runDue();
  assert.equal(h.sent.length, 1);
  assert.ok(JSON.parse(String(h.records()[0].covered)).length >= 2);
  const latest = h.db.getTrip(trip.id)!;
  latest.itineraryDays[0].stops.push(visit('additional', '19:00'));
  h.db.confirmItineraryVersion(trip.id, latest.itineraryDays);
  await h.service.runDue();
  await h.service.command('config', { tripId: trip.id, emailCompanion: { diningReminder: false } });
  await h.service.runDue(); // The previously merged transit must not reappear on its own.
  assert.equal(h.sent.length, 1);
  assert.equal(h.records().length, 1);
});

test('overlapping and repeated runDue calls claim each event once', async t => {
  const h = await harness(t);
  await h.subscribe('enable');
  const entered = deferred(); const release = deferred();
  h.setHandler(async () => { entered.resolve(); await release.promise; return { status: 'accepted', receipt: 'one' }; });
  h.clock.now = time('07:45');
  const first = h.service.runDue(); await entered.promise;
  await Promise.all([h.service.runDue(), h.service.runDue()]);
  assert.equal(h.sent.length, 1);
  release.resolve(); await first;
  await h.service.runDue();
  assert.equal(h.sent.length, 1);
  assert.equal(h.records().length, 1);
});

test('expired morning, meal and transit windows are not replayed', async t => {
  const h = await harness(t);
  await h.subscribe('enable');
  h.clock.now = time('10:00'); await h.service.runDue();
  h.clock.now = time('11:16'); await h.service.runDue();
  h.clock.now = time('16:46'); await h.service.runDue();
  assert.deepEqual(h.sent, []);
  assert.deepEqual(h.records(), []);
});

test('pause, resume, disable, archive and separate trip consent isolate their effects', async t => {
  const h = await harness(t);
  const second = tripFixture('trip-b'); saveConfirmed(h.db, second);
  await h.subscribe('enable');
  await h.subscribe('pause');
  h.clock.now = time('07:45'); await h.service.runDue();
  assert.equal(h.sent.length, 0);
  assert.equal(h.service.status(second.id).emailCompanion.enabled, false);
  await h.subscribe('enable'); await h.service.runDue();
  assert.equal(h.sent.length, 1);
  assert.equal(h.records()[0].trip_id, h.trip.id);
  await h.subscribe('disable');
  h.clock.now = time('11:15'); await h.service.runDue();
  assert.equal(h.sent.length, 1);
  await h.subscribe('enable', second.id); await h.service.runDue();
  assert.equal(h.sent.length, 2);
  assert.equal(h.records()[1].trip_id, second.id);
  const archived = h.db.getTrip(second.id)!; archived.status = 'past'; h.db.saveTrip(archived);
  h.clock.now = time('16:45'); await h.service.runDue();
  assert.equal(h.sent.length, 2);
  assert.equal(h.service.status(second.id).emailCompanion.enabled, false);
  await assert.rejects(h.subscribe('enable', second.id), { code: 'UNCONFIRMED_TRIP' });
});

test('a clearly temporary failure retries once after two minutes with the same dispatch ID', async t => {
  const h = await harness(t);
  await h.subscribe('enable');
  h.setHandler(async () => ({ status: 'failed', retryable: true, reason: 'temporary test failure' }));
  h.clock.now = time('07:45'); await h.service.runDue();
  assert.equal(h.sent.length, 1);
  h.clock.now = time('07:46'); await h.service.runDue(); assert.equal(h.sent.length, 1);
  h.clock.now = time('07:47'); await h.service.runDue(); assert.equal(h.sent.length, 2);
  h.clock.now = time('07:49'); await h.service.runDue(); assert.equal(h.sent.length, 2);
  assert.equal(h.sent[0].id, h.sent[1].id);
  assert.equal(h.records()[0].attempts, 2);
  assert.equal(h.records()[0].retry_at, null);
});

test('unknown or thrown provider outcomes never cause another submission', async t => {
  for (const throws of [false, true]) {
    const h = await harness(t);
    await h.subscribe('enable');
    h.setHandler(async () => { if (throws) throw new Error('simulated lost receipt'); return { status: 'unknown', reason: 'lost receipt' }; });
    h.clock.now = time('07:45'); await h.service.runDue();
    h.clock.now = time('07:48'); await h.service.runDue();
    await h.service.runDue();
    assert.equal(h.sent.length, 1);
    assert.equal(h.records()[0].status, 'unknown');
    assert.equal(h.records()[0].retry_at, null);
  }
});

test('pause committed during provider I/O blocks the next currently due message', async t => {
  const trip = tripFixture();
  trip.itineraryDays[0].dayConflict = { anchorStopTitle: '虚构garden', anchorTime: '09:30', conflictingStopTitle: '虚构workshop', conflictingVisitId: 'workshop' };
  const h = await harness(t, { trip });
  await h.subscribe('enable');
  const entered = deferred(); const release = deferred();
  h.setHandler(async () => { entered.resolve(); await release.promise; return { status: 'accepted', receipt: 'started-before-pause' }; });
  h.clock.now = time('07:45'); const pending = h.service.runDue(); await entered.promise;
  await h.subscribe('pause'); release.resolve(); await pending;
  assert.equal(h.sent.length, 1);
  assert.equal(h.records()[0].kind, 'importantAlerts');
  await h.service.runDue(); assert.equal(h.sent.length, 1);
});

test('disk restart rechecks the latest confirmed plan, skips downtime expiry and preserves unknown claims', async t => {
  const previousKey = process.env.LANDIBOT_MASTER_KEY;
  process.env.LANDIBOT_MASTER_KEY = randomBytes(32).toString('base64');
  const dir = mkdtempSync(join(tmpdir(), 'LandiBot 调度 test '));
  t.after(() => { if (previousKey === undefined) delete process.env.LANDIBOT_MASTER_KEY; else process.env.LANDIBOT_MASTER_KEY = previousKey; rmSync(dir, { recursive: true, force: true }); });
  const path = join(dir, 'mail.sqlite');
  const h = await harness(t, { path });
  await h.subscribe('enable');
  h.clock.now = time('07:45'); await h.service.runDue();
  // Simulate exit after entering sending, before a definitive provider result.
  h.db.db.prepare("UPDATE mail_deliveries SET status='sending' WHERE trip_id=?").run(h.trip.id);
  const latest = h.db.getTrip(h.trip.id)!;
  latest.itineraryDays[0].departureTransit!.departTime = '18:00';
  latest.itineraryDays[0].departureTransit!.arriveTime = '19:00';
  h.db.confirmItineraryVersion(h.trip.id, latest.itineraryDays);
  h.close();
  const reopened = new LandiDatabase(path); t.after(() => reopened.close());
  const resumed = new MailService(reopened, { transport: h.transport, now: () => h.clock.now });
  h.clock.now = time('07:51'); await resumed.runDue();
  assert.equal(h.sent.length, 1);
  assert.equal(reopened.db.prepare('SELECT status FROM mail_deliveries WHERE trip_id=?').get(h.trip.id)!.status, 'unknown');
  h.clock.now = time('11:16'); await resumed.runDue();
  h.clock.now = time('16:45'); await resumed.runDue();
  assert.equal(h.sent.length, 1);
  h.clock.now = time('17:45'); await resumed.runDue();
  assert.equal(h.sent.length, 2);
  assert.match(h.sent[1].text, /18:00/);
  assert.equal(resumed.status(h.trip.id).emailCompanion.enabled, true);
});

test('an accepted morning brief covers the first departure without another submission', async t => {
  const h = await harness(t); await h.subscribe('enable');
  h.clock.now = time('07:45'); await h.service.runDue();
  assert.equal(h.records()[0].status, 'accepted');
  assert.ok(JSON.parse(String(h.records()[0].covered)).length > 0);
  h.clock.now = time('08:45'); await h.service.runDue();
  assert.equal(h.sent.length, 1);
  assert.deepEqual(h.records().map(r => r.kind), ['morningBrief']);
});

test('a clearly failed morning brief still permits first departure after permanent or repeated temporary failure', async t => {
  for (const retryable of [false, true]) {
    const h = await harness(t); await h.subscribe('enable');
    h.setHandler(async (_config, message) => message.subject.includes('今日行程')
      ? { status: 'failed', retryable, reason: 'explicit test rejection' }
      : { status: 'accepted', receipt: 'departure-accepted' });
    h.clock.now = time('07:45'); await h.service.runDue();
    if (retryable) { h.clock.now = time('07:47'); await h.service.runDue(); }
    assert.equal(h.records()[0].status, 'failed');
    assert.equal(h.records()[0].attempts, retryable ? 2 : 1);
    h.clock.now = time('08:45'); await h.service.runDue();
    assert.equal(h.sent.length, retryable ? 3 : 2);
    assert.deepEqual(h.records().map(r => r.kind), ['morningBrief', 'transitReminder']);
    assert.equal(h.records()[1].status, 'accepted');
    assert.match(h.sent.at(-1)!.text, /虚构酒店.*09:00/);
    await h.service.runDue();
    assert.equal(h.sent.length, retryable ? 3 : 2);
  }
});

test('an unknown morning outcome retains first departure coverage without risking duplicate guidance', async t => {
  const h = await harness(t); await h.subscribe('enable');
  h.setHandler(async () => ({ status: 'unknown', reason: 'receipt missing' }));
  h.clock.now = time('07:45'); await h.service.runDue();
  assert.equal(h.records()[0].status, 'unknown');
  h.clock.now = time('08:45'); await h.service.runDue();
  assert.equal(h.sent.length, 1);
  assert.deepEqual(h.records().map(r => r.kind), ['morningBrief']);
});
