import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialTrips, INITIAL_SETTINGS } from '../../web/src/data/mockTrips.ts';
import { planReminders, suggestTimeZone, validTimeZone } from './mail/reminders.ts';
import type { Trip, UserSettings, ItineraryStop, BookingRecord } from './types.ts';

const at = (time: string) => Date.parse(`2028-05-20T${time}:00Z`);
function stop(id: string, time: string, title = id): ItineraryStop {
  return { visitId: id, cardId: id, time, title, area: '', durationLabel: '', sourceTag: 'liked', description: '', photo: null,
    sourceName: '', verifiedAt: '', coords: { x: 0, y: 0 } };
}
function booking(): BookingRecord {
  return { id: 'booking', orderCode: 'PRIVATE-CODE', rawReceiptText: 'PRIVATE-RECEIPT', category: 'activity', title: '虚构工坊', branchName: '',
    dateLabel: '2028-05-20', timeSlot: '15:00', timezone: 'UTC', guests: 2, status: 'rebook_needed', verified: true };
}
function fixture(): { trip: Trip; settings: UserSettings } {
  const trip: Trip = {
    id: 'synthetic-trip', name: '测试旅行', coverPhoto: '', status: 'confirmed', subtitleInMenu: '',
    condition: { revision: 1, destination: '测试城', origin: '测试起点', days: 1, dateRangeLabel: '', guests: 2 },
    lastScreen: 'itinerary', cards: [], selections: {}, activeCategory: 'food', activeCardIndexByCategory: {
      sights: 0, food: 0, sweets: 0, experiences: 0, events: 0, shopping: 0, stays: 0,
    }, undoStack: [], itineraryVersion: 'active', hasGeneratedItinerary: true,
    itineraryDays: [{ dateIso: '2028-05-20', dateLabel: '', weekdayLabel: '', areaSummary: '', walkSummary: '',
      baseStay: { name: '虚构酒店', sub: '', coords: { x: 0, y: 0 } },
      arrivalTransit: { mode: 'bus', summary: '', detail: '', departTime: '09:00', arriveTime: '09:30' },
      stops: [stop('garden', '09:30', '虚构庭院'), stop('meal', '12:00', '虚构餐馆'), stop('workshop', '15:00', '虚构工坊')],
    }], bookings: [], prepItems: [], budget: { currency: 'CNY', paidAmount: 0, confirmedDueAmount: 0, estimatedAmount: 0, unknownItemsCount: 0 }, savedTrace: [],
  };
  const settings: UserSettings = {
    locale: 'zh-CN', defaultOrigin: '', currency: 'CNY', currencyAutoSync: false, reducedMotion: false, onboardingCompleted: true,
    emailCompanion: { enabled: true, paused: false, email: '', verified: true, provider: 'smtp', smtpHost: '', smtpPort: '', smtpUser: '',
      smtpPass: '', resendApiKey: '', senderEmail: '', morningBrief: true, transitReminder: true, diningReminder: true, importantAlerts: true },
    googleMaps: { apiKey: '', enableMapsJs: false, enablePlaces: false, enableRoutes: false, language: 'zh-CN', connected: false },
  };
  return { trip, settings };
}

test('plans actual four types with itinerary-derived times and no private booking material', () => {
  const { trip, settings } = fixture();
  trip.savedTrace.push({ cardId: 'meal', title: '虚构餐馆', category: 'food', photo: null, status: 'scheduled' });
  trip.itineraryDays[0].departureTransit = { mode: 'train', summary: '', detail: '', departTime: '17:00', arriveTime: '17:30' };
  trip.bookings.push(booking());
  trip.itineraryDays[0].stops[2].bookingId = 'booking';
  const result = planReminders(trip, settings, 'UTC', at('00:00'));
  trip.itineraryDays[0].stops.push(stop('evening', '16:00'));
  const complete = planReminders(trip, settings, 'UTC', at('00:00'));
  assert.deepEqual(new Set(complete.map(r => r.kind)), new Set(['morningBrief', 'diningReminder', 'transitReminder', 'importantAlerts']));
  assert.equal(result.find(r => r.kind === 'morningBrief')!.due, at('07:45'));
  assert.equal(result.find(r => r.kind === 'diningReminder')!.due, at('11:15'));
  assert.match(result.find(r => r.kind === 'importantAlerts')!.text, /尚未替你改订/);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE-CODE|PRIVATE-RECEIPT|临时关闭/);
});

test('disables paused, unconfirmed, draft and category switches', () => {
  const { trip, settings } = fixture();
  settings.emailCompanion.paused = true;
  assert.deepEqual(planReminders(trip, settings, 'UTC', at('00:00')), []);
  settings.emailCompanion.paused = false;
  settings.emailCompanion.enabled = false;
  assert.deepEqual(planReminders(trip, settings, 'UTC', at('00:00')), []);
  settings.emailCompanion.enabled = true;
  trip.status = 'draft';
  assert.deepEqual(planReminders(trip, settings, 'UTC', at('00:00')), []);
  trip.status = 'confirmed'; trip.itineraryVersion = 'draft';
  assert.deepEqual(planReminders(trip, settings, 'UTC', at('00:00')), []);
  trip.itineraryVersion = 'active'; settings.emailCompanion.morningBrief = false;
  const result = planReminders(trip, settings, 'UTC', at('00:00'));
  assert.equal(result.some(r => r.kind === 'morningBrief'), false);
  assert.equal(result[0].kind, 'transitReminder');
});

test('morning covers first route; exact route time and origin are retained', () => {
  const { trip, settings } = fixture();
  const result = planReminders(trip, settings, 'UTC', at('00:00'));
  const route = result.find(r => r.kind === 'transitReminder')!;
  assert.equal(result.filter(r => r.kind === 'transitReminder').length, 1);
  assert.equal(route.due, at('08:45'));
  assert.match(result[0].text, /09:00.*虚构酒店/);
  assert.ok(result[0].covers?.includes(route.key));
  trip.itineraryDays[0].arrivalTransit = undefined;
  assert.equal(planReminders(trip, settings, 'UTC', at('00:00'))[0].due, at('08:15'));
});

test('stable event keys survive version, save time and unrelated itinerary changes', () => {
  const { trip, settings } = fixture();
  const before = planReminders(trip, settings, 'UTC', at('00:00'))[0].key;
  trip.condition.revision += 1; trip.lastSavedAt = '2028-05-20T00:01:00Z';
  trip.itineraryDays[0].stops.push(stop('extra', '18:00'));
  assert.equal(planReminders(trip, settings, 'UTC', at('00:01'))[0].key, before);
});

test('unknown departure supports a route check without speculative meal, closure, or travel times', () => {
  const { trip, settings } = fixture();
  trip.itineraryDays[0].stops[1].title = '午餐时段';
  trip.itineraryDays[0].stops[0].transitToNext = { mode: 'bus', summary: '约20分钟', detail: '' };
  const result = planReminders(trip, settings, 'UTC', at('00:00'));
  assert.deepEqual(result.map(r => r.kind), ['morningBrief', 'transitReminder', 'transitReminder']);
  assert.match(result[2].text, /出发时刻和路程耗时尚待核对/);
  assert.doesNotMatch(result[2].text, /20分钟/);
});

test('preparation is based on incomplete items and starts 72 hours before first action', () => {
  const { trip, settings } = fixture();
  trip.prepItems = [{ id: 'a', label: '带转换插头', dueHint: '临近出发', done: false }, { id: 'b', label: '已完成事项', dueHint: '', done: true }];
  const result = planReminders(trip, settings, 'UTC', at('00:00') - 4 * 86400_000);
  const prep = result.find(r => /行前准备/.test(r.subject))!;
  assert.equal(prep.due, at('09:00') - 3 * 86400_000);
  assert.match(prep.text, /带转换插头/);
  assert.doesNotMatch(JSON.stringify(result), /已完成事项/);
  assert.equal(planReminders(trip, settings, 'UTC', at('10:00')).some(r => r.kind === 'morningBrief'), false);
});

test('early action moves morning to preceding evening and preserves UTC dates', () => {
  const { trip, settings } = fixture();
  trip.itineraryDays[0].arrivalTransit!.departTime = '05:30';
  trip.itineraryDays[0].arrivalTransit!.arriveTime = '06:00';
  const result = planReminders(trip, settings, 'Asia/Tokyo', Date.parse('2028-05-18T00:00:00Z'));
  assert.equal(result[0].due, Date.parse('2028-05-19T12:00:00Z'));
  assert.equal(result[0].localDate, '2028-05-19');
  assert.equal(result[0].expires, Date.parse('2028-05-19T20:30:00Z'));
});

test('expired morning and missed preparation windows are not replayed on recovery', () => {
  const { trip, settings } = fixture();
  trip.itineraryDays[0].departureTransit = { mode: 'train', summary: '', detail: '', departTime: '17:15', arriveTime: '18:00' };
  const scheduled = planReminders(trip, settings, 'UTC', at('16:00')).find(r => r.kind === 'transitReminder')!;
  assert.equal(scheduled.due, at('17:00'));
  assert.ok(scheduled.expires > scheduled.due);
  assert.equal(planReminders(trip, settings, 'UTC', at('17:12')).length, 0);
});

test('same-action dining and transit merge only with common validity and 30 minute proximity', () => {
  const { trip, settings } = fixture();
  trip.savedTrace = [{ cardId: 'meal', title: '', category: 'food', photo: null, status: 'scheduled' }];
  trip.itineraryDays[0].stops[0].transitToNext = { mode: 'walk', summary: '', detail: '', departTime: '11:30', arriveTime: '12:00' };
  let result = planReminders(trip, settings, 'UTC', at('10:00'));
  assert.equal(result.length, 1);
  assert.match(result[0].text, /虚构庭院.*11:30/);
  assert.ok(result[0].covers!.some(k => JSON.parse(k)[1] === 'transit'));
  trip.itineraryDays[0].stops[0].transitToNext!.departTime = '11:40';
  result = planReminders(trip, settings, 'UTC', at('10:00'));
  assert.equal(result.length, 2);
});

test('DST gaps, folds, invalid dates and unknown zones are rejected', () => {
  const { trip, settings } = fixture();
  trip.itineraryDays[0].arrivalTransit = undefined;
  trip.itineraryDays[0].stops = [stop('only', '02:30')];
  trip.itineraryDays[0].dateIso = '2028-03-12';
  assert.deepEqual(planReminders(trip, settings, 'America/New_York', 0), []);
  trip.itineraryDays[0].dateIso = '2028-11-05'; trip.itineraryDays[0].stops[0].time = '01:30';
  assert.deepEqual(planReminders(trip, settings, 'America/New_York', 0), []);
  trip.itineraryDays[0].dateIso = '2028-02-30';
  assert.deepEqual(planReminders(trip, settings, 'UTC', 0), []);
  assert.deepEqual(planReminders(trip, settings, 'Missing/Zone', 0), []);
  assert.equal(validTimeZone(''), false);
  assert.equal(validTimeZone('+09:00'), false);
  assert.equal(validTimeZone('Asia/Tokyo'), true);
});

test('suggests only an explicit agreeing booking timezone', () => {
  const { trip } = fixture();
  assert.equal(suggestTimeZone(trip), '');
  trip.bookings.push(booking());
  assert.equal(suggestTimeZone(trip), 'UTC');
  trip.bookings.push({ ...booking(), id: 'second', timezone: 'Asia/Tokyo' });
  assert.equal(suggestTimeZone(trip), '');
  trip.bookings = [{ ...booking(), timezone: 'Asia/Tokyo (JST)' }];
  assert.equal(suggestTimeZone(trip), 'Asia/Tokyo');
});

test('late first action uses the existing 08:30 morning rule', () => {
  const { trip, settings } = fixture();
  trip.itineraryDays[0].arrivalTransit = undefined;
  trip.itineraryDays[0].stops = [stop('afternoon', '13:00')];
  assert.equal(planReminders(trip, settings, 'UTC', at('00:00'))[0].due, at('08:30'));
});

test('unresolved schedule conflict is actionable and suppresses unsafe incoming route', () => {
  const { trip, settings } = fixture();
  trip.itineraryDays[0].dayConflict = { anchorStopTitle: '庭院', anchorTime: '09:30', conflictingStopTitle: '餐馆', conflictingVisitId: 'meal' };
  trip.itineraryDays[0].stops[0].transitToNext = { mode: 'walk', summary: '', detail: '', departTime: '11:30' };
  const result = planReminders(trip, settings, 'UTC', at('00:00'));
  assert.deepEqual(result.filter(r => r.kind === 'transitReminder').map(r => JSON.parse(r.key).at(-1)), ['arrival']);
  assert.match(result.find(r => r.kind === 'importantAlerts')!.text, /冲突/);
  trip.itineraryDays[0].dayConflict = undefined;
  assert.equal(planReminders(trip, settings, 'UTC', at('00:00')).some(r => r.kind === 'importantAlerts'), false);
});

test('recovery in quiet hours postpones alerts unless verified action expires before morning', () => {
  const { trip, settings } = fixture();
  trip.bookings = [booking()]; trip.itineraryDays[0].stops[2].bookingId = 'booking';
  const night = Date.parse('2028-05-19T23:00:00Z');
  let alert = planReminders(trip, settings, 'UTC', night).find(r => r.kind === 'importantAlerts')!;
  assert.equal(alert.due, at('07:00'));
  trip.itineraryDays[0].stops[2].time = '05:00';
  alert = planReminders(trip, settings, 'UTC', night).find(r => r.kind === 'importantAlerts')!;
  assert.ok(alert.due <= night);
  trip.bookings[0].verified = false;
  assert.equal(planReminders(trip, settings, 'UTC', night).some(r => r.kind === 'importantAlerts'), false);
});

test('explicit cross-midnight arrival is retained but implicit rollover is not guessed', () => {
  const { trip, settings } = fixture();
  trip.itineraryDays[0].departureTransit = { mode: 'train', summary: '', detail: '', departTime: '21:30', arriveTime: '2028-05-21T00:30' };
  let result = planReminders(trip, settings, 'UTC', at('18:00'));
  assert.match(result[0].text, /2028-05-21 00:30/);
  trip.itineraryDays[0].departureTransit.arriveTime = '00:30';
  result = planReminders(trip, settings, 'UTC', at('18:00'));
  assert.deepEqual(result, []);
});

test('non-Chinese locales receive English actions for all four reminder types', () => {
  const { trip, settings } = fixture();
  settings.locale = 'fr';
  trip.savedTrace.push({ cardId: 'meal', title: '虚构餐馆', category: 'food', photo: null, status: 'scheduled' });
  trip.bookings.push(booking()); trip.itineraryDays[0].stops[2].bookingId = 'booking';
  trip.itineraryDays[0].stops.push(stop('later', '16:00'));
  trip.itineraryDays[0].departureTransit = { mode: 'train', summary: '', detail: '', departTime: '17:00', arriveTime: '18:00', toLabel: 'Station' };
  trip.prepItems.push({ id: 'prepare', label: 'Adapter', dueHint: '', done: false });
  const result = planReminders(trip, settings, 'UTC', at('00:00') - 4 * 86400_000);
  assert.match(result.find(r => r.kind === 'morningBrief' && /itinerary/.test(r.subject))!.text, /First journey:.*bus/);
  assert.match(result.find(r => r.kind === 'diningReminder')!.text, /no confirmed reservation/);
  assert.match(result.find(r => r.kind === 'transitReminder' && JSON.parse(r.key).at(-1) === 'departure')!.text, /Travel mode: train/);
  assert.match(result.find(r => r.kind === 'importantAlerts')!.text, /No rebooking has been made/);
  assert.match(result.find(r => /checklist/.test(r.subject))!.text, /To do: Adapter/);
  assert.match(result.find(r => r.kind === 'diningReminder')!.subject, /虚构餐馆/);
  assert.doesNotMatch(JSON.stringify(result), /今日|待准备|按计划|需要处理/);
});

test('English route checks, reservation states and conflict actions are localized', () => {
  const { trip, settings } = fixture(); settings.locale = 'en';
  trip.savedTrace.push({ cardId: 'meal', title: '', category: 'food', photo: null, status: 'scheduled' });
  trip.itineraryDays[0].stops[0].transitToNext = { mode: 'walk', summary: '', detail: '' };
  trip.bookings.push({ ...booking(), status: 'booked', verified: true });
  trip.itineraryDays[0].stops[1].bookingId = 'booking';
  let result = planReminders(trip, settings, 'UTC', at('10:00'));
  assert.match(result[0].text, /reservation has been checked/);
  assert.match(result[0].text, /Departure time and journey duration have not been confirmed/);
  trip.itineraryDays[0].dayConflict = { anchorStopTitle: '', anchorTime: '09:30', conflictingStopTitle: '', conflictingVisitId: 'workshop' };
  result = planReminders(trip, settings, 'UTC', at('10:00'));
  assert.match(result.find(r => r.kind === 'importantAlerts')!.text, /schedule conflict/);
});

test('briefings sent the preceding evening say preview and departures include the action date', () => {
  for (const locale of ['zh-CN', 'en'] as const) {
    const { trip, settings } = fixture(); settings.locale = locale;
    trip.itineraryDays[0].arrivalTransit!.departTime = '05:30';
    trip.itineraryDays[0].arrivalTransit!.arriveTime = '06:00';
    let result = planReminders(trip, settings, 'UTC', at('00:00') - 86400_000);
    assert.doesNotMatch(result[0].subject, /今日|Today/);
    assert.match(result[0].subject, /行程预览|Itinerary preview/);
    settings.emailCompanion.morningBrief = false;
    result = planReminders(trip, settings, 'UTC', at('00:00') - 86400_000);
    assert.match(result[0].subject, /2028-05-20/);
    assert.equal(result[0].localDate, '2028-05-19');
  }
});

test('English email reminders localize stock labels while preserving custom booking names and trip data', () => {
  const { trip, settings } = fixture();
  settings.locale = 'en';
  const day = trip.itineraryDays[0];
  day.baseStay.name = '住宿待定';
  day.stops[0].title = '哲学之道晨行';
  day.stops[1].title = '预算'; // A custom booking name that also happens to be a UI translation key.
  day.stops[1].bookingId = 'custom-booking';
  trip.bookings.push({ ...booking(), id: 'custom-booking', title: '预算', status: 'booked' });
  trip.prepItems.push({ id: 'prep', label: '登记祇园晚餐过敏与忌口说明', dueHint: '', done: false });
  const before = structuredClone(trip);
  const reminders = planReminders(trip, settings, 'UTC', at('00:00'));
  const morning = reminders.find(r => r.kind === 'morningBrief')!;
  assert.match(morning.subject, /Philosopher/);
  assert.match(morning.text, /Accommodation pending/);
  assert.match(morning.text, /预算/);
  assert.doesNotMatch(morning.text, /哲学之道晨行|住宿待定|登记祇园晚餐过敏与忌口说明/);
  assert.deepEqual(trip, before);
  settings.locale = 'zh-CN';
  assert.match(planReminders(trip, settings, 'UTC', at('00:00')).find(r => r.kind === 'morningBrief')!.subject, /哲学之道晨行/);
});


test('all built-in itinerary reminder subjects, checklist items and route labels render in English', () => {
  const trip = createInitialTrips()[0];
  trip.status = 'confirmed';
  trip.itineraryVersion = 'active';
  trip.hasGeneratedItinerary = true;
  const settings = structuredClone(INITIAL_SETTINGS);
  settings.emailCompanion.enabled = true;
  const before = structuredClone(trip);
  const reminders = planReminders(trip, settings, 'Asia/Tokyo', Date.parse('2026-11-13T00:00:00Z'));
  assert.ok(reminders.length > 0);
  for (const reminder of reminders) assert.doesNotMatch(reminder.subject + reminder.text, /[一-龥]/);
  assert.deepEqual(trip, before);
});
