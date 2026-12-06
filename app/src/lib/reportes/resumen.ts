import type { CultorDetalle } from "$lib/types/cultor";

export type DisciplinaCatalogo = {
  id: number;
  nombre: string;
};

export type AgrupacionResumenFuente = {
  id: number;
  nombre: string;
  integrantes: number;
  disciplinas: { id: number; nombre: string }[];
  miembros: {
    nombres: string;
    apellidos: string;
    rol: "lider" | "miembro";
  }[];
};

export type ResumenEstatus = {
  total: number;
  activos: number;
  inactivos: number;
  fallecidos: number;
};

export type DistribucionDisciplinaItem = {
  nombre: string;
  total: number;
  porcentaje: number;
};

export type TerritorioResumenItem = {
  estado: string;
  municipio: string;
  parroquia: string;
  total: number;
  porcentaje: number;
};

export type AgrupacionResumenItem = {
  id: number;
  nombre: string;
  disciplinas: string[];
  integrantes: number;
  lideres: string[];
};

export type ResumenGeneral = {
  generadoEn: number;
  cultores: ResumenEstatus;
  agrupaciones: {
    total: number;
    totalIntegrantes: number;
    lista: AgrupacionResumenItem[];
  };
  totalDisciplinas: number;
  disciplinas: DistribucionDisciplinaItem[];
  territorio: TerritorioResumenItem[];
};

function calcularPorcentaje(parcial: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((parcial / total) * 100);
}

/**
 * Construye los agregados consolidados del padrón cultural para vista y PDF.
 */
export function construirResumenGeneral(
  cultores: CultorDetalle[],
  agrupaciones: AgrupacionResumenFuente[],
  disciplinasCatalogo: DisciplinaCatalogo[],
  generadoEn = Math.floor(Date.now() / 1000)
): ResumenGeneral {
  const total = cultores.length;
  let activos = 0;
  let inactivos = 0;
  let fallecidos = 0;

  const conteoDisciplinas = new Map<string, number>();
  for (const disciplina of disciplinasCatalogo) {
    conteoDisciplinas.set(disciplina.nombre, 0);
  }

  const conteoTerritorio = new Map<
    string,
    { estado: string; municipio: string; parroquia: string; total: number }
  >();

  for (const cultor of cultores) {
    if (cultor.estadoCultor === "activo") activos += 1;
    else if (cultor.estadoCultor === "inactivo") inactivos += 1;
    else if (cultor.estadoCultor === "fallecido") fallecidos += 1;

    for (const nombreDisciplina of cultor.disciplinas) {
      conteoDisciplinas.set(
        nombreDisciplina,
        (conteoDisciplinas.get(nombreDisciplina) ?? 0) + 1
      );
    }

    const claveTerritorio = `${cultor.estado}\u0000${cultor.municipio}\u0000${cultor.parroquia}`;
    const actual = conteoTerritorio.get(claveTerritorio);
    if (actual) {
      actual.total += 1;
    } else {
      conteoTerritorio.set(claveTerritorio, {
        estado: cultor.estado,
        municipio: cultor.municipio,
        parroquia: cultor.parroquia,
        total: 1,
      });
    }
  }

  const disciplinas = [...conteoDisciplinas.entries()]
    .map(([nombre, cantidad]) => ({
      nombre,
      total: cantidad,
      porcentaje: calcularPorcentaje(cantidad, total),
    }))
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));

  const territorio = [...conteoTerritorio.values()]
    .map((item) => ({
      ...item,
      porcentaje: calcularPorcentaje(item.total, total),
    }))
    .sort(
      (a, b) =>
        b.total - a.total ||
        a.estado.localeCompare(b.estado, "es") ||
        a.municipio.localeCompare(b.municipio, "es") ||
        a.parroquia.localeCompare(b.parroquia, "es")
    );

  const listaAgrupaciones: AgrupacionResumenItem[] = agrupaciones.map((agrupacion) => ({
    id: agrupacion.id,
    nombre: agrupacion.nombre,
    disciplinas: agrupacion.disciplinas.map((disciplina) => disciplina.nombre),
    integrantes: agrupacion.integrantes,
    lideres: agrupacion.miembros
      .filter((miembro) => miembro.rol === "lider")
      .map((miembro) => `${miembro.nombres} ${miembro.apellidos}`),
  }));

  return {
    generadoEn,
    cultores: {
      total,
      activos,
      inactivos,
      fallecidos,
    },
    agrupaciones: {
      total: agrupaciones.length,
      totalIntegrantes: agrupaciones.reduce((acc, item) => acc + item.integrantes, 0),
      lista: listaAgrupaciones,
    },
    totalDisciplinas: Math.max(disciplinasCatalogo.length, conteoDisciplinas.size),
    disciplinas,
    territorio,
  };
}
