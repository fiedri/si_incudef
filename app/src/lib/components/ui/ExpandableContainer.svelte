<script lang="ts">
  import { onMount } from "svelte";
  import { Ellipsis } from "lucide-svelte";

  export let maxHeight = 320;
  export let expandLabel = "Mostrar todo";
  export let collapseLabel = "Mostrar menos";

  let expanded = false;
  let overflowing = false;
  let contentEl: HTMLDivElement;
  let observer: ResizeObserver | undefined;

  function measure() {
    if (!contentEl) return;
    const exceeds = contentEl.scrollHeight > maxHeight + 1;
    overflowing = exceeds;
    if (!exceeds && expanded) expanded = false;
  }

  onMount(() => {
    measure();
    observer = new ResizeObserver(measure);
    observer.observe(contentEl);
    return () => observer?.disconnect();
  });

  $: if (contentEl && maxHeight) measure();
</script>

<div class="relative">
  <div
    bind:this={contentEl}
    class={!expanded && overflowing ? "overflow-hidden" : ""}
    style={!expanded && overflowing ? `max-height: ${maxHeight}px;` : undefined}
  >
    <slot />
  </div>
</div>

{#if overflowing}
  <div class="mt-2 flex justify-center">
    <button
      type="button"
      aria-expanded={expanded}
      aria-label={expanded ? collapseLabel : expandLabel}
      title={expanded ? collapseLabel : expandLabel}
      on:click={() => (expanded = !expanded)}
      class="inline-flex h-8 w-16 items-center justify-center rounded-full border border-outline-variant bg-surface-container-low text-muted-foreground transition-colors hover:border-primary/40 hover:bg-surface-container hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <Ellipsis class="h-5 w-5" />
    </button>
  </div>
{/if}
