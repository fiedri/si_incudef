import { fail } from "@sveltejs/kit";
import { z } from "zod";
import type { RequestEvent } from "@sveltejs/kit";
import { requireAuth } from "$lib/server/auth/guards";
import {
  createDiscipline,
  getAllDisciplines,
} from "$lib/server/db/repositories/cultores.repositories";
import { registrarEvento } from "$lib/server/bitacora";

const newDisciplineSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Escriba el nombre de la disciplina a agregar.")
    .max(120, "El nombre de la disciplina es demasiado largo."),
});

export async function addDisciplineAction(event: RequestEvent) {
  requireAuth(event);

  const formData = await event.request.formData();
  const raw = formData.get("nuevaDisciplina");
  const result = newDisciplineSchema.safeParse({
    nombre: typeof raw === "string" ? raw : "",
  });

  if (!result.success) {
    return fail(400, {
      success: false,
      intent: "disciplina",
      error: result.error.issues[0]?.message ?? "Datos inválidos.",
    });
  }

  const { nombre } = result.data;

  try {
    const existentes = await getAllDisciplines();
    const existente = existentes.find(
      (disciplina) =>
        disciplina.nombre.toLocaleLowerCase("es") ===
        nombre.toLocaleLowerCase("es")
    );

    if (existente) {
      return {
        success: true,
        intent: "disciplina",
        disciplina: { id: existente.id, nombre: existente.nombre },
        notification: `La disciplina "${existente.nombre}" ya estaba en el catálogo.`,
      };
    }

    const disciplina = await createDiscipline(nombre);
    if (!disciplina) {
      return fail(500, {
        success: false,
        intent: "disciplina",
        error: "No se pudo agregar la disciplina. Intente nuevamente.",
      });
    }

    await registrarEvento(event, {
      modulo: "disciplinas",
      accion: "crear",
      entidad: "disciplina",
      entidadId: disciplina.id,
      descripcion: `Agregó la disciplina «${disciplina.nombre}»`,
    });

    return { success: true, intent: "disciplina", disciplina };
  } catch {
    return fail(500, {
      success: false,
      intent: "disciplina",
      error: "No se pudo agregar la disciplina. Intente nuevamente.",
    });
  }
}
