// Runs the Veris engine on the server. The calculation files are exact copies of src/*.ts
// (lib/engine, synced before every build and checked by a root test), so the app, the command line and the public sample
// page compute exactly the same numbers. The steps and the data hash match src/cli.ts and
// prototype/js/run.js runEvaluation() one for one.

import 'server-only';
import { parseCsv } from '@engine/csv.ts';
import { ENGINE_VERSION, evaluate, type EvaluationResult } from '@engine/engine.ts';
import { rowsForPeriod, seriesFromRows } from '@engine/prices.ts';
import { DEFAULT_ASSUMPTIONS, type PriceBook, type RowProblem, type RunConfig } from '@engine/types.ts';
import { validateTrades } from '@engine/validate.ts';

export { ENGINE_VERSION };
export type { EvaluationResult, RowProblem, RunConfig };

/** A failure the owner can fix (bad file, missing prices); its message is shown as is. */
export class EngineInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineInputError';
  }
}

export type PriceRows = number[][];

/** Where prices come from: the list of priced assets and each asset's hourly rows. */
export type PriceSource = {
  available: () => Promise<string[]>;
  rows: (asset: string) => Promise<PriceRows>;
};

export type EngineRun = {
  config: RunConfig;
  result: EvaluationResult;
  problems: RowProblem[];
  rowsInFile: number;
  dataHash: string;
};

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Same steps as src/cli.ts. Throws EngineInputError with a message meant for the owner. */
export async function runEngine(config: RunConfig, csvText: string, prices: PriceSource): Promise<EngineRun> {
  const assumptions = { ...DEFAULT_ASSUMPTIONS, ...config.assumptions };
  const parsed = parseCsv(csvText);
  if (parsed.records.length === 0) throw new EngineInputError('The trade file has no rows under the header.');

  const assets = new Set([
    ...config.benchmarkAssets,
    ...config.rules.allowedAssets,
    ...parsed.records.map((record) => record.values.asset ?? ''),
  ].map((asset) => asset.toUpperCase()).filter(Boolean));

  // Price hash: sha256 over (symbol + rows JSON) for each priced asset in sorted order, as in cli.ts.
  // Only the rows the period reads (rowsForPeriod), so prices added later don't change it.
  const available = new Set(await prices.available());
  const book: PriceBook = new Map();
  let priceText = '';
  for (const asset of [...assets].sort()) {
    if (!available.has(asset)) continue; // the validator lists trades in assets with no data
    const rows = rowsForPeriod(await prices.rows(asset), Date.parse(config.period.start), Date.parse(config.period.end));
    book.set(asset, seriesFromRows(asset, rows));
    priceText += asset + JSON.stringify(rows);
  }
  for (const asset of config.benchmarkAssets) {
    if (!book.has(asset.toUpperCase())) throw new EngineInputError(`There are no prices for benchmark asset ${asset}.`);
  }

  const validation = validateTrades(parsed.headers, parsed.records, config, book, assumptions);
  if (validation.missingColumns.length > 0) {
    throw new EngineInputError(`The trade file is missing required columns: ${validation.missingColumns.join(', ')}.`);
  }
  if (validation.trades.length === 0) {
    throw new EngineInputError('None of the rows could be used. Check the CSV format and the test period.');
  }

  const result = evaluate(config, validation.trades, book, assumptions);
  const priceHash = await sha256Hex(priceText);
  const dataHash = await sha256Hex(ENGINE_VERSION + JSON.stringify(config) + csvText + priceHash);
  return { config, result, problems: validation.problems, rowsInFile: parsed.records.length, dataHash };
}
