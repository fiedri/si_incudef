import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { obtenerResumenGeneralReporte } from "$lib/server/db/repositories/reportes.repositories";
import { generarResumenGeneralPdfBuffer } from "$lib/server/reportes/export-server";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export const GET: RequestHandler = async (event) => {
  if (!event.locals.user) {
    return json({ message: "No autorizado" }, { status: 401, headers: NO_STORE });
  }

  const resumen = await obtenerResumenGeneralReporte();
  const buffer = generarResumenGeneralPdfBuffer(resumen);
  const fecha = new Date(resumen.generadoEn * 1000).toISOString().slice(0, 10);
  const fileName = `resumen-general-incudef-${fecha}.pdf`;

  return new Response(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
};
