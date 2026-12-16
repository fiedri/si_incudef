import { loginSchema } from "$lib/schemas/auth";
import { generateToken } from "$lib/server/auth/jwt";
import { verifyPassword } from "$lib/server/auth/password";
import {
  DURACION_BLOQUEO_MINUTOS,
  MAX_INTENTOS_FALLIDOS,
  findUserByUsername,
  minutosRestantesBloqueo,
  registrarIntentoFallido,
  resetIntentosLogin,
} from "$lib/server/db/repositories/users.repositories";
import { registrarEvento } from "$lib/server/bitacora";
import type { Actions } from "./$types";
import { fail, redirect } from "@sveltejs/kit";
import bcrypt from "bcryptjs";
export const actions = {
  default: async (event) => {
    const formData = Object.fromEntries(await event.request.formData());

    const result = loginSchema.safeParse(formData);
    if (!result.success) {
      const { fieldErrors } = result.error.flatten();
      console.log(fieldErrors);
      return fail(400, {
        error: fieldErrors,
      });
    }
    const { username, password } = result.data;
    const user = await findUserByUsername(username);
    if (!user) {
      await registrarEvento(event, {
        usuarioId: null,
        modulo: "auth",
        accion: "login_fallido",
        resultado: "fallo",
        descripcion: `Intento de inicio de sesión fallido para «${username}» (usuario no encontrado)`,
        metadata: { motivo: "usuario_no_encontrado" },
      });
      return fail(400, {
        error: { message: "Usuario o contraseña incorrectos" },
      });
    }

    const ahora = Math.floor(Date.now() / 1000);
    const minutosBloqueo = minutosRestantesBloqueo(user.bloqueadoHasta, ahora);
    if (minutosBloqueo > 0) {
      await registrarEvento(event, {
        usuarioId: user.id,
        modulo: "auth",
        accion: "login_fallido",
        resultado: "fallo",
        descripcion: `Intento de inicio de sesión bloqueado para «${username}» (${minutosBloqueo} min restantes)`,
        metadata: {
          motivo: "cuenta_bloqueada",
          minutosRestantes: minutosBloqueo,
          intentos: user.intentosFallidos,
          bloqueado_hasta: user.bloqueadoHasta,
        },
      });
      return fail(423, {
        error: {
          message: `Cuenta bloqueada temporalmente. Intente de nuevo en ${minutosBloqueo} minuto(s).`,
        },
      });
    }

    const isValidPassword = await verifyPassword(password, user.passwordHash);

    if (!isValidPassword) {
      const intento = await registrarIntentoFallido(user.id, ahora);
      await registrarEvento(event, {
        usuarioId: user.id,
        modulo: "auth",
        accion: "login_fallido",
        resultado: "fallo",
        descripcion: `Intento de inicio de sesión fallido para «${username}» (credenciales inválidas)`,
        metadata: {
          motivo: "credenciales_invalidas",
          intentos: intento.intentosFallidos,
          bloqueado_hasta: intento.bloqueadoHasta,
        },
      });

      if (intento.bloqueadoHasta !== null) {
        await registrarEvento(event, {
          usuarioId: user.id,
          modulo: "auth",
          accion: "cuenta_bloqueada",
          entidad: "usuario",
          entidadId: user.id,
          descripcion: `Bloqueó temporalmente la cuenta de «${username}» tras ${MAX_INTENTOS_FALLIDOS} intentos fallidos`,
          metadata: {
            intentos: intento.intentosFallidos,
            bloqueado_hasta: intento.bloqueadoHasta,
          },
        });
        return fail(423, {
          error: {
            message: `Cuenta bloqueada temporalmente. Intente de nuevo en ${DURACION_BLOQUEO_MINUTOS} minuto(s).`,
          },
        });
      }

      return fail(400, {
        error: { message: "Usuario o contraseña incorrectos" },
      });
    }

    await resetIntentosLogin(user.id);

    if (user.estado === false) {
      await registrarEvento(event, {
        usuarioId: null,
        modulo: "auth",
        accion: "login_fallido",
        resultado: "fallo",
        descripcion: `Intento de inicio de sesión fallido para «${username}» (usuario inactivo)`,
        metadata: { motivo: "usuario_inactivo" },
      });
      return fail(403, {
        error: {
          message: "El usuario está inactivo. Contacte al administrador.",
        },
      });
    }

    await registrarEvento(event, {
      usuarioId: user.id,
      modulo: "auth",
      accion: "login",
      descripcion: "Inició sesión",
    });

    const token = await generateToken({
      id: user.id,
      username: user.username,
      role: user.rol,
      mustChangePassword: user.mustChangePassword,
    });
    event.cookies.set("session", token, {
      path: "/",
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24, //1d
    });
    if (!user.mustChangePassword) {
      throw redirect(303, "/app");
    }
    throw redirect(303, "/auth/config")
  },
} satisfies Actions;
