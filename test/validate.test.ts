// Spec F4: invalid, duplicate or impossible rows are listed.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../src/csv.ts';
import { DEFAULT_ASSUMPTIONS } from '../src/types.ts';
import { validateTrades } from '../src/validate.ts';
import { at, book, config, csv, flatSeries } from './fixtures.ts';

const prices = book(flatSeries('AAA', 10, 72));

function validate(text: string) {
  const parsed = parseCsv(text);
  return validateTrades(parsed.headers, parsed.records, config(), prices, DEFAULT_ASSUMPTIONS);
}

test('reports missing columns', () => {
  const result = validate('trade_id,time,asset\nt1,2026-11-01T01:00:00Z,AAA');
  assert.deepEqual(result.missingColumns, ['side', 'quantity', 'price', 'fee', 'fee_currency']);
});

test('lists each kind of bad row with its line number', () => {
  const result = validate(csv([
    `t1,${at(1)},AAA,buy,10,10,0,USD,ok`, // line 2: fine
    `t1,${at(2)},AAA,buy,1,10,0,USD,dup`, // line 3: duplicate id
    `t3,2026-11-01 05:00,AAA,buy,1,10,0,USD,`, // line 4: no time zone
    `t4,${at(3)},ZZZ,buy,1,10,0,USD,`, // line 5: unknown asset
    `t5,${at(4)},AAA,sell,50,10,0,USD,`, // line 6: sells more than held
    `t6,${at(5)},AAA,buy,500,10,0,USD,`, // line 7: spends more than cash
    `t7,${at(6)},AAA,buy,1,10,0.01,ETH,`, // line 8: unsupported fee currency
    `t8,${at(7)},AAA,buy,1,13,0,USD,`, // line 9: price far outside the hour's range
    `t9,${at(8)},AAA,hold,1,10,0,USD,`, // line 10: bad side
  ]));
  const summary = result.problems.map((problem) => `${problem.line}:${problem.kind}`);
  assert.deepEqual(summary, [
    '3:duplicate', '4:invalid', '5:invalid', '6:impossible', '7:impossible', '8:invalid', '9:suspicious', '10:invalid',
  ]);
  // Suspicious rows stay in; rejected rows do not.
  assert.deepEqual(result.trades.map((trade) => trade.tradeId), ['t1', 't8']);
});

test('parses quoted reasons with commas, quotes and line breaks', () => {
  const result = validate(csv([`t1,${at(1)},AAA,buy,1,10,0,USD,"RSI low, ""strong"" bounce\nsecond line"`]));
  assert.equal(result.problems.length, 0);
  assert.equal(result.trades[0].reason, 'RSI low, "strong" bounce\nsecond line');
});
