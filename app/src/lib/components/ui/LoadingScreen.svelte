<script lang="ts">
  import LoadingDots from "./LoadingDots.svelte";

  export let label = "Cargando";
  export let description = "";
</script>

<div
  role="status"
  aria-live="polite"
  aria-busy="true"
  class="fixed inset-0 z-[60] flex items-center justify-center bg-surface/85 p-gutter-md backdrop-blur-[2px]"
>
  <div
    class="flex flex-col items-center gap-gutter-md rounded-lg border border-outline-variant bg-surface-container px-gutter-xl py-gutter-lg shadow-lg"
  >
    <LoadingDots size="lg" decorative />
    <p class="text-body-md text-on-surface-variant">{label}</p>
    {#if description}
      <p class="text-body-sm text-muted-foreground">{description}</p>
    {/if}
  </div>
</div>
