import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { dataTableResponse, parseDataTableQuery } from "$lib/server/api/datatable";
import { listarUsuariosPaginado } from "$lib/server/db/repositories/users.repositories";

export const GET: RequestHandler = async (event) => {
  if (!event.locals.user) {
    return json(
      { message: "No autorizado" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (event.locals.user.role !== "administrador") {
    return json(
      { message: "Acceso Denegado" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const query = parseDataTableQuery(event.url);
  const orderColumn = query.orderColumn || "usuario";

  const { total, filtered, rows } = await listarUsuariosPaginado({
    q: query.search,
    sort: orderColumn,
    dir: query.orderDir,
    start: query.start,
    length: query.length,
  });

  const ahora = Math.floor(Date.now() / 1000);

  const data = rows.map((usuario) => ({
    id: usuario.id,
    usuario: usuario.username,
    rol: usuario.rol,
    estado: usuario.estado,
    intentosFallidos: usuario.intentosFallidos,
    bloqueadoHasta: usuario.bloqueadoHasta,
    bloqueo:
      usuario.bloqueadoHasta !== null && usuario.bloqueadoHasta > ahora,
  }));

  const response = dataTableResponse(query, total, filtered, data);
  return json(response.body, response.init);
};
