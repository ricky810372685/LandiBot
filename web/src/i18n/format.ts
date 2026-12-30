import { englishFeedback } from './englishFeedback.ts';
import { places } from './places.ts';
import { placeText } from './placeText.ts';
import { trips } from './trips.ts';
import { coast } from './coast.ts';
import { ideas } from './ideas.ts';
import { kyotoIdeas } from './kyotoIdeas.ts';
import { kyoto } from './kyoto.ts';
import { feedback } from './feedback.ts';
import type { BookingRecord, ItineraryStop, Trip } from '../types/landi.ts';
import type { DestinationEntry } from '../utils/destinationEn.ts';
import { normalizeLocale, type Locale } from './locale.ts';
import { cities } from './cities.ts';
import { common, singular } from './common.ts';
import { menu } from './menu.ts';
import { mail } from './mail.ts';
import { home } from './home.ts';
import { bookings } from './bookings.ts';
import { explore, translateExploreUnits } from './explore.ts';
import { itinerary } from './itinerary.ts';

// The source phrase is the Simplified Chinese version. Variable names must
// match across columns so each language can choose its own word order.
type Translations = readonly [en: string, ja: string, fr: string, es: string, ko: string, zhTW: string];
const column = { en: 0, ja: 1, fr: 2, es: 3, ko: 4, 'zh-TW': 5 } as const;
export const messages: Readonly<Record<string, Translations>> = {
  ...places, ...trips, ...coast, ...ideas, ...kyotoIdeas, ...kyoto,
  ...feedback, ...bookings, ...explore, ...itinerary, ...menu, ...mail, ...home, ...common, ...cities,
};

const regions: Record<string, string> = {
  中国: 'CN', 日本: 'JP', 台湾: 'TW', 韩国: 'KR', 泰国: 'TH', 新加坡: 'SG',
  印尼: 'ID', 马来西亚: 'MY', 越南: 'VN', 阿联酋: 'AE', 土耳其: 'TR', 美国: 'US',
  加拿大: 'CA', 墨西哥: 'MX', 法国: 'FR', 英国: 'GB', 意大利: 'IT', 西班牙: 'ES',
  葡萄牙: 'PT', 荷兰: 'NL', 德国: 'DE', 奥地利: 'AT', 捷克: 'CZ', 匈牙利: 'HU',
  瑞士: 'CH', 瑞典: 'SE', 丹麦: 'DK', 希腊: 'GR', 澳大利亚: 'AU', 新西兰: 'NZ',
};

type Params = Record<string, string | number | undefined>;
export function createI18n(requested: Locale) {
  const locale = normalizeLocale(requested);
  const regionNames = new Intl.DisplayNames(locale, { type: 'region' });
  const decimal = new Intl.NumberFormat(locale);
  const plurals = new Intl.PluralRules(locale);
  const short = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });

  function t(source: string, params?: Params): string {
    let text = source;
    if (locale !== 'zh-CN') {
      if (Object.hasOwn(messages, source)) {
        const row = messages[source];
        text = row[column[locale]] ?? row[0];
        if (params && (locale === 'en' || locale === 'fr' || locale === 'es') &&
          Object.hasOwn(singular, source) && plurals.select(Number(params.count ?? params.n)) === 'one') {
          text = singular[source][locale];
        }
      } else if (locale === 'en' && Object.hasOwn(englishFeedback, source)) {
        text = englishFeedback[source];
      } else {
        const place = placeText(source, t);
        if (place) return place;
        const area = /^(.+) · 具体区域待匹配$/.exec(source);
        if (area) return city(area[1]) + ' · ' + t('具体区域待匹配');
        const replaced = /^已由「(.+)」替换，保留为备选$/.exec(source);
        if (replaced) return t('已由「{name}」替换，保留为备选', { name: t(replaced[1]) });
        const booked = /^(.*) · (\d+) 人(?: · 订单号 (.+)，按此时间|，按预订时间)固定安排。$/.exec(source);
        if (booked) return t(booked[3] ? '{place} · {guests} · 订单号 {code}，按此时间固定安排。'
          : '{place} · {guests}，按预订时间固定安排。', {
            place: booked[1], guests: guests(+booked[2]), code: booked[3],
          });
        const units = translateExploreUnits(source, locale);
        if (units) return units;
        const duration = /^(\d+(?:\.\d+)?(?:[–-]\d+(?:\.\d+)?)?)\s*(分钟|小时)$/.exec(source);
        if (duration) {
          const n = duration[1].split(/[–-]/).map(part => decimal.format(Number(part))).join('–');
          return t(duration[2] === '分钟' ? '{n} 分钟' : '{n} 小时', { n });
        }
      }
    }
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, (token, key: string) =>
      Object.hasOwn(params, key) ? String(params[key] ?? '') : token);
  }

  const days = (n: number) => n === 1 ? t('1 天') : t('{n} 天', { n });
  const guests = (n: number) => n === 1 ? t('1 人') : t('{n} 人', { n });
  const city = (destination: string) => {
    const name = destination.split(/[，,·]/)[0].trim();
    return Object.hasOwn(cities, name) || ['大瑟尔', '峡谷地', '一号公路'].includes(name) ? t(name) : name;
  };
  const region = (name: string) => locale !== 'zh-CN' && Object.hasOwn(regions, name)
    ? regionNames.of(regions[name]) ?? name : t(name);
  function destinationLabel(entry: DestinationEntry): string {
    const place = t(entry.zh);
    const country = region(entry.region);
    if (place === country) return place;
    if (locale.startsWith('zh')) return place + '，' + country;
    if (locale === 'ja') return country + '・' + place;
    if (locale === 'ko') return country + ' ' + place;
    return place + ', ' + country;
  }

  // Parse calendar dates as local dates. No UTC offset should change the day.
  function range(startIso: string, endIso: string) {
    const start = new Date(startIso + 'T12:00:00');
    const end = new Date(endIso + 'T12:00:00');
    if (!Number.isFinite(+start) || !Number.isFinite(+end) || start > end) return startIso + ' – ' + endIso;
    return short.formatRange(start, end);
  }
  function dateLabel(value: string): string {
    const timed = /^(\d+月\d+日) (\d+:\d+.*)$/.exec(value);
    if (timed) return dateLabel(timed[1]) + ' ' + timed[2];
    const iso = /^(\d{4}-\d\d-\d\d)(?:\s*\(?周[日一二三四五六]\)?)?$/.exec(value);
    if (iso) {
      const d = new Date(iso[1] + 'T12:00:00');
      if (!Number.isFinite(+d)) return value;
      return d.toLocaleDateString(locale, {
        year: 'numeric', month: 'short', day: 'numeric',
        weekday: value.includes('周') ? 'short' : undefined,
      });
    }
    const match = /^(?:(\d+)月(\d+)日)?\s*(?:周([日一二三四五六]))?$/.exec(value);
    if (!match) return t(value);
    // Legacy month/day labels lack a year. Preserve their explicit weekday.
    const date = match[1] ? short.format(new Date(2000, Number(match[1]) - 1, Number(match[2]))) : '';
    const week = match[3] ? weekday.format(new Date(2023, 0, 1 + '日一二三四五六'.indexOf(match[3]))) : '';
    return [date, week].filter(Boolean).join(' ');
  }
  function tripRange({ condition }: Trip) {
    const { startDateIso, endDateIso, dateRangeLabel } = condition;
    if (startDateIso && endDateIso) return range(startDateIso, endDateIso);
    if (dateRangeLabel.startsWith('待定日期')) return t('待定日期 · {days}', { days: days(condition.days) });
    const m = /^(\d+)月(\d+)日[–-](?:(\d+)月)?(\d+)日$/.exec(dateRangeLabel);
    if (!m) return dateLabel(dateRangeLabel);
    const start = new Date(2000, +m[1] - 1, +m[2]);
    const end = new Date(2000, +(m[3] ?? m[1]) - 1, +m[4]);
    if (end < start) end.setFullYear(2001);
    return short.formatRange(start, end);
  }
  // Never treat free-form booking or trip names as UI translation keys.
  const demoBooking = (id: string) => ['bk-pottery', 'bk-kaiseki', 'bk-stay', 'bk-tea'].includes(id);
  const bookingTitle = (title: string) =>
    ['已预订项目', '已预订航班', '已预订住宿', '已预订体验'].includes(title) ? t(title) : title;
  function bookingText(booking: BookingRecord, field: 'title' | 'timeSlot' | 'branchName') {
    const value = booking[field];
    if (demoBooking(booking.id)) return t(value);
    return field === 'title' ? bookingTitle(value) : value;
  }
  function stopTitle(stop: ItineraryStop) {
    return stop.bookingId && !demoBooking(stop.bookingId) ? bookingTitle(stop.title) : t(stop.title);
  }
  const stayName = (name: string) => name === '住宿待定' || name === '东山町家民宿' ? t(name) : name;
  function tripName({ name, condition, id }: Pick<Trip, 'name' | 'id'> & { condition: Pick<Trip['condition'], 'destination' | 'days'> }) {
    if (locale !== 'zh-CN' && name === condition.destination.split(/[，,\s·]/)[0] + condition.days + '日') {
      return city(condition.destination) + ' · ' + days(condition.days);
    }
    return ['kyoto-2026', 'highway1-2026', 'dolomites-2026', 'utah-2026'].includes(id) ? t(name) : name;
  }
  function tripSummary({ subtitleInMenu }: Trip) {
    return subtitleInMenu.split(' · ').map(part => {
      const length = /^(\d+) 天(?: (\d+) 晚)?$/.exec(part);
      if (length) {
        const nights = Number(length[2]);
        return [days(+length[1]), length[2] && (nights === 1 ? t('1 晚') : t('{n} 晚', { n: nights }))]
          .filter(Boolean).join(' ');
      }
      const pending = /^(\d+) 项待预订$/.exec(part);
      return pending ? t('{n} 项待预订', { n: pending[1] }) : t(part);
    }).join(' · ');
  }

  return { locale, t, days, guests, city, region, destinationLabel, range, dateLabel, tripName, tripRange, tripSummary,
    bookingText, bookingTitle, stopTitle, stayName };
}

export type I18n = ReturnType<typeof createI18n>;
