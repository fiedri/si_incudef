import { db as defaultDb } from "..";
import { and, asc, desc, eq, exists, inArray, ne, notInArray, or, sql } from "drizzle-orm";
import * as schema from "../schemas";

export async function getAllAgrupaciones(db = defaultDb) {
  const agrupaciones = await db
    .select({
      id: schema.agrupaciones.id,
      nombre: schema.agrupaciones.nombre,
      descripcion: schema.agrupaciones.descripcion,
    })
    .from(schema.agrupaciones)
    .orderBy(schema.agrupaciones.nombre);

  const filasMiembros = await db
    .select({
      idAgrupacion: schema.cultorAgrupacion.idAgrupacion,
      id: schema.cultor.id,
      tipoCedula: schema.cultor.tipoCedula,
      cedula: schema.cultor.cedula,
      nombres: schema.cultor.nombres,
      apellidos: schema.cultor.apellidos,
      estadoCultor: schema.cultor.estadoCultor,
      rol: schema.cultorAgrupacion.rol,
    })
    .from(schema.cultorAgrupacion)
    .innerJoin(
      schema.cultor,
      eq(schema.cultor.id, schema.cultorAgrupacion.idCultor)
    )
    .orderBy(schema.cultor.apellidos, schema.cultor.nombres);

  const miembrosPorAgrupacion = new Map<
    number,
    {
      id: number;
      tipoCedula: "V" | "E";
      cedula: string;
      nombres: string;
      apellidos: string;
      estadoCultor: "activo" | "inactivo" | "fallecido";
      rol: "lider" | "miembro";
    }[]
  >();
  for (const fila of filasMiembros) {
    const lista = miembrosPorAgrupacion.get(fila.idAgrupacion) ?? [];
    lista.push({
      id: fila.id,
      tipoCedula: fila.tipoCedula,
      cedula: fila.cedula,
      nombres: fila.nombres,
      apellidos: fila.apellidos,
      estadoCultor: fila.estadoCultor,
      rol: fila.rol,
    });
    miembrosPorAgrupacion.set(fila.idAgrupacion, lista);
  }

  const filasDisciplinas = await db
    .select({
      idAgrupacion: schema.agrupacionDisciplina.idAgrupacion,
      id: schema.disciplina.id,
      nombre: schema.disciplina.nombre,
    })
    .from(schema.agrupacionDisciplina)
    .innerJoin(
      schema.disciplina,
      eq(schema.disciplina.id, schema.agrupacionDisciplina.idDisciplina)
    )
    .orderBy(schema.disciplina.nombre);

  const disciplinasPorAgrupacion = new Map<
    number,
    { id: number; nombre: string }[]
  >();
  for (const fila of filasDisciplinas) {
    const lista = disciplinasPorAgrupacion.get(fila.idAgrupacion) ?? [];
    lista.push({ id: fila.id, nombre: fila.nombre });
    disciplinasPorAgrupacion.set(fila.idAgrupacion, lista);
  }

  return agrupaciones.map((agrupacion) => {
    const miembros = miembrosPorAgrupacion.get(agrupacion.id) ?? [];
    return {
      ...agrupacion,
      miembros,
      integrantes: miembros.length,
      disciplinas: disciplinasPorAgrupacion.get(agrupacion.id) ?? [],
    };
  });
}

export type NewAgrupacion = typeof schema.agrupaciones.$inferInsert;

export type UpdateAgrupacionValues = Omit<NewAgrupacion, "id">;

export function createAgrupacion(
  datos: NewAgrupacion,
  disciplinaIds: number[],
  db = defaultDb,
) {
  const ids = [...new Set(disciplinaIds)];

  return db.transaction((tx) => {
    if (ids.length > 0) {
      const existentes = tx
        .select({ id: schema.disciplina.id })
        .from(schema.disciplina)
        .where(inArray(schema.disciplina.id, ids))
        .all();

      if (existentes.length !== ids.length) {
        throw new Error("DISCIPLINA_NOT_FOUND");
      }
    }

    const creada = tx
      .insert(schema.agrupaciones)
      .values(datos)
      .returning({
        id: schema.agrupaciones.id,
        nombre: schema.agrupaciones.nombre,
      })
      .get();

    if (!creada) {
      throw new Error("No se pudo guardar la agrupación.");
    }

    if (ids.length > 0) {
      tx.insert(schema.agrupacionDisciplina)
        .values(
          ids.map((idDisciplina) => ({
            idAgrupacion: creada.id,
            idDisciplina,
          })),
        )
        .run();
    }

    return creada;
  });
}

export function updateAgrupacion(
  id: number,
  datos: UpdateAgrupacionValues,
  disciplinaIds: number[],
  db = defaultDb,
) {
  const ids = [...new Set(disciplinaIds)];

  return db.transaction((tx) => {
    const actualizada = tx
      .update(schema.agrupaciones)
      .set(datos)
      .where(eq(schema.agrupaciones.id, id))
      .returning({
        id: schema.agrupaciones.id,
        nombre: schema.agrupaciones.nombre,
      })
      .get();

    if (!actualizada) return null;

    if (ids.length > 0) {
      const existentes = tx
        .select({ id: schema.disciplina.id })
        .from(schema.disciplina)
        .where(inArray(schema.disciplina.id, ids))
        .all();

      if (existentes.length !== ids.length) {
        throw new Error("DISCIPLINA_NOT_FOUND");
      }
    }

    tx.delete(schema.agrupacionDisciplina)
      .where(eq(schema.agrupacionDisciplina.idAgrupacion, id))
      .run();

    if (ids.length > 0) {
      tx.insert(schema.agrupacionDisciplina)
        .values(ids.map((idDisciplina) => ({ idAgrupacion: id, idDisciplina })))
        .run();
    }

    return actualizada;
  });
}

export async function getAgrupacionResumenById(id: number, db = defaultDb) {
  const [agrupacion] = await db
    .select({
      id: schema.agrupaciones.id,
      nombre: schema.agrupaciones.nombre,
      descripcion: schema.agrupaciones.descripcion,
    })
    .from(schema.agrupaciones)
    .where(eq(schema.agrupaciones.id, id));

  return agrupacion ?? null;
}

export async function findAgrupacionByNombre(nombre: string, db = defaultDb) {
  const [agrupacion] = await db
    .select({
      id: schema.agrupaciones.id,
      nombre: schema.agrupaciones.nombre,
      descripcion: schema.agrupaciones.descripcion,
    })
    .from(schema.agrupaciones)
    .where(eq(schema.agrupaciones.nombre, nombre));

  return agrupacion ?? null;
}

export async function getDisciplinasByAgrupacion(
  idAgrupacion: number,
  db = defaultDb,
) {
  return await db
    .select({ id: schema.disciplina.id, nombre: schema.disciplina.nombre })
    .from(schema.agrupacionDisciplina)
    .innerJoin(
      schema.disciplina,
      eq(schema.disciplina.id, schema.agrupacionDisciplina.idDisciplina),
    )
    .where(eq(schema.agrupacionDisciplina.idAgrupacion, idAgrupacion))
    .orderBy(schema.disciplina.nombre);
}

export async function getIntegrantesByAgrupacion(
  idAgrupacion: number,
  db = defaultDb,
) {
  return await db
    .select({
      idCultor: schema.cultorAgrupacion.idCultor,
      rol: schema.cultorAgrupacion.rol,
    })
    .from(schema.cultorAgrupacion)
    .where(eq(schema.cultorAgrupacion.idAgrupacion, idAgrupacion));
}

export async function deleteAgrupacionById(id: number, db = defaultDb) {
  return await db
    .delete(schema.agrupaciones)
    .where(eq(schema.agrupaciones.id, id))
    .returning({ id: schema.agrupaciones.id });
}

export async function getCultoresParaSeleccion(db = defaultDb) {
  return await db
    .select({
      id: schema.cultor.id,
      tipoCedula: schema.cultor.tipoCedula,
      cedula: schema.cultor.cedula,
      nombres: schema.cultor.nombres,
      apellidos: schema.cultor.apellidos,
      estadoCultor: schema.cultor.estadoCultor,
    })
    .from(schema.cultor)
    .where(ne(schema.cultor.estadoCultor, "fallecido"))
    .orderBy(schema.cultor.apellidos, schema.cultor.nombres);
}

export type IntegranteInput = { idCultor: number; rol: "lider" | "miembro" };

export function saveIntegrantes(
  idAgrupacion: number,
  miembros: IntegranteInput[],
  db = defaultDb,
) {
  const agrupacion = db
    .select({ id: schema.agrupaciones.id })
    .from(schema.agrupaciones)
    .where(eq(schema.agrupaciones.id, idAgrupacion))
    .get();

  if (!agrupacion) {
    return { ok: false as const, reason: "not_found" as const };
  }

  const ids = miembros.map((m) => m.idCultor);
  const uniqueIds = new Set(ids);
  if (uniqueIds.size !== ids.length) {
    return { ok: false as const, reason: "duplicate" as const };
  }

  const currentMemberIds = new Set(
    db
      .select({ idCultor: schema.cultorAgrupacion.idCultor })
      .from(schema.cultorAgrupacion)
      .where(eq(schema.cultorAgrupacion.idAgrupacion, idAgrupacion))
      .all()
      .map((row) => row.idCultor),
  );

  if (ids.length > 0) {
    const cultores = db
      .select({ id: schema.cultor.id, estadoCultor: schema.cultor.estadoCultor })
      .from(schema.cultor)
      .where(inArray(schema.cultor.id, ids))
      .all();

    if (cultores.length !== ids.length) {
      return { ok: false as const, reason: "cultor_not_found" as const };
    }

    const hasNewFallecido = cultores.some(
      (c) => c.estadoCultor === "fallecido" && !currentMemberIds.has(c.id),
    );
    if (hasNewFallecido) {
      return { ok: false as const, reason: "cultor_fallecido" as const };
    }
  }

  db.transaction((tx) => {
    if (ids.length === 0) {
      tx.delete(schema.cultorAgrupacion)
        .where(eq(schema.cultorAgrupacion.idAgrupacion, idAgrupacion))
        .run();
    } else {
      tx.delete(schema.cultorAgrupacion)
        .where(
          and(
            eq(schema.cultorAgrupacion.idAgrupacion, idAgrupacion),
            notInArray(schema.cultorAgrupacion.idCultor, ids),
          ),
        )
        .run();

      for (const miembro of miembros) {
        tx.insert(schema.cultorAgrupacion)
          .values({
            idCultor: miembro.idCultor,
            idAgrupacion,
            rol: miembro.rol,
          })
          .onConflictDoUpdate({
            target: [
              schema.cultorAgrupacion.idCultor,
              schema.cultorAgrupacion.idAgrupacion,
            ],
            set: { rol: miembro.rol },
          })
          .run();
      }
    }
  });

  return { ok: true as const };
}

export type MiembroAgrupacion = {
  id: number;
  tipoCedula: "V" | "E";
  cedula: string;
  nombres: string;
  apellidos: string;
  estadoCultor: "activo" | "inactivo" | "fallecido";
  rol: "lider" | "miembro";
};

export type ListarAgrupacionesPaginadoParams = {
  q?: string;
  disciplinaId?: number | null;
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

export async function listarAgrupacionesPaginado(
  {
    q = "",
    disciplinaId = null,
    sort = "nombre",
    dir = "asc",
    start = 0,
    length = 10,
  }: ListarAgrupacionesPaginadoParams = {},
  db = defaultDb,
) {
  const condiciones = [];
  const termino = q.trim();

  if (termino) {
    const disciplinaExiste = exists(
      db
        .select({ uno: sql<number>`1` })
        .from(schema.agrupacionDisciplina)
        .innerJoin(
          schema.disciplina,
          eq(schema.disciplina.id, schema.agrupacionDisciplina.idDisciplina),
        )
        .where(
          and(
            eq(schema.agrupacionDisciplina.idAgrupacion, schema.agrupaciones.id),
            likeContains(schema.disciplina.nombre, termino),
          ),
        ),
    );

    condiciones.push(
      or(
        likeContains(schema.agrupaciones.nombre, termino),
        likeContains(schema.agrupaciones.descripcion, termino),
        disciplinaExiste,
      ),
    );
  }

  if (disciplinaId !== null) {
    condiciones.push(
      exists(
        db
          .select({ uno: sql<number>`1` })
          .from(schema.agrupacionDisciplina)
          .where(
            and(
              eq(schema.agrupacionDisciplina.idAgrupacion, schema.agrupaciones.id),
              eq(schema.agrupacionDisciplina.idDisciplina, disciplinaId),
            ),
          ),
      ),
    );
  }

  const where = condiciones.length > 0 ? and(...condiciones) : undefined;

  const [totalRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(schema.agrupaciones);

  const [filteredRow] = await db
    .select({ filtered: sql<number>`count(*)` })
    .from(schema.agrupaciones)
    .where(where);

  const total = Number(totalRow?.total ?? 0);
  const filtered = Number(filteredRow?.filtered ?? 0);

  const dirFn = dir === "desc" ? desc : asc;
  let orderBy;
  switch (sort) {
    case "integrantes": {
      const integrantesCount = sql<number>`(select count(*) from "cultor_agrupacion" where "cultor_agrupacion"."id_agrupacion" = ${schema.agrupaciones.id})`;
      orderBy = [dirFn(integrantesCount), asc(schema.agrupaciones.nombre)];
      break;
    }
    case "descripcion":
      orderBy = [
        dirFn(schema.agrupaciones.descripcion),
        asc(schema.agrupaciones.nombre),
      ];
      break;
    case "nombre":
    default:
      orderBy = [dirFn(schema.agrupaciones.nombre)];
      break;
  }

  const filas = await db
    .select({
      id: schema.agrupaciones.id,
      nombre: schema.agrupaciones.nombre,
      descripcion: schema.agrupaciones.descripcion,
    })
    .from(schema.agrupaciones)
    .where(where)
    .orderBy(...orderBy)
    .limit(length)
    .offset(start);

  const ids = filas.map((fila) => fila.id);
  const miembrosPorAgrupacion = new Map<number, MiembroAgrupacion[]>();
  const disciplinasPorAgrupacion = new Map<
    number,
    { id: number; nombre: string }[]
  >();

  if (ids.length > 0) {
    const filasMiembros = await db
      .select({
        idAgrupacion: schema.cultorAgrupacion.idAgrupacion,
        id: schema.cultor.id,
        tipoCedula: schema.cultor.tipoCedula,
        cedula: schema.cultor.cedula,
        nombres: schema.cultor.nombres,
        apellidos: schema.cultor.apellidos,
        estadoCultor: schema.cultor.estadoCultor,
        rol: schema.cultorAgrupacion.rol,
      })
      .from(schema.cultorAgrupacion)
      .innerJoin(
        schema.cultor,
        eq(schema.cultor.id, schema.cultorAgrupacion.idCultor),
      )
      .where(inArray(schema.cultorAgrupacion.idAgrupacion, ids))
      .orderBy(schema.cultor.apellidos, schema.cultor.nombres);

    for (const fila of filasMiembros) {
      const lista = miembrosPorAgrupacion.get(fila.idAgrupacion) ?? [];
      lista.push({
        id: fila.id,
        tipoCedula: fila.tipoCedula,
        cedula: fila.cedula,
        nombres: fila.nombres,
        apellidos: fila.apellidos,
        estadoCultor: fila.estadoCultor,
        rol: fila.rol,
      });
      miembrosPorAgrupacion.set(fila.idAgrupacion, lista);
    }

    const filasDisciplinas = await db
      .select({
        idAgrupacion: schema.agrupacionDisciplina.idAgrupacion,
        id: schema.disciplina.id,
        nombre: schema.disciplina.nombre,
      })
      .from(schema.agrupacionDisciplina)
      .innerJoin(
        schema.disciplina,
        eq(schema.disciplina.id, schema.agrupacionDisciplina.idDisciplina),
      )
      .where(inArray(schema.agrupacionDisciplina.idAgrupacion, ids))
      .orderBy(schema.disciplina.nombre);

    for (const fila of filasDisciplinas) {
      const lista = disciplinasPorAgrupacion.get(fila.idAgrupacion) ?? [];
      lista.push({ id: fila.id, nombre: fila.nombre });
      disciplinasPorAgrupacion.set(fila.idAgrupacion, lista);
    }
  }

  return {
    total,
    filtered,
    rows: filas.map((fila) => {
      const miembros = miembrosPorAgrupacion.get(fila.id) ?? [];
      return {
        ...fila,
        miembros,
        integrantes: miembros.length,
        disciplinas: disciplinasPorAgrupacion.get(fila.id) ?? [],
      };
    }),
  };
}

export async function obtenerResumenAgrupaciones(db = defaultDb) {
  const [totalRows, integrantesRows] = await Promise.all([
    db.select({ total: sql<number>`count(*)` }).from(schema.agrupaciones),
    db.select({ integrantes: sql<number>`count(*)` }).from(schema.cultorAgrupacion),
  ]);

  return {
    total: Number(totalRows[0]?.total ?? 0),
    integrantes: Number(integrantesRows[0]?.integrantes ?? 0),
  };
}

export type CultorBusqueda = {
  id: number;
  tipoCedula: "V" | "E";
  cedula: string;
  nombres: string;
  apellidos: string;
  nombreCompleto: string;
  estadoCultor: "activo" | "inactivo" | "fallecido";
  disciplinas: string[];
};

export async function buscarCultoresParaIntegrante(
  q: string,
  incluirInactivos = false,
  db = defaultDb,
) {
  const termino = q.trim();
  const condiciones = [];

  if (termino) {
    condiciones.push(
      or(
        likeContains(schema.cultor.nombres, termino),
        likeContains(schema.cultor.apellidos, termino),
        likeContains(schema.cultor.cedula, termino),
        likeContains(
          sql`${schema.cultor.nombres} || ' ' || ${schema.cultor.apellidos}`,
          termino,
        ),
        likeContains(
          sql`${schema.cultor.apellidos} || ' ' || ${schema.cultor.nombres}`,
          termino,
        ),
      ),
    );
  }

  condiciones.push(
    incluirInactivos
      ? ne(schema.cultor.estadoCultor, "fallecido")
      : eq(schema.cultor.estadoCultor, "activo"),
  );

  const filas = await db
    .select({
      id: schema.cultor.id,
      tipoCedula: schema.cultor.tipoCedula,
      cedula: schema.cultor.cedula,
      nombres: schema.cultor.nombres,
      apellidos: schema.cultor.apellidos,
      estadoCultor: schema.cultor.estadoCultor,
    })
    .from(schema.cultor)
    .where(and(...condiciones))
    .orderBy(schema.cultor.apellidos, schema.cultor.nombres)
    .limit(20);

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
    nombreCompleto: `${fila.nombres} ${fila.apellidos}`,
    disciplinas: disciplinasPorCultor.get(fila.id) ?? [],
  }));
}

export async function obtenerCultorDetallePorId(id: number, db = defaultDb) {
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
    .where(eq(schema.cultor.id, id));

  if (!cultor) return null;

  const disciplinas = await db
    .select({ nombre: schema.disciplina.nombre })
    .from(schema.cultorDisciplina)
    .innerJoin(
      schema.disciplina,
      eq(schema.disciplina.id, schema.cultorDisciplina.idDisciplina),
    )
    .where(eq(schema.cultorDisciplina.idCultor, id))
    .orderBy(schema.disciplina.nombre);

  return {
    ...cultor,
    disciplinas: disciplinas.map((disciplina) => disciplina.nombre),
  };
}
