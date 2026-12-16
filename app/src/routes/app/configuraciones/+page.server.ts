import fs from "node:fs";
import path from "node:path";
import { error, fail, redirect } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import {
  MAX_BYTES,
  RestauracionError,
  hayRestauracionPendiente,
  leerManifiesto,
  listarRespaldos,
  opcionesPorDefecto,
  prepararRestauracion,
  resolverRespaldoGuardado,
} from "$lib/server/db/restauracion";
import { registrarEvento } from "$lib/server/bitacora";
import {
  changeAccountPassword,
  saveAccountSecurityQuestions,
} from "$lib/server/auth/account";
import {
  DURACION_BLOQUEO_MINUTOS,
  MAX_INTENTOS_FALLIDOS,
  getAllRecoveryQuestions,
  getSecurityQuestionsByUsername,
} from "$lib/server/db/repositories/users.repositories";

const DURACION_SESION_HORAS = 24;

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;
  if (!user) throw redirect(303, "/auth/login");

  const esAdmin = user.role === "administrador";
  const recoveryQuestion = await getAllRecoveryQuestions();
  const preguntasUsuario = await getSecurityQuestionsByUsername(user.username);
  const opciones = esAdmin ? opcionesPorDefecto() : null;

  return {
    esAdmin,
    recoveryQuestion: recoveryQuestion.map((pregunta) => ({
      id: pregunta.id,
      pregunta: pregunta.pregunta,
      placeholder: pregunta.placeholder,
    })),
    preguntasConfiguradas: preguntasUsuario.map((pregunta) => pregunta.id),
    respaldos: opciones ? listarRespaldos(opciones) : [],
    pendiente:
      opciones && hayRestauracionPendiente(opciones)
        ? leerManifiesto(opciones)
        : null,
    politicas: {
      maxIntentos: MAX_INTENTOS_FALLIDOS,
      duracionBloqueoMinutos: DURACION_BLOQUEO_MINUTOS,
      duracionSesionHoras: DURACION_SESION_HORAS,
    },
  };
};

function confirmado(valor: unknown): boolean {
  return valor === "si" || valor === "on" || valor === "true" || valor === true;
}

function esArchivo(valor: unknown): valor is { name: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> } {
  return (
    typeof valor === "object" &&
    valor !== null &&
    typeof (valor as { arrayBuffer?: unknown }).arrayBuffer === "function" &&
    typeof (valor as { size?: unknown }).size === "number"
  );
}

export const actions = {
  password: async (event) => {
    const result = await changeAccountPassword(event, {
      requireCurrentPassword: true,
    });
    if (!result.ok) {
      return fail(result.status, {
        intent: "password",
        error: result.error,
      });
    }

    return {
      success: true,
      intent: "password",
      message: "Contraseña actualizada correctamente.",
    };
  },

  questions: async (event) => {
    const result = await saveAccountSecurityQuestions(event, {
      replace: true,
    });
    if (!result.ok) {
      return fail(result.status, {
        intent: "questions",
        error: result.error,
      });
    }

    return {
      success: true,
      intent: "questions",
      message: "Preguntas de seguridad guardadas correctamente.",
    };
  },

  restaurar: async (event) => {
    const user = event.locals.user;
    if (!user) {
      return fail(401, { intent: "restaurar", error: "No autorizado" });
    }
    if (user.role !== "administrador") {
      return fail(403, { intent: "restaurar", error: "Acceso denegado" });
    }

    const form = await event.request.formData();
    if (!confirmado(form.get("confirmar"))) {
      return fail(400, {
        intent: "restaurar",
        error:
          "Debe confirmar que se reemplazará la base de datos y que la aplicación se detendrá para aplicar la restauración.",
      });
    }

    const opciones = opcionesPorDefecto();
    let origenRuta: string | null = null;
    let nombreOriginal = "respaldo.db";
    let temporal: string | null = null;

    try {
      const archivo = form.get("archivo");
      if (esArchivo(archivo) && archivo.size > 0) {
        const nombre = path.basename(String(archivo.name || "respaldo.db"));
        if (!nombre.toLowerCase().endsWith(".db")) {
          return fail(400, {
            intent: "restaurar",
            error: "El archivo debe tener extensión .db.",
          });
        }
        if (archivo.size > MAX_BYTES) {
          return fail(400, {
            intent: "restaurar",
            error: "El archivo supera el límite de 128 MB.",
          });
        }
        const buffer = Buffer.from(await archivo.arrayBuffer());
        fs.mkdirSync(opciones.restoreDir, { recursive: true });
        temporal = path.join(opciones.restoreDir, `carga-${Date.now()}.db`);
        fs.writeFileSync(temporal, buffer);
        origenRuta = temporal;
        nombreOriginal = nombre;
      } else {
        const seleccion = form.get("respaldo");
        const nombre = typeof seleccion === "string" ? seleccion : "";
        const ruta = resolverRespaldoGuardado(opciones, nombre);
        if (!ruta) {
          return fail(400, {
            intent: "restaurar",
            error: "Seleccione un respaldo guardado de la lista o suba un archivo .db.",
          });
        }
        origenRuta = ruta;
        nombreOriginal = path.basename(ruta);
      }

      const resultado = await prepararRestauracion({
        origenRuta,
        nombreOriginal,
        usuario: { id: user.id, username: user.username },
        opciones,
      });

      await registrarEvento(event, {
        modulo: "configuracion",
        accion: "restauracion",
        descripcion: `Preparó una restauración desde ${nombreOriginal}`,
        resultado: "exito",
        metadata: {
          hash: resultado.manifiesto.hash,
          bytes: resultado.manifiesto.bytes,
          respaldoPrevio: resultado.manifiesto.respaldoPrevio,
          nombreOriginal,
        },
      });

      return {
        success: true,
        intent: "restaurar",
        message:
          "Restauración preparada. Cierre la ventana de la aplicación y ejecute restaurar.bat para aplicarla con el servidor detenido.",
        advertencias: resultado.validacion.advertencias,
      };
    } catch (err) {
      if (err instanceof RestauracionError) {
        await registrarEvento(event, {
          modulo: "configuracion",
          accion: "restauracion",
          descripcion: `Fallo al preparar la restauración desde ${nombreOriginal}`,
          resultado: "fallo",
          metadata: { motivo: err.codigo, errores: err.errores },
        });

        return fail(err.codigo === "PENDIENTE_EXISTENTE" ? 409 : 400, {
          intent: "restaurar",
          error: err.message,
          errores: err.errores,
          advertencias: err.advertencias,
        });
      }

      console.error("[restauracion] No se pudo preparar:", err);
      await registrarEvento(event, {
        modulo: "configuracion",
        accion: "restauracion",
        descripcion: `Fallo inesperado al preparar la restauración desde ${nombreOriginal}`,
        resultado: "fallo",
        metadata: { motivo: "error_inesperado" },
      });
      return fail(500, {
        intent: "restaurar",
        error: "No se pudo preparar la restauración.",
      });
    } finally {
      if (temporal) {
        try {
          fs.rmSync(temporal, { force: true });
        } catch {
          // Limpieza best-effort del archivo temporal de carga.
        }
      }
    }
  },
} satisfies Actions;
