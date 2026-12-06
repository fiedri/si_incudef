import { z } from "zod";

const requiredText = (field: string, max: number) =>
  z
    .string({ required_error: `El campo ${field} es obligatorio.` })
    .trim()
    .min(1, `El campo ${field} es obligatorio.`)
    .max(max, `El campo ${field} supera el máximo de ${max} caracteres.`);

const optionalText = (field: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `El campo ${field} supera el máximo de ${max} caracteres.`)
    .optional()
    .transform((value) => (value === "" || value === undefined ? undefined : value));

const optionalEmail = z
  .string()
  .trim()
  .max(254, "El correo electrónico es demasiado largo.")
  .optional()
  .transform((value) => (value === "" || value === undefined ? undefined : value))
  .refine(
    (value) => value === undefined || z.string().email().safeParse(value).success,
    { message: "Ingrese un correo electrónico válido." }
  );

const positiveId = (message: string) =>
  z.preprocess(
    (value) =>
      value === "" || value === null || value === undefined ? undefined : Number(value),
    z
      .number({ required_error: message, invalid_type_error: message })
      .int(message)
      .positive(message)
  );

function isValidBirthDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return false;
  }

  const today = new Date();
  const todayIso = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}-${String(today.getUTCDate()).padStart(2, "0")}`;

  return value <= todayIso;
}

export const createCultorSchema = z.object({
  tipoCedula: z.enum(["V", "E"], {
    errorMap: () => ({ message: "Seleccione un tipo de cédula válido." }),
  }),
  cedula: z
    .string({ required_error: "La cédula es obligatoria." })
    .trim()
    .min(1, "La cédula es obligatoria.")
    .max(15, "La cédula es demasiado larga.")
    .regex(/^\d+$/, "La cédula debe contener solo dígitos."),
  nombres: requiredText("nombre", 120),
  apellidos: requiredText("apellido", 120),
  sexo: z.enum(["M", "F"], {
    errorMap: () => ({ message: "Seleccione un sexo válido." }),
  }),
  fechaNacimiento: z
    .string({ required_error: "La fecha de nacimiento es obligatoria." })
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ingrese una fecha de nacimiento válida.")
    .refine(isValidBirthDate, "Ingrese una fecha de nacimiento válida."),
  lugarNacimiento: requiredText("lugar de nacimiento", 150),
  parroquia: positiveId("Seleccione una parroquia."),
  direccion: requiredText("dirección", 255),
  telefono: requiredText("teléfono", 20).refine(
    (value) => /^[0-9+()\-\s]{7,20}$/.test(value),
    { message: "Ingrese un teléfono válido." }
  ),
  email: optionalEmail,
  carnetPatria: optionalText("carnet de la patria", 20),
  trayectoria: requiredText("trayectoria", 2000),
  estadoCultor: z.enum(["activo", "inactivo", "fallecido"], {
    errorMap: () => ({ message: "Seleccione un estatus válido." }),
  }),
  observaciones: optionalText("observaciones", 1000),
  disciplinas: z
    .array(z.string().trim().min(1, "Disciplina no válida."))
    .min(1, "Seleccione al menos una disciplina.")
    .transform((values) => [...new Set(values)]),
});

export type CreateCultorInput = z.infer<typeof createCultorSchema>;
