import { db as defaultDb } from "..";
import * as schema from "../schemas";

export type ParroquiaUbicacion = { id: number; nombre: string };
export type MunicipioUbicacion = {
  id: number;
  nombre: string;
  parroquias: ParroquiaUbicacion[];
};
export type EstadoUbicacion = {
  id: number;
  nombre: string;
  municipios: MunicipioUbicacion[];
};

const collator = new Intl.Collator("es");

function ordenarPorNombre<T extends { nombre: string }>(rows: T[]) {
  return [...rows].sort((a, b) => collator.compare(a.nombre, b.nombre));
}

export async function getEstados(db = defaultDb) {
  const rows = await db
    .select({ id: schema.estado.id, nombre: schema.estado.nombre })
    .from(schema.estado);
  return ordenarPorNombre(rows);
}

export async function getMunicipios(db = defaultDb) {
  const rows = await db
    .select({
      id: schema.municipio.id,
      nombre: schema.municipio.nombre,
      estadoId: schema.municipio.estadoId,
    })
    .from(schema.municipio);
  return ordenarPorNombre(rows);
}

export async function getParroquias(db = defaultDb) {
  const rows = await db
    .select({
      id: schema.parroquia.id,
      nombre: schema.parroquia.nombre,
      municipioId: schema.parroquia.municipioId,
    })
    .from(schema.parroquia);
  return ordenarPorNombre(rows);
}

/**
 * Devuelve la jerarquía estado -> municipio -> parroquia lista para los
 * selects dependientes del formulario. Son tres consultas y el ensamblado
 * se hace en memoria (25 estados, 336 municipios, 1135 parroquias).
 */
export async function getUbicaciones(db = defaultDb): Promise<EstadoUbicacion[]> {
  const estados = await getEstados(db);
  const municipios = await getMunicipios(db);
  const parroquias = await getParroquias(db);

  const parroquiasPorMunicipio = new Map<number, ParroquiaUbicacion[]>();
  for (const parroquia of parroquias) {
    const lista = parroquiasPorMunicipio.get(parroquia.municipioId) ?? [];
    lista.push({ id: parroquia.id, nombre: parroquia.nombre });
    parroquiasPorMunicipio.set(parroquia.municipioId, lista);
  }

  const municipiosPorEstado = new Map<number, MunicipioUbicacion[]>();
  for (const municipio of municipios) {
    const lista = municipiosPorEstado.get(municipio.estadoId) ?? [];
    lista.push({
      id: municipio.id,
      nombre: municipio.nombre,
      parroquias: parroquiasPorMunicipio.get(municipio.id) ?? [],
    });
    municipiosPorEstado.set(municipio.estadoId, lista);
  }

  return estados.map((estado) => ({
    id: estado.id,
    nombre: estado.nombre,
    municipios: municipiosPorEstado.get(estado.id) ?? [],
  }));
}
