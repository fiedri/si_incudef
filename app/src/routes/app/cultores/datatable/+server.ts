import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { parseDataTableQuery, dataTableResponse } from "$lib/server/api/datatable";
import { listarCultoresPaginado } from "$lib/server/db/repositories/cultores.repositories";

function toNullableInt(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function calcularEdad(fechaNacimiento: string): number {
  const nacimiento = new Date(`${fechaNacimiento}T00:00:00`);
  const hoy = new Date();
  let edad = hoy.getFullYear() - nacimiento.getFullYear();
  const cumplio =
    hoy.getMonth() > nacimiento.getMonth() ||
    (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() >= nacimiento.getDate());
  if (!cumplio) edad -= 1;
  return edad;
}

export const GET: RequestHandler = async (event) => {
  if (!event.locals.user) {
    return json(
      { message: "No autorizado" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const query = parseDataTableQuery(event.url);
  const estadoCultor = (event.url.searchParams.get("estadoCultor") ?? "").trim();
  const disciplinaId = toNullableInt(event.url.searchParams.get("disciplinaId"));
  const estadoId = toNullableInt(event.url.searchParams.get("estadoId"));
  const municipioId = toNullableInt(event.url.searchParams.get("municipioId"));
  const parroquiaId = toNullableInt(event.url.searchParams.get("parroquiaId"));

  const { total, filtered, rows } = await listarCultoresPaginado({
    q: query.search,
    estadoCultor,
    disciplinaId,
    estadoId,
    municipioId,
    parroquiaId,
    sort: query.orderColumn,
    dir: query.orderDir,
    start: query.start,
    length: query.length,
  });

  const data = rows.map((cultor) => ({
    id: cultor.id,
    nombres: `${cultor.nombres} ${cultor.apellidos}`,
    cedula: `${cultor.tipoCedula}-${cultor.cedula}`,
    sexo: cultor.sexo === "M" ? "Masculino" : "Femenino",
    edad: calcularEdad(cultor.fechaNacimiento),
    disciplina: cultor.disciplinas.join(", "),
    estado: cultor.estado,
    municipio: cultor.municipio,
    parroquia: cultor.parroquia,
    estatus: cultor.estadoCultor,
    detalle: cultor,
  }));

  const response = dataTableResponse(query, total, filtered, data);
  return json(response.body, response.init);
};
