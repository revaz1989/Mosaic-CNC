import { stringify } from "csv-stringify/sync";
import { upsertExchangeRateSchema, type UpsertExchangeRateInput } from "@/lib/validation/accounting";

export interface ExchangeRateCsvRow {
  currencyCode: string;
  validOn: string;
  rateToGel: string;
  source: string;
}

export interface ExchangeRateImportRow extends UpsertExchangeRateInput {
  rowNumber: number;
}

export type ExchangeRateCsvParseResult =
  | { ok: true; rows: ExchangeRateImportRow[] }
  | { ok: false; errors: string[] };

const COLUMNS: { key: keyof ExchangeRateCsvRow; header: string }[] = [
  { key: "currencyCode", header: "currencyCode" },
  { key: "validOn", header: "validOn" },
  { key: "rateToGel", header: "rateToGel" },
  { key: "source", header: "source" },
];

const HEADER_ALIASES: ReadonlyMap<string, keyof ExchangeRateCsvRow> = new Map([
  ["currencycode", "currencyCode"],
  ["currency", "currencyCode"],
  ["code", "currencyCode"],
  ["validon", "validOn"],
  ["date", "validOn"],
  ["rate togel", "rateToGel"],
  ["ratetogel", "rateToGel"],
  ["rate", "rateToGel"],
  ["source", "source"],
] as const);

function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/[_-]+/g, " ");
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];
    if (char === '"' && quoted && next === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function normalizeCsvText(text: string) {
  return text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function exchangeRateTemplateCsv(): string {
  return stringify([], {
    header: true,
    columns: COLUMNS.map((column) => ({ key: column.key, header: column.header })),
    bom: true,
  });
}

export function exchangeRatesToCsv(rows: ExchangeRateCsvRow[]): string {
  return stringify(rows, {
    header: true,
    columns: COLUMNS.map((column) => ({ key: column.key, header: column.header })),
    bom: true,
  });
}

export function parseExchangeRatesCsv(text: string): ExchangeRateCsvParseResult {
  const lines = normalizeCsvText(text)
    .split("\n")
    .filter((line) => line.trim() !== "");
  if (lines.length === 0) {
    return { ok: false, errors: ["CSV is empty."] };
  }

  const rawHeaders = parseCsvLine(lines[0]);
  const headers = rawHeaders.map((header) => HEADER_ALIASES.get(normalizeHeader(header)));
  const required = ["currencyCode", "validOn", "rateToGel"] as const;
  const missing = required.filter((key) => !headers.includes(key));
  if (missing.length > 0) {
    return {
      ok: false,
      errors: [`Missing required column(s): ${missing.join(", ")}.`],
    };
  }

  const errors: string[] = [];
  const rows: ExchangeRateImportRow[] = [];
  const seen = new Set<string>();
  for (const [lineIndex, line] of lines.slice(1).entries()) {
    const rowNumber = lineIndex + 2;
    const cells = parseCsvLine(line);
    const record: Record<string, string> = {};
    for (const [index, key] of headers.entries()) {
      if (!key) continue;
      record[key] = cells[index] ?? "";
    }

    const parsed = upsertExchangeRateSchema.safeParse({
      currencyCode: record.currencyCode,
      validOn: record.validOn,
      rateToGel: record.rateToGel,
      source: record.source || undefined,
    });
    if (!parsed.success) {
      errors.push(`Row ${rowNumber}: invalid currency/date/rate.`);
      continue;
    }

    const validOnText = parsed.data.validOn.toISOString().slice(0, 10);
    const key = `${parsed.data.currencyCode.toUpperCase()}:${validOnText}`;
    if (seen.has(key)) {
      errors.push(`Row ${rowNumber}: duplicate rate for ${key}.`);
      continue;
    }
    seen.add(key);
    rows.push({ ...parsed.data, rowNumber });
  }

  if (errors.length > 0) return { ok: false, errors };
  if (rows.length === 0) {
    return { ok: false, errors: ["CSV has no data rows."] };
  }
  return { ok: true, rows };
}
