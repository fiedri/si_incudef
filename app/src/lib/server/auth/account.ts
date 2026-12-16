import {
  changePasswordSchema,
  securityAnswersSchema,
  setPasswordSchema,
} from "$lib/schemas/auth";
import { registrarEvento } from "$lib/server/bitacora";
import { hashPassword, verifyPassword } from "$lib/server/auth/password";
import {
  findUserById,
  replaceSecurityAnswers,
  resetIntentosLogin,
  updatePassword,
  upsertSecurityAnswers,
} from "$lib/server/db/repositories/users.repositories";

type AccountEvent = {
  locals: { user: { id: number } | null };
  request: { formData(): Promise<FormData> };
};

type FormErrorData = Record<string, string[] | string | undefined>;

export type ChangeAccountPasswordResult =
  | { ok: true }
  | { ok: false; status: number; error: FormErrorData };

export type SaveSecurityAnswersResult =
  | { ok: true; count: number }
  | { ok: false; status: number; error: FormErrorData };

const SESSION_INVALID_MESSAGE = "Sesión inválida. Inicie sesión nuevamente.";

async function applyPassword(
  event: AccountEvent,
  userId: number,
  newPassword: string,
): Promise<void> {
  const passwordHash = await hashPassword(newPassword);
  await updatePassword(userId, passwordHash);
  await resetIntentosLogin(userId);

  await registrarEvento(event, {
    modulo: "auth",
    accion: "password_cambiada",
    descripcion: "Cambió su contraseña",
  });
}

/**
 * Cambia la contraseña del usuario autenticado.
 *
 * - En configuración (`requireCurrentPassword: true`) exige y verifica la
 *   contraseña actual con `changePasswordSchema`.
 * - En el onboarding obligatorio (`requireCurrentPassword: false`) solo valida
 *   la nueva contraseña con `setPasswordSchema`.
 */
export async function changeAccountPassword(
  event: AccountEvent,
  options: { requireCurrentPassword: boolean },
): Promise<ChangeAccountPasswordResult> {
  const user = event.locals.user;
  if (!user) {
    return {
      ok: false,
      status: 401,
      error: { message: SESSION_INVALID_MESSAGE },
    };
  }

  const formData = Object.fromEntries(await event.request.formData());

  if (options.requireCurrentPassword) {
    const result = changePasswordSchema.safeParse(formData);
    if (!result.success) {
      const { fieldErrors } = result.error.flatten();
      return { ok: false, status: 400, error: fieldErrors };
    }

    const dbUser = await findUserById(user.id);
    if (!dbUser) {
      return {
        ok: false,
        status: 401,
        error: { message: SESSION_INVALID_MESSAGE },
      };
    }

    const actualValida = await verifyPassword(
      result.data["current-password"],
      dbUser.passwordHash,
    );
    if (!actualValida) {
      return {
        ok: false,
        status: 400,
        error: { "current-password": ["La contraseña actual es incorrecta."] },
      };
    }

    await applyPassword(event, user.id, result.data["new-password"]);
    return { ok: true };
  }

  const result = setPasswordSchema.safeParse(formData);
  if (!result.success) {
    const { fieldErrors } = result.error.flatten();
    return { ok: false, status: 400, error: fieldErrors };
  }

  await applyPassword(event, user.id, result.data["new-password"]);
  return { ok: true };
}

/**
 * Guarda las preguntas de seguridad del usuario autenticado.
 *
 * - En el onboarding (`replace: false`) usa `upsertSecurityAnswers`.
 * - En configuración (`replace: true`) reemplaza las respuestas anteriores.
 */
export async function saveAccountSecurityQuestions(
  event: AccountEvent,
  options: {
    replace: boolean;
    invalidAnswersMessage?: string;
    emptyMessage?: string;
  },
): Promise<SaveSecurityAnswersResult> {
  const user = event.locals.user;
  if (!user) {
    return {
      ok: false,
      status: 401,
      error: { message: SESSION_INVALID_MESSAGE },
    };
  }

  const formData = Object.fromEntries(await event.request.formData());
  const result = securityAnswersSchema.safeParse(formData);
  if (!result.success) {
    const { fieldErrors, formErrors } = result.error.flatten();
    return {
      ok: false,
      status: 400,
      error: {
        ...fieldErrors,
        message:
          formErrors[0] ??
          options.invalidAnswersMessage ??
          "Revise las respuestas.",
      },
    };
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
    return {
      ok: false,
      status: 400,
      error: {
        message:
          options.emptyMessage ?? "Seleccione preguntas de seguridad.",
      },
    };
  }

  const answers = await Promise.all(
    pairs.map(async ({ idPregunta, answer }) => ({
      idPregunta,
      respuestaHash: await hashPassword(answer),
    })),
  );

  if (options.replace) {
    await replaceSecurityAnswers(user.id, answers);
  } else {
    await upsertSecurityAnswers(user.id, answers);
  }

  await registrarEvento(event, {
    modulo: "auth",
    accion: "preguntas_actualizadas",
    descripcion: "Actualizó sus preguntas de seguridad",
    metadata: { cantidad: pairs.length },
  });

  return { ok: true, count: pairs.length };
}
