import type { EstadoCultor } from "$lib/types/cultor";

export type RolAgrupacion = "lider" | "miembro";

export type MiembroAgrupacionReporte = {
  id: number;
  tipoCedula: "V" | "E";
  cedula: string;
  nombres: string;
  apellidos: string;
  rol: RolAgrupacion;
  estadoCultor: EstadoCultor;
  telefono: string;
  email: string | null;
  direccion: string;
  estado: string;
  municipio: string;
  parroquia: string;
};

export type AgrupacionReporte = {
  id: number;
  nombre: string;
  descripcion: string;
  disciplinas: string[];
  integrantes: number;
  miembros: MiembroAgrupacionReporte[];
};

export type FichasAgrupacionesReporte = {
  generadoEn: number;
  totalAgrupaciones: number;
  totalIntegrantes: number;
  agrupaciones: AgrupacionReporte[];
};

export const ROL_LABELS: Record<RolAgrupacion, string> = {
  lider: "Líder",
  miembro: "Miembro",
};

export const AGRUPACION_EXCEL_HEADERS = [
  "Agrupación",
  "Descripción",
  "Disciplinas",
  "Rol",
  "Cédula",
  "Nombres",
  "Apellidos",
  "Teléfono",
  "Correo Electrónico",
  "Dirección",
  "Estado",
  "Municipio",
  "Parroquia",
  "Estatus",
] as const;
