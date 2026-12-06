import { db as defaultDb } from "..";
import { and, asc, desc, eq, gte, isNotNull, like, lte, or, sql } from "drizzle-orm";
import * as schema from "../schemas";
import type {
  BitacoraAccion,
  BitacoraModulo,
  BitacoraResultado,
} from "$lib/types/bitacora";

export type RegistrarBitacoraEntrada = {
  fechaHora?: number;
  usuarioId?: number | null;
  modulo: BitacoraModulo;
  accion: BitacoraAccion;
  descripcion: string;
  entidad?: string | null;
  entidadId?: number | null;
  resultado?: BitacoraResultado;
  metadata?: string | null;
};

export type ListarBitacoraParams = {
  q?: string;
  modulo?: BitacoraModulo | null;
  resultado?: BitacoraResultado | null;
  desde?: number | null;
  hasta?: number | null;
  page?: number;
  pageSize?: number | null;
};

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

function likeContains(column: unknown, value: string) {
  const pattern = `%${escapeLike(value)}%`;
  return sql`${column} like ${pattern} escape '\\'`;
}

function fechaInicioDia(fecha: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  const ts = Math.floor(new Date(`${fecha}T00:00:00`).getTime() / 1000);
  return Number.isFinite(ts) ? ts : null;
}

function fechaFinDia(fecha: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  const ts = Math.floor(new Date(`${fecha}T23:59:59`).getTime() / 1000);
  return Number.isFinite(ts) ? ts : null;
}

export async function registrarBitacora(
  entrada: RegistrarBitacoraEntrada,
  db = defaultDb,
) {
  const [fila] = await db
    .insert(schema.bitacora)
    .values({
      ...(entrada.fechaHora !== undefined ? { fechaHora: entrada.fechaHora } : {}),
      usuarioId: entrada.usuarioId ?? null,
      modulo: entrada.modulo,
      accion: entrada.accion,
      descripcion: entrada.descripcion,
      entidad: entrada.entidad ?? null,
      entidadId: entrada.entidadId ?? null,
      resultado: entrada.resultado ?? "exito",
      metadata: entrada.metadata ?? null,
    })
    .returning();

  return fila ?? null;
}

export async function listarBitacora(
  {
    q = "",
    modulo = null,
    resultado = null,
    desde = null,
    hasta = null,
    page = 1,
    pageSize = 25,
  }: ListarBitacoraParams = {},
  db = defaultDb,
) {
  const termino = q.trim();
  const condiciones = [];

  if (termino.length > 0) {
    const patron = `%${termino}%`;
    condiciones.push(
      or(
        like(schema.bitacora.descripcion, patron),
        like(schema.bitacora.accion, patron),
        like(schema.usuarios.username, patron),
      ),
    );
  }

  if (modulo) condiciones.push(eq(schema.bitacora.modulo, modulo));
  if (resultado) condiciones.push(eq(schema.bitacora.resultado, resultado));
  if (desde !== null) condiciones.push(gte(schema.bitacora.fechaHora, desde));
  if (hasta !== null) condiciones.push(lte(schema.bitacora.fechaHora, hasta));

  const where = condiciones.length > 0 ? and(...condiciones) : undefined;

  const [resumen] = await db
    .select({ total: sql<number>`count(*)` })
    .from(schema.bitacora)
    .leftJoin(schema.usuarios, eq(schema.usuarios.id, schema.bitacora.usuarioId))
    .where(where);

  const total = Number(resumen?.total ?? 0);
  const sinPaginacion = pageSize === null;
  const tamanoPagina = sinPaginacion ? total : pageSize > 0 ? pageSize : 25;
  const totalPaginas = sinPaginacion
    ? 1
    : Math.max(1, Math.ceil(total / tamanoPagina));
  const pagina = sinPaginacion
    ? 1
    : Math.min(Math.max(1, page), totalPaginas);

  const consulta = db
    .select({
      id: schema.bitacora.id,
      fechaHora: schema.bitacora.fechaHora,
      usuarioId: schema.bitacora.usuarioId,
      usuarioNombre: schema.usuarios.username,
      usuarioRol: schema.usuarios.rol,
      modulo: schema.bitacora.modulo,
      accion: schema.bitacora.accion,
      descripcion: schema.bitacora.descripcion,
      entidad: schema.bitacora.entidad,
      entidadId: schema.bitacora.entidadId,
      resultado: schema.bitacora.resultado,
      metadata: schema.bitacora.metadata,
    })
    .from(schema.bitacora)
    .leftJoin(schema.usuarios, eq(schema.usuarios.id, schema.bitacora.usuarioId))
    .where(where)
    .orderBy(desc(schema.bitacora.fechaHora), desc(schema.bitacora.id));

  const eventos = sinPaginacion
    ? await consulta
    : await consulta
        .limit(tamanoPagina)
        .offset((pagina - 1) * tamanoPagina);

  return {
    eventos,
    total,
    pagina,
    totalPaginas,
  };
}

export async function contarBitacora(db = defaultDb) {
  const [fila] = await db
    .select({ total: sql<number>`count(*)` })
    .from(schema.bitacora);

  return Number(fila?.total ?? 0);
}

export type ListarBitacoraPaginadoParams = {
  q?: string;
  modulo?: string | null;
  resultado?: string | null;
  desde?: string | null;
  hasta?: string | null;
  sort?: string;
  dir?: "asc" | "desc";
  start?: number;
  length?: number;
};

export async function listarBitacoraPaginado(
  {
    q = "",
    modulo = null,
    resultado = null,
    desde = null,
    hasta = null,
    sort = "fechaHora",
    dir = "desc",
    start = 0,
    length = 10,
  }: ListarBitacoraPaginadoParams = {},
  db = defaultDb,
) {
  const condiciones = [];
  const termino = q.trim();

  if (termino) {
    condiciones.push(
      or(
        likeContains(schema.usuarios.username, termino),
        likeContains(schema.bitacora.modulo, termino),
        likeContains(schema.bitacora.accion, termino),
        likeContains(schema.bitacora.resultado, termino),
        likeContains(schema.bitacora.descripcion, termino),
        likeContains(schema.bitacora.entidad, termino),
      ),
    );
  }

  if (modulo) condiciones.push(eq(schema.bitacora.modulo, modulo as BitacoraModulo));
  if (resultado) condiciones.push(eq(schema.bitacora.resultado, resultado as BitacoraResultado));

  const desdeTs = desde ? fechaInicioDia(desde) : null;
  const hastaTs = hasta ? fechaFinDia(hasta) : null;
  if (desdeTs !== null) condiciones.push(gte(schema.bitacora.fechaHora, desdeTs));
  if (hastaTs !== null) condiciones.push(lte(schema.bitacora.fechaHora, hastaTs));

  const where = condiciones.length > 0 ? and(...condiciones) : undefined;

  const [totalRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(schema.bitacora);

  const [filteredRow] = await db
    .select({ filtered: sql<number>`count(*)` })
    .from(schema.bitacora)
    .leftJoin(schema.usuarios, eq(schema.usuarios.id, schema.bitacora.usuarioId))
    .where(where);

  const total = Number(totalRow?.total ?? 0);
  const filtered = Number(filteredRow?.filtered ?? 0);

  const dirFn = dir === "desc" ? desc : asc;
  let orderBy;
  switch (sort) {
    case "usuario":
      orderBy = [dirFn(schema.usuarios.username), desc(schema.bitacora.fechaHora), desc(schema.bitacora.id)];
      break;
    case "modulo":
      orderBy = [dirFn(schema.bitacora.modulo), desc(schema.bitacora.fechaHora), desc(schema.bitacora.id)];
      break;
    case "accion":
      orderBy = [dirFn(schema.bitacora.accion), desc(schema.bitacora.fechaHora), desc(schema.bitacora.id)];
      break;
    case "resultado":
      orderBy = [dirFn(schema.bitacora.resultado), desc(schema.bitacora.fechaHora), desc(schema.bitacora.id)];
      break;
    case "fechaHora":
    default:
      orderBy = [dirFn(schema.bitacora.fechaHora), dirFn(schema.bitacora.id)];
      break;
  }

  const filas = await db
    .select({
      id: schema.bitacora.id,
      fechaHora: schema.bitacora.fechaHora,
      usuarioId: schema.bitacora.usuarioId,
      usuarioNombre: schema.usuarios.username,
      usuarioRol: schema.usuarios.rol,
      modulo: schema.bitacora.modulo,
      accion: schema.bitacora.accion,
      descripcion: schema.bitacora.descripcion,
      entidad: schema.bitacora.entidad,
      entidadId: schema.bitacora.entidadId,
      resultado: schema.bitacora.resultado,
      metadata: schema.bitacora.metadata,
    })
    .from(schema.bitacora)
    .leftJoin(schema.usuarios, eq(schema.usuarios.id, schema.bitacora.usuarioId))
    .where(where)
    .orderBy(...orderBy)
    .limit(length)
    .offset(start);

  return {
    total,
    filtered,
    rows: filas,
  };
}

export async function obtenerResumenBitacora(db = defaultDb) {
  const inicioHoy = Math.floor(new Date(new Date().setHours(0, 0, 0, 0)).getTime() / 1000);

  const [totales] = await db
    .select({
      total: sql<number>`count(*)`,
      hoy: sql<number>`coalesce(sum(case when ${schema.bitacora.fechaHora} >= ${inicioHoy} then 1 else 0 end), 0)`,
      fallos: sql<number>`coalesce(sum(case when ${schema.bitacora.resultado} = 'fallo' then 1 else 0 end), 0)`,
    })
    .from(schema.bitacora);

  const [usuarios] = await db
    .select({
      usuariosAuditados: sql<number>`count(distinct ${schema.bitacora.usuarioId})`,
    })
    .from(schema.bitacora)
    .where(isNotNull(schema.bitacora.usuarioId));

  return {
    total: Number(totales?.total ?? 0),
    hoy: Number(totales?.hoy ?? 0),
    usuariosAuditados: Number(usuarios?.usuariosAuditados ?? 0),
    fallos: Number(totales?.fallos ?? 0),
  };
}
