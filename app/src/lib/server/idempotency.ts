/**
 * Helpers de idempotencia para actions de formularios.
 *
 * Permiten responder con éxito cuando un envío repetido no cambia nada,
 * en lugar de devolver un error que la UI mostraría como fallo.
 */

export function mismosCampos(
  actual: Record<string, unknown> | null | undefined,
  esperado: Record<string, unknown>,
  keys: string[],
): boolean {
  if (!actual) return false;

  return keys.every((key) => {
    const antes = actual[key] ?? null;
    const despues = esperado[key] ?? null;
    return antes === despues;
  });
}

export function mismoConjuntoIds(a: number[], b: number[]): boolean {
  const izquierda = [...new Set(a)].sort((x, y) => x - y);
  const derecha = [...new Set(b)].sort((x, y) => x - y);

  return (
    izquierda.length === derecha.length &&
    izquierda.every((valor, indice) => valor === derecha[indice])
  );
}

export function mismosIntegrantes(
  actuales: { idCultor: number; rol: string }[],
  nuevos: { idCultor: number; rol: string }[],
): boolean {
  if (actuales.length !== nuevos.length) return false;

  return actuales.every((actual) =>
    nuevos.some(
      (nuevo) => nuevo.idCultor === actual.idCultor && nuevo.rol === actual.rol,
    ),
  );
}
