import test from 'node:test';
import assert from 'node:assert/strict';
import { createI18n, messages } from '../src/i18n/format.ts';
import { languages, normalizeLocale } from '../src/i18n/locale.ts';
import { singular } from '../src/i18n/common.ts';
import { CATEGORIES, createInitialTrips, INITIAL_SETTINGS, exploreCatalog } from '../src/data/mockTrips.ts';
import { cityHighlights } from '../src/data/cityHighlights.ts';
import { travelIdeas } from '../src/data/travelIdeas.ts';
import { tripService } from '../src/services/tripService.ts';
import { mergeSettings, settingsPatch } from '../src/store/settings.ts';
import { DESTINATION_CATALOG } from '../src/utils/destinationEn.ts';

test('English is the default for new, legacy and invalid language preferences', () => {
  assert.equal(INITIAL_SETTINGS.locale, 'en');
  for (const value of [undefined, null, '', 'zh', 'constructor', '__proto__', {}, 1]) {
    assert.equal(normalizeLocale(value), 'en');
  }
  assert.deepEqual(Object.keys(languages), ['en', 'ja', 'fr', 'es', 'ko', 'zh-CN', 'zh-TW']);
});

test('translation columns and interpolation variables are complete', () => {
  const placeholders = value => [...value.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  for (const [source, row] of Object.entries(messages)) {
    assert.equal(row.length, 6, source);
    for (const text of row) {
      assert.ok(text.trim(), source);
      assert.deepEqual(placeholders(text), placeholders(source), source);
    }
  }
  for (const [source, row] of Object.entries(singular)) {
    assert.ok(Object.hasOwn(messages, source), source);
    for (const text of Object.values(row)) assert.deepEqual(placeholders(text), placeholders(source), source);
  }
  const { t } = createI18n('en');
  assert.equal(t('删除 {name}', { name: 'A $& {name}' }), 'Delete A $& {name}');
  assert.equal(t('My café in 北京'), 'My café in 北京');
  assert.equal(t('constructor'), 'constructor');
});

test('counts follow the singular and plural rules of the selected language', () => {
  const stops = (locale, count) => createI18n(locale).t('{count} 站', { count });
  assert.equal(stops('en', 1), '1 stop');
  assert.equal(stops('en', 0), '0 stops');
  assert.equal(stops('fr', 0), '0 étape');
  assert.equal(stops('es', 1), '1 parada');
  assert.equal(stops('es', 2), '2 paradas');
  assert.equal(stops('zh-TW', 1), '1 站');
});

test('language survives reload without changing the current route or other settings', t => {
  const storage = new Map();
  const windowBefore = globalThis.window;
  globalThis.window = {
    location: { hash: '#/trip/kyoto-2026/grid' },
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  };
  t.after(() => { globalThis.window = windowBefore; });
  for (const value of [undefined, 'bad-value', ...Object.keys(languages)]) {
    storage.set('landibot.v2.settings', JSON.stringify({ locale: value, defaultOrigin: 'Montréal' }));
    const state = tripService.loadState();
    assert.equal(state.currentScreen, 'explore-grid');
    assert.equal(state.settings.locale, normalizeLocale(value));
    assert.equal(state.settings.defaultOrigin, 'Montréal');
    tripService.saveState(state);
    assert.deepEqual(tripService.loadState().settings, state.settings);
  }
});

test('late bootstrap merges remote preferences without overriding a fresh language choice', () => {
  const remote = { ...INITIAL_SETTINGS, currency: 'EUR', defaultOrigin: 'Paris', locale: 'ja' };
  const patch = settingsPatch(INITIAL_SETTINGS, { locale: 'fr' });
  assert.deepEqual(patch, { locale: 'fr' });
  assert.deepEqual(mergeSettings(INITIAL_SETTINGS, remote, patch), { ...remote, locale: 'fr' });
  assert.equal(mergeSettings(INITIAL_SETTINGS, remote, {}).locale, 'ja');
});

test('first-run onboarding triggers once per machine and survives demo reset', t => {
  const storage = new Map();
  const windowBefore = globalThis.window;
  globalThis.window = {
    location: { hash: '' },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
  };
  t.after(() => { globalThis.window = windowBefore; });

  assert.equal(INITIAL_SETTINGS.onboardingCompleted, false);
  assert.equal(INITIAL_SETTINGS.emailCompanion.email, '');

  const firstOpen = tripService.loadState();
  assert.equal(firstOpen.settings.onboardingCompleted, false);

  tripService.saveState({
    ...firstOpen,
    settings: { ...firstOpen.settings, onboardingCompleted: true },
  });
  assert.equal(tripService.loadState().settings.onboardingCompleted, true);

  const afterReset = tripService.resetDemoState('en', true);
  assert.equal(afterReset.settings.onboardingCompleted, true);
  assert.equal(tripService.loadState().settings.onboardingCompleted, true);
  assert.equal(
    mergeSettings({ ...INITIAL_SETTINGS, onboardingCompleted: true }, INITIAL_SETTINGS, {}).onboardingCompleted,
    true
  );
});

test('existing trip labels and dates update without writing translations to the trip', () => {
  const [trip] = createInitialTrips();
  const snapshot = structuredClone(trip);
  for (const locale of Object.keys(languages)) {
    const i = createI18n(locale);
    assert.equal(i.tripRange(trip), i.range('2026-11-17', '2026-11-21'));
    assert.ok(!i.tripName(trip).includes('{'));
    assert.ok(i.dateLabel('11月19日 16:00').endsWith('16:00'));
    assert.ok(i.dateLabel('2026-11-19 (周四)').includes('2026'));
    assert.ok(i.days(5).includes('5') && i.guests(2).includes('2'));
  }
  assert.deepEqual(trip, snapshot);
  const en = createI18n('en');
  assert.equal(en.days(1), '1 day');
  assert.equal(en.guests(1), '1 traveler');
  assert.equal(en.t('45–60 分钟'), '45–60 min');
  for (const entry of DESTINATION_CATALOG) assert.doesNotMatch(en.destinationLabel(entry), /[一-龥]/);
});

test('English booking fields localize sample data and receipt defaults while preserving custom names', () => {
  const en = createI18n('en');
  const [trip] = createInitialTrips();
  for (const booking of trip.bookings) {
    for (const field of ['title', 'timeSlot', 'branchName']) {
      assert.doesNotMatch(en.bookingText(booking, field), /\p{Script=Han}/u);
    }
  }
  for (const title of ['已预订项目', '已预订航班', '已预订住宿', '已预订体验']) {
    assert.match(en.bookingTitle(title), /^Booked /);
    assert.equal(en.bookingText({ id: 'imported', title }, 'title'), en.bookingTitle(title));
    assert.equal(en.stopTitle({ bookingId: 'imported', title }), en.bookingTitle(title));
  }
  assert.equal(en.bookingText({ id: 'personal', title: '京都' }, 'title'), '京都');
});

test('localize built-in categories, card details and travel ideas', () => {
  const cards = [
    ...CATEGORIES.flatMap(({ id }) => exploreCatalog.remaining('京都，日本', id, [])),
    ...travelIdeas('巴黎，法国'), ...createInitialTrips()[1].cards,
    ...['东京', '上海', '巴黎', '北京', '大阪', '杭州', '波特兰', '巴厘岛'].flatMap(cityHighlights),
  ];
  const fields = ['title', 'subtitle', 'area', 'durationLabel', 'scheduleLabel', 'priceLabel',
    'sourceName', 'verifiedAt', 'availabilityNote', 'branchOrShopHint', 'shortDesc', 'story', 'bookingBadge'];
  for (const locale of ['en', 'fr', 'es', 'ko']) {
    const { t } = createI18n(locale);
    for (const { label } of CATEGORIES) assert.doesNotMatch(t(label), /[一-龥]/);
    for (const card of cards) {
      for (const field of fields) {
        if (typeof card[field] === 'string') {
          assert.doesNotMatch(t(card[field]), /[一-龥]/, [locale, card.id, field].join(' '));
        }
      }
    }
  }
});

test('free text is distinct from stock labels and translated map metadata', () => {
  const i = createI18n('en');
  const title = '预算';
  assert.equal(i.bookingText({ id: 'bk-pre-1', title }, 'title'), title);
  assert.equal(i.stopTitle({ title, bookingId: 'bk-pre-1' }), title);
  assert.equal(i.tripName({ id: 'custom', name: title, condition: { destination: 'Kyoto', days: 5 } }), title);
  assert.equal(i.stayName(title), title);
  assert.equal(i.t('巴黎，法国 · 具体区域待匹配').startsWith('Paris · '), true);
  assert.equal(i.t('餐厅 · pizza · Café 中央'), 'Restaurant · pizza · Café 中央');
  const description = i.t('京都的博物馆，距中心约 300 m（直线距离）。地址为 西九条。地图标注需提前预约。');
  assert.match(description, /Kyoto.*Museum.*300 m.*西九条.*Advance booking/);
});

test('loading legacy browser settings removes secrets and untrusted grants before reading corrupt trips', t => {
  const previous = globalThis.window;
  const key = 'landibot.v2.settings';
  const storage = new Map();
  globalThis.window = {
    location: { hash: '' },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
  };
  t.after(() => { globalThis.window = previous; });
  const legacy = structuredClone(INITIAL_SETTINGS);
  Object.assign(legacy.emailCompanion, { smtpPass: 'sentinel-smtp', resendApiKey: 'sentinel-resend', enabled: true, verified: true });
  legacy.googleMaps.apiKey = 'sentinel-maps';
  storage.set(key, JSON.stringify(legacy));
  storage.set('landibot.v2.trips', '{');
  const state = tripService.loadState();
  assert.doesNotMatch(storage.get(key), /sentinel/);
  assert.equal(JSON.parse(storage.get(key)).emailCompanion.verified, false);
  tripService.saveState({ ...state, settings: legacy });
  assert.doesNotMatch(storage.get(key), /sentinel/);
  assert.equal(tripService.loadState().settings.emailCompanion.enabled, false);
  assert.equal(legacy.emailCompanion.smtpPass, 'sentinel-smtp');
});

test('English map defaults and language names remain separate from explicit preferences', async () => {
  const { languageName } = await import('../src/i18n/locale.ts');
  assert.equal(INITIAL_SETTINGS.googleMaps.language, 'en');
  for (const code of Object.keys(languages)) {
    assert.doesNotMatch(languageName(code, 'en'), /[一-龥ぁ-んァ-ヶ가-힣]/);
    assert.equal(languageName(code, 'ja'), languages[code]);
  }
  const remote = { googleMaps: { ...INITIAL_SETTINGS.googleMaps, language: 'zh-CN' } };
  assert.equal(mergeSettings(INITIAL_SETTINGS, remote, {}).googleMaps.language, 'zh-CN');
});

test('common API, mail and delivery feedback has English text without changing other translations', async () => {
  const { readFileSync } = await import('node:fs');
  const { englishFeedback } = await import('../src/i18n/englishFeedback.ts');
  const en = createI18n('en');
  for (const source of Object.keys(englishFeedback)) {
    assert.doesNotMatch(en.t(source), /[一-龥]/, source);
    assert.equal(createI18n('zh-CN').t(source), source);
  }
  for (const file of ['mail/settings.ts', 'mail/service.ts', 'mail/transport.ts', 'routes/apiRouter.ts', 'discovery/places.ts']) {
    const source = readFileSync(new URL('../../server/src/' + file, import.meta.url), 'utf8');
    for (const match of source.matchAll(/(?:new DestinationResolutionError\('[^']+',\s*|new MailError\(|failed\(|reason:\s*|message:\s*)'([^']+)'/g)) {
      assert.doesNotMatch(en.t(match[1]), /[一-龥]/, file + ': ' + match[1]);
    }
  }
});
