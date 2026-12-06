import type { PageServerLoad } from "./$types";
import {
  obtenerAniosDisponiblesReporte,
  obtenerResumenGeneralReporte,
} from "$lib/server/db/repositories/reportes.repositories";

export const load: PageServerLoad = async ({ depends }) => {
  depends("app:reportes");

  const [resumen, aniosDisponibles] = await Promise.all([
    obtenerResumenGeneralReporte(),
    obtenerAniosDisponiblesReporte(),
  ]);

  return {
    resumen,
    aniosDisponibles,
    generadoEn: resumen.generadoEn,
  };
};
