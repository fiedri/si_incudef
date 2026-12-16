import type { CultorDetalle } from "$lib/types/cultor";
import {
  CULTOR_EXCEL_HEADERS,
  calcularEdad,
  filtrarCultoresPorPeriodo,
  obtenerAniosDisponibles,
  rangoPeriodoUnix,
  type FiltroBeneficios,
} from "$lib/reportes/beneficios";
import {
  construirResumenGeneral,
  type AgrupacionResumenFuente,
  type DisciplinaCatalogo,
} from "$lib/reportes/resumen";
import {
  AGRUPACION_EXCEL_HEADERS,
  type FichasAgrupacionesReporte,
} from "$lib/reportes/agrupaciones";
import {
  construirHojaCultoresBeneficios,
  construirHojaFichasAgrupaciones,
  generarExcelCultoresBlob,
  generarFichasAgrupacionesPdfDoc,
  generarResumenGeneralPdfDoc,
} from "$lib/reportes/export";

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

function unix(fecha: Date): number {
  return Math.floor(fecha.getTime() / 1000);
}

const CULTOR_BASE: CultorDetalle = {
  id: 0,
  tipoCedula: "V",
  cedula: "00000000",
  nombres: "Nombre",
  apellidos: "Apellido",
  sexo: "F",
  fechaNacimiento: "2000-01-01",
  lugarNacimiento: "Caracas",
  direccion: "Dirección de prueba",
  parroquiaId: 1,
  telefono: "04140000000",
  email: null,
  carnetPatria: null,
  trayectoria: "Trayectoria de prueba",
  observaciones: null,
  estadoCultor: "activo",
  createdAt: unix(new Date(2026, 0, 1)),
  updatedAt: unix(new Date(2026, 0, 1)),
  createdBy: 1,
  estado: "Miranda",
  municipio: "Sucre",
  parroquia: "Petare",
  disciplinas: [],
};

function cultor(override: Partial<CultorDetalle> & { id: number }): CultorDetalle {
  return { ...CULTOR_BASE, ...override };
}

const CULTORES: CultorDetalle[] = [
  cultor({
    id: 1,
    nombres: "Ana",
    apellidos: "Pérez",
    estadoCultor: "activo",
    disciplinas: ["Danza"],
    estado: "Miranda",
    municipio: "Sucre",
    parroquia: "Petare",
    createdAt: unix(new Date(2026, 0, 5)),
  }),
  cultor({
    id: 2,
    nombres: "Luis",
    apellidos: "Rojas",
    estadoCultor: "activo",
    disciplinas: ["Danza", "Música"],
    estado: "Miranda",
    municipio: "Sucre",
    parroquia: "Petare",
    createdAt: unix(new Date(2025, 11, 10)),
  }),
  cultor({
    id: 3,
    nombres: "Carla",
    apellidos: "Díaz",
    estadoCultor: "activo",
    disciplinas: ["Música"],
    estado: "Distrito Capital",
    municipio: "Libertador",
    parroquia: "Caracas",
    createdAt: unix(new Date(2025, 9, 20)),
  }),
  cultor({
    id: 4,
    nombres: "Pedro",
    apellidos: "Gómez",
    estadoCultor: "inactivo",
    disciplinas: ["Música"],
    estado: "Distrito Capital",
    municipio: "Libertador",
    parroquia: "Caracas",
    createdAt: unix(new Date(2025, 8, 1)),
  }),
  cultor({
    id: 5,
    nombres: "Rosa",
    apellidos: "Méndez",
    estadoCultor: "fallecido",
    disciplinas: [],
    estado: "Aragua",
    municipio: "Girardot",
    parroquia: "Las Teques",
    createdAt: unix(new Date(2024, 4, 1)),
  }),
];

const DISCIPLINAS_CATALOGO: DisciplinaCatalogo[] = [
  { id: 1, nombre: "Danza" },
  { id: 2, nombre: "Música" },
  { id: 3, nombre: "Teatro" },
];

const AGRUPACIONES: AgrupacionResumenFuente[] = [
  {
    id: 10,
    nombre: "Raíces",
    integrantes: 3,
    disciplinas: [{ id: 1, nombre: "Danza" }],
    miembros: [
      { nombres: "Ana", apellidos: "Pérez", rol: "lider" },
      { nombres: "Luis", apellidos: "Rojas", rol: "miembro" },
      { nombres: "Carla", apellidos: "Díaz", rol: "miembro" },
    ],
  },
  {
    id: 11,
    nombre: "Son del Sur",
    integrantes: 2,
    disciplinas: [
      { id: 2, nombre: "Música" },
      { id: 1, nombre: "Danza" },
    ],
    miembros: [
      { nombres: "Pedro", apellidos: "Gómez", rol: "lider" },
      { nombres: "Rosa", apellidos: "Méndez", rol: "lider" },
    ],
  },
];

const FICHAS_AGRUPACIONES: FichasAgrupacionesReporte = {
  generadoEn: unix(new Date(2026, 0, 15, 9, 30)),
  totalAgrupaciones: 2,
  totalIntegrantes: 2,
  agrupaciones: [
    {
      id: 10,
      nombre: "Raíces",
      descripcion: "Danza tradicional de la comunidad",
      disciplinas: ["Danza", "Música"],
      integrantes: 2,
      miembros: [
        {
          id: 1,
          tipoCedula: "V",
          cedula: "11111111",
          nombres: "Ana",
          apellidos: "Pérez",
          rol: "lider",
          estadoCultor: "activo",
          telefono: "04141111111",
          email: "ana@example.com",
          direccion: "Calle 1, casa 2",
          estado: "Miranda",
          municipio: "Sucre",
          parroquia: "Petare",
        },
        {
          id: 2,
          tipoCedula: "E",
          cedula: "22222222",
          nombres: "Luis",
          apellidos: "Rojas",
          rol: "miembro",
          estadoCultor: "inactivo",
          telefono: "04242222222",
          email: null,
          direccion: "Av. Principal",
          estado: "Distrito Capital",
          municipio: "Libertador",
          parroquia: "Caracas",
        },
      ],
    },
    {
      id: 12,
      nombre: "Agrupación sin integrantes",
      descripcion: "Sin miembros registrados",
      disciplinas: [],
      integrantes: 0,
      miembros: [],
    },
  ],
};

function filtro(override: Partial<FiltroBeneficios>): FiltroBeneficios {
  return {
    modo: "todos",
    anio: 2026,
    mes: 1,
    ultimosMeses: 3,
    estatus: "todos",
    ...override,
  };
}

async function verificarResumen(): Promise<void> {
  const generadoEn = unix(new Date(2026, 0, 15, 9, 30));
  const resumen = construirResumenGeneral(
    CULTORES,
    AGRUPACIONES,
    DISCIPLINAS_CATALOGO,
    generadoEn
  );

  assertEqual(resumen.generadoEn, generadoEn, "resumen.generadoEn");
  assertEqual(
    resumen.cultores,
    { total: 5, activos: 3, inactivos: 1, fallecidos: 1 },
    "resumen.cultores"
  );
  assertEqual(resumen.agrupaciones.total, 2, "resumen.agrupaciones.total");
  assertEqual(
    resumen.agrupaciones.totalIntegrantes,
    5,
    "resumen.agrupaciones.totalIntegrantes"
  );
  assertEqual(
    resumen.agrupaciones.lista.map((item) => ({
      nombre: item.nombre,
      disciplinas: item.disciplinas,
      integrantes: item.integrantes,
      lideres: item.lideres,
    })),
    [
      {
        nombre: "Raíces",
        disciplinas: ["Danza"],
        integrantes: 3,
        lideres: ["Ana Pérez"],
      },
      {
        nombre: "Son del Sur",
        disciplinas: ["Música", "Danza"],
        integrantes: 2,
        lideres: ["Pedro Gómez", "Rosa Méndez"],
      },
    ],
    "resumen.agrupaciones.lista"
  );
  assertEqual(resumen.totalDisciplinas, 3, "resumen.totalDisciplinas");
  assertEqual(
    resumen.disciplinas.map((item) => ({
      nombre: item.nombre,
      total: item.total,
      porcentaje: item.porcentaje,
    })),
    [
      { nombre: "Música", total: 3, porcentaje: 60 },
      { nombre: "Danza", total: 2, porcentaje: 40 },
      { nombre: "Teatro", total: 0, porcentaje: 0 },
    ],
    "resumen.disciplinas"
  );
  assertEqual(
    resumen.territorio.map((item) => ({
      estado: item.estado,
      municipio: item.municipio,
      parroquia: item.parroquia,
      total: item.total,
      porcentaje: item.porcentaje,
    })),
    [
      {
        estado: "Distrito Capital",
        municipio: "Libertador",
        parroquia: "Caracas",
        total: 2,
        porcentaje: 40,
      },
      {
        estado: "Miranda",
        municipio: "Sucre",
        parroquia: "Petare",
        total: 2,
        porcentaje: 40,
      },
      {
        estado: "Aragua",
        municipio: "Girardot",
        parroquia: "Las Teques",
        total: 1,
        porcentaje: 20,
      },
    ],
    "resumen.territorio"
  );
}

function verificarRangos(): void {
  const referencia = new Date(2026, 0, 15, 10, 0, 0);

  assertEqual(
    rangoPeriodoUnix(filtro({ modo: "todos" }), referencia),
    { inicioUnix: null, finUnix: null, etiqueta: "Todo el padrón" },
    "rango todos"
  );

  // Mes específico que cruza de año: diciembre 2025 termina el 1 de enero de 2026.
  assertEqual(
    rangoPeriodoUnix(
      filtro({ modo: "mes", anio: 2025, mes: 12 }),
      referencia
    ),
    {
      inicioUnix: unix(new Date(2025, 11, 1)),
      finUnix: unix(new Date(2026, 0, 1)),
      etiqueta: "Diciembre 2025",
    },
    "rango mes diciembre 2025"
  );

  // Últimos N meses cruzando de año.
  assertEqual(
    rangoPeriodoUnix(filtro({ modo: "ultimos", ultimosMeses: 3 }), referencia),
    {
      inicioUnix: unix(new Date(2025, 9, 15)),
      finUnix: null,
      etiqueta: "Últimos 3 meses",
    },
    "rango últimos 3 meses"
  );

  assertEqual(
    rangoPeriodoUnix(filtro({ modo: "ultimos", ultimosMeses: 1 }), referencia),
    {
      inicioUnix: unix(new Date(2025, 11, 15)),
      finUnix: null,
      etiqueta: "Último mes",
    },
    "rango último mes"
  );

  // El día se ajusta al último día válido del mes destino (31 ene -> 31 dic).
  assertEqual(
    rangoPeriodoUnix(
      filtro({ modo: "ultimos", ultimosMeses: 1 }),
      new Date(2026, 0, 31, 8, 0, 0)
    ).inicioUnix,
    unix(new Date(2025, 11, 31)),
    "rango ajuste de fin de mes"
  );
}

function verificarFiltrado(): void {
  const referencia = new Date(2026, 0, 15, 10, 0, 0);

  assertEqual(
    filtrarCultoresPorPeriodo(CULTORES, filtro({ estatus: "activo" }), referencia).map(
      (item) => item.id
    ),
    [1, 2, 3],
    "filtro estatus activo"
  );

  assertEqual(
    filtrarCultoresPorPeriodo(
      CULTORES,
      filtro({ modo: "mes", anio: 2025, mes: 12, estatus: "todos" }),
      referencia
    ).map((item) => item.id),
    [2],
    "filtro mes específico"
  );

  assertEqual(
    filtrarCultoresPorPeriodo(
      CULTORES,
      filtro({ modo: "ultimos", ultimosMeses: 3, estatus: "todos" }),
      referencia
    ).map((item) => item.id),
    [1, 2, 3],
    "filtro últimos 3 meses"
  );

  assertEqual(
    filtrarCultoresPorPeriodo(
      CULTORES,
      filtro({ modo: "todos", estatus: "fallecido" }),
      referencia
    ).map((item) => item.id),
    [5],
    "filtro estatus fallecido"
  );

  // El fin del mes es exclusivo: un registro del 1 de enero no entra en diciembre.
  const borde = cultor({
    id: 99,
    createdAt: unix(new Date(2026, 0, 1)),
  });
  assertEqual(
    filtrarCultoresPorPeriodo(
      [borde],
      filtro({ modo: "mes", anio: 2025, mes: 12 }),
      referencia
    ).map((item) => item.id),
    [],
    "fin de mes exclusivo"
  );

  assertEqual(
    obtenerAniosDisponibles(CULTORES, referencia),
    [2026, 2025, 2024],
    "obtenerAniosDisponibles"
  );

  assertEqual(
    calcularEdad("2000-06-01", new Date(2026, 5, 1)),
    26,
    "calcularEdad cumpleaños"
  );
  assertEqual(
    calcularEdad("2000-06-02", new Date(2026, 5, 1)),
    25,
    "calcularEdad antes del cumpleaños"
  );
}

async function verificarExportaciones(): Promise<void> {
  const resumen = construirResumenGeneral(
    CULTORES,
    AGRUPACIONES,
    DISCIPLINAS_CATALOGO,
    unix(new Date(2026, 0, 15))
  );

  const doc = generarResumenGeneralPdfDoc(resumen);
  const pdf = doc.output("arraybuffer");
  const pdfBytes = new Uint8Array(pdf);
  assert(pdfBytes.byteLength > 2000, "PDF demasiado pequeño");
  assertEqual(
    String.fromCharCode(pdfBytes[0], pdfBytes[1], pdfBytes[2], pdfBytes[3]),
    "%PDF",
    "firma PDF"
  );

  assertEqual(CULTOR_EXCEL_HEADERS.length, 21, "cantidad de encabezados Excel");
  assert(
    CULTOR_EXCEL_HEADERS.includes("Observaciones y Protección Social"),
    "falta encabezado de observaciones"
  );
  assert(
    CULTOR_EXCEL_HEADERS.includes("Carnet de la Patria"),
    "falta encabezado de carnet de la patria"
  );

  const hoja = construirHojaCultoresBeneficios(CULTORES);
  assertEqual(hoja.data.length, CULTORES.length + 1, "filas de la hoja Excel");
  assertEqual(hoja.columns.length, 21, "anchos de columna Excel");

  const blob = await generarExcelCultoresBlob(CULTORES);
  const xlsx = new Uint8Array(await blob.arrayBuffer());
  assert(xlsx.byteLength > 1000, "XLSX demasiado pequeño");
  assertEqual(
    String.fromCharCode(xlsx[0], xlsx[1]),
    "PK",
    "firma ZIP de XLSX"
  );
}

function verificarFichasAgrupaciones(): void {
  const hoja = construirHojaFichasAgrupaciones(FICHAS_AGRUPACIONES);

  assertEqual(hoja.columns.length, AGRUPACION_EXCEL_HEADERS.length, "anchos fichas Excel");
  assertEqual(
    hoja.data[0].map((celda) => String(celda.value)),
    [...AGRUPACION_EXCEL_HEADERS],
    "encabezados fichas Excel"
  );

  // Encabezado + 2 integrantes de la primera agrupación + 1 fila para la agrupación vacía.
  assertEqual(hoja.data.length, 4, "filas fichas Excel");

  assertEqual(
    hoja.data[1].map((celda) => celda.value),
    [
      "Raíces",
      "Danza tradicional de la comunidad",
      "Danza, Música",
      "Líder",
      "V-11111111",
      "Ana",
      "Pérez",
      "04141111111",
      "ana@example.com",
      "Calle 1, casa 2",
      "Miranda",
      "Sucre",
      "Petare",
      "Activo",
    ],
    "fila de integrante líder"
  );

  assertEqual(
    hoja.data[2].map((celda) => celda.value).slice(3, 9),
    ["Miembro", "E-22222222", "Luis", "Rojas", "04242222222", ""],
    "fila de integrante sin correo"
  );

  assertEqual(
    hoja.data[3].map((celda) => celda.value).slice(0, 3),
    ["Agrupación sin integrantes", "Sin miembros registrados", "—"],
    "fila de agrupación sin integrantes"
  );

  const doc = generarFichasAgrupacionesPdfDoc(FICHAS_AGRUPACIONES);
  const pdf = new Uint8Array(doc.output("arraybuffer"));
  assert(pdf.byteLength > 2000, "PDF de fichas demasiado pequeño");
  assertEqual(
    String.fromCharCode(pdf[0], pdf[1], pdf[2], pdf[3]),
    "%PDF",
    "firma PDF de fichas"
  );
  assert(doc.getNumberOfPages() >= 1, "PDF de fichas sin páginas");
}

export async function run(): Promise<void> {
  await verificarResumen();
  verificarRangos();
  verificarFiltrado();
  await verificarExportaciones();
  verificarFichasAgrupaciones();
}
