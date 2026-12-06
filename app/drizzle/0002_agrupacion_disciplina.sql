CREATE TABLE `agrupacion_disciplina` (
	`id_agrupacion` integer NOT NULL,
	`id_disciplina` integer NOT NULL,
	PRIMARY KEY(`id_agrupacion`, `id_disciplina`),
	FOREIGN KEY (`id_agrupacion`) REFERENCES `agrupaciones`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`id_disciplina`) REFERENCES `disciplina`(`id`) ON UPDATE no action ON DELETE cascade
);
