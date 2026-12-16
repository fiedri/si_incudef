<script lang="ts">
  import { goto } from "$app/navigation";
  import { Check } from "lucide-svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import PasswordForm from "$lib/components/configuracion/PasswordForm.svelte";
  import SecurityQuestionsForm from "$lib/components/configuracion/SecurityQuestionsForm.svelte";
  import { withNotifications } from "$lib/utils/enhance";

  export let form: { error?: Record<string, string[] | string> } | null = null;
  export let data: {
    recoveryQuestion: { id: number; pregunta: string; placeholder: string }[];
    passwordStepCompleted?: boolean;
  } = { recoveryQuestion: [] };

  // Si la contraseña ya se actualizó en esta sesión, retomamos en el paso de
  // las preguntas para no obligar a escribirla de nuevo tras un refresco.
  let stepCount = data.passwordStepCompleted ? 2 : 1;
  let submitting = false;

  const submitPassword = withNotifications(
    (value) => (submitting = value),
    () => async ({ result, update }) => {
      if (result.type === "success") {
        stepCount = 2;
      }

      await update({ reset: false, invalidateAll: false });
    },
    { error: false },
  );

  const submitQuestions = withNotifications(
    (value) => (submitting = value),
    () => async ({ result, update }) => {
      if (result.type === "success") {
        stepCount = 3;
      }

      await update({ reset: false, invalidateAll: false });
    },
    { error: false },
  );

  $: errorList = form?.error
    ? Object.values(form.error).flat().filter(Boolean)
    : [];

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
        <PasswordForm
          formAction="?/password"
          enhanceHandler={submitPassword}
          submitting={submitting}
          errors={errorList}
        />
      {:else if stepCount === 2}
        <SecurityQuestionsForm
          formAction="?/questionSegurity"
          enhanceHandler={submitQuestions}
          submitting={submitting}
          questions={data.recoveryQuestion}
          errors={errorList}
        />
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
