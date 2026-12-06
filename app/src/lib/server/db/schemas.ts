import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex
} from 'drizzle-orm/sqlite-core';

export const usuarios = sqliteTable(
	'usuarios',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		username: text('username').notNull().unique(),
		passwordHash: text('password_hash').notNull(),
		rol: text('rol', { enum: ['administrador', 'operador'] }).notNull(),
		intentosFallidos: integer('intentos_fallidos').notNull().default(0),
		bloqueadoHasta: integer('bloqueado_hasta'),
    mustChangePassword: integer('must_change_password', { mode: 'boolean' })
    .notNull()
    .default(true),
		estado: integer('estado', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => ({
		rolCheck: check('usuarios_rol_check', sql`${t.rol} in ('administrador', 'operador')`),
		intentosCheck: check('usuarios_intentos_check', sql`${t.intentosFallidos} >= 0`),
		estadoCheck: check('usuarios_estado_check', sql`${t.estado} in (0, 1)`)
	})
);

export const preguntasRecuperacion = sqliteTable('preguntas_recuperacion', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	pregunta: text('pregunta').notNull(),
	placeholder: text('placeholder').notNull()
});

export const questionAnswer = sqliteTable(
	'question_answer',
	{
		idUsuario: integer('id_usuario')
			.notNull()
			.references(() => usuarios.id, { onDelete: 'cascade' }),
		idPregunta: integer('id_pregunta')
			.notNull()
			.references(() => preguntasRecuperacion.id, { onDelete: 'restrict' }),
		// Hash de la respuesta, nunca el texto plano.
		respuestaHash: text('respuesta_hash').notNull()
	},
	(t) => ({
		pk: primaryKey({ columns: [t.idUsuario, t.idPregunta] })
	})
);

export const disciplina = sqliteTable('disciplina', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	nombre: text('nombre').notNull().unique()
});

export const agrupaciones = sqliteTable('agrupaciones', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	nombre: text('nombre').notNull().unique(),
	descripcion: text('descripcion').notNull()
});

export const estado = sqliteTable('estado', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	nombre: text('nombre').notNull().unique()
});

export const municipio = sqliteTable(
	'municipio',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		nombre: text('nombre').notNull(),
		estadoId: integer('estado_id')
			.notNull()
			.references(() => estado.id, { onDelete: 'restrict' })
	},
	(t) => ({
		estadoNombreUnique: uniqueIndex('municipio_estado_nombre_unique').on(t.estadoId, t.nombre)
	})
);

export const parroquia = sqliteTable(
	'parroquia',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		nombre: text('nombre').notNull(),
		municipioId: integer('municipio_id')
			.notNull()
			.references(() => municipio.id, { onDelete: 'restrict' })
	},
	(t) => ({
		municipioNombreUnique: uniqueIndex('parroquia_municipio_nombre_unique').on(
			t.municipioId,
			t.nombre
		)
	})
);


export const cultor = sqliteTable(
	'cultor',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		tipoCedula: text('tipo_cedula', { enum: ['V', 'E'] }).notNull(),
		cedula: text('cedula').notNull(),
		nombres: text('nombres').notNull(),
		apellidos: text('apellidos').notNull(),
		sexo: text('sexo', { enum: ['M', 'F'] }).notNull(),
		// ISO YYYY-MM-DD.
		fechaNacimiento: text('fecha_nacimiento').notNull(),
		lugarNacimiento: text('lugar_nacimiento').notNull(),
		direccion: text('direccion').notNull(),
		// Solo la parroquia: municipio y estado se derivan por join.
		parroquiaId: integer('parroquia_id')
			.notNull()
			.references(() => parroquia.id, { onDelete: 'restrict' }),
		telefono: text('telefono').notNull(),
		// Opcionales y únicos: sin dato se guarda NULL.
		email: text('email').unique(),
		carnetPatria: text('carnet_patria').unique(),
		trayectoria: text('trayectoria').notNull(),
		// Segundos unix.
		createdAt: integer('created_at').notNull().default(sql`(strftime('%s','now'))`),
		updatedAt: integer('updated_at').notNull().default(sql`(strftime('%s','now'))`),
		createdBy: integer('created_by')
			.notNull()
			.references(() => usuarios.id, { onDelete: 'restrict' }),
		estadoCultor: text('estado_cultor', { enum: ['activo', 'inactivo', 'fallecido'] })
			.notNull()
			.default('activo'),
		// Columna heredada de la BD; los cultores no la usan todavía en la UI.
		observaciones: text('observaciones')
	},
	(t) => ({
		cedulaUnique: uniqueIndex('cultor_tipo_cedula_cedula_unique').on(t.tipoCedula, t.cedula),
		tipoCedulaCheck: check('cultor_tipo_cedula_check', sql`${t.tipoCedula} in ('V', 'E')`),
		cedulaCheck: check(
			'cultor_cedula_check',
			sql`${t.cedula} <> '' and ${t.cedula} not glob '*[^0-9]*'`
		),
		sexoCheck: check('cultor_sexo_check', sql`${t.sexo} in ('M', 'F')`),
		fechaNacimientoCheck: check(
			'cultor_fecha_nacimiento_check',
			sql`${t.fechaNacimiento} like '____-__-__'`
		),
		estadoCultorCheck: check(
			'cultor_estado_cultor_check',
			sql`${t.estadoCultor} in ('activo', 'inactivo', 'fallecido')`
		)
	})
);

export const cultorDisciplina = sqliteTable(
	'cultor_disciplina',
	{
		idCultor: integer('id_cultor')
			.notNull()
			.references(() => cultor.id, { onDelete: 'cascade' }),
		idDisciplina: integer('id_disciplina')
			.notNull()
			.references(() => disciplina.id, { onDelete: 'cascade' })
	},
	(t) => ({
		pk: primaryKey({ columns: [t.idCultor, t.idDisciplina] })
	})
);

export const agrupacionDisciplina = sqliteTable(
	'agrupacion_disciplina',
	{
		idAgrupacion: integer('id_agrupacion')
			.notNull()
			.references(() => agrupaciones.id, { onDelete: 'cascade' }),
		idDisciplina: integer('id_disciplina')
			.notNull()
			.references(() => disciplina.id, { onDelete: 'cascade' })
	},
	(t) => ({
		pk: primaryKey({ columns: [t.idAgrupacion, t.idDisciplina] })
	})
);

export const cultorAgrupacion = sqliteTable(
	'cultor_agrupacion',
	{
		idCultor: integer('id_cultor')
			.notNull()
			.references(() => cultor.id, { onDelete: 'cascade' }),
		idAgrupacion: integer('id_agrupacion')
			.notNull()
			.references(() => agrupaciones.id, { onDelete: 'cascade' }),
		rol: text('rol', { enum: ['lider', 'miembro'] }).notNull()
	},
	(t) => ({
		pk: primaryKey({ columns: [t.idCultor, t.idAgrupacion] }),
		rolCheck: check('cultor_agrupacion_rol_check', sql`${t.rol} in ('lider', 'miembro')`)
	})
);

// Bitácora de auditoría: append-only. El nombre y rol del usuario se resuelven
// con LEFT JOIN a `usuarios`; no se guardan como snapshot.
export const bitacora = sqliteTable(
	'bitacora',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		fechaHora: integer('fecha_hora').notNull().default(sql`(strftime('%s','now'))`),
		usuarioId: integer('usuario_id').references(() => usuarios.id, {
			onDelete: 'set null'
		}),
		modulo: text('modulo').notNull(),
		accion: text('accion').notNull(),
		descripcion: text('descripcion').notNull(),
		entidad: text('entidad'),
		entidadId: integer('entidad_id'),
		resultado: text('resultado', { enum: ['exito', 'fallo'] })
			.notNull()
			.default('exito'),
		metadata: text('metadata')
	},
	(t) => ({
		resultadoCheck: check(
			'bitacora_resultado_check',
			sql`${t.resultado} in ('exito', 'fallo')`
		),
		fechaHoraIdx: index('bitacora_fecha_hora_idx').on(t.fechaHora),
		usuarioIdIdx: index('bitacora_usuario_id_idx').on(t.usuarioId),
		moduloAccionIdx: index('bitacora_modulo_accion_idx').on(t.modulo, t.accion),
		entidadIdx: index('bitacora_entidad_idx').on(t.entidad, t.entidadId)
	})
);
