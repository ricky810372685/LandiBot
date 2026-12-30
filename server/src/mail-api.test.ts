import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createLandiServer } from './index.ts';
import { createTripDraft } from '../../web/src/data/newTrip.ts';
import { createMailClient, mailConfig } from '../../web/src/services/mail.ts';
import { INITIAL_SETTINGS } from '../../web/src/data/mockTrips.ts';
import type { DeliveryResult, MailConfig, MailMessage } from './mail/transport.ts';

// Synthetic fixtures, in-memory vault/SQLite and injected delivery: no real mail or personal files.
process.env.MAH_LIVE_TASKS = '0';
const address = 'traveler@example.com';
const firstTrip = 'mail-trip-a';
const secondTrip = 'mail-trip-b';
const secret = 'test-only-mail-secret';

async function fixture(t: TestContext) {
  let now = Date.parse('2035-04-01T00:00:00Z');
  let outcome: DeliveryResult = { status: 'accepted', receipt: 'test-only-receipt' };
  const sent: Array<{ config: MailConfig; message: MailMessage }> = [];
  const context = createLandiServer({ dbPath: ':memory:', port: 0, autoMail: false, mail: {
    now: () => now,
    transport: async (config, message) => { sent.push({ config: { ...config }, message: { ...message } }); return outcome; },
  } });
  for (const id of [firstTrip, secondTrip]) {
    context.db.saveTrip({ ...createTripDraft({ destination: '京都，日本', origin: '测试出发地', days: 2, guests: 1,
      startDateIso: '2035-04-02', dateRangeLabel: '2035-04-02 – 2035-04-03', budgetAmount: 1000, budgetCurrency: 'USD', pace: 'balanced', constraints: '' }), id });
  }
  await new Promise<void>((resolve, reject) => { context.server.once('error', reject); context.server.listen(0, '127.0.0.1', resolve); });
  const bound = context.server.address(); assert.ok(bound && typeof bound === 'object');
  const base = `http://127.0.0.1:${bound.port}`;
  const client = createMailClient(base);
  t.after(async () => {
    await context.mail.stop();
    await new Promise<void>(resolve => { context.server.close(() => resolve()); context.server.closeAllConnections(); });
    context.db.close();
  });
  const post = (path: string, body: unknown, headers: Record<string, string> = { 'Content-Type': 'application/json' }) =>
    fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) });
  const save = () => client.config(firstTrip, mailConfig({ ...INITIAL_SETTINGS.emailCompanion,
    email: address, provider: 'resend', resendApiKey: secret, senderEmail: 'sender@example.com' }));
  const code = () => {
    const value = sent.at(-1)?.message.text.match(/\b\d{6}\b/)?.[0];
    assert.ok(value, 'verification code must be obtained only from the delivered message'); return value;
  };
  const verify = async () => { await client.requestCode(firstTrip, address); return client.verify(firstTrip, address, code()); };
  const confirm = async (id: string) => {
    const response = await post(`/api/v1/trips/${id}/confirm`, {}); assert.equal(response.status, 200);
  };
  return { ...context, base, client, sent, post, save, code, verify, confirm,
    advance: (milliseconds: number) => { now += milliseconds; }, result: (result: DeliveryResult) => { outcome = result; } };
}

function rejectsCode(operation: Promise<unknown>, code: string, status?: number) {
  return assert.rejects(operation, error => error instanceof Error && 'code' in error && error.code === code
    && (status === undefined || ('status' in error && error.status === status)));
}

test('mail UI client saves config, verifies delivered code and sends an explicitly requested test', async t => {
  const ctx = await fixture(t);
  const saved = await ctx.save();
  assert.equal(saved.emailCompanion.email, address); assert.equal(saved.emailCompanion.verified, false);
  assert.equal(saved.emailCompanion.resendApiKey, ''); assert.equal(saved.emailCompanion.resendApiKeySet, true);
  assert.equal(ctx.sent.length, 0);
  await rejectsCode(ctx.client.test(firstTrip, address), 'NOT_VERIFIED', 403);
  await ctx.verify(); const deliveredCode = ctx.code();
  assert.equal((await ctx.client.status(firstTrip)).emailCompanion.verified, true);
  assert.equal(ctx.sent.length, 1); assert.equal(ctx.sent[0].message.to, address);
  assert.equal(ctx.sent[0].config.resendApiKey, secret);
  const status = await ctx.client.test(firstTrip, address);
  assert.equal(ctx.sent.length, 2); assert.equal(status.deliveries[0].kind, 'test'); assert.equal(status.deliveries[0].status, 'accepted');
  assert.equal(status.emailCompanion.enabled, false);
  assert.ok(!JSON.stringify(status).includes(secret)); assert.ok(!JSON.stringify(status).includes(deliveredCode));
});

test('server ignores forged verification/subscription flags in both configuration APIs', async t => {
  const ctx = await fixture(t); await ctx.save();
  const forged = { email: address, verified: true, enabled: true, paused: false, resendApiKeySet: true };
  let response = await ctx.post('/api/v1/mail/config', { tripId: firstTrip, emailCompanion: forged });
  assert.equal(response.status, 200);
  let status = await ctx.client.status(firstTrip); assert.equal(status.emailCompanion.verified, false); assert.equal(status.emailCompanion.enabled, false);
  response = await fetch(ctx.base + '/api/v1/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ emailCompanion: forged }) });
  assert.equal(response.status, 200);
  status = await ctx.client.status(firstTrip); assert.equal(status.emailCompanion.verified, false); assert.equal(status.emailCompanion.enabled, false);
  await rejectsCode(ctx.client.test(firstTrip, address), 'NOT_VERIFIED', 403); assert.equal(ctx.sent.length, 0);
  const patch = mailConfig({ ...INITIAL_SETTINGS.emailCompanion, ...forged });
  assert.ok(!('verified' in patch)); assert.ok(!('enabled' in patch)); assert.ok(!('resendApiKeySet' in patch));
});

test('OTP comes from random delivery, is stored only as a digest, expires and cannot be reused', async t => {
  const ctx = await fixture(t); await ctx.save();
  const codes = new Set<string>();
  for (let attempt = 0; attempt < 3; attempt++) {
    await ctx.client.requestCode(firstTrip, address); const code = ctx.code(); codes.add(code);
    assert.match(code, /^\d{6}$/);
    const row = ctx.db.db.prepare('SELECT * FROM mail_codes').get(); assert.ok(row);
    assert.ok(!Object.keys(row).some(key => ['code', 'plaintext'].includes(key)));
    assert.ok(row.digest instanceof Uint8Array); assert.ok(!Buffer.from(row.digest as Uint8Array).equals(Buffer.from(code)));
    ctx.advance(60_001);
  }
  // Three independent six-digit values colliding has probability 1 in 10^12.
  assert.ok(codes.size > 1, 'successive OTP messages must not use a hard-coded demonstration code');
  const latest = ctx.code(); await ctx.client.verify(firstTrip, address, latest);
  await rejectsCode(ctx.client.verify(firstTrip, address, latest), 'INVALID_CODE', 400);
  ctx.advance(60_001); await ctx.client.requestCode(firstTrip, address); const expired = ctx.code();
  ctx.advance(10 * 60_000);
  await rejectsCode(ctx.client.verify(firstTrip, address, expired), 'INVALID_CODE', 400);
});

test('five wrong OTP attempts exhaust the challenge even when the correct code follows', async t => {
  const ctx = await fixture(t); await ctx.save(); await ctx.client.requestCode(firstTrip, address);
  const valid = ctx.code(); const wrong = valid === '000000' ? '999999' : '000000';
  for (let attempt = 0; attempt < 5; attempt++) await rejectsCode(ctx.client.verify(firstTrip, address, wrong), 'INVALID_CODE', 400);
  await rejectsCode(ctx.client.verify(firstTrip, address, valid), 'INVALID_CODE', 400);
  assert.equal((await ctx.client.status(firstTrip)).emailCompanion.verified, false);
  assert.equal(ctx.db.db.prepare('SELECT attempts FROM mail_codes').get()?.attempts, 5);
});

test('subscription needs confirmation of the specified trip, and pause/disable stay isolated', async t => {
  const ctx = await fixture(t); await ctx.save(); await ctx.verify();
  await rejectsCode(ctx.client.subscription(firstTrip, address, 'enable', 'Asia/Tokyo'), 'UNCONFIRMED_TRIP', 409);
  // Pretending the draft is active cannot replace an immutable confirmation record.
  const draft = ctx.db.getTrip(firstTrip)!; ctx.db.saveTrip({ ...draft, status: 'confirmed', itineraryVersion: 'active', hasGeneratedItinerary: true });
  await rejectsCode(ctx.client.subscription(firstTrip, address, 'enable', 'Asia/Tokyo'), 'UNCONFIRMED_TRIP', 409);
  await ctx.confirm(firstTrip);
  const active = await ctx.client.subscription(firstTrip, address, 'enable', 'Asia/Tokyo'); assert.equal(active.emailCompanion.enabled, true);
  assert.equal((await ctx.client.status(secondTrip)).emailCompanion.enabled, false);
  await rejectsCode(ctx.client.subscription(secondTrip, address, 'enable', 'Asia/Tokyo'), 'UNCONFIRMED_TRIP', 409);
  await rejectsCode(ctx.client.subscription(firstTrip, address, 'enable', 'invalid/timezone'), 'INVALID_TIME_ZONE', 400);
  await ctx.confirm(secondTrip); await ctx.client.subscription(secondTrip, address, 'enable', 'UTC');
  const paused = await ctx.client.subscription(firstTrip, address, 'pause', 'Asia/Tokyo'); assert.equal(paused.emailCompanion.paused, true); assert.equal(paused.emailCompanion.enabled, false);
  assert.equal((await ctx.client.status(secondTrip)).emailCompanion.enabled, true);
  await ctx.client.subscription(firstTrip, address, 'disable', 'Asia/Tokyo'); assert.equal((await ctx.client.status(firstTrip)).emailCompanion.paused, false);
  assert.equal((await ctx.client.status(secondTrip)).emailCompanion.enabled, true);
});

test('changing address revokes verification, pending code and every trip subscription', async t => {
  const ctx = await fixture(t); await ctx.save(); await ctx.verify();
  for (const trip of [firstTrip, secondTrip]) { await ctx.confirm(trip); await ctx.client.subscription(trip, address, 'enable', 'UTC'); }
  ctx.advance(60_001); await ctx.client.requestCode(firstTrip, address); const oldCode = ctx.code();
  const response = await ctx.post('/api/v1/mail/config', { tripId: firstTrip, emailCompanion: { email: 'new-recipient@example.com', verified: true } }); assert.equal(response.status, 200);
  for (const trip of [firstTrip, secondTrip]) { const status = await ctx.client.status(trip); assert.equal(status.emailCompanion.verified, false); assert.equal(status.emailCompanion.enabled, false); }
  assert.equal(ctx.db.db.prepare('SELECT COUNT(*) AS count FROM mail_codes').get()?.count, 0);
  await rejectsCode(ctx.client.verify(firstTrip, address, oldCode), 'STALE_EMAIL', 409);
  await rejectsCode(ctx.client.verify(firstTrip, 'new-recipient@example.com', oldCode), 'INVALID_CODE', 400);
  await rejectsCode(ctx.client.test(firstTrip, address), 'STALE_EMAIL', 409);
});

test('failed/unknown sends remain visible, never verify a pending OTP, and count toward throttling', async t => {
  const ctx = await fixture(t); await ctx.save();
  for (const outcome of ['failed', 'unknown'] as const) {
    ctx.result(outcome === 'failed' ? { status: outcome, reason: '测试服务拒绝请求', retryable: true } : { status: outcome, reason: '测试投递状态待确认' });
    await rejectsCode(ctx.client.requestCode(firstTrip, address), outcome === 'failed' ? 'DELIVERY_FAILED' : 'DELIVERY_UNKNOWN', 502);
    const code = ctx.code(); await rejectsCode(ctx.client.verify(firstTrip, address, code), 'INVALID_CODE', 400);
    const status = await ctx.client.status(firstTrip); assert.equal(status.deliveries[0].status, outcome); assert.equal(status.emailCompanion.verified, false);
    const count = ctx.sent.length; await rejectsCode(ctx.client.requestCode(firstTrip, address), 'RATE_LIMITED', 429); assert.equal(ctx.sent.length, count);
    ctx.advance(60_001);
  }
  ctx.result({ status: 'accepted', receipt: 'recovered' }); await ctx.verify();
  await ctx.client.test(firstTrip, address); const count = ctx.sent.length;
  await rejectsCode(ctx.client.test(firstTrip, address), 'RATE_LIMITED', 429); assert.equal(ctx.sent.length, count);
  ctx.advance(15_001); await ctx.client.test(firstTrip, address); assert.equal(ctx.sent.length, count + 1);
});

test('verification delivery has an hourly quota in addition to the minimum interval', async t => {
  const ctx = await fixture(t); await ctx.save();
  for (let index = 0; index < 10; index++) { await ctx.client.requestCode(firstTrip, address); ctx.advance(60_001); }
  await rejectsCode(ctx.client.requestCode(firstTrip, address), 'RATE_LIMITED', 429); assert.equal(ctx.sent.length, 10);
  ctx.advance(60 * 60_000); await ctx.client.requestCode(firstTrip, address); assert.equal(ctx.sent.length, 11);
});

test('mail HTTP endpoints enforce origin and JSON content type before mutating state', async t => {
  const ctx = await fixture(t); await ctx.save();
  const body = { tripId: firstTrip, emailCompanion: { email: 'attacker@example.com' } };
  for (const origin of ['https://untrusted.invalid', 'null']) {
    const response = await ctx.post('/api/v1/mail/config', body, { Origin: origin, 'Content-Type': 'application/json' }); assert.equal(response.status, 403);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
  }
  for (const contentType of ['text/plain', 'application/x-www-form-urlencoded']) {
    const response = await ctx.post('/api/v1/mail/config', body, { 'Content-Type': contentType }); assert.equal(response.status, 415);
  }
  const allowed = await ctx.post('/api/v1/mail/config', { tripId: firstTrip, emailCompanion: { email: address } }, { Origin: 'http://localhost:5173', 'Content-Type': 'application/json; charset=utf-8' });
  assert.equal(allowed.status, 200); assert.equal(allowed.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173');
  assert.equal((await ctx.client.status(firstTrip)).emailCompanion.email, address); assert.equal(ctx.sent.length, 0);
  const malformed = await fetch(ctx.base + '/api/v1/mail/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{invalid' }); assert.equal(malformed.status, 400);
  await rejectsCode(ctx.client.status('missing-trip'), 'TRIP_NOT_FOUND', 404);
});

test('preview uses confirmed itinerary without delivery, and a changed provider requires a new successful test', async t => {
  const ctx = await fixture(t);
  await ctx.save(); await ctx.verify(); await ctx.confirm(firstTrip);
  const {previews, version} = await ctx.client.preview(firstTrip, 'Asia/Tokyo');
  assert.equal(version, 1);
  assert.ok(previews.some(p => p.kind === 'morningBrief'));
  assert.equal(ctx.sent.length, 1);
  assert.equal((await ctx.client.status(firstTrip)).emailCompanion.enabled, false);
  await ctx.client.subscription(firstTrip, address, 'enable', 'Asia/Tokyo');
  const changed = await ctx.post('/api/v1/mail/config', {tripId:firstTrip,emailCompanion:{resendApiKey:'new-test-only'}});
  assert.equal(changed.status, 200);
  assert.equal((await ctx.client.status(firstTrip)).emailCompanion.paused, true);
  await rejectsCode(ctx.client.subscription(firstTrip, address, 'enable', 'Asia/Tokyo'), 'CHANNEL_UNTESTED', 409);
  await ctx.client.test(firstTrip, address);
  await ctx.client.subscription(firstTrip, address, 'enable', 'Asia/Tokyo');
  assert.equal((await ctx.client.status(firstTrip)).emailCompanion.enabled, true);
});
