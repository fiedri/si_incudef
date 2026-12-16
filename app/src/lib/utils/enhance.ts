import type { ActionResult, SubmitFunction } from "@sveltejs/kit";
import { alert } from "$lib/stores/alert.store";

export type NotifyOptions = {
  /** Mensaje de éxito si el resultado no trae `notification`/`message`. `false` lo silencia. */
  success?:
    | string
    | false
    | ((data: Record<string, unknown> | undefined) => string | undefined);
  /** Mensaje de error si el resultado no trae uno legible. `false` lo silencia. */
  error?:
    | string
    | false
    | ((data: Record<string, unknown> | undefined) => string | undefined);
};

export function notifySuccess(message: string | undefined | null): void {
  const texto = typeof message === "string" ? message.trim() : "";
  if (texto) alert.show({ variant: "success", message: texto });
}

export function notifyError(message: string | undefined | null): void {
  const texto = typeof message === "string" ? message.trim() : "";
  if (texto) alert.show({ variant: "error", message: texto });
}

function cleanMessage(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const mensaje = cleanMessage(item);
      if (mensaje) return mensaje;
    }
    return undefined;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("message" in record) {
      const mensaje = cleanMessage(record.message);
      if (mensaje) return mensaje;
    }
    for (const item of Object.values(record)) {
      const mensaje = cleanMessage(item);
      if (mensaje) return mensaje;
    }
  }
  return undefined;
}

/** Extrae un mensaje legible de un payload `fail`/`error` de SvelteKit. */
export function extractErrorMessage(data: unknown): string | undefined {
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const record = data as Record<string, unknown>;
    if ("error" in record) {
      const mensaje = cleanMessage(record.error);
      if (mensaje) return mensaje;
    }
    if ("message" in record) {
      const mensaje = cleanMessage(record.message);
      if (mensaje) return mensaje;
    }
  }
  return cleanMessage(data);
}

function resolveMessage(
  option: NotifyOptions["success"],
  data: Record<string, unknown> | undefined,
): string | undefined {
  if (option === false) return undefined;
  if (typeof option === "function") {
    return cleanMessage(option(data));
  }
  return cleanMessage(option);
}

/** Muestra la notificación (toast) que corresponde al resultado de una acción. */
export function notifyResult(result: ActionResult, options: NotifyOptions = {}): void {
  const data =
    result.type === "success" && result.data && typeof result.data === "object"
      ? (result.data as Record<string, unknown>)
      : undefined;

  if (result.type === "success") {
    if (options.success === false) return;
    const serverNotification =
      typeof data?.notification === "string" ? cleanMessage(data.notification) : undefined;
    const serverMessage =
      data?.success === true && typeof data?.message === "string"
        ? cleanMessage(data.message)
        : undefined;
    notifySuccess(
      serverNotification ?? serverMessage ?? resolveMessage(options.success, data),
    );
    return;
  }

  if (options.error === false) return;

  if (result.type === "failure") {
    const failureData =
      result.data && typeof result.data === "object"
        ? (result.data as Record<string, unknown>)
        : undefined;
    const serverError = extractErrorMessage(result.data);
    notifyError(serverError ?? resolveMessage(options.error, failureData));
    return;
  }

  if (result.type === "error") {
    const fallback =
      resolveMessage(options.error, undefined) ??
      "No se pudo completar la operación. Intente nuevamente.";
    notifyError(fallback);
  }
}

/**
 * Envuelve un SubmitFunction de SvelteKit para manejar un estado de "enviando".
 *
 * - Activa el estado antes de enviar y lo libera SIEMPRE al terminar.
 * - Bloquea envíos simultáneos mientras la petición está en curso.
 * - Libera el estado también cuando el handler cancela el envío (validación).
 * - Si no hay handler, o el handler no devuelve callback, se invoca
 *   `update()` para conservar el comportamiento por defecto de SvelteKit
 *   (actualizar `form`, resetear el formulario y seguir redirects del
 *   servidor). Devolver siempre un callback sin llamar a `update()` anula
 *   ese comportamiento, incluida la navegación tras un `redirect`.
 *
 * En Svelte 4 el valor reactivo se actualiza con el setter que se recibe
 * (por ejemplo `withSubmitting((value) => (submitting = value))`).
 */
export function withSubmitting(
  setLoading: (value: boolean) => void,
  handler?: SubmitFunction,
): SubmitFunction {
  let busy = false;

  return (input) => {
    if (busy) {
      input.cancel();
      return;
    }

    busy = true;
    setLoading(true);

    const cancel = () => {
      busy = false;
      setLoading(false);
      input.cancel();
    };

    const inner = handler?.({ ...input, cancel });

    return async (opts) => {
      try {
        const callback = await inner;
        if (typeof callback === "function") {
          await callback(opts);
        } else {
          // Sin callback propio se delega en el comportamiento por defecto de
          // SvelteKit; sin esto un `redirect` del servidor nunca navega.
          await opts.update();
        }
      } finally {
        busy = false;
        setLoading(false);
      }
    };
  };
}

/**
 * Igual que `withSubmitting`, pero además notifica el resultado de la acción
 * con el mismo patrón en todas las pantallas (éxito con `notification` o
 * `message` del servidor; error con el mensaje del `fail`).
 */
export function withNotifications(
  setLoading: (value: boolean) => void,
  handler?: SubmitFunction,
  options: NotifyOptions = {},
): SubmitFunction {
  return withSubmitting(setLoading, (input) => {
    const inner = handler?.(input);

    return async (opts) => {
      const callback = await inner;
      notifyResult(opts.result, options);
      if (typeof callback === "function") {
        await callback(opts);
      } else {
        await opts.update();
      }
    };
  });
}
