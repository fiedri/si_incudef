<script lang="ts">
  import Button from "$lib/components/ui/Button.svelte";
  import StadisticCards from "$lib/components/ui/StadisticCards.svelte";
  import Datatable from "$lib/components/ui/Datatable.svelte";
  import { enhance } from "$app/forms";
  import { invalidate } from "$app/navigation";
  import {
    UserRound,
    ShieldUser,
    X,
    User,
    Eye,
    EyeOff,
    Lock,
  } from "lucide-svelte";
  import { withNotifications } from "$lib/utils/enhance";
  import LoadingDots from "$lib/components/ui/LoadingDots.svelte";

  export let data;
  export let form;

  type UserRole = "operador" | "administrador";
  type EditingUser = {
    id: number;
    username: string;
    rol: UserRole;
    estado: boolean;
    intentosFallidos: number;
    bloqueadoHasta: number | null;
  };

  let tabla: any;
  let showPassword = false;
  let selectedRole: UserRole = "operador";
  let selectedEstado = true;
  let editingUser: EditingUser | null = null;
  let modalVisible = false;
  let submitting = false;
  let desbloqueando = false;
  let unlockForm: HTMLFormElement;

  const submitUser = withNotifications(
    (value) => (submitting = value),
    () => async ({ result, update }) => {
      await update({ invalidateAll: false });
      if (result.type === "success") {
        closeModal();
        await invalidate("app:users");
        tabla?.reload();
      }
    },
    { error: false },
  );

  const submitUnlock = withNotifications(
    (value) => (desbloqueando = value),
    () => async ({ result, update }) => {
      await update({ invalidateAll: false });
      if (result.type === "success") {
        closeModal();
        await invalidate("app:users");
        tabla?.reload();
      }
    },
    { error: false },
  );

  $: isEditing = Boolean(editingUser);
  $: adminCount = data.resumenUsuarios?.administradoresActivos ?? 0;
  $: bloqueadoEdicion = Boolean(
    editingUser &&
      editingUser.bloqueadoHasta !== null &&
      editingUser.bloqueadoHasta > Math.floor(Date.now() / 1000),
  );

  function getRowActions(row: Record<string, unknown>) {
    const isSelf = Number(row.id) === Number(data.user.id);
    const isLastAdmin =
      row.rol === "administrador" && row.estado === true && adminCount <= 1;
    if (!isSelf && !isLastAdmin) return {};

    return {
      edit: false,
      remove: false,
      reason: isSelf
        ? "No puede modificar su propio usuario"
        : "No puede modificar al último administrador",
    };
  }

  function openCreateModal() {
    editingUser = null;
    selectedRole = "operador";
    selectedEstado = true;
    modalVisible = true;
  }

  function openEditModal(row: Record<string, unknown>) {
    editingUser = {
      id: Number(row.id),
      username: String(row.usuario),
      rol: row.rol as UserRole,
      estado: Boolean(row.estado),
      intentosFallidos: Number(row.intentosFallidos ?? 0),
      bloqueadoHasta:
        row.bloqueadoHasta === null || row.bloqueadoHasta === undefined
          ? null
          : Number(row.bloqueadoHasta),
    };
    selectedRole = editingUser.rol;
    selectedEstado = editingUser.estado;
    modalVisible = true;
  }

  function closeModal() {
    modalVisible = false;
    editingUser = null;
  }

  function togglePassword() {
    showPassword = !showPassword;
  }

  $: estadisticas = [
    {
      title: "Total de usuarios",
      number: data.resumenUsuarios?.total ?? 0,
      icon: UserRound,
    },
    {
      title: "Administradores",
      number: data.resumenUsuarios?.administradores ?? 0,
      icon: ShieldUser,
    },
    {
      title: "Operadores",
      number: data.resumenUsuarios?.operadores ?? 0,
      icon: UserRound,
    },
  ];

  const roleInfo = {
    operador: {
      title: "Operador",
      summary:
        "Puede gestionar operaciones diarias y consultar registros, sin acceso a configuración del sistema.",
      permissions: [
        "Ver y crear registros operativos",
        "Editar datos asignados",
        "Sin acceso a usuarios ni ajustes",
      ],
    },
    administrador: {
      title: "Administrador",
      summary:
        "Control total sobre usuarios, roles, permisos y configuración general de la plataforma.",
      permissions: [
        "Crear, editar y desactivar usuarios",
        "Asignar roles",
        "Configurar ajustes del sistema",
      ],
    },
  };

  function escapeHtml(value: unknown) {
    return String(value).replace(/[&<>"']/g, (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!)
    );
  }

  const formatoFechaHora = new Intl.DateTimeFormat("es-VE", {
    dateStyle: "short",
    timeStyle: "short",
  });

  function formatearFechaHora(segundos: number): string {
    return formatoFechaHora.format(new Date(segundos * 1000));
  }

  const columnFormatters: Record<
    string,
    (value: unknown, row: Record<string, unknown>) => string
  > = {
    estado: (value) => {
      const active = Boolean(value);
      return `<span class="inline-flex items-center gap-gutter-xs text-label-md font-label ${active ? "text-success" : "text-error"}">
        <span class="h-2 w-2 rounded-full ${active ? "bg-success" : "bg-error"}"></span>
        ${active ? "Activo" : "Inactivo"}
      </span>`;
    },
    bloqueo: (_value, row) => {
      const bloqueadoHasta = Number(row.bloqueadoHasta ?? 0);
      const intentos = Number(row.intentosFallidos ?? 0);
      if (bloqueadoHasta > Math.floor(Date.now() / 1000)) {
        return `<span class="inline-flex items-center gap-gutter-xs text-label-md font-label text-error">
          <span class="h-2 w-2 rounded-full bg-error"></span>
          Bloqueado hasta ${escapeHtml(formatearFechaHora(bloqueadoHasta))}
        </span>`;
      }
      if (intentos > 0) {
        return `<span class="text-label-md font-label text-muted-foreground">${intentos} de 5 intentos</span>`;
      }
      return `<span class="text-muted-foreground">—</span>`;
    },
  };

  function desbloquear() {
    if (!editingUser || !unlockForm) return;
    const input = unlockForm.elements.namedItem("id");
    if (input instanceof HTMLInputElement) {
      input.value = String(editingUser.id);
      unlockForm.requestSubmit();
    }
  }

  async function onSaveSuccess() {
    await invalidate("app:users");
    tabla?.reload();
  }
</script>

<section class="px-10 py-6 overflow-y-auto">
  <div class="flex flex-row justify-between items-center">
    <div>
      <h2 class="text-primary capitalize text-4xl">
        Directorio de usuarios del sistema
      </h2>
      <p class="font-sans font-light text-sm">
        Control de acceso, roles y permisos.
      </p>
    </div>
  </div>
  <div class="my-3 mx-auto flex flex-row flex-wrap gap-10">
    {#each estadisticas as estadistica}
      <StadisticCards
        title={estadistica.title}
        number={estadistica.number}
        icon={estadistica.icon}
      />
    {/each}
  </div>
  <Datatable
    bind:this={tabla}
    serverSide={true}
    ajaxUrl="/app/users/datatable"
    title="Usuarios registrados"
    entityName="usuario"
    createLabel="Agregar usuario"
    keyField="id"
    columnLabels={{
      usuario: "Nombre de usuario",
      rol: "Rol",
      estado: "Estado",
      bloqueo: "Bloqueo",
    }}
    {columnFormatters}
    nonOrderableColumns={["bloqueo"]}
    onCreate={openCreateModal}
    onEdit={openEditModal}
    removeAction="remove"
    onRemoveSuccess={onSaveSuccess}
    getRowActions={getRowActions}
  />
</section>

{#if modalVisible}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-foreground/40"
  >
    <form
      method="POST"
      action={isEditing ? "?/update" : "?/save"}
      autocomplete="off"
      class="w-full max-w-lg rounded-lg max-h-[90vh] bg-surface-container overflow-y-hidden flex flex-col shadow-lg border border-primary/30 relative text-left"
      use:enhance={submitUser}
    >
      {#if editingUser}
        <input type="hidden" name="id" value={editingUser.id} />
      {/if}

      <div
        class="px-gutter-xl pt-gutter-lg pb-gutter-md flex flex-row justify-between items-start gap-gutter-sm bg-surface-container-low border-b border-outline-variant"
      >
        <div>
          <h2 class="font-serif text-headline-md text-primary capitalize">
            {isEditing ? "Editar usuario" : "Registrar nuevo usuario."}
          </h2>
          <p class="text-body-md text-muted-foreground">
            {isEditing
              ? "Actualice el rol y el estado del usuario."
              : "Asigna credenciales y roles."}
          </p>
        </div>
        <button
          type="button"
          aria-label="Cerrar modal"
          class="text-primary top-5"
          on:click={closeModal}
        >
          <X />
        </button>
      </div>

      <div class="overflow-y-auto">
        <div class="flex flex-col gap-gutter-md p-5">
          <div>
            <label
              for="username"
              class="block text-label-lg text-on-surface mb-gutter-xs"
            >
              Nombre de usuario
            </label>
            <div class="relative flex items-center w-full">
              <span
                class="absolute left-3 flex items-center pointer-events-none text-muted-foreground"
              >
                <User class="w-5 h-5" />
              </span>
              <input
                id="username"
                name="username"
                type="text"
                class="field pl-10 w-full"
                placeholder="username"
                value={editingUser ? editingUser.username : ""}
                readonly={isEditing}
                required
              />
            </div>
          </div>

          <fieldset class="flex flex-col gap-2">
            <legend class="text-label-lg text-on-surface mb-1">Rol:</legend>

            <label class="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                value="operador"
                name="role"
                checked={selectedRole === "operador"}
                on:change={() => (selectedRole = "operador")}
                required
              />
              <span>Operador</span>
            </label>

            <label class="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                value="administrador"
                name="role"
                checked={selectedRole === "administrador"}
                on:change={() => (selectedRole = "administrador")}
                required
              />
              <span>Administrador</span>
            </label>

            {#if roleInfo[selectedRole]}
              <div
                class="mt-2 p-3 rounded-md bg-surface-container-low border border-outline-variant text-body-sm"
              >
                <p class="font-medium text-on-surface">
                  Qué puede hacer el rol {roleInfo[selectedRole].title}:
                </p>
                <p class="text-muted-foreground mt-1">
                  {roleInfo[selectedRole].summary}
                </p>
                <ul
                  class="mt-2 space-y-1 text-xs text-on-surface/80 list-disc list-inside"
                >
                  {#each roleInfo[selectedRole].permissions as perm}
                    <li>{perm}</li>
                  {/each}
                </ul>
              </div>
            {/if}
          </fieldset>

          {#if isEditing}
            <fieldset class="flex flex-col gap-2">
              <legend class="text-label-lg text-on-surface mb-1">Estado:</legend>

              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  value="true"
                  name="estado"
                  checked={selectedEstado}
                  on:change={() => (selectedEstado = true)}
                />
                <span class="text-success">Activo</span>
              </label>

              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  value="false"
                  name="estado"
                  checked={!selectedEstado}
                  on:change={() => (selectedEstado = false)}
                />
                <span class="text-error">Inactivo</span>
              </label>
            </fieldset>
          {/if}

          {#if isEditing && editingUser && editingUser.intentosFallidos > 0}
            <div
              class="rounded-md border border-outline-variant bg-surface-container-low p-3 text-body-sm"
            >
              <p class="font-medium text-on-surface">Estado de acceso</p>
              {#if bloqueadoEdicion && editingUser.bloqueadoHasta !== null}
                <p class="mt-1 text-error">
                  Cuenta bloqueada hasta {formatearFechaHora(
                    editingUser.bloqueadoHasta
                  )} por {editingUser.intentosFallidos} intento(s) fallido(s).
                </p>
              {:else}
                <p class="mt-1 text-muted-foreground">
                  Intentos fallidos: {editingUser.intentosFallidos} de 5.
                </p>
              {/if}
              <div class="mt-3">
                <Button
                  type="button"
                  variant="primary"
                  on:click={desbloquear}
                  disabled={desbloqueando}
                >
                  {#if desbloqueando}
                    Desbloqueando
                    <LoadingDots size="sm" className="ml-2" label="Procesando" />
                  {:else if bloqueadoEdicion}
                    Desbloquear cuenta
                  {:else}
                    Restablecer intentos
                  {/if}
                </Button>
              </div>
            </div>
          {/if}

          {#if !isEditing}
            <fieldset class="flex flex-col gap-gutter-md">
              <label class="ml-1" for="password"
                >Establece una contraseña temporal:</label
              >
              <div class="relative flex items-center w-full">
                <span
                  class="absolute left-3 flex items-center pointer-events-none text-muted-foreground"
                >
                  <Lock class="w-5 h-5" />
                </span>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autocomplete="new-password"
                  class="field pl-10 pr-10"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword
                    ? "Ocultar contraseña"
                    : "Mostrar contraseña"}
                  class="absolute right-3 flex items-center rounded-sm text-muted-foreground transition duration-150 ease-state hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
                  on:click={togglePassword}
                >
                  {#if showPassword}
                    <EyeOff class="w-5 h-5" />
                  {:else}
                    <Eye class="w-5 h-5" />
                  {/if}
                </button>
              </div>
              <div
                class="p-3 rounded-md bg-surface-container-low border border-outline-variant text-body-sm"
              >
                <p class="font-medium text-on-surface">
                  Sobre la contraseña temporal:
                </p>
                <p class="text-muted-foreground mt-1">
                  Esta clave sirve únicamente para el primer acceso del usuario.
                  Al iniciar sesión por primera vez, el sistema le pedirá
                  obligatoriamente que cree su propia contraseña definitiva.
                </p>
              </div>
            </fieldset>
          {/if}

          {#if form?.error}
            {@const errorList = Object.values(form.error)
              .flat()
              .filter(Boolean)}
            {#if errorList.length > 0}
              <ul
                class="bg-error/30 p-2 pl-10 text-error text-sm rounded-md flex flex-col list-disc"
              >
                {#each errorList as message}
                  <li class="font-bold">{message}</li>
                {/each}
              </ul>
            {/if}
          {/if}

          <div class="block ml-auto">
            <Button variant="destructive" type="button" on:click={closeModal}
              >Cancelar</Button
            >
            <Button type="submit" disabled={submitting}>
              {#if submitting}
                Guardando
                <LoadingDots size="sm" className="ml-2" label="Guardando usuario" />
              {:else}
                Guardar
              {/if}
            </Button>
          </div>
        </div>
      </div>
    </form>

    <form
      bind:this={unlockForm}
      method="POST"
      action="?/desbloquear"
      autocomplete="off"
      class="hidden"
      use:enhance={submitUnlock}
    >
      <input type="hidden" name="id" />
    </form>
  </div>
{/if}
