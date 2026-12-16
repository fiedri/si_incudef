export type BitacoraModulo =
  | "auth"
  | "cultores"
  | "agrupaciones"
  | "usuarios"
  | "disciplinas"
  | "configuracion";

export type BitacoraAccion =
  | "login"
  | "login_fallido"
  | "cuenta_bloqueada"
  | "desbloquear"
  | "logout"
  | "password_cambiada"
  | "password_recuperada"
  | "preguntas_actualizadas"
  | "recuperacion_fallida"
  | "crear"
  | "actualizar"
  | "eliminar"
  | "integrantes_actualizados"
  | "respaldo"
  | "restauracion";

export type BitacoraResultado = "exito" | "fallo";

export type BitacoraEvento = {
  id: number;
  fechaHora: number;
  usuarioId: number | null;
  usuarioNombre: string | null;
  usuarioRol: "administrador" | "operador" | null;
  modulo: BitacoraModulo;
  accion: BitacoraAccion;
  descripcion: string;
  entidad: string | null;
  entidadId: number | null;
  resultado: BitacoraResultado;
  metadata: string | null;
};

export type BitacoraResumen = {
  total: number;
  hoy: number;
  usuariosAuditados: number;
  fallos: number;
};

export type BitacoraFiltros = {
  q: string;
  modulo: BitacoraModulo | null;
  resultado: BitacoraResultado | null;
  desde: number | null;
  hasta: number | null;
};

export type BitacoraPaginacion = {
  pagina: number;
  totalPaginas: number;
  total: number;
  pageSize: number;
};
