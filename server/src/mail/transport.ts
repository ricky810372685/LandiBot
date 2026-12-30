import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import nodemailer, { type SMTPTransportOptions } from 'nodemailer';
import ipaddr from 'ipaddr.js';

export interface MailMessage { to: string; subject: string; text: string; id: string }
export type MailConfig = import('../types.ts').UserSettings['emailCompanion'];
export type DeliveryResult = { status: 'accepted'; receipt: string } | { status: 'failed' | 'unknown'; reason: string; retryable?: boolean; invalidRecipient?: boolean };
export type MailTransport = (config: MailConfig, message: MailMessage) => Promise<DeliveryResult>;

/** Accept only one plain ASCII mailbox, without display names or header syntax. */
export function validAddress(address: string): boolean {
  if (typeof address !== 'string' || address.length > 254) return false;
  const parts = address.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  return local.length > 0 && local.length <= 64 && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..')
    && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)
    && domain.length <= 253 && domain.includes('.') && domain.split('.').every(label => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label));
}

const failed = (reason: string, extra: { retryable?: boolean; invalidRecipient?: boolean } = {}): DeliveryResult => ({ status: 'failed', reason, ...extra });
const unknown = (): DeliveryResult => ({ status: 'unknown', reason: '发送结果待确认，请勿重复发送' });
const TIMEOUT = 15_000;

function publicIP(address: string): boolean {
  try {
    const parsed = ipaddr.process(address);
    return parsed.range() === 'unicast';
  } catch { return false; }
}

/** Dependency injection is for local protocol tests; application code uses deliverMail. */
export interface MailTransportDependencies {
  resolve?: (host: string) => Promise<Array<{ address: string; family: number }>>;
  smtp?: typeof nodemailer.createTransport;
  fetch?: typeof globalThis.fetch;
}

async function within<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT); })]);
  } finally { clearTimeout(timer); }
}

export function createMailTransport(deps: MailTransportDependencies = {}): MailTransport {
  const resolve = deps.resolve ?? (host => lookup(host, { all: true, verbatim: true }));
  const smtp = deps.smtp ?? nodemailer.createTransport;
  const request = deps.fetch ?? globalThis.fetch;
  return async (config, message) => {
    if (!validAddress(message.to)) return failed('收件地址格式不正确', { invalidRecipient: true });
    if (!validAddress(config.senderEmail)) return failed('发件地址格式不正确');
    if (typeof message.subject !== 'string' || message.subject.length > 998 || /[\r\n\x00]/.test(message.subject)
      || typeof message.text !== 'string' || message.text.length > 1_000_000 || typeof message.id !== 'string' || !message.id || message.id.length > 512) return failed('邮件内容格式不正确');
    // Provider and message fields are selected individually: never spread untrusted options.
    const key = createHash('sha256').update(message.id).digest('hex');
    if (config.provider === 'resend') {
      if (typeof config.resendApiKey !== 'string' || !config.resendApiKey.trim() || /[\r\n]/.test(config.resendApiKey)) return failed('请填写有效的邮件服务密钥');
      try {
        const response = await request('https://api.resend.com/emails', {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT),
          headers: { Authorization: `Bearer ${config.resendApiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `landibot-${key}` },
          body: JSON.stringify({ from: config.senderEmail, to: [message.to], subject: message.subject, text: message.text }),
        });
        if (!response.ok) {
          // A server error may happen after acceptance; do not schedule a blind retry.
          if (response.status >= 500 || response.status < 400) { await response.body?.cancel(); return unknown(); }
          await response.body?.cancel();
          if (response.status === 401 || response.status === 403) return failed('邮件服务认证失败');
          if (response.status === 429) return failed('邮件服务繁忙，请稍后重试', { retryable: true });
          return failed('邮件服务拒绝了发送请求');
        }
        // Bound the provider response, including successful responses with an unexpected body.
        const reader = response.body?.getReader();
        if (!reader) return unknown();
        let body = ''; let size = 0;
        try {
          while (true) {
            const item = await reader.read();
            if (item.done) break;
            size += item.value.length;
            if (size > 8192) { await reader.cancel(); return unknown(); }
            body += Buffer.from(item.value).toString('utf8');
          }
        } finally { reader.releaseLock(); }
        const result: unknown = JSON.parse(body);
        if (!result || typeof result !== 'object' || !('id' in result) || typeof result.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(result.id)) return unknown();
        return { status: 'accepted', receipt: result.id };
      } catch { return unknown(); }
    }
    if (config.provider !== 'smtp') return failed('请选择有效的邮件服务');
    const host = config.smtpHost;
    if (typeof host !== 'string' || host.length > 253 || !host || host !== host.trim()
      || (!isIP(host) && (!host.includes('.') || !host.split('.').every(label => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label))))) return failed('请填写有效的邮件服务器地址');
    if (!['465', '587', '2525'].includes(config.smtpPort)) return failed('邮件端口仅支持 465、587 或 2525');
    if (typeof config.smtpUser !== 'string' || !config.smtpUser.trim() || typeof config.smtpPass !== 'string' || !config.smtpPass) return failed('请填写邮件服务器认证信息');
    let addresses: Array<{ address: string; family: number }>;
    try { addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await within(resolve(host)); }
    catch { return failed('邮件服务器地址解析失败', { retryable: true }); }
    if (!addresses.length || addresses.some(entry => !publicIP(entry.address))) return failed('邮件服务器必须使用公网地址');
    const options: SMTPTransportOptions = {
      host: addresses[0].address, port: Number(config.smtpPort), secure: config.smtpPort === '465', requireTLS: true,
      auth: { user: config.smtpUser, pass: config.smtpPass }, forceAuth: true,
      tls: { servername: host, rejectUnauthorized: true, minVersion: 'TLSv1.2' },
      connectionTimeout: TIMEOUT, greetingTimeout: TIMEOUT, socketTimeout: TIMEOUT, dnsTimeout: TIMEOUT,
      disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false, name: 'landibot.local',
    };
    let transport: ReturnType<typeof nodemailer.createTransport> | undefined;
    try {
      transport = smtp(options);
      const info = await transport.sendMail({
        from: config.senderEmail, to: message.to, subject: message.subject, text: message.text,
        envelope: { from: config.senderEmail, to: [message.to] }, messageId: `<${key}@landibot.local>`,
        disableFileAccess: true, disableUrlAccess: true,
      });
      if (!Array.isArray(info.accepted) || info.accepted.length !== 1 || (info.rejected?.length ?? 0) > 0) return failed('邮件服务拒绝了收件地址', { invalidRecipient: true });
      return { status: 'accepted', receipt: `<${key}@landibot.local>` };
    } catch (error) {
      const err = error as { code?: string; responseCode?: number; command?: string };
      if (err.code === 'EAUTH') return failed('邮件服务器认证失败');
      if (err.responseCode && err.responseCode >= 400 && err.responseCode <= 599) {
        const invalidRecipient = err.command === 'RCPT TO' && [550, 551, 553].includes(err.responseCode);
        return failed(invalidRecipient ? '邮件服务拒绝了收件地址' : '邮件服务器拒绝了发送请求', { retryable: err.responseCode < 500, ...(invalidRecipient ? { invalidRecipient: true } : {}) });
      }
      // Socket failures do not reliably identify whether DATA was accepted.
      if (['ESOCKET', 'ETIMEDOUT', 'ECONNECTION', 'EABORT'].includes(err.code ?? '')) return unknown();
      return failed('邮件服务器连接或安全校验失败');
    } finally { transport?.close(); }
  };
}

export const deliverMail: MailTransport = createMailTransport();
