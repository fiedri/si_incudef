CREATE TABLE `bitacora` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`fecha_hora` integer DEFAULT (strftime('%s','now')) NOT NULL,
	`usuario_id` integer,
	`modulo` text NOT NULL,
	`accion` text NOT NULL,
	`descripcion` text NOT NULL,
	`entidad` text,
	`entidad_id` integer,
	`resultado` text DEFAULT 'exito' NOT NULL,
	`metadata` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "bitacora_resultado_check" CHECK(`resultado` in ('exito', 'fallo'))
);
--> statement-breakpoint
CREATE INDEX `bitacora_fecha_hora_idx` ON `bitacora` (`fecha_hora`);
--> statement-breakpoint
CREATE INDEX `bitacora_usuario_id_idx` ON `bitacora` (`usuario_id`);
--> statement-breakpoint
CREATE INDEX `bitacora_modulo_accion_idx` ON `bitacora` (`modulo`,`accion`);
--> statement-breakpoint
CREATE INDEX `bitacora_entidad_idx` ON `bitacora` (`entidad`,`entidad_id`);
