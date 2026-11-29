<script lang="ts">
  import StadisticCards from "$lib/components/ui/StadisticCards.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import { goto } from "$app/navigation";
  import {
    Drama,
    UsersRound,
    Palette,
    UserCheck,
    Clipboard,
  } from "lucide-svelte";

  type CultorReciente = {
    nombre: string;
    cedula: string;
    disciplinas: string[];
    fecha: string;
    estado: "activo" | "inactivo";
  };

  // Panel de demostración: ningún dato consulta la base de datos todavía.
  const estadisticas = [
    { title: "Cultores registrados", number: "1,284", icon: Drama },
    { title: "Agrupaciones activas", number: "51", icon: UsersRound },
    { title: "Disciplinas artísticas", number: "7", icon: Palette },
    { title: "Usuarios activos", number: "24", icon: UserCheck },
  ];

  const cultoresRecientes: CultorReciente[] = [
    {
      nombre: "María Elena Rodríguez",
      cedula: "18.462.903",
      disciplinas: ["Música", "Teatro"],
      fecha: "24 nov 2026",
      estado: "activo",
    },
    {
      nombre: "José Alejandro Hernández",
      cedula: "9.874.512",
      disciplinas: ["Artesanía"],
      fecha: "12 oct 2026",
      estado: "activo",
    },
    {
      nombre: "Carmen Rosa Martínez",
      cedula: "22.138.476",
      disciplinas: ["Danza", "Literatura"],
      fecha: "03 sep 2026",
      estado: "inactivo",
    },
  ];

  const disciplinasDestacadas = [
    { nombre: "Música", total: 348, porcentaje: 28 },
    { nombre: "Danza", total: 236, porcentaje: 19 },
    { nombre: "Artesanía", total: 199, porcentaje: 16 },
    { nombre: "Teatro", total: 154, porcentaje: 12 },
    { nombre: "Literatura", total: 128, porcentaje: 10 },
  ];

  function iniciales(nombre: string) {
    return nombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((parte) => parte.charAt(0))
      .join("")
      .toUpperCase();
  }
</script>

<section class="px-10 py-6 overflow-y-auto">
  <div
    class="flex flex-row flex-wrap items-center justify-between gap-gutter-sm"
  >
    <div>
      <h2 class="text-primary capitalize text-4xl">Panel de control</h2>
      <p class="font-sans font-light text-sm">
        Resumen general del sistema de registro cultural de Incudef.
      </p>
    </div>
    <div class="flex items-center gap-gutter-sm">
      <span
        class="rounded-full border border-primary/20 bg-primary-container px-gutter-sm py-0.5 text-label-sm font-label text-primary"
      >
        Datos de demostración
      </span>
      <span class="text-body-sm text-muted-foreground"
        >Actualizado: 29 nov 2026</span
      >
    </div>
  </div>

  <div class="my-3 mx-auto flex flex-row flex-wrap gap-10">
    {#each estadisticas as estadistica}
      <StadisticCards
        title={estadistica.title}
        number={estadistica.number}
        icon={estadistica.icon}
      />
    {/each}
  </div>

  <div class="grid grid-cols-2 grid-rows-1 gap-6 lg:grid-cols-3">
    <div class="flex flex-col gap-6 lg:col-span-2">
      <article
        class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm"
      >
        <div class="flex items-center justify-between gap-gutter-sm">
          <div>
            <h3 class="font-serif text-headline-md text-primary">
              Cultores recientes
            </h3>
            <p class="text-body-sm text-muted-foreground">
              Registros incorporados en los últimos 3 meses.
            </p>
          </div>
          <span
            class="rounded-full bg-primary/10 px-gutter-sm py-0.5 text-label-sm font-label text-primary"
          >
            Últimos 3 meses
          </span>
        </div>

        <ul class="mt-3 flex flex-col">
          {#each cultoresRecientes as cultor}
            <li
              class="flex flex-wrap items-center gap-gutter-md border-b border-outline-variant/70 py-3 last:border-0"
            >
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-label-md font-bold text-primary"
              >
                {iniciales(cultor.nombre)}
              </div>
              <div class="min-w-0 flex-1">
                <p class="truncate text-label-md font-label text-on-surface">
                  {cultor.nombre}
                </p>
                <p class="text-body-sm text-muted-foreground">
                  C.I. {cultor.cedula} · {cultor.fecha}
                </p>
              </div>
              <div class="flex flex-wrap justify-end gap-1">
                {#each cultor.disciplinas as disciplina}
                  <span
                    class="rounded-full border border-primary/20 bg-primary-container px-2 py-0.5 text-label-sm text-primary"
                  >
                    {disciplina}
                  </span>
                {/each}
              </div>
              <span
                class="rounded-full px-2 py-0.5 text-label-sm font-label {cultor.estado ===
                'activo'
                  ? 'bg-success/10 text-success'
                  : 'bg-warning/10 text-warning'}"
              >
                {cultor.estado === "activo" ? "Activo" : "Inactivo"}
              </span>
            </li>
          {/each}
        </ul>
      </article>

      <article
        class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm"
      >
        <h3 class="font-serif text-headline-md text-primary">
          Accesos rápidos
        </h3>
        <p class="text-body-sm text-muted-foreground">
          Continúa con las tareas más frecuentes.
        </p>
        <div class="mt-3 flex flex-wrap gap-gutter-sm">
          <Button
            variant="primary"
            className="gap-gutter-xs"
            on:click={() => goto("/app/cultores")}
          >
            <Drama size={18} />
            Registrar cultor
          </Button>
          <Button
            variant="accent"
            className="gap-gutter-xs"
            on:click={() => goto("/app/agrupaciones")}
          >
            <UsersRound size={18} />
            Agrupaciones
          </Button>
          <Button
            variant="accent"
            className="gap-gutter-xs"
            on:click={() => goto("/app/reportes")}
          >
            <Clipboard size={18} />
            Reportes
          </Button>
        </div>
      </article>
    </div>

    <div class="flex h-full flex-col gap-6">
      <article
        class="flex h-full flex-col rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm"
      >
        <div class="flex items-center gap-gutter-xs">
          <Palette size={18} class="text-primary" />
          <h3 class="font-serif text-headline-md text-primary">
            Disciplinas destacadas
          </h3>
        </div>
        <p class="text-body-sm text-muted-foreground">
          Distribución aproximada del padrón.
        </p>

        <div class="mt-4 flex flex-1 flex-col justify-between gap-gutter-md">
          {#each disciplinasDestacadas as disciplina}
            <div>
              <div class="flex items-center justify-between text-body-sm">
                <span class="text-on-surface">{disciplina.nombre}</span>
                <span class="tabular-nums text-muted-foreground"
                  >{disciplina.total}</span
                >
              </div>
              <div
                class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-primary/70 dark:bg-primary-container"
              >
                <div
                  class="h-full rounded-full bg-accent"
                  style:width={`${disciplina.porcentaje}%`}
                ></div>
              </div>
            </div>
          {/each}
        </div>
      </article>
    </div>
  </div>
</section>
