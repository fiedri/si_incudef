import { db as defaultDb } from "..";
import { and, asc, desc, eq, like, or, sql } from "drizzle-orm";
import * as schema from "../schemas";
import type { role } from "$lib/server/auth/guards";

export const MAX_INTENTOS_FALLIDOS = 5;
export const DURACION_BLOQUEO_MINUTOS = 15;
export const DURACION_BLOQUEO_SEGUNDOS = DURACION_BLOQUEO_MINUTOS * 60;

export type EstadoIntentosLogin = {
  intentosFallidos: number;
  bloqueadoHasta: number | null;
};

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

function likeContains(column: unknown, value: string) {
  const pattern = `%${escapeLike(value)}%`;
  return sql`${column} like ${pattern} escape '\\'`;
}

export async function findUserByUsername(username: string, db = defaultDb) {
  const [user] = await db
    .select()
    .from(schema.usuarios)
    .where(eq(schema.usuarios.username, username));
  return user ?? null;
}

export async function findUserById(id: number, db = defaultDb) {
  const [user] = await db
    .select()
    .from(schema.usuarios)
    .where(eq(schema.usuarios.id, id));
  return user ?? null;
}

export function minutosRestantesBloqueo(
  bloqueadoHasta: number | null,
  ahora = Math.floor(Date.now() / 1000),
): number {
  if (bloqueadoHasta === null || bloqueadoHasta <= ahora) return 0;
  return Math.max(1, Math.ceil((bloqueadoHasta - ahora) / 60));
}

/**
 * Incrementa los intentos fallidos y aplica el bloqueo en una sola sentencia.
 * Un bloqueo vencido reinicia el contador antes de sumar el intento actual.
 */
export async function registrarIntentoFallido(
  id: number,
  ahora = Math.floor(Date.now() / 1000),
  db = defaultDb,
): Promise<EstadoIntentosLogin> {
  const filas = db.all<{ intentos_fallidos: number; bloqueado_hasta: number | null }>(sql`
    UPDATE usuarios
    SET
      intentos_fallidos = CASE
        WHEN bloqueado_hasta IS NOT NULL AND bloqueado_hasta <= ${ahora} THEN 1
        ELSE intentos_fallidos + 1
      END,
      bloqueado_hasta = CASE
        WHEN (
          CASE
            WHEN bloqueado_hasta IS NOT NULL AND bloqueado_hasta <= ${ahora} THEN 1
            ELSE intentos_fallidos + 1
          END
        ) >= ${MAX_INTENTOS_FALLIDOS}
        THEN ${ahora + DURACION_BLOQUEO_SEGUNDOS}
        ELSE NULL
      END
    WHERE id = ${id}
    RETURNING intentos_fallidos, bloqueado_hasta
  `);

  const fila = filas[0];
  return {
    intentosFallidos: Number(fila?.intentos_fallidos ?? 0),
    bloqueadoHasta:
      fila?.bloqueado_hasta === null || fila?.bloqueado_hasta === undefined
        ? null
        : Number(fila.bloqueado_hasta),
  };
}

export async function resetIntentosLogin(id: number, db = defaultDb) {
  return await db
    .update(schema.usuarios)
    .set({ intentosFallidos: 0, bloqueadoHasta: null })
    .where(eq(schema.usuarios.id, id));
}

export async function createUser(
  username: string,
  passwordHash: string,
  role: role,
  db = defaultDb,
) {
  return await db
    .insert(schema.usuarios)
    .values({ username, passwordHash, rol: role })
    .returning();
}

export async function countAdmins(db = defaultDb) {
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(schema.usuarios)
    .where(and(eq(schema.usuarios.rol, "administrador"), eq(schema.usuarios.estado, true)));
  return Number(row?.count ?? 0);
}

export async function getAllUsers(db = defaultDb) {
  return await db
    .select({
      id: schema.usuarios.id,
      "Nombre de usuario": schema.usuarios.username,
      Role: schema.usuarios.rol,
      Estado: schema.usuarios.estado,
    })
    .from(schema.usuarios);
}

export type ListarUsuariosPaginadoParams = {
  q?: string;
  sort?: string;
  dir?: "asc" | "desc";
  start?: number;
  length?: number;
};

export async function listarUsuariosPaginado(
  {
    q = "",
    sort = "usuario",
    dir = "asc",
    start = 0,
    length = 10,
  }: ListarUsuariosPaginadoParams = {},
  db = defaultDb,
) {
  const condiciones = [];
  const termino = q.trim();

  if (termino) {
    condiciones.push(
      or(
        likeContains(schema.usuarios.username, termino),
        likeContains(schema.usuarios.rol, termino),
      ),
    );
  }

  const where = condiciones.length > 0 ? and(...condiciones) : undefined;

  const [totalRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(schema.usuarios);

  const [filteredRow] = await db
    .select({ filtered: sql<number>`count(*)` })
    .from(schema.usuarios)
    .where(where);

  const total = Number(totalRow?.total ?? 0);
  const filtered = Number(filteredRow?.filtered ?? 0);

  const dirFn = dir === "desc" ? desc : asc;
  let orderBy;
  switch (sort) {
    case "rol":
      orderBy = [dirFn(schema.usuarios.rol), asc(schema.usuarios.username), asc(schema.usuarios.id)];
      break;
    case "estado":
      orderBy = [dirFn(schema.usuarios.estado), asc(schema.usuarios.username), asc(schema.usuarios.id)];
      break;
    case "usuario":
    default:
      orderBy = [dirFn(schema.usuarios.username), dirFn(schema.usuarios.id)];
      break;
  }

  const filas = await db
    .select({
      id: schema.usuarios.id,
      username: schema.usuarios.username,
      rol: schema.usuarios.rol,
      estado: schema.usuarios.estado,
      intentosFallidos: schema.usuarios.intentosFallidos,
      bloqueadoHasta: schema.usuarios.bloqueadoHasta,
    })
    .from(schema.usuarios)
    .where(where)
    .orderBy(...orderBy)
    .limit(length)
    .offset(start);

  return { total, filtered, rows: filas };
}

export async function obtenerResumenUsuarios(db = defaultDb) {
  const [fila] = await db
    .select({
      total: sql<number>`count(*)`,
      administradores: sql<number>`coalesce(sum(case when ${schema.usuarios.rol} = 'administrador' then 1 else 0 end), 0)`,
      operadores: sql<number>`coalesce(sum(case when ${schema.usuarios.rol} = 'operador' then 1 else 0 end), 0)`,
      administradoresActivos: sql<number>`coalesce(sum(case when ${schema.usuarios.rol} = 'administrador' and ${schema.usuarios.estado} = 1 then 1 else 0 end), 0)`,
      activos: sql<number>`coalesce(sum(case when ${schema.usuarios.estado} = 1 then 1 else 0 end), 0)`,
      inactivos: sql<number>`coalesce(sum(case when ${schema.usuarios.estado} = 0 then 1 else 0 end), 0)`,
    })
    .from(schema.usuarios);

  return {
    total: Number(fila?.total ?? 0),
    administradores: Number(fila?.administradores ?? 0),
    operadores: Number(fila?.operadores ?? 0),
    administradoresActivos: Number(fila?.administradoresActivos ?? 0),
    activos: Number(fila?.activos ?? 0),
    inactivos: Number(fila?.inactivos ?? 0),
  };
}

export async function updateUser(
  id: number,
  role: role,
  estado: boolean,
  db = defaultDb,
) {
  return await db
    .update(schema.usuarios)
    .set({ rol: role, estado })
    .where(eq(schema.usuarios.id, id))
    .returning({
      id: schema.usuarios.id,
      username: schema.usuarios.username,
      rol: schema.usuarios.rol,
    });
}

export async function updateUserRole(id: number, role: role, db = defaultDb) {
  return await db
    .update(schema.usuarios)
    .set({ rol: role })
    .where(eq(schema.usuarios.id, id))
    .returning({
      id: schema.usuarios.id,
      username: schema.usuarios.username,
      rol: schema.usuarios.rol,
    });
}

export async function deleteUserById(id: number, db = defaultDb) {
  return await db
    .delete(schema.usuarios)
    .where(eq(schema.usuarios.id, id))
    .returning({ id: schema.usuarios.id });
}

export async function updatePassword(id: number, hash: string) {
  return await defaultDb
    .update(schema.usuarios)
    .set({ passwordHash: hash })
    .where(eq(schema.usuarios.id, id));
}

export async function setMustChangePassword(id: number, value: boolean) {
  return await defaultDb
    .update(schema.usuarios)
    .set({ mustChangePassword: value })
    .where(eq(schema.usuarios.id, id));
}

export async function getAllRecoveryQuestions(){
  return await defaultDb.select().from(schema.preguntasRecuperacion)
}

export async function getSecurityQuestionsByUsername(username: string) {
  return await defaultDb
    .select({
      idUsuario: schema.questionAnswer.idUsuario,
      estado: schema.usuarios.estado,
      id: schema.preguntasRecuperacion.id,
      pregunta: schema.preguntasRecuperacion.pregunta,
      placeholder: schema.preguntasRecuperacion.placeholder,
      respuestaHash: schema.questionAnswer.respuestaHash,
    })
    .from(schema.usuarios)
    .innerJoin(
      schema.questionAnswer,
      eq(schema.questionAnswer.idUsuario, schema.usuarios.id),
    )
    .innerJoin(
      schema.preguntasRecuperacion,
      eq(schema.preguntasRecuperacion.id, schema.questionAnswer.idPregunta),
    )
    .where(eq(schema.usuarios.username, username));
}

export async function upsertSecurityAnswers(
  idUsuario: number,
  answers: { idPregunta: number; respuestaHash: string }[],
) {
  for (const { idPregunta, respuestaHash } of answers) {
    await defaultDb
      .insert(schema.questionAnswer)
      .values({ idUsuario, idPregunta, respuestaHash })
      .onConflictDoUpdate({
        target: [schema.questionAnswer.idUsuario, schema.questionAnswer.idPregunta],
        set: { respuestaHash },
      });
  }
}

export async function replaceSecurityAnswers(
  idUsuario: number,
  answers: { idPregunta: number; respuestaHash: string }[],
) {
  await defaultDb
    .delete(schema.questionAnswer)
    .where(eq(schema.questionAnswer.idUsuario, idUsuario));

  if (answers.length > 0) {
    await defaultDb
      .insert(schema.questionAnswer)
      .values(answers.map((answer) => ({ idUsuario, ...answer })));
  }
}
