<script lang="ts">
  import { onDestroy } from "svelte";
  import StadisticCards from "$lib/components/ui/StadisticCards.svelte";
  import Datatable from "$lib/components/ui/Datatable.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import CultorDetalleModal from "$lib/components/cultores/CultorDetalleModal.svelte";
  import AgregarDisciplinaInput from "$lib/components/disciplinas/AgregarDisciplinaInput.svelte";
  import {
    UsersRound,
    UserCheck,
    X,
    AlertCircle,
    Search,
    UserPlus,
    Trash2,
    Eye,
  } from "lucide-svelte";
  import type { CultorDetalle, EstadoCultor } from "$lib/types/cultor";
  import { enhance } from "$app/forms";
  import { invalidate } from "$app/navigation";
  import type { SubmitFunction } from "@sveltejs/kit";
  import type { PageData } from "./$types";
  import { withNotifications, notifyError } from "$lib/utils/enhance";
  import LoadingDots from "$lib/components/ui/LoadingDots.svelte";
  import LoadingScreen from "$lib/components/ui/LoadingScreen.svelte";

  export let data: PageData;

  type AgrupacionMiembro = {
    id: number;
    tipoCedula: "V" | "E";
    cedula: string;
    nombres: string;
    apellidos: string;
    estadoCultor: EstadoCultor;
    rol: "lider" | "miembro";
  };

  type AgrupacionDisciplina = { id: number; nombre: string };

  type AgrupacionDetalle = {
    id: number;
    nombre: string;
    descripcion: string;
    miembros: AgrupacionMiembro[];
    integrantes: number;
    disciplinas: AgrupacionDisciplina[];
  };

  type CultorSeleccion = {
    id: number;
    tipoCedula: "V" | "E";
    cedula: string;
    nombres: string;
    apellidos: string;
    estadoCultor: EstadoCultor;
    nombreCompleto?: string;
    disciplinas?: string[];
  };

  type IntegranteDraft = AgrupacionMiembro;

  let tabla: any;

  let modalVisible = false;
  let nombre = "";
  let descripcion = "";
  let disciplinasSeleccionadas: number[] = [];
  let editingAgrupacion: AgrupacionDetalle | null = null;
  let agrupacionDetalle: AgrupacionDetalle | null = null;
  let agrupacionError = "";
  let nuevaDisciplina = "";
  let submitting = false;

  const handleAgrupacionForm: SubmitFunction = () => async ({
    result,
    update,
  }) => {
    if (result.type === "success") {
      const payload = result.data as
        | {
            disciplina?: { id: number; nombre: string };
            intent?: string;
            created?: boolean;
            agrupacion?: { id: number; nombre: string };
          }
        | undefined;

      if (payload?.intent === "disciplina" && payload.disciplina) {
        const nueva = payload.disciplina;
        if (!disciplinasSeleccionadas.includes(nueva.id)) {
          disciplinasSeleccionadas = [...disciplinasSeleccionadas, nueva.id];
        }
        nuevaDisciplina = "";
        agrupacionError = "";
      } else if (payload?.intent === "agrupacion") {
        closeModal();
        tabla?.reload();
        if (payload.created && payload.agrupacion) {
          openIntegrantes(payload.agrupacion.id, payload.agrupacion.nombre, []);
        }
      }
      void invalidate("app:agrupaciones");
    } else if (result.type === "failure") {
      const payload = result.data as
        | { intent?: string; error?: string }
        | undefined;

      if (payload?.intent === "integrantes") {
        integrantesError =
          payload.error ?? "No se pudieron guardar los integrantes.";
      } else if (payload?.intent === "agrupacion") {
        agrupacionError =
          payload.error ?? "No se pudo completar la operación.";
      } else if (payload?.intent === "disciplina") {
        agrupacionError =
          payload.error ?? "No se pudo agregar la disciplina.";
      }
    }

    await update({ invalidateAll: false });
  };

  const submitAgrupacion = withNotifications(
    (value) => (submitting = value),
    handleAgrupacionForm,
    { error: false },
  );

  let integrantesModalVisible = false;
  let integrantesTarget: { id: number; nombre: string } | null = null;
  let integrantesDraft: IntegranteDraft[] = [];
  let busquedaIntegrante = "";
  let incluirInactivos = false;
  let integrantesError = "";
  let integrantesSubmitting = false;
  const submitIntegrantes = withNotifications(
    (value) => (integrantesSubmitting = value),
    () => async ({ result, update }) => {
      if (result.type === "success") {
        closeIntegrantes();
        tabla?.reload();
        void invalidate("app:agrupaciones");
      } else if (result.type === "failure") {
        const payload = result.data as { error?: string } | undefined;
        integrantesError =
          payload?.error ?? "No se pudieron guardar los integrantes.";
      }

      await update({ invalidateAll: false });
    },
    { error: false },
  );
  let cultorDetalle: CultorDetalle | null = null;
  let cargandoCultorDetalle = false;

  let resultadosIntegrantes: CultorSeleccion[] = [];
  let buscandoIntegrantes = false;
  let busquedaIntegrantesError = "";
  let busquedaTimer: ReturnType<typeof setTimeout> | undefined;
  let busquedaSeq = 0;

  onDestroy(() => {
    if (busquedaTimer) clearTimeout(busquedaTimer);
  });

  $: isEditing = Boolean(editingAgrupacion);

  $: resultadosDisponibles = resultadosIntegrantes.filter(
    (cultor) => !integrantesDraft.some((miembro) => miembro.id === cultor.id)
  );

  function openIntegrantes(
    id: number,
    nombreAgrupacion: string,
    miembros: AgrupacionMiembro[]
  ) {
    integrantesTarget = { id, nombre: nombreAgrupacion };
    integrantesDraft = miembros.map((miembro) => ({ ...miembro }));
    busquedaIntegrante = "";
    incluirInactivos = false;
    integrantesError = "";
    resultadosIntegrantes = [];
    busquedaIntegrantesError = "";
    integrantesModalVisible = true;
  }

  function closeIntegrantes() {
    integrantesModalVisible = false;
    integrantesTarget = null;
    integrantesDraft = [];
    busquedaIntegrante = "";
    incluirInactivos = false;
    integrantesError = "";
    resultadosIntegrantes = [];
    busquedaIntegrantesError = "";
    if (busquedaTimer) {
      clearTimeout(busquedaTimer);
      busquedaTimer = undefined;
    }
  }

  function gestionarIntegrantesDetalle() {
    if (!agrupacionDetalle) return;
    const { id, nombre: nombreAgrupacion, miembros } = agrupacionDetalle;
    closeDetalle();
    openIntegrantes(id, nombreAgrupacion, miembros);
  }

  function agregarIntegrante(cultor: CultorSeleccion) {
    if (integrantesDraft.some((miembro) => miembro.id === cultor.id)) return;
    integrantesDraft = [
      ...integrantesDraft,
      {
        id: cultor.id,
        tipoCedula: cultor.tipoCedula,
        cedula: cultor.cedula,
        nombres: cultor.nombres,
        apellidos: cultor.apellidos,
        estadoCultor: cultor.estadoCultor,
        rol: "miembro",
      },
    ];
    busquedaIntegrante = "";
    resultadosIntegrantes = [];
    busquedaIntegrantesError = "";
  }

  function cambiarRol(id: number, rol: "lider" | "miembro") {
    integrantesDraft = integrantesDraft.map((m) =>
      m.id === id ? { ...m, rol } : m
    );
  }

  function onRolSelect(id: number, event: Event) {
    const target = event.currentTarget as HTMLSelectElement;
    if (target.value === "lider" || target.value === "miembro") {
      cambiarRol(id, target.value);
    }
  }

  function quitarIntegrante(id: number) {
    integrantesDraft = integrantesDraft.filter((m) => m.id !== id);
  }

  function programarBusquedaIntegrante(termino: string) {
    busquedaIntegrante = termino;
    if (busquedaTimer) clearTimeout(busquedaTimer);
    const consulta = termino.trim();
    if (!consulta) {
      resultadosIntegrantes = [];
      busquedaIntegrantesError = "";
      buscandoIntegrantes = false;
      busquedaSeq += 1;
      return;
    }
    busquedaTimer = setTimeout(() => {
      void buscarIntegrantes(consulta);
    }, 300);
  }

  async function buscarIntegrantes(termino: string) {
    const seq = ++busquedaSeq;
    buscandoIntegrantes = true;
    busquedaIntegrantesError = "";
    try {
      const url = new URL("/app/agrupaciones/cultores", window.location.origin);
      url.searchParams.set("q", termino);
      if (incluirInactivos) url.searchParams.set("incluirInactivos", "1");
      const res = await fetch(url);
      if (seq !== busquedaSeq) return;
      if (!res.ok) {
        resultadosIntegrantes = [];
        busquedaIntegrantesError = "No se pudo buscar cultores. Intente nuevamente.";
        return;
      }
      resultadosIntegrantes = (await res.json()) as CultorSeleccion[];
    } catch {
      if (seq === busquedaSeq) {
        resultadosIntegrantes = [];
        busquedaIntegrantesError = "No se pudo buscar cultores. Intente nuevamente.";
      }
    } finally {
      if (seq === busquedaSeq) buscandoIntegrantes = false;
    }
  }

  function onIncluirInactivosChange(event: Event) {
    incluirInactivos = (event.currentTarget as HTMLInputElement).checked;
    const consulta = busquedaIntegrante.trim();
    if (consulta) {
      void buscarIntegrantes(consulta);
    }
  }

  $: miembrosJson = JSON.stringify(
    integrantesDraft.map(({ id, rol }) => ({ idCultor: id, rol }))
  );

  const numberFormat = new Intl.NumberFormat("es-VE", {
    maximumFractionDigits: 1,
  });

  $: estadisticas = [
    {
      title: "Total agrupaciones",
      number: numberFormat.format(data.resumenAgrupaciones.total),
      icon: UsersRound,
    },
    {
      title: "Integrantes registrados",
      number: numberFormat.format(data.resumenAgrupaciones.integrantes),
      icon: UserCheck,
    },
  ];

  let disciplinaFilterId: number | "" = "";

  $: filtrosServidor = {
    disciplinaId: disciplinaFilterId === "" ? "" : disciplinaFilterId,
  };

  const columnLabels: Record<string, string> = {
    nombre: "Agrupación",
    disciplinas: "Disciplinas",
    integrantes: "Integrantes",
  };

  function escapeHtml(value: unknown) {
    return String(value).replace(/[&<>"']/g, (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!)
    );
  }

  function badge(label: string) {
    return `<span class="inline-flex items-center rounded-full border border-primary/20 bg-primary-container px-gutter-sm py-0.5 text-label-sm font-label text-primary">${escapeHtml(label)}</span>`;
  }

  const eyeIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 opacity-60 transition-opacity group-hover:opacity-100"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>`;

  const columnFormatters: Record<
    string,
    (value: unknown, row: Record<string, unknown>) => string
  > = {
    nombre: (value, row) =>
      `<button type="button" data-action="view" data-id="${escapeHtml(row.id)}" title="Ver información completa" class="group inline-flex cursor-pointer items-center gap-1.5 rounded-sm text-left text-label-md font-label text-primary underline-offset-2 transition-colors duration-150 ease-state hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">${escapeHtml(value)}${eyeIcon}</button>`,
    disciplinas: (value) => {
      const texto = String(value ?? "").trim();
      if (!texto) {
        return `<span class="text-body-md text-muted-foreground">—</span>`;
      }
      return texto
        .split(", ")
        .filter(Boolean)
        .map((nombre) => badge(nombre))
        .join(" ");
    },
    integrantes: (value) =>
      `<span class="text-body-md tabular-nums text-on-surface">${escapeHtml(value)}</span>`,
  };

  function openCreateModal() {
    editingAgrupacion = null;
    nombre = "";
    descripcion = "";
    disciplinasSeleccionadas = [];
    nuevaDisciplina = "";
    agrupacionError = "";
    modalVisible = true;
  }

  function openEditModal(row: Record<string, unknown>) {
    const agrupacion = row.detalle as AgrupacionDetalle | undefined;
    if (!agrupacion) return;

    editingAgrupacion = agrupacion;
    nombre = agrupacion.nombre;
    descripcion = agrupacion.descripcion;
    disciplinasSeleccionadas = agrupacion.disciplinas.map(
      (disciplina) => disciplina.id
    );
    nuevaDisciplina = "";
    agrupacionError = "";
    modalVisible = true;
  }

  function openDetalle(row: Record<string, unknown>) {
    agrupacionDetalle = (row.detalle as AgrupacionDetalle | undefined) ?? null;
  }

  function closeModal() {
    modalVisible = false;
    editingAgrupacion = null;
    nuevaDisciplina = "";
    agrupacionError = "";
  }

  function closeDetalle() {
    agrupacionDetalle = null;
  }

  async function openCultorDetalle(id: number) {
    if (cargandoCultorDetalle) return;
    cargandoCultorDetalle = true;
    try {
      const res = await fetch(`/app/agrupaciones/cultores?id=${id}`);
      if (!res.ok) {
        notifyError("No se pudo cargar la información del cultor.");
        return;
      }
      const payload = (await res.json()) as { cultor?: CultorDetalle };
      cultorDetalle = payload.cultor ?? null;
    } catch {
      notifyError("No se pudo cargar la información del cultor.");
    } finally {
      cargandoCultorDetalle = false;
    }
  }

  function closeCultorDetalle() {
    cultorDetalle = null;
  }
</script>

<section class="px-10 py-6 overflow-y-auto">
  <div class="flex flex-row items-center justify-between">
    <div>
      <h2 class="text-primary capitalize text-4xl">
        Directorio de agrupaciones culturales
      </h2>
      <p class="font-sans font-light text-sm">
        Colectivos artísticos registrados en Incudef y su vínculo con los cultores.
      </p>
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

  <div class="mb-3 rounded-lg border border-outline-variant bg-surface-container p-gutter-md shadow-sm">
    <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
      <div class="flex flex-wrap items-center gap-gutter-sm">
        <select
          aria-label="Filtrar por disciplina artística"
          class="field w-auto py-gutter-xs text-body-sm"
          bind:value={disciplinaFilterId}
        >
          <option value="">Todas las disciplinas</option>
          {#each data.disciplinasDisponibles as disciplina}
            <option value={disciplina.id}>{disciplina.nombre}</option>
          {/each}
        </select>
      </div>
      <p class="text-body-sm text-muted-foreground">
        Atención Ciudadana • {numberFormat.format(data.resumenAgrupaciones.total)} agrupaciones y {numberFormat.format(data.resumenAgrupaciones.integrantes)} integrantes registrados
      </p>
    </div>
  </div>

  <Datatable
    bind:this={tabla}
    serverSide={true}
    ajaxUrl="/app/agrupaciones/datatable"
    filters={filtrosServidor}
    nonOrderableColumns={["disciplinas"]}
    title="Agrupaciones registradas"
    entityName="agrupación"
    createLabel="Registrar agrupación"
    keyField="id"
    {columnLabels}
    {columnFormatters}
    onCreate={openCreateModal}
    onEdit={openEditModal}
    onView={openDetalle}
    removeAction="remove"
    onRemoveSuccess={() => invalidate("app:agrupaciones")}
  />
</section>

{#if modalVisible}
  <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-foreground/40">
    <form
      method="POST"
      action={isEditing ? "?/update" : "?/save"}
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-registrar-agrupacion"
      autocomplete="off"
      class="w-full max-w-xl rounded-lg max-h-[90vh] bg-surface-container overflow-y-hidden flex flex-col shadow-lg border border-primary/30 relative text-left"
      use:enhance={submitAgrupacion}
    >
      {#if editingAgrupacion}
        <input type="hidden" name="id" value={editingAgrupacion.id} />
      {/if}
      <div
        class="px-gutter-xl pt-gutter-lg pb-gutter-md flex flex-row justify-between items-start gap-gutter-sm bg-surface-container-low border-b border-outline-variant"
      >
        <div>
          <h2 id="titulo-registrar-agrupacion" class="font-serif text-headline-md text-primary capitalize">
            {isEditing ? "Editar agrupación" : "Registrar nueva agrupación"}
          </h2>
          <p class="text-body-md text-muted-foreground">
            {isEditing
              ? "Actualice los datos de la agrupación y guarde los cambios."
              : "Complete el nombre y la descripción de la agrupación cultural."}
          </p>
        </div>
        <button type="button" aria-label="Cerrar modal" class="text-primary" on:click={closeModal}>
          <X />
        </button>
      </div>

      <div class="overflow-y-auto">
        <div class="flex flex-col gap-gutter-md p-5">
          <div>
            <label for="nombre-agrupacion" class="block text-label-lg text-on-surface mb-gutter-xs">Nombre</label>
            <input id="nombre-agrupacion" name="nombre" type="text" class="field w-full" bind:value={nombre} required />
          </div>

          <div>
            <label for="descripcion-agrupacion" class="block text-label-lg text-on-surface mb-gutter-xs">Descripción</label>
            <textarea id="descripcion-agrupacion" name="descripcion" rows="4" class="field w-full" bind:value={descripcion} required></textarea>
          </div>

          <fieldset class="flex flex-col gap-gutter-sm rounded-md bg-surface-container-low/60 border border-outline-variant/60 p-3">
            <legend class="px-1 text-label-sm font-medium text-primary">Disciplinas artísticas</legend>
            {#if data.disciplinasDisponibles.length === 0}
              <p class="text-body-sm text-muted-foreground">No hay disciplinas en el catálogo.</p>
            {:else}
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {#each data.disciplinasDisponibles as disciplina}
                  <label class="flex items-center gap-2 cursor-pointer text-body-md text-on-surface">
                    <input type="checkbox" name="disciplinaIds" value={disciplina.id} bind:group={disciplinasSeleccionadas} />
                    {disciplina.nombre}
                  </label>
                {/each}
              </div>
            {/if}
            <AgregarDisciplinaInput
              bind:value={nuevaDisciplina}
              disabled={submitting}
              on:invalid={(event) => (agrupacionError = event.detail)}
            />
            <p class="text-body-sm text-muted-foreground">
              Seleccione una o varias disciplinas. Si no existe, agréguela y quedará seleccionada.
            </p>
          </fieldset>

          {#if agrupacionError}
            <div role="alert" class="bg-error/15 border border-error/40 p-3 text-error text-body-sm rounded-md flex items-start gap-2.5">
              <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
              <span class="font-medium">{agrupacionError}</span>
            </div>
          {/if}

          <div class="flex justify-end gap-gutter-sm">
            <Button variant="destructive" type="button" on:click={closeModal}>Cancelar</Button>
            <Button type="submit" disabled={submitting}>
              {#if submitting}
                Guardando
                <LoadingDots size="sm" className="ml-2" label="Guardando agrupación" />
              {:else if isEditing}
                Guardar cambios
              {:else}
                Guardar
              {/if}
            </Button>
          </div>
        </div>
      </div>
    </form>
  </div>
{/if}

<svelte:window
  on:keydown={(event) => {
    if (event.key !== "Escape") return;
    if (cultorDetalle) {
      closeCultorDetalle();
      return;
    }
    if (integrantesModalVisible) {
      closeIntegrantes();
      return;
    }
    if (agrupacionDetalle) closeDetalle();
  }}
/>

{#if agrupacionDetalle}
  {@const detalle = agrupacionDetalle}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4"
    role="presentation"
    on:click|self={closeDetalle}
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-detalle-agrupacion"
      class="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-primary/30 bg-surface-container text-left shadow-lg"
    >
      <div
        class="flex items-start justify-between gap-gutter-sm border-b border-outline-variant bg-surface-container-low px-gutter-xl pb-gutter-md pt-gutter-lg"
      >
        <div class="flex items-center gap-gutter-md">
          <span
            class="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary-container text-primary"
          >
            <UsersRound class="h-7 w-7" />
          </span>
          <div>
            <h2 id="titulo-detalle-agrupacion" class="font-serif text-headline-lg capitalize text-primary">
              {detalle.nombre}
            </h2>
            <p class="text-body-lg text-muted-foreground">
              {detalle.integrantes}
              {detalle.integrantes === 1 ? "integrante registrado" : "integrantes registrados"} · Registro #{detalle.id}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Cerrar detalle"
          class="cursor-pointer text-primary"
          on:click={closeDetalle}
        >
          <X />
        </button>
      </div>

      <div class="overflow-y-auto">
        <div class="flex flex-col gap-gutter-lg p-gutter-lg">
          <section>
            <h3
              class="mb-gutter-md border-b border-outline-variant pb-2 text-label-lg font-label uppercase tracking-wide text-muted-foreground"
            >
              Descripción
            </h3>
            <p class="whitespace-pre-line text-body-lg leading-relaxed text-on-surface">
              {detalle.descripcion}
            </p>
          </section>

          <section>
            <h3
              class="mb-gutter-md border-b border-outline-variant pb-2 text-label-lg font-label uppercase tracking-wide text-muted-foreground"
            >
              Disciplinas
            </h3>
            {#if detalle.disciplinas.length === 0}
              <p class="text-body-lg text-muted-foreground">Sin disciplinas registradas</p>
            {:else}
              <div class="flex flex-wrap gap-2">
                {#each detalle.disciplinas as disciplina (disciplina.id)}
                  <span
                    class="inline-flex items-center rounded-full border border-primary/20 bg-primary-container px-gutter-sm py-0.5 text-label-sm font-label text-primary"
                  >
                    {disciplina.nombre}
                  </span>
                {/each}
              </div>
            {/if}
          </section>

          <section>
            <div
              class="mb-gutter-md flex items-center justify-between gap-gutter-sm border-b border-outline-variant pb-2"
            >
              <h3
                class="text-label-lg font-label uppercase tracking-wide text-muted-foreground"
              >
                Integrantes
              </h3>
              <Button type="button" variant="primary" on:click={gestionarIntegrantesDetalle}>
                Gestionar integrantes
              </Button>
            </div>
            {#if detalle.miembros.length === 0}
              <p class="text-body-lg text-muted-foreground">Sin integrantes registrados</p>
            {:else}
              <ul class="flex flex-col gap-gutter-sm">
                {#each detalle.miembros as miembro}
                  <li
                    class="flex items-center justify-between gap-gutter-sm rounded-md border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm"
                  >
                    <div class="min-w-0">
                      <button
                        type="button"
                        on:click={() => openCultorDetalle(miembro.id)}
                        title="Ver información completa"
                        class="group inline-flex cursor-pointer items-center gap-1.5 rounded-sm text-left text-body-lg text-primary underline-offset-2 transition-colors duration-150 ease-state hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        {miembro.nombres} {miembro.apellidos}
                        <Eye class="h-3.5 w-3.5 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
                      </button>
                      <p class="text-body-sm text-muted-foreground">
                        {miembro.tipoCedula}-{miembro.cedula}
                      </p>
                    </div>
                    <div class="flex shrink-0 items-center gap-gutter-xs">
                      {#if miembro.estadoCultor === "fallecido"}
                        <span
                          class="inline-flex items-center rounded-full border border-error/20 bg-error/10 px-gutter-sm py-0.5 text-label-sm font-label text-error"
                        >
                          Fallecido
                        </span>
                      {:else if miembro.estadoCultor === "inactivo"}
                        <span
                          class="inline-flex items-center rounded-full border border-outline-variant bg-surface-container px-gutter-sm py-0.5 text-label-sm font-label text-on-surface-variant"
                        >
                          Inactivo
                        </span>
                      {/if}
                      <span
                        class="inline-flex items-center rounded-full border px-gutter-sm py-0.5 text-label-sm font-label {miembro.rol === 'lider'
                          ? 'border-primary/20 bg-primary-container text-primary'
                          : 'border-outline-variant bg-surface-container text-on-surface-variant'}"
                      >
                        {miembro.rol === "lider" ? "Líder" : "Miembro"}
                      </span>
                    </div>
                  </li>
                {/each}
              </ul>
            {/if}
          </section>
        </div>
      </div>
    </div>
  </div>
{/if}

{#if integrantesModalVisible && integrantesTarget}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4"
    role="presentation"
    on:click|self={closeIntegrantes}
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-gestionar-integrantes"
      class="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-primary/30 bg-surface-container text-left shadow-lg"
    >
      <div
        class="flex items-start justify-between gap-gutter-sm border-b border-outline-variant bg-surface-container-low px-gutter-xl pb-gutter-md pt-gutter-lg"
      >
        <div>
          <h2
            id="titulo-gestionar-integrantes"
            class="font-serif text-headline-md text-primary"
          >
            Integrantes de {integrantesTarget.nombre}
          </h2>
          <p class="text-body-md text-muted-foreground">
            Busque cultores, defina su rol y guarde los cambios en una sola acción.
          </p>
        </div>
        <button
          type="button"
          aria-label="Cerrar modal"
          class="cursor-pointer text-primary"
          on:click={closeIntegrantes}
        >
          <X />
        </button>
      </div>

      <div class="overflow-y-auto">
        <div class="flex flex-col gap-gutter-lg p-gutter-lg">
          <section class="flex flex-col gap-gutter-sm">
            <label
              for="buscar-integrante"
              class="block text-label-lg font-label text-on-surface"
            >
              Agregar integrante
            </label>
            <div class="relative">
              <Search
                class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                id="buscar-integrante"
                type="text"
                class="field w-full pl-10"
                placeholder="Buscar por cédula o nombre..."
                bind:value={busquedaIntegrante}
                on:input={(event) =>
                  programarBusquedaIntegrante(event.currentTarget.value)}
              />
            </div>
            <label class="inline-flex items-center gap-2 text-body-sm text-on-surface-variant">
              <input
                type="checkbox"
                checked={incluirInactivos}
                on:change={onIncluirInactivosChange}
              />
              Incluir inactivos
            </label>

            {#if busquedaIntegrante.trim()}
              <div
                class="rounded-md border border-outline-variant bg-surface-container-low"
              >
                {#if buscandoIntegrantes}
                  <p
                    class="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm text-body-sm text-muted-foreground"
                    role="status"
                  >
                    Buscando cultores
                    <LoadingDots size="sm" decorative />
                  </p>
                {:else if busquedaIntegrantesError}
                  <p
                    class="px-gutter-md py-gutter-sm text-body-sm text-error"
                    role="alert"
                  >
                    {busquedaIntegrantesError}
                  </p>
                {:else if resultadosDisponibles.length === 0}
                  <p class="px-gutter-md py-gutter-sm text-body-sm text-muted-foreground">
                    No se encontraron cultores.
                  </p>
                {:else}
                  <ul class="divide-y divide-outline-variant">
                    {#each resultadosDisponibles as cultor (cultor.id)}
                      <li
                        class="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm"
                      >
                        <div class="min-w-0">
                          <p class="text-body-md text-on-surface">
                            {cultor.nombres} {cultor.apellidos}
                          </p>
                          <p class="text-body-sm text-muted-foreground">
                            {cultor.tipoCedula}-{cultor.cedula}
                          </p>
                        </div>
                        <div class="flex shrink-0 items-center gap-gutter-xs">
                          {#if cultor.estadoCultor === "inactivo"}
                            <span
                              class="inline-flex items-center rounded-full border border-outline-variant bg-surface-container px-gutter-sm py-0.5 text-label-sm font-label text-on-surface-variant"
                            >
                              Inactivo
                            </span>
                          {/if}
                          <button
                            type="button"
                            class="inline-flex cursor-pointer items-center gap-1 rounded-md border border-primary/20 bg-primary-container px-gutter-sm py-1 text-label-sm font-label text-primary transition-colors hover:bg-primary/10"
                            on:click={() => agregarIntegrante(cultor)}
                          >
                            <UserPlus class="h-3.5 w-3.5" />
                            Agregar
                          </button>
                        </div>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </div>
            {/if}
          </section>

          <section>
            <h3
              class="mb-gutter-md border-b border-outline-variant pb-2 text-label-lg font-label uppercase tracking-wide text-muted-foreground"
            >
              Integrantes actuales
            </h3>
            {#if integrantesDraft.length === 0}
              <p class="text-body-md text-muted-foreground">Sin integrantes.</p>
            {:else}
              <ul class="flex flex-col gap-gutter-sm">
                {#each integrantesDraft as miembro (miembro.id)}
                  <li
                    class="flex flex-wrap items-center justify-between gap-gutter-sm rounded-md border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm"
                  >
                    <div class="min-w-0">
                      <button
                        type="button"
                        on:click={() => openCultorDetalle(miembro.id)}
                        title="Ver información completa"
                        class="group inline-flex cursor-pointer items-center gap-1.5 rounded-sm text-left text-body-md text-primary underline-offset-2 transition-colors duration-150 ease-state hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        {miembro.nombres} {miembro.apellidos}
                        <Eye class="h-3.5 w-3.5 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
                      </button>
                      <p class="text-body-sm text-muted-foreground">
                        {miembro.tipoCedula}-{miembro.cedula}
                      </p>
                    </div>
                    <div class="flex shrink-0 items-center gap-gutter-xs">
                      {#if miembro.estadoCultor === "fallecido"}
                        <span
                          class="inline-flex items-center rounded-full border border-error/20 bg-error/10 px-gutter-sm py-0.5 text-label-sm font-label text-error"
                        >
                          Fallecido
                        </span>
                      {:else if miembro.estadoCultor === "inactivo"}
                        <span
                          class="inline-flex items-center rounded-full border border-outline-variant bg-surface-container px-gutter-sm py-0.5 text-label-sm font-label text-on-surface-variant"
                        >
                          Inactivo
                        </span>
                      {/if}
                      <select
                        class="field py-1 text-body-sm"
                        aria-label={`Rol de ${miembro.nombres} ${miembro.apellidos}`}
                        value={miembro.rol}
                        on:change={(e) => onRolSelect(miembro.id, e)}
                      >
                        <option value="lider">Líder</option>
                        <option value="miembro">Miembro</option>
                      </select>
                      <button
                        type="button"
                        aria-label={`Quitar a ${miembro.nombres} ${miembro.apellidos}`}
                        class="inline-flex cursor-pointer items-center justify-center rounded-md border border-error/20 bg-error/10 p-2 text-error transition-colors hover:bg-error/20"
                        on:click={() => quitarIntegrante(miembro.id)}
                      >
                        <Trash2 class="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                {/each}
              </ul>
            {/if}
          </section>

          {#if integrantesError}
            <div
              role="alert"
              class="flex items-start gap-2.5 rounded-md border border-error/40 bg-error/15 p-3 text-body-sm text-error"
            >
              <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />
              <span class="font-medium">{integrantesError}</span>
            </div>
          {/if}

          <form
            method="POST"
            action="?/saveIntegrantes"
            autocomplete="off"
            use:enhance={submitIntegrantes}
          >
            <input type="hidden" name="idAgrupacion" value={integrantesTarget.id} />
            <input type="hidden" name="miembros" value={miembrosJson} />
            <div class="flex justify-end gap-gutter-sm">
              <Button variant="destructive" type="button" on:click={closeIntegrantes}>
                Cancelar
              </Button>
              <Button type="submit" disabled={integrantesSubmitting}>
                {#if integrantesSubmitting}
                  Guardando
                  <LoadingDots size="sm" className="ml-2" label="Guardando integrantes" />
                {:else}
                  Guardar integrantes
                {/if}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
{/if}

{#if cultorDetalle}
  <CultorDetalleModal cultor={cultorDetalle} onClose={closeCultorDetalle} />
{/if}

{#if cargandoCultorDetalle}
  <LoadingScreen label="Cargando información del cultor" />
{/if}
