<script lang="ts">
  import { enhance } from "$app/forms";
  import type { SubmitFunction } from "@sveltejs/kit";
  import {
    Lock,
    Eye,
    EyeOff,
    Check,
    Circle,
    X,
    AlertCircle,
  } from "lucide-svelte";
  import LoadingDots from "$lib/components/ui/LoadingDots.svelte";
  import Button from "$lib/components/ui/Button.svelte";

  export let formAction: string;
  export let enhanceHandler: SubmitFunction;
  export let submitting = false;
  export let requireCurrentPassword = false;
  export let errors: string[] = [];
  export let submitLabel = "Actualizar contraseña";
  export let submittingLabel = "Actualizando";
  export let loadingLabel = "Actualizando contraseña";
  export let onCancel: (() => void) | undefined = undefined;

  let currentPassword = "";
  let newPassword = "";
  let confirmPassword = "";
  let showCurrent = false;
  let showNew = false;
  let showConfirm = false;

  $: hasMinLength = newPassword.length >= 8;
  $: hasMaxLength = newPassword.length <= 64;
  $: hasStartedTyping = newPassword.length > 0;
  $: passwordsMatch =
    newPassword === confirmPassword && confirmPassword.length > 0;
  $: isValid =
    hasMinLength &&
    hasMaxLength &&
    passwordsMatch &&
    (!requireCurrentPassword || currentPassword.length > 0);
</script>

<form
  method="POST"
  action={formAction}
  autocomplete="off"
  class="flex flex-col gap-gutter-lg"
  use:enhance={enhanceHandler}
>
  <div class="flex flex-col gap-gutter-md">
    {#if requireCurrentPassword}
      <div>
        <label
          for="current-password"
          class="block text-label-lg text-on-surface mb-gutter-xs"
        >
          Contraseña actual
        </label>
        <div class="relative flex items-center w-full">
          <span
            class="absolute left-3 flex items-center pointer-events-none text-muted-foreground"
          >
            <Lock class="w-5 h-5" />
          </span>
          <input
            id="current-password"
            name="current-password"
            type={showCurrent ? "text" : "password"}
            autocomplete="current-password"
            value={currentPassword}
            on:input={(e) => (currentPassword = e.currentTarget.value)}
            class="field pl-10 pr-10"
            placeholder="••••••••"
            required
          />
          <button
            type="button"
            aria-label={showCurrent
              ? "Ocultar contraseña actual"
              : "Mostrar contraseña actual"}
            class="absolute right-3 flex items-center rounded-sm text-muted-foreground transition duration-150 ease-state hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
            on:click={() => (showCurrent = !showCurrent)}
          >
            {#if showCurrent}
              <EyeOff class="w-5 h-5" />
            {:else}
              <Eye class="w-5 h-5" />
            {/if}
          </button>
        </div>
      </div>
    {/if}

    <div>
      <label
        for="new-password"
        class="block text-label-lg text-on-surface mb-gutter-xs"
      >
        Nueva contraseña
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
          type={showNew ? "text" : "password"}
          autocomplete="new-password"
          value={newPassword}
          on:input={(e) => (newPassword = e.currentTarget.value)}
          class="field pl-10 pr-10"
          placeholder="••••••••"
          required
        />
        <button
          type="button"
          aria-label={showNew ? "Ocultar contraseña" : "Mostrar contraseña"}
          class="absolute right-3 flex items-center rounded-sm text-muted-foreground transition duration-150 ease-state hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
          on:click={() => (showNew = !showNew)}
        >
          {#if showNew}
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
        Confirmar contraseña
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
          type={showConfirm ? "text" : "password"}
          autocomplete="new-password"
          value={confirmPassword}
          on:input={(e) => (confirmPassword = e.currentTarget.value)}
          class="field pl-10 pr-10"
          placeholder="••••••••"
          required
        />
        <button
          type="button"
          aria-label={showConfirm
            ? "Ocultar confirmación de contraseña"
            : "Mostrar confirmación de contraseña"}
          class="absolute right-3 flex items-center rounded-sm text-muted-foreground transition duration-150 ease-state hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
          on:click={() => (showConfirm = !showConfirm)}
        >
          {#if showConfirm}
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
            : hasStartedTyping || errors.length > 0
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
  </div>

  <div class="flex flex-row flex-wrap justify-end items-center gap-gutter-sm">
    {#if onCancel}
      <Button variant="destructive" type="button" on:click={onCancel}>
        Cancelar
      </Button>
    {/if}
    <button
      type="submit"
      class="btn-primary gap-gutter-sm disabled:bg-muted-foreground"
      disabled={!isValid || submitting}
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
