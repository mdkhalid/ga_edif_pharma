import type { ImportProductError, ScheduleClass } from '@medichain/shared-types';

/** Hard cap: one request must not become an unbounded write. */
export const MAX_IMPORT_ROWS = 500;

const REQUIRED_COLUMNS = ['name', 'schedule', 'price'] as const;
const SCHEDULES: readonly string[] = ['OTC', 'H', 'H1', 'X', 'NARCOTIC'];

export interface ParsedProductRow {
  readonly name: string;
  readonly schedule: ScheduleClass;
  readonly price: number;
  readonly strength?: string;
  readonly packSize?: number;
  readonly packUnit?: string;
  readonly hsnCode?: string;
  readonly gstRate?: number;
  readonly compositionKey?: string;
  readonly saltAliases?: string[];
}

export interface ParseProductsResult {
  readonly rows: readonly ParsedProductRow[];
  readonly errors: readonly ImportProductError[];
  readonly totalRows: number;
}

/**
 * Parses a product CSV.
 *
 * Header names are case-insensitive; only `name`, `schedule` and `price` are
 * required. Every problem is collected rather than thrown on the first one, so
 * one upload reports every line an operator has to fix instead of making them
 * re-upload once per typo.
 *
 * The parser is deliberately a pure function with no database access: the dry
 * run and the apply validate through exactly the same code, so the preview
 * cannot disagree with what would be written.
 */
export function parseProductCsv(csv: string): ParseProductsResult {
  // Keep each physical line number before filtering blanks, so an error points at
  // the line the operator sees in their file rather than at a filtered index.
  const lines = parseCsv(csv)
    .map((cells, index) => ({ cells, line: index + 1 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ''));
  const errors: ImportProductError[] = [];

  if (lines.length === 0) {
    return {
      rows: [],
      errors: [{ row: 0, field: 'csv', message: 'The file is empty.' }],
      totalRows: 0,
    };
  }

  const header = lines[0]!.cells.map((cell) => cell.trim().toLowerCase());
  const index = new Map(header.map((name, position) => [name, position]));
  const missing = REQUIRED_COLUMNS.filter((column) => !index.has(column));
  if (missing.length > 0) {
    return {
      rows: [],
      errors: [
        {
          row: 1,
          field: 'header',
          message: `Missing required column(s): ${missing.join(', ')}.`,
        },
      ],
      totalRows: 0,
    };
  }

  const dataLines = lines.slice(1);
  const totalRows = dataLines.length;
  if (totalRows > MAX_IMPORT_ROWS) {
    return {
      rows: [],
      errors: [
        {
          row: 0,
          field: 'csv',
          message: `At most ${MAX_IMPORT_ROWS} products per import; this file has ${totalRows}.`,
        },
      ],
      totalRows,
    };
  }

  const rows: ParsedProductRow[] = [];
  const seen = new Set<string>();

  dataLines.forEach(({ cells, line: row }) => {
    const value = (column: string): string => {
      // Headers are lowercased once, so every lookup must be too. Without this,
      // `gstRate`/`packSize`/`saltAliases` silently read as empty.
      const position = index.get(column.toLowerCase());
      return position === undefined ? '' : (cells[position] ?? '').trim();
    };

    const name = value('name');
    const schedule = value('schedule').toUpperCase();
    const priceRaw = value('price');
    let rowErrors = 0;

    if (name.length < 2 || name.length > 300) {
      errors.push({ row, field: 'name', message: 'Name must be 2–300 characters.' });
      rowErrors += 1;
    } else if (seen.has(name.toLowerCase())) {
      errors.push({ row, field: 'name', message: 'Duplicate name in this file.' });
      rowErrors += 1;
    }

    if (!SCHEDULES.includes(schedule)) {
      errors.push({
        row,
        field: 'schedule',
        message: 'Schedule must be one of OTC, H, H1, X, NARCOTIC.',
      });
      rowErrors += 1;
    }

    const price = Number(priceRaw);
    if (priceRaw === '' || !Number.isFinite(price) || price < 0) {
      errors.push({ row, field: 'price', message: 'Price must be a number ≥ 0.' });
      rowErrors += 1;
    }

    const gstRate = optionalNumber(value('gstRate'), row, 'gstRate', errors);
    const packSize = optionalNumber(value('packSize'), row, 'packSize', errors);
    if (gstRate.invalid) rowErrors += 1;
    if (packSize.invalid) rowErrors += 1;
    if (rowErrors > 0) return;

    seen.add(name.toLowerCase());
    rows.push({
      name,
      schedule: schedule as ScheduleClass,
      price,
      ...(value('strength') === '' ? {} : { strength: value('strength') }),
      ...(packSize.value === undefined ? {} : { packSize: packSize.value }),
      ...(value('packUnit') === '' ? {} : { packUnit: value('packUnit') }),
      ...(value('hsnCode') === '' ? {} : { hsnCode: value('hsnCode') }),
      ...(gstRate.value === undefined ? {} : { gstRate: gstRate.value }),
      ...(value('compositionKey') === ''
        ? {}
        : { compositionKey: value('compositionKey') }),
      ...(value('saltAliases') === ''
        ? {}
        : {
            saltAliases: value('saltAliases')
              .split('|')
              .map((alias) => alias.trim())
              .filter((alias) => alias !== ''),
          }),
    });
  });

  return { rows, errors, totalRows };
}

function optionalNumber(
  raw: string,
  row: number,
  field: string,
  errors: ImportProductError[],
): { value?: number; invalid: boolean } {
  if (raw === '') return { invalid: false };
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    errors.push({ row, field, message: `${field} must be a number ≥ 0.` });
    return { invalid: true };
  }
  return { value, invalid: false };
}

/**
 * Minimal RFC 4180 reader: quoted cells, doubled quotes and CRLF.
 *
 * A `split(',')` would corrupt any product name containing a comma — which is
 * common in pharma (`Paracetamol 500mg, strip of 10`) — so the one extra
 * function is worth its weight.
 */
function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let i = 0;

  while (i < text.length) {
    const char = text[i];

    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i += 1;
        continue;
      }
      cell += char;
      i += 1;
      continue;
    }

    if (char === '"') {
      quoted = true;
      i += 1;
      continue;
    }
    if (char === ',') {
      row.push(cell);
      cell = '';
      i += 1;
      continue;
    }
    if (char === '\r') {
      i += 1;
      continue;
    }
    if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
      continue;
    }
    cell += char;
    i += 1;
  }

  row.push(cell);
  rows.push(row);
  return rows;
}
