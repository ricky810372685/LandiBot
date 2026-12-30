import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, isAbsolute, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import type { LandiDatabase } from '../db/database.ts';
import type { MahJobRecord } from '../types.ts';

const execFileAsync = promisify(execFile);

function mahEnvironment() {
  const env = { ...process.env };
  delete env.LANDIBOT_MASTER_KEY;
  return env;
}
function isFile(path: string, executable = false): boolean {
  try {
    if (!statSync(path).isFile()) return false;
    accessSync(path, executable ? constants.X_OK : constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

/** Resolve locally, without launching a shell or probing an unconfigured project. */
function findMahBinary(): string | null {
  const command = process.env.MAH_BINARY?.trim() || 'mah';
  if (isAbsolute(command) || command.includes('/') || command.includes('\\')) {
    const candidate = resolve(command);
    return isFile(candidate, true) ? candidate : null;
  }
  const extensions = process.platform === 'win32'
    ? ['', ...(process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';')]
    : [''];
  for (const directory of (process.env.PATH || '').split(delimiter).filter(Boolean)) {
    for (const extension of extensions) {
      const candidate = resolve(directory, command + extension);
      if (isFile(candidate, true)) return candidate;
    }
  }
  return null;
}
const MAX_BUFFER = 32 * 1024 * 1024; // 32MB to safely handle large MAH task lists

export interface MahHealthStatus {
  available: boolean;
  version: string | null;
  projectRoot: string | null;
  projectValid: boolean;
}

export class MahAdapter {
  private readonly projectRoot: string | null;
  private readonly binary: string | null;

  constructor(projectRoot?: string) {
    const candidate = projectRoot ?? process.env.MAH_PROJECT_ROOT;
    this.projectRoot = candidate?.trim() && isFile(join(candidate, '.mah-project', 'project.json'))
      ? resolve(candidate)
      : null;
    this.binary = this.projectRoot ? findMahBinary() : null;
  }

  async checkHealth(): Promise<MahHealthStatus> {
    if (!this.binary) {
      return { available: false, version: null, projectRoot: this.projectRoot, projectValid: false };
    }
    try {
      const { stdout } = await execFileAsync(this.binary, ['--version'], { timeout: 5000, env: mahEnvironment() });
      const version = stdout.trim() || null;
      return {
        available: true,
        version,
        projectRoot: this.projectRoot,
        projectValid: Boolean(this.projectRoot),
      };
    } catch {
      return { available: false, version: null, projectRoot: this.projectRoot, projectValid: false };
    }
  }

  /**
   * Read-only MAH task preview check (--no-write --preview).
   * Never mutates the project or creates a task.
   */
  async previewReadOnly(description: string): Promise<{ ok: boolean; mode?: string; error?: string }> {
    if (!this.projectRoot || !this.binary) {
      return { ok: false, error: 'mah_not_configured' };
    }
    try {
      const { stdout } = await execFileAsync(
        this.binary,
        [
          'task',
          'submit',
          '--cwd',
          this.projectRoot,
          '--no-write',
          '--preview',
          '--description',
          description,
          '--format',
          'json',
        ],
        { cwd: this.projectRoot, env: mahEnvironment(), timeout: 15000, maxBuffer: MAX_BUFFER }
      );
      const parsed = JSON.parse(stdout) as { ok?: boolean; mode?: string };
      return { ok: Boolean(parsed.ok && parsed.mode === 'read_only'), mode: parsed.mode };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'preview_failed' };
    }
  }

  /**
   * Records a local MAH job ledger entry BEFORE any optional MAH submission,
   * preserving strict idempotency & stale-revision isolation per MAH Architecture §08.
   * When MAH_LIVE_TASKS=1 is enabled and an executor is available, dispatches a real --no-write task.
   */
  async trackOrDispatchReadOnlyJob(
    db: LandiDatabase,
    params: {
      tripId: string;
      kind: MahJobRecord['kind'];
      conditionRevision: number;
      title: string;
      description: string;
    }
  ): Promise<MahJobRecord> {
    const now = new Date().toISOString();
    const requestId = `req-${Date.now()}`;
    const jobId = `job-${randomUUID()}`;
    const liveDispatchEnabled = process.env.MAH_LIVE_TASKS === '1' && Boolean(this.projectRoot && this.binary);

    const record: MahJobRecord = {
      id: jobId,
      tripId: params.tripId,
      requestId,
      mahTaskId: null,
      kind: params.kind,
      conditionRevision: params.conditionRevision,
      attempt: 1,
      status: liveDispatchEnabled ? 'prepared' : 'fallback_local',
      createdAt: now,
      updatedAt: now,
    };

    db.recordMahJob(record);

    if (!liveDispatchEnabled || !this.projectRoot || !this.binary) {
      return record;
    }

    const preMintedTaskId = randomUUID();
    record.mahTaskId = preMintedTaskId;
    record.updatedAt = new Date().toISOString();
    db.recordMahJob(record);

    try {
      // Strictly enforce --no-write per LandiBot-MAH-Architecture §07
      await execFileAsync(
        this.binary,
        [
          'task',
          'submit',
          '--cwd',
          this.projectRoot,
          '--task-id',
          preMintedTaskId,
          '--no-write',
          '--title',
          params.title,
          '--description',
          params.description,
          '--format',
          'json',
        ],
        { cwd: this.projectRoot, env: mahEnvironment(), timeout: 25000, maxBuffer: MAX_BUFFER }
      );
      record.status = 'queued';
      record.updatedAt = new Date().toISOString();
      db.recordMahJob(record);
    } catch (err) {
      record.status = 'failed';
      record.errorCode = err instanceof Error ? err.message.slice(0, 120) : 'submit_failed';
      record.updatedAt = new Date().toISOString();
      db.recordMahJob(record);
    }

    return record;
  }
}
