import type { CultorDetalle, EstadoCultor } from "$lib/types/cultor";

export type PeriodoModo = "mes" | "ultimos" | "todos";
export type FiltroEstatusBeneficio = "todos" | EstadoCultor;

export type FiltroBeneficios = {
  modo: PeriodoModo;
  anio: number;
  mes: number; // 1..12
  ultimosMeses: number;
  estatus: FiltroEstatusBeneficio;
};

export type RangoPeriodo = {
  inicioUnix: number | null;
  finUnix: number | null;
  etiqueta: string;
};

export const MESES_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export const ESTATUS_LABELS: Record<EstadoCultor, string> = {
  activo: "Activo",
  inactivo: "Inactivo",
  fallecido: "Fallecido",
};

export const CULTOR_EXCEL_HEADERS = [
  "ID",
  "Tipo Cédula",
  "Cédula",
  "Nombres",
  "Apellidos",
  "Sexo",
  "Edad",
  "Fecha de Nacimiento",
  "Lugar de Nacimiento",
  "Estado",
  "Municipio",
  "Parroquia",
  "Dirección",
  "Teléfono",
  "Correo Electrónico",
  "Carnet de la Patria",
  "Disciplinas",
  "Trayectoria",
  "Observaciones y Protección Social",
  "Estatus",
  "Fecha de Registro",
] as const;

/**
 * Resta meses preservando el día válido dentro del mes destino (evita desborde el 29-31).
 */
function restarMeses(fecha: Date, meses: number): Date {
  const objetivoAnio = fecha.getFullYear();
  const objetivoMes = fecha.getMonth() - meses;
  const ultimoDiaMesObjetivo = new Date(objetivoAnio, objetivoMes + 1, 0).getDate();
  const dia = Math.min(fecha.getDate(), ultimoDiaMesObjetivo);
  return new Date(objetivoAnio, objetivoMes, dia, 0, 0, 0, 0);
}

/**
 * Calcula los límites Unix en segundos (inicio inclusivo, fin exclusivo) para el filtro temporal.
 */
export function rangoPeriodoUnix(
  filtro: Pick<FiltroBeneficios, "modo" | "anio" | "mes" | "ultimosMeses">,
  referencia = new Date()
): RangoPeriodo {
  if (filtro.modo === "todos") {
    return {
      inicioUnix: null,
      finUnix: null,
      etiqueta: "Todo el padrón",
    };
  }

  if (filtro.modo === "mes") {
    const mesSeguro = Math.min(12, Math.max(1, Math.floor(filtro.mes)));
    const inicio = new Date(filtro.anio, mesSeguro - 1, 1, 0, 0, 0, 0);
    const fin = new Date(filtro.anio, mesSeguro, 1, 0, 0, 0, 0);
    return {
      inicioUnix: Math.floor(inicio.getTime() / 1000),
      finUnix: Math.floor(fin.getTime() / 1000),
      etiqueta: `${MESES_ES[mesSeguro - 1]} ${filtro.anio}`,
    };
  }

  const meses = Math.max(1, Math.floor(filtro.ultimosMeses));
  const inicio = restarMeses(referencia, meses);
  return {
    inicioUnix: Math.floor(inicio.getTime() / 1000),
    finUnix: null,
    etiqueta: meses === 1 ? "Último mes" : `Últimos ${meses} meses`,
  };
}

/**
 * Filtra los cultores por período de registro (`createdAt`) y estatus, ordenando del más reciente al más antiguo.
 */
export function filtrarCultoresPorPeriodo(
  cultores: CultorDetalle[],
  filtro: FiltroBeneficios,
  referencia = new Date()
): CultorDetalle[] {
  const { inicioUnix, finUnix } = rangoPeriodoUnix(filtro, referencia);

  return cultores
    .filter((cultor) => {
      if (filtro.estatus !== "todos" && cultor.estadoCultor !== filtro.estatus) {
        return false;
      }
      if (inicioUnix !== null && cultor.createdAt < inicioUnix) {
        return false;
      }
      if (finUnix !== null && cultor.createdAt >= finUnix) {
        return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        b.createdAt - a.createdAt ||
        a.apellidos.localeCompare(b.apellidos, "es") ||
        a.nombres.localeCompare(b.nombres, "es")
    );
}

/**
 * Devuelve los años presentes en los registros junto al año actual, ordenados descendentemente.
 */
export function obtenerAniosDisponibles(
  cultores: Pick<CultorDetalle, "createdAt">[],
  referencia = new Date()
): number[] {
  const anios = new Set<number>([referencia.getFullYear()]);
  for (const cultor of cultores) {
    anios.add(new Date(cultor.createdAt * 1000).getFullYear());
  }
  return [...anios].sort((a, b) => b - a);
}

export function calcularEdad(fechaNacimiento: string, referencia = new Date()): number {
  const nacimiento = new Date(`${fechaNacimiento}T00:00:00`);
  if (Number.isNaN(nacimiento.getTime())) return 0;

  let edad = referencia.getFullYear() - nacimiento.getFullYear();
  const cumplioAnos =
    referencia.getMonth() > nacimiento.getMonth() ||
    (referencia.getMonth() === nacimiento.getMonth() &&
      referencia.getDate() >= nacimiento.getDate());
  if (!cumplioAnos) edad -= 1;
  return Math.max(0, edad);
}

export function slugArchivo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

