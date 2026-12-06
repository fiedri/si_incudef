export type DataTableQuery = {
  draw: number;
  start: number;
  length: number;
  search: string;
  orderColumn: string;
  orderDir: "asc" | "desc";
};

function toInt(value: string | null, fallback: number): number {
  if (value === null || value === "") return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseDataTableQuery(url: URL): DataTableQuery {
  const draw = Math.max(0, toInt(url.searchParams.get("draw"), 0));
  const start = Math.max(0, toInt(url.searchParams.get("start"), 0));
  const rawLength = toInt(url.searchParams.get("length"), 10);
  const length = Math.min(100, Math.max(1, rawLength));
  const search = (url.searchParams.get("search[value]") ?? "").trim();

  const orderColumnIndex = Math.max(
    0,
    toInt(url.searchParams.get("order[0][column]"), 0),
  );
  const rawDir = (url.searchParams.get("order[0][dir]") ?? "asc").toLowerCase();
  const orderDir: "asc" | "desc" = rawDir === "desc" ? "desc" : "asc";

  const nameKey = `columns[${orderColumnIndex}][name]`;
  const dataKey = `columns[${orderColumnIndex}][data]`;
  const orderColumn =
    (url.searchParams.get(nameKey) ?? url.searchParams.get(dataKey) ?? "").trim();

  return { draw, start, length, search, orderColumn, orderDir };
}

export function dataTableResponse<T>(
  query: Pick<DataTableQuery, "draw">,
  total: number,
  filtered: number,
  rows: T[],
) {
  return {
    body: {
      draw: query.draw,
      recordsTotal: total,
      recordsFiltered: filtered,
      data: rows,
    },
    init: {
      headers: {
        "Cache-Control": "no-store",
      },
    } as const,
  };
}
