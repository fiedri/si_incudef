<script lang="ts">
  import StadisticCards from "$lib/components/ui/StadisticCards.svelte";
  import Datatable from "$lib/components/ui/Datatable.svelte";
  import { alert } from "$lib/stores/alert.store";
  import Button from "$lib/components/ui/Button.svelte";
  import {
    UsersRound,
    ShieldCheck,
    Users,
    MapPin,
    X,
    Palette,
    AlertCircle,
  } from "lucide-svelte";

  type Agrupacion = {
    id: number;
    nombre: string;
    descripcion: string;
    disciplina: string;
    municipio: string;
    integrantes: number;
    estado: "activa" | "inactiva";
  };

  // Datos de demostración: la vista no consulta la base de datos todavía.
  let agrupacionesMock: Agrupacion[] = [
    {
      id: 1,
      nombre: "Loceras de La Vela",
      descripcion: "Preservación de la alfarería tradicional de la península de Paraguaná.",
      disciplina: "Artesanía",
      municipio: "Colina",
      integrantes: 12,
      estado: "activa",
    },
    {
      id: 2,
      nombre: "Tambor Coreano",
      descripcion: "Práctica y difusión del tambor coreano como expresión cultural afrovenezolana.",
      disciplina: "Música",
      municipio: "Miranda",
      integrantes: 18,
      estado: "activa",
    },
    {
      id: 3,
      nombre: "Danzas Paraguaná",
      descripcion: "Rescate de las danzas tradicionales del estado Falcón.",
      disciplina: "Danza",
      municipio: "Carirubana",
      integrantes: 24,
      estado: "activa",
    },
    {
      id: 4,
      nombre: "Ateneo de Coro",
      descripcion: "Espacio de formación literaria y rescate de la memoria oral de la ciudad.",
      disciplina: "Literatura",
      municipio: "Miranda",
      integrantes: 9,
      estado: "inactiva",
    },
    {
      id: 5,
      nombre: "Grupo Teatral Lara",
      descripcion: "Creación colectiva de obras de teatro comunitario.",
      disciplina: "Teatro",
      municipio: "Silva",
      integrantes: 15,
      estado: "activa",
    },
    {
      id: 6,
      nombre: "Taller Gráfico",
      descripcion: "Producción de gráfica artesanal y serigrafía educativa.",
      disciplina: "Artes Gráficas",
      municipio: "Carirubana",
      integrantes: 7,
      estado: "inactiva",
    },
  ];

  const estadisticas = [
    { title: "Total agrupaciones", number: "62", icon: UsersRound },
    { title: "Agrupaciones activas", number: "51", icon: ShieldCheck },
    { title: "Integrantes", number: "418", icon: Users },
    { title: "Municipios", number: "6", icon: MapPin },
  ];

  $: disciplinas = [...new Set(agrupacionesMock.map((a) => a.disciplina))].sort((a, b) =>
    a.localeCompare(b, "es")
  );

  // Catálogos de selección de demostración; aún no se consulta la base de datos.
  const disciplinasMock = [
    "Artesanía",
    "Artes Gráficas",
    "Danza",
    "Literatura",
    "Música",
    "Pintura",
    "Teatro",
  ];
  const municipiosMock = ["Carirubana", "Colina", "Miranda", "Silva", "Zamora"];

  let disciplinaFilter = "";
  let estadoFilter = "";
  let modalVisible = false;
  let formError = "";
  let nombre = "";
  let descripcion = "";
  let disciplinaSeleccionada = "";
  let municipioSeleccionado = "";
  let estado: Agrupacion["estado"] = "activa";

  $: agrupacionesFiltradas = agrupacionesMock.filter(
    (agrupacion) =>
      (!disciplinaFilter || agrupacion.disciplina === disciplinaFilter) &&
      (!estadoFilter || agrupacion.estado === estadoFilter)
  );

  $: elements = agrupacionesFiltradas.map((agrupacion) => ({
    id: agrupacion.id,
    nombre: agrupacion.nombre,
    descripcion: agrupacion.descripcion,
    disciplina: agrupacion.disciplina,
    municipio: agrupacion.municipio,
    integrantes: agrupacion.integrantes,
    estado: agrupacion.estado,
  }));

  const columnLabels: Record<string, string> = {
    nombre: "Agrupación",
    descripcion: "Descripción",
    disciplina: "Disciplina",
    municipio: "Municipio",
    integrantes: "Integrantes",
    estado: "Estatus",
  };

  function escapeHtml(value: unknown) {
    return String(value).replace(/[&<>"']/g, (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!)
    );
  }

  function badge(label: string, classes: string) {
    return `<span class="inline-flex items-center rounded-full border px-gutter-sm py-0.5 text-label-sm font-label ${classes}">${escapeHtml(label)}</span>`;
  }

  const columnFormatters: Record<string, (value: unknown) => string> = {
    nombre: (value) =>
      `<span class="text-label-md font-label text-on-surface">${escapeHtml(value)}</span>`,
    descripcion: (value) =>
      `<span class="text-body-sm text-on-surface-variant">${escapeHtml(value)}</span>`,
    disciplina: (value) =>
      badge(String(value), "border-primary/20 bg-primary-container text-primary"),
    integrantes: (value) =>
      `<span class="text-body-md tabular-nums text-on-surface">${escapeHtml(value)}</span>`,
    estado: (value) => {
      const activa = value === "activa";
      return `<span class="inline-flex items-center gap-gutter-xs text-label-md font-label ${activa ? "text-success" : "text-warning"}">
        <span class="h-2 w-2 rounded-full ${activa ? "bg-success" : "bg-warning"}"></span>
        ${activa ? "Activa" : "Inactiva"}
      </span>`;
    },
  };

  function getRowActions() {
    return {
      remove: false,
      reason: "La eliminación no está disponible en la vista de demostración",
    };
  }

  function openCreateModal() {
    formError = "";
    nombre = "";
    descripcion = "";
    disciplinaSeleccionada = "";
    municipioSeleccionado = "";
    estado = "activa";
    modalVisible = true;
  }

  function closeModal() {
    modalVisible = false;
    formError = "";
  }

  function guardarAgrupacion() {
    if (!nombre.trim() || !descripcion.trim()) {
      formError = "Complete el nombre y la descripción de la agrupación.";
      return;
    }
    const id = Math.max(0, ...agrupacionesMock.map((agrupacion) => agrupacion.id)) + 1;
    agrupacionesMock = [
      ...agrupacionesMock,
      {
        id,
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        disciplina: disciplinaSeleccionada,
        municipio: municipioSeleccionado,
        // Derivado de la BD (cultores vinculados); no se captura en el formulario.
        integrantes: 0,
        estado,
      },
    ];

    alert.show({
      variant: "success",
      message: `${nombre.trim()} se registró en la vista de demostración.`,
    });
    closeModal();
  }

  function notifyDemo(action: string) {
    alert.show({
      variant: "info",
      message: `${action}: interfaz de demostración sin backend conectado.`,
    });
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
    <Button type="button" variant="primary" on:click={openCreateModal}>
      Registrar agrupación
    </Button>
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
    <select
      aria-label="Filtrar por disciplina artística"
      class="field w-auto py-gutter-xs text-body-sm"
      bind:value={disciplinaFilter}
    >
      <option value="">Todas las disciplinas</option>
      {#each disciplinas as disciplina}
        <option value={disciplina}>{disciplina}</option>
      {/each}
    </select>

    <select
      aria-label="Filtrar por estatus"
      class="field w-auto py-gutter-xs text-body-sm"
      bind:value={estadoFilter}
    >
      <option value="">Todos los estatus</option>
      <option value="activa">Activas</option>
      <option value="inactiva">Inactivas</option>
    </select>
  </div>

  <Datatable
    {elements}
    title="Agrupaciones registradas"
    entityName="agrupación"
    createLabel="Registrar agrupación"
    keyField="id"
    {columnLabels}
    {columnFormatters}
    onCreate={openCreateModal}
    onEdit={(row) => notifyDemo(`Edición de ${String(row.nombre)}`)}
    {getRowActions}
  />
</section>

{#if modalVisible}
  <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-foreground/40">
    <form
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-registrar-agrupacion"
      class="w-full max-w-xl rounded-lg max-h-[90vh] bg-surface-container overflow-y-hidden flex flex-col shadow-lg border border-primary/30 relative text-left"
      on:submit|preventDefault={guardarAgrupacion}
    >
      <div
        class="px-gutter-xl pt-gutter-lg pb-gutter-md flex flex-row justify-between items-start gap-gutter-sm bg-surface-container-low border-b border-outline-variant"
      >
        <div>
          <h2 id="titulo-registrar-agrupacion" class="font-serif text-headline-md text-primary capitalize">
            Registrar nueva agrupación
          </h2>
          <p class="text-body-md text-muted-foreground">
            Complete los datos de la agrupación cultural.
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
            <textarea id="descripcion-agrupacion" name="descripcion" rows="3" class="field w-full" bind:value={descripcion} required></textarea>
          </div>

          <div class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2">
            <div>
              <label for="disciplina-agrupacion" class="block text-label-lg text-on-surface mb-gutter-xs">Disciplina</label>
              <div class="relative flex items-center w-full">
                <span class="absolute left-3 flex items-center pointer-events-none text-muted-foreground">
                  <Palette class="w-5 h-5" />
                </span>
                <select id="disciplina-agrupacion" name="disciplina" class="field pl-10 w-full" bind:value={disciplinaSeleccionada} required>
                  <option value="" disabled>Seleccione una disciplina</option>
                  {#each disciplinasMock as disciplina}
                    <option value={disciplina}>{disciplina}</option>
                  {/each}
                </select>
              </div>
            </div>
            <div>
              <label for="municipio-agrupacion" class="block text-label-lg text-on-surface mb-gutter-xs">Municipio</label>
              <div class="relative flex items-center w-full">
                <span class="absolute left-3 flex items-center pointer-events-none text-muted-foreground">
                  <MapPin class="w-5 h-5" />
                </span>
                <select id="municipio-agrupacion" name="municipio" class="field pl-10 w-full" bind:value={municipioSeleccionado} required>
                  <option value="" disabled>Seleccione un municipio</option>
                  {#each municipiosMock as municipio}
                    <option value={municipio}>{municipio}</option>
                  {/each}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label for="estado-agrupacion" class="block text-label-lg text-on-surface mb-gutter-xs">Estatus</label>
            <select id="estado-agrupacion" name="estado" class="field w-full" bind:value={estado}>
              <option value="activa">Activa</option>
              <option value="inactiva">Inactiva</option>
            </select>
          </div>

          <p class="text-body-sm text-muted-foreground">
            Los catálogos de disciplinas y municipios son datos de demostración.
          </p>

          {#if formError}
            <div role="alert" class="bg-error/15 border border-error/40 p-3 text-error text-body-sm rounded-md flex items-start gap-2.5">
              <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
              <span class="font-medium">{formError}</span>
            </div>
          {/if}

          <div class="flex justify-end gap-gutter-sm">
            <Button variant="destructive" type="button" on:click={closeModal}>Cancelar</Button>
            <Button type="submit">Guardar</Button>
          </div>
        </div>
      </div>
    </form>
  </div>
{/if}
