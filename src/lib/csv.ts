/** Builds a CSV file that opens cleanly in Excel and Google Sheets. */
export type Cell = string | number | null | undefined;

export function csvCell(v: Cell): string {
  if (v == null) return "";
  const str = String(v);
  // Stop spreadsheet formula injection from text such as "=cmd" or "+1+1".
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** With a byte-order mark, so Excel reads Kiswahili and other accents correctly. */
export function toCsv(rows: Cell[][]): string {
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export function csvResponse(rows: Cell[][], file: string) {
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file.replace(/[^\w.-]+/g, "-")}"`,
      "Cache-Control": "no-store",
    },
  });
}
