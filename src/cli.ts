// Command line entry: CSV + run config + cached prices -> HTML report card and JSON result.
//
// Usage:
//   node src/cli.ts --config samples/sample-run.json --trades samples/sample-trades.csv --out out/sample
//   (optional) --notes path/to/coach-notes.txt
//   (optional) --verification path/to/verification.json   (seal check result; see src/verification.ts)
//
// Prices must already be cached in data/prices/ (see scripts/fetch-prices.ts).

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { parseCsv } from './csv.ts';
import { ENGINE_VERSION, evaluate } from './engine.ts';
import { rowsForPeriod, seriesFromRows } from './prices.ts';
import { renderReport } from './report.ts';
import { DEFAULT_ASSUMPTIONS } from './types.ts';
import type { PriceBook, RunConfig } from './types.ts';
import { validateTrades } from './validate.ts';
import { parseVerification, summarizeVerification } from './verification.ts';

const { values } = parseArgs({
  options: {
    config: { type: 'string' },
    trades: { type: 'string' },
    out: { type: 'string' },
    notes: { type: 'string' },
    verification: { type: 'string' },
  },
});
if (!values.config || !values.trades || !values.out) {
  console.error('Usage: node src/cli.ts --config <run.json> --trades <trades.csv> --out <path without extension> [--notes <notes.txt>] [--verification <verification.json>]');
  process.exit(1);
}

const config = JSON.parse(readFileSync(values.config, 'utf8')) as RunConfig;
const csvText = readFileSync(values.trades, 'utf8');
const notes = values.notes ? readFileSync(values.notes, 'utf8') : undefined;
const assumptions = { ...DEFAULT_ASSUMPTIONS, ...config.assumptions };
const parsed = parseCsv(csvText);

// Load cached prices for every asset the run can touch.
const assets = new Set<string>([
  ...config.benchmarkAssets,
  ...config.rules.allowedAssets,
  ...parsed.records.map((record) => record.values.asset ?? ''),
].map((asset) => asset.toUpperCase()).filter(Boolean));

const prices: PriceBook = new Map();
const priceHash = createHash('sha256');
for (const asset of [...assets].sort()) {
  const path = `data/prices/${asset}.json`;
  if (!existsSync(path)) continue; // the validator lists trades in assets with no data
  const file = JSON.parse(readFileSync(path, 'utf8')) as { rows: number[][] };
  // Only the rows the period reads, so prices added later don't change the hash.
  const rows = rowsForPeriod(file.rows, Date.parse(config.period.start), Date.parse(config.period.end));
  prices.set(asset, seriesFromRows(asset, rows));
  priceHash.update(asset).update(JSON.stringify(rows));
}
for (const asset of config.benchmarkAssets) {
  if (!prices.has(asset.toUpperCase())) throw new Error(`No cached prices for benchmark asset ${asset}; run scripts/fetch-prices.ts first`);
}

const validation = validateTrades(parsed.headers, parsed.records, config, prices, assumptions);
if (validation.missingColumns.length > 0) {
  console.error(`The CSV is missing required columns: ${validation.missingColumns.join(', ')}`);
  process.exit(1);
}

const result = evaluate(config, validation.trades, prices, assumptions);
const verificationText = values.verification ? readFileSync(values.verification, 'utf8') : '';
const verification = verificationText ? summarizeVerification(parseVerification(JSON.parse(verificationText)), validation.trades) : undefined;

// One hash over everything that decides the numbers.
const dataHash = createHash('sha256')
  .update(ENGINE_VERSION)
  .update(JSON.stringify(config))
  .update(csvText)
  .update(priceHash.digest('hex'))
  .update(verificationText)
  .digest('hex');

const html = renderReport({ config, result, problems: validation.problems, rowsInFile: parsed.records.length, dataHash, notes, verification });
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(`${values.out}.html`, html);
writeFileSync(`${values.out}.json`, JSON.stringify({ dataHash, problems: validation.problems, result }, null, 2) + '\n');

const breaches = result.compliance.breaches.length;
console.log(`${config.agentName} ${config.agentVersion}: ${result.performance.fills} trades, ${breaches} breaches, `
  + `${validation.problems.length} data problems, return ${(result.performance.returnPct * 100).toFixed(2)}% `
  + `vs holding the same share ${(result.benchmark.matchedReturnPct * 100).toFixed(2)}% (whole account ${(result.benchmark.returnPct * 100).toFixed(2)}%)`);
if (verification) console.log(`Seal check: ${verification.verified} of ${verification.total} trades verified, ${verification.notSealed} not sealed, ${verification.mismatch} mismatched, ${verification.notChecked} not checked`);
console.log(`Report: ${values.out}.html`);
