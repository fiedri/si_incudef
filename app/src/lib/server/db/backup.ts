import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { DB_PATH } from "./index";

export type RespaldoDb = {
  ruta: string;
  nombre: string;
  bytes: number;
};

export class RespaldoError extends Error {
  constructor(
    public readonly codigo: "DB_NOT_FOUND" | "INTEGRITY_CHECK_FAILED",
    message: string,
  ) {
    super(message);
    this.name = "RespaldoError";
  }
}

function marcaTiempo(fecha: Date): string {
  const dos = (valor: number) => String(valor).padStart(2, "0");
  return (
    `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}` +
    `_${dos(fecha.getHours())}-${dos(fecha.getMinutes())}-${dos(fecha.getSeconds())}`
  );
}

/**
 * Genera una copia consistente de la base de datos usando la API online de SQLite.
 * Escribe en un directorio temporal único y verifica la integridad antes de devolverla.
 */
export async function crearRespaldoDb(referencia = new Date()): Promise<RespaldoDb> {
  if (!fs.existsSync(DB_PATH)) {
    throw new RespaldoError(
      "DB_NOT_FOUND",
      `No se encontró la base de datos en ${DB_PATH}`,
    );
  }

  const nombre = `sistema-incudef-${marcaTiempo(referencia)}.db`;
  const directorio = fs.mkdtempSync(path.join(os.tmpdir(), "incudef-respaldo-"));
  const ruta = path.join(directorio, nombre);

  const origen = new Database(DB_PATH, { readonly: true, fileMustExist: true });
  try {
    await origen.backup(ruta);
  } finally {
    origen.close();
  }

  let integridad: string;
  const verificacion = new Database(ruta, { readonly: true, fileMustExist: true });
  try {
    integridad = verificacion.pragma("integrity_check", { simple: true }) as string;
  } finally {
    verificacion.close();
  }

  if (integridad !== "ok") {
    fs.rmSync(directorio, { recursive: true, force: true });
    throw new RespaldoError(
      "INTEGRITY_CHECK_FAILED",
      `El respaldo no pasó integrity_check: ${integridad}`,
    );
  }

  return { ruta, nombre, bytes: fs.statSync(ruta).size };
}

/**
 * Elimina el archivo temporal y su directorio. Best-effort: un fallo no debe
 * romper la respuesta que ya se envió.
 */
export function eliminarRespaldo(respaldo: RespaldoDb): void {
  try {
    fs.rmSync(path.dirname(respaldo.ruta), { recursive: true, force: true });
  } catch (error) {
    console.error("[respaldo] No se pudo eliminar el archivo temporal:", error);
  }
}
