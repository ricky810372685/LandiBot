import test from 'node:test';
import assert from 'node:assert/strict';
import { createMailClient, mailConfig, validTimeZone, timeZones } from '../src/services/mail.ts';
import { INITIAL_SETTINGS } from '../src/data/mockTrips.ts';
import { createI18n } from '../src/i18n/format.ts';
import { languages } from '../src/i18n/locale.ts';

const status = {emailCompanion: {...INITIAL_SETTINGS.emailCompanion, smtpPassSet: true}, codePending: false, timeZone: 'Asia/Tokyo', lastCheckAt: null, deliveries: []};

test('mail endpoints preserve trip scope, credentials and authoritative responses', async () => {
  const requests = [];
  const mail = createMailClient('https://service.invalid/', async (url, init) => {
    requests.push({url, ...init});
    return Response.json(status);
  });
  const trip = 'trip / 中文';
  assert.deepEqual(await mail.status(trip), status);
  assert.equal(requests[0].url, 'https://service.invalid/api/v1/mail?tripId=trip%20%2F%20%E4%B8%AD%E6%96%87');
  await mail.config(trip, mailConfig({...status.emailCompanion, email:' test@example.invalid '}));
  await mail.requestCode(trip, 'test@example.invalid');
  await mail.verify(trip, 'test@example.invalid', '123456');
  await mail.test(trip, 'test@example.invalid');
  for (const action of ['enable','pause','disable']) await mail.subscription(trip, 'test@example.invalid', action, 'Asia/Tokyo');
  assert.deepEqual(requests.slice(1).map(x => x.url.split('/mail/')[1]), ['config','request-code','verify','test','subscription','subscription','subscription']);
  assert.ok(requests.every(x => x.credentials === 'include' && x.signal instanceof AbortSignal));
  assert.ok(requests.slice(1).every(x => x.method === 'POST' && JSON.parse(x.body).tripId === trip));
  assert.deepEqual(JSON.parse(requests.at(-1).body), {tripId: trip, email:'test@example.invalid', action:'disable', timeZone:'Asia/Tokyo'});
});

test('configuration excludes authorization flags and only sends deliberately entered secrets', () => {
  const config = mailConfig({...status.emailCompanion, enabled: true, paused: true, verified: true, smtpPassSet:true, resendApiKeySet:true, smtpPass:'', resendApiKey:'', clearSmtpPass:true});
  for (const key of ['enabled','paused','verified','smtpPassSet','resendApiKeySet']) assert.equal(Object.hasOwn(config,key),false,key);
  assert.equal(config.smtpPass,'');
  assert.equal(config.clearSmtpPass,true);
  assert.equal(Object.hasOwn(config,'clearResendApiKey'),false);
  assert.equal(mailConfig({...status.emailCompanion,smtpPass:'new-password'}).smtpPass,'new-password');
});

test('failed or uncertain mail requests are not retried automatically', async () => {
  let calls = 0;
  const mail = createMailClient('', async () => {
    calls++;
    return Response.json({code:'rate_limited',message:'Wait before resending'}, {status:429});
  });
  await assert.rejects(mail.requestCode('trip','test@example.invalid'), error => error.code === 'rate_limited' && error.status === 429);
  assert.equal(calls,1);
  const uncertain = createMailClient('',async () => { calls++; throw new TypeError('Network failure'); });
  await assert.rejects(uncertain.test('trip','test@example.invalid'));
  assert.equal(calls,2);
});

test('searchable time zones validate IANA names and reject ambiguous input', () => {
  assert.ok(timeZones().includes('Asia/Tokyo'));
  assert.ok(timeZones().includes('UTC'));
  assert.equal(validTimeZone('Asia/Tokyo'),true);
  for (const value of ['', 'Tokyo city', 'Mars/City']) assert.equal(validTimeZone(value),false);
});

test('mail setup, scope and delivery status are translated for all supported languages', () => {
  for (const locale of Object.keys(languages).filter(x => x !== 'zh-CN')) {
    const i = createI18n(locale);
    for (const text of ['启用当前旅行','投递记录','发送时区（IANA，可搜索）','结果未知，请先刷新记录','本地服务未连接，请启动服务后刷新']) {
      assert.notEqual(i.t(text),text,`${locale}: ${text}`);
    }
  }
});

test('offline email panel disables actions and explains local-service and delivery limits in every language', async t => {
  const { createServer } = await import('vite');
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createInitialTrips } = await import('../src/data/mockTrips.ts');
  const vite = await createServer({configFile:false, envFile:false, appType:'custom', optimizeDeps:{noDiscovery:true}, server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
  t.after(() => vite.close());
  const { EmailCompanionPanel } = await vite.ssrLoadModule('/src/components/EmailCompanionPanel.tsx');
  const context = globalThis.__LANDIBOT_APP_CONTEXT__;
  assert.ok(context);
  for (const locale of Object.keys(languages)) {
    const i18n = createI18n(locale);
    const html = renderToStaticMarkup(createElement(context.Provider,{value:{
      activeTrip:createInitialTrips()[0], settings:INITIAL_SETTINGS, applyMailStatus:() => {}, i18n,
    }},createElement(EmailCompanionPanel)));
    assert.match(html, /<fieldset disabled=""/);
    assert.ok(html.includes(i18n.t('本地服务未连接，请启动服务后刷新')));
    assert.ok(html.includes(i18n.t('仅本地旅行服务在线时才会发送。邮件受理不代表送达或已读。')));
    assert.match(html, /type="password"/);
    assert.match(html, /<datalist/);
    assert.ok(!html.includes('482910'));
  }
});

test('maps keys stay out of backend-connected settings; blank preserves and clear explicitly deletes', async () => {
  const { localMapsSettings } = await import('../src/store/settings.ts');
  const current = {...INITIAL_SETTINGS.googleMaps, apiKey:'', apiKeySet:true};
  const newKey = {...current, apiKey:'new-secret'};
  assert.equal(localMapsSettings(current,newKey,true).apiKey,'');
  assert.equal(localMapsSettings(current,newKey,true).apiKeySet,true);
  assert.equal(localMapsSettings(current,{...current,apiKey:''},true).apiKeySet,true);
  const cleared = localMapsSettings(current,{...current,apiKey:'',clearApiKey:true},true);
  assert.equal(cleared.apiKey,'');
  assert.equal(cleared.apiKeySet,false);
  assert.equal(Object.hasOwn(cleared,'clearApiKey'),false);
  assert.equal(localMapsSettings(current,newKey,false).apiKey,'new-secret');
  assert.equal(localMapsSettings({...current,apiKey:'memory-only'},current,false).apiKey,'memory-only');
});
