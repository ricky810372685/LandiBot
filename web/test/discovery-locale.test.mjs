import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement, useCallback, useState, act } from 'react';
import { createServer } from 'vite';
import { JSDOM } from 'jsdom';
import { createInitialTrips } from '../src/data/mockTrips.ts';

test('discovery refetches en → zh → en and ignores pending responses from a previous locale', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://component.invalid/' });
  const previous = new Map();
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document,
    navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const vite = await createServer({ configFile: false, envFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  const { usePlaceDiscovery } = await vite.ssrLoadModule('/src/store/usePlaceDiscovery.ts');
  const { landiApi } = await vite.ssrLoadModule('/src/services/api/index.ts');
  const original = landiApi.discoverPlaces;
  const requests = [];
  landiApi.discoverPlaces = request => new Promise(resolve => requests.push({ ...request, resolve }));
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root'));
  t.after(async () => {
    await act(async () => root.unmount());
    landiApi.discoverPlaces = original;
    await vite.close(); dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
  });
  const initial = createInitialTrips()[0];
  let state;
  function Harness({ locale }) {
    const [trip, setTrip] = useState(initial);
    const update = useCallback(updater => setTrip(updater), []);
    const discovery = usePlaceDiscovery(trip, 'explore-grid', update, trip.id, locale);
    state = { trip, discovery };
    return createElement('div', null, trip.discovery?.locale ?? 'initial');
  }
  const render = locale => act(async () => root.render(createElement(Harness, { locale })));
  const resolve = request => act(async () => request.resolve({ locale: request.locale, remaining: {},
    cards: [{ ...initial.cards[0], id: 'osm-node-1', placeId: 'osm:node:1', photoPending: false,
      title: request.locale === 'en' ? 'English Museum' : '中文博物馆' }] }));
  await render('en');
  assert.equal(requests.length, 1);
  await resolve(requests[0]);
  await render('zh-CN');
  await resolve(requests[1]);
  assert.equal(state.trip.discovery.locale, 'zh-CN');
  await render('en');
  assert.equal(requests.length, 3);
  await resolve(requests[2]);
  assert.equal(state.trip.discovery.locale, 'en');
  assert.equal(state.trip.cards.find(card => card.id === 'osm-node-1').title, 'English Museum');
  await render('zh-CN');
  assert.equal(requests.length, 4);
  await render('en');
  await resolve(requests[3]);
  assert.equal(state.trip.discovery.locale, 'en');
  assert.equal(state.discovery.searchingPlaces, false);
  assert.deepEqual(requests.map(request => request.locale), ['en', 'zh-CN', 'en', 'zh-CN']);
});
