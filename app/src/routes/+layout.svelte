<script lang="ts">
  import { navigating } from "$app/stores";
  import { onDestroy } from "svelte";
  import Alert from "$lib/components/ui/Alert.svelte";
  import LoadingScreen from "$lib/components/ui/LoadingScreen.svelte";
  import "./styles.css";

  let mostrandoNavegacion = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function sincronizarNavegacion(activa: boolean) {
    if (timer) clearTimeout(timer);
    if (activa) {
      // Retraso corto para no parpadear en navegaciones instantáneas.
      timer = setTimeout(() => {
        mostrandoNavegacion = true;
      }, 150);
    } else {
      mostrandoNavegacion = false;
    }
  }

  $: sincronizarNavegacion($navigating !== null);

  onDestroy(() => {
    if (timer) clearTimeout(timer);
  });
</script>

<div class="app">
  <slot />
</div>

{#if mostrandoNavegacion}
  <LoadingScreen label="Cargando" />
{/if}

<Alert />
