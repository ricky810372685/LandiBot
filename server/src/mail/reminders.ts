import { createI18n } from '../../../web/src/i18n/format.ts';
import type { Trip, UserSettings, TransitLeg } from '../types.ts';

export interface Reminder {
  key: string;
  kind: 'morningBrief' | 'transitReminder' | 'diningReminder' | 'importantAlerts';
  subject: string;
  text: string;
  due: number;
  expires: number;
  localDate: string;
  critical?: boolean;
  covers?: string[];
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const formatters = new Map<string, Intl.DateTimeFormat>();

export function validTimeZone(zone: string): boolean {
  if (!zone || /^[+-]/.test(zone)) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: zone }).format(0); return true; }
  catch { return false; }
}

/** Only explicit, agreeing time zones are evidence; destination names are not. */
export function suggestTimeZone(trip: Trip): string {
  const zones = [...new Set(trip.bookings.map(b => {
    const text = b.timezone.trim();
    return text.match(/^(\S+)(?:\s+\([^()]*\))?$/)?.[1] ?? text;
  }).filter(Boolean))];
  if (!zones.length || zones.some(z => !validTimeZone(z))) return '';
  const canonical = zones.map(z => new Intl.DateTimeFormat('en', { timeZone: z }).resolvedOptions().timeZone);
  return new Set(canonical).size === 1 ? canonical[0] : '';
}

function parts(at: number, zone: string): string[] {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    if (formatters.size >= 64) formatters.clear();
    formatters.set(zone, formatter);
  }
  const fields = formatter.formatToParts(at);
  return ['year', 'month', 'day', 'hour', 'minute', 'second'].map(k => fields.find(p => p.type === k)!.value);
}

function dateAt(at: number, zone: string): string { return parts(at, zone).slice(0, 3).join('-'); }
function dateShift(date: string, count: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + count * DAY).toISOString().slice(0, 10);
}

/** Reject nonexistent and repeated wall-clock times instead of choosing a DST offset. */
function instant(date: string, time: string | undefined, zone: string): number | undefined {
  const explicit = time?.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})$/);
  if (explicit) { date = explicit[1]; time = explicit[2]; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
  const wall = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 10) !== date) return;
  const offsets = new Set<number>();
  for (let h = -36; h <= 36; h += 6) {
    const sample = wall + h * HOUR;
    const p = parts(sample, zone);
    offsets.add(Date.parse(`${p.slice(0, 3).join('-')}T${p.slice(3).join(':')}Z`) - sample);
  }
  const matches = [...offsets].map(o => wall - o).filter(at => {
    const p = parts(at, zone);
    return p.slice(0, 3).join('-') === date && p.slice(3, 5).join(':') === time;
  });
  if (matches.length === 1) return matches[0];
}

function cleanText(value: string): string { return value.replace(/[\r\n\u0000-\u001f]+/g, ' ').trim(); }
const modes: Record<TransitLeg['mode'], string> = {
  walk: '步行', subway: '地铁', bus: '公交', taxi: '出租车', train: '列车', flight: '航班', drive: '驾车', transit: '公共交通',
};

export function planReminders(trip: Trip, settings: UserSettings, timeZone: string, now: number): Reminder[] {
  const options = settings.emailCompanion;
  const i18n = createI18n(settings.locale);
  // Resolve stock labels at send time, keeping saved data and free-form booking names intact.
  const stopsByTitle = new Map(trip.itineraryDays.flatMap(day => day.stops).map(stop => [stop.title, stop]));
  const label = (value: string) => {
    const stop = stopsByTitle.get(value);
    if (stop) return i18n.stopTitle(stop);
    if (value === trip.name) return i18n.tripName(trip);
    if (trip.itineraryDays.some(day => day.baseStay.name === value)) return i18n.stayName(value);
    return i18n.t(value);
  };
  const clean = (value: string) => cleanText(label(value));
  const zh = settings.locale.startsWith('zh');
  const language = (chinese: string, english: string) => zh ? chinese : english;
  const mode = (value: TransitLeg['mode']) => zh ? modes[value] : ({ walk: 'walking', subway: 'subway', bus: 'bus', taxi: 'taxi', train: 'train', flight: 'flight', drive: 'driving', transit: 'public transit' }[value]);
  if (!validTimeZone(timeZone) || !Number.isFinite(now) || !options.enabled || options.paused ||
    trip.status !== 'confirmed' || trip.itineraryVersion !== 'active' || !trip.hasGeneratedItinerary) return [];
  const reminders: Reminder[] = [];
  const add = (r: Reminder, prepareEarly = false) => {
    if (!options[r.kind] || r.expires <= now || r.due >= r.expires) return;
    const readingTime = Math.max(now, r.due);
    const p = parts(readingTime, timeZone);
    const hour = Number(p[3]);
    if (hour < 7 || hour >= 22) {
      const date = p.slice(0, 3).join('-');
      const morning = instant(hour < 7 ? date : dateShift(date, 1), '07:00', timeZone);
      if (prepareEarly && r.due >= now) {
        const evening = instant(hour < 7 ? dateShift(date, -1) : date, '21:00', timeZone);
        if (evening === undefined) return;
        r.due = evening;
      } else if (morning !== undefined && morning < r.expires) r.due = morning;
      else if (!r.critical) return;
    }
    r.localDate = dateAt(r.due, timeZone);
    if (r.localDate !== JSON.parse(r.key)[2] && r.kind === 'morningBrief') {
      r.subject = r.subject.replace('今日行程', '行程预览').replace("Today's itinerary", 'Itinerary preview');
    }
    if (r.due < r.expires) reminders.push(r);
  };
  const key = (...segments: string[]) => JSON.stringify([trip.id, ...segments]);
  const timeLabel = (at: number) => {
    const p = parts(at, timeZone);
    return `${p.slice(0, 3).join('-')} ${p.slice(3, 5).join(':')} (${timeZone})`;
  };
  const unresolved = new Set<string>();
  for (const day of trip.itineraryDays) {
    if (day.dayConflict) unresolved.add(day.dayConflict.conflictingVisitId);
  }
  if (trip.conflict && !trip.conflict.resolvedChoiceId) {
    for (const option of trip.conflict.options) {
      for (const day of trip.itineraryDays) for (const stop of day.stops) if (stop.cardId === option.cardId) unresolved.add(stop.visitId);
    }
  }
  const blockedVisits = new Set(unresolved);
  for (const day of trip.itineraryDays) for (const stop of day.stops) {
    const booking = trip.bookings.find(b => b.id === stop.bookingId);
    if (booking?.status === 'rebook_needed' || booking?.status === 'cancelled') blockedVisits.add(stop.visitId);
  }

  for (const day of trip.itineraryDays) {
    const stops = day.stops.map(stop => ({ stop, at: instant(day.dateIso, stop.time, timeZone) }));
    const first = stops[0];
    const arrival = instant(day.dateIso, day.arrivalTransit?.departTime, timeZone);
    const firstAction = arrival ?? first?.at;
    const unfinished = trip.prepItems.filter(p => !p.done);
    if (firstAction !== undefined) {
      add({ key: key('morning', day.dateIso), kind: 'morningBrief',
        subject: `${day.dateIso} ${language('今日行程：', "Today's itinerary: ")}${clean(first?.stop.title ?? trip.name)}`,
        text: [`${day.dateIso} · ${timeZone}`, ...(arrival !== undefined && day.arrivalTransit ? [
          language(`首段按计划 ${timeLabel(arrival)} 从${clean(day.arrivalTransit.fromLabel ?? day.baseStay.name)}出发，${mode(day.arrivalTransit.mode)}前往${clean(day.arrivalTransit.toLabel ?? first?.stop.title ?? '')}。`,
            `First journey: depart ${clean(day.arrivalTransit.fromLabel ?? day.baseStay.name)} at ${timeLabel(arrival)} for ${clean(day.arrivalTransit.toLabel ?? first?.stop.title ?? '')}. Travel mode: ${mode(day.arrivalTransit.mode)}.`),
        ].filter(() => !first || !blockedVisits.has(first.stop.visitId)) : []), ...stops.filter(s => s.at !== undefined).map(({ stop }) => `${stop.time} ${clean(stop.title)}${blockedVisits.has(stop.visitId) ? language('（安排需要核对，请先处理）', ' (Please review this arrangement before proceeding.)') : ''}`),
        ...unfinished.map(p => `${language('待准备：', 'To prepare: ')}${clean(p.label)}`)].join('\n'),
        due: Number(parts(firstAction, timeZone)[3]) >= 10 ? (instant(day.dateIso, '08:30', timeZone) ?? firstAction - 75 * MINUTE) : firstAction - 75 * MINUTE,
        expires: firstAction, localDate: day.dateIso,
        covers: arrival !== undefined && (!first || !blockedVisits.has(first.stop.visitId)) ? [key('transit', day.dateIso, 'arrival')] : [],
      }, true);
    }

    const route = (leg: TransitLeg | undefined, action: string, destination: string, fallbackOrigin: string, destinationVisit?: string, destinationAt?: number) => {
      if (!leg || blockedVisits.has(action) || (destinationVisit && blockedVisits.has(destinationVisit))) return;
      const depart = instant(day.dateIso, leg.departTime, timeZone);
      if (depart === undefined) {
        // An absent departure can support a route check, never an invented departure estimate.
        if (leg.departTime || destinationAt === undefined) return;
        const due = destinationAt - 45 * MINUTE;
        add({ key: key('transit', day.dateIso, action), kind: 'transitReminder',
          subject: language(`核对前往${clean(leg.toLabel ?? destination)}的路线`, `Check your route to ${clean(leg.toLabel ?? destination)}`),
          text: language(`下一站按计划为 ${timeLabel(destinationAt)} ${clean(leg.toLabel ?? destination)}。如果你从${clean(leg.fromLabel ?? fallbackOrigin)}出发，请按实际位置核对${mode(leg.mode)}路线。出发时刻和路程耗时尚待核对，请为抵达预留时间。`,
            `Your next planned stop is ${clean(leg.toLabel ?? destination)} at ${timeLabel(destinationAt)}. If leaving from ${clean(leg.fromLabel ?? fallbackOrigin)}, check the route from your actual location. Travel mode: ${mode(leg.mode)}. Departure time and journey duration have not been confirmed; allow time to arrive.`),
          due, expires: due + 15 * MINUTE, localDate: day.dateIso,
          covers: destinationVisit ? [key('visit-route', day.dateIso, destinationVisit)] : [],
        }, true);
        return;
      }
      const arrive = instant(day.dateIso, leg.arriveTime, timeZone);
      if (leg.arriveTime && arrive === undefined) return;
      // A same-date arrival before departure is not sufficient evidence of a next-day arrival.
      if (arrive !== undefined && arrive < depart) return;
      const due = depart - 15 * MINUTE;
      // Recovery cannot promise the original 15 minutes of preparation after a missed window.
      if (now >= due + MINUTE) return;
      add({ key: key('transit', day.dateIso, action), kind: 'transitReminder',
        subject: language(`${dateAt(depart, timeZone)} ${leg.departTime} 按计划出发去${clean(leg.toLabel ?? destination)}`, `${timeLabel(depart)} — planned departure for ${clean(leg.toLabel ?? destination)}`),
        text: language(`如果你按计划从${clean(leg.fromLabel ?? fallbackOrigin)}出发，请在 ${timeLabel(depart)} 动身，乘坐${mode(leg.mode)}前往${clean(leg.toLabel ?? destination)}。${arrive === undefined ? '' : `计划抵达 ${timeLabel(arrive)}。`}请按实际位置核对路线。`,
          `If leaving from ${clean(leg.fromLabel ?? fallbackOrigin)} as planned, depart at ${timeLabel(depart)} for ${clean(leg.toLabel ?? destination)}. Travel mode: ${mode(leg.mode)}.${arrive === undefined ? '' : ` Planned arrival: ${timeLabel(arrive)}.`} Check the route from your actual location.`),
        due, expires: Math.min(depart, due + MINUTE), localDate: day.dateIso,
        covers: destinationVisit ? [key('visit-route', day.dateIso, destinationVisit)] : [],
      }, true);
    };
    // Keep the candidate: only a handled morning delivery can suppress its covered route.
    route(day.arrivalTransit, 'arrival', first?.stop.title ?? '', day.baseStay.name, first?.stop.visitId, first?.at);
    for (let i = 0; i < stops.length; i++) {
      const { stop, at } = stops[i];
      const booking = trip.bookings.find(b => b.id === stop.bookingId);
      const blocked = booking?.status === 'rebook_needed' || booking?.status === 'cancelled' || unresolved.has(stop.visitId);
      const card = trip.cards.find(c => c.id === stop.cardId);
      const trace = trip.savedTrace.find(t => t.cardId === stop.cardId);
      const food = card?.category === 'food' || card?.category === 'sweets' || trace?.category === 'food' || trace?.category === 'sweets';
      if (food && at !== undefined && !blocked) {
        const due = at - 45 * MINUTE;
        if (now < due + MINUTE) add({ key: key('dining', day.dateIso, stop.visitId), kind: 'diningReminder',
          subject: language(`${day.dateIso} ${stop.time} 用餐：${clean(stop.title)}`, `${day.dateIso} ${stop.time} — dining at ${clean(stop.title)}`),
          text: language(`${timeLabel(at)} 按计划前往${clean(stop.title)}${card?.branchOrShopHint ? `（${clean(card.branchOrShopHint)}）` : ''}。${booking?.status === 'booked' ? (booking.verified ? '预约已核对。' : '预约记录尚待核对。') : '尚无已确认预约，请自行核对供应及座位。'}`,
            `Plan to visit ${clean(stop.title)}${card?.branchOrShopHint ? ` (${clean(card.branchOrShopHint)})` : ''} at ${timeLabel(at)}. ${booking?.status === 'booked' ? (booking.verified ? 'Your reservation has been checked.' : 'Your reservation record still needs checking.') : 'There is no confirmed reservation. Please check availability and seating.'}`),
          due, expires: due + MINUTE, localDate: day.dateIso, covers: [key('visit', day.dateIso, stop.visitId)],
        }, true);
      }
      const next = stops[i + 1]?.stop;
      if (next) route(stop.transitToNext, stop.visitId, next.title, stop.title, next.visitId, stops[i + 1].at);
      if (blocked && at !== undefined) {
        const reason = unresolved.has(stop.visitId) ? '日程存在冲突，请在电脑端比较安排，确认后再出发。' :
          booking?.status === 'rebook_needed' ? '预约需要改订，请在电脑端核对并决定；尚未替你改订。' : '预约已取消，请核对该站安排；尚未替你预订替代项目。';
        add({ key: key('alert', day.dateIso, stop.visitId, unresolved.has(stop.visitId) ? 'conflict' : booking!.status),
          kind: 'importantAlerts', subject: `${language('需要处理：', 'Action needed: ')}${clean(stop.title)}`,
          text: `${timeLabel(at)} ${clean(stop.title)}: ${zh ? reason : unresolved.has(stop.visitId) ? 'There is a schedule conflict. Compare the arrangements on your computer and confirm before leaving.' : booking?.status === 'rebook_needed' ? 'This reservation needs rebooking. Review it on your computer and decide how to proceed. No rebooking has been made for you.' : 'This reservation has been cancelled. Review this stop; no replacement has been booked for you.'}`,
          due: at - 72 * HOUR, expires: at, localDate: day.dateIso, critical: booking?.verified === true,
        });
      }
    }
    if (!blockedVisits.has(stops.at(-1)?.stop.visitId ?? '')) route(day.departureTransit, 'departure', day.departureTransit?.toLabel ?? '', stops.at(-1)?.stop.title ?? day.baseStay.name);
    if (firstAction !== undefined && day === trip.itineraryDays[0] && unfinished.length) {
      add({ key: key('preparation', day.dateIso), kind: 'morningBrief', subject: `${day.dateIso} ${language('行前准备', 'Pre-trip checklist')}`,
        text: [`${language('首段行动：', 'First planned journey: ')}${timeLabel(firstAction)}`, ...unfinished.map(p => `${language('待完成：', 'To do: ')}${clean(p.label)}`)].join('\n'),
        due: firstAction - 72 * HOUR, expires: firstAction - 24 * HOUR, localDate: day.dateIso,
      }, true);
    }
  }

  // Only combine the same visit's dining and route within their common reading window.
  for (const dining of reminders.filter(r => r.kind === 'diningReminder')) {
    const id = JSON.parse(dining.key).at(-1) as string;
    const transit = reminders.find(r => r.kind === 'transitReminder' && r.covers?.includes(key('visit-route', JSON.parse(dining.key)[2], id)) &&
      Math.abs(r.due - dining.due) <= 30 * MINUTE && Math.max(r.due, dining.due) < Math.min(r.expires, dining.expires));
    if (!transit) continue;
    dining.text += `\n${transit.text}`;
    dining.due = Math.max(dining.due, transit.due);
    dining.expires = Math.min(dining.expires, transit.expires);
    dining.covers = [...new Set([...(dining.covers ?? []), transit.key, ...(transit.covers ?? [])])];
    reminders.splice(reminders.indexOf(transit), 1);
  }
  return reminders.filter(r => r.expires > now).sort((a, b) => a.due - b.due || a.key.localeCompare(b.key));
}
