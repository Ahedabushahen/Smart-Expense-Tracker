import { maxExcelRows, maxUploadBytes } from '../document-limits';

/** The problem is explained in the message, which is safe to show to the person. */
export class ExcelReadError extends Error {}

export interface ExcelText {
  /** One block per sheet: the sheet name, then one line per row with the header names attached. */
  text: string;
  /** How many data rows were read. */
  rows: number;
  /** True when the file had more rows than the limit and the rest was left out. */
  truncated: boolean;
}

/** A cell is cut to this length, so one huge cell cannot flood the text. */
const maxCellChars = 300;

/**
 * Reads an .xlsx file in the browser and turns it into text that can be searched.
 * The first row of each sheet is its header. Every other row becomes one line such as
 * "Date: 2026-03-15, Category: Food, Amount: 12.5", so the meaning of each number is kept.
 * The file is read here and never uploaded.
 */
export async function readExcel(file: File): Promise<ExcelText> {
  if (!/\.xlsx$/i.test(file.name)) {
    throw new ExcelReadError('Only .xlsx Excel files can be added. Older .xls files and other types are not supported.');
  }

  if (file.size > maxUploadBytes) {
    throw new ExcelReadError(`That file is too large. The limit is ${Math.round(maxUploadBytes / (1024 * 1024))} MB.`);
  }

  let sheets: { sheet: string; data: unknown[][] }[];
  try {
    const { default: readExcelFile } = await import('read-excel-file/universal-single-thread');
    sheets = (await readExcelFile(file)) as { sheet: string; data: unknown[][] }[];
  } catch {
    throw new ExcelReadError('That file could not be read as an Excel file. It may be damaged or password protected.');
  }

  const blocks: string[] = [];
  let rows = 0;
  let truncated = false;

  for (const { sheet, data } of sheets) {
    const [headerRow, ...dataRows] = data.filter((row) => row.some((cell) => cell !== null && cell !== undefined && cell !== ''));
    if (!headerRow) {
      continue;
    }

    const header = headerRow.map((cell, index) => cleanCell(cell) || `Column ${index + 1}`);
    const lines: string[] = [];

    for (const row of dataRows) {
      if (rows >= maxExcelRows) {
        truncated = true;
        break;
      }

      const parts = row.flatMap((cell, index) => {
        const value = cleanCell(cell);
        return value === '' ? [] : [`${header[index] ?? `Column ${index + 1}`}: ${value}`];
      });

      if (parts.length > 0) {
        lines.push(parts.join(', '));
        rows += 1;
      }
    }

    blocks.push([`Sheet: ${sheet}`, ...lines].join('\n'));
    if (truncated) {
      break;
    }
  }

  const text = blocks.join('\n\n');
  return {
    text: truncated ? `${text}\n\n(Only the first ${maxExcelRows} rows were read. The rest was left out.)` : text,
    rows,
    truncated,
  };
}

function cleanCell(cell: unknown): string {
  if (cell === null || cell === undefined) {
    return '';
  }

  const text =
    cell instanceof Date ? formatDate(cell) : typeof cell === 'string' ? cell : String(cell);

  return text.replace(/\s+/g, ' ').trim().slice(0, maxCellChars);
}

/** A date at midnight is shown as a plain date, anything else with its time. */
function formatDate(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const iso = date.toISOString();
  return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso;
}
