<script lang="ts">
  import StadisticCards from "$lib/components/ui/StadisticCards.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import ExpandableContainer from "$lib/components/ui/ExpandableContainer.svelte";
  import { goto } from "$app/navigation";
  import type { PageData } from "./$types";
  import type { EstadoCultor } from "$lib/types/cultor";
  import {
    Drama,
    UsersRound,
    Palette,
    UserCheck,
    Clipboard,
  } from "lucide-svelte";

  export let data: PageData;

  const numberFormat = new Intl.NumberFormat("es-VE");

  const fechaFormat = new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const actualizadoFormat = new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const estadoInfo: Record<EstadoCultor, { label: string; classes: string }> = {
    activo: { label: "Activo", classes: "bg-success/10 text-success" },
    inactivo: { label: "Inactivo", classes: "bg-warning/10 text-warning" },
    fallecido: {
      label: "Fallecido",
      classes: "bg-on-surface-variant/10 text-on-surface-variant",
    },
  };

  $: estadisticas = [
    {
      title: "Cultores registrados",
      number: numberFormat.format(data.estadisticas.cultores),
      icon: Drama,
    },
    {
      title: "Agrupaciones registradas",
      number: numberFormat.format(data.estadisticas.agrupaciones),
      icon: UsersRound,
    },
    {
      title: "Disciplinas artísticas",
      number: numberFormat.format(data.estadisticas.disciplinas),
      icon: Palette,
    },
    {
      title: "Usuarios activos",
      number: numberFormat.format(data.estadisticas.usuariosActivos),
      icon: UserCheck,
    },
  ];

  function formatearFecha(segundos: number) {
    return fechaFormat.format(new Date(segundos * 1000));
  }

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
      <span class="text-body-sm text-muted-foreground"
        >Actualizado: {actualizadoFormat.format(
          new Date(data.actualizado * 1000),
        )}</span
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

        <ExpandableContainer maxHeight={170}>
          <ul class="mt-3 flex flex-col">
            {#each data.recientes as cultor}
              <li
                class="flex flex-wrap items-center gap-gutter-md border-b border-outline-variant/70 py-3 last:border-0"
              >
                <div
                  class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-label-md font-bold text-primary"
                >
                  {iniciales(`${cultor.nombres} ${cultor.apellidos}`)}
                </div>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-label-md font-label text-on-surface">
                    {cultor.nombres}
                    {cultor.apellidos}
                  </p>
                  <p class="text-body-sm text-muted-foreground">
                    C.I. {cultor.tipoCedula}-{cultor.cedula} · {formatearFecha(
                      cultor.createdAt,
                    )}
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
                  class="rounded-full px-2 py-0.5 text-label-sm font-label {estadoInfo[
                    cultor.estadoCultor
                  ].classes}"
                >
                  {estadoInfo[cultor.estadoCultor].label}
                </span>
              </li>
            {:else}
              <li class="py-3 text-body-sm text-muted-foreground">
                No hay cultores registrados en los últimos 3 meses.
              </li>
            {/each}
          </ul>
        </ExpandableContainer>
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

        <ExpandableContainer maxHeight={150}>
          <div class="mt-4 flex flex-1 flex-col justify-between gap-gutter-md">
            {#each data.destacadas as disciplina}
              <div>
                <div class="flex items-center justify-between text-body-sm">
                  <span class="text-on-surface">{disciplina.nombre}</span>
                  <span class="tabular-nums text-muted-foreground"
                    >{numberFormat.format(disciplina.total)}</span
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
            {:else}
              <p class="text-body-sm text-muted-foreground">
                Aún no hay disciplinas con cultores registrados.
              </p>
            {/each}
          </div>
        </ExpandableContainer>
      </article>
    </div>
  </div>
</section>
