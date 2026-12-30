import { Vault } from '../mail/vault.ts';
import { finishMailMigration, installMail, resetMail } from '../mail/schema.ts';
import { normalizeLocale } from '../../../web/src/i18n/locale.ts';
import { exploreCatalog } from '../../../web/src/data/mockTrips.ts';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import type {
  BookingRecord,
  ItineraryDay,
  MahJobRecord,
  Trip,
  UserSettings,
} from '../types.ts';

export function resolveDefaultDbPath(): string {
  if (process.env.LANDIBOT_DB_PATH) return process.env.LANDIBOT_DB_PATH;
  const directory = process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support')
    : process.platform === 'win32' ? process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
    : process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share');
  const current = join(directory, 'LandiBot', 'landibot.sqlite');
  const legacy = join(homedir(), 'Library', 'Application Support', 'LandiBot', 'landibot.sqlite');
  return !existsSync(current) && existsSync(legacy) ? legacy : current;
}

export class LandiDatabase {
  readonly db: DatabaseSync;
  readonly vault: Vault;

  constructor(dbPath: string = resolveDefaultDbPath()) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA secure_delete = ON;

      CREATE TABLE IF NOT EXISTS trips (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        has_generated_itinerary INTEGER NOT NULL DEFAULT 0,
        itinerary_version TEXT NOT NULL DEFAULT 'draft',
        condition_revision INTEGER NOT NULL DEFAULT 1,
        selection_revision INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS itinerary_versions (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL,
        version_num INTEGER NOT NULL,
        kind TEXT NOT NULL,
        condition_revision INTEGER NOT NULL,
        days_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT NOT NULL,
        trip_id TEXT NOT NULL,
        status TEXT NOT NULL,
        date_label TEXT NOT NULL,
        time_slot TEXT NOT NULL,
        verified INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (trip_id, id)
      );

      CREATE TABLE IF NOT EXISTS mah_jobs (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL,
        request_id TEXT NOT NULL,
        mah_task_id TEXT,
        kind TEXT NOT NULL,
        condition_revision INTEGER NOT NULL,
        attempt INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL,
        error_code TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS idempotency_ops (
        op_id TEXT PRIMARY KEY,
        method TEXT NOT NULL,
        path TEXT NOT NULL,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
    this.vault = new Vault(this.db, dbPath === ':memory:');
    try {
      this.transaction(() => installMail(this.db, this.vault));
      finishMailMigration(this.db);
    } catch (error) {
      this.close();
      throw error;
    }
  }

  close(): void {
    this.vault.resetCache();
    this.db.close();
  }

  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      // A new keychain account may have rolled back with its metadata.
      this.vault.afterRollback();
      throw err;
    }
  }

  isEmpty(): boolean {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM trips').get() as { cnt: number };
    return row.cnt === 0;
  }

  seedIfEmpty(initialTrips: Trip[], initialSettings: UserSettings): void {
    this.transaction(() => {
      if (this.isEmpty()) {
        initialTrips.forEach((trip, idx) => {
          this.saveTripInternal(trip, idx);
        });
      }
      const existingSettings = this.db
        .prepare("SELECT id FROM settings WHERE id = 'global'")
        .get();
      if (!existingSettings) {
        this.saveSettings(initialSettings);
      }
    });
  }

  private saveTripInternal(trip: Trip, sortOrder?: number): void {
    const now = new Date().toISOString();
    const existing = this.db
      .prepare('SELECT sort_order, selection_revision FROM trips WHERE id = ?')
      .get(trip.id) as { sort_order: number; selection_revision: number } | undefined;

    const nextOrder =
      sortOrder !== undefined
        ? sortOrder
        : existing
        ? existing.sort_order
        : this.getMinSortOrder() - 1;

    const selRev = existing ? existing.selection_revision + 1 : 1;

    this.db
      .prepare(
        `INSERT INTO trips (
          id, name, status, has_generated_itinerary, itinerary_version,
          condition_revision, selection_revision, sort_order, payload_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          status = excluded.status,
          has_generated_itinerary = excluded.has_generated_itinerary,
          itinerary_version = excluded.itinerary_version,
          condition_revision = excluded.condition_revision,
          selection_revision = excluded.selection_revision,
          payload_json = excluded.payload_json,
          updated_at = excluded.updated_at`
      )
      .run(
        trip.id,
        trip.name,
        trip.status,
        trip.hasGeneratedItinerary ? 1 : 0,
        trip.itineraryVersion,
        trip.condition.revision,
        selRev,
        nextOrder,
        JSON.stringify(trip),
        now
      );

    if (trip.status === 'past') {
      this.db.prepare('DELETE FROM mail_subscriptions WHERE trip_id = ?').run(trip.id);
    }

    // Sync queryable bookings projection for this trip
    this.db.prepare('DELETE FROM bookings WHERE trip_id = ?').run(trip.id);
    const insertBk = this.db.prepare(
      `INSERT INTO bookings (id, trip_id, status, date_label, time_slot, verified, payload_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const bk of trip.bookings) {
      insertBk.run(
        bk.id,
        trip.id,
        bk.status,
        bk.dateLabel,
        bk.timeSlot,
        bk.verified ? 1 : 0,
        JSON.stringify(bk),
        now
      );
    }
  }

  private getMinSortOrder(): number {
    const row = this.db.prepare('SELECT MIN(sort_order) AS min_order FROM trips').get() as {
      min_order: number | null;
    };
    return row.min_order ?? 0;
  }

  listTrips(): Trip[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM trips ORDER BY sort_order ASC, updated_at DESC')
      .all() as Array<{ payload_json: string }>;
    return rows.map((r) => exploreCatalog.hydrate(JSON.parse(r.payload_json) as Trip));
  }

  getTrip(tripId: string): Trip | null {
    const row = this.db
      .prepare('SELECT payload_json FROM trips WHERE id = ?')
      .get(tripId) as { payload_json: string } | undefined;
    return row ? exploreCatalog.hydrate(JSON.parse(row.payload_json) as Trip) : null;
  }

  saveTrip(trip: Trip, sortOrder?: number): Trip {
    return this.transaction(() => {
      this.saveTripInternal(trip, sortOrder);
      return trip;
    });
  }

  deleteTrip(tripId: string): boolean {
    return this.transaction(() => {
      this.db.prepare('DELETE FROM bookings WHERE trip_id = ?').run(tripId);
      this.db.prepare('DELETE FROM itinerary_versions WHERE trip_id = ?').run(tripId);
      this.db.prepare('DELETE FROM mail_subscriptions WHERE trip_id = ?').run(tripId);
      this.db.prepare('DELETE FROM mail_deliveries WHERE trip_id = ?').run(tripId);
      const res = this.db.prepare('DELETE FROM trips WHERE id = ?').run(tripId);
      return res.changes > 0;
    });
  }

  confirmItineraryVersion(
    tripId: string,
    days: ItineraryDay[]
  ): { versionNum: number; trip: Trip } | null {
    return this.transaction(() => {
      const trip = this.getTrip(tripId);
      if (!trip) return null;

      const row = this.db
        .prepare('SELECT MAX(version_num) AS max_v FROM itinerary_versions WHERE trip_id = ?')
        .get(tripId) as { max_v: number | null };
      const nextVersion = (row.max_v ?? 0) + 1;
      const now = new Date().toISOString();

      this.db
        .prepare(
          `INSERT INTO itinerary_versions (id, trip_id, version_num, kind, condition_revision, days_json, created_at)
           VALUES (?, ?, ?, 'active', ?, ?, ?)`
        )
        .run(
          `ver-${tripId}-${nextVersion}`,
          tripId,
          nextVersion,
          trip.condition.revision,
          JSON.stringify(days),
          now
        );

      const updated: Trip = {
        ...trip,
        activeVersionNum: nextVersion,
        itineraryVersion: 'active',
        status: 'confirmed',
        hasGeneratedItinerary: true,
        itineraryDays: days,
        lastScreen: 'itinerary',
      };
      this.saveTripInternal(updated);
      return { versionNum: nextVersion, trip: updated };
    });
  }

  listItineraryVersions(tripId: string): Array<{ versionNum: number; kind: string; createdAt: string }> {
    const rows = this.db
      .prepare(
        'SELECT version_num, kind, created_at FROM itinerary_versions WHERE trip_id = ? ORDER BY version_num DESC'
      )
      .all(tripId) as Array<{ version_num: number; kind: string; created_at: string }>;
    return rows.map((r) => ({
      versionNum: r.version_num,
      kind: r.kind,
      createdAt: r.created_at,
    }));
  }

  listTripBookings(tripId: string): BookingRecord[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM bookings WHERE trip_id = ? ORDER BY updated_at DESC')
      .all(tripId) as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json) as BookingRecord);
  }

  getSettings(fallback: UserSettings): UserSettings {
    const row = this.db
      .prepare("SELECT payload_json FROM settings WHERE id = 'global'")
      .get() as { payload_json: string } | undefined;
    if (!row) return this.vault.publicSettings(fallback);
    const parsed = JSON.parse(row.payload_json) as Partial<UserSettings>;
    return this.vault.publicSettings({
      ...fallback,
      ...parsed,
      locale: normalizeLocale(parsed.locale),
      emailCompanion: {
        ...fallback.emailCompanion,
        ...(parsed.emailCompanion ?? {}),
      },
      googleMaps: {
        ...fallback.googleMaps,
        ...(parsed.googleMaps ?? {}),
      },
    });
  }

  saveSettings(settings: UserSettings): UserSettings {
    settings = this.vault.publicSettings(settings);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO settings (id, payload_json, updated_at) VALUES ('global', ?, ?)
         ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`
      )
      .run(JSON.stringify(settings), now);
    return settings;
  }

  recordMahJob(job: MahJobRecord): void {
    this.db
      .prepare(
        `INSERT INTO mah_jobs (
          id, trip_id, request_id, mah_task_id, kind, condition_revision,
          attempt, status, error_code, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          mah_task_id = excluded.mah_task_id,
          status = excluded.status,
          error_code = excluded.error_code,
          updated_at = excluded.updated_at`
      )
      .run(
        job.id,
        job.tripId,
        job.requestId,
        job.mahTaskId,
        job.kind,
        job.conditionRevision,
        job.attempt,
        job.status,
        job.errorCode ?? null,
        job.createdAt,
        job.updatedAt
      );
  }

  listMahJobs(tripId?: string): MahJobRecord[] {
    const rows = (
      tripId
        ? this.db
            .prepare('SELECT * FROM mah_jobs WHERE trip_id = ? ORDER BY created_at DESC LIMIT 50')
            .all(tripId)
        : this.db.prepare('SELECT * FROM mah_jobs ORDER BY created_at DESC LIMIT 50').all()
    ) as Array<{
      id: string;
      trip_id: string;
      request_id: string;
      mah_task_id: string | null;
      kind: MahJobRecord['kind'];
      condition_revision: number;
      attempt: number;
      status: MahJobRecord['status'];
      error_code: string | null;
      created_at: string;
      updated_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      tripId: r.trip_id,
      requestId: r.request_id,
      mahTaskId: r.mah_task_id,
      kind: r.kind,
      conditionRevision: r.condition_revision,
      attempt: r.attempt,
      status: r.status,
      errorCode: r.error_code ?? undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  resetAll(initialTrips: Trip[], initialSettings: UserSettings): void {
    this.transaction(() => {
      resetMail(this.db);
      this.db.exec('DELETE FROM trips; DELETE FROM bookings; DELETE FROM itinerary_versions; DELETE FROM mah_jobs; DELETE FROM idempotency_ops;');
      initialTrips.forEach((trip, idx) => this.saveTripInternal(trip, idx));
      this.saveSettings(initialSettings);
    });
  }
}
