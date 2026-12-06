import { eq } from "drizzle-orm";
import { db } from "$lib/server/db/index";
import * as schema from "$lib/server/db/schemas";
import {
  listarBitacora,
  obtenerResumenBitacora,
  registrarBitacora,
} from "$lib/server/db/repositories/bitacora.repositories";
import { camposCambiados, registrarEvento } from "$lib/server/bitacora";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEqual<T>(actual: T, expected: T, label: string): void {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) {
    throw new Error(`${label}: expected ${expectedJson}, got ${actualJson}`);
  }
}

type FakeEvent = { locals: { user: { id: number } | null } };

function eventoConUsuario(id: number): FakeEvent {
  return { locals: { user: { id } } };
}

function eventoAnonimo(): FakeEvent {
  return { locals: { user: null } };
}

export async function run(): Promise<void> {
  // Base de hoy para que las fechas sean deterministas en el resumen.
  const inicioHoy = Math.floor(
    new Date(new Date().setHours(0, 0, 0, 0)).getTime() / 1000,
  );
  const t0 = inicioHoy + 60;

  // Inserts autenticados y anónimos.
  await registrarBitacora({
    usuarioId: 1,
    modulo: "auth",
    accion: "login",
    descripcion: "Inició sesión",
    fechaHora: t0,
  });
  await registrarBitacora({
    usuarioId: null,
    modulo: "auth",
    accion: "login_fallido",
    descripcion: "Intento fallido para «fantasma»",
    resultado: "fallo",
    metadata: JSON.stringify({ motivo: "usuario_no_encontrado" }),
    fechaHora: t0 + 10,
  });
  await registrarBitacora({
    usuarioId: 2,
    modulo: "cultores",
    accion: "crear",
    entidad: "cultor",
    entidadId: 10,
    descripcion: "Registró el cultor Ana Pérez",
    metadata: JSON.stringify({ disciplinas: 2 }),
    fechaHora: t0 + 20,
  });
  await registrarBitacora({
    usuarioId: 1,
    modulo: "usuarios",
    accion: "actualizar",
    entidad: "usuario",
    entidadId: 2,
    descripcion: "Actualizó el usuario «operador01»",
    metadata: JSON.stringify({ rolAnterior: "operador", rolNuevo: "administrador" }),
    fechaHora: t0 + 30,
  });

  // Listado y join de usuario.
  const todos = await listarBitacora({ pageSize: 10 });
  assertEqual(todos.total, 4, "total inicial");
  assertEqual(todos.eventos.length, 4, "eventos iniciales");
  assertEqual(
    todos.eventos.map((evento) => evento.id),
    [4, 3, 2, 1],
    "orden fecha_hora DESC, id DESC",
  );
  assertEqual(todos.eventos[0].usuarioNombre, "admin", "join nombre admin");
  assertEqual(todos.eventos[0].usuarioRol, "administrador", "join rol admin");
  assertEqual(
    todos.eventos[1].usuarioNombre,
    "operador01",
    "join nombre operador",
  );
  assertEqual(todos.eventos[1].usuarioRol, "operador", "join rol operador");

  const anonimo = todos.eventos.find(
    (evento) => evento.accion === "login_fallido",
  );
  assert(anonimo, "falta el evento anónimo");
  assertEqual(anonimo.usuarioId, null, "anónimo usuarioId null");
  assertEqual(anonimo.usuarioNombre, null, "anónimo usuarioNombre null");
  assertEqual(anonimo.usuarioRol, null, "anónimo usuarioRol null");
  assertEqual(anonimo.resultado, "fallo", "anónimo resultado fallo");

  // Filtros.
  const soloCultores = await listarBitacora({ modulo: "cultores", pageSize: 10 });
  assertEqual(soloCultores.total, 1, "filtro módulo total");
  assertEqual(soloCultores.eventos[0].accion, "crear", "filtro módulo acción");

  const fallos = await listarBitacora({ resultado: "fallo", pageSize: 10 });
  assertEqual(fallos.total, 1, "filtro resultado total");

  const porDescripcion = await listarBitacora({ q: "Ana Pérez", pageSize: 10 });
  assertEqual(porDescripcion.total, 1, "filtro texto en descripción");

  const porAccion = await listarBitacora({ q: "login", pageSize: 10 });
  assertEqual(porAccion.total, 2, "filtro texto en acción");

  const porUsuario = await listarBitacora({ q: "operador01", pageSize: 10 });
  assertEqual(porUsuario.total, 2, "filtro texto en username");

  const rango = await listarBitacora({
    desde: t0 + 15,
    hasta: t0 + 25,
    pageSize: 10,
  });
  assertEqual(rango.total, 1, "filtro rango total");
  assertEqual(rango.eventos[0].entidadId, 10, "filtro rango evento");

  // Paginación.
  const pagina1 = await listarBitacora({ page: 1, pageSize: 2 });
  const pagina2 = await listarBitacora({ page: 2, pageSize: 2 });
  const pagina3 = await listarBitacora({ page: 3, pageSize: 2 });
  assertEqual(pagina1.total, 4, "paginación total");
  assertEqual(pagina1.totalPaginas, 2, "paginación totalPaginas");
  assertEqual(pagina1.eventos.length, 2, "página 1 tamaño");
  assertEqual(pagina2.eventos.length, 2, "página 2 tamaño");
  assertEqual(pagina3.pagina, 2, "página fuera de rango se ajusta a la última");
  assertEqual(pagina3.eventos.length, 2, "página fuera de rango devuelve la última");
  assertEqual(pagina1.eventos[0].id, 4, "página 1 primer id");
  assertEqual(pagina2.eventos[0].id, 2, "página 2 primer id");

  const todosSinPaginar = await listarBitacora({ pageSize: null });
  assertEqual(todosSinPaginar.eventos.length, 4, "listado completo sin paginación");
  assertEqual(todosSinPaginar.total, 4, "listado completo total");

  // Resumen (antes de borrar usuarios y agregar más eventos).
  const resumen = await obtenerResumenBitacora();
  assertEqual(resumen.total, 4, "resumen total");
  assertEqual(resumen.hoy, 4, "resumen hoy");
  assertEqual(resumen.usuariosAuditados, 2, "resumen usuarios auditados");
  assertEqual(resumen.fallos, 1, "resumen fallos");

  // Metadata JSON.
  const conMetadata = todos.eventos.find((evento) => evento.accion === "crear");
  assert(conMetadata, "falta el evento con metadata");
  assertEqual(
    JSON.parse(conMetadata.metadata ?? "null"),
    { disciplinas: 2 },
    "metadata JSON",
  );

  // El log sobrevive al borrado del usuario: el LEFT JOIN deja el nombre en null.
  await db.delete(schema.usuarios).where(eq(schema.usuarios.id, 2));
  const despuesDelBorrado = await listarBitacora({ modulo: "cultores", pageSize: 10 });
  assertEqual(despuesDelBorrado.total, 1, "evento sobrevive al borrado");
  assertEqual(
    despuesDelBorrado.eventos[0].usuarioNombre,
    null,
    "usuario borrado ya no se resuelve",
  );

  // Helper: trunca la descripción a 1000 caracteres.
  await registrarEvento(eventoConUsuario(1), {
    modulo: "auth",
    accion: "login",
    descripcion: "x".repeat(1500),
  });
  const recientes = await listarBitacora({ pageSize: 1 });
  assertEqual(
    recientes.eventos[0].descripcion.length,
    1000,
    "truncamiento a 1000 caracteres",
  );

  // Helper: describe el usuario por defecto y permite override nulo.
  await registrarEvento(eventoConUsuario(1), {
    modulo: "auth",
    accion: "logout",
    descripcion: "Cerró sesión",
  });
  await registrarEvento(eventoAnonimo(), {
    usuarioId: null,
    modulo: "auth",
    accion: "login_fallido",
    resultado: "fallo",
    descripcion: "Fallo anónimo",
  });
  const helper = await listarBitacora({ q: "Cerró sesión", pageSize: 5 });
  assertEqual(helper.eventos[0].usuarioId, 1, "helper toma usuario de locals");
  const anonimoHelper = await listarBitacora({ q: "Fallo anónimo", pageSize: 5 });
  assertEqual(anonimoHelper.eventos[0].usuarioId, null, "helper override nulo");

  // Helper: nunca lanza aunque falle el evento.
  let lanzo = false;
  try {
    const roto = {
      get locals(): never {
        throw new Error("boom");
      },
    };
    await registrarEvento(roto as never, {
      modulo: "auth",
      accion: "login",
      descripcion: "Evento roto",
    });
  } catch {
    lanzo = true;
  }
  assertEqual(lanzo, false, "registrarEvento no lanza");

  // Helper puro de campos cambiados.
  assertEqual(
    camposCambiados({ a: 1, b: "x", c: null }, { a: 2, b: "x", c: undefined }, [
      "a",
      "b",
      "c",
    ]),
    ["a"],
    "camposCambiados",
  );
}
