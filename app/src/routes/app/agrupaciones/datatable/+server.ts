import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import {
  dataTableResponse,
  parseDataTableQuery,
} from "$lib/server/api/datatable";
import { listarAgrupacionesPaginado } from "$lib/server/db/repositories/agrupaciones.repositories";

function toNullableInt(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export const GET: RequestHandler = async (event) => {
  if (!event.locals.user) {
    return json(
      { message: "No autorizado" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const query = parseDataTableQuery(event.url);
  const disciplinaId = toNullableInt(event.url.searchParams.get("disciplinaId"));

  const { total, filtered, rows } = await listarAgrupacionesPaginado({
    q: query.search,
    disciplinaId,
    sort: query.orderColumn,
    dir: query.orderDir,
    start: query.start,
    length: query.length,
  });

  const data = rows.map((agrupacion) => ({
    id: agrupacion.id,
    nombre: agrupacion.nombre,
    disciplinas: agrupacion.disciplinas.map((disciplina) => disciplina.nombre).join(", "),
    integrantes: agrupacion.integrantes,
    detalle: agrupacion,
  }));

  const response = dataTableResponse(query, total, filtered, data);
  return json(response.body, response.init);
};
