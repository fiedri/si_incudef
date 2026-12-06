import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import {
  obtenerCultoresReporte,
  obtenerVistaPreviaCultoresReporte,
} from "$lib/server/db/repositories/reportes.repositories";
import { generarExcelCultoresBuffer } from "$lib/server/reportes/export-server";
import { rangoPeriodoUnix, slugArchivo } from "$lib/reportes/beneficios";
import type { FiltroBeneficios } from "$lib/reportes/beneficios";

const NO_STORE = { "Cache-Control": "no-store" } as const;

const MODOS = new Set<FiltroBeneficios["modo"]>(["mes", "ultimos", "todos"]);
const ESTATUS = new Set<FiltroBeneficios["estatus"]>([
  "activo",
  "todos",
  "inactivo",
  "fallecido",
]);

function toInt(value: string | null, fallback: number): number {
  if (value === null || value.trim() === "") return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseFiltro(url: URL): FiltroBeneficios {
  const ahora = new Date();
  const modoRaw = (url.searchParams.get("modo") ?? "").trim();
  const modo = MODOS.has(modoRaw as FiltroBeneficios["modo"])
    ? (modoRaw as FiltroBeneficios["modo"])
    : "ultimos";

  const estatusRaw = (url.searchParams.get("estatus") ?? "").trim();
  const estatus = ESTATUS.has(estatusRaw as FiltroBeneficios["estatus"])
    ? (estatusRaw as FiltroBeneficios["estatus"])
    : "activo";

  const anio = clamp(toInt(url.searchParams.get("anio"), ahora.getFullYear()), 1900, 2100);
  const mes = clamp(toInt(url.searchParams.get("mes"), ahora.getMonth() + 1), 1, 12);
  const ultimosMeses = clamp(toInt(url.searchParams.get("ultimosMeses"), 3), 1, 120);

  return { modo, anio, mes, ultimosMeses, estatus };
}

export const GET: RequestHandler = async (event) => {
  if (!event.locals.user) {
    return json({ message: "No autorizado" }, { status: 401, headers: NO_STORE });
  }

  const filtro = parseFiltro(event.url);
  const ahora = new Date();
  const periodo = rangoPeriodoUnix(filtro, ahora);
  const preview = (event.url.searchParams.get("preview") ?? "").trim() === "1";

  if (preview) {
    const limite = clamp(toInt(event.url.searchParams.get("limit"), 50), 1, 50);
    const { total, limite: limiteAplicado, cultores } =
      await obtenerVistaPreviaCultoresReporte(filtro, limite, undefined, ahora);

    return json(
      {
        count: total,
        limit: limiteAplicado,
        etiqueta: periodo.etiqueta,
        cultores,
      },
      { headers: NO_STORE },
    );
  }

  const cultores = await obtenerCultoresReporte(filtro, undefined, ahora);

  if (cultores.length === 0) {
    return json(
      { message: "No hay cultores para el período seleccionado" },
      { status: 409, headers: NO_STORE },
    );
  }

  const buffer = await generarExcelCultoresBuffer(cultores);
  const fecha = ahora.toISOString().slice(0, 10);
  const sufijoPeriodo = slugArchivo(periodo.etiqueta) || "padron";
  const fileName = `cultores-${sufijoPeriodo}-${fecha}.xlsx`;

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
      "X-Export-Count": String(cultores.length),
    },
  });
};
