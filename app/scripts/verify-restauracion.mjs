import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import Database from "better-sqlite3";

const root = process.cwd();
const repoRoot = path.resolve(root, "..");
const outDir = path.join(tmpdir(), "opencode");
const migrationsDir = path.join(root, "drizzle");
const entry = path.join(root, "scripts", "restauracion-checks.ts");
const outfile = path.join(outDir, `restauracion-checks-${process.pid}.mjs`);
const restoreJs = path.join(repoRoot, "deploy", "restore.js");
const JWT_SECRET = "test-secret-for-restauracion-checks-0123456789";

fs.mkdirSync(outDir, { recursive: true });

function aplicarMigraciones(sqlite) {
  const files = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  sqlite.exec(
    "CREATE TABLE IF NOT EXISTS __migrations (nombre TEXT PRIMARY KEY, aplicado_en INTEGER NOT NULL DEFAULT (strftime('%s','now')))",
  );
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf-8");
    const statements = sql
      .split("--> statement-breakpoint")
      .map((statement) => statement.trim())
      .filter(Boolean);
    for (const statement of statements) sqlite.exec(statement);
    sqlite
      .prepare("INSERT OR IGNORE INTO __migrations (nombre) VALUES (?)")
      .run(file);
  }
}

function insertarAdmin(sqlite) {
  sqlite
    .prepare(
      `INSERT INTO usuarios (
        id, username, password_hash, rol, intentos_fallidos, bloqueado_hasta,
        must_change_password, estado
      ) VALUES (1, 'admin', 'hash', 'administrador', 0, NULL, 0, 1)`,
    )
    .run();
}

function crearBaseCompleta(ruta, extra) {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  for (const sufijo of ["", "-wal", "-shm"]) fs.rmSync(`${ruta}${sufijo}`, { force: true });
  const sqlite = new Database(ruta);
  sqlite.pragma("foreign_keys = ON");
  aplicarMigraciones(sqlite);
  insertarAdmin(sqlite);
  if (extra) extra(sqlite);
  sqlite.close();
}

function agregarOnboarding(sqlite) {
  sqlite
    .prepare(
      "INSERT INTO preguntas_recuperacion (id, pregunta, placeholder) VALUES (1, 'Pregunta de prueba', 'Respuesta')",
    )
    .run();
  sqlite
    .prepare(
      `INSERT INTO usuarios (
        id, username, password_hash, rol, intentos_fallidos, bloqueado_hasta,
        must_change_password, estado
      ) VALUES (2, 'operador2', 'hash', 'operador', 0, NULL, 0, 1)`,
    )
    .run();
  sqlite
    .prepare(
      "INSERT INTO question_answer (id_usuario, id_pregunta, respuesta_hash) VALUES (2, 1, 'hash')",
    )
    .run();
  sqlite
    .prepare(
      `INSERT INTO usuarios (
        id, username, password_hash, rol, intentos_fallidos, bloqueado_hasta,
        must_change_password, estado
      ) VALUES (3, 'operador3', 'hash', 'operador', 0, NULL, 0, 0)`,
    )
    .run();
}

function compilar() {
  const link = path.join(outDir, "node_modules");
  if (!fs.existsSync(link)) {
    fs.symlinkSync(path.join(root, "node_modules"), link, "dir");
  }

  return build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node16",
    outfile,
    external: ["better-sqlite3"],
    alias: {
      $lib: path.join(root, "src", "lib"),
    },
    logLevel: "silent",
    plugins: [
      {
        name: "stubs",
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /^\$env\/dynamic\/private$/ }, () => ({
            path: "env-private",
            namespace: "env",
          }));
          pluginBuild.onResolve({ filter: /^\$env\/static\/private$/ }, () => ({
            path: "env-static",
            namespace: "env",
          }));
          pluginBuild.onLoad({ filter: /.*/, namespace: "env" }, (args) => {
            if (args.path === "env-private") {
              return { contents: "export const env = process.env;", loader: "js" };
            }
            return {
              contents: `export const JWT_SECRET = ${JSON.stringify(JWT_SECRET)};`,
              loader: "js",
            };
          });
          pluginBuild.onResolve({ filter: /^@sveltejs\/kit$/ }, () => ({
            path: "sveltekit",
            namespace: "stub",
          }));
          pluginBuild.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
            contents: `export function fail(status, data) {
  return { status, data };
}
export function redirect(status, location) {
  return { type: "redirect", status, location };
}
export function error(status, message) {
  return { type: "error", status, message };
}
export function json(body, init = {}) {
  return { status: init.status ?? 200, body, init };
}`,
            loader: "js",
          }));
        },
      },
    ],
  });
}

function sha256(ruta) {
  return crypto.createHash("sha256").update(fs.readFileSync(ruta)).digest("hex");
}

function escribiendoManifiesto(base, datos) {
  const dir = path.join(base, "data", "restauracion");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "pendiente.json"),
    JSON.stringify({ version: 1, ...datos }, null, 2),
  );
}

function crearEscenarioBase(nombre) {
  const base = fs.mkdtempSync(path.join(outDir, `restore-${nombre}-`));
  fs.mkdirSync(path.join(base, "data"), { recursive: true });
  fs.mkdirSync(path.join(base, "backups"), { recursive: true });
  const live = path.join(base, "data", "sistema.db");
  crearBaseCompleta(live, (sqlite) => {
    sqlite.exec("CREATE TABLE marcador (valor TEXT); INSERT INTO marcador VALUES ('vivo')");
  });
  return { base, live };
}

function crearCandidatoYManifiesto(base, nombre) {
  const relCandidato = `data/restauracion/candidato-${nombre}.db`;
  const absCandidato = path.join(base, relCandidato);
  crearBaseCompleta(absCandidato, (sqlite) => {
    sqlite.exec("CREATE TABLE candidato (valor TEXT); INSERT INTO candidato VALUES ('nuevo')");
    agregarOnboarding(sqlite);
  });

  const relRespaldo = `backups/pre-restauracion-${nombre}.db`;
  fs.copyFileSync(path.join(base, "data", "sistema.db"), path.join(base, relRespaldo));

  escribiendoManifiesto(base, {
    candidato: relCandidato,
    hash: sha256(absCandidato),
    bytes: fs.statSync(absCandidato).size,
    fecha: new Date().toISOString(),
    usuario: "admin",
    usuarioId: 1,
    respaldoPrevio: relRespaldo,
    nombreOriginal: `respaldo-${nombre}.db`,
  });

  fs.writeFileSync(path.join(base, "data", ".session-epoch"), "7");
  return { absCandidato, relCandidato, manifiesto: path.join(base, "data", "restauracion", "pendiente.json") };
}

function ejecutarRestore(base, extraEnv = {}) {
  const env = {
    ...process.env,
    DATABASE_PATH: path.join(base, "data", "sistema.db"),
    BETTER_SQLITE3_PATH: path.join(root, "node_modules", "better-sqlite3"),
    INIT_DB_SCRIPT: path.join(root, "scripts", "init-db.mjs"),
    MIGRATIONS_DIR: migrationsDir,
    ...extraEnv,
  };
  const resultado = spawnSync(process.execPath, [restoreJs], {
    env,
    encoding: "utf8",
    cwd: repoRoot,
  });
  return {
    code: resultado.status ?? 1,
    out: `${resultado.stdout ?? ""}${resultado.stderr ?? ""}`,
  };
}

function existeTabla(rutaDb, tabla) {
  const db = new Database(rutaDb, { readonly: true, fileMustExist: true });
  try {
    const fila = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
      .get(tabla);
    return Boolean(fila);
  } finally {
    db.close();
  }
}

function leerValor(rutaDb, tabla, columna) {
  const db = new Database(rutaDb, { readonly: true, fileMustExist: true });
  try {
    const fila = db.prepare(`SELECT ${columna} AS valor FROM ${tabla} ORDER BY rowid ASC LIMIT 1`).get();
    return fila ? String(fila.valor) : null;
  } finally {
    db.close();
  }
}

function leerFlag(rutaDb, id) {
  const db = new Database(rutaDb, { readonly: true, fileMustExist: true });
  try {
    const fila = db
      .prepare("SELECT must_change_password AS valor FROM usuarios WHERE id = ?")
      .get(id);
    return fila ? Number(fila.valor) : null;
  } finally {
    db.close();
  }
}

function contarBitacoraRestauracion(rutaDb) {
  const db = new Database(rutaDb, { readonly: true, fileMustExist: true });
  try {
    const fila = db
      .prepare("SELECT COUNT(*) AS total FROM bitacora WHERE accion = 'restauracion'")
      .get();
    return Number(fila.total);
  } finally {
    db.close();
  }
}

function probarExito() {
  const { base, live } = crearEscenarioBase("exito");
  crearCandidatoYManifiesto(base, "exito");
  const r = ejecutarRestore(base);
  assert.equal(r.code, 0, `la restauración exitosa debe salir 0: ${r.out}`);

  assert.equal(leerValor(live, "candidato", "valor"), "nuevo", "la base debe venir del candidato");
  assert.equal(existeTabla(live, "marcador"), false, "la base anterior debe reemplazarse");
  assert.equal(
    fs.existsSync(path.join(base, "data", "restauracion", "pendiente.json")),
    false,
    "pendiente.json debe retirarse tras el éxito",
  );
  assert.equal(
    fs.readFileSync(path.join(base, "data", ".session-epoch"), "utf8").trim(),
    "8",
    "la época de sesión debe incrementarse",
  );

  const respaldos = fs.readdirSync(path.join(base, "backups"));
  assert.ok(
    respaldos.some((nombre) => nombre.startsWith("restauracion-previa-")),
    "debe quedar el respaldo previo consistente",
  );
  assert.ok(
    respaldos.some((nombre) => nombre.startsWith("pre-restauracion-")),
    "el respaldo previo preparado por la web se conserva",
  );

  assert.equal(leerFlag(live, 1), 1, "el administrador sin preguntas debe normalizarse");
  assert.equal(leerFlag(live, 2), 0, "el usuario con preguntas conserva su flag");
  assert.equal(leerFlag(live, 3), 0, "el usuario inactivo no debe modificarse");
  assert.equal(contarBitacoraRestauracion(live), 1, "debe quedar el evento de bitácora");

  const log = fs.readFileSync(path.join(base, "logs", "restauracion.log"), "utf8");
  assert.match(log, /restauraci[oó]n ok/i, "el log debe registrar el éxito");

  fs.rmSync(base, { recursive: true, force: true });
}

function probarHashInvalido() {
  const { base, live } = crearEscenarioBase("hash");
  const { manifiesto } = crearCandidatoYManifiesto(base, "hash");

  const datos = JSON.parse(fs.readFileSync(manifiesto, "utf8"));
  datos.hash = "f".repeat(64);
  fs.writeFileSync(manifiesto, JSON.stringify(datos, null, 2));

  const r = ejecutarRestore(base);
  assert.equal(r.code, 1, "un hash inválido debe fallar con código 1");
  assert.equal(leerValor(live, "marcador", "valor"), "vivo", "la base viva no debe tocarse");
  assert.ok(fs.existsSync(manifiesto), "el manifiesto se conserva para diagnóstico");
  assert.equal(
    fs.readdirSync(path.join(base, "backups")).some((n) => n.startsWith("restauracion-previa-")),
    false,
    "no debe crearse respaldo previo si la revalidación falla",
  );

  fs.rmSync(base, { recursive: true, force: true });
}

function probarRollbackPorInitDb() {
  const { base, live } = crearEscenarioBase("initdb");
  const { manifiesto } = crearCandidatoYManifiesto(base, "initdb");
  const script = path.join(base, "init-falla.mjs");
  fs.writeFileSync(script, "process.exit(1);\n");

  const r = ejecutarRestore(base, { INIT_DB_SCRIPT: script });
  assert.equal(r.code, 1, "un init-db fallido debe salir con código 1");
  assert.equal(leerValor(live, "marcador", "valor"), "vivo", "debe revertir a la base anterior");
  assert.ok(fs.existsSync(manifiesto), "el manifiesto se conserva para reintento");
  assert.match(
    fs.readFileSync(path.join(base, "logs", "restauracion.log"), "utf8"),
    /rollback/i,
    "el log debe registrar el rollback",
  );

  fs.rmSync(base, { recursive: true, force: true });
}

function probarRollbackPorPostValidacion() {
  const { base, live } = crearEscenarioBase("postvalidacion");
  const { manifiesto } = crearCandidatoYManifiesto(base, "postvalidacion");
  const script = path.join(base, "init-roto.mjs");
  fs.writeFileSync(
    script,
    `import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Database = require(process.env.BETTER_SQLITE3_PATH);
const db = new Database(process.env.DATABASE_PATH);
db.pragma("foreign_keys = OFF");
db.exec("DELETE FROM usuarios");
db.close();
`,
  );

  const r = ejecutarRestore(base, { INIT_DB_SCRIPT: script });
  assert.equal(r.code, 1, "una post-validación fallida debe salir con código 1");
  assert.equal(leerValor(live, "marcador", "valor"), "vivo", "debe revertir a la base anterior");
  assert.ok(fs.existsSync(manifiesto), "el manifiesto se conserva para reintento");
  assert.equal(contarBitacoraRestauracion(live), 0, "una restauración fallida no deja evento de éxito");

  fs.rmSync(base, { recursive: true, force: true });
}

function probarRetencionBackupJs() {
  const require = createRequire(import.meta.url);
  const backup = require(path.join(repoRoot, "deploy", "backup.js"));
  assert.equal(
    typeof backup.esRespaldoRetenible,
    "function",
    "deploy/backup.js debe exponer la regla de retención",
  );
  const limite = Date.now();
  assert.equal(
    backup.esRespaldoRetenible("pre-restauracion-2020-01-01_00-00-00.db", 0, limite),
    false,
    "los respaldos pre-restauracion no deben eliminarse por retención",
  );
  assert.equal(
    backup.esRespaldoRetenible("restauracion-previa-2020-01-01_00-00-00.db", 0, limite),
    false,
    "los respaldos de restauración previa no deben eliminarse por retención",
  );
  assert.equal(
    backup.esRespaldoRetenible("sistema-2020-01-01_00-00-00.db", 0, limite),
    true,
    "un respaldo antiguo normal sí debe eliminarse",
  );
}

async function main() {
  const baseA = fs.mkdtempSync(path.join(outDir, "restauracion-live-"));
  const liveA = path.join(baseA, "data", "sistema.db");
  crearBaseCompleta(liveA, (sqlite) => {
    sqlite.exec("CREATE TABLE origen (valor TEXT); INSERT INTO origen VALUES ('vivo')");
  });

  process.env.DATABASE_PATH = liveA;
  process.env.MIGRATIONS_DIR = migrationsDir;

  await compilar();
  const mod = await import(pathToFileURL(outfile).href);
  await mod.run();

  probarExito();
  probarHashInvalido();
  probarRollbackPorInitDb();
  probarRollbackPorPostValidacion();
  probarRetencionBackupJs();

  for (const sufijo of ["", "-shm", "-wal"]) {
    fs.rmSync(`${liveA}${sufijo}`, { force: true });
  }

  console.log(
    "OK: restauración verificada (validación, preparación web, offline, rollback, onboarding y época).",
  );
}

main().catch((error) => {
  console.error("FALLÓ la verificación de la restauración:");
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
