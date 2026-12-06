import type { PageServerLoad } from "./$types";
import { obtenerResumenBitacora } from "$lib/server/db/repositories/bitacora.repositories";

export const load: PageServerLoad = async ({ depends }) => {
  depends("app:bitacora");

  const resumen = await obtenerResumenBitacora();

  return {
    resumen,
  };
};
