import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { LandiDatabase } from './db/database.ts';
import { getSeedState } from './domain/planner.ts';
import { configureMail, deliveryConfig, patchSettings } from './mail/settings.ts';
import { Vault, VaultUnavailable } from './mail/vault.ts';
import { installMail } from './mail/schema.ts';

function file(t: import('node:test').TestContext) {
  const root = mkdtempSync(join(tmpdir(), '凭据 迁移 '));
  const original = process.env.LANDIBOT_MASTER_KEY;
  process.env.LANDIBOT_MASTER_KEY = randomBytes(32).toString('base64');
  t.after(() => {
    if (original === undefined) delete process.env.LANDIBOT_MASTER_KEY;
    else process.env.LANDIBOT_MASTER_KEY = original;
    rmSync(root, { recursive: true, force: true });
  });
  return join(root, 'test.sqlite');
}

const secrets = { smtpPass: 'legacy-smTP-' + randomBytes(16).toString('hex'),
  resendApiKey: 're_legacy-' + randomBytes(16).toString('hex'),
  apiKey: 'maps-legacy-' + randomBytes(16).toString('hex') };

function legacyDatabase(path: string) {
  const sql = new DatabaseSync(path);
  sql.exec(`CREATE TABLE settings (id TEXT PRIMARY KEY,payload_json TEXT NOT NULL,updated_at TEXT NOT NULL);
    PRAGMA journal_mode=WAL;`);
  const { settings } = getSeedState();
  const legacy = { ...settings,
    emailCompanion: { ...settings.emailCompanion, email: 'reader@example.org', smtpUser: 'sender@example.org',
      verified: true, enabled: true, smtpPass: secrets.smtpPass, resendApiKey: secrets.resendApiKey },
    googleMaps: { ...settings.googleMaps, apiKey: secrets.apiKey } };
  sql.prepare("INSERT INTO settings VALUES ('global',?,?)").run(JSON.stringify(legacy), new Date().toISOString());
  sql.close();
}

function noSecrets(path: string, response: unknown) {
  for (const value of Object.values(secrets)) {
    assert.ok(!JSON.stringify(response).includes(value));
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      if (existsSync(path + suffix)) assert.ok(!readFileSync(path + suffix).includes(value), 'plaintext found in db' + suffix);
    }
  }
}

test('legacy SQLite, WAL and public settings are scrubbed, encrypted credentials survive restart', t => {
  const path = file(t);
  legacyDatabase(path);
  const { settings } = getSeedState();
  let db = new LandiDatabase(path);
  const publicData = db.getSettings(settings);
  assert.equal(publicData.emailCompanion.verified, false);
  assert.equal(publicData.emailCompanion.enabled, false);
  assert.equal(publicData.emailCompanion.smtpPassSet, true);
  assert.equal(publicData.emailCompanion.resendApiKeySet, true);
  assert.equal(publicData.googleMaps.apiKeySet, true);
  noSecrets(path, publicData);
  db.close();
  db = new LandiDatabase(path);
  t.after(() => db.close());
  assert.equal(deliveryConfig(db, db.getSettings(settings).emailCompanion).smtpPass, secrets.smtpPass);
  assert.equal(db.vault.read('resendApiKey'), secrets.resendApiKey);
  assert.equal(db.vault.read('mapsKey'), secrets.apiKey);
  const patch = patchSettings(db, settings, { locale: 'ja', emailCompanion: {
    enabled: true, verified: true, smtpHost: 'wrong.example.org', smtpPass: 'do-not-accept' },
    googleMaps: { apiKey: '' } });
  assert.equal(patch.emailCompanion.smtpHost, settings.emailCompanion.smtpHost);
  assert.equal(patch.emailCompanion.verified, false);
  assert.equal(db.vault.read('smtpPass'), secrets.smtpPass);
  assert.equal(db.vault.read('mapsKey'), secrets.apiKey);
  assert.throws(() => configureMail(db, settings, { smtpHost: 'different.example.org' }));
  assert.equal(db.getSettings(settings).emailCompanion.smtpHost, settings.emailCompanion.smtpHost);
  configureMail(db, settings, { smtpPass: '', resendApiKey: '' });
  assert.equal(db.vault.read('resendApiKey'), secrets.resendApiKey);
  configureMail(db, settings, { clearResendApiKey: true, clearSmtpPass: true });
  assert.equal(db.vault.has('smtpPass'), false);
  assert.equal(db.vault.has('resendApiKey'), false);
  const removed = patchSettings(db, settings, { googleMaps: { clearApiKey: true } });
  assert.equal(removed.googleMaps.apiKeySet, false);
  noSecrets(path, removed);
});

test('unavailable master key aborts migration; wrong key or tampered ciphertext cannot overwrite good credentials', t => {
  const path = file(t);
  legacyDatabase(path);
  const key = process.env.LANDIBOT_MASTER_KEY;
  process.env.LANDIBOT_MASTER_KEY = 'bad';
  assert.throws(() => new LandiDatabase(path), VaultUnavailable);
  process.env.LANDIBOT_MASTER_KEY = key;
  let db = new LandiDatabase(path);
  assert.equal(db.vault.read('mapsKey'), secrets.apiKey);
  db.close();
  process.env.LANDIBOT_MASTER_KEY = randomBytes(32).toString('base64');
  db = new LandiDatabase(path);
  assert.throws(() => db.vault.read('mapsKey'), VaultUnavailable);
  assert.throws(() => db.vault.put('mapsKey', 'replacement'), VaultUnavailable);
  db.close();
  process.env.LANDIBOT_MASTER_KEY = key;
  db = new LandiDatabase(path);
  t.after(() => db.close());
  assert.equal(db.vault.read('mapsKey'), secrets.apiKey);
  db.db.exec("UPDATE mail_secrets SET sealed=(SELECT sealed FROM mail_secrets WHERE name='smtpPass') WHERE name='mapsKey'");
  assert.throws(() => db.vault.read('mapsKey'), VaultUnavailable);
});

test('new configuration never persists plaintext, supports explicit replace and demo reset', t => {
  const path = file(t);
  const db = new LandiDatabase(path);
  t.after(() => db.close());
  const { trips, settings } = getSeedState();
  db.seedIfEmpty(trips, settings);
  configureMail(db, settings, { smtpPass: secrets.smtpPass, resendApiKey: secrets.resendApiKey });
  const saved = patchSettings(db, settings, { googleMaps: { apiKey: secrets.apiKey } });
  noSecrets(path, saved);
  configureMail(db, settings, { smtpHost: 'changed.example.org', smtpPass: 'second-dummy-value' });
  assert.equal(db.vault.read('smtpPass'), 'second-dummy-value');
  db.resetAll(trips, settings);
  assert.equal(db.vault.has('smtpPass'), false);
  assert.equal(db.vault.has('mapsKey'), false);
  assert.equal(db.vault.has('resendApiKey'), false);
  noSecrets(path, db.getSettings(settings));
});

test('a migration interrupted after commit resumes physical cleanup on the next start', t => {
  const path = file(t);
  legacyDatabase(path);
  const sql = new DatabaseSync(path);
  const vault = new Vault(sql, false);
  sql.exec('BEGIN IMMEDIATE');
  installMail(sql, vault);
  sql.exec('COMMIT');
  assert.equal(sql.prepare('SELECT id FROM mail_cleanup_pending').get()?.id, 1);
  vault.resetCache();
  sql.close(); // no finishMailMigration, as if the process exited right after committing
  const db = new LandiDatabase(path);
  t.after(() => db.close());
  assert.equal(db.db.prepare('SELECT id FROM mail_cleanup_pending').get(), undefined);
  assert.equal(db.vault.read('smtpPass'), secrets.smtpPass);
  noSecrets(path, db.getSettings(getSeedState().settings));
});

test('a WAL reader blocking cleanup prevents serving until a successful restart', {timeout: 15_000}, t => {
  const path = file(t);
  legacyDatabase(path);
  const reader = new DatabaseSync(path);
  try {
    reader.exec('BEGIN');
    reader.prepare('SELECT * FROM settings').get(); // pin the original pages
    assert.throws(() => new LandiDatabase(path), /旧版邮件凭据尚未清理/);
    reader.exec('ROLLBACK');
    assert.equal(reader.prepare('SELECT id FROM mail_cleanup_pending').get()?.id, 1);
  } finally { reader.close(); }
  const db = new LandiDatabase(path);
  t.after(() => db.close());
  assert.equal(db.db.prepare('SELECT id FROM mail_cleanup_pending').get(), undefined);
  assert.equal(db.vault.read('resendApiKey'), secrets.resendApiKey);
  noSecrets(path, db.getSettings(getSeedState().settings));
});
