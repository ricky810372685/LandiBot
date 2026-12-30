import type { EmailCompanionSettings } from '../types/landi.ts';

export interface MailStatus {
  emailCompanion: EmailCompanionSettings;
  codePending: boolean;
  timeZone: string;
  lastCheckAt: string | null;
  deliveries: Array<{kind: string; status: 'accepted' | 'failed' | 'unknown' | 'sending'; at: string; reason?: string}>;
}

export type MailPreview = {
  version: number;
  previews: Array<{kind: string; subject: string; text: string; due: string}>;
};

export function createMailClient(baseUrl: string, request: typeof fetch = fetch) {
  async function json<T = MailStatus>(path: string, body?: unknown): Promise<T> {
    const response = await request(`${baseUrl.replace(/\/$/, '')}/api/v1/mail${path}`, {
      method: body === undefined ? 'GET' : 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(65000),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({})) as {message?: string; code?: string};
      throw Object.assign(new Error(error.message || `HTTP ${response.status}`), {code: error.code, status: response.status});
    }
    return await response.json() as T;
  }
  return {
    preview: (tripId: string, zone: string) =>
      json<MailPreview>(`/preview?tripId=${encodeURIComponent(tripId)}&timeZone=${encodeURIComponent(zone)}`),
    status: (tripId: string) => json(`?tripId=${encodeURIComponent(tripId)}`),
    config: (tripId: string, emailCompanion: ReturnType<typeof mailConfig>) => json('/config', {tripId, emailCompanion}),
    requestCode: (tripId: string, email: string) => json('/request-code', {tripId, email}),
    verify: (tripId: string, email: string, code: string) => json('/verify', {tripId, email, code}),
    test: (tripId: string, email: string) => json('/test', {tripId, email}),
    subscription: (tripId: string, email: string, action: 'enable' | 'pause' | 'disable', timeZone: string) =>
      json('/subscription', {tripId, email, action, timeZone}),
  };
}

// Never write server-owned verification, subscription or credential-presence flags.
export function mailConfig(draft: EmailCompanionSettings & {clearSmtpPass?: boolean; clearResendApiKey?: boolean}) {
  const { email, provider, smtpHost, smtpPort, smtpUser, smtpPass, resendApiKey, senderEmail,
    morningBrief, transitReminder, diningReminder, importantAlerts, clearSmtpPass, clearResendApiKey } = draft;
  return {email: email.trim(), provider, smtpHost, smtpPort, smtpUser, smtpPass, resendApiKey, senderEmail,
    morningBrief, transitReminder, diningReminder, importantAlerts,
    ...(clearSmtpPass ? {clearSmtpPass: true} : {}), ...(clearResendApiKey ? {clearResendApiKey: true} : {})};
}

export function validTimeZone(zone: string) {
  if (/^[+-]/.test(zone)) return false;
  try { new Intl.DateTimeFormat('en', {timeZone: zone}); return Boolean(zone.trim()); } catch { return false; }
}

export function timeZones(): string[] {
  const intl = Intl as typeof Intl & {supportedValuesOf?: (key: string) => string[]};
  return ['UTC', ...(intl.supportedValuesOf?.('timeZone') ?? ['Asia/Tokyo', 'Asia/Shanghai', 'Europe/Paris', 'America/New_York'])];
}
