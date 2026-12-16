import fs from "node:fs";
import path from "node:path";
import { DB_PATH } from "$lib/server/db";

/**
 * La época de sesión vive fuera de la base de datos para que una restauración
 * pueda invalidar los tokens emitidos antes del reemplazo sin depender del
 * contenido restaurado.
 */
export function rutaEpocaSesion(dbPath: string = DB_PATH): string {
  return path.join(path.dirname(dbPath), ".session-epoch");
}

function normalizar(valor: string): number {
  const numero = Number.parseInt(valor.trim(), 10);
  return Number.isFinite(numero) && numero >= 0 ? numero : 0;
}

export function readSessionEpoch(dbPath: string = DB_PATH): number {
  try {
    return normalizar(fs.readFileSync(rutaEpocaSesion(dbPath), "utf-8"));
  } catch {
    return 0;
  }
}

export function incrementSessionEpoch(dbPath: string = DB_PATH): number {
  const siguiente = readSessionEpoch(dbPath) + 1;
  fs.mkdirSync(path.dirname(rutaEpocaSesion(dbPath)), { recursive: true });
  fs.writeFileSync(rutaEpocaSesion(dbPath), String(siguiente));
  return siguiente;
}
