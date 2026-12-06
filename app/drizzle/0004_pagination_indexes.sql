CREATE INDEX IF NOT EXISTS `cultor_apellidos_nombres_idx` ON `cultor` (`apellidos`, `nombres`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `cultor_cedula_idx` ON `cultor` (`cedula`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `cultor_estado_cultor_idx` ON `cultor` (`estado_cultor`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `cultor_parroquia_id_idx` ON `cultor` (`parroquia_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `cultor_created_at_idx` ON `cultor` (`created_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `cultor_disciplina_disciplina_cultor_idx` ON `cultor_disciplina` (`id_disciplina`, `id_cultor`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `cultor_agrupacion_cultor_idx` ON `cultor_agrupacion` (`id_cultor`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `cultor_agrupacion_agrupacion_idx` ON `cultor_agrupacion` (`id_agrupacion`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `agrupacion_disciplina_disciplina_agrupacion_idx` ON `agrupacion_disciplina` (`id_disciplina`, `id_agrupacion`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bitacora_resultado_fecha_idx` ON `bitacora` (`resultado`, `fecha_hora`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `usuarios_rol_estado_idx` ON `usuarios` (`rol`, `estado`);
