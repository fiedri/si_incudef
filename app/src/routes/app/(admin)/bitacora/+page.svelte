<script lang="ts">
  import Datatable from "$lib/components/ui/Datatable.svelte";
  import StadisticCards from "$lib/components/ui/StadisticCards.svelte";
  import {
    Clipboard,
    UserCheck,
    UsersRound,
    ShieldCheck,
  } from "lucide-svelte";
  import type { PageData } from "./$types";

  export let data: PageData;

  let moduloFiltro = "";
  let resultadoFiltro = "";
  let desdeFiltro = "";
  let hastaFiltro = "";

  $: filtrosServidor = {
    modulo: moduloFiltro,
    resultado: resultadoFiltro,
    desde: desdeFiltro,
    hasta: hastaFiltro,
  };

  const formatoFecha = new Intl.DateTimeFormat("es-VE", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  function formatearFecha(fechaHora: number): string {
    return formatoFecha.format(new Date(fechaHora * 1000));
  }

  function escapeHtml(value: unknown) {
    return String(value).replace(/[&<>"']/g, (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!)
    );
  }

  const columnLabels: Record<string, string> = {
    fechaHora: "Fecha/hora",
    usuario: "Usuario",
    modulo: "Módulo",
    accion: "Acción",
    descripcion: "Descripción",
    entidad: "Entidad",
    resultado: "Resultado",
  };

  const columnFormatters: Record<
    string,
    (value: unknown, row: Record<string, unknown>) => string
  > = {
    fechaHora: (value) =>
      `<span class="whitespace-nowrap text-on-surface">${escapeHtml(
        formatearFecha(Number(value))
      )}</span>`,
    resultado: (value) => {
      const esFallo = String(value) === "Fallo";
      return `<span class="rounded-full px-2 py-0.5 text-label-sm font-label ${
        esFallo ? "bg-warning/10 text-warning" : "bg-success/10 text-success"
      }">${escapeHtml(value)}</span>`;
    },
    metadata: (value) => {
      const texto = String(value ?? "").trim();
      if (!texto) {
        return `<span class="text-muted-foreground">—</span>`;
      }

      try {
        const parsed = JSON.parse(texto);
        return `<details><summary class="cursor-pointer text-label-sm text-primary">Ver</summary><pre class="mt-1 max-w-xs overflow-x-auto whitespace-pre-wrap text-label-sm text-muted-foreground">${escapeHtml(
          JSON.stringify(parsed, null, 2)
        )}</pre></details>`;
      } catch {
        return `<span class="text-muted-foreground">${escapeHtml(texto)}</span>`;
      }
    },
  };
</script>

<section class="px-10 py-6 overflow-y-auto">
  <div class="flex flex-row flex-wrap items-center justify-between gap-gutter-sm">
    <div>
      <h2 class="text-primary capitalize text-4xl">Bitácora del sistema</h2>
      <p class="font-sans font-light text-sm">
        Registro cronológico de inicios de sesión y operaciones del sistema.
      </p>
    </div>
    <span
      class="inline-flex items-center gap-gutter-xs rounded-full border border-primary/20 bg-primary-container px-gutter-sm py-0.5 text-label-sm font-label text-primary"
    >
      <ShieldCheck size={16} />
      Solo administradores
    </span>
  </div>

  <div class="my-3 mx-auto flex flex-row flex-wrap gap-10">
    <StadisticCards
      title="Eventos registrados"
      number={data.resumen.total}
      icon={Clipboard}
    />
    <StadisticCards
      title="Eventos hoy"
      number={data.resumen.hoy}
      icon={UserCheck}
    />
    <StadisticCards
      title="Usuarios auditados"
      number={data.resumen.usuariosAuditados}
      icon={UsersRound}
    />
    <StadisticCards
      title="Fallos"
      number={data.resumen.fallos}
      icon={ShieldCheck}
    />
  </div>

  <div class="mb-3 rounded-lg border border-outline-variant bg-surface-container p-gutter-md shadow-sm">
    <div class="flex flex-wrap items-end gap-gutter-sm">
      <div>
        <label for="bitacora-modulo" class="block text-label-sm text-muted-foreground mb-gutter-xs">Módulo</label>
        <select
          id="bitacora-modulo"
          aria-label="Filtrar por módulo"
          class="field w-auto py-gutter-xs text-body-sm"
          bind:value={moduloFiltro}
        >
          <option value="">Todos los módulos</option>
          <option value="auth">Autenticación</option>
          <option value="cultores">Cultores</option>
          <option value="agrupaciones">Agrupaciones</option>
          <option value="usuarios">Usuarios</option>
          <option value="disciplinas">Disciplinas</option>
          <option value="configuracion">Configuración</option>
        </select>
      </div>

      <div>
        <label for="bitacora-resultado" class="block text-label-sm text-muted-foreground mb-gutter-xs">Resultado</label>
        <select
          id="bitacora-resultado"
          aria-label="Filtrar por resultado"
          class="field w-auto py-gutter-xs text-body-sm"
          bind:value={resultadoFiltro}
        >
          <option value="">Todos los resultados</option>
          <option value="exito">Éxito</option>
          <option value="fallo">Fallo</option>
        </select>
      </div>

      <div>
        <label for="bitacora-desde" class="block text-label-sm text-muted-foreground mb-gutter-xs">Desde</label>
        <input
          id="bitacora-desde"
          aria-label="Filtrar desde fecha"
          type="date"
          class="field w-auto py-gutter-xs text-body-sm"
          bind:value={desdeFiltro}
        />
      </div>

      <div>
        <label for="bitacora-hasta" class="block text-label-sm text-muted-foreground mb-gutter-xs">Hasta</label>
        <input
          id="bitacora-hasta"
          aria-label="Filtrar hasta fecha"
          type="date"
          class="field w-auto py-gutter-xs text-body-sm"
          bind:value={hastaFiltro}
        />
      </div>
    </div>
  </div>

  <Datatable
    serverSide={true}
    ajaxUrl="/app/bitacora/datatable"
    filters={filtrosServidor}
    nonOrderableColumns={["descripcion", "entidad"]}
    initialOrder={[0, "desc"]}
    title="Actividad registrada"
    columnLabels={columnLabels}
    columnFormatters={columnFormatters}
    keyField="id"
    showCreate={false}
    showActions={false}
    entityName="evento"
  />
</section>
