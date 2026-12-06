<script lang="ts">
  import { User, X } from "lucide-svelte";
  import type { CultorDetalle, EstadoCultor } from "$lib/types/cultor";

  export let cultor: CultorDetalle;
  export let onClose: () => void;

  function formatearCedula(tipoCedula: string, cedula: string) {
    return `${tipoCedula}-${cedula}`;
  }

  function calcularEdad(fechaNacimiento: string) {
    const nacimiento = new Date(`${fechaNacimiento}T00:00:00`);
    const hoy = new Date();
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const cumplioAnos =
      hoy.getMonth() > nacimiento.getMonth() ||
      (hoy.getMonth() === nacimiento.getMonth() &&
        hoy.getDate() >= nacimiento.getDate());
    if (!cumplioAnos) edad -= 1;
    return edad;
  }

  const fechaLarga = new Intl.DateTimeFormat("es-VE", {
    dateStyle: "long",
    timeZone: "UTC",
  });

  const fechaHora = new Intl.DateTimeFormat("es-VE", {
    dateStyle: "long",
    timeStyle: "short",
  });

  function formatearFechaLarga(fecha: string) {
    const [year, month, day] = fecha.split("-").map(Number);
    return fechaLarga.format(new Date(Date.UTC(year, month - 1, day)));
  }

  function formatearFechaHora(valor: number | null | undefined) {
    if (!valor) return "—";
    return fechaHora.format(new Date(valor * 1000));
  }

  function labelSexo(valor: string) {
    return valor === "M" ? "Masculino" : "Femenino";
  }

  const estatusStyles: Record<
    EstadoCultor,
    { text: string; dot: string; label: string }
  > = {
    activo: { text: "text-success", dot: "bg-success", label: "Activo" },
    inactivo: { text: "text-warning", dot: "bg-warning", label: "Inactivo" },
    fallecido: {
      text: "text-on-surface-variant",
      dot: "bg-on-surface-variant",
      label: "Fallecido",
    },
  };

  $: estiloEstatus =
    estatusStyles[cultor.estadoCultor] ?? estatusStyles.activo;
</script>

<div
  class="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4"
  role="presentation"
  on:click|self={onClose}
>
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="titulo-detalle-cultor"
    class="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-primary/30 bg-surface-container text-left shadow-lg"
  >
    <div
      class="flex items-start justify-between gap-gutter-sm border-b border-outline-variant bg-surface-container-low px-gutter-xl pb-gutter-md pt-gutter-lg"
    >
      <div class="flex items-center gap-gutter-md">
        <span
          class="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary-container text-primary"
        >
          <User class="h-7 w-7" />
        </span>
        <div>
          <h2
            id="titulo-detalle-cultor"
            class="font-serif text-headline-lg capitalize text-primary"
          >
            {cultor.nombres} {cultor.apellidos}
          </h2>
          <p class="text-body-lg text-muted-foreground">
            {formatearCedula(cultor.tipoCedula, cultor.cedula)} · Registro #{cultor.id}
          </p>
        </div>
      </div>
      <button
        type="button"
        aria-label="Cerrar detalle"
        class="cursor-pointer text-primary"
        on:click={onClose}
      >
        <X />
      </button>
    </div>

    <div class="overflow-y-auto">
      <div class="flex flex-col gap-gutter-lg p-gutter-lg">
        <div class="flex flex-wrap items-center gap-gutter-md">
          <span
            class="inline-flex items-center gap-gutter-xs text-label-lg font-label {estiloEstatus.text}"
          >
            <span class="h-2.5 w-2.5 rounded-full {estiloEstatus.dot}"></span
            >{estiloEstatus.label}
          </span>
          <span class="text-body-md text-muted-foreground">
            {cultor.disciplinas.length}
            {cultor.disciplinas.length === 1
              ? "disciplina artística"
              : "disciplinas artísticas"}
          </span>
        </div>

        <section>
          <h3
            class="mb-gutter-md border-b border-outline-variant pb-2 text-label-lg font-label uppercase tracking-wide text-muted-foreground"
          >
            Datos personales
          </h3>
          <dl
            class="grid grid-cols-1 gap-x-gutter-lg gap-y-gutter-md sm:grid-cols-2"
          >
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">Nombres</dt>
              <dd class="text-body-lg text-on-surface">{cultor.nombres}</dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">Apellidos</dt>
              <dd class="text-body-lg text-on-surface">{cultor.apellidos}</dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">Cédula</dt>
              <dd class="font-mono text-body-lg tabular-nums text-on-surface">
                {formatearCedula(cultor.tipoCedula, cultor.cedula)}
              </dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">Sexo</dt>
              <dd class="text-body-lg text-on-surface">{labelSexo(cultor.sexo)}</dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">
                Fecha de nacimiento
              </dt>
              <dd class="text-body-lg text-on-surface">
                {formatearFechaLarga(cultor.fechaNacimiento)}
                <span class="text-muted-foreground"
                  >({calcularEdad(cultor.fechaNacimiento)} años)</span
                >
              </dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">
                Lugar de nacimiento
              </dt>
              <dd class="text-body-lg text-on-surface">{cultor.lugarNacimiento}</dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">
                Carnet de la patria
              </dt>
              <dd class="text-body-lg text-on-surface">{cultor.carnetPatria ?? "—"}</dd>
            </div>
          </dl>
        </section>

        <section>
          <h3
            class="mb-gutter-md border-b border-outline-variant pb-2 text-label-lg font-label uppercase tracking-wide text-muted-foreground"
          >
            Ubicación
          </h3>
          <dl
            class="grid grid-cols-1 gap-x-gutter-lg gap-y-gutter-md sm:grid-cols-2"
          >
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">Estado</dt>
              <dd class="text-body-lg text-on-surface">{cultor.estado}</dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">Municipio</dt>
              <dd class="text-body-lg text-on-surface">{cultor.municipio}</dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">Parroquia</dt>
              <dd class="text-body-lg text-on-surface">{cultor.parroquia}</dd>
            </div>
          </dl>
        </section>

        <section>
          <h3
            class="mb-gutter-md border-b border-outline-variant pb-2 text-label-lg font-label uppercase tracking-wide text-muted-foreground"
          >
            Información de contacto
          </h3>
          <dl
            class="grid grid-cols-1 gap-x-gutter-lg gap-y-gutter-md sm:grid-cols-2"
          >
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">Teléfono</dt>
              <dd class="text-body-lg text-on-surface">{cultor.telefono}</dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">
                Correo electrónico
              </dt>
              <dd class="break-all text-body-lg text-on-surface">
                {cultor.email ?? "—"}
              </dd>
            </div>
            <div class="sm:col-span-2">
              <dt class="mb-0.5 text-label-md text-muted-foreground">Dirección</dt>
              <dd class="text-body-lg text-on-surface">{cultor.direccion}</dd>
            </div>
          </dl>
        </section>

        <section>
          <h3
            class="mb-gutter-md border-b border-outline-variant pb-2 text-label-lg font-label uppercase tracking-wide text-muted-foreground"
          >
            Perfil artístico
          </h3>
          <div class="flex flex-col gap-gutter-md">
            <div>
              <p class="mb-1 text-label-md text-muted-foreground">
                Disciplinas artísticas
              </p>
              <div class="flex flex-wrap gap-gutter-sm">
                {#if cultor.disciplinas.length === 0}
                  <span class="text-body-lg text-muted-foreground"
                    >Sin disciplinas registradas</span
                  >
                {:else}
                  {#each cultor.disciplinas as disciplina}
                    <span
                      class="inline-flex items-center rounded-full border border-primary/20 bg-primary-container px-gutter-md py-1 text-label-md font-label text-primary"
                    >
                      {disciplina}
                    </span>
                  {/each}
                {/if}
              </div>
            </div>
            <div>
              <p class="mb-1 text-label-md text-muted-foreground">Trayectoria</p>
              <p
                class="whitespace-pre-line text-body-lg leading-relaxed text-on-surface"
              >
                {cultor.trayectoria}
              </p>
            </div>
          </div>
        </section>

        <section>
          <h3
            class="mb-gutter-md border-b border-outline-variant pb-2 text-label-lg font-label uppercase tracking-wide text-muted-foreground"
          >
            Observaciones y protección social
          </h3>
          <p
            class="whitespace-pre-line text-body-lg leading-relaxed text-on-surface"
          >
            {cultor.observaciones ?? "Sin observaciones registradas"}
          </p>
        </section>

        <section>
          <h3
            class="mb-gutter-md border-b border-outline-variant pb-2 text-label-lg font-label uppercase tracking-wide text-muted-foreground"
          >
            Información del registro
          </h3>
          <dl
            class="grid grid-cols-1 gap-x-gutter-lg gap-y-gutter-md sm:grid-cols-2"
          >
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">
                Estatus del cultor
              </dt>
              <dd
                class="inline-flex items-center gap-gutter-xs text-label-lg font-label {estiloEstatus.text}"
              >
                <span class="h-2.5 w-2.5 rounded-full {estiloEstatus.dot}"></span
                >{estiloEstatus.label}
              </dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">
                Identificador
              </dt>
              <dd class="font-mono text-body-lg tabular-nums text-on-surface">
                #{cultor.id}
              </dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">
                Registrado por
              </dt>
              <dd class="text-body-lg text-on-surface">
                Usuario #{cultor.createdBy}
              </dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">
                Fecha de registro
              </dt>
              <dd class="text-body-lg text-on-surface">
                {formatearFechaHora(cultor.createdAt)}
              </dd>
            </div>
            <div>
              <dt class="mb-0.5 text-label-md text-muted-foreground">
                Última actualización
              </dt>
              <dd class="text-body-lg text-on-surface">
                {formatearFechaHora(cultor.updatedAt)}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  </div>
</div>
