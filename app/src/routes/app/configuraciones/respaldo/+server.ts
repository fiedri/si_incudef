import fs from "node:fs";
import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import {
  RespaldoError,
  crearRespaldoDb,
  eliminarRespaldo,
  type RespaldoDb,
} from "$lib/server/db/backup";
import { registrarEvento } from "$lib/server/bitacora";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) {
    return json({ message: "No autorizado" }, { status: 401, headers: NO_STORE });
  }
  if (user.role !== "administrador") {
    return json({ message: "Acceso denegado" }, { status: 403, headers: NO_STORE });
  }

  let respaldo: RespaldoDb | null = null;

  try {
    respaldo = await crearRespaldoDb();
    const contenido = await fs.promises.readFile(respaldo.ruta);

    await registrarEvento(event, {
      modulo: "configuracion",
      accion: "respaldo",
      descripcion: `Descarga del respaldo de la base de datos (${respaldo.nombre}, ${respaldo.bytes} bytes)`,
      resultado: "exito",
      metadata: { archivo: respaldo.nombre, bytes: respaldo.bytes },
    });

    return new Response(new Uint8Array(contenido), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${respaldo.nombre}"`,
        "Content-Length": String(respaldo.bytes),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[respaldo] No se pudo generar el respaldo:", error);

    await registrarEvento(event, {
      modulo: "configuracion",
      accion: "respaldo",
      descripcion: "Fallo al generar el respaldo de la base de datos",
      resultado: "fallo",
      metadata: {
        motivo:
          error instanceof RespaldoError
            ? error.codigo
            : error instanceof Error
              ? error.message
              : "desconocido",
      },
    });

    return json(
      { message: "No se pudo generar el respaldo." },
      { status: 500, headers: NO_STORE },
    );
  } finally {
    if (respaldo) eliminarRespaldo(respaldo);
  }
};
