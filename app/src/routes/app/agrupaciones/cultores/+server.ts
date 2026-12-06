import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import {
  buscarCultoresParaIntegrante,
  obtenerCultorDetallePorId,
} from "$lib/server/db/repositories/agrupaciones.repositories";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function boolParam(value: string | null): boolean {
  return ["1", "true", "on", "si", "sí"].includes((value ?? "").toLowerCase());
}

export const GET: RequestHandler = async (event) => {
  if (!event.locals.user) {
    return json({ message: "No autorizado" }, { status: 401, headers: NO_STORE });
  }

  const idParam = event.url.searchParams.get("id");
  if (idParam !== null && idParam.trim() !== "") {
    const id = Number.parseInt(idParam, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return json(
        { message: "Identificador no válido" },
        { status: 400, headers: NO_STORE },
      );
    }

    const cultor = await obtenerCultorDetallePorId(id);
    if (!cultor) {
      return json({ message: "Cultor no encontrado" }, { status: 404, headers: NO_STORE });
    }

    return json({ cultor }, { headers: NO_STORE });
  }

  const q = (event.url.searchParams.get("q") ?? "").trim();
  const incluirInactivos = boolParam(event.url.searchParams.get("incluirInactivos"));

  const cultores = await buscarCultoresParaIntegrante(q, incluirInactivos);
  return json(cultores, { headers: NO_STORE });
};
