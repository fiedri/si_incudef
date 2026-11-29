import { db as defaultDb } from "..";
import { eq } from "drizzle-orm";
import * as schema from "../schemas";

export async function getAllDisciplines(db = defaultDb) {
  return await db
    .select({ id: schema.disciplina.id, nombre: schema.disciplina.nombre })
    .from(schema.disciplina)
    .orderBy(schema.disciplina.nombre);
}

export async function getDisciplinesByCultor(idCultor: number, db = defaultDb) {
  return await db
    .select({ id: schema.disciplina.id, nombre: schema.disciplina.nombre })
    .from(schema.cultorDisciplina)
    .innerJoin(
      schema.disciplina,
      eq(schema.disciplina.id, schema.cultorDisciplina.idDisciplina)
    )
    .where(eq(schema.cultorDisciplina.idCultor, idCultor))
    .orderBy(schema.disciplina.nombre);
}

export async function setCultorDisciplinas(
  idCultor: number,
  idsDisciplina: number[],
  db = defaultDb,
) {
  const ids = [...new Set(idsDisciplina)];

  db.transaction((tx) => {
    tx.delete(schema.cultorDisciplina)
      .where(eq(schema.cultorDisciplina.idCultor, idCultor))
      .run();

    if (ids.length === 0) return;

    tx.insert(schema.cultorDisciplina)
      .values(ids.map((id) => ({ idCultor, idDisciplina: id })))
      .run();
  });

  return await getDisciplinesByCultor(idCultor, db);
}
