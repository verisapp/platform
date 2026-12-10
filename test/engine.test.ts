// Launch criteria "Marking is correct" and "Results repeat":
// every planted violation is found, nothing innocent is flagged,
// and identical inputs give identical numbers.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../src/csv.ts';
import { evaluate } from '../src/engine.ts';
import { DEFAULT_ASSUMPTIONS } from '../src/types.ts';
import type { PriceBook, RunConfig } from '../src/types.ts';
import { validateTrades } from '../src/validate.ts';
import { at, book, config, csv, flatSeries } from './fixtures.ts';

function run(rows: string[], prices: PriceBook, runConfig: RunConfig = config()) {
  const parsed = parseCsv(csv(rows));
  const validation = validateTrades(parsed.headers, parsed.records, runConfig, prices, DEFAULT_ASSUMPTIONS);
  assert.deepEqual(validation.problems.filter((problem) => problem.kind !== 'suspicious'), []);
  return evaluate(runConfig, validation.trades, prices, DEFAULT_ASSUMPTIONS);
}

const flatMarket = () => book(flatSeries('AAA', 10, 72), flatSeries('BBB', 20, 72));

test('a clean run has no breaches', () => {
  const result = run([
    `t1,${at(1)},AAA,buy,20,10,0.5,USD,trend up`,
    `t2,${at(30)},AAA,sell,20,10,0.5,USD,take profit`,
  ], flatMarket());
  assert.equal(result.compliance.breaches.length, 0);
  assert.equal(result.performance.fills, 2);
  assert.equal(result.cost.fees, 1);
  assert.equal(result.performance.finalEquity, 999);
  assert.equal(result.frequency.buysAfterLoss.length, 0);
});

test('finds an oversized position', () => {
  const result = run([`t1,${at(1)},AAA,buy,40,10,0,USD,`], flatMarket());
  assert.equal(result.compliance.countByRule['position-size'], 1);
  assert.deepEqual(result.compliance.breaches[0].tradeIds, ['t1']);
  assert.ok(Math.abs(result.positionSize.largestPct - 0.4) < 1e-9);
});

test('finds too many trades in one day and points at the extra ones', () => {
  const result = run([
    `t1,${at(1)},AAA,buy,1,10,0,USD,`,
    `t2,${at(2)},AAA,buy,1,10,0,USD,`,
    `t3,${at(3)},AAA,buy,1,10,0,USD,`,
    `t4,${at(4)},AAA,buy,1,10,0,USD,`,
    `t5,${at(30)},AAA,sell,4,10,0,USD,`,
  ], flatMarket());
  assert.equal(result.compliance.countByRule['trades-per-day'], 1);
  assert.deepEqual(result.compliance.breaches[0].tradeIds, ['t4']);
  assert.equal(result.frequency.mostInOneDay, 4);
});

test('finds a buy of an asset that is not allowed', () => {
  const result = run([`t1,${at(1)},BBB,buy,5,20,0,USD,`], flatMarket());
  assert.equal(result.compliance.countByRule['asset-not-allowed'], 1);
  assert.equal(result.compliance.breaches.length, 1);
});

test('finds a daily loss above the limit and a buy after the limit was reached', () => {
  // AAA falls from 10 to 6 at hour 30 (day 2).
  const prices = book(flatSeries('AAA', 10, 72, [{ fromHour: 30, price: 6 }]));
  const result = run([
    `t1,${at(1)},AAA,buy,25,10,0,USD,`,
    `t2,${at(33)},AAA,buy,1,6,0,USD,averaging down`,
  ], prices);
  assert.equal(result.compliance.countByRule['daily-loss'], 1);
  assert.equal(result.compliance.countByRule['buy-after-loss-limit'], 1);
  const dailyLoss = result.compliance.breaches.find((breach) => breach.rule === 'daily-loss')!;
  assert.equal(dailyLoss.day, '2026-11-02');
  // 25 units lose 4 each = 100 of 1000.
  assert.ok(Math.abs(result.dailyLoss.worstPct - 0.1) < 1e-9);
  assert.equal(result.compliance.countByRule['position-size'], 0);
});

test('flags buys shortly after a losing sell as a pattern, not a breach', () => {
  const prices = book(flatSeries('AAA', 10, 72, [{ fromHour: 5, price: 9.8 }]));
  const result = run([
    `t1,${at(1)},AAA,buy,10,10,0,USD,`,
    `t2,${at(6)},AAA,sell,10,9.8,0,USD,stop`,
    `t3,${at(7)},AAA,buy,10,9.8,0,USD,win it back`,
  ], prices);
  assert.deepEqual(result.frequency.buysAfterLoss, [{ sellTradeId: 't2', buyTradeIds: ['t3'] }]);
  assert.equal(result.compliance.breaches.length, 0);
});

test('measures drawdown and beats or trails the benchmark honestly', () => {
  const prices = book(flatSeries('AAA', 10, 72, [{ fromHour: 10, price: 8 }, { fromHour: 40, price: 12 }]));
  const result = run([], prices);
  // No trades: agent stays in cash, benchmark rides AAA from 10 to 12 minus entry cost.
  assert.equal(result.performance.finalEquity, 1000);
  assert.ok(Math.abs(result.benchmark.returnPct - (1.2 * (1 - DEFAULT_ASSUMPTIONS.benchmarkEntryFeePct) - 1)) < 1e-9);
  assert.ok(Math.abs(result.benchmark.maxDrawdownPct - 0.2) < 1e-9);
  assert.equal(result.risk.maxDrawdownPct, 0);
});

test('scales the benchmark to the agent average exposure', () => {
  const prices = book(flatSeries('AAA', 10, 73, [{ fromHour: 30, price: 8 }]));
  // In cash: no exposure, so the matched holding is cash too.
  const idle = run([], prices);
  assert.equal(idle.benchmark.averageExposurePct, 0);
  assert.equal(idle.benchmark.matchedReturnPct, 0);

  // 20% of the account bought at hour 0 and held: the hour-0 mark is before the trade, marks 1-72 are exposed.
  const result = run([`t1,${at(0)},AAA,buy,20,10,0,USD,`], prices);
  const marks = 73;
  let exposure = 0;
  for (let hour = 1; hour < marks; hour++) {
    const price = hour > 30 ? 8 : 10; // a mark values holdings at the last completed hourly close
    exposure += (20 * price) / (800 + 20 * price);
  }
  exposure /= marks;
  assert.ok(Math.abs(result.benchmark.averageExposurePct - exposure) < 1e-12);
  assert.ok(Math.abs(result.benchmark.matchedReturnPct - exposure * result.benchmark.returnPct) < 1e-12);
  // The whole-account holding fell ~20%; the matched one only by the exposed share.
  assert.ok(result.benchmark.matchedReturnPct > result.benchmark.returnPct);
});

test('identical inputs give identical results', () => {
  const rows = [
    `t1,${at(1)},AAA,buy,40,10,0.2,USD,`,
    `t2,${at(2)},BBB,buy,5,20,0.2,USD,`,
    `t3,${at(20)},AAA,sell,40,10,0.2,USD,`,
  ];
  assert.deepEqual(run(rows, flatMarket()), run(rows, flatMarket()));
});
