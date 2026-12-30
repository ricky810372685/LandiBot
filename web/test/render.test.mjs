import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { languages, languageName } from '../src/i18n/locale.ts';
import { createI18n } from '../src/i18n/format.ts';
import { createTripDraft } from '../src/data/newTrip.ts';
import { createInitialTrips } from '../src/data/mockTrips.ts';

test('all seven languages render the home form and bookmarked workbench screens', async t => {
  // Use Vite only as a module loader. No listening socket, browser or project API.
  const vite = await createServer({
    configFile: false, envFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  const windowBefore = globalThis.window;
  t.after(async () => {
    globalThis.window = windowBefore;
    await vite.close();
  });
  const { App } = await vite.ssrLoadModule('/src/App.tsx');
  const demos = createInitialTrips();
  const kyoto = createTripDraft({ ...demos[0].condition, startDateIso: '2027-05-12', endDateIso: '2027-05-16' });
  const paris = createTripDraft({ ...kyoto.condition, destination: '巴黎，法国', destinationEn: 'PARIS' });
  const trips = JSON.stringify([...demos, kyoto, paris]);
  const routes = ['#/new', '#/trip/highway1-2026/explore',
    '#/trip/' + kyoto.id + '/conflict-booked', '#/trip/' + paris.id + '/explore',
    ...['explore', 'grid', 'conflict', 'conflict-booked', 'itinerary'].map(view => '#/trip/kyoto-2026/' + view)];

  for (const locale of Object.keys(languages)) {
    const i = createI18n(locale);
    const saved = JSON.stringify({ locale });
    for (const hash of routes) {
      globalThis.window = {
        location: { hash },
        localStorage: { getItem: key => key === 'landibot.v2.settings' ? saved : key === 'landibot.v2.trips' ? trips : null },
      };
      const html = renderToStaticMarkup(createElement(App));
      assert.ok(html.includes('<main'), hash);
      if (hash === '#/new') {
        const header = html.match(/<header\b[^>]*>(.*?)<\/header>/s)?.[1];
        assert.ok(header, 'home header is rendered');
        const trigger = [...header.matchAll(/<button\b([^>]*)>(.*?)<\/button>/gs)]
          .find(([, attributes]) => attributes.includes('aria-haspopup="menu"'));
        assert.ok(trigger, 'language menu trigger is rendered');
        assert.match(trigger[1], /\btype="button"/);
        assert.match(trigger[1], /\baria-expanded="false"/);
        const menuId = trigger[1].match(/\baria-controls="([^"]+)"/)?.[1];
        assert.ok(menuId, 'language menu trigger references its menu');
        const label = trigger[2].match(/<span\b([^>]*)>(.*?)<\/span>/s);
        assert.ok(label, 'language menu trigger has a label');
        assert.match(label[1], new RegExp(`\\blang="${locale}"`));
        assert.equal(label[2].replace(/<[^>]*>/g, ''), languages[locale]);
        const menu = header.match(/<div\b(?=[^>]*\brole="menu")([^>]*)>(.*?)<\/div>/s);
        assert.ok(menu, 'language menu is rendered in the header');
        assert.equal(menu[1].match(/\bid="([^"]+)"/)?.[1], menuId);
        assert.match(menu[1], /\bhidden=""/);
        const options = [...menu[2].matchAll(/<button\b([^>]*)>(.*?)<\/button>/gs)];
        assert.equal(options.length, 7);
        for (const code of Object.keys(languages)) {
          const option = options[Object.keys(languages).indexOf(code)];
          assert.ok(option, `language option ${code} is rendered`);
          assert.match(option[1], /\brole="menuitemradio"/);
          assert.match(option[1], new RegExp(`\\baria-checked="${locale === code}"`));
          assert.match(option[1], new RegExp(`\\blang="${locale === 'en' ? 'en' : code}"`));
          assert.equal(option[2].replace(/<[^>]*>/g, ''), languageName(code, locale));
        }
        assert.ok(html.includes(i.t('这一次，想去哪里？')));
        assert.ok(html.includes(i.t('开始探索')));
        assert.ok(html.includes(i.t('旧金山')));
      }
      const visible = html
        .replace(/<div\b(?=[^>]*\brole="menu")(?=[^>]*\bhidden="")[^>]*>.*?<\/div>/gs, '')
        .replace(/<select.*?<\/select>/gs, '').replace(/<[^>]*>/g, ' ');
      assert.doesNotMatch(visible, /\{\w+\}/, hash);
      if (locale === 'en') {
        for (const [, attribute, value] of html.matchAll(/\b(placeholder|aria-label|title|alt)="([^"]*)"/g)) {
          assert.doesNotMatch(value, /[一-龥]/, hash + ' ' + attribute);
        }
      }
      if (hash.includes(kyoto.id)) assert.ok(visible.includes(i.dateLabel(kyoto.conflict.dayDateLabel)));
      if (['en', 'fr', 'es', 'ko'].includes(locale)) {
        assert.doesNotMatch(visible, /[一-龥]/, locale + ' ' + hash);
      }
    }
  }
});
