UPDATE `cultor`
SET `observaciones` = TRIM(
	COALESCE(`observaciones`, '') || ' ' ||
	COALESCE((SELECT 'Patologías: ' || `patologias` || ' ' FROM `proteccion_social` WHERE `id_cultor` = `cultor`.`id`), '') ||
	COALESCE((SELECT 'Financiamiento: ' || `necesidad_financiamiento` || ' ' FROM `proteccion_social` WHERE `id_cultor` = `cultor`.`id`), '') ||
	COALESCE((SELECT 'Vivienda: ' || `condicion_habitacional` || ' ' FROM `proteccion_social` WHERE `id_cultor` = `cultor`.`id`), '') ||
	COALESCE((SELECT 'Subsidio: ' || `requerimiento_subsidio` || ' ' FROM `proteccion_social` WHERE `id_cultor` = `cultor`.`id`), '') ||
	COALESCE((SELECT 'Observaciones: ' || `proteccion_social`.`observaciones` || ' ' FROM `proteccion_social` WHERE `id_cultor` = `cultor`.`id`), '')
)
WHERE EXISTS (SELECT 1 FROM `proteccion_social` WHERE `id_cultor` = `cultor`.`id`);
--> statement-breakpoint
DROP TABLE IF EXISTS `proteccion_social`;
--> statement-breakpoint
CREATE TABLE `cultor_disciplina` (
	`id_cultor` integer NOT NULL,
	`id_disciplina` integer NOT NULL,
	PRIMARY KEY(`id_cultor`, `id_disciplina`),
	FOREIGN KEY (`id_cultor`) REFERENCES `cultor`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`id_disciplina`) REFERENCES `disciplina`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT OR IGNORE INTO `cultor_disciplina` (`id_cultor`, `id_disciplina`)
SELECT `id`, `disciplina_id` FROM `cultor` WHERE `disciplina_id` IS NOT NULL;
--> statement-breakpoint
CREATE TEMP TABLE `_bak_cultor_agrupacion` AS SELECT * FROM `cultor_agrupacion`;
--> statement-breakpoint
CREATE TEMP TABLE `_bak_cultor_disciplina` AS SELECT * FROM `cultor_disciplina`;
--> statement-breakpoint
DELETE FROM `cultor_agrupacion`;
--> statement-breakpoint
DELETE FROM `cultor_disciplina`;
--> statement-breakpoint
DROP INDEX IF EXISTS `cultor_email_unique`;
--> statement-breakpoint
DROP INDEX IF EXISTS `cultor_carnet_patria_unique`;
--> statement-breakpoint
DROP INDEX IF EXISTS `cultor_tipo_cedula_cedula_unique`;
--> statement-breakpoint
CREATE TABLE `cultor_new` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tipo_cedula` text NOT NULL,
	`cedula` text NOT NULL,
	`nombres` text NOT NULL,
	`apellidos` text NOT NULL,
	`sexo` text NOT NULL,
	`fecha_nacimiento` text NOT NULL,
	`lugar_nacimiento` text NOT NULL,
	`direccion` text NOT NULL,
	`parroquia_id` integer NOT NULL,
	`telefono` text NOT NULL,
	`email` text,
	`carnet_patria` text,
	`trayectoria` text NOT NULL,
	`created_at` integer DEFAULT (strftime('%s','now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s','now')) NOT NULL,
	`created_by` integer NOT NULL,
	`estado_cultor` text DEFAULT 'activo' NOT NULL,
	`observaciones` text,
	FOREIGN KEY (`parroquia_id`) REFERENCES `parroquia`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT cultor_tipo_cedula_check CHECK (`tipo_cedula` in ('V', 'E')),
	CONSTRAINT cultor_cedula_check CHECK (`cedula` <> '' and `cedula` not glob '*[^0-9]*'),
	CONSTRAINT cultor_sexo_check CHECK (`sexo` in ('M', 'F')),
	CONSTRAINT cultor_fecha_nacimiento_check CHECK (`fecha_nacimiento` like '____-__-__'),
	CONSTRAINT cultor_estado_cultor_check CHECK (`estado_cultor` in ('activo', 'inactivo', 'fallecido'))
);
--> statement-breakpoint
INSERT INTO `cultor_new`
	(`id`, `tipo_cedula`, `cedula`, `nombres`, `apellidos`, `sexo`, `fecha_nacimiento`,
	 `lugar_nacimiento`, `direccion`, `parroquia_id`, `telefono`, `email`, `carnet_patria`,
	 `trayectoria`, `created_at`, `updated_at`, `created_by`, `estado_cultor`, `observaciones`)
SELECT
	`id`, `tipo_cedula`, `cedula`, `nombres`, `apellidos`, `sexo`, `fecha_nacimiento`,
	`lugar_nacimiento`, `direccion`, `parroquia_id`, `telefono`, `email`, `carnet_patria`,
	`trayectoria`, `created_at`, `updated_at`, `created_by`, `estado_cultor`, `observaciones`
FROM `cultor`;
--> statement-breakpoint
DROP TABLE `cultor`;
--> statement-breakpoint
ALTER TABLE `cultor_new` RENAME TO `cultor`;
--> statement-breakpoint
INSERT INTO `cultor_agrupacion` SELECT * FROM `_bak_cultor_agrupacion`;
--> statement-breakpoint
INSERT INTO `cultor_disciplina` SELECT * FROM `_bak_cultor_disciplina`;
--> statement-breakpoint
DROP TABLE `_bak_cultor_agrupacion`;
--> statement-breakpoint
DROP TABLE `_bak_cultor_disciplina`;
--> statement-breakpoint
CREATE UNIQUE INDEX `cultor_email_unique` ON `cultor` (`email`);
--> statement-breakpoint
CREATE UNIQUE INDEX `cultor_carnet_patria_unique` ON `cultor` (`carnet_patria`);
--> statement-breakpoint
CREATE UNIQUE INDEX `cultor_tipo_cedula_cedula_unique` ON `cultor` (`tipo_cedula`,`cedula`);
