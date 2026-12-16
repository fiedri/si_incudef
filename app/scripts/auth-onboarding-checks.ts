import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { DB_PATH } from "$lib/server/db";
import { generateToken, verifyToken } from "$lib/server/auth/jwt";
import {
  incrementSessionEpoch,
  readSessionEpoch,
} from "$lib/server/auth/session-epoch";
import { verifyPassword } from "$lib/server/auth/password";
import { handle } from "../src/hooks.server";
import { actions, load } from "../src/routes/auth/config/+page.server";

const USER_ID = 1;

type UsuarioSesion = {
  id: number;
  username: string;
  role: "administrador" | "operador";
  mustChangePassword: boolean;
  passwordChanged: boolean;
};

function abrirDb(): Database.Database {
  return new Database(DB_PATH, { readonly: true, fileMustExist: true });
}

function leerFlag(): number {
  const db = abrirDb();
  try {
    const fila = db
      .prepare("SELECT must_change_password AS valor FROM usuarios WHERE id = ?")
      .get(USER_ID) as { valor: number };
    return Number(fila.valor);
  } finally {
    db.close();
  }
}

function leerHashPassword(): string {
  const db = abrirDb();
  try {
    const fila = db
      .prepare("SELECT password_hash AS valor FROM usuarios WHERE id = ?")
      .get(USER_ID) as { valor: string };
    return fila.valor;
  } finally {
    db.close();
  }
}

function contarRespuestas(): number {
  const db = abrirDb();
  try {
    const fila = db
      .prepare("SELECT COUNT(*) AS total FROM question_answer WHERE id_usuario = ?")
      .get(USER_ID) as { total: number };
    return Number(fila.total);
  } finally {
    db.close();
  }
}

function leerRespuesta(idPregunta: number): string {
  const db = abrirDb();
  try {
    const fila = db
      .prepare(
        "SELECT respuesta_hash AS valor FROM question_answer WHERE id_usuario = ? AND id_pregunta = ?",
      )
      .get(USER_ID, idPregunta) as { valor: string };
    return fila.valor;
  } finally {
    db.close();
  }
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

function usuario(overrides: Partial<UsuarioSesion> = {}): UsuarioSesion {
  return {
    id: USER_ID,
    username: "admin",
    role: "administrador",
    mustChangePassword: true,
    passwordChanged: false,
    ...overrides,
  };
}

function eventoConfig({
  user,
  cookies,
  form,
}: {
  user: UsuarioSesion;
  cookies: ReturnType<typeof crearCookies>;
  form: Map<string, string>;
}) {
  return {
    locals: { user },
    cookies,
    request: { formData: async () => form },
  };
}

function formularioPassword() {
  return new Map([
    ["new-password", "NuevaClave123"],
    ["confirm-password", "NuevaClave123"],
  ]);
}

function formularioPreguntas() {
  return new Map([
    ["question-1", "1"],
    ["answer-1", "Respuesta uno"],
    ["question-2", "2"],
    ["answer-2", "Respuesta dos"],
    ["question-3", "3"],
    ["answer-3", "Respuesta tres"],
  ]);
}

async function ejecutarHandle(pathname: string, cookies: ReturnType<typeof crearCookies>) {
  const event = {
    locals: {} as App.Locals,
    cookies,
    url: new URL(`http://localhost${pathname}`),
  };
  let resolvio = false;

  try {
    const resultado = await handle({
      event,
      resolve: async () => {
        resolvio = true;
        return "ok";
      },
    });
    return { resultado, resolvio, redireccion: null, locals: event.locals };
  } catch (error) {
    return {
      resultado: null,
      resolvio,
      redireccion: error as { location?: string },
      locals: event.locals,
    };
  }
}

export async function run(): Promise<void> {
  assert.equal(leerFlag(), 1, "el usuario debe iniciar con must_change_password = true");
  assert.equal(contarRespuestas(), 0, "el usuario no debe tener preguntas al inicio");

  const jar = crearCookies();

  // 1. Cambiar la contraseña NO debe limpiar el flag.
  const respuestaPassword = await actions.password(
    eventoConfig({
      user: usuario(),
      cookies: jar,
      form: formularioPassword(),
    }) as never,
  );
  assert.equal(
    (respuestaPassword as { success?: boolean }).success,
    true,
    "el cambio de contraseña debe ser exitoso",
  );
  assert.equal(leerFlag(), 1, "el flag debe seguir en true tras cambiar la contraseña");
  assert.equal(
    await verifyPassword("NuevaClave123", leerHashPassword()),
    true,
    "la contraseña debe haberse actualizado",
  );

  const tokenPaso1 = jar.get("session");
  assert.ok(tokenPaso1, "el paso 1 debe reemitir la sesión");
  const payloadPaso1 = await verifyToken(tokenPaso1);
  assert.equal(payloadPaso1?.mustChangePassword, true, "la sesión sigue obligada");
  assert.equal(payloadPaso1?.passwordChanged, true, "la sesión prueba el cambio de contraseña");

  // 2. Mientras el flag siga en true, /app debe redirigir a la configuración.
  const jarApp = crearCookies();
  jarApp.set("session", tokenPaso1);
  const guardiaApp = await ejecutarHandle("/app/cultores", jarApp);
  assert.equal(
    guardiaApp.redireccion?.location,
    "/auth/config",
    "/app debe quedar bloqueado hasta completar el onboarding",
  );
  assert.equal(guardiaApp.resolvio, false, "la petición a /app no debe resolverse");

  // 3. La página de configuración no debe redirigirse a sí misma.
  const guardiaConfig = await ejecutarHandle("/auth/config", jarApp);
  assert.equal(guardiaConfig.redireccion, null, "/auth/config debe seguir accesible");
  assert.equal(guardiaConfig.resolvio, true, "/auth/config debe resolverse");

  // 4. Al refrescar, la página debe retomar el paso de preguntas.
  const datos = await load({
    locals: { user: usuario({ passwordChanged: true }) },
    cookies: jar,
  } as never);
  assert.equal(
    (datos as { passwordStepCompleted?: boolean }).passwordStepCompleted,
    true,
    "con la contraseña ya cambiada se debe retomar el paso 2",
  );

  // 5. Un POST directo a las preguntas sin prueba de contraseña debe fallar.
  const jarSinPrueba = crearCookies();
  const respuestaSinPrueba = await actions.questionSegurity(
    eventoConfig({
      user: usuario({ passwordChanged: false }),
      cookies: jarSinPrueba,
      form: formularioPreguntas(),
    }) as never,
  );
  assert.equal(
    (respuestaSinPrueba as { status?: number }).status,
    400,
    "no se deben guardar preguntas sin haber cambiado la contraseña",
  );
  assert.equal(leerFlag(), 1, "el flag no debe cambiar con el intento inválido");
  assert.equal(contarRespuestas(), 0, "no se deben insertar respuestas en el intento inválido");

  // 6. Con la prueba de la sesión, las preguntas se guardan y el flag se limpia.
  const respuestaPreguntas = await actions.questionSegurity(
    eventoConfig({
      user: usuario({ passwordChanged: true }),
      cookies: jar,
      form: formularioPreguntas(),
    }) as never,
  );
  assert.equal(
    (respuestaPreguntas as { success?: boolean }).success,
    true,
    "las preguntas deben guardarse",
  );
  assert.equal(leerFlag(), 0, "el flag debe limpiarse al guardar las preguntas");
  assert.equal(contarRespuestas(), 3, "se deben guardar las tres respuestas");
  assert.equal(
    await verifyPassword("Respuesta uno", leerRespuesta(1)),
    true,
    "la respuesta debe quedar hasheada",
  );

  const tokenFinal = jar.get("session");
  assert.ok(tokenFinal, "el paso 2 debe reemitir la sesión");
  const payloadFinal = await verifyToken(tokenFinal);
  assert.equal(payloadFinal?.mustChangePassword, false, "la sesión ya no está obligada");
  assert.equal(payloadFinal?.passwordChanged, undefined, "la prueba ya no debe viajar");

  // 7. Al completar ambos pasos, /app vuelve a estar disponible.
  const jarFinal = crearCookies();
  jarFinal.set("session", tokenFinal);
  const guardiaFinal = await ejecutarHandle("/app/cultores", jarFinal);
  assert.equal(guardiaFinal.redireccion, null, "/app debe quedar disponible");
  assert.equal(guardiaFinal.resolvio, true, "la petición a /app debe resolverse");

  // 8. La página de configuración redirige a /app cuando ya no hay pendientes.
  let redireccionConfig: { location?: string } | null = null;
  try {
    await load({
      locals: { user: usuario({ mustChangePassword: false, passwordChanged: false }) },
      cookies: jarFinal,
    } as never);
  } catch (error) {
    redireccionConfig = error as { location?: string };
  }
  assert.equal(
    redireccionConfig?.location,
    "/app",
    "la configuración debe redirigir a /app cuando ya está completa",
  );

  // Referencia explícita para que el token generado por la app sea válido.
  const tokenManual = await generateToken({
    id: USER_ID,
    username: "admin",
    role: "administrador",
    mustChangePassword: false,
  });
  assert.ok(await verifyToken(tokenManual), "el token de sesión debe ser verificable");

  // 9. La época de sesión invalida los tokens emitidos antes de una restauración.
  const epoch = readSessionEpoch();
  assert.equal(
    (await verifyToken(tokenManual))?.sessionEpoch,
    epoch,
    "el token de sesión debe llevar la época actual",
  );

  const jarEpoch = crearCookies();
  jarEpoch.set("session", tokenManual);
  const antesRestauracion = await ejecutarHandle("/app/cultores", jarEpoch);
  assert.equal(
    antesRestauracion.locals.user?.id,
    USER_ID,
    "un token con la época actual debe entrar",
  );

  incrementSessionEpoch();
  const jarVieja = crearCookies();
  jarVieja.set("session", tokenManual);
  const despuesRestauracion = await ejecutarHandle("/app/cultores", jarVieja);
  assert.equal(
    despuesRestauracion.locals.user,
    null,
    "un token con época anterior debe rechazarse",
  );
  assert.equal(
    jarVieja.get("session"),
    undefined,
    "la cookie rechazada debe borrarse",
  );
}
