import { redirect, fail, type Actions } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";
import { securityAnswersSchema, setPasswordSchema } from "$lib/schemas/auth";
import { generateToken } from "$lib/server/auth/jwt";
import { hashPassword } from "$lib/server/auth/password";
import {
  getAllRecoveryQuestions,
  updatePassword,
  upsertSecurityAnswers,
} from "$lib/server/db/repositories/users.repositories";
import { registrarEvento } from "$lib/server/bitacora";
export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    throw redirect(303, "/auth/login");
  }
  if (!locals.user.mustChangePassword) {
    throw redirect(303, "/app");
  }

  const recoveryQuestion = await getAllRecoveryQuestions();
  return {
    recoveryQuestion,
  };
};

export const actions = {
  password: async (event) => {
    const user = event.locals.user;
    if (!user) {
      return fail(401, {
        error: { message: "Sesión inválida. Inicie sesión nuevamente." },
      });
    }

    const formData = Object.fromEntries(await event.request.formData());
    const result = setPasswordSchema.safeParse(formData);
    if (!result.success) {
      const { fieldErrors } = result.error.flatten();
      return fail(400, {
        error: fieldErrors,
      });
    }

    const passwordHash = await hashPassword(result.data["new-password"]);
    await updatePassword(user.id, passwordHash);

    await registrarEvento(event, {
      modulo: "auth",
      accion: "password_cambiada",
      descripcion: "Cambió su contraseña",
    });

    const token = await generateToken({
      id: user.id,
      username: user.username,
      role: user.role,
      mustChangePassword: false,
    });
    event.cookies.set("session", token, {
      path: "/",
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24,
    });

    return {
      success: true,
      message: "Contraseña actualizada correctamente.",
    };
  },
  questionSegurity: async (event) => {
    const user = event.locals.user;
    if (!user) {
      return fail(401, {
        error: { message: "Sesión inválida. Inicie sesión nuevamente." },
      });
    }

    const formData = Object.fromEntries(await event.request.formData());
    const result = securityAnswersSchema.safeParse(formData);
    if (!result.success) {
      const { fieldErrors, formErrors } = result.error.flatten();
      return fail(400, {
        error: {
          ...fieldErrors,
          message: formErrors[0] ?? "Revisa las respuestas",
        },
      });
    }

    const pairs = Object.entries(result.data)
      .filter(([key]) => key.startsWith("question-"))
      .map(([key, id]) => {
        const num = key.slice("question-".length);
        return {
          idPregunta: Number(id),
          answer: String(result.data[`answer-${num}`] ?? ""),
        };
      });

    if (pairs.length === 0) {
      return fail(400, {
        error: { message: "Selecciona preguntas de seguridad" },
      });
    }

    const answers = await Promise.all(
      pairs.map(async ({ idPregunta, answer }) => ({
        idPregunta,
        respuestaHash: await hashPassword(answer),
      })),
    );
    await upsertSecurityAnswers(user.id, answers);

    await registrarEvento(event, {
      modulo: "auth",
      accion: "preguntas_actualizadas",
      descripcion: "Actualizó sus preguntas de seguridad",
      metadata: { cantidad: pairs.length },
    });

    return {
      success: true,
      message: "Preguntas de seguridad guardadas correctamente.",
    };
  },
} satisfies Actions;
