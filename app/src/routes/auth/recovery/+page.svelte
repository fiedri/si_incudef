<script lang="ts">
  import {
    User,
    Lock,
    Eye,
    EyeOff,
    Check,
    Circle,
    X,
    AlertCircle,
    KeyRound,
  } from "lucide-svelte";
  import { enhance } from "$app/forms";
  import { goto } from "$app/navigation";
  import Button from "$lib/components/ui/Button.svelte";
  import { withSubmitting } from "$lib/utils/enhance";
  import LoadingDots from "$lib/components/ui/LoadingDots.svelte";

  type Question = { id: number; pregunta: string; placeholder: string };
  type RecoveryForm = {
    error?: Record<string, string[] | string>;
    questions?: Question[];
    success?: boolean;
  };

  export let form: RecoveryForm | null = null;

  let stepCount = 1;
  let username = "";
  let questions: Question[] = [];
  let newPassword = "";
  let confirmPassword = "";
  let showNewPassword = false;
  let showConfirmPassword = false;
  let submitting = false;

  const submitIdentify = withSubmitting(
    (value) => (submitting = value),
    () => async ({ result, update }) => {
      await update({ reset: false, invalidateAll: false });

      if (result.type === "success") {
        const data = result.data;
        if (data && Array.isArray(data.questions)) {
          questions = data.questions;
          stepCount = 2;
        }
      }
    },
  );

  const submitVerify = withSubmitting(
    (value) => (submitting = value),
    () => async ({ result, update }) => {
      await update({ reset: false, invalidateAll: false });

      if (result.type === "success") {
        stepCount = 3;
      }
    },
  );

  const submitReset = withSubmitting(
    (value) => (submitting = value),
    () => async ({ result, update }) => {
      await update({ reset: false, invalidateAll: false });

      if (result.type === "success") {
        newPassword = "";
        confirmPassword = "";
        stepCount = 4;
      }
    },
  );

  const steps: Record<number, { title: string; description: string }> = {
    1: {
      title: "Recuperar Contraseña",
      description:
        "Ingresa tu nombre de usuario para verificar tu identidad mediante tus preguntas de seguridad.",
    },
    2: {
      title: "Verificación de seguridad",
      description: "Responde las preguntas que configuraste para tu cuenta.",
    },
    3: {
      title: "Crea una nueva contraseña",
      description:
        "Tu identidad ha sido verificada. Establece una clave segura para tu cuenta.",
    },
    4: {
      title: "Contraseña actualizada",
      description: "Ya puedes ingresar al panel con tu nueva contraseña.",
    },
  };

  $: hasMinLength = newPassword.length >= 8;
  $: hasMaxLength = newPassword.length <= 64;
  $: passwordsMatch =
    newPassword === confirmPassword && confirmPassword.length > 0;
  $: isValidForm = hasMinLength && hasMaxLength && passwordsMatch;

  function restart() {
    stepCount = 1;
    questions = [];
    username = "";
    newPassword = "";
    confirmPassword = "";
    showNewPassword = false;
    showConfirmPassword = false;
  }
</script>

<div class="flex flex-col items-center w-full">
  <div
    class="border border-primary/30 w-full max-w-xl rounded-lg flex flex-col bg-surface-container min-h-[50vh] max-h-[80vh] overflow-hidden shadow-[0_0_15px_rgba(0,0,0,0.15)] shadow-primary/30"
  >
    <div
      class="px-gutter-xl pt-gutter-lg pb-gutter-md flex flex-col items-start gap-gutter-sm bg-surface-container-low border-b border-outline-variant"
    >
      <h2 class="font-serif text-headline-md text-primary">
        {steps[stepCount].title}
      </h2>
      <p
        class="inline-flex w-fit items-center rounded-full bg-accent px-gutter-sm py-gutter-xs text-label-sm text-on-accent"
      >
        Paso {stepCount} de 4
      </p>
      <p class="text-body-md text-muted-foreground">
        {steps[stepCount].description}
      </p>
    </div>

    <div
      class="overflow-y-auto px-gutter-lg sm:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg"
    >
      {#if stepCount === 1}
        <form
          method="POST"
          action="?/identify"
          autocomplete="off"
          class="flex flex-col gap-gutter-lg"
          use:enhance={submitIdentify}
        >
          <div>
            <label
              for="username"
              class="block text-label-lg text-on-surface mb-gutter-xs"
            >
              Nombre de usuario
            </label>
            <div class="relative flex items-center w-full">
              <span
                class="absolute left-3 flex items-center pointer-events-none text-muted-foreground"
              >
                <User class="w-5 h-5" />
              </span>
              <input
                id="username"
                name="username"
                type="text"
                class="field pl-10 w-full"
                placeholder="username"
                bind:value={username}
                required
              />
            </div>
          </div>

          {#if form?.error}
            {@const errorList = Object.values(form.error).flat().filter(Boolean)}
            {#if errorList.length > 0}
              <div
                role="alert"
                class="bg-error/15 border border-error/40 p-3 text-error text-body-sm rounded-md animate-in fade-in slide-in-from-top-1 flex items-start gap-2.5"
              >
                <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
                <ul class="space-y-1">
                  {#each errorList as message}
                    <li class="font-medium">{message}</li>
                  {/each}
                </ul>
              </div>
            {/if}
          {/if}

          <div class="flex flex-row justify-end items-center">
            <button type="submit" class="btn-primary gap-gutter-sm disabled:bg-muted-foreground" disabled={submitting}>
              {#if submitting}
                Verificando
                <LoadingDots size="sm" label="Verificando usuario" />
              {:else}
                Continuar
              {/if}
            </button>
          </div>
        </form>
      {:else if stepCount === 2}
        <form
          method="POST"
          action="?/verify"
          autocomplete="off"
          class="flex flex-col gap-gutter-lg"
          use:enhance={submitVerify}
        >
          <input type="hidden" name="username" value={username} />

          {#each questions as question, index (question.id)}
            <fieldset
              class="flex flex-col gap-gutter-md rounded-md bg-surface-container-low/60 border border-outline-variant/60 p-3"
            >
              <legend class="px-1 text-label-sm font-medium text-primary">
                Pregunta {index + 1}
              </legend>
              <div class="flex flex-col gap-gutter-xs">
                <label
                  for="answer-{question.id}"
                  class="block text-label-lg text-on-surface"
                >
                  {question.pregunta}
                </label>
                <div class="relative flex items-center w-full">
                  <span
                    class="absolute left-3 flex items-center pointer-events-none text-muted-foreground"
                  >
                    <KeyRound class="w-5 h-5" />
                  </span>
                  <input
                    id="answer-{question.id}"
                    name="answer-{question.id}"
                    type="text"
                    class="field pl-10 w-full"
                    placeholder={question.placeholder || "Escribe tu respuesta"}
                    autocomplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    required
                  />
                </div>
              </div>
            </fieldset>
          {/each}

          {#if form?.error}
            {@const errorList = Object.values(form.error).flat().filter(Boolean)}
            {#if errorList.length > 0}
              <div
                role="alert"
                class="bg-error/15 border border-error/40 p-3 text-error text-body-sm rounded-md animate-in fade-in slide-in-from-top-1 flex items-start gap-2.5"
              >
                <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
                <ul class="space-y-1">
                  {#each errorList as message}
                    <li class="font-medium">{message}</li>
                  {/each}
                </ul>
              </div>
            {/if}
          {/if}

          <div class="flex flex-row justify-end items-center gap-gutter-md">
            <button
              type="button"
              class="rounded-sm text-label-lg text-muted-foreground underline decoration-outline underline-offset-2 transition duration-150 ease-state hover:text-primary hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
              on:click={restart}
            >
              Usar otro usuario
            </button>
            <button type="submit" class="btn-primary gap-gutter-sm disabled:bg-muted-foreground" disabled={submitting}>
              {#if submitting}
                Verificando
                <LoadingDots size="sm" label="Verificando respuestas" />
              {:else}
                Verificar respuestas
              {/if}
            </button>
          </div>
        </form>
      {:else if stepCount === 3}
        <form
          method="POST"
          action="?/reset"
          autocomplete="off"
          class="flex flex-col gap-gutter-lg"
          use:enhance={submitReset}
        >
          <div class="flex flex-col gap-gutter-md">
            <div>
              <label
                for="new-password"
                class="block text-label-lg text-on-surface mb-gutter-xs"
              >
                Nueva Contraseña
              </label>
              <div class="relative flex items-center w-full">
                <span
                  class="absolute left-3 flex items-center pointer-events-none text-muted-foreground"
                >
                  <Lock class="w-5 h-5" />
                </span>
                <input
                  id="new-password"
                  name="new-password"
                  type={showNewPassword ? "text" : "password"}
                  autocomplete="new-password"
                  class="field pl-10 pr-10 w-full"
                  placeholder="••••••••"
                  value={newPassword}
                  on:input={(event) => (newPassword = event.currentTarget.value)}
                  required
                />
                <button
                  type="button"
                  aria-label={showNewPassword
                    ? "Ocultar contraseña"
                    : "Mostrar contraseña"}
                  class="absolute right-3 flex items-center rounded-sm text-muted-foreground transition duration-150 ease-state hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
                  on:click={() => (showNewPassword = !showNewPassword)}
                >
                  {#if showNewPassword}
                    <EyeOff class="w-5 h-5" />
                  {:else}
                    <Eye class="w-5 h-5" />
                  {/if}
                </button>
              </div>
            </div>

            <div>
              <label
                for="confirm-password"
                class="block text-label-lg text-on-surface mb-gutter-xs"
              >
                Confirmar Contraseña
              </label>
              <div class="relative flex items-center w-full">
                <span
                  class="absolute left-3 flex items-center pointer-events-none text-muted-foreground"
                >
                  <Lock class="w-5 h-5" />
                </span>
                <input
                  id="confirm-password"
                  name="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  autocomplete="new-password"
                  class="field pl-10 pr-10 w-full"
                  placeholder="••••••••"
                  value={confirmPassword}
                  on:input={(event) =>
                    (confirmPassword = event.currentTarget.value)}
                  required
                />
                <button
                  type="button"
                  aria-label={showConfirmPassword
                    ? "Ocultar contraseña"
                    : "Mostrar contraseña"}
                  class="absolute right-3 flex items-center rounded-sm text-muted-foreground transition duration-150 ease-state hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
                  on:click={() => (showConfirmPassword = !showConfirmPassword)}
                >
                  {#if showConfirmPassword}
                    <EyeOff class="w-5 h-5" />
                  {:else}
                    <Eye class="w-5 h-5" />
                  {/if}
                </button>
              </div>
            </div>
          </div>

          <div
            class="rounded-md bg-surface-container-low/60 border border-outline-variant/60 p-3"
          >
            <p class="text-label-sm text-muted-foreground mb-2 font-medium">
              Requisitos de seguridad:
            </p>
            <ul class="space-y-1.5 text-body-sm">
              <li
                class="flex items-center gap-2 transition-colors duration-200 {hasMinLength
                  ? 'text-primary font-medium'
                  : 'text-muted-foreground'}"
              >
                {#if hasMinLength}
                  <Check class="w-4 h-4 shrink-0" />
                {:else}
                  <Circle class="w-3.5 h-3.5 shrink-0" />
                {/if}
                <span>Mínimo 8 caracteres ({newPassword.length}/8)</span>
              </li>
              <li
                class="flex items-center gap-2 transition-colors duration-200 {!hasMaxLength
                  ? 'text-error font-medium'
                  : 'text-muted-foreground'}"
              >
                {#if !hasMaxLength}
                  <X class="w-4 h-4 shrink-0" />
                {:else}
                  <Circle class="w-3.5 h-3.5 shrink-0" />
                {/if}
                <span>Máximo 64 caracteres</span>
              </li>
              <li
                class="flex items-center gap-2 transition-colors duration-200 {passwordsMatch
                  ? 'text-primary font-medium'
                  : confirmPassword.length > 0
                    ? 'text-error'
                    : 'text-muted-foreground'}"
              >
                {#if passwordsMatch}
                  <Check class="w-4 h-4 shrink-0" />
                {:else if confirmPassword.length > 0}
                  <X class="w-4 h-4 shrink-0" />
                {:else}
                  <Circle class="w-3.5 h-3.5 shrink-0" />
                {/if}
                <span>Las contraseñas coinciden</span>
              </li>
            </ul>
          </div>

          {#if form?.error}
            {@const errorList = Object.values(form.error).flat().filter(Boolean)}
            {#if errorList.length > 0}
              <div
                role="alert"
                class="bg-error/15 border border-error/40 p-3 text-error text-body-sm rounded-md animate-in fade-in slide-in-from-top-1 flex items-start gap-2.5"
              >
                <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
                <ul class="space-y-1">
                  {#each errorList as message}
                    <li class="font-medium">{message}</li>
                  {/each}
                </ul>
              </div>
            {/if}
          {/if}

          <div class="flex flex-row justify-end items-center">
            <button
              type="submit"
              class="btn-primary gap-gutter-sm disabled:bg-muted-foreground"
              disabled={!isValidForm || submitting}
            >
              {#if submitting}
                Actualizando
                <LoadingDots size="sm" label="Actualizando contraseña" />
              {:else}
                Actualizar contraseña
              {/if}
            </button>
          </div>
        </form>
      {:else}
        <div class="flex flex-col items-center gap-gutter-lg py-8 text-center">
          <div
            class="flex h-16 w-16 items-center justify-center rounded-full bg-success/15"
          >
            <Check class="w-8 h-8 text-success" />
          </div>
          <div class="flex flex-col gap-gutter-xs">
            <p class="font-serif text-title-lg text-primary">¡Todo listo!</p>
            <p class="text-body-md text-muted-foreground max-w-md">
              Tu contraseña ha sido actualizada. Ya puedes ingresar con tus nuevas
              credenciales.
            </p>
          </div>
          <Button variant="primary" on:click={() => goto("/auth/login")}>
            Ir a Iniciar Sesión
          </Button>
        </div>
      {/if}

      <div class="pt-gutter-md border-t border-outline-variant mt-auto">
        <a
          href="/auth/login"
          class="rounded-sm text-label-lg text-muted-foreground underline decoration-outline underline-offset-2 transition duration-150 ease-state hover:text-primary hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          &larr; Volver al inicio de sesión
        </a>
      </div>
    </div>
  </div>
  <p
    data-design-text-token="body-sm"
    class="text-body-sm text-muted-foreground mt-gutter-md text-center"
  >
    © {new Date().getFullYear()} Incudef · Acceso exclusivo para personal autorizado.
  </p>
</div>
