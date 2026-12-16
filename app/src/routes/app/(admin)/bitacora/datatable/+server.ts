import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { dataTableResponse, parseDataTableQuery } from "$lib/server/api/datatable";
import { listarBitacoraPaginado } from "$lib/server/db/repositories/bitacora.repositories";

const MODULO_LABELS: Record<string, string> = {
  auth: "Autenticación",
  cultores: "Cultores",
  agrupaciones: "Agrupaciones",
  usuarios: "Usuarios",
  disciplinas: "Disciplinas",
};

const ACCION_LABELS: Record<string, string> = {
  login: "Inicio de sesión",
  login_fallido: "Inicio de sesión fallido",
  cuenta_bloqueada: "Cuenta bloqueada",
  desbloquear: "Desbloquear cuenta",
  logout: "Cierre de sesión",
  password_cambiada: "Contraseña cambiada",
  password_recuperada: "Contraseña recuperada",
  preguntas_actualizadas: "Preguntas actualizadas",
  recuperacion_fallida: "Recuperación fallida",
  crear: "Crear",
  actualizar: "Actualizar",
  eliminar: "Eliminar",
  integrantes_actualizados: "Integrantes actualizados",
};

function etiquetaModulo(modulo: string): string {
  return MODULO_LABELS[modulo] ?? modulo;
}

function etiquetaAccion(accion: string): string {
  return ACCION_LABELS[accion] ?? accion;
}

export const GET: RequestHandler = async (event) => {
  if (!event.locals.user) {
    return json(
      { message: "No autorizado" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (event.locals.user.role !== "administrador") {
    return json(
      { message: "Acceso Denegado" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const query = parseDataTableQuery(event.url);
  const modulo = (event.url.searchParams.get("modulo") ?? "").trim() || null;
  const resultado = (event.url.searchParams.get("resultado") ?? "").trim() || null;
  const desde = (event.url.searchParams.get("desde") ?? "").trim() || null;
  const hasta = (event.url.searchParams.get("hasta") ?? "").trim() || null;

  const orderColumn = query.orderColumn || "fechaHora";

  const { total, filtered, rows } = await listarBitacoraPaginado({
    q: query.search,
    modulo,
    resultado,
    desde,
    hasta,
    sort: orderColumn,
    dir: query.orderDir,
    start: query.start,
    length: query.length,
  });

  const data = rows.map((evento) => ({
    id: evento.id,
    fechaHora: evento.fechaHora,
    usuario: evento.usuarioNombre
      ? `${evento.usuarioNombre}${evento.usuarioRol ? ` · ${evento.usuarioRol}` : ""}`
      : "—",
    modulo: etiquetaModulo(evento.modulo),
    accion: etiquetaAccion(evento.accion),
    descripcion: evento.descripcion,
    entidad: evento.entidad
      ? `${evento.entidad}${evento.entidadId ? ` #${evento.entidadId}` : ""}`
      : "—",
    resultado: evento.resultado === "fallo" ? "Fallo" : "Éxito",
    metadata: evento.metadata ?? "",
  }));

  const response = dataTableResponse(query, total, filtered, data);
  return json(response.body, response.init);
};
