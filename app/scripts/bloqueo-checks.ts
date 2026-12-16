import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { DB_PATH } from "$lib/server/db";
import { verifyPassword } from "$lib/server/auth/password";
import { generateRecoveryToken } from "$lib/server/auth/jwt";
import {
  DURACION_BLOQUEO_SEGUNDOS,
  MAX_INTENTOS_FALLIDOS,
  minutosRestantesBloqueo,
  registrarIntentoFallido,
  resetIntentosLogin,
} from "$lib/server/db/repositories/users.repositories";
import { actions as loginActions } from "../src/routes/auth/login/+page.server";
import { actions as recoveryActions } from "../src/routes/auth/recovery/+page.server";
import { actions as configActions } from "../src/routes/auth/config/+page.server";
import { actions as userActions } from "../src/routes/app/(admin)/users/+page.server";

const ADMIN_ID = 1;
const OPERADOR_ID = 2;
const INACTIVO_ID = 3;

type EstadoLogin = {
  intentosFallidos: number;
  bloqueadoHasta: number | null;
};

function abrirDb(readonly = false): Database.Database {
  return new Database(DB_PATH, { readonly, fileMustExist: true });
}

function leerEstado(id: number): EstadoLogin {
  const db = abrirDb(true);
  try {
    const fila = db
      .prepare(
        "SELECT intentos_fallidos AS intentosFallidos, bloqueado_hasta AS bloqueadoHasta FROM usuarios WHERE id = ?",
      )
      .get(id) as EstadoLogin;
    return {
      intentosFallidos: Number(fila.intentosFallidos),
      bloqueadoHasta:
        fila.bloqueadoHasta === null ? null : Number(fila.bloqueadoHasta),
    };
  } finally {
    db.close();
  }
}

function actualizarEstado(
  id: number,
  intentosFallidos: number,
  bloqueadoHasta: number | null,
): void {
  const db = abrirDb();
  try {
    db.prepare(
      "UPDATE usuarios SET intentos_fallidos = ?, bloqueado_hasta = ? WHERE id = ?",
    ).run(intentosFallidos, bloqueadoHasta, id);
  } finally {
    db.close();
  }
}

function leerHash(id: number): string {
  const db = abrirDb(true);
  try {
    const fila = db
      .prepare("SELECT password_hash AS hash FROM usuarios WHERE id = ?")
      .get(id) as { hash: string };
    return fila.hash;
  } finally {
    db.close();
  }
}

function contarUsuarios(): number {
  const db = abrirDb(true);
  try {
    const fila = db
      .prepare("SELECT COUNT(*) AS total FROM usuarios")
      .get() as { total: number };
    return Number(fila.total);
  } finally {
    db.close();
  }
}

function contarEventos(accion: string): number {
  const db = abrirDb(true);
  try {
    const fila = db
      .prepare("SELECT COUNT(*) AS total FROM bitacora WHERE accion = ?")
      .get(accion) as { total: number };
    return Number(fila.total);
  } finally {
    db.close();
  }
}

function leerMetadata(accion: string): Array<Record<string, unknown>> {
  const db = abrirDb(true);
  try {
    const filas = db
      .prepare(
        "SELECT metadata FROM bitacora WHERE accion = ? ORDER BY id ASC",
      )
      .all(accion) as Array<{ metadata: string | null }>;
    return filas
      .filter((fila) => fila.metadata !== null)
      .map((fila) => JSON.parse(fila.metadata as string) as Record<string, unknown>);
  } finally {
    db.close();
  }
}

function tieneClave(objeto: Record<string, unknown>, clave: string): boolean {
  return Object.prototype.hasOwnProperty.call(objeto, clave);
}

function crearCookies() {
  const store = new Map<string, string>();
  return {
    get: (name: string) => store.get(name),
    set: (name: string, value: string) => {
      store.set(name, value);
    },
    delete: (name: string) => {
      store.delete(name);
    },
    store,
  };
}

function eventoLogin(
  username: string,
  password: string,
  cookies = crearCookies(),
) {
  return {
    locals: { user: null },
    cookies,
    request: {
      formData: async () =>
        new Map([
          ["username", username],
          ["password", password],
        ]),
    },
  };
}

function eventoConUsuario(
  user: Record<string, unknown>,
  form: Map<string, string>,
  cookies = crearCookies(),
) {
  return {
    locals: { user },
    cookies,
    request: { formData: async () => form },
  };
}

function eventoRecovery(
  form: Map<string, string>,
  cookies = crearCookies(),
) {
  return {
    locals: { user: null },
    cookies,
    request: { formData: async () => form },
  };
}

function estadoHttp(resultado: unknown): number | undefined {
  return (resultado as { status?: number }).status;
}

function mensajeError(resultado: unknown): string {
  return (
    (resultado as { data?: { error?: { message?: string } } }).data?.error
      ?.message ?? ""
  );
}

async function capturarRedireccion(promesa: Promise<unknown>) {
  try {
    const resultado = await promesa;
    return { resultado, redireccion: null };
  } catch (error) {
    return {
      resultado: null,
      redireccion: error as { status?: number; location?: string },
    };
  }
}

export async function run(): Promise<void> {
  // 1. Política atómica: cuatro fallos no bloquean; el quinto bloquea.
  await resetIntentosLogin(ADMIN_ID);
  let estadoRepo = leerEstado(ADMIN_ID);
  assert.equal(estadoRepo.intentosFallidos, 0);

  for (let intento = 1; intento <= 4; intento += 1) {
    estadoRepo = await registrarIntentoFallido(ADMIN_ID, 1_000_000);
    assert.equal(
      estadoRepo.intentosFallidos,
      intento,
      "cada fallo debe incrementar el contador",
    );
    assert.equal(
      estadoRepo.bloqueadoHasta,
      null,
      "cuatro fallos todavía no deben bloquear",
    );
  }

  estadoRepo = await registrarIntentoFallido(ADMIN_ID, 1_000_000);
  assert.equal(
    estadoRepo.intentosFallidos,
    MAX_INTENTOS_FALLIDOS,
    "el quinto fallo debe alcanzar el máximo",
  );
  assert.equal(
    estadoRepo.bloqueadoHasta,
    1_000_000 + DURACION_BLOQUEO_SEGUNDOS,
    "el bloqueo debe durar quince minutos",
  );
  assert.equal(
    minutosRestantesBloqueo(estadoRepo.bloqueadoHasta, 1_000_000),
    15,
    "el bloqueo recién creado debe informar quince minutos",
  );

  // Un bloqueo vencido reinicia el contador antes de sumar el intento actual.
  estadoRepo = await registrarIntentoFallido(
    ADMIN_ID,
    1_000_000 + DURACION_BLOQUEO_SEGUNDOS + 1,
  );
  assert.equal(
    estadoRepo.intentosFallidos,
    1,
    "un bloqueo vencido debe reiniciar el contador",
  );
  assert.equal(
    estadoRepo.bloqueadoHasta,
    null,
    "un bloqueo vencido no debe seguir bloqueando",
  );
  await resetIntentosLogin(ADMIN_ID);
  assert.deepEqual(leerEstado(ADMIN_ID), {
    intentosFallidos: 0,
    bloqueadoHasta: null,
  });

  // 2. Login real: cuatro fallos permitidos y el quinto bloquea con 423.
  const jarLogin = crearCookies();
  for (let intento = 1; intento <= 4; intento += 1) {
    const respuesta = await loginActions.default(
      eventoLogin("admin", "Incorrecta123", jarLogin) as never,
    );
    assert.equal(
      estadoHttp(respuesta),
      400,
      "los cuatro primeros fallos deben responder 400",
    );
    assert.equal(
      leerEstado(ADMIN_ID).intentosFallidos,
      intento,
      "el login debe persistir cada fallo",
    );
    assert.equal(leerEstado(ADMIN_ID).bloqueadoHasta, null);
  }

  const quinto = await loginActions.default(
    eventoLogin("admin", "Incorrecta123", jarLogin) as never,
  );
  assert.equal(
    estadoHttp(quinto),
    423,
    "el quinto fallo debe bloquear la cuenta",
  );
  assert.match(
    mensajeError(quinto),
    /Cuenta bloqueada temporalmente/i,
    "el quinto fallo debe informar el bloqueo",
  );
  const bloqueado = leerEstado(ADMIN_ID);
  assert.equal(bloqueado.intentosFallidos, MAX_INTENTOS_FALLIDOS);
  assert.ok(
    bloqueado.bloqueadoHasta !== null &&
      bloqueado.bloqueadoHasta > Math.floor(Date.now() / 1000),
    "el bloqueo debe quedar vigente",
  );
  assert.equal(contarEventos("cuenta_bloqueada"), 1);

  const fallidos = leerMetadata("login_fallido").slice(0, MAX_INTENTOS_FALLIDOS);
  assert.equal(
    fallidos.length,
    MAX_INTENTOS_FALLIDOS,
    "deben quedar cinco intentos fallidos auditados",
  );
  fallidos.forEach((metadata, indice) => {
    assert.equal(
      metadata.intentos,
      indice + 1,
      "la metadata debe indicar el número de intento",
    );
    assert.ok(
      tieneClave(metadata, "bloqueado_hasta"),
      "la metadata debe incluir bloqueado_hasta",
    );
    assert.equal(
      metadata.bloqueado_hasta,
      indice === MAX_INTENTOS_FALLIDOS - 1 ? bloqueado.bloqueadoHasta : null,
      "bloqueado_hasta debe ser null hasta el quinto intento",
    );
  });

  const bloqueos = leerMetadata("cuenta_bloqueada");
  assert.equal(bloqueos.length, 1, "debe auditarse un solo bloqueo");
  assert.equal(bloqueos[0]?.intentos, MAX_INTENTOS_FALLIDOS);
  assert.equal(bloqueos[0]?.bloqueado_hasta, bloqueado.bloqueadoHasta);

  // Con la cuenta bloqueada, una contraseña correcta tampoco entra ni incrementa.
  const antesDeBloqueada = leerEstado(ADMIN_ID);
  const bloqueada = await loginActions.default(
    eventoLogin("admin", "Correcta123", jarLogin) as never,
  );
  assert.equal(estadoHttp(bloqueada), 423);
  assert.match(mensajeError(bloqueada), /Cuenta bloqueada/i);
  assert.deepEqual(
    leerEstado(ADMIN_ID),
    antesDeBloqueada,
    "un intento bloqueado no debe incrementar el contador",
  );
  assert.equal(
    jarLogin.get("session"),
    undefined,
    "un intento bloqueado no debe emitir sesión",
  );

  const intentoBloqueado = leerMetadata("login_fallido").find(
    (metadata) => metadata.motivo === "cuenta_bloqueada",
  );
  assert.ok(intentoBloqueado, "el intento bloqueado debe quedar auditado");
  assert.equal(intentoBloqueado.intentos, MAX_INTENTOS_FALLIDOS);
  assert.equal(
    intentoBloqueado.bloqueado_hasta,
    antesDeBloqueada.bloqueadoHasta,
  );

  // 3. Un bloqueo vencido permite reintentar y un fallo arranca en 1.
  actualizarEstado(ADMIN_ID, MAX_INTENTOS_FALLIDOS, Math.floor(Date.now() / 1000) - 1);
  const reabierto = await loginActions.default(
    eventoLogin("admin", "Incorrecta123", jarLogin) as never,
  );
  assert.equal(estadoHttp(reabierto), 400);
  assert.equal(leerEstado(ADMIN_ID).intentosFallidos, 1);
  assert.equal(leerEstado(ADMIN_ID).bloqueadoHasta, null);

  // 4. Un login correcto limpia intentos y bloqueo.
  actualizarEstado(ADMIN_ID, 3, null);
  const jarCorrecto = crearCookies();
  const correcto = await capturarRedireccion(
    loginActions.default(
      eventoLogin("admin", "Correcta123", jarCorrecto) as never,
    ),
  );
  assert.equal(correcto.redireccion?.status, 303);
  assert.equal(correcto.redireccion?.location, "/app");
  assert.deepEqual(leerEstado(ADMIN_ID), {
    intentosFallidos: 0,
    bloqueadoHasta: null,
  });
  assert.ok(jarCorrecto.get("session"), "el login correcto debe emitir sesión");

  // 5. Un usuario inexistente no crea filas.
  const usuariosAntes = contarUsuarios();
  const inexistente = await loginActions.default(
    eventoLogin("fantasma", "Incorrecta123") as never,
  );
  assert.equal(estadoHttp(inexistente), 400);
  assert.equal(contarUsuarios(), usuariosAntes);

  // 6. Un usuario inactivo conserva su respuesta, pero el acierto limpia intentos.
  actualizarEstado(INACTIVO_ID, 2, null);
  const inactivo = await loginActions.default(
    eventoLogin("inactivo", "Inactivo123") as never,
  );
  assert.equal(estadoHttp(inactivo), 403);
  assert.deepEqual(leerEstado(INACTIVO_ID), {
    intentosFallidos: 0,
    bloqueadoHasta: null,
  });

  // 7. Cambiar la contraseña desde una sesión válida también limpia el bloqueo.
  actualizarEstado(ADMIN_ID, 4, null);
  const jarConfig = crearCookies();
  const configuracion = await configActions.password(
    eventoConUsuario(
      {
        id: ADMIN_ID,
        username: "admin",
        role: "administrador",
        mustChangePassword: true,
        passwordChanged: false,
      },
      new Map([
        ["new-password", "ConfigNueva123"],
        ["confirm-password", "ConfigNueva123"],
      ]),
      jarConfig,
    ) as never,
  );
  assert.equal(
    (configuracion as { success?: boolean }).success,
    true,
    "el cambio de contraseña debe ser exitoso",
  );
  assert.deepEqual(leerEstado(ADMIN_ID), {
    intentosFallidos: 0,
    bloqueadoHasta: null,
  });
  assert.equal(
    await verifyPassword("ConfigNueva123", leerHash(ADMIN_ID)),
    true,
    "la contraseña debe haberse actualizado",
  );

  // 8. La recuperación limpia el bloqueo del usuario recuperado.
  actualizarEstado(
    OPERADOR_ID,
    MAX_INTENTOS_FALLIDOS,
    Math.floor(Date.now() / 1000) + 600,
  );
  const tokenRecuperacion = await generateRecoveryToken(String(OPERADOR_ID));
  const jarRecuperacion = crearCookies();
  jarRecuperacion.set("recovery", tokenRecuperacion);
  const recuperacion = await recoveryActions.reset(
    eventoRecovery(
      new Map([
        ["new-password", "Recuperada123"],
        ["confirm-password", "Recuperada123"],
      ]),
      jarRecuperacion,
    ) as never,
  );
  assert.equal(
    (recuperacion as { success?: boolean }).success,
    true,
    "la recuperación debe ser exitosa",
  );
  assert.deepEqual(leerEstado(OPERADOR_ID), {
    intentosFallidos: 0,
    bloqueadoHasta: null,
  });
  assert.equal(
    await verifyPassword("Recuperada123", leerHash(OPERADOR_ID)),
    true,
    "la recuperación debe actualizar la contraseña",
  );

  // 9. El administrador desbloquea manualmente y queda auditado.
  actualizarEstado(
    OPERADOR_ID,
    MAX_INTENTOS_FALLIDOS,
    Math.floor(Date.now() / 1000) + 600,
  );
  const desbloqueo = await userActions.desbloquear(
    eventoConUsuario(
      { id: ADMIN_ID, username: "admin", role: "administrador" },
      new Map([["id", String(OPERADOR_ID)]]),
    ) as never,
  );
  assert.equal(
    (desbloqueo as { success?: boolean }).success,
    true,
    "el desbloqueo debe ser exitoso",
  );
  assert.match(
    (desbloqueo as { notification?: string }).notification ?? "",
    /desbloqueado/i,
  );
  assert.deepEqual(leerEstado(OPERADOR_ID), {
    intentosFallidos: 0,
    bloqueadoHasta: null,
  });
  assert.equal(contarEventos("desbloquear"), 1);

  // Un operador no puede usar la acción de desbloqueo.
  let denegado: { status?: number } | null = null;
  try {
    await userActions.desbloquear(
      eventoConUsuario(
        { id: OPERADOR_ID, username: "operador", role: "operador" },
        new Map([["id", String(ADMIN_ID)]]),
      ) as never,
    );
  } catch (error) {
    denegado = error as { status?: number };
  }
  assert.equal(denegado?.status, 403, "un operador no debe desbloquear cuentas");

  // 10. Auditoría: los eventos esperados quedaron registrados.
  assert.ok(
    contarEventos("login_fallido") >= 5,
    "cada fallo de login debe quedar auditado",
  );
  assert.equal(contarEventos("cuenta_bloqueada"), 1);
  assert.equal(contarEventos("password_cambiada"), 1);
  assert.equal(contarEventos("password_recuperada"), 1);
  assert.equal(contarEventos("desbloquear"), 1);
}
