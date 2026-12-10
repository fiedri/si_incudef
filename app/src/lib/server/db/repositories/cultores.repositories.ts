import { db as defaultDb } from "..";
import { and, asc, desc, eq, exists, inArray, or, sql } from "drizzle-orm";
import * as schema from "../schemas";

export async function getAllCultores(db = defaultDb) {
  const cultores = await db
    .select({
      id: schema.cultor.id,
      tipoCedula: schema.cultor.tipoCedula,
      cedula: schema.cultor.cedula,
      nombres: schema.cultor.nombres,
      apellidos: schema.cultor.apellidos,
      sexo: schema.cultor.sexo,
      fechaNacimiento: schema.cultor.fechaNacimiento,
      lugarNacimiento: schema.cultor.lugarNacimiento,
      direccion: schema.cultor.direccion,
      parroquiaId: schema.cultor.parroquiaId,
      telefono: schema.cultor.telefono,
      email: schema.cultor.email,
      carnetPatria: schema.cultor.carnetPatria,
      trayectoria: schema.cultor.trayectoria,
      observaciones: schema.cultor.observaciones,
      estadoCultor: schema.cultor.estadoCultor,
      createdAt: schema.cultor.createdAt,
      updatedAt: schema.cultor.updatedAt,
      createdBy: schema.cultor.createdBy,
      estado: schema.estado.nombre,
      municipio: schema.municipio.nombre,
      parroquia: schema.parroquia.nombre,
    })
    .from(schema.cultor)
    .innerJoin(schema.parroquia, eq(schema.parroquia.id, schema.cultor.parroquiaId))
    .innerJoin(schema.municipio, eq(schema.municipio.id, schema.parroquia.municipioId))
    .innerJoin(schema.estado, eq(schema.estado.id, schema.municipio.estadoId))
    .orderBy(schema.cultor.apellidos, schema.cultor.nombres);

  const filasDisciplinas = await db
    .select({
      idCultor: schema.cultorDisciplina.idCultor,
      nombre: schema.disciplina.nombre,
    })
    .from(schema.cultorDisciplina)
    .innerJoin(
      schema.disciplina,
      eq(schema.disciplina.id, schema.cultorDisciplina.idDisciplina)
    )
    .orderBy(schema.disciplina.nombre);

  const disciplinasPorCultor = new Map<number, string[]>();
  for (const fila of filasDisciplinas) {
    const lista = disciplinasPorCultor.get(fila.idCultor) ?? [];
    lista.push(fila.nombre);
    disciplinasPorCultor.set(fila.idCultor, lista);
  }

  return cultores.map((cultor) => ({
    ...cultor,
    disciplinas: disciplinasPorCultor.get(cultor.id) ?? [],
  }));
}

export async function getAllDisciplines(db = defaultDb) {
  return await db
    .select({ id: schema.disciplina.id, nombre: schema.disciplina.nombre })
    .from(schema.disciplina)
    .orderBy(schema.disciplina.nombre);
}

export async function createDiscipline(nombre: string, db = defaultDb) {
  const [disciplina] = await db
    .insert(schema.disciplina)
    .values({ nombre })
    .returning({ id: schema.disciplina.id, nombre: schema.disciplina.nombre });

  return disciplina ?? null;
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

export type NewCultor = typeof schema.cultor.$inferInsert;

export type UpdateCultorValues = Omit<
  NewCultor,
  "createdBy" | "createdAt" | "updatedAt"
>;

export function createCultor(
  datos: NewCultor,
  idsDisciplina: number[],
  db = defaultDb,
) {
  const ids = [...new Set(idsDisciplina)];

  return db.transaction((tx) => {
    const creado = tx
      .insert(schema.cultor)
      .values(datos)
      .returning({
        id: schema.cultor.id,
        nombres: schema.cultor.nombres,
        apellidos: schema.cultor.apellidos,
      })
      .get();

    if (!creado) {
      throw new Error("No se pudo registrar el cultor.");
    }

    if (ids.length > 0) {
      tx.insert(schema.cultorDisciplina)
        .values(ids.map((id) => ({ idCultor: creado.id, idDisciplina: id })))
        .run();
    }

    return creado;
  });
}

export function updateCultor(
  id: number,
  datos: UpdateCultorValues,
  idsDisciplina: number[],
  db = defaultDb,
) {
  const ids = [...new Set(idsDisciplina)];

  return db.transaction((tx) => {
    const actualizado = tx
      .update(schema.cultor)
      .set({ ...datos, updatedAt: Math.floor(Date.now() / 1000) })
      .where(eq(schema.cultor.id, id))
      .returning({
        id: schema.cultor.id,
        nombres: schema.cultor.nombres,
        apellidos: schema.cultor.apellidos,
      })
      .get();

    if (!actualizado) return null;

    tx.delete(schema.cultorDisciplina)
      .where(eq(schema.cultorDisciplina.idCultor, id))
      .run();

    if (ids.length > 0) {
      tx.insert(schema.cultorDisciplina)
        .values(ids.map((idDisciplina) => ({ idCultor: id, idDisciplina })))
        .run();
    }

    return actualizado;
  });
}

export async function getCultorResumenById(id: number, db = defaultDb) {
  const [cultor] = await db
    .select({
      id: schema.cultor.id,
      tipoCedula: schema.cultor.tipoCedula,
      cedula: schema.cultor.cedula,
      nombres: schema.cultor.nombres,
      apellidos: schema.cultor.apellidos,
      sexo: schema.cultor.sexo,
      fechaNacimiento: schema.cultor.fechaNacimiento,
      lugarNacimiento: schema.cultor.lugarNacimiento,
      direccion: schema.cultor.direccion,
      parroquiaId: schema.cultor.parroquiaId,
      telefono: schema.cultor.telefono,
      email: schema.cultor.email,
      carnetPatria: schema.cultor.carnetPatria,
      trayectoria: schema.cultor.trayectoria,
      estadoCultor: schema.cultor.estadoCultor,
      observaciones: schema.cultor.observaciones,
    })
    .from(schema.cultor)
    .where(eq(schema.cultor.id, id));

  return cultor ?? null;
}

export async function findCultorByCedula(
  tipoCedula: "V" | "E",
  cedula: string,
  db = defaultDb,
) {
  const [cultor] = await db
    .select({
      id: schema.cultor.id,
      tipoCedula: schema.cultor.tipoCedula,
      cedula: schema.cultor.cedula,
      nombres: schema.cultor.nombres,
      apellidos: schema.cultor.apellidos,
      sexo: schema.cultor.sexo,
      fechaNacimiento: schema.cultor.fechaNacimiento,
      lugarNacimiento: schema.cultor.lugarNacimiento,
      direccion: schema.cultor.direccion,
      parroquiaId: schema.cultor.parroquiaId,
      telefono: schema.cultor.telefono,
      email: schema.cultor.email,
      carnetPatria: schema.cultor.carnetPatria,
      trayectoria: schema.cultor.trayectoria,
      estadoCultor: schema.cultor.estadoCultor,
      observaciones: schema.cultor.observaciones,
    })
    .from(schema.cultor)
    .where(
      and(
        eq(schema.cultor.tipoCedula, tipoCedula),
        eq(schema.cultor.cedula, cedula),
      ),
    );

  return cultor ?? null;
}

export async function deleteCultorById(id: number, db = defaultDb) {
  return await db
    .delete(schema.cultor)
    .where(eq(schema.cultor.id, id))
    .returning({ id: schema.cultor.id });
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


export type ListarCultoresPaginadoParams = {
  q?: string;
  estadoCultor?: string;
  disciplinaId?: number | null;
  estadoId?: number | null;
  municipioId?: number | null;
  parroquiaId?: number | null;
  sort?: string;
  dir?: "asc" | "desc";
  start?: number;
  length?: number;
};

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

function likeContains(column: unknown, value: string) {
  const pattern = `%${escapeLike(value)}%`;
  return sql`${column} like ${pattern} escape '\\'`;
}

export async function listarCultoresPaginado(
  {
    q = "",
    estadoCultor = "",
    disciplinaId = null,
    estadoId = null,
    municipioId = null,
    parroquiaId = null,
    sort = "nombres",
    dir = "asc",
    start = 0,
    length = 10,
  }: ListarCultoresPaginadoParams = {},
  db = defaultDb,
) {
  const condiciones = [];

  const termino = q.trim();
  if (termino) {
    const disciplinaExiste = exists(
      db
        .select({ uno: sql<number>`1` })
        .from(schema.cultorDisciplina)
        .innerJoin(
          schema.disciplina,
          eq(schema.disciplina.id, schema.cultorDisciplina.idDisciplina),
        )
        .where(
          and(
            eq(schema.cultorDisciplina.idCultor, schema.cultor.id),
            likeContains(schema.disciplina.nombre, termino),
          ),
        ),
    );

    condiciones.push(
      or(
        likeContains(schema.cultor.nombres, termino),
        likeContains(schema.cultor.apellidos, termino),
        likeContains(schema.cultor.cedula, termino),
        likeContains(schema.cultor.telefono, termino),
        likeContains(schema.cultor.email, termino),
        likeContains(schema.cultor.lugarNacimiento, termino),
        likeContains(schema.cultor.direccion, termino),
        likeContains(schema.estado.nombre, termino),
        likeContains(schema.municipio.nombre, termino),
        likeContains(schema.parroquia.nombre, termino),
        disciplinaExiste,
      ),
    );
  }

  if (estadoCultor) {
    condiciones.push(eq(schema.cultor.estadoCultor, estadoCultor as any));
  }

  if (disciplinaId !== null) {
    condiciones.push(
      exists(
        db
          .select({ uno: sql<number>`1` })
          .from(schema.cultorDisciplina)
          .where(
            and(
              eq(schema.cultorDisciplina.idCultor, schema.cultor.id),
              eq(schema.cultorDisciplina.idDisciplina, disciplinaId),
            ),
          ),
      ),
    );
  }

  if (parroquiaId !== null) {
    condiciones.push(eq(schema.cultor.parroquiaId, parroquiaId));
  } else if (municipioId !== null) {
    condiciones.push(eq(schema.parroquia.municipioId, municipioId));
  } else if (estadoId !== null) {
    condiciones.push(eq(schema.municipio.estadoId, estadoId));
  }

  const where = condiciones.length > 0 ? and(...condiciones) : undefined;

  const [totalRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(schema.cultor);

  const [filteredRow] = await db
    .select({ filtered: sql<number>`count(*)` })
    .from(schema.cultor)
    .innerJoin(schema.parroquia, eq(schema.parroquia.id, schema.cultor.parroquiaId))
    .innerJoin(schema.municipio, eq(schema.municipio.id, schema.parroquia.municipioId))
    .innerJoin(schema.estado, eq(schema.estado.id, schema.municipio.estadoId))
    .where(where);

  const total = Number(totalRow?.total ?? 0);
  const filtered = Number(filteredRow?.filtered ?? 0);

  const dirFn = dir === "desc" ? desc : asc;
  let orderBy;
  switch (sort) {
    case "cedula":
      orderBy = [dirFn(schema.cultor.cedula), asc(schema.cultor.apellidos), asc(schema.cultor.nombres)];
      break;
    case "sexo":
      orderBy = [dirFn(schema.cultor.sexo), asc(schema.cultor.apellidos), asc(schema.cultor.nombres)];
      break;
    case "edad":
      // Mayor edad = fecha de nacimiento más antigua.
      orderBy = [
        dir === "desc" ? asc(schema.cultor.fechaNacimiento) : desc(schema.cultor.fechaNacimiento),
        asc(schema.cultor.apellidos),
        asc(schema.cultor.nombres),
      ];
      break;
    case "estado":
      orderBy = [dirFn(schema.estado.nombre), asc(schema.cultor.apellidos), asc(schema.cultor.nombres)];
      break;
    case "municipio":
      orderBy = [dirFn(schema.municipio.nombre), asc(schema.cultor.apellidos), asc(schema.cultor.nombres)];
      break;
    case "parroquia":
      orderBy = [dirFn(schema.parroquia.nombre), asc(schema.cultor.apellidos), asc(schema.cultor.nombres)];
      break;
    case "estatus":
      orderBy = [dirFn(schema.cultor.estadoCultor), asc(schema.cultor.apellidos), asc(schema.cultor.nombres)];
      break;
    case "nombres":
    default:
      orderBy = [dirFn(schema.cultor.apellidos), dirFn(schema.cultor.nombres)];
      break;
  }

  const filas = await db
    .select({
      id: schema.cultor.id,
      tipoCedula: schema.cultor.tipoCedula,
      cedula: schema.cultor.cedula,
      nombres: schema.cultor.nombres,
      apellidos: schema.cultor.apellidos,
      sexo: schema.cultor.sexo,
      fechaNacimiento: schema.cultor.fechaNacimiento,
      lugarNacimiento: schema.cultor.lugarNacimiento,
      direccion: schema.cultor.direccion,
      parroquiaId: schema.cultor.parroquiaId,
      telefono: schema.cultor.telefono,
      email: schema.cultor.email,
      carnetPatria: schema.cultor.carnetPatria,
      trayectoria: schema.cultor.trayectoria,
      observaciones: schema.cultor.observaciones,
      estadoCultor: schema.cultor.estadoCultor,
      createdAt: schema.cultor.createdAt,
      updatedAt: schema.cultor.updatedAt,
      createdBy: schema.cultor.createdBy,
      estado: schema.estado.nombre,
      municipio: schema.municipio.nombre,
      parroquia: schema.parroquia.nombre,
    })
    .from(schema.cultor)
    .innerJoin(schema.parroquia, eq(schema.parroquia.id, schema.cultor.parroquiaId))
    .innerJoin(schema.municipio, eq(schema.municipio.id, schema.parroquia.municipioId))
    .innerJoin(schema.estado, eq(schema.estado.id, schema.municipio.estadoId))
    .where(where)
    .orderBy(...orderBy)
    .limit(length)
    .offset(start);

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

  return {
    total,
    filtered,
    rows: filas.map((fila) => ({
      ...fila,
      disciplinas: disciplinasPorCultor.get(fila.id) ?? [],
    })),
  };
}

export async function obtenerResumenCultores(db = defaultDb) {
  const [resumen] = await db
    .select({
      total: sql<number>`count(*)`,
      activos: sql<number>`coalesce(sum(case when ${schema.cultor.estadoCultor} = 'activo' then 1 else 0 end), 0)`,
      inactivos: sql<number>`coalesce(sum(case when ${schema.cultor.estadoCultor} = 'inactivo' then 1 else 0 end), 0)`,
      fallecidos: sql<number>`coalesce(sum(case when ${schema.cultor.estadoCultor} = 'fallecido' then 1 else 0 end), 0)`,
    })
    .from(schema.cultor);

  return {
    total: Number(resumen?.total ?? 0),
    activos: Number(resumen?.activos ?? 0),
    inactivos: Number(resumen?.inactivos ?? 0),
    fallecidos: Number(resumen?.fallecidos ?? 0),
  };
}
