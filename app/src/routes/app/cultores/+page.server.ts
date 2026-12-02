import type { PageServerLoad } from "./$types";
import { getAllDisciplines } from "$lib/server/db/repositories/cultores.repositories";
import { getUbicaciones } from "$lib/server/db/repositories/ubicaciones.repositories";

export const load: PageServerLoad = async ({ depends }) => {
  depends("app:cultores");
  const [ubicaciones, disciplinas] = await Promise.all([
    getUbicaciones(),
    getAllDisciplines(),
  ]);

  return {
    ubicaciones,
    disciplinas,
  };
};
