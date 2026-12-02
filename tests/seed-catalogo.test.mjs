import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'app');
const INIT = path.join(APP, 'scripts/init-db.mjs');
const CATALOG = path.join(APP, 'scripts/seed/catalogo.json');
const BUILD = path.join(APP, 'scripts/seed/build-catalogo.mjs');
const GEO3 = path.join(
  APP,
  'scripts/seed/ven_admin_boundaries.geojson/ven_admin3.geojson'
);

const readCatalog = () => JSON.parse(fs.readFileSync(CATALOG, 'utf8'));
const tmpDb = (name) =>
  path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sc-seed-')), name);

function init(db) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-seed-cwd-'));
  const r = spawnSync(process.execPath, [INIT], {
    cwd,
    env: { ...process.env, DATABASE_PATH: db, ADMIN_PASSWORD: 'ClaveSeed123!' },
    encoding: 'utf8'
  });
  assert.equal(r.status, 0, r.stderr);
  return r;
}

// better-sqlite3 vive en app/node_modules; se consulta desde un proceso hijo
// con cwd=app para no agregar dependencias al runner del repositorio.
function query(db, sql) {
  const code = [
    "const D=require('better-sqlite3');",
    'const db=new D(process.argv[1],{readonly:true});',
    'process.stdout.write(JSON.stringify(db.prepare(process.argv[2]).all()));'
  ].join('');
  const r = spawnSync(process.execPath, ['-e', code, db, sql], {
    cwd: APP,
    encoding: 'utf8'
  });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('catalogo: 25 estados, 336 municipios y 1135 parroquias sin duplicados', () => {
  const { estados } = readCatalog();
  assert.equal(estados.length, 25);

  let municipios = 0;
  let parroquias = 0;
  for (const estado of estados) {
    assert.ok(estado.nombre, 'estado sin nombre');
    assert.ok(estado.municipios.length > 0, `${estado.nombre} sin municipios`);

    const nombresMunicipio = new Set();
    for (const municipio of estado.municipios) {
      assert.ok(municipio.nombre, `municipio sin nombre en ${estado.nombre}`);
      assert.ok(
        !nombresMunicipio.has(municipio.nombre),
        `municipio duplicado en ${estado.nombre}: ${municipio.nombre}`
      );
      nombresMunicipio.add(municipio.nombre);
      assert.ok(
        municipio.parroquias.length > 0,
        `${estado.nombre}/${municipio.nombre} sin parroquias`
      );

      const nombresParroquia = new Set();
      for (const parroquia of municipio.parroquias) {
        assert.ok(parroquia.trim(), `parroquia vacía en ${estado.nombre}/${municipio.nombre}`);
        assert.ok(
          !nombresParroquia.has(parroquia),
          `parroquia duplicada en ${estado.nombre}/${municipio.nombre}: ${parroquia}`
        );
        nombresParroquia.add(parroquia);
      }
      municipios += 1;
      parroquias += municipio.parroquias.length;
    }
  }

  assert.equal(municipios, 336);
  assert.equal(parroquias, 1135);
});

test(
  'catalogo: el generador confirma que el JSON está sincronizado con el GeoJSON',
  { skip: !fs.existsSync(GEO3) },
  () => {
    const r = spawnSync(process.execPath, [BUILD, '--check'], {
      cwd: APP,
      encoding: 'utf8'
    });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  }
);

test('seed: init-db asigna cada parroquia a su municipio aunque el nombre se repita', () => {
  const db = tmpDb('mapa.db');
  init(db);

  const catalog = readCatalog();
  const esperado = { estados: 0, municipios: 0, parroquias: 0 };
  const esperadoPorMunicipio = new Map();

  for (const estado of catalog.estados) {
    esperado.estados += 1;
    for (const municipio of estado.municipios) {
      esperado.municipios += 1;
      esperado.parroquias += municipio.parroquias.length;
      esperadoPorMunicipio.set(
        `${estado.nombre}\u0000${municipio.nombre}`,
        new Set(municipio.parroquias)
      );
    }
  }

  const [conteo] = query(
    db,
    `SELECT
       (SELECT count(*) FROM estado) AS estados,
       (SELECT count(*) FROM municipio) AS municipios,
       (SELECT count(*) FROM parroquia) AS parroquias`
  );
  assert.deepEqual(conteo, esperado);

  const filas = query(
    db,
    `SELECT e.nombre AS estado, m.nombre AS municipio, p.nombre AS parroquia
       FROM parroquia p
       JOIN municipio m ON m.id = p.municipio_id
       JOIN estado e ON e.id = m.estado_id`
  );
  assert.equal(filas.length, esperado.parroquias);

  const obtenidoPorMunicipio = new Map();
  for (const fila of filas) {
    const key = `${fila.estado}\u0000${fila.municipio}`;
    if (!obtenidoPorMunicipio.has(key)) obtenidoPorMunicipio.set(key, new Set());
    obtenidoPorMunicipio.get(key).add(fila.parroquia);
  }

  assert.equal(obtenidoPorMunicipio.size, esperadoPorMunicipio.size);
  for (const [key, parroquias] of esperadoPorMunicipio) {
    assert.deepEqual(
      obtenidoPorMunicipio.get(key),
      parroquias,
      key.replace('\u0000', ' / ')
    );
  }
});
