import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { DB_PATH } from "$lib/server/db";
import { crearRespaldoDb, eliminarRespaldo } from "$lib/server/db/backup";
import { GET } from "../src/routes/app/configuraciones/respaldo/+server";

const MAGIC_SQLITE = "SQLite format 3";

function contarCultores(rutaDb: string): number {
  const conexion = new Database(rutaDb, { readonly: true, fileMustExist: true });
  try {
    const fila = conexion.prepare("SELECT COUNT(*) AS total FROM cultor").get() as {
      total: number;
    };
    return Number(fila.total);
  } finally {
    conexion.close();
  }
}

function usuario(role: "administrador" | "operador") {
  return {
    id: role === "administrador" ? 1 : 2,
    username: role,
    role,
    mustChangePassword: false,
  };
}

export async function run(): Promise<void> {
  // 1. El servicio genera una copia consistente y verificada.
  const respaldo = await crearRespaldoDb(new Date(2026, 0, 15, 9, 30, 0));
  assert.ok(fs.existsSync(respaldo.ruta), "el archivo de respaldo no existe");
  assert.equal(
    respaldo.nombre,
    "sistema-incudef-2026-01-15_09-30-00.db",
    "nombre del respaldo",
  );
  assert.ok(respaldo.bytes > 0, "el respaldo está vacío");

  const copia = new Database(respaldo.ruta, { readonly: true, fileMustExist: true });
  assert.equal(copia.pragma("integrity_check", { simple: true }), "ok", "integridad");
  const totalCopia = (copia.prepare("SELECT COUNT(*) AS total FROM cultor").get() as {
    total: number;
  }).total;
  copia.close();

  assert.equal(
    Number(totalCopia),
    contarCultores(DB_PATH),
    "el respaldo no conserva los registros del origen",
  );

  const directorio = path.dirname(respaldo.ruta);
  eliminarRespaldo(respaldo);
  assert.ok(!fs.existsSync(directorio), "el temporal del respaldo no se eliminó");

  // 2. Autorización del endpoint.
  const sinSesion = await GET({
    locals: { user: null },
    url: new URL("http://localhost/app/configuraciones/respaldo"),
  } as never);
  assert.equal(sinSesion.status, 401, "sin sesión debe responder 401");

  const operador = await GET({
    locals: { user: usuario("operador") },
    url: new URL("http://localhost/app/configuraciones/respaldo"),
  } as never);
  assert.equal(operador.status, 403, "un operador debe recibir 403");

  // 3. Descarga como administrador.
  const admin = await GET({
    locals: { user: usuario("administrador") },
    url: new URL("http://localhost/app/configuraciones/respaldo"),
  } as never);
  assert.equal(admin.status, 200, "el administrador debe poder descargar");

  const disposicion = admin.headers.get("content-disposition") ?? "";
  assert.match(
    disposicion,
    /^attachment; filename="sistema-incudef-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.db"$/,
    "Content-Disposition del respaldo",
  );

  const bytes = new Uint8Array(await admin.arrayBuffer());
  assert.ok(bytes.byteLength > 0, "la descarga está vacía");
  assert.equal(
    String.fromCharCode(...bytes.slice(0, MAGIC_SQLITE.length)),
    MAGIC_SQLITE,
    "la descarga no es una base SQLite",
  );

  // 4. El evento queda auditado.
  const auditoria = new Database(DB_PATH, { readonly: true, fileMustExist: true });
  try {
    const fila = auditoria
      .prepare(
        "SELECT modulo, accion, resultado FROM bitacora ORDER BY id DESC LIMIT 1",
      )
      .get() as
      | { modulo: string; accion: string; resultado: string }
      | undefined;
    assert.ok(fila, "no se registró el evento de bitácora");
    assert.equal(fila?.modulo, "configuracion", "módulo de bitácora");
    assert.equal(fila?.accion, "respaldo", "acción de bitácora");
    assert.equal(fila?.resultado, "exito", "resultado de bitácora");
  } finally {
    auditoria.close();
  }
}
