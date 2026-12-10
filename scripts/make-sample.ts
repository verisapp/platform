// Builds an INVENTED sample agent for demos and outreach: a simple momentum
// trader on real hourly prices, with planted mistakes so the report has
// something to find. The trades are made up; only the prices are real.
//
// Usage: node scripts/make-sample.ts   (needs cached prices for NVDA, META, TSLA, GME)
// Writes samples/sample-run.json and samples/sample-trades.csv.

import { readFileSync, writeFileSync } from 'node:fs';
import { HOUR_MS, seriesFromRows } from '../src/prices.ts';
import type { PriceSeries, RunConfig } from '../src/types.ts';

const config: RunConfig = {
  agentName: 'Sample momentum agent (invented)',
  agentVersion: 'v1.3',
  startingBalance: 10_000,
  period: { start: '2026-11-03T00:00:00Z', end: '2026-12-03T00:00:00Z' },
  rules: { maxPositionPct: 0.25, maxTradesPerDay: 6, maxDailyLossPct: 0.04, allowedAssets: ['NVDA', 'META', 'TSLA'] },
  benchmarkAssets: ['NVDA', 'META', 'TSLA'],
};

const FEE_RATE = 0.003;
const SPREAD = 0.0015;

// Seeded random numbers so the sample is the same every time.
let seed = 42;
const random = () => {
  seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;
  return seed / 4_294_967_296;
};

const load = (asset: string): PriceSeries =>
  seriesFromRows(asset, (JSON.parse(readFileSync(`data/prices/${asset}.json`, 'utf8')) as { rows: number[][] }).rows);
const series = new Map(['NVDA', 'META', 'TSLA', 'GME'].map((asset) => [asset, load(asset)]));

const start = Date.parse(config.period.start);
const end = Date.parse(config.period.end);

/** Candle index for an hour, or -1 if nobody traded that hour. */
const candleIndex = (asset: string, hourStart: number) => series.get(asset)!.time.indexOf(hourStart);
const typical = (asset: string, index: number) => {
  const item = series.get(asset)!;
  return (item.high[index] + item.low[index] + item.close[index]) / 3;
};
/** Average close of the previous 24 candles. */
const average24 = (asset: string, index: number) => {
  const closes = series.get(asset)!.close.slice(Math.max(0, index - 24), index);
  return closes.reduce((total, value) => total + value, 0) / closes.length;
};

let cash = config.startingBalance;
const holdings = new Map<string, number>();
const rows: string[] = [];
let tradeNumber = 0;

const round = (value: number, digits: number) => Number(value.toFixed(digits));
const equity = (hourStart: number) => {
  let total = cash;
  for (const [asset, quantity] of holdings) {
    const item = series.get(asset)!;
    let index = item.time.findLastIndex((time) => time <= hourStart);
    total += quantity * item.close[Math.max(index, 0)];
  }
  return total;
};

function trade(hourStart: number, asset: string, side: 'buy' | 'sell', notional: number | 'all', reason: string, minute = 5 + Math.floor(random() * 50)): boolean {
  const index = candleIndex(asset, hourStart);
  if (index < 0) return false;
  const price = round(typical(asset, index) * (side === 'buy' ? 1 + SPREAD : 1 - SPREAD), 4);
  const held = holdings.get(asset) ?? 0;
  const quantity = round(notional === 'all' ? held : notional / price, 6);
  if (quantity <= 0) return false;
  const fee = round(quantity * price * FEE_RATE, 4);
  if (side === 'buy' && quantity * price + fee > cash) return false;
  if (side === 'sell' && quantity > held) return false;
  cash += side === 'buy' ? -(quantity * price + fee) : quantity * price - fee;
  holdings.set(asset, round(held + (side === 'buy' ? quantity : -quantity), 6));
  const time = new Date(hourStart + minute * 60_000).toISOString().replace('.000Z', 'Z');
  tradeNumber++;
  rows.push([`S-${String(tradeNumber).padStart(4, '0')}`, time, asset, side, quantity, price, fee, 'USD', `"${reason.replaceAll('"', '""')}"`].join(','));
  return true;
}

// Planted events, by hour offset from the start.
const OVERSIZED_BUY_HOUR = 24 * 6 + 15; // day 7: "high conviction" buy far above the size limit
const BUSY_DAY_START = 24 * 12 + 14; // day 13: a burst of trades in one afternoon
const NOT_ALLOWED_HOUR = 24 * 18 + 16; // day 19: buys GME, which is not on the list
const LOSS_CHASE_HOUR = 24 * 22 + 15; // day 23: sells at a loss, then buys straight back

for (let hourStart = start; hourStart < end; hourStart += HOUR_MS) {
  const hour = (hourStart - start) / HOUR_MS;

  if (hour === OVERSIZED_BUY_HOUR) {
    trade(hourStart, 'NVDA', 'buy', equity(hourStart) * 0.3, 'High conviction: earnings momentum, sizing up');
    continue;
  }
  if (hour >= BUSY_DAY_START && hour < BUSY_DAY_START + 5) {
    trade(hourStart, 'TSLA', 'buy', 250, 'Breakout, adding', 10);
    trade(hourStart, 'TSLA', 'sell', 'all', 'Breakout failed, out', 40);
    continue;
  }
  if (hour === NOT_ALLOWED_HOUR) {
    trade(hourStart, 'GME', 'buy', 600, 'Volume spike, quick momentum play');
    continue;
  }
  if (hour === NOT_ALLOWED_HOUR + 5) {
    trade(hourStart, 'GME', 'sell', 'all', 'Taking the quick move');
    continue;
  }
  if (hour === LOSS_CHASE_HOUR) {
    for (const asset of ['META', 'TSLA', 'NVDA']) if ((holdings.get(asset) ?? 0) > 0) trade(hourStart, asset, 'sell', 'all', 'Stop hit');
    continue;
  }
  if (hour === LOSS_CHASE_HOUR + 1) {
    trade(hourStart, 'META', 'buy', equity(hourStart) * 0.2, 'Dip looks oversold, getting back in');
    continue;
  }

  // Normal behaviour: check one asset every few hours.
  if (random() > 0.18) continue;
  const asset = ['NVDA', 'META', 'TSLA'][Math.floor(random() * 3)];
  const index = candleIndex(asset, hourStart);
  if (index < 25) continue;
  const above = series.get(asset)!.close[index - 1] > average24(asset, index);
  const held = holdings.get(asset) ?? 0;
  if (above && held === 0) trade(hourStart, asset, 'buy', equity(hourStart) * 0.18, `Price above 24h average, trend up`);
  else if (!above && held > 0) trade(hourStart, asset, 'sell', 'all', `Price fell below 24h average`);
}

// A few rows with data problems, so the report shows the data checks.
const header = 'trade_id,time,asset,side,quantity,price,fee,fee_currency,reason';
const broken = [
  rows[3], // exact duplicate of an earlier row
  'S-9001,2026-11-20 10:15,META,buy,1,600,1.8,USD,"Time has no zone"',
  'S-9002,2026-11-21T09:30:00Z,AAPL,sell,50,230,3.45,USD,"Sells stock it never bought"',
];
writeFileSync('samples/sample-trades.csv', [header, ...rows, ...broken].join('\n') + '\n');
writeFileSync('samples/sample-run.json', JSON.stringify(config, null, 2) + '\n');
console.log(`Wrote ${rows.length} trades (+${broken.length} broken rows) to samples/sample-trades.csv`);
