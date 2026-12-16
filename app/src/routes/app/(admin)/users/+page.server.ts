import { fail } from "@sveltejs/kit";
import { z } from "zod";
import type { Actions, PageServerLoad } from "./$types";
import { requireRole } from "$lib/server/auth/guards";
import { createUserSchema, updateUserSchema } from "$lib/schemas/auth";
import { hashPassword, verifyPassword } from "$lib/server/auth/password";
import {
  countAdmins,
  createUser,
  deleteUserById,
  findUserById,
  findUserByUsername,
  obtenerResumenUsuarios,
  resetIntentosLogin,
  updateUser,
} from "$lib/server/db/repositories/users.repositories";
import { registrarEvento } from "$lib/server/bitacora";

const idSchema = z.coerce.number().int().positive();

function readId(formData: FormData) {
  const result = idSchema.safeParse(formData.get("id"));
  return result.success ? result.data : null;
}

function isSelf(id: number, currentUser: { id: unknown }) {
  return String(id) === String(currentUser.id);
}

export const actions = {
  save: async (event) => {
    requireRole(event, "administrador");
    const formData = Object.fromEntries(await event.request.formData());
    const result = createUserSchema.safeParse(formData);
    if (!result.success) {
      const { fieldErrors } = result.error.flatten();
      return fail(400, { error: fieldErrors });
    }

    const { username, password, role } = result.data;
    const existingUser = await findUserByUsername(username);
    if (existingUser) {
      const mismoEnvio =
        existingUser.rol === role &&
        (await verifyPassword(password, existingUser.passwordHash));

      if (mismoEnvio) {
        return {
          success: true,
          username,
          notification: `El usuario ${username} ya estaba creado.`,
        };
      }

      return fail(400, {
        error: { username: ["El nombre de usuario ya está en uso"] },
      });
    }

    const passwordHash = await hashPassword(password);
    const [created] = await createUser(username, passwordHash, role);

    await registrarEvento(event, {
      modulo: "usuarios",
      accion: "crear",
      entidad: "usuario",
      entidadId: created?.id ?? null,
      descripcion: `Creó el usuario «${username}» con rol ${role}`,
      metadata: { rol: role },
    });

    return {
      success: true,
      username,
      notification: `Usuario ${username} creado correctamente.`,
    };
  },

  update: async (event) => {
    const currentUser = requireRole(event, "administrador");
    const formData = await event.request.formData();
    const id = readId(formData);
    const result = updateUserSchema.safeParse({
      role: formData.get("role"),
      estado: formData.get("estado"),
    });
    if (id === null || !result.success) {
      return fail(400, {
        error: {
          ...(id === null ? { id: ["Identificador no válido"] } : {}),
          ...(result.success ? {} : result.error.flatten().fieldErrors),
        },
      });
    }
    const { role, estado } = result.data;
    const isActive = estado === "true";
    if (isSelf(id, currentUser)) {
      return fail(400, {
        error: { id: ["No puede modificar su propio usuario"] },
      });
    }

    const target = await findUserById(id);
    if (!target) {
      return fail(404, { error: { id: ["El usuario ya no existe"] } });
    }
    if (
      target.rol === "administrador" &&
      target.estado === true &&
      (role !== "administrador" || !isActive) &&
      (await countAdmins()) <= 1
    ) {
      return fail(400, {
        error: { id: ["No puede degradar ni desactivar al último administrador"] },
      });
    }

    if (target.rol === role && target.estado === isActive) {
      return {
        success: true,
        username: target.username,
        notification: "Sin cambios: el usuario ya tenía ese rol y estado.",
      };
    }

    const [updated] = await updateUser(id, role, isActive);
    if (!updated) {
      return fail(404, { error: { id: ["El usuario ya no existe"] } });
    }

    await registrarEvento(event, {
      modulo: "usuarios",
      accion: "actualizar",
      entidad: "usuario",
      entidadId: id,
      descripcion: `Actualizó el usuario «${updated.username}»`,
      metadata: {
        rolAnterior: target.rol,
        rolNuevo: role,
        estadoAnterior: target.estado,
        estadoNuevo: isActive,
      },
    });

    return {
      success: true,
      username: updated.username,
      notification: `Usuario ${updated.username} actualizado correctamente.`,
    };
  },

  desbloquear: async (event) => {
    requireRole(event, "administrador");
    const formData = await event.request.formData();
    const id = readId(formData);
    if (id === null) {
      return fail(400, { error: { id: ["Identificador no válido"] } });
    }

    const target = await findUserById(id);
    if (!target) {
      return fail(404, { error: { id: ["El usuario ya no existe"] } });
    }

    const ahora = Math.floor(Date.now() / 1000);
    const estabaBloqueado =
      target.bloqueadoHasta !== null && target.bloqueadoHasta > ahora;
    const teniaIntentos = target.intentosFallidos > 0;

    await resetIntentosLogin(id);

    if (!estabaBloqueado && !teniaIntentos) {
      return {
        success: true,
        username: target.username,
        notification: `El usuario ${target.username} no tenía bloqueo ni intentos pendientes.`,
      };
    }

    await registrarEvento(event, {
      modulo: "usuarios",
      accion: "desbloquear",
      entidad: "usuario",
      entidadId: id,
      descripcion: estabaBloqueado
        ? `Desbloqueó la cuenta de «${target.username}»`
        : `Restableció los intentos de inicio de sesión de «${target.username}»`,
      metadata: {
        intentosPrevios: target.intentosFallidos,
        bloqueadoHastaAnterior: target.bloqueadoHasta,
      },
    });

    return {
      success: true,
      username: target.username,
      notification: estabaBloqueado
        ? `Usuario ${target.username} desbloqueado correctamente.`
        : `Intentos de inicio de sesión de ${target.username} restablecidos.`,
    };
  },

  remove: async (event) => {
    const currentUser = requireRole(event, "administrador");
    const formData = await event.request.formData();
    const id = readId(formData);
    if (id === null) {
      return fail(400, { error: { id: ["Identificador no válido"] } });
    }
    if (isSelf(id, currentUser)) {
      return fail(400, {
        error: { id: ["No puede eliminar su propio usuario"] },
      });
    }

    const target = await findUserById(id);
    if (!target) {
      return { success: true, notification: "El usuario ya no existía." };
    }
    if (
      target.rol === "administrador" &&
      target.estado === true &&
      (await countAdmins()) <= 1
    ) {
      return fail(400, {
        error: { id: ["No puede eliminar al último administrador"] },
      });
    }

    const [removed] = await deleteUserById(id);
    if (!removed) {
      return fail(404, { error: { id: ["El usuario ya no existe"] } });
    }

    await registrarEvento(event, {
      modulo: "usuarios",
      accion: "eliminar",
      entidad: "usuario",
      entidadId: id,
      descripcion: `Eliminó el usuario «${target.username}»`,
    });

    return {
      success: true,
      notification: "Usuario eliminado correctamente.",
    };
  },
} satisfies Actions;

export const load: PageServerLoad = async ({ depends }) => {
  depends("app:users");
  return { resumenUsuarios: await obtenerResumenUsuarios() };
};
