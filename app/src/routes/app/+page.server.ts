import type { PageServerLoad } from "./$types";
import {
  obtenerCultoresRecientes,
  obtenerDisciplinasDestacadas,
  obtenerEstadisticasDashboard,
} from "$lib/server/db/repositories/dashboard.repositories";
import type { DashboardData } from "$lib/types/dashboard";

export const load: PageServerLoad = async ({ depends }) => {
  depends("app:dashboard");

  const [estadisticas, recientes, destacadas] = await Promise.all([
    obtenerEstadisticasDashboard(),
    obtenerCultoresRecientes(),
    obtenerDisciplinasDestacadas(),
  ]);

  const data: DashboardData = {
    estadisticas,
    recientes,
    destacadas,
    actualizado: Math.floor(Date.now() / 1000),
  };

  return data;
};
