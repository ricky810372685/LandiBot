import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { LandiDatabase } from '../db/database.ts';
import type { Trip, UserSettings } from '../types.ts';
import { INITIAL_SETTINGS } from '../../../web/src/data/mockTrips.ts';
import { deliverMail, type DeliveryResult, type MailConfig, type MailMessage, type MailTransport } from './transport.ts';
import { planReminders, suggestTimeZone, validTimeZone, type Reminder } from './reminders.ts';
import { configureMail, deliveryConfig, fields, MailError, revoke, valueOfString } from './settings.ts';

const minute = 60_000;
const defaults: UserSettings = INITIAL_SETTINGS;
type Subscription = { trip_id: string; email: string; zone: string; paused: number; revision: number };
type Dispatch = { config: MailConfig; message: MailMessage; revision: number };
const eventId = (key: string) => createHash('sha256').update(key).digest('hex');

export interface MailOptions {
  transport?: MailTransport;
  now?: () => number;
}

export class MailService {
  private db: LandiDatabase;
  private sql: LandiDatabase['db'];
  private transport: MailTransport;
  private now: () => number;
  private timer?: NodeJS.Timeout;
  private pending?: Promise<void>;

  constructor(db: LandiDatabase, options: MailOptions = {}) {
    this.db = db;
    this.sql = db.db;
    this.transport = options.transport ?? deliverMail;
    this.now = options.now ?? Date.now;
  }

  start() {
    if (this.timer) return;
    const tick = () => {
      if (this.pending) return;
      this.pending = this.runDue().catch(() => console.warn('[mail] Reminder check failed'))
        .finally(() => { this.pending = undefined; });
    };
    this.timer = setInterval(tick, 15_000);
    this.timer.unref();
    tick();
  }

  async stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    await this.pending;
  }

  private revision() {
    return Number(this.sql.prepare('SELECT revision FROM mail_meta').get()!.revision);
  }

  private subscription(id: string) {
    return this.sql.prepare('SELECT * FROM mail_subscriptions WHERE trip_id=?').get(id) as Subscription | undefined;
  }

  private trip(id: string) {
    const trip = this.db.getTrip(id);
    if (!trip) throw new MailError('找不到当前旅行，请刷新', 'TRIP_NOT_FOUND', 404);
    return trip;
  }

  // Always use the immutable confirmed days, including while a new draft is open.
  // Neither client-side "active" flags nor an unconfirmed PUT constitute a version.
  private confirmed(trip: Trip) {
    const row = this.sql.prepare(`SELECT days_json,version_num,condition_revision FROM itinerary_versions
      WHERE trip_id=? AND kind='active' ORDER BY version_num DESC LIMIT 1`).get(trip.id);
    if (!row || trip.status === 'past' || row.condition_revision !== trip.condition.revision) return null;
    return { ...trip, status: 'confirmed' as const, itineraryVersion: 'active' as const, hasGeneratedItinerary: true,
      activeVersionNum: Number(row.version_num), itineraryDays: JSON.parse(String(row.days_json)) as Trip['itineraryDays'] };
  }

  preview(id: string, zone: string) {
    if (!validTimeZone(zone)) throw new MailError('请选择有效的 IANA 时区', 'INVALID_TIME_ZONE');
    const trip = this.confirmed(this.trip(id));
    if (!trip) throw new MailError('请先确认这趟行程', 'UNCONFIRMED_TRIP', 409);
    const settings = this.db.getSettings(defaults);
    settings.emailCompanion.enabled = true;
    const outcomes = this.sql.prepare("SELECT event,covered FROM mail_deliveries WHERE trip_id=? AND status!='failed'").all(id);
    const past = new Set(outcomes.flatMap(row => [String(row.event), ...JSON.parse(String(row.covered)) as string[]]));
    const seen = new Set<string>();
    const now = this.now();
    const previews = planReminders(trip, settings, zone, now)
      .filter(item => {
        if (past.has(eventId(item.key)) || seen.has(item.kind)) return false;
        for (const event of item.covers ?? []) past.add(eventId(event));
        seen.add(item.kind);
        return true;
      })
      .map(item => ({ kind: item.kind, subject: item.subject, text: item.text,
        due: new Date(Math.max(now, item.due)).toISOString() }));
    return { version: trip.activeVersionNum, previews };
  }

  status(id: string) {
    const trip = this.trip(id);
    const ec = this.db.getSettings(defaults).emailCompanion;
    const sub = this.subscription(id);
    const checked = this.sql.prepare('SELECT checked_at FROM mail_meta').get()?.checked_at;
    const deliveries = this.sql.prepare(`SELECT kind,status,at,reason FROM mail_deliveries
      WHERE trip_id=? OR trip_id IS NULL ORDER BY at DESC,rowid DESC LIMIT 12`).all(id);
    return {
      emailCompanion: { ...ec, enabled: Boolean(sub && !sub.paused), paused: Boolean(sub?.paused) },
      timeZone: sub?.zone ?? suggestTimeZone(trip),
      codePending: Boolean(this.sql.prepare('SELECT 1 FROM mail_codes WHERE email=? AND ready=1 AND expires>? AND attempts<5').get(ec.email, this.now())),
      lastCheckAt: checked == null ? null : new Date(Number(checked)).toISOString(),
      deliveries: deliveries.map(row => ({ ...row, at: new Date(Number(row.at)).toISOString() })),
    };
  }

  async command(command: string, input: unknown) {
    const body = fields(input);
    const id = valueOfString(body.tripId);
    this.trip(id);
    if (command === 'config') configureMail(this.db, defaults, body.emailCompanion);
    else {
      const email = valueOfString(body.email, 254);
      if (command === 'request-code' || command === 'test') {
        await this.sendManual(command === 'test' ? 'test' : 'verification', email);
      } else if (command === 'verify') this.verify(email, valueOfString(body.code, 6));
      else if (command === 'subscription') this.subscribe(id, email, body.action, body.timeZone);
      else throw new MailError('未知邮件操作', 'NOT_FOUND', 404);
    }
    return this.status(id);
  }

  private requireAddress(email: string, verified = true) {
    const settings = this.db.getSettings(defaults);
    if (!email || settings.emailCompanion.email !== email) {
      throw new MailError('收件地址已变更，请刷新设置', 'STALE_EMAIL', 409);
    }
    if (verified && !settings.emailCompanion.verified) {
      throw new MailError('请先验证收件邮箱', 'NOT_VERIFIED', 403);
    }
    return settings;
  }

  private async sendManual(kind: 'verification' | 'test', email: string) {
    const dispatch = this.db.transaction(() => {
      const settings = this.requireAddress(email, kind === 'test');
      const config = deliveryConfig(this.db, settings.emailCompanion);
      const now = this.now();
      const rates = this.sql.prepare('SELECT MAX(at) AS last, COUNT(*) AS count FROM mail_deliveries WHERE kind=? AND at>?')
        .get(kind, now - 60 * minute)!;
      if (Number(rates.count) >= 10 || (rates.last !== null && Number(rates.last) > now - (kind === 'test' ? 15_000 : minute))) {
        throw new MailError('请求过于频繁，请稍后重试', 'RATE_LIMITED', 429);
      }
      const id = randomUUID();
      const zh = settings.locale.startsWith('zh');
      const message = { id, to: email,
        subject: zh ? 'LandiBot · 测试邮件' : 'LandiBot · Test email',
        text: zh ? '这是你请求的测试邮件。行程提醒需要为每趟旅行单独开启。' :
          'This is the test email you requested. Enable reminders separately for each trip.' };
      if (kind === 'verification') {
        const code = randomInt(1_000_000).toString().padStart(6, '0');
        const digest = this.db.vault.digest(JSON.stringify([id, email, code]));
        this.sql.exec('DELETE FROM mail_codes');
        this.sql.prepare('INSERT INTO mail_codes (id,email,digest,expires) VALUES (?,?,?,?)')
          .run(id, email, digest, now + 10 * minute);
        message.subject = zh ? 'LandiBot · 验证收件邮箱' : 'LandiBot · Verify your email';
        message.text = zh ? `你的验证码是 ${code}，10 分钟内有效。若非本人请求，请忽略此信。` :
          `Your verification code is ${code}. It expires in 10 minutes. Ignore this message if you did not request it.`;
      }
      this.sql.prepare("INSERT INTO mail_deliveries (id,event,kind,status,at,revision) VALUES (?,?,?,'sending',?,?)")
        .run(id, id, kind, now, this.revision());
      return { config, message, revision: this.revision() };
    });
    const result = await this.dispatch(dispatch);
    if (result.status !== 'accepted') throw new MailError(result.reason,
      result.status === 'unknown' ? 'DELIVERY_UNKNOWN' : 'DELIVERY_FAILED', 502);
    if (dispatch.revision !== this.revision()) throw new MailError('设置已变更，请刷新状态', 'STALE_EMAIL', 409);
  }

  private verify(email: string, code: string) {
    const verified = this.db.transaction(() => {
      const settings = this.requireAddress(email, false);
      const row = this.sql.prepare('SELECT id,digest FROM mail_codes WHERE email=? AND ready=1 AND expires>? AND attempts<5')
        .get(email, this.now());
      if (!row) return false;
      const digest = this.db.vault.digest(JSON.stringify([row.id, email, code]));
      if (!/^\d{6}$/.test(code) || !timingSafeEqual(digest, row.digest as Uint8Array)) {
        this.sql.prepare('UPDATE mail_codes SET attempts=attempts+1 WHERE email=?').run(email);
        return false; // Commit the failed attempt before returning the HTTP error.
      }
      this.sql.exec('DELETE FROM mail_codes');
      settings.emailCompanion.verified = true;
      this.db.saveSettings(settings);
      return true;
    });
    if (!verified) throw new MailError('验证码错误或已失效，请重新核对', 'INVALID_CODE');
  }

  private subscribe(id: string, email: string, action: unknown, zone: unknown) {
    this.db.transaction(() => {
      const settings = this.requireAddress(email, action === 'enable');
      if (action === 'disable') {
        this.sql.prepare('DELETE FROM mail_subscriptions WHERE trip_id=?').run(id);
      } else if (action === 'pause') {
        this.sql.prepare('UPDATE mail_subscriptions SET paused=1,revision=revision+1 WHERE trip_id=?').run(id);
      } else if (action === 'enable') {
        const trip = this.confirmed(this.trip(id));
        if (!trip) throw new MailError('请先确认这趟行程', 'UNCONFIRMED_TRIP', 409);
        const timeZone = valueOfString(zone, 96);
        if (!validTimeZone(timeZone)) throw new MailError('请选择有效的 IANA 时区', 'INVALID_TIME_ZONE');
        deliveryConfig(this.db, settings.emailCompanion);
        const proven = this.sql.prepare(`SELECT 1 FROM mail_deliveries WHERE trip_id IS NULL
          AND status='accepted' AND revision=? LIMIT 1`).get(this.revision());
        if (!proven) throw new MailError('发信配置已更改，请先发送测试信', 'CHANNEL_UNTESTED', 409);
        const today = new Intl.DateTimeFormat('sv-SE', { timeZone }).format(this.now());
        if (!trip.itineraryDays.some(day => /^\d{4}-\d{2}-\d{2}$/.test(day.dateIso) && day.dateIso >= today &&
          Number.isFinite(Date.parse(day.dateIso)) && new Date(day.dateIso).toISOString().slice(0, 10) === day.dateIso)) {
          throw new MailError('行程已过期或缺少有效日期，请检查行程', 'INVALID_DATES');
        }
        this.sql.prepare(`INSERT INTO mail_subscriptions VALUES (?,?,?,0,1) ON CONFLICT(trip_id)
          DO UPDATE SET email=excluded.email,zone=excluded.zone,paused=0,revision=revision+1`).run(id, email, timeZone);
      } else throw new MailError('请选择有效的订阅操作');
    });
  }

  private async dispatch({ config, message, revision }: Dispatch): Promise<DeliveryResult> {
    let result: DeliveryResult;
    try { result = await this.transport(config, message); }
    catch { result = { status: 'unknown', reason: '投递状态待核实' }; }
    this.db.transaction(() => {
      const retry = result.status === 'failed' && result.retryable ? this.now() + 2 * minute : null;
      this.sql.prepare(`UPDATE mail_deliveries SET status=?,receipt=?,reason=?,
        retry_at=CASE WHEN attempts=1 AND trip_id IS NOT NULL THEN ? ELSE NULL END
        WHERE id=? AND status IN ('sending','unknown')`).run(result.status, result.status === 'accepted' ? result.receipt : null,
          result.status === 'accepted' ? null : result.reason, retry, message.id);
      if (result.status === 'accepted') this.sql.prepare('UPDATE mail_codes SET ready=1 WHERE id=?').run(message.id);
      else if (result.invalidRecipient && revision === this.revision()) {
        const settings = this.db.getSettings(defaults);
        if (settings.emailCompanion.email === message.to) {
          revoke(this.db, settings);
          this.db.saveSettings(settings);
        }
      }
    });
    return result;
  }

  // SQLite BEGIN IMMEDIATE serializes eligibility and the single transition to
  // sending. There is no await between that commit and the provider invocation.
  private claim(id: string): Dispatch | undefined {
    return this.db.transaction(() => {
      const sub = this.subscription(id);
      if (!sub || sub.paused) return;
      const settings = this.requireAddress(sub.email);
      const trip = this.confirmed(this.trip(id));
      if (!trip) return;
      settings.emailCompanion.enabled = true;
      const now = this.now();
      const due = planReminders(trip, settings, sub.zone, now).filter(r => r.due <= now && now < r.expires);
      if (!due.length) return;
      const records = this.sql.prepare('SELECT * FROM mail_deliveries WHERE trip_id=?').all(id);
      const handled = new Set<string>();
      const counts = new Map<string, number>();
      for (const row of records) {
        if (row.status === 'failed') continue;
        handled.add(String(row.event));
        for (const covered of JSON.parse(String(row.covered))) handled.add(covered);
        const date = String(row.local_date);
        if (row.kind !== 'importantAlerts') counts.set(date, (counts.get(date) ?? 0) + 1);
      }
      for (const item of due) {
        if (handled.has(eventId(item.key))) continue;
        if (!item.critical && item.kind !== 'importantAlerts' && (counts.get(item.localDate) ?? 0) >= 3) continue;
        const event = eventId(item.key);
        const prev = records.find(r => r.event === event);
        const config = deliveryConfig(this.db, settings.emailCompanion);
        const stamp = this.now();
        if (stamp >= item.expires) continue;
        const dispatchId = prev ? String(prev.id) : randomUUID();
        if (prev) {
          if (prev.status !== 'failed' || !prev.retry_at || Number(prev.retry_at) > stamp || prev.attempts !== 1 ||
            prev.revision !== this.revision()) continue;
          this.sql.prepare("UPDATE mail_deliveries SET status='sending',at=?,attempts=2,retry_at=NULL,reason=NULL WHERE id=?")
            .run(stamp, dispatchId);
        } else this.recordPending(id, dispatchId, item, stamp, event);
        return { config, revision: this.revision(), message: { id: dispatchId, to: sub.email, subject: item.subject, text: item.text } };
      }
    });
  }

  private recordPending(id: string, dispatchId: string, item: Reminder, now: number, event: string) {
    this.sql.prepare(`INSERT INTO mail_deliveries (id,trip_id,event,kind,local_date,status,at,revision,covered)
      VALUES (?,?,?,?,?,'sending',?,?,?)`).run(dispatchId, id, event, item.kind, item.localDate, now, this.revision(),
        JSON.stringify((item.covers ?? []).map(eventId)));
  }

  async runDue() {
    const now = this.now();
    this.sql.prepare('DELETE FROM mail_codes WHERE expires<=?').run(now);
    this.sql.prepare("UPDATE mail_deliveries SET status='unknown',reason='投递状态待核实' WHERE status='sending' AND at<?")
      .run(now - 5 * minute);
    const active = this.sql.prepare('SELECT trip_id FROM mail_subscriptions WHERE paused=0').all();
    let failed = false;
    for (const row of active) {
      try {
        // Re-read after every send. A pause, new version or changed recipient
        // committed during provider I/O must block the next message.
        for (let i = 0; i < 8; i++) {
          const dispatch = this.claim(String(row.trip_id));
          if (!dispatch) break;
          await this.dispatch(dispatch);
        }
      } catch { failed = true; }
    }
    if (failed) throw new Error('Mail check incomplete');
    this.sql.prepare('UPDATE mail_meta SET checked_at=? WHERE checked_at IS NULL OR checked_at<=?').run(this.now(), this.now() - minute);
  }
}
