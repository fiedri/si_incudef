import { redirect, fail, type Actions } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";
import { generateToken } from "$lib/server/auth/jwt";
import {
  changeAccountPassword,
  saveAccountSecurityQuestions,
} from "$lib/server/auth/account";
import {
  getAllRecoveryQuestions,
  setMustChangePassword,
} from "$lib/server/db/repositories/users.repositories";

const SESSION_INVALID_MESSAGE = "Sesión inválida. Inicie sesión nuevamente.";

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
    passwordStepCompleted: locals.user.passwordChanged,
  };
};

export const actions = {
  password: async (event) => {
    const user = event.locals.user;
    if (!user) {
      return fail(401, { error: { message: SESSION_INVALID_MESSAGE } });
    }

    const result = await changeAccountPassword(event, {
      requireCurrentPassword: false,
    });
    if (!result.ok) {
      return fail(result.status, { error: result.error });
    }

    // La cuenta sigue obligada a configurar sus preguntas: el flag permanece
    // en true hasta que se guarden. El token prueba que la contraseña ya se
    // actualizó en esta sesión.
    const token = await generateToken({
      id: user.id,
      username: user.username,
      role: user.role,
      mustChangePassword: true,
      passwordChanged: true,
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
      return fail(401, { error: { message: SESSION_INVALID_MESSAGE } });
    }
    if (!user.passwordChanged) {
      return fail(400, {
        error: { message: "Primero debes actualizar tu contraseña." },
      });
    }

    const result = await saveAccountSecurityQuestions(event, {
      replace: false,
      invalidAnswersMessage: "Revisa las respuestas",
      emptyMessage: "Selecciona preguntas de seguridad",
    });
    if (!result.ok) {
      return fail(result.status, { error: result.error });
    }

    // Recién aquí se completa el onboarding: contraseña actualizada y
    // preguntas de seguridad guardadas.
    await setMustChangePassword(user.id, false);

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
      message: "Preguntas de seguridad guardadas correctamente.",
    };
  },
} satisfies Actions;
