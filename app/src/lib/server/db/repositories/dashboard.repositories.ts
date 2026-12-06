import { db as defaultDb } from "..";
import { asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import * as schema from "../schemas";
import type {
  DashboardCultorReciente,
  DashboardDisciplinaDestacada,
  DashboardEstadisticas,
} from "$lib/types/dashboard";

const MESES_RECIENTES = 3;
const MAX_RECIENTES = 3;
const MAX_DESTACADAS = 5;

// Corte en segundos unix: ahora menos N meses de calendario, igual criterio que
// usaba el load del dashboard antes de moverlo a SQL.
function segundosCorte(meses: number): number {
  const corte = new Date();
  corte.setMonth(corte.getMonth() - meses);
  return Math.floor(corte.getTime() / 1000);
}

export async function obtenerEstadisticasDashboard(
  db = defaultDb,
): Promise<DashboardEstadisticas> {
  const [cultores, agrupaciones, disciplinas, usuarios] = await Promise.all([
    db.select({ total: sql<number>`count(*)` }).from(schema.cultor),
    db.select({ total: sql<number>`count(*)` }).from(schema.agrupaciones),
    db.select({ total: sql<number>`count(*)` }).from(schema.disciplina),
    db
      .select({ total: sql<number>`count(*)` })
      .from(schema.usuarios)
      .where(eq(schema.usuarios.estado, true)),
  ]);

  return {
    cultores: Number(cultores[0]?.total ?? 0),
    agrupaciones: Number(agrupaciones[0]?.total ?? 0),
    disciplinas: Number(disciplinas[0]?.total ?? 0),
    usuariosActivos: Number(usuarios[0]?.total ?? 0),
  };
}

export async function obtenerCultoresRecientes(
  limite = MAX_RECIENTES,
  meses = MESES_RECIENTES,
  db = defaultDb,
): Promise<DashboardCultorReciente[]> {
  const corte = segundosCorte(meses);

  const filas = await db
    .select({
      id: schema.cultor.id,
      nombres: schema.cultor.nombres,
      apellidos: schema.cultor.apellidos,
      tipoCedula: schema.cultor.tipoCedula,
      cedula: schema.cultor.cedula,
      createdAt: schema.cultor.createdAt,
      estadoCultor: schema.cultor.estadoCultor,
    })
    .from(schema.cultor)
    .where(gte(schema.cultor.createdAt, corte))
    .orderBy(desc(schema.cultor.createdAt), desc(schema.cultor.id))
    .limit(limite);

  const ids = filas.map((fila) => fila.id);
  const disciplinasPorCultor = new Map<number, string[]>();

  if (ids.length > 0) {
    const filasDisciplinas = await db
      .select({
        idCultor: schema.cultorDisciplina.idCultor,
        nombre: schema.disciplina.nombre,
      })
      .from(schema.cultorDisciplina)
      .innerJoin(
        schema.disciplina,
        eq(schema.disciplina.id, schema.cultorDisciplina.idDisciplina),
      )
      .where(inArray(schema.cultorDisciplina.idCultor, ids))
      .orderBy(schema.disciplina.nombre);

    for (const fila of filasDisciplinas) {
      const lista = disciplinasPorCultor.get(fila.idCultor) ?? [];
      lista.push(fila.nombre);
      disciplinasPorCultor.set(fila.idCultor, lista);
    }
  }

  return filas.map((fila) => ({
    ...fila,
    disciplinas: disciplinasPorCultor.get(fila.id) ?? [],
  }));
}

export async function obtenerDisciplinasDestacadas(
  limite = MAX_DESTACADAS,
  db = defaultDb,
): Promise<DashboardDisciplinaDestacada[]> {
  const [totalRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(schema.cultor);
  const totalCultores = Number(totalRow?.total ?? 0);

  const totalPorDisciplina = sql<number>`count(*)`;
  const filas = await db
    .select({
      nombre: schema.disciplina.nombre,
      total: totalPorDisciplina,
    })
    .from(schema.cultorDisciplina)
    .innerJoin(
      schema.disciplina,
      eq(schema.disciplina.id, schema.cultorDisciplina.idDisciplina),
    )
    .groupBy(schema.disciplina.id, schema.disciplina.nombre)
    .orderBy(desc(totalPorDisciplina), asc(schema.disciplina.nombre))
    .limit(limite);

  return filas.map((fila) => {
    const total = Number(fila.total);
    return {
      nombre: fila.nombre,
      total,
      porcentaje:
        totalCultores === 0 ? 0 : Math.round((total / totalCultores) * 100),
    };
  });
}
