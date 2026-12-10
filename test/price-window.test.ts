// rowsForPeriod must not change any number: with only the rows a period reads, the engine and the
// validator give the same answers as with the full price file.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseCsv } from '../src/csv.ts';
import { evaluate } from '../src/engine.ts';
import { candleAt, coverage, HOUR_MS, priceAt, rowsForPeriod, seriesFromRows } from '../src/prices.ts';
import { DEFAULT_ASSUMPTIONS } from '../src/types.ts';
import type { PriceBook, RunConfig } from '../src/types.ts';
import { validateTrades } from '../src/validate.ts';

const hour = (iso: string) => Date.parse(iso) / 1000;
const row = (iso: string, close: number) => [hour(iso), close, close, close, close, 1];

test('rowsForPeriod keeps the starting candle, the period and one candle after', () => {
  const rows = [
    row('2026-11-01T00:00:00Z', 1), row('2026-11-01T05:00:00Z', 2), row('2026-11-01T09:00:00Z', 3),
    row('2026-11-01T12:00:00Z', 4), row('2026-11-01T20:00:00Z', 5), row('2026-11-01T22:00:00Z', 6),
  ];
  const kept = rowsForPeriod(rows, Date.parse('2026-11-01T10:00:00Z'), Date.parse('2026-11-01T20:00:00Z'));
  assert.deepEqual(kept.map((item) => item[4]), [3, 4, 5]);
  // No candle an hour before the start: keep from the first one.
  assert.deepEqual(rowsForPeriod(rows, Date.parse('2026-11-01T00:30:00Z'), Date.parse('2026-11-01T06:00:00Z')).map((item) => item[4]), [1, 2, 3]);
  // No candle after the end: keep to the last one.
  assert.deepEqual(rowsForPeriod(rows, Date.parse('2026-11-01T21:00:00Z'), Date.parse('2026-11-02T00:00:00Z')).map((item) => item[4]), [5, 6]);
});

test('price lookups match the full file for every minute of many periods', () => {
  const rows = (JSON.parse(readFileSync('data/prices/NVDA.json', 'utf8')) as { rows: number[][] }).rows;
  const full = seriesFromRows('NVDA', rows);
  const span = { first: rows[0][0] * 1000, last: rows.at(-1)![0] * 1000 };
  for (let start = span.first - 2 * HOUR_MS; start < span.last + 2 * HOUR_MS; start += 37 * HOUR_MS + 600_000) {
    const end = start + 5 * 24 * HOUR_MS + 1_800_000;
    const part = seriesFromRows('NVDA', rowsForPeriod(rows, start, end));
    const covered = (series: typeof full, time: number) => { const range = coverage(series); return time >= range.first && time <= range.last; };
    for (let time = start; time <= end; time += 7 * 60_000) {
      assert.equal(priceAt(part, time), priceAt(full, time), `priceAt at ${new Date(time).toISOString()}`);
      assert.deepEqual(candleAt(part, time), candleAt(full, time), `candleAt at ${new Date(time).toISOString()}`);
      assert.equal(covered(part, time), covered(full, time), `coverage at ${new Date(time).toISOString()}`);
    }
  }
});

test('the invented sample gives the same result with windowed rows', () => {
  const config = JSON.parse(readFileSync('samples/sample-run.json', 'utf8')) as RunConfig;
  const parsed = parseCsv(readFileSync('samples/sample-trades.csv', 'utf8'));
  const assumptions = { ...DEFAULT_ASSUMPTIONS, ...config.assumptions };
  const run = (window: boolean) => {
    const book: PriceBook = new Map();
    for (const asset of ['META', 'NVDA', 'TSLA']) {
      const rows = (JSON.parse(readFileSync(`data/prices/${asset}.json`, 'utf8')) as { rows: number[][] }).rows;
      book.set(asset, seriesFromRows(asset, window ? rowsForPeriod(rows, Date.parse(config.period.start), Date.parse(config.period.end)) : rows));
    }
    const validation = validateTrades(parsed.headers, parsed.records, config, book, assumptions);
    return { problems: validation.problems, result: evaluate(config, validation.trades, book, assumptions) };
  };
  assert.deepEqual(run(true), run(false));
});
