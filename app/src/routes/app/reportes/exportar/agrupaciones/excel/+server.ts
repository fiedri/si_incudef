import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { obtenerFichasAgrupacionesReporte } from "$lib/server/db/repositories/reportes.repositories";
import { generarExcelFichasAgrupacionesBuffer } from "$lib/server/reportes/export-server";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export const GET: RequestHandler = async (event) => {
  if (!event.locals.user) {
    return json({ message: "No autorizado" }, { status: 401, headers: NO_STORE });
  }

  const fichas = await obtenerFichasAgrupacionesReporte();

  if (fichas.totalAgrupaciones === 0) {
    return json(
      { message: "No hay agrupaciones registradas para exportar" },
      { status: 409, headers: NO_STORE },
    );
  }

  const buffer = await generarExcelFichasAgrupacionesBuffer(fichas);
  const fecha = new Date(fichas.generadoEn * 1000).toISOString().slice(0, 10);
  const fileName = `agrupaciones-integrantes-${fecha}.xlsx`;

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
      "X-Export-Count": String(fichas.totalIntegrantes),
      "X-Export-Agrupaciones": String(fichas.totalAgrupaciones),
    },
  });
};
