<script lang="ts">
  import { cn } from "$lib/utils/cn";

  export let size: "sm" | "md" | "lg" = "md";
  export let label = "Cargando";
  /** Cuando es verdadero no anuncia nada a lectores de pantalla (el contenedor lo hace). */
  export let decorative = false;
  export let className = "";

  const sizes: Record<typeof size, string> = {
    sm: "dot-sm gap-1",
    md: "dot-md gap-1.5",
    lg: "dot-lg gap-2",
  };
</script>

<span
  class={cn("inline-flex items-center align-middle", sizes[size], className)}
  role={decorative ? undefined : "status"}
  aria-live={decorative ? undefined : "polite"}
  aria-label={decorative ? undefined : label}
  aria-hidden={decorative ? "true" : undefined}
>
  <span class="loading-dot rounded-full bg-current"></span>
  <span class="loading-dot rounded-full bg-current"></span>
  <span class="loading-dot rounded-full bg-current"></span>
</span>

<style>
  .loading-dot {
    display: block;
    animation: loading-dot 1s ease-in-out infinite;
  }

  .dot-sm .loading-dot {
    width: 4px;
    height: 4px;
    --dot-lift: 3px;
  }

  .dot-md .loading-dot {
    width: 6px;
    height: 6px;
    --dot-lift: 4px;
  }

  .dot-lg .loading-dot {
    width: 12px;
    height: 12px;
    --dot-lift: 8px;
  }

  .loading-dot:nth-child(2) {
    animation-delay: 0.16s;
  }

  .loading-dot:nth-child(3) {
    animation-delay: 0.32s;
  }

  @keyframes loading-dot {
    0%,
    80%,
    100% {
      transform: translateY(0);
      opacity: 0.35;
    }
    40% {
      transform: translateY(calc(-1 * var(--dot-lift, 4px)));
      opacity: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .loading-dot {
      animation: none;
      opacity: 0.7;
    }

    .loading-dot:nth-child(2) {
      opacity: 0.5;
    }

    .loading-dot:nth-child(3) {
      opacity: 0.35;
    }
  }
</style>
