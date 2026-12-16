import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { DB_PATH } from "./index";
import { crearRespaldoDb, eliminarRespaldo } from "./backup";

export const MAX_BYTES = 128 * 1024 * 1024;

const CABECERA_SQLITE = Buffer.from("SQLite format 3\u0000", "utf8");

const TABLAS_REQUERIDAS = [
  "usuarios",
  "cultor",
  "agrupaciones",
  "bitacora",
  "preguntas_recuperacion",
  "question_answer",
  "__migrations",
];

const COLUMNAS_USUARIOS = ["password_hash", "rol", "estado", "must_change_password"];

export type RestauracionOpciones = {
  dbPath: string;
  dataDir: string;
  baseDir: string;
  backupsDir: string;
  restoreDir: string;
  logsDir: string;
  migrationsDir: string;
  ahora: () => Date;
};

export type ValidacionCandidato = {
  ok: boolean;
  errores: string[];
  advertencias: string[];
  resumen?: {
    bytes: number;
    tablas: number;
    administradoresActivos: number;
    migraciones: number;
  };
};

export type ManifiestoRestauracion = {
  version: 1;
  candidato: string;
  hash: string;
  bytes: number;
  fecha: string;
  usuario: string;
  usuarioId: number;
  respaldoPrevio: string;
  nombreOriginal: string;
};

export type RespaldoGuardado = {
  nombre: string;
  bytes: number;
  modificado: number;
};

export type PrepararDatos = {
  origenRuta: string;
  nombreOriginal: string;
  usuario: { id: number; username: string };
  opciones?: RestauracionOpciones;
};

export type ResultadoPreparacion = {
  manifiesto: ManifiestoRestauracion;
  validacion: ValidacionCandidato;
  respaldoPrevioBytes: number;
};

export type CodigoRestauracion =
  | "CANDIDATO_INVALIDO"
  | "PENDIENTE_EXISTENTE"
  | "RESPALDO_FALLIDO"
  | "PREPARACION_FALLIDA";

export class RestauracionError extends Error {
  constructor(
    public readonly codigo: CodigoRestauracion,
    message: string,
    public readonly errores: string[] = [],
    public readonly advertencias: string[] = [],
  ) {
    super(message);
    this.name = "RestauracionError";
  }
}

function resolverMigracionesDir(): string {
  const candidatos = [
    process.env.MIGRATIONS_DIR,
    path.join(process.cwd(), "drizzle"),
    path.join(process.cwd(), "app", "drizzle"),
    path.join(process.cwd(), "..", "drizzle"),
  ].filter((valor): valor is string => Boolean(valor));

  for (const candidato of candidatos) {
    if (fs.existsSync(candidato)) return candidato;
  }
  return candidatos[0];
}

export function opcionesPorDefecto(dbPath: string = DB_PATH): RestauracionOpciones {
  const dataDir = path.dirname(dbPath);
  const baseDir = path.dirname(dataDir);
  return {
    dbPath,
    dataDir,
    baseDir,
    backupsDir: path.join(baseDir, "backups"),
    restoreDir: path.join(dataDir, "restauracion"),
    logsDir: path.join(baseDir, "logs"),
    migrationsDir: resolverMigracionesDir(),
    ahora: () => new Date(),
  };
}

function asegurarDirectorios(opciones: RestauracionOpciones): void {
  fs.mkdirSync(opciones.restoreDir, { recursive: true });
  fs.mkdirSync(opciones.backupsDir, { recursive: true });
  fs.mkdirSync(opciones.logsDir, { recursive: true });
}

function migracionesLocales(migracionesDir: string): string[] {
  try {
    return fs
      .readdirSync(migracionesDir)
      .filter((nombre) => nombre.endsWith(".sql"))
      .sort();
  } catch {
    return [];
  }
}

export function calcularSha256(ruta: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(ruta)).digest("hex");
}

function leerCabecera(ruta: string): Buffer | null {
  try {
    const fd = fs.openSync(ruta, "r");
    try {
      const buffer = Buffer.alloc(CABECERA_SQLITE.length);
      const leidos = fs.readSync(fd, buffer, 0, buffer.length, 0);
      return leidos === buffer.length ? buffer : null;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

export function validarCandidato(
  ruta: string,
  opciones: RestauracionOpciones = opcionesPorDefecto(),
): ValidacionCandidato {
  const errores: string[] = [];
  const advertencias: string[] = [];

  const finalizar = (): ValidacionCandidato => ({
    ok: errores.length === 0,
    errores,
    advertencias,
  });

  if (path.extname(ruta).toLowerCase() !== ".db") {
    errores.push("El archivo debe tener extensión .db.");
  }

  let bytes = 0;
  try {
    const estado = fs.statSync(ruta);
    if (!estado.isFile()) {
      errores.push("El archivo indicado no es un archivo regular.");
      return finalizar();
    }
    bytes = estado.size;
  } catch {
    errores.push("El archivo indicado no existe.");
    return finalizar();
  }

  if (bytes <= 0) errores.push("El archivo está vacío.");
  if (bytes > MAX_BYTES) errores.push("El archivo supera el límite de 128 MB.");

  const cabecera = leerCabecera(ruta);
  if (!cabecera || !cabecera.equals(CABECERA_SQLITE)) {
    errores.push("El archivo no es una base de datos SQLite válida.");
  }

  if (errores.length > 0) return finalizar();

  let db: Database.Database | null = null;
  try {
    db = new Database(ruta, { readonly: true, fileMustExist: true });

    const integridad = db.pragma("integrity_check", { simple: true }) as string;
    if (integridad !== "ok") {
      errores.push(`La base de datos no pasó integrity_check: ${integridad}`);
    }

    const tablas = new Set(
      (
        db
          .prepare("SELECT name FROM sqlite_master WHERE type='table'")
          .all() as { name: string }[]
      ).map((fila) => String(fila.name)),
    );

    const tablasFaltantes = TABLAS_REQUERIDAS.filter((tabla) => !tablas.has(tabla));
    if (tablasFaltantes.length > 0) {
      errores.push(`Faltan tablas requeridas: ${tablasFaltantes.join(", ")}.`);
    }

    let administradoresActivos = 0;
    if (tablas.has("usuarios")) {
      const columnas = new Set(
        (
          db.prepare("PRAGMA table_info(usuarios)").all() as { name: string }[]
        ).map((fila) => String(fila.name)),
      );
      const columnasFaltantes = COLUMNAS_USUARIOS.filter((columna) => !columnas.has(columna));
      if (columnasFaltantes.length > 0) {
        errores.push(`Faltan columnas en usuarios: ${columnasFaltantes.join(", ")}.`);
      } else {
        const fila = db
          .prepare(
            "SELECT COUNT(*) AS total FROM usuarios WHERE rol = 'administrador' AND estado = 1",
          )
          .get() as { total: number };
        administradoresActivos = Number(fila.total);
        if (administradoresActivos < 1) {
          errores.push("La base no tiene un administrador activo.");
        }
      }
    }

    if (tablas.has("__migrations")) {
      const locales = new Set(migracionesLocales(opciones.migrationsDir));
      const aplicadas = (
        db.prepare("SELECT nombre FROM __migrations").all() as { nombre: string }[]
      ).map((fila) => String(fila.nombre));
      const desconocidas = aplicadas.filter((nombre) => !locales.has(nombre));
      if (desconocidas.length > 0) {
        errores.push(
          `La base tiene migraciones desconocidas para esta versión: ${desconocidas.join(", ")}.`,
        );
      }
    }

    const violaciones = db.pragma("foreign_key_check") as unknown[];
    if (Array.isArray(violaciones) && violaciones.length > 0) {
      advertencias.push(
        `La revisión de llaves foráneas reportó ${violaciones.length} posible(s) inconsistencia(s).`,
      );
    }

    const resumen = {
      bytes,
      tablas: tablas.size,
      administradoresActivos,
      migraciones: tablas.has("__migrations")
        ? (
            db.prepare("SELECT COUNT(*) AS total FROM __migrations").get() as {
              total: number;
            }
          ).total
        : 0,
    };

    return { ...finalizar(), resumen };
  } catch (error) {
    errores.push(
      `No se pudo validar la base de datos: ${
        error instanceof Error ? error.message : "error desconocido"
      }`,
    );
    return finalizar();
  } finally {
    db?.close();
  }
}

export function rutaManifiesto(opciones: RestauracionOpciones = opcionesPorDefecto()): string {
  return path.join(opciones.restoreDir, "pendiente.json");
}

export function hayRestauracionPendiente(
  opciones: RestauracionOpciones = opcionesPorDefecto(),
): boolean {
  return fs.existsSync(rutaManifiesto(opciones));
}

export function leerManifiesto(
  opciones: RestauracionOpciones = opcionesPorDefecto(),
): ManifiestoRestauracion | null {
  try {
    const contenido = fs.readFileSync(rutaManifiesto(opciones), "utf-8");
    return JSON.parse(contenido) as ManifiestoRestauracion;
  } catch {
    return null;
  }
}

export function listarRespaldos(
  opciones: RestauracionOpciones = opcionesPorDefecto(),
): RespaldoGuardado[] {
  try {
    return fs
      .readdirSync(opciones.backupsDir)
      .filter((nombre) => nombre.toLowerCase().endsWith(".db"))
      .filter((nombre) => path.basename(nombre) === nombre)
      .map((nombre) => {
        const ruta = path.join(opciones.backupsDir, nombre);
        const estado = fs.statSync(ruta);
        return {
          nombre,
          bytes: estado.size,
          modificado: Math.floor(estado.mtimeMs),
        };
      })
      .sort((a, b) => b.modificado - a.modificado);
  } catch {
    return [];
  }
}

export function resolverRespaldoGuardado(
  opciones: RestauracionOpciones,
  nombre: string,
): string | null {
  if (!nombre) return null;
  if (path.basename(nombre) !== nombre) return null;
  if (nombre.includes("/") || nombre.includes("\\")) return null;
  if (!nombre.toLowerCase().endsWith(".db")) return null;

  const ruta = path.join(opciones.backupsDir, nombre);
  const relativa = path.relative(opciones.backupsDir, ruta);
  if (relativa.startsWith("..") || path.isAbsolute(relativa)) return null;
  if (!fs.existsSync(ruta) || !fs.statSync(ruta).isFile()) return null;
  return ruta;
}

function marca(fecha: Date): string {
  const dos = (valor: number) => String(valor).padStart(2, "0");
  const tres = (valor: number) => String(valor).padStart(3, "0");
  return (
    `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}` +
    `_${dos(fecha.getHours())}-${dos(fecha.getMinutes())}-${dos(fecha.getSeconds())}` +
    `-${tres(fecha.getMilliseconds())}`
  );
}

function relativa(baseDir: string, ruta: string): string {
  const relativaNormalizada = path.relative(baseDir, ruta);
  return relativaNormalizada.split(path.sep).join("/");
}

function verificarIntegridad(ruta: string): void {
  const db = new Database(ruta, { readonly: true, fileMustExist: true });
  try {
    const integridad = db.pragma("integrity_check", { simple: true }) as string;
    if (integridad !== "ok") {
      throw new RestauracionError(
        "RESPALDO_FALLIDO",
        `El respaldo previo no pasó integrity_check: ${integridad}`,
      );
    }
  } finally {
    db.close();
  }
}

function registrarLog(opciones: RestauracionOpciones, mensaje: string): void {
  try {
    fs.mkdirSync(opciones.logsDir, { recursive: true });
    fs.appendFileSync(
      path.join(opciones.logsDir, "restauracion.log"),
      `[${new Date().toISOString()}] ${mensaje}\n`,
    );
  } catch {
    // El log de archivo es best-effort; nunca debe romper la preparación.
  }
}

export async function prepararRestauracion(
  datos: PrepararDatos,
): Promise<ResultadoPreparacion> {
  const opciones = datos.opciones ?? opcionesPorDefecto();
  const nombreOriginal = path.basename(datos.nombreOriginal || "respaldo.db");

  const validacion = validarCandidato(datos.origenRuta, opciones);
  if (!validacion.ok) {
    throw new RestauracionError(
      "CANDIDATO_INVALIDO",
      "El respaldo no es válido y no se preparó la restauración.",
      validacion.errores,
      validacion.advertencias,
    );
  }

  asegurarDirectorios(opciones);

  if (hayRestauracionPendiente(opciones)) {
    throw new RestauracionError(
      "PENDIENTE_EXISTENTE",
      "Ya existe una restauración pendiente. Ejecute restaurar.bat o limpie la restauración pendiente antes de preparar otra.",
      ["pendiente.json ya existe"],
      validacion.advertencias,
    );
  }

  const fecha = opciones.ahora();
  const sello = marca(fecha);

  // S4: respaldo previo obligatorio de la base viva.
  let respaldoPrevioRelativo = "";
  let respaldoPrevioBytes = 0;
  try {
    const respaldo = await crearRespaldoDb(fecha);
    try {
      respaldoPrevioBytes = respaldo.bytes;
      const destino = path.join(opciones.backupsDir, `pre-restauracion-${sello}.db`);
      fs.copyFileSync(respaldo.ruta, destino);
      verificarIntegridad(destino);
      respaldoPrevioRelativo = relativa(opciones.baseDir, destino);
    } finally {
      eliminarRespaldo(respaldo);
    }
  } catch (error) {
    if (error instanceof RestauracionError) throw error;
    throw new RestauracionError(
      "RESPALDO_FALLIDO",
      "No se pudo crear el respaldo previo a la restauración. No se preparó nada.",
      [error instanceof Error ? error.message : "error desconocido"],
      validacion.advertencias,
    );
  }

  // S5: staging en el mismo volumen que la base + hash + manifiesto atómico.
  const candidatoRuta = path.join(opciones.restoreDir, `candidato-${sello}.db`);
  try {
    fs.copyFileSync(datos.origenRuta, candidatoRuta);
    const hash = calcularSha256(candidatoRuta);
    const bytes = fs.statSync(candidatoRuta).size;

    const manifiesto: ManifiestoRestauracion = {
      version: 1,
      candidato: relativa(opciones.baseDir, candidatoRuta),
      hash,
      bytes,
      fecha: fecha.toISOString(),
      usuario: datos.usuario.username,
      usuarioId: datos.usuario.id,
      respaldoPrevio: respaldoPrevioRelativo,
      nombreOriginal,
    };

    const manifiestoRuta = rutaManifiesto(opciones);
    const temporal = `${manifiestoRuta}.tmp`;
    fs.writeFileSync(temporal, JSON.stringify(manifiesto, null, 2));
    fs.renameSync(temporal, manifiestoRuta);

    registrarLog(
      opciones,
      `preparación ok: candidato=${manifiesto.candidato} hash=${hash} bytes=${bytes} ` +
        `respaldoPrevio=${manifiesto.respaldoPrevio} usuario=${manifiesto.usuario} ` +
        `nombreOriginal=${nombreOriginal} advertencias=${validacion.advertencias.length}`,
    );

    return { manifiesto, validacion, respaldoPrevioBytes };
  } catch (error) {
    try {
      fs.rmSync(candidatoRuta, { force: true });
    } catch {
      // Limpieza best-effort.
    }
    if (error instanceof RestauracionError) throw error;
    throw new RestauracionError(
      "PREPARACION_FALLIDA",
      "No se pudo preparar la restauración.",
      [error instanceof Error ? error.message : "error desconocido"],
      validacion.advertencias,
    );
  }
}
