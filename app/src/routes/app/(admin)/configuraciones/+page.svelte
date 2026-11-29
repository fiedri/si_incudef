<script lang="ts">
  import {
    Lock,
    KeyRound,
    ShieldCheck,
    Database,
    Upload,
    FileDown,
    Settings,
    ChevronRight,
  } from "lucide-svelte";

  type Opcion = {
    titulo: string;
    descripcion: string;
    icono: any;
    etiqueta?: string;
  };

  type Seccion = {
    titulo: string;
    descripcion: string;
    opciones: Opcion[];
  };

  // Opciones de demostración: no enlazan formularios, acciones ni navegación.
  const secciones: Seccion[] = [
    {
      titulo: "Seguridad",
      descripcion: "Credenciales y políticas de acceso al sistema.",
      opciones: [
        {
          titulo: "Cambiar contraseña",
          descripcion: "Actualiza la contraseña de acceso a la cuenta.",
          icono: Lock,
          etiqueta: "Recomendado",
        },
        {
          titulo: "Preguntas de seguridad",
          descripcion: "Configura las preguntas usadas para recuperar el acceso.",
          icono: KeyRound,
        },
        {
          titulo: "Políticas de sesión",
          descripcion: "Revisa el tiempo de inactividad y el bloqueo de cuentas.",
          icono: ShieldCheck,
        },
      ],
    },
    {
      titulo: "Datos y respaldos",
      descripcion: "Conservación y exportación de la información del padrón.",
      opciones: [
        {
          titulo: "Respaldar datos",
          descripcion: "Genera una copia de seguridad de la base de datos.",
          icono: Database,
          etiqueta: "Diario",
        },
        {
          titulo: "Restaurar respaldo",
          descripcion: "Recupera la información desde una copia guardada.",
          icono: Upload,
        },
        {
          titulo: "Exportar padrón",
          descripcion: "Descarga el padrón de cultores en formato plano.",
          icono: FileDown,
        },
      ],
    },
  ];
</script>

<section class="px-10 py-6 overflow-y-auto">
  <div class="flex flex-row flex-wrap items-center justify-between gap-gutter-sm">
    <div>
      <h2 class="text-primary capitalize text-4xl">Configuración</h2>
      <p class="font-sans font-light text-sm">
        Opciones del sistema. Interfaz de demostración sin acciones activas.
      </p>
    </div>
    <span class="rounded-full border border-primary/20 bg-primary-container px-gutter-sm py-0.5 text-label-sm font-label text-primary">
      Solo administradores
    </span>
  </div>

  <div class="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
    {#each secciones as seccion}
      <article class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm">
        <div class="flex items-center gap-gutter-xs">
          <Settings size={18} class="text-primary" />
          <h3 class="font-serif text-headline-md text-primary">{seccion.titulo}</h3>
        </div>
        <p class="text-body-sm text-muted-foreground">{seccion.descripcion}</p>

        <div class="mt-3 flex flex-col">
          {#each seccion.opciones as opcion}
            <button
              type="button"
              class="flex w-full items-center gap-gutter-md rounded-md border-b border-outline-variant/70 px-2 py-3 text-left transition-colors hover:bg-surface-container-low last:border-0"
            >
              <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <svelte:component this={opcion.icono} size={18} />
              </div>
              <div class="min-w-0 flex-1">
                <p class="text-label-md font-label text-on-surface">{opcion.titulo}</p>
                <p class="text-body-sm text-muted-foreground">{opcion.descripcion}</p>
              </div>
              {#if opcion.etiqueta}
                <span class="rounded-full bg-primary-container px-2 py-0.5 text-label-sm font-label text-primary">
                  {opcion.etiqueta}
                </span>
              {/if}
              <ChevronRight size={18} class="shrink-0 text-muted-foreground" />
            </button>
          {/each}
        </div>
      </article>
    {/each}
  </div>

  <p class="mt-4 text-body-sm text-muted-foreground">
    Las opciones se muestran únicamente con fines demostrativos y no ejecutan ninguna acción.
  </p>
</section>
