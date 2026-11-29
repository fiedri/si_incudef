import { db as defaultDb } from "..";
import { and, eq, sql } from "drizzle-orm";
import * as schema from "../schemas";
import type { role } from "$lib/server/auth/guards";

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

export async function updatePassword(id:number, hash: string) {
  return await defaultDb
    .update(schema.usuarios)
    .set({ passwordHash: hash, mustChangePassword: false }).where(eq(schema.usuarios.id, id));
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
