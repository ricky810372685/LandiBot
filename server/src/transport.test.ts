import assert from 'node:assert/strict';
import { createLandiServer } from './index.ts';
import { createMailClient, mailConfig } from '../../web/src/services/mail.ts';
import { test } from 'node:test';
import { createServer as createNetServer, type Socket } from 'node:net';
import { createServer as createTLSServer, createSecureContext, TLSSocket } from 'node:tls';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import nodemailer, { type SMTPTransportOptions } from 'nodemailer';
import { createMailTransport, validAddress, type MailConfig, type MailMessage } from './mail/transport.ts';

const config: MailConfig = {
  enabled: true, paused: false, email: 'recipient@example.com', verified: true, provider: 'smtp',
  smtpHost: 'smtp.example.com', smtpPort: '465', smtpUser: 'test-user', smtpPass: 'test-password',
  resendApiKey: 'test-key', senderEmail: 'sender@example.com', morningBrief: true,
  transitReminder: true, diningReminder: true, importantAlerts: true,
};
const message: MailMessage = { to: 'recipient@example.com', subject: 'Local protocol test', text: 'Only local test content.', id: 'test-job-1' };
const publicDNS = async () => [{ address: '8.8.8.8', family: 4 }];

test('only a single plain address is accepted', () => {
  for (const value of ['recipient@example.com', 'a+b@example.co.uk']) assert.equal(validAddress(value), true);
  for (const value of ['a@example.com,b@example.com', 'Name <a@example.com>', 'a@example.com\r\nBcc: b@example.com', 'a@localhost', '.a@example.com', 'a..b@example.com', 'a@-host.com', '中文@example.com']) assert.equal(validAddress(value), false, value);
});

test('SMTP blocks private, special, mapped and mixed DNS answers before connecting', async () => {
  let calls = 0;
  const smtp = (() => { calls++; throw new Error('must not connect'); }) as typeof nodemailer.createTransport;
  for (const address of ['127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1', '2001:db8::1']) {
    const deliver = createMailTransport({ smtp, resolve: async () => [...await publicDNS(), { address, family: 6 }] });
    assert.equal((await deliver(config, message)).status, 'failed', address);
  }
  for (const smtpHost of ['', 'localhost', 'smtp://smtp.example.com', 'smtp.example.com/path', '127.0.0.1']) {
    assert.equal((await createMailTransport({ smtp, resolve: publicDNS })({ ...config, smtpHost }, message)).status, 'failed');
  }
  for (const smtpPort of ['25', '80', '0465', '465evil']) assert.equal((await createMailTransport({ smtp })({ ...config, smtpPort }, message)).status, 'failed');
  assert.equal(calls, 0);
});

interface LocalSMTP {
  port: number; ca: Buffer; commands: string[]; content: string[]; secureAuth: boolean[];
  close(): Promise<void>;
}
async function localSMTP(mode: 'tls' | 'starttls' | 'plain', outcome: 'accept' | 'reject' | 'drop' = 'accept'): Promise<LocalSMTP> {
  const dir = mkdtempSync(join(tmpdir(), 'landibot-mail-'));
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=smtp.example.com', '-addext', 'subjectAltName=DNS:smtp.example.com', '-keyout', join(dir, 'key.pem'), '-out', join(dir, 'cert.pem')], { stdio: 'ignore' });
    const key = readFileSync(join(dir, 'key.pem')); const ca = readFileSync(join(dir, 'cert.pem'));
    const context = createSecureContext({ key, cert: ca });
    const commands: string[] = []; const content: string[] = []; const secureAuth: boolean[] = [];
    const sockets = new Set<Socket>();
    const attach = (socket: Socket, encrypted: boolean, greeting = true) => {
      sockets.add(socket); socket.on('error', () => {}); socket.on('close', () => sockets.delete(socket));
      if (greeting) socket.write('220 local.test ESMTP\r\n');
      let pending = ''; let data = false;
      const read = (chunk: Buffer) => {
        pending += chunk.toString();
        while (pending.includes('\r\n')) {
          const index = pending.indexOf('\r\n'); const line = pending.slice(0, index); pending = pending.slice(index + 2);
          if (data) {
            if (line === '.') {
              data = false;
              if (outcome === 'drop') { socket.destroy(); return; }
              socket.write('250 accepted-local-test\r\n');
            } else content.push(line);
            continue;
          }
          commands.push(line);
          if (/^EHLO/.test(line)) socket.write(`250-local.test\r\n${!encrypted && mode === 'starttls' ? '250-STARTTLS\r\n' : ''}250 AUTH PLAIN\r\n`);
          else if (line === 'STARTTLS') {
            socket.write('220 begin TLS\r\n'); socket.removeListener('data', read);
            const secured = new TLSSocket(socket, { isServer: true, secureContext: context }); attach(secured, true, false); return;
          } else if (line.startsWith('AUTH ')) { secureAuth.push(encrypted); socket.write('235 authenticated\r\n'); }
          else if (line.startsWith('MAIL FROM:')) socket.write('250 sender accepted\r\n');
          else if (line.startsWith('RCPT TO:')) socket.write(outcome === 'reject' ? '550 private provider rejection recipient@example.com test-password\r\n' : '250 recipient accepted\r\n');
          else if (line === 'DATA') { data = true; socket.write('354 end with dot\r\n'); }
          else if (line === 'QUIT') socket.end('221 bye\r\n');
          else socket.write('250 ok\r\n');
        }
      };
      socket.on('data', read);
    };
    const server = mode === 'tls' ? createTLSServer({ key, cert: ca }, socket => attach(socket, true)) : createNetServer(socket => attach(socket, false));
    server.on('tlsClientError', () => {});
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const address = server.address(); assert.ok(address && typeof address === 'object');
    return { port: address.port, ca, commands, content, secureAuth, close: async () => { for (const socket of sockets) socket.destroy(); await new Promise<void>(resolve => server.close(() => resolve())); } };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
function localDelivery(server: LocalSMTP, trust = true, inspect?: (options: SMTPTransportOptions) => void) {
  const smtp = ((options: SMTPTransportOptions) => {
    inspect?.(options);
    // This test-only transport maps the pinned public address to our local receiver.
    return nodemailer.createTransport({ ...options, host: '127.0.0.1', port: server.port, tls: { ...options.tls, ...(trust ? { ca: server.ca } : {}) } });
  }) as typeof nodemailer.createTransport;
  return createMailTransport({ resolve: publicDNS, smtp });
}

for (const smtpPort of ['465', '587', '2525']) test(`SMTP ${smtpPort} completes TLS, authentication and single-recipient DATA locally`, async () => {
  const server = await localSMTP(smtpPort === '465' ? 'tls' : 'starttls');
  try {
    const deliver = localDelivery(server, true, options => {
      assert.equal(options.host, '8.8.8.8'); assert.equal(options.tls?.servername, 'smtp.example.com');
      assert.equal(options.secure, smtpPort === '465'); assert.equal(options.requireTLS, true);
      assert.equal(options.tls?.rejectUnauthorized, true); assert.equal(options.tls?.minVersion, 'TLSv1.2');
      assert.equal(options.disableFileAccess, true); assert.equal(options.disableUrlAccess, true);
      assert.equal(options.connectionTimeout, 15_000); assert.equal(options.socketTimeout, 15_000);
      assert.equal(options.auth?.user, 'test-user');
    });
    const malicious = { ...message, html: '<p>ignored</p>', attachments: [{ path: '/must-not-read' }], cc: 'ignored@example.com', raw: { href: 'https://must-not-fetch.invalid' } };
    assert.equal((await deliver({ ...config, smtpPort }, malicious)).status, 'accepted');
    assert.deepEqual(server.secureAuth, [true]);
    assert.deepEqual(server.commands.filter(line => line.startsWith('RCPT TO:')), ['RCPT TO:<recipient@example.com>']);
    assert.ok(server.content.join('\n').includes('Only local test content.'));
    assert.ok(server.content.join('\n').includes('Content-Type: text/plain'));
    assert.ok(!server.content.join('\n').includes('ignored'));
  } finally { await server.close(); }
});

test('SMTP refuses a server without STARTTLS and untrusted TLS certificates', async () => {
  for (const mode of ['plain', 'tls'] as const) {
    const server = await localSMTP(mode);
    try {
      const result = await localDelivery(server, false)({ ...config, smtpPort: mode === 'plain' ? '587' : '465' }, message);
      assert.notEqual(result.status, 'accepted'); assert.equal(server.secureAuth.length, 0); assert.equal(server.content.length, 0);
    } finally { await server.close(); }
  }
});

test('SMTP rejects invalid recipient safely and treats a lost DATA acknowledgement as unknown', async () => {
  for (const outcome of ['reject', 'drop'] as const) {
    const server = await localSMTP('tls', outcome);
    try {
      const result = await localDelivery(server)(config, message);
      assert.equal(result.status, outcome === 'reject' ? 'failed' : 'unknown');
      if (result.status === 'failed') { assert.equal(result.invalidRecipient, true); assert.equal(result.retryable, false); }
      assert.ok(!JSON.stringify(result).includes('test-password')); assert.ok(!JSON.stringify(result).includes('recipient@example.com'));
    } finally { await server.close(); }
  }
});

test('Resend uses fixed endpoint, stable idempotency, plain text and one recipient', async () => {
  const keys: string[] = [];
  const request: typeof fetch = async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails'); assert.equal(options?.method, 'POST'); assert.equal(options?.redirect, 'error');
    assert.ok(options?.signal); assert.ok(!options.signal.aborted);
    const headers = new Headers(options?.headers); assert.equal(headers.get('Authorization'), 'Bearer test-key'); keys.push(headers.get('Idempotency-Key')!);
    assert.deepEqual(JSON.parse(String(options?.body)), { from: config.senderEmail, to: [message.to], subject: message.subject, text: message.text });
    return Response.json({ id: 'test-receipt-123' });
  };
  const deliver = createMailTransport({ fetch: request });
  for (let i = 0; i < 2; i++) assert.deepEqual(await deliver({ ...config, provider: 'resend' }, message), { status: 'accepted', receipt: 'test-receipt-123' });
  assert.equal(keys[0], keys[1]);
});

test('Resend failures never expose provider errors and ambiguous delivery is unknown', async () => {
  for (const [status, expected] of [[401, 'failed'], [403, 'failed'], [422, 'failed'], [429, 'failed'], [503, 'unknown'], [302, 'unknown']] as const) {
    const deliver = createMailTransport({ fetch: async () => new Response('private recipient@example.com test-key', { status }) });
    const result = await deliver({ ...config, provider: 'resend' }, message);
    assert.equal(result.status, expected); assert.ok(!JSON.stringify(result).includes('test-key')); assert.ok(!JSON.stringify(result).includes('recipient@example.com'));
    if (status === 429 && result.status === 'failed') assert.equal(result.retryable, true);
  }
  for (const request of [async () => { throw new Error('private test-key'); }, async () => Response.json({}), async () => new Response('{broken'), async () => Response.json({ id: 'x'.repeat(9000) })]) {
    assert.equal((await createMailTransport({ fetch: request })({ ...config, provider: 'resend' }, message)).status, 'unknown');
  }
});

test('invalid mail input never touches either network adapter', async () => {
  const forbidden = () => { throw new Error('must not call network'); };
  const deliver = createMailTransport({ fetch: forbidden, resolve: forbidden });
  for (const provider of ['smtp', 'resend'] as const) {
    assert.equal((await deliver({ ...config, provider }, { ...message, to: 'a@example.com,b@example.com' })).status, 'failed');
    assert.equal((await deliver({ ...config, provider }, { ...message, subject: 'bad\r\nBcc: a@example.com' })).status, 'failed');
  }
});

test('mail client → local HTTP → encrypted settings → TLS SMTP accepts verification and test messages', async t => {
  const inbox = await localSMTP('tls');
  const ctx = createLandiServer({ port: 0, dbPath: ':memory:', autoMail: false, mail: { transport: localDelivery(inbox) } });
  t.after(async () => {
    await inbox.close();
    await new Promise<void>(resolve => ctx.server.close(() => resolve()));
    ctx.db.close();
  });
  await new Promise<void>((resolve, reject) => {
    ctx.server.once('error', reject);
    ctx.server.listen(0, '127.0.0.1', resolve);
  });
  const address = ctx.server.address();
  assert.ok(address && typeof address === 'object');
  const api = createMailClient('http://127.0.0.1:' + address.port);
  const trip = 'kyoto-2026';
  const saved = await api.config(trip, mailConfig({...config, resendApiKey:''}));
  assert.equal(saved.emailCompanion.smtpPass, '');
  assert.equal(saved.emailCompanion.smtpPassSet, true);
  await api.requestCode(trip, config.email);
  const first = inbox.content.join('\n').replace(/=\n/g, '');
  const code = first.match(/verification code is (\d{6})/i)?.[1];
  assert.ok(code, 'OTP must come from the SMTP message body');
  assert.doesNotMatch(first, /test-password|kyoto-2026/i);
  const verified = await api.verify(trip, config.email, code);
  assert.equal(verified.emailCompanion.verified, true);
  inbox.content.length = 0;
  const outcome = await api.test(trip, config.email);
  assert.equal(outcome.deliveries[0].status, 'accepted');
  assert.equal(outcome.emailCompanion.enabled, false);
  assert.match(inbox.content.join('\n'), /test email you requested/i);
  assert.deepEqual(inbox.secureAuth, [true, true]);
});
