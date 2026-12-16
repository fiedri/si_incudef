<script>
  import DialogWrapper from "./dialogWrapper.svelte";
  import { ui } from "$lib/stores/ui.store";
  import { enhance } from "$app/forms";
  import { withSubmitting } from "$lib/utils/enhance";
  import LoadingDots from "$lib/components/ui/LoadingDots.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  let isSubmitting = false;
  const submitLogout = withSubmitting(
    (value) => (isSubmitting = value),
    () => async ({ update }) => {
      ui.closeDialog();
      await update();
    },
  );
</script>

<DialogWrapper>
  <form
    action="/auth/logout"
    method="POST"
    autocomplete="off"
    use:enhance={submitLogout}
  >
    <div
      class="border-b border-outline-variant bg-surface-container-low px-gutter-lg py-gutter-md"
    >
      <h2 class="text-title-lg text-on-surface">Cerrar sesión</h2>
    </div>

    <div class="px-gutter-lg py-gutter-lg">
      <p class="text-body-md text-on-surface-variant">
        ¿Está seguro de que desea cerrar la sesión? Deberá volver a iniciarla
        para continuar.
      </p>
    </div>

    <div
      class="flex flex-col-reverse gap-gutter-sm border-t border-outline-variant bg-surface-container-low px-gutter-lg py-gutter-md sm:flex-row sm:justify-end"
    >
      <Button variant="destructive" type="button" on:click={() => ui.closeDialog()}>
        Cancelar
      </Button>

      <button
        type="submit"
        disabled={isSubmitting}
        class="inline-flex items-center justify-center rounded bg-error px-gutter-md py-gutter-sm text-label-lg text-white transition duration-150 ease-state hover:bg-error/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-container disabled:cursor-not-allowed disabled:opacity-60"
      >
        {#if isSubmitting}
          Cerrando
          <LoadingDots size="sm" className="ml-2" label="Cerrando sesión" />
        {:else}
          Cerrar sesión
        {/if}
      </button>
    </div>
  </form>
</DialogWrapper>
