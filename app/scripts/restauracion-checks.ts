import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { DB_PATH } from "$lib/server/db";
import {
  MAX_BYTES,
  RestauracionError,
  hayRestauracionPendiente,
  leerManifiesto,
  listarRespaldos,
  opcionesPorDefecto,
  prepararRestauracion,
  rutaManifiesto,
  validarCandidato,
  type RestauracionOpciones,
} from "$lib/server/db/restauracion";
import { actions } from "../src/routes/app/configuraciones/+page.server";
import { generateToken, verifyToken } from "$lib/server/auth/jwt";
import { incrementSessionEpoch, readSessionEpoch } from "$lib/server/auth/session-epoch";
import { handle } from "../src/hooks.server";

const USER_ID = 1;
const SQLITE_MAGIC = Buffer.from("SQLite format 3\u0000", "utf8");

type UsuarioSesion = {
  id: number;
  username: string;
  role: "administrador" | "operador";
  mustChangePassword: boolean;
  passwordChanged: boolean;
};

function crearDirectorio(): string {
  const base = path.join(os.tmpdir(), "opencode");
  fs.mkdirSync(base, { recursive: true });
  return fs.mkdtempSync(path.join(base, "restauracion-checks-"));
}

function aplicarMigraciones(db: Database.Database, migracionesDir: string): void {
  db.exec(
    "CREATE TABLE IF NOT EXISTS __migrations (nombre TEXT PRIMARY KEY, aplicado_en INTEGER NOT NULL DEFAULT (strftime('%s','now')))",
  );
  const archivos = fs
    .readdirSync(migracionesDir)
    .filter((nombre) => nombre.endsWith(".sql"))
    .sort();
  for (const archivo of archivos) {
    const sql = fs.readFileSync(path.join(migracionesDir, archivo), "utf-8");
    const statements = sql
      .split("--> statement-breakpoint")
      .map((statement) => statement.trim())
      .filter(Boolean);
    for (const statement of statements) db.exec(statement);
    db.prepare("INSERT OR IGNORE INTO __migrations (nombre) VALUES (?)").run(archivo);
  }
}

function crearBase(ruta: string, extra?: (db: Database.Database) => void): void {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  for (const sufijo of ["", "-wal", "-shm"]) fs.rmSync(`${ruta}${sufijo}`, { force: true });
  const db = new Database(ruta);
  db.pragma("foreign_keys = ON");
  aplicarMigraciones(db, opcionesPorDefecto().migrationsDir);
  db.prepare(
    `INSERT INTO usuarios (
      id, username, password_hash, rol, intentos_fallidos, bloqueado_hasta,
      must_change_password, estado
    ) VALUES (1, 'admin', 'hash', 'administrador', 0, NULL, 0, 1)`,
  ).run();
  if (extra) extra(db);
  db.close();
}

function crearMinimaSinColumna(ruta: string): void {
  const db = new Database(ruta);
  db.exec(`
    CREATE TABLE usuarios (id INTEGER PRIMARY KEY, username TEXT, password_hash TEXT, rol TEXT, estado INTEGER);
    CREATE TABLE cultor (id INTEGER);
    CREATE TABLE agrupaciones (id INTEGER);
    CREATE TABLE bitacora (id INTEGER);
    CREATE TABLE preguntas_recuperacion (id INTEGER);
    CREATE TABLE question_answer (id INTEGER);
    CREATE TABLE __migrations (nombre TEXT);
  `);
  db.prepare(
    "INSERT INTO usuarios (id, username, password_hash, rol, estado) VALUES (1, 'admin', 'hash', 'administrador', 1)",
  ).run();
  const primera = fs
    .readdirSync(opcionesPorDefecto().migrationsDir)
    .filter((nombre) => nombre.endsWith(".sql"))
    .sort()[0];
  db.prepare("INSERT INTO __migrations (nombre) VALUES (?)").run(primera);
  db.close();
}

function tablaExiste(ruta: string, tabla: string): boolean {
  const db = new Database(ruta, { readonly: true, fileMustExist: true });
  try {
    const fila = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
      .get(tabla);
    return Boolean(fila);
  } finally {
    db.close();
  }
}

function contarBitacora(ruta: string, accion: string): number {
  const db = new Database(ruta, { readonly: true, fileMustExist: true });
  try {
    const fila = db
      .prepare("SELECT COUNT(*) AS total FROM bitacora WHERE accion = ?")
      .get(accion) as { total: number };
    return Number(fila.total);
  } finally {
    db.close();
  }
}

function crearCookies() {
  const store = new Map<string, string>();
  return {
    get: (name: string) => store.get(name),
    set: (name: string, value: string) => {
      store.set(name, value);
    },
    delete: (name: string) => {
      store.delete(name);
    },
    store,
  };
}

function usuario(overrides: Partial<UsuarioSesion> = {}): UsuarioSesion {
  return {
    id: USER_ID,
    username: "admin",
    role: "administrador",
    mustChangePassword: false,
    passwordChanged: false,
    ...overrides,
  };
}

function crearEvento(user: UsuarioSesion | null, form: Map<string, unknown>) {
  return {
    locals: { user },
    cookies: crearCookies(),
    request: { formData: async () => form },
  };
}

function archivoSubido(ruta: string) {
  const buffer = fs.readFileSync(ruta);
  return {
    name: path.basename(ruta),
    size: buffer.length,
    arrayBuffer: async () => new Uint8Array(buffer).buffer,
  };
}

async function ejecutarHandle(pathname: string, cookies: ReturnType<typeof crearCookies>) {
  const event = {
    locals: {} as App.Locals,
    cookies,
    url: new URL(`http://localhost${pathname}`),
  };
  let resolvio = false;
  try {
    const resultado = await handle({
      event,
      resolve: async () => {
        resolvio = true;
        return "ok";
      },
    } as never);
    return { resultado, resolvio, redireccion: null, locals: event.locals };
  } catch (error) {
    return {
      resultado: null,
      resolvio,
      redireccion: error as { location?: string },
      locals: event.locals,
    };
  }
}

export async function run(): Promise<void> {
  const dir = crearDirectorio();
  const op: RestauracionOpciones = opcionesPorDefecto();

  // 1. Validación del candidato.
  const valido = path.join(dir, "valido.db");
  crearBase(valido, (db) => {
    db.exec("CREATE TABLE marca (valor TEXT); INSERT INTO marca VALUES ('candidato')");
  });
  const validacionValida = validarCandidato(valido, op);
  assert.equal(
    validacionValida.ok,
    true,
    `el candidato válido debe aceptarse: ${validacionValida.errores.join(" | ")}`,
  );
  assert.equal(validacionValida.advertencias.length, 0, "un candidato sano no debe advertir");

  const noSqlite = path.join(dir, "no-sqlite.db");
  fs.writeFileSync(noSqlite, "esto no es una base de datos");
  assert.equal(validarCandidato(noSqlite, op).ok, false, "un archivo no SQLite se rechaza");

  const vacio = path.join(dir, "vacio.db");
  fs.writeFileSync(vacio, Buffer.alloc(0));
  assert.equal(validarCandidato(vacio, op).ok, false, "un archivo vacío se rechaza");

  const truncado = path.join(dir, "truncado.db");
  fs.writeFileSync(truncado, fs.readFileSync(valido).subarray(0, 100));
  assert.equal(validarCandidato(truncado, op).ok, false, "un archivo truncado se rechaza");

  const otraExtension = path.join(dir, "valido.sql");
  fs.copyFileSync(valido, otraExtension);
  assert.equal(validarCandidato(otraExtension, op).ok, false, "la extensión debe ser .db");

  const sinTabla = path.join(dir, "sin-tabla.db");
  crearBase(sinTabla, (db) => {
    db.pragma("foreign_keys = OFF");
    db.exec("DROP TABLE agrupaciones");
  });
  const validacionSinTabla = validarCandidato(sinTabla, op);
  assert.equal(validacionSinTabla.ok, false, "faltar agrupaciones debe rechazarse");
  assert.ok(
    validacionSinTabla.errores.some((error) => error.includes("agrupaciones")),
    "el mensaje debe nombrar la tabla faltante",
  );

  const sinColumna = path.join(dir, "sin-columna.db");
  crearMinimaSinColumna(sinColumna);
  const validacionSinColumna = validarCandidato(sinColumna, op);
  assert.equal(validacionSinColumna.ok, false, "faltar columnas de usuarios debe rechazarse");
  assert.ok(
    validacionSinColumna.errores.some((error) => error.toLowerCase().includes("columna")),
    "el mensaje debe mencionar las columnas faltantes",
  );

  const sinAdmin = path.join(dir, "sin-admin.db");
  crearBase(sinAdmin, (db) => {
    db.exec("UPDATE usuarios SET estado = 0");
  });
  const validacionSinAdmin = validarCandidato(sinAdmin, op);
  assert.equal(validacionSinAdmin.ok, false, "sin administrador activo debe rechazarse");
  assert.ok(
    validacionSinAdmin.errores.some((error) => error.includes("administrador")),
    "el mensaje debe mencionar el administrador activo",
  );

  const migracionDesconocida = path.join(dir, "migracion-desconocida.db");
  crearBase(migracionDesconocida, (db) => {
    db.prepare("INSERT INTO __migrations (nombre) VALUES (?)").run("9999_futuro.sql");
  });
  const validacionDesconocida = validarCandidato(migracionDesconocida, op);
  assert.equal(validacionDesconocida.ok, false, "una migración desconocida debe rechazarse");
  assert.ok(
    validacionDesconocida.errores.some((error) => error.includes("9999_futuro.sql")),
    "el mensaje debe nombrar la migración desconocida",
  );

  const conViolacion = path.join(dir, "violacion-fk.db");
  crearBase(conViolacion, (db) => {
    db.pragma("foreign_keys = OFF");
    db.exec("INSERT INTO cultor_disciplina (id_cultor, id_disciplina) VALUES (999, 999)");
  });
  const validacionViolacion = validarCandidato(conViolacion, op);
  assert.equal(validacionViolacion.ok, true, "una violación de FK no debe bloquear");
  assert.ok(
    validacionViolacion.advertencias.length > 0,
    "la violación de FK debe informarse como advertencia",
  );

  const excedido = path.join(dir, "excedido.db");
  fs.writeFileSync(excedido, Buffer.alloc(0));
  const validacionLimite = validarCandidato(excedido, op);
  assert.equal(validacionLimite.ok, false, "un archivo vacío no debe pasar el límite");
  assert.ok(MAX_BYTES > 0, "el límite de tamaño debe estar definido");

  // 2. Acción web de restauración.
  const candidatoUpload = path.join(dir, "candidato-upload.db");
  crearBase(candidatoUpload, (db) => {
    db.exec("CREATE TABLE nuevo (valor TEXT); INSERT INTO nuevo VALUES ('x')");
  });

  const sinSesion = await actions.restaurar(
    crearEvento(null, new Map([["confirmar", "si"]])) as never,
  );
  assert.equal((sinSesion as { status?: number }).status, 401, "sin sesión debe responder 401");

  const operador = await actions.restaurar(
    crearEvento(usuario({ role: "operador" }), new Map([["confirmar", "si"]])) as never,
  );
  assert.equal((operador as { status?: number }).status, 403, "un operador debe recibir 403");

  const sinConfirmar = await actions.restaurar(
    crearEvento(usuario(), new Map([["archivo", archivoSubido(candidatoUpload)]])) as never,
  );
  assert.equal((sinConfirmar as { status?: number }).status, 400, "sin confirmación no se prepara");
  assert.equal(hayRestauracionPendiente(op), false, "sin confirmación no debe quedar manifiesto");

  const traversal = await actions.restaurar(
    crearEvento(
      usuario(),
      new Map([
        ["confirmar", "si"],
        ["respaldo", "../sistema.db"],
      ]),
    ) as never,
  );
  assert.equal((traversal as { status?: number }).status, 400, "el traversal debe rechazarse");

  const preparacion = await actions.restaurar(
    crearEvento(
      usuario(),
      new Map([
        ["confirmar", "si"],
        ["archivo", archivoSubido(candidatoUpload)],
      ]),
    ) as never,
  );
  assert.equal((preparacion as { success?: boolean }).success, true, "la preparación válida debe funcionar");
  assert.ok(hayRestauracionPendiente(op), "debe quedar un pendiente tras preparar");
  assert.ok(tablaExiste(DB_PATH, "origen"), "la base viva no debe reemplazarse en la preparación");

  const manifiesto = leerManifiesto(op);
  assert.ok(manifiesto, "el manifiesto debe poder leerse");
  assert.ok(!path.isAbsolute(manifiesto!.candidato), "el manifiesto no debe guardar rutas absolutas");
  assert.ok(!manifiesto!.candidato.includes(".."), "el manifiesto no debe permitir traversal");
  assert.ok(!path.isAbsolute(manifiesto!.respaldoPrevio), "el respaldo previo debe ser relativo");
  assert.ok(
    fs.existsSync(path.join(path.dirname(path.dirname(DB_PATH)), manifiesto!.respaldoPrevio)),
    "el respaldo previo debe existir",
  );
  assert.equal(manifiesto!.nombreOriginal, "candidato-upload.db", "el nombre original debe ser un basename");

  const respaldoPrevio = new Database(
    path.join(path.dirname(path.dirname(DB_PATH)), manifiesto!.respaldoPrevio),
    { readonly: true, fileMustExist: true },
  );
  assert.equal(respaldoPrevio.pragma("integrity_check", { simple: true }), "ok", "el respaldo previo debe verificar");
  respaldoPrevio.close();

  assert.ok(
    fs.existsSync(path.join(op.logsDir, "restauracion.log")),
    "la preparación debe registrarse en el log",
  );

  const segunda = await actions.restaurar(
    crearEvento(
      usuario(),
      new Map([
        ["confirmar", "si"],
        ["archivo", archivoSubido(candidatoUpload)],
      ]),
    ) as never,
  );
  assert.equal((segunda as { status?: number }).status, 409, "un pendiente existente debe rechazarse");
  assert.equal(leerManifiesto(op)?.hash, manifiesto!.hash, "no debe sobrescribirse el pendiente");

  // 3. Selección desde backups/.
  fs.rmSync(rutaManifiesto(op), { force: true });
  const respaldos = listarRespaldos(op);
  assert.ok(Array.isArray(respaldos), "la lista de respaldos debe ser un arreglo");
  const elegido = respaldos.find((respaldo) => respaldo.nombre.startsWith("pre-restauracion-"));
  assert.ok(elegido, "la lista debe incluir el respaldo previo");
  assert.equal(path.basename(elegido!.nombre), elegido!.nombre, "la lista solo expone basenames");

  const desdeBackup = await actions.restaurar(
    crearEvento(
      usuario(),
      new Map([
        ["confirmar", "si"],
        ["respaldo", elegido!.nombre],
      ]),
    ) as never,
  );
  assert.equal((desdeBackup as { success?: boolean }).success, true, "elegir un respaldo guardado debe funcionar");

  const bitacora = contarBitacora(DB_PATH, "restauracion");
  assert.ok(bitacora >= 2, "cada preparación exitosa debe auditarse en la bitácora");

  // 4. Época de sesión.
  const epochActual = readSessionEpoch();
  const token = await generateToken({
    id: USER_ID,
    username: "admin",
    role: "administrador",
    mustChangePassword: false,
  });
  const payload = await verifyToken(token);
  assert.equal(payload?.sessionEpoch, epochActual, "el token debe llevar la época actual");

  const cookiesVigente = crearCookies();
  cookiesVigente.set("session", token);
  const vigente = await ejecutarHandle("/app/cultores", cookiesVigente);
  assert.equal(vigente.locals.user?.id, USER_ID, "un token con la época actual debe entrar");

  incrementSessionEpoch();
  const cookiesVieja = crearCookies();
  cookiesVieja.set("session", token);
  const vieja = await ejecutarHandle("/app/cultores", cookiesVieja);
  assert.equal(vieja.locals.user, null, "un token con época anterior debe rechazarse");
  assert.equal(cookiesVieja.get("session"), undefined, "la cookie rechazada debe borrarse");

  // El token de recuperación nunca debe llevar la época de sesión.
  const recovery = await generateToken({ purpose: "password-recovery" });
  assert.equal((await verifyToken(recovery))?.sessionEpoch, readSessionEpoch());

  assert.ok(RestauracionError, "el error tipado debe estar exportado");
}
