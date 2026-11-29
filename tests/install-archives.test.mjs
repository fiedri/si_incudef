import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

test('S6: shipped archives carry the fixed installer and readme', () => {
  const archives = [
    ['sistema_incudef.zip', 'unzip', ['-p']],
    ['sistema_incudef.tar.gz', 'tar', ['-xOzf']],
  ];
  for (const [name, cmd, prefix] of archives) {
    const file = path.join(ROOT, name);
    if (!fs.existsSync(file)) continue;
    for (const entry of ['install.bat', 'LEEME.TXT']) {
      const r = spawnSync(cmd, [...prefix, file, `dist/SistemaCultores/${entry}`], {
        encoding: 'buffer', maxBuffer: 64 * 1024 * 1024,
      });
      if (r.error?.code === 'ENOENT') continue;
      assert.equal(r.status, 0, `${name}: ${r.stderr?.toString() ?? ''}`);
      assert.equal(sha(r.stdout), sha(fs.readFileSync(path.join(ROOT, 'deploy', entry))), `${name}: ${entry}`);
      assert.doesNotMatch(r.stdout.toString('utf8'), /netsh/i, `${name}: ${entry}`);
    }
  }
});

test('S4: ADMIN_PASSWORD is byte-limited at 72 bytes', () => {
  const script = path.join(ROOT, 'app/scripts/init-db.mjs');
  const run = (password) => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-limit-'));
    const db = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sc-limit-db-')), 'x.db');
    return spawnSync(process.execPath, [script], {
      cwd,
      env: { ...process.env, DATABASE_PATH: db, ADMIN_PASSWORD: password },
      encoding: 'utf8',
    });
  };
  assert.equal(run('a'.repeat(72)).status, 0);
  const bad = run('a'.repeat(74));
  assert.equal(bad.status, 1);
  assert.equal(bad.stderr, '[db:init] ERROR: ADMIN_PASSWORD supera los 72 bytes de bcrypt\n');
});
