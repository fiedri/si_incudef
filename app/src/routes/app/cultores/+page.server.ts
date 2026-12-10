import { fail } from "@sveltejs/kit";
import { z } from "zod";
import type { Actions, PageServerLoad } from "./$types";
import { requireAuth } from "$lib/server/auth/guards";
import {
  createCultor,
  deleteCultorById,
  findCultorByCedula,
  getAllDisciplines,
  getCultorResumenById,
  getDisciplinesByCultor,
  obtenerResumenCultores,
  updateCultor,
} from "$lib/server/db/repositories/cultores.repositories";
import type { UpdateCultorValues } from "$lib/server/db/repositories/cultores.repositories";
import { getUbicaciones } from "$lib/server/db/repositories/ubicaciones.repositories";
import { addDisciplineAction } from "$lib/server/disciplinas";
import { camposCambiados, registrarEvento } from "$lib/server/bitacora";
import { mismoConjuntoIds, mismosCampos } from "$lib/server/idempotency";
import { createCultorSchema } from "$lib/schemas/cultor";
import type { CreateCultorInput } from "$lib/schemas/cultor";

const CULTOR_CAMPOS_MUTABLES = [
  "tipoCedula",
  "cedula",
  "nombres",
  "apellidos",
  "sexo",
  "fechaNacimiento",
  "lugarNacimiento",
  "direccion",
  "parroquiaId",
  "telefono",
  "email",
  "carnetPatria",
  "trayectoria",
  "estadoCultor",
  "observaciones",
];

const CULTOR_CAMPO_LABELS: Record<string, string> = {
  tipoCedula: "tipo de cédula",
  cedula: "cédula",
  nombres: "nombres",
  apellidos: "apellidos",
  sexo: "sexo",
  fechaNacimiento: "fecha de nacimiento",
  lugarNacimiento: "lugar de nacimiento",
  direccion: "dirección",
  parroquiaId: "parroquia",
  telefono: "teléfono",
  email: "correo electrónico",
  carnetPatria: "carnet de la patria",
  trayectoria: "trayectoria",
  estadoCultor: "estado",
  observaciones: "observaciones",
};

function describirCultor(resumen: {
  nombres: string;
  apellidos: string;
  tipoCedula: string;
  cedula: string;
}) {
  return `${resumen.nombres} ${resumen.apellidos} (${resumen.tipoCedula}-${resumen.cedula})`;
}

const idSchema = z.coerce.number().int().positive();

function readId(formData: FormData) {
  const result = idSchema.safeParse(formData.get("id"));
  return result.success ? result.data : null;
}

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

function parseCultorForm(formData: FormData) {
  return createCultorSchema.safeParse({
    tipoCedula: getString(formData, "tipoCedula"),
    cedula: getString(formData, "cedula"),
    nombres: getString(formData, "nombres"),
    apellidos: getString(formData, "apellidos"),
    sexo: getString(formData, "sexo"),
    fechaNacimiento: getString(formData, "fechaNacimiento"),
    lugarNacimiento: getString(formData, "lugarNacimiento"),
    parroquia: getString(formData, "parroquia"),
    direccion: getString(formData, "direccion"),
    telefono: getString(formData, "telefono"),
    email: getString(formData, "email"),
    carnetPatria: getString(formData, "carnetPatria"),
    trayectoria: getString(formData, "trayectoria"),
    estadoCultor: getString(formData, "estadoCultor"),
    observaciones: getString(formData, "observaciones"),
    disciplinas: formData
      .getAll("disciplinas")
      .filter((value): value is string => typeof value === "string"),
  });
}

async function resolveDisciplinas(nombres: string[]) {
  const catalogo = await getAllDisciplines();
  const ids = new Set<number>();

  for (const nombre of nombres) {
    const coincidencia =
      catalogo.find((disciplina) => disciplina.nombre === nombre) ??
      catalogo.find(
        (disciplina) =>
          disciplina.nombre.toLocaleLowerCase("es") ===
          nombre.toLocaleLowerCase("es"),
      );

    if (!coincidencia) {
      return { ok: false as const, nombre };
    }

    ids.add(coincidencia.id);
  }

  return { ok: true as const, ids: [...ids] };
}

function toCultorValues(datos: CreateCultorInput): UpdateCultorValues {
  return {
    tipoCedula: datos.tipoCedula,
    cedula: datos.cedula,
    nombres: datos.nombres,
    apellidos: datos.apellidos,
    sexo: datos.sexo,
    fechaNacimiento: datos.fechaNacimiento,
    lugarNacimiento: datos.lugarNacimiento,
    direccion: datos.direccion,
    parroquiaId: datos.parroquia,
    telefono: datos.telefono,
    email: datos.email ?? null,
    carnetPatria: datos.carnetPatria ?? null,
    trayectoria: datos.trayectoria,
    estadoCultor: datos.estadoCultor,
    observaciones: datos.observaciones ?? null,
  };
}

export const load: PageServerLoad = async ({ depends }) => {
  depends("app:cultores");
  const [ubicaciones, disciplinas, resumenCultores] = await Promise.all([
    getUbicaciones(),
    getAllDisciplines(),
    obtenerResumenCultores(),
  ]);

  return {
    ubicaciones,
    disciplinas,
    resumenCultores,
  };
};

export const actions = {
  addDiscipline: (event) => addDisciplineAction(event),

  save: async (event) => {
    const user = requireAuth(event);

    const formData = await event.request.formData();
    const parsed = parseCultorForm(formData);

    if (!parsed.success) {
      return fail(400, {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Datos inválidos.",
      });
    }

    const datos = parsed.data;
    const disciplinas = await resolveDisciplinas(datos.disciplinas);

    if (!disciplinas.ok) {
      return fail(400, {
        success: false,
        error: `La disciplina "${disciplinas.nombre}" no existe en el catálogo.`,
      });
    }

    const valores = toCultorValues(datos);
    const existente = await findCultorByCedula(datos.tipoCedula, datos.cedula);

    if (existente) {
      if (mismosCampos(existente, valores, CULTOR_CAMPOS_MUTABLES)) {
        return {
          success: true,
          cultor: existente,
          notification: `${existente.nombres} ${existente.apellidos} ya estaba registrado.`,
        };
      }

      return fail(409, {
        success: false,
        error: "Ya existe un cultor con esa cédula.",
      });
    }

    try {
      const cultor = createCultor(
        { ...valores, createdBy: user.id },
        disciplinas.ids,
      );

      await registrarEvento(event, {
        modulo: "cultores",
        accion: "crear",
        entidad: "cultor",
        entidadId: cultor.id,
        descripcion: `Registró el cultor ${datos.nombres} ${datos.apellidos} (${datos.tipoCedula}-${datos.cedula})`,
        metadata: { disciplinas: disciplinas.ids.length },
      });

      return {
        success: true,
        cultor,
        notification: `${cultor.nombres} ${cultor.apellidos} se registró correctamente.`,
      };
    } catch (error) {
      const mapped = mapCultorError(error);
      return fail(mapped.status, { success: false, error: mapped.error });
    }
  },

  update: async (event) => {
    requireAuth(event);

    const formData = await event.request.formData();
    const id = readId(formData);

    if (id === null) {
      return fail(400, { success: false, error: "Identificador no válido." });
    }

    const parsed = parseCultorForm(formData);

    if (!parsed.success) {
      return fail(400, {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Datos inválidos.",
      });
    }

    const datos = parsed.data;
    const disciplinas = await resolveDisciplinas(datos.disciplinas);

    if (!disciplinas.ok) {
      return fail(400, {
        success: false,
        error: `La disciplina "${disciplinas.nombre}" no existe en el catálogo.`,
      });
    }

    const anterior = await getCultorResumenById(id);
    const valores = toCultorValues(datos);
    const campos = camposCambiados(anterior, valores, CULTOR_CAMPOS_MUTABLES);
    const disciplinasActuales = (await getDisciplinesByCultor(id)).map(
      (disciplina) => disciplina.id,
    );

    if (
      anterior &&
      campos.length === 0 &&
      mismoConjuntoIds(disciplinasActuales, disciplinas.ids)
    ) {
      return {
        success: true,
        cultor: anterior,
        notification: "Sin cambios: el cultor ya tenía esos datos.",
      };
    }

    try {
      const cultor = updateCultor(id, valores, disciplinas.ids);

      if (!cultor) {
        return fail(404, { success: false, error: "El cultor ya no existe." });
      }

      const etiquetas = campos.map((campo) => CULTOR_CAMPO_LABELS[campo] ?? campo);

      await registrarEvento(event, {
        modulo: "cultores",
        accion: "actualizar",
        entidad: "cultor",
        entidadId: id,
        descripcion: `Actualizó el cultor ${datos.nombres} ${datos.apellidos} (${datos.tipoCedula}-${datos.cedula})${
          etiquetas.length > 0 ? ` — campos: ${etiquetas.join(", ")}` : ""
        }`,
        metadata: { campos },
      });

      return {
        success: true,
        cultor,
        notification: `${cultor.nombres} ${cultor.apellidos} se actualizó correctamente.`,
      };
    } catch (error) {
      const mapped = mapCultorError(error);
      return fail(mapped.status, { success: false, error: mapped.error });
    }
  },

  remove: async (event) => {
    requireAuth(event);

    const formData = await event.request.formData();
    const id = readId(formData);

    if (id === null) {
      return fail(400, { success: false, error: "Identificador no válido." });
    }

    const anterior = await getCultorResumenById(id);

    try {
      const [removed] = await deleteCultorById(id);

      if (!removed) {
        return { success: true, notification: "El cultor ya no existía." };
      }

      await registrarEvento(event, {
        modulo: "cultores",
        accion: "eliminar",
        entidad: "cultor",
        entidadId: id,
        descripcion: anterior
          ? `Eliminó el cultor ${describirCultor(anterior)}`
          : "Eliminó un cultor",
      });

      return { success: true, notification: "Cultor eliminado correctamente." };
    } catch {
      return fail(500, {
        success: false,
        error: "No se pudo eliminar el cultor. Intente nuevamente.",
      });
    }
  },
} satisfies Actions;

function mapCultorError(error: unknown): { status: number; error: string } {
  const message = error instanceof Error ? error.message : "";

  if (message.includes("cultor.tipo_cedula") && message.includes("cultor.cedula")) {
    return { status: 400, error: "Ya existe un cultor con esa cédula." };
  }

  if (message.includes("cultor.email")) {
    return {
      status: 400,
      error: "Ya existe un cultor con ese correo electrónico.",
    };
  }

  if (message.includes("cultor.carnet_patria")) {
    return {
      status: 400,
      error: "Ya existe un cultor con ese carnet de la patria.",
    };
  }

  if (message.includes("FOREIGN KEY")) {
    return { status: 400, error: "La parroquia seleccionada no existe." };
  }

  return {
    status: 500,
    error: "No se pudo guardar el cultor. Intente nuevamente.",
  };
}
