import writeXlsxFile from "write-excel-file/node";
import { construirHojaCultoresBeneficios, generarResumenGeneralPdfDoc } from "$lib/reportes/export";
import type { CultorDetalle } from "$lib/types/cultor";
import type { ResumenGeneral } from "$lib/reportes/resumen";

export async function generarExcelCultoresBuffer(cultores: CultorDetalle[]): Promise<Uint8Array> {
  const { data, columns } = construirHojaCultoresBeneficios(cultores);
  const output = await writeXlsxFile(data as any, {
    columns: columns as any,
    sheet: "Cultores",
    stickyRowsCount: 1,
  } as any);
  const buffer = await (output as any).toBuffer();
  return new Uint8Array(buffer);
}

export function generarResumenGeneralPdfBuffer(resumen: ResumenGeneral): ArrayBuffer {
  const doc = generarResumenGeneralPdfDoc(resumen);
  return doc.output("arraybuffer");
}
