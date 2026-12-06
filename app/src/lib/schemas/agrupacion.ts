import { z } from "zod";

export const createAgrupacionSchema = z.object({
  nombre: z
    .string({
      required_error: "El nombre de la agrupación es obligatorio.",
      invalid_type_error: "El nombre de la agrupación es obligatorio.",
    })
    .trim()
    .min(1, "El nombre de la agrupación es obligatorio.")
    .max(120, "El nombre de la agrupación supera el máximo de 120 caracteres."),
  descripcion: z
    .string({
      required_error: "La descripción de la agrupación es obligatoria.",
      invalid_type_error: "La descripción de la agrupación es obligatoria.",
    })
    .trim()
    .min(1, "La descripción de la agrupación es obligatoria.")
    .max(1000, "La descripción de la agrupación supera el máximo de 1000 caracteres."),
  disciplinaIds: z
    .array(
      z.coerce
        .number({
          invalid_type_error: "Una de las disciplinas seleccionadas no es válida.",
        })
        .int("Una de las disciplinas seleccionadas no es válida.")
        .positive("Una de las disciplinas seleccionadas no es válida."),
    )
    .default([])
    .transform((ids) => [...new Set(ids)]),
});

export type CreateAgrupacionInput = z.infer<typeof createAgrupacionSchema>;

export const saveIntegrantesSchema = z.object({
  miembros: z
    .array(
      z.object({
        idCultor: z.coerce.number().int().positive(),
        rol: z.enum(["lider", "miembro"]),
      })
    )
    .max(500),
});
export type SaveIntegrantesInput = z.infer<typeof saveIntegrantesSchema>;
