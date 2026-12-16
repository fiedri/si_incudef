<script lang="ts">
  import { enhance } from "$app/forms";
  import type { SubmitFunction } from "@sveltejs/kit";
  import { HelpCircle, KeyRound, AlertCircle } from "lucide-svelte";
  import LoadingDots from "$lib/components/ui/LoadingDots.svelte";
  import Button from "$lib/components/ui/Button.svelte";

  type SecurityQuestion = {
    id: number;
    pregunta: string;
    placeholder: string;
  };

  export let formAction: string;
  export let enhanceHandler: SubmitFunction;
  export let submitting = false;
  export let questions: SecurityQuestion[] = [];
  export let initialQuestionIds: number[] = [];
  export let errors: string[] = [];
  export let submitLabel = "Confirmar";
  export let submittingLabel = "Confirmando";
  export let loadingLabel = "Guardando preguntas de seguridad";
  export let onCancel: (() => void) | undefined = undefined;

  let items = [1, 2, 3].map((position, index) => ({
    id: position,
    questionId:
      initialQuestionIds[index] !== undefined
        ? String(initialQuestionIds[index])
        : "",
    answer: "",
  }));

  $: selectedIds = items.map((item) => item.questionId).filter(Boolean);
</script>

<form
  method="POST"
  action={formAction}
  autocomplete="off"
  class="flex flex-col gap-gutter-lg"
  use:enhance={enhanceHandler}
>
  {#each items as item, index (item.id)}
    {@const selectedQuestion = questions.find(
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
            <option value="" disabled>-- Selecciona</option>
            {#each questions as recoveryQuestion}
              {@const takenByOther =
                selectedIds.includes(String(recoveryQuestion.id)) &&
                String(item.questionId) !== String(recoveryQuestion.id)}
              <option
                value={String(recoveryQuestion.id)}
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

  {#if errors.length > 0}
    <div
      role="alert"
      class="bg-error/15 border border-error/40 p-3 text-error text-body-sm rounded-md animate-in fade-in slide-in-from-top-1 flex items-start gap-2.5"
    >
      <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
      <ul class="space-y-1">
        {#each errors as message}
          <li class="font-medium">{message}</li>
        {/each}
      </ul>
    </div>
  {/if}

  <div class="flex flex-row flex-wrap justify-end items-center gap-gutter-sm">
    {#if onCancel}
      <Button variant="destructive" type="button" on:click={onCancel}>
        Cancelar
      </Button>
    {/if}
    <button
      type="submit"
      class="btn-primary gap-gutter-sm disabled:bg-muted-foreground"
      disabled={submitting}
    >
      {#if submitting}
        {submittingLabel}
        <LoadingDots size="sm" label={loadingLabel} />
      {:else}
        {submitLabel}
      {/if}
    </button>
  </div>
</form>
