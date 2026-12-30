import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import type { DatabaseSync } from 'node:sqlite';
import type { UserSettings } from '../types.ts';

type Secret = 'smtpPass' | 'resendApiKey' | 'mapsKey';

export class VaultUnavailable extends Error {
  constructor() { super('无法解锁凭据，请检查系统钥匙串或 LANDIBOT_MASTER_KEY。'); }
}

// Keep the wrapping key outside SQLite. A database UUID survives moves and avoids
// sharing a key between unrelated installations. Never replace a missing key.
export class Vault {
  private sql: DatabaseSync;
  private memory: boolean;
  private cached?: Buffer;

  constructor(sql: DatabaseSync, memory: boolean) {
    this.sql = sql;
    this.memory = memory;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS vault_meta (id INTEGER PRIMARY KEY CHECK(id = 1), account TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS mail_secrets (name TEXT PRIMARY KEY, sealed BLOB NOT NULL);
    `);
  }

  private key(): Buffer {
    if (this.cached) return this.cached;
    try {
      const row = this.sql.prepare('SELECT account FROM vault_meta WHERE id = 1').get();
      const account = row?.account as string | undefined;
      let key: Buffer;
      const external = process.env.LANDIBOT_MASTER_KEY;
      if (this.memory) key = randomBytes(32);
      else if (external !== undefined) {
        if (!/^[\w+/]{43}=$/.test(external)) throw new VaultUnavailable();
        key = Buffer.from(external, 'base64');
      } else {
        const { Entry } = createRequire(import.meta.url)('@napi-rs/keyring') as typeof import('@napi-rs/keyring');
        const user = account ?? randomUUID();
        const entry = new Entry('LandiBot.credentials.v1', user, { linux: { store: 'secret-service' } });
        if (!account) {
          if (this.sql.prepare('SELECT 1 FROM mail_secrets LIMIT 1').get()) throw new VaultUnavailable();
          entry.setPassword(randomBytes(32).toString('base64'));
          this.sql.prepare('INSERT INTO vault_meta VALUES (1, ?)').run(user);
        }
        key = Buffer.from(entry.getPassword() ?? '', 'base64');
      }
      if (key.length !== 32) throw new VaultUnavailable();
      return this.cached = key;
    } catch { throw new VaultUnavailable(); }
  }

  afterRollback() {
    if (!this.memory && !this.sql.prepare('SELECT 1 FROM vault_meta').get()) this.resetCache();
  }

  resetCache() { this.cached?.fill(0); this.cached = undefined; }

  has(name: Secret) {
    return Boolean(this.sql.prepare('SELECT 1 FROM mail_secrets WHERE name = ?').get(name));
  }

  put(name: Secret, value: string) {
    if (!value) {
      this.sql.prepare('DELETE FROM mail_secrets WHERE name = ?').run(name);
      return;
    }
    // Check any previously stored record before allowing a write with a changed master key.
    const existing = this.sql.prepare('SELECT name FROM mail_secrets LIMIT 1').get();
    if (existing) this.read(existing.name as Secret);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    cipher.setAAD(Buffer.from('landibot:v1:' + name));
    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    this.sql.prepare('INSERT OR REPLACE INTO mail_secrets VALUES (?, ?)')
      .run(name, Buffer.concat([iv, cipher.getAuthTag(), ciphertext]));
  }

  read(name: Secret): string {
    const row = this.sql.prepare('SELECT sealed FROM mail_secrets WHERE name = ?').get(name);
    if (!row) return '';
    try {
      const data = Buffer.from(row.sealed as Uint8Array);
      const decipher = createDecipheriv('aes-256-gcm', this.key(), data.subarray(0, 12));
      decipher.setAAD(Buffer.from('landibot:v1:' + name));
      decipher.setAuthTag(data.subarray(12, 28));
      return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
    } catch { throw new VaultUnavailable(); }
  }

  digest(value: string) {
    return createHmac('sha256', this.key()).update('landibot:verify:v1:').update(value).digest();
  }

  publicSettings(settings: UserSettings): UserSettings {
    return {
      ...settings,
      emailCompanion: {
        ...settings.emailCompanion, enabled: false, paused: false,
        smtpPass: '', resendApiKey: '',
        smtpPassSet: this.has('smtpPass'), resendApiKeySet: this.has('resendApiKey'),
      },
      googleMaps: { ...settings.googleMaps, apiKey: '', apiKeySet: this.has('mapsKey') },
    };
  }
}
