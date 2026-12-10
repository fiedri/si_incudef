import { fail } from "@sveltejs/kit";
import { z } from "zod";
import type { Actions, PageServerLoad } from "./$types";
import { requireAuth } from "$lib/server/auth/guards";
import { addDisciplineAction } from "$lib/server/disciplinas";
import {
  createAgrupacion,
  deleteAgrupacionById,
  findAgrupacionByNombre,
  getAgrupacionResumenById,
  getDisciplinasByAgrupacion,
  getIntegrantesByAgrupacion,
  obtenerResumenAgrupaciones,
  saveIntegrantes as persistIntegrantes,
  updateAgrupacion,
} from "$lib/server/db/repositories/agrupaciones.repositories";
import type { UpdateAgrupacionValues } from "$lib/server/db/repositories/agrupaciones.repositories";
import { getAllDisciplines } from "$lib/server/db/repositories/cultores.repositories";
import { camposCambiados, registrarEvento } from "$lib/server/bitacora";
import {
  mismoConjuntoIds,
  mismosCampos,
  mismosIntegrantes,
} from "$lib/server/idempotency";
import {
  createAgrupacionSchema,
  saveIntegrantesSchema,
} from "$lib/schemas/agrupacion";
import type { CreateAgrupacionInput } from "$lib/schemas/agrupacion";

const AGRUPACION_CAMPOS_MUTABLES = ["nombre", "descripcion"];

const idSchema = z.coerce.number().int().positive();

function readIdFrom(value: FormDataEntryValue | null) {
  const result = idSchema.safeParse(value);
  return result.success ? result.data : null;
}

function readId(formData: FormData) {
  return readIdFrom(formData.get("id"));
}

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

function parseAgrupacionForm(formData: FormData) {
  return createAgrupacionSchema.safeParse({
    nombre: getString(formData, "nombre"),
    descripcion: getString(formData, "descripcion"),
    disciplinaIds: formData
      .getAll("disciplinaIds")
      .filter((value): value is string => typeof value === "string"),
  });
}

function toAgrupacionValues(
  datos: CreateAgrupacionInput,
): UpdateAgrupacionValues {
  return {
    nombre: datos.nombre,
    descripcion: datos.descripcion,
  };
}

function mapAgrupacionError(error: unknown): { status: number; error: string } {
  const message = error instanceof Error ? error.message : "";

  if (message.includes("UNIQUE constraint failed: agrupaciones.nombre")) {
    return { status: 400, error: "Ya existe una agrupación con ese nombre." };
  }

  if (message.includes("DISCIPLINA_NOT_FOUND")) {
    return {
      status: 400,
      error: "Una o más disciplinas seleccionadas ya no existen.",
    };
  }

  return {
    status: 500,
    error: "No se pudo guardar la agrupación. Intente nuevamente.",
  };
}

export const load: PageServerLoad = async ({ depends }) => {
  depends("app:agrupaciones");
  const [disciplinasDisponibles, resumenAgrupaciones] = await Promise.all([
    getAllDisciplines(),
    obtenerResumenAgrupaciones(),
  ]);
  return {
    disciplinasDisponibles,
    resumenAgrupaciones,
  };
};

export const actions = {
  addDiscipline: (event) => addDisciplineAction(event),

  save: async (event) => {
    requireAuth(event);

    const formData = await event.request.formData();
    const parsed = parseAgrupacionForm(formData);

    if (!parsed.success) {
      return fail(400, {
        success: false,
        intent: "agrupacion",
        error: parsed.error.issues[0]?.message ?? "Datos inválidos.",
      });
    }

    const datos = parsed.data;
    const valores = toAgrupacionValues(datos);
    const existente = await findAgrupacionByNombre(datos.nombre);

    if (existente) {
      const disciplinasActuales = (
        await getDisciplinasByAgrupacion(existente.id)
      ).map((disciplina) => disciplina.id);

      if (
        mismosCampos(existente, valores, AGRUPACION_CAMPOS_MUTABLES) &&
        mismoConjuntoIds(disciplinasActuales, datos.disciplinaIds)
      ) {
        return {
          success: true,
          intent: "agrupacion",
          created: false,
          agrupacion: existente,
          notification: `La agrupación ${existente.nombre} ya estaba registrada.`,
        };
      }

      return fail(409, {
        success: false,
        intent: "agrupacion",
        error: "Ya existe una agrupación con ese nombre.",
      });
    }

    try {
      const agrupacion = createAgrupacion(valores, datos.disciplinaIds);

      await registrarEvento(event, {
        modulo: "agrupaciones",
        accion: "crear",
        entidad: "agrupacion",
        entidadId: agrupacion.id,
        descripcion: `Agregó la agrupación «${datos.nombre}»`,
        metadata: { disciplinas: datos.disciplinaIds.length },
      });

      return {
        success: true,
        intent: "agrupacion",
        created: true,
        agrupacion,
        notification: `Agrupación ${datos.nombre} creada correctamente.`,
      };
    } catch (error) {
      const mapped = mapAgrupacionError(error);
      return fail(mapped.status, {
        success: false,
        intent: "agrupacion",
        error: mapped.error,
      });
    }
  },

  update: async (event) => {
    requireAuth(event);

    const formData = await event.request.formData();
    const id = readId(formData);

    if (id === null) {
      return fail(400, {
        success: false,
        intent: "agrupacion",
        error: "Identificador no válido.",
      });
    }

    const parsed = parseAgrupacionForm(formData);

    if (!parsed.success) {
      return fail(400, {
        success: false,
        intent: "agrupacion",
        error: parsed.error.issues[0]?.message ?? "Datos inválidos.",
      });
    }

    const datos = parsed.data;
    const anterior = await getAgrupacionResumenById(id);
    const valores = toAgrupacionValues(datos);
    const campos = camposCambiados(anterior, valores, AGRUPACION_CAMPOS_MUTABLES);
    const disciplinasActuales = (
      await getDisciplinasByAgrupacion(id)
    ).map((disciplina) => disciplina.id);

    if (
      anterior &&
      campos.length === 0 &&
      mismoConjuntoIds(disciplinasActuales, datos.disciplinaIds)
    ) {
      return {
        success: true,
        intent: "agrupacion",
        agrupacion: anterior,
        notification: "Sin cambios: la agrupación ya tenía esos datos.",
      };
    }

    try {
      const agrupacion = updateAgrupacion(id, valores, datos.disciplinaIds);

      if (!agrupacion) {
        return fail(404, {
          success: false,
          intent: "agrupacion",
          error: "La agrupación ya no existe.",
        });
      }

      await registrarEvento(event, {
        modulo: "agrupaciones",
        accion: "actualizar",
        entidad: "agrupacion",
        entidadId: id,
        descripcion: `Actualizó la agrupación «${datos.nombre}»`,
        metadata: { campos, disciplinas: datos.disciplinaIds.length },
      });

      return {
        success: true,
        intent: "agrupacion",
        agrupacion,
        notification: `Agrupación ${datos.nombre} actualizada correctamente.`,
      };
    } catch (error) {
      const mapped = mapAgrupacionError(error);
      return fail(mapped.status, {
        success: false,
        intent: "agrupacion",
        error: mapped.error,
      });
    }
  },

  remove: async (event) => {
    requireAuth(event);

    const formData = await event.request.formData();
    const id = readId(formData);

    if (id === null) {
      return fail(400, {
        success: false,
        intent: "agrupacion",
        error: "Identificador no válido.",
      });
    }

    const anterior = await getAgrupacionResumenById(id);

    try {
      const [removed] = await deleteAgrupacionById(id);

      if (!removed) {
        return {
          success: true,
          intent: "agrupacion",
          notification: "La agrupación ya no existía.",
        };
      }

      await registrarEvento(event, {
        modulo: "agrupaciones",
        accion: "eliminar",
        entidad: "agrupacion",
        entidadId: id,
        descripcion: anterior
          ? `Eliminó la agrupación «${anterior.nombre}»`
          : "Eliminó una agrupación",
      });

      return {
        success: true,
        intent: "agrupacion",
        notification: "Agrupación eliminada correctamente.",
      };
    } catch {
      return fail(500, {
        success: false,
        intent: "agrupacion",
        error: "No se pudo eliminar la agrupación. Intente nuevamente.",
      });
    }
  },

  saveIntegrantes: async (event) => {
    requireAuth(event);

    const formData = await event.request.formData();
    const idAgrupacion = readIdFrom(formData.get("idAgrupacion"));

    if (idAgrupacion === null) {
      return fail(400, {
        success: false,
        intent: "integrantes",
        error: "Identificador de agrupación no válido.",
      });
    }

    const rawMiembros = formData.get("miembros");
    if (typeof rawMiembros !== "string") {
      return fail(400, {
        success: false,
        intent: "integrantes",
        error: "Los integrantes enviados no son válidos.",
      });
    }

    let miembros: unknown;
    try {
      miembros = JSON.parse(rawMiembros);
    } catch {
      return fail(400, {
        success: false,
        intent: "integrantes",
        error: "Los integrantes enviados no son válidos.",
      });
    }

    const parsed = saveIntegrantesSchema.safeParse({ miembros });
    if (!parsed.success) {
      return fail(400, {
        success: false,
        intent: "integrantes",
        error:
          parsed.error.issues[0]?.message ?? "Datos de integrantes inválidos.",
      });
    }

    const agrupacionActual = await getAgrupacionResumenById(idAgrupacion);

    if (!agrupacionActual) {
      return fail(404, {
        success: false,
        intent: "integrantes",
        error: "La agrupación ya no existe.",
      });
    }

    const integrantesActuales = await getIntegrantesByAgrupacion(idAgrupacion);

    if (mismosIntegrantes(integrantesActuales, parsed.data.miembros)) {
      return {
        success: true,
        intent: "integrantes",
        notification: "Los integrantes no cambiaron.",
      };
    }

    try {
      const result = persistIntegrantes(idAgrupacion, parsed.data.miembros);

      if (!result.ok) {
        if (result.reason === "not_found") {
          return fail(404, {
            success: false,
            intent: "integrantes",
            error: "La agrupación ya no existe.",
          });
        }
        if (result.reason === "duplicate") {
          return fail(400, {
            success: false,
            intent: "integrantes",
            error: "No se puede agregar al mismo cultor dos veces.",
          });
        }
        if (result.reason === "cultor_not_found") {
          return fail(400, {
            success: false,
            intent: "integrantes",
            error: "Uno o más cultores ya no existen.",
          });
        }
        if (result.reason === "cultor_fallecido") {
          return fail(400, {
            success: false,
            intent: "integrantes",
            error: "No se puede agregar a un cultor fallecido.",
          });
        }
      }

      const agrupacion = agrupacionActual;
      const integrantes = parsed.data.miembros.length;
      const lideres = parsed.data.miembros.filter((m) => m.rol === "lider").length;

      await registrarEvento(event, {
        modulo: "agrupaciones",
        accion: "integrantes_actualizados",
        entidad: "agrupacion",
        entidadId: idAgrupacion,
        descripcion: agrupacion
          ? `Actualizó los integrantes de «${agrupacion.nombre}» (${integrantes} integrantes, ${lideres} líderes)`
          : `Actualizó los integrantes de una agrupación (${integrantes} integrantes, ${lideres} líderes)`,
        metadata: { integrantes, lideres },
      });

      return {
        success: true,
        intent: "integrantes",
        notification: "Integrantes actualizados correctamente.",
      };
    } catch {
      return fail(500, {
        success: false,
        intent: "integrantes",
        error: "No se pudieron guardar los integrantes. Intente nuevamente.",
      });
    }
  },
} satisfies Actions;
