import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import type { LandiDatabase } from './db/database.ts';
import { MahAdapter } from './mah/mahAdapter.ts';
import type { MahJobRecord } from './types.ts';

const params = { tripId: 'test-trip', kind: 'research' as const, conditionRevision: 1,
  title: 'Test research', description: 'A description with spaces and 中文' };

async function fixture(t: TestContext) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'landibot MAH 中文 ')));
  const originalEnv = { ...process.env };
  t.after(async () => {
    process.env = originalEnv;
    await rm(root, { recursive: true, force: true });
  });
  for (const key of ['MAH_BINARY', 'MAH_PROJECT_ROOT', 'MAH_LIVE_TASKS']) delete process.env[key];
  const project = join(root, 'project 中文');
  await mkdir(join(project, '.mah-project'), { recursive: true });
  await writeFile(join(project, '.mah-project', 'project.json'), '{}');
  const log = join(root, 'calls.jsonl');
  const script = join(root, 'fake-mah.cjs');
  await writeFile(script, `
const fs = require('node:fs');
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), hasMasterKey: 'LANDIBOT_MASTER_KEY' in process.env }) + '\\n');
console.log(process.argv.includes('--version') ? 'mah test version' : JSON.stringify({ ok: true, mode: 'read_only' }));
`);
  const binary = join(root, 'mah');
  const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
  await writeFile(binary, `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(script)} "$@"\n`, { mode: 0o755 });
  process.env.PATH = root;
  return { root, project, binary, log };
}

function ledger() {
  const records: MahJobRecord[] = [];
  const db = { recordMahJob(record: MahJobRecord) { records.push({ ...record }); } } as LandiDatabase;
  return { db, records };
}

const executableFixture = { skip: process.platform === 'win32' ? 'POSIX executable fixture' : false };

test('unconfigured or invalid MAH projects launch no external process', executableFixture, async (t) => {
  const { project, log } = await fixture(t);
  process.env.MAH_LIVE_TASKS = '1';
  for (const adapter of [new MahAdapter(), new MahAdapter(join(project, 'missing'))]) {
    assert.equal((await adapter.checkHealth()).available, false);
    assert.deepEqual(await adapter.previewReadOnly('test'), { ok: false, error: 'mah_not_configured' });
    const { db, records } = ledger();
    assert.equal((await adapter.trackOrDispatchReadOnlyJob(db, params)).status, 'fallback_local');
    assert.equal(records.length, 1);
  }
  await assert.rejects(readFile(log), { code: 'ENOENT' });
});

test('PATH discovery preserves read-only flags, project paths and sanitized environment', executableFixture, async (t) => {
  const { project, log } = await fixture(t);
  process.env.MAH_PROJECT_ROOT = project;
  process.env.LANDIBOT_MASTER_KEY = 'test-only-key';
  const adapter = new MahAdapter();
  assert.deepEqual(await adapter.checkHealth(), {
    available: true, version: 'mah test version', projectRoot: project, projectValid: true,
  });
  assert.deepEqual(await adapter.previewReadOnly(params.description), { ok: true, mode: 'read_only' });
  const { db, records } = ledger();
  assert.equal((await adapter.trackOrDispatchReadOnlyJob(db, params)).status, 'fallback_local');
  process.env.MAH_LIVE_TASKS = '1';
  const dispatched = await adapter.trackOrDispatchReadOnlyJob(db, params);
  assert.equal(dispatched.status, 'queued');
  assert.equal(records.at(-2)?.status, 'prepared');
  assert.equal(records.at(-2)?.mahTaskId, dispatched.mahTaskId);
  const calls = (await readFile(log, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[0].args, ['--version']);
  for (const call of calls) assert.equal(call.hasMasterKey, false);
  for (const call of calls.slice(1)) {
    assert.equal(call.cwd, project);
    assert.ok(call.args.includes('--no-write'));
    assert.equal(call.args[call.args.indexOf('--cwd') + 1], project);
    assert.equal(call.args[call.args.indexOf('--description') + 1], params.description);
  }
  assert.ok(calls[1].args.includes('--preview'));
  assert.equal(calls[2].args[calls[2].args.indexOf('--task-id') + 1], dispatched.mahTaskId);
});

test('explicit MAH binary takes precedence and missing executables fall back locally', executableFixture, async (t) => {
  const { project, binary, log } = await fixture(t);
  process.env.PATH = '';
  process.env.MAH_BINARY = binary;
  assert.equal((await new MahAdapter(project).checkHealth()).available, true);
  await rm(log);
  process.env.MAH_BINARY = join(project, 'missing-mah');
  process.env.MAH_LIVE_TASKS = '1';
  const adapter = new MahAdapter(project);
  assert.equal((await adapter.checkHealth()).available, false);
  assert.equal((await adapter.trackOrDispatchReadOnlyJob(ledger().db, params)).status, 'fallback_local');
  await assert.rejects(readFile(log), { code: 'ENOENT' });
});
