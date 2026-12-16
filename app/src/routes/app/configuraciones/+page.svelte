<script lang="ts">
  import {
    Lock,
    KeyRound,
    ShieldCheck,
    Database,
    Upload,
    Settings,
    ChevronRight,
    AlertTriangle,
  } from "lucide-svelte";
  import { enhance } from "$app/forms";
  import { tick } from "svelte";
  import {
    withSubmitting,
    withNotifications,
    notifySuccess,
    notifyError,
  } from "$lib/utils/enhance";
  import LoadingDots from "$lib/components/ui/LoadingDots.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import PasswordForm from "$lib/components/configuracion/PasswordForm.svelte";
  import SecurityQuestionsForm from "$lib/components/configuracion/SecurityQuestionsForm.svelte";

  type RespaldoGuardado = {
    nombre: string;
    bytes: number;
    modificado: number;
  };

  type Pendiente = {
    nombreOriginal: string;
    fecha: string;
    bytes: number;
    hash?: string;
  };

  type RecoveryQuestion = {
    id: number;
    pregunta: string;
    placeholder: string;
  };

  type FormError = string | Record<string, string[] | string>;

  export let data: {
    esAdmin: boolean;
    recoveryQuestion: RecoveryQuestion[];
    preguntasConfiguradas: number[];
    respaldos: RespaldoGuardado[];
    pendiente: Pendiente | null;
    politicas: {
      maxIntentos: number;
      duracionBloqueoMinutos: number;
      duracionSesionHoras: number;
    };
  };

  export let form:
    | {
        success?: boolean;
        message?: string;
        intent?: string;
        error?: FormError;
        errores?: string[];
        advertencias?: string[];
      }
    | null = null;

  type Accion = "respaldo" | "restaurar" | "password" | "questions" | "session";
  type Panel = "" | "restaurar" | "password" | "questions" | "session";

  type Opcion = {
    titulo: string;
    descripcion: string;
    icono: any;
    etiqueta?: string;
    accion: Accion;
    disponible?: boolean;
  };

  type Seccion = {
    titulo: string;
    descripcion: string;
    soloAdministradores?: boolean;
    opciones: Opcion[];
  };

  let respaldando = false;
  let restaurando = false;
  let panelActivo: Panel = "";

  let submittingPassword = false;
  let submittingQuestions = false;

  $: mensajesPassword =
    form?.intent === "password" ? normalizarErrores(form?.error) : [];
  $: mensajesQuestions =
    form?.intent === "questions" ? normalizarErrores(form?.error) : [];

  const submitRestaurar = withSubmitting((value) => (restaurando = value));

  const submitPassword = withNotifications(
    (value) => (submittingPassword = value),
    () => async ({ result, update }) => {
      if (result.type === "success") {
        panelActivo = "";
      }
      await update({ reset: false, invalidateAll: false });
    },
    { error: false },
  );

  const submitQuestions = withNotifications(
    (value) => (submittingQuestions = value),
    () => async ({ result, update }) => {
      if (result.type === "success") {
        panelActivo = "";
      }
      await update({ reset: false, invalidateAll: true });
    },
    { error: false },
  );

  function normalizarErrores(error: FormError | undefined): string[] {
    if (!error) return [];
    if (typeof error === "string") return error.trim() ? [error.trim()] : [];
    return Object.values(error)
      .flat()
      .filter(
        (valor): valor is string =>
          typeof valor === "string" && valor.trim().length > 0,
      );
  }

  const seccionSeguridad: Seccion = {
    titulo: "Seguridad",
    descripcion: "Credenciales y políticas de acceso a su cuenta.",
    opciones: [
      {
        titulo: "Cambiar contraseña",
        descripcion: "Actualiza la contraseña de acceso a la cuenta.",
        icono: Lock,
        etiqueta: "Recomendado",
        accion: "password",
      },
      {
        titulo: "Preguntas de seguridad",
        descripcion: "Configura las preguntas usadas para recuperar el acceso.",
        icono: KeyRound,
        accion: "questions",
      },
      {
        titulo: "Políticas de sesión",
        descripcion: "Revisa el tiempo de inactividad y el bloqueo de cuentas.",
        icono: ShieldCheck,
        accion: "session",
      },
    ],
  };

  const seccionRespaldos: Seccion = {
    titulo: "Datos y respaldos",
    descripcion: "Conservación y recuperación de la información del padrón.",
    soloAdministradores: true,
    opciones: [
      {
        titulo: "Respaldar datos",
        descripcion: "Descarga una copia de seguridad consistente de la base de datos.",
        icono: Database,
        accion: "respaldo",
      },
      {
        titulo: "Restaurar respaldo",
        descripcion: "Recupera los datos desde una copia guardada o un archivo .db.",
        icono: Upload,
        accion: "restaurar",
      },
    ],
  };

  let secciones: Seccion[] = [];
  $: secciones = data.esAdmin
    ? [seccionSeguridad, seccionRespaldos]
    : [seccionSeguridad];

  function formatoBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function nombreArchivoDesdeDisposition(
    disposition: string | null,
    fallback: string,
  ): string {
    if (!disposition) return fallback;
    const match = disposition.match(/filename="([^"]+)"/i);
    return match?.[1] ?? fallback;
  }

  async function descargarRespaldo(): Promise<void> {
    if (respaldando) return;
    respaldando = true;

    try {
      const res = await fetch("/app/configuraciones/respaldo");

      if (!res.ok) {
        let message = "No se pudo generar el respaldo. Intente nuevamente.";
        try {
          const body = (await res.json()) as { message?: string };
          if (body?.message) message = body.message;
        } catch {
          // ignorar cuerpo no JSON
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = nombreArchivoDesdeDisposition(
        res.headers.get("Content-Disposition"),
        `sistema-incudef-${new Date().toISOString().slice(0, 10)}.db`,
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      notifySuccess("Respaldo descargado correctamente.");
    } catch (error) {
      notifyError(
        error instanceof Error && error.message
          ? error.message
          : "No se pudo generar el respaldo. Intente nuevamente.",
      );
    } finally {
      respaldando = false;
    }
  }

  async function scrollToPanel(panel: Exclude<Panel, "">): Promise<void> {
    await tick();
    const target = document.getElementById(`panel-${panel}`);
    if (!target) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    target.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  }

  function ejecutarOpcion(opcion: Opcion) {
    const soloAdmin =
      opcion.accion === "respaldo" || opcion.accion === "restaurar";
    if (soloAdmin && !data.esAdmin) return;

    if (opcion.accion === "respaldo") {
      void descargarRespaldo();
      return;
    }

    const abriendo = panelActivo !== opcion.accion;
    panelActivo = abriendo ? opcion.accion : "";
    if (abriendo) {
      void scrollToPanel(opcion.accion);
    }
  }
</script>

<section class="px-10 py-6 overflow-y-auto">
  <div class="flex flex-row flex-wrap items-center justify-between gap-gutter-sm">
    <div>
      <h2 class="text-primary capitalize text-4xl">Configuración</h2>
      <p class="font-sans font-light text-sm">
        Seguridad de la cuenta y administración del sistema.
      </p>
    </div>
  </div>

  <div class="mt-5">
    {#each secciones as seccion}
      <article class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm mb-4">
        <div class="flex flex-wrap items-center gap-gutter-xs">
          <Settings size={18} class="text-primary" />
          <h3 class="font-serif text-headline-md text-primary">{seccion.titulo}</h3>
          {#if seccion.soloAdministradores}
            <span class="rounded-full border border-primary/20 bg-primary-container px-gutter-sm py-0.5 text-label-sm font-label text-primary">
              Solo administradores
            </span>
          {/if}
        </div>
        <p class="text-body-sm text-muted-foreground">{seccion.descripcion}</p>

        <div class="mt-3 flex flex-col">
          {#each seccion.opciones as opcion}
            <button
              type="button"
              disabled={opcion.disponible === false ||
                (opcion.accion === "respaldo" && respaldando)}
              on:click={() => ejecutarOpcion(opcion)}
              class="flex w-full items-center gap-gutter-md rounded-md border-b border-outline-variant/70 px-2 py-3 text-left transition-colors enabled:hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-60 last:border-0"
            >
              <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <svelte:component this={opcion.icono} size={18} />
              </div>
              <div class="min-w-0 flex-1">
                <p class="inline-flex items-center gap-gutter-sm text-label-md font-label text-on-surface">
                  {#if opcion.accion === "respaldo" && respaldando}
                    Generando respaldo
                    <LoadingDots size="sm" decorative />
                  {:else}
                    {opcion.titulo}
                  {/if}
                </p>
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

  {#if data.esAdmin && panelActivo === "restaurar"}
    <article id="panel-restaurar" class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm mb-4">
      <div class="flex items-start gap-gutter-sm">
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-warning/10 text-warning">
          <AlertTriangle size={18} />
        </div>
        <div>
          <h3 class="font-serif text-title-lg text-primary">Restaurar respaldo</h3>
          <p class="text-body-sm text-muted-foreground">
            La restauración reemplaza los datos actuales por el contenido del respaldo.
            Se pierden los cambios posteriores a esa copia y las credenciales o sesiones
            pueden cambiar. La aplicación se detendrá y volverá a iniciar al aplicar el cambio.
          </p>
        </div>
      </div>

      {#if form?.intent === "restaurar" && form?.success}
        <div class="mt-4 rounded-md border border-success/40 bg-success/10 p-3">
          <p class="text-label-md font-label text-success">Restauración preparada</p>
          <p class="mt-1 text-body-sm text-on-surface">{form.message}</p>
          <ol class="mt-2 list-decimal space-y-1 pl-5 text-body-sm text-muted-foreground">
            <li>Cierre la ventana de la aplicación.</li>
            <li>Ejecute <span class="font-mono">restaurar.bat</span> en la carpeta del sistema.</li>
            <li>Escriba <span class="font-mono">RESTAURAR</span> cuando se solicite la confirmación.</li>
          </ol>
          {#if form.advertencias && form.advertencias.length > 0}
            <ul class="mt-2 list-disc space-y-1 pl-5 text-body-sm text-warning">
              {#each form.advertencias as advertencia}
                <li>{advertencia}</li>
              {/each}
            </ul>
          {/if}
        </div>
      {:else if form?.intent === "restaurar" && typeof form?.error === "string"}
        <div class="mt-4 rounded-md border border-error/40 bg-error/10 p-3">
          <p class="text-label-md font-label text-error">No se pudo preparar la restauración</p>
          <p class="mt-1 text-body-sm text-on-surface">{form.error}</p>
          {#if form.errores && form.errores.length > 0}
            <ul class="mt-2 list-disc space-y-1 pl-5 text-body-sm text-muted-foreground">
              {#each form.errores as detalle}
                <li>{detalle}</li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}

      {#if data.pendiente}
        <div class="mt-4 rounded-md border border-warning/40 bg-warning/10 p-3">
          <p class="text-label-md font-label text-warning">Hay una restauración pendiente</p>
          <p class="mt-1 text-body-sm text-on-surface">
            Archivo: <span class="font-mono">{data.pendiente.nombreOriginal}</span>
            ({formatoBytes(data.pendiente.bytes)}).
          </p>
          <p class="mt-1 text-body-sm text-muted-foreground">
            Cierre la aplicación y ejecute <span class="font-mono">restaurar.bat</span> para
            aplicarla. No se puede preparar otra restauración hasta completar o limpiar esta.
          </p>
        </div>
      {:else}
        <form
          method="POST"
          action="?/restaurar"
          enctype="multipart/form-data"
          class="mt-4 grid gap-gutter-md md:grid-cols-2"
          use:enhance={submitRestaurar}
        >
          <label class="flex flex-col gap-1 text-body-sm">
            <span class="text-label-md font-label text-on-surface">Respaldo guardado</span>
            <select
              name="respaldo"
              class="rounded-md border border-outline-variant bg-surface px-3 py-2 text-body-sm"
            >
              <option value="">Elegir un respaldo de la carpeta backups</option>
              {#each data.respaldos as respaldo}
                <option value={respaldo.nombre}>
                  {respaldo.nombre} ({formatoBytes(respaldo.bytes)})
                </option>
              {/each}
            </select>
            {#if data.respaldos.length === 0}
              <span class="text-body-sm text-muted-foreground">
                No hay respaldos guardados en la carpeta backups.
              </span>
            {/if}
          </label>

          <label class="flex flex-col gap-1 text-body-sm">
            <span class="text-label-md font-label text-on-surface">Subir un archivo .db</span>
            <input
              type="file"
              name="archivo"
              accept=".db,application/x-sqlite3,application/octet-stream"
              class="rounded-md border border-outline-variant bg-surface px-3 py-2 text-body-sm file:mr-3 file:rounded file:border-0 file:bg-primary-container file:px-2 file:py-1 file:text-label-sm file:text-primary"
            />
            <span class="text-body-sm text-muted-foreground">
              Máximo 128 MB. Si elige un archivo, tiene prioridad sobre la lista.
            </span>
          </label>

          <label class="flex items-start gap-2 text-body-sm md:col-span-2">
            <input type="checkbox" name="confirmar" value="si" class="mt-1" />
            <span class="text-on-surface">
              Confirmo que se reemplazará la base de datos y que la aplicación se detendrá
              para aplicar la restauración.
            </span>
          </label>

          <div class="md:col-span-2">
            <button
              type="submit"
              disabled={restaurando}
              class="inline-flex items-center justify-center gap-gutter-sm rounded-md bg-primary px-4 py-2 text-label-md font-label text-on-primary transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {#if restaurando}
                Preparando restauración
                <LoadingDots size="sm" label="Preparando restauración" />
              {:else}
                Preparar restauración
              {/if}
            </button>
          </div>
        </form>
      {/if}
    </article>
  {/if}

  {#if panelActivo === "password"}
    <article id="panel-password" class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm mb-4">
      <div class="flex items-start gap-gutter-sm">
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Lock size={18} />
        </div>
        <div>
          <h3 class="font-serif text-title-lg text-primary">Cambiar contraseña</h3>
          <p class="text-body-sm text-muted-foreground">
            Escriba su contraseña actual y defina una nueva. La sesión actual se mantiene activa.
          </p>
        </div>
      </div>

      <div class="mt-4">
        <PasswordForm
          formAction="?/password"
          enhanceHandler={submitPassword}
          submitting={submittingPassword}
          requireCurrentPassword
          errors={mensajesPassword}
          onCancel={() => (panelActivo = "")}
        />
      </div>
    </article>
  {/if}

  {#if panelActivo === "questions"}
    <article id="panel-questions" class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm mb-4">
      <div class="flex items-start gap-gutter-sm">
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <KeyRound size={18} />
        </div>
        <div>
          <h3 class="font-serif text-title-lg text-primary">Preguntas de seguridad</h3>
          <p class="text-body-sm text-muted-foreground">
            Seleccione tres preguntas y escriba sus respuestas. Las respuestas se guardan
            cifradas y reemplazan a las anteriores.
          </p>
        </div>
      </div>

      <div class="mt-4">
        <SecurityQuestionsForm
          formAction="?/questions"
          enhanceHandler={submitQuestions}
          submitting={submittingQuestions}
          questions={data.recoveryQuestion}
          initialQuestionIds={data.preguntasConfiguradas}
          errors={mensajesQuestions}
          submitLabel="Guardar preguntas"
          submittingLabel="Guardando"
          loadingLabel="Guardando preguntas de seguridad"
          onCancel={() => (panelActivo = "")}
        />
      </div>
    </article>
  {/if}

  {#if panelActivo === "session"}
    <article id="panel-session" class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm mb-4">
      <div class="flex items-start gap-gutter-sm">
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <ShieldCheck size={18} />
        </div>
        <div>
          <h3 class="font-serif text-title-lg text-primary">Políticas de sesión</h3>
          <p class="text-body-sm text-muted-foreground">
            Resumen de las reglas de acceso vigentes en el sistema.
          </p>
        </div>
      </div>

      <ul class="mt-4 list-disc space-y-2 pl-5 text-body-sm text-on-surface">
        <li>
          Duración de la sesión: {data.politicas.duracionSesionHoras} horas desde el inicio
          de sesión. Al expirar deberá iniciar sesión nuevamente.
        </li>
        <li>
          Bloqueo de cuenta: tras {data.politicas.maxIntentos} intentos fallidos consecutivos,
          la cuenta se bloquea temporalmente por {data.politicas.duracionBloqueoMinutos} minutos.
        </li>
        <li>
          Restablecimiento: un inicio de sesión correcto o la recuperación de contraseña
          reinician el contador de intentos fallidos.
        </li>
        <li>
          Cierre de sesión: use «Cerrar sesión» en la barra lateral para finalizar la sesión
          en este equipo.
        </li>
      </ul>

      <div class="mt-4 flex justify-end">
        <Button
          variant="destructive"
          type="button"
          on:click={() => (panelActivo = "")}
        >
          Cerrar
        </Button>
      </div>
    </article>
  {/if}

  {#if data.esAdmin}
    <p class="mt-4 text-body-sm text-muted-foreground">
      El respaldo descarga una copia consistente de la base de datos. La restauración se
      prepara desde aquí y se aplica con la aplicación detenida mediante restaurar.bat.
    </p>
  {/if}
</section>
