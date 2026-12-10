// Generated from src/csv.ts by webapp/scripts/sync-engine.mjs. Do not edit.
// Minimal RFC 4180 CSV parser: quoted fields, escaped quotes (""), commas and
// line breaks inside quotes, CRLF or LF line endings. No dependency needed.

export interface CsvRecord {
  /** 1-based line number where the record starts. */
  line: number;
  values: Record<string, string>;
}

export interface ParsedCsv {
  headers: string[];
  records: CsvRecord[];
}

function splitRows(text: string): { line: number; fields: string[] }[] {
  const rows: { line: number; fields: string[] }[] = [];
  let fields: string[] = [];
  let field = '';
  let inQuotes = false;
  let line = 1;
  let rowStartLine = 1;

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === '\n') line++;
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      fields.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++;
      fields.push(field);
      rows.push({ line: rowStartLine, fields });
      fields = [];
      field = '';
      line++;
      rowStartLine = line;
    } else {
      field += char;
    }
  }
  if (field !== '' || fields.length > 0) {
    fields.push(field);
    rows.push({ line: rowStartLine, fields });
  }
  // Drop fully empty rows (blank lines).
  return rows.filter((row) => row.fields.some((value) => value.trim() !== ''));
}

export function parseCsv(text: string): ParsedCsv {
  // Strip a UTF-8 byte order mark that spreadsheet exports often add.
  const rows = splitRows(text.replace(/^﻿/, ''));
  if (rows.length === 0) return { headers: [], records: [] };
  const headers = rows[0].fields.map((header) => header.trim().toLowerCase());
  const records = rows.slice(1).map((row) => {
    const values: Record<string, string> = {};
    headers.forEach((header, column) => {
      values[header] = (row.fields[column] ?? '').trim();
    });
    return { line: row.line, values };
  });
  return { headers, records };
}
