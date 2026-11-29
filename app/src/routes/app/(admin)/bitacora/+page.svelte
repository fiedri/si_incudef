<script lang="ts">
  import StadisticCards from "$lib/components/ui/StadisticCards.svelte";
  import {
    Clipboard,
    UserCheck,
    ShieldCheck,
    Drama,
    UsersRound,
    User,
    History,
  } from "lucide-svelte";

  type TipoEvento = "cultor" | "agrupación" | "usuario" | "sistema";

  type Evento = {
    id: number;
    accion: string;
    detalle: string;
    usuario: string;
    fecha: string;
    tipo: TipoEvento;
  };

  // Bitácora de demostración: no consulta la base de datos.
  const eventos: Evento[] = [
    {
      id: 1,
      accion: "Cultor registrado",
      detalle: "María Elena Rodríguez · Música, Teatro",
      usuario: "admin",
      fecha: "29 nov 2026, 09:42",
      tipo: "cultor",
    },
    {
      id: 2,
      accion: "Agrupación actualizada",
      detalle: "Tambor Coreano · Se actualizó la descripción",
      usuario: "operador01",
      fecha: "28 nov 2026, 16:15",
      tipo: "agrupación",
    },
    {
      id: 3,
      accion: "Identidad verificada",
      detalle: "Cédula de J. Hernández validada correctamente",
      usuario: "operador01",
      fecha: "27 nov 2026, 11:03",
      tipo: "cultor",
    },
    {
      id: 4,
      accion: "Usuario creado",
      detalle: "Nuevo acceso con rol operador",
      usuario: "admin",
      fecha: "26 nov 2026, 08:27",
      tipo: "usuario",
    },
    {
      id: 5,
      accion: "Agrupación registrada",
      detalle: "Danzas Paraguaná · Danza",
      usuario: "admin",
      fecha: "25 nov 2026, 14:50",
      tipo: "agrupación",
    },
    {
      id: 6,
      accion: "Respaldo programado",
      detalle: "Copia de seguridad diaria completada",
      usuario: "sistema",
      fecha: "24 nov 2026, 00:05",
      tipo: "sistema",
    },
  ];

  const estadisticas = [
    { title: "Eventos registrados", number: "128", icon: Clipboard },
    { title: "Eventos hoy", number: "7", icon: UserCheck },
    { title: "Usuarios auditados", number: "4", icon: ShieldCheck },
  ];

  const tipos: Array<TipoEvento | "todos"> = [
    "todos",
    "cultor",
    "agrupación",
    "usuario",
    "sistema",
  ];

  let tipoFiltro: TipoEvento | "todos" = "todos";
  let busqueda = "";

  $: eventosFiltrados = eventos.filter(
    (evento) =>
      (tipoFiltro === "todos" || evento.tipo === tipoFiltro) &&
      (!busqueda.trim() ||
        `${evento.accion} ${evento.detalle} ${evento.usuario}`
          .toLocaleLowerCase("es")
          .includes(busqueda.trim().toLocaleLowerCase("es")))
  );

  function claseTipo(tipo: TipoEvento) {
    if (tipo === "cultor") return "bg-primary/10 text-primary";
    if (tipo === "agrupación") return "bg-primary-container text-primary";
    if (tipo === "usuario") return "bg-success/10 text-success";
    return "bg-warning/10 text-warning";
  }

  function iconoTipo(tipo: TipoEvento) {
    if (tipo === "cultor") return Drama;
    if (tipo === "agrupación") return UsersRound;
    if (tipo === "usuario") return User;
    return ShieldCheck;
  }
</script>

<section class="px-10 py-6 overflow-y-auto">
  <div class="flex flex-row flex-wrap items-center justify-between gap-gutter-sm">
    <div>
      <h2 class="text-primary capitalize text-4xl">Bitácora del sistema</h2>
      <p class="font-sans font-light text-sm">
        Registro cronológico de movimientos. Datos de demostración.
      </p>
    </div>
    <span class="inline-flex items-center gap-gutter-xs rounded-full border border-primary/20 bg-primary-container px-gutter-sm py-0.5 text-label-sm font-label text-primary">
      <ShieldCheck size={16} />
      Solo administradores
    </span>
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

  <div class="mb-3 flex flex-wrap items-center gap-gutter-sm">
    <input
      aria-label="Buscar en la bitácora"
      type="search"
      class="field w-full py-gutter-xs text-body-sm sm:max-w-xs"
      placeholder="Buscar por acción, detalle o usuario"
      bind:value={busqueda}
    />
    <select
      aria-label="Filtrar por tipo de evento"
      class="field w-auto py-gutter-xs text-body-sm"
      bind:value={tipoFiltro}
    >
      {#each tipos as tipo}
        <option value={tipo}>
          {tipo === "todos" ? "Todos los eventos" : tipo.charAt(0).toUpperCase() + tipo.slice(1)}
        </option>
      {/each}
    </select>
  </div>

  <article class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm">
    <div class="mb-2 flex items-center gap-gutter-xs">
      <History size={18} class="text-primary" />
      <h3 class="font-serif text-headline-md text-primary">Actividad reciente</h3>
      <span class="ml-auto text-body-sm text-muted-foreground">
        {eventosFiltrados.length} evento{eventosFiltrados.length === 1 ? "" : "s"}
      </span>
    </div>

    <ul class="flex flex-col">
      {#each eventosFiltrados as evento (evento.id)}
        <li class="flex flex-wrap items-center gap-gutter-md border-b border-outline-variant/70 py-3 last:border-0">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md {claseTipo(evento.tipo)}">
            <svelte:component this={iconoTipo(evento.tipo)} size={18} />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-label-md font-label text-on-surface">{evento.accion}</p>
            <p class="text-body-sm text-muted-foreground">{evento.detalle}</p>
          </div>
          <div class="hidden flex-col items-end sm:flex">
            <span class="text-body-sm text-on-surface">{evento.usuario}</span>
            <span class="text-body-sm text-muted-foreground">{evento.fecha}</span>
          </div>
          <span class="rounded-full px-2 py-0.5 text-label-sm font-label {claseTipo(evento.tipo)}">
            {evento.tipo}
          </span>
        </li>
      {:else}
        <li class="py-8 text-center text-body-sm text-muted-foreground">
          No hay eventos que coincidan con los filtros.
        </li>
      {/each}
    </ul>
  </article>
</section>
