import {
  registrarBitacora,
  type RegistrarBitacoraEntrada,
} from "$lib/server/db/repositories/bitacora.repositories";
import type {
  BitacoraAccion,
  BitacoraModulo,
  BitacoraResultado,
} from "$lib/types/bitacora";

const DESCRIPCION_MAX = 1000;

type BitacoraEventContext = {
  locals: { user: { id: number } | null };
};

export type RegistrarEventoDatos = {
  usuarioId?: number | null;
  modulo: BitacoraModulo;
  accion: BitacoraAccion;
  descripcion: string;
  entidad?: string | null;
  entidadId?: number | null;
  resultado?: BitacoraResultado;
  metadata?: Record<string, unknown> | null;
};

// Best-effort: nunca debe romper la operación principal. Si falla el insert,
// solo se reporta en consola.
export async function registrarEvento(
  event: BitacoraEventContext,
  datos: RegistrarEventoDatos,
): Promise<void> {
  try {
    const usuarioId =
      datos.usuarioId !== undefined ? datos.usuarioId : event.locals.user?.id ?? null;

    const descripcion =
      datos.descripcion.length > DESCRIPCION_MAX
        ? datos.descripcion.slice(0, DESCRIPCION_MAX)
        : datos.descripcion;

    const entrada: RegistrarBitacoraEntrada = {
      usuarioId,
      modulo: datos.modulo,
      accion: datos.accion,
      descripcion,
      entidad: datos.entidad ?? null,
      entidadId: datos.entidadId ?? null,
      resultado: datos.resultado ?? "exito",
      metadata: datos.metadata ? JSON.stringify(datos.metadata) : null,
    };

    await registrarBitacora(entrada);
  } catch (error) {
    console.error("[bitacora] No se pudo registrar el evento:", error);
  }
}

// Compara los campos indicados entre dos objetos y devuelve los que cambiaron.
export function camposCambiados(
  antes: Record<string, unknown> | null | undefined,
  despues: Record<string, unknown> | null | undefined,
  keys: string[],
): string[] {
  if (!antes || !despues) return [];

  return keys.filter((key) => {
    const valorAntes = antes[key] ?? null;
    const valorDespues = despues[key] ?? null;
    return String(valorAntes) !== String(valorDespues);
  });
}
