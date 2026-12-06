<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import Button from "$lib/components/ui/Button.svelte";

  export let value = "";
  export let action = "?/addDiscipline";
  export let placeholder = "Agregar disciplina";
  export let ariaLabel = "Nueva disciplina";
  export let buttonLabel = "Agregar";

  const dispatch = createEventDispatcher<{ invalid: string }>();

  function handleClick(event: MouseEvent) {
    if (!value.trim()) {
      event.preventDefault();
      dispatch("invalid", "Escriba el nombre de la disciplina a agregar.");
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key !== "Enter") return;

    event.preventDefault();

    if (!value.trim()) {
      dispatch("invalid", "Escriba el nombre de la disciplina a agregar.");
      return;
    }

    const form = (event.currentTarget as HTMLInputElement).form;
    const submitter = form?.querySelector<HTMLButtonElement>(
      `button[formaction="${action}"]`
    );

    if (form && submitter) {
      form.requestSubmit(submitter);
    }
  }
</script>

<div class="flex flex-col gap-gutter-xs sm:flex-row sm:items-center">
  <input
    type="text"
    name="nuevaDisciplina"
    aria-label={ariaLabel}
    class="field w-full flex-1"
    {placeholder}
    bind:value
    on:keydown={handleKeydown}
  />
  <Button
    type="submit"
    formaction={action}
    formnovalidate
    variant="accent"
    className="whitespace-nowrap"
    on:click={handleClick}
  >
    {buttonLabel}
  </Button>
</div>
