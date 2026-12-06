<script lang="ts">
  import StadisticCards from "$lib/components/ui/StadisticCards.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import { alert } from "$lib/stores/alert.store";
  import {
    Drama,
    UserCheck,
    UsersRound,
    Palette,
    FileDown,
    MapPin,
    Clipboard,
  } from "lucide-svelte";
  import type { PageData } from "./$types";
  import type { EstadoCultor, CultorDetalle } from "$lib/types/cultor";
  import {
    MESES_ES,
    type FiltroBeneficios,
    type FiltroEstatusBeneficio,
    type PeriodoModo,
  } from "$lib/reportes/beneficios";

  export let data: PageData;

  const ahora = new Date();
  const numberFormat = new Intl.NumberFormat("es-VE");
  const fechaCorta = new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const fechaHoraFormat = new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const estatusLabels: Record<EstadoCultor, { label: string; classes: string }> = {
    activo: { label: "Activo", classes: "bg-success/10 text-success" },
    inactivo: { label: "Inactivo", classes: "bg-warning/10 text-warning" },
    fallecido: {
      label: "Fallecido",
      classes: "bg-on-surface-variant/10 text-on-surface-variant",
    },
  };

  let modoPeriodo: PeriodoModo = "ultimos";
  let ultimosMeses = 3;
  let mesSeleccionado = ahora.getMonth() + 1;
  let anioSeleccionado = ahora.getFullYear();
  let estatusFiltro: FiltroEstatusBeneficio = "activo";
  let exportandoExcel = false;
  let exportandoPdf = false;
  let cargandoPreview = false;
  let cultoresBeneficios: CultorDetalle[] = [];
  let totalBeneficios = 0;
  let etiquetaPeriodo = "Últimos 3 meses";
  let previewSeq = 0;

  $: aniosDisponibles = data.aniosDisponibles;
  $: resumen = data.resumen;

  $: filtroBeneficios = {
    modo: modoPeriodo,
    anio: anioSeleccionado,
    mes: mesSeleccionado,
    ultimosMeses,
    estatus: estatusFiltro,
  } satisfies FiltroBeneficios;

  $: estadisticas = [
    {
      title: "Cultores registrados",
      number: numberFormat.format(resumen.cultores.total),
      icon: Drama,
    },
    {
      title: "Estatus activo",
      number: numberFormat.format(resumen.cultores.activos),
      icon: UserCheck,
    },
    {
      title: "Agrupaciones",
      number: numberFormat.format(resumen.agrupaciones.total),
      icon: UsersRound,
    },
    {
      title: "Disciplinas artísticas",
      number: numberFormat.format(resumen.totalDisciplinas),
      icon: Palette,
    },
  ];

  function buildFiltroParams(filtro: FiltroBeneficios): URLSearchParams {
    const params = new URLSearchParams();
    params.set("modo", filtro.modo);
    params.set("anio", String(filtro.anio));
    params.set("mes", String(filtro.mes));
    params.set("ultimosMeses", String(filtro.ultimosMeses));
    params.set("estatus", filtro.estatus);
    return params;
  }

  function nombreArchivoDesdeDisposition(
    disposition: string | null,
    fallback: string,
  ): string {
    if (!disposition) return fallback;
    const match = disposition.match(/filename="([^"]+)"/i);
    return match?.[1] ?? fallback;
  }

  async function cargarPreview(filtro: FiltroBeneficios) {
    const seq = ++previewSeq;
    cargandoPreview = true;
    try {
      const params = buildFiltroParams(filtro);
      params.set("preview", "1");
      const res = await fetch(`/app/reportes/exportar/excel?${params.toString()}`, {
        headers: { Accept: "application/json" },
      });
      if (seq !== previewSeq) return;
      if (!res.ok) {
        totalBeneficios = 0;
        cultoresBeneficios = [];
        return;
      }
      const body = (await res.json()) as {
        count: number;
        limit?: number;
        etiqueta: string;
        cultores: CultorDetalle[];
      };
      if (seq !== previewSeq) return;
      totalBeneficios = Number.isFinite(body.count) ? body.count : 0;
      cultoresBeneficios = body.cultores ?? [];
      etiquetaPeriodo = body.etiqueta ?? etiquetaPeriodo;
    } catch {
      if (seq !== previewSeq) return;
      totalBeneficios = 0;
      cultoresBeneficios = [];
    } finally {
      if (seq === previewSeq) cargandoPreview = false;
    }
  }

  $: if (typeof window !== "undefined") {
    void cargarPreview(filtroBeneficios);
  }

  async function handleDescargarPdf() {
    if (exportandoPdf) return;
    exportandoPdf = true;
    try {
      const res = await fetch("/app/reportes/exportar/pdf");
      if (!res.ok) {
        let message = "No se pudo generar el PDF. Intente nuevamente.";
        try {
          const body = (await res.json()) as { message?: string };
          if (body?.message) message = body.message;
        } catch {
          // ignorar cuerpo no JSON
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = nombreArchivoDesdeDisposition(
        res.headers.get("Content-Disposition"),
        `resumen-general-incudef-${new Date(resumen.generadoEn * 1000).toISOString().slice(0, 10)}.pdf`,
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      alert.show({
        variant: "success",
        message: "Resumen general exportado en PDF correctamente.",
      });
    } catch (error) {
      alert.show({
        variant: "error",
        message:
          error instanceof Error && error.message
            ? error.message
            : "No se pudo generar el PDF. Intente nuevamente.",
      });
    } finally {
      exportandoPdf = false;
    }
  }

  async function handleDescargarExcel() {
    if (exportandoExcel || totalBeneficios === 0) return;
    exportandoExcel = true;
    try {
      const params = buildFiltroParams(filtroBeneficios);
      const res = await fetch(`/app/reportes/exportar/excel?${params.toString()}`);

      if (!res.ok) {
        let message = "No se pudo generar el archivo Excel. Intente nuevamente.";
        try {
          const body = (await res.json()) as { message?: string };
          if (body?.message) message = body.message;
        } catch {
          // ignorar cuerpo no JSON
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = nombreArchivoDesdeDisposition(
        res.headers.get("Content-Disposition"),
        `cultores-${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      const countHeader = res.headers.get("X-Export-Count");
      const count = countHeader ? Number.parseInt(countHeader, 10) : totalBeneficios;
      const total = Number.isFinite(count) ? count : totalBeneficios;

      alert.show({
        variant: "success",
        message: `Excel exportado con ${total} ${total === 1 ? "cultor" : "cultores"}.`,
      });
    } catch (error) {
      alert.show({
        variant: "error",
        message:
          error instanceof Error && error.message
            ? error.message
            : "No se pudo generar el archivo Excel. Intente nuevamente.",
      });
    } finally {
      exportandoExcel = false;
    }
  }
</script>

<section class="px-10 py-6 overflow-y-auto">
  <div class="flex flex-row flex-wrap items-center justify-between gap-gutter-sm">
    <div>
      <h2 class="text-primary capitalize text-4xl">Reportes institucionales</h2>
      <p class="font-sans font-light text-sm">
        Resumen general consolidado en PDF y registro completo de cultores en Excel.
      </p>
    </div>
    <div class="flex shrink-0 flex-wrap items-center gap-gutter-sm">
      <span class="text-body-sm text-muted-foreground">
        Corte: {fechaHoraFormat.format(new Date(resumen.generadoEn * 1000))}
      </span>
      <Button
        type="button"
        variant="primary"
        disabled={exportandoPdf}
        on:click={handleDescargarPdf}
      >
        <FileDown size={16} />
        {exportandoPdf ? "Generando PDF..." : "Exportar Resumen PDF"}
      </Button>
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

  <div class="flex flex-col gap-6">
    <article class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm">
      <div class="flex flex-col gap-gutter-sm border-b border-outline-variant pb-gutter-md lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div class="flex items-center gap-gutter-xs">
            <Clipboard size={18} class="text-primary" />
            <h3 class="font-serif text-headline-md text-primary">
              Registro de cultores (Excel)
            </h3>
          </div>
          <p class="text-body-sm text-muted-foreground">
            Filtra por mes o últimos meses para descargar en <code>.xlsx</code> la ficha completa (incluye dirección, trayectoria, carnet de la patria y observaciones).
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          disabled={exportandoExcel || totalBeneficios === 0}
          on:click={handleDescargarExcel}
        >
          <FileDown size={16} />
          {exportandoExcel ? "Generando Excel..." : "Exportar Excel (.xlsx)"}
        </Button>
      </div>

      <div class="mt-4 flex flex-wrap items-end gap-gutter-md">
        <div>
          <label for="reporte-modo-periodo" class="block text-label-sm font-label text-on-surface mb-1">
            Período
          </label>
          <select
            id="reporte-modo-periodo"
            class="field w-auto py-gutter-xs text-body-sm"
            bind:value={modoPeriodo}
          >
            <option value="ultimos">Últimos meses</option>
            <option value="mes">Mes y año específico</option>
            <option value="todos">Todo el padrón</option>
          </select>
        </div>

        {#if modoPeriodo === "ultimos"}
          <div>
            <label for="reporte-ultimos-meses" class="block text-label-sm font-label text-on-surface mb-1">
              Rango
            </label>
            <select
              id="reporte-ultimos-meses"
              class="field w-auto py-gutter-xs text-body-sm"
              bind:value={ultimosMeses}
            >
              <option value={1}>Último mes</option>
              <option value={3}>Últimos 3 meses</option>
              <option value={6}>Últimos 6 meses</option>
              <option value={12}>Últimos 12 meses</option>
            </select>
          </div>
        {:else if modoPeriodo === "mes"}
          <div>
            <label for="reporte-mes" class="block text-label-sm font-label text-on-surface mb-1">
              Mes
            </label>
            <select
              id="reporte-mes"
              class="field w-auto py-gutter-xs text-body-sm"
              bind:value={mesSeleccionado}
            >
              {#each MESES_ES as nombreMes, index}
                <option value={index + 1}>{nombreMes}</option>
              {/each}
            </select>
          </div>

          <div>
            <label for="reporte-anio" class="block text-label-sm font-label text-on-surface mb-1">
              Año
            </label>
            <select
              id="reporte-anio"
              class="field w-auto py-gutter-xs text-body-sm"
              bind:value={anioSeleccionado}
            >
              {#each aniosDisponibles as anio}
                <option value={anio}>{anio}</option>
              {/each}
            </select>
          </div>
        {/if}

        <div>
          <label for="reporte-estatus" class="block text-label-sm font-label text-on-surface mb-1">
            Estatus del cultor
          </label>
          <select
            id="reporte-estatus"
            class="field w-auto py-gutter-xs text-body-sm"
            bind:value={estatusFiltro}
          >
            <option value="activo">Solo activos</option>
            <option value="todos">Todos los estatus</option>
            <option value="inactivo">Inactivos</option>
            <option value="fallecido">Fallecidos</option>
          </select>
        </div>

        <p class="ml-auto text-body-sm text-muted-foreground">
          {numberFormat.format(totalBeneficios)}
          {totalBeneficios === 1 ? "cultor encontrado" : "cultores encontrados"}
          · {etiquetaPeriodo}{cargandoPreview ? " (actualizando...)" : ""}
        </p>
      </div>

      {#if totalBeneficios === 0}
        <div class="mt-4 rounded-md border border-outline-variant/70 bg-surface-container-low p-4 text-body-sm text-muted-foreground">
          No hay cultores registrados que coincidan con el período ({etiquetaPeriodo}) y estatus seleccionados.
        </div>
      {:else}
        {#if totalBeneficios > cultoresBeneficios.length}
          <p class="mt-3 text-body-sm text-muted-foreground">
            Mostrando los primeros {numberFormat.format(cultoresBeneficios.length)} de {numberFormat.format(totalBeneficios)} registros. La exportación Excel incluirá todos los cultores filtrados.
          </p>
        {/if}
        <div class="mt-4 overflow-x-auto rounded-md border border-outline-variant">
          <table class="w-full border-collapse text-left text-body-sm">
            <thead>
              <tr class="border-b border-outline-variant bg-surface text-label-sm uppercase tracking-wide text-on-surface-variant">
                <th class="px-3 py-2">Cultor</th>
                <th class="px-3 py-2">Cédula</th>
                <th class="px-3 py-2">Ubicación</th>
                <th class="px-3 py-2">Teléfono</th>
                <th class="px-3 py-2">Disciplinas</th>
                <th class="px-3 py-2">Estatus</th>
                <th class="px-3 py-2">Registrado</th>
              </tr>
            </thead>
            <tbody>
              {#each cultoresBeneficios as cultor}
                <tr class="border-b border-outline-variant/60 last:border-0">
                  <td class="px-3 py-2 font-medium text-on-surface">
                    {cultor.nombres} {cultor.apellidos}
                  </td>
                  <td class="px-3 py-2 font-mono tabular-nums text-on-surface">
                    {cultor.tipoCedula}-{cultor.cedula}
                  </td>
                  <td class="px-3 py-2 text-muted-foreground">
                    {cultor.municipio}, {cultor.parroquia}
                  </td>
                  <td class="px-3 py-2 tabular-nums text-on-surface">
                    {cultor.telefono}
                  </td>
                  <td class="px-3 py-2 text-on-surface">
                    {cultor.disciplinas.length > 0 ? cultor.disciplinas.join(", ") : "—"}
                  </td>
                  <td class="px-3 py-2">
                    <span class="rounded-full px-2 py-0.5 text-label-sm font-label {estatusLabels[cultor.estadoCultor].classes}">
                      {estatusLabels[cultor.estadoCultor].label}
                    </span>
                  </td>
                  <td class="px-3 py-2 tabular-nums text-muted-foreground">
                    {fechaCorta.format(new Date(cultor.createdAt * 1000))}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </article>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <article class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm">
        <div class="flex items-center gap-gutter-xs">
          <Palette size={18} class="text-primary" />
          <h3 class="font-serif text-headline-md text-primary">
            Resumen por disciplina artística
          </h3>
        </div>
        <p class="text-body-sm text-muted-foreground">
          Distribución del padrón cultural ({resumen.cultores.activos} activos, {resumen.cultores.inactivos} inactivos, {resumen.cultores.fallecidos} fallecidos).
        </p>

        <div class="mt-4 flex flex-col gap-gutter-md">
          {#each resumen.disciplinas as disciplina}
            <div>
              <div class="flex items-center justify-between text-body-sm">
                <span class="text-on-surface">{disciplina.nombre}</span>
                <span class="tabular-nums text-muted-foreground">
                  {numberFormat.format(disciplina.total)} ({disciplina.porcentaje}%)
                </span>
              </div>
              <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-primary/20">
                <div
                  class="h-full rounded-full bg-accent"
                  style:width={`${disciplina.porcentaje}%`}
                ></div>
              </div>
            </div>
          {:else}
            <p class="text-body-sm text-muted-foreground">
              No hay disciplinas registradas en el catálogo.
            </p>
          {/each}
        </div>
      </article>

      <article class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm">
        <div class="flex items-center gap-gutter-xs">
          <MapPin size={18} class="text-primary" />
          <h3 class="font-serif text-headline-md text-primary">
            Distribución territorial
          </h3>
        </div>
        <p class="text-body-sm text-muted-foreground">
          Cultores agrupados por estado, municipio y parroquia.
        </p>

        {#if resumen.territorio.length === 0}
          <p class="mt-4 text-body-sm text-muted-foreground">
            No hay registros territoriales para mostrar.
          </p>
        {:else}
          <div class="mt-4 overflow-x-auto rounded-md border border-outline-variant">
            <table class="w-full border-collapse text-left text-body-sm">
              <thead>
                <tr class="border-b border-outline-variant bg-surface text-label-sm uppercase tracking-wide text-on-surface-variant">
                  <th class="px-3 py-2">Estado</th>
                  <th class="px-3 py-2">Municipio</th>
                  <th class="px-3 py-2">Parroquia</th>
                  <th class="px-3 py-2 text-right">Cultores</th>
                </tr>
              </thead>
              <tbody>
                {#each resumen.territorio as item}
                  <tr class="border-b border-outline-variant/60 last:border-0">
                    <td class="px-3 py-2 text-on-surface">{item.estado}</td>
                    <td class="px-3 py-2 text-on-surface">{item.municipio}</td>
                    <td class="px-3 py-2 text-muted-foreground">{item.parroquia}</td>
                    <td class="px-3 py-2 text-right font-medium tabular-nums text-on-surface">
                      {numberFormat.format(item.total)} ({item.porcentaje}%)
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      </article>
    </div>

    <article class="rounded-lg border border-outline-variant bg-surface-container p-5 shadow-sm">
      <div class="flex items-center justify-between gap-gutter-sm">
        <div>
          <div class="flex items-center gap-gutter-xs">
            <UsersRound size={18} class="text-primary" />
            <h3 class="font-serif text-headline-md text-primary">
              Agrupaciones culturales
            </h3>
          </div>
          <p class="text-body-sm text-muted-foreground">
            {numberFormat.format(resumen.agrupaciones.total)} agrupaciones con {numberFormat.format(resumen.agrupaciones.totalIntegrantes)} integrantes vinculados.
          </p>
        </div>
      </div>

      {#if resumen.agrupaciones.lista.length === 0}
        <p class="mt-4 text-body-sm text-muted-foreground">
          No hay agrupaciones culturales registradas.
        </p>
      {:else}
        <div class="mt-4 overflow-x-auto rounded-md border border-outline-variant">
          <table class="w-full border-collapse text-left text-body-sm">
            <thead>
              <tr class="border-b border-outline-variant bg-surface text-label-sm uppercase tracking-wide text-on-surface-variant">
                <th class="px-3 py-2">Agrupación</th>
                <th class="px-3 py-2">Disciplinas</th>
                <th class="px-3 py-2 text-right">Integrantes</th>
                <th class="px-3 py-2">Líderes</th>
              </tr>
            </thead>
            <tbody>
              {#each resumen.agrupaciones.lista as agrupacion}
                <tr class="border-b border-outline-variant/60 last:border-0">
                  <td class="px-3 py-2 font-medium text-on-surface">{agrupacion.nombre}</td>
                  <td class="px-3 py-2 text-on-surface">
                    {agrupacion.disciplinas.length > 0 ? agrupacion.disciplinas.join(", ") : "—"}
                  </td>
                  <td class="px-3 py-2 text-right tabular-nums text-on-surface">
                    {numberFormat.format(agrupacion.integrantes)}
                  </td>
                  <td class="px-3 py-2 text-muted-foreground">
                    {agrupacion.lideres.length > 0 ? agrupacion.lideres.join(", ") : "Sin líder asignado"}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </article>
  </div>
</section>
