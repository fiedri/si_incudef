import type { PageServerLoad } from "./$types";
import {
  obtenerAniosDisponiblesReporte,
  obtenerFichasAgrupacionesReporte,
  obtenerResumenGeneralReporte,
} from "$lib/server/db/repositories/reportes.repositories";

export const load: PageServerLoad = async ({ depends }) => {
  depends("app:reportes");

  const [resumen, aniosDisponibles, fichasAgrupaciones] = await Promise.all([
    obtenerResumenGeneralReporte(),
    obtenerAniosDisponiblesReporte(),
    obtenerFichasAgrupacionesReporte(),
  ]);

  return {
    resumen,
    aniosDisponibles,
    fichasAgrupaciones,
    generadoEn: resumen.generadoEn,
  };
};
