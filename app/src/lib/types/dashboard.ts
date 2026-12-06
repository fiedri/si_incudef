import type { EstadoCultor } from "./cultor";

export type DashboardEstadisticas = {
  cultores: number;
  agrupaciones: number;
  disciplinas: number;
  usuariosActivos: number;
};

export type DashboardCultorReciente = {
  id: number;
  nombres: string;
  apellidos: string;
  tipoCedula: "V" | "E";
  cedula: string;
  disciplinas: string[];
  createdAt: number;
  estadoCultor: EstadoCultor;
};

export type DashboardDisciplinaDestacada = {
  nombre: string;
  total: number;
  porcentaje: number;
};

export type DashboardData = {
  estadisticas: DashboardEstadisticas;
  recientes: DashboardCultorReciente[];
  destacadas: DashboardDisciplinaDestacada[];
  actualizado: number;
};
