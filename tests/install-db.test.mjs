import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INIT = path.join(ROOT, 'app/scripts/init-db.mjs');
const BAT = path.join(ROOT, 'deploy/install.bat');
const hash = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');

function init(db, extra = {}) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-cwd-'));
  const env = { ...process.env, DATABASE_PATH: db };
  delete env.ADMIN_PASSWORD;
  delete env.ADMIN_RESPUESTAS;
  Object.assign(env, extra);
  return spawnSync(process.execPath, [INIT], { cwd, env, encoding: 'utf8' });
}

const dbPath = (name) => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sc-db-')), name);

test('S3: fresh DB applies migrations and logs CLAVE with exit 0', () => {
  const r = init(dbPath('a.db'));
  assert.equal(r.status, 0);
  assert.match(r.stdout, /db -> aplicada: 0000_worried_rocket_racer\.sql/);
  assert.match(r.stdout, /db -> aplicada: 0001_cultor_disciplina\.sql/);
  assert.match(r.stdout, /db -> CLAVE: \S+/);
  assert.match(r.stdout, /db -> listo/);
});

test('S4: ADMIN_PASSWORD prints provenance and suppresses CLAVE', () => {
  const r = init(dbPath('b.db'), { ADMIN_PASSWORD: 'ClavePropia123!' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Clave del administrador provista por ADMIN_PASSWORD/);
  assert.doesNotMatch(r.stdout, /CLAVE:/);
});

test('S3/S4: second run is idempotent and never prints CLAVE', () => {
  const db = dbPath('c.db');
  assert.equal(init(db).status, 0);
  const r = init(db);
  assert.equal(r.status, 0);
  assert.equal((r.stdout.match(/db -> ya aplicada:/g) ?? []).length, 2);
  assert.match(r.stdout, /el usuario "admin" ya existe; no se modifica/);
  assert.doesNotMatch(r.stdout, /CLAVE:/);
});

test('S4: 73-byte ADMIN_PASSWORD fails exactly and leaves stored DB byte-identical', () => {
  const db = dbPath('d.db');
  assert.equal(init(db).status, 0);
  const before = hash(db);
  const r = init(db, { ADMIN_PASSWORD: 'a'.repeat(73) });
  assert.equal(r.status, 1);
  assert.equal(r.stderr, '[db:init] ERROR: ADMIN_PASSWORD supera los 72 bytes de bcrypt\n');
  assert.equal(hash(db), before);
  const boundary = init(dbPath('e.db'), { ADMIN_PASSWORD: 'a'.repeat(72) });
  assert.equal(boundary.status, 0);
});

test('S1/S2/S5: install.bat has one fail label, one exit, CRLF-only and both node layouts', () => {
  const buf = fs.readFileSync(BAT);
  const text = buf.toString('utf8');
  assert.equal((text.match(/\r\n/g) ?? []).length, (text.match(/\n/g) ?? []).length);
  assert.equal((text.match(/exit \/b 1/g) ?? []).length, 1);
  assert.equal((text.match(/goto :fail/g) ?? []).length, 6);
  assert.match(text, /if exist "bin\\node-%ARCH%\.exe"/);
  assert.match(text, /else if exist "bin\\node-%ARCH%\\node\.exe"/);
  assert.doesNotMatch(text, /if not exist "bin\\node-%ARCH%\.exe"/);
  assert.ok(text.lastIndexOf(':fail') < text.lastIndexOf('pause'));
  assert.ok(text.lastIndexOf('pause') < text.lastIndexOf('exit /b 1'));
});

test('S6: installer initializes the DB before any network step and needs no netsh', () => {
  const text = fs.readFileSync(BAT, 'utf8');
  assert.doesNotMatch(text, /netsh\b/i);
  assert.doesNotMatch(text, /Configurando permisos de red/);
  assert.match(text, /echo Inicializando base de datos\.\.\. >> "%LOG%"/);
  const initAt = text.indexOf('"runtime\\node.exe" "app\\scripts\\init-db.mjs"');
  const okAt = text.indexOf('echo OK >> "%LOG%"');
  assert.ok(initAt > -1, 'init-db.mjs must be invoked');
  assert.ok(okAt > initAt, 'DB init must run before the success exit');
});

test('S5: deploy and dist copies are byte-identical when dist exists', () => {
  const pairs = [
    ['deploy/install.bat', 'dist/SistemaCultores/install.bat'],
    ['deploy/LEEME.TXT', 'dist/SistemaCultores/LEEME.TXT'],
    ['app/scripts/init-db.mjs', 'dist/SistemaCultores/app/scripts/init-db.mjs'],
  ];
  for (const [a, b] of pairs) {
    if (!fs.existsSync(path.join(ROOT, b))) continue;
    assert.equal(hash(path.join(ROOT, a)), hash(path.join(ROOT, b)), a);
  }
});
