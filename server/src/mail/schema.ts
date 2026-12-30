import type { DatabaseSync } from 'node:sqlite';
import type { Vault } from './vault.ts';
import type { UserSettings } from '../types.ts';

export function installMail(sql: DatabaseSync, vault: Vault) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS mail_cleanup_pending (id INTEGER PRIMARY KEY CHECK(id=1));
    CREATE TABLE IF NOT EXISTS mail_meta (id INTEGER PRIMARY KEY CHECK(id=1), checked_at INTEGER, revision INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS mail_codes (
      id TEXT PRIMARY KEY, email TEXT NOT NULL, digest BLOB NOT NULL,
      expires INTEGER NOT NULL, attempts INTEGER DEFAULT 0, ready INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS mail_subscriptions (
      trip_id TEXT PRIMARY KEY, email TEXT NOT NULL, zone TEXT NOT NULL, paused INTEGER NOT NULL,
      revision INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS mail_deliveries (
      id TEXT PRIMARY KEY, trip_id TEXT, event TEXT NOT NULL, kind TEXT NOT NULL,
      local_date TEXT, status TEXT NOT NULL, at INTEGER NOT NULL, receipt TEXT, reason TEXT,
      attempts INTEGER NOT NULL DEFAULT 1, retry_at INTEGER, revision INTEGER, covered TEXT NOT NULL DEFAULT '[]',
      UNIQUE(trip_id, event)
    );
    CREATE INDEX IF NOT EXISTS mail_recent ON mail_deliveries(kind, at);
    CREATE INDEX IF NOT EXISTS mail_history ON mail_deliveries(trip_id, at);
  `);
  const first = sql.prepare('INSERT OR IGNORE INTO mail_meta (id) VALUES (1)').run().changes;
  const row = sql.prepare("SELECT payload_json FROM settings WHERE id='global'").get();
  if (!row) return;
  const settings = JSON.parse(String(row.payload_json)) as UserSettings;
  const mail = settings.emailCompanion;
  const maps = settings.googleMaps;
  const legacy = Boolean(mail?.smtpPass || mail?.resendApiKey || maps?.apiKey);
  if (!first && !legacy) return;
  if (mail?.smtpPass) vault.put('smtpPass', mail.smtpPass);
  if (mail?.resendApiKey) vault.put('resendApiKey', mail.resendApiKey);
  if (maps?.apiKey) vault.put('mapsKey', maps.apiKey);
  // Old UI toggles and demo codes never established control of an inbox.
  if (mail) Object.assign(mail, { verified: false, enabled: false, paused: false, smtpPass: '', resendApiKey: '' });
  if (maps) maps.apiKey = '';
  sql.exec('DELETE FROM mail_subscriptions; DELETE FROM mail_codes;');
  sql.prepare("UPDATE settings SET payload_json=? WHERE id='global'").run(JSON.stringify(settings));
  // Commit the obligation to scrub old pages with the ciphertext. A crash
  // between COMMIT and VACUUM must not turn the next start into a no-op.
  if (legacy) sql.exec('INSERT OR IGNORE INTO mail_cleanup_pending VALUES (1)');
}

export function finishMailMigration(sql: DatabaseSync) {
  if (!sql.prepare('SELECT 1 FROM mail_cleanup_pending').get()) return;
  sql.exec('VACUUM');
  const checkpoint = sql.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
  // A pinned reader can cause a successful SQL statement to return busy=1.
  if (!checkpoint || checkpoint.busy !== 0 || Number(checkpoint.log) > 0) {
    throw new Error('旧版邮件凭据尚未清理，请关闭其他数据库连接后重启 LandiBot。');
  }
  sql.exec('DELETE FROM mail_cleanup_pending');
}

export function resetMail(sql: DatabaseSync) {
  sql.exec(`
    DELETE FROM mail_codes;
    DELETE FROM mail_subscriptions;
    DELETE FROM mail_secrets;
    DELETE FROM mail_deliveries;
    UPDATE mail_meta SET revision=revision+1, checked_at=NULL;
  `);
}
