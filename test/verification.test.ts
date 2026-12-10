// Seal verification: trades match the sealed record of their UTC hour, a bad file fails loudly,
// and the report only says "verified" when at least one trade matched and none mismatched.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../src/csv.ts';
import { evaluate } from '../src/engine.ts';
import { renderReport } from '../src/report.ts';
import { DEFAULT_ASSUMPTIONS } from '../src/types.ts';
import { validateTrades } from '../src/validate.ts';
import { parseVerification, summarizeVerification } from '../src/verification.ts';
import type { SealVerification } from '../src/verification.ts';
import { START, at, book, config, csv, flatSeries } from './fixtures.ts';

const hour = (hours: number) => String(START / 1000 + hours * 3600);

function setup(hours: Record<string, string>) {
  const prices = book(flatSeries('AAA', 10, 73));
  const runConfig = config();
  // t1 fills 20 minutes into hour 1, t2 exactly at the start of hour 5, t3 in hour 9.
  const parsed = parseCsv(csv([
    `t1,${new Date(START + 80 * 60_000).toISOString()},AAA,buy,10,10,0,USD,`,
    `t2,${at(5)},AAA,sell,5,10,0,USD,`,
    `t3,${at(9)},AAA,sell,5,10,0,USD,`,
  ]));
  const validation = validateTrades(parsed.headers, parsed.records, runConfig, prices, DEFAULT_ASSUMPTIONS);
  const result = evaluate(runConfig, validation.trades, prices, DEFAULT_ASSUMPTIONS);
  const file: SealVerification = parseVerification({ source: 'Test registry', chainId: 4663, registry: '0x1234567890abcdef1234567890abcdef12345678', subject: 'agent-1', hours });
  const summary = summarizeVerification(file, validation.trades);
  const html = renderReport({ config: runConfig, result, problems: validation.problems, rowsInFile: 3, dataHash: 'test', verification: summary });
  return { summary, html };
}

test('matches each trade to the sealed hour it filled in', () => {
  const { summary } = setup({ [hour(1)]: 'verified', [hour(5)]: 'not sealed' });
  assert.equal(summary.byTrade.get('t1'), 'verified');
  assert.equal(summary.byTrade.get('t2'), 'not sealed');
  assert.equal(summary.byTrade.get('t3'), 'not checked');
  assert.deepEqual([summary.verified, summary.notSealed, summary.mismatch, summary.notChecked, summary.total], [1, 1, 0, 1, 3]);
});

test('says verified where sealed only when trades matched and none mismatched', () => {
  const partly = setup({ [hour(1)]: 'verified', [hour(5)]: 'verified', [hour(9)]: 'not sealed' }).html;
  assert.match(partly, /Mode: verified where sealed\.<\/strong> 2 of 3 trades/);
  assert.match(partly, /1 trade falls in hours with no seal/);

  const changed = setup({ [hour(1)]: 'verified', [hour(5)]: 'mismatch' }).html;
  assert.match(changed, /Seal check failed\.<\/strong> 1 of 3 trades do not match/);
  assert.doesNotMatch(changed, /verified where sealed/);

  const none = setup({ [hour(30)]: 'verified' }).html;
  assert.match(none, /Mode: upload\.<\/strong> No trade falls in an hour sealed/);
});

test('rejects a malformed verification file', () => {
  const base = { source: 'x', chainId: 4663, registry: '0x0', subject: 'a' };
  assert.throws(() => parseVerification({ ...base, hours: { [hour(1)]: 'probably' } }), /unknown status/);
  assert.throws(() => parseVerification({ ...base, hours: { '1794823201': 'verified' } }), /whole UTC hour/);
  assert.throws(() => parseVerification({ hours: {} }), /needs source/);
});
