<script lang="ts">
  import StadisticCards from "$lib/components/ui/StadisticCards.svelte";
  import Datatable from "$lib/components/ui/Datatable.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import { alert } from "$lib/stores/alert.store";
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
  import type { PageData } from "./$types";

  export let data: PageData;

  type EstadoCultor = "activo" | "inactivo" | "fallecido";
  type StatusFilter = "all" | EstadoCultor;

  // Los datos mock respetan los campos de la tabla `cultor` y sus catálogos:
  // la cédula guarda solo dígitos, la edad se deriva de fecha_nacimiento,
  // y estado/municipio llegan por la parroquia (join).
  type Cultor = {
    id: number;
    tipoCedula: "V" | "E";
    cedula: string;
    nombres: string;
    apellidos: string;
    sexo: "M" | "F";
    fechaNacimiento: string;
    estado: string;
    municipio: string;
    parroquia: string;
    disciplinas: string[];
    estadoCultor: EstadoCultor;
    lugarNacimiento?: string;
    direccion?: string;
    telefono?: string;
    email?: string;
    carnetPatria?: string;
    trayectoria?: string;
    observaciones?: string;
  };

  let cultoresMock: Cultor[] = [
    {
      id: 1,
      tipoCedula: "V",
      cedula: "9842310",
      nombres: "María C.",
      apellidos: "Chirinos",
      sexo: "F",
      fechaNacimiento: "1962-05-14",
      estado: "Falcón",
      municipio: "Colina",
      parroquia: "La Vela",
      disciplinas: ["Artesanía"],
      estadoCultor: "activo",
    },
    {
      id: 2,
      tipoCedula: "V",
      cedula: "14205781",
      nombres: "Jesús R.",
      apellidos: "Revilla",
      sexo: "M",
      fechaNacimiento: "1978-03-02",
      estado: "Falcón",
      municipio: "Miranda",
      parroquia: "San Antonio",
      disciplinas: ["Música"],
      estadoCultor: "activo",
    },
    {
      id: 3,
      tipoCedula: "V",
      cedula: "18930114",
      nombres: "Yuraima",
      apellidos: "Lugo",
      sexo: "F",
      fechaNacimiento: "1990-08-20",
      estado: "Falcón",
      municipio: "Carirubana",
      parroquia: "Punta Cardón",
      disciplinas: ["Danza"],
      estadoCultor: "activo",
    },
    {
      id: 4,
      tipoCedula: "V",
      cedula: "7519640",
      nombres: "Orlando",
      apellidos: "Álvarez",
      sexo: "M",
      fechaNacimiento: "1955-06-03",
      estado: "Falcón",
      municipio: "Zamora",
      parroquia: "Puerto Cumarebo",
      disciplinas: ["Pintura"],
      estadoCultor: "inactivo",
    },
    {
      id: 5,
      tipoCedula: "V",
      cedula: "4102885",
      nombres: "Eulalia",
      apellidos: "Graterol",
      sexo: "F",
      fechaNacimiento: "1944-01-30",
      estado: "Falcón",
      municipio: "Miranda",
      parroquia: "Santa Ana",
      disciplinas: ["Literatura"],
      estadoCultor: "fallecido",
    },
    {
      id: 6,
      tipoCedula: "V",
      cedula: "11367902",
      nombres: "Pedro M.",
      apellidos: "Hernández",
      sexo: "M",
      fechaNacimiento: "1974-09-12",
      estado: "Falcón",
      municipio: "Silva",
      parroquia: "San Antonio",
      disciplinas: ["Teatro"],
      estadoCultor: "activo",
    },
    {
      id: 7,
      tipoCedula: "V",
      cedula: "20481556",
      nombres: "Rosa E.",
      apellidos: "Álvarez",
      sexo: "F",
      fechaNacimiento: "1981-04-18",
      estado: "Falcón",
      municipio: "Carirubana",
      parroquia: "Santa Ana",
      disciplinas: ["Artes Gráficas"],
      estadoCultor: "inactivo",
    },
    {
      id: 8,
      tipoCedula: "V",
      cedula: "6774128",
      nombres: "Carmen L.",
      apellidos: "Flores",
      sexo: "F",
      fechaNacimiento: "1947-07-07",
      estado: "Falcón",
      municipio: "Miranda",
      parroquia: "Santa Ana",
      disciplinas: ["Música"],
      estadoCultor: "fallecido",
    },
  ];

  let catalogoDisciplinas = [
    "Artesanía",
    "Artes Gráficas",
    "Danza",
    "Literatura",
    "Música",
    "Pintura",
    "Teatro",
  ];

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

  $: estadoActual = data.ubicaciones.find((estado) => estado.id === estadoSeleccionado);
  $: municipiosDelEstado = estadoActual?.municipios ?? [];
  $: municipioActual = municipiosDelEstado.find(
    (municipio) => municipio.id === municipioSeleccionado
  );
  $: parroquiasDelMunicipio = municipioActual?.parroquias ?? [];
  $: disciplinas = data.disciplinas.map((disciplina) => disciplina.nombre);

  $: estadisticas = [
    { title: "Total cultores", number: "1,284", icon: UsersRound },
    { title: "Estatus activo", number: "1,142", icon: UserCheck },
    { title: "Disciplinas artísticas", number: String(disciplinas.length), icon: Palette },
  ];

  const statusTabs: { value: StatusFilter; label: string; count: string }[] = [
    { value: "all", label: "Todos", count: "1,284" },
    { value: "activo", label: "Activos", count: "1,142" },
    { value: "inactivo", label: "Inactivos", count: "108" },
    { value: "fallecido", label: "Fallecidos", count: "34" },
  ];

  let statusFilter: StatusFilter = "all";
  let disciplinaFilter = "";
  let estadoFilter = "";
  let municipioFilter = "";
  let parroquiaFilter = "";

  $: estadoFiltroActual = data.ubicaciones.find((estado) => estado.nombre === estadoFilter);
  $: municipiosFiltro = estadoFiltroActual?.municipios ?? [];
  $: municipioFiltroActual = municipiosFiltro.find(
    (municipio) => municipio.nombre === municipioFilter
  );
  $: parroquiasFiltro = municipioFiltroActual?.parroquias ?? [];

  $: cultoresFiltrados = cultoresMock.filter(
    (cultor) =>
      (statusFilter === "all" || cultor.estadoCultor === statusFilter) &&
      (!disciplinaFilter ||
        cultor.disciplinas.some(
          (disciplina) => disciplina.toLowerCase() === disciplinaFilter.toLowerCase()
        )) &&
      (!estadoFilter || cultor.estado === estadoFilter) &&
      (!municipioFilter || cultor.municipio === municipioFilter) &&
      (!parroquiaFilter || cultor.parroquia === parroquiaFilter)
  );

  function onEstadoFilterChange() {
    municipioFilter = "";
    parroquiaFilter = "";
  }

  function onMunicipioFilterChange() {
    parroquiaFilter = "";
  }

  function formatearCedula(tipoCedula: string, cedula: string) {
    return `${tipoCedula}-${cedula}`;
  }

  function calcularEdad(fechaNacimiento: string) {
    const nacimiento = new Date(`${fechaNacimiento}T00:00:00`);
    const hoy = new Date();
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const cumplioAnos =
      hoy.getMonth() > nacimiento.getMonth() ||
      (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() >= nacimiento.getDate());
    if (!cumplioAnos) edad -= 1;
    return edad;
  }

  // El componente Datatable deriva las columnas de las claves del primer objeto.
  $: elements = cultoresFiltrados.map((cultor) => ({
    id: cultor.id,
    nombres: `${cultor.nombres} ${cultor.apellidos}`,
    cedula: formatearCedula(cultor.tipoCedula, cultor.cedula),
    sexo: cultor.sexo === "M" ? "Masculino" : "Femenino",
    edad: calcularEdad(cultor.fechaNacimiento),
    disciplina: cultor.disciplinas.join(", "),
    estado: cultor.estado,
    municipio: cultor.municipio,
    parroquia: cultor.parroquia,
    estatus: cultor.estadoCultor,
  }));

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

  const columnFormatters: Record<string, (value: unknown) => string> = {
    nombres: (value) =>
      `<span class="text-label-md font-label text-on-surface">${escapeHtml(value)}</span>`,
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

  function getRowActions(row: Record<string, unknown>) {
    if (row.estatus === "fallecido") {
      return {
        edit: false,
        remove: false,
        reason: "Un cultor fallecido solo permite consultar su historial",
      };
    }
    return {
      remove: false,
      reason: "La eliminación no está disponible en la vista de demostración",
    };
  }

  function onEstadoChange() {
    municipioSeleccionado = "";
    parroquiaSeleccionada = "";
  }

  function onMunicipioChange() {
    parroquiaSeleccionada = "";
  }

  function agregarDisciplina() {
    const nombre = nuevaDisciplina.trim();
    if (!nombre) {
      formError = "Escriba el nombre de la disciplina a agregar.";
      return;
    }

    const existente = catalogoDisciplinas.find(
      (disciplina) => disciplina.toLocaleLowerCase("es") === nombre.toLocaleLowerCase("es")
    );
    if (existente) {
      formError = `La disciplina "${existente}" ya está en el catálogo.`;
      return;
    }

    catalogoDisciplinas = [...catalogoDisciplinas, nombre].sort((a, b) => a.localeCompare(b, "es"));
    disciplinasSeleccionadas = [...disciplinasSeleccionadas, nombre];
    nuevaDisciplina = "";
    formError = "";
  }

  function onNuevaDisciplinaKeydown(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      agregarDisciplina();
    }
  }

  function openCreateModal() {
    formError = "";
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
  }

  function guardarCultor() {
    if (!/^\d+$/.test(cedula.trim())) {
      formError = "La cédula debe contener solo dígitos.";
      return;
    }
    const estado = data.ubicaciones.find((item) => item.id === estadoSeleccionado);
    const municipio = estado?.municipios.find((item) => item.id === municipioSeleccionado);
    const parroquia = municipio?.parroquias.find((item) => item.id === parroquiaSeleccionada);
    if (!estado || !municipio || !parroquia) {
      formError = "Seleccione estado, municipio y parroquia.";
      return;
    }
    if (disciplinasSeleccionadas.length === 0) {
      formError = "Selecciona al menos una disciplina.";
      return;
    }

    const id = Math.max(0, ...cultoresMock.map((cultor) => cultor.id)) + 1;
    cultoresMock = [
      ...cultoresMock,
      {
        id,
        tipoCedula,
        cedula: cedula.trim(),
        nombres: nombres.trim(),
        apellidos: apellidos.trim(),
        sexo,
        fechaNacimiento,
        lugarNacimiento: lugarNacimiento.trim(),
        estado: estado.nombre,
        municipio: municipio.nombre,
        parroquia: parroquia.nombre,
        direccion: direccion.trim(),
        telefono: telefono.trim(),
        email: email.trim(),
        carnetPatria: carnetPatria.trim(),
        disciplinas: [...disciplinasSeleccionadas],
        trayectoria: trayectoria.trim(),
        observaciones: observaciones.trim(),
        estadoCultor,
      },
    ];

    alert.show({
      variant: "success",
      message: `${nombres.trim()} ${apellidos.trim()} se registró en la vista de demostración.`,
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
        Directorio de cultores y artistas
      </h2>
      <p class="font-sans font-light text-sm">
        Padrón único por cédula, disciplina artística, ubicación y estatus del cultor en Incudef.
      </p>
    </div>
    <div class="flex shrink-0 items-center gap-gutter-sm">
      <Button
        type="button"
        variant="primary"
        className="border border-outline bg-surface-container text-primary hover:bg-surface-container-low"
        on:click={() => notifyDemo("Exportación PDF")}
      >
        <FileDown size={16} />
        Exportar PDF
      </Button>
      <Button type="button" variant="primary" on:click={openCreateModal}>
        Registrar Cultor
      </Button>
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
        Atención Ciudadana • Índice de 1,284 registros
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-gutter-sm">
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
        aria-label="Filtrar por estado"
        class="field w-auto py-gutter-xs text-body-sm"
        bind:value={estadoFilter}
        on:change={onEstadoFilterChange}
      >
        <option value="">Todos los estados</option>
        {#each data.ubicaciones as estado}
          <option value={estado.nombre}>{estado.nombre}</option>
        {/each}
      </select>

      <select
        aria-label="Filtrar por municipio"
        class="field w-auto py-gutter-xs text-body-sm"
        bind:value={municipioFilter}
        on:change={onMunicipioFilterChange}
        disabled={municipiosFiltro.length === 0}
      >
        <option value="">Todos los municipios</option>
        {#each municipiosFiltro as municipio}
          <option value={municipio.nombre}>{municipio.nombre}</option>
        {/each}
      </select>

      <select
        aria-label="Filtrar por parroquia"
        class="field w-auto py-gutter-xs text-body-sm"
        bind:value={parroquiaFilter}
        disabled={parroquiasFiltro.length === 0}
      >
        <option value="">Todas las parroquias</option>
        {#each parroquiasFiltro as parroquia}
          <option value={parroquia.nombre}>{parroquia.nombre}</option>
        {/each}
      </select>
    </div>
  </div>

  <Datatable
    {elements}
    title="Directorio de cultores"
    entityName="cultor"
    createLabel="Registrar cultor"
    keyField="id"
    {columnLabels}
    {columnFormatters}
    onCreate={openCreateModal}
    onEdit={(row) => notifyDemo(`Edición de ${String(row.nombres)}`)}
    {getRowActions}
  />
</section>

{#if modalVisible}
  <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-foreground/40">
    <form
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-registrar-cultor"
      class="w-full max-w-2xl rounded-lg max-h-[90vh] bg-surface-container overflow-y-hidden flex flex-col shadow-lg border border-primary/30 relative text-left"
      on:submit|preventDefault={guardarCultor}
    >
      <div
        class="px-gutter-xl pt-gutter-lg pb-gutter-md flex flex-row justify-between items-start gap-gutter-sm bg-surface-container-low border-b border-outline-variant"
      >
        <div>
          <h2 id="titulo-registrar-cultor" class="font-serif text-headline-md text-primary capitalize">
            Registrar nuevo cultor
          </h2>
          <p class="text-body-md text-muted-foreground">
            Complete los datos del padrón. Los catálogos son de demostración.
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
            <div class="flex flex-col gap-gutter-xs sm:flex-row sm:items-center">
              <input
                type="text"
                aria-label="Nueva disciplina"
                class="field w-full py-gutter-xs text-body-sm sm:w-auto sm:max-w-[14rem] sm:flex-1"
                placeholder="Agregar disciplina"
                bind:value={nuevaDisciplina}
                on:keydown={onNuevaDisciplinaKeydown}
              />
              <Button
                type="button"
                variant="accent"
                className="whitespace-nowrap"
                on:click={agregarDisciplina}
              >
                Agregar
              </Button>
            </div>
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
            <Button type="submit">Guardar</Button>
          </div>
        </div>
      </div>
    </form>
  </div>
{/if}
