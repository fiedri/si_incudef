import {
  listarCultoresPaginado,
  obtenerResumenCultores,
} from "$lib/server/db/repositories/cultores.repositories";
import {
  buscarCultoresParaIntegrante,
  listarAgrupacionesPaginado,
  obtenerResumenAgrupaciones,
} from "$lib/server/db/repositories/agrupaciones.repositories";
import {
  contarBitacora,
  listarBitacoraPaginado,
} from "$lib/server/db/repositories/bitacora.repositories";
import {
  listarUsuariosPaginado,
  obtenerResumenUsuarios,
} from "$lib/server/db/repositories/users.repositories";
import {
  obtenerCultoresRecientes,
  obtenerDisciplinasDestacadas,
  obtenerEstadisticasDashboard,
} from "$lib/server/db/repositories/dashboard.repositories";
import { load as dashboardLoad } from "../src/routes/app/+page.server";
import { parseDataTableQuery } from "$lib/server/api/datatable";
import { GET as datatableGET } from "../src/routes/app/cultores/datatable/+server";
import { GET as agrupacionesDatatableGET } from "../src/routes/app/agrupaciones/datatable/+server";
import { GET as agrupacionesCultoresGET } from "../src/routes/app/agrupaciones/cultores/+server";
import { GET as bitacoraDatatableGET } from "../src/routes/app/(admin)/bitacora/datatable/+server";
import { GET as usuariosDatatableGET } from "../src/routes/app/(admin)/users/datatable/+server";
import {
  obtenerResumenGeneralReporte,
  obtenerAniosDisponiblesReporte,
  obtenerCultoresReporte,
  obtenerVistaPreviaCultoresReporte,
} from "$lib/server/db/repositories/reportes.repositories";
import { load as reportesLoad } from "../src/routes/app/reportes/+page.server";
import { GET as reportesExcelGET } from "../src/routes/app/reportes/exportar/excel/+server";
import { GET as reportesPdfGET } from "../src/routes/app/reportes/exportar/pdf/+server";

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

function makeEvent(url: string, user: { id: number } | null) {
  return {
    url: new URL(url),
    locals: { user },
  } as never;
}

async function readJson(response: Response) {
  return (await response.json()) as any;
}

export async function run(): Promise<void> {
  const resumen = await obtenerResumenCultores();
  assertEqual(resumen, { total: 5000, activos: 4500, inactivos: 450, fallecidos: 50 }, "resumen cultores");

  const pagina10 = await listarCultoresPaginado({ start: 0, length: 10, sort: "nombres", dir: "asc" });
  assertEqual(pagina10.total, 5000, "total");
  assertEqual(pagina10.filtered, 5000, "filtered sin filtros");
  assertEqual(pagina10.rows.length, 10, "page size 10");
  assert(pagina10.rows.every((r: any) => Array.isArray(r.disciplinas) && r.disciplinas.length > 0), "cada fila tiene disciplinas");

  const pagina25 = await listarCultoresPaginado({ start: 0, length: 25, sort: "nombres", dir: "asc" });
  assertEqual(pagina25.rows.length, 25, "page size 25");

  const ultima = await listarCultoresPaginado({ start: 4990, length: 25, sort: "nombres", dir: "asc" });
  assertEqual(ultima.rows.length, 10, "última página remainder");
  assertEqual(ultima.filtered, 5000, "filtered última página");

  const porNombre = await listarCultoresPaginado({ q: "Nombre0001", start: 0, length: 10 });
  assertEqual(porNombre.filtered, 1, "búsqueda por nombre devuelve 1");
  assertEqual(porNombre.rows[0]?.nombres, "Nombre0001", "nombre encontrado");

  const porCedula = await listarCultoresPaginado({ q: "10000001", start: 0, length: 10 });
  assertEqual(porCedula.filtered, 1, "búsqueda por cédula devuelve 1");

  const activos = await listarCultoresPaginado({ estadoCultor: "activo", start: 0, length: 10 });
  assertEqual(activos.filtered, 4500, "filtro estado activo");

  const fallecidos = await listarCultoresPaginado({ estadoCultor: "fallecido", start: 0, length: 10 });
  assertEqual(fallecidos.filtered, 50, "filtro estado fallecido");

  const musica = await listarCultoresPaginado({ disciplinaId: 1, start: 0, length: 10 });
  assertEqual(musica.filtered, 2000, "filtro disciplina música");

  const parroquia3 = await listarCultoresPaginado({ parroquiaId: 3, start: 0, length: 10 });
  assertEqual(parroquia3.filtered, 1666, "filtro parroquia");
  assert(parroquia3.rows.every((r: any) => r.parroquia === "Cabudare"), "parroquia coincide");

  const municipio1 = await listarCultoresPaginado({ municipioId: 1, start: 0, length: 10 });
  assertEqual(municipio1.filtered, 3334, "filtro municipio");

  const estado1 = await listarCultoresPaginado({ estadoId: 1, start: 0, length: 10 });
  assertEqual(estado1.filtered, 5000, "filtro estado");

  const porCedulaDesc = await listarCultoresPaginado({ sort: "cedula", dir: "desc", start: 0, length: 10 });
  assertEqual(porCedulaDesc.rows[0]?.cedula, "10005000", "orden cédula desc primer valor");

  const porEdad = await listarCultoresPaginado({ sort: "edad", dir: "asc", start: 0, length: 10 });
  assertEqual(porEdad.rows.length, 10, "orden edad no falla");

  // Helper parse.
  const parsed = parseDataTableQuery(new URL("http://localhost/app/cultores/datatable?draw=7&start=20&length=25&search[value]=+Ana+&order[0][column]=1&order[0][dir]=desc&columns[1][name]=cedula&columns[1][data]=cedula"));
  assertEqual(parsed.draw, 7, "parse draw");
  assertEqual(parsed.start, 20, "parse start");
  assertEqual(parsed.length, 25, "parse length");
  assertEqual(parsed.search, "Ana", "parse search trim");
  assertEqual(parsed.orderColumn, "cedula", "parse order column name");
  assertEqual(parsed.orderDir, "desc", "parse order dir");

  const parsedClamp = parseDataTableQuery(new URL("http://localhost/x?draw=1&start=-5&length=999&order[0][dir]=INVALID"));
  assertEqual(parsedClamp.start, 0, "parse start clamp");
  assertEqual(parsedClamp.length, 100, "parse length clamp");
  assertEqual(parsedClamp.orderDir, "asc", "parse dir fallback");

  // Endpoint.
  const anon = await datatableGET(makeEvent("http://localhost/app/cultores/datatable?draw=1&start=0&length=10", null));
  assertEqual(anon.status, 401, "endpoint 401 anónimo");
  const anonBody = await readJson(anon);
  assertEqual(anonBody.message, "No autorizado", "mensaje 401");

  const adminRes = await datatableGET(makeEvent(
    "http://localhost/app/cultores/datatable?draw=3&start=0&length=10&search[value]=&order[0][column]=0&order[0][dir]=asc&columns[0][data]=nombres&columns[0][name]=nombres&columns[1][data]=cedula&columns[1][name]=cedula",
    { id: 1 },
  ));
  assertEqual(adminRes.status, 200, "endpoint 200 admin");
  assertEqual(adminRes.headers.get("cache-control"), "no-store", "cache-control admin");
  const adminBody = await readJson(adminRes);
  assertEqual(adminBody.draw, 3, "echo draw");
  assertEqual(adminBody.recordsTotal, 5000, "recordsTotal");
  assertEqual(adminBody.recordsFiltered, 5000, "recordsFiltered sin filtro");
  assertEqual(adminBody.data.length, 10, "data length 10");
  assert(Array.isArray(adminBody.data[0].detalle?.disciplinas), "detalle.disciplinas presente");
  assertEqual(adminBody.data[0].detalle.tipoCedula, "V", "detalle tipoCedula presente");
  assert(typeof adminBody.data[0].detalle.cedula === "string", "detalle cédula raw presente");
  assert(typeof adminBody.data[0].nombres === "string" && adminBody.data[0].nombres.includes(" "), "nombre display incluye apellidos");

  const opRes = await datatableGET(makeEvent(
    "http://localhost/app/cultores/datatable?draw=4&start=0&length=25&search[value]=Nombre0002&order[0][column]=1&order[0][dir]=desc&columns[0][data]=nombres&columns[0][name]=nombres&columns[1][data]=cedula&columns[1][name]=cedula",
    { id: 2 },
  ));
  assertEqual(opRes.status, 200, "endpoint 200 operador");
  const opBody = await readJson(opRes);
  assertEqual(opBody.draw, 4, "draw operador");
  assertEqual(opBody.recordsTotal, 5000, "recordsTotal operador");
  assertEqual(opBody.recordsFiltered, 1, "recordsFiltered búsqueda");
  assertEqual(opBody.data.length, 1, "data length búsqueda");

  const filteredRes = await datatableGET(makeEvent(
    "http://localhost/app/cultores/datatable?draw=5&start=0&length=10&search[value]=&estadoCultor=activo&disciplinaId=1&estadoId=1&order[0][column]=1&order[0][dir]=desc&columns[0][data]=nombres&columns[0][name]=nombres&columns[1][data]=cedula&columns[1][name]=cedula",
    { id: 1 },
  ));
  assertEqual(filteredRes.status, 200, "endpoint filtrado 200");
  const filteredBody = await readJson(filteredRes);
  // activos en estado 1 con disciplina 1: activos=4500, todos en estado 1, disciplina 1 total 2000.
  // Intersección: disciplina1 ids son i%3==0 (1666) plus i%15 in {5,10} extras; easier assert via repo logic equivalence.
  // Compute expected: count cultores where estadoCultor activo and (has disciplina 1) and estado 1.
  // disciplina 1 base: i%3==0 => 1666, of which i%100==0 are fallecidos (50) and i%10==0 not %100 are inactivos (117?) wait.
  // Better compute directly.
  const expected = await listarCultoresPaginado({ estadoCultor: "activo", disciplinaId: 1, estadoId: 1, start: 0, length: 10, sort: "cedula", dir: "desc" });
  assertEqual(filteredBody.recordsTotal, 5000, "recordsTotal filtrado");
  assertEqual(filteredBody.recordsFiltered, expected.filtered, "recordsFiltered filtrado");
  assertEqual(filteredBody.data.length, 10, "data length filtrado");
  assertEqual(filteredBody.data[0].detalle.cedula, expected.rows[0]?.cedula, "orden filtrado por cedula desc");
  assert(filteredBody.data.every((r: any) => r.estatus === "activo"), "estatus filtrado activo");

  // ---- S3: agrupaciones server-side ----
  const resumenAgrupaciones = await obtenerResumenAgrupaciones();
  assertEqual(
    resumenAgrupaciones,
    { total: 500, integrantes: 1000 },
    "resumen agrupaciones",
  );

  const agrPagina10 = await listarAgrupacionesPaginado({
    start: 0,
    length: 10,
    sort: "nombre",
    dir: "asc",
  });
  assertEqual(agrPagina10.total, 500, "agrupaciones total");
  assertEqual(agrPagina10.filtered, 500, "agrupaciones filtered sin filtros");
  assertEqual(agrPagina10.rows.length, 10, "agrupaciones page size 10");
  assertEqual(agrPagina10.rows[0].nombre, "Agrupación 001", "agrupaciones orden nombre asc");
  assertEqual(agrPagina10.rows[0].miembros.length, 2, "agrupación primera fila 2 miembros");
  assertEqual(agrPagina10.rows[0].integrantes, 2, "agrupación primera fila integrantes count");
  assertEqual(
    agrPagina10.rows[0].miembros
      .map((miembro: any) => miembro.id)
      .sort((a: number, b: number) => a - b),
    [1, 501],
    "miembros solo de la agrupación de la página",
  );
  assert(
    agrPagina10.rows.every((fila: any) => fila.disciplinas.length === 1),
    "cada agrupación tiene 1 disciplina",
  );
  assertEqual(
    agrPagina10.rows.reduce((acc: number, fila: any) => acc + fila.integrantes, 0),
    20,
    "integrantes solo de la página (10 agrupaciones x 2)",
  );

  const agrPagina25 = await listarAgrupacionesPaginado({
    start: 0,
    length: 25,
    sort: "nombre",
    dir: "asc",
  });
  assertEqual(agrPagina25.rows.length, 25, "agrupaciones page size 25");

  const agrUltima = await listarAgrupacionesPaginado({
    start: 490,
    length: 25,
    sort: "nombre",
    dir: "asc",
  });
  assertEqual(agrUltima.rows.length, 10, "agrupaciones última página remainder");

  const agrDesc = await listarAgrupacionesPaginado({
    start: 0,
    length: 10,
    sort: "nombre",
    dir: "desc",
  });
  assertEqual(agrDesc.rows[0].nombre, "Agrupación 500", "agrupaciones orden nombre desc");

  const agrBusqueda = await listarAgrupacionesPaginado({
    q: "Agrupación 001",
    start: 0,
    length: 10,
  });
  assertEqual(agrBusqueda.filtered, 1, "agrupaciones búsqueda por nombre");
  assertEqual(agrBusqueda.rows[0]?.nombre, "Agrupación 001", "agrupaciones nombre encontrado");

  const agrDescripcion = await listarAgrupacionesPaginado({
    q: "Descripción 499",
    start: 0,
    length: 10,
  });
  assertEqual(agrDescripcion.filtered, 1, "agrupaciones búsqueda por descripción");

  const agrMusica = await listarAgrupacionesPaginado({
    q: "Música",
    start: 0,
    length: 10,
  });
  assertEqual(agrMusica.filtered, 166, "agrupaciones búsqueda por disciplina");

  const agrDisciplina = await listarAgrupacionesPaginado({
    disciplinaId: 1,
    start: 0,
    length: 10,
  });
  assertEqual(agrDisciplina.filtered, 166, "agrupaciones filtro disciplina 1");
  assert(
    agrDisciplina.rows.every((fila: any) =>
      fila.disciplinas.some((disciplina: any) => disciplina.id === 1)
    ),
    "agrupaciones filtro disciplina coincide",
  );

  const agrIntegrantesOrden = await listarAgrupacionesPaginado({
    sort: "integrantes",
    dir: "desc",
    start: 0,
    length: 10,
  });
  assertEqual(agrIntegrantesOrden.rows.length, 10, "agrupaciones orden integrantes no falla");

  // Endpoint agrupaciones/datatable.
  const agrAnon = await agrupacionesDatatableGET(
    makeEvent("http://localhost/app/agrupaciones/datatable?draw=1&start=0&length=10", null),
  );
  assertEqual(agrAnon.status, 401, "agrupaciones endpoint 401 anónimo");
  assertEqual((await readJson(agrAnon)).message, "No autorizado", "agrupaciones mensaje 401");

  const agrRes = await agrupacionesDatatableGET(
    makeEvent(
      "http://localhost/app/agrupaciones/datatable?draw=2&start=0&length=10&search[value]=&order[0][column]=0&order[0][dir]=asc&columns[0][data]=nombre&columns[0][name]=nombre&columns[1][data]=disciplinas&columns[1][name]=disciplinas&columns[2][data]=integrantes&columns[2][name]=integrantes",
      { id: 1 },
    ),
  );
  assertEqual(agrRes.status, 200, "agrupaciones endpoint 200");
  assertEqual(agrRes.headers.get("cache-control"), "no-store", "agrupaciones cache-control");
  const agrBody = await readJson(agrRes);
  assertEqual(agrBody.draw, 2, "agrupaciones echo draw");
  assertEqual(agrBody.recordsTotal, 500, "agrupaciones recordsTotal");
  assertEqual(agrBody.recordsFiltered, 500, "agrupaciones recordsFiltered");
  assertEqual(agrBody.data.length, 10, "agrupaciones data length");
  assert(Array.isArray(agrBody.data[0].detalle?.miembros), "agrupaciones detalle miembros presente");
  assert(
    Array.isArray(agrBody.data[0].detalle?.disciplinas),
    "agrupaciones detalle disciplinas presente",
  );
  assertEqual(agrBody.data[0].detalle.integrantes, 2, "agrupaciones detalle integrantes");
  assert(
    typeof agrBody.data[0].disciplinas === "string" &&
      agrBody.data[0].disciplinas.length > 0,
    "agrupaciones display disciplinas",
  );

  const agrBusquedaRes = await agrupacionesDatatableGET(
    makeEvent(
      "http://localhost/app/agrupaciones/datatable?draw=3&start=0&length=10&search[value]=Agrupación 001&order[0][column]=0&order[0][dir]=asc&columns[0][data]=nombre&columns[0][name]=nombre",
      { id: 1 },
    ),
  );
  assertEqual((await readJson(agrBusquedaRes)).recordsFiltered, 1, "agrupaciones endpoint búsqueda");

  const agrFiltroRes = await agrupacionesDatatableGET(
    makeEvent(
      "http://localhost/app/agrupaciones/datatable?draw=4&start=0&length=10&search[value]=&disciplinaId=1&order[0][column]=0&order[0][dir]=asc&columns[0][data]=nombre&columns[0][name]=nombre",
      { id: 1 },
    ),
  );
  assertEqual((await readJson(agrFiltroRes)).recordsFiltered, 166, "agrupaciones endpoint filtro disciplina");

  // Endpoint agrupaciones/cultores (búsqueda del modal de integrantes).
  const cultAnon = await agrupacionesCultoresGET(
    makeEvent("http://localhost/app/agrupaciones/cultores?q=Nombre0001", null),
  );
  assertEqual(cultAnon.status, 401, "agrupaciones cultores 401 anónimo");

  const cultRes = await agrupacionesCultoresGET(
    makeEvent("http://localhost/app/agrupaciones/cultores?q=Nombre0001", { id: 1 }),
  );
  assertEqual(cultRes.status, 200, "agrupaciones cultores 200");
  assertEqual(
    cultRes.headers.get("cache-control"),
    "no-store",
    "agrupaciones cultores cache-control",
  );
  const cultBody = await readJson(cultRes);
  assertEqual(cultBody.length, 1, "búsqueda integrante por nombre");
  assertEqual(cultBody[0].estadoCultor, "activo", "búsqueda integrante activo");
  assert(Array.isArray(cultBody[0].disciplinas), "búsqueda integrante disciplinas");

  const cultLimit = await agrupacionesCultoresGET(
    makeEvent("http://localhost/app/agrupaciones/cultores?q=Nombre", { id: 1 }),
  );
  const cultLimitBody = await readJson(cultLimit);
  assertEqual(cultLimitBody.length, 20, "búsqueda integrantes límite 20");
  assert(
    cultLimitBody.every((cultor: any) => cultor.estadoCultor === "activo"),
    "búsqueda integrantes solo activos",
  );
  assert(
    cultLimitBody.every((cultor: any) => cultor.estadoCultor !== "fallecido"),
    "búsqueda integrantes sin fallecidos",
  );

  const cultFallecido = await agrupacionesCultoresGET(
    makeEvent("http://localhost/app/agrupaciones/cultores?q=Nombre0100", { id: 1 }),
  );
  assertEqual((await readJson(cultFallecido)).length, 0, "búsqueda integrantes excluye fallecidos");

  const cultDetalle = await agrupacionesCultoresGET(
    makeEvent("http://localhost/app/agrupaciones/cultores?id=1", { id: 1 }),
  );
  assertEqual(cultDetalle.status, 200, "detalle cultor 200");
  const cultDetalleBody = await readJson(cultDetalle);
  assertEqual(cultDetalleBody.cultor?.id, 1, "detalle cultor id");
  assert(Array.isArray(cultDetalleBody.cultor?.disciplinas), "detalle cultor disciplinas");
  assert(typeof cultDetalleBody.cultor?.estado === "string", "detalle cultor estado nombre");

  // ---- S4: bitácora server-side ----
  const totalBitacora = await contarBitacora();
  assertEqual(totalBitacora, 10000, "contarBitacora total");

  const bitPagina10 = await listarBitacoraPaginado({
    start: 0,
    length: 10,
    sort: "fechaHora",
    dir: "desc",
  });
  assertEqual(bitPagina10.total, 10000, "bitácora total");
  assertEqual(bitPagina10.filtered, 10000, "bitácora filtered sin filtros");
  assertEqual(bitPagina10.rows.length, 10, "bitácora page size 10");
  assertEqual(bitPagina10.rows[0]?.id, 10000, "bitácora orden fecha desc primer id");
  assertEqual(bitPagina10.rows[9]?.id, 9991, "bitácora orden fecha desc décimo id");

  const bitPagina25 = await listarBitacoraPaginado({
    start: 0,
    length: 25,
    sort: "fechaHora",
    dir: "desc",
  });
  assertEqual(bitPagina25.rows.length, 25, "bitácora page size 25");

  const bitUltima = await listarBitacoraPaginado({
    start: 9990,
    length: 25,
    sort: "fechaHora",
    dir: "desc",
  });
  assertEqual(bitUltima.rows.length, 10, "bitácora última página remainder");
  assertEqual(bitUltima.rows[0]?.id, 10, "bitácora última página primer id");
  assertEqual(bitUltima.rows[9]?.id, 1, "bitácora última página último id");

  const bitAsc = await listarBitacoraPaginado({
    start: 0,
    length: 10,
    sort: "fechaHora",
    dir: "asc",
  });
  assertEqual(bitAsc.rows[0]?.id, 1, "bitácora orden fecha asc primer id");
  assertEqual(bitAsc.rows[9]?.id, 10, "bitácora orden fecha asc décimo id");

  const bitBusqueda = await listarBitacoraPaginado({
    q: "Evento 9999",
    start: 0,
    length: 10,
  });
  assertEqual(bitBusqueda.filtered, 1, "bitácora búsqueda por descripción");
  assertEqual(bitBusqueda.rows[0]?.id, 9999, "bitácora búsqueda id encontrado");

  const bitModulo = await listarBitacoraPaginado({
    modulo: "auth",
    start: 0,
    length: 10,
  });
  assertEqual(bitModulo.filtered, 5000, "bitácora filtro módulo auth");

  const bitResultado = await listarBitacoraPaginado({
    resultado: "fallo",
    start: 0,
    length: 10,
  });
  assertEqual(bitResultado.filtered, 100, "bitácora filtro resultado fallo");

  const toLocalDateStr = (epochSeconds: number): string => {
    const d = new Date(epochSeconds * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const desde = toLocalDateStr(1700000001);
  const hasta = toLocalDateStr(1700010000);
  const desdeTs = Math.floor(new Date(`${desde}T00:00:00`).getTime() / 1000);
  const hastaTs = Math.floor(new Date(`${hasta}T23:59:59`).getTime() / 1000);
  let expectedInRange = 0;
  for (let b = 1; b <= 10000; b++) {
    const ts = 1700000000 + b;
    if (ts >= desdeTs && ts <= hastaTs) expectedInRange++;
  }
  const bitRango = await listarBitacoraPaginado({
    desde,
    hasta,
    start: 0,
    length: 10,
  });
  assertEqual(bitRango.filtered, expectedInRange, "bitácora filtro rango de fechas");
  assert(bitRango.filtered > 0, "bitácora rango no vacío");

  const bitRangoVacio = await listarBitacoraPaginado({
    desde: "2030-01-01",
    hasta: "2030-12-31",
    start: 0,
    length: 10,
  });
  assertEqual(bitRangoVacio.filtered, 0, "bitácora rango futuro vacío");
  assertEqual(bitRangoVacio.total, 10000, "bitácora rango futuro conserva total");

  // Endpoint bitácora/datatable.
  const bitAnon = await bitacoraDatatableGET(
    makeEvent("http://localhost/app/bitacora/datatable?draw=1&start=0&length=10", null),
  );
  assertEqual(bitAnon.status, 401, "bitácora endpoint 401 anónimo");
  assertEqual(bitAnon.headers.get("cache-control"), "no-store", "bitácora 401 no-store");
  assertEqual((await readJson(bitAnon)).message, "No autorizado", "bitácora mensaje 401");

  const bitOperador = await bitacoraDatatableGET({
    url: new URL("http://localhost/app/bitacora/datatable?draw=1&start=0&length=10"),
    locals: { user: { id: 2, role: "operador" } },
  } as never);
  assertEqual(bitOperador.status, 403, "bitácora endpoint 403 operador");
  assertEqual(bitOperador.headers.get("cache-control"), "no-store", "bitácora 403 no-store");
  assertEqual((await readJson(bitOperador)).message, "Acceso Denegado", "bitácora mensaje 403");

  const bitAdmin = await bitacoraDatatableGET({
    url: new URL(
      "http://localhost/app/bitacora/datatable?draw=7&start=0&length=10&search[value]=&order[0][column]=0&order[0][dir]=desc&columns[0][data]=fechaHora&columns[0][name]=fechaHora",
    ),
    locals: { user: { id: 1, role: "administrador" } },
  } as never);
  assertEqual(bitAdmin.status, 200, "bitácora endpoint 200 admin");
  assertEqual(bitAdmin.headers.get("cache-control"), "no-store", "bitácora 200 no-store");
  const bitAdminBody = await readJson(bitAdmin);
  assertEqual(bitAdminBody.draw, 7, "bitácora echo draw");
  assertEqual(bitAdminBody.recordsTotal, 10000, "bitácora recordsTotal");
  assertEqual(bitAdminBody.recordsFiltered, 10000, "bitácora recordsFiltered sin filtro");
  assertEqual(bitAdminBody.data.length, 10, "bitácora data length 10");
  assertEqual(bitAdminBody.data[0].id, 10000, "bitácora endpoint primer id desc");
  assert(typeof bitAdminBody.data[0].usuario === "string", "bitácora fila usuario");
  assert(typeof bitAdminBody.data[0].modulo === "string", "bitácora fila modulo");
  assert(typeof bitAdminBody.data[0].accion === "string", "bitácora fila accion");
  assert(typeof bitAdminBody.data[0].resultado === "string", "bitácora fila resultado");
  assert(typeof bitAdminBody.data[0].descripcion === "string", "bitácora fila descripcion");
  assert("entidad" in bitAdminBody.data[0], "bitácora fila entidad");
  assert("metadata" in bitAdminBody.data[0], "bitácora fila metadata");

  const bitAdminFiltro = await bitacoraDatatableGET({
    url: new URL(
      "http://localhost/app/bitacora/datatable?draw=8&start=0&length=10&search[value]=&modulo=auth&resultado=fallo&order[0][column]=0&order[0][dir]=asc&columns[0][data]=fechaHora&columns[0][name]=fechaHora",
    ),
    locals: { user: { id: 1, role: "administrador" } },
  } as never);
  assertEqual(bitAdminFiltro.status, 200, "bitácora endpoint filtro 200");
  const bitAdminFiltroBody = await readJson(bitAdminFiltro);
  assertEqual(bitAdminFiltroBody.draw, 8, "bitácora filtro echo draw");
  assertEqual(bitAdminFiltroBody.recordsTotal, 10000, "bitácora filtro recordsTotal");
  // auth + fallo: b odd AND b % 100 == 0 => b % 100 == 0 means even (100 is even) so no overlap. Wait: resultado fallo when b%100==0. modulo auth when b%2!=0 (odd). b%100==0 means b is multiple of 100, which is even. So auth+fallo = 0.
  assertEqual(bitAdminFiltroBody.recordsFiltered, 0, "bitácora filtro auth+fallo sin intersección");

  const bitAdminCultoresFallo = await bitacoraDatatableGET({
    url: new URL(
      "http://localhost/app/bitacora/datatable?draw=9&start=0&length=10&search[value]=&modulo=cultores&resultado=fallo&order[0][column]=0&order[0][dir]=asc&columns[0][data]=fechaHora&columns[0][name]=fechaHora",
    ),
    locals: { user: { id: 1, role: "administrador" } },
  } as never);
  const bitAdminCultoresFalloBody = await readJson(bitAdminCultoresFallo);
  // cultores = even b (5000). fallo = b%100==0 (100). intersection: even AND multiple of 100 = 100.
  assertEqual(bitAdminCultoresFalloBody.recordsFiltered, 100, "bitácora filtro cultores+fallo");

  const bitAdminBusqueda = await bitacoraDatatableGET({
    url: new URL(
      "http://localhost/app/bitacora/datatable?draw=10&start=0&length=10&search[value]=Evento+9999&order[0][column]=0&order[0][dir]=desc&columns[0][data]=fechaHora&columns[0][name]=fechaHora",
    ),
    locals: { user: { id: 1, role: "administrador" } },
  } as never);
  const bitAdminBusquedaBody = await readJson(bitAdminBusqueda);
  assertEqual(bitAdminBusquedaBody.recordsFiltered, 1, "bitácora endpoint búsqueda");
  assertEqual(bitAdminBusquedaBody.data[0].id, 9999, "bitácora endpoint búsqueda id");

  const bitAdminRango = await bitacoraDatatableGET({
    url: new URL(
      `http://localhost/app/bitacora/datatable?draw=11&start=0&length=10&search[value]=&desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}&order[0][column]=0&order[0][dir]=desc&columns[0][data]=fechaHora&columns[0][name]=fechaHora`,
    ),
    locals: { user: { id: 1, role: "administrador" } },
  } as never);
  const bitAdminRangoBody = await readJson(bitAdminRango);
  assertEqual(bitAdminRangoBody.recordsFiltered, expectedInRange, "bitácora endpoint rango");
  assertEqual(bitAdminRangoBody.recordsTotal, 10000, "bitácora endpoint rango total");

  const bitAdminAsc = await bitacoraDatatableGET({
    url: new URL(
      "http://localhost/app/bitacora/datatable?draw=12&start=0&length=10&search[value]=&order[0][column]=0&order[0][dir]=asc&columns[0][data]=fechaHora&columns[0][name]=fechaHora",
    ),
    locals: { user: { id: 1, role: "administrador" } },
  } as never);
  const bitAdminAscBody = await readJson(bitAdminAsc);
  assertEqual(bitAdminAscBody.draw, 12, "bitácora endpoint asc draw");
  assertEqual(bitAdminAscBody.data[0].id, 1, "bitácora endpoint orden fecha asc");

  // ---- S5: usuarios server-side ----
  const resumenUsuarios = await obtenerResumenUsuarios();
  assertEqual(resumenUsuarios.total, 2, "resumen usuarios total");
  assertEqual(resumenUsuarios.administradores, 1, "resumen usuarios administradores");
  assertEqual(resumenUsuarios.operadores, 1, "resumen usuarios operadores");

  const usuPagina = await listarUsuariosPaginado({
    start: 0,
    length: 10,
    sort: "usuario",
    dir: "asc",
  });
  assertEqual(usuPagina.total, 2, "usuarios total");
  assertEqual(usuPagina.filtered, 2, "usuarios filtered sin filtros");
  assertEqual(usuPagina.rows.length, 2, "usuarios page size (todos en página)");
  assertEqual(usuPagina.rows[0]?.username, "admin", "usuarios orden usuario asc");
  assertEqual(usuPagina.rows[1]?.username, "operador", "usuarios orden usuario asc segundo");

  const usuPagina1 = await listarUsuariosPaginado({
    start: 0,
    length: 1,
    sort: "usuario",
    dir: "asc",
  });
  assertEqual(usuPagina1.rows.length, 1, "usuarios tamaño de página 1");
  assertEqual(usuPagina1.filtered, 2, "usuarios filtered con page size 1");

  const usuBusqueda = await listarUsuariosPaginado({
    q: "oper",
    start: 0,
    length: 10,
  });
  assertEqual(usuBusqueda.filtered, 1, "usuarios búsqueda por nombre");
  assertEqual(usuBusqueda.rows[0]?.username, "operador", "usuarios búsqueda nombre encontrado");

  const usuBusquedaRol = await listarUsuariosPaginado({
    q: "administrador",
    start: 0,
    length: 10,
  });
  assertEqual(usuBusquedaRol.filtered, 1, "usuarios búsqueda por rol");
  assertEqual(usuBusquedaRol.rows[0]?.username, "admin", "usuarios búsqueda rol encontrado");

  const usuOrdenRol = await listarUsuariosPaginado({
    sort: "rol",
    dir: "asc",
    start: 0,
    length: 10,
  });
  assertEqual(usuOrdenRol.rows[0]?.rol, "administrador", "usuarios orden rol asc");
  assertEqual(usuOrdenRol.rows[1]?.rol, "operador", "usuarios orden rol asc segundo");

  // Endpoint usuarios/datatable.
  const usuAnon = await usuariosDatatableGET(
    makeEvent("http://localhost/app/users/datatable?draw=1&start=0&length=10", null),
  );
  assertEqual(usuAnon.status, 401, "usuarios endpoint 401 anónimo");
  assertEqual(usuAnon.headers.get("cache-control"), "no-store", "usuarios 401 no-store");
  assertEqual((await readJson(usuAnon)).message, "No autorizado", "usuarios mensaje 401");

  const usuOperador = await usuariosDatatableGET({
    url: new URL("http://localhost/app/users/datatable?draw=1&start=0&length=10"),
    locals: { user: { id: 2, role: "operador" } },
  } as never);
  assertEqual(usuOperador.status, 403, "usuarios endpoint 403 operador");
  assertEqual(usuOperador.headers.get("cache-control"), "no-store", "usuarios 403 no-store");
  assertEqual((await readJson(usuOperador)).message, "Acceso Denegado", "usuarios mensaje 403");

  const usuAdmin = await usuariosDatatableGET({
    url: new URL(
      "http://localhost/app/users/datatable?draw=21&start=0&length=10&search[value]=&order[0][column]=0&order[0][dir]=asc&columns[0][data]=usuario&columns[0][name]=usuario",
    ),
    locals: { user: { id: 1, role: "administrador" } },
  } as never);
  assertEqual(usuAdmin.status, 200, "usuarios endpoint 200 admin");
  assertEqual(usuAdmin.headers.get("cache-control"), "no-store", "usuarios 200 no-store");
  const usuAdminBody = await readJson(usuAdmin);
  assertEqual(usuAdminBody.draw, 21, "usuarios echo draw");
  assertEqual(usuAdminBody.recordsTotal, 2, "usuarios recordsTotal");
  assertEqual(usuAdminBody.recordsFiltered, 2, "usuarios recordsFiltered");
  assertEqual(usuAdminBody.data.length, 2, "usuarios data length");
  assertEqual(usuAdminBody.data[0].usuario, "admin", "usuarios endpoint primer usuario");
  assert("passwordHash" in usuAdminBody.data[0] === false, "usuarios fila sin passwordHash");
  assert("password_hash" in usuAdminBody.data[0] === false, "usuarios fila sin password_hash");
  assertEqual(usuAdminBody.data[0].id, 1, "usuarios fila id");
  assertEqual(usuAdminBody.data[0].rol, "administrador", "usuarios fila rol");
  assertEqual(usuAdminBody.data[0].estado, true, "usuarios fila estado");

  const usuAdminBusqueda = await usuariosDatatableGET({
    url: new URL(
      "http://localhost/app/users/datatable?draw=22&start=0&length=10&search[value]=oper&order[0][column]=0&order[0][dir]=asc&columns[0][data]=usuario&columns[0][name]=usuario",
    ),
    locals: { user: { id: 1, role: "administrador" } },
  } as never);
  const usuAdminBusquedaBody = await readJson(usuAdminBusqueda);
  assertEqual(usuAdminBusquedaBody.recordsFiltered, 1, "usuarios endpoint búsqueda filtered");
  assertEqual(usuAdminBusquedaBody.data[0].usuario, "operador", "usuarios endpoint búsqueda usuario");

  const usuAdminOrdenRol = await usuariosDatatableGET({
    url: new URL(
      "http://localhost/app/users/datatable?draw=23&start=0&length=10&search[value]=&order[0][column]=1&order[0][dir]=desc&columns[0][data]=usuario&columns[0][name]=usuario&columns[1][data]=rol&columns[1][name]=rol",
    ),
    locals: { user: { id: 1, role: "administrador" } },
  } as never);
  const usuAdminOrdenRolBody = await readJson(usuAdminOrdenRol);
  assertEqual(usuAdminOrdenRolBody.data[0].rol, "operador", "usuarios endpoint orden rol desc");

  // ---- S6: dashboard server-side ----
  const estadisticas = await obtenerEstadisticasDashboard();
  assertEqual(
    estadisticas,
    { cultores: 5000, agrupaciones: 500, disciplinas: 3, usuariosActivos: 2 },
    "dashboard estadísticas",
  );

  const recientes = await obtenerCultoresRecientes();
  assertEqual(recientes.length, 3, "dashboard recientes límite 3");
  assertEqual(
    recientes.map((r: any) => r.id),
    [1, 2, 3],
    "dashboard recientes ids por createdAt desc",
  );
  assert(
    recientes.every((r: any) => Array.isArray(r.disciplinas) && r.disciplinas.length > 0),
    "dashboard recientes con disciplinas",
  );
  assert(
    recientes.every(
      (r: any, idx: number) => idx === 0 || recientes[idx - 1].createdAt > r.createdAt,
    ),
    "dashboard recientes ordenados createdAt desc",
  );
  assert(
    recientes.every(
      (r: any) => r.createdAt >= Math.floor(Date.now() / 1000) - 93 * 24 * 60 * 60,
    ),
    "dashboard recientes dentro de la ventana de 3 meses",
  );

  // Con límite amplio, la ventana de 3 meses deja exactamente los ids 1..4;
  // el id 5 (200 días atrás) queda fuera aunque sea más nuevo que el resto.
  const recientesVentana = await obtenerCultoresRecientes(10, 3);
  assertEqual(
    recientesVentana.map((r: any) => r.id),
    [1, 2, 3, 4],
    "dashboard recientes respeta filtro de 3 meses",
  );
  assert(
    recientesVentana.every((r: any) => r.id !== 5),
    "dashboard recientes excluye fuera de la ventana",
  );

  const destacadas = await obtenerDisciplinasDestacadas();
  assert(destacadas.length > 0 && destacadas.length <= 5, "dashboard destacadas <= 5");
  assertEqual(
    destacadas.map((d: any) => ({
      nombre: d.nombre,
      total: d.total,
      porcentaje: d.porcentaje,
    })),
    [
      { nombre: "Danza", total: 2000, porcentaje: 40 },
      { nombre: "Música", total: 2000, porcentaje: 40 },
      { nombre: "Teatro", total: 2000, porcentaje: 40 },
    ],
    "dashboard destacadas orden total desc, nombre asc",
  );
  assert(
    destacadas.every(
      (d: any) => d.porcentaje === Math.round((d.total / estadisticas.cultores) * 100),
    ),
    "dashboard destacadas porcentaje sobre total de cultores",
  );

  // Contrato real del load: misma forma DashboardData y depends conservado.
  let dependencia = "";
  const dashboardData: any = await dashboardLoad({
    depends: (key: string) => {
      dependencia = key;
    },
  } as never);
  assertEqual(dependencia, "app:dashboard", "dashboard load depends");
  assertEqual(dashboardData.estadisticas, estadisticas, "dashboard load estadísticas");
  assertEqual(
    dashboardData.recientes.map((r: any) => r.id),
    [1, 2, 3],
    "dashboard load recientes",
  );
  assert(
    Array.isArray(dashboardData.destacadas) && dashboardData.destacadas.length <= 5,
    "dashboard load destacadas",
  );
  assert(
    typeof dashboardData.actualizado === "number" && dashboardData.actualizado > 0,
    "dashboard load actualizado epoch",
  );

  // ---- S7: reportes server-side ----
  const resumenGeneral = await obtenerResumenGeneralReporte();
  assertEqual(
    resumenGeneral.cultores,
    { total: 5000, activos: 4500, inactivos: 450, fallecidos: 50 },
    "reporte resumen cultores",
  );
  assertEqual(resumenGeneral.totalDisciplinas, 3, "reporte totalDisciplinas");
  assertEqual(resumenGeneral.disciplinas.length, 3, "reporte disciplinas catálogo completo");
  assertEqual(
    resumenGeneral.disciplinas.map((d: any) => d.nombre),
    ["Danza", "Música", "Teatro"],
    "reporte disciplinas orden total desc nombre asc",
  );
  assert(
    resumenGeneral.disciplinas.every((d: any) => d.total === 2000 && d.porcentaje === 40),
    "reporte disciplinas conteo y porcentaje",
  );

  assertEqual(resumenGeneral.territorio.length, 3, "reporte territorio grupos");
  assertEqual(
    resumenGeneral.territorio[0],
    { estado: "Lara", municipio: "Iribarren", parroquia: "Catedral", total: 1667, porcentaje: 33 },
    "reporte territorio primer grupo",
  );
  assertEqual(
    resumenGeneral.territorio[1],
    { estado: "Lara", municipio: "Iribarren", parroquia: "Concepción", total: 1667, porcentaje: 33 },
    "reporte territorio segundo grupo",
  );
  assertEqual(
    resumenGeneral.territorio[2],
    { estado: "Lara", municipio: "Palavecino", parroquia: "Cabudare", total: 1666, porcentaje: 33 },
    "reporte territorio tercer grupo",
  );

  assertEqual(resumenGeneral.agrupaciones.total, 500, "reporte agrupaciones total");
  assertEqual(resumenGeneral.agrupaciones.totalIntegrantes, 1000, "reporte agrupaciones total integrantes");
  assertEqual(resumenGeneral.agrupaciones.lista.length, 500, "reporte agrupaciones lista completa");
  assertEqual(
    resumenGeneral.agrupaciones.lista[0],
    {
      id: 1,
      nombre: "Agrupación 001",
      disciplinas: ["Danza"],
      integrantes: 2,
      lideres: ["Nombre0001 Apellido0001"],
    },
    "reporte agrupación detalle (lider/disciplinas/integrantes)",
  );
  assert(
    resumenGeneral.agrupaciones.lista.every((a: any) => Array.isArray(a.lideres) && a.lideres.length === 1),
    "reporte agrupaciones líderes presentes",
  );

  const anios = await obtenerAniosDisponiblesReporte();
  const anioActual = new Date().getFullYear();
  assert(anios.includes(anioActual), "reporte años incluye actual");
  assert(anios.includes(2023), "reporte años incluye 2023 (seed)");
  assertEqual(anios, [...anios].sort((a, b) => b - a), "reporte años orden desc");
  assertEqual(anios.length, new Set(anios).size, "reporte años sin duplicados");

  // obtenerCultoresReporte: modos / estatus / orden / relaciones
  const todosActivos = await obtenerCultoresReporte({ modo: "todos", estatus: "activo" });
  assertEqual(todosActivos.length, 4500, "reporte todos activos");
  assert(todosActivos.every((c: any) => c.estadoCultor === "activo"), "reporte todos activos filtra estatus");

  const todosTodos = await obtenerCultoresReporte({ modo: "todos", estatus: "todos" });
  assertEqual(todosTodos.length, 5000, "reporte todos los estatus");

  // Orden: created_at DESC, apellidos ASC, nombres ASC
  for (let i = 1; i < todosTodos.length; i++) {
    const prev = todosTodos[i - 1];
    const cur = todosTodos[i];
    const ok =
      prev.createdAt > cur.createdAt ||
      (prev.createdAt === cur.createdAt &&
        (prev.apellidos.localeCompare(cur.apellidos, "es") < 0 ||
          (prev.apellidos.localeCompare(cur.apellidos, "es") === 0 &&
            prev.nombres.localeCompare(cur.nombres, "es") <= 0)));
    assert(ok, `reporte orden en índice ${i}`);
  }

  // Filtro por mes (noviembre 2023 contiene los 4995 registros sembrados en 1700000000: ids 6..5000).
  const mes2023 = await obtenerCultoresReporte({
    modo: "mes",
    anio: 2023,
    mes: 11,
    estatus: "todos",
  });
  assertEqual(mes2023.length, 4995, "reporte mes 2023-11 contiene registros sembrados");
  assert(mes2023.every((c: any) => c.createdAt >= Math.floor(new Date(2023, 10, 1).getTime() / 1000)), "reporte mes inicio");
  assert(mes2023.every((c: any) => c.createdAt < Math.floor(new Date(2023, 11, 1).getTime() / 1000)), "reporte mes fin");

  // Últimos 3 meses: incluye ids 1..4 recientes, excluye id 5 (200 días) y los de 2023.
  const ultimos = await obtenerCultoresReporte({
    modo: "ultimos",
    ultimosMeses: 3,
    estatus: "todos",
  });
  assertEqual(ultimos.map((c: any) => c.id), [1, 2, 3, 4], "reporte ultimos 3 meses ids");
  assert(ultimos.every((c: any) => Array.isArray(c.disciplinas) && c.disciplinas.length > 0), "reporte ultimos con disciplinas");

  const ultimosActivos = await obtenerCultoresReporte({
    modo: "ultimos",
    ultimosMeses: 3,
    estatus: "activo",
  });
  assertEqual(ultimosActivos.length, 4, "reporte ultimos activos");
  const ultimosFallecidos = await obtenerCultoresReporte({
    modo: "ultimos",
    ultimosMeses: 3,
    estatus: "fallecido",
  });
  assertEqual(ultimosFallecidos.length, 0, "reporte ultimos fallecidos vacío");

  // Relación: disciplinas solo de los IDs resultantes (inArray) — la fila tiene su disciplina esperada.
  const uno = await obtenerCultoresReporte({ modo: "todos", estatus: "todos" });
  const c1 = uno.find((c: any) => c.id === 1);
  assert(c1, "reporte cultor id 1 presente");
  assertEqual(c1?.disciplinas, ["Danza"], "reporte disciplinas cultor id 1");
  const c5 = uno.find((c: any) => c.id === 5);
  assertEqual(c5?.disciplinas, ["Música", "Teatro"], "reporte disciplinas cultor id 5 (dos disciplinas, ordenadas)");

  // Endpoints reportes: auth.
  const pdfAnon = await reportesPdfGET(makeEvent("http://localhost/app/reportes/exportar/pdf", null));
  assertEqual(pdfAnon.status, 401, "reporte pdf 401 anónimo");
  assertEqual(pdfAnon.headers.get("cache-control"), "no-store", "reporte pdf 401 no-store");
  assertEqual((await readJson(pdfAnon)).message, "No autorizado", "reporte pdf 401 mensaje");

  const excelAnon = await reportesExcelGET(
    makeEvent("http://localhost/app/reportes/exportar/excel?modo=todos&estatus=todos", null),
  );
  assertEqual(excelAnon.status, 401, "reporte excel 401 anónimo");
  assertEqual(excelAnon.headers.get("cache-control"), "no-store", "reporte excel 401 no-store");
  assertEqual((await readJson(excelAnon)).message, "No autorizado", "reporte excel 401 mensaje");

  // PDF 200.
  const pdfRes = await reportesPdfGET(makeEvent("http://localhost/app/reportes/exportar/pdf", { id: 1 }));
  assertEqual(pdfRes.status, 200, "reporte pdf 200");
  assertEqual(pdfRes.headers.get("content-type"), "application/pdf", "reporte pdf content-type");
  assertEqual(pdfRes.headers.get("cache-control"), "no-store", "reporte pdf no-store");
  const pdfDisp = pdfRes.headers.get("content-disposition") ?? "";
  assert(pdfDisp.includes('attachment; filename="resumen-general-incudef-'), "reporte pdf content-disposition");
  assert(pdfDisp.endsWith('.pdf"'), "reporte pdf filename pdf");
  const pdfBody = new Uint8Array(await pdfRes.arrayBuffer());
  assert(pdfBody.length > 1000, "reporte pdf cuerpo no vacío");

  // Excel 200.
  const excelRes = await reportesExcelGET(
    makeEvent(
      "http://localhost/app/reportes/exportar/excel?modo=mes&anio=2023&mes=11&estatus=todos",
      { id: 1 },
    ),
  );
  assertEqual(excelRes.status, 200, "reporte excel 200");
  assertEqual(
    excelRes.headers.get("content-type"),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "reporte excel content-type",
  );
  assertEqual(excelRes.headers.get("cache-control"), "no-store", "reporte excel no-store");
  assertEqual(excelRes.headers.get("x-export-count"), "4995", "reporte excel x-export-count");
  const excelDisp = excelRes.headers.get("content-disposition") ?? "";
  assert(excelDisp.startsWith('attachment; filename="cultores-noviembre-2023-'), "reporte excel filename patrón");
  assert(excelDisp.endsWith('.xlsx"'), "reporte excel filename xlsx");
  const excelBody = new Uint8Array(await excelRes.arrayBuffer());
  assert(excelBody.length > 1000, "reporte excel cuerpo no vacío");

  // Excel 409 sin cultores.
  const excelVacio = await reportesExcelGET(
    makeEvent(
      "http://localhost/app/reportes/exportar/excel?modo=ultimos&ultimosMeses=3&estatus=fallecido",
      { id: 1 },
    ),
  );
  assertEqual(excelVacio.status, 409, "reporte excel 409 sin cultores");
  assertEqual(excelVacio.headers.get("cache-control"), "no-store", "reporte excel 409 no-store");
  assertEqual(
    (await readJson(excelVacio)).message,
    "No hay cultores para el período seleccionado",
    "reporte excel 409 mensaje",
  );

  // Vista previa acotada (repositorio y endpoint preview=1).
  const vistaPrevia = await obtenerVistaPreviaCultoresReporte({
    modo: "todos",
    estatus: "activo",
  });
  assertEqual(vistaPrevia.total, 4500, "reporte vista previa total SQL");
  assertEqual(vistaPrevia.limite, 50, "reporte vista previa límite por defecto");
  assertEqual(vistaPrevia.cultores.length, 50, "reporte vista previa no devuelve padrón completo");
  assert(
    vistaPrevia.cultores.every((c: any) => Array.isArray(c.disciplinas) && c.disciplinas.length > 0),
    "reporte vista previa incluye disciplinas de la muestra",
  );

  const previewRes = await reportesExcelGET(
    makeEvent(
      "http://localhost/app/reportes/exportar/excel?modo=todos&estatus=todos&preview=1&limit=999",
      { id: 1 },
    ),
  );
  assertEqual(previewRes.status, 200, "reporte excel preview 200");
  assertEqual(previewRes.headers.get("cache-control"), "no-store", "reporte excel preview no-store");
  const previewBody = await readJson(previewRes);
  assertEqual(previewBody.count, 5000, "reporte preview count completo");
  assertEqual(previewBody.limit, 50, "reporte preview limit clamp 50");
  assertEqual(previewBody.etiqueta, "Todo el padrón", "reporte preview etiqueta");
  assertEqual(previewBody.cultores.length, 50, "reporte preview máximo 50 filas");

  const previewVacioRes = await reportesExcelGET(
    makeEvent(
      "http://localhost/app/reportes/exportar/excel?modo=ultimos&ultimosMeses=3&estatus=fallecido&preview=1",
      { id: 1 },
    ),
  );
  assertEqual(previewVacioRes.status, 200, "reporte excel preview vacío 200");
  const previewVacioBody = await readJson(previewVacioRes);
  assertEqual(previewVacioBody.count, 0, "reporte preview vacío count 0");
  assertEqual(previewVacioBody.cultores.length, 0, "reporte preview vacío sin filas");

  // Load del reporte: solo resumen/aniosDisponibles/generadoEn.
  const reportesData: any = await reportesLoad({
    depends: () => {},
  } as never);
  assert("resumen" in reportesData, "reporte load tiene resumen");
  assert("aniosDisponibles" in reportesData, "reporte load tiene aniosDisponibles");
  assert("generadoEn" in reportesData, "reporte load tiene generadoEn");
  assert(!("cultores" in reportesData), "reporte load no expone cultores");
  assert(!("agrupaciones" in reportesData), "reporte load no expone agrupaciones");
  assert(!("disciplinas" in reportesData), "reporte load no expone disciplinas");
  assert(Array.isArray(reportesData.aniosDisponibles), "reporte load aniosDisponibles array");
  assertEqual(reportesData.resumen.cultores.total, 5000, "reporte load resumen total");

  // Aserción estática: ningún load llama ya a getAllCultores/getAllAgrupaciones/getCultoresParaSeleccion/getAllUsers/listarBitacora sin límite.
  const fs = await import("node:fs");
  const appBase = process.cwd().endsWith("/app") ? process.cwd() : `${process.cwd()}/app`;
  const readRoute = (relPath: string) => fs.readFileSync(`${appBase}/src/routes/${relPath}`, "utf-8");

  const reportesLoadSource = readRoute("app/reportes/+page.server.ts");
  assert(!reportesLoadSource.includes("getAllCultores"), "reporte load source sin getAllCultores");
  assert(!reportesLoadSource.includes("getAllAgrupaciones"), "reporte load source sin getAllAgrupaciones");
  assert(!reportesLoadSource.includes("getAllDisciplines"), "reporte load source sin getAllDisciplines");

  const dashboardLoadSource = readRoute("app/+page.server.ts");
  assert(!dashboardLoadSource.includes("getAllCultores"), "dashboard load sin getAllCultores");
  assert(!dashboardLoadSource.includes("getAllAgrupaciones"), "dashboard load sin getAllAgrupaciones");
  assert(!dashboardLoadSource.includes("getAllUsers"), "dashboard load sin getAllUsers");
  assert(!dashboardLoadSource.includes("getAllDisciplines"), "dashboard load sin getAllDisciplines");

  const cultoresLoadSource = readRoute("app/cultores/+page.server.ts");
  assert(!cultoresLoadSource.includes("getAllCultores"), "cultores load sin getAllCultores");

  const agrupacionesLoadSource = readRoute("app/agrupaciones/+page.server.ts");
  assert(!agrupacionesLoadSource.includes("getAllAgrupaciones"), "agrupaciones load sin getAllAgrupaciones");
  assert(!agrupacionesLoadSource.includes("getCultoresParaSeleccion"), "agrupaciones load sin getCultoresParaSeleccion");
  assert(!agrupacionesLoadSource.includes("getAllCultores"), "agrupaciones load sin getAllCultores");

  const bitacoraLoadSource = readRoute("app/(admin)/bitacora/+page.server.ts");
  assert(!bitacoraLoadSource.includes("pageSize: null"), "bitácora load sin pageSize null");
  assert(!bitacoraLoadSource.includes("listarBitacora("), "bitácora load no llama listarBitacora");

  const usersLoadSource = readRoute("app/(admin)/users/+page.server.ts");
  assert(!usersLoadSource.includes("getAllUsers"), "users load sin getAllUsers");
}
