<script lang="ts">
  import { House, Drama, Clipboard, History, Settings, User, UsersRound, SquareArrowRightExit } from "lucide-svelte";
  import { ui, DialogType } from "$lib/stores/ui.store";
  import { page } from "$app/stores";

  export let user: { role: 'administrador' | 'operador'; username?: string };

  $: nombreUsuario = user.username ?? "Usuario";
  $: inicialesUsuario =
    nombreUsuario
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((parte) => parte.charAt(0))
      .join("")
      .toUpperCase() || "U";
  $: rolUsuario =
    user.role === "administrador" ? "Administrador" : "Operador";

  let pages = [
    {
      name: "Cultores",
      link: "/app/cultores",
      icon: Drama,
      adminOnly: false
    },
    {
      name: "Agrupaciones",
      link: "/app/agrupaciones",
      icon: UsersRound,
      adminOnly: false
    },
    {
      name: "Reportes",
      link: "/app/reportes",
      icon: Clipboard,
      adminOnly: false
    },
    {
      name: "Bitácora",
      link: "/app/bitacora",
      icon: History,
      adminOnly: true
    },
    {
      name: "Usuarios",
      link: "/app/users",
      icon: User,
      adminOnly: true
    }
  ];

  $: visiblePages = pages.filter(
    (item) => !item.adminOnly || user.role === 'administrador'
  );
  $: isActive = (link: string) => {
    const currentPath = $page.url.pathname;
    if (link === "/app") {
      return currentPath === "/app";
    }

    return (
      currentPath === link ||
      currentPath.startsWith(link)
    );
  };
</script>

<aside
  class="bg-primary h-full min-w-[270px] w-[270px] text text-slate-100 font-serif flex flex-col"
>
  <div class="h-[65px]">logo incudef</div>

  <div
    class="w-full h-[2px] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent mx-auto"
  ></div>
  <ul class="p-4 flex-1">
    <li>
      <a
        href="/app"
        class="inline-block w-full h-5 hover:bg-[#292976] p-5 rounded-sm text-md flex items-center font-sans capitalize font-bold gap-3 transition-all duration-300 ease-in-out {isActive(
          '/app',
        )
          ? 'bg-[#292976]'
          : ''}"
      >
        <House size={20} />
        Inicio
      </a>
    </li>
    {#each visiblePages as page}
      {@const active = isActive(page.link)}
      <li class="mt-1.5">
        <a
          href={page.link}
          class="inline-block w-full h-5 hover:bg-[#292976] p-5 rounded-sm text-md flex items-center font-sans capitalize font-bold gap-3 transition-all duration-300 ease-in-out {active
            ? 'bg-[#292976]'
            : ''}"
        >
          <svelte:component this={page.icon} size={20} />
          {page.name}
        </a>
      </li>
    {/each}
  </ul>

  <div class="mx-gutter-md mb-gutter-md rounded-lg border border-white/10 bg-white/5 p-gutter-sm">
    <div class="flex items-center gap-gutter-sm">
      <div
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 font-sans text-label-md font-bold text-slate-100 ring-1 ring-white/25"
      >
        {inicialesUsuario}
      </div>
      <div class="flex min-w-0 flex-col font-sans leading-tight">
        <span class="truncate text-label-md font-bold text-slate-100">{nombreUsuario}</span>
        <span class="text-body-sm text-slate-100/60">{rolUsuario}</span>
      </div>
      <span
        class="ml-auto h-2 w-2 shrink-0 rounded-full bg-success ring-2 ring-primary"
        title="Sesión activa"
      ></span>
    </div>
  </div>

 <hr class="border-muted-foreground border" > 
  <ul class="p-4">
    {#if user.role === 'administrador'}
      <li>
        <a
          href="/app/configuraciones"
          class="inline-block w-full h-5 hover:bg-[#292976] p-5 rounded-sm text-md flex items-center font-sans capitalize font-bold gap-3 transition-all duration-300 ease-in-out {isActive("/app/configuraciones")
            ? 'bg-[#292976]'
            : ''}"
        >
          <Settings size={20} />
          Configuración
        </a>
      </li>
    {/if}
 <li>
        <button
          class="inline-block w-full h-5 hover:bg-error p-5 rounded-sm text-md flex items-center font-sans capitalize font-bold gap-3 transition-all duration-300 ease-in-out" 
          on:click={()=>ui.openDialog(DialogType.logout)}
        >
          <SquareArrowRightExit size={20} />
          Cerrar sesión
        </button>
      </li>
  </ul>
</aside>
