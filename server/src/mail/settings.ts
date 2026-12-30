import type { LandiDatabase } from '../db/database.ts';
import type { UserSettings } from '../types.ts';
import { normalizeLocale } from '../../../web/src/i18n/locale.ts';
import { validAddress, type MailConfig } from './transport.ts';

export class MailError extends Error {
  status: number;
  code: string;

  constructor(message: string, code = 'INVALID_MAIL_SETTINGS', status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export type Fields = Record<string, unknown>;

export function fields(value: unknown): Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new MailError('请求参数不正确');
  return value as Fields;
}

export function valueOfString(value: unknown, max = 320): string {
  if (typeof value !== 'string' || value.length > max || /[\0-\x1f\x7f]/.test(value)) {
    throw new MailError('输入格式不正确');
  }
  return value.trim();
}

function patchBooleans<T extends object, K extends keyof T>(target: T, source: Fields, keys: K[]) {
  for (const name of keys) {
    if (!Object.hasOwn(source, name)) continue;
    const value = source[String(name)];
    if (typeof value !== 'boolean') throw new MailError('设置格式不正确');
    Object.assign(target, { [name]: value });
  }
}

export function revoke(db: LandiDatabase, settings: UserSettings) {
  settings.emailCompanion.verified = false;
  db.db.exec('DELETE FROM mail_codes; DELETE FROM mail_subscriptions; UPDATE mail_meta SET revision=revision+1;');
}

function setAddress(db: LandiDatabase, current: UserSettings, raw: unknown) {
  const email = valueOfString(raw, 254);
  if (email && !validAddress(email)) throw new MailError('请输入有效的收件邮箱');
  if (email !== current.emailCompanion.email) {
    revoke(db, current);
    current.emailCompanion.email = email;
  }
}

function secret(db: LandiDatabase, patch: Fields, field: 'smtpPass' | 'resendApiKey' | 'apiKey') {
  const clear = patch['clear' + field[0].toUpperCase() + field.slice(1)] === true;
  const key = field === 'apiKey' ? 'mapsKey' : field;
  const raw = patch[field];
  const value = raw === undefined ? '' : valueOfString(raw, 4096);
  if (clear && value) throw new MailError('请分别操作删除和更换凭据');
  if (clear || value) {
    db.vault.put(key, field === 'smtpPass' && !clear ? String(raw) : value);
    return true;
  }
  return false;
}

// Only the explicit mail routes may update the provider or its authentication.
// A general settings patch is never a grant, including requests from old clients.
export function patchSettings(db: LandiDatabase, defaults: UserSettings, input: unknown) {
  const patch = fields(input);
  return db.transaction(() => {
    const current = db.getSettings(defaults);
    if ('locale' in patch) current.locale = normalizeLocale(patch.locale);
    if ('currency' in patch) current.currency = valueOfString(patch.currency, 8);
    if ('defaultOrigin' in patch) current.defaultOrigin = valueOfString(patch.defaultOrigin);
    patchBooleans(current, patch, ['onboardingCompleted', 'currencyAutoSync', 'reducedMotion']);
    if (patch.emailCompanion) {
      const mail = fields(patch.emailCompanion);
      if ('email' in mail) setAddress(db, current, mail.email);
    }
    if (patch.googleMaps) {
      const maps = fields(patch.googleMaps);
      patchBooleans(current.googleMaps, maps, ['enableMapsJs', 'enablePlaces', 'enableRoutes', 'connected']);
      if (maps.language === 'en' || maps.language === 'zh-CN') current.googleMaps.language = maps.language;
      if (secret(db, maps, 'apiKey') && !db.vault.has('mapsKey')) current.googleMaps.connected = false;
    }
    return db.saveSettings(current);
  });
}

export function configureMail(db: LandiDatabase, defaults: UserSettings, input: unknown) {
  const patch = fields(input);
  db.transaction(() => {
    const settings = db.getSettings(defaults);
    const ec = settings.emailCompanion;
    const before = { ...ec };
    if ('email' in patch) setAddress(db, settings, patch.email);
    if ('provider' in patch) {
      if (patch.provider !== 'smtp' && patch.provider !== 'resend') throw new MailError('请选择发件服务');
      ec.provider = patch.provider;
    }
    for (const name of ['smtpUser', 'smtpHost', 'smtpPort', 'senderEmail'] as const) {
      if (name in patch) ec[name] = valueOfString(patch[name]);
    }
    patchBooleans(ec, patch, ['morningBrief', 'transitReminder', 'diningReminder', 'importantAlerts']);
    const changed = ec.smtpHost !== before.smtpHost || ec.smtpPort !== before.smtpPort || ec.smtpUser !== before.smtpUser;
    const password = secret(db, patch, 'smtpPass');
    const apiKey = secret(db, patch, 'resendApiKey');
    if (changed && before.smtpPassSet && !password) {
      throw new MailError('更改 SMTP 主机、端口或账号后请重新输入密码');
    }
    if (password || apiKey || changed || ec.provider !== before.provider || ec.senderEmail !== before.senderEmail) {
      db.db.exec('UPDATE mail_meta SET revision=revision+1; UPDATE mail_subscriptions SET paused=1; DELETE FROM mail_codes;');
    }
    db.saveSettings(settings);
  });
}

export function deliveryConfig(db: LandiDatabase, ec: MailConfig): MailConfig {
  const config = { ...ec };
  if (config.provider === 'smtp') {
    config.senderEmail ||= config.smtpUser;
    config.smtpPass = db.vault.read('smtpPass');
    if (!config.smtpHost || !config.smtpUser || !config.smtpPass || !['465', '587', '2525'].includes(config.smtpPort)) {
      throw new MailError('请填写 SMTP 服务器、端口、账号和授权码');
    }
  } else {
    config.resendApiKey = db.vault.read('resendApiKey');
    if (!config.resendApiKey) throw new MailError('请填写 Resend API 密钥');
  }
  if (!validAddress(config.email) || !validAddress(config.senderEmail)) throw new MailError('请检查收件和发件地址');
  return config;
}
