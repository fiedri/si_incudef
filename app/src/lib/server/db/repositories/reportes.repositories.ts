import { db as defaultDb } from "..";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import * as schema from "../schemas";
import type { CultorDetalle, EstadoCultor } from "$lib/types/cultor";
import type { ResumenGeneral } from "$lib/reportes/resumen";
import type {
  AgrupacionReporte,
  FichasAgrupacionesReporte,
  MiembroAgrupacionReporte,
} from "$lib/reportes/agrupaciones";
import { rangoPeriodoUnix, type FiltroBeneficios } from "$lib/reportes/beneficios";

function calcularPorcentaje(parcial: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((parcial / total) * 100);
}

export async function obtenerResumenGeneralReporte(
  db = defaultDb,
): Promise<ResumenGeneral> {
  const [cultoresRow] = await db
    .select({
      total: sql<number>`count(*)`,
      activos: sql<number>`coalesce(sum(case when ${schema.cultor.estadoCultor} = 'activo' then 1 else 0 end), 0)`,
      inactivos: sql<number>`coalesce(sum(case when ${schema.cultor.estadoCultor} = 'inactivo' then 1 else 0 end), 0)`,
      fallecidos: sql<number>`coalesce(sum(case when ${schema.cultor.estadoCultor} = 'fallecido' then 1 else 0 end), 0)`,
    })
    .from(schema.cultor);

  const totalCultores = Number(cultoresRow?.total ?? 0);
  const activos = Number(cultoresRow?.activos ?? 0);
  const inactivos = Number(cultoresRow?.inactivos ?? 0);
  const fallecidos = Number(cultoresRow?.fallecidos ?? 0);

  const totalPorDisciplina = sql<number>`coalesce(count(${schema.cultorDisciplina.idCultor}), 0)`;
  const filasDisciplinas = await db
    .select({
      nombre: schema.disciplina.nombre,
      total: totalPorDisciplina,
    })
    .from(schema.disciplina)
    .leftJoin(
      schema.cultorDisciplina,
      eq(schema.cultorDisciplina.idDisciplina, schema.disciplina.id),
    )
    .groupBy(schema.disciplina.id, schema.disciplina.nombre)
    .orderBy(desc(totalPorDisciplina), asc(schema.disciplina.nombre));

  const disciplinas = filasDisciplinas.map((fila) => {
    const total = Number(fila.total ?? 0);
    return {
      nombre: fila.nombre,
      total,
      porcentaje: calcularPorcentaje(total, totalCultores),
    };
  });

  const totalPorTerritorio = sql<number>`count(*)`;
  const filasTerritorio = await db
    .select({
      estado: schema.estado.nombre,
      municipio: schema.municipio.nombre,
      parroquia: schema.parroquia.nombre,
      total: totalPorTerritorio,
    })
    .from(schema.cultor)
    .innerJoin(schema.parroquia, eq(schema.parroquia.id, schema.cultor.parroquiaId))
    .innerJoin(schema.municipio, eq(schema.municipio.id, schema.parroquia.municipioId))
    .innerJoin(schema.estado, eq(schema.estado.id, schema.municipio.estadoId))
    .groupBy(schema.estado.id, schema.estado.nombre, schema.municipio.id, schema.municipio.nombre, schema.parroquia.id, schema.parroquia.nombre)
    .orderBy(
      desc(totalPorTerritorio),
      asc(schema.estado.nombre),
      asc(schema.municipio.nombre),
      asc(schema.parroquia.nombre),
    );

  const territorio = filasTerritorio.map((fila) => {
    const total = Number(fila.total ?? 0);
    return {
      estado: fila.estado,
      municipio: fila.municipio,
      parroquia: fila.parroquia,
      total,
      porcentaje: calcularPorcentaje(total, totalCultores),
    };
  });

  const [agrupacionesRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(schema.agrupaciones);
  const [integrantesRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(schema.cultorAgrupacion);

  const agrupacionesBase = await db
    .select({ id: schema.agrupaciones.id, nombre: schema.agrupaciones.nombre })
    .from(schema.agrupaciones)
    .orderBy(asc(schema.agrupaciones.nombre), asc(schema.agrupaciones.id));

  const agrupacionIds = agrupacionesBase.map((a) => a.id);

  const integrantesPorAgrupacion = new Map<number, number>();
  const disciplinasPorAgrupacion = new Map<number, string[]>();
  const lideresPorAgrupacion = new Map<number, string[]>();

  if (agrupacionIds.length > 0) {
    const filasIntegrantes = await db
      .select({
        idAgrupacion: schema.cultorAgrupacion.idAgrupacion,
        total: sql<number>`count(*)`,
      })
      .from(schema.cultorAgrupacion)
      .where(inArray(schema.cultorAgrupacion.idAgrupacion, agrupacionIds))
      .groupBy(schema.cultorAgrupacion.idAgrupacion);

    for (const fila of filasIntegrantes) {
      integrantesPorAgrupacion.set(fila.idAgrupacion, Number(fila.total ?? 0));
    }

    const filasDisciplinasAgrupacion = await db
      .select({
        idAgrupacion: schema.agrupacionDisciplina.idAgrupacion,
        nombre: schema.disciplina.nombre,
      })
      .from(schema.agrupacionDisciplina)
      .innerJoin(
        schema.disciplina,
        eq(schema.disciplina.id, schema.agrupacionDisciplina.idDisciplina),
      )
      .where(inArray(schema.agrupacionDisciplina.idAgrupacion, agrupacionIds))
      .orderBy(asc(schema.disciplina.nombre));

    for (const fila of filasDisciplinasAgrupacion) {
      const lista = disciplinasPorAgrupacion.get(fila.idAgrupacion) ?? [];
      lista.push(fila.nombre);
      disciplinasPorAgrupacion.set(fila.idAgrupacion, lista);
    }

    const filasLideres = await db
      .select({
        idAgrupacion: schema.cultorAgrupacion.idAgrupacion,
        nombres: schema.cultor.nombres,
        apellidos: schema.cultor.apellidos,
      })
      .from(schema.cultorAgrupacion)
      .innerJoin(schema.cultor, eq(schema.cultor.id, schema.cultorAgrupacion.idCultor))
      .where(
        and(
          inArray(schema.cultorAgrupacion.idAgrupacion, agrupacionIds),
          eq(schema.cultorAgrupacion.rol, "lider"),
        ),
      )
      .orderBy(asc(schema.cultor.apellidos), asc(schema.cultor.nombres), asc(schema.cultor.id));

    for (const fila of filasLideres) {
      const lista = lideresPorAgrupacion.get(fila.idAgrupacion) ?? [];
      lista.push(`${fila.nombres} ${fila.apellidos}`);
      lideresPorAgrupacion.set(fila.idAgrupacion, lista);
    }
  }

  const listaAgrupaciones = agrupacionesBase.map((agrupacion) => ({
    id: agrupacion.id,
    nombre: agrupacion.nombre,
    disciplinas: disciplinasPorAgrupacion.get(agrupacion.id) ?? [],
    integrantes: integrantesPorAgrupacion.get(agrupacion.id) ?? 0,
    lideres: lideresPorAgrupacion.get(agrupacion.id) ?? [],
  }));

  const totalDisciplinasCatalogo = disciplinas.length;
  const disciplinasConConteo = disciplinas.filter((d) => d.total > 0).length;

  return {
    generadoEn: Math.floor(Date.now() / 1000),
    cultores: {
      total: totalCultores,
      activos,
      inactivos,
      fallecidos,
    },
    agrupaciones: {
      total: Number(agrupacionesRow?.total ?? 0),
      totalIntegrantes: Number(integrantesRow?.total ?? 0),
      lista: listaAgrupaciones,
    },
    totalDisciplinas: Math.max(totalDisciplinasCatalogo, disciplinasConConteo),
    disciplinas,
    territorio,
  };
}

export async function obtenerAniosDisponiblesReporte(
  db = defaultDb,
  referencia = new Date(),
): Promise<number[]> {
  const filas = await db
    .selectDistinct({
      anio: sql<number>`cast(strftime('%Y', ${schema.cultor.createdAt}, 'unixepoch', 'localtime') as integer)`,
    })
    .from(schema.cultor)
    .orderBy(desc(sql`1`));

  const anios = new Set<number>([referencia.getFullYear()]);
  for (const fila of filas) {
    const anio = Number(fila.anio);
    if (Number.isFinite(anio)) anios.add(anio);
  }

  return [...anios].sort((a, b) => b - a);
}

export type FiltroReporteCultores = {
  modo?: FiltroBeneficios["modo"];
  anio?: number;
  mes?: number;
  ultimosMeses?: number;
  estatus?: FiltroBeneficios["estatus"];
};

export type VistaPreviaCultoresReporte = {
  total: number;
  limite: number;
  cultores: CultorDetalle[];
};

function construirWhereCultoresReporte(
  {
    modo = "ultimos",
    anio = new Date().getFullYear(),
    mes = new Date().getMonth() + 1,
    ultimosMeses = 3,
    estatus = "activo",
  }: FiltroReporteCultores = {},
  referencia = new Date(),
) {
  const { inicioUnix, finUnix } = rangoPeriodoUnix(
    { modo, anio, mes, ultimosMeses },
    referencia,
  );

  const condiciones = [] as ReturnType<typeof eq>[];

  if (estatus !== "todos") {
    condiciones.push(eq(schema.cultor.estadoCultor, estatus as EstadoCultor));
  }
  if (inicioUnix !== null) {
    condiciones.push(gte(schema.cultor.createdAt, inicioUnix));
  }
  if (finUnix !== null) {
    condiciones.push(lt(schema.cultor.createdAt, finUnix));
  }

  return condiciones.length > 0 ? and(...condiciones) : undefined;
}

async function consultarCultoresReporte(
  where: ReturnType<typeof construirWhereCultoresReporte>,
  limite: number | undefined,
  db = defaultDb,
): Promise<CultorDetalle[]> {
  const consulta = db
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
    .orderBy(
      desc(schema.cultor.createdAt),
      asc(schema.cultor.apellidos),
      asc(schema.cultor.nombres),
      asc(schema.cultor.id),
    );

  const filas = limite !== undefined ? await consulta.limit(limite) : await consulta;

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
      .orderBy(asc(schema.disciplina.nombre));

    for (const fila of filasDisciplinas) {
      const lista = disciplinasPorCultor.get(fila.idCultor) ?? [];
      lista.push(fila.nombre);
      disciplinasPorCultor.set(fila.idCultor, lista);
    }
  }

  return filas.map((fila) => ({
    ...fila,
    estadoCultor: fila.estadoCultor as EstadoCultor,
    disciplinas: disciplinasPorCultor.get(fila.id) ?? [],
  }));
}

export async function obtenerCultoresReporte(
  filtro: FiltroReporteCultores = {},
  db = defaultDb,
  referencia = new Date(),
): Promise<CultorDetalle[]> {
  const where = construirWhereCultoresReporte(filtro, referencia);
  return consultarCultoresReporte(where, undefined, db);
}

/**
 * Calcula el conteo total filtrado en SQL y devuelve solo una muestra acotada para vista previa.
 */
export async function obtenerVistaPreviaCultoresReporte(
  filtro: FiltroReporteCultores = {},
  limite = 50,
  db = defaultDb,
  referencia = new Date(),
): Promise<VistaPreviaCultoresReporte> {
  const limiteSeguro = Math.min(100, Math.max(1, Math.floor(limite)));
  const where = construirWhereCultoresReporte(filtro, referencia);

  const [conteoRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(schema.cultor)
    .where(where);

  const total = Number(conteoRow?.total ?? 0);
  if (total === 0) {
    return { total: 0, limite: limiteSeguro, cultores: [] };
  }

  const cultores = await consultarCultoresReporte(where, limiteSeguro, db);
  return { total, limite: limiteSeguro, cultores };
}

/**
 * Devuelve las agrupaciones con sus integrantes y datos de contacto para el reporte de fichas.
 */
export async function obtenerFichasAgrupacionesReporte(
  db = defaultDb,
): Promise<FichasAgrupacionesReporte> {
  const agrupacionesBase = await db
    .select({
      id: schema.agrupaciones.id,
      nombre: schema.agrupaciones.nombre,
      descripcion: schema.agrupaciones.descripcion,
    })
    .from(schema.agrupaciones)
    .orderBy(asc(schema.agrupaciones.nombre), asc(schema.agrupaciones.id));

  const agrupacionIds = agrupacionesBase.map((agrupacion) => agrupacion.id);
  const miembrosPorAgrupacion = new Map<number, MiembroAgrupacionReporte[]>();
  const disciplinasPorAgrupacion = new Map<number, string[]>();

  if (agrupacionIds.length > 0) {
    const filasMiembros = await db
      .select({
        idAgrupacion: schema.cultorAgrupacion.idAgrupacion,
        id: schema.cultor.id,
        tipoCedula: schema.cultor.tipoCedula,
        cedula: schema.cultor.cedula,
        nombres: schema.cultor.nombres,
        apellidos: schema.cultor.apellidos,
        rol: schema.cultorAgrupacion.rol,
        estadoCultor: schema.cultor.estadoCultor,
        telefono: schema.cultor.telefono,
        email: schema.cultor.email,
        direccion: schema.cultor.direccion,
        estado: schema.estado.nombre,
        municipio: schema.municipio.nombre,
        parroquia: schema.parroquia.nombre,
      })
      .from(schema.cultorAgrupacion)
      .innerJoin(
        schema.cultor,
        eq(schema.cultor.id, schema.cultorAgrupacion.idCultor),
      )
      .innerJoin(schema.parroquia, eq(schema.parroquia.id, schema.cultor.parroquiaId))
      .innerJoin(schema.municipio, eq(schema.municipio.id, schema.parroquia.municipioId))
      .innerJoin(schema.estado, eq(schema.estado.id, schema.municipio.estadoId))
      .where(inArray(schema.cultorAgrupacion.idAgrupacion, agrupacionIds))
      .orderBy(
        asc(schema.cultorAgrupacion.idAgrupacion),
        asc(sql`case when ${schema.cultorAgrupacion.rol} = 'lider' then 0 else 1 end`),
        asc(schema.cultor.apellidos),
        asc(schema.cultor.nombres),
        asc(schema.cultor.id),
      );

    for (const fila of filasMiembros) {
      const lista = miembrosPorAgrupacion.get(fila.idAgrupacion) ?? [];
      lista.push({
        id: fila.id,
        tipoCedula: fila.tipoCedula,
        cedula: fila.cedula,
        nombres: fila.nombres,
        apellidos: fila.apellidos,
        rol: fila.rol,
        estadoCultor: fila.estadoCultor as EstadoCultor,
        telefono: fila.telefono,
        email: fila.email,
        direccion: fila.direccion,
        estado: fila.estado,
        municipio: fila.municipio,
        parroquia: fila.parroquia,
      });
      miembrosPorAgrupacion.set(fila.idAgrupacion, lista);
    }

    const filasDisciplinas = await db
      .select({
        idAgrupacion: schema.agrupacionDisciplina.idAgrupacion,
        nombre: schema.disciplina.nombre,
      })
      .from(schema.agrupacionDisciplina)
      .innerJoin(
        schema.disciplina,
        eq(schema.disciplina.id, schema.agrupacionDisciplina.idDisciplina),
      )
      .where(inArray(schema.agrupacionDisciplina.idAgrupacion, agrupacionIds))
      .orderBy(asc(schema.disciplina.nombre));

    for (const fila of filasDisciplinas) {
      const lista = disciplinasPorAgrupacion.get(fila.idAgrupacion) ?? [];
      lista.push(fila.nombre);
      disciplinasPorAgrupacion.set(fila.idAgrupacion, lista);
    }
  }

  const agrupaciones: AgrupacionReporte[] = agrupacionesBase.map((agrupacion) => {
    const miembros = miembrosPorAgrupacion.get(agrupacion.id) ?? [];
    return {
      ...agrupacion,
      disciplinas: disciplinasPorAgrupacion.get(agrupacion.id) ?? [],
      integrantes: miembros.length,
      miembros,
    };
  });

  return {
    generadoEn: Math.floor(Date.now() / 1000),
    totalAgrupaciones: agrupaciones.length,
    totalIntegrantes: agrupaciones.reduce(
      (total, agrupacion) => total + agrupacion.integrantes,
      0,
    ),
    agrupaciones,
  };
}
