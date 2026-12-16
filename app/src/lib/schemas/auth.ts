import { z } from "zod";

const usernameField = z
  .string({ required_error: "El nombre de usuario es obligatorio" })
  .trim()
  .toLowerCase()
  .min(1, { message: "El nombre de usuario es obligatorio" })
  .max(128, { message: "El nombre de usuario es demasiado largo" });

const passwordField = z
  .string({ required_error: "La contraseña es obligatoria" })
  .min(1, { message: "La contraseña es obligatoria" })
  .refine((value) => new TextEncoder().encode(value).length <= 72, {
    message: "La contraseña es demasiado larga.",
  });

export const loginSchema = z.object({
  username: usernameField,
  password: passwordField,
});

export const roleSchema = z.enum(["operador", "administrador"], {
  errorMap: () => ({ message: "El rol debe ser operador o administrador" }),
});

export const createUserSchema = z.object({
  username: usernameField,
  role: z.enum(["operador", "administrador"], {
    errorMap: () => ({ message: "Selecciona un rol válido" }),
  }),
  password: passwordField,
});

export const updateUserSchema = z.object({
  role: roleSchema,
  estado: z.enum(["true", "false"]),
});

// password creation
const passwordString = z.string({
  required_error: "La contraseña es obligatoria",
});
const newPasswordField = passwordString
  .min(8, { message: "La contraseña debe tener al menos 8 caracteres" })
  .max(64, { message: "La contraseña no puede superar los 64 caracteres" })
  .refine((v) => new TextEncoder().encode(v).length <= 72, {
    message: "La contraseña es demasiado larga.",
  });

export const setPasswordSchema = z
  .object({
    "new-password": newPasswordField,
    "confirm-password": newPasswordField,
  })
  .refine((data) => data["new-password"] === data["confirm-password"], {
    message: "Las contraseñas no coinciden",
    path: ["confirm-password"],
  });

export const changePasswordSchema = z
  .object({
    "current-password": passwordString.min(1, {
      message: "La contraseña actual es obligatoria",
    }),
    "new-password": newPasswordField,
    "confirm-password": newPasswordField,
  })
  .refine((data) => data["new-password"] === data["confirm-password"], {
    message: "Las contraseñas no coinciden",
    path: ["confirm-password"],
  });

// Case and diacritics are meaningful in security answers: bcrypt compares
// exact bytes, so only surrounding whitespace is normalized.
export function normalizeAnswer(value: string): string {
  return value.trim();
}

const answerKey = /^answer-[1-9]\d*$/;
const questionKey = /^question-[1-9]\d*$/;

export const securityAnswersSchema = z
  .record(z.string(), z.string())
  .superRefine((data, ctx) => {
    const answerNums = new Set<string>();
    const questionNums = new Set<string>();
    const questionIds = new Set<string>();

    for (const [key, value] of Object.entries(data)) {
      if (answerKey.test(key)) {
        answerNums.add(key.slice("answer-".length));
        const normalized = normalizeAnswer(value);
        if (normalized.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "La respuesta es obligatoria",
            path: [key],
          });
        } else if (new TextEncoder().encode(normalized).length > 72) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "La respuesta es demasiado larga.",
            path: [key],
          });
        }
      } else if (questionKey.test(key)) {
        questionNums.add(key.slice("question-".length));
        if (!/^\d+$/.test(value)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Selecciona una pregunta de seguridad válida",
            path: [key],
          });
        } else if (questionIds.has(value)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "No puedes repetir preguntas de seguridad",
            path: [key],
          });
        } else {
          questionIds.add(value);
        }
      } else {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Campo no válido",
          path: [key],
        });
      }
    }

    if (answerNums.size === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Debes responder al menos una pregunta",
      });
    }
    if (questionNums.size > 0) {
      for (const num of questionNums) {
        if (!answerNums.has(num)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Falta la respuesta para esta pregunta",
            path: [`answer-${num}`],
          });
        }
      }
      for (const num of answerNums) {
        if (!questionNums.has(num)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Falta la pregunta para esta respuesta",
            path: [`question-${num}`],
          });
        }
      }
    }
  })
  .transform((data) => {
    const result: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(data)) {
      result[key] = questionKey.test(key) ? Number(value) : normalizeAnswer(value);
    }
    return result;
  });
