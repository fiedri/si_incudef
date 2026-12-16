<script lang="ts">
  import StadisticCards from "$lib/components/ui/StadisticCards.svelte";
  import Datatable from "$lib/components/ui/Datatable.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import CultorDetalleModal from "$lib/components/cultores/CultorDetalleModal.svelte";
  import AgregarDisciplinaInput from "$lib/components/disciplinas/AgregarDisciplinaInput.svelte";
  import {
    UsersRound,
    UserCheck,
    Palette,
    FileDown,
    User,
    MapPin,
    X,
    AlertCircle,
  } from "lucide-svelte";
  import { enhance } from "$app/forms";
  import { invalidate } from "$app/navigation";
  import type { SubmitFunction } from "@sveltejs/kit";
  import { createCultorSchema } from "$lib/schemas/cultor";
  import type { CreateCultorInput } from "$lib/schemas/cultor";
  import type { CultorDetalle } from "$lib/types/cultor";
  import type { PageData } from "./$types";
  import { withNotifications } from "$lib/utils/enhance";
  import LoadingDots from "$lib/components/ui/LoadingDots.svelte";

  export let data: PageData;

  type EstadoCultor = "activo" | "inactivo" | "fallecido";
  type StatusFilter = "all" | EstadoCultor;

  let tabla: any;

  let catalogoDisciplinas = data.disciplinas
    .map((disciplina) => disciplina.nombre)
    .sort((a, b) => a.localeCompare(b, "es"));

  let modalVisible = false;
  let formError = "";
  let tipoCedula: "V" | "E" = "V";
  let cedula = "";
  let nombres = "";
  let apellidos = "";
  let sexo: "M" | "F" = "F";
  let fechaNacimiento = "";
  let lugarNacimiento = "";
  let estadoSeleccionado: number | "" = "";
  let municipioSeleccionado: number | "" = "";
  let parroquiaSeleccionada: number | "" = "";
  let direccion = "";
  let telefono = "";
  let email = "";
  let carnetPatria = "";
  let disciplinasSeleccionadas: string[] = [];
  let nuevaDisciplina = "";
  let trayectoria = "";
  let observaciones = "";
  let estadoCultor: EstadoCultor = "activo";

  let cultorDetalle: CultorDetalle | null = null;
  let editingCultor: CultorDetalle | null = null;

  $: isEditing = Boolean(editingCultor);

  $: estadoActual = data.ubicaciones.find((estado) => estado.id === estadoSeleccionado);
  $: municipiosDelEstado = estadoActual?.municipios ?? [];
  $: municipioActual = municipiosDelEstado.find(
    (municipio) => municipio.id === municipioSeleccionado
  );
  $: parroquiasDelMunicipio = municipioActual?.parroquias ?? [];
  $: disciplinas = catalogoDisciplinas;

  const numberFormat = new Intl.NumberFormat("es-VE");

  $: estadisticas = [
    {
      title: "Total cultores",
      number: numberFormat.format(data.resumenCultores.total),
      icon: UsersRound,
    },
    {
      title: "Estatus activo",
      number: numberFormat.format(data.resumenCultores.activos),
      icon: UserCheck,
    },
    {
      title: "Disciplinas artísticas",
      number: numberFormat.format(disciplinas.length),
      icon: Palette,
    },
  ];

  let statusTabs: { value: StatusFilter; label: string; count: string }[] = [];

  $: statusTabs = [
    {
      value: "all",
      label: "Todos",
      count: numberFormat.format(data.resumenCultores.total),
    },
    {
      value: "activo",
      label: "Activos",
      count: numberFormat.format(data.resumenCultores.activos),
    },
    {
      value: "inactivo",
      label: "Inactivos",
      count: numberFormat.format(data.resumenCultores.inactivos),
    },
    {
      value: "fallecido",
      label: "Fallecidos",
      count: numberFormat.format(data.resumenCultores.fallecidos),
    },
  ];

  let statusFilter: StatusFilter = "all";
  let disciplinaFilterId: number | "" = "";
  let estadoFilterId: number | "" = "";
  let municipioFilterId: number | "" = "";
  let parroquiaFilterId: number | "" = "";

  $: estadoFiltroActual = data.ubicaciones.find(
    (estado) => estadoFilterId !== "" && estado.id === estadoFilterId
  );
  $: municipiosFiltro = estadoFiltroActual?.municipios ?? [];
  $: municipioFiltroActual = municipiosFiltro.find(
    (municipio) => municipioFilterId !== "" && municipio.id === municipioFilterId
  );
  $: parroquiasFiltro = municipioFiltroActual?.parroquias ?? [];

  $: filtrosServidor = {
    estadoCultor: statusFilter === "all" ? "" : statusFilter,
    disciplinaId: disciplinaFilterId === "" ? "" : disciplinaFilterId,
    estadoId: estadoFilterId === "" ? "" : estadoFilterId,
    municipioId: municipioFilterId === "" ? "" : municipioFilterId,
    parroquiaId: parroquiaFilterId === "" ? "" : parroquiaFilterId,
  };

  function onEstadoFilterChange() {
    municipioFilterId = "";
    parroquiaFilterId = "";
  }

  function onMunicipioFilterChange() {
    parroquiaFilterId = "";
  }

  function openDetalle(row: Record<string, unknown>) {
    cultorDetalle = (row.detalle as CultorDetalle | undefined) ?? null;
  }

  function closeDetalle() {
    cultorDetalle = null;
  }

  const columnLabels: Record<string, string> = {
    nombres: "Cultor",
    cedula: "Cédula",
    sexo: "Sexo",
    edad: "Edad",
    disciplina: "Disciplina",
    estado: "Estado",
    municipio: "Municipio",
    parroquia: "Parroquia",
    estatus: "Estatus",
  };

  function escapeHtml(value: unknown) {
    return String(value).replace(/[&<>"']/g, (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!)
    );
  }

  function badge(label: string, classes: string) {
    return `<span class="inline-flex items-center rounded-full border px-gutter-sm py-0.5 text-label-sm font-label ${classes}">${escapeHtml(label)}</span>`;
  }

  const estatusStyles: Record<EstadoCultor, { text: string; dot: string; label: string }> = {
    activo: { text: "text-success", dot: "bg-success", label: "Activo" },
    inactivo: { text: "text-warning", dot: "bg-warning", label: "Inactivo" },
    fallecido: {
      text: "text-on-surface-variant",
      dot: "bg-on-surface-variant",
      label: "Fallecido",
    },
  };

  const eyeIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 opacity-60 transition-opacity group-hover:opacity-100"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>`;

  const columnFormatters: Record<
    string,
    (value: unknown, row: Record<string, unknown>) => string
  > = {
    nombres: (value, row) =>
      `<button type="button" data-action="view" data-id="${escapeHtml(row.id)}" title="Ver información completa" class="group inline-flex cursor-pointer items-center gap-1.5 rounded-sm text-left text-label-md font-label text-primary underline-offset-2 transition-colors duration-150 ease-state hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">${escapeHtml(value)}${eyeIcon}</button>`,
    cedula: (value) =>
      `<span class="font-mono text-body-md tabular-nums text-on-surface">${escapeHtml(value)}</span>`,
    disciplina: (value) =>
      badge(String(value), "border-primary/20 bg-primary-container text-primary"),
    edad: (value) =>
      `<span class="text-body-md tabular-nums text-on-surface">${escapeHtml(value)} años</span>`,
    estatus: (value) => {
      const estatus = value as EstadoCultor;
      const style = estatusStyles[estatus] ?? estatusStyles.activo;
      return `<span class="inline-flex items-center gap-gutter-xs text-label-md font-label ${style.text}">
        <span class="h-2 w-2 rounded-full ${style.dot}"></span>${style.label}
      </span>`;
    },
  };

  function onEstadoChange() {
    municipioSeleccionado = "";
    parroquiaSeleccionada = "";
  }

  function onMunicipioChange() {
    parroquiaSeleccionada = "";
  }

  const handleCultorForm: SubmitFunction = ({ action, cancel }) => {
    if (action.searchParams.has("/addDiscipline")) {
      return async ({ result, update }) => {
        if (result.type === "success") {
          const payload = result.data as
            | { disciplina?: { id: number; nombre: string } }
            | undefined;

          if (!payload?.disciplina) {
            formError = "No se pudo agregar la disciplina.";
            return;
          }

          const nombre = payload.disciplina.nombre;
          catalogoDisciplinas = [...new Set([...catalogoDisciplinas, nombre])].sort((a, b) =>
            a.localeCompare(b, "es")
          );
          disciplinasSeleccionadas = [...new Set([...disciplinasSeleccionadas, nombre])];
          nuevaDisciplina = "";
          formError = "";
          return;
        }

        if (result.type === "failure") {
          const payload = result.data as { error?: string } | undefined;
          formError = payload?.error ?? "No se pudo agregar la disciplina.";
          return;
        }

        await update();
      };
    }

    const validacion = validarCultor();
    if (!validacion.success) {
      cancel();
      formError = validacion.error;
      return;
    }

    return async ({ result, update }) => {
      if (result.type === "failure") {
        const payload = result.data as { error?: string } | undefined;
        formError = payload?.error ?? "No se pudo registrar el cultor.";
        return;
      }

      if (result.type === "success") {
        formError = "";
        closeModal();
        await update({ invalidateAll: false });
        await invalidate("app:cultores");
        tabla?.reload();
        return;
      }

      if (result.type === "error") {
        formError = "No se pudo registrar el cultor. Intente nuevamente.";
      }
    };
  };

  let submitting = false;
  const submitCultor = withNotifications(
    (value) => (submitting = value),
    handleCultorForm,
    {
      error: false,
      success: (data) => {
        const payload = data as
          | { cultor?: { nombres?: string; apellidos?: string } }
          | undefined;
        const nombreCompleto = [payload?.cultor?.nombres, payload?.cultor?.apellidos]
          .filter((valor): valor is string => typeof valor === "string" && valor.length > 0)
          .join(" ");
        return nombreCompleto
          ? `${nombreCompleto} se registró correctamente.`
          : "La operación se completó correctamente.";
      },
    },
  );

  function resolverUbicacion(parroquiaId: number) {
    for (const estado of data.ubicaciones) {
      for (const municipio of estado.municipios) {
        const parroquia = municipio.parroquias.find((item) => item.id === parroquiaId);
        if (parroquia) {
          return {
            estadoId: estado.id,
            municipioId: municipio.id,
            parroquiaId: parroquia.id,
          };
        }
      }
    }
    return null;
  }

  function openEditModal(row: Record<string, unknown>) {
    const cultor = row.detalle as CultorDetalle | undefined;
    if (!cultor) return;

    formError = "";
    editingCultor = cultor;
    tipoCedula = cultor.tipoCedula;
    cedula = cultor.cedula;
    nombres = cultor.nombres;
    apellidos = cultor.apellidos;
    sexo = cultor.sexo;
    fechaNacimiento = cultor.fechaNacimiento;
    lugarNacimiento = cultor.lugarNacimiento;
    const ubicacion = resolverUbicacion(cultor.parroquiaId);
    estadoSeleccionado = ubicacion?.estadoId ?? "";
    municipioSeleccionado = ubicacion?.municipioId ?? "";
    parroquiaSeleccionada = ubicacion?.parroquiaId ?? "";
    direccion = cultor.direccion;
    telefono = cultor.telefono;
    email = cultor.email ?? "";
    carnetPatria = cultor.carnetPatria ?? "";
    disciplinasSeleccionadas = [...cultor.disciplinas];
    nuevaDisciplina = "";
    trayectoria = cultor.trayectoria;
    observaciones = cultor.observaciones ?? "";
    estadoCultor = cultor.estadoCultor;
    modalVisible = true;
  }

  function openCreateModal() {
    formError = "";
    editingCultor = null;
    tipoCedula = "V";
    cedula = "";
    nombres = "";
    apellidos = "";
    sexo = "F";
    fechaNacimiento = "";
    lugarNacimiento = "";
    estadoSeleccionado = "";
    municipioSeleccionado = "";
    parroquiaSeleccionada = "";
    direccion = "";
    telefono = "";
    email = "";
    carnetPatria = "";
    disciplinasSeleccionadas = [];
    nuevaDisciplina = "";
    trayectoria = "";
    observaciones = "";
    estadoCultor = "activo";
    modalVisible = true;
  }

  function closeModal() {
    modalVisible = false;
    formError = "";
    editingCultor = null;
  }

  function validarCultor():
    | { success: true; data: CreateCultorInput }
    | { success: false; error: string } {
    const estado = data.ubicaciones.find((item) => item.id === estadoSeleccionado);
    const municipio = estado?.municipios.find((item) => item.id === municipioSeleccionado);
    const parroquia = municipio?.parroquias.find((item) => item.id === parroquiaSeleccionada);
    if (!estado || !municipio || !parroquia) {
      return { success: false, error: "Seleccione estado, municipio y parroquia." };
    }

    const result = createCultorSchema.safeParse({
      tipoCedula,
      cedula,
      nombres,
      apellidos,
      sexo,
      fechaNacimiento,
      lugarNacimiento,
      parroquia: parroquiaSeleccionada,
      direccion,
      telefono,
      email,
      carnetPatria,
      trayectoria,
      estadoCultor,
      observaciones,
      disciplinas: disciplinasSeleccionadas,
    });

    if (!result.success) {
      return {
        success: false,
        error: result.error.issues[0]?.message ?? "Revise los datos del formulario.",
      };
    }

    return { success: true, data: result.data };
  }

</script>

<section class="px-10 py-6 overflow-y-auto">
  <div class="flex flex-row items-center justify-between">
    <div>
      <h2 class="text-primary capitalize text-4xl">
        Directorio de cultores y artistas
      </h2>
      <p class="font-sans font-light text-sm">
        Padrón único por cédula, disciplina artística, ubicación y estatus del cultor en Incudef.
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
    <div class="flex flex-col gap-gutter-sm border-b border-outline-variant pb-gutter-md lg:flex-row lg:items-center lg:justify-between">
      <div class="inline-flex flex-wrap rounded-lg border border-outline-variant bg-surface p-gutter-xs" role="tablist" aria-label="Filtrar por estatus del cultor">
        {#each statusTabs as tab}
          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.value}
            class="rounded px-gutter-sm py-gutter-xs text-label-md font-label transition duration-150 ease-state {statusFilter === tab.value
              ? 'bg-surface-container text-primary shadow-sm'
              : 'text-on-surface-variant hover:text-on-surface'}"
            on:click={() => (statusFilter = tab.value)}
          >
            {tab.label} ({tab.count})
          </button>
        {/each}
      </div>
      <p class="text-body-sm text-muted-foreground">
        Atención Ciudadana • Índice de {numberFormat.format(data.resumenCultores.total)} registros
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-gutter-sm">
      <select
        aria-label="Filtrar por disciplina artística"
        class="field w-auto py-gutter-xs text-body-sm"
        bind:value={disciplinaFilterId}
      >
        <option value="">Todas las disciplinas</option>
        {#each data.disciplinas as disciplina}
          <option value={disciplina.id}>{disciplina.nombre}</option>
        {/each}
      </select>

      <select
        aria-label="Filtrar por estado"
        class="field w-auto py-gutter-xs text-body-sm"
        bind:value={estadoFilterId}
        on:change={onEstadoFilterChange}
      >
        <option value="">Todos los estados</option>
        {#each data.ubicaciones as estado}
          <option value={estado.id}>{estado.nombre}</option>
        {/each}
      </select>

      <select
        aria-label="Filtrar por municipio"
        class="field w-auto py-gutter-xs text-body-sm"
        bind:value={municipioFilterId}
        on:change={onMunicipioFilterChange}
        disabled={municipiosFiltro.length === 0}
      >
        <option value="">Todos los municipios</option>
        {#each municipiosFiltro as municipio}
          <option value={municipio.id}>{municipio.nombre}</option>
        {/each}
      </select>

      <select
        aria-label="Filtrar por parroquia"
        class="field w-auto py-gutter-xs text-body-sm"
        bind:value={parroquiaFilterId}
        disabled={parroquiasFiltro.length === 0}
      >
        <option value="">Todas las parroquias</option>
        {#each parroquiasFiltro as parroquia}
          <option value={parroquia.id}>{parroquia.nombre}</option>
        {/each}
      </select>
    </div>
  </div>

  <Datatable
    bind:this={tabla}
    serverSide={true}
    ajaxUrl="/app/cultores/datatable"
    filters={filtrosServidor}
    nonOrderableColumns={["disciplina"]}
    title="Directorio de cultores"
    entityName="cultor"
    createLabel="Registrar cultor"
    keyField="id"
    {columnLabels}
    {columnFormatters}
    onCreate={openCreateModal}
    onEdit={openEditModal}
    onView={openDetalle}
    removeAction="remove"
    onRemoveSuccess={() => invalidate("app:cultores")}
  />
</section>

{#if modalVisible}
  <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-foreground/40">
    <form
      method="POST"
      action={isEditing ? "?/update" : "?/save"}
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-registrar-cultor"
      autocomplete="off"
      class="w-full max-w-2xl rounded-lg max-h-[90vh] bg-surface-container overflow-y-hidden flex flex-col shadow-lg border border-primary/30 relative text-left"
      use:enhance={submitCultor}
    >
      <!-- Botón por defecto para que Enter en los campos no dispare "Agregar disciplina". -->
      <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      {#if editingCultor}
        <input type="hidden" name="id" value={editingCultor.id} />
      {/if}
      <div
        class="px-gutter-xl pt-gutter-lg pb-gutter-md flex flex-row justify-between items-start gap-gutter-sm bg-surface-container-low border-b border-outline-variant"
      >
        <div>
          <h2 id="titulo-registrar-cultor" class="font-serif text-headline-md text-primary capitalize">
            {isEditing ? "Editar cultor" : "Registrar nuevo cultor"}
          </h2>
          <p class="text-body-md text-muted-foreground">
            {isEditing
              ? "Actualice los datos del cultor y guarde los cambios."
              : "Complete los datos del padrón. Los catálogos se cargan desde la base de datos."}
          </p>
        </div>
        <button type="button" aria-label="Cerrar modal" class="text-primary" on:click={closeModal}>
          <X />
        </button>
      </div>

      <div class="overflow-y-auto">
        <div class="flex flex-col gap-gutter-md p-5">
          <div class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            <div>
              <label for="tipo-cedula" class="block text-label-lg text-on-surface mb-gutter-xs">
                Tipo de cédula
              </label>
              <select id="tipo-cedula" name="tipoCedula" class="field w-full" bind:value={tipoCedula}>
                <option value="V">Venezolano</option>
                <option value="E">Extranjero</option>
              </select>
            </div>
            <div>
              <label for="cedula" class="block text-label-lg text-on-surface mb-gutter-xs">Cédula</label>
              <div class="relative flex items-center w-full">
                <span class="absolute left-3 flex items-center pointer-events-none text-muted-foreground">
                  <User class="w-5 h-5" />
                </span>
                <input
                  id="cedula"
                  name="cedula"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]+"
                  class="field pl-10 w-full"
                  placeholder="Solo dígitos"
                  bind:value={cedula}
                  required
                />
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            <div>
              <label for="nombres" class="block text-label-lg text-on-surface mb-gutter-xs">Nombres</label>
              <input id="nombres" name="nombres" type="text" class="field w-full" bind:value={nombres} required />
            </div>
            <div>
              <label for="apellidos" class="block text-label-lg text-on-surface mb-gutter-xs">Apellidos</label>
              <input id="apellidos" name="apellidos" type="text" class="field w-full" bind:value={apellidos} required />
            </div>
          </div>

          <fieldset class="flex flex-col gap-2">
            <legend class="text-label-lg text-on-surface mb-1">Sexo</legend>
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="sexo" value="F" bind:group={sexo} required />
              <span>Femenino</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="sexo" value="M" bind:group={sexo} required />
              <span>Masculino</span>
            </label>
          </fieldset>

          <div class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            <div>
              <label for="fecha-nacimiento" class="block text-label-lg text-on-surface mb-gutter-xs">Fecha de nacimiento</label>
              <input id="fecha-nacimiento" name="fechaNacimiento" type="date" class="field w-full" bind:value={fechaNacimiento} required />
            </div>
            <div>
              <label for="lugar-nacimiento" class="block text-label-lg text-on-surface mb-gutter-xs">Lugar de nacimiento</label>
              <input id="lugar-nacimiento" name="lugarNacimiento" type="text" class="field w-full" bind:value={lugarNacimiento} required />
            </div>
          </div>

          <div class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            <div>
              <label for="estado" class="block text-label-lg text-on-surface mb-gutter-xs">Estado</label>
              <select
                id="estado"
                name="estado"
                class="field w-full"
                bind:value={estadoSeleccionado}
                on:change={onEstadoChange}
                required
              >
                <option value="" disabled>Seleccione un estado</option>
                {#each data.ubicaciones as ubicacion}
                  <option value={ubicacion.id}>{ubicacion.nombre}</option>
                {/each}
              </select>
            </div>
            <div>
              <label for="municipio" class="block text-label-lg text-on-surface mb-gutter-xs">Municipio</label>
              <div class="relative flex items-center w-full">
                <span class="absolute left-3 flex items-center pointer-events-none text-muted-foreground">
                  <MapPin class="w-5 h-5" />
                </span>
                <select
                  id="municipio"
                  name="municipio"
                  class="field pl-10 w-full"
                  bind:value={municipioSeleccionado}
                  on:change={onMunicipioChange}
                  disabled={municipiosDelEstado.length === 0}
                  required
                >
                  <option value="" disabled>Seleccione un municipio</option>
                  {#each municipiosDelEstado as municipio}
                    <option value={municipio.id}>{municipio.nombre}</option>
                  {/each}
                </select>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            <div>
              <label for="parroquia" class="block text-label-lg text-on-surface mb-gutter-xs">Parroquia</label>
              <div class="relative flex items-center w-full">
                <span class="absolute left-3 flex items-center pointer-events-none text-muted-foreground">
                  <MapPin class="w-5 h-5" />
                </span>
                <select
                  id="parroquia"
                  name="parroquia"
                  class="field pl-10 w-full"
                  bind:value={parroquiaSeleccionada}
                  disabled={parroquiasDelMunicipio.length === 0}
                  required
                >
                  <option value="" disabled>Seleccione una parroquia</option>
                  {#each parroquiasDelMunicipio as parroquia}
                    <option value={parroquia.id}>{parroquia.nombre}</option>
                  {/each}
                </select>
              </div>
            </div>
            <div>
              <label for="direccion" class="block text-label-lg text-on-surface mb-gutter-xs">Dirección</label>
              <input id="direccion" name="direccion" type="text" class="field w-full" bind:value={direccion} required />
            </div>
          </div>

          <div class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            <div>
              <label for="telefono" class="block text-label-lg text-on-surface mb-gutter-xs">Teléfono</label>
              <input id="telefono" name="telefono" type="tel" class="field w-full" bind:value={telefono} required />
            </div>
            <div>
              <label for="email" class="block text-label-lg text-on-surface mb-gutter-xs">Correo electrónico</label>
              <input id="email" name="email" type="email" class="field w-full" placeholder="opcional" bind:value={email} />
            </div>
          </div>

          <div class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            <div>
              <label for="carnet-patria" class="block text-label-lg text-on-surface mb-gutter-xs">Carnet de la patria</label>
              <input id="carnet-patria" name="carnetPatria" type="text" class="field w-full" placeholder="opcional" bind:value={carnetPatria} />
            </div>
            <div>
              <label for="estatus-cultor" class="block text-label-lg text-on-surface mb-gutter-xs">Estatus del cultor</label>
              <select id="estatus-cultor" name="estadoCultor" class="field w-full" bind:value={estadoCultor}>
                <option value="activo">Activo</option>
                <option value="inactivo">Inactivo</option>
                <option value="fallecido">Fallecido</option>
              </select>
            </div>
          </div>

          <fieldset class="flex flex-col gap-gutter-sm rounded-md bg-surface-container-low/60 border border-outline-variant/60 p-3">
            <legend class="px-1 text-label-sm font-medium text-primary">Disciplinas artísticas</legend>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {#each catalogoDisciplinas as disciplina}
                <label class="flex items-center gap-2 cursor-pointer text-body-md text-on-surface">
                  <input type="checkbox" name="disciplinas" value={disciplina} bind:group={disciplinasSeleccionadas} />
                  {disciplina}
                </label>
              {/each}
            </div>
            <AgregarDisciplinaInput
              bind:value={nuevaDisciplina}
              disabled={submitting}
              on:invalid={(event) => (formError = event.detail)}
            />
            <p class="text-body-sm text-muted-foreground">
              Seleccione una o varias disciplinas. Si no existe, agréguela y quedará seleccionada.
            </p>
          </fieldset>

          <div>
            <label for="trayectoria" class="block text-label-lg text-on-surface mb-gutter-xs">Trayectoria</label>
            <textarea id="trayectoria" name="trayectoria" rows="2" class="field w-full" bind:value={trayectoria} required></textarea>
          </div>

          <div>
            <label for="observaciones" class="block text-label-lg text-on-surface mb-gutter-xs">Observaciones y protección social</label>
            <textarea id="observaciones" name="observaciones" rows="2" class="field w-full" placeholder="Afiliación, condiciones de vivienda, financiamiento, etc." bind:value={observaciones}></textarea>
          </div>

          {#if formError}
            <div role="alert" class="bg-error/15 border border-error/40 p-3 text-error text-body-sm rounded-md flex items-start gap-2.5">
              <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
              <span class="font-medium">{formError}</span>
            </div>
          {/if}

          <div class="flex justify-end gap-gutter-sm">
            <Button variant="destructive" type="button" on:click={closeModal}>Cancelar</Button>
            <Button type="submit" disabled={submitting}>
              {#if submitting}
                Guardando
                <LoadingDots size="sm" className="ml-2" label="Guardando cultor" />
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
    if (event.key === "Escape" && cultorDetalle) closeDetalle();
  }}
/>

{#if cultorDetalle}
  <CultorDetalleModal cultor={cultorDetalle} onClose={closeDetalle} />
{/if}
