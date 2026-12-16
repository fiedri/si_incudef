import { fail } from "@sveltejs/kit";
import type { Actions } from "./$types";
import {
  loginSchema,
  normalizeAnswer,
  setPasswordSchema,
} from "$lib/schemas/auth";
import {
  generateRecoveryToken,
  verifyRecoveryToken,
} from "$lib/server/auth/jwt";
import { hashPassword, verifyPassword } from "$lib/server/auth/password";
import {
  getSecurityQuestionsByUsername,
  resetIntentosLogin,
  setMustChangePassword,
  updatePassword,
} from "$lib/server/db/repositories/users.repositories";
import { registrarEvento } from "$lib/server/bitacora";

const RECOVERY_COOKIE = "recovery";
const NO_QUESTIONS_MESSAGE =
  "No encontramos una cuenta con preguntas de seguridad configuradas.";
const WRONG_ANSWERS_MESSAGE =
  "Una o más respuestas no coinciden con nuestros registros. Inténtalo de nuevo.";

function readUsername(formData: FormData) {
  const result = loginSchema.shape.username.safeParse(formData.get("username"));
  return result.success ? result.data : null;
}

export const actions = {
  identify: async ({ request }) => {
    const formData = await request.formData();
    const username = readUsername(formData);

    if (!username) {
      return fail(400, {
        error: { username: ["Ingresa un nombre de usuario válido"] },
      });
    }

    const rows = (await getSecurityQuestionsByUsername(username)).filter(
      (row) => row.estado === true,
    );
    const questions = rows.map(({ id, pregunta, placeholder }) => ({
      id,
      pregunta,
      placeholder,
    }));

    if (questions.length === 0) {
      return fail(404, { error: { message: NO_QUESTIONS_MESSAGE } });
    }

    return { questions };
  },

  verify: async (event) => {
    const { request, cookies } = event;
    const formData = await request.formData();
    const username = readUsername(formData);

    if (!username) {
      return fail(400, { error: { message: NO_QUESTIONS_MESSAGE } });
    }

    const rows = (await getSecurityQuestionsByUsername(username)).filter(
      (row) => row.estado === true,
    );
    if (rows.length === 0) {
      return fail(404, { error: { message: NO_QUESTIONS_MESSAGE } });
    }

    const results = await Promise.all(
      rows.map(async (row) => {
        const raw = formData.get(`answer-${row.id}`);
        if (typeof raw !== "string") return false;

        const answer = normalizeAnswer(raw);
        if (answer.length === 0 || new TextEncoder().encode(answer).length > 72) {
          return false;
        }
        return await verifyPassword(answer, row.respuestaHash);
      }),
    );

    if (!results.every(Boolean)) {
      await registrarEvento(event, {
        usuarioId: null,
        modulo: "auth",
        accion: "recuperacion_fallida",
        resultado: "fallo",
        descripcion: `Intento de recuperación fallido para «${username}» (respuestas incorrectas)`,
        metadata: { motivo: "respuestas_incorrectas" },
      });
      return fail(401, { error: { message: WRONG_ANSWERS_MESSAGE } });
    }

    const token = await generateRecoveryToken(String(rows[0].idUsuario));
    cookies.set(RECOVERY_COOKIE, token, {
      path: "/auth/recovery",
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      maxAge: 10 * 60,
    });

    return { success: true };
  },

  reset: async (event) => {
    const { request, cookies } = event;
    const token = cookies.get(RECOVERY_COOKIE);
    const userId = token ? await verifyRecoveryToken(token) : null;

    if (!userId) {
      return fail(401, {
        error: {
          message: "Tu sesión de recuperación expiró. Vuelve a comenzar.",
        },
      });
    }

    const formData = await request.formData();
    const result = setPasswordSchema.safeParse(Object.fromEntries(formData));
    if (!result.success) {
      return fail(400, { error: result.error.flatten().fieldErrors });
    }

    const passwordHash = await hashPassword(result.data["new-password"]);
    await updatePassword(Number(userId), passwordHash);
    // La recuperación ya verificó las preguntas de seguridad, así que el
    // onboarding puede darse por completo.
    await setMustChangePassword(Number(userId), false);
    await resetIntentosLogin(Number(userId));
    cookies.delete(RECOVERY_COOKIE, { path: "/auth/recovery" });

    await registrarEvento(event, {
      usuarioId: Number(userId),
      modulo: "auth",
      accion: "password_recuperada",
      descripcion: "Recuperó su contraseña mediante preguntas de seguridad",
    });

    return { success: true };
  },
} satisfies Actions;
