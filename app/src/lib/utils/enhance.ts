import type { SubmitFunction } from "@sveltejs/kit";

/**
 * Envuelve un SubmitFunction de SvelteKit para manejar un estado de "enviando".
 *
 * - Activa el estado antes de enviar y lo libera SIEMPRE al terminar.
 * - Bloquea envíos simultáneos mientras la petición está en curso.
 * - Libera el estado también cuando el handler cancela el envío (validación).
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
        if (typeof callback === "function") await callback(opts);
      } finally {
        busy = false;
        setLoading(false);
      }
    };
  };
}
