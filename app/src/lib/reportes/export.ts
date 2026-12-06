import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import writeXlsxFile from "write-excel-file/universal";
import type { Row, SheetData } from "write-excel-file/universal";
import type { CultorDetalle, EstadoCultor } from "$lib/types/cultor";
import { CULTOR_EXCEL_HEADERS, calcularEdad } from "./beneficios";
import type { ResumenGeneral } from "./resumen";

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

const ESTATUS_LABELS: Record<EstadoCultor, string> = {
  activo: "Activo",
  inactivo: "Inactivo",
  fallecido: "Fallecido",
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
