export type EstadoCultor = "activo" | "inactivo" | "fallecido";

export type CultorDetalle = {
  id: number;
  tipoCedula: "V" | "E";
  cedula: string;
  nombres: string;
  apellidos: string;
  sexo: "M" | "F";
  fechaNacimiento: string;
  lugarNacimiento: string;
  direccion: string;
  parroquiaId: number;
  telefono: string;
  email: string | null;
  carnetPatria: string | null;
  trayectoria: string;
  observaciones: string | null;
  estadoCultor: EstadoCultor;
  createdAt: number;
  updatedAt: number;
  createdBy: number;
  estado: string;
  municipio: string;
  parroquia: string;
  disciplinas: string[];
};
