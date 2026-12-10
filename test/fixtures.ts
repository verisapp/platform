// Small synthetic markets for tests. No network.

import { HOUR_MS } from '../src/prices.ts';
import type { PriceBook, PriceSeries, RunConfig } from '../src/types.ts';

export const START = Date.parse('2026-11-01T00:00:00Z');

/** Flat hourly candles for `hours`, with optional price changes from a given hour on. */
export function flatSeries(asset: string, price: number, hours: number, changes: { fromHour: number; price: number }[] = []): PriceSeries {
  const series: PriceSeries = { asset, time: [], open: [], high: [], low: [], close: [] };
  for (let hour = 0; hour < hours; hour++) {
    let value = price;
    for (const change of changes) if (hour >= change.fromHour) value = change.price;
    series.time.push(START + hour * HOUR_MS);
    series.open.push(value);
    series.high.push(value);
    series.low.push(value);
    series.close.push(value);
  }
  return series;
}

export function book(...series: PriceSeries[]): PriceBook {
  return new Map(series.map((item) => [item.asset, item]));
}

export function config(overrides: Partial<RunConfig> = {}): RunConfig {
  return {
    agentName: 'Test agent',
    agentVersion: 'v1',
    startingBalance: 1000,
    period: { start: '2026-11-01T00:00:00Z', end: '2026-11-04T00:00:00Z' },
    rules: { maxPositionPct: 0.25, maxTradesPerDay: 3, maxDailyLossPct: 0.05, allowedAssets: ['AAA'] },
    benchmarkAssets: ['AAA'],
    ...overrides,
  };
}

/** ISO time `hours` after START. */
export function at(hours: number): string {
  return new Date(START + hours * HOUR_MS).toISOString();
}

export function csv(rows: string[]): string {
  return ['trade_id,time,asset,side,quantity,price,fee,fee_currency,reason', ...rows].join('\n');
}
