import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import writeXlsxFile from "write-excel-file/universal";
import type { Row, SheetData } from "write-excel-file/universal";
import type { CultorDetalle } from "$lib/types/cultor";
import { CULTOR_EXCEL_HEADERS, ESTATUS_LABELS, calcularEdad } from "./beneficios";
import type { ResumenGeneral } from "./resumen";
import {
  AGRUPACION_EXCEL_HEADERS,
  ROL_LABELS,
  type FichasAgrupacionesReporte,
} from "./agrupaciones";

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("es-VE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const DATE_FORMAT = new Intl.DateTimeFormat("es-VE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

function formatTimestamp(unixSeconds: number, formatter: Intl.DateTimeFormat): string {
  return formatter.format(new Date(unixSeconds * 1000));
}

function getNextY(doc: JsPdfWithAutoTable, fallbackY: number): number {
  const finalY = doc.lastAutoTable?.finalY;
  return typeof finalY === "number" ? finalY + 8 : fallbackY;
}

function addSectionTitle(doc: JsPdfWithAutoTable, title: string, y: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  let currentY = y;
  if (currentY > pageHeight - 36) {
    doc.addPage();
    currentY = 18;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(30, 27, 75);
  doc.text(title, 14, currentY);
  return currentY + 3;
}

/**
 * Genera el documento jsPDF del Resumen General institucional.
 */
export function generarResumenGeneralPdfDoc(resumen: ResumenGeneral): jsPDF {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "letter",
  }) as JsPdfWithAutoTable;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(30, 27, 75);
  doc.text("INCUDEF — Resumen General del Padrón Cultural", 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(90, 90, 105);
  doc.text(
    `Emitido el ${formatTimestamp(resumen.generadoEn, DATE_TIME_FORMAT)} · Oficina de Atención Ciudadana`,
    14,
    24
  );

  let y = addSectionTitle(doc, "1. Indicadores Consolidados", 33);
  autoTable(doc, {
    startY: y,
    head: [["Indicador", "Cantidad"]],
    body: [
      ["Total de cultores registrados", String(resumen.cultores.total)],
      ["Cultores activos", String(resumen.cultores.activos)],
      ["Cultores inactivos", String(resumen.cultores.inactivos)],
      ["Cultores fallecidos", String(resumen.cultores.fallecidos)],
      ["Agrupaciones culturales", String(resumen.agrupaciones.total)],
      ["Integrantes vinculados a agrupaciones", String(resumen.agrupaciones.totalIntegrantes)],
      ["Disciplinas artísticas registradas", String(resumen.totalDisciplinas)],
    ],
    theme: "grid",
    headStyles: { fillColor: [30, 27, 75], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: 35 },
    columnStyles: { 1: { halign: "right", cellWidth: 35 } },
    margin: { left: 14, right: 14 },
  });

  y = addSectionTitle(doc, "2. Distribución por Disciplina Artística", getNextY(doc, 95));
  autoTable(doc, {
    startY: y,
    head: [["Disciplina", "Cultores", "% del padrón"]],
    body:
      resumen.disciplinas.length > 0
        ? resumen.disciplinas.map((item) => [
            item.nombre,
            String(item.total),
            `${item.porcentaje}%`,
          ])
        : [["Sin disciplinas registradas", "0", "0%"]],
    theme: "striped",
    headStyles: { fillColor: [30, 27, 75], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: 35 },
    columnStyles: {
      1: { halign: "right", cellWidth: 28 },
      2: { halign: "right", cellWidth: 32 },
    },
    margin: { left: 14, right: 14 },
  });

  y = addSectionTitle(doc, "3. Distribución Territorial", getNextY(doc, 140));
  autoTable(doc, {
    startY: y,
    head: [["Estado", "Municipio", "Parroquia", "Cultores", "%"]],
    body:
      resumen.territorio.length > 0
        ? resumen.territorio.map((item) => [
            item.estado,
            item.municipio,
            item.parroquia,
            String(item.total),
            `${item.porcentaje}%`,
          ])
        : [["—", "—", "Sin registros", "0", "0%"]],
    theme: "striped",
    headStyles: { fillColor: [30, 27, 75], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: 35 },
    columnStyles: {
      3: { halign: "right", cellWidth: 24 },
      4: { halign: "right", cellWidth: 18 },
    },
    margin: { left: 14, right: 14 },
  });

  y = addSectionTitle(doc, "4. Agrupaciones Culturales", getNextY(doc, 190));
  autoTable(doc, {
    startY: y,
    head: [["Agrupación", "Disciplinas", "Integrantes", "Líderes"]],
    body:
      resumen.agrupaciones.lista.length > 0
        ? resumen.agrupaciones.lista.map((item) => [
            item.nombre,
            item.disciplinas.length > 0 ? item.disciplinas.join(", ") : "—",
            String(item.integrantes),
            item.lideres.length > 0 ? item.lideres.join(", ") : "Sin líder asignado",
          ])
        : [["Sin agrupaciones registradas", "—", "0", "—"]],
    theme: "striped",
    headStyles: { fillColor: [30, 27, 75], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: 35 },
    columnStyles: {
      2: { halign: "right", cellWidth: 26 },
    },
    margin: { left: 14, right: 14 },
  });

  return doc;
}

export function descargarResumenGeneralPdf(
  resumen: ResumenGeneral,
  fileName = `resumen-general-incudef-${new Date(resumen.generadoEn * 1000).toISOString().slice(0, 10)}.pdf`
): void {
  const doc = generarResumenGeneralPdfDoc(resumen);
  doc.save(fileName);
}

/**
 * Genera el documento jsPDF con una ficha por agrupación y sus integrantes (datos de contacto).
 */
export function generarFichasAgrupacionesPdfDoc(
  fichas: FichasAgrupacionesReporte
): jsPDF {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "letter",
  }) as JsPdfWithAutoTable;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(30, 27, 75);
  doc.text("INCUDEF — Fichas de Agrupaciones Culturales", 14, 16);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(90, 90, 105);
  doc.text(
    `Emitido el ${formatTimestamp(fichas.generadoEn, DATE_TIME_FORMAT)} · ${fichas.totalAgrupaciones} agrupaciones · ${fichas.totalIntegrantes} integrantes vinculados`,
    14,
    22
  );

  if (fichas.agrupaciones.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(35);
    doc.text("Sin agrupaciones culturales registradas.", 14, 32);
    return doc;
  }

  fichas.agrupaciones.forEach((agrupacion, indice) => {
    // Cada ficha arranca en una página nueva para mantener el documento legible.
    if (indice > 0) {
      doc.addPage();
    }

    let y = indice > 0 ? 18 : 32;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 27, 75);
    doc.text(`${indice + 1}. ${agrupacion.nombre}`, 14, y);
    y += 6;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 75);
    const descripcion = doc.splitTextToSize(
      agrupacion.descripcion || "Sin descripción registrada.",
      250
    );
    doc.text(descripcion, 14, y);
    y += descripcion.length * 4 + 2;

    const disciplinas =
      agrupacion.disciplinas.length > 0
        ? agrupacion.disciplinas.join(", ")
        : "Sin disciplinas asignadas";
    doc.text(`Disciplinas: ${disciplinas}`, 14, y);
    y += 4;
    doc.text(`Integrantes: ${agrupacion.integrantes}`, 14, y);
    y += 4;

    autoTable(doc, {
      startY: y,
      head: [
        [
          "Integrante",
          "Cédula",
          "Rol",
          "Teléfono",
          "Correo",
          "Dirección",
          "Ubicación",
          "Estatus",
        ],
      ],
      body:
        agrupacion.miembros.length > 0
          ? agrupacion.miembros.map((miembro) => [
              `${miembro.apellidos}, ${miembro.nombres}`,
              `${miembro.tipoCedula}-${miembro.cedula}`,
              ROL_LABELS[miembro.rol],
              miembro.telefono,
              miembro.email ?? "—",
              miembro.direccion,
              `${miembro.municipio}, ${miembro.parroquia}`,
              ESTATUS_LABELS[miembro.estadoCultor],
            ])
          : [["Sin integrantes registrados", "—", "—", "—", "—", "—", "—", "—"]],
      theme: "grid",
      headStyles: { fillColor: [30, 27, 75], textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 7.5, textColor: 35 },
      margin: { left: 14, right: 14 },
    });
  });

  return doc;
}

const EXCEL_COLUMN_WIDTHS = [
  8,  // ID
  13, // Tipo Cédula
  15, // Cédula
  22, // Nombres
  22, // Apellidos
  13, // Sexo
  8,  // Edad
  18, // Fecha de Nacimiento
  24, // Lugar de Nacimiento
  18, // Estado
  20, // Municipio
  20, // Parroquia
  32, // Dirección
  18, // Teléfono
  28, // Correo Electrónico
  20, // Carnet de la Patria
  28, // Disciplinas
  40, // Trayectoria
  40, // Observaciones y Protección Social
  13, // Estatus
  18, // Fecha de Registro
];

/**
 * Construye las filas y anchos para la hoja Excel completa de cultores.
 */
export function construirHojaCultoresBeneficios(cultores: CultorDetalle[]): {
  data: SheetData;
  columns: { width: number }[];
} {
  const headerRow: Row = CULTOR_EXCEL_HEADERS.map((title) => ({
    value: title,
    type: String,
    fontWeight: "bold",
    textColor: "#ffffff",
    backgroundColor: "#1e1b4b",
    align: "center",
    alignVertical: "center",
  }));

  const dataRows: Row[] = cultores.map((cultor) => [
    { value: cultor.id, type: Number },
    { value: cultor.tipoCedula, type: String },
    { value: cultor.cedula, type: String },
    { value: cultor.nombres, type: String },
    { value: cultor.apellidos, type: String },
    { value: cultor.sexo === "M" ? "Masculino" : "Femenino", type: String },
    { value: calcularEdad(cultor.fechaNacimiento), type: Number },
    { value: cultor.fechaNacimiento, type: String },
    { value: cultor.lugarNacimiento, type: String },
    { value: cultor.estado, type: String },
    { value: cultor.municipio, type: String },
    { value: cultor.parroquia, type: String },
    { value: cultor.direccion, type: String, wrap: true },
    { value: cultor.telefono, type: String },
    { value: cultor.email ?? "", type: String },
    { value: cultor.carnetPatria ?? "", type: String },
    { value: cultor.disciplinas.join(", "), type: String, wrap: true },
    { value: cultor.trayectoria, type: String, wrap: true },
    { value: cultor.observaciones ?? "", type: String, wrap: true },
    { value: ESTATUS_LABELS[cultor.estadoCultor] ?? cultor.estadoCultor, type: String },
    { value: formatTimestamp(cultor.createdAt, DATE_FORMAT), type: String },
  ]);

  return {
    data: [headerRow, ...dataRows],
    columns: EXCEL_COLUMN_WIDTHS.map((width) => ({ width })),
  };
}

export async function generarExcelCultoresBlob(cultores: CultorDetalle[]): Promise<Blob> {
  const { data, columns } = construirHojaCultoresBeneficios(cultores);
  return await writeXlsxFile(data, {
    columns,
    sheet: "Cultores",
    stickyRowsCount: 1,
  }).toBlob();
}

export async function descargarExcelCultores(
  cultores: CultorDetalle[],
  fileName = `registro-cultores-${new Date().toISOString().slice(0, 10)}.xlsx`
): Promise<void> {
  const blob = await generarExcelCultoresBlob(cultores);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const AGRUPACION_EXCEL_COLUMN_WIDTHS = [
  24, // Agrupación
  34, // Descripción
  24, // Disciplinas
  10, // Rol
  14, // Cédula
  20, // Nombres
  20, // Apellidos
  16, // Teléfono
  26, // Correo Electrónico
  32, // Dirección
  16, // Estado
  18, // Municipio
  18, // Parroquia
  12, // Estatus
];

/**
 * Construye las filas y anchos para la hoja Excel de agrupaciones con sus integrantes.
 * Cada integrante ocupa una fila; los datos de la agrupación se repiten para permitir filtros.
 */
export function construirHojaFichasAgrupaciones(fichas: FichasAgrupacionesReporte): {
  data: SheetData;
  columns: { width: number }[];
} {
  const headerRow: Row = AGRUPACION_EXCEL_HEADERS.map((title) => ({
    value: title,
    type: String,
    fontWeight: "bold",
    textColor: "#ffffff",
    backgroundColor: "#1e1b4b",
    align: "center",
    alignVertical: "center",
  }));

  const dataRows: Row[] = [];

  for (const agrupacion of fichas.agrupaciones) {
    const nombre = agrupacion.nombre;
    const descripcion = agrupacion.descripcion;
    const disciplinas =
      agrupacion.disciplinas.length > 0 ? agrupacion.disciplinas.join(", ") : "—";

    if (agrupacion.miembros.length === 0) {
      dataRows.push([
        { value: nombre, type: String },
        { value: descripcion, type: String, wrap: true },
        { value: disciplinas, type: String, wrap: true },
        { value: "—", type: String },
        { value: "—", type: String },
        { value: "Sin integrantes", type: String },
        { value: "—", type: String },
        { value: "—", type: String },
        { value: "—", type: String },
        { value: "—", type: String, wrap: true },
        { value: "—", type: String },
        { value: "—", type: String },
        { value: "—", type: String },
        { value: "—", type: String },
      ]);
      continue;
    }

    for (const miembro of agrupacion.miembros) {
      dataRows.push([
        { value: nombre, type: String },
        { value: descripcion, type: String, wrap: true },
        { value: disciplinas, type: String, wrap: true },
        { value: ROL_LABELS[miembro.rol], type: String },
        { value: `${miembro.tipoCedula}-${miembro.cedula}`, type: String },
        { value: miembro.nombres, type: String },
        { value: miembro.apellidos, type: String },
        { value: miembro.telefono, type: String },
        { value: miembro.email ?? "", type: String },
        { value: miembro.direccion, type: String, wrap: true },
        { value: miembro.estado, type: String },
        { value: miembro.municipio, type: String },
        { value: miembro.parroquia, type: String },
        { value: ESTATUS_LABELS[miembro.estadoCultor], type: String },
      ]);
    }
  }

  return {
    data: [headerRow, ...dataRows],
    columns: AGRUPACION_EXCEL_COLUMN_WIDTHS.map((width) => ({ width })),
  };
}
