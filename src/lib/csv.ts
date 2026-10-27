// Turns a value into a safe CSV cell.
export function csvCell(value: string | number): string {
  let text = typeof value === "number" ? String(value) : value;

  // Stops Excel from treating typed text as a formula.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = "'" + text;

  if (/[",\n\r]/.test(text)) text = '"' + text.replace(/"/g, '""') + '"';
  return text;
}

export function toCsv(rows: (string | number)[][]): string {
  // The first character makes Excel read the file as UTF-8, so names show correctly.
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// Money as a plain number in rupees, so Excel can add it up.
export function money(cents: number): number {
  return Number((cents / 100).toFixed(2));
}
