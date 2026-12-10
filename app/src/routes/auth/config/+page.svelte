<script lang="ts">
  import {
    Lock,
    Eye,
    EyeOff,
    Check,
    Circle,
    X,
    AlertCircle,
    HelpCircle,
    KeyRound,
  } from "lucide-svelte";
  import { enhance } from "$app/forms";
  import { goto } from "$app/navigation";
  import Button from "$lib/components/ui/Button.svelte";
  import { withSubmitting } from "$lib/utils/enhance";

  export let stepCount = 1;
  export let form: { error?: Record<string, string[] | string> } | null = null;
  export let data: {
    recoveryQuestion: { id: number; pregunta: string; placeholder: string }[];
  } = { recoveryQuestion: [] };

  let newPassword = "";
  let confirmPassword = "";
  let showNewPassword = false;
  let showConfirmPassword = false;
  let items = [
    { id: 1, questionId: "", answer: "", placeholder: "" },
    { id: 2, questionId: "", answer: "", placeholder: "" },
    { id: 3, questionId: "", answer: "", placeholder: ""},
  ];
  let submitting = false;

  const submitPassword = withSubmitting(
    (value) => (submitting = value),
    () => async ({ result, update }) => {
      await update({ reset: false, invalidateAll: false });

      if (result.type === "success") {
        newPassword = "";
        confirmPassword = "";
        stepCount = 2;
      }
    },
  );

  const submitQuestions = withSubmitting(
    (value) => (submitting = value),
    () => async ({ result, update }) => {
      await update({ reset: false, invalidateAll: false });

      if (result.type === "success") {
        stepCount = 3;
      }
    },
  );
  const steps: Record<number, { title: string; description: string }> = {
    1: {
      title: "Creación de contraseña",
      description:
        "La contraseña temporal era solo para el primer ingreso. Crea una nueva y confírmala para activar tu cuenta.",
    },
    2: {
      title: "Preguntas de seguridad",
      description:
        "Estas preguntas de seguridad servirán para recuperar tu cuenta o verificar tu identidad si olvidas tu contraseña.",
    },
    3: {
      title: "Configuración completada",
      description:
        "Tu contraseña y tus preguntas de seguridad quedaron guardadas. Ya puedes continuar.",
    },
  };

  // Validaciones reactivas en tiempo real (Svelte 4)
  $: hasMinLength = newPassword.length >= 8;
  $: hasMaxLength = newPassword.length <= 63;
  $: hasStartedTyping = newPassword.length > 0;
  $: passwordsMatch =
    newPassword === confirmPassword && confirmPassword.length > 0;
  $: selectedIds = items.map((item) => item.questionId).filter(Boolean);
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
        Paso {stepCount} de 3
      </p>
      <p>
        {steps[stepCount].description}
      </p>
    </div>

    <div
      class="overflow-y-auto px-gutter-lg sm:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg"
    >
      {#if stepCount === 1}
        {@const isValidForm = hasMinLength && hasMaxLength && passwordsMatch}
        <form
          class="flex flex-col gap-gutter-lg"
          method="POST"
          action="?/password"
          autocomplete="off"
          use:enhance={submitPassword}
        >
          <div class="flex flex-col gap-gutter-md">
            <!-- Nueva Contraseña -->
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
                  value={newPassword}
                  on:input={(e) => (newPassword = e.currentTarget.value)}
                  class="field pl-10 pr-10"
                  placeholder="••••••••"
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

            <!-- Confirmar Contraseña -->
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
                  value={confirmPassword}
                  on:input={(e) => (confirmPassword = e.currentTarget.value)}
                  class="field pl-10 pr-10"
                  placeholder="••••••••"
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

          <div class="flex flex-col gap-gutter-sm">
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
                    : hasStartedTyping || form?.error
                      ? 'text-error'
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
                    : hasStartedTyping
                      ? 'text-primary'
                      : 'text-muted-foreground'}"
                >
                  {#if hasMaxLength && hasStartedTyping}
                    <Check class="w-4 h-4 shrink-0" />
                  {:else if !hasMaxLength}
                    <X class="w-4 h-4 shrink-0" />
                  {:else}
                    <Circle class="w-3.5 h-3.5 shrink-0" />
                  {/if}
                  <span>Máximo 63 caracteres</span>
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
              {@const errorList = Object.values(form.error)
                .flat()
                .filter(Boolean)}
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
          </div>

          <div class="flex flex-row justify-end items-center">
            <button
              type="submit"
              class="btn-primary disabled:bg-muted-foreground"
              disabled={!isValidForm || submitting}
            >
              {submitting ? "Actualizando..." : "Actualizar contraseña"}
            </button>
          </div>
        </form>
      {:else if stepCount === 2}
        <form
          class="flex flex-col gap-gutter-lg"
          method="POST"
          action="?/questionSegurity"
          autocomplete="off"
          use:enhance={submitQuestions}
        >
          {#each items as item, index (item.id)}
            {@const selectedQuestion = data.recoveryQuestion.find(
              (question) => String(question.id) === String(item.questionId),
            )}
            <fieldset
              class="flex flex-col gap-gutter-md rounded-md bg-surface-container-low/60 border border-outline-variant/60 p-3"
            >
              <legend class="px-1 text-label-sm font-medium text-primary">
                Pregunta {index + 1}
              </legend>

              <div class="flex flex-col gap-gutter-xs">
                <label
                  for="question-{index + 1}"
                  class="block text-label-lg text-on-surface"
                >
                  Pregunta de seguridad
                </label>
                <div class="relative flex items-center w-full">
                  <span
                    class="absolute left-3 flex items-center pointer-events-none text-muted-foreground"
                  >
                    <HelpCircle class="w-5 h-5" />
                  </span>
                  <select
                    name="question-{index + 1}"
                    id="question-{index + 1}"
                    class="field pl-10 w-full"
                    bind:value={item.questionId}
                    required
                  >
                    <option value="" disabled selected>-- Selecciona</option>
                    {#each data.recoveryQuestion as recoveryQuestion}
                      {@const takenByOther =
                        selectedIds.includes(String(recoveryQuestion.id)) &&
                        String(item.questionId) !== String(recoveryQuestion.id)}
                      <option
                        value={recoveryQuestion.id}
                        disabled={takenByOther}
                      >
                        {recoveryQuestion.pregunta}
                      </option>
                    {/each}
                  </select>
                </div>
              </div>

              {#if item.questionId}
                <div class="flex flex-col gap-gutter-xs">
                  <label
                    for="answer-{index + 1}"
                    class="block text-label-lg text-on-surface"
                  >
                    Respuesta
                  </label>
                  <div class="relative flex items-center w-full">
                    <span
                      class="absolute left-3 flex items-center pointer-events-none text-muted-foreground"
                    >
                      <KeyRound class="w-5 h-5" />
                    </span>
                    <input
                      type="text"
                      name="answer-{index + 1}"
                      id="answer-{index + 1}"
                      autocomplete="off"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      class="field pl-10 w-full"
                      bind:value={item.answer}
                      placeholder={selectedQuestion?.placeholder ??
                        "Escribe tu respuesta"}
                      required
                    />
                  </div>
                </div>
              {/if}
            </fieldset>
          {/each}

          {#if form?.error}
            {@const errorList = Object.values(form.error)
              .flat()
              .filter(Boolean)}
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
              class="btn-primary disabled:bg-muted-foreground"
              disabled={submitting}
            >
              {submitting ? "Confirmando..." : "Confirmar"}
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
              Tu contraseña y tus preguntas de seguridad quedaron guardadas. Ya
              puedes continuar.
            </p>
          </div>
          <Button variant="primary" on:click={() => goto("/app")}>
            Continuar
          </Button>
        </div>
      {/if}
    </div>
  </div>
</div>
