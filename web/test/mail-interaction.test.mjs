import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement, act } from 'react';
import { createServer } from 'vite';
import { JSDOM } from 'jsdom';
import { INITIAL_SETTINGS, createInitialTrips } from '../src/data/mockTrips.ts';
import { createI18n } from '../src/i18n/format.ts';

// No listening socket, GUI or real network: jsdom holds the DOM, and every
// request is handled by the stateful JSON fake below.
test('online mail panel completes real React interactions against a fake JSON service', async t => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {url:'http://component.invalid/'});
  const previous = new Map();
  for (const [key,value] of Object.entries({window:dom.window, document:dom.window.document,
    navigator:dom.window.navigator, HTMLElement:dom.window.HTMLElement, Event:dom.window.Event,
    MouseEvent:dom.window.MouseEvent, IS_REACT_ACT_ENVIRONMENT:true})) {
    previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  }
  const trip = createInitialTrips()[0];
  const i18n = createI18n('en');
  const server = {emailCompanion:{...INITIAL_SETTINGS.emailCompanion, email:'', enabled:false, paused:false,
    verified:false, smtpHost:'', smtpPort:'465', smtpUser:'', smtpPass:'', resendApiKey:'', smtpPassSet:false,
    resendApiKeySet:false, senderEmail:''}, codePending:false, timeZone:'Asia/Tokyo', lastCheckAt:null, deliveries:[]};
  const requests = [];
  const snapshots = [];
  const holds = new Map();
  let failNextTest = null;
  let failNextStatus = false;
  const copy = value => JSON.parse(JSON.stringify(value));
  const holdNext = endpoint => {
    let resolve;
    const promise = new Promise(done => {resolve = done;});
    holds.set(endpoint,promise);
    return () => {holds.delete(endpoint); resolve();};
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url,init) => {
    const target = new URL(url,'http://component.invalid');
    assert.ok(target.pathname.startsWith('/api/v1/mail'),'all requests stay in the fake mail service');
    const endpoint = target.pathname.slice('/api/v1/mail'.length);
    const body = init.body ? JSON.parse(init.body) : null;
    requests.push({endpoint,method:init.method,body});
    assert.equal(init.credentials,'include');
    assert.equal(body?.tripId ?? target.searchParams.get('tripId'),trip.id);
    if (holds.has(endpoint)) await holds.get(endpoint);
    if (endpoint === '' && failNextStatus) {failNextStatus = false; throw new TypeError('service offline');}
    if (endpoint === '/config') {
      const config = body.emailCompanion;
      for (const key of ['verified','enabled','paused','smtpPassSet','resendApiKeySet']) assert.equal(Object.hasOwn(config,key),false);
      const {smtpPass,resendApiKey,clearSmtpPass,clearResendApiKey,...nonSecrets} = config;
      if (config.email !== server.emailCompanion.email) Object.assign(server.emailCompanion,{verified:false,enabled:false,paused:false});
      Object.assign(server.emailCompanion,nonSecrets);
      if (smtpPass) server.emailCompanion.smtpPassSet = true;
      if (resendApiKey) server.emailCompanion.resendApiKeySet = true;
      if (clearSmtpPass) server.emailCompanion.smtpPassSet = false;
      if (clearResendApiKey) server.emailCompanion.resendApiKeySet = false;
    } else if (endpoint === '/request-code') {
      assert.equal(body.email,server.emailCompanion.email);
      server.codePending = true;
      server.deliveries.push({kind:'verification',status:'accepted',at:'2027-01-01T00:00:00Z'});
    } else if (endpoint === '/verify') {
      if (body.code !== '654321') return Response.json({code:'INVALID_CODE',message:'Verification rejected'},{status:400});
      server.emailCompanion.verified = true;
      server.codePending = false;
    } else if (endpoint === '/test') {
      assert.equal(server.emailCompanion.verified,true);
      if (failNextTest) {
        const failure = failNextTest;
        failNextTest = null;
        if (failure === 'network') throw new TypeError('private transport diagnostics');
        return Response.json({code:'DELIVERY_FAILED',message:'Simulated delivery rejected'},{status:502});
      }
      server.deliveries.push({kind:'test',status:'accepted',at:'2027-01-01T00:01:00Z'});
    } else if (endpoint === '/subscription') {
      assert.equal(body.email,server.emailCompanion.email);
      assert.equal(body.timeZone,'Asia/Tokyo');
      Object.assign(server.emailCompanion,{enabled:body.action !== 'disable',paused:body.action === 'pause'});
    } else assert.equal(endpoint,'');
    // Mutations deliberately return a stale-looking status. The component must
    // refresh GET and display that authoritative state, never trust this body.
    return Response.json(endpoint ? {...copy(server),emailCompanion:{...copy(server.emailCompanion),enabled:false,paused:false,verified:false}} : copy(server));
  };
  const vite = await createServer({configFile:false,envFile:false,appType:'custom',
    define:{'import.meta.env.VITE_API_BASE_URL':JSON.stringify('same-origin')},
    optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
  const { EmailCompanionPanel } = await vite.ssrLoadModule('/src/components/EmailCompanionPanel.tsx');
  const { createRoot } = await import('react-dom/client');
  const context = globalThis.__LANDIBOT_APP_CONTEXT__;
  const container = document.getElementById('root');
  const root = createRoot(container);
  t.after(async () => {
    await act(async () => root.unmount());
    await vite.close();
    dom.window.close();
    globalThis.fetch = originalFetch;
    for (const [key,descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  });
  const render = key => root.render(createElement(context.Provider,{value:{activeTrip:trip,settings:INITIAL_SETTINGS,
    i18n,applyMailStatus:(tripId,settings) => snapshots.push({tripId,...copy(settings)})}},createElement(EmailCompanionPanel,{key})));
  const button = source => {
    const found = [...container.querySelectorAll('button')].find(node => node.textContent === i18n.t(source));
    assert.ok(found,`button ${source}`);
    return found;
  };
  const input = source => {
    const found = [...container.querySelectorAll('label')].find(node => node.textContent.startsWith(i18n.t(source)))?.querySelector('input,select');
    assert.ok(found,`input ${source}`);
    return found;
  };
  const settle = () => act(async () => {await new Promise(setImmediate);});
  const click = source => act(async () => {button(source).click(); await new Promise(setImmediate);});
  const fill = (source,value) => act(async () => {
    const node = input(source);
    const prototype = node.tagName === 'SELECT' ? dom.window.HTMLSelectElement.prototype : dom.window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype,'value').set.call(node,value);
    node.dispatchEvent(new dom.window.Event(node.tagName === 'SELECT' ? 'change' : 'input',{bubbles:true}));
  });
  const count = endpoint => requests.filter(item => item.endpoint === endpoint).length;
  const idle = () => {
    assert.equal(container.querySelector('.mail-panel').getAttribute('aria-busy'),'false');
    assert.equal(container.querySelector('fieldset').disabled,false);
    assert.equal(button('刷新状态').disabled,false);
  };

  await t.test('loading disables controls; editing stays local until a single saved request completes',async () => {
    const release = holdNext('');
    await act(async () => render('first'));
    assert.equal(container.querySelector('.mail-panel').getAttribute('aria-busy'),'true');
    assert.equal(container.querySelector('fieldset').disabled,true);
    assert.equal(button('刷新状态').disabled,true);
    release(); await settle(); idle();
    const before = requests.length;
    await fill('收件邮箱','traveler@example.invalid');
    await fill('SMTP 主机','smtp.example.invalid');
    await fill('发件账号（如 bot@domain.com）','smtp-user');
    await fill('应用专用密码 / SMTP 授权码','fixture-only-secret');
    assert.equal(input('应用专用密码 / SMTP 授权码').type,'password');
    assert.equal(requests.length,before,'typing never sends requests');
    const saved = holdNext('/config');
    await act(async () => {button('保存配置').click(); button('保存配置').click(); await new Promise(setImmediate);});
    assert.equal(count('/config'),1,'immediate repeated click is intercepted');
    assert.equal(button('保存配置').matches(':disabled'),true);
    assert.equal(container.querySelector('.mail-panel').getAttribute('aria-busy'),'true');
    saved(); await settle(); idle();
    assert.equal(requests.find(item => item.endpoint === '/config').body.emailCompanion.smtpPass,'fixture-only-secret');
    assert.equal(input('密码已保存，留空保留').value,'');
    assert.ok(!container.textContent.includes('fixture-only-secret'));
    assert.ok(snapshots.every(item => item.smtpPass === '' && item.resendApiKey === ''));
  });

  await t.test('request code is serialized, pending code survives reopening, and verification handles rejection',async () => {
    const release = holdNext('/request-code');
    await act(async () => {button('发验证码').click(); button('发验证码').click(); await new Promise(setImmediate);});
    assert.equal(count('/request-code'),1);
    assert.equal(container.querySelector('fieldset').disabled,true);
    release(); await settle(); idle();
    assert.equal(button('请稍后重发').disabled,true);
    assert.ok(input('请输入收到的验证码'));
    await act(async () => render('reopened')); await settle();
    assert.ok(input('请输入收到的验证码'),'GET codePending restores the verification input');
    assert.equal(input('密码已保存，留空保留').value,'');
    await fill('请输入收到的验证码','111111');
    await click('验证'); idle();
    assert.match(container.querySelector('[role="alert"]').textContent,/Verification rejected/);
    assert.equal(button('验证').disabled,false,'a failed request releases the action controls');
    await fill('请输入收到的验证码','654321');
    await click('验证'); idle();
    assert.equal(container.querySelector('[autocomplete="one-time-code"]'),null);
    assert.equal(button('发送测试信').disabled,false);
    assert.equal(snapshots.at(-1).verified,true,'GET overrides the stale mutation response');
  });

  await t.test('test delivery and per-trip enable, pause, resume and disable reflect authoritative state',async () => {
    await click('发送测试信'); idle();
    assert.equal(count('/test'),1);
    assert.match(container.textContent,/Accepted/);
    assert.match(container.querySelector('[role="status"]').textContent,/accepted/i);
    await fill('发送时区（IANA，可搜索）','Mars/City');
    assert.equal(button('启用当前旅行').disabled,true);
    await fill('发送时区（IANA，可搜索）','Asia/Tokyo');
    assert.equal(button('启用当前旅行').disabled,false);
    const release = holdNext('/subscription');
    await act(async () => {button('启用当前旅行').click(); button('启用当前旅行').click(); await new Promise(setImmediate);});
    assert.equal(count('/subscription'),1);
    assert.equal(button('暂停陪伴').disabled,true);
    release(); await settle(); idle();
    assert.equal(button('暂停陪伴').disabled,false);
    assert.equal(snapshots.at(-1).enabled,true);
    // Unsaved recipient changes cannot prevent pausing the server's existing subscription.
    await fill('收件邮箱','draft-only@example.invalid');
    await click('暂停陪伴'); idle();
    assert.equal(requests.filter(item => item.endpoint === '/subscription').at(-1).body.email,'traveler@example.invalid');
    assert.equal(snapshots.at(-1).paused,true);
    assert.equal(button('暂停陪伴').disabled,true);
    await click('刷新状态'); idle();
    assert.equal(input('收件邮箱').value,'traveler@example.invalid');
    await click('恢复当前旅行'); idle();
    assert.equal(snapshots.at(-1).paused,false);
    await click('关闭陪伴'); idle();
    assert.equal(snapshots.at(-1).enabled,false);
    assert.equal(button('暂停陪伴').disabled,true);
    assert.equal(button('关闭陪伴').disabled,true);
    assert.deepEqual(requests.filter(item => item.endpoint === '/subscription').map(item => item.body.action),['enable','pause','enable','disable']);
  });

  await t.test('HTTP and uncertain network failures show actionable alerts, refresh status and never resend automatically',async () => {
    failNextTest = 'http';
    const before = count('/test');
    await click('发送测试信'); idle();
    assert.equal(count('/test'),before+1);
    assert.match(container.querySelector('[role="alert"]').textContent,/Simulated delivery rejected/);
    assert.equal(button('发送测试信').disabled,false);
    failNextTest = 'network';
    await click('发送测试信'); idle();
    assert.equal(count('/test'),before+2);
    assert.equal(container.querySelector('[role="alert"]').textContent,i18n.t('请求结果未确认，请刷新状态，勿盲目重发'));
    assert.ok(!container.textContent.includes('private transport diagnostics'));
    assert.equal(requests.at(-1).endpoint,'','failure follows with a status read, never another send');
    assert.equal(button('发送测试信').disabled,false);
    assert.ok(requests.filter(item => item.endpoint === '/config').slice(1).every(item => item.body.emailCompanion.smtpPass === ''),'saved secrets are never re-echoed in subsequent requests');
  });

  await t.test('an unavailable service keeps actions disabled until an explicit status refresh succeeds',async () => {
    failNextStatus = true;
    await act(async () => render('reconnect')); await settle();
    assert.equal(container.querySelector('fieldset').disabled,true);
    assert.equal(button('刷新状态').disabled,false);
    assert.equal(container.querySelector('[role="alert"]').textContent,i18n.t('本地服务未连接，请启动服务后刷新'));
    await click('刷新状态'); idle();
    assert.equal(container.querySelector('[role="alert"]'),null);
    assert.equal(input('收件邮箱').value,'traveler@example.invalid');
    assert.equal(input('密码已保存，留空保留').value,'');
    assert.equal(button('发送测试信').disabled,false);
  });

});
