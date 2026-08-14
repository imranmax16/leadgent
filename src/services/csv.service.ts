export function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index] ?? "";
    const next = csv[index + 1] ?? "";
    if (character === '"' && quoted && next === '"') { field += '"'; index += 1; continue; }
    if (character === '"') { quoted = !quoted; continue; }
    if (character === "," && !quoted) { row.push(field.trim()); field = ""; continue; }
    if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && next === "\n") index += 1;
      row.push(field.trim());
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = []; field = ""; continue;
    }
    field += character;
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  row.push(field.trim());
  if (row.some((value) => value.length > 0)) rows.push(row);
  return rows;
}

export function domainsFromCsv(csv: string): string[] {
  const rows = parseCsvRows(csv);
  const header = rows.shift();
  if (!header) throw new Error("CSV must include a header row with a domain column.");
  const domainIndex = header.findIndex((column) => column.trim().toLowerCase() === "domain");
  if (domainIndex < 0) throw new Error("CSV must include a 'domain' column.");
  return rows.flatMap((row) => {
    const domain = row[domainIndex]?.trim();
    return domain ? [domain] : [];
  });
}
